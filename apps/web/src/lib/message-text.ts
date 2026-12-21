/** A message function, so the text is looked up for the locale at render time instead of at module load. */
export type MessageText = string | (() => string);

export const resolveText = (text: MessageText): string => (typeof text === "function" ? text() : text);
