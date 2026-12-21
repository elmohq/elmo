import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { orgLinkParams } from "@workspace/lib/app-urls";
import { CodeBlock, InlineCode } from "@/components/code-block";
import { RichMessage } from "@/components/rich-message";
import { useOrganization } from "@/hooks/use-organizations";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages";

const INSTALL_COMMAND = "npx skills add elmohq/elmo";
const SKILL_URL = "https://github.com/elmohq/elmo/tree/main/skills/aeo";
const LAUNCH_POST_URL = "https://www.elmohq.com/blog/aeo-skill";

const EXAMPLE_ASKS = [m.hows_our_brand_doing, m.why_did_our_google, m.audit_our_sites_access, m.which_pages_do_engines];

export const Route = createFileRoute("/_authed/app/org/$org/settings/skill")({
	staticData: { crumb: m.skill },
	beforeLoad: ({ context }) => {
		if (context.clientConfig?.mode === "whitelabel") {
			throw notFound();
		}
	},
	head: pageHead({ description: m.install_aeo_skill_for }),
	component: SkillPage,
});

function SkillPage() {
	const linkParams = orgLinkParams(useOrganization());

	return (
		<div className="max-w-4xl space-y-8">
			<header className="space-y-1">
				<h1 className="text-3xl font-bold">{m.skill()}</h1>
				<p className="max-w-2xl text-muted-foreground">
					<RichMessage
						message={m.the_name_skill_teaches}
						inputs={{ name: "aeo" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				</p>
			</header>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.install()}</h2>
				<CodeBlock code={INSTALL_COMMAND} />
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.the_skills_cli_finds}
						inputs={{ path: "skills/aeo" }}
						tags={{
							link: (children) => (
								<a href={SKILL_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
									{children}
								</a>
							),
						}}
					/>
				</p>
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.connect_it_to_your()}</h2>
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.with_this_deployment_connected}
						tags={{
							mcp: (children) => (
								<Link to="/app/org/$org/settings/mcp" params={linkParams} className="underline underline-offset-4">
									{children}
								</Link>
							),
						}}
					/>
				</p>
			</section>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.try_asking()}</h2>
				<ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
					{EXAMPLE_ASKS.map((ask) => (
						<li key={ask.name}>{ask()}</li>
					))}
				</ul>
			</section>

			<p className="text-sm text-muted-foreground">
				{m.the_skill_is_mit()}{" "}
				<a href={LAUNCH_POST_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
					{m.read_how_it_compares()}
				</a>
				.
			</p>
		</div>
	);
}
