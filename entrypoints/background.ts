import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'

import { BUILD_ID, devLog } from '@/src/lib/debug'

interface ApiRequestMessage {
  type: string
  config?: {
    url: string
    method?: string
    body?: string
    headers?: Record<string, string>
  }
}

/** The only origin the Console API key may be sent to. Matches `API_BASE_URL` in the fetcher. */
const STATSIG_API_ORIGIN = 'https://statsigapi.net'

const isApiRequestMessage = (msg: unknown): msg is ApiRequestMessage =>
  typeof msg === 'object' && msg !== null && 'type' in msg

const isStatsigApiUrl = (url: string) => URL.parse(url)?.origin === STATSIG_API_ORIGIN

const proxyRequest = async ({ url, method, body, headers }: NonNullable<ApiRequestMessage['config']>) => {
  devLog('background', `→ ${method ?? 'GET'} ${url}`)
  try {
    const response = await fetch(url, { body, headers, method })
    // Raw text: the popup builds the Response and parses it, so a bare JSON string survives the trip.
    const text = await response.text()

    const responseHeaders: Record<string, string> = {}
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value
    })
    devLog('background', `← ${response.status} ${url}`, {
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
  } catch (error) {
    devLog('background', `✕ ${url}`, error)
    return { buildId: BUILD_ID, error: error instanceof Error ? error.message : 'Network error', success: false }
  }
}

export default defineBackground(() => {
  devLog('background', `started, build ${BUILD_ID}`)
  // Listen for API requests from the popup/options pages
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isApiRequestMessage(message) || message.type !== 'API_REQUEST' || !message.config) {
      return false
    }

    if (sender.id !== browser.runtime.id || !isStatsigApiUrl(message.config.url)) {
      devLog('background', `blocked ${message.config.url}`, { senderId: sender.id })
      sendResponse({ error: 'Request blocked', success: false })
      return false
    }

    void proxyRequest(message.config).then(sendResponse)

    // Keep the message channel open until the async sendResponse above fires.
    return true
  })
})
