/**
 * Only `POST /api/auth/oauth2/consent` turns the signed request into a code, and
 * only a click sends it — so loading this URL on someone's behalf reaches the
 * consent screen, which is where they say no.
 */
import { createFileRoute } from "@tanstack/react-router";
import { authClient } from "@workspace/lib/auth/client";
import { Alert, AlertDescription } from "@workspace/ui/components/alert";
import { Button } from "@workspace/ui/components/button";
import { useState } from "react";
import FullPageCard from "@/components/full-page-card";
import { buildTitle, getAppName } from "@/lib/route-head";
import { m } from "@/paraglide/messages";
import { getMcpClientFn } from "@/server/mcp-clients";
import { getViewerFn } from "@/server/viewer";

/** A passthrough: the plugin signs the whole query, so dropping a parameter this
 * page never heard of would invalidate the signature. */
interface AuthorizeSearch {
	client_id?: string;
}

export const Route = createFileRoute("/auth/authorize")({
	validateSearch: (search: Record<string, unknown>): AuthorizeSearch => search,
	// The plugin sends a signed-out browser to the sign-in page, so arriving here
	// without a session means it lapsed and the request is stale.
	beforeLoad: async () => ({ viewer: await getViewerFn() }),
	loaderDeps: ({ search }) => ({ clientId: search.client_id }),
	loader: async ({ context, deps }) => {
		if (!context.viewer || !deps.clientId) return { client: null };
		return { client: await getMcpClientFn({ data: { clientId: deps.clientId } }) };
	},
	head: ({ match }) => ({
		meta: [{ title: buildTitle(m.authorize(), { appName: getAppName(match) }) }],
	}),
	component: AuthorizePage,
});

function AuthorizePage() {
	const search = Route.useSearch();
	const { viewer } = Route.useRouteContext();
	const { client } = Route.useLoaderData();
	const [connecting, setConnecting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const label = client?.name?.trim() || m.an_mcp_client();

	async function respond(accept: boolean) {
		setConnecting(true);
		setError(null);
		const { data, error: failure } = await authClient.oauth2.consent({ accept });
		if (!data?.redirect || !data.url) {
			setError(failure?.message || m.the_authorization_server_refused());
			setConnecting(false);
			return;
		}
		window.location.href = data.url;
	}

	if (!viewer) {
		return (
			<FullPageCard title={m.youre_signed_out()} subtitle={m.start_connection_again()}>
				<Alert variant="destructive">
					<AlertDescription>{m.this_request_was_made()}</AlertDescription>
				</Alert>
			</FullPageCard>
		);
	}

	if (!search.client_id) {
		return (
			<FullPageCard title={m.nothing_to_authorize()} subtitle={m.start_connection_from_mcp_client()}>
				<Alert variant="destructive">
					<AlertDescription>{m.this_link_is_missing()}</AlertDescription>
				</Alert>
			</FullPageCard>
		);
	}

	if (!client) {
		return (
			<FullPageCard title={m.connect_to_elmo()} subtitle={m.this_client_isnt_registered()}>
				<Alert variant="destructive">
					<AlertDescription>{m.continuing_will_not_work()}</AlertDescription>
				</Alert>
			</FullPageCard>
		);
	}

	return (
		<FullPageCard title={m.connect_to_elmo()} subtitle={m.label_is_asking_to({ label })}>
			<div className="w-full space-y-4">
				{error && (
					<Alert variant="destructive">
						<AlertDescription>{error}</AlertDescription>
					</Alert>
				)}
				<dl className="rounded-lg border bg-muted/40 p-4 text-sm space-y-2">
					<div className="flex flex-wrap items-baseline gap-x-2">
						<dt className="text-muted-foreground">{m.client()}</dt>
						<dd className="font-medium break-all">{label}</dd>
					</div>
					<div className="flex flex-wrap items-baseline gap-x-2">
						<dt className="text-muted-foreground">{m.identity()}</dt>
						{client.publisherHost ? (
							<dd className="font-mono text-xs break-all">{client.publisherHost}</dd>
						) : (
							<dd>{m.unverified_it_named_itself()}</dd>
						)}
					</div>
					{client.redirectHosts.length ? (
						<div className="flex flex-wrap items-baseline gap-x-2">
							<dt className="text-muted-foreground">{m.sends_you_back_to()}</dt>
							<dd className="font-mono text-xs break-all">{client.redirectHosts.join(", ")}</dd>
						</div>
					) : null}
				</dl>
				{client.loopbackOnly && (
					<Alert>
						<AlertDescription>{m.this_client_runs_on()}</AlertDescription>
					</Alert>
				)}
				<p className="text-sm text-muted-foreground">
					{client.publisherHost ? m.its_name_and_callback({ publisherHost: client.publisherHost }) : m.it_will_act_as()}
				</p>
				<div className="flex gap-2">
					<Button className="flex-1" onClick={() => respond(true)} disabled={connecting}>
						{connecting ? m.connecting() : m.allow_label({ label })}
					</Button>
					<Button className="flex-1" variant="outline" onClick={() => respond(false)} disabled={connecting}>
						{m.deny()}
					</Button>
				</div>
			</div>
		</FullPageCard>
	);
}
