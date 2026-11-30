import { describe, expect, it } from 'vitest'

import { redactConsoleKeys } from './debug'
import { NetworkError, cn, handleApiError } from './utils'

describe('shared library helpers', () => {
  it('merges class names with tailwind precedence', () => {
    expect(cn('px-2', undefined, false, 'px-4', 'text-sm')).toBe('px-4 text-sm')
  })

  it('maps known HTTP statuses to friendly API messages', () => {
    expect(
      handleApiError({
        message: 'Unauthorized',
        response: { _data: { message: 'ignored' } },
        status: 401,
      }),
    ).toBe('The Console Key is not valid. Check the key, then try again.')

    expect(
      handleApiError({
        message: 'Forbidden',
        response: { _data: { error: 'ignored' } },
        status: 403,
      }),
    ).toBe('You do not have permission to perform this action.')

    expect(
      handleApiError({
        message: 'Not Found',
        response: { _data: { message: 'ignored' } },
        status: 404,
      }),
    ).toBe('The requested resource was not found.')
  })

  it('returns a generic server error for 5xx responses', () => {
    expect(
      handleApiError({
        message: 'Internal Server Error',
        response: { _data: { message: 'backend exploded' } },
        status: 500,
      }),
    ).toBe('Server error. Please try again later.')
  })

  it('returns API payload messages when a mapped status does not apply', () => {
    expect(
      handleApiError({
        message: 'Conflict',
        response: { _data: { message: 'Duplicate override' } },
        status: 409,
      }),
    ).toBe('Duplicate override')

    expect(
      handleApiError({
        message: 'Bad Request',
        response: { _data: { error: 'Malformed payload' } },
        status: 400,
      }),
    ).toBe('Malformed payload')
  })

  it('falls back to the original error message when no payload message exists', () => {
    expect(
      handleApiError({
        message: 'Request failed',
        response: { _data: 'not-an-object' },
        status: 422,
      }),
    ).toBe('Request failed')
  })

  it('maps a 401 for a read-only key to the read-only message', () => {
    expect(
      handleApiError({
        message: 'Unauthorized',
        response: { _data: { message: 'This is a read-only key' } },
        status: 401,
      }),
    ).toBe('Read-only key. Add a key with write access to change overrides.')

    expect(
      handleApiError({
        message: 'Unauthorized',
        response: { _data: { message: 'Read only API key' } },
        status: 401,
      }),
    ).toBe('Read-only key. Add a key with write access to change overrides.')
  })

  it('lets the status decide when the body is empty or plain text', () => {
    expect(handleApiError({ message: 'Invalid key: console-abc', response: {}, status: 401 })).toBe(
      'The Console Key is not valid. Check the key, then try again.',
    )
    expect(handleApiError({ message: 'read-only', response: { _data: 'read-only' }, status: 401 })).toBe(
      'The Console Key is not valid. Check the key, then try again.',
    )
    expect(handleApiError({ message: 'Too Many Requests', response: {}, status: 429 })).toBe(
      'Too many requests to Statsig right now. Wait a few minutes, then try again.',
    )
    expect(handleApiError({ message: 'Bad Gateway', response: {}, status: 502 })).toBe(
      'Server error. Please try again later.',
    )
  })

  it('maps a NetworkError to the network message', () => {
    expect(handleApiError(new NetworkError('Failed to fetch'))).toBe(
      'Cannot reach Statsig. Check your network connection, then try again.',
    )
  })

  it('redacts Console API keys from every message that can come from a response or an Error', () => {
    expect(redactConsoleKeys('Key: console-AbC_123-xyz and console-two')).toBe('Key: console-… and console-…')
    expect(
      handleApiError({ message: 'Conflict', response: { _data: { message: 'Bad key console-abc' } }, status: 409 }),
    ).toBe('Bad key console-…')
    expect(handleApiError({ message: 'Key console-abc refused', response: { _data: 'raw' }, status: 422 })).toBe(
      'Key console-… refused',
    )
    expect(handleApiError(new Error('console-abc-def leaked'))).toBe('console-… leaked')
  })

  it('returns native error messages and unknown fallbacks', () => {
    expect(handleApiError(new Error('Boom'))).toBe('Boom')
    expect(handleApiError(null)).toBe('An unknown error occurred')
  })
})
