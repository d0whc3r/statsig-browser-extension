import { describe, expect, it } from 'vitest'

import config from '@/wxt.config'

type ManifestFn = (env: { browser: string }) => { host_permissions: string[]; permissions: string[] }

describe('extension manifest', () => {
  it.each(['chrome', 'firefox'])('keeps the %s permissions and hosts unchanged', (browser) => {
    const manifest = (config.manifest as ManifestFn)({ browser })

    // A change here widens or narrows what the extension may reach: review it on purpose.
    expect(manifest.host_permissions).toStrictEqual(['<all_urls>', 'https://statsigapi.net/*'])
    expect(manifest.permissions).toStrictEqual(['storage', 'scripting', 'activeTab'])
  })
})
