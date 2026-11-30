import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { fakeBrowser } from 'wxt/testing/fake-browser'

import { apiKeyTypeStorage } from '@/src/lib/storage'

import { READ_ONLY_KEY_REASON, useWriteAccess } from './use-write-access'

describe('useWriteAccess', () => {
  beforeEach(() => {
    fakeBrowser.reset()
  })

  it('denies writes without a reason while the key type loads', () => {
    const { result } = renderHook(() => useWriteAccess())

    expect(result.current).toStrictEqual({ canWrite: false, reason: null })
  })

  it('allows writes when no key type is stored', async () => {
    const { result } = renderHook(() => useWriteAccess())

    await waitFor(() => {
      expect(result.current).toStrictEqual({ canWrite: true, reason: null })
    })
  })

  it('denies writes with a read-only key and gives the reason', async () => {
    await apiKeyTypeStorage.setValue('read-key')

    const { result } = renderHook(() => useWriteAccess())

    await waitFor(() => {
      expect(result.current).toStrictEqual({ canWrite: false, reason: READ_ONLY_KEY_REASON })
    })
  })

  it('follows a change of the stored key type', async () => {
    await apiKeyTypeStorage.setValue('write-key')
    const { result } = renderHook(() => useWriteAccess())
    await waitFor(() => {
      expect(result.current.canWrite).toBeTruthy()
    })

    await apiKeyTypeStorage.setValue('read-key')

    await waitFor(() => {
      expect(result.current.canWrite).toBeFalsy()
    })
  })
})
