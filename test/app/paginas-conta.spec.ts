// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Cadastro from "~/pages/cadastro.vue";
import Conta from "~/pages/conta.vue";
import Entrar from "~/pages/entrar.vue";
import { assentar, endpoint, erroApi } from "./ajuda";

const { navegar, rotaAtual } = vi.hoisted(() => ({
	navegar: vi.fn(),
	rotaAtual: { path: "/entrar", fullPath: "/entrar", query: {} as Record<string, string> },
}));
mockNuxtImport("navigateTo", () => navegar);
mockNuxtImport("useRoute", () => () => rotaAtual);

const USUARIO = { id: "u1", nome: "Ana Souza", email: "ana@exemplo.com", criadoEm: "2026-12-01T00:00:00Z" };

beforeEach(() => {
	navegar.mockReset();
	rotaAtual.query = {};
	useState("usuario").value = null;
});

const preencher = async (pagina: Awaited<ReturnType<typeof mountSuspended>>, campos: Record<string, string>) => {
	for (const [id, valor] of Object.entries(campos)) await pagina.find(`#${id}`).setValue(valor);
};

describe("preenchimento automático do navegador", () => {
	it.each([
		["cadastro", Cadastro, { nome: "name", email: "email", senha: "new-password" }],
		["entrar", Entrar, { email: "email", senha: "current-password" }],
		["conta", Conta, { confirmacao: "off" }],
	] as const)("%s marca cada campo com o autocomplete certo", async (_nome, pagina, esperado) => {
		if (pagina === Conta) {
			endpoint("/bff/auth/me", "GET", () => USUARIO);
			useState("usuario").value = USUARIO;
		}
		const montada = await mountSuspended(pagina);
		await assentar();
		for (const [id, valor] of Object.entries(esperado)) {
			expect(montada.find(`input#${id}`).attributes("autocomplete")).toBe(valor);
		}
	});
});

describe("cadastro", () => {
	it("mostra os erros de validação sem chamar a API", async () => {
		const chamadas = endpoint("/bff/auth/cadastro", "POST", () => ({}));
		const pagina = await mountSuspended(Cadastro);

		await preencher(pagina, { nome: "A", email: "invalido", senha: "123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(pagina.text()).toContain("O nome precisa ter pelo menos 2 letras.");
		expect(pagina.text()).toContain("Informe um e-mail válido.");
		expect(pagina.text()).toContain("A senha precisa ter pelo menos 8 caracteres.");
		expect(pagina.find("#email").attributes("aria-invalid")).toBe("true");
		expect(pagina.find("#email").attributes("aria-describedby")).toBe("email-erro");
		expect(chamadas).toHaveLength(0);
	});

	it("409: avisa que o e-mail já tem cadastro", async () => {
		endpoint("/bff/auth/cadastro", "POST", (e) => erroApi(e, 409, "EMAIL_JA_CADASTRADO"));
		const pagina = await mountSuspended(Cadastro);

		await preencher(pagina, { nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(pagina.find("[role=alert]").text()).toBe("Este e-mail já tem cadastro.");
		expect(navegar).not.toHaveBeenCalled();
	});

	it("sucesso: cadastra, entra e vai para /videos", async () => {
		const cadastro = endpoint("/bff/auth/cadastro", "POST", () => ({ id: "u1", nome: "Ana", email: "ana@exemplo.com" }));
		const entrar = endpoint("/bff/auth/entrar", "POST", () => null);
		endpoint("/bff/auth/me", "GET", () => USUARIO);
		const pagina = await mountSuspended(Cadastro);

		await preencher(pagina, { nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(cadastro[0].body).toEqual({ nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" });
		expect(entrar[0].body).toEqual({ email: "ana@exemplo.com", senha: "segredo123" });
		expect(useState("usuario").value).toEqual({ id: "u1", nome: "Ana Souza", email: "ana@exemplo.com" });
		expect(navegar).toHaveBeenCalledWith("/videos");
	});
});

describe("entrar", () => {
	it("com voltar=/conta navega para /conta depois do login", async () => {
		rotaAtual.query = { voltar: "/conta" };
		endpoint("/bff/auth/entrar", "POST", () => null);
		endpoint("/bff/auth/me", "GET", () => USUARIO);
		const pagina = await mountSuspended(Entrar);

		await preencher(pagina, { email: "ana@exemplo.com", senha: "segredo123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(navegar).toHaveBeenCalledWith("/conta");
	});

	it("voltar para outro site é ignorado", async () => {
		rotaAtual.query = { voltar: "//evil.com" };
		endpoint("/bff/auth/entrar", "POST", () => null);
		endpoint("/bff/auth/me", "GET", () => USUARIO);
		const pagina = await mountSuspended(Entrar);

		await preencher(pagina, { email: "ana@exemplo.com", senha: "segredo123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(navegar).toHaveBeenCalledWith("/videos");
	});

	it("expirou=1 mostra o aviso de sessão expirada", async () => {
		rotaAtual.query = { expirou: "1" };
		const pagina = await mountSuspended(Entrar);
		expect(pagina.find("[role=status]").text()).toContain("Sua sessão expirou");
	});

	it("credenciais erradas mostram o erro e não navegam", async () => {
		endpoint("/bff/auth/entrar", "POST", (e) => erroApi(e, 401, "CREDENCIAIS_INVALIDAS"));
		const pagina = await mountSuspended(Entrar);

		await preencher(pagina, { email: "ana@exemplo.com", senha: "errada123" });
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(pagina.find("[role=alert]").text()).toBe("E-mail ou senha inválidos.");
		expect(navegar).not.toHaveBeenCalled();
	});

	it("campos vazios não chamam a API", async () => {
		const chamadas = endpoint("/bff/auth/entrar", "POST", () => null);
		const pagina = await mountSuspended(Entrar);
		await pagina.find("form").trigger("submit");
		await assentar();
		expect(pagina.text()).toContain("Informe um e-mail válido.");
		expect(pagina.text()).toContain("Informe a senha.");
		expect(chamadas).toHaveLength(0);
	});
});

describe("conta", () => {
	beforeEach(() => {
		useState("usuario").value = { id: "u1", nome: "Ana Souza", email: "ana@exemplo.com" };
	});

	it("mostra os dados do usuário", async () => {
		const pagina = await mountSuspended(Conta);
		expect(pagina.text()).toContain("Ana Souza");
		expect(pagina.text()).toContain("ana@exemplo.com");
	});

	it("excluir conta exige digitar EXCLUIR, chama DELETE /bff/auth/me e vai para /entrar", async () => {
		const chamadas = endpoint("/bff/auth/me", "DELETE", () => null);
		const pagina = await mountSuspended(Conta);
		const botao = () => pagina.find("form button[type=submit]");

		expect(botao().attributes("disabled")).toBeDefined();
		await pagina.find("#confirmacao").setValue("excluir");
		expect(botao().attributes("disabled")).toBeDefined();
		await pagina.find("form").trigger("submit");
		await assentar();
		expect(chamadas).toHaveLength(0);

		await pagina.find("#confirmacao").setValue("EXCLUIR");
		expect(botao().attributes("disabled")).toBeUndefined();
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(chamadas).toHaveLength(1);
		expect(useState("usuario").value).toBeNull();
		expect(navegar).toHaveBeenCalledWith("/entrar");
	});

	it("erro ao excluir mostra a mensagem e mantém a sessão", async () => {
		endpoint("/bff/auth/me", "DELETE", (e) => erroApi(e, 502, "SERVICO_INDISPONIVEL"));
		const pagina = await mountSuspended(Conta);
		await pagina.find("#confirmacao").setValue("EXCLUIR");
		await pagina.find("form").trigger("submit");
		await assentar();

		expect(pagina.find("[role=alert]").text()).toBe("Serviço indisponível. Tente de novo em instantes.");
		expect(useState("usuario").value).not.toBeNull();
	});

	it("sair chama /bff/auth/sair e vai para /entrar", async () => {
		const chamadas = endpoint("/bff/auth/sair", "POST", () => null);
		const pagina = await mountSuspended(Conta);
		await pagina
			.findAll("button")
			.find((b) => b.text() === "Sair")!
			.trigger("click");
		await assentar();

		expect(chamadas).toHaveLength(1);
		expect(useState("usuario").value).toBeNull();
		expect(navegar).toHaveBeenCalledWith("/entrar");
	});
});
