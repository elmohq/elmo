import { getLocale } from "@/paraglide/runtime.js";

const cache = new Map<string, Intl.DateTimeFormat>();

/** Charts format a date per axis tick, so formatters are shared per locale rather than built per call. */
export function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	const locale = getLocale();
	const key = `${locale}|${JSON.stringify(options)}`;
	let format = cache.get(key);
	if (!format) {
		format = new Intl.DateTimeFormat(locale, options);
		cache.set(key, format);
	}
	return format;
}
