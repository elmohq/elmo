---
"@workspace/lib": patch
---

The `mentionCount` in the runs API and MCP run tools no longer counts one mention twice when an alias is part of the name, such as Santander in Banco Santander. Runs judged earlier keep their previous count. None of the charts in the dashboard were affected.
