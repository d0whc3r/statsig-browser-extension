import { beforeEach, vi, describe, expect, it } from 'vitest'

import type { GateOverride } from '@/src/types/statsig'

import { API_BASE_URL } from '@/src/lib/api-config'

import { deleteGateOverrides, updateGateOverrides } from './gate-overrides'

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

const override: GateOverride = {
  environmentOverrides: [],
  failingUserIDs: [],
  passingUserIDs: ['user_123'],
}

describe('gate-overrides handler', () => {
  beforeEach(() => {
    sendMessageMock.mockReset()
  })

  describe('updateGateOverrides', () => {
    it('posts the overrides and returns the saved overrides', async () => {
      respond(200, { data: override, message: 'Success' })

      await expect(updateGateOverrides({ gateId: 'gate_123', overrides: override })).resolves.toStrictEqual(override)

      expect(sentRequest()).toMatchObject({
        body: override,
        method: 'POST',
        url: `${API_BASE_URL}/gates/gate_123/overrides`,
      })
    })

    it('throws a readable message and keeps the original error as cause', async () => {
      respond(403, {})

      const error: unknown = await updateGateOverrides({ gateId: 'gate_123', overrides: override }).catch(
        (error_: unknown) => error_,
      )

      expect(error).toBeInstanceOf(Error)
      expect((error as Error).message).toBe('You do not have permission to perform this action.')
      expect((error as Error).cause).toMatchObject({ status: 403 })
    })
  })

  describe('deleteGateOverrides', () => {
    it('sends DELETE with the overrides to remove and returns the remaining overrides', async () => {
      const remaining: GateOverride = { environmentOverrides: [], failingUserIDs: [], passingUserIDs: [] }
      respond(200, { data: remaining, message: 'Deleted' })

      await expect(
        deleteGateOverrides({ gateId: 'gate_123', overrides: { passingUserIDs: ['user_456'] } }),
      ).resolves.toStrictEqual(remaining)

      expect(sentRequest()).toStrictEqual({
        body: { passingUserIDs: ['user_456'] },
        headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        method: 'DELETE',
        url: `${API_BASE_URL}/gates/gate_123/overrides`,
      })
    })

    it('throws a readable message and keeps the original error as cause', async () => {
      respond(404, {})

      const error: unknown = await deleteGateOverrides({ gateId: 'nonexistent', overrides: {} }).catch(
        (error_: unknown) => error_,
      )

      expect((error as Error).message).toBe('The requested resource was not found.')
      expect((error as Error).cause).toMatchObject({ status: 404 })
    })

    it('throws the background error when the request never reaches the API', async () => {
      sendMessageMock.mockResolvedValue({ error: 'Network Error', success: false })

      await expect(deleteGateOverrides({ gateId: 'gate_123', overrides: {} })).rejects.toThrow('Network Error')
    })
  })
})
