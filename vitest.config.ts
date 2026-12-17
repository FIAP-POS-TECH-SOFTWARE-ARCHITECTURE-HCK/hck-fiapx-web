import { defineVitestProject } from "@nuxt/test-utils/config";
import { defineConfig } from "vitest/config";

// Dois projetos: o servidor (BFF, ambiente node) e a aplicação Vue (ambiente nuxt com happy-dom).
export default defineConfig({
	test: {
		projects: [
			{ test: { name: "servidor", include: ["test/server/**/*.spec.ts"], environment: "node" } },
			await defineVitestProject({
				test: {
					name: "app",
					include: ["test/app/**/*.spec.ts"],
					environment: "nuxt",
					environmentOptions: { nuxt: { domEnvironment: "happy-dom" } },
				},
			}),
		],
		coverage: {
			provider: "v8",
			include: ["app/**/*.{ts,vue}", "server/**/*.ts"],
			reporter: ["text", "text-summary", "lcov", "json-summary"],
			reportsDirectory: "coverage",
			thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
		},
	},
});
