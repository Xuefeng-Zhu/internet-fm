// Exercise the busy and retry states without buying a provider call.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  for (const mobile of [false, true]) {
    const p = await browser.newPage({
      viewport: mobile ? { width: 360, height: 760 } : { width: 1920, height: 1080 },
      reducedMotion: mobile ? 'reduce' : 'no-preference',
    })
    p.setDefaultTimeout(6000)
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    await p.route('**/api/status', (r) =>
      r.fulfill({
        json: {
          enabled: true,
          hosted: true,
          limits: { visitor: 4 },
          estimates: { monid: 0.03515, live: 0.03515, artwork: 0.0035 },
        },
      }),
    )
    let done, waiting
    await p.route('**/api/*', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback()
      await waiting
      return r.fulfill({ status: 429, json: { error: 'Studio full' } })
    })
    await p.goto('http://127.0.0.1:4217/', { waitUntil: 'networkidle' })
    const click = (name) => p.getByRole('button', { name, exact: true }).click()
    for (const live of [false, true]) {
      waiting = new Promise((r) => (done = r))
      await click(live ? 'Live channels' : 'New station')
      if (live) await p.locator('.desks button').first().click()
      else {
        await p.locator('form input:not([type=checkbox])').fill('What makes volcanoes erupt?')
        await click('Create station')
      }
      await p.locator('.deck').waitFor()
      await p.waitForTimeout(550)
      assert.equal(
        await p
          .locator('.hub')
          .first()
          .evaluate((el) => getComputedStyle(el).animationName),
        mobile ? 'none' : 'wind',
      )
      assert.equal(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth), true)
      assert.equal(
        await p.locator('.tape-name strong').innerText(),
        live ? 'World Now' : 'What makes volcanoes erupt?',
      )
      if (process.env.DECK_SHOTS && !live)
        await p
          .locator('dialog')
          .screenshot({ path: process.env.DECK_SHOTS + '/deck-' + mobile + '.png' })
      done()
      await p.getByText('Studio full').waitFor()
      if (!live)
        assert.equal(
          await p.locator('form input:not([type=checkbox])').inputValue(),
          'What makes volcanoes erupt?',
        )
      await click('Close')
    }
    assert.deepEqual(errors, [])
    await p.close()
  }
  console.log('Station + Live deck, desktop motion, mobile reduced motion and retry passed.')
} finally {
  await browser.close()
}
