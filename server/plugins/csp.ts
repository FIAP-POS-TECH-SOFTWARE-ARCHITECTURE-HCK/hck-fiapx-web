import { randomBytes } from "node:crypto";
import { setResponseHeader, type H3Event } from "h3";
import { aplicarNonce, politicaDeConteudo } from "../utils/cabecalhos";

type HtmlRenderizado = { head: string[]; bodyPrepend: string[]; body: string[]; bodyAppend: string[] };

/** Gera um nonce por página, aplica nos scripts do HTML e troca a CSP da resposta pela das páginas. */
export function aoRenderizarHtml(html: HtmlRenderizado, { event }: { event: H3Event }) {
	const nonce = randomBytes(16).toString("base64");
	for (const parte of ["head", "bodyPrepend", "body", "bodyAppend"] as const) {
		html[parte] = html[parte].map((trecho) => aplicarNonce(trecho, nonce));
	}
	const { cspConexoes } = useRuntimeConfig(event);
	setResponseHeader(event, "content-security-policy", politicaDeConteudo({ nonce, conexoes: String(cspConexoes ?? "") }));
}

export default defineNitroPlugin((nitroApp) => {
	nitroApp.hooks.hook("render:html", aoRenderizarHtml);
	// Não anuncia o framework.
	nitroApp.hooks.hook("render:response", (response) => {
		delete response.headers?.["x-powered-by"];
	});
});
