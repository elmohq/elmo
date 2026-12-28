---
"@workspace/worker": patch
"@workspace/web": patch
"@workspace/lib": patch
---

A prompt whose providers keep failing now backs off all the way to its normal cadence instead of restarting on the shortest retry delays.
