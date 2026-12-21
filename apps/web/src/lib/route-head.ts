import { type MessageText, resolveText } from "@/lib/message-text";
import { routeSubjects } from "@/lib/route-subject";

interface RouteMatchContext {
	context?: {
		clientConfig?: {
			branding?: { name?: string; url?: string; icon?: string };
		};
	};
}

export function getAppName(match: RouteMatchContext): string {
	return match.context?.clientConfig?.branding?.name || "Elmo";
}

export function buildTitle(pageName: string, opts: { appName: string; subject?: string }): string {
	if (opts.subject) {
		return `${pageName} | ${opts.subject} · ${opts.appName}`;
	}
	return `${pageName} · ${opts.appName}`;
}

interface HeadArgs {
	match: RouteMatchContext & { staticData?: { crumb?: MessageText } };
	matches: Array<{ routeId: string; context?: unknown; loaderData?: unknown }>;
}

const resolveOptional = (text: MessageText | undefined) => (text === undefined ? undefined : resolveText(text));

export function pageHead(page: { title?: MessageText; description?: MessageText }) {
	return ({ match, matches }: HeadArgs) => {
		const { organization, brand } = routeSubjects(matches);
		const name = resolveOptional(page.title ?? match.staticData?.crumb);
		const description = resolveOptional(page.description);
		const appName = getAppName(match);
		return {
			meta: [
				{ title: name ? buildTitle(name, { appName, subject: brand?.name ?? organization?.name }) : appName },
				...(description ? [{ name: "description", content: description }] : []),
			],
		};
	};
}
