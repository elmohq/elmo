const REPO = "elmohq/elmo";
export const GITHUB_API_BASE = `https://api.github.com/repos/${REPO}`;

const headers: Record<string, string> = {
	Accept: "application/vnd.github+json",
	"User-Agent": "elmo-www",
};
if (process.env.GITHUB_TOKEN) {
	headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

export async function fetchGitHubJson<T>(url: string): Promise<T> {
	const res = await fetch(url, { headers });
	if (!res.ok) {
		throw new Error(`GitHub API ${res.status}: ${url}`);
	}
	return (await res.json()) as T;
}
