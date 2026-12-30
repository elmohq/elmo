# @workspace/docs

## 0.8.3

### Patch Changes

- @workspace/ui@0.8.3

## 0.8.2

### Patch Changes

- de9837b: Added a direct Gemini API provider (`GEMINI_API_KEY`), so Elmo can now track Gemini through Google's API with optional Google Search grounding.
- 6e9eb84: The OpenAI API provider can send requests to an OpenAI-compatible endpoint set in `OPENAI_BASE_URL`.
- d7d5c90: Elmo now tracks GLM directly through the Z.ai API (`ZAI_API_KEY`), with optional web search, and can use it for brand onboarding.
- @workspace/ui@0.8.2

## 0.8.1

### Patch Changes

- @workspace/ui@0.8.1

## 0.8.0

### Minor Changes

- 506eea6: Prompts can now be asked from a chosen country: set a default on the brand or choose one per prompt, translate prompts into other languages, and filter every dashboard page, the API, and MCP by country and language.

### Patch Changes

- 1b29482: Prompts can now have variants: other wordings of the same question, grouped under it in prompt settings and each tracked as its own prompt.
- @workspace/ui@0.8.0

## 0.7.13

### Patch Changes

- @workspace/ui@0.7.13

## 0.7.12

### Patch Changes

- @workspace/ui@0.7.12

## 0.7.11

### Patch Changes

- @workspace/ui@0.7.11

## 0.7.10

### Patch Changes

- @workspace/ui@0.7.10

## 0.7.9

### Patch Changes

- @workspace/ui@0.7.9

## 0.7.8

### Patch Changes

- @workspace/ui@0.7.8

## 0.7.7

### Patch Changes

- @workspace/ui@0.7.7

## 0.7.6

### Patch Changes

- @workspace/ui@0.7.6

## 0.7.5

### Patch Changes

- @workspace/ui@0.7.5

## 0.7.4

### Patch Changes

- @workspace/ui@0.7.4

## 0.7.3

### Patch Changes

- @workspace/ui@0.7.3

## 0.7.2

### Patch Changes

- @workspace/ui@0.7.2

## 0.7.1

### Patch Changes

- @workspace/ui@0.7.1

## 0.7.0

### Patch Changes

- @workspace/ui@0.7.0

## 0.6.2

### Patch Changes

- ccf05e0: The Sentiment by Prompt table now lists the highest scores first, adds a Positive column, and sorts by Mentions, Score, Positive or Negative when you click a header.
- @workspace/ui@0.6.2

## 0.6.1

### Patch Changes

- @workspace/ui@0.6.1

## 0.6.0

### Patch Changes

- @workspace/ui@0.6.0

## 0.5.2

### Patch Changes

- @workspace/ui@0.5.2

## 0.5.1

### Patch Changes

- @workspace/ui@0.5.1

## 0.5.0

### Patch Changes

- @workspace/ui@0.5.0

## 0.4.6

### Patch Changes

- @workspace/ui@0.4.6

## 0.4.5

### Patch Changes

- @workspace/ui@0.4.5

## 0.4.4

### Patch Changes

- @workspace/ui@0.4.4

## 0.4.3

### Patch Changes

- @workspace/ui@0.4.3

## 0.4.2

### Patch Changes

- @workspace/ui@0.4.2

## 0.4.1

### Patch Changes

- @workspace/ui@0.4.1

## 0.4.0

### Minor Changes

- c9142f7: Elmo now serves a full external API and an MCP server. `/api/v1` covers brands, prompts, competitors, reports, analytics, models, tags, and opportunities. `/api/mcp` connects Claude Code, Codex, Cursor, OpenCode, and VS Code, either by signing in from the client or with an API key. Keys belong to an organization and are issued read-only or read-write from Settings, which now also has API and MCP pages describing your own deployment.

### Patch Changes

- @workspace/ui@0.4.0

## 0.3.0

### Patch Changes

- da87272: Rebuilt the interface on Base UI, so menus, dialogs, tooltips and form controls behave more consistently across keyboard and assistive tech.
- Updated dependencies [da87272]
  - @workspace/ui@0.3.0

## 0.2.19

### Patch Changes

- @workspace/ui@0.2.19

## 0.2.18

### Patch Changes

- @workspace/ui@0.2.18

## 0.2.17

### Patch Changes

- Updated dependencies [5a0a40c]
  - @workspace/ui@0.2.17

## 0.2.16

### Patch Changes

- @workspace/ui@0.2.16

## 0.2.15

### Patch Changes

- @workspace/ui@0.2.15

## 0.2.14

### Patch Changes

- @workspace/ui@0.2.14

## 0.2.13

### Patch Changes

- @workspace/ui@0.2.13

## 0.2.12

### Patch Changes

- @workspace/ui@0.2.12

## 0.2.11

### Patch Changes

- 4ccba7a: Remove `elmo status` — use `elmo compose ps` instead.
  - @workspace/ui@0.2.11

## 0.2.10

### Patch Changes

- 063e33e: Remove `elmo start`, `elmo stop`, `elmo logs`, and `elmo build` aliases — use `elmo compose <args>` directly (e.g. `elmo compose up -d`, `elmo compose down`, `elmo compose logs -f`, `elmo compose build`).
  - @workspace/ui@0.2.10

## 0.2.9

### Patch Changes

- @workspace/ui@0.2.9

## 0.2.8

### Patch Changes

- @workspace/ui@0.2.8

## 0.2.7

### Patch Changes

- @workspace/ui@0.2.7

## 0.2.6

### Patch Changes

- @workspace/ui@0.2.6

## 0.2.5

### Patch Changes

- 76e2a5f: Add telemetry opt-out prompt during `elmo init` and new `elmo telemetry status|enable|disable` subcommand. See [Telemetry](https://elmohq.com/docs/developer-guide/telemetry) for what's collected.
- edf97d4: Add Mistral as a direct API provider. Set `MISTRAL_API_KEY` and target via `mistral:mistral-api:<model>[:online]`.
- 7cba46d: License Elmo under the MIT License. Add Code of Conduct, Contributing guide, Security policy, and a lightweight CLA process.
- Updated dependencies [7cba46d]
  - @workspace/ui@0.2.5

## 0.2.4

### Patch Changes

- @workspace/ui@0.2.4

## 0.2.3

### Patch Changes

- @workspace/ui@0.2.3

## 0.2.2

### Patch Changes

- 06fb190: Worker dispatch now reads `SCRAPE_TARGETS` end-to-end via the provider registry. Deployments that configure non-default providers no longer hit `AI_LoadAPIKeyError` for providers they never set up, the worker fails fast at startup on misconfigured `SCRAPE_TARGETS`, and `brand.enabledModels` filters per brand.
  - @workspace/ui@0.2.2

## 0.2.1

### Patch Changes

- adf7642: CLI `elmo init` now walks through each provider one at a time.
  - @workspace/ui@0.2.1

## 0.2.0

### Patch Changes

- @workspace/ui@0.2.0
