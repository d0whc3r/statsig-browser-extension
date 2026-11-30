import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { LayerOverridesResponse } from '@/src/types/statsig'

import { API_BASE_URL } from '@/src/lib/api-config'

import { addIdToLayerGroup, layerGroupsHoldingId, removeIdFromLayerGroup } from './layer-overrides'

const { sendMessageMock } = vi.hoisted(() => ({ sendMessageMock: vi.fn() }))

vi.mock(import('wxt/browser'), async (importOriginal) => ({
  ...(await importOriginal()),
  browser: { runtime: { sendMessage: sendMessageMock } } as any,
}))

const respond = (status: number, data: unknown) =>
  sendMessageMock.mockResolvedValue({
    response: { body: JSON.stringify(data), headers: { 'content-type': 'application/json' }, status, statusText: '' },
    success: true,
  })

const sentConfig = () => {
  const [[message]] = sendMessageMock.mock.calls as [[{ config: { body?: string; method: string; url: string } }]]
  return message.config
}

const layerState: LayerOverridesResponse = {
  conditionalOverrides: [],
  idOverrides: [
    { environment: 'staging', experimentName: 'exp a', groupName: 'Test', idType: 'stableID', ids: ['me'] },
  ],
}

const target = {
  environment: 'staging',
  experimentId: 'exp a',
  groupName: 'Test B',
  id: 'id/1 2',
  layerId: 'layer/a b',
  unitType: 'stableID',
}

describe('layer-overrides handler', () => {
  beforeEach(() => {
    sendMessageMock.mockReset()
  })

  it('adds one ID with a PATCH on the layer that holds only that ID', async () => {
    respond(200, { data: layerState })

    await expect(addIdToLayerGroup(target)).resolves.toStrictEqual(layerState)

    const config = sentConfig()

    expect(config.method).toBe('PATCH')
    expect(config.url).toBe(`${API_BASE_URL}/layers/layer%2Fa%20b/overrides`)
    expect(JSON.parse(String(config.body))).toStrictEqual({
      conditionalOverrides: [],
      idOverrides: [
        { environment: 'staging', experimentName: 'exp a', groupName: 'Test B', idType: 'stableID', ids: ['id/1 2'] },
      ],
      op: 'add',
    })
  })

  it('removes one ID with the single-ID DELETE, every part encoded, and no body', async () => {
    respond(200, { data: layerState })

    await removeIdFromLayerGroup(target)

    const config = sentConfig()

    expect(config.method).toBe('DELETE')
    expect(config.body).toBeUndefined()
    expect(config.url).toBe(
      `${API_BASE_URL}/layers/layer%2Fa%20b/overrides/userID/id%2F1%202?groupName=Test%20B&experimentName=exp%20a&idType=stableID&environment=staging`,
    )
  })

  it('leaves the environment out of the DELETE query for an override in every environment', async () => {
    respond(200, { data: layerState })

    await removeIdFromLayerGroup({ ...target, environment: null })

    expect(sentConfig().url).toBe(
      `${API_BASE_URL}/layers/layer%2Fa%20b/overrides/userID/id%2F1%202?groupName=Test%20B&experimentName=exp%20a&idType=stableID`,
    )
  })

  it('keeps the wretch error as the cause of a failed PATCH', async () => {
    respond(500, {})

    const error: unknown = await addIdToLayerGroup(target).catch((error_: unknown) => error_)

    expect((error as Error).cause).toMatchObject({ status: 500 })
  })

  it('lists only the groups of the same experiment, unit type, and environment', () => {
    const response = {
      idOverrides: [
        { environment: 'staging', experimentName: 'exp a', groupName: 'A', idType: 'stableID', ids: ['me'] },
        { environment: 'staging', experimentName: 'other exp', groupName: 'B', idType: 'stableID', ids: ['me'] },
        { environment: 'prod', experimentName: 'exp a', groupName: 'C', idType: 'stableID', ids: ['me'] },
        { environment: 'staging', experimentName: 'exp a', groupName: 'D', idType: 'userID', ids: ['me'] },
        { environment: 'staging', experimentName: 'exp a', groupName: 'E', idType: 'stableID', ids: ['you'] },
      ],
    }

    expect(layerGroupsHoldingId(response, { ...target, id: 'me' })).toStrictEqual(['A'])
    expect(layerGroupsHoldingId(undefined, target)).toStrictEqual([])
  })
})
