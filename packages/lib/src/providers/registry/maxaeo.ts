import { getCredential } from "../../secrets";
import { extractCitationsFromMaxaeo, maxaeoQueries } from "../../text-extraction";
import { configuredWhen, reportedWebQueries } from "../config";
import type { ModelConfig, Provider, ScrapeResult } from "../types";
import { pollTask, type TaskState } from "./poll-task";
import { failureDetails, isTransientStatus, responseError, sleep } from "./scrape-shared";

/**
 * Elmo model id → MaxAEO platform id. MaxAEO asks each question in the live
 * consumer UI, so it also reaches surfaces with no public scraper elsewhere
 * (Perplexity, Copilot) and China's assistants (DeepSeek, Doubao, Yuanbao, Qwen, Kimi).
 * The live list and each platform's 24h success rate: POST /platforms/get.
 */
const MAXAEO_PLATFORMS: Record<string, string> = {
	chatgpt: "chatgpt",
	gemini: "gemini",
	claude: "claude",
	perplexity: "perplexity",
	copilot: "copilot",
	grok: "grok",
	"google-ai-mode": "google-ai-mode",
	"google-ai-overview": "google-ai-overview",
	deepseek: "deepseek",
	kimi: "kimi",
	qwen: "qianwen",
	doubao: "doubao",
	yuanbao: "yuanbao",
};

const MAXAEO_BASE_URL = "https://maxaeo.ai/geoapi/geodata/developer";

/** Excludes queued time, like Cloro: only successful tasks are billed, so waiting out a queue costs nothing. */
const MAXAEO_GENERATION_TIMEOUT_MS = 10 * 60 * 1000;
const MAXAEO_TOTAL_TIMEOUT_MS = 60 * 60 * 1000;

/** `queued`, `dispatching` and `pending` haven't reached the platform yet. */
const MAXAEO_QUEUED_STATUSES = new Set(["queued", "dispatching", "pending"]);

/** Concurrency (1024) and rate (1025) limits: no task was created, so retrying is safe. */
const MAXAEO_BUSY_RETS = new Set([1024, 1025]);
const MAXAEO_BUSY_RETRIES = 4;
const MAXAEO_BUSY_BASE_DELAY_MS = 15_000;

export interface MaxaeoTask {
	task_id?: string;
	status?: string;
	error_code?: string;
	error_message?: string;
	answer?: string;
	result_json?: string;
	raw_result?: Record<string, any>;
	[key: string]: unknown;
}

/** A task the API has accepted. */
type SubmittedTask = MaxaeoTask & { task_id: string };

type MaxaeoReply<T> = { ret: number; msg?: string; data?: { ent?: T } };

class MaxaeoError extends Error {
	constructor(
		readonly ret: number,
		message: string,
	) {
		super(message);
	}
}

/** `msg` is a JSON string holding `{zh, en}`. */
function englishMessage(msg: unknown): string {
	if (typeof msg !== "string") return "";
	try {
		const parsed = JSON.parse(msg);
		return typeof parsed?.en === "string" ? parsed.en : msg;
	} catch {
		return msg;
	}
}

async function call<T>(path: string, body: Record<string, unknown>): Promise<T> {
	const res = await fetch(`${MAXAEO_BASE_URL}${path}`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${getCredential("MAXAEO_API_KEY")}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify(body),
	});
	if (!res.ok) throw new MaxaeoError(-res.status, `MaxAEO ${path} failed (${await responseError(res)})`);
	// Business errors come back as HTTP 200 with `ret` != 1, and Content-Type may be text/plain.
	const reply = JSON.parse(await res.text()) as MaxaeoReply<T>;
	if (reply.ret !== 1) {
		throw new MaxaeoError(reply.ret, `MaxAEO ${path} failed (ret ${reply.ret}: ${englishMessage(reply.msg)})`);
	}
	return (reply.data?.ent ?? {}) as T;
}

/**
 * Submitting isn't idempotent and every success is billed, so a submit whose
 * outcome is unknown (dropped connection, 5xx, ret -1) is looked up before
 * anything is sent again.
 */
async function findSubmitted(platform: string, query: string, since: number): Promise<MaxaeoTask | null> {
	try {
		const list = await call<{ items?: MaxaeoTask[] | null }>("/task/key/list", {
			platform,
			keyword: query.slice(0, 256),
			start_time: since,
			page_size: 5,
		});
		return list.items?.find((item) => item.query === query.trim()) ?? null;
	} catch {
		return null;
	}
}

function retOf(error: unknown): number {
	return error instanceof MaxaeoError ? error.ret : -1;
}

/** ret -1, a 5xx or a dropped connection: the task may have been created anyway. */
function outcomeUnknown(error: unknown): boolean {
	const ret = retOf(error);
	return ret === -1 || (ret < 0 && isTransientStatus(-ret));
}

async function submitOnce(platform: string, query: string): Promise<SubmittedTask> {
	const task = await call<MaxaeoTask>("/task/submit", { platform, query, priority: 2 });
	if (!task.task_id) throw new Error("MaxAEO task submission returned no task_id");
	return { ...task, task_id: task.task_id };
}

/** Busy limits (1024/1025) created no task, so those back off and resubmit. */
async function submitWhenFree(platform: string, query: string): Promise<SubmittedTask> {
	for (let attempt = 0; ; attempt++) {
		try {
			return await submitOnce(platform, query);
		} catch (error) {
			if (!MAXAEO_BUSY_RETS.has(retOf(error)) || attempt >= MAXAEO_BUSY_RETRIES) throw error;
			await sleep(MAXAEO_BUSY_BASE_DELAY_MS * 2 ** attempt);
		}
	}
}

/** Resubmits once, and only after confirming the first attempt created nothing. */
async function submitTask(platform: string, query: string): Promise<SubmittedTask> {
	const since = Math.floor(Date.now() / 1000) - 5;
	try {
		return await submitWhenFree(platform, query);
	} catch (error) {
		if (!outcomeUnknown(error)) throw error;
		const found = await findSubmitted(platform, query, since);
		if (found?.task_id) return { ...found, task_id: found.task_id };
		return submitWhenFree(platform, query);
	}
}

async function getTask(taskId: string): Promise<MaxaeoTask | null> {
	try {
		return await call<MaxaeoTask>("/task/get", { task_id: taskId });
	} catch (error) {
		// 1031: unknown task id. Anything else is worth another poll.
		if (error instanceof MaxaeoError && error.ret === 1031) throw error;
		return null;
	}
}

function maxaeoTaskState(task: MaxaeoTask): TaskState {
	const status = task.status?.toLowerCase();
	if (status === "succeeded") return "ready";
	if (status === "failed" || status === "canceled") return "failed";
	return status && MAXAEO_QUEUED_STATUSES.has(status) ? "queued" : "running";
}

export const maxaeo: Provider = {
	id: "maxaeo",
	name: "MaxAEO",
	access: "scraped",
	docsAnchor: "maxaeo",

	isConfigured: configuredWhen("MAXAEO_API_KEY"),

	validateTarget(config: ModelConfig) {
		if (!MAXAEO_PLATFORMS[config.model]) {
			return `MaxAEO does not support model "${config.model}". Supported: ${Object.keys(MAXAEO_PLATFORMS).join(", ")}`;
		}
		if (!config.webSearch) {
			return `${config.model}:maxaeo requires :online — MaxAEO tracks the live web-search UIs`;
		}
		return null;
	},

	async run(model: string, prompt: string): Promise<ScrapeResult> {
		const platform = MAXAEO_PLATFORMS[model];
		if (!platform) {
			throw new Error(
				`MaxAEO: no platform mapping for model "${model}". Supported: ${Object.keys(MAXAEO_PLATFORMS).join(", ")}`,
			);
		}

		const submitted = await submitTask(platform, prompt);
		const taskId = submitted.task_id;

		const settled = await pollTask<MaxaeoTask>({
			describe: `MaxAEO task ${taskId}`,
			initial: submitted,
			poll: () => getTask(taskId),
			classify: maxaeoTaskState,
			describeFailure: (latest) =>
				failureDetails([latest.error_code, englishMessage(latest.error_message)].filter(Boolean).join(": ")),
			describeStatus: (latest) => latest?.status ?? "unknown",
			totalTimeoutMs: MAXAEO_TOTAL_TIMEOUT_MS,
			runningTimeoutMs: MAXAEO_GENERATION_TIMEOUT_MS,
		});

		// `result_json` repeats `raw_result` as a string and can run to megabytes.
		const { result_json: _duplicate, ...rawOutput } = settled;
		const citations = extractCitationsFromMaxaeo(rawOutput);

		return {
			rawOutput,
			// Every MaxAEO surface web-searches; some platforms also report the queries they ran.
			webQueries: reportedWebQueries(maxaeoQueries(rawOutput), { searchProven: citations.length > 0 }),
		};
	},
};
