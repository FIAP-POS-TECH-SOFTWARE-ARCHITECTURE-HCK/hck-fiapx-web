import { defineConfig, devices } from "@playwright/test";

// E2E contra o ambiente local completo (npm run e2e:ambiente). Não sobe nada sozinho.
export default defineConfig({
	testDir: "./e2e",
	timeout: 180_000,
	expect: { timeout: 10_000 },
	retries: 0,
	workers: 1,
	reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
	use: {
		baseURL: process.env.E2E_URL ?? "http://localhost:3000",
		trace: "retain-on-failure",
		acceptDownloads: true,
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
