# @workspace/lib

## 0.8.3

### Patch Changes

- 77fb37c: Sentiment and mention judging now use Jev 1.16 going forward.
- @workspace/config@0.8.3

## 0.8.2

### Patch Changes

- de9837b: Added a direct Gemini API provider (`GEMINI_API_KEY`), so Elmo can now track Gemini through Google's API with optional Google Search grounding.
- 6e9eb84: The OpenAI API provider can send requests to an OpenAI-compatible endpoint set in `OPENAI_BASE_URL`.
- d7d5c90: Elmo now tracks GLM directly through the Z.ai API (`ZAI_API_KEY`), with optional web search, and can use it for brand onboarding.
- Updated dependencies [de9837b]
- Updated dependencies [6e9eb84]
- Updated dependencies [d7d5c90]
  - @workspace/config@0.8.2

## 0.8.1

### Patch Changes

- @workspace/config@0.8.1

## 0.8.0

### Patch Changes

- @workspace/config@0.8.0

## 0.7.13

### Patch Changes

- 2dc9af2: The `mentionCount` in the runs API and MCP run tools no longer counts one mention twice when an alias is part of the name, such as Santander in Banco Santander. Runs judged earlier keep their previous count. None of the charts in the dashboard were affected.
- a6b5d1a: The passages considered for sentiment analysis now take into account quoted sentences or Spanish question starts.
- 1f69943: Onboarding now keeps a site's headings and lists when it reads the site without Jina Reader, so brand analysis and prompt suggestions get cleaner page content.
- b307dc1: Meta can now be tracked through Cloro with the `meta:cloro:online` scrape target, which reads the answer that signed-out visitors get at meta.ai.
- @workspace/config@0.7.13

## 0.7.12

### Patch Changes

- @workspace/config@0.7.12

## 0.7.11

### Patch Changes

- @workspace/config@0.7.11

## 0.7.10

### Patch Changes

- 3db9f08: Answers and citations containing a stray NUL character are now processed instead of failing.
- @workspace/config@0.7.10

## 0.7.9

### Patch Changes

- ed4432f: The Microsoft Copilot app now requires a sign-in, so Elmo no longer scrapes it and tracks Bing AI Mode, the AI answer Bing still shows signed-out visitors, in its place. Brands that picked Copilot now track Bing AI Mode, which starts its own history. Past Copilot runs are kept and still count under "All models", but Copilot is no longer an option in the model filter. For self-hosted users, every `copilot` scrape target is skipped after upgrading, so replace it in `SCRAPE_TARGETS` with `bing-ai-mode:cloro:online` or `bing-ai-mode:searchapi:online` to keep collecting. The LLMs settings page lists any skipped scrape target with its replacement until you do.
- ed4432f: Perplexity now requires a sign-in, so no scraping provider can reach it and Elmo no longer scrapes it. On Elmo Cloud, Perplexity is no longer a scraped engine: brands that picked it have an open slot to fill under Settings → LLMs, and Perplexity is tracked through Sonar as a premium model instead. For self-hosted users, every scraped `perplexity` target is skipped after upgrading, so replace it in `SCRAPE_TARGETS` with `perplexity:openrouter:perplexity/sonar:online` or `perplexity:dataforseo:online` to keep collecting. The LLMs settings page lists any skipped scrape target with its replacement until you do. Sonar API runs cost 2-5x what a scrape did, and Sonar Pro and Sonar Reasoning Pro cost more still. Past Perplexity runs are kept.
- @workspace/config@0.7.9

## 0.7.8

### Patch Changes

- 7a8a3a8: Show the last used sign-in method when returning to Elmo Cloud.
- @workspace/config@0.7.8

## 0.7.7

### Patch Changes

- 0982452: Additional citations and sentiment page speed optimizations.
- @workspace/config@0.7.7

## 0.7.6

### Patch Changes

- dfb4d72: Fixed sign-in and API requests failing until a server restart after a brief database connection error at startup.
- 925390b: The citations page loads faster for long date ranges.
- 98fc42e: Dropped unused database indexes, reducing disk usage and speeding up writes for runs and citations.
- @workspace/config@0.7.6

## 0.7.5

### Patch Changes

- @workspace/config@0.7.5

## 0.7.4

### Patch Changes

- @workspace/config@0.7.4

## 0.7.3

### Patch Changes

- cacc8f9: Show ChatGPT's web search queries again for ChatGPT tracked through Cloro.
- @workspace/config@0.7.3

## 0.7.2

### Patch Changes

- @workspace/config@0.7.2

## 0.7.1

### Patch Changes

- @workspace/config@0.7.1

## 0.7.0

### Minor Changes

- f5b579c: **Jev (TypeSafe) is now a required dependency of Elmo: the worker won't start without `TYPESAFE_API_KEY`.** Jev judges mentions and sentiment, which is far more accurate toward your brand and each competitor. It costs very roughly $0.15–0.35 per 1,000 answers that name a tracked company, more for long answers that name many. Upgrading re-judges the last 90 days of answers once, about three months' worth of that cost; set `REPROCESS_DAYS=all` before upgrading to re-judge your whole history instead.

### Patch Changes

- 0ac774b: Read the text of older ChatGPT and Claude responses recorded before Elmo stored which provider fetched them.
- @workspace/config@0.7.0

## 0.6.2

### Patch Changes

- @workspace/config@0.6.2

## 0.6.1

### Patch Changes

- @workspace/config@0.6.1

## 0.6.0

### Patch Changes

- 1334ce8: Brand onboarding and the opportunities report now use `gpt-6-luna` (OpenAI) and `claude-sonnet-5-5` (Anthropic and OpenRouter).
- @workspace/config@0.6.0

## 0.5.2

### Patch Changes

- Updated dependencies [d93ea18]
  - @workspace/config@0.5.2

## 0.5.1

### Patch Changes

- @workspace/config@0.5.1

## 0.5.0

### Minor Changes

- f1daf53: All stats in the UI and API are significantly faster. This is a large migration and there may be a delay for stats to appear initially as the worker backfills.

### Patch Changes

- a55f182: Editing a brand's name, aliases or competitors now updates mentions in past responses too, not only in new ones.
- @workspace/config@0.5.0

## 0.4.6

### Patch Changes

- @workspace/config@0.4.6

## 0.4.5

### Patch Changes

- 4ec5ac9: Prevent some types of deployments from failing while generating the auth schema.
- 9957eef: Fixed brands and competitors with a blank alias or domain being counted as mentioned in every answer.
- @workspace/config@0.4.5

## 0.4.4

### Patch Changes

- b48f545: Elmo's startup check now asks for a direct LLM key when onboarding needs one, counts provider keys saved in the app, and no longer requires the whitelabel parent-app link.
- 1980c7d: Auth rate limiting is now counted in the database, so the limits on sign-in and password reset hold across restarts and multiple app instances.
- 280e5f3: Prompt runs on the OpenAI API provider now store the full API response, so the searches behind an answer stay readable.
- 76ec134: Reports accept other names a brand goes by, and count a mention of any of them as a brand mention.
- Updated dependencies [b48f545]
  - @workspace/config@0.4.4

## 0.4.3

### Patch Changes

- 10bc2f0: Google AI Overview runs through SearchApi no longer fail when Google loads the overview separately from the result page.
- @workspace/config@0.4.3

## 0.4.2

### Patch Changes

- @workspace/config@0.4.2

## 0.4.1

### Patch Changes

- e2543e8: Fix MCP sign-in for clients that use a client ID metadata document.
- @workspace/config@0.4.1

## 0.4.0

### Minor Changes

- c9142f7: Elmo now serves a full external API and an MCP server. `/api/v1` covers brands, prompts, competitors, reports, analytics, models, tags, and opportunities. `/api/mcp` connects Claude Code, Codex, Cursor, OpenCode, and VS Code, either by signing in from the client or with an API key. Keys belong to an organization and are issued read-only or read-write from Settings, which now also has API and MCP pages describing your own deployment.

### Patch Changes

- f6e90d9: Fixed BrightData scraping errors being stored as a prompt run's answer; those runs now fail.
- 99f537c: Answers scraped through Cloro now keep their formatting and inline citations.
- aa8c80d: Prompt runs on the OpenAI API provider now correctly show the search queries the model ran.
- @workspace/config@0.4.0

## 0.3.0

### Minor Changes

- 78593b9: Adds support for [Elmo Cloud](https://app.elmohq.com/).

### Patch Changes

- 1f32756: Fixed citation position calculation bug for Claude.
- d4e5db4: Whitelabel sign-in no longer creates organizations from Auth0 `app_metadata`; it only grants membership in organizations that already exist, which are provisioned through the admin brands API.
- 9633ca2: Truncates excessively long citation titles when stored in the database.
- 1f32756: Track up to 500 competitors per brand.
- 1f32756: AI citations are now de-duplicated by URL for a specific answer, so pages cited more than once count only one time.
- 78593b9: Choose which AI platforms a brand tracks directly from the LLMs settings page.
- 78593b9: The account menu lists every organization (not just brands) you belong to.
- f87d2e2: Dashboard URLs now include the organization and the brand — `/app/org/{organization}/brand/{brand}`.
- 58ff775: Keep a brand's prompts editable when it already holds more than the prompt limit.
- 1f46b62: Fix broken docs link in `elmo init` and the LLMs settings page.
- 1c4d39c: Support "GitHub Flavored Markdown" on prompt detail pages. LLM responses now render tables, strikethroughs, and URL autolinks more correctly.
- 78593b9: Self-hosted deployments can set `RUNS_PER_PROMPT` to change how many times each run samples a platform, trading sampling confidence against provider spend.
- 78593b9: Self-hosted deployments now show each tracked platform's estimated cost on the LLMs settings page, plus which providers to configure for the platforms they aren't tracking yet.
- 78593b9: Recovering from a provider failure now re-runs only the models that missed their sample instead of re-sampling every model.
- Updated dependencies [3ba2e5a]
- Updated dependencies [78593b9]
- Updated dependencies [f4f7ef2]
- Updated dependencies [78593b9]
- Updated dependencies [f87d2e2]
- Updated dependencies [1f46b62]
- Updated dependencies [78593b9]
  - @workspace/config@0.3.0

## 0.2.19

### Patch Changes

- dac89d4: Waiting out a busy scraping provider's queue no longer abandons requests it has already charged for, and a prompt whose runs all fail now backs off instead of being retried immediately.
  - @workspace/config@0.2.19

## 0.2.18

### Patch Changes

- d0187ed: Prompts can now be added in bulk by pasting one per line.
- bfa6282: BREAKING CHANGE: DataForSEO now scrapes the real ChatGPT and Gemini interfaces instead of calling their model APIs, with no change needed to existing `SCRAPE_TARGETS`. This is more expensive (about $0.004 instead of $0.0006 to run). This could also impact visibility/citations as it switches to better reflect what users see in the actual chat website. If you would prefer to keep the old behavior, you will need to update your `SCRAPE_TARGETS` to pin the specific version of the model (`chatgpt:dataforseo:gpt-5.5:online` or `gemini:dataforseo:gemini-2.5-flash:online`) to keep using the LLM Responses API instead of the LLM Scraper API.
- 9394d65: Fix Oxylabs Perplexity query fan-out which incorrectly included follow-up questions.
- d9faaec: Brand analysis can now be pointed at a full page URL to research a sub-brand, while mentions stay tracked against the site's domain.
- 72e7091: Cap per-request spend on the direct API providers: output tokens on Anthropic, OpenAI, OpenRouter, and Mistral, plus web-search budget (Anthropic `max_uses`, OpenAI `maxToolCalls`), so no single tracked run can spend unboundedly.
  - @workspace/config@0.2.18

## 0.2.17

### Patch Changes

- @workspace/config@0.2.17

## 0.2.16

### Patch Changes

- 91de584: IMPORTANT BUGFIX: Fixed OpenAI response retrieval that broke in v0.2.15, which caused repeated (but billable) failures. If you are collecting data from the direct OpenAI API using Elmo, please update immediately.
  - @workspace/config@0.2.16

## 0.2.15

### Patch Changes

- @workspace/config@0.2.15

## 0.2.14

### Patch Changes

- @workspace/config@0.2.14

## 0.2.13

### Patch Changes

- @workspace/config@0.2.13

## 0.2.12

## 0.2.11

## 0.2.10

### Patch Changes

- 520aef4: Log start/done (with duration and result counts) for `analyzeBrand`, so the onboarding analyze step is visible in the web server logs.

## 0.2.9

## 0.2.8

## 0.2.7

## 0.2.6

## 0.2.5

### Patch Changes

- 7990382: BrightData: prefer `answer_text_markdown` over `answer_text` when extracting response text, so prompt responses render with markdown formatting in the UI.
- edf97d4: Add Mistral as a direct API provider. Set `MISTRAL_API_KEY` and target via `mistral:mistral-api:<model>[:online]`.
- 7cba46d: License Elmo under the MIT License. Add Code of Conduct, Contributing guide, Security policy, and a lightweight CLA process.
- 839b98b: Brand onboarding is now a single screen: paste a website and review the suggested products, competitors (with their own domains and aliases), additional brand domains, aliases, and tagged starter prompts before saving. Powered by whichever direct LLM API you've configured (OpenRouter, Anthropic, OpenAI, or Mistral) with web search.

## 0.2.4

### Patch Changes

- 67a0389: Fix local-mode registration end-to-end and lock down the auth surface. The first `/auth/register` submission in local mode now atomically creates the default org + admin membership, so register → brand onboarding works in one pass; any subsequent signup is rejected. Demo mode narrows writable `/api/auth/**` endpoints to a whitelist of just sign-in and sign-out. Drops the unused `DEFAULT_ORG_ID` and `DEFAULT_ORG_NAME` env vars.

## 0.2.3

## 0.2.2

### Patch Changes

- 63a6c22: Demo mode: visitors can now actually sign in — better-auth endpoints are exempt from the read-only write-block, and the login form pre-fills the seeded demo credentials.
- 06fb190: Worker dispatch now reads `SCRAPE_TARGETS` end-to-end via the provider registry. Deployments that configure non-default providers no longer hit `AI_LoadAPIKeyError` for providers they never set up, the worker fails fast at startup on misconfigured `SCRAPE_TARGETS`, and `brand.enabledModels` filters per brand.

## 0.2.1

### Patch Changes

- adf7642: CLI `elmo init` now walks through each provider one at a time.

## 0.2.0

### Minor Changes

- 95b71db: Replace visibility % with Share of Voice metric across reports, add reports API, and redesign report for print

## 0.1.2
