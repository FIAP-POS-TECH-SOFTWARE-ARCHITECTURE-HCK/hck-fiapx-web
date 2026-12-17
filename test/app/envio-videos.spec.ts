// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EnvioVideos from "~/components/EnvioVideos.vue";
import { ErroEnvio, enviarParaS3 } from "~/composables/uploadS3";
import { useEnvioVideos } from "~/composables/useEnvioVideos";
import { ACCEPT_VIDEOS, contentTypeDe, formatarTamanho, validarArquivo } from "~/utils/arquivos";
import { assentar, endpoint, erroApi } from "./ajuda";
import { XhrFalso } from "./xhr-falso";

const { navegar } = vi.hoisted(() => ({ navegar: vi.fn() }));
mockNuxtImport("navigateTo", () => navegar);

const arquivo = (nome: string, tamanho = 10, tipo = "") => new File([new Uint8Array(tamanho)], nome, { type: tipo });

const CAMPOS = { key: "uploads/u/v.mp4", "Content-Type": "video/mp4", Policy: "p", "X-Amz-Signature": "s" };

/** /bff/videos falso: cada POST devolve um videoId novo e o POST pré-assinado. */
function registrarVideos() {
	let n = 0;
	return endpoint("/bff/videos", "POST", () => ({
		videoId: `v${++n}`,
		status: "AGUARDANDO_UPLOAD",
		upload: { url: "https://s3.local/bucket", campos: CAMPOS },
	}));
}

beforeEach(() => {
	XhrFalso.instalar();
	navegar.mockReset();
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("validarArquivo e utilitários", () => {
	it.each([
		["video.mp4", 10, { ok: true }],
		["VIDEO.MKV", 10, { ok: true }],
		["documento.pdf", 10, { ok: false, motivo: "Formato não suportado. Use: mp4, avi, mov, mkv, wmv, flv, webm." }],
		["sem-extensao", 10, { ok: false, motivo: "Formato não suportado. Use: mp4, avi, mov, mkv, wmv, flv, webm." }],
		["vazio.mp4", 0, { ok: false, motivo: "O arquivo está vazio." }],
		["grande.mp4", 101, { ok: false, motivo: "O arquivo passa do limite de 100 B." }],
	])("%s (%d bytes, limite de 100)", (nome, tamanho, esperado) => {
		expect(validarArquivo(arquivo(nome, tamanho), 100)).toEqual(esperado);
	});

	it("formata tamanhos", () => {
		expect(formatarTamanho(512)).toBe("512 B");
		expect(formatarTamanho(1536)).toBe("1,5 KB");
		expect(formatarTamanho(524_288_000)).toBe("500 MB");
		expect(formatarTamanho(3 * 1024 ** 4)).toBe("3.072 GB");
	});

	it("content-type vem do navegador ou da extensão", () => {
		expect(contentTypeDe(arquivo("a.mov", 1, "video/quicktime"))).toBe("video/quicktime");
		expect(contentTypeDe(arquivo("a.mkv"))).toBe("video/x-matroska");
		expect(contentTypeDe(arquivo("a.flv", 1, "application/octet-stream"))).toBe("video/x-flv");
		expect(contentTypeDe(arquivo("a.xyz"))).toBe("video/mp4");
	});

	it("accept lista as 7 extensões", () => {
		expect(ACCEPT_VIDEOS).toBe(".mp4,.avi,.mov,.mkv,.wmv,.flv,.webm");
	});
});

describe("enviarParaS3", () => {
	it("FormData com os campos na ordem recebida e o arquivo por último", async () => {
		const promessa = enviarParaS3("https://s3.local/bucket", CAMPOS, arquivo("a.mp4"), () => undefined);
		const [xhr] = XhrFalso.instancias;

		expect(xhr.metodo).toBe("POST");
		expect(xhr.url).toBe("https://s3.local/bucket");
		expect([...xhr.corpo!.keys()]).toEqual(["key", "Content-Type", "Policy", "X-Amz-Signature", "file"]);
		expect((xhr.corpo!.get("file") as File).name).toBe("a.mp4");
		xhr.responder(204);
		await expect(promessa).resolves.toBeUndefined();
	});

	it("progresso em porcentagem, ignorando eventos sem tamanho", () => {
		const progresso = vi.fn();
		void enviarParaS3("u", {}, arquivo("a.mp4"), progresso).catch(() => undefined);
		const [xhr] = XhrFalso.instancias;
		xhr.progresso(1, 3);
		xhr.progresso(5, 0, false);
		expect(progresso).toHaveBeenCalledTimes(1);
		expect(progresso).toHaveBeenCalledWith(33);
	});

	it.each([
		["403", (xhr: XhrFalso) => xhr.responder(403), 403],
		["rede", (xhr: XhrFalso) => xhr.falharRede(), 0],
		["abortado", (xhr: XhrFalso) => xhr.abortar(), 0],
	])("falha (%s) rejeita com ErroEnvio", async (_nome, falhar, status) => {
		const promessa = enviarParaS3("u", {}, arquivo("a.mp4"), () => undefined);
		falhar(XhrFalso.instancias[0]);
		await expect(promessa).rejects.toEqual(expect.objectContaining({ name: "ErroEnvio", status }));
		expect(new ErroEnvio(status).message).toContain(status === 0 ? "rede" : "HTTP 403");
	});
});

describe("useEnvioVideos", () => {
	it("3 válidos e 1 .pdf: 3 POST /bff/videos e o .pdf inválido com o motivo", async () => {
		const chamadas = registrarVideos();
		const envio = useEnvioVideos();

		envio.adicionar([arquivo("a.mp4"), arquivo("b.mov", 20, "video/quicktime"), arquivo("c.pdf"), arquivo("d.webm")]);
		await assentar();

		expect(chamadas).toHaveLength(3);
		expect(chamadas.map((c) => c.body)).toEqual([
			{ nomeArquivo: "a.mp4", tamanhoBytes: 10, contentType: "video/mp4" },
			{ nomeArquivo: "b.mov", tamanhoBytes: 20, contentType: "video/quicktime" },
			{ nomeArquivo: "d.webm", tamanhoBytes: 10, contentType: "video/webm" },
		]);
		const pdf = envio.itens.value.find((i) => i.nome === "c.pdf")!;
		expect(pdf.estado).toBe("invalido");
		expect(pdf.motivo).toContain("Formato não suportado");
	});

	it("5 válidos: no máximo 3 ao mesmo tempo, e o próximo começa quando um termina", async () => {
		const chamadas = registrarVideos();
		const enviados = vi.fn();
		const envio = useEnvioVideos({ aoEnviar: enviados });

		envio.adicionar(["1", "2", "3", "4", "5"].map((n) => arquivo(`${n}.mp4`)));
		await assentar();

		expect(XhrFalso.instancias).toHaveLength(3);
		expect(envio.itens.value.filter((i) => i.estado === "enviando")).toHaveLength(3);
		expect(envio.itens.value.filter((i) => i.estado === "aguardando")).toHaveLength(2);
		expect(envio.emAndamento.value).toBe(5);

		XhrFalso.instancias[0].responder(204);
		await assentar();

		expect(chamadas).toHaveLength(4);
		expect(XhrFalso.instancias).toHaveLength(4);
		expect(envio.itens.value[0]).toMatchObject({ estado: "enviado", progresso: 100, videoId: "v1" });
		expect(enviados).toHaveBeenCalledTimes(1);
		expect(envio.itens.value.filter((i) => i.estado === "enviando")).toHaveLength(3);
	});

	it("progresso de 50% no XHR vira progresso 50", async () => {
		registrarVideos();
		const envio = useEnvioVideos();
		envio.adicionar([arquivo("a.mp4")]);
		await assentar();

		XhrFalso.instancias[0].progresso(50, 100);

		expect(envio.itens.value[0].progresso).toBe(50);
	});

	it("S3 responde 403: falhou, e tentar de novo faz um novo POST /bff/videos", async () => {
		const chamadas = registrarVideos();
		const envio = useEnvioVideos();
		envio.adicionar([arquivo("a.mp4")]);
		await assentar();

		XhrFalso.instancias[0].responder(403);
		await assentar();
		expect(envio.itens.value[0]).toMatchObject({ estado: "falhou", motivo: "Falha no envio." });

		envio.tentarDeNovo(envio.itens.value[0]);
		await assentar();

		expect(chamadas).toHaveLength(2);
		expect(XhrFalso.instancias).toHaveLength(2);
		expect(envio.itens.value[0]).toMatchObject({ estado: "enviando", progresso: 0, motivo: undefined });
		XhrFalso.instancias[1].responder(204);
		await assentar();
		expect(envio.itens.value[0]).toMatchObject({ estado: "enviado", videoId: "v2" });
	});

	it("erro da API no registro mostra a mensagem da API", async () => {
		endpoint("/bff/videos", "POST", (e) => erroApi(e, 400, "TAMANHO_EXCEDIDO", "O arquivo passa de 500 MB"));
		const envio = useEnvioVideos();
		envio.adicionar([arquivo("a.mp4")]);
		await assentar();

		expect(envio.itens.value[0]).toMatchObject({ estado: "falhou", motivo: "O arquivo passa de 500 MB" });
		expect(XhrFalso.instancias).toHaveLength(0);
	});

	it("tentar de novo só vale para item que falhou; remover tira da lista, menos o que está enviando", async () => {
		registrarVideos();
		const envio = useEnvioVideos();
		envio.adicionar([arquivo("a.mp4"), arquivo("b.pdf")]);
		await assentar();
		const [enviando, invalido] = envio.itens.value;

		envio.tentarDeNovo(invalido);
		envio.tentarDeNovo(enviando);
		envio.remover(enviando);
		envio.remover(invalido);

		expect(envio.itens.value.map((i) => i.nome)).toEqual(["a.mp4"]);
		expect(XhrFalso.instancias).toHaveLength(1);
	});

	it("beforeunload só fica registrado enquanto há envio em andamento", async () => {
		registrarVideos();
		const adicionarOuvinte = vi.spyOn(window, "addEventListener");
		const removerOuvinte = vi.spyOn(window, "removeEventListener");
		const envio = useEnvioVideos();
		const doBeforeUnload = (espiao: typeof adicionarOuvinte) => espiao.mock.calls.filter(([nome]) => nome === "beforeunload");

		envio.adicionar([arquivo("a.pdf")]);
		await assentar();
		expect(doBeforeUnload(adicionarOuvinte)).toHaveLength(0);

		envio.adicionar([arquivo("a.mp4")]);
		await assentar();
		expect(doBeforeUnload(adicionarOuvinte)).toHaveLength(1);

		const [, ouvinte] = doBeforeUnload(adicionarOuvinte)[0] as [string, (e: Event) => void];
		const evento = new Event("beforeunload", { cancelable: true }) as BeforeUnloadEvent;
		ouvinte(evento);
		expect(evento.defaultPrevented).toBe(true);

		XhrFalso.instancias[0].responder(204);
		await assentar();
		expect(doBeforeUnload(removerOuvinte).length).toBeGreaterThanOrEqual(1);
	});
});

describe("EnvioVideos.vue", () => {
	it("seletor aceita vários arquivos das 7 extensões e tem rótulo", async () => {
		const componente = await mountSuspended(EnvioVideos);
		const seletor = componente.find("input[type=file]");
		expect(seletor.attributes("multiple")).toBeDefined();
		expect(seletor.attributes("accept")).toBe(ACCEPT_VIDEOS);
		expect(componente.find("label[for=seletor-videos]").text()).toBe("Escolher vídeos");
		expect(componente.text()).toContain("Até 500 MB por vídeo");
	});

	it("arquivos escolhidos aparecem com estado, e nome com HTML aparece como texto", async () => {
		registrarVideos();
		const componente = await mountSuspended(EnvioVideos);
		const seletor = componente.find("input[type=file]");
		Object.defineProperty(seletor.element, "files", { value: [arquivo("<b>x</b>.mp4"), arquivo("c.pdf")], configurable: true });

		await seletor.trigger("change");
		await assentar();

		const itens = componente.findAll("li");
		expect(itens).toHaveLength(2);
		expect(itens[0].find("span[title]").text()).toBe("<b>x</b>.mp4");
		expect(itens[0].find("b").exists()).toBe(false);
		expect(itens[0].text()).toContain("Enviando");
		expect(itens[1].text()).toContain("Não enviado");
		expect(itens[1].text()).toContain("Formato não suportado");
		expect(componente.find("[role=status]").text()).toContain("Não feche esta página");
	});

	it("soltar arquivos na área inicia o envio; falha mostra Tentar de novo e emite enviado ao concluir", async () => {
		const chamadas = registrarVideos();
		const componente = await mountSuspended(EnvioVideos);
		const area = componente.find("[data-teste=area-envio]");

		await area.trigger("dragover");
		expect(area.classes()).toContain("border-blue-600");
		await area.trigger("dragleave");
		expect(area.classes()).not.toContain("border-blue-600");
		await area.trigger("drop", { dataTransfer: { files: [arquivo("a.mp4")] } });
		await assentar();
		XhrFalso.instancias[0].responder(403);
		await assentar();

		expect(componente.find("li").text()).toContain("Falha no envio");
		await componente
			.findAll("button")
			.find((b) => b.text() === "Tentar de novo")!
			.trigger("click");
		await assentar();
		expect(chamadas).toHaveLength(2);

		XhrFalso.instancias[1].responder(204);
		await assentar();
		expect(componente.emitted("enviado")).toHaveLength(1);
		expect(componente.find("progress").attributes("aria-label")).toBe("Progresso do envio de a.mp4");
	});

	it("soltar sem arquivos não faz nada e remover tira o item inválido", async () => {
		const componente = await mountSuspended(EnvioVideos);
		const area = componente.find("[data-teste=area-envio]");
		await area.trigger("drop", { dataTransfer: { files: [] } });
		expect(componente.findAll("li")).toHaveLength(0);

		await area.trigger("drop", { dataTransfer: { files: [arquivo("x.pdf")] } });
		await componente
			.findAll("button")
			.find((b) => b.text() === "Remover da lista")!
			.trigger("click");
		expect(componente.findAll("li")).toHaveLength(0);
	});
});
