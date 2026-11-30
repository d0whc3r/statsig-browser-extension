# Contributing to Statsig Browser Extension

This document tells you how to set up, check, and submit changes to the Statsig Browser Extension.

## Development Setup

1.  **Prerequisites**: install pnpm. `package.json` declares the toolchain in `devEngines`: Node.js 26.13.1 and pnpm 12.23.0. pnpm downloads both versions when your local versions differ (`onFail: download`).

2.  **Clone the repository**:

    ```bash
    git clone https://github.com/d0whc3r/statsig-browser-extension.git
    cd statsig-browser-extension
    ```

3.  **Install dependencies**:

    ```bash
    pnpm install
    ```

4.  **Start the development build**:

    ```bash
    pnpm dev          # Chrome
    pnpm dev:firefox  # Firefox
    ```

    `pnpm dev` opens a browser with a persistent profile in `.dev-profile` (`.dev-profile-ff` for Firefox). See `web-ext.config.ts`.

## Commands

| Command                             | What it does                                                    |
| ----------------------------------- | --------------------------------------------------------------- |
| `pnpm build` / `pnpm zip:all`       | Build the extension, or build and zip it for Chrome and Firefox |
| `pnpm lint` / `pnpm lint:fix`       | Run oxlint                                                      |
| `pnpm format` / `pnpm format:check` | Run oxfmt                                                       |
| `pnpm type-check`                   | Type-check the app, unit test, and e2e projects                 |
| `pnpm knip`                         | Find unused files, exports, and dependencies                    |
| `pnpm test`                         | Run the Vitest unit and integration tests                       |
| `pnpm test:e2e`                     | Build for Chrome and run the Playwright tests in `e2e/`         |

Git hooks (Husky) run `lint-staged` before each commit and `pnpm test` before each push.

## Code Standards

- **Linting**: oxlint runs in strict mode with `maxWarnings: 0` and type-aware rules. It also loads the TanStack Query and Testing Library plugins. See `oxlint.config.ts`.
- **Formatting**: oxfmt formats code and Markdown. See `.oxfmtrc.json`.
- **Testing**: Vitest with Testing Library for unit and integration tests. Playwright for e2e tests.
- **Data fetching**: use `wretch` through `src/lib/fetcher.ts` and TanStack Query hooks. The popup sends every Console API request to `entrypoints/background.ts` as an `API_REQUEST` message. See [Architecture](docs/architecture.md).
- **Page access**: the extension has no content script. To read the page, inject a function with `scripting.executeScript` and validate the result with zod, as `src/handlers/get-user-details.ts` does.

## Continuous Integration

The build workflow (`.github/workflows/build.yml`) runs on each pull request on `ubuntu-26.04`. It runs lint, `format:check`, `type-check`, `knip`, unit tests with coverage, the Chrome build, and the e2e tests. Renovate opens the dependency update pull requests (`renovate.json`).

## Debugging

Development builds (`pnpm dev`) log through `devLog` in `src/lib/debug.ts`. Production builds and tests do not log.

- **Popup logs**: right-click the popup, select **Inspect**, and enable the **Info** level in the console. Entries start with `[statsig-ext:fetch]`.
- **Background logs**: open `chrome://extensions`, then click **service worker** on the extension card. Entries start with `[statsig-ext:background]`.

Each build stamps a build id on the popup and on the background. When the two ids differ, the popup logs a warning.

### "The extension background is out of date"

This error means that Chrome kept an old background script. Close the dev browser and delete the `Default/Service Worker` folder in `.dev-profile`. Then run `pnpm dev` again.

## Commit Message Guidelines

We use [Conventional Commits](https://www.conventionalcommits.org/) to automate versioning and changelog generation via `semantic-release`. It is **crucial** to follow these guidelines.

### Format

```
<type>(<scope>): <subject>
```

### Types

- **feat**: A new feature (triggers a MINOR release, e.g., v1.1.0).
- **fix**: A bug fix (triggers a PATCH release, e.g., v1.0.1).
- **docs**: Documentation only changes.
- **style**: Changes that do not affect the meaning of the code (white-space, formatting, missing semi-colons, etc).
- **refactor**: A code change that neither fixes a bug nor adds a feature.
- **perf**: A code change that improves performance.
- **test**: Adding missing tests or correcting existing tests.
- **build**: Changes that affect the build system or external dependencies.
- **ci**: Changes to the CI configuration files and scripts.
- **chore**: Other changes that don't modify src or test files.
- **revert**: Reverts a previous commit.

### Breaking Changes

If your commit introduces a breaking change, add `BREAKING CHANGE:` in the footer or append `!` after the type/scope. This triggers a MAJOR release (e.g., v2.0.0).

**Example**:

```
feat(auth)!: remove support for basic authentication
```

## Release Process

The release process is fully automated using GitHub Actions and `semantic-release`.
For detailed instructions on how the release process works and how to configure environment variables for publishing to browser stores, please refer to [docs/publishing.md](docs/publishing.md).

## Pull Request Process

1.  Fork the repository and create your branch from `main`.
2.  If you've added code that should be tested, add tests.
3.  Make sure `pnpm lint`, `pnpm format:check`, `pnpm type-check`, `pnpm knip`, and `pnpm test` pass.
4.  Run `pnpm test:e2e` if you changed popup behavior.
5.  Follow the commit message guidelines.
6.  Issue that pull request!

## Dependency security

Run `pnpm audit` after dependency changes. The scoped `fx-runner>shell-quote` override in `pnpm-workspace.yaml` replaces a vulnerable exact pin. Keep the install-script restrictions (`allowBuilds`) in `pnpm-workspace.yaml`.
