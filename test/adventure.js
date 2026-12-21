// No paid requests. The reply fixture is a real saved broadcast.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import relay from '../src/relay.json' with { type: 'json' }
const url = process.env.RADIO_URL || 'http://127.0.0.1:4217/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 1560, height: 940 } })
  const errors = [],
    calls = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  p.setDefaultTimeout(5000)
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const shot = async (name) => {
    await p.waitForTimeout(360)
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth))
    if (process.env.QA_DIR)
      await p.screenshot({ path: process.env.QA_DIR + '/' + name + '.jpg', fullPage: true })
  }
  let quota = true
  await p.route('**/api/**', async (route) => {
    // The mocked studio must also advertise availability on a keyless checkout.
    if (route.request().url().endsWith('/api/status')) {
      const status = await route.fetch()
      return route.fulfill({ response: status, json: { ...(await status.json()), enabled: true } })
    }
    if (route.request().method() !== 'POST') return route.continue()
    const { phase } = route.request().postDataJSON()
    calls.push(phase)
    const result = quota
      ? { error: 'Daily', quota: true, reset: Date.now() + 86400000 }
      : phase === 'prepare'
        ? { draft: relay.chapter }
        : relay
    return route.fulfill({
      body: JSON.stringify({ result }) + '\n',
      contentType: 'application/x-ndjson',
    })
  })
  await p.goto(url, { waitUntil: 'networkidle' })
  assert.equal(await p.getByRole('button', { name: 'Moon Rescue' }).count(), 0)
  await p.goto(new URL('?adventure=moon', url).href)
  await p.waitForLoadState('networkidle')
  await shot('moon')
  await click('Play')
  await p.locator('.is-on').waitFor()
  await click('Step 3')
  await click('Boost')
  await click('Hold broadcast')
  await click('Resume')
  await click('Step 1')
  assert.equal(await p.getByText('Boost', { exact: true }).getAttribute('aria-pressed'), 'true')
  await click('Step 3')
  assert.equal(await p.locator('.crew-meter').getAttribute('data-level'), '96')
  await shot('signal')
  await p.reload({ waitUntil: 'networkidle' })
  assert.equal(await p.locator('.crew-meter').getAttribute('data-level'), '96')
  assert.deepEqual(calls, [])
  await click('Morse')
  await click('Link')
  await p.locator('.saved-reply').waitFor()
  await p.reload({ waitUntil: 'networkidle' })
  await shot('saved')
  await click('Play saved reply')
  await p.setViewportSize({ width: 390, height: 844 })
  await click('Step 4')
  await click('Boost')
  await shot('morse')
  await p.locator('.crew-key').click()
  await p.reload({ waitUntil: 'networkidle' })
  assert.match(await p.locator('.crew-key').innerText(), /^O/)
  for (let i = 0; i < 2; i++) await p.locator('.crew-key').click()
  await click('Finish')
  await shot('finish')
  await click('My tapes')
  await p.locator('.save-row').first().waitFor()
  assert.equal(await p.locator('.save-row').count(), 2)
  await shot('tapes')
  assert.deepEqual(calls, ['prepare'])
  quota = false
  await click('Play Moon Rescue')
  await p.waitForLoadState('networkidle')
  await click('Step 3')
  await click('Morse')
  await click('Boost')
  await click('Link')
  assert.equal(await p.locator('.inspect-key').getAttribute('aria-pressed'), 'false')
  await click('OpenUI source')
  await p.locator('.mission-log').waitFor()
  await shot('relay')
  assert.deepEqual(calls, ['prepare', 'prepare', 'resolve'])
  await p.goto(url, { waitUntil: 'networkidle' })
  await shot('home-phone')
  await click('New station')
  await click('Create an interactive adventure')
  await p.locator('.crew-lobby input').fill('A strange comet')
  await shot('create')
  assert.deepEqual(errors, [])
  console.log(
    'Passed Moon Rescue, hold, retune, save, replay, SOS, restore, submit and new adventure. POSTs intercepted.',
    url,
  )
} finally {
  await browser.close()
}
