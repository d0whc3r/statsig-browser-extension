import { beforeEach, describe, expect, it } from 'vitest'
import { fakeBrowser } from 'wxt/testing/fake-browser'
import { storage } from 'wxt/utils/storage'

import { clearManualStableId, getManualStableId, saveManualStableId, validateManualStableId } from './manual-stable-id'

const SITE_A = 'https://a.example.com'
const SITE_B = 'https://b.example.com'

describe('validateManualStableId', () => {
  it('returns the trimmed value', () => {
    expect(validateManualStableId('  abc-123  ')).toStrictEqual({ ok: true, value: 'abc-123' })
  })

  it.each(['', '   ', '\t\n '])('rejects %j as empty', (raw) => {
    expect(validateManualStableId(raw)).toStrictEqual({ ok: false, reason: 'empty' })
  })

  it.each(['abc 123', 'abc\t123', 'abc\n123'])('rejects %j for the whitespace inside', (raw) => {
    expect(validateManualStableId(raw)).toStrictEqual({ ok: false, reason: 'whitespace' })
  })
})

describe('manual Stable ID storage', () => {
  beforeEach(() => {
    fakeBrowser.reset()
  })

  it('saves a trimmed value in session storage for one origin', async () => {
    await expect(saveManualStableId(SITE_A, '  typed-id ')).resolves.toBe('typed-id')

    await expect(storage.getItem(`session:manual-stable-id:${SITE_A}`)).resolves.toBe('typed-id')
    await expect(getManualStableId(SITE_A)).resolves.toBe('typed-id')
    await expect(getManualStableId(SITE_B)).resolves.toBeUndefined()
  })

  it('rejects an invalid value without writing it', async () => {
    await expect(saveManualStableId(SITE_A, 'has space')).rejects.toThrow('Invalid Stable ID: whitespace')

    await expect(getManualStableId(SITE_A)).resolves.toBeUndefined()
  })

  it.each([
    ['a value that is not a string', 42],
    ['an empty value', ''],
    ['a value with whitespace inside', 'a b'],
  ])('reads %s from storage as missing', async (_label, stored) => {
    await storage.setItem(`session:manual-stable-id:${SITE_A}`, stored)

    await expect(getManualStableId(SITE_A)).resolves.toBeUndefined()
  })

  it('clears the value of one origin only', async () => {
    await saveManualStableId(SITE_A, 'id-a')
    await saveManualStableId(SITE_B, 'id-b')

    await clearManualStableId(SITE_A)

    await expect(getManualStableId(SITE_A)).resolves.toBeUndefined()
    await expect(getManualStableId(SITE_B)).resolves.toBe('id-b')
  })
})
