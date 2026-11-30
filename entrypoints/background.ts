import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'

import { STATSIG_API_VERSION, isAllowedApiRequest } from '@/src/lib/api-config'
import { BUILD_ID, devLog } from '@/src/lib/debug'
import { apiKeyTypeStorage } from '@/src/lib/storage'

interface ApiRequestMessage {
  type: string
  config?: {
    url: string
    method?: string
    body?: string
    headers?: Record<string, string>
  }
}

const READ_ONLY_KEY_MESSAGE = 'Read-only key. Add a key with write access to change overrides.'

// The only caller headers that reach the Console API.
const FORWARDED_HEADERS = new Set(['accept', 'content-type', 'statsig-api-key', 'statsig-api-version'])

const buildOutgoingHeaders = (headers: Record<string, string> | undefined) => {
  const outgoing = Object.fromEntries(
    Object.entries(headers ?? {}).filter(([name]) => FORWARDED_HEADERS.has(name.toLowerCase())),
  )
  if (!new Headers(outgoing).has('STATSIG-API-VERSION')) {
    outgoing['STATSIG-API-VERSION'] = STATSIG_API_VERSION
  }
  return outgoing
}

const isApiRequestMessage = (msg: unknown): msg is ApiRequestMessage =>
  typeof msg === 'object' && msg !== null && 'type' in msg

/** Only this extension's own pages may send requests. A content script runs with the web page's URL. */
const isOwnExtensionPage = (sender: { id?: string; url?: string }) =>
  sender.id === browser.runtime.id && Boolean(sender.url?.startsWith(browser.runtime.getURL('/')))

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Network error')

const readResponse = async (response: Response) => {
  // Raw text: the popup builds the Response and parses it, so a bare JSON string survives the trip.
  const text = await response.text()

  const responseHeaders: Record<string, string> = {}
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value
  })
  devLog('background', `← ${response.status} ${response.url}`, {
    bodyLength: text.length,
    contentType: responseHeaders['content-type'],
  })

  return {
    buildId: BUILD_ID,
    response: {
      body: text,
      headers: responseHeaders,
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      url: response.url,
    },
    success: true,
  }
}

const proxyRequest = async ({ url, method, body, headers }: NonNullable<ApiRequestMessage['config']>) => {
  const httpMethod = (method ?? 'GET').toUpperCase()
  // Writes need a key with write access; reads never wait on the key type.
  if (httpMethod !== 'GET' && (await apiKeyTypeStorage.getValue()) === 'read-key') {
    return { buildId: BUILD_ID, error: READ_ONLY_KEY_MESSAGE, success: false }
  }

  devLog('background', `→ ${httpMethod} ${url}`)
  const failure = (error: unknown) => {
    devLog('background', `✕ ${url}`, errorMessage(error))
    return { buildId: BUILD_ID, error: errorMessage(error), success: false }
  }

  // A redirect must never carry the key to another host.
  return fetch(url, { body, headers: buildOutgoingHeaders(headers), method: httpMethod, redirect: 'error' }).then(
    (response) => readResponse(response).catch(failure),
    // The fetch itself rejected: the browser cannot reach Statsig.
    (error: unknown) => ({ ...failure(error), networkError: true }),
  )
}

export default defineBackground(() => {
  devLog('background', `started, build ${BUILD_ID}`)
  // Listen for API requests from the popup/options pages
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isApiRequestMessage(message) || message.type !== 'API_REQUEST' || !message.config) {
      return false
    }

    const { method, url } = message.config
    if (!isOwnExtensionPage(sender) || !isAllowedApiRequest(method, url)) {
      devLog('background', `blocked ${method ?? 'GET'} ${url}`, { senderId: sender.id, senderUrl: sender.url })
      sendResponse({ error: 'Request blocked', success: false })
      return false
    }

    void proxyRequest(message.config).then(sendResponse)

    // Keep the message channel open until the async sendResponse above fires.
    return true
  })
})
