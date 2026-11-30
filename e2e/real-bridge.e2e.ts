import { expect, test } from './fixtures'
import { defaultRoutes } from './mock-data'
import { seedApiKey } from './mocks'

// Only this suite keeps the real popup-to-background message bridge.
// Other e2e tests replace runtime.sendMessage; here only the service worker network is stubbed.
test.describe('real background bridge', () => {
  test('renders feature gates fetched by the background', async ({ context, extensionId, serviceWorker }) => {
    await seedApiKey(serviceWorker)
    const routes = defaultRoutes().map((route) => ({ data: route.data, pattern: route.urlPattern }))
    await serviceWorker.evaluate((serialized) => {
      const compiled = serialized.map((route) => ({ data: route.data, regex: new RegExp(route.pattern, 'u') }))
      globalThis.fetch = async (input) => {
        const url = input instanceof Request ? input.url : input.toString()
        const match = compiled.find((route) => route.regex.test(url))
        return match ? Response.json(match.data) : Response.json({ message: `No mock for ${url}` }, { status: 404 })
      }
    }, routes)

    const page = await context.newPage()
    const errors: string[] = []
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text())
      }
    })
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`)
    })
    await page.goto(`chrome-extension://${extensionId}/popup.html`)
    // The extension page has no Statsig SDK, so pick the seeded project by hand.
    await page.getByRole('button', { name: /Switch to one of my projects/iu }).click()
    await page.getByRole('menuitem').first().click()
    await page.getByRole('tab', { name: /Gates/iu }).click()

    await expect(page.getByRole('row', { name: /new_checkout_flow/u })).toBeVisible()
    expect(errors).toStrictEqual([])
  })
})
