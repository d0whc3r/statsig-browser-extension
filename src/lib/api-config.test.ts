import { describe, expect, it } from 'vitest'

import { API_BASE_URL, isAllowedApiRequest, isAllowedApiUrl } from './api-config'

describe('console API policy', () => {
  it.each([
    ['the base path', API_BASE_URL],
    ['a resource with a query', `${API_BASE_URL}/gates?limit=1`],
  ])('allows %s', (_label, url) => {
    expect(isAllowedApiUrl(url)).toBeTruthy()
  })

  it.each([
    ['another host', 'https://attacker.example/console/v1/gates'],
    ['a look-alike host', 'https://statsigapi.net.attacker.example/console/v1/gates'],
    ['plain http', 'http://statsigapi.net/console/v1/gates'],
    ['a custom port', 'https://statsigapi.net:8443/console/v1/gates'],
    ['credentials', 'https://user:pass@statsigapi.net/console/v1/gates'],
    ['a user name only', 'https://user@statsigapi.net/console/v1/gates'],
    ['a path outside the base', 'https://statsigapi.net/console/v2/gates'],
    ['a path that only starts like the base', 'https://statsigapi.net/console/v1evil/gates'],
    ['path traversal', 'https://statsigapi.net/console/v1/../admin'],
    ['encoded path traversal', 'https://statsigapi.net/console/v1/%2e%2e/admin'],
    ['an invalid url', 'not a url'],
  ])('refuses %s', (_label, url) => {
    expect(isAllowedApiUrl(url)).toBeFalsy()
    expect(isAllowedApiRequest('GET', url)).toBeFalsy()
  })

  it('allows any GET on an allowed url, and treats a missing method as GET', () => {
    expect(isAllowedApiRequest('GET', `${API_BASE_URL}/gates`)).toBeTruthy()
    expect(isAllowedApiRequest('get', `${API_BASE_URL}/experiments/e1`)).toBeTruthy()
    expect(isAllowedApiRequest(undefined, `${API_BASE_URL}/layers`)).toBeTruthy()
  })

  it.each([
    ['POST', '/gates/g1/overrides'],
    ['DELETE', '/gates/g1/overrides'],
    ['POST', '/experiments/e1/overrides'],
    ['PATCH', '/experiments/e1/overrides'],
    ['DELETE', '/experiments/e1/overrides'],
    ['DELETE', '/experiments/e1/overrides/userID/u1'],
    ['PATCH', '/layers/l1/overrides'],
    ['DELETE', '/layers/l1/overrides/userID/u1'],
    ['patch', '/layers/l1/overrides'],
  ])('allows the write %s %s', (method, path) => {
    expect(isAllowedApiRequest(method, `${API_BASE_URL}${path}`)).toBeTruthy()
  })

  it.each([
    ['POST', '/gates'],
    ['DELETE', '/gates/g1'],
    ['PATCH', '/gates/g1'],
    ['PUT', '/gates/g1/overrides'],
    ['PATCH', '/gates/g1/overrides'],
    ['POST', '/gates//overrides'],
    ['POST', '/gates/g1/overrides/extra'],
    ['DELETE', '/experiments/e1/overrides/userID/'],
    ['DELETE', '/layers/l1/overrides'],
    ['POST', '/keys'],
  ])('refuses the write %s %s that is not on the list', (method, path) => {
    expect(isAllowedApiRequest(method, `${API_BASE_URL}${path}`)).toBeFalsy()
  })

  it('refuses an allowed write on another host', () => {
    expect(isAllowedApiRequest('POST', 'https://attacker.example/console/v1/gates/g1/overrides')).toBeFalsy()
  })
})
