import { describe, expect, it } from "vitest";
import { buildComposeYaml } from "./compose.js";

function restartPolicies(yaml: string): Record<string, string | undefined> {
	const services = yaml.split("\nservices:\n")[1].split("\nvolumes:\n")[0];
	return Object.fromEntries(
		services
			.split(/^(?= {2}\S)/m)
			.map((service) => [service.match(/^ {2}(\S+):/)?.[1], service.match(/^ {4}restart: (.+)$/m)?.[1]]),
	);
}

describe("buildComposeYaml", () => {
	it.each([false, true])("restarts every service except the one-shot migration (dev %s)", (dev) => {
		const yaml = buildComposeYaml({ dev, postgresMode: "docker", repoRoot: "/repo", port: 3000, version: "1.0.0" });
		expect(restartPolicies(yaml)).toEqual({
			postgres: "unless-stopped",
			"db-migrate": undefined,
			web: "unless-stopped",
			worker: "unless-stopped",
		});
	});

	it.each([false, true])("restarts web and worker with an external Postgres (dev %s)", (dev) => {
		const yaml = buildComposeYaml({ dev, postgresMode: "external", repoRoot: "/repo", port: 3000, version: "1.0.0" });
		expect(restartPolicies(yaml)).toEqual({ web: "unless-stopped", worker: "unless-stopped" });
	});
});
