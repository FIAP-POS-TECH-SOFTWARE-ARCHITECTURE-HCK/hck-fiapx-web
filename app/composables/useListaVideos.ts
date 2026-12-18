import { ErroApi } from "~/utils/erros";
import { estaFinalizado, type VideoResumo } from "~/utils/status";

export const INTERVALO_ATUALIZACAO_MS = 5_000;
export const TAMANHO_PAGINA = 20;

type Pagina = { itens: VideoResumo[]; pagina: number; tamanho: number; total: number };

/**
 * Lista paginada dos vídeos do usuário. Enquanto houver vídeo fora de estado final, recarrega a cada 5 s;
 * com tudo finalizado (ou sem sessão), para.
 */
export function useListaVideos() {
	const api = useApi();
	const itens = ref<VideoResumo[]>([]);
	const pagina = ref(1);
	const total = ref(0);
	const carregando = ref(false);
	const erro = ref("");
	let temporizador: ReturnType<typeof setTimeout> | undefined;
	let ativo = true;

	const totalPaginas = computed(() => Math.max(1, Math.ceil(total.value / TAMANHO_PAGINA)));
	const emAndamento = computed(() => itens.value.some((video) => !estaFinalizado(video.status)));

	function parar(): void {
		clearTimeout(temporizador);
		temporizador = undefined;
	}

	function agendar(): void {
		parar();
		if (ativo && emAndamento.value) temporizador = setTimeout(() => void carregar(), INTERVALO_ATUALIZACAO_MS);
	}

	async function carregar(): Promise<void> {
		parar();
		carregando.value = true;
		try {
			const resposta = await api.get<Pagina>("/bff/videos", { query: { pagina: pagina.value, tamanho: TAMANHO_PAGINA } });
			itens.value = resposta.itens;
			total.value = resposta.total;
			erro.value = "";
			agendar();
		} catch (e) {
			erro.value = e instanceof ErroApi ? e.message : "Não foi possível carregar os vídeos.";
			// Sem sessão o useApi já levou para /entrar: nada de continuar consultando.
			if (e instanceof ErroApi && e.status === 401) ativo = false;
			else agendar();
		} finally {
			carregando.value = false;
		}
	}

	async function irPara(numero: number): Promise<void> {
		if (numero < 1 || numero > totalPaginas.value || numero === pagina.value) return;
		pagina.value = numero;
		await carregar();
	}

	async function excluir(id: string): Promise<boolean> {
		try {
			await api.del(`/bff/videos/${encodeURIComponent(id)}`);
			if (itens.value.length === 1 && pagina.value > 1) pagina.value--;
			await carregar();
			return true;
		} catch (e) {
			erro.value = e instanceof ErroApi ? e.message : "Não foi possível excluir o vídeo.";
			return false;
		}
	}

	async function baixar(id: string): Promise<void> {
		try {
			const { url } = await api.get<{ url: string; expiraEm: string }>(`/bff/videos/${encodeURIComponent(id)}/download`);
			window.location.assign(url);
		} catch (e) {
			erro.value = e instanceof ErroApi ? e.message : "Não foi possível baixar o arquivo.";
		}
	}

	onScopeDispose(() => {
		ativo = false;
		parar();
	});

	return { itens, pagina, total, totalPaginas, carregando, erro, emAndamento, carregar, irPara, excluir, baixar };
}
