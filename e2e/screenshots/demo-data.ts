import type {
  AuditLog,
  DynamicConfig,
  FeatureGate,
  FeatureGateRule,
  GateOverride,
  StatsigUser,
} from '@/src/types/statsig'

import { makeExperiment, makeFeatureGate, paginated, single } from '@/src/tests/fixtures/statsig'

import type { MockRoute } from '../mocks'

/** Clock of every capture, so relative dates ("2 days ago") and the cleanup audit never drift. */
export const DEMO_NOW = Date.UTC(2026, 10, 27, 16, 0)

const DAY = 86_400_000
const daysAgo = (days: number) => DEMO_NOW - days * DAY

export const DEMO_SITE = 'https://shop.example.com/'
export const DEMO_SDK_KEY = 'client-demo-web-key'

export const demoUser: StatsigUser = {
  country: 'ES',
  custom: { accountAge: 412, betaTester: true, plan: 'pro' },
  customIDs: { companyID: 'company_acme' },
  email: 'user@example.com',
  locale: 'en-US',
  name: 'Alex Rivera',
  stableID: '9c1e7d2a-4b6f-4f0e-8a3d-1f2b3c4d5e6f',
  statsigEnvironment: { tier: 'production' },
  userID: 'user_48213',
}

export const demoProjects = [
  {
    apiKey: 'console-demo-web',
    clientKeys: [DEMO_SDK_KEY],
    gateHashes: [],
    id: 'demo-web',
    label: 'Acme Web',
    origins: ['https://shop.example.com'],
  },
  {
    apiKey: 'console-demo-mobile',
    clientKeys: ['client-demo-mobile-key'],
    gateHashes: [],
    id: 'demo-mobile',
    label: 'Acme Mobile',
    origins: [],
  },
]

type Condition = FeatureGateRule['conditions'][number]

const rule = (
  id: string,
  name: string,
  { conditions, environments = [], pass }: { conditions: Condition[]; environments?: string[]; pass: number },
): FeatureGateRule => ({ baseID: id, conditions, environments, id, name, passPercentage: pass })

const everyone: Condition = { type: 'public' }

const person = (name: string) => ({
  email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
  id: `user-${name.toLowerCase().replace(' ', '-')}`,
  name,
})

const maya = person('Maya Chen')
const liam = person('Liam Patel')
const sofia = person('Sofia Garcia')
const noah = person('Noah Kim')
const emma = person('Emma Laurent')

const gate = (
  overrides: Partial<FeatureGate> & { name: string },
  owner = maya,
  { created = 60, modified = 2 }: { created?: number; modified?: number } = {},
): FeatureGate =>
  makeFeatureGate({
    checksPerHour: 1840,
    createdTime: daysAgo(created),
    creatorEmail: owner.email,
    creatorID: owner.id,
    creatorName: owner.name,
    id: `gate_${overrides.name}`,
    lastModifiedTime: daysAgo(modified),
    lastModifierEmail: owner.email,
    lastModifierID: owner.id,
    lastModifierName: owner.name,
    owner: { ownerEmail: owner.email, ownerID: owner.id, ownerName: owner.name, ownerType: 'USER' },
    team: 'Growth',
    ...overrides,
  })

const internalEmployees: Condition = {
  operator: 'str_contains_any',
  targetValue: ['@example.com'],
  type: 'email',
}

const betaCountries: Condition = { operator: 'any', targetValue: ['US', 'CA', 'ES', 'GB'], type: 'country' }

const demoGates: FeatureGate[] = [
  gate({
    description: 'Rolls out the one-page checkout with saved payment methods and address autocomplete.',
    name: 'new_checkout_flow',
    rules: [
      rule('r1', 'Internal employees', { conditions: [internalEmployees], pass: 100 }),
      rule('r2', 'Pro plan in beta countries', {
        conditions: [
          betaCountries,
          { field: 'plan', operator: 'any', targetValue: ['pro', 'enterprise'], type: 'custom_field' },
        ],
        pass: 50,
      }),
      rule('r3', 'Gradual rollout', { conditions: [everyone], environments: ['production'], pass: 20 }),
    ],
    tags: ['checkout', 'web'],
  }),
  gate(
    {
      description: 'Dark theme for the storefront and account pages.',
      name: 'dark_mode_rollout',
      rules: [rule('r1', 'Everyone', { conditions: [everyone], pass: 100 })],
      status: 'Launched',
      tags: ['ui', 'web'],
    },
    liam,
    { created: 120, modified: 3 },
  ),
  gate(
    {
      description: 'Semantic product search powered by embeddings.',
      name: 'ai_search_beta',
      rules: [
        rule('r1', 'Beta testers', {
          conditions: [{ field: 'betaTester', operator: 'eq', targetValue: true, type: 'custom_field' }],
          pass: 100,
        }),
        rule('r2', 'Staging QA', { conditions: [everyone], environments: ['staging'], pass: 100 }),
      ],
      tags: ['search', 'beta'],
    },
    sofia,
    { created: 21, modified: 1 },
  ),
  gate(
    {
      description: 'Shows the cheaper shipping option first at checkout.',
      name: 'checkout_shipping_sort',
      rules: [
        rule('r1', 'US and Canada', {
          conditions: [{ operator: 'any', targetValue: ['US', 'CA'], type: 'country' }],
          pass: 50,
        }),
      ],
      tags: ['checkout'],
    },
    noah,
    { created: 40, modified: 4 },
  ),
  gate(
    {
      description: 'Push notification opt-in prompt after the first purchase.',
      name: 'push_notifications_prompt',
      rules: [
        rule('r1', 'iOS and Android', {
          conditions: [{ operator: 'any', targetValue: ['iOS', 'Android'], type: 'os_name' }],
          pass: 30,
        }),
      ],
      tags: ['mobile', 'growth'],
    },
    emma,
    { created: 30, modified: 2 },
  ),
  gate(
    {
      description: 'Recommendations carousel on the product page.',
      name: 'product_recommendations_v2',
      rules: [
        rule('r1', 'Logged-in users', { conditions: [{ operator: 'is_not_null', type: 'user_id' }], pass: 100 }),
        rule('r2', 'Logged-in users (copy)', { conditions: [{ operator: 'is_not_null', type: 'user_id' }], pass: 100 }),
      ],
      tags: ['recommendations', 'web'],
    },
    sofia,
    { created: 90, modified: 5 },
  ),
  gate(
    {
      description: 'Old promo banner for the summer sale.',
      isEnabled: false,
      name: 'summer_sale_banner',
      rules: [rule('r1', 'Everyone', { conditions: [everyone], pass: 100 })],
      status: 'Disabled',
      tags: ['marketing'],
      type: 'TEMPORARY',
    },
    liam,
    { created: 160, modified: 95 },
  ),
  gate(
    {
      checksPerHour: 0,
      description: 'Legacy cart drawer kept as a kill switch.',
      name: 'legacy_cart_drawer',
      rules: [rule('r1', 'Everyone', { conditions: [everyone], pass: 100 })],
      tags: ['checkout', 'kill-switch'],
    },
    noah,
    { created: 400, modified: 210 },
  ),
  gate(
    {
      description: 'Express pay buttons in the mini cart.',
      name: 'express_pay_buttons',
      rules: [
        rule('r1', 'Staging only', { conditions: [everyone], environments: ['staging', 'development'], pass: 100 }),
      ],
      tags: ['checkout', 'payments'],
      type: 'TEMPORARY',
    },
    maya,
    { created: 45, modified: 6 },
  ),
  gate(
    {
      description: 'Loyalty points widget in the header.',
      name: 'loyalty_points_widget',
      rules: [rule('r1', 'Internal employees', { conditions: [internalEmployees], pass: 100 })],
      tags: ['loyalty'],
    },
    emma,
    { created: 15, modified: 1 },
  ),
  gate(
    {
      description: 'Copy of loyalty_points_widget for the mobile app.',
      name: 'loyalty_points_mobile',
      rules: [rule('r1', 'Internal employees', { conditions: [internalEmployees], pass: 100 })],
      tags: ['loyalty', 'mobile'],
    },
    emma,
    { created: 14, modified: 1 },
  ),
  gate(
    {
      description: 'Address validation through the new geocoding provider.',
      name: 'address_validation_v3',
      rules: [rule('r1', 'Production rollout', { conditions: [everyone], environments: ['production'], pass: 75 })],
      tags: ['checkout', 'infra'],
    },
    liam,
    { created: 25, modified: 2 },
  ),
]

const [featuredGate] = demoGates

const demoGateOverrides: GateOverride = {
  environmentOverrides: [
    { environment: 'staging', failingIDs: [], passingIDs: ['qa_bot_01', 'qa_bot_02'], unitID: 'userID' },
    { environment: null, failingIDs: [], passingIDs: ['company_acme'], unitID: 'companyID' },
  ],
  failingUserIDs: ['user_10077'],
  passingUserIDs: ['user_20391', 'user_31544'],
}

const experiment = (overrides: Parameters<typeof makeExperiment>[0]) =>
  makeExperiment({ createdTime: daysAgo(20), lastModifiedTime: daysAgo(2), startTime: daysAgo(12), ...overrides })

const demoExperiments = [
  experiment({
    allocation: 100,
    creatorName: maya.name,
    description: 'Compares the current three-step checkout with the new one-page checkout.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: { layout: 'three_step' }, size: 50 },
      { id: 'one_page', name: 'One page', parameterValues: { layout: 'one_page', savedCards: true }, size: 50 },
    ],
    hypothesis: 'A one-page checkout raises conversion by at least 3%.',
    id: 'exp_checkout_one_page',
    name: 'checkout_one_page_test',
    owner: { ownerName: maya.name, ownerType: 'USER' },
    tags: ['checkout'],
  }),
  experiment({
    allocation: 50,
    creatorName: sofia.name,
    description: 'Ranks search results with the new embedding model.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: { ranker: 'bm25' }, size: 34 },
      { id: 'hybrid', name: 'Hybrid', parameterValues: { ranker: 'hybrid' }, size: 33 },
      { id: 'semantic', name: 'Semantic', parameterValues: { ranker: 'semantic' }, size: 33 },
    ],
    hypothesis: 'Semantic ranking lifts search-to-cart rate.',
    id: 'exp_search_ranking',
    name: 'search_ranking_model',
    startTime: daysAgo(6),
    tags: ['search', 'beta'],
  }),
  experiment({
    allocation: 100,
    creatorName: liam.name,
    description: 'Free shipping threshold at 35 versus 50.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: { threshold: 50 }, size: 50 },
      { id: 'low', name: 'Lower threshold', parameterValues: { threshold: 35 }, size: 50 },
    ],
    hypothesis: 'A lower free shipping threshold increases average order value.',
    id: 'exp_free_shipping',
    name: 'free_shipping_threshold',
    status: 'decision_made',
    tags: ['pricing'],
  }),
  experiment({
    allocation: 20,
    creatorName: emma.name,
    description: 'Onboarding checklist for new accounts.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: {}, size: 50 },
      { id: 'checklist', name: 'Checklist', parameterValues: { steps: 4 }, size: 50 },
    ],
    hypothesis: 'A checklist improves day-7 retention.',
    id: 'exp_onboarding',
    name: 'onboarding_checklist',
    status: 'setup',
    tags: ['growth', 'mobile'],
  }),
  experiment({
    allocation: 100,
    creatorName: noah.name,
    description: 'Product page image gallery layout.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: { gallery: 'carousel' }, size: 50 },
      { id: 'grid', name: 'Grid', parameterValues: { gallery: 'grid' }, size: 50 },
    ],
    hypothesis: 'A grid gallery increases add-to-cart clicks.',
    id: 'exp_pdp_gallery',
    name: 'pdp_gallery_layout',
    tags: ['web'],
  }),
  experiment({
    allocation: 100,
    creatorName: sofia.name,
    description: 'Discount banner copy test.',
    groups: [
      { id: 'control', name: 'Control', parameterValues: { copy: 'Save 10%' }, size: 50 },
      { id: 'urgent', name: 'Urgent', parameterValues: { copy: 'Ends tonight' }, size: 50 },
    ],
    hypothesis: 'Urgent copy lifts banner click-through.',
    id: 'exp_banner_copy',
    name: 'promo_banner_copy',
    status: 'abandoned',
    tags: ['marketing'],
  }),
]

const [featuredExperiment] = demoExperiments

const demoExperimentOverrides = {
  overrides: [{ groupID: 'one_page', name: 'new_checkout_flow', type: 'gate' }],
  userIDOverrides: [
    { environment: 'Production', groupID: 'one_page', ids: ['user_48213', 'user_20391'], unitType: 'userID' },
    { environment: 'Staging', groupID: 'control', ids: ['qa_bot_01'], unitType: 'userID' },
  ],
}

const config = (overrides: Partial<DynamicConfig> & { name: string }, owner = maya): DynamicConfig => ({
  createdTime: daysAgo(80),
  creatorName: owner.name,
  defaultValue: {},
  description: '',
  id: `config_${overrides.name}`,
  isEnabled: true,
  lastModifiedTime: daysAgo(3),
  lastModifierName: owner.name,
  tags: [],
  ...overrides,
})

const demoConfigs: DynamicConfig[] = [
  config({
    defaultValue: {
      maxItems: 50,
      paymentMethods: ['card', 'paypal', 'apple_pay'],
      showGiftOptions: true,
      upsell: { enabled: true, maxProducts: 3, placement: 'below_summary' },
    },
    description: 'Checkout limits, payment methods and upsell placement.',
    name: 'checkout_settings',
    tags: ['checkout', 'web'],
  }),
  config(
    {
      defaultValue: { cta: 'Shop the sale', headline: 'Winter sale: up to 40% off', theme: 'dark' },
      description: 'Homepage hero copy.',
      name: 'homepage_hero_copy',
      tags: ['marketing'],
    },
    liam,
  ),
  config(
    {
      defaultValue: { boostNewArrivals: 1.2, model: 'hybrid-v2', resultsPerPage: 24 },
      description: 'Search ranking weights.',
      name: 'search_ranking_weights',
      tags: ['search', 'beta'],
    },
    sofia,
  ),
  config(
    {
      defaultValue: { currency: 'USD', freeShippingThreshold: 50 },
      description: 'Shipping rules per market.',
      name: 'shipping_rules',
      tags: ['pricing'],
    },
    noah,
  ),
  config(
    {
      defaultValue: { minVersion: '5.4.0', recommendedVersion: '5.6.2' },
      description: 'Forces an update prompt on old app versions.',
      name: 'mobile_min_version',
      tags: ['mobile'],
    },
    emma,
  ),
  config(
    {
      defaultValue: { maxRequestsPerMinute: 120 },
      description: 'Public API rate limit.',
      isEnabled: false,
      name: 'api_rate_limits',
      tags: ['infra'],
    },
    liam,
  ),
]

const [featuredConfig] = demoConfigs

type Person = typeof maya
type LogRow = [when: string, actionType: string, name: string, changeLog: string, who: Person, tag: string]

const logRows: LogRow[] = [
  ['2026-11-27 15:42:10', 'Updated rules', 'new_checkout_flow', 'Raised gradual rollout to 20%', maya, 'checkout'],
  ['2026-11-27 14:05:33', 'Added override', 'new_checkout_flow', 'Passing override for user_31544', maya, 'checkout'],
  ['2026-11-27 11:18:02', 'Started', 'search_ranking_model', 'Experiment started at 50% allocation', sofia, 'search'],
  ['2026-11-27 09:47:55', 'Updated', 'checkout_settings', 'Added apple_pay to payment methods', noah, 'checkout'],
  ['2026-11-26 17:30:12', 'Created', 'loyalty_points_mobile', 'Created feature gate', emma, 'loyalty'],
  ['2026-11-26 16:02:41', 'Toggled', 'summer_sale_banner', 'Disabled the gate', liam, 'marketing'],
  ['2026-11-26 12:20:09', 'Edited condition', 'ai_search_beta', 'Added betaTester custom field', sofia, 'search'],
  ['2026-11-25 18:44:37', 'Updated', 'homepage_hero_copy', 'New winter sale headline', liam, 'marketing'],
  ['2026-11-25 10:11:50', 'Decision made', 'free_shipping_threshold', 'Shipped Lower threshold', liam, 'pricing'],
  ['2026-11-24 15:39:28', 'Created', 'address_validation_v3', 'Created feature gate', liam, 'infra'],
  ['2026-11-24 09:03:16', 'Environment updated', 'express_pay_buttons', 'Enabled in staging', maya, 'payments'],
  ['2026-11-23 16:27:45', 'Archived', 'promo_banner_copy', 'Abandoned after low traffic', sofia, 'marketing'],
  ['2026-11-22 13:58:21', 'Added override', 'dark_mode_rollout', 'Failing override for user_10077', liam, 'ui'],
  ['2026-11-21 11:35:04', 'Updated', 'mobile_min_version', 'Raised minimum version to 5.4.0', emma, 'mobile'],
  ['2026-11-20 08:49:59', 'Deleted', 'old_header_nav', 'Removed unused gate', noah, 'web'],
]

const demoAuditLogs: AuditLog[] = logRows.map(([when, actionType, name, changeLog, who, tag], index) => {
  const [date, time] = when.split(' ')
  return {
    actionType,
    changeLog,
    date,
    id: `log_${index + 1}`,
    modifierEmail: who.email,
    name,
    tags: [tag],
    targetAppIDs: [],
    time,
    updatedBy: who.name,
    updatedByUserID: who.id,
  }
})

/** Every Console API call the popup makes while browsing the demo project. */
export const demoRoutes = (): MockRoute[] => [
  { data: paginated(demoGates), urlPattern: String.raw`/gates(\?|$)` },
  { data: paginated(demoExperiments), urlPattern: String.raw`/experiments(\?|$)` },
  { data: paginated(demoConfigs), urlPattern: String.raw`/dynamic_configs(\?|$)` },
  { data: paginated(demoAuditLogs), urlPattern: String.raw`/audit_logs(\?|$)` },
  { data: { data: ['userID', 'stableID', 'companyID'], message: 'ok' }, urlPattern: String.raw`/unit_id_types(\?|$)` },
  { data: { data: [] }, urlPattern: String.raw`/keys(\?|$)` },
  ...demoGates.flatMap((item): MockRoute[] => [
    { data: single([{ rules: item.rules }]), urlPattern: String.raw`/gates/${item.id}/rules(\?|$)` },
    {
      data: single(
        item.id === featuredGate.id ? demoGateOverrides : { ...demoGateOverrides, environmentOverrides: [] },
      ),
      urlPattern: String.raw`/gates/${item.id}/overrides(\?|$)`,
    },
    { data: single(item), urlPattern: String.raw`/gates/${item.id}(\?|$)` },
  ]),
  ...demoExperiments.flatMap((item): MockRoute[] => [
    {
      data: single(
        item.id === featuredExperiment.id ? demoExperimentOverrides : { overrides: [], userIDOverrides: [] },
      ),
      urlPattern: String.raw`/experiments/${item.id}/overrides(\?|$)`,
    },
    { data: single(item), urlPattern: String.raw`/experiments/${item.id}(\?|$)` },
  ]),
  ...demoConfigs.flatMap((item): MockRoute[] => [
    {
      data: single([
        {
          rules:
            item.id === featuredConfig.id
              ? [
                  {
                    conditions: [{ type: 'public' }],
                    environments: ['production'],
                    groupName: 'Pro customers',
                    id: 'cr1',
                    name: 'Pro customers',
                    passPercentage: 100,
                    returnValue: { maxItems: 100, showGiftOptions: true },
                  },
                ]
              : [],
        },
      ]),
      urlPattern: String.raw`/dynamic_configs/${item.id}/rules(\?|$)`,
    },
    { data: single(item), urlPattern: String.raw`/dynamic_configs/${item.id}(\?|$)` },
  ]),
]
