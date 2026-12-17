const PAGINAS_PUBLICAS = new Set(["/entrar", "/cadastro"]);

/** Sem sessão, só /entrar e /cadastro. Com sessão, "/" e as páginas públicas levam para /videos. */
export default defineNuxtRouteMiddleware(async (to) => {
	const { usuario, carregar } = useSessao();
	const logado = usuario.value ?? (await carregar());

	if (PAGINAS_PUBLICAS.has(to.path)) {
		return logado ? navigateTo("/videos") : undefined;
	}
	if (!logado) {
		return navigateTo(to.path === "/" ? "/entrar" : { path: "/entrar", query: { voltar: to.fullPath } });
	}
	if (to.path === "/") return navigateTo("/videos");
});
