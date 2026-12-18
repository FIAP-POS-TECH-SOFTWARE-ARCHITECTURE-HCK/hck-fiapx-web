import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTH_URL, cookieSessao, criarServidor, json, servicosFalsos, VIDEO_URL } from "./app-teste";

const corpoJson = (corpo: unknown): RequestInit => ({
	method: "POST",
	body: JSON.stringify(corpo),
	headers: { "content-type": "application/json" },
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

describe("BFF: sessão", () => {
	it("entrar com credenciais certas: 204, cookie httpOnly e corpo sem o token", async () => {
		const { chamadas } = servicosFalsos(() => json(200, { accessToken: "jwt-secreto", tokenType: "Bearer", expiresIn: 3600 }));
		const chamar = criarServidor();

		const resposta = await chamar("/bff/auth/entrar", corpoJson({ email: "ana@exemplo.com", senha: "segredo123", extra: "x" }));

		expect(resposta.status).toBe(204);
		expect(await resposta.text()).toBe("");
		const cookie = resposta.headers.get("set-cookie") ?? "";
		expect(cookie).toContain("fiapx_sessao=jwt-secreto");
		expect(cookie).toContain("HttpOnly");
		expect(cookie).toContain("Max-Age=3600");
		expect(cookie).toContain("SameSite=Lax");
		expect(cookie).not.toContain("Secure");
		expect(chamadas[0].url.href).toBe(`${AUTH_URL}/api/auth/login`);
		expect(chamadas[0].method).toBe("POST");
		expect(chamadas[0].body).toEqual({ email: "ana@exemplo.com", senha: "segredo123" });
		expect(chamadas[0].headers.authorization).toBeUndefined();
	});

	it("em produção o cookie é Secure", async () => {
		vi.stubEnv("NODE_ENV", "production");
		servicosFalsos(() => json(200, { accessToken: "t", tokenType: "Bearer", expiresIn: 3600 }));
		const resposta = await criarServidor()("/bff/auth/entrar", corpoJson({ email: "a@b.com", senha: "12345678" }));
		expect(resposta.headers.get("set-cookie")).toContain("Secure");
	});

	it("credenciais erradas: 401 do auth repassado sem mudar e sem cookie", async () => {
		const erro = { statusCode: 401, codigo: "CREDENCIAIS_INVALIDAS", mensagem: "E-mail ou senha inválidos", correlacaoId: "c-1" };
		servicosFalsos(() => json(401, erro));

		const resposta = await criarServidor()("/bff/auth/entrar", corpoJson({ email: "ana@exemplo.com", senha: "errada123" }));

		expect(resposta.status).toBe(401);
		expect(await resposta.json()).toEqual(erro);
		expect(resposta.headers.get("set-cookie")).toBeNull();
	});

	it("sair apaga o cookie", async () => {
		const resposta = await criarServidor()("/bff/auth/sair", { method: "POST", headers: cookieSessao() });

		expect(resposta.status).toBe(204);
		expect(resposta.headers.get("set-cookie")).toMatch(/fiapx_sessao=;.*Max-Age=0/);
	});

	it("cadastro é público e repassa o 201", async () => {
		const { chamadas } = servicosFalsos(() => json(201, { id: "u1", nome: "Ana", email: "ana@exemplo.com" }));

		const resposta = await criarServidor()(
			"/bff/auth/cadastro",
			corpoJson({ nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" }),
		);

		expect(resposta.status).toBe(201);
		expect(await resposta.json()).toEqual({ id: "u1", nome: "Ana", email: "ana@exemplo.com" });
		expect(chamadas[0].url.href).toBe(`${AUTH_URL}/api/auth/cadastro`);
		expect(chamadas[0].body).toEqual({ nome: "Ana", email: "ana@exemplo.com", senha: "segredo123" });
	});

	it("cadastro com e-mail repetido repassa o 409", async () => {
		servicosFalsos(() => json(409, { statusCode: 409, codigo: "EMAIL_JA_CADASTRADO", mensagem: "x", correlacaoId: "c" }));
		const resposta = await criarServidor()("/bff/auth/cadastro", corpoJson({ nome: "Ana", email: "a@b.com", senha: "12345678" }));
		expect(resposta.status).toBe(409);
		expect((await resposta.json()).codigo).toBe("EMAIL_JA_CADASTRADO");
	});

	it("me com sessão chama o auth com o token", async () => {
		const { chamadas } = servicosFalsos(() => json(200, { id: "u1", nome: "Ana", email: "a@b.com", criadoEm: "2026-12-01" }));

		const resposta = await criarServidor()("/bff/auth/me", { headers: cookieSessao("tk") });

		expect(resposta.status).toBe(200);
		expect(chamadas[0].url.href).toBe(`${AUTH_URL}/api/auth/me`);
		expect(chamadas[0].headers.authorization).toBe("Bearer tk");
	});

	it("excluir a conta encerra a sessão", async () => {
		const { chamadas } = servicosFalsos(() => new Response(null, { status: 204 }));

		const resposta = await criarServidor()("/bff/auth/me", { method: "DELETE", headers: cookieSessao() });

		expect(resposta.status).toBe(204);
		expect(chamadas[0].method).toBe("DELETE");
		expect(resposta.headers.get("set-cookie")).toMatch(/fiapx_sessao=;/);
	});

	it("excluir a conta com erro mantém a sessão", async () => {
		servicosFalsos(() => json(500, { statusCode: 500, codigo: "ERRO_INTERNO", mensagem: "x", correlacaoId: "c" }));
		const resposta = await criarServidor()("/bff/auth/me", { method: "DELETE", headers: cookieSessao() });
		expect(resposta.status).toBe(500);
		expect(resposta.headers.get("set-cookie")).toBeNull();
	});
});

describe("BFF: vídeos", () => {
	it("sem cookie: 401 sem chamar o video", async () => {
		const { fetchFalso } = servicosFalsos(() => json(200, {}));

		const resposta = await criarServidor()("/bff/videos");

		expect(resposta.status).toBe(401);
		const corpo = await resposta.json();
		expect(corpo).toMatchObject({ statusCode: 401, codigo: "NAO_AUTENTICADO" });
		expect(corpo.correlacaoId).toBe(resposta.headers.get("x-correlation-id"));
		expect(fetchFalso).not.toHaveBeenCalled();
	});

	it("com cookie: chama o video com Bearer, correlacaoId, X-Forwarded-For e só a paginação válida", async () => {
		const lista = { itens: [], pagina: 2, tamanho: 20, total: 0 };
		const { chamadas } = servicosFalsos(() => json(200, lista));

		const resposta = await criarServidor()("/bff/videos?pagina=2&tamanho=20&outro=1&pagina2=x", {
			headers: { ...cookieSessao("tk-1"), "x-correlation-id": "corr-123", "x-forwarded-for": "203.0.113.7" },
		});

		expect(resposta.status).toBe(200);
		expect(await resposta.json()).toEqual(lista);
		expect(resposta.headers.get("cache-control")).toBeNull();
		expect(resposta.headers.get("x-correlation-id")).toBe("corr-123");
		const [chamada] = chamadas;
		expect(chamada.url.origin + chamada.url.pathname).toBe(`${VIDEO_URL}/api/videos`);
		expect(Object.fromEntries(chamada.url.searchParams)).toEqual({ pagina: "2", tamanho: "20" });
		expect(chamada.headers.authorization).toBe("Bearer tk-1");
		expect(chamada.headers["x-correlation-id"]).toBe("corr-123");
		expect(chamada.headers["x-forwarded-for"]).toContain("203.0.113.7");
	});

	it("gera um correlacaoId quando o recebido é inválido", async () => {
		const { chamadas } = servicosFalsos(() => json(200, { itens: [] }));
		const resposta = await criarServidor()("/bff/videos?pagina=abc", {
			headers: { ...cookieSessao(), "x-correlation-id": "<script>" },
		});
		const gerado = resposta.headers.get("x-correlation-id");
		expect(gerado).toMatch(/^[0-9a-f-]{36}$/);
		expect(chamadas[0].headers["x-correlation-id"]).toBe(gerado);
		expect(chamadas[0].url.searchParams.has("pagina")).toBe(false);
	});

	it("401 do video: responde 401 e apaga o cookie", async () => {
		servicosFalsos(() => json(401, { statusCode: 401, codigo: "TOKEN_INVALIDO", mensagem: "x", correlacaoId: "c" }));

		const resposta = await criarServidor()("/bff/videos", { headers: cookieSessao() });

		expect(resposta.status).toBe(401);
		expect(resposta.headers.get("set-cookie")).toMatch(/fiapx_sessao=;.*Max-Age=0/);
	});

	it("registrar vídeo repassa só os campos do contrato e devolve o POST pré-assinado", async () => {
		const criado = {
			videoId: "v1",
			status: "AGUARDANDO_UPLOAD",
			upload: { url: "https://s3/bucket", campos: { key: "uploads/u/v1.mp4" } },
		};
		const { chamadas } = servicosFalsos(() => json(201, criado));

		const resposta = await criarServidor()("/bff/videos", {
			...corpoJson({ nomeArquivo: "a.mp4", tamanhoBytes: 10, contentType: "video/mp4", usuarioId: "outro" }),
			headers: { "content-type": "application/json", ...cookieSessao() },
		});

		expect(resposta.status).toBe(201);
		expect(await resposta.json()).toEqual(criado);
		expect(chamadas[0].body).toEqual({ nomeArquivo: "a.mp4", tamanhoBytes: 10, contentType: "video/mp4" });
	});

	it("registrar vídeo com corpo inválido manda objeto vazio para a API validar", async () => {
		const { chamadas } = servicosFalsos(() => json(400, { statusCode: 400, codigo: "VALIDACAO", mensagem: "x", correlacaoId: "c" }));
		const resposta = await criarServidor()("/bff/videos", {
			method: "POST",
			body: "não é json",
			headers: { "content-type": "application/json", ...cookieSessao() },
		});
		expect(resposta.status).toBe(400);
		expect(chamadas[0].body).toEqual({});
	});

	it.each([
		["GET", "/bff/videos/v%2F1", "/api/videos/v%2F1"],
		["DELETE", "/bff/videos/v1", "/api/videos/v1"],
		["GET", "/bff/videos/v1/download", "/api/videos/v1/download"],
	])("%s %s chama %s", async (method, rota, esperado) => {
		const { chamadas } = servicosFalsos(() => (method === "DELETE" ? new Response(null, { status: 204 }) : json(200, { ok: true })));

		const resposta = await criarServidor()(rota, { method, headers: cookieSessao() });

		expect(resposta.status).toBe(method === "DELETE" ? 204 : 200);
		expect(chamadas[0].method).toBe(method);
		expect(chamadas[0].url.pathname).toBe(esperado);
	});

	it("erro 409 do video é repassado sem mudar", async () => {
		const erro = { statusCode: 409, codigo: "VIDEO_EM_PROCESSAMENTO", mensagem: "x", correlacaoId: "c" };
		servicosFalsos(() => json(409, erro));
		const resposta = await criarServidor()("/bff/videos/v1", { method: "DELETE", headers: cookieSessao() });
		expect(resposta.status).toBe(409);
		expect(await resposta.json()).toEqual(erro);
	});

	it("serviço fora do ar: 502 SERVICO_INDISPONIVEL", async () => {
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
		const resposta = await criarServidor()("/bff/videos", { headers: cookieSessao() });
		expect(resposta.status).toBe(502);
		expect((await resposta.json()).codigo).toBe("SERVICO_INDISPONIVEL");
	});

	it("resposta que não é JSON: 502 RESPOSTA_INVALIDA", async () => {
		servicosFalsos(() => new Response("<html>gateway</html>", { status: 200 }));
		const resposta = await criarServidor()("/bff/videos", { headers: cookieSessao() });
		expect(resposta.status).toBe(502);
		expect((await resposta.json()).codigo).toBe("RESPOSTA_INVALIDA");
	});
});

describe("health", () => {
	it("responde ok", async () => {
		const resposta = await criarServidor()("/health");
		expect(await resposta.json()).toEqual({ status: "ok" });
	});
});
