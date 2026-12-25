import { createHash } from "node:crypto";

interface MarkdownNode {
	type: string;
	value?: unknown;
	children?: MarkdownNode[];
	[key: string]: unknown;
}

const FEEDBACK_TYPES: ReadonlySet<string> = new Set(["paragraph", "image", "listItem"]);

function flattenText(node: MarkdownNode): string {
	if (node.children) return node.children.map(flattenText).join("");
	return typeof node.value === "string" ? node.value : "";
}

function feedbackBlock(node: MarkdownNode, id: string, body: string): MarkdownNode {
	return {
		type: "mdxJsxFlowElement",
		name: "FeedbackBlock",
		attributes: [
			{ type: "mdxJsxAttribute", name: "id", value: id },
			{ type: "mdxJsxAttribute", name: "body", value: body },
		],
		children: [node],
	};
}

/**
 * Wraps each paragraph, image, and list item in `<FeedbackBlock id body>`.
 * Feedback analytics group by the ID, so changing how it is derived splits a
 * block's history.
 */
export function remarkFeedbackBlock() {
	return (tree: MarkdownNode) => {
		const counts = new Map<string, number>();

		function blockId(body: string): string {
			const hash = createHash("md5").update(body).digest("hex").substring(0, 16);
			const count = counts.get(hash) ?? 0;
			counts.set(hash, count + 1);
			return count > 0 ? `${hash}-${count}` : hash;
		}

		function wrap(node: MarkdownNode): MarkdownNode {
			if (node.type === "mdxJsxFlowElement") return node;
			const body = FEEDBACK_TYPES.has(node.type) ? flattenText(node).trim() : "";
			if (body) return feedbackBlock(node, blockId(body), body);
			if (node.children) node.children = node.children.map(wrap);
			return node;
		}

		wrap(tree);
	};
}
