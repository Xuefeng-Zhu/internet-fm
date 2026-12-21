// Explicit opt-in. Each selected flow can spend Monid credits.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
if (!process.argv.includes('--paid')) throw Error('Pass --paid to generate a real recording')
const base = process.env.RADIO_URL || 'http://127.0.0.1:4217/'
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
async function page(url = base) {
  const p = await browser.newPage()
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(13000)
  await p.goto(url, { waitUntil: 'networkidle' })
  return p
}
const click = (p, name) => p.getByRole('button', { name, exact: true }).click()
async function produce(p, method, action) {
  const response = p.waitForResponse((r) => r.url().endsWith('/api/' + method), { timeout: 245000 })
  await action()
  const r = await response
  const records = (await r.text())
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x))
  const { show, error } = records.at(-1)
  console.log(
    method,
    r.status(),
    records.map((x) => x.point?.step).filter(Boolean),
    error || show?.title,
  )
  assert.ok(show, error)
  console.log(
    show.source,
    show.host,
    show.scene,
    show.recording.model,
    show.game.type,
    show.cached ? 'replay' : show.trace?.map((x) => x.cost).filter(Number.isFinite),
  )
  assert.equal(show.recording.model, 'speech-2.8-turbo')
  assert.ok(show.mp3.length > 10000)
  assert.ok(!show.recording.id && !show.receipts?.some((x) => x.id))
  return show
}
const playing = async (p) => {
  await p.locator('.lab-screen, .status:has-text("ON AIR")').first().waitFor()
  if (await p.locator('.lab-screen').count()) await click(p, 'Back to station')

  await p.locator('.status').filter({ hasText: 'ON AIR' }).waitFor()
  await p.waitForFunction(() => parseFloat(document.querySelector('.progress i').style.width) > 2)
}
async function share(p, show) {
  await playing(p)
  await p.locator('.guide').getByText('Share tape').click()
  const link = await p.locator('dialog input').inputValue()
  assert.equal(link, base + '?tape=' + show.tape)
  await p.locator('.sleeve img').evaluate((el) => el.decode())
  console.log('Shared', link, show.sleeve)
  const receiver = await page(link)
  if (show.lang) {
    await receiver.locator('.lab-screen').waitFor()
    await click(receiver, 'Back to station')
  }
  await receiver.locator('h1').filter({ hasText: show.title }).waitFor()
  await click(receiver, 'Play')
  await playing(receiver)
  await click(receiver, show.game.type === 'Choice' ? 'On-air quiz' : 'Range test')
  if (show.game.type === 'Choice')
    await receiver.locator('.answers button').nth(show.game.answer).click()
  else await receiver.locator('.gauge input').fill(String(show.game.answer))
  await click(receiver, 'Lock in')
  await receiver.getByText('Tape collected!').waitFor()
  console.log('Independent playback and challenge passed.')
}
try {
  const p = await page()
  if (process.argv.includes('--live')) {
    const name = process.env.CHANNEL || 'Weird Internet'
    const tune = async (p) => {
      await click(p, 'Live channels')
      return produce(p, 'live', () => p.locator('.desks button').filter({ hasText: name }).click())
    }
    const show = await tune(p)
    await share(p, show)
    const replay = await tune(await page())
    assert.equal(replay.tape, show.tape)
    assert.ok(replay.cached)
  } else if (process.argv.includes('--ask')) {
    await click(p, 'Preset 2 Deep Blue')
    await click(p, 'Play')
    await playing(p)
    await click(p, 'Hold broadcast')
    await click(p, 'Ask the host')
    await p.locator('dialog input').fill('Why do humpback whales sing?')
    const reply = await produce(p, 'ask', () => click(p, 'Ask Atlas'))
    assert.equal(reply.host, 'Atlas')
    assert.ok(!reply.tape)
    await p.waitForFunction(() => document.querySelector('audio')?.currentTime > 0)
    await click(p, 'Quiz')
    await p.locator('.reply .confirm').waitFor()
    await click(p, '▶ Resume Deep Blue')
    await playing(p)
    console.log('Spoken reply and resumed playback passed.')
  } else {
    await click(p, 'New station')
    await p
      .locator('form input:not([type=checkbox])')
      .fill(process.env.TOPIC || 'What makes volcanoes erupt?')
    const show = await produce(p, 'monid', () => p.locator('form button.action').click())
    await share(p, show)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
