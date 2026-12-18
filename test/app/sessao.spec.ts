// @vitest-environment nuxt
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import autenticado from "~/middleware/autenticado.global";
import { ErroApi } from "~/utils/erros";
import { endpoint, erroApi } from "./ajuda";

const { navegar, rotaAtual } = vi.hoisted(() => ({
	navegar: vi.fn((destino: unknown) => destino),
	rotaAtual: { path: "/videos", fullPath: "/videos?pagina=2", query: {} },
}));
mockNuxtImport("navigateTo", () => navegar);
mockNuxtImport("useRoute", () => () => rotaAtual);

const USUARIO = { id: "u1", nome: "Ana", email: "ana@exemplo.com" };
const rota = (path: string, fullPath = path) => ({ path, fullPath }) as never;
const executar = (path: string, fullPath?: string) =>
	(autenticado as (to: never, from: never) => unknown)(rota(path, fullPath), rota("/"));

beforeEach(() => {
	navegar.mockClear();
	useState("usuario").value = null;
});

describe("middleware de autenticação", () => {
	it("bloqueia /videos sem sessão e guarda a rota para voltar", async () => {
		endpoint("/bff/auth/me", "GET", (e) => erroApi(e, 401, "NAO_AUTENTICADO"));
		await executar("/videos", "/videos?pagina=2");
		expect(navegar).toHaveBeenCalledWith({ path: "/entrar", query: { voltar: "/videos?pagina=2" } });
	});

	it("/ sem sessão vai para /entrar e com sessão vai para /videos", async () => {
		endpoint("/bff/auth/me", "GET", (e) => erroApi(e, 401, "NAO_AUTENTICADO"));
		await executar("/");
		expect(navegar).toHaveBeenLastCalledWith("/entrar");

		useState("usuario").value = USUARIO;
		await executar("/");
		expect(navegar).toHaveBeenLastCalledWith("/videos");
	});

	it("libera /entrar sem sessão e manda para /videos quem já está logado", async () => {
		endpoint("/bff/auth/me", "GET", (e) => erroApi(e, 401, "NAO_AUTENTICADO"));
		expect(await executar("/entrar")).toBeUndefined();
		expect(navegar).not.toHaveBeenCalled();

		useState("usuario").value = USUARIO;
		await executar("/cadastro");
		expect(navegar).toHaveBeenCalledWith("/videos");
	});

	it("carrega a sessão pelo /me e libera a página", async () => {
		endpoint("/bff/auth/me", "GET", () => ({ ...USUARIO, criadoEm: "2026-12-01" }));
		expect(await executar("/conta")).toBeUndefined();
		expect(useState("usuario").value).toEqual(USUARIO);
	});
});

describe("useApi", () => {
	it("401 manda para /entrar com voltar e expirou, limpa o usuário e lança", async () => {
		useState("usuario").value = USUARIO;
		endpoint("/bff/videos", "GET", (e) => erroApi(e, 401, "TOKEN_INVALIDO"));

		await expect(useApi().get("/bff/videos")).rejects.toBeInstanceOf(ErroApi);

		expect(navegar).toHaveBeenCalledWith({ path: "/entrar", query: { voltar: "/videos?pagina=2", expirou: "1" } });
		expect(useState("usuario").value).toBeNull();
	});

	it("401 com redirecionamento desligado só lança", async () => {
		endpoint("/bff/auth/me", "GET", (e) => erroApi(e, 401, "NAO_AUTENTICADO"));
		await expect(useApi().get("/bff/auth/me", { redirecionarSemSessao: false })).rejects.toMatchObject({ status: 401 });
		expect(navegar).not.toHaveBeenCalled();
	});

	it("outros erros viram ErroApi sem navegar", async () => {
		endpoint("/bff/videos/v1", "DELETE", (e) => erroApi(e, 409, "VIDEO_EM_PROCESSAMENTO"));
		await expect(useApi().del("/bff/videos/v1")).rejects.toMatchObject({ status: 409, codigo: "VIDEO_EM_PROCESSAMENTO" });
		expect(navegar).not.toHaveBeenCalled();
	});

	it("sair ignora falha do servidor e vai para /entrar", async () => {
		useState("usuario").value = USUARIO;
		endpoint("/bff/auth/sair", "POST", (e) => erroApi(e, 502, "SERVICO_INDISPONIVEL"));
		await useSessao().sair();
		expect(useState("usuario").value).toBeNull();
		expect(navegar).toHaveBeenCalledWith("/entrar");
	});
});
