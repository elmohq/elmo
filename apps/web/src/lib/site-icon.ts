/**
 * Resolving a brand, competitor, or bare domain to a site icon.
 *
 * Icons come from Google's favicon service, which takes a site URL and returns
 * that site's icon. Nothing is stored on our side, so a brand's icon appears
 * the moment its domain is set. Browsers fetch it through our own origin (a CDN
 * rewrite on Vercel, an in-process proxy elsewhere) because the service sends no
 * CORS headers, and `SiteIcon` needs to read the pixels to tell whether a mark
 * would vanish against the page.
 */
import { cleanAndValidateDomain } from "@workspace/lib/citations/domain-categories";

/** Proxied verbatim to the favicon service, query string included. */
const SITE_ICON_PATH = "/api/site-icon";

/** Sizes the service renders crisply; a request is rounded up to the next one. */
const RENDERED_SIZES = [16, 32, 64, 128, 256] as const;

function snapSize(size: number): number {
	return RENDERED_SIZES.find((s) => s >= size) ?? RENDERED_SIZES[RENDERED_SIZES.length - 1];
}

/** Icon URL for a domain or website URL, or null when there's no usable domain. */
export function faviconUrl(source: string | null | undefined, size = 64): string | null {
	const domain = source ? cleanAndValidateDomain(source) : null;
	if (!domain) return null;

	const params = new URLSearchParams({
		client: "SOCIAL",
		type: "FAVICON",
		fallback_opts: "TYPE,SIZE,URL",
		url: `https://${domain}`,
		size: String(snapSize(size)),
	});
	return `${SITE_ICON_PATH}?${params.toString()}`;
}

/** The service's stand-in for a site it has no icon for, whatever size was asked for. */
const PLACEHOLDER_SIZE = 16;

/**
 * Whether a loaded icon is the service's generic globe rather than the site's
 * own mark. The globe comes with a 404, but browsers render an image body
 * regardless of status, so only the status tells it apart from a real 16px icon.
 * Real icons are cached for a week, so asking again for one costs no request.
 */
export async function isPlaceholderIcon(image: HTMLImageElement): Promise<boolean> {
	if (image.naturalWidth !== PLACEHOLDER_SIZE || image.naturalHeight !== PLACEHOLDER_SIZE) return false;

	const response = await fetch(image.currentSrc || image.src, { cache: "force-cache" }).catch(() => null);
	return response?.status === 404;
}

const MIN_MARK_ALPHA = 128;
const MAX_MARK_COVERAGE = 0.6;
const LIGHT_MARK_LUMINANCE = 0.8;

// Some sites ship a white mark on transparency, meant for dark browser tabs,
// which vanishes on our light pages.
export function isLightMark(rgba: ArrayLike<number>): boolean {
	let opaque = 0;
	let luminance = 0;
	for (let i = 0; i < rgba.length; i += 4) {
		if (rgba[i + 3] < MIN_MARK_ALPHA) continue;
		opaque++;
		luminance += (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
	}

	const pixels = rgba.length / 4;
	if (opaque === 0 || opaque / pixels > MAX_MARK_COVERAGE) return false;

	return luminance / opaque > LIGHT_MARK_LUMINANCE;
}

export interface SiteIconSubject {
	name: string;
	/** Tried in order; the first that parses as a domain is the icon source. */
	domains: (string | null | undefined)[];
	/** Alternate names this subject is reported under in AI answers. */
	aliases?: string[];
}

/**
 * Index from every name a subject goes by to the domain its icon comes from.
 *
 * Mention data identifies brands by name only, so surfaces that list mentions
 * (leaderboards, per-run badges) need this to get back to a domain. Earlier
 * subjects win a contested name — the brand itself is passed first.
 */
export function buildBrandDomainIndex(subjects: SiteIconSubject[]): Map<string, string> {
	const index = new Map<string, string>();

	for (const subject of subjects) {
		const domain = subject.domains
			.map((value) => (value ? cleanAndValidateDomain(value) : null))
			.find((value): value is string => Boolean(value));
		if (!domain) continue;

		for (const label of [subject.name, ...(subject.aliases ?? [])]) {
			const key = label?.trim().toLowerCase();
			if (key && !index.has(key)) index.set(key, domain);
		}
	}

	return index;
}

export function domainForName(index: Map<string, string>, name: string | null | undefined): string | undefined {
	return name ? index.get(name.trim().toLowerCase()) : undefined;
}
