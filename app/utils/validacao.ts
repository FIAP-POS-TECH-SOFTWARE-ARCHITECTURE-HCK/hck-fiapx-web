import { z } from "zod";

export const esquemaEntrar = z.object({
	email: z.string().trim().email("Informe um e-mail válido."),
	senha: z.string().min(1, "Informe a senha."),
});

export const esquemaCadastro = z.object({
	nome: z.string().trim().min(2, "O nome precisa ter pelo menos 2 letras.").max(100, "O nome pode ter no máximo 100 caracteres."),
	email: z.string().trim().email("Informe um e-mail válido."),
	senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres.").max(72, "A senha pode ter no máximo 72 caracteres."),
});

export type ErrosFormulario = Partial<Record<string, string>>;

/** Valida e devolve os dados ou a primeira mensagem de erro de cada campo. */
export function validar<T>(esquema: z.ZodType<T>, dados: unknown): { ok: true; dados: T } | { ok: false; erros: ErrosFormulario } {
	const resultado = esquema.safeParse(dados);
	if (resultado.success) return { ok: true, dados: resultado.data };
	const erros: ErrosFormulario = {};
	for (const problema of resultado.error.issues) {
		const campo = String(problema.path[0] ?? "formulario");
		erros[campo] ??= problema.message;
	}
	return { ok: false, erros };
}

/** Só aceita caminhos internos ("/videos"), nunca "//outro-site" ou URL absoluta. */
export function destinoSeguro(voltar: unknown, padrao = "/videos"): string {
	return typeof voltar === "string" && /^\/(?![/\\])/.test(voltar) ? voltar : padrao;
}
