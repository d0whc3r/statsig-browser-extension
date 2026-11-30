# Publishing Guide

This project uses `semantic-release` to automatically publish new versions of the extension to the [Chrome Web Store](https://chromewebstore.google.com/detail/statsig-browser-extension/dcoabmhfndkoogomhielncgjbaomfkmh) and [Firefox Add-ons (AMO)](https://addons.mozilla.org/en-GB/firefox/addon/statsig-browser-extension/).

## Prerequisites

Before setting up the automation, ensure you have:

1.  Created developer accounts for all stores.
2.  Uploaded the initial version of the extension manually to each store at least once. This is required to generate the necessary IDs and to pass initial review.

## Environment Variables

The publishing workflow uses the [PlasmoHQ/bpp](https://github.com/PlasmoHQ/bpp) action, which requires a single JSON secret named `SUBMIT_KEYS`.

### `SUBMIT_KEYS` Secret

You must create a single repository secret named `SUBMIT_KEYS` containing a JSON object with the credentials for all stores you want to publish to.

**Format:**

```json
{
  "$schema": "https://github.com/PlasmoHQ/bpp/raw/main/keys.schema.json",
  "chrome": {
    "extId": "dcoabmhfndkoogomhielncgjbaomfkmh",
    "clientId": "your-client-id",
    "clientSecret": "your-client-secret",
    "refreshToken": "your-refresh-token"
  },
  "firefox": {
    "sourceFile": ".output/statsig-browser-extension-{version}-sources.zip", // Pattern for source code
    "extId": "your-extension-id",
    "apiKey": "your-jwt-issuer",
    "apiSecret": "your-jwt-secret"
  }
}
```

The submit workflow sets `chrome.zip` and `firefox.zip` to the zip files that it builds in `.output/`, so you do not need to put them in the secret.

### Credentials Guide

#### Chrome Web Store

1.  **extId**: Found in the Chrome Web Store URL.
2.  **clientId**, **clientSecret**, **refreshToken**:
    - Go to [Google Cloud Console](https://console.cloud.google.com/).
    - Enable **Chrome Web Store API**.
    - Create OAuth 2.0 Client ID (Desktop app).
    - Use credentials to generate a refresh token (e.g., via [chrome-webstore-upload-cli](https://github.com/DrewML/chrome-webstore-upload-cli)).

#### Firefox Add-ons (AMO)

1.  **extId**: The UUID of your extension (e.g., `{uuid}`).
2.  **apiKey**, **apiSecret**:
    - Go to [Mozilla Add-on Developer Hub](https://addons.mozilla.org/en-US/developers/) -> Settings -> Manage API Keys.

### GitHub Token

- `GITHUB_TOKEN`: GitHub Actions provides it. The release job requests `contents: write`, `issues: write`, and `pull-requests: write`.

## Release Process

The release process is fully automated via GitHub Actions on the `main` branch.

1.  **Commit**: Use [Conventional Commits](https://www.conventionalcommits.org/) for your commit messages.
    - `fix(...)`: Triggers a Patch release (v1.0.1).
    - `feat(...)`: Triggers a Minor release (v1.1.0).
    - `BREAKING CHANGE`: Triggers a Major release (v2.0.0).
2.  **Push**: Push to `main`.
3.  **Release Workflow (`release.yml`)**:
    - Runs lint, type-check, unit tests, and e2e tests.
    - Determines the next version with `semantic-release`.
    - Updates `package.json` and `CHANGELOG.md`.
    - Builds the Chrome and Firefox zips (`pnpm zip:chrome && pnpm zip:firefox`, from `.releaserc.json`).
    - Creates a git tag and a GitHub Release with the zips attached.
4.  **Submit Workflow (`submit.yml`)**:
    - Runs when a `v*` tag is pushed. You can also run it manually (`workflow_dispatch`) and pick the stores.
    - Builds the zips with `pnpm zip:chrome` and `pnpm zip:firefox`.
    - Publishes them to the Chrome Web Store and Firefox AMO with `PlasmoHQ/bpp`.

## Manual Trigger (Emergency)

If the automatic submission fails or you need to retry without creating a new version:

1.  Go to the "Actions" tab in GitHub.
2.  Select the **"Submit to Web Store"** workflow.
3.  Click **"Run workflow"**.
4.  Select the `main` branch, choose the stores, and click **"Run workflow"**.

## Local Testing & Troubleshooting

### Common Issues

1.  **"No extension artifacts found"**: The workflow runs `pnpm zip:chrome` and `pnpm zip:firefox` to write the zips to `.output/`. Run `pnpm zip:all` locally to check that both commands work.
2.  **Authentication Errors**: Double-check your `SUBMIT_KEYS` secret in GitHub. Ensure tokens haven't expired (especially for Chrome, though the refresh token should handle it).
3.  **Version Conflicts**: If the version in `package.json` (managed by semantic-release) conflicts with a version already on the store (e.g., if you manually uploaded a version with the same number), the publish will fail. Always let semantic-release handle versioning.
