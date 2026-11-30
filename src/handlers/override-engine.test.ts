import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ExperimentOverridesResponse, LayerOverridesResponse, UserIDOverride } from '@/src/types/statsig'

import { API_BASE_URL } from '@/src/lib/api-config'

import { deleteExperimentOverride, saveExperimentOverride } from './override-engine'

const { sendMessageMock } = vi.hoisted(() => ({ sendMessageMock: vi.fn() }))

vi.mock(import('wxt/browser'), async (importOriginal) => ({
  ...(await importOriginal()),
  browser: { runtime: { sendMessage: sendMessageMock } } as any,
}))

interface SentConfig {
  body?: string
  method: string
  url: string
}

const reply = (status: number, data: unknown) => ({
  response: { body: JSON.stringify(data), headers: { 'content-type': 'application/json' }, status, statusText: '' },
  success: true,
})

/** Answers each request in order with the next reply. */
const replyInOrder = (...replies: [number, unknown][]) => {
  for (const [status, data] of replies) {
    sendMessageMock.mockResolvedValueOnce(reply(status, { data }))
  }
}

const sent = () =>
  (sendMessageMock.mock.calls as [{ config: SentConfig }][]).map(([{ config }]) => ({
    body: config.body === undefined ? undefined : JSON.parse(config.body),
    method: config.method,
    url: config.url.replace(API_BASE_URL, ''),
  }))

const ME = 'me'
const OTHER = 'someone-else'
const NOT_CONFIRMED = 'Statsig did not confirm the override. Try again.'

const experiment = { id: 'exp_1', layerID: null }
const layered = { id: 'exp_1', layerID: 'layer_1' }
const forceMe: UserIDOverride = { environment: 'staging', groupID: 'Test', ids: [ME], unitType: 'stableID' }

const userEntry = (groupID: string, ids: string[]): UserIDOverride => ({
  environment: 'staging',
  groupID,
  ids,
  unitType: 'stableID',
})
const experimentState = (...userIDOverrides: UserIDOverride[]): ExperimentOverridesResponse => ({
  overrides: [{ groupID: 'Control', name: 'gate_1', type: 'gate' }],
  userIDOverrides,
})
const layerState = (...entries: [string, string[]][]): LayerOverridesResponse => ({
  conditionalOverrides: [],
  idOverrides: entries.map(([groupName, ids]) => ({
    environment: 'staging',
    experimentName: 'exp_1',
    groupName,
    idType: 'stableID',
    ids,
  })),
})

/** No request may carry an ID other than the one being written. */
const expectOnlyMyId = () => {
  for (const request of sent()) {
    expect(`${request.url} ${JSON.stringify(request.body ?? '')}`).not.toContain(OTHER)
  }
}

describe('override engine', () => {
  beforeEach(() => {
    sendMessageMock.mockReset()
  })

  describe('force an ID into a group of an experiment', () => {
    it('sends one PATCH, then removes the ID from the other group with the single-ID DELETE', async () => {
      replyInOrder(
        [200, experimentState(userEntry('Control', [OTHER, ME]), userEntry('Test', [ME]))],
        [200, experimentState(userEntry('Control', [OTHER]), userEntry('Test', [ME]))],
      )

      await saveExperimentOverride(experiment, forceMe)

      expect(sent()).toStrictEqual([
        {
          body: {
            overrides: [],
            userIDOverrides: [{ environment: 'staging', groupID: 'Test', ids: [ME], unitType: 'stableID' }],
          },
          method: 'PATCH',
          url: '/experiments/exp_1/overrides',
        },
        {
          body: undefined,
          method: 'DELETE',
          url: '/experiments/exp_1/overrides/userID/me?groupID=Control&unitType=stableID&environment=staging',
        },
      ])

      expectOnlyMyId()
    })

    it('sends only the PATCH when Statsig already moved the ID', async () => {
      replyInOrder([200, experimentState(userEntry('Control', [OTHER]), userEntry('Test', [ME]))])

      await saveExperimentOverride(experiment, forceMe)

      expect(sent().map((request) => request.method)).toStrictEqual(['PATCH'])
    })

    it('throws and sends no DELETE when the PATCH response does not hold the ID in the target group', async () => {
      replyInOrder([200, experimentState(userEntry('Control', [ME]))])

      await expect(saveExperimentOverride(experiment, forceMe)).rejects.toThrow(NOT_CONFIRMED)
      expect(sent().map((request) => request.method)).toStrictEqual(['PATCH'])
    })

    it('throws when the ID is still in another group after the DELETE', async () => {
      replyInOrder(
        [200, experimentState(userEntry('Control', [ME]), userEntry('Test', [ME]))],
        [200, experimentState(userEntry('Control', [ME]), userEntry('Test', [ME]))],
      )

      await expect(saveExperimentOverride(experiment, forceMe)).rejects.toThrow(NOT_CONFIRMED)
    })

    it('writes on the experiment when the layer id is empty', async () => {
      replyInOrder([200, experimentState(userEntry('Test', [ME]))])

      await saveExperimentOverride({ id: 'exp_1', layerID: '' }, forceMe)

      expect(sent()[0]?.url).toBe('/experiments/exp_1/overrides')
    })
  })

  describe('force an ID into a group of an experiment in a layer', () => {
    it('writes on the layer and removes the ID from the other group of the same experiment', async () => {
      replyInOrder(
        [200, layerState(['Control', [OTHER, ME]], ['Test', [ME]])],
        [200, layerState(['Control', [OTHER]], ['Test', [ME]])],
      )

      await saveExperimentOverride(layered, forceMe)

      expect(sent()).toStrictEqual([
        {
          body: {
            conditionalOverrides: [],
            idOverrides: [
              { environment: 'staging', experimentName: 'exp_1', groupName: 'Test', idType: 'stableID', ids: [ME] },
            ],
            op: 'add',
          },
          method: 'PATCH',
          url: '/layers/layer_1/overrides',
        },
        {
          body: undefined,
          method: 'DELETE',
          url: '/layers/layer_1/overrides/userID/me?groupName=Control&experimentName=exp_1&idType=stableID&environment=staging',
        },
      ])

      expectOnlyMyId()
    })

    it('throws and sends no DELETE when the layer response does not confirm the ID', async () => {
      replyInOrder([200, layerState(['Control', [ME]])])

      await expect(saveExperimentOverride(layered, forceMe)).rejects.toThrow(NOT_CONFIRMED)
      expect(sent()).toHaveLength(1)
    })
  })

  describe('clear an ID override', () => {
    it('sends one single-ID DELETE for each ID of the row, in order', async () => {
      replyInOrder([200, experimentState()], [200, experimentState()])

      await deleteExperimentOverride(experiment, {
        ...userEntry('Test', ['a', 'b']),
        isCurrentUser: false,
      } as UserIDOverride)

      expect(sent().map((request) => `${request.method} ${request.url}`)).toStrictEqual([
        'DELETE /experiments/exp_1/overrides/userID/a?groupID=Test&unitType=stableID&environment=staging',
        'DELETE /experiments/exp_1/overrides/userID/b?groupID=Test&unitType=stableID&environment=staging',
      ])
    })

    it('uses the layer DELETE for an experiment in a layer', async () => {
      replyInOrder([200, layerState()])

      await deleteExperimentOverride(layered, forceMe)

      expect(sent()[0]?.url).toBe(
        '/layers/layer_1/overrides/userID/me?groupName=Test&experimentName=exp_1&idType=stableID&environment=staging',
      )
    })

    it('treats a 404 as cleared, because the experiment or the layer is gone', async () => {
      replyInOrder([404, {}])

      await expect(deleteExperimentOverride(experiment, forceMe)).resolves.toBeUndefined()
    })

    it('throws any other failure', async () => {
      replyInOrder([500, {}])

      await expect(deleteExperimentOverride(experiment, forceMe)).rejects.toMatchObject({ cause: { status: 500 } })
    })
  })

  describe('gate and segment overrides', () => {
    it('reads the current set, then posts it with the new override in place of the old one of the same name', async () => {
      const current = experimentState(userEntry('Test', [OTHER]))
      replyInOrder([200, current], [200, current])

      await saveExperimentOverride(experiment, { groupID: 'Test', name: 'gate_1', type: 'gate' })

      expect(sent()).toStrictEqual([
        { body: undefined, method: 'GET', url: '/experiments/exp_1/overrides' },
        {
          body: {
            overrides: [{ groupID: 'Test', name: 'gate_1', type: 'gate' }],
            userIDOverrides: current.userIDOverrides,
          },
          method: 'POST',
          url: '/experiments/exp_1/overrides',
        },
      ])
    })

    it('deletes one gate override with a DELETE that holds only that override', async () => {
      replyInOrder([200, experimentState()])

      await deleteExperimentOverride(experiment, { groupID: 'Control', name: 'gate_1', type: 'gate' })

      expect(sent()).toStrictEqual([
        {
          body: { overrides: [{ groupID: 'Control', name: 'gate_1', type: 'gate' }], userIDOverrides: [] },
          method: 'DELETE',
          url: '/experiments/exp_1/overrides',
        },
      ])
    })
  })

  describe('queue', () => {
    it('runs writes one at a time, in call order, and a failure does not block the next write', async () => {
      const firstReply = Promise.withResolvers<unknown>()
      sendMessageMock
        .mockReturnValueOnce(firstReply.promise)
        .mockResolvedValueOnce(reply(200, { data: experimentState() }))

      const first = saveExperimentOverride(experiment, forceMe)
      const second = deleteExperimentOverride(experiment, forceMe)
      await vi.waitFor(() => {
        expect(sendMessageMock).toHaveBeenCalledTimes(1)
      })
      // The second write waits while the first one runs.
      await new Promise((resolve) => {
        setTimeout(resolve, 10)
      })

      expect(sendMessageMock).toHaveBeenCalledTimes(1)

      firstReply.resolve(reply(500, {}))

      await expect(first).rejects.toBeInstanceOf(Error)
      await expect(second).resolves.toBeUndefined()
      expect(sent().map((request) => request.method)).toStrictEqual(['PATCH', 'DELETE'])
    })
  })
})
