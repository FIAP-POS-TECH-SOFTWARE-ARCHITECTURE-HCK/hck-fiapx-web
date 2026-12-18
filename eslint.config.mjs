// @ts-check
import { createConfigForNuxt } from "@nuxt/eslint-config/flat";
import eslintPluginPrettierRecommended from "eslint-plugin-prettier/recommended";

export default createConfigForNuxt({ features: { typescript: { strict: false } } })
	.prepend({ ignores: [".nuxt/**", ".output/**", "coverage/**", "playwright-report/**", "test-results/**"] })
	.append(eslintPluginPrettierRecommended, {
		rules: {
			"prettier/prettier": ["error", { endOfLine: "auto" }],
			"vue/no-v-html": "error",
			"vue/multi-word-component-names": "off",
		},
	});
