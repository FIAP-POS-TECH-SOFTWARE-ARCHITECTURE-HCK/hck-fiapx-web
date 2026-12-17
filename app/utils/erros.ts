/** Erro das APIs (formato do contrato), com a mensagem pronta para mostrar. */
export class ErroApi extends Error {
	constructor(
		readonly status: number,
		readonly codigo: string,
		mensagem: string,
	) {
		super(mensagem);
		this.name = "ErroApi";
	}
}

const MENSAGENS: Record<string, string> = {
	CREDENCIAIS_INVALIDAS: "E-mail ou senha inválidos.",
	EMAIL_JA_CADASTRADO: "Este e-mail já tem cadastro.",
	MUITAS_TENTATIVAS: "Muitas tentativas. Aguarde um minuto e tente de novo.",
	SERVICO_INDISPONIVEL: "Serviço indisponível. Tente de novo em instantes.",
	VIDEO_EM_PROCESSAMENTO: "O vídeo está sendo processado. Tente excluir quando terminar.",
	VIDEO_NAO_CONCLUIDO: "O vídeo ainda não está pronto para download.",
	VIDEO_NAO_ENCONTRADO: "Vídeo não encontrado.",
};

/** Monta o ErroApi a partir do erro do $fetch, com uma mensagem em português para o usuário. */
export function paraErroApi(erro: unknown): ErroApi {
	const resposta = erro as { statusCode?: number; status?: number; data?: { codigo?: string; mensagem?: string } };
	const status = resposta?.statusCode ?? resposta?.status ?? 0;
	const codigo = resposta?.data?.codigo ?? (status === 429 ? "MUITAS_TENTATIVAS" : status === 0 ? "SERVICO_INDISPONIVEL" : "ERRO");
	const mensagem = MENSAGENS[codigo] ?? resposta?.data?.mensagem ?? "Algo deu errado. Tente de novo.";
	return new ErroApi(status, codigo, mensagem);
}
