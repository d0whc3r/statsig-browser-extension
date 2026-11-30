import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useSettingsStore } from '@/src/store/use-settings-store'

// E2e tests mock runtime.sendMessage, so only this test runs the real background
// Proxy and the real popup fetcher against each other.
const bridge = vi.hoisted(() => ({
  listener: undefined as
    | undefined
    | ((message: unknown, sender: { id: string; url: string }, sendResponse: (response: unknown) => void) => boolean),
}))

vi.mock('wxt/utils/define-background', () => ({
  defineBackground: (main: () => void) => {
    main()
    return main
  },
}))

vi.mock(import('wxt/browser'), async (importOriginal) => ({
  ...(await importOriginal()),
  browser: {
    runtime: {
      getURL: (path: string) => `chrome-extension://extension-id${path}`,
      id: 'extension-id',
      onMessage: {
        addListener: (listener: typeof bridge.listener) => {
          bridge.listener = listener
        },
      },
      sendMessage: (message: unknown) =>
        new Promise((resolve) => {
          bridge.listener?.(message, { id: 'extension-id', url: 'chrome-extension://extension-id/popup.html' }, resolve)
        }),
    },
  } as any,
}))

describe('popup fetcher through the background proxy', () => {
  beforeEach(async () => {
    vi.resetModules()
    await import('@/entrypoints/background')
    useSettingsStore.setState({ apiKey: 'console-key' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns the JSON body that the Statsig API sent', async () => {
    const payload = { data: [{ id: 'gate_1' }], pagination: { totalItems: 1 } }
    const apiResponse = Response.json(payload, {
      headers: { 'content-encoding': 'gzip', 'content-length': '12' },
      status: 200,
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(apiResponse))
    const { fetcher } = await import('@/src/lib/fetcher')

    await expect(fetcher('/gates?page=1&limit=10')).resolves.toStrictEqual(payload)
  })
})
