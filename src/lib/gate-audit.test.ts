import { describe, expect, it } from 'vitest'

import type { FeatureGate, FeatureGateRule } from '@/src/types/statsig'

import { makeFeatureGate } from '@/src/tests/fixtures/statsig'

import type { GateIssueKey } from './gate-audit'

import { auditGates, countIssues, LARGE_TARGET_SIZE } from './gate-audit'

const DAY_MS = 86_400_000

const daysAgo = (days: number) => Date.now() - days * DAY_MS

const makeRule = (overrides: Partial<FeatureGateRule> = {}): FeatureGateRule => ({
  baseID: 'base-1',
  conditions: [{ type: 'public' }],
  environments: ['production'],
  id: 'rule-1',
  name: 'Everyone',
  passPercentage: 50,
  ...overrides,
})

/** A gate that trips no check, so each test only turns on the signal it is about. */
const healthyGate = (overrides: Partial<FeatureGate> = {}): FeatureGate =>
  makeFeatureGate({
    checksPerHour: 100,
    createdTime: daysAgo(1),
    description: 'A healthy gate',
    lastModifiedTime: daysAgo(1),
    rules: [makeRule()],
    tags: ['core'],
    ...overrides,
  })

const userIds = (count: number) => Array.from({ length: count }, (_value, index) => `user-${index}`)

const twoRules = (first: Partial<FeatureGateRule>, second: Partial<FeatureGateRule>) =>
  healthyGate({ rules: [makeRule(first), makeRule({ id: 'rule-2', name: 'Second', ...second })] })

const issuesOf = (gates: FeatureGate[], thresholdDays = 7, gateId = 'gate-1'): GateIssueKey[] =>
  auditGates(gates, thresholdDays)
    .find((finding) => finding.gate.id === gateId)
    ?.issues.map((issue) => issue.key) ?? []

describe('auditGates', () => {
  it('reports nothing for a healthy gate', () => {
    expect(auditGates([healthyGate()], 7)).toStrictEqual([])
  })

  it('flags a gate that passes everyone at 100% in every environment', () => {
    const gate = healthyGate({ rules: [makeRule({ environments: [], passPercentage: 100 })] })

    expect(issuesOf([gate])).toContain('always_on')
  })

  it('does not flag always_on when the 100% rule misses an environment used elsewhere', () => {
    const gate = healthyGate({ rules: [makeRule({ environments: ['production'], passPercentage: 100 })] })
    const other = healthyGate({ id: 'gate-2', rules: [makeRule({ environments: ['development'] })] })

    expect(issuesOf([gate, other])).not.toContain('always_on')
  })

  it('does not flag always_on when the rule has real conditions', () => {
    const rule = makeRule({ conditions: [{ type: 'email' }], environments: [], passPercentage: 100 })

    expect(issuesOf([healthyGate({ rules: [rule] })])).not.toContain('always_on')
  })

  it('does not flag always_on when an earlier rule rejects matching users', () => {
    const gate = healthyGate({
      rules: [
        makeRule({ conditions: [{ operator: 'any', targetValue: ['excluded'], type: 'user_id' }], passPercentage: 0 }),
        makeRule({ environments: [], id: 'fallback', passPercentage: 100 }),
      ],
    })

    expect(issuesOf([gate])).not.toContain('always_on')
  })

  it('does not infer every project environment from the loaded rules', () => {
    const gate = healthyGate({ rules: [makeRule({ passPercentage: 100 })] })

    expect(issuesOf([gate])).not.toContain('always_on')
  })

  it('does not flag always_on when a holdout can reject users', () => {
    const gate = healthyGate({ holdoutIDs: ['holdout'], rules: [makeRule({ environments: [], passPercentage: 100 })] })

    expect(issuesOf([gate])).not.toContain('always_on')
  })

  it('flags disabled gates, ruleless gates and all-zero gates as always_off', () => {
    const disabled = healthyGate({ isEnabled: false })
    const ruleless = healthyGate({ rules: [] })
    const allZero = healthyGate({ rules: [makeRule({ passPercentage: 0 })] })

    expect(issuesOf([disabled])).toContain('always_off')
    expect(issuesOf([ruleless])).toContain('always_off')
    expect(issuesOf([allZero])).toContain('always_off')
  })

  it('flags gates without traffic', () => {
    expect(issuesOf([healthyGate({ checksPerHour: 0 })])).toContain('no_traffic')
  })

  it('flags gates older than the threshold and respects the threshold', () => {
    const gate = healthyGate({ lastModifiedTime: daysAgo(10) })

    expect(issuesOf([gate], 7)).toContain('frozen')
    expect(issuesOf([gate], 30)).not.toContain('frozen')
  })

  it('does not infer an old modification from a missing timestamp', () => {
    expect(issuesOf([healthyGate({ lastModifiedTime: null })])).not.toContain('frozen')
  })

  it('flags temporary gates that outlived the threshold', () => {
    const createdTime = daysAgo(60)
    const gate = healthyGate({ createdTime, type: 'TEMPORARY' })
    const permanent = healthyGate({ createdTime })

    expect(issuesOf([gate], 30)).toContain('aging_temporary')
    expect(issuesOf([permanent], 30)).not.toContain('aging_temporary')
  })

  it('flags gates whose rules never target production', () => {
    const gate = healthyGate({ rules: [makeRule({ environments: ['development'] })] })
    const production = healthyGate({ id: 'gate-2' })

    expect(issuesOf([gate, production])).toContain('dev_only')
  })

  it('does not flag dev_only when the project has no production environment', () => {
    const gate = healthyGate({ rules: [makeRule({ environments: ['development'] })] })

    expect(issuesOf([gate])).not.toContain('dev_only')
  })

  it('flags two gates that share the exact same rules', () => {
    const rules = [makeRule({ passPercentage: 100 })]
    const gates = [healthyGate({ rules }), healthyGate({ id: 'gate-2', name: 'gate_2', rules })]
    const finding = auditGates(gates, 7).find((item) => item.gate.id === 'gate-1')

    expect(finding?.issues.find((issue) => issue.key === 'twin_gates')?.detail).toBe('Same rules as gate_2')
  })

  it('does not treat different rule orders as twin gates', () => {
    const rules = [
      makeRule({ environments: [], passPercentage: 0 }),
      makeRule({ environments: [], id: 'second', passPercentage: 100 }),
    ]
    const gates = [healthyGate({ rules }), healthyGate({ id: 'gate-2', rules: rules.toReversed() })]

    expect(issuesOf(gates)).not.toContain('twin_gates')
  })

  it('does not treat different enabled states or ID types as twin gates', () => {
    const rules = [makeRule({ passPercentage: 100 })]
    const gate = healthyGate({ rules })

    expect(issuesOf([gate, healthyGate({ id: 'gate-2', isEnabled: false, rules })])).not.toContain('twin_gates')
    expect(issuesOf([gate, healthyGate({ id: 'gate-2', idType: 'companyID', rules })])).not.toContain('twin_gates')
  })

  it('accepts scalar targetApps and matches its equivalent array representation', () => {
    const rules = [makeRule({ passPercentage: 100 })]
    const gates = [
      healthyGate({ rules, targetApps: 'app-1' }),
      healthyGate({ id: 'gate-2', rules, targetApps: ['app-1'] }),
    ]

    expect(issuesOf(gates)).toContain('twin_gates')
    expect(issuesOf([gates[0], healthyGate({ id: 'gate-2', rules, targetApps: ['app-2'] })])).not.toContain(
      'twin_gates',
    )
  })

  it('does not treat independent percentage rollouts as equivalent gates', () => {
    expect(issuesOf([healthyGate(), healthyGate({ id: 'gate-2' })])).not.toContain('twin_gates')
  })

  it('does not treat gates with holdouts as equivalent gates', () => {
    const rules = [makeRule({ passPercentage: 100 })]

    expect(
      issuesOf([healthyGate({ holdoutIDs: ['holdout'], rules }), healthyGate({ id: 'gate-2', rules })]),
    ).not.toContain('twin_gates')
  })

  it('flags repeated rules inside one gate', () => {
    const gate = healthyGate({ rules: [makeRule(), makeRule({ id: 'rule-2', name: 'Everyone again' })] })

    expect(issuesOf([gate])).toContain('duplicate_rules')
  })

  it('flags a rule that enumerates a long list of values', () => {
    const targetValue = userIds(LARGE_TARGET_SIZE)
    const gate = healthyGate({
      rules: [makeRule({ conditions: [{ operator: 'any', targetValue, type: 'user_id' }], name: 'Beta users' })],
    })

    expect(issuesOf([gate])).toContain('large_id_list')
  })

  it('does not flag a rule whose list stays under the threshold', () => {
    const targetValue = userIds(LARGE_TARGET_SIZE - 1)
    const gate = healthyGate({
      rules: [makeRule({ conditions: [{ operator: 'any', targetValue, type: 'user_id' }], name: 'Beta users' })],
    })

    expect(issuesOf([gate])).not.toContain('large_id_list')
  })

  it('flags gates with no owner and no team, and gates with no description or tags', () => {
    const orphan = healthyGate({ owner: undefined as never, team: null })
    const bare = healthyGate({ description: '   ', tags: [] })

    expect(issuesOf([orphan])).toContain('orphan')
    expect(issuesOf([bare])).toContain('no_metadata')
  })

  it('does not treat two ruleless gates as twins', () => {
    const gates = [healthyGate({ rules: [] }), healthyGate({ id: 'gate-2', rules: [] })]

    expect(issuesOf(gates)).not.toContain('twin_gates')
  })

  it('matches rules whose conditions appear in a different order', () => {
    const email = { operator: 'any', targetValue: ['a@example.com'], type: 'email' }
    const country = { operator: 'any', targetValue: ['ES'], type: 'country' }
    const forward = makeRule({ conditions: [email, country], passPercentage: 100 })
    const backward = makeRule({ conditions: [country, email], id: 'rule-2', name: 'Reordered', passPercentage: 100 })

    expect(issuesOf([healthyGate({ rules: [forward, backward] })])).toContain('duplicate_rules')
    expect(issuesOf([healthyGate({ rules: [forward] }), healthyGate({ id: 'gate-2', rules: [backward] })])).toContain(
      'twin_gates',
    )
  })

  it('does not flag dev_only when one rule applies to every environment', () => {
    const gate = healthyGate({
      rules: [makeRule({ environments: ['development'] }), makeRule({ environments: [], id: 'rule-2' })],
    })
    const production = healthyGate({ id: 'gate-2' })

    expect(issuesOf([gate, production])).not.toContain('dev_only')
  })

  it('does not flag orphan when the gate has only an owner email', () => {
    const gate = healthyGate({ owner: { ownerEmail: 'someone@example.com' } as never, team: null })

    expect(issuesOf([gate])).not.toContain('orphan')
  })

  it('does not flag frozen from a timestamp that is not a finite number', () => {
    expect(issuesOf([healthyGate({ lastModifiedTime: Number.NaN })])).not.toContain('frozen')
    expect(issuesOf([healthyGate({ lastModifiedTime: Number.NEGATIVE_INFINITY })])).not.toContain('frozen')
  })

  it('orders gates with the same number of issues by their most severe issue', () => {
    const unowned = healthyGate({ id: 'gate-a', name: 'a_gate', owner: undefined as never, team: null })
    const unused = healthyGate({ checksPerHour: 0, id: 'gate-b', name: 'b_gate' })

    expect(auditGates([unowned, unused], 7).map((finding) => finding.gate.id)).toStrictEqual(['gate-b', 'gate-a'])
  })

  it('sorts the gate with the most issues first', () => {
    const worst = healthyGate({ checksPerHour: 0, id: 'gate-worst', lastModifiedTime: daysAgo(90), tags: [] })
    const findings = auditGates([healthyGate({ checksPerHour: 0 }), worst], 7)

    expect(findings[0]?.gate.id).toBe('gate-worst')
  })
})

describe('auditGates edge cases', () => {
  it('does not flag always_on when a 100% rule mixes a public and a real condition', () => {
    const rule = makeRule({
      conditions: [{ type: 'public' }, { type: 'email' }],
      environments: [],
      passPercentage: 100,
    })

    expect(issuesOf([healthyGate({ rules: [rule] })])).not.toContain('always_on')
  })

  it.each([
    ['types', { type: 'email' }, { type: 'country' }],
    ['target values', { targetValue: ['a'] }, { targetValue: ['b'] }],
    ['operators', { operator: 'any' }, { operator: 'none' }],
    ['fields', { field: 'country' }, { field: 'city' }],
    ['custom ids', { customID: 'orgID' }, { customID: 'teamID' }],
  ])('does not flag rules whose conditions differ only in %s as duplicates', (_label, first, second) => {
    const gate = twoRules(
      { conditions: [{ type: 'user_id', ...first }] },
      { conditions: [{ type: 'user_id', ...second }] },
    )

    expect(issuesOf([gate])).not.toContain('duplicate_rules')
  })

  it('treats empty condition attributes like missing ones', () => {
    const gate = twoRules(
      { conditions: [{ type: 'public' }] },
      { conditions: [{ customID: '', field: '', operator: '', type: 'public' }] },
    )

    expect(issuesOf([gate])).toContain('duplicate_rules')
  })

  it('does not treat gates with a partial rollout among full rules as twins', () => {
    const rules = [makeRule({ passPercentage: 100 }), makeRule({ id: 'rule-2', passPercentage: 50 })]

    expect(issuesOf([healthyGate({ rules }), healthyGate({ id: 'gate-2', rules })])).not.toContain('twin_gates')
  })

  it('treats gates whose identical rules pass nobody as twins', () => {
    const rules = [makeRule({ passPercentage: 0 })]

    expect(issuesOf([healthyGate({ rules }), healthyGate({ id: 'gate-2', rules })])).toContain('twin_gates')
  })

  it('does not report a twin for a gate alone in its rule set', () => {
    const gate = healthyGate({ rules: [makeRule({ passPercentage: 100 })] })

    expect(issuesOf([gate])).not.toContain('twin_gates')
  })

  it('audits gates that the API returns without holdouts, tags or description', () => {
    const gate = healthyGate({
      description: undefined as never,
      holdoutIDs: undefined as never,
      rules: [makeRule({ environments: [], passPercentage: 100 })],
      tags: undefined as never,
    })

    expect(issuesOf([gate, healthyGate({ id: 'gate-2', rules: gate.rules })])).toStrictEqual([
      'always_on',
      'twin_gates',
      'no_metadata',
    ])
  })

  it('explains why an enabled gate without rules is always off', () => {
    const [finding] = auditGates([healthyGate({ rules: [] })], 7)

    expect(finding?.issues.find((issue) => issue.key === 'always_off')?.detail).toBe(
      'Enabled but has no rules, so it always evaluates to false',
    )
  })

  it('does not flag always_off when one rule still passes users', () => {
    expect(issuesOf([twoRules({ passPercentage: 0 }, { passPercentage: 100 })])).not.toContain('always_off')
  })

  it('flags gates exactly at the threshold age', () => {
    const gate = healthyGate({ createdTime: daysAgo(7), lastModifiedTime: daysAgo(7), type: 'TEMPORARY' })

    expect(issuesOf([gate], 7)).toStrictEqual(expect.arrayContaining(['frozen', 'aging_temporary']))
  })

  it('does not age gates without timestamps, even with a zero-day threshold', () => {
    const gate = healthyGate({ createdTime: null as never, lastModifiedTime: null, type: 'TEMPORARY' })

    expect(issuesOf([gate], 0)).toStrictEqual([])
  })

  it('does not flag a young temporary gate', () => {
    expect(issuesOf([healthyGate({ type: 'TEMPORARY' })], 30)).not.toContain('aging_temporary')
  })

  it('does not flag dev_only for a gate without rules', () => {
    expect(issuesOf([healthyGate({ rules: [] }), healthyGate({ id: 'gate-2' })])).not.toContain('dev_only')
  })

  it('does not flag dev_only when one of several targeted environments is production', () => {
    const gate = healthyGate({ rules: [makeRule({ environments: ['development', 'production'] })] })

    expect(issuesOf([gate])).not.toContain('dev_only')
  })

  it('does not flag no_metadata for a gate with a description and no tags', () => {
    expect(issuesOf([healthyGate({ tags: [] })])).not.toContain('no_metadata')
  })

  it('orders gates with equal issue counts by their single most severe issue', () => {
    // Severities: no_traffic 2 and no_metadata 10, against frozen 3 and orphan 9.
    const unused = healthyGate({ checksPerHour: 0, description: '', id: 'gate-a', name: 'z_gate', tags: [] })
    const stale = healthyGate({
      id: 'gate-b',
      lastModifiedTime: daysAgo(30),
      name: 'a_gate',
      owner: undefined as never,
      team: null,
    })

    expect(auditGates([stale, unused], 7).map((finding) => finding.gate.id)).toStrictEqual(['gate-a', 'gate-b'])
  })
})

describe('countIssues', () => {
  it('counts each issue across every finding', () => {
    const gate = healthyGate({ checksPerHour: 0, lastModifiedTime: daysAgo(90) })
    const counts = countIssues(auditGates([gate], 7))

    expect(counts.no_traffic).toBe(1)
    expect(counts.frozen).toBe(1)
    expect(counts.always_on).toBe(0)
  })
})
