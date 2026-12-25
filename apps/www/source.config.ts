import { defineConfig } from "fumadocs-mdx/config";
import { remarkFeedbackBlock } from "./src/lib/remark-feedback-block";

export default defineConfig({
	mdxOptions: {
		remarkPlugins: [[remarkFeedbackBlock]],
	},
});
