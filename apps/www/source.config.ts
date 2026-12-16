import { remarkFeedbackBlock } from "fumadocs-core/mdx-plugins/remark-feedback-block";
import { pageSchema } from "fumadocs-core/source/schema";
import { defineConfig, defineDocs } from "fumadocs-mdx/config";
import { z } from "zod";

const frontmatterDate = z
	.union([z.string(), z.date()])
	.transform((value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value));

export const docs = defineDocs({
	dir: "../../packages/docs/content/docs",
	docs: {
		schema: pageSchema.extend({
			// Bump on a substantive edit: it is the page's sitemap lastmod and JSON-LD dateModified.
			updated: frontmatterDate.optional(),
		}),
		postprocess: {
			includeProcessedMarkdown: true,
		},
	},
});

// Resources blog. `author` is either a key in src/data/authors.ts (a real
// team member) or the reserved value "ai" for AI-generated posts — the byline
// renders differently for each. See src/components/author-byline.tsx.
export const blog = defineDocs({
	dir: "../../packages/docs/content/blog",
	docs: {
		postprocess: {
			includeProcessedMarkdown: true,
		},
		schema: pageSchema.extend({
			// An unquoted date in YAML frontmatter (date: 2026-05-30) is parsed
			// into a Date, while a quoted one ("2026-05-30") stays a string.
			// Accept either and normalize to a YYYY-MM-DD string so downstream
			// code (byline, JSON-LD, RSS) only ever deals with a string.
			date: frontmatterDate,
			// Set only when an existing post receives a substantive content
			// refresh. The original publication date remains unchanged.
			updated: frontmatterDate.optional(),
			author: z.string(),
			tags: z.array(z.string()).optional(),
			// Optional SEO <title> override. The post `title` is the on-page H1;
			// when these diverge (e.g. a tighter, click-worthy ≤60-char title)
			// set this. Falls back to `${title} · Elmo` when omitted.
			metaTitle: z.string().optional(),
			// Absolute URL, emitted as the BlogPosting `image` in JSON-LD.
			image: z.string().url().optional(),
			// 1600×900 cover image: shown above the post and used as its share
			// image. Also the BlogPosting `image` when `image` is not set.
			cover: z.string().url().optional(),
			// FAQ pairs rendered at the foot of the post AND emitted as FAQPage
			// JSON-LD — one source of truth for the markup an answer engine lifts.
			faq: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
			// Emits ItemList JSON-LD for roundup/listicle posts. `url` may be an
			// absolute vendor URL or a site-relative path.
			itemList: z
				.array(z.object({ name: z.string(), url: z.string().optional(), description: z.string().optional() }))
				.optional(),
			// Emits DefinedTermSet JSON-LD for the glossary. `href` is an optional
			// "see also" link for the term.
			definedTerms: z
				.array(z.object({ term: z.string(), definition: z.string(), href: z.string().optional() }))
				.optional(),
			// Emits HowTo JSON-LD for step-by-step guides.
			howTo: z
				.object({
					name: z.string().optional(),
					description: z.string().optional(),
					steps: z.array(z.object({ name: z.string(), text: z.string() })),
				})
				.optional(),
		}),
	},
});

// Published legal policies (terms, privacy, cookies, subprocessors, acceptable
// use). Kept as content rather than route components so every revision shows up
// as a reviewable diff — which is what the policies themselves promise.
export const legal = defineDocs({
	dir: "../../packages/docs/content/legal",
	docs: {
		schema: pageSchema.extend({
			// Drives the "Last updated" line and the sitemap's lastmod.
			updated: frontmatterDate,
			// Position on the /legal index; lower sorts first.
			order: z.number(),
		}),
	},
});

export default defineConfig({
	mdxOptions: {
		remarkPlugins: [[remarkFeedbackBlock]],
	},
});
