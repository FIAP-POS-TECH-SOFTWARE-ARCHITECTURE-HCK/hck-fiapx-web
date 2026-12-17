export type Usuario = { id: string; nome: string; email: string };

/** Usuário da sessão atual (dados públicos do /me; o token fica só no cookie httpOnly). */
export function useSessao() {
	const usuario = useState<Usuario | null>("usuario", () => null);
	const api = useApi();

	async function carregar(): Promise<Usuario | null> {
		try {
			const { id, nome, email } = await api.get<Usuario>("/bff/auth/me", { redirecionarSemSessao: false });
			usuario.value = { id, nome, email };
		} catch {
			usuario.value = null;
		}
		return usuario.value;
	}

	async function sair(): Promise<void> {
		await api.post("/bff/auth/sair", undefined, { redirecionarSemSessao: false }).catch(() => undefined);
		usuario.value = null;
		await navigateTo("/entrar");
	}

	return { usuario, carregar, sair };
}
