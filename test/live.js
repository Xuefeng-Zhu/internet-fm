// Optional paid smoke test. Only after confirming the spend.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
if (!process.argv.includes('--paid')) throw Error('Paid test requires --paid')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 820 } })
  p.on('pageerror', (e) => console.log('Page error', e.message))
  await p.goto('http://127.0.0.1:4217/', { waitUntil: 'networkidle' })
  await p.getByRole('button', { name: 'New station' }).click()
  await p.locator('input').fill('Why do northern lights glow green?')
  const action = p.locator('form button.action')
  assert.match(await action.innerText(), /0.03515/)
  const response = p.waitForResponse((r) => r.url().endsWith('/api/monid'), { timeout: 180000 })
  await action.click()
  const r = await response
  const data = await r.json()
  console.log(
    r.status(),
    data.title,
    data.script,
    data.game,
    data.url,
    data.receipts?.map((x) => x.cost),
    data.recording?.cost,
  )
  assert.equal(r.status(), 200)
  await p.getByText('ON AIR', { exact: true }).waitFor({ timeout: 9000 })
  await p.waitForTimeout(1000)
  await p.screenshot({ path: '/private/tmp/ifm-live.png' })
  await p.getByText('Lock in', { exact: true }).waitFor({ timeout: 85000 })
  await p.screenshot({ path: '/private/tmp/ifm-live-game.png' })
} finally {
  await browser.close()
}
