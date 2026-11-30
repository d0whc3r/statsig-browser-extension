import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useContextStore } from '@/src/store/use-context-store'

import { useDetectedUser } from './use-detected-user'

interface FakePage {
  user?: Record<string, unknown>
  context?: Record<string, unknown>
}

/** The Statsig state of the inspected page. A test changes it to simulate a re-login in the page. */
const { page, browserMock, getActiveTabMock } = vi.hoisted(() => {
  const fakePage: { current: FakePage | null } = { current: null }
  const read = () =>
    fakePage.current?.user ? { context: fakePage.current.context, user: fakePage.current.user } : null
  return {
    browserMock: {
      scripting: { executeScript: vi.fn(() => Promise.resolve([{ result: read() }])) },
    },
    getActiveTabMock: vi.fn(),
    page: fakePage,
  }
})

vi.mock('wxt/browser', () => ({ browser: browserMock }))
vi.mock('@/src/lib/tabs', () => ({ getActiveTab: getActiveTabMock }))

const detected = () => {
  const { detectedContext, detectedUser, detectionError } = useContextStore.getState()
  return { detectedContext, detectedUser, detectionError }
}

describe('useDetectedUser', () => {
  beforeEach(() => {
    useContextStore.getState().reset()
    getActiveTabMock.mockResolvedValue({ id: 5 })
    page.current = null
  })

  it('shows the Statsig user of the inspected page', async () => {
    page.current = { context: { stableID: 's1' }, user: { userID: 'u1' } }

    renderHook(() => useDetectedUser())

    await vi.waitFor(() => {
      expect(detected().detectedUser).toStrictEqual({ userID: 'u1' })
    })

    expect(detected()).toStrictEqual({
      detectedContext: { stableID: 's1' },
      detectedUser: { userID: 'u1' },
      detectionError: null,
    })
  })

  it('shows no user when the page runs no Statsig SDK', async () => {
    const { result } = renderHook(() => useDetectedUser())

    await act(async () => {
      await result.current.retryDetection()
    })

    expect(detected().detectedUser).toBeNull()
    expect(detected().detectionError).toBeNull()
  })

  it('shows nothing without an active tab', async () => {
    getActiveTabMock.mockResolvedValue(null)
    page.current = { user: { userID: 'u1' } }

    const { result } = renderHook(() => useDetectedUser())
    await act(async () => {
      await result.current.retryDetection()
    })

    expect(detected().detectedUser).toBeUndefined()
  })

  it('clears an earlier error once a retry finds the user', async () => {
    useContextStore.getState().setDetectionError('Connection failed. Please refresh the page.')
    const { result } = renderHook(() => useDetectedUser())

    page.current = { user: { userID: 'u1' } }
    await act(async () => {
      await result.current.retryDetection()
    })

    expect(detected().detectedUser).toStrictEqual({ userID: 'u1' })
    expect(detected().detectionError).toBeNull()
  })

  it('reads the page again on retry, so a re-login in the page shows the new user', async () => {
    page.current = { user: { userID: 'before' } }
    const { result } = renderHook(() => useDetectedUser())
    await vi.waitFor(() => {
      expect(detected().detectedUser).toStrictEqual({ userID: 'before' })
    })

    page.current = { user: { userID: 'after' } }
    await act(async () => {
      await result.current.retryDetection()
    })

    expect(detected().detectedUser).toStrictEqual({ userID: 'after' })
  })

  it('ignores a page read that settles after unmount', async () => {
    const read = Promise.withResolvers<Awaited<ReturnType<typeof browserMock.scripting.executeScript>>>()
    browserMock.scripting.executeScript.mockReturnValueOnce(read.promise)
    const { unmount } = renderHook(() => useDetectedUser())
    await vi.waitFor(() => {
      expect(browserMock.scripting.executeScript).toHaveBeenCalled()
    })

    unmount()
    await act(async () => {
      read.resolve([{ result: { context: undefined, user: { userID: 'late' } } }])
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })

    expect(detected().detectedUser).toBeUndefined()
  })

  it('drops the user when the page logged out since the last read', async () => {
    page.current = { user: { userID: 'before' } }
    const { result } = renderHook(() => useDetectedUser())
    await vi.waitFor(() => {
      expect(detected().detectedUser).toStrictEqual({ userID: 'before' })
    })

    page.current = null
    await act(async () => {
      await result.current.retryDetection()
    })

    expect(detected().detectedUser).toBeNull()
  })
})
