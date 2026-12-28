import { loader } from "fumadocs-core/source";
import { blog } from "@/lib/collections";

// Second fumadocs source (alongside docs in @/lib/source) for the resources
// blog. Server-only — importing this pulls in fumadocs-core/source and the
// content collections, so only import it inside server functions and
// server route handlers, never from client components.
export const blogSource = loader({ blog: blog.toFumadocsSource() }, { baseUrl: "/blog" });
