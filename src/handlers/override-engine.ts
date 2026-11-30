import type {
  AnyOverride,
  Experiment,
  ExperimentOverride,
  ExperimentOverridesResponse,
  UserIDOverride,
} from '@/src/types/statsig'

import { fetchData } from '@/src/lib/api'

import type { IdOverrideTarget } from './experiment-overrides'

import {
  addIdToExperimentGroup,
  deleteExperimentOverrides,
  experimentGroupsHoldingId,
  removeIdFromExperimentGroup,
  updateExperimentOverrides,
} from './experiment-overrides'
import { addIdToLayerGroup, layerGroupsHoldingId, removeIdFromLayerGroup } from './layer-overrides'

export type OverrideExperiment = Pick<Experiment, 'id' | 'layerID'>

const NOT_CONFIRMED_MESSAGE = 'Statsig did not confirm the override. Try again.'
const HTTP_NOT_FOUND = 404

/** The single-ID calls of one place: the experiment, or the layer of the experiment. */
interface IdOverrideApi<Response> {
  add: (target: IdOverrideTarget) => Promise<Response>
  remove: (target: IdOverrideTarget) => Promise<Response>
  groupsHolding: (response: Response, target: IdOverrideTarget) => string[]
}

const experimentApi: IdOverrideApi<ExperimentOverridesResponse> = {
  add: addIdToExperimentGroup,
  groupsHolding: experimentGroupsHoldingId,
  remove: removeIdFromExperimentGroup,
}

const layerApi = (layerId: string) => ({
  add: (target: IdOverrideTarget) => addIdToLayerGroup({ ...target, layerId }),
  groupsHolding: layerGroupsHoldingId,
  remove: (target: IdOverrideTarget) => removeIdFromLayerGroup({ ...target, layerId }),
})

/** The end of the queue. It never rejects, so one failed write does not block the next. */
let queueTail: Promise<unknown> = Promise.resolve()

const ignore = (): void => {}

/** Runs `write` after every earlier write has settled. The caller gets the result or the error of its own write. */
const enqueue = <Result>(write: () => Promise<Result>): Promise<Result> => {
  const result = queueTail.then(write)
  queueTail = result.then(ignore, ignore)
  return result
}

/**
 * Puts one ID into the target group. The PATCH adds only this ID. When the response does not show it in the target
 * group, it throws before any DELETE, so the ID never ends in no group. Then it removes the ID from each other group
 * of the same experiment, unit type, and environment with the single-ID DELETE, one at a time.
 */
const forceId = async <Response>(idApi: IdOverrideApi<Response>, target: IdOverrideTarget): Promise<void> => {
  const patched = await idApi.add(target)
  const groups = idApi.groupsHolding(patched, target)
  if (!groups.includes(target.groupName)) {
    throw new Error(NOT_CONFIRMED_MESSAGE)
  }

  let current = patched
  for (const otherGroup of groups.filter((group) => group !== target.groupName)) {
    // oxlint-disable-next-line no-await-in-loop -- each DELETE must finish before the next one.
    current = await idApi.remove({ ...target, groupName: otherGroup })
  }

  const finalGroups = idApi.groupsHolding(current, target)
  if (finalGroups.length !== 1 || finalGroups[0] !== target.groupName) {
    throw new Error(NOT_CONFIRMED_MESSAGE)
  }
}

/** The handlers keep the wretch error as `cause`. */
const causeStatus = (error: unknown): unknown =>
  error instanceof Error && typeof error.cause === 'object' && error.cause !== null
    ? (error.cause as { status?: unknown }).status
    : undefined

/** Removes one ID from one group. A 404 means the experiment or the layer is gone, so the ID counts as removed. */
const clearId = async <Response>(idApi: IdOverrideApi<Response>, target: IdOverrideTarget): Promise<void> => {
  try {
    await idApi.remove(target)
  } catch (error) {
    if (causeStatus(error) !== HTTP_NOT_FOUND) {
      throw error
    }
  }
}

const runForEachId = async (
  experiment: OverrideExperiment,
  override: UserIDOverride,
  run: <Response>(idApi: IdOverrideApi<Response>, target: IdOverrideTarget) => Promise<void>,
): Promise<void> => {
  const { layerID } = experiment
  for (const id of override.ids) {
    const target: IdOverrideTarget = {
      environment: override.environment ?? null,
      experimentId: experiment.id,
      groupName: override.groupID,
      id,
      unitType: override.unitType ?? 'userID',
    }
    // oxlint-disable-next-line no-await-in-loop -- one ID at a time, in order.
    await (typeof layerID === 'string' && layerID !== '' ? run(layerApi(layerID), target) : run(experimentApi, target))
  }
}

/**
 * Statsig has no single-item call for gate and segment overrides, so this keeps the full-set POST. It reads the
 * current set just before the write, inside the queue, to keep the window for a lost change short.
 */
const addGroupOverride = async (experimentId: string, override: ExperimentOverride): Promise<void> => {
  const current = await fetchData<Partial<ExperimentOverridesResponse>>(
    `/experiments/${encodeURIComponent(experimentId)}/overrides`,
  )
  // A gate or segment override replaces the one with the same name and type, whatever its group.
  const overrides = (current.overrides ?? []).filter(
    (existing) => existing.name !== override.name || existing.type !== override.type,
  )
  await updateExperimentOverrides({
    experimentId,
    overrides: { overrides: [...overrides, override], userIDOverrides: current.userIDOverrides ?? [] },
  })
}

/**
 * Adds an override. An ID override is written for each ID on its own, at the layer level when the experiment is in a
 * layer. Writes run one at a time, in call order, together with {@link deleteExperimentOverride}.
 */
export const saveExperimentOverride = (experiment: OverrideExperiment, override: AnyOverride): Promise<void> =>
  enqueue(() =>
    'ids' in override ? runForEachId(experiment, override, forceId) : addGroupOverride(experiment.id, override),
  )

/**
 * Removes an override. An ID override sends the single-ID DELETE for each ID of the row, and nothing else.
 * Writes run one at a time, in call order, together with {@link saveExperimentOverride}.
 */
export const deleteExperimentOverride = (experiment: OverrideExperiment, override: AnyOverride): Promise<void> =>
  enqueue(async () => {
    if ('ids' in override) {
      await runForEachId(experiment, override, clearId)
      return
    }
    await deleteExperimentOverrides({
      experimentId: experiment.id,
      overrides: {
        overrides: [{ groupID: override.groupID, name: override.name, type: override.type }],
        userIDOverrides: [],
      },
    })
  })
