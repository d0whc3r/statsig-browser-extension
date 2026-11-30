import wretch from 'wretch'
import { browser } from 'wxt/browser'

import { API_BASE_URL } from '@/src/lib/api-config'
import { BUILD_ID, devLog, redactConsoleKeys } from '@/src/lib/debug'
import { NetworkError } from '@/src/lib/utils'
import { useSettingsStore } from '@/src/store/use-settings-store'

interface ExtMessageResponse {
  success: boolean
  buildId?: string
  error?: string
  networkError?: boolean
  response?: {
    body: string
    headers: HeadersInit
    status: number
    statusText: string
  }
}

const isExtMessageResponse = (val: unknown): val is ExtMessageResponse => {
  if (typeof val !== 'object' || val === null) {
    return false
  }
  return 'success' in val
}

const getProjectRequestHeaders = (headers?: HeadersInit): HeadersInit | undefined => {
  const requestHeaders = new Headers(headers)
  const { apiKey } = useSettingsStore.getState()
  // Capture the ready project credential before asynchronous background delivery.
  // Explicit login/fingerprint keys already identify their own project.
  return apiKey && !requestHeaders.has('STATSIG-API-KEY')
    ? { ...Object.fromEntries(requestHeaders), 'STATSIG-API-KEY': apiKey.replaceAll('"', '') }
    : headers
}

const HTTP_NO_CONTENT = 204
const HTTP_RESET_CONTENT = 205
const HTTP_NOT_MODIFIED = 304
/** Statuses whose Response must have a null body; the constructor throws on any other body. */
const NULL_BODY_STATUSES = new Set([HTTP_NO_CONTENT, HTTP_RESET_CONTENT, HTTP_NOT_MODIFIED])

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** Development only: shows what the popup got from the background, and flags a stale background. */
const logBridgeAnswer = (url: string, method: string | undefined, response: unknown) => {
  const answer = isExtMessageResponse(response) ? response : undefined
  devLog('fetch', `${method ?? 'GET'} ${url}`, {
    backgroundBuild: answer?.buildId,
    bodyType: typeof answer?.response?.body,
    popupBuild: BUILD_ID,
    // A 401 body can echo the key.
    received: redactConsoleKeys(JSON.stringify(response) ?? String(response)),
  })
  if (answer && answer.buildId !== BUILD_ID) {
    devLog('fetch', 'background build differs from popup build: the browser runs an older background', {
      backgroundBuild: answer.buildId,
      popupBuild: BUILD_ID,
    })
  }
}

/** Rebuilds the API response in the popup; `_data` keeps the parsed body for error messages. */
const buildResponse = (body: string, init: { headers: HeadersInit; status: number; statusText: string }) =>
  Object.assign(
    new Response(NULL_BODY_STATUSES.has(init.status) ? null : body, { ...init, headers: new Headers(init.headers) }),
    { _data: parseBody(body) },
  )

// Wretch always passes the URL as a string and an init object.
const customFetch = async (url: string, init: RequestInit): Promise<Response> => {
  const response: unknown = await browser.runtime.sendMessage({
    config: {
      body: init.body,
      headers: getProjectRequestHeaders(init.headers),
      method: init.method,
      url,
    },
    type: 'API_REQUEST',
  })

  logBridgeAnswer(url, init.method, response)

  if (!isExtMessageResponse(response)) {
    throw new TypeError('Invalid response from background script')
  }

  if (!response.success || !response.response) {
    throw response.networkError
      ? new NetworkError(response.error ?? 'Network error')
      : new TypeError(response.error ?? 'Unknown error')
  }

  const { body, headers, status, statusText } = response.response
  if (typeof body !== 'string') {
    // Popup and background ship together, but the browser can keep an older background running.
    throw new TypeError('The extension background is out of date. Please reload the extension.')
  }

  return buildResponse(body, { headers, status, statusText })
}

export const api = wretch(API_BASE_URL).fetchPolyfill(customFetch)

export const fetcher = <ResponseData>(url: string): Promise<ResponseData> => api.url(url).get().json<ResponseData>()

export const poster = <ResponseData>(url: string, body: unknown): Promise<ResponseData> =>
  api.url(url).post(body).json<ResponseData>()
