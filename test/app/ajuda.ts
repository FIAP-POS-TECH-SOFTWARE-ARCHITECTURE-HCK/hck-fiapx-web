import { readBody, setResponseStatus, type H3Event } from "h3";
import { registerEndpoint } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";

export type Registro = { method: string; body?: unknown; query?: Record<string, string> };

/** Registra um endpoint falso do /bff e devolve as chamadas recebidas. */
export function endpoint(caminho: string, method: "GET" | "POST" | "DELETE", responder: (event: H3Event) => unknown) {
	const chamadas: Registro[] = [];
	registerEndpoint(caminho, {
		method,
		handler: async (event: H3Event) => {
			const body = method === "GET" ? undefined : await readBody(event).catch(() => undefined);
			const url = new URL(event.path, "http://x");
			chamadas.push({ method, body, query: Object.fromEntries(url.searchParams) });
			return responder(event);
		},
	});
	return chamadas;
}

/** Responde como o BFF: status do serviço e corpo de erro do contrato. */
export function erroApi(event: H3Event, statusCode: number, codigo: string, mensagem = "erro") {
	setResponseStatus(event, statusCode);
	return { statusCode, codigo, mensagem, correlacaoId: "c-1" };
}

export const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Deixa as chamadas ao /bff falso (fetch local, assíncrono) e as atualizações do Vue terminarem. */
export async function assentar(): Promise<void> {
	for (let i = 0; i < 10; i++) {
		await flushPromises();
		await esperar(5);
	}
}
