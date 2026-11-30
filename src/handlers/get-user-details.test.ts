import { beforeEach, vi, describe, expect, it } from 'vitest'

import { getUserDetails } from './get-user-details'

const { executeScriptMock } = vi.hoisted(() => ({
  executeScriptMock: vi.fn(),
}))

vi.mock('wxt/browser', () => ({
  browser: {
    scripting: {
      executeScript: executeScriptMock,
    },
  },
}))

describe('user details handler', () => {
  beforeEach(() => {
    executeScriptMock.mockReset()
    vi.restoreAllMocks()
  })

  it('returns the injected user details when the script succeeds', async () => {
    const payload = {
      context: { app: 'dashboard' },
      user: { userID: 'user_123' },
    }

    executeScriptMock.mockResolvedValue([{ result: payload }])

    await expect(getUserDetails(42)).resolves.toStrictEqual(payload)

    expect(executeScriptMock).toHaveBeenCalledWith({
      func: expect.any(Function),
      target: { tabId: 42 },
      world: 'MAIN',
    })
  })

  it('drops a page payload that does not have the expected shape', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    executeScriptMock.mockResolvedValue([{ result: { user: 'not-an-object' } }])

    await expect(getUserDetails(3)).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('keeps detected keys that have the expected shape', async () => {
    const keys = { gateHashes: ['1'], hashedSdkKeys: ['2'], sdkKeys: ['client-a'] }
    executeScriptMock.mockResolvedValue([{ result: { keys, user: { userID: 'u1' } } }])

    await expect(getUserDetails(4)).resolves.toStrictEqual({ keys, user: { userID: 'u1' } })
  })

  it('drops detected keys whose lists are not string arrays but keeps the user', async () => {
    executeScriptMock.mockResolvedValue([
      { result: { keys: { gateHashes: [], hashedSdkKeys: [1], sdkKeys: [] }, user: { userID: 'u1' } } },
    ])

    await expect(getUserDetails(4)).resolves.toStrictEqual({ user: { userID: 'u1' } })
  })

  it('keeps a valid Stable ID and tier, trimmed', async () => {
    executeScriptMock.mockResolvedValue([
      {
        result: { environmentTier: 'staging', stableId: { source: 'localStorage', value: ' s1 ' }, user: {} },
      },
    ])

    await expect(getUserDetails(4)).resolves.toStrictEqual({
      environmentTier: 'staging',
      stableId: { source: 'localStorage', value: 's1' },
      user: {},
    })
  })

  it.each([
    ['an unknown source', { source: 'cookie', value: 's1' }],
    ['a blank value', { source: 'sdk', value: '  ' }],
    ['a value that is not a string', { source: 'sdk', value: 42 }],
  ])('drops a Stable ID with %s but keeps the user', async (_label, stableId) => {
    executeScriptMock.mockResolvedValue([{ result: { environmentTier: '', stableId, user: { userID: 'u1' } } }])

    await expect(getUserDetails(4)).resolves.toStrictEqual({ user: { userID: 'u1' } })
  })

  it.each([
    ['no result', [{ result: undefined }]],
    ['no frame', []],
  ])('returns undefined when the injected script gives %s', async (_label, frames) => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    executeScriptMock.mockResolvedValue(frames)

    await expect(getUserDetails(7)).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('returns undefined for restricted about:blank tabs', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    executeScriptMock.mockRejectedValue(
      new Error(
        'Cannot access contents of url "about:blank". Extension manifest must request permission to access this host.',
      ),
    )

    await expect(getUserDetails(9)).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('returns undefined without logging for pages the extension may not script', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    executeScriptMock.mockRejectedValue(
      new Error(
        'Cannot access contents of the page. Extension manifest must request permission to access the respective host.',
      ),
    )

    await expect(getUserDetails(11)).resolves.toBeUndefined()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('logs and returns undefined for unexpected errors', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    executeScriptMock.mockRejectedValue(new Error('Boom'))

    await expect(getUserDetails(10)).resolves.toBeUndefined()

    expect(errorSpy).toHaveBeenCalledWith('Failed to get user details from page', 'Boom')
  })
})
