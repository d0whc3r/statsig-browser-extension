import type { Group, HealthCheck, Metric } from './common'

export interface Experiment {
  allocation: number
  createdTime: number
  creatorName: string
  description: string
  endTime: number
  groups: Group[]
  healthChecks: HealthCheck[]
  hypothesis: string
  id: string
  lastModifiedTime: number
  name: string
  startTime: number
  status: string
  tags: string[]
  targetingGateID?: string
  primaryMetrics?: Metric[]
  secondaryMetrics?: Metric[]
  defaultConfidenceInterval?: string
  bonferroniCorrection?: boolean
  duration?: number
  decisionReason?: string
  owner?: {
    ownerType: string
    ownerName: string
  }
  isStale?: boolean
  idType?: string
  /** The layer of the experiment, or null when it is in no layer. ID overrides of an experiment in a layer are set on the layer. */
  layerID?: string | null
}

export interface ExperimentOverride {
  type: 'gate' | 'segment'
  name: string
  groupID: string
}

export interface UserIDOverride {
  ids: string[]
  groupID: string
  environment?: string | null
  unitType?: string | null
}

export type AnyOverride = UserIDOverride | ExperimentOverride

export interface ExperimentOverridesResponse {
  overrides: ExperimentOverride[]
  userIDOverrides: UserIDOverride[]
}

/** One ID override of a layer. It names the experiment and the group, and uses `idType` for the unit type. */
interface LayerIDOverride {
  groupName: string
  ids: string[]
  idType?: string | null
  environment?: string | null
  experimentName?: string | null
}

export interface LayerOverridesResponse {
  /** The extension does not read these. Writes send `[]`, which keeps them. */
  conditionalOverrides: unknown[]
  idOverrides: LayerIDOverride[]
}
