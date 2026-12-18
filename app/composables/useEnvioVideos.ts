import { ErroApi } from "~/utils/erros";
import { contentTypeDe, validarArquivo } from "~/utils/arquivos";
import { enviarParaS3 } from "./uploadS3";

export type EstadoEnvio = "aguardando" | "enviando" | "enviado" | "falhou" | "invalido";

export type ItemEnvio = {
	id: number;
	arquivo: File;
	nome: string;
	tamanho: number;
	progresso: number;
	estado: EstadoEnvio;
	motivo?: string;
	videoId?: string;
};

type VideoRegistrado = { videoId: string; upload: { url: string; campos: Record<string, string> } };

export const MAXIMO_SIMULTANEOS = 3;

/**
 * Fila local de envios: até 3 ao mesmo tempo, o resto aguarda. Cada envio registra o vídeo no /bff
 * (que devolve o POST pré-assinado) e manda o arquivo direto ao S3.
 */
export function useEnvioVideos(opcoes: { aoEnviar?: (item: ItemEnvio) => void } = {}) {
	const api = useApi();
	const limite = Number(useRuntimeConfig().public.tamanhoMaximoBytes);
	const itens = ref<ItemEnvio[]>([]);
	let proximoId = 1;

	const emAndamento = computed(() => itens.value.filter((item) => item.estado === "aguardando" || item.estado === "enviando").length);
	const enviando = () => itens.value.filter((item) => item.estado === "enviando").length;

	function adicionar(arquivos: Iterable<File>): void {
		for (const arquivo of arquivos) {
			const validacao = validarArquivo(arquivo, limite);
			itens.value.push({
				id: proximoId++,
				arquivo,
				nome: arquivo.name,
				tamanho: arquivo.size,
				progresso: 0,
				estado: validacao.ok ? "aguardando" : "invalido",
				motivo: validacao.ok ? undefined : validacao.motivo,
			});
		}
		processarFila();
	}

	function processarFila(): void {
		for (const item of itens.value) {
			if (enviando() >= MAXIMO_SIMULTANEOS) return;
			if (item.estado === "aguardando") void enviar(item);
		}
	}

	async function enviar(item: ItemEnvio): Promise<void> {
		item.estado = "enviando";
		item.progresso = 0;
		item.motivo = undefined;
		try {
			// Um POST pré-assinado novo a cada tentativa: o anterior pode ter expirado.
			const { videoId, upload } = await api.post<VideoRegistrado>("/bff/videos", {
				nomeArquivo: item.nome,
				tamanhoBytes: item.tamanho,
				contentType: contentTypeDe(item.arquivo),
			});
			item.videoId = videoId;
			await enviarParaS3(upload.url, upload.campos, item.arquivo, (pct) => {
				item.progresso = pct;
			});
			item.progresso = 100;
			item.estado = "enviado";
			opcoes.aoEnviar?.(item);
		} catch (erro) {
			item.estado = "falhou";
			item.motivo = erro instanceof ErroApi ? erro.message : "Falha no envio.";
		} finally {
			processarFila();
		}
	}

	function tentarDeNovo(item: ItemEnvio): void {
		const alvo = itens.value.find((existente) => existente.id === item.id);
		if (alvo?.estado !== "falhou") return;
		alvo.estado = "aguardando";
		alvo.progresso = 0;
		alvo.motivo = undefined;
		processarFila();
	}

	function remover(item: ItemEnvio): void {
		itens.value = itens.value.filter((existente) => existente.id !== item.id || existente.estado === "enviando");
	}

	// Fechar a aba com envio em curso perde o arquivo: o navegador pergunta antes.
	const avisarSaida = (evento: BeforeUnloadEvent) => {
		evento.preventDefault();
		evento.returnValue = "";
	};
	if (import.meta.client) {
		watch(
			() => emAndamento.value > 0,
			(ativo) => {
				if (ativo) window.addEventListener("beforeunload", avisarSaida);
				else window.removeEventListener("beforeunload", avisarSaida);
			},
		);
		onScopeDispose(() => window.removeEventListener("beforeunload", avisarSaida));
	}

	return { itens, emAndamento, adicionar, tentarDeNovo, remover };
}
