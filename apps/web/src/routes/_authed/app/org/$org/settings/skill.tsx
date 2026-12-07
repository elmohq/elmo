import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { orgLinkParams } from "@workspace/lib/app-urls";
import { CodeBlock, InlineCode } from "@/components/code-block";
import { RichMessage } from "@/components/rich-message";
import { useOrganization } from "@/hooks/use-organizations";
import { pageHead } from "@/lib/route-head";
import { m } from "@/paraglide/messages.js";

const INSTALL_COMMAND = "npx skills add elmohq/elmo";
const SKILL_URL = "https://github.com/elmohq/elmo/tree/main/skills/aeo";
const LAUNCH_POST_URL = "https://www.elmohq.com/blog/aeo-skill";

const EXAMPLE_ASKS = [
	m.settings_skill_hows_our_brand_doing_in_ai,
	m.settings_skill_why_did_our_google_ai_overviews,
	m.settings_skill_audit_our_sites_access_for_ai,
	m.settings_skill_which_pages_do_the_engines_cite,
];

export const Route = createFileRoute("/_authed/app/org/$org/settings/skill")({
	staticData: { crumb: m.common_skill },
	beforeLoad: ({ context }) => {
		if (context.clientConfig?.mode === "whitelabel") {
			throw notFound();
		}
	},
	head: pageHead({ description: m.settings_skill_install_the_aeo_skill_for_claude }),
	component: SkillPage,
});

function SkillPage() {
	const linkParams = orgLinkParams(useOrganization());

	return (
		<div className="max-w-4xl space-y-8">
			<header className="space-y-1">
				<h1 className="text-3xl font-bold">{m.common_skill()}</h1>
				<p className="max-w-2xl text-muted-foreground">
					<RichMessage
						message={m.settings_skill_intro}
						inputs={{ name: "aeo" }}
						tags={{ code: (children) => <InlineCode>{children}</InlineCode> }}
					/>
				</p>
			</header>

			<section className="space-y-3">
				<h2 className="text-lg font-semibold">{m.settings_skill_install()}</h2>
				<CodeBlock code={INSTALL_COMMAND} />
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.settings_skill_install_by_hand}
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
				<h2 className="text-lg font-semibold">{m.settings_skill_connect_it_to_your_data()}</h2>
				<p className="text-sm text-muted-foreground">
					<RichMessage
						message={m.settings_skill_connect_description}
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
				<h2 className="text-lg font-semibold">{m.settings_skill_try_asking()}</h2>
				<ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
					{EXAMPLE_ASKS.map((ask) => (
						<li key={ask.name}>{ask()}</li>
					))}
				</ul>
			</section>

			<p className="text-sm text-muted-foreground">
				{m.settings_skill_the_skill_is_mit_licensed()}{" "}
				<a href={LAUNCH_POST_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
					{m.settings_skill_read_how_it_compares_with_other()}
				</a>
				.
			</p>
		</div>
	);
}
