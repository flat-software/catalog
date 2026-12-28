import { defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "flatport",
		compatibilityDate: "2026-12-28",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "@tanstack/react-start/server-entry",
		observability: {
			enabled: true,
		},
		domains: [
			"flatport.org",
		],
	},
});
