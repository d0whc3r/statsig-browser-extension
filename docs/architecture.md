# Architecture

Technical reference for the extension internals. For setup, commit conventions, and the PR process see [CONTRIBUTING.md](../CONTRIBUTING.md).

## Tech Stack

- **Framework**: [WXT](https://wxt.dev/) (Web Extension Toolkit)
- **UI Library**: [shadcn/ui](https://ui.shadcn.com/) (built on Radix UI)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **Data Fetching**: [wretch](https://github.com/elbywan/wretch) + [TanStack Query v5](https://tanstack.com/query/latest)
- **State Management**: [Zustand](https://github.com/pmndrs/zustand)
- **Forms**: [React Hook Form](https://react-hook-form.com/)
- **Validation**: [Zod](https://zod.dev/) v4 for forms and for data read from the page
- **Testing**: [Vitest](https://vitest.dev/) + [Testing Library](https://testing-library.com/), [Playwright](https://playwright.dev/) for e2e
- **Linting & Formatting**: [oxlint](https://oxlint.dev/) + [oxfmt](https://github.com/oxc-project/oxfmt)
- **Icons**: [Lucide React](https://lucide.dev/)
- **CI/CD**: GitHub Actions, [Renovate](https://docs.renovatebot.com/), [semantic-release](https://github.com/semantic-release/semantic-release), [Codecov](https://codecov.io/), [SonarCloud](https://sonarcloud.io/)
- **Toolchain**: Node.js 26.13.1 and [pnpm](https://pnpm.io/) 12.23.0, declared in `package.json` `devEngines`

## Project Structure

- `entrypoints/`: extension entry points (`popup/`, `background.ts`). There is no content script.
- `src/components/`: React components
  - `audit-logs/`: audit log list, filters, and rows
  - `cleanup/`: gate cleanup panel, issue filter, and finding cards
  - `common/`: shared components (context cards, override forms, dialogs, tables)
  - `layout/`: header, tabs, project status chip, project picker, and page project gate
  - `modals/`: auth form, experiment override dialog, and gate override dialog
  - `sheets/`: detail sheets for gates, experiments, and configs, plus settings and user details
- `src/handlers/`: API and page logic (overrides, user details, unit ID types, initial login, project fingerprint)
- `src/hooks/`: TanStack Query hooks, storage hooks, mutations, and form hooks
- `src/lib/`: core modules (`fetcher`, `debug`, `pagination`, `projects`, `gate-audit`, `storage`, `get-user-details-injector`)
- `src/store/`: Zustand stores (`use-settings-store`, `use-ui-store`, `use-ui-preferences-store`, `use-context-store`)
- `src/types/`: TypeScript types for the Statsig API and the page SDK
- `src/utils/`: audit log helpers
- `src/tests/`: test setup, unit tests, and integration tests
- `e2e/`: Playwright tests that load the built Chrome extension

## Request Flow

1. The popup calls the Console API through `src/lib/fetcher.ts`. The fetcher adds the `STATSIG-API-KEY` header from the active project. A request that already has the header keeps it.
2. The fetcher sends the request to the background as an `API_REQUEST` message.
3. `entrypoints/background.ts` forwards the request only when the sender is a page of this extension and `isAllowedApiRequest` in `src/lib/api-config.ts` allows the method and URL. The URL must be `https` on `statsigapi.net` under `/console/v1`. A non-GET call must be on the override write list. The background blocks all other requests.
4. The background forwards only the `Accept`, `Content-Type`, `STATSIG-API-KEY`, and `STATSIG-API-VERSION` headers, and does not follow redirects. When the stored key type is read-only, it refuses every non-GET call.
5. The background returns the response body as raw text, with the status and headers. The popup builds a `Response` and parses the body. When the fetch rejects, the answer has `networkError: true`, and the fetcher throws a `NetworkError`.

The background reads only the key type from storage. It holds no key.

## Page Detection

The extension reads the page only when the popup opens. `src/handlers/get-user-details.ts` injects `getUserDetailsFromPage` (`src/lib/get-user-details-injector.ts`) with `scripting.executeScript` in the page's main world. The function reads the Statsig user, the SDK context, and the project identifiers. The handler validates the result with zod, because page data is untrusted. See [Project key detection](project-key-detection.md).

## Development Logs

`devLog` in `src/lib/debug.ts` logs only in development builds. Each build defines a build id (`__BUILD_ID__` in `wxt.config.ts`). The background returns its build id with each response, and the popup logs a warning when the ids differ. See the Debugging section in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Project Transitions

The settings store owns credential activation for project additions, switches,
removals, and external storage changes. During a credential change it reports a
pending state, closes project-specific editors, and cancels/removes project query
cache entries. Settings and page user detection remain available. A usable key is
published only after its stored key mirror (`apiKeyStorage`) is written. Writes are
serialized, and an older completion cannot activate a newer selection's key.
Failed persistence keeps project data blocked until a retry succeeds.
The fetcher captures each ready request's key before asynchronous background
delivery, so a request already submitted for one project keeps that credential
even if another project becomes active. Explicit login/fingerprint keys take
precedence over the active key.

External storage watchers read the project list, active id, and mirrored key
without writing them back. They enable data only when those values agree.
Metadata-only changes preserve the current editors and query cache. Manual page
selection and detected matches must refer to the configured active project.

## API Pagination and Cleanup Audit

All four list hooks use `src/lib/pagination.ts` for the Console API response.
Requests use `limit` and `page`; responses use `itemsPerPage`, `pageNumber`,
`nextPage`, and `previousPage`. The `nextPage` marker determines whether more data
exists, even when `totalItems` is absent. See the [official gate list contract](https://docs.statsig.com/api-reference/gates/list-gates).

Cleanup audits preserve rule order. An always-on finding requires an unconditional
100% rule that applies to every environment, without an earlier rejecting rule or
a holdout. Twin detection excludes percentage rollouts and holdouts, whose salts
can change which users pass. Loaded rules cannot establish the complete inventory
of project environments. These findings are review signals; inspect configured
user overrides before removing a gate. See [Statsig evaluation semantics](https://docs.statsig.com/sdks/how-evaluation-works).

## Build Output

`pnpm build` and `pnpm zip:all` write artifacts to `.output/`.

## Related Docs

- [Project key detection](project-key-detection.md): how the extension matches a page's SDK key to a stored project
- [Permissions justification](permissions-justification.md): why each manifest permission is requested
- [Publishing](publishing.md): release automation and store submission
