// @vitest-environment nuxt
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "~/app.vue";
import Layout from "~/layouts/default.vue";
import { assentar, endpoint } from "./ajuda";

const { navegar } = vi.hoisted(() => ({ navegar: vi.fn() }));
mockNuxtImport("navigateTo", () => navegar);

beforeEach(() => {
	navegar.mockReset();
	useState("usuario").value = null;
});

describe("layout", () => {
	it("sem sessão não mostra a navegação", async () => {
		const layout = await mountSuspended(Layout, { slots: { default: () => "conteúdo" } });
		expect(layout.find("nav").exists()).toBe(false);
		expect(layout.find("main#conteudo").text()).toBe("conteúdo");
		expect(layout.find("a[href='#conteudo']").text()).toBe("Pular para o conteúdo");
	});

	it("com sessão mostra os links e o botão Sair encerra a sessão", async () => {
		useState("usuario").value = { id: "u1", nome: "Ana", email: "ana@exemplo.com" };
		const sair = endpoint("/bff/auth/sair", "POST", () => null);
		const layout = await mountSuspended(Layout);

		const nav = layout.find("nav[aria-label=Principal]");
		expect(nav.text()).toContain("Meus vídeos");
		expect(nav.text()).toContain("Conta");
		await nav.find("button").trigger("click");
		await assentar();

		expect(sair).toHaveLength(1);
		expect(navegar).toHaveBeenCalledWith("/entrar");
	});

	it("app monta o layout com a página", async () => {
		const app = await mountSuspended(App);
		expect(app.find("header").exists()).toBe(true);
	});
});
