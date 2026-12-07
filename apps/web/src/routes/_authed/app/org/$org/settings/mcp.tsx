/**
 * Everything here is a fact about *this* deployment — the endpoint, the tools
 * actually registered, whether writes are served at all — so a whitelabel or
 * air-gapped instance never has to send anybody to elmohq.com to connect.
 */
import { createFileRoute } from "@tanstack/react-router";
import { DEFAULT_APP_NAME, MCP_PATH } from "@workspace/config/constants";
import { Badge } from "@workspace/ui/components/badge";
import { Card } from "@workspace/ui/components/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@workspace/ui/components/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@workspace/ui/components/tabs";
import type { ReactNode } from "react";
import { CodeBlock, InlineCode } from "@/components/code-block";
import { CopyField } from "@/components/copy-button";
import { DemoModeAlert } from "@/components/demo-mode-alert";
import { RichMessage } from "@/components/rich-message";
import { useAppOrigin } from "@/hooks/use-app-origin";
import { useBranding } from "@/hooks/use-deployment-features";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";
import { listMcpToolsFn, type McpPageData } from "@/server/mcp";

export const Route = createFileRoute("/_authed/app/org/$org/settings/mcp")({
	loader: (): Promise<McpPageData> => listMcpToolsFn(),
	staticData: { crumb: m.common_mcp },
	head: pageHead({ description: m.settings_mcp_connect_an_ai_client_to_this }),
	component: McpSettingsPage,
});

const KEY_PLACEHOLDER = "YOUR_API_KEY";

/** A client id has to survive a config file, so it is not the display name. */
function clientId(appName: string): string {
	const slug = appName
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-|-$/g, "");
	return slug || "mcp";
}

function json(value: unknown): string {
	return JSON.stringify(value, null, 2);
}

interface ClientSnippet {
	note?: ReactNode;
	code: string;
}

interface ClientDocs {
	value: string;
	label: string;
	signIn: ClientSnippet;
	apiKey: ClientSnippet;
}

function clientDocs(id: string, endpoint: string): ClientDocs[] {
	const bearer = { Authorization: `Bearer ${KEY_PLACEHOLDER}` };
	const keyEnvVar = `${id.toUpperCase().replaceAll("-", "_")}_API_KEY`;

	return [
		{
			value: "claude-code",
			label: "Claude Code",
			signIn: { code: `claude mcp add --transport http ${id} ${endpoint}` },
			apiKey: {
				code: `claude mcp add --transport http ${id} ${endpoint} \\\n  --header "Authorization: Bearer ${KEY_PLACEHOLDER}"`,
			},
		},
		{
			value: "codex",
			label: "Codex",
			signIn: { code: `codex mcp add ${id} --url ${endpoint}\ncodex mcp login ${id}` },
			apiKey: {
				note: m.settings_mcp_codex_reads_the_key_from_the(),
				code: `codex mcp add ${id} --url ${endpoint} \\\n  --bearer-token-env-var ${keyEnvVar}`,
			},
		},
		{
			value: "cursor",
			label: "Cursor",
			signIn: {
				note: (
					<RichMessage
						message={m.settings_mcp_cursor_sign_in_note}
						inputs={{ file: "~/.cursor/mcp.json" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				),
				code: json({ mcpServers: { [id]: { url: endpoint } } }),
			},
			apiKey: { code: json({ mcpServers: { [id]: { url: endpoint, headers: bearer } } }) },
		},
		{
			value: "vs-code",
			label: "VS Code",
			signIn: {
				note: (
					<RichMessage
						message={m.settings_mcp_vs_code_sign_in_note}
						inputs={{ key: "servers", file: "mcp.json" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				),
				code: `code --add-mcp '${JSON.stringify({ name: id, type: "http", url: endpoint })}'`,
			},
			apiKey: {
				note: (
					<RichMessage
						message={m.settings_mcp_config_file_note}
						inputs={{ file: "mcp.json" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				),
				code: json({ servers: { [id]: { type: "http", url: endpoint, headers: bearer } } }),
			},
		},
		{
			value: "opencode",
			label: "OpenCode",
			signIn: {
				note: (
					<RichMessage
						message={m.settings_mcp_opencode_sign_in_note}
						inputs={{ file: "opencode.json", command: `opencode mcp auth ${id}` }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				),
				code: json({
					$schema: "https://opencode.ai/config.json",
					mcp: { [id]: { type: "remote", url: endpoint, enabled: true } },
				}),
			},
			apiKey: {
				note: (
					<RichMessage
						message={m.settings_mcp_config_file_note}
						inputs={{ file: "opencode.json" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				),
				code: json({
					$schema: "https://opencode.ai/config.json",
					mcp: { [id]: { type: "remote", url: endpoint, enabled: true, headers: bearer } },
				}),
			},
		},
	];
}

function Snippet({ heading, snippet }: { heading: string; snippet: ClientSnippet }) {
	return (
		<div className="space-y-1.5">
			<h3 className="text-sm font-medium">{heading}</h3>
			{snippet.note && <p className="text-sm text-muted-foreground">{snippet.note}</p>}
			<CodeBlock code={snippet.code} />
		</div>
	);
}

function McpSettingsPage() {
	const { tools, readOnlyDeployment } = Route.useLoaderData();
	const branding = useBranding();
	const origin = useAppOrigin();

	const appName = branding?.name || DEFAULT_APP_NAME;
	const endpoint = `${origin}${MCP_PATH}`;
	const id = clientId(appName);
	const clients = clientDocs(id, endpoint);

	return (
		<div className="max-w-4xl space-y-8">
			<header className="space-y-1">
				<h1 className="text-3xl font-bold">MCP</h1>
				<p className="max-w-2xl text-muted-foreground">{m.settings_mcp_connect_any_chat_bot_to({ appName })}</p>
			</header>

			<DemoModeAlert>{m.settings_mcp_mcp_access_is_disabled_in_demo()}</DemoModeAlert>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.settings_mcp_endpoint()}</h2>
				<CopyField value={endpoint} label={m.settings_mcp_endpoint()} className="max-w-xl" />
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.settings_mcp_connect()}</h2>
				<Tabs defaultValue={clients[0].value}>
					<TabsList>
						{clients.map((client) => (
							<TabsTrigger key={client.value} value={client.value}>
								{client.label}
							</TabsTrigger>
						))}
					</TabsList>
					{clients.map((client) => (
						<TabsContent key={client.value} value={client.value} className="space-y-6 pt-4">
							<Snippet heading={m.settings_mcp_sign_in_with_oauth()} snippet={client.signIn} />
							<Snippet heading={m.settings_mcp_sign_in_with_api_key()} snippet={client.apiKey} />
						</TabsContent>
					))}
				</Tabs>
			</section>

			<section className="space-y-3">
				<div className="space-y-1">
					<h2 className="text-lg font-semibold">{m.settings_mcp_tools()}</h2>
					{readOnlyDeployment && (
						<p className="text-sm text-muted-foreground">{m.settings_mcp_this_deployment_is_read_only_so()}</p>
					)}
				</div>
				<Card className="gap-0 overflow-hidden py-0">
					<Table className="[&_td]:px-4 [&_th]:px-4">
						<TableHeader>
							<TableRow className="hover:bg-transparent">
								<TableHead className="w-[22%]">{m.settings_mcp_tool()}</TableHead>
								<TableHead>{m.settings_mcp_what_it_does()}</TableHead>
								<TableHead className="w-[24%]">{m.settings_mcp_scope()}</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{tools.map((tool) => (
								<TableRow key={tool.name}>
									<TableCell className="font-mono text-xs text-foreground">{tool.name}</TableCell>
									<TableCell>{tool.title}</TableCell>
									<TableCell>
										<div className="flex flex-wrap gap-1">
											{tool.scopes.map((scope) => (
												<Badge key={scope} variant="secondary" className="font-mono font-normal">
													{scope}
												</Badge>
											))}
										</div>
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</Card>
			</section>
		</div>
	);
}
