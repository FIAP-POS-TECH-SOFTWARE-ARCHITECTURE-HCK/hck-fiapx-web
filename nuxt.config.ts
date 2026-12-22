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
	// Sobrescritos em runtime por NUXT_AUTH_URL, NUXT_VIDEO_URL, NUXT_HSTS, NUXT_CSP_CONEXOES e
	// NUXT_PUBLIC_TAMANHO_MAXIMO_BYTES.
	runtimeConfig: {
		authUrl: "http://localhost:3001",
		videoUrl: "http://localhost:3002",
		// HSTS só atrás de HTTPS (homolog e prod).
		hsts: false,
		// Origens do envio direto do navegador (POST pré-assinado do S3), na CSP connect-src.
		cspConexoes: "https://*.s3.amazonaws.com https://*.s3.us-east-1.amazonaws.com",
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
