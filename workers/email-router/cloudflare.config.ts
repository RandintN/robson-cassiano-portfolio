import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "robson-cassiano-email-router",
		compatibilityDate: "2026-12-22",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "src/index.ts",
		workersDev: false,
		observability: {
			redactQueryString: true,
			logs: {
				enabled: true,
				headSamplingRate: 1,
				invocationLogs: true,
				persist: true,
			},
			traces: {
				enabled: true,
				headSamplingRate: 0.1,
				persist: true,
			},
			issues: {
				enabled: true,
			},
		},
		env: {
			EMAIL: bindings.sendEmail({
				allowedSenderAddresses: ["contato@robsoncassiano.software"],
			}),
		},
	},
});
