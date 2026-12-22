import { createApp, createRouter, eventHandler, toWebHandler } from "h3";
import { afterEach, describe, expect, it, vi } from "vitest";
import { aplicarNonce, cabecalhosSeguranca, politicaDeConteudo } from "../../server/utils/cabecalhos";
import cabecalhos from "../../server/middleware/cabecalhos";
import { aoRenderizarHtml } from "../../server/plugins/csp";

// Auto-import do Nitro, que só devolve a função do plugin (o Vitest roda isto antes dos imports).
vi.hoisted(() => {
	(globalThis as Record<string, unknown>).defineNitroPlugin = <T>(plugin: T) => plugin;
});

const S3 = "https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com";

function servidor(config: Record<string, unknown>) {
	vi.stubGlobal("useRuntimeConfig", () => config);
	const router = createRouter().get(
		"/health",
		eventHandler(() => ({ status: "ok" })),
	);
	const handler = toWebHandler(createApp().use(cabecalhos).use(router));
	return (caminho: string) => handler(new Request(`http://web.local${caminho}`));
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("cabeçalhos de segurança", () => {
	it("respondem em toda requisição, com CSP restrita fora das páginas", async () => {
		const res = await servidor({ hsts: false, cspConexoes: S3 })("/health");

		expect(res.status).toBe(200);
		expect(res.headers.get("x-content-type-options")).toBe("nosniff");
		expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
		expect(res.headers.get("x-frame-options")).toBe("DENY");
		expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'");
		expect(res.headers.get("strict-transport-security")).toBeNull();
	});

	it("incluem HSTS quando ligado (fora do local)", async () => {
		const res = await servidor({ hsts: true, cspConexoes: S3 })("/health");

		expect(res.headers.get("strict-transport-security")).toBe("max-age=31536000; includeSubDomains");
	});

	it("aceitam hsts vindo de variável de ambiente como texto", () => {
		expect(cabecalhosSeguranca({ hsts: "true" })["strict-transport-security"]).toBeDefined();
		expect(cabecalhosSeguranca({ hsts: "false" })["strict-transport-security"]).toBeUndefined();
	});
});

describe("CSP das páginas", () => {
	it("permite só o próprio site, o nonce da resposta e o bucket para o envio", () => {
		const csp = politicaDeConteudo({ nonce: "abc123", conexoes: S3 });

		expect(csp).toContain("default-src 'self'");
		expect(csp).toContain("script-src 'self' 'nonce-abc123'");
		expect(csp).toContain(`connect-src 'self' ${S3}`);
		expect(csp).toContain("frame-ancestors 'none'");
		expect(csp).toContain("object-src 'none'");
		expect(csp).toContain("base-uri 'self'");
		expect(csp).toContain("form-action 'self'");
		expect(csp).not.toContain("unsafe-eval");
		expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
	});

	it("ignora espaços extras na lista de conexões", () => {
		expect(politicaDeConteudo({ nonce: "n", conexoes: "  http://localhost:4566   https://b.s3.amazonaws.com " })).toContain(
			"connect-src 'self' http://localhost:4566 https://b.s3.amazonaws.com;",
		);
	});

	it("coloca o nonce em todo <script>, sem duplicar", () => {
		const html = '<script type="importmap">{}</script><script>window.__NUXT__={}</script><script nonce="x">a</script><scripts>';

		expect(aplicarNonce(html, "n1")).toBe(
			'<script nonce="n1" type="importmap">{}</script><script nonce="n1">window.__NUXT__={}</script><script nonce="x">a</script><scripts>',
		);
	});

	it("no render da página: nonce nos scripts e CSP com o mesmo nonce na resposta", async () => {
		vi.stubGlobal("useRuntimeConfig", () => ({ cspConexoes: S3 }));
		const html = {
			head: ['<script type="importmap">{}</script>'],
			bodyPrepend: [],
			body: ["<div></div>"],
			bodyAppend: ["<script>window.__NUXT__={}</script>"],
		};
		let csp = "";
		const handler = toWebHandler(
			createApp().use(
				eventHandler((event) => {
					aoRenderizarHtml(html, { event });
					csp = event.node.res.getHeader("content-security-policy") as string;
					return "ok";
				}),
			),
		);

		await handler(new Request("http://web.local/entrar"));

		const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
		expect(nonce).toMatch(/^[A-Za-z0-9+/=]{20,}$/);
		expect(html.head[0]).toBe(`<script nonce="${nonce}" type="importmap">{}</script>`);
		expect(html.bodyAppend[0]).toBe(`<script nonce="${nonce}">window.__NUXT__={}</script>`);
		expect(html.body[0]).toBe("<div></div>");
	});

	it("gera um nonce diferente a cada página", async () => {
		vi.stubGlobal("useRuntimeConfig", () => ({ cspConexoes: S3 }));
		const nonces: string[] = [];
		const handler = toWebHandler(
			createApp().use(
				eventHandler((event) => {
					aoRenderizarHtml({ head: [], bodyPrepend: [], body: [], bodyAppend: [] }, { event });
					nonces.push(/'nonce-([^']+)'/.exec(event.node.res.getHeader("content-security-policy") as string)![1]!);
					return "ok";
				}),
			),
		);

		await handler(new Request("http://web.local/"));
		await handler(new Request("http://web.local/"));

		expect(nonces[0]).not.toBe(nonces[1]);
	});
});
