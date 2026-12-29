import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import sonarjs from "eslint-plugin-sonarjs";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
	globalIgnores([
		"node_modules/**",
		".features-gen/**",
		"coverage/**",
		"playwright-report/**",
		"test-results/**",
	]),
	{
		files: ["**/*.ts"],
		extends: [
			js.configs.recommended,
			tseslint.configs.recommendedTypeChecked,
			sonarjs.configs.recommended,
		],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: "module",
			globals: globals.node,
			parserOptions: {
				projectService: true,
				tsconfigRootDir: import.meta.dirname,
			},
		},
		rules: {
			"@typescript-eslint/consistent-type-imports": "error",
		},
	},
	{
		ignores: ["**/*.test.ts", "features/**/*.ts"],
		rules: {
			"sonarjs/no-debug-commands-in-ui-tests": "off",
			"sonarjs/no-fixed-wait-in-tests": "off",
			"sonarjs/prefer-cypress-should": "off",
		},
	},
	{
		files: ["features/step_definitions/**/*.ts"],
		// Playwright BDD requires object destructuring even when no fixtures are used.
		rules: {
			"no-empty-pattern": "off",
		},
	},
	{
		files: ["test/**/*.test.ts"],
		rules: {
			"sonarjs/no-empty-test-file": "error",
		},
	},
);
