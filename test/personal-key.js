// Browser checks with Vercel status and generation responses intercepted. No paid requests.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { estimates } from '../server/shows.js'
const url = process.env.RADIO_URL || 'http://127.0.0.1:4217/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } })
  p.setDefaultTimeout(4500)
  const requests = []
  const token = 'simulated-listener-credential'
  let enabled = true
  await p.route('**/api/**', async (r) => {
    if (r.request().url().endsWith('/api/status'))
      return r.fulfill({
        json: { enabled, hosted: true, personalKey: true, estimates, limits: { visitor: 4 } },
      })
    requests.push(r.request())
    return r.fulfill({ status: 429, json: { error: 'Studio test response' } })
  })
  const click = (name) => p.getByRole('button', { name, exact: true }).click()
  const field = p.getByLabel('Monid API key', { exact: true })
  const own = 'Use my own Monid API key'
  for (const method of ['monid', 'wiki', 'clip']) {
    await p.goto(url, { waitUntil: 'networkidle' })
    await click('New station')
    if (method === 'wiki') await click('Wikipedia')
    if (method === 'clip') await click('Paste text')
    await p
      .locator('form input:not([type]), form textarea')
      .fill(method === 'clip' ? 'A new radio has 89 receivers and another word.' : 'Mars')
    if (enabled) {
      await click('Create station')
      await p.getByRole('alert').waitFor()
      assert.ok(!requests.at(-1).headers().authorization)
      assert.equal(requests.at(-1).postDataJSON().personalKey, false)
    }
    await click(own)
    assert.equal(await field.getAttribute('type'), 'password')
    await field.fill(token)
    await click('Cancel use of my key')
    await click(own)
    assert.equal(await field.inputValue(), '')
    await field.fill(token)
    assert.ok(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
    await p.getByRole('button', { name: /Create with my key · ~\$/ }).click()
    await p.getByRole('alert').waitFor()
    assert.equal(await field.inputValue(), '')
    const req = requests.at(-1)
    assert.equal(req.url(), new URL('api/' + method, url).href)
    assert.equal(req.headers().authorization, 'Bearer ' + token)
    assert.equal(req.postDataJSON().personalKey, true)
    assert.ok(!req.postData().includes(token))
    assert.ok(
      !(await p.evaluate(
        (key) => JSON.stringify([localStorage, sessionStorage]).includes(key),
        token,
      )),
    )
    await click('Close')
    enabled = false
  }
  assert.equal(requests.length, 4)
  console.log(
    'Hosted free and personal billing, AI, Wikipedia, clipping, cancellation and key clearing passed.',
  )
} finally {
  await browser.close()
}
