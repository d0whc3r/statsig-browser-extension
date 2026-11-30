import { browser } from 'wxt/browser'
import { z } from 'zod'

import type { DetectedStatsigKeys } from '../lib/projects'
import type { StatsigUser } from '../types/statsig'

import { getUserDetailsFromPage } from '../lib/get-user-details-injector'
import { handleApiError } from '../lib/utils'

export interface UserDetails {
  user: StatsigUser
  context?: Record<string, unknown>
  /** Identifiers that tell which Statsig project the page belongs to. */
  keys?: DetectedStatsigKeys
}

const stringList = z.array(z.string())
const keysSchema = z.object({ gateHashes: stringList, hashedSdkKeys: stringList, sdkKeys: stringList })

/** Page data is untrusted: parse it once here so every consumer can rely on its shape. */
const pageDetailsSchema = z.object({
  context: z.record(z.string(), z.unknown()).nullish(),
  keys: z.unknown().optional(),
  user: z.looseObject({}),
})

const parsePageDetails = (value: unknown): UserDetails | undefined => {
  const parsed = pageDetailsSchema.safeParse(value)
  if (!parsed.success) {
    return undefined
  }
  const { context, user } = parsed.data
  // Malformed keys only disable project matching; the user is still worth showing.
  const keys = keysSchema.safeParse(parsed.data.keys)
  return { ...(context && { context }), ...(keys.success && { keys: keys.data }), user }
}

export const getUserDetails = async (tabId: number): Promise<UserDetails | undefined> => {
  try {
    const [result] = await browser.scripting.executeScript({
      func: getUserDetailsFromPage,
      target: { tabId },
      world: 'MAIN',
    })

    if (result?.result) {
      return parsePageDetails(result.result)
    }
  } catch (error) {
    // Browser pages, extension pages and about:blank cannot be scripted; they simply have no Statsig user.
    if (error instanceof Error && error.message.includes('Cannot access contents of')) {
      return undefined
    }
    console.error('Failed to get user details from page', handleApiError(error))
    return undefined
  }
  return undefined
}
