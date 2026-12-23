import { createApp, createRouter, toWebHandler, type EventHandler } from "h3";
import { vi } from "vitest";
import entrar from "../../server/routes/bff/auth/entrar.post";
import cadastro from "../../server/routes/bff/auth/cadastro.post";
import sair from "../../server/routes/bff/auth/sair.post";
import meGet from "../../server/routes/bff/auth/me.get";
import meDelete from "../../server/routes/bff/auth/me.delete";
import videosGet from "../../server/routes/bff/videos/index.get";
import videosPost from "../../server/routes/bff/videos/index.post";
import videoGet from "../../server/routes/bff/videos/[id].get";
import videoDelete from "../../server/routes/bff/videos/[id].delete";
import download from "../../server/routes/bff/videos/[id]/download.get";
import health from "../../server/routes/health.get";

export const AUTH_URL = "http://auth.interno";
export const VIDEO_URL = "http://video.interno";

/** As mesmas rotas que o Nitro monta a partir de server/routes. */
export function criarServidor() {
	vi.stubGlobal("useRuntimeConfig", () => ({ authUrl: `${AUTH_URL}///`, videoUrl: VIDEO_URL }));
	const router = createRouter()
		.post("/bff/auth/entrar", entrar)
		.post("/bff/auth/cadastro", cadastro)
		.post("/bff/auth/sair", sair)
		.get("/bff/auth/me", meGet)
		.delete("/bff/auth/me", meDelete)
		.get("/bff/videos", videosGet)
		.post("/bff/videos", videosPost)
		.get("/bff/videos/:id", videoGet as EventHandler)
		.delete("/bff/videos/:id", videoDelete as EventHandler)
		.get("/bff/videos/:id/download", download as EventHandler)
		.get("/health", health);
	const app = createApp().use(router);
	const handler = toWebHandler(app);
	return (caminho: string, init: RequestInit = {}) => handler(new Request(`http://web.local${caminho}`, init));
}

export type ChamadaServico = { url: URL; method: string; headers: Record<string, string>; body: unknown };

/** fetch falso dos serviços: grava as chamadas e responde com a função dada. */
export function servicosFalsos(responder: (chamada: ChamadaServico) => Response | Promise<Response>) {
	const chamadas: ChamadaServico[] = [];
	const fetchFalso = vi.fn(async (entrada: URL | string, init: RequestInit = {}) => {
		const chamada: ChamadaServico = {
			url: new URL(String(entrada)),
			method: init.method ?? "GET",
			headers: Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>)),
			body: init.body ? JSON.parse(String(init.body)) : undefined,
		};
		chamadas.push(chamada);
		return responder(chamada);
	});
	vi.stubGlobal("fetch", fetchFalso);
	return { chamadas, fetchFalso };
}

export const json = (status: number, corpo: unknown, cabecalhos: Record<string, string> = {}) =>
	new Response(corpo === null ? null : JSON.stringify(corpo), {
		status,
		headers: { "content-type": "application/json", ...cabecalhos },
	});

export const cookieSessao = (token = "token-abc") => ({ cookie: `fiapx_sessao=${token}` });
