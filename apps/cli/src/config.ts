import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseRenderedVersion, renderedByHeader } from "./compose-pin.js";

export type PostgresMode = "docker" | "external";

export type EnvMap = Record<string, string>;

export type DirOption = {
	dir?: string;
};

export const CONFIG_HOME = path.join(os.homedir(), ".elmo");

export async function resolveConfigDir(explicitDir?: string): Promise<string> {
	const resolved = explicitDir ? path.resolve(process.cwd(), explicitDir) : CONFIG_HOME;
	const composePath = path.join(resolved, "elmo.yaml");
	if (!(await fileExists(composePath))) {
		if (explicitDir) {
			throw new Error(
				`Config directory does not contain elmo.yaml: ${resolved}\nRun \`elmo init --dir ${explicitDir}\` to create it.`,
			);
		}
		throw new Error(`No config found at ${resolved}. Run \`elmo init\` to create one, or specify --dir.`);
	}
	return resolved;
}

export async function writeConfigFiles(
	configDir: string,
	initConfig: {
		env: EnvMap;
		composeYaml: string;
		postgresMode: PostgresMode;
		dev: boolean;
		version: string;
	},
): Promise<void> {
	const envPath = path.join(configDir, ".env");
	const composePath = path.join(configDir, "elmo.yaml");

	await ensureDir(configDir);
	await fs.writeFile(envPath, buildEnvFile(initConfig.env, initConfig.version), "utf8");
	await fs.writeFile(composePath, initConfig.composeYaml, "utf8");
}

export function buildEnvFile(env: EnvMap, version: string): string {
	const lines = [renderedByHeader(version), "# WARNING: contains secrets. Do not commit.", ""];

	for (const [key, rawValue] of Object.entries(env)) {
		if (rawValue === undefined) {
			continue;
		}
		lines.push(`${key}=${formatEnvValue(rawValue)}`);
	}

	return `${lines.join("\n")}\n`;
}

function formatEnvValue(value: string): string {
	if (value === "") {
		return '""';
	}
	// Docker Compose expands $ in unquoted and double-quoted values.
	if (value.includes("$") && !value.includes("'") && !value.endsWith("\\")) {
		return `'${value}'`;
	}
	if (/[\s#"'$]/u.test(value)) {
		const escaped = value.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("$", "\\$");
		return `"${escaped}"`;
	}
	return value;
}

// Not dotenv: it keeps the backslashes formatEnvValue adds, and reads past the
// closing quote of a value that ends in an escaped backslash.
const ENV_ASSIGNMENT =
	/^([ \t]*(?:export[ \t]+)?)([\w.-]+)[ \t]*(?:=|:[ \t])[ \t]*('[^']*'|"(?:\\[\s\S]|[^"\\])*"|[^#\r\n]*)[ \t]*(?:#.*)?$/gmu;

export function parseEnvFile(contents: string): EnvMap {
	const env: EnvMap = {};
	for (const [, , key, rawValue] of contents.matchAll(ENV_ASSIGNMENT)) {
		env[key] = parseEnvValue(rawValue.trim());
	}
	return env;
}

function parseEnvValue(raw: string): string {
	const quoted = raw.match(/^(['"`])([\s\S]*)\1$/u);
	if (!quoted) {
		return raw;
	}
	const [, quote, value] = quoted;
	if (quote !== '"') {
		return value;
	}
	return value.replace(/\\([\\"$nr])/gu, (_, char: string) => {
		if (char === "n") return "\n";
		if (char === "r") return "\r";
		return char;
	});
}

/** Leaves unchanged values as written, since users may rely on Compose syntax such as `$$` or `${VAR}`. */
export function updateEnvFile(contents: string, env: EnvMap): string {
	const current = parseEnvFile(contents);
	const updated = contents.replace(ENV_ASSIGNMENT, (line: string, prefix: string, key: string) => {
		if (env[key] === current[key]) return line;
		return env[key] === undefined ? "" : `${prefix}${key}=${formatEnvValue(env[key])}`;
	});
	const added = Object.entries(env)
		.filter(([key]) => current[key] === undefined)
		.map(([key, value]) => `${key}=${formatEnvValue(value)}\n`);
	if (added.length === 0) return updated;
	const separator = updated === "" || updated.endsWith("\n") ? "" : "\n";
	return `${updated}${separator}${added.join("")}`;
}

export async function readRenderedVersion(filePath: string): Promise<string | null> {
	try {
		return parseRenderedVersion(await fs.readFile(filePath, "utf8"));
	} catch {
		return null;
	}
}

export async function fileExists(target: string): Promise<boolean> {
	try {
		await fs.access(target);
		return true;
	} catch {
		return false;
	}
}

export async function ensureDir(dir: string): Promise<void> {
	await fs.mkdir(dir, { recursive: true });
}
