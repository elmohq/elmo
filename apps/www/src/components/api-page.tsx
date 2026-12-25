import { createShikiHighlighter } from "fumadocs-core/highlight/shiki";
import { createOpenAPIPageBase } from "fumadocs-openapi/ui/base";
import { createHighlighter, createJavaScriptRegexEngine } from "shiki";

// The default highlighter compiles WebAssembly in the browser, which our Content-Security-Policy blocks.
const highlighter = createShikiHighlighter(
	() => createHighlighter({ themes: [], langs: [], engine: createJavaScriptRegexEngine() }),
	{ themes: { light: "github-light", dark: "github-dark" }, defaultColor: false },
);

export const OpenAPIPage = createOpenAPIPageBase({ highlighter });
