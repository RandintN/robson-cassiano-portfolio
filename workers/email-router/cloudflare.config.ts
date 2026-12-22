import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "robson-cassiano-email-router",
		compatibilityDate: "2026-03-01",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "src/index.ts",
		workersDev: false,
		observability: {
			logs: {
				enabled: true,
				headSamplingRate: 1,
				invocationLogs: true,
				persist: true,
			},
		},
		env: {
			EMAIL: bindings.sendEmail({}),
		},
	},
});
