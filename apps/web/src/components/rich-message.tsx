import { Fragment, type ReactNode } from "react";
import type { MessageMarkupSchema, MessageMetadata, MessagePart } from "@/paraglide/runtime";

type MarkupMessage<Inputs, Markup extends MessageMarkupSchema> = ((inputs: Inputs) => string) & {
	parts: (inputs: Inputs) => MessagePart[];
} & MessageMetadata<Inputs, unknown, Markup>;

type TagRenderers<Markup extends MessageMarkupSchema> = { [Tag in keyof Markup]: (children: ReactNode) => ReactNode };

/**
 * Renders a message whose markup tags (`{#link}…{/link}`) wrap React elements, so a sentence with a link or
 * bold text inside it stays one message that a translator can reorder.
 */
export function RichMessage<Inputs, Markup extends MessageMarkupSchema>({
	message,
	inputs,
	tags,
}: {
	message: MarkupMessage<Inputs, Markup>;
	inputs?: Inputs;
	tags: TagRenderers<Markup>;
}) {
	return (
		<>{renderParts(message.parts(inputs as Inputs), tags as Record<string, (children: ReactNode) => ReactNode>)}</>
	);
}

function renderParts(parts: MessagePart[], tags: Record<string, (children: ReactNode) => ReactNode>): ReactNode[] {
	const root: ReactNode[] = [];
	const stack: { name: string; children: ReactNode[] }[] = [];
	const current = () => stack.at(-1)?.children ?? root;
	parts.forEach((part, index) => {
		if (part.type === "text") {
			current().push(part.value);
		} else if (part.type === "markup-start") {
			stack.push({ name: part.name, children: [] });
		} else if (part.type === "markup-end") {
			const open = stack.pop();
			if (!open) return;
			current().push(<Fragment key={index}>{tags[open.name]?.(open.children) ?? open.children}</Fragment>);
		} else {
			current().push(<Fragment key={index}>{tags[part.name]?.(null)}</Fragment>);
		}
	});
	// A tag a translation never closes still shows its text, unwrapped, rather than dropping it.
	for (const open of stack) root.push(...open.children);
	return root;
}
