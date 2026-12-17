import tailwindcss from "@tailwindcss/vite";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
	compatibilityDate: "2026-12-01",
	devtools: { enabled: false },
	css: ["~/assets/css/main.css"],
	vite: { plugins: [tailwindcss()] },
	typescript: { strict: true },
	app: {
		head: {
			htmlAttrs: { lang: "pt-BR" },
			title: "FIAP X",
			meta: [
				{ name: "viewport", content: "width=device-width, initial-scale=1" },
				{ name: "description", content: "Envie vídeos e baixe os frames em um arquivo .zip" },
			],
		},
	},
	// Endereços internos do cluster; no navegador só existe o que está em "public".
	// Sobrescritos em runtime por NUXT_AUTH_URL, NUXT_VIDEO_URL e NUXT_PUBLIC_TAMANHO_MAXIMO_BYTES.
	runtimeConfig: {
		authUrl: "http://localhost:3001",
		videoUrl: "http://localhost:3002",
		public: {
			tamanhoMaximoBytes: 524_288_000,
		},
	},
	nitro: {
		routeRules: {
			"/bff/**": { headers: { "cache-control": "no-store" } },
		},
	},
});
