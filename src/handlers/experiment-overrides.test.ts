import { beforeEach, vi, describe, expect, it } from 'vitest'

import type { ExperimentOverridesResponse } from '@/src/types/statsig'

import { API_BASE_URL } from '@/src/lib/api-config'

import {
  addIdToExperimentGroup,
  deleteExperimentOverrides,
  experimentGroupsHoldingId,
  removeIdFromExperimentGroup,
  updateExperimentOverrides,
} from './experiment-overrides'

const { sendMessageMock } = vi.hoisted(() => ({
  sendMessageMock: vi.fn(),
}))

vi.mock(import('wxt/browser'), async (importOriginal) => ({
  ...(await importOriginal()),
  browser: {
    runtime: {
      sendMessage: sendMessageMock,
    },
  } as any,
}))

const respond = (status: number, data: unknown) =>
  sendMessageMock.mockResolvedValue({
    response: { body: JSON.stringify(data), headers: { 'content-type': 'application/json' }, status, statusText: '' },
    success: true,
  })

const sentRequest = () => {
  const [[message]] = sendMessageMock.mock.calls as [[{ config: { body: string; method: string; url: string } }]]
  return { ...message.config, body: JSON.parse(message.config.body) }
}

const overrides: ExperimentOverridesResponse = {
  overrides: [{ groupID: 'Control', name: 'gate_1', type: 'gate' }],
  userIDOverrides: [{ environment: 'Production', groupID: 'Test', ids: ['user_123'], unitType: 'userID' }],
}

describe('experiment-overrides handler', () => {
  beforeEach(() => {
    sendMessageMock.mockReset()
  })

  describe('updateExperimentOverrides', () => {
    it('posts the overrides and returns the saved overrides', async () => {
      respond(200, { data: overrides, message: 'Success' })

      await expect(updateExperimentOverrides({ experimentId: 'exp_123', overrides })).resolves.toStrictEqual(overrides)

      expect(sentRequest()).toMatchObject({
        body: overrides,
        method: 'POST',
        url: `${API_BASE_URL}/experiments/exp_123/overrides`,
      })
    })

    it('throws a readable message and keeps the original error as cause', async () => {
      respond(403, {})

      const error: unknown = await updateExperimentOverrides({ experimentId: 'exp_123', overrides }).catch(
        (error_: unknown) => error_,
      )

      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe('You do not have permission to perform this action.')
      expect((error as Error).cause).toMatchObject({ status: 403 })
    })
  })

  describe('deleteExperimentOverrides', () => {
    it('sends DELETE with the overrides to remove and returns the remaining overrides', async () => {
      const remaining: ExperimentOverridesResponse = { overrides: [], userIDOverrides: [] }
      const toRemove = { userIDOverrides: overrides.userIDOverrides }
      respond(200, { data: remaining, message: 'Deleted' })

      await expect(deleteExperimentOverrides({ experimentId: 'exp_123', overrides: toRemove })).resolves.toStrictEqual(
        remaining,
      )

      expect(sentRequest()).toStrictEqual({
        body: toRemove,
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        method: 'DELETE',
        url: `${API_BASE_URL}/experiments/exp_123/overrides`,
      })
    })

    it('throws a readable message and keeps the original error as cause', async () => {
      respond(404, {})

      const error: unknown = await deleteExperimentOverrides({ experimentId: 'nonexistent', overrides: {} }).catch(
        (error_: unknown) => error_,
      )

      expect((error as Error).message).toBe('The requested resource was not found.')
      expect((error as Error).cause).toMatchObject({ status: 404 })
    })

    it('throws the background error when the request never reaches the API', async () => {
      sendMessageMock.mockResolvedValue({ error: 'Network Error', success: false })

      await expect(deleteExperimentOverrides({ experimentId: 'exp_123', overrides: {} })).rejects.toThrow(
        'Network Error',
      )
    })
  })

  describe('single-ID calls', () => {
    const target = {
      environment: 'my env',
      experimentId: 'exp/a b',
      groupName: 'Test B',
      id: 'id/1 2&x',
      unitType: 'stableID',
    }

    it('adds one ID with a PATCH that holds only that ID', async () => {
      respond(200, { data: overrides })

      await expect(addIdToExperimentGroup(target)).resolves.toStrictEqual(overrides)

      expect(sentRequest()).toMatchObject({
        body: {
          overrides: [],
          userIDOverrides: [{ environment: 'my env', groupID: 'Test B', ids: ['id/1 2&x'], unitType: 'stableID' }],
        },
        method: 'PATCH',
        url: `${API_BASE_URL}/experiments/exp%2Fa%20b/overrides`,
      })
    })

    it('removes one ID with the single-ID DELETE, every part encoded, and no body', async () => {
      respond(200, { data: overrides })

      await removeIdFromExperimentGroup(target)

      const [[message]] = sendMessageMock.mock.calls as [[{ config: { body?: string; method: string; url: string } }]]

      expect(message.config.method).toBe('DELETE')
      expect(message.config.body).toBeUndefined()
      expect(message.config.url).toBe(
        `${API_BASE_URL}/experiments/exp%2Fa%20b/overrides/userID/id%2F1%202%26x?groupID=Test%20B&unitType=stableID&environment=my%20env`,
      )
    })

    it('leaves the environment out of the DELETE query for an override in every environment', async () => {
      respond(200, { data: overrides })

      await removeIdFromExperimentGroup({ ...target, environment: null, id: 'user_1', unitType: 'userID' })

      const [[message]] = sendMessageMock.mock.calls as [[{ config: { url: string } }]]

      expect(message.config.url).toBe(
        `${API_BASE_URL}/experiments/exp%2Fa%20b/overrides/userID/user_1?groupID=Test%20B&unitType=userID`,
      )
    })

    it('keeps the wretch error as the cause of a failed DELETE', async () => {
      respond(404, {})

      const error: unknown = await removeIdFromExperimentGroup(target).catch((error_: unknown) => error_)

      expect((error as Error).cause).toMatchObject({ status: 404 })
    })

    it('lists the groups that hold the ID for the same unit type and environment', () => {
      const response = {
        overrides: [],
        userIDOverrides: [
          { environment: 'staging', groupID: 'A', ids: ['me'], unitType: 'stableID' },
          { environment: 'staging', groupID: 'A', ids: ['me'], unitType: 'stableID' },
          { environment: 'staging', groupID: 'B', ids: ['me'], unitType: 'userID' },
          { environment: 'production', groupID: 'C', ids: ['me'], unitType: 'stableID' },
          { environment: 'staging', groupID: 'D', ids: ['other'], unitType: 'stableID' },
        ],
      }
      const scope = { environment: 'staging', experimentId: 'e', groupName: 'A', id: 'me', unitType: 'stableID' }

      expect(experimentGroupsHoldingId(response, scope)).toStrictEqual(['A'])
      expect(experimentGroupsHoldingId(undefined, scope)).toStrictEqual([])
      expect(
        experimentGroupsHoldingId(
          { userIDOverrides: [{ groupID: 'G', ids: ['me'] }] },
          {
            ...scope,
            environment: null,
            unitType: 'userID',
          },
        ),
      ).toStrictEqual(['G'])
    })
  })
})
