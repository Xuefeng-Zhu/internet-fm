import { chromium } from 'playwright-core'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message))
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 300))
  })
  await page.goto('http://127.0.0.1:4217/', { waitUntil: 'networkidle' })
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    console.log(width, await page.locator('body').evaluate((el) => [el.scrollWidth, el.scrollHeight]))
    await page.screenshot({ path: '/private/tmp/ifm-' + width + '.png', fullPage: true })
  }
} finally {
  await browser.close()
}
