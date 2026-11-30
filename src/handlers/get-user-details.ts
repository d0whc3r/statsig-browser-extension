import { browser } from 'wxt/browser'
import { z } from 'zod'

import type { DetectedStatsigKeys } from '../lib/projects'
import type { PageStableId, StatsigUser } from '../types/statsig'

import { getUserDetailsFromPage } from '../lib/get-user-details-injector'
import { handleApiError } from '../lib/utils'

export interface UserDetails {
  user: StatsigUser
  context?: Record<string, unknown>
  /** Identifiers that tell which Statsig project the page belongs to. */
  keys?: DetectedStatsigKeys
  /** The Stable ID of the page, from the SDK or from its localStorage entry. */
  stableId?: PageStableId
  /** `context.options.environment.tier`, when the SDK reports one. */
  environmentTier?: string
}

const stringList = z.array(z.string())
const keysSchema = z.object({ gateHashes: stringList, hashedSdkKeys: stringList, sdkKeys: stringList })
const stableIdSchema = z.object({ source: z.enum(['localStorage', 'sdk']), value: z.string().trim().min(1) })
const environmentTierSchema = z.string().min(1)

/** Page data is untrusted: parse it once here so every consumer can rely on its shape. */
const pageDetailsSchema = z.object({
  context: z.record(z.string(), z.unknown()).nullish(),
  environmentTier: z.unknown().optional(),
  keys: z.unknown().optional(),
  stableId: z.unknown().optional(),
  user: z.looseObject({}),
})

const parsePageDetails = (value: unknown): UserDetails | undefined => {
  const parsed = pageDetailsSchema.safeParse(value)
  if (!parsed.success) {
    return undefined
  }
  const { context, user } = parsed.data
  // A malformed optional field drops only itself; the user is still worth showing.
  const keys = keysSchema.safeParse(parsed.data.keys)
  const stableId = stableIdSchema.safeParse(parsed.data.stableId)
  const environmentTier = environmentTierSchema.safeParse(parsed.data.environmentTier)
  return {
    ...(context && { context }),
    ...(environmentTier.success && { environmentTier: environmentTier.data }),
    ...(keys.success && { keys: keys.data }),
    ...(stableId.success && { stableId: stableId.data }),
    user,
  }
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
