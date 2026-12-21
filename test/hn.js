// Two independent listeners on a real server. Public headlines only, no generation.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const url = process.env.RADIO_URL || 'http://127.0.0.1:4217/'
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const errors = []
  async function open(width, height) {
    const p = await browser.newPage({ viewport: { width, height } })
    p.setDefaultTimeout(8500)
    p.on('pageerror', (e) => errors.push(e.message))
    await p.addInitScript(() => {
      window.scheduled = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (when = 0, skip = 0, ...args) {
        if (this.buffer?.duration > 10) {
          window.scheduled.push({
            duration: this.buffer.duration,
            start: Date.now() + (when - this.context.currentTime - skip) * 1000,
            skip,
            state: this.context.state,
            level: Math.max(...this.buffer.getChannelData(0).slice(20000, 95000)),
          })
        }
        return start.call(this, when, skip, ...args)
      }
    })
    await p.route('**/api/**', (r) => {
      if (r.request().method() === 'POST' && !r.request().url().endsWith('/api/hn')) {
        errors.push('Unexpected request')
        return r.abort()
      }
      return r.continue()
    })
    return p
  }
  const button = (p, name) => p.getByRole('button', { name, exact: true })
  const a = await open(1366, 768),
    b = await open(390, 844)
  const click = async (p, name) => button(p, name).click()
  await a.goto(url)
  await click(a, 'Live channels')
  await a.locator('.hn-tune').click()
  await a.locator('.hn-board').waitFor()
  await b.goto(url + '?live=hn')
  await b.locator('.hn-join').click()
  const latest = async (p) => p.evaluate(() => window.scheduled.at(-1))
  const active = (p) => p.waitForFunction(() => window.scheduled.length > 0)
  await Promise.all([active(a), active(b)])
  const story = (p) => p.locator('.hn-screen').getAttribute('data-story')
  const live = async (p) => {
    const endpoint = await p.waitForResponse((r) => r.url().endsWith('/api/hn'))
    return endpoint.json()
  }
  let item = await live(a)
  if (item.close - item.now < 7800) {
    await a.waitForFunction(
      (id) => document.querySelector('.hn-screen')?.dataset.story !== id,
      String(item.story.id),
      { timeout: 15000 },
    )
    item = await live(a)
  }
  assert.equal(await story(b), await story(a))
  assert.equal(await a.locator('.lang-view').count(), 0)
  assert.ok(item.listeners >= 2)
  const [one, two] = await Promise.all([latest(a), latest(b)])
  for (const v of [one, two]) {
    assert.ok(v.level > 0.01)
    assert.equal(v.state, 'running')
    assert.ok(Math.abs(v.start - item.start) < 330)
  }
  console.log('Playback difference', Math.abs(one.start - two.start), 'ms')
  const vote = (p) => p.locator('.hn-choices button').last()
  await vote(b).click()
  await a.waitForFunction(
    () => document.querySelector('.hn-choices button:last-child em')?.textContent === '1',
  )
  await click(a, 'OpenUI source')
  await a.keyboard.press('ArrowRight')
  await a.keyboard.press('Enter')
  await b.waitForFunction(
    () => document.querySelector('.hn-choices button:last-child em')?.textContent === '2',
  )
  await a.locator('.hn-wire').waitFor({ timeout: 11000 })
  assert.match(await a.locator('.lang-view pre').innerText(), /NewsWire/)
  await a.locator('.hn-result').waitFor({ timeout: 14000 })
  assert.match(await a.locator('.lang-view pre').innerText(), /UpNext/)
  const next = item.options[1]
  assert.ok((await a.locator('.hn-result').innerText()).includes(next.short))
  await b.locator('.hn-result').waitFor()
  await a.waitForFunction(
    (id) => document.querySelector('.hn-screen')?.dataset.story === id,
    String(next.id),
  )
  await b.waitForFunction(
    (id) => document.querySelector('.hn-screen')?.dataset.story === id,
    String(next.id),
  )
  const following = await latest(b)
  console.log('Handoff offset', following.start - item.end, 'ms', following.duration, following.skip)
  assert.ok(Math.abs(following.start - item.end) < 330)
  assert.equal(following.skip, 0)
  await click(b, 'Pause')
  await b.waitForTimeout(1450)
  await click(b, 'Play')
  await b.waitForFunction(() => window.scheduled.at(-1)?.skip > 1)
  assert.ok(Math.abs((await latest(b)).start - item.end) < 330)
  await click(b, 'Hold broadcast')
  await b.locator('dialog a').waitFor()
  await click(b, 'Back to live')
  await click(b, 'Preset 2 Deep Blue')
  await b.locator('h1').waitFor()
  assert.equal(await b.locator('.hn-screen').count(), 0)
  assert.ok(await b.evaluate(() => document.body.scrollWidth <= innerWidth))
  assert.deepEqual(errors, [])
  console.log('Both receivers aired the winner, resumed at the live offset, and changed stations.')
} finally {
  await browser.close()
}
