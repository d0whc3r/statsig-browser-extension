import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser } from 'wxt/testing/fake-browser'

import { getManualStableId, saveManualStableId } from '@/src/lib/manual-stable-id'
import { renderHookWithProviders } from '@/src/tests/utils/TestUtils'

import { useStableId } from './use-stable-id'

const SITE_A = 'https://a.example.com'
const SITE_B = 'https://b.example.com'

const { getActiveTabMock, getUserDetailsMock } = vi.hoisted(() => ({
  getActiveTabMock: vi.fn(),
  getUserDetailsMock: vi.fn(),
}))

vi.mock('@/src/lib/tabs', () => ({ getActiveTab: getActiveTabMock }))
vi.mock('@/src/handlers/get-user-details', () => ({ getUserDetails: getUserDetailsMock }))
vi.mock(import('@/src/lib/manual-stable-id'), async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, getManualStableId: vi.fn(actual.getManualStableId) }
})

const renderUseStableId = async () => {
  const rendered = renderHookWithProviders(() => useStableId())
  await waitFor(() => {
    expect(rendered.result.current.isLoading).toBeFalsy()
  })
  return rendered
}

describe('useStableId', () => {
  beforeEach(() => {
    fakeBrowser.reset()
    getActiveTabMock.mockResolvedValue({ id: 1, url: `${SITE_A}/page` })
    getUserDetailsMock.mockResolvedValue({ user: {} })
  })

  it('uses the detected ID and the tier, even when the user typed one', async () => {
    await saveManualStableId(SITE_A, 'typed')
    getUserDetailsMock.mockResolvedValue({
      environmentTier: 'staging',
      stableId: { source: 'localStorage', value: 'detected' },
      user: { stableID: 'detected' },
    })

    const { result } = await renderUseStableId()

    expect(result.current).toMatchObject({
      environmentTier: 'staging',
      isMissing: false,
      source: 'localStorage',
      stableId: 'detected',
    })
  })

  it('uses the typed ID when the page has none, and drops it on clear', async () => {
    const { result } = await renderUseStableId()

    expect(result.current.isMissing).toBeTruthy()
    expect(result.current.stableId).toBeUndefined()

    await act(() => result.current.saveManualStableId(' typed '))
    await waitFor(() => {
      expect(result.current).toMatchObject({ manualStableId: 'typed', source: 'manual', stableId: 'typed' })
    })

    await expect(getManualStableId(SITE_A)).resolves.toBe('typed')

    await act(() => result.current.clearManualStableId())
    await waitFor(() => {
      expect(result.current.stableId).toBeUndefined()
    })

    await expect(getManualStableId(SITE_A)).resolves.toBeUndefined()
  })

  it('reads a typed ID stored by an earlier popup', async () => {
    await saveManualStableId(SITE_A, 'earlier')

    const { result } = await renderUseStableId()

    expect(result.current).toMatchObject({ source: 'manual', stableId: 'earlier' })
  })

  it('reports an error when there is no tab to read', async () => {
    getActiveTabMock.mockResolvedValue(null)

    const { result } = await renderUseStableId()

    expect(result.current).toMatchObject({ isError: true, isMissing: false })
    expect(result.current.stableId).toBeUndefined()
    await expect(result.current.saveManualStableId('x')).rejects.toThrow('No page to save the Stable ID for')
  })

  it('does not offer manual entry for a tab without an origin', async () => {
    getActiveTabMock.mockResolvedValue({ id: 1, url: 'about:blank' })

    const { result } = await renderUseStableId()

    expect(result.current.isMissing).toBeFalsy()
  })

  it('keeps a saved ID when an older read of the stored ID settles later', async () => {
    await saveManualStableId(SITE_A, 'old')
    const olderRead = Promise.withResolvers<string | undefined>()
    vi.mocked(getManualStableId).mockReturnValueOnce(olderRead.promise)
    const { result } = renderHookWithProviders(() => useStableId())
    await waitFor(() => {
      expect(getManualStableId).toHaveBeenCalledWith(SITE_A)
    })

    await act(() => result.current.saveManualStableId('new'))
    await act(async () => {
      olderRead.resolve('old')
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })

    expect(result.current.source).toBe('manual')
    expect(result.current.stableId).toBe('new')
  })

  it('does not carry the typed ID of one origin to another', async () => {
    await saveManualStableId(SITE_A, 'id-a')
    const { result, queryClient } = await renderUseStableId()

    expect(result.current.stableId).toBe('id-a')

    getActiveTabMock.mockResolvedValue({ id: 2, url: `${SITE_B}/page` })
    await act(() => queryClient.refetchQueries({ queryKey: ['user-details'] }))

    await waitFor(() => {
      expect(result.current).toMatchObject({ isLoading: false, isMissing: true })
    })

    expect(result.current.stableId).toBeUndefined()
  })
})
