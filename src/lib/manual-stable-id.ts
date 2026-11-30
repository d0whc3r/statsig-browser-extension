import { storage } from 'wxt/utils/storage'

export type ManualStableIdValidation = { ok: true; value: string } | { ok: false; reason: 'empty' | 'whitespace' }

/** Session storage: one ID per site origin, kept across popup openings and cleared when the browser closes. */
const storageKey = (origin: string) => `session:manual-stable-id:${origin}` as const

/** Trims the value, then rejects an empty value or a value with whitespace inside. */
export function validateManualStableId(raw: string): ManualStableIdValidation {
  const value = raw.trim()
  if (value === '') {
    return { ok: false, reason: 'empty' }
  }
  if (/\s/u.test(value)) {
    return { ok: false, reason: 'whitespace' }
  }
  return { ok: true, value }
}

export async function getManualStableId(origin: string): Promise<string | undefined> {
  const stored = await storage.getItem<unknown>(storageKey(origin))
  if (typeof stored !== 'string') {
    return undefined
  }
  // Storage is not trusted: a value that fails validation reads as missing.
  const result = validateManualStableId(stored)
  return result.ok ? result.value : undefined
}

/** @returns The stored value, trimmed */
export async function saveManualStableId(origin: string, raw: string): Promise<string> {
  const result = validateManualStableId(raw)
  if (!result.ok) {
    throw new Error(`Invalid Stable ID: ${result.reason}`)
  }
  await storage.setItem(storageKey(origin), result.value)
  return result.value
}

export async function clearManualStableId(origin: string): Promise<void> {
  await storage.removeItem(storageKey(origin))
}
