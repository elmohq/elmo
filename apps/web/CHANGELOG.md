# @workspace/web

## 0.8.3

### Patch Changes

- bed2034: The competitors page now says that competitor updates take a few minutes to show, instead of implying they only apply to future answers.
- 53c50ff: Query fan-out keeps accented and non-Latin words whole in its term and word-change lists (`Selbstständige` no longer becomes `selbst` and `ndige`).
- 7372f93: Onboarding keeps accented and other non-ASCII letters in suggested tags (`moderação` no longer becomes `modera-o`).
- d8623b4: "Clear Filters" in the command palette now clears country and language filters too.
- d3fadf2: Filtering by several tags now shows only prompts that carry all of the selected tags.
- aec0da8: Visibility charts always scale the y-axis from 0% to 100%, instead of stopping at the highest recorded value.
- a84e6e8: Show each group of prompt variants as one visibility card, titled with the parent prompt and counting every variant's runs.
- Updated dependencies [77fb37c]
- Updated dependencies [d3fadf2]
  - @workspace/lib@0.8.3
  - @workspace/api-spec@0.8.3
  - @workspace/deployment@0.8.3
  - @workspace/config@0.8.3
  - @workspace/og@0.8.3
  - @workspace/ui@0.8.3

## 0.8.2

### Patch Changes

- Updated dependencies [de9837b]
- Updated dependencies [6e9eb84]
- Updated dependencies [d7d5c90]
  - @workspace/lib@0.8.2
  - @workspace/config@0.8.2
  - @workspace/deployment@0.8.2
  - @workspace/og@0.8.2
  - @workspace/api-spec@0.8.2
  - @workspace/ui@0.8.2

## 0.8.1

### Patch Changes

- ac4d3a2: Press Cmd+K (Ctrl+K on Windows and Linux) to jump to any page, brand, or prompt.
- @workspace/api-spec@0.8.1
  - @workspace/config@0.8.1
  - @workspace/deployment@0.8.1
  - @workspace/lib@0.8.1
  - @workspace/og@0.8.1
  - @workspace/ui@0.8.1

## 0.8.0

### Minor Changes

- 506eea6: Prompts can now be asked from a chosen country: set a default on the brand or choose one per prompt, translate prompts into other languages, and filter every dashboard page, the API, and MCP by country and language.

### Patch Changes

- 1b29482: Prompts can now have variants: other wordings of the same question, grouped under it in prompt settings and each tracked as its own prompt.
- Updated dependencies [506eea6]
- Updated dependencies [1b29482]
  - @workspace/api-spec@0.8.0
  - @workspace/config@0.8.0
  - @workspace/deployment@0.8.0
  - @workspace/lib@0.8.0
  - @workspace/og@0.8.0
  - @workspace/ui@0.8.0

## 0.7.13

### Patch Changes

- dd73c7a: A brand or competitor can have at most 50 aliases.
- 556b213: Set `DATABASE_POOL_MAX` to cap how many database connections the web app and worker each keep open; serverless hosts default to 5.
- ccd92a3: Charts no longer drop or shift a day when the selected date range crosses a daylight-saving change in your timezone.
- bba5c7d: Visibility charts now render faster, so filtering, sorting and scrolling the prompt list are smoother.
- ff60b66: The visibility page now loads its data with the page instead of after it, so charts appear sooner.
- db0c4d7: Saving a new brand slug or creating an organization no longer stalls for a few seconds before the page moves.
- 3235bb9: A tab left open after its session ends now sends you to sign in again and back to the same page, instead of showing empty or broken data.
- e87f7ed: The sign-in page now sends you straight to your destination when you're already signed in, including after signing in from another tab.
- 61b902b: The API now returns a 400 for an out-of-range or non-numeric page, limit, kMentions, or kCitations instead of clamping it into range.
- b307dc1: Meta can now be tracked through Cloro with the `meta:cloro:online` scrape target, which reads the answer that signed-out visitors get at meta.ai.
- 38c4e74: Filtering by tag and searching prompts on the visibility page now apply instantly instead of waiting on the server.
- Updated dependencies [2dc9af2]
- Updated dependencies [a6b5d1a]
- Updated dependencies [61b902b]
- Updated dependencies [1f69943]
- Updated dependencies [b307dc1]
  - @workspace/lib@0.7.13
  - @workspace/api-spec@0.7.13
  - @workspace/deployment@0.7.13
  - @workspace/config@0.7.13
  - @workspace/og@0.7.13
  - @workspace/ui@0.7.13

## 0.7.12

### Patch Changes

- 0e36796: Admins can now impersonate other users.
- f167423: The citations page now has a table showing which channels (own website, YouTube, Reddit, review sites, etc) AI models cite and how often answers citing each one mention you and each competitor.
- @workspace/api-spec@0.7.12
  - @workspace/config@0.7.12
  - @workspace/deployment@0.7.12
  - @workspace/lib@0.7.12
  - @workspace/og@0.7.12
  - @workspace/ui@0.7.12

## 0.7.11

### Patch Changes

- 1102815: The MCP endpoint no longer hands connected clients an empty event stream they reconnect to every second, which could add tens of thousands of requests a day per client.
- @workspace/api-spec@0.7.11
  - @workspace/config@0.7.11
  - @workspace/deployment@0.7.11
  - @workspace/lib@0.7.11
  - @workspace/og@0.7.11
  - @workspace/ui@0.7.11

## 0.7.10

### Patch Changes

- 13dd6af: Sentry now traces each worker job with its database calls, leaves health checks out of web traces, and raises an issue when the worker stops running.
- Updated dependencies [3db9f08]
  - @workspace/lib@0.7.10
  - @workspace/deployment@0.7.10
  - @workspace/api-spec@0.7.10
  - @workspace/config@0.7.10
  - @workspace/og@0.7.10
  - @workspace/ui@0.7.10

## 0.7.9

### Patch Changes

- ed4432f: The Microsoft Copilot app now requires a sign-in, so Elmo no longer scrapes it and tracks Bing AI Mode, the AI answer Bing still shows signed-out visitors, in its place. Brands that picked Copilot now track Bing AI Mode, which starts its own history. Past Copilot runs are kept and still count under "All models", but Copilot is no longer an option in the model filter. For self-hosted users, every `copilot` scrape target is skipped after upgrading, so replace it in `SCRAPE_TARGETS` with `bing-ai-mode:cloro:online` or `bing-ai-mode:searchapi:online` to keep collecting. The LLMs settings page lists any skipped scrape target with its replacement until you do.
- 880f913: Elmo Cloud's premium Grok tracking moved from Grok 4.5 at default reasoning effort to Grok 4.7 at minimal reasoning effort. On self-hosted deployments, Grok targets through OpenRouter now use minimal reasoning effort, which reduces their cost per run; the Grok version stays whatever your `SCRAPE_TARGETS` pins.
- a4d8390: Fixed the MCP analytics tools reading a `start` or `end` without an offset in the server's time zone; they now reject it, as the API does.
- 7de432f: Added Meta AI (Muse Spark) as a premium model for Elmo Cloud. Self-hosted users can track it by adding `meta:openrouter:meta/muse-spark-1.3:online` to `SCRAPE_TARGETS`.
- a9aa769: With OpenRouter, onboarding and opportunities research now return structured results more reliably.
- a9aa769: Web search through OpenRouter now uses OpenRouter's web search tool in place of the deprecated `:online` alias, which also saves money on Perplexity runs.
- ed4432f: Elmo Cloud now offers Perplexity Sonar as a premium model.
- 7650f38: Fixed a spurious "Invalid API key" error logged for MCP requests signed in with OAuth.
- 2590faf: Additional domains in brand settings and onboarding now skip domains your website or another listed domain already covers, and accept pasted lists.
- ed4432f: Perplexity now requires a sign-in, so no scraping provider can reach it and Elmo no longer scrapes it. On Elmo Cloud, Perplexity is no longer a scraped engine: brands that picked it have an open slot to fill under Settings → LLMs, and Perplexity is tracked through Sonar as a premium model instead. For self-hosted users, every scraped `perplexity` target is skipped after upgrading, so replace it in `SCRAPE_TARGETS` with `perplexity:openrouter:perplexity/sonar:online` or `perplexity:dataforseo:online` to keep collecting. The LLMs settings page lists any skipped scrape target with its replacement until you do. Sonar API runs cost 2-5x what a scrape did, and Sonar Pro and Sonar Reasoning Pro cost more still. Past Perplexity runs are kept.
- 8d854f3: Fixed a bug in `/api/v1/prompts/{promptId}/runs` and the `list_runs` MCP tool, where `createdAt` values were Postgres-formatted strings instead of valid RFC 3339 timestamps.
- Updated dependencies [ed4432f]
- Updated dependencies [ed4432f]
  - @workspace/lib@0.7.9
  - @workspace/deployment@0.7.9
  - @workspace/api-spec@0.7.9
  - @workspace/config@0.7.9
  - @workspace/og@0.7.9
  - @workspace/ui@0.7.9

## 0.7.8

### Patch Changes

- 4a4ec93: Fixed the brand analysis API accepting a `maxCompetitors` or `maxPrompts` above the documented maximum of 100.
- be639cb: Fixed the API and MCP tools reporting a plan's billing interval as `month` or `year` instead of the documented `monthly` or `annual`.
- b504e08: The citation flow chart counts a page once even when AI engines tag its links with UTM parameters.
- aa55138: The demo now invites visitors to start their own Elmo Cloud workspace, including when they try to save a change.
- 0a7cd97: Stop a prompt's scheduled run being charged twice when its job outlives a 15-minute expiry.
- 7a8a3a8: Show the last used sign-in method when returning to Elmo Cloud.
- a6c87c2: Reports now show how far along they are, and one whose worker died is marked failed instead of appearing to run forever.
- c82f25f: A rate-limited API request's `Retry-After` header now gives the wait in seconds instead of milliseconds, and the API reference lists it as the only header a `429` carries.
- 94b01f8: Fixed the API's prompt runs list rejecting an out-of-range `page` or `limit` with a `400` instead of clamping it as documented.
- d59eee3: Remove the stray divider and empty space at the bottom of the account menu in the demo.
- Updated dependencies [7a8a3a8]
- Updated dependencies [c82f25f]
  - @workspace/deployment@0.7.8
  - @workspace/lib@0.7.8
  - @workspace/api-spec@0.7.8
  - @workspace/config@0.7.8
  - @workspace/og@0.7.8
  - @workspace/ui@0.7.8

## 0.7.7

### Patch Changes

- d5689fb: Add a citation flow chart to the citations page that shows which AI engines cite any domain — yours, a competitor's or a third party's — and which of its sections and pages they cite.
- 9139b0a: Added Cloudflare Turnstile bot protection to Elmo Cloud email sign-up, sign-in, and password reset.
- e139254: The API's cited URLs, cited domains and query fan-out lists are paginated and searchable, so large brands no longer get responses too big to return.
- 25b2959: Keep light-colored brand icons with transparent backgrounds visible on the site.
- 0982452: Additional citations and sentiment page speed optimizations.
- e1b0c18: Added a `/.well-known/change-password` redirect to the in-app change-password page.
- Updated dependencies [9139b0a]
- Updated dependencies [e139254]
- Updated dependencies [0982452]
  - @workspace/deployment@0.7.7
  - @workspace/api-spec@0.7.7
  - @workspace/lib@0.7.7
  - @workspace/config@0.7.7
  - @workspace/og@0.7.7
  - @workspace/ui@0.7.7

## 0.7.6

### Patch Changes

- dfb4d72: Fixed sign-in and API requests failing until a server restart after a brief database connection error at startup.
- 925390b: The citations page loads faster for long date ranges.
- 6745dff: The sentiment page loads faster.
- 8f1f968: Added a `/api/health` endpoint for uptime monitors.
- e14cf97: Elmo Cloud plans can now track Kimi as one of their platforms.
- 0355b6b: Removes "Title Changes" tab from the citations page. It wasn't very useful since providers don't surface titles consistently.
- Updated dependencies [dfb4d72]
- Updated dependencies [925390b]
- Updated dependencies [98fc42e]
  - @workspace/lib@0.7.6
  - @workspace/deployment@0.7.6
  - @workspace/api-spec@0.7.6
  - @workspace/config@0.7.6
  - @workspace/og@0.7.6
  - @workspace/ui@0.7.6

## 0.7.5

### Patch Changes

- @workspace/api-spec@0.7.5
  - @workspace/config@0.7.5
  - @workspace/deployment@0.7.5
  - @workspace/lib@0.7.5
  - @workspace/og@0.7.5
  - @workspace/ui@0.7.5

## 0.7.4

### Patch Changes

- fb89931: Show query availability on the Query Fan-Out page before any web-search runs come in.
- db38a42: The web and worker images now ship with Node.js 24.22.1, which includes the [October 2026 Node.js security fixes](https://nodejs.org/en/blog/vulnerability), so self-hosted installs should update.
- @workspace/api-spec@0.7.4
  - @workspace/config@0.7.4
  - @workspace/deployment@0.7.4
  - @workspace/lib@0.7.4
  - @workspace/og@0.7.4
  - @workspace/ui@0.7.4

## 0.7.3

### Patch Changes

- 5cdd077: Show which engines reveal their web searches on the Query Fan-Out page, and flag any that stopped.
- Updated dependencies [cacc8f9]
  - @workspace/lib@0.7.3
  - @workspace/deployment@0.7.3
  - @workspace/api-spec@0.7.3
  - @workspace/config@0.7.3
  - @workspace/og@0.7.3
  - @workspace/ui@0.7.3

## 0.7.2

### Patch Changes

- @workspace/api-spec@0.7.2
  - @workspace/config@0.7.2
  - @workspace/deployment@0.7.2
  - @workspace/lib@0.7.2
  - @workspace/og@0.7.2
  - @workspace/ui@0.7.2

## 0.7.1

### Patch Changes

- 345c66d: The sentiment page's quotes now open on praise, with mixed and criticism in their own tabs, and each card explains what its numbers mean.
- @workspace/api-spec@0.7.1
  - @workspace/config@0.7.1
  - @workspace/deployment@0.7.1
  - @workspace/lib@0.7.1
  - @workspace/og@0.7.1
  - @workspace/ui@0.7.1

## 0.7.0

### Patch Changes

- 723f6fd: Center company names and icons in their rows and number each company in the company-by-model tables on the overview and sentiment pages.
- 0ac774b: Read the text of older ChatGPT and Claude responses recorded before Elmo stored which provider fetched them.
- 723f6fd: Scroll the company-by-model tables to your brand when it ranks below the visible rows.
- Updated dependencies [0ac774b]
- Updated dependencies [f5b579c]
  - @workspace/lib@0.7.0
  - @workspace/deployment@0.7.0
  - @workspace/api-spec@0.7.0
  - @workspace/config@0.7.0
  - @workspace/og@0.7.0
  - @workspace/ui@0.7.0

## 0.6.2

### Patch Changes

- a0b6c62: Explain what the competitive landscape's chart shows in an info tooltip that follows the selected measure.
- 54cdb8d: Sentiment is now a 0–100 score where neutral answers count as 50 rather than against your brand, and the API returns it as `score` in place of `positiveShare` and `negativeShare`.
- 2d5ecba: The overview fits the screen without a sliver of page scroll on laptop-sized displays.
- 8d0a743: The overview page now lines up with the other brand pages, so the title no longer shifts when you switch between them.
- aefe208: The brand dashboard pages fit phone screens better.
- f25517e: The overview's Position card now shows an up arrow when your position improves.
- 4d9975a: Sort the company-by-model tables on the overview and sentiment pages by any model, or by the overall figure, by clicking its column header.
- ccf05e0: The Sentiment by Prompt table now lists the highest scores first, adds a Positive column, and sorts by Mentions, Score, Positive or Negative when you click a header.
- 3320670: Hover the visibility sparkline on the Visibility page to see each day's value.
- Updated dependencies [54cdb8d]
  - @workspace/api-spec@0.6.2
  - @workspace/config@0.6.2
  - @workspace/deployment@0.6.2
  - @workspace/lib@0.6.2
  - @workspace/og@0.6.2
  - @workspace/ui@0.6.2

## 0.6.1

### Patch Changes

- 1a39665: The overview fits on one screen, and long competitor lists scroll in place on the overview and sentiment pages.
- @workspace/api-spec@0.6.1
  - @workspace/config@0.6.1
  - @workspace/deployment@0.6.1
  - @workspace/lib@0.6.1
  - @workspace/og@0.6.1
  - @workspace/ui@0.6.1

## 0.6.0

### Patch Changes

- caf6bfb: The API and MCP tools return each answer's mention assessments with sentiment and position, and sentiment and average position for the brand, each competitor, model and prompt, with daily series (experimental).
- a13f07e: Show sentiment toward your brand and its average position among the companies AI answers name on the overview, and the passage behind each mention and each company's position on responses.
- 416fa38: The overview now leads with visibility, share of voice, sentiment and position cards and compares you with competitors by model, and Share of Voice charts your top competitors over time.
- 17b84bf: A new Sentiment page shows how AI answers describe your brand, responses can be filtered and sorted by tone, and clicking a company on a response highlights the passage its tone was read from.
- Updated dependencies [caf6bfb]
- Updated dependencies [1334ce8]
  - @workspace/api-spec@0.6.0
  - @workspace/lib@0.6.0
  - @workspace/deployment@0.6.0
  - @workspace/config@0.6.0
  - @workspace/og@0.6.0
  - @workspace/ui@0.6.0

## 0.5.2

### Patch Changes

- Updated dependencies [d93ea18]
  - @workspace/config@0.5.2
  - @workspace/deployment@0.5.2
  - @workspace/lib@0.5.2
  - @workspace/og@0.5.2
  - @workspace/api-spec@0.5.2
  - @workspace/ui@0.5.2

## 0.5.1

### Patch Changes

- 57653b2: Restore the category colors on citation badges.
- @workspace/api-spec@0.5.1
  - @workspace/config@0.5.1
  - @workspace/deployment@0.5.1
  - @workspace/lib@0.5.1
  - @workspace/og@0.5.1
  - @workspace/ui@0.5.1

## 0.5.0

### Minor Changes

- f1daf53: All stats in the UI and API are significantly faster. This is a large migration and there may be a delay for stats to appear initially as the worker backfills.

### Patch Changes

- f1daf53: Citation lists now show one title and page type per page whatever the date range, count each prompt citing a page once, and report exact average positions.
- f1daf53: Fixed the overview counting runs from disabled prompts when a brand had no enabled prompts.
- f1daf53: Fixed competitors that share a name being counted twice per response in share of voice and listed twice in prompt stats.
- f1daf53: Fixed the per-model citation counts in the analytics API which would leave out citations from some runs with web search.
- a55f182: Response search now matches only the answer text, not the provider's raw response data.
- Analytics window boundaries are rounded to the quarter hour.
- Updated dependencies [f1daf53]
- Updated dependencies [a55f182]
  - @workspace/lib@0.5.0
  - @workspace/api-spec@0.5.0
  - @workspace/deployment@0.5.0
  - @workspace/config@0.5.0
  - @workspace/og@0.5.0
  - @workspace/ui@0.5.0

## 0.4.6

### Patch Changes

- ee6d260: Add a Skill page under Docs that shows how to install the `aeo` skill for Claude Code, Cursor, Codex, and other agents.
- 76efbc6: Support chat on Elmo Cloud now opens from a button in the header instead of a floating bubble that covered page controls.
- 7b1f35c: Fixed alignment issue for the team invite email for users with a password manager.
- @workspace/api-spec@0.4.6
  - @workspace/config@0.4.6
  - @workspace/deployment@0.4.6
  - @workspace/lib@0.4.6
  - @workspace/og@0.4.6
  - @workspace/ui@0.4.6

## 0.4.5

### Patch Changes

- dab250c: The "All time" range now covers a brand's whole history on every page, instead of stopping at the last 12 months or two years on some of them.
- 4367820: The API Docs settings page now shows how to install and call the TypeScript and Python SDKs.
- 8fffca1: Added start and end date pickers to the dashboard lookback filter, usable alone or together and kept in the shareable URL.
- 365e583: Fixed date ranges outside UTC starting at the wrong hour, which pulled in or dropped runs from the edge of the first day.
- 772574c: The prompts page can now suggest new prompts your brand doesn't track yet, added to your list for you to review before saving.
- 1b027e3: Responses page paging now returns to the top, stays clear of the chat button, and shows when a search is still loading.
- Updated dependencies [4ec5ac9]
- Updated dependencies [9957eef]
  - @workspace/lib@0.4.5
  - @workspace/deployment@0.4.5
  - @workspace/api-spec@0.4.5
  - @workspace/config@0.4.5
  - @workspace/og@0.4.5
  - @workspace/ui@0.4.5

## 0.4.4

### Patch Changes

- b48f545: Elmo's startup check now asks for a direct LLM key when onboarding needs one, counts provider keys saved in the app, and no longer requires the whitelabel parent-app link.
- 46c2c7a: The billing page now leads with your plan, total cost, and usage side by side, with the full plan comparison folded away until you ask for it.
- 2e32431: Fixed the competitor limit being exceeded when several requests added competitors to a brand at the same time.
- 76ec134: Reports accept other names a brand goes by, and count a mention of any of them as a brand mention.
- ee757a2: Add a Responses page that lists every AI answer for a brand, searchable by its text and filterable by prompt.
- 5b00a9c: Fix a critical cross-site scripting vulnerability in TanStack Start.
- Updated dependencies [b48f545]
- Updated dependencies [1980c7d]
- Updated dependencies [280e5f3]
- Updated dependencies [76ec134]
  - @workspace/config@0.4.4
  - @workspace/lib@0.4.4
  - @workspace/api-spec@0.4.4
  - @workspace/deployment@0.4.4
  - @workspace/og@0.4.4
  - @workspace/ui@0.4.4

## 0.4.3

### Patch Changes

- 7937d49: Fixed the API and MCP tools reporting when a prompt first ran as several hours off on servers set to a timezone other than UTC.
- Updated dependencies [10bc2f0]
  - @workspace/lib@0.4.3
  - @workspace/deployment@0.4.3
  - @workspace/api-spec@0.4.3
  - @workspace/config@0.4.3
  - @workspace/og@0.4.3
  - @workspace/ui@0.4.3

## 0.4.2

### Patch Changes

- 208301d: The API, API Keys, and MCP settings pages now say when access is disabled in demo mode, instead of handing out connection steps that the server refuses.
- a0cd449: Dialogs no longer flash a dark backdrop as they close.
- 97707a9: Removed an unused CORS header from the MCP server's sign-in challenge.
- e350e87: Fixed prompt run history revealing whether a prompt id exists to signed-out visitors.
- @workspace/api-spec@0.4.2
  - @workspace/config@0.4.2
  - @workspace/deployment@0.4.2
  - @workspace/lib@0.4.2
  - @workspace/og@0.4.2
  - @workspace/ui@0.4.2

## 0.4.1

### Patch Changes

- Updated dependencies [e2543e8]
  - @workspace/lib@0.4.1
  - @workspace/deployment@0.4.1
  - @workspace/api-spec@0.4.1
  - @workspace/config@0.4.1
  - @workspace/og@0.4.1
  - @workspace/ui@0.4.1

## 0.4.0

### Minor Changes

- c9142f7: Elmo now serves a full external API and an MCP server. `/api/v1` covers brands, prompts, competitors, reports, analytics, models, tags, and opportunities. `/api/mcp` connects Claude Code, Codex, Cursor, OpenCode, and VS Code, either by signing in from the client or with an API key. Keys belong to an organization and are issued read-only or read-write from Settings, which now also has API and MCP pages describing your own deployment.

### Patch Changes

- 8c953b1: Every `/api/v1` list response now includes a `data` array. The `brands`, `prompts`, `competitors`, and `reports` keys still carry the same array and will be removed in a future release.
- 8eac13b: Citation categorization now covers developer docs, blog subdomains, software directories, and Google link wrappers.
- e30d6d4: Redesigned the Open Graph share images with a cleaner layout, headline sizing that fits long titles, and the app's host in the footer.
- Updated dependencies [8c953b1]
- Updated dependencies [f6e90d9]
- Updated dependencies [99f537c]
- Updated dependencies [c9142f7]
- Updated dependencies [e30d6d4]
- Updated dependencies [aa8c80d]
  - @workspace/api-spec@0.4.0
  - @workspace/lib@0.4.0
  - @workspace/og@0.4.0
  - @workspace/deployment@0.4.0
  - @workspace/config@0.4.0
  - @workspace/ui@0.4.0

## 0.3.0

### Minor Changes

- 78593b9: Adds support for [Elmo Cloud](https://app.elmohq.com/).

### Patch Changes

- cf0caf0: Moved the admin links into the account menu so the sidebar only shows nav for where you are; admin routes keep them on the sidebar.
- 1f32756: Fixed citation position calculation bug for Claude.
- da87272: Rebuilt the interface on Base UI, so menus, dialogs, tooltips and form controls behave more consistently across keyboard and assistive tech.
- 3ba2e5a: Added a "book a demo" call to action to the sign-in and sign-up pages and to the get-started section of the site.
- 1f32756: Prevent the citations page from showing citations from disabled prompts.
- 8ed9ef3: The sign-up page now closes as soon as a self-hosted instance has its first account, instead of staying reachable until the server restarts.
- d8a37e5: The account menu offers a single Switch Brand link instead of listing every organization once you belong to more than three.
- 1f32756: Track up to 500 competitors per brand.
- 1f32756: AI citations are now de-duplicated by URL for a specific answer, so pages cited more than once count only one time.
- 78593b9: Choose which AI platforms a brand tracks directly from the LLMs settings page.
- f4f7ef2: Improve visibility chart accessibility for colorblind users. Your brand's lines are emphasized and you can click on an entry in the legend to isolate a competitor's line in the graph.
- 78593b9: The account menu lists every organization (not just brands) you belong to.
- f87d2e2: Dashboard URLs now include the organization and the brand — `/app/org/{organization}/brand/{brand}`.
- f87d2e2: An organization's brands, team, and plan each have their own settings page, and its name and URL can be changed there.
- 3ba2e5a: The password reset pages now match the sign-in and sign-up layout.
- 58ff775: Keep a brand's prompts editable when it already holds more than the prompt limit.
- 1f46b62: Fix broken docs link in `elmo init` and the LLMs settings page.
- 3358b9f: Fix a crash in the onboarding wizard and competitor/prompt editors on deployments served over plain HTTP, where `crypto.randomUUID` is unavailable.
- 1c4d39c: Support "GitHub Flavored Markdown" on prompt detail pages. LLM responses now render tables, strikethroughs, and URL autolinks more correctly.
- 41545b6: Authentication and organization entry pages now show descriptive, deployment-aware browser tab titles.
- 3ba2e5a: The sign-in and sign-up pages now explain what Elmo does, which engines it tracks, and who already uses it — with self-hosted instances also shown what the managed cloud offers.
- 78593b9: Self-hosted deployments now show each tracked platform's estimated cost on the LLMs settings page, plus which providers to configure for the platforms they aren't tracking yet.
- c596f61: Show brand and competitor icons across the dashboard.
- Updated dependencies [1f32756]
- Updated dependencies [d4e5db4]
- Updated dependencies [da87272]
- Updated dependencies [3ba2e5a]
- Updated dependencies [9633ca2]
- Updated dependencies [78593b9]
- Updated dependencies [1f32756]
- Updated dependencies [1f32756]
- Updated dependencies [78593b9]
- Updated dependencies [f4f7ef2]
- Updated dependencies [78593b9]
- Updated dependencies [f87d2e2]
- Updated dependencies [f87d2e2]
- Updated dependencies [58ff775]
- Updated dependencies [1f46b62]
- Updated dependencies [1c4d39c]
- Updated dependencies [78593b9]
- Updated dependencies [78593b9]
- Updated dependencies [78593b9]
  - @workspace/lib@0.3.0
  - @workspace/whitelabel@0.3.0
  - @workspace/ui@0.3.0
  - @workspace/config@0.3.0
  - @workspace/cloud@0.3.0
  - @workspace/deployment@0.3.0
  - @workspace/og@0.3.0
  - @workspace/api-spec@0.3.0

## 0.2.19

### Patch Changes

- eaa54ce: Fixed the logo briefly rendering in a fallback font before swapping on the first page load.
- Updated dependencies [dac89d4]
  - @workspace/lib@0.2.19
  - @workspace/cloud@0.2.19
  - @workspace/whitelabel@0.2.19
  - @workspace/deployment@0.2.19
  - @workspace/api-spec@0.2.19
  - @workspace/config@0.2.19
  - @workspace/og@0.2.19
  - @workspace/ui@0.2.19

## 0.2.18

### Patch Changes

- d0187ed: Prompts can now be added in bulk by pasting one per line.
- d9faaec: Brand analysis can now be pointed at a full page URL to research a sub-brand, while mentions stay tracked against the site's domain.
- 6cd51af: The prompts page now keeps a save bar in view that flags unsaved changes, highlights the rows you edited, and warns before you navigate away or close the tab.
- 69b2b77: Sort prompts alphabetically on the prompt settings page.
- Updated dependencies [d0187ed]
- Updated dependencies [bfa6282]
- Updated dependencies [9394d65]
- Updated dependencies [d9faaec]
- Updated dependencies [72e7091]
  - @workspace/lib@0.2.18
  - @workspace/cloud@0.2.18
  - @workspace/whitelabel@0.2.18
  - @workspace/deployment@0.2.18
  - @workspace/api-spec@0.2.18
  - @workspace/config@0.2.18
  - @workspace/og@0.2.18
  - @workspace/ui@0.2.18

## 0.2.17

### Patch Changes

- edcb19d: Competitor domains can now be added by pasting a full URL.
- 5a0a40c: You can now use the keyboard to select tags for filtering.
- 9b1a20b: Show when an opportunities report was last evaluated.
- ab640a1: DeepSeek and Moonshot/Kimi models render with their own logos instead of generic icons.
- Updated dependencies [5a0a40c]
  - @workspace/ui@0.2.17
  - @workspace/whitelabel@0.2.17
  - @workspace/deployment@0.2.17
  - @workspace/api-spec@0.2.17
  - @workspace/cloud@0.2.17
  - @workspace/config@0.2.17
  - @workspace/lib@0.2.17
  - @workspace/og@0.2.17

## 0.2.16

### Patch Changes

- Updated dependencies [91de584]
  - @workspace/lib@0.2.16
  - @workspace/whitelabel@0.2.16
  - @workspace/deployment@0.2.16
  - @workspace/api-spec@0.2.16
  - @workspace/config@0.2.16
  - @workspace/og@0.2.16
  - @workspace/ui@0.2.16

## 0.2.15

### Patch Changes

- 43d23a3: Ensure the overview charts use the same timezone-specific x-axis.
  - @workspace/api-spec@0.2.15
  - @workspace/config@0.2.15
  - @workspace/deployment@0.2.15
  - @workspace/lib@0.2.15
  - @workspace/og@0.2.15
  - @workspace/ui@0.2.15
  - @workspace/whitelabel@0.2.15

## 0.2.14

### Patch Changes

- bb674b9: Onboarding brand analysis now runs in the background and is more resilient to failures, avoiding timeouts on slow analyses.
  - @workspace/api-spec@0.2.14
  - @workspace/config@0.2.14
  - @workspace/deployment@0.2.14
  - @workspace/lib@0.2.14
  - @workspace/og@0.2.14
  - @workspace/ui@0.2.14
  - @workspace/whitelabel@0.2.14

## 0.2.13

### Patch Changes

- 4272c19: Added new citation source categories and a Google AI Mode breakdown to the citations dashboard.
- 222fd4f: Local-mode deployments now support multiple brands. The brand switcher shows a "Create new brand" option that provisions a new org + admin membership for the user.
- 3f17708: Added the Google Shopping breakdown to a prompt's Citations tab on the prompt details page.
- 532d592: Added a sort control to the Visibility page.
- cf5a7da: Added a Query Fan-Out section showing the searches AI engines run for your prompts, with a prompt-to-query diff, the words engines add or drop, and the searches you're missing.
- c4505ba: Breaking: `/api/v1` DELETE endpoints now return the deleted resource directly instead of a `{ message, data }` wrapper (the deleted prompt includes a `deletedRunsCount` field), PATCH endpoints reject an empty body with a 400, an unparseable `website` on `/tools/analyze` is now a 400 instead of a 500, and 500 responses no longer echo internal error messages.
- Updated dependencies [c4505ba]
  - @workspace/api-spec@0.2.13
  - @workspace/config@0.2.13
  - @workspace/deployment@0.2.13
  - @workspace/lib@0.2.13
  - @workspace/og@0.2.13
  - @workspace/ui@0.2.13
  - @workspace/whitelabel@0.2.13

## 0.2.12

### Patch Changes

- @workspace/api-spec@0.2.12
- @workspace/config@0.2.12
- @workspace/deployment@0.2.12
- @workspace/lib@0.2.12
- @workspace/og@0.2.12
- @workspace/ui@0.2.12
- @workspace/whitelabel@0.2.12

## 0.2.11

### Patch Changes

- 4ccba7a: Add "Share of Voice" and "Opportunities" pages.
- 4ccba7a: Fix "current visibility" to show the latest point of the carried-forward trend (the value the line ends on) instead of the whole-window average, so the headline number matches the chart beside it.
- 4ccba7a: Fix the sidebar showing only "Overview" after the onboarding wizard finishes in local mode, until the page is refreshed.
- 4ccba7a: Fix the visibility page failing to load for brands with many active prompts.
  - @workspace/api-spec@0.2.11
  - @workspace/config@0.2.11
  - @workspace/deployment@0.2.11
  - @workspace/lib@0.2.11
  - @workspace/og@0.2.11
  - @workspace/ui@0.2.11
  - @workspace/whitelabel@0.2.11

## 0.2.10

### Patch Changes

- b716c43: Fix the dashboard briefly showing "No Data Yet" with "none are currently enabled" right after the onboarding wizard finishes in local mode.
- 2d8fd8c: Bulk-select prompts in the editor (settings and onboarding) to enable or disable many at once.
- Updated dependencies [520aef4]
  - @workspace/lib@0.2.10
  - @workspace/whitelabel@0.2.10
  - @workspace/deployment@0.2.10
  - @workspace/api-spec@0.2.10
  - @workspace/config@0.2.10
  - @workspace/og@0.2.10
  - @workspace/ui@0.2.10

## 0.2.9

### Patch Changes

- 2173aa8: Accept bare domains (e.g. `example.com`) in the brand website field and normalize the stored value to the origin (`https://example.com/products` is saved as `https://example.com/`).
- 1ee1955: Show the signup screen instead of login on a fresh local deployment.
  - @workspace/api-spec@0.2.9
  - @workspace/config@0.2.9
  - @workspace/deployment@0.2.9
  - @workspace/lib@0.2.9
  - @workspace/og@0.2.9
  - @workspace/ui@0.2.9
  - @workspace/whitelabel@0.2.9

## 0.2.8

### Patch Changes

- @workspace/api-spec@0.2.8
- @workspace/config@0.2.8
- @workspace/deployment@0.2.8
- @workspace/lib@0.2.8
- @workspace/og@0.2.8
- @workspace/ui@0.2.8
- @workspace/whitelabel@0.2.8

## 0.2.7

### Patch Changes

- 1e770ff: Publish multi-arch (`linux/amd64` + `linux/arm64`) Docker images for `elmohq/elmo-web` and `elmohq/elmo-worker`, so Apple Silicon and other arm64 hosts can pull them.
- 6ab2b42: Fix OG image generation: `og:image` is now an absolute URL and renders the current page's title/description. Adds `og:url`, `og:site_name`, `og:locale`, and `og:logo` to the document head.
  - @workspace/api-spec@0.2.7
  - @workspace/config@0.2.7
  - @workspace/deployment@0.2.7
  - @workspace/lib@0.2.7
  - @workspace/og@0.2.7
  - @workspace/ui@0.2.7
  - @workspace/whitelabel@0.2.7

## 0.2.6

### Patch Changes

- 1a1005a: Admin `/api/v1/brands` endpoints (POST, GET, PATCH) now accept and return a single `domains` list instead of `website` + `additionalDomains`. This future-proofs against a future db model change.
- Updated dependencies [1a1005a]
  - @workspace/api-spec@0.2.6
  - @workspace/config@0.2.6
  - @workspace/deployment@0.2.6
  - @workspace/lib@0.2.6
  - @workspace/og@0.2.6
  - @workspace/ui@0.2.6
  - @workspace/whitelabel@0.2.6

## 0.2.5

### Patch Changes

- edf97d4: Add Mistral as a direct API provider. Set `MISTRAL_API_KEY` and target via `mistral:mistral-api:<model>[:online]`.
- 7cba46d: License Elmo under the MIT License. Add Code of Conduct, Contributing guide, Security policy, and a lightweight CLA process.
- 839b98b: REST-style brand management API: `GET/POST /api/v1/brands`, `GET/PATCH /api/v1/brands/{brandId}`, `POST /api/v1/tools/analyze`, and full CRUD for `/api/v1/competitors`. API-created brands skip onboarding — callers hit `tools/analyze` first if they want suggestions, then create brands with whatever they choose to keep.
- 839b98b: Brand onboarding is now a single screen: paste a website and review the suggested products, competitors (with their own domains and aliases), additional brand domains, aliases, and tagged starter prompts before saving. Powered by whichever direct LLM API you've configured (OpenRouter, Anthropic, OpenAI, or Mistral) with web search.
- Updated dependencies [7990382]
- Updated dependencies [edf97d4]
- Updated dependencies [7cba46d]
- Updated dependencies [839b98b]
  - @workspace/lib@0.2.5
  - @workspace/config@0.2.5
  - @workspace/api-spec@0.2.5
  - @workspace/deployment@0.2.5
  - @workspace/og@0.2.5
  - @workspace/ui@0.2.5
  - @workspace/whitelabel@0.2.5

## 0.2.4

### Patch Changes

- 67a0389: Fix local-mode registration end-to-end and lock down the auth surface. The first `/auth/register` submission in local mode now atomically creates the default org + admin membership, so register → brand onboarding works in one pass; any subsequent signup is rejected. Demo mode narrows writable `/api/auth/**` endpoints to a whitelist of just sign-in and sign-out. Drops the unused `DEFAULT_ORG_ID` and `DEFAULT_ORG_NAME` env vars.
- d0b2925: Redesign the Visibility and Citations filter bar (model / tags / lookback dropdowns + search), wire model filters to `brand.enabledModels`, and move the visibility-bar rollup into a single SQL query — cuts load time from ~10s to under 1s on large brands. Also fixes the "unbranded" tag filter and a search clear-X flicker.
- Updated dependencies [67a0389]
  - @workspace/lib@0.2.4
  - @workspace/config@0.2.4
  - @workspace/whitelabel@0.2.4
  - @workspace/deployment@0.2.4
  - @workspace/og@0.2.4
  - @workspace/api-spec@0.2.4
  - @workspace/ui@0.2.4

## 0.2.3

### Patch Changes

- b635a99: Make default brand cadence configurable via `DEFAULT_DELAY_HOURS` env var. `brand.delayOverrideHours` still takes precedence. The default changed from the hard-coded 72h to 24h.
- a62ef89: Restyle the demo login and add a preview to Storybook.
- e9be023: Ensure icons/favicons are comprehensive for non-whitelabel deployments.
- f3604e2: Replace the page-top demo-mode banner with a compact "Demo" pill next to the sidebar logo (with a tooltip explaining the read-only behavior), and move version / elmohq.com / GitHub links into the sidebar footer for every deployment mode except whitelabel. Also reads the better-auth `user.image` field so avatars actually render.
  - @workspace/api-spec@0.2.3
  - @workspace/config@0.2.3
  - @workspace/deployment@0.2.3
  - @workspace/lib@0.2.3
  - @workspace/og@0.2.3
  - @workspace/ui@0.2.3
  - @workspace/whitelabel@0.2.3

## 0.2.2

### Patch Changes

- 63a6c22: Demo mode: visitors can now actually sign in — better-auth endpoints are exempt from the read-only write-block, and the login form pre-fills the seeded demo credentials.
- d3839b1: Demo deployments (`READ_ONLY=true`) now enable `supportsMultiOrg`, so the `/app` brand switcher renders when the demo user is seeded into multiple organizations. Pure local deployments continue to auto-redirect to the default org.
- 0ae9fc1: Fix missing stylesheet and favicon in Docker builds caused by `@tailwindcss/vite` emitting different CSS hashes in the client and SSR passes.
- 06fb190: Worker dispatch now reads `SCRAPE_TARGETS` end-to-end via the provider registry. Deployments that configure non-default providers no longer hit `AI_LoadAPIKeyError` for providers they never set up, the worker fails fast at startup on misconfigured `SCRAPE_TARGETS`, and `brand.enabledModels` filters per brand.
- Updated dependencies [63a6c22]
- Updated dependencies [06fb190]
  - @workspace/lib@0.2.2
  - @workspace/whitelabel@0.2.2
  - @workspace/deployment@0.2.2
  - @workspace/api-spec@0.2.2
  - @workspace/config@0.2.2
  - @workspace/og@0.2.2
  - @workspace/ui@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [adf7642]
  - @workspace/lib@0.2.1
  - @workspace/whitelabel@0.2.1
  - @workspace/deployment@0.2.1
  - @workspace/api-spec@0.2.1
  - @workspace/config@0.2.1
  - @workspace/og@0.2.1
  - @workspace/ui@0.2.1

## 0.2.0

### Minor Changes

- 95b71db: Replace visibility % with Share of Voice metric across reports, add reports API, and redesign report for print

### Patch Changes

- 4ce1911: show opportunities where prompts have competitor but not brand citations
- 7acf16a: Keep the brand sidebar visible when navigating to a non-existent route under `/app/:brand/*`.
- 1dcaf44: Chart PNG exports now include deployment branding and use a cleaner fixed-size layout
- 37e9e16: Prompt Details now shows when the prompt is scheduled to run next.
- Updated dependencies [95b71db]
  - @workspace/lib@0.2.0
  - @workspace/api-spec@0.2.0
  - @workspace/whitelabel@0.2.0
  - @workspace/deployment@0.2.0
  - @workspace/config@0.2.0
  - @workspace/og@0.2.0
  - @workspace/ui@0.2.0

## 0.1.2

### Patch Changes

- optimize prompt page loading and render with proper virtualization
  - @workspace/config@0.1.2
  - @workspace/demo@0.1.2
  - @workspace/deployment@0.1.2
  - @workspace/lib@0.1.2
  - @workspace/local@0.1.2
  - @workspace/ui@0.1.2
  - @workspace/whitelabel@0.1.2

## 0.1.1

### Patch Changes

- Added changesets to track versions.
- Updated dependencies
  - @workspace/whitelabel@0.1.1
  - @workspace/config@0.1.1
  - @workspace/local@0.1.1
  - @workspace/demo@0.1.1
  - @workspace/ui@0.1.1
