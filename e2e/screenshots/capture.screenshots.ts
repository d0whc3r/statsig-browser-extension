import type { BrowserContext, Locator, Page, Worker } from '@playwright/test'

import path from 'node:path'

import { seedExtensionLocalRecord } from '../extension-runtime'
import { expect, test } from '../fixtures'
import { mockApi } from '../mocks'
import { DEMO_NOW, DEMO_SDK_KEY, DEMO_SITE, demoProjects, demoRoutes, demoUser } from './demo-data'

const IMAGES_DIR = path.resolve(import.meta.dirname, '..', '..', 'images')
const SCREENSHOTS_DIR = path.join(IMAGES_DIR, 'screenshots')

type Theme = 'light' | 'dark'

/** A storefront running the Statsig JS SDK, so the popup detects the user and the project. */
const statsigPage = `<!doctype html>
<html>
  <head>
    <title>Acme Shop</title>
    <script>
      const instance = {
        getCurrentUser: () => (${JSON.stringify(demoUser)}),
        getStableID: () => '${demoUser.stableID}',
        getContext: () => ({ sdkKey: '${DEMO_SDK_KEY}', stableID: '${demoUser.stableID}', values: {} }),
      }
      window.__STATSIG__ = { instances: { '${DEMO_SDK_KEY}': instance }, firstInstance: instance }
    </script>
  </head>
  <body><h1>Acme Shop</h1></body>
</html>`

const seedStorage = async (serviceWorker: Worker, theme: Theme, withProjects = true) => {
  await serviceWorker.evaluate(seedExtensionLocalRecord, {
    theme,
    ...(withProjects && {
      'statsig-active-project-id': demoProjects[0].id,
      'statsig-console-api-key': demoProjects[0].apiKey,
      'statsig-projects': demoProjects,
    }),
  })
}

const openStatsigPage = async (context: BrowserContext): Promise<Page> => {
  const page = await context.newPage()
  await page.route(`${DEMO_SITE}**`, async (route) => {
    await route.fulfill({ body: statsigPage, contentType: 'text/html' })
  })
  await page.goto(DEMO_SITE)
  return page
}

/** Opens the popup with the storefront as the active tab, which is the tab the popup inspects. */
const openPopup = async (context: BrowserContext, extensionId: string, site: Page): Promise<Page> => {
  const popup = await context.newPage()
  await popup.clock.setFixedTime(DEMO_NOW)
  await mockApi(popup, demoRoutes())
  await popup.goto(`chrome-extension://${extensionId}/popup.html`)
  await site.bringToFront()
  return popup
}

/** Reloads into a clean state (no open sheet, no focus, no hover) on the gate list. */
const reset = async (popup: Page) => {
  await popup.reload()
  // The popup remembers its last tab.
  await popup.getByRole('tab', { name: /Gates/iu }).click()
  await expect(popup.getByRole('row', { name: /new_checkout_flow/u })).toBeVisible()
}

/** Sheets move focus to their first control; its ring is noise in a screenshot. */
const HIDE_FOCUS_RING = `*:focus-visible {
  outline: none !important;
  --tw-ring-shadow: 0 0 #0000 !important;
  --tw-ring-offset-shadow: 0 0 #0000 !important;
}`

const settle = async (popup: Page) => {
  await popup.mouse.move(0, 0)
  await popup.evaluate(async () => document.fonts.ready)
  // Sheets slide in over 500 ms; screenshots disable animations, but layout must be final first.
  await popup.waitForTimeout(700)
}

const shoot = async (popup: Page, name: string, theme: Theme) => {
  await settle(popup)
  await popup.screenshot({
    animations: 'disabled',
    caret: 'hide',
    path: path.join(SCREENSHOTS_DIR, `${name}-${theme}.png`),
    style: HIDE_FOCUS_RING,
  })
}

const openTab = async (popup: Page, name: RegExp) => {
  await popup.getByRole('tab', { name }).click()
}

const openRow = async (popup: Page, name: string): Promise<Locator> => {
  await popup.getByRole('row', { name: new RegExp(name, 'u') }).click()
  const sheet = popup.getByRole('dialog')
  await expect(sheet.getByText(name).first()).toBeVisible()
  return sheet
}

const openHeaderMenu = async (popup: Page, item: RegExp) => {
  await popup.locator('header button').last().click()
  await popup.getByRole('menuitem', { name: item }).click()
}

for (const theme of ['light', 'dark'] as const) {
  test(`popup screenshots (${theme})`, async ({ context, extensionId, serviceWorker }) => {
    await seedStorage(serviceWorker, theme)
    const site = await openStatsigPage(context)
    const popup = await openPopup(context, extensionId, site)
    await reset(popup)

    await test.step('gates', async () => {
      await openTab(popup, /Gates/iu)
      await shoot(popup, 'gates', theme)
    })

    await test.step('gate detail and overrides', async () => {
      const sheet = await openRow(popup, 'new_checkout_flow')
      await sheet.getByRole('tab', { name: /^Rules$/iu }).click()
      await expect(sheet.getByText('Pro plan in beta countries')).toBeVisible()
      await shoot(popup, 'gate-detail', theme)

      await sheet.getByRole('tab', { name: /^Overrides$/iu }).click()
      await sheet.getByRole('button', { name: /Show \d+ other overrides/iu }).click()
      await expect(sheet.getByText('user_20391')).toBeVisible()
      await shoot(popup, 'gate-overrides', theme)
    })

    await test.step('experiments', async () => {
      await reset(popup)
      await openTab(popup, /Experiments/iu)
      await expect(popup.getByRole('row', { name: /checkout_one_page_test/u })).toBeVisible()
      await shoot(popup, 'experiments', theme)

      const sheet = await openRow(popup, 'checkout_one_page_test')
      await sheet.getByRole('tab', { name: /^Groups$/iu }).click()
      await expect(sheet.getByText('Total Allocation')).toBeVisible()
      await shoot(popup, 'experiment-detail', theme)

      await sheet.getByRole('tab', { name: /^Overrides$/iu }).click()
      await expect(sheet.getByText(/user_20391/u)).toBeVisible()
      await sheet.getByRole('button', { name: /Show \d+ other overrides/iu }).click()
      await expect(sheet.getByText(/qa_bot_01/u)).toBeVisible()
      // Start at the override lists so both tables fit below the tabs.
      await sheet.getByRole('heading', { name: 'Active Overrides' }).evaluate((element) => {
        // The heading row also holds the Add Manual button; leave room above it.
        const row = element.parentElement ?? element
        row.style.scrollMarginTop = '16px'
        row.scrollIntoView({ block: 'start' })
      })
      await shoot(popup, 'experiment-overrides', theme)
    })

    await test.step('configs', async () => {
      await reset(popup)
      await openTab(popup, /Configs/iu)
      await expect(popup.getByRole('row', { name: /checkout_settings/u })).toBeVisible()
      await shoot(popup, 'configs', theme)

      const sheet = await openRow(popup, 'checkout_settings')
      await expect(sheet.getByText('Default Value')).toBeVisible()
      await shoot(popup, 'config-detail', theme)
    })

    await test.step('user details', async () => {
      await reset(popup)
      await openHeaderMenu(popup, /User Details/iu)
      await expect(popup.getByRole('dialog').getByText(demoUser.userID ?? '')).toBeVisible()
      await shoot(popup, 'user-details', theme)
    })

    await test.step('audit logs', async () => {
      await reset(popup)
      await openTab(popup, /Audit Logs/iu)
      await expect(popup.getByText('Raised gradual rollout to 20%')).toBeVisible()
      await shoot(popup, 'audit-logs', theme)
    })

    await test.step('cleanup', async () => {
      await reset(popup)
      await openTab(popup, /Cleanup/iu)
      await expect(popup.getByText('summer_sale_banner').first()).toBeVisible()
      await shoot(popup, 'cleanup', theme)
    })

    await test.step('projects', async () => {
      await reset(popup)
      await openHeaderMenu(popup, /^Settings$/iu)
      const sheet = popup.getByRole('dialog')
      await expect(sheet.getByRole('heading', { name: /Extension Settings/iu })).toBeVisible()
      // The sheet is taller than the popup: start at the detection notice so both projects and the add form fit.
      await sheet.getByText(/This page belongs to/u).evaluate((element) => {
        element.scrollIntoView({ block: 'start' })
      })
      await shoot(popup, 'projects', theme)
    })

    await test.step('login', async () => {
      await seedStorage(serviceWorker, theme, false)
      await popup.reload()
      await expect(popup.getByText('Login to Statsig')).toBeVisible()
      // The modal focuses the key field on open; a focused field reads as user input.
      await popup.getByLabel('Statsig Console API Key').blur()
      await shoot(popup, 'login', theme)
    })
  })
}

const VIDEO_SIZE = { height: 800, width: 1280 }

/**
 * Centers the 800x600 popup on a 1280x800 stage, keeps its sheets inside it (a transformed body is
 * the containing block of fixed elements), and draws a dot that follows the mouse.
 */
const stageScript = () => {
  const css = `
    html { width: 100vw !important; height: 100vh !important; display: grid; place-items: center;
      background: linear-gradient(135deg, #eef2ff, #f8fafc 60%, #e0f2fe); }
    body { transform: translateZ(0); border-radius: 12px; overflow: hidden !important;
      box-shadow: 0 24px 60px rgb(15 23 42 / 0.25), 0 0 0 1px rgb(15 23 42 / 0.08); }
    #demo-cursor { position: fixed; z-index: 2147483647; width: 22px; height: 22px; margin: -11px 0 0 -11px;
      border-radius: 50%; background: rgb(59 130 246 / 0.35); border: 2px solid rgb(59 130 246 / 0.9);
      pointer-events: none; transition: transform 120ms; top: -50px; left: -50px; }
    #demo-cursor.down { transform: scale(0.7); }`
  document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    const cursor = document.createElement('div')
    cursor.id = 'demo-cursor'
    // Outside body, so the transformed body does not offset it.
    document.documentElement.append(cursor)
    document.addEventListener('mousemove', (event) => {
      cursor.style.left = `${event.clientX}px`
      cursor.style.top = `${event.clientY}px`
    })
    document.addEventListener('mousedown', () => {
      cursor.classList.add('down')
    })
    document.addEventListener('mouseup', () => {
      cursor.classList.remove('down')
    })
  })
}

/** Makes gate overrides stateful, so an override added in the demo shows up after the refetch. */
const statefulOverridesScript = () => {
  interface Message {
    type?: string
    config?: { url?: string; method?: string; body?: string }
  }
  const { runtime } = (globalThis as unknown as { chrome: { runtime: { sendMessage: unknown } } }).chrome
  const send = (runtime.sendMessage as (...args: unknown[]) => Promise<unknown>).bind(runtime)
  let saved = ''
  runtime.sendMessage = async (...args: unknown[]) => {
    const message = args.at(-1) as Message | undefined
    const url = message?.config?.url ?? ''
    if (message?.type === 'API_REQUEST' && /\/gates\/[^/]+\/overrides/u.test(url)) {
      if (message.config?.method?.toUpperCase() === 'POST') {
        saved = message.config.body ?? ''
      }
      if (saved) {
        const body = `{"data":${saved}}`
        const headers = { 'content-type': 'application/json' }
        return { response: { body, headers, ok: true, status: 200, statusText: 'OK', url }, success: true }
      }
    }
    return send(...args)
  }
}

test.describe('demo video', () => {
  test.use({
    contextOptions: {
      locale: 'en-US',
      recordVideo: { dir: path.resolve('test-results', 'demo-video'), size: VIDEO_SIZE },
      timezoneId: 'UTC',
      viewport: VIDEO_SIZE,
    },
  })

  test('records the demo flow', async ({ context, extensionId, serviceWorker }) => {
    await seedStorage(serviceWorker, 'light')
    const site = await openStatsigPage(context)
    const popup = await context.newPage()
    await popup.clock.setFixedTime(DEMO_NOW)
    await mockApi(popup, demoRoutes())
    await popup.addInitScript(statefulOverridesScript)
    await popup.addInitScript(stageScript)
    await popup.goto(`chrome-extension://${extensionId}/popup.html`)
    await site.bringToFront()
    await reset(popup)
    await popup.mouse.move(640, 700)

    const pause = async (ms: number) => popup.waitForTimeout(ms)
    const click = async (target: Locator, wait = 600) => {
      const box = await target.boundingBox()
      if (!box) {
        throw new Error('Demo target is not visible')
      }
      await popup.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 15 })
      await pause(100)
      await target.click()
      await pause(wait)
    }

    await pause(1500)
    const search = popup.getByPlaceholder(/Search .* by name/iu)
    await click(search, 300)
    await search.pressSequentially('checkout', { delay: 80 })
    await pause(1000)

    const sheet = popup.getByRole('dialog')
    await click(popup.getByRole('row', { name: /new_checkout_flow/u }), 1200)
    await click(sheet.getByRole('tab', { name: /^Rules$/iu }), 1400)
    await click(sheet.getByRole('tab', { name: /^Overrides$/iu }), 1200)
    await click(sheet.getByRole('button', { name: /^PASS$/u }), 800)
    // Bring the new override row into view.
    await popup.mouse.move(750, 600, { steps: 10 })
    await popup.mouse.wheel(0, 250)
    await pause(1800)
    // Close with the mouse: Escape would switch the page to keyboard focus rings.
    await click(sheet.getByRole('button', { name: /^Close$/u }), 600)

    await click(popup.getByRole('tab', { name: /Experiments/iu }), 800)
    await click(popup.getByRole('row', { name: /checkout_one_page_test/u }), 1200)
    await click(sheet.getByRole('tab', { name: /^Groups$/iu }), 1400)
    await click(sheet.getByRole('tab', { name: /^Overrides$/iu }), 1300)
    await click(sheet.getByRole('button', { name: /^Close$/u }), 600)

    await click(popup.getByRole('tab', { name: /Audit Logs/iu }), 800)
    await popup.mouse.move(640, 480, { steps: 10 })
    await popup.mouse.wheel(0, 350)
    await pause(2500)

    const video = popup.video()
    await popup.close()
    await video?.saveAs(path.join(IMAGES_DIR, 'demo-raw.webm'))
  })
})
