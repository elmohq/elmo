---
"@workspace/lib": patch
---

Two jobs for the same prompt no longer run at the same time, so a manual retry or a platform added while a run is in flight can't pay for the same target twice.
