// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import ItemVideo from "~/components/ItemVideo.vue";
import ListaVideos from "~/components/ListaVideos.vue";
import { INTERVALO_ATUALIZACAO_MS, useListaVideos } from "~/composables/useListaVideos";
import PaginaVideos from "~/pages/videos.vue";
import { ErroApi } from "~/utils/erros";
import { ROTULOS_STATUS, type StatusVideo, type VideoResumo } from "~/utils/status";

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn(), del: vi.fn() } }));
mockNuxtImport("useApi", () => () => api);

const video = (id: string, status: StatusVideo, extra: Partial<VideoResumo> = {}): VideoResumo => ({
	id,
	nomeArquivo: `${id}.mp4`,
	status,
	tamanhoBytes: 2048,
	quantidadeFrames: status === "CONCLUIDO" ? 62 : null,
	criadoEm: "2026-12-12T18:00:00.000Z",
	atualizadoEm: "2026-12-12T18:01:00.000Z",
	erro:
		status === "FALHOU"
			? { codigo: "FORMATO_INVALIDO", motivo: "O arquivo enviado não contém um stream de vídeo reconhecível." }
			: null,
	...extra,
});

const pagina = (itens: VideoResumo[], total = itens.length, numero = 1) => ({ itens, pagina: numero, tamanho: 20, total });

/** Composable dentro de um escopo, para testar a parada no "unmount" (fim do escopo). */
function montarLista() {
	const escopo = effectScope();
	const lista = escopo.run(() => useListaVideos())!;
	return { lista, encerrar: () => escopo.stop() };
}

beforeEach(() => {
	api.get.mockReset();
	api.del.mockReset();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("useListaVideos: atualização automática", () => {
	beforeEach(() => vi.useFakeTimers());

	it("com um vídeo PROCESSANDO, consulta de novo depois de 5 s", async () => {
		api.get.mockResolvedValue(pagina([video("a", "PROCESSANDO"), video("b", "CONCLUIDO")]));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		expect(api.get).toHaveBeenCalledTimes(1);
		expect(api.get).toHaveBeenCalledWith("/bff/videos", { query: { pagina: 1, tamanho: 20 } });

		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS - 1);
		expect(api.get).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(api.get).toHaveBeenCalledTimes(2);
		encerrar();
	});

	it("com todos CONCLUIDO, FALHOU ou EXPIRADO, não consulta mais", async () => {
		api.get.mockResolvedValue(pagina([video("a", "CONCLUIDO"), video("b", "FALHOU"), video("c", "EXPIRADO")]));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS * 3);

		expect(api.get).toHaveBeenCalledTimes(1);
		encerrar();
	});

	it("para quando o vídeo termina de processar", async () => {
		api.get.mockResolvedValueOnce(pagina([video("a", "NA_FILA")])).mockResolvedValue(pagina([video("a", "CONCLUIDO")]));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS * 3);

		expect(api.get).toHaveBeenCalledTimes(2);
		expect(lista.itens.value[0].status).toBe("CONCLUIDO");
		encerrar();
	});

	it("para no unmount", async () => {
		api.get.mockResolvedValue(pagina([video("a", "PROCESSANDO")]));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		encerrar();
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS * 3);

		expect(api.get).toHaveBeenCalledTimes(1);
	});

	it("sessão expirada (401) para a atualização", async () => {
		api.get
			.mockResolvedValueOnce(pagina([video("a", "PROCESSANDO")]))
			.mockRejectedValue(new ErroApi(401, "TOKEN_INVALIDO", "expirou"));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS * 3);

		expect(api.get).toHaveBeenCalledTimes(2);
		encerrar();
	});

	it("erro passageiro mostra a mensagem e tenta de novo depois", async () => {
		api.get
			.mockResolvedValueOnce(pagina([video("a", "PROCESSANDO")]))
			.mockRejectedValueOnce(new ErroApi(502, "SERVICO_INDISPONIVEL", "Serviço indisponível."))
			.mockResolvedValue(pagina([video("a", "CONCLUIDO")]));
		const { lista, encerrar } = montarLista();

		await lista.carregar();
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS);
		expect(lista.erro.value).toBe("Serviço indisponível.");
		await vi.advanceTimersByTimeAsync(INTERVALO_ATUALIZACAO_MS);

		expect(api.get).toHaveBeenCalledTimes(3);
		expect(lista.erro.value).toBe("");
		encerrar();
	});
});

describe("useListaVideos: ações", () => {
	it("excluir chama DELETE e recarrega; na última página vazia volta uma página", async () => {
		api.get.mockResolvedValueOnce(pagina([video("x", "CONCLUIDO")], 21, 2)).mockResolvedValue(pagina([video("a", "CONCLUIDO")], 20));
		api.del.mockResolvedValue(null);
		const { lista, encerrar } = montarLista();
		lista.pagina.value = 2;
		await lista.carregar();

		await expect(lista.excluir("x")).resolves.toBe(true);

		expect(api.del).toHaveBeenCalledWith("/bff/videos/x");
		expect(lista.pagina.value).toBe(1);
		expect(api.get).toHaveBeenLastCalledWith("/bff/videos", { query: { pagina: 1, tamanho: 20 } });
		encerrar();
	});

	it("excluir com 409 mostra a mensagem", async () => {
		api.del.mockRejectedValue(new ErroApi(409, "VIDEO_EM_PROCESSAMENTO", "O vídeo está sendo processado."));
		const { lista, encerrar } = montarLista();

		await expect(lista.excluir("a")).resolves.toBe(false);

		expect(lista.erro.value).toBe("O vídeo está sendo processado.");
		encerrar();
	});

	it("baixar pede a URL do zip e navega para ela", async () => {
		const assign = vi.fn();
		vi.stubGlobal("location", { ...window.location, assign });
		api.get.mockResolvedValue({ url: "https://s3.local/zips/a.zip?assinatura", expiraEm: "2026-12-12T18:05:00Z" });
		const { lista, encerrar } = montarLista();

		await lista.baixar("a");

		expect(api.get).toHaveBeenCalledWith("/bff/videos/a/download");
		expect(assign).toHaveBeenCalledWith("https://s3.local/zips/a.zip?assinatura");
		vi.unstubAllGlobals();
		encerrar();
	});

	it("baixar com erro mostra a mensagem", async () => {
		api.get.mockRejectedValue(new Error("rede"));
		const { lista, encerrar } = montarLista();
		await lista.baixar("a");
		expect(lista.erro.value).toBe("Não foi possível baixar o arquivo.");
		encerrar();
	});

	it("irPara ignora páginas fora do intervalo", async () => {
		api.get.mockResolvedValue(pagina([video("a", "CONCLUIDO")], 45));
		const { lista, encerrar } = montarLista();
		await lista.carregar();
		expect(lista.totalPaginas.value).toBe(3);

		await lista.irPara(0);
		await lista.irPara(4);
		await lista.irPara(1);
		expect(api.get).toHaveBeenCalledTimes(1);

		await lista.irPara(3);
		expect(api.get).toHaveBeenLastCalledWith("/bff/videos", { query: { pagina: 3, tamanho: 20 } });
		encerrar();
	});
});

describe("ItemVideo", () => {
	it("FALHOU mostra o motivo do erro", async () => {
		const item = await mountSuspended(ItemVideo, { props: { video: video("a", "FALHOU") } });
		expect(item.text()).toContain("O arquivo enviado não contém um stream de vídeo reconhecível.");
		expect(item.find("[data-status]").text()).toBe("Falhou");
	});

	it("Baixar só aparece em CONCLUIDO", async () => {
		for (const status of Object.keys(ROTULOS_STATUS) as StatusVideo[]) {
			const item = await mountSuspended(ItemVideo, { props: { video: video("a", status) } });
			const temBaixar = item.findAll("button").some((b) => b.text() === "Baixar");
			expect(temBaixar, status).toBe(status === "CONCLUIDO");
		}
	});

	it("Excluir fica desabilitado em PROCESSANDO", async () => {
		const processando = await mountSuspended(ItemVideo, { props: { video: video("a", "PROCESSANDO") } });
		const botao = processando.findAll("button").find((b) => b.text() === "Excluir")!;
		expect(botao.attributes("disabled")).toBeDefined();
		expect(botao.attributes("title")).toContain("Aguarde");

		const pronto = await mountSuspended(ItemVideo, { props: { video: video("a", "CONCLUIDO") } });
		expect(
			pronto
				.findAll("button")
				.find((b) => b.text() === "Excluir")!
				.attributes("disabled"),
		).toBeUndefined();
	});

	it("nome com <b> aparece literal, truncado com title completo", async () => {
		const nome = `<b>negrito</b>${"x".repeat(240)}.mp4`;
		const item = await mountSuspended(ItemVideo, { props: { video: video("a", "CONCLUIDO", { nomeArquivo: nome }) } });
		const titulo = item.find("p.truncate");
		expect(titulo.text()).toBe(nome);
		expect(titulo.attributes("title")).toBe(nome);
		expect(item.find("b").exists()).toBe(false);
	});

	it("CONCLUIDO mostra os frames, EXPIRADO explica e os botões emitem eventos", async () => {
		const pronto = await mountSuspended(ItemVideo, { props: { video: video("a", "CONCLUIDO") } });
		expect(pronto.text()).toContain("62 frames");
		expect(pronto.text()).toContain("2 KB");
		await pronto
			.findAll("button")
			.find((b) => b.text() === "Baixar")!
			.trigger("click");
		await pronto
			.findAll("button")
			.find((b) => b.text() === "Excluir")!
			.trigger("click");
		expect(pronto.emitted("baixar")).toHaveLength(1);
		expect(pronto.emitted("excluir")).toHaveLength(1);

		const expirado = await mountSuspended(ItemVideo, { props: { video: video("b", "EXPIRADO") } });
		expect(expirado.find("[data-status]").text()).toBe("Envio não concluído");
		expect(expirado.text()).toContain("não chegou em até 1 hora");
	});

	it("rótulos de status em português", () => {
		expect(ROTULOS_STATUS).toEqual({
			AGUARDANDO_UPLOAD: "Enviando",
			NA_FILA: "Na fila",
			PROCESSANDO: "Processando",
			CONCLUIDO: "Pronto",
			FALHOU: "Falhou",
			EXPIRADO: "Envio não concluído",
		});
	});
});

describe("ListaVideos", () => {
	it("lista vazia mostra a mensagem", async () => {
		const lista = await mountSuspended(ListaVideos, { props: { itens: [], pagina: 1, totalPaginas: 1, total: 0 } });
		expect(lista.text()).toContain("Nenhum vídeo enviado ainda");
		expect(lista.find("nav").exists()).toBe(false);
	});

	it("Próxima desabilitada na última página e Anterior na primeira", async () => {
		const ultima = await mountSuspended(ListaVideos, {
			props: { itens: [video("a", "CONCLUIDO")], pagina: 3, totalPaginas: 3, total: 45 },
		});
		const botao = (texto: string) => ultima.findAll("nav button").find((b) => b.text() === texto)!;
		expect(botao("Próxima").attributes("disabled")).toBeDefined();
		expect(botao("Anterior").attributes("disabled")).toBeUndefined();
		await botao("Anterior").trigger("click");
		expect(ultima.emitted("pagina")).toEqual([[2]]);

		const primeira = await mountSuspended(ListaVideos, {
			props: { itens: [video("a", "CONCLUIDO")], pagina: 1, totalPaginas: 3, total: 45 },
		});
		const botaoPrimeira = (texto: string) => primeira.findAll("nav button").find((b) => b.text() === texto)!;
		expect(botaoPrimeira("Anterior").attributes("disabled")).toBeDefined();
		await botaoPrimeira("Próxima").trigger("click");
		expect(primeira.emitted("pagina")).toEqual([[2]]);
		expect(primeira.text()).toContain("Página 1 de 3 (45 vídeos)");
	});

	it("repassa excluir e baixar dos itens", async () => {
		const lista = await mountSuspended(ListaVideos, {
			props: { itens: [video("a", "CONCLUIDO")], pagina: 1, totalPaginas: 1, total: 1 },
		});
		await lista
			.findAll("button")
			.find((b) => b.text() === "Baixar")!
			.trigger("click");
		await lista
			.findAll("button")
			.find((b) => b.text() === "Excluir")!
			.trigger("click");
		expect(lista.emitted("baixar")![0][0]).toMatchObject({ id: "a" });
		expect(lista.emitted("excluir")![0][0]).toMatchObject({ id: "a" });
	});
});

describe("página /videos", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("carrega a lista, exclui depois de confirmar e mostra a confirmação", async () => {
		api.get.mockResolvedValue(pagina([video("a", "CONCLUIDO")]));
		api.del.mockResolvedValue(null);
		const confirmar = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
		vi.stubGlobal("confirm", confirmar);
		const pagina_ = await mountSuspended(PaginaVideos);
		await flushPromises();

		expect(pagina_.text()).toContain("a.mp4");
		const excluir = () =>
			pagina_
				.findAll("button")
				.find((b) => b.text() === "Excluir")!
				.trigger("click");

		await excluir();
		await flushPromises();
		expect(api.del).not.toHaveBeenCalled();

		await excluir();
		await flushPromises();
		expect(confirmar).toHaveBeenLastCalledWith('Excluir "a.mp4"? O vídeo e o arquivo .zip serão apagados.');
		expect(api.del).toHaveBeenCalledWith("/bff/videos/a");
		expect(pagina_.find("[role=status]").text()).toContain('"a.mp4" foi excluído.');
	});

	it("mostra o erro da lista", async () => {
		api.get.mockRejectedValue(new ErroApi(502, "SERVICO_INDISPONIVEL", "Serviço indisponível."));
		const pagina_ = await mountSuspended(PaginaVideos);
		await flushPromises();
		expect(pagina_.find("[role=alert]").text()).toBe("Serviço indisponível.");
	});

	it("baixar e trocar de página chamam a lista", async () => {
		const assign = vi.fn();
		vi.stubGlobal("location", { ...window.location, assign });
		api.get.mockImplementation(async (caminho: string) =>
			caminho.endsWith("/download") ? { url: "https://s3.local/z.zip", expiraEm: "x" } : pagina([video("a", "CONCLUIDO")], 45),
		);
		const pagina_ = await mountSuspended(PaginaVideos);
		await flushPromises();

		await pagina_
			.findAll("button")
			.find((b) => b.text() === "Baixar")!
			.trigger("click");
		await flushPromises();
		expect(assign).toHaveBeenCalledWith("https://s3.local/z.zip");

		await pagina_
			.findAll("nav button")
			.find((b) => b.text() === "Próxima")!
			.trigger("click");
		await flushPromises();
		expect(api.get).toHaveBeenLastCalledWith("/bff/videos", { query: { pagina: 2, tamanho: 20 } });
	});
});
