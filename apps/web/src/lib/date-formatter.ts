import { getLocale } from "@/paraglide/runtime.js";

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Cached per locale and options, because charts format a date for every axis tick. */
export function dateFormatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
	const locale = getLocale();
	const key = `${locale}|${JSON.stringify(options)}`;
	let formatter = formatters.get(key);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat(locale, options);
		formatters.set(key, formatter);
	}
	return formatter;
}
