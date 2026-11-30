import { beforeEach, describe, expect, it, vi } from 'vitest'

const addListener = vi.fn()
const getValue = vi.fn()
const getKeyType = vi.fn()
const RUNTIME_ID = 'extension-id'
const EXTENSION_ORIGIN = `chrome-extension://${RUNTIME_ID}/`
const SELF = { id: RUNTIME_ID, url: `${EXTENSION_ORIGIN}popup.html` }
const VERSION_HEADER = { 'STATSIG-API-VERSION': '20240601' }
const GATES_URL = 'https://statsigapi.net/console/v1/gates'

vi.mock('wxt/utils/define-background', () => ({
  defineBackground: (fn: () => void) => {
    fn()
    return fn
  },
}))

vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      getURL: (path: string) => `chrome-extension://${RUNTIME_ID}${path}`,
      id: RUNTIME_ID,
      onMessage: {
        addListener,
      },
    },
  },
}))

vi.mock('@/src/lib/storage', () => ({
  apiKeyStorage: {
    getValue,
  },
  apiKeyTypeStorage: {
    getValue: getKeyType,
  },
}))

type MessageListener = (message: unknown, sender: unknown, sendResponse: (response: unknown) => void) => boolean

const loadListener = async (): Promise<MessageListener> => {
  addListener.mockClear()
  vi.resetModules()
  await import('@/entrypoints/background')
  const listener = addListener.mock.calls[0]?.[0] as MessageListener | undefined
  if (!listener) {
    throw new Error('background script did not register an onMessage listener')
  }
  return listener
}

const textResponse = (body: string, init: Partial<Response> = {}) =>
  ({
    headers: {
      forEach: (callback: (value: string, key: string) => void) => {
        callback('application/json', 'content-type')
      },
    },
    ok: init.ok ?? true,
    status: init.status ?? 200,
    statusText: init.statusText ?? 'OK',
    text: () => Promise.resolve(body),
    url: init.url ?? GATES_URL,
  }) as Response

/** Sends one message to the background listener and resolves with what it answers. */
const send = async (config: Record<string, unknown>, sender: unknown = SELF) => {
  const listener = await loadListener()
  const { promise, resolve } = Promise.withResolvers<unknown>()
  const keepChannel = listener({ config, type: 'API_REQUEST' }, sender, resolve)
  return { keepChannel, response: await promise }
}

describe('background API proxy', () => {
  beforeEach(() => {
    getValue.mockReset()
    getKeyType.mockReset()
    getKeyType.mockResolvedValue('write-key')
    vi.unstubAllGlobals()
  })

  it('ignores messages that are not API_REQUEST with a config', async () => {
    const listener = await loadListener()
    const sendResponse = vi.fn()

    expect(listener('ping', SELF, sendResponse)).toBeFalsy()
    expect(listener(null, SELF, sendResponse)).toBeFalsy()
    expect(listener({ type: 'PING' }, SELF, sendResponse)).toBeFalsy()
    expect(listener({ type: 'API_REQUEST' }, SELF, sendResponse)).toBeFalsy()
    expect(listener({ config: { url: GATES_URL }, type: 'PING' }, SELF, sendResponse)).toBeFalsy()
    expect(sendResponse).not.toHaveBeenCalled()
  })

  it('forwards the request headers and returns the raw response text', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{"data":[{"id":"g1"}]}'))
    vi.stubGlobal('fetch', fetchMock)

    const { keepChannel, response } = await send({
      headers: { Accept: 'application/json', 'STATSIG-API-KEY': 'console-a' },
      method: 'GET',
      url: GATES_URL,
    })

    expect(keepChannel).toBeTruthy()
    expect(response).toStrictEqual({
      buildId: 'test-build',
      response: {
        body: '{"data":[{"id":"g1"}]}',
        headers: { 'content-type': 'application/json' },
        ok: true,
        status: 200,
        statusText: 'OK',
        url: GATES_URL,
      },
      success: true,
    })
    expect(fetchMock).toHaveBeenCalledWith(GATES_URL, {
      body: undefined,
      headers: { Accept: 'application/json', 'STATSIG-API-KEY': 'console-a', ...VERSION_HEADER },
      method: 'GET',
      redirect: 'error',
    })
  })

  it('does not attach a stored key to a request that carries none', async () => {
    // The stored mirror can still hold the previous project's key during a project switch.
    getValue.mockResolvedValue('console-previous-project')
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    await send({ headers: { Accept: 'application/json' }, method: 'GET', url: GATES_URL })

    expect(fetchMock).toHaveBeenCalledWith(GATES_URL, {
      body: undefined,
      headers: { Accept: 'application/json', ...VERSION_HEADER },
      method: 'GET',
      redirect: 'error',
    })
  })

  it('keeps a bare JSON string body intact', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(textResponse('"hello"')))

    const { response } = await send({ url: GATES_URL })

    expect(response).toMatchObject({ response: { body: '"hello"' }, success: true })
  })

  it.each([
    ['another origin', 'https://attacker.example/console/v1/gates'],
    ['a look-alike host', 'https://statsigapi.net.attacker.example/console/v1/gates'],
    ['plain http', 'http://statsigapi.net/console/v1/gates'],
    ['a custom port', 'https://statsigapi.net:8443/console/v1/gates'],
    ['a path outside the console API', 'https://statsigapi.net/console/v1/../v2/gates'],
    ['an invalid url', 'not a url'],
  ])('refuses to send the key to %s', async (_label, url) => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    const { keepChannel, response } = await send({ headers: { 'STATSIG-API-KEY': 'console-a' }, url })

    expect(keepChannel).toBeFalsy()
    expect(response).toStrictEqual({ error: 'Request blocked', success: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses requests from another extension', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    const { response } = await send({ url: GATES_URL }, { id: 'other-extension' })

    expect(response).toStrictEqual({ error: 'Request blocked', success: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a sender without a url', { id: RUNTIME_ID }],
    ['a content script on a web page', { id: RUNTIME_ID, url: 'https://example.com/page' }],
    [
      'a url that only starts like the extension',
      { id: RUNTIME_ID, url: 'chrome-extension://extension-id-evil/popup.html' },
    ],
    ['another extension page', { id: 'other-extension', url: `${EXTENSION_ORIGIN}popup.html` }],
  ])('refuses %s', async (_label, sender) => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    const { response } = await send({ url: GATES_URL }, sender)

    expect(response).toStrictEqual({ error: 'Request blocked', success: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a write that is not on the allowlist', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    const { response } = await send({ method: 'DELETE', url: `${GATES_URL}/g1` })

    expect(response).toStrictEqual({ error: 'Request blocked', success: false })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('forwards only the allowed headers and keeps a caller version header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    await send({
      body: '{"passingUserIDs":["u1"]}',
      headers: {
        Authorization: 'Bearer x',
        'Content-Type': 'application/json',
        Cookie: 'session=1',
        'STATSIG-API-KEY': 'console-a',
        'X-Forwarded-For': '1.2.3.4',
        'statsig-api-version': '20250101',
      },
      method: 'post',
      url: `${GATES_URL}/g1/overrides`,
    })

    expect(fetchMock).toHaveBeenCalledWith(`${GATES_URL}/g1/overrides`, {
      body: '{"passingUserIDs":["u1"]}',
      headers: {
        'Content-Type': 'application/json',
        'STATSIG-API-KEY': 'console-a',
        'statsig-api-version': '20250101',
      },
      method: 'POST',
      redirect: 'error',
    })
  })

  it('refuses every write with a read-only key, but still forwards reads', async () => {
    getKeyType.mockResolvedValue('read-key')
    const fetchMock = vi.fn().mockResolvedValue(textResponse('{}'))
    vi.stubGlobal('fetch', fetchMock)

    const { response } = await send({ method: 'PATCH', url: 'https://statsigapi.net/console/v1/layers/l1/overrides' })

    expect(response).toStrictEqual({
      buildId: 'test-build',
      error: 'Read-only key. Add a key with write access to change overrides.',
      success: false,
    })
    expect(fetchMock).not.toHaveBeenCalled()

    await send({ url: GATES_URL })

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('answers with an error when reading the response body fails', async () => {
    const broken = Object.assign(textResponse(''), { text: () => Promise.reject(new Error('body stream failed')) })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(broken))

    const { response } = await send({ url: GATES_URL })

    expect(response).toStrictEqual({ buildId: 'test-build', error: 'body stream failed', success: false })
  })

  it('returns a network error when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const { response } = await send({ url: GATES_URL })

    expect(response).toStrictEqual({ buildId: 'test-build', error: 'offline', networkError: true, success: false })
  })

  it('falls back to a generic message when fetch rejects a non-Error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue('boom'))

    const { response } = await send({ url: GATES_URL })

    expect(response).toStrictEqual({
      buildId: 'test-build',
      error: 'Network error',
      networkError: true,
      success: false,
    })
  })
})
