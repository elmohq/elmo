---
"@workspace/worker": patch
"@workspace/lib": patch
---

The worker now recovers from silently dropped database connections instead of stalling until restarted.
