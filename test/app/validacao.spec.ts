// @vitest-environment nuxt
import { describe, expect, it } from "vitest";
import { ErroApi, paraErroApi } from "~/utils/erros";
import { destinoSeguro, esquemaCadastro, validar } from "~/utils/validacao";

describe("validar cadastro", () => {
	it("aponta nome curto, e-mail inválido e senha curta", () => {
		const resultado = validar(esquemaCadastro, { nome: "A", email: "x", senha: "123" });
		expect(resultado).toEqual({
			ok: false,
			erros: {
				nome: "O nome precisa ter pelo menos 2 letras.",
				email: "Informe um e-mail válido.",
				senha: "A senha precisa ter pelo menos 8 caracteres.",
			},
		});
	});

	it("aceita dados válidos e tira espaços das pontas", () => {
		expect(validar(esquemaCadastro, { nome: " Ana ", email: " ana@exemplo.com ", senha: "segredo123" })).toEqual({
			ok: true,
			dados: { nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" },
		});
	});
});

describe("destinoSeguro", () => {
	it.each([
		["/conta", "/conta"],
		["/videos?pagina=2", "/videos?pagina=2"],
		["//evil.com", "/videos"],
		["/\\evil.com", "/videos"],
		["https://evil.com", "/videos"],
		[undefined, "/videos"],
		[["/conta"], "/videos"],
	])("%p → %p", (voltar, esperado) => {
		expect(destinoSeguro(voltar)).toBe(esperado);
	});
});

describe("paraErroApi", () => {
	it("usa a mensagem em português do código", () => {
		const erro = paraErroApi({ statusCode: 409, data: { codigo: "EMAIL_JA_CADASTRADO", mensagem: "conflict" } });
		expect(erro).toBeInstanceOf(ErroApi);
		expect(erro).toMatchObject({ status: 409, codigo: "EMAIL_JA_CADASTRADO", message: "Este e-mail já tem cadastro." });
	});

	it("usa a mensagem do serviço quando o código não é conhecido", () => {
		expect(paraErroApi({ statusCode: 400, data: { codigo: "TAMANHO_EXCEDIDO", mensagem: "Arquivo grande demais" } }).message).toBe(
			"Arquivo grande demais",
		);
	});

	it("429 sem corpo vira muitas tentativas e falha de rede vira serviço indisponível", () => {
		expect(paraErroApi({ status: 429 }).codigo).toBe("MUITAS_TENTATIVAS");
		expect(paraErroApi(new Error("rede")).codigo).toBe("SERVICO_INDISPONIVEL");
		expect(paraErroApi({ statusCode: 500, data: {} }).message).toBe("Algo deu errado. Tente de novo.");
	});
});
