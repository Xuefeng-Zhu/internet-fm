// Offline browser coverage of listener edits. Only the recording script uses live generation.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import demo from '../src/pendulum.json' with { type: 'json' }
const url = process.env.RADIO_URL || 'http://127.0.0.1:4217/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(7000)
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const code = () => p.locator('.lang-view pre').textContent()
  let previous = demo.lang
  await p.route('**/api/status', (r) =>
    r.fulfill({
      json: { hosted: true, enabled: true, estimates: { redesign: 0.0003 }, limits: { visitor: 4 } },
    }),
  )
  await p.route('**/api/redesign', (r) => {
    const body = r.request().postDataJSON()
    assert.equal(body.previous, previous)
    previous = previous.replace('Gauge', 'Bars').replace('Bars', body.topic)
    return r.fulfill({
      body: [{ lang: previous }, { show: { lang: previous } }]
        .map((x) => JSON.stringify(x) + '\n')
        .join(''),
    })
  })
  const openInspector = async () => {
    await p.locator('.lab-screen').waitFor()
    assert.equal(await p.locator('.lang-view').count(), 0)
    assert.equal(await p.locator('.inspect-key').getAttribute('aria-pressed'), 'false')
    await click('OpenUI source')
  }
  await p.goto(url + '?tape=pendulum', { waitUntil: 'networkidle' })
  await openInspector()
  assert.equal(await code(), demo.lang)
  await click('Play')
  await p.locator('.holdKey').waitFor()
  await p.keyboard.press('ArrowRight')
  assert.equal(await p.locator('.lang-view mark').nth(1).innerText(), '2.0')
  await click('Check')
  await p.getByText('Signal locked!').waitFor()
  for (const type of ['Bars', 'Chart']) {
    await click('Hold broadcast')
    await click('Change screen')
    await p.locator('dialog input').fill(type)
    await click('Generate screen')
    await p.locator('.lab-visual svg[aria-label^="' + type + '"]').waitFor()
    assert.equal(await code(), previous)
    await p.getByRole('button', { name: 'Pause', exact: true }).waitFor()
  }
  await click('Undo')
  await p.locator('svg[aria-label^="Bars"]').waitFor()
  await p.reload({ waitUntil: 'networkidle' })
  await openInspector()
  await p.locator('svg[aria-label^="Bars"]').waitFor()
  await click('Undo')
  assert.equal(await code(), demo.lang)
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await p.setViewportSize({ width, height: width > 1000 ? 900 : 810 })
    await p.waitForTimeout(120)
    assert.equal(
      await p.evaluate(() => document.body.scrollWidth <= window.innerWidth + 1),
      true,
      'width ' + width,
    )
    assert.ok(await p.locator('.generated').evaluate((el) => el.scrollHeight <= el.clientHeight + 1))
  }
  await click('OpenUI source')
  await click('Back to station')
  await click('AI screen')
  await p.locator('.lab-visual').waitFor()
  assert.deepEqual(errors, [])
  console.log('Live bindings, two revisions, HOLD playback, undo, reload, six viewport sizes passed')
} finally {
  await browser.close()
}
