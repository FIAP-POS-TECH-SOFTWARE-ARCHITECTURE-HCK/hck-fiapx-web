import { randomUUID } from "node:crypto";
import { getQuery, getRequestHeader, getRequestIP, readBody, setResponseHeader, setResponseStatus, type H3Event } from "h3";
import { lerSessao, limparSessao } from "./sessao";

export type Servico = "auth" | "video";

export type OpcoesChamada = {
	method?: "GET" | "POST" | "DELETE";
	body?: unknown;
	query?: Record<string, string>;
	/** Rotas públicas (login e cadastro) não exigem sessão. */
	publica?: boolean;
};

export type RespostaApi = { status: number; corpo: unknown };

export const CABECALHO_CORRELACAO = "x-correlation-id";

const erro = (status: number, codigo: string, mensagem: string, correlacaoId: string): RespostaApi => ({
	status,
	corpo: { statusCode: status, codigo, mensagem, correlacaoId },
});

/** Mesmo correlacaoId para a requisição inteira: vem do gateway ou é gerado aqui. */
export function correlacaoDa(event: H3Event): string {
	const existente = event.context.correlacaoId as string | undefined;
	if (existente) return existente;
	const recebido = getRequestHeader(event, CABECALHO_CORRELACAO);
	const correlacaoId = recebido && /^[\w-]{1,100}$/.test(recebido) ? recebido : randomUUID();
	event.context.correlacaoId = correlacaoId;
	setResponseHeader(event, CABECALHO_CORRELACAO, correlacaoId);
	return correlacaoId;
}

function urlBase(servico: Servico): string {
	const config = useRuntimeConfig();
	return semBarrasNoFim(servico === "auth" ? config.authUrl : config.videoUrl);
}

/** Tira as barras do fim da URL sem regex (a `/\/+$/` pode ter custo quadrático numa sequência longa de barras). */
function semBarrasNoFim(url: string): string {
	let fim = url.length;
	while (fim > 0 && url[fim - 1] === "/") fim--;
	return url.slice(0, fim);
}

function encaminhadoPara(event: H3Event): string | undefined {
	const anterior = getRequestHeader(event, "x-forwarded-for");
	const ip = getRequestIP(event);
	return [anterior, ip].filter(Boolean).join(", ") || undefined;
}

/**
 * Chama auth ou video por dentro do cluster, com o token da sessão, o correlacaoId e o IP do cliente.
 * Devolve status e corpo do serviço sem mudar (formato de erro do contrato). Em 401 do serviço, limpa a sessão.
 */
export async function chamarApi(event: H3Event, servico: Servico, caminho: string, opcoes: OpcoesChamada = {}): Promise<RespostaApi> {
	const correlacaoId = correlacaoDa(event);
	const token = lerSessao(event);
	if (!opcoes.publica && !token) {
		return erro(401, "NAO_AUTENTICADO", "Sessão ausente ou expirada", correlacaoId);
	}

	const cabecalhos: Record<string, string> = { accept: "application/json", [CABECALHO_CORRELACAO]: correlacaoId };
	if (token && !opcoes.publica) cabecalhos.authorization = `Bearer ${token}`;
	if (opcoes.body !== undefined) cabecalhos["content-type"] = "application/json";
	const encaminhado = encaminhadoPara(event);
	if (encaminhado) cabecalhos["x-forwarded-for"] = encaminhado;

	const url = new URL(`${urlBase(servico)}${caminho}`);
	for (const [nome, valor] of Object.entries(opcoes.query ?? {})) url.searchParams.set(nome, valor);

	let resposta: Response;
	try {
		resposta = await fetch(url, {
			method: opcoes.method ?? "GET",
			headers: cabecalhos,
			body: opcoes.body === undefined ? undefined : JSON.stringify(opcoes.body),
			signal: AbortSignal.timeout(15_000),
		});
	} catch {
		return erro(502, "SERVICO_INDISPONIVEL", "Serviço indisponível. Tente de novo em instantes.", correlacaoId);
	}

	if (resposta.status === 401 && !opcoes.publica) limparSessao(event);
	const texto = await resposta.text();
	let corpo: unknown = null;
	if (texto) {
		try {
			corpo = JSON.parse(texto);
		} catch {
			corpo = erro(502, "RESPOSTA_INVALIDA", "Resposta inesperada do serviço", correlacaoId).corpo;
			return { status: 502, corpo };
		}
	}
	return { status: resposta.status, corpo };
}

/** Responde ao navegador com o mesmo status e corpo do serviço. */
export function repassar(event: H3Event, { status, corpo }: RespostaApi): unknown {
	setResponseStatus(event, status);
	return status === 204 ? null : corpo;
}

/** Só os parâmetros de paginação aceitos pela API, como texto. */
export function queryPaginacao(event: H3Event): Record<string, string> {
	const query = getQuery(event);
	const saida: Record<string, string> = {};
	for (const nome of ["pagina", "tamanho"]) {
		const valor = query[nome];
		if (typeof valor === "string" && /^\d{1,4}$/.test(valor)) saida[nome] = valor;
	}
	return saida;
}

/** Corpo JSON da requisição; corpo ausente ou inválido vira objeto vazio (a API valida). */
export async function lerCorpo(event: H3Event): Promise<Record<string, unknown>> {
	try {
		const corpo: unknown = await readBody(event);
		return corpo && typeof corpo === "object" ? (corpo as Record<string, unknown>) : {};
	} catch {
		return {};
	}
}
