# Permission Justifications

The manifest (`wxt.config.ts`) requests `storage`, `scripting`, and `activeTab`, plus the host permissions `<all_urls>` and `https://statsigapi.net/*`. The extension registers no content script.

## activeTab

**Justification:**
The extension reads the current tab only when the user opens the popup. `activeTab` grants access to that tab for that action. The extension uses this access to find the Statsig SDK on the page and to read the current Statsig user.

## Scripting

**Justification:**
When the popup opens, the extension calls `browser.scripting.executeScript` on the active tab. The injected function (`getUserDetailsFromPage`, bundled in the extension) runs in the page and returns:

1.  The current Statsig user and SDK context, from `window.__STATSIG__` or `window.statsig`.
2.  The identifiers that tell which Statsig project the page uses: client SDK keys, hashed SDK keys, and hashed gate names. Some of these come from the SDK evaluation cache in the page's `localStorage` (`statsig.cached.evaluations.*`).

The function only reads. It does not change the page, the SDK, or `localStorage`. The extension validates the returned data before it uses it.

## Host Permissions

**Justification:**

1.  `<all_urls>`: Developers run the Statsig SDK on their own domains, so the extension cannot know these domains in advance. This permission lets the extension run the read-only script above on any page where the user opens the popup.
2.  `https://statsigapi.net/*`: The extension calls the Statsig Console API to:
    - Fetch gates, experiments, dynamic configs, and audit logs.
    - Create, change, and remove overrides with the API key that the user provides.
    - Validate API keys and identify the project of each key.

The background script sends requests only to `https://statsigapi.net`, and only when the request comes from the extension itself.

## Remote Code

**Are you using remote code?**
**No.**

**Justification/Clarification:**
The extension does **NOT** load, execute, or interpret code from a remote location (for example, a CDN, an external server, or `eval()` of fetched strings). The only script that the extension injects is `getUserDetailsFromPage`, which is bundled in the extension package. It runs in the page context to read the `window` object of the Statsig SDK.

## Storage

**Justification:**
The `storage` permission (`browser.storage.local` via WXT) keeps:

1.  **Projects**: the Statsig Console API key and label of each project that the user adds, the active project, and cached project identifiers (client keys and gate hashes).
2.  **Preferences**: the theme, the last active tab, and table and audit log settings.

This data stays on the user's device. The extension sends the API key only to `statsigapi.net`, to authenticate Console API requests.

## Single Purpose Description

**Description:**
A developer tool that lets Statsig users debug feature gates, force experiment variations, and inspect dynamic configurations in their web applications. It reads the Statsig SDK on the page and calls the Statsig Console API.

## Data Usage Policy Certification

**Certification:**
I certify that this extension collects and uses only the data that its stated purpose requires (debugging Statsig SDK implementations).

- **Statsig API Key**: Stored locally. Used only to authenticate requests to the Statsig API for the user.
- **Page Data**: The extension reads the Statsig SDK objects on the page and the Statsig evaluation cache in `localStorage`. It does not collect browsing history, personal data, or unrelated page content.
- **Data Transmission**: The extension sends data only to `statsigapi.net` (the official Statsig API) to do the actions that the user requests. It sends no data to third-party servers or tracking services.
