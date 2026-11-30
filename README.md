# Statsig Browser Extension

[![codecov](https://codecov.io/gh/d0whc3r/statsig-browser-extension/graph/badge.svg?token=HGBG8HS0VJ)](https://codecov.io/gh/d0whc3r/statsig-browser-extension)
[![Quality Gate Status](https://sonarcloud.io/api/project_badges/measure?project=d0whc3r_statsig-browser-extension&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=d0whc3r_statsig-browser-extension)

[![Chrome Web Store](https://img.shields.io/badge/Chrome-Web_Store-4285F4?style=for-the-badge&logo=google-chrome&logoColor=white)](https://chromewebstore.google.com/detail/statsig-browser-extension/dcoabmhfndkoogomhielncgjbaomfkmh)
[![Firefox Add-ons](https://img.shields.io/badge/Firefox-Add--ons-FF7139?style=for-the-badge&logo=firefox-browser&logoColor=white)](https://addons.mozilla.org/en-GB/firefox/addon/statsig-browser-extension/)

Inspect and override Statsig feature gates, experiments, and dynamic configs from your browser toolbar. You do not need code changes or the Statsig console.

Useful when you need to see why a gate returns `false`, force an experiment group to check a UI variant, or confirm the SDK initialized with the user object you expected.

> **Overrides are real.** They are applied through the Statsig API with your Console API Key, so they affect the project (scoped to a user, environment, or account), not just your local browser. Write access is required to apply them.

## Getting Started

1. **Install** from the [Chrome Web Store](https://chromewebstore.google.com/detail/statsig-browser-extension/dcoabmhfndkoogomhielncgjbaomfkmh) or [Firefox Add-ons](https://addons.mozilla.org/en-GB/firefox/addon/statsig-browser-extension/).
2. **Open a page** that runs the Statsig SDK.
3. **Click the Statsig icon** in your toolbar. The extension reads the Statsig user and SDK keys of the page when the popup opens.
4. **Add your Console API Key** in Settings (write access needed for overrides).
5. **Start working**: click a gate to override it, pick a different experiment group, or check what JSON a dynamic config returns.

Multiple Statsig projects? Add one Console API key per project under **Settings → Statsig Projects**. The extension matches the SDK key it finds on the page and activates the right project. To manage a project from a page that doesn't use it, pick it from the project chip in the header (the choice lasts until the popup closes). Details: [project key detection](docs/project-key-detection.md).

## Features

- **Feature Gates**: status, evaluation rules, health checks, and overrides.
- **Experiments**: active experiments, hypotheses, forced variations, and user-level overrides.
- **Dynamic Configs**: evaluated values, rules, and raw JSON.
- **User Details**: the Statsig user object of the page (UserID, Stable ID, email, country, locale, environment tier, custom and private attributes), with copy support.
- **Override Management**: create, edit, and remove overrides at user, environment, or account scope.
- **Audit Logs**: the project audit log from the Console API, with text and action filters.
- **Gate Cleanup**: flags gates that look safe to remove, such as always on, always off, no traffic, or stale temporary gates.
- **Multiple Projects**: one Console API key per project, matched to the page automatically.
- **Search & Filter**: fuzzy search, sorting, and pagination, with column visibility remembered.
- **Dark Mode**: light, dark, or system theme.

## Screenshots

![Demo: search a gate, read its rules, add an override, open an experiment and the audit log](images/demo.webp)

|                Feature gates                |                    Gate rules                     |
| :-----------------------------------------: | :-----------------------------------------------: |
| ![Feature gates](images/store/01-gates.png) |  ![Gate rules](images/store/02-gate-detail.png)   |
|                **Overrides**                |                 **User details**                  |
| ![Overrides](images/store/03-overrides.png) | ![User details](images/store/04-user-details.png) |

![Gate cleanup](images/store/05-cleanup.png)

The screenshots use mock data. Regenerate them with `pnpm screenshots`; [media/hyperframes](media/hyperframes/README.md) builds the framed images and the demo video.

## Privacy & Permissions

Your Console API Key is stored locally in browser extension storage. The extension sends it only to `https://statsigapi.net`. It reads the page only when you open the popup. See [permissions justification](docs/permissions-justification.md) for why each permission is requested.

## Documentation

- [Contributing](CONTRIBUTING.md): local setup, code standards, commits, and PRs
- [Architecture](docs/architecture.md): tech stack, request flow, and project structure
- [Project key detection](docs/project-key-detection.md): how the active project is chosen
- [Permissions justification](docs/permissions-justification.md): why each permission is requested
- [Publishing](docs/publishing.md): release and store submission
- [Changelog](CHANGELOG.md)

## License

See [LICENSE](LICENSE).
