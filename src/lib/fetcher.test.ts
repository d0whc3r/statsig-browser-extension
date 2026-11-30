import { beforeEach, vi, describe, expect, it } from 'vitest'

import { API_BASE_URL } from '@/src/lib/api-config'
import { NetworkError, handleApiError } from '@/src/lib/utils'
import { useSettingsStore } from '@/src/store/use-settings-store'

import { api, fetcher, poster } from './fetcher'

const { sendMessageMock } = vi.hoisted(() => ({
  sendMessageMock: vi.fn(),
}))

vi.mock(import('wxt/browser'), async (importOriginal) => ({
  ...(await importOriginal()),
  browser: {
    runtime: {
      sendMessage: sendMessageMock,
    },
  } as any,
}))

/** The answer the background script sends for a completed fetch. */
const backgroundResponse = (body: string, status = 200, statusText = 'OK') => ({
  response: { body, headers: { 'content-type': 'application/json' }, status, statusText },
  success: true,
})

describe('custom fetch bridge', () => {
  beforeEach(() => {
    sendMessageMock.mockReset()
    useSettingsStore.setState({ apiKey: '' })
  })

  it('fetches JSON data through the background script', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('{"ok":true}'))

    await expect(fetcher<{ ok: boolean }>('/feature-gates')).resolves.toStrictEqual({ ok: true })

    expect(sendMessageMock).toHaveBeenCalledWith({
      config: {
        body: undefined,
        headers: undefined,
        method: 'GET',
        url: `${API_BASE_URL}/feature-gates`,
      },
      type: 'API_REQUEST',
    })
  })

  it('binds a request to the active key before background delivery', async () => {
    useSettingsStore.setState({ apiKey: 'console-a' })
    const delivery = Promise.withResolvers<unknown>()
    sendMessageMock.mockReturnValue(delivery.promise)

    const request = poster('/gates/shared/overrides', { passingUserIDs: ['user-a'] })
    useSettingsStore.setState({ apiKey: 'console-b' })
    delivery.resolve(backgroundResponse('{}'))
    await request

    const expectedHeaders = expect.objectContaining({ 'STATSIG-API-KEY': 'console-a' })
    const expectedConfig = expect.objectContaining({ headers: expectedHeaders })

    expect(sendMessageMock).toHaveBeenCalledWith(expect.objectContaining({ config: expectedConfig }))
  })

  it('sends a key stored with surrounding quotes without the quotes', async () => {
    useSettingsStore.setState({ apiKey: '"console-a"' })
    sendMessageMock.mockResolvedValue(backgroundResponse('{}'))

    await fetcher('/gates')

    const [[callArg]] = sendMessageMock.mock.calls

    expect(callArg).toMatchObject({ config: { headers: { 'STATSIG-API-KEY': 'console-a' } } })
  })

  it('preserves an explicit key when verifying another project', async () => {
    useSettingsStore.setState({ apiKey: 'console-active' })
    sendMessageMock.mockResolvedValue(backgroundResponse('{}'))

    await api.headers({ 'STATSIG-API-KEY': 'console-explicit' }).url('/gates?limit=1').get().json()

    const expectedHeaders = expect.objectContaining({ 'STATSIG-API-KEY': 'console-explicit' })
    const expectedConfig = expect.objectContaining({ headers: expectedHeaders })

    expect(sendMessageMock).toHaveBeenCalledWith(expect.objectContaining({ config: expectedConfig }))
  })

  it('posts data through the background script', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('{"created":true}'))

    await expect(poster<{ created: boolean }>('/overrides', { id: 'gate_1' })).resolves.toStrictEqual({
      created: true,
    })

    const [[callArg]] = sendMessageMock.mock.calls

    expect(callArg).toMatchObject({
      config: {
        method: 'POST',
        url: `${API_BASE_URL}/overrides`,
      },
      type: 'API_REQUEST',
    })
    // oxlint-disable-next-line typescript/no-unsafe-argument, typescript/no-unsafe-member-access
    expect(JSON.parse(callArg.config.body)).toStrictEqual({ id: 'gate_1' })
  })

  it('explains an answer from an out-of-date background script', async () => {
    // A background built before the raw-text contract answers with parsed `data` and no `body`.
    sendMessageMock.mockResolvedValue({
      response: { data: { data: [] }, headers: {}, status: 200, statusText: 'OK' },
      success: true,
    })

    await expect(fetcher('/gates')).rejects.toThrow(/reload the extension/u)
  })

  it('keeps a bare JSON string body as a string', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('"hello"'))

    await expect(fetcher('/echo')).resolves.toBe('hello')
  })

  it('resolves a 204 No Content response', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('', 204, 'No Content'))

    await expect(api.url('/gates/g1').delete().res()).resolves.toMatchObject({ status: 204 })
  })

  it('shows the mapped message when the API rejects the key', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('{"message":"Unauthorized"}', 401, 'Unauthorized'))

    const error = await fetcher('/gates').catch((error_: unknown) => error_)

    expect(handleApiError(error)).toBe('The Console Key is not valid. Check the key, then try again.')
  })

  it('shows the message the API sends with a validation error', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('{"message":"Gate name is taken"}', 400, 'Bad Request'))

    const error = await poster('/gates', { name: 'g' }).catch((error_: unknown) => error_)

    expect(handleApiError(error)).toBe('Gate name is taken')
  })

  it('throws when the background response shape is invalid', async () => {
    sendMessageMock.mockResolvedValue({ invalid: true })

    await expect(fetcher('/invalid')).rejects.toThrow('Invalid response from background script')
  })

  it('throws when the background sends nothing back', async () => {
    sendMessageMock.mockResolvedValue(null)

    await expect(fetcher('/gone')).rejects.toThrow('Invalid response from background script')
  })

  it('throws when the background sends back a bare string', async () => {
    sendMessageMock.mockResolvedValue('boom')

    await expect(fetcher('/gone')).rejects.toThrow('Invalid response from background script')
  })

  it('throws a generic error when the failure carries no message', async () => {
    sendMessageMock.mockResolvedValue({ success: false })

    await expect(fetcher('/forbidden')).rejects.toThrow('Unknown error')
  })

  it('throws when the call succeeded but carries no response', async () => {
    sendMessageMock.mockResolvedValue({ success: true })

    await expect(fetcher('/empty')).rejects.toThrow('Unknown error')
  })

  it('throws the background error when the request fails', async () => {
    sendMessageMock.mockResolvedValue({ error: 'Request blocked', success: false })

    await expect(fetcher('/forbidden')).rejects.toThrow('Request blocked')
  })

  it('throws a NetworkError when the background cannot reach Statsig', async () => {
    sendMessageMock.mockResolvedValue({ error: 'Failed to fetch', networkError: true, success: false })

    const error = await fetcher('/gates').catch((error_: unknown) => error_)

    expect(error).toBeInstanceOf(NetworkError)
    expect(handleApiError(error)).toBe('Cannot reach Statsig. Check your network connection, then try again.')
  })

  it('handles array response payloads', async () => {
    sendMessageMock.mockResolvedValue(backgroundResponse('[{"id":1},{"id":2}]'))

    await expect(fetcher<{ id: number }[]>('/list')).resolves.toStrictEqual([{ id: 1 }, { id: 2 }])
  })
})
