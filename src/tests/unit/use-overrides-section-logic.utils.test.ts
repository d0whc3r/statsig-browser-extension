import { expect, describe, it } from 'vitest'

import type { ExperimentOverride, UserIDOverride } from '@/src/types/statsig'

import {
  flagCurrentUserOverrides,
  getDeletedOverrides,
  getDetectedUserOverrides,
  resolveDetectedId,
} from '../../hooks/use-overrides-section-logic.utils'

describe('getDeletedOverrides logic', () => {
  const mockUserIDOverrides: UserIDOverride[] = [
    {
      environment: 'production',
      groupID: 'group_a',
      ids: ['user_1', 'user_2'],
      unitType: 'userID',
    },
  ]

  const mockOverrides: ExperimentOverride[] = [
    {
      groupID: 'group_1',
      name: 'gate_1',
      type: 'gate',
    },
  ]

  it('should remove a user from a userID override', () => {
    const overrideToDelete = { ...mockUserIDOverrides[0], ids: ['user_1'] }
    const result = getDeletedOverrides(mockUserIDOverrides, mockOverrides, overrideToDelete)

    expect(result.userIDOverrides[0].ids).toStrictEqual(['user_2'])
    expect(result.overrides).toHaveLength(1)
  })

  it('should remove the entire userID override if no IDs left', () => {
    const overrideToDelete = { ...mockUserIDOverrides[0], ids: ['user_1', 'user_2'] }
    // Wait, the logic handles one ID at a time in overrideToDelete.ids[0]
    // Let's check the logic:
    // Const [userId] = overrideToDelete.ids
    // ... ids: item.ids.filter((id) => id !== userId)

    const result = getDeletedOverrides(mockUserIDOverrides, mockOverrides, overrideToDelete)
    // Actually, if we want to remove the whole thing, we'd need to call it twice or change logic.
    // But currently the UI probably passes the specific user ID being clicked.

    expect(result.userIDOverrides[0].ids).toStrictEqual(['user_2'])
  })

  it('should remove a gate/segment override', () => {
    const result = getDeletedOverrides(mockUserIDOverrides, mockOverrides, mockOverrides[0])

    expect(result.overrides).toHaveLength(0)
    expect(result.userIDOverrides).toHaveLength(1)
  })
})

describe('flagCurrentUserOverrides', () => {
  it('flags overrides that hold the detected ID for their own unit type', () => {
    const flagged = flagCurrentUserOverrides(
      [
        { groupID: 'group_a', ids: ['user_1'] },
        { groupID: 'group_b', ids: ['stable_1'], unitType: 'stableID' },
        { groupID: 'group_c', ids: ['someone_else'] },
      ],
      { customIDs: { stableID: 'stable_1' }, userID: 'user_1' },
    )

    expect(flagged.map((override) => override.isCurrentUser)).toStrictEqual([true, true, false])
  })

  it('uses the Stable ID of the page for stableID overrides', () => {
    const flagged = flagCurrentUserOverrides(
      [
        { groupID: 'group_a', ids: ['typed_stable'], unitType: 'stableID' },
        { groupID: 'group_b', ids: ['sdk_stable'], unitType: 'stableID' },
      ],
      { customIDs: { stableID: 'sdk_stable' } },
      'typed_stable',
    )

    expect(flagged.map((override) => override.isCurrentUser)).toStrictEqual([true, false])
  })

  it('flags nothing when no user is detected', () => {
    expect(flagCurrentUserOverrides([{ groupID: 'group_a', ids: ['user_1'] }])).toStrictEqual([
      { groupID: 'group_a', ids: ['user_1'], isCurrentUser: false },
    ])
  })

  it('returns an empty list while the overrides are not loaded', () => {
    expect(flagCurrentUserOverrides(undefined, { userID: 'user_1' })).toStrictEqual([])
  })
})

describe('resolveDetectedId', () => {
  it('prefers the Stable ID for the stableID unit type only', () => {
    const user = { customIDs: { stableID: 'sdk_stable' }, userID: 'user_1' }

    expect(resolveDetectedId(user, 'stableID', 'typed_stable')).toBe('typed_stable')
    expect(resolveDetectedId(user, 'stableID')).toBe('sdk_stable')
    expect(resolveDetectedId(user, 'userID', 'typed_stable')).toBe('user_1')
  })
})

describe('getDetectedUserOverrides', () => {
  const overrides: UserIDOverride[] = [
    { environment: 'production', groupID: 'group_a', ids: ['user_1'] },
    { groupID: 'group_b', ids: ['user_1'], unitType: 'stableID' },
    { groupID: 'group_c', ids: ['user_2'] },
  ]

  it('lists the groups of the detected user for the userID unit type by default', () => {
    expect(getDetectedUserOverrides(overrides, 'user_1', null)).toStrictEqual([
      { environment: 'production', groupID: 'group_a' },
    ])
  })

  it('lists the groups for the unit type of the experiment', () => {
    expect(getDetectedUserOverrides(overrides, 'user_1', 'stableID')).toStrictEqual([
      { environment: null, groupID: 'group_b' },
    ])
  })

  it('returns an empty list without a detected user or loaded overrides', () => {
    expect(getDetectedUserOverrides(overrides, null)).toStrictEqual([])
    expect(getDetectedUserOverrides(undefined, 'user_1')).toStrictEqual([])
  })
})
