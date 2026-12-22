import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { entradasDoZip } from "./zip";

const FIXTURES = fileURLToPath(new URL("./fixtures", import.meta.url));
const VIDEO_A = "video-3s.mp4";
const VIDEO_B = "video-3s-b.mp4";
const TEXTO = "texto-renomeado.mp4";
const MAILPIT = process.env.E2E_MAILPIT_URL ?? "http://localhost:8025";

const itemDaLista = (pagina: Page, nome: string) =>
	pagina
		.locator("#titulo-lista")
		.locator("..")
		.locator("li")
		.filter({ has: pagina.getByTitle(nome, { exact: true }) });

test.beforeAll(() => {
	for (const nome of [VIDEO_A, VIDEO_B, TEXTO]) {
		if (!existsSync(join(FIXTURES, nome))) throw new Error(`Fixture ${nome} ausente: rode npm run e2e:fixtures`);
	}
});

test("cadastro, envio de vídeos, status, download, exclusão e saída", async ({ page }) => {
	const email = `e2e-${Date.now()}@exemplo.com`;
	const senha = "senha-e2e-123";
	// Qualquer bloqueio da CSP (script, estilo ou envio ao S3) aparece como erro no console.
	const violacoesCsp: string[] = [];
	page.on("console", (msg) => {
		if (msg.type() === "error" && /Content Security Policy/i.test(msg.text())) violacoesCsp.push(msg.text());
	});

	// 1) cadastro (entra automaticamente) e saída
	const resposta = await page.goto("/cadastro");
	const cabecalhos = resposta!.headers();
	expect(cabecalhos["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+'/);
	expect(cabecalhos["content-security-policy"]).toContain("frame-ancestors 'none'");
	expect(cabecalhos["x-content-type-options"]).toBe("nosniff");
	expect(cabecalhos["referrer-policy"]).toBe("strict-origin-when-cross-origin");
	expect(cabecalhos["x-powered-by"]).toBeUndefined();
	await page.getByLabel("Nome").fill("Pessoa do Teste");
	await page.getByLabel("E-mail").fill(email);
	await page.getByLabel("Senha").fill(senha);
	await page.getByRole("button", { name: "Criar conta" }).click();
	await expect(page).toHaveURL(/\/videos$/);
	await page.getByRole("navigation", { name: "Principal" }).getByRole("button", { name: "Sair" }).click();
	await expect(page).toHaveURL(/\/entrar$/);

	// 2) entrar
	await page.getByLabel("E-mail").fill(email);
	await page.getByLabel("Senha").fill(senha);
	await page.getByRole("button", { name: "Entrar" }).click();
	await expect(page).toHaveURL(/\/videos$/);
	await expect(page.getByText("Nenhum vídeo enviado ainda.")).toBeVisible();

	// 3) envio de 2 vídeos e 1 texto renomeado para .mp4
	await page.locator("#seletor-videos").setInputFiles([VIDEO_A, VIDEO_B, TEXTO].map((nome) => join(FIXTURES, nome)));
	await expect(page.getByRole("list", { name: "Envios" }).locator("li[data-estado=enviado]")).toHaveCount(3, { timeout: 30_000 });

	// 4) em até 90 s: os 2 vídeos prontos e o texto com falha
	await expect(itemDaLista(page, VIDEO_A).getByText("Pronto", { exact: true })).toBeVisible({ timeout: 90_000 });
	await expect(itemDaLista(page, VIDEO_B).getByText("Pronto", { exact: true })).toBeVisible({ timeout: 90_000 });
	const itemTexto = itemDaLista(page, TEXTO);
	await expect(itemTexto.getByText("Falhou", { exact: true })).toBeVisible({ timeout: 90_000 });
	await expect(itemTexto).toContainText("não é um vídeo reconhecido");

	// 5) download do zip com 3 frames (vídeo de 3 s a 1 frame por segundo)
	const [download] = await Promise.all([
		page.waitForEvent("download"),
		itemDaLista(page, VIDEO_A)
			.getByRole("button", { name: `Baixar frames de ${VIDEO_A}` })
			.click(),
	]);
	expect(download.suggestedFilename()).toBe("video-3s-frames.zip");
	const caminhoZip = join(test.info().outputDir, "frames.zip");
	await download.saveAs(caminhoZip);
	expect(entradasDoZip(caminhoZip)).toBe(3);

	// e-mail de falha no Mailpit
	await expect
		.poll(
			async () => {
				const resposta = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
				const { messages } = (await resposta.json()) as { messages: { Subject: string }[] };
				return messages.map((m) => m.Subject);
			},
			{ timeout: 30_000 },
		)
		.toContain(`Não conseguimos processar o vídeo "${TEXTO}"`);

	// 6) exclusão de 1 vídeo
	page.once("dialog", (dialogo) => void dialogo.accept());
	await itemTexto.getByRole("button", { name: `Excluir ${TEXTO}` }).click();
	await expect(page.getByText(`"${TEXTO}" foi excluído.`)).toBeVisible();
	await expect(itemDaLista(page, TEXTO)).toHaveCount(0);
	await expect(itemDaLista(page, VIDEO_A)).toHaveCount(1);

	// 7) saída
	await page.getByRole("navigation", { name: "Principal" }).getByRole("button", { name: "Sair" }).click();
	await expect(page).toHaveURL(/\/entrar$/);
	await page.goto("/videos");
	await expect(page).toHaveURL(/\/entrar\?voltar=(%2F|\/)videos$/);

	expect(violacoesCsp).toEqual([]);
});
