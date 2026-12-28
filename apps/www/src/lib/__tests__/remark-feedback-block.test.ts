import { describe, expect, it } from "vitest";
import { remarkFeedbackBlock } from "@/lib/remark-feedback-block";

const text = (value: string) => ({ type: "text", value });
const paragraph = (value: string) => ({ type: "paragraph", children: [text(value)] });

function blocks(children: Parameters<ReturnType<typeof remarkFeedbackBlock>>[0][]) {
	const tree = { type: "root", children };
	remarkFeedbackBlock()(tree);
	return tree.children;
}

const attribute = (name: string, value: string) => ({ type: "mdxJsxAttribute", name, value });

describe("remarkFeedbackBlock", () => {
	it("keeps the block IDs that existing feedback was recorded against", () => {
		expect(blocks([paragraph("Hello world")])[0]).toMatchObject({
			name: "FeedbackBlock",
			attributes: [attribute("id", "3e25960a79dbc69b"), attribute("body", "Hello world")],
		});
	});

	it("gives repeated text on a page distinct IDs", () => {
		const [first, second] = blocks([paragraph("Hello world"), paragraph("Hello world")]);
		expect(first).toMatchObject({ attributes: [attribute("id", "3e25960a79dbc69b"), {}] });
		expect(second).toMatchObject({ attributes: [attribute("id", "3e25960a79dbc69b-1"), {}] });
	});

	it("wraps list items once and leaves headings and components alone", () => {
		const heading = { type: "heading", children: [text("Title")] };
		const component = { type: "mdxJsxFlowElement", name: "Callout", children: [paragraph("Inside")] };
		const list = { type: "list", children: [{ type: "listItem", children: [paragraph("Item")] }] };
		expect(blocks([heading, component, list])).toMatchObject([
			{ type: "heading" },
			{ name: "Callout", children: [{ type: "paragraph" }] },
			{ type: "list", children: [{ name: "FeedbackBlock", children: [{ children: [{ type: "paragraph" }] }] }] },
		]);
	});
});
