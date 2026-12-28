---
"@workspace/worker": patch
"@workspace/lib": patch
---

The worker now recovers on its own after a database connection disruption instead of stalling until restarted.
