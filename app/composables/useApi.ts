import { paraErroApi } from "~/utils/erros";

type Opcoes = {
	query?: Record<string, string | number>;
	/** Em 401, manda para /entrar com o aviso de sessão expirada (padrão). */
	redirecionarSemSessao?: boolean;
};

/**
 * Chamadas ao servidor Nuxt (/bff). No SSR repassa o cookie da página.
 * Erros viram ErroApi com mensagem em português; 401 manda para /entrar?voltar=<rota>&expirou=1.
 */
export function useApi() {
	const requisitar = useRequestFetch();
	const rota = useRoute();

	async function chamar<T>(method: "GET" | "POST" | "DELETE", caminho: string, body?: unknown, opcoes: Opcoes = {}): Promise<T> {
		try {
			return (await requisitar(caminho, { method, body: body as Record<string, unknown> | undefined, query: opcoes.query })) as T;
		} catch (erro) {
			const erroApi = paraErroApi(erro);
			if (erroApi.status === 401 && opcoes.redirecionarSemSessao !== false) {
				useState("usuario").value = null;
				await navigateTo({ path: "/entrar", query: { voltar: rota.fullPath, expirou: "1" } });
			}
			throw erroApi;
		}
	}

	return {
		get: <T>(caminho: string, opcoes?: Opcoes) => chamar<T>("GET", caminho, undefined, opcoes),
		post: <T>(caminho: string, body?: unknown, opcoes?: Opcoes) => chamar<T>("POST", caminho, body, opcoes),
		del: <T = null>(caminho: string, opcoes?: Opcoes) => chamar<T>("DELETE", caminho, undefined, opcoes),
	};
}
