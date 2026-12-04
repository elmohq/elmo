import { defineCustomClientStrategy, isLocale } from "@/paraglide/runtime.js";

// The server picks the locale from the cookie or Accept-Language and renders it into <html lang>.
// Reading it back keeps hydration on the server's choice even when navigator.languages differs.
if (typeof document !== "undefined") {
	defineCustomClientStrategy("custom-document", {
		getLocale: () => {
			const locale = document.documentElement.lang;
			return isLocale(locale) ? locale : undefined;
		},
		setLocale: () => undefined,
	});
}
