# AGENTS.md

Instructions for coding agents working in this repository.

## Project

Statsig Browser Extension: a WXT + React 19 popup that inspects and overrides Statsig gates, experiments, and dynamic configs. See `docs/architecture.md` for the request flow and structure.

## Commands

- Toolchain: Node.js 26.13.1 and pnpm 12.23.0 from `package.json` `devEngines`. pnpm downloads them when they are missing.
- `pnpm dev` (Chrome) or `pnpm dev:firefox`: development build with a persistent profile in `.dev-profile`.
- `pnpm lint`, `pnpm format:check`, `pnpm type-check`, `pnpm knip`: the CI checks. Run all of them before you hand back.
- `pnpm vitest run`: unit and integration tests once. `pnpm test` starts watch mode.
- `pnpm test:e2e`: builds for Chrome and runs Playwright (`e2e/`).
- `pnpm format`: oxfmt, including Markdown. `.github/` and `.agents/` are ignored.

## Conventions

- oxlint is strict: `maxWarnings: 0`, type-aware. Fix warnings; do not add disable comments without a reason.
- Console API calls go through `src/lib/fetcher.ts`. The fetcher sets the `STATSIG-API-KEY` header from the active project and sends an `API_REQUEST` message to `entrypoints/background.ts`. The background forwards only calls that `isAllowedApiRequest` (`src/lib/api-config.ts`) allows, only from the extension's own pages, and returns the body as raw text. Add each new non-GET call to `ALLOWED_WRITE_CALLS`.
- There is no content script. Read the page with `scripting.executeScript` (`src/handlers/get-user-details.ts`). The injected function must be self-contained: no imports or module-level values. Validate page data with zod.
- Log with `devLog` from `src/lib/debug.ts`. It logs only in development builds. Do not use `console.log`.
- Use Conventional Commits. semantic-release creates versions and `CHANGELOG.md`; do not edit them by hand.
- Renovate manages dependency updates (`renovate.json`).
- Agent skills live in `.agents/skills` and are symlinked into `.claude/skills`. `npx skills` manages them (`skills-lock.json`). Spec Kit 1.4.5 skills (`speckit-*`) live in `.claude/skills`.

<!-- SPECKIT START -->

For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan

<!-- SPECKIT END -->
