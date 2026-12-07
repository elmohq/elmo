import { MAX_ALIASES } from "@workspace/lib/constants";
import * as z from "zod";

export const aliasesInputSchema = z
	.array(z.string())
	.max(MAX_ALIASES, `aliases can have at most ${MAX_ALIASES} entries`);
