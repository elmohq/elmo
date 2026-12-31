---
"@elmohq/cli": patch
---

Passwords and keys that contain a dollar sign now reach Elmo unchanged when you set it up with `elmo init`, and `elmo upgrade` leaves your existing `.env` values as you wrote them.
