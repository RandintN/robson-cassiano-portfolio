import { bindings, defineConfig, triggers } from "cf/config";

export default defineConfig({
	worker: {
		name: "robson-cassiano-cron-publisher",
		compatibilityDate: "2026-12-22",
		compatibilityFlags: [
			"nodejs_compat",
		],
		entrypoint: "src/index.ts",
		workersDev: true,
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
		triggers: [
			triggers.scheduled({
				schedule: "0 14 * * *",
			}),
			triggers.scheduled({
				schedule: "0 15 * * MON",
			}),
			triggers.scheduled({
				schedule: "0 15 * * FRI",
			}),
		],
		env: {
			GEMINI_MODEL: bindings.text("gemini-3.8-flash"),
			ADMIN_EMAIL: bindings.text("robson.cassiano.pro@gmail.com"),
			DB: bindings.d1({
				name: "robson-cassiano-portfolio-db",
				id: "0bfffdf2-cba9-4abb-90e4-72325fb1b640",
			}),
			EMAIL_ROUTER: bindings.worker({
				worker: "robson-cassiano-email-router",
			}),
			AI: bindings.ai({}),
		},
	},
});
