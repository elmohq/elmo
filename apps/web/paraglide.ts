import { paraglideVitePlugin } from "@inlang/paraglide-js";

export const paraglide = () =>
	paraglideVitePlugin({
		project: "./project.inlang",
		outdir: "./src/paraglide",
		strategy: ["baseLocale"],
		emitTsDeclarations: true,
	});
