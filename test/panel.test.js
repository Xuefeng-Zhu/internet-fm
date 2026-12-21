import test from 'node:test'
import assert from 'node:assert/strict'
import { validatePanel } from '../src/panel.js'
import { generatePanel } from '../server/panel.js'
import { reserve, loadLedger } from '../server/limits.js'
import { readFileSync } from 'node:fs'
import demo from '../src/pendulum.json' with { type: 'json' }
const code = demo.lang
test('Saved AI program round trips through the OpenUI parser with a reachable challenge', () => {
  const d = validatePanel(code)
  assert.equal(d.code, code)
  assert.equal(d.visual, 'Gauge')
  assert.equal(d.values[d.task.answer], 1)
  assert.ok(readFileSync('public' + demo.audio).length > 10000)
  assert.ok(!demo.recording.id)
})
test('Different model compositions use the same library without per-topic pages', () => {
  for (const statement of [
    'Chart("Speed", "km/h", [1,2,5])',
    'Bars("Gravity", "g", [0,1,2])',
    'Canvas("wave", "Signal", "mV", [2,4,6])',
    'Map(["Paris","Oslo","Rome"], [48,59,42], [2,10,12])',
  ]) {
    const x = code
      .replace(/view = .+/, 'view = ' + statement)
      .replace(/dial = .+/, 'dial = Timeline("Era", ["A","B","C"])')
    assert.ok(validatePanel(x))
    assert.match(
      validatePanel(x.replace(/tip = .+/, 'tip = Gauge("Speed","m/s",[3,4,5])')).visual,
      /\+ Gauge/,
    )
  }
})
test('Invalid OpenUI cannot publish a partial, disconnected or unplayable panel', () => {
  for (const bad of [
    code.replace('Gauge', 'Link'),
    code.replace('Gauge', 'Query'),
    code.replace('1.0, 2.0, 4.0', '1,2'),
    code.replace(', 1)', ', 9)'),
    code.replace('0.25, 1.0', '1.0, 1.0'),
    code.replace('String length', '$secret'),
    code + '\nother = Target("Bad", 0)',
    code.replace('dial, view', 'dial, dial'),
    code.replace('4.0', 'null'),
  ])
    assert.throws(() => validatePanel(bad))
})
test('Only the verified program passes through after a bad model output', async () => {
  const events = []
  let calls = 0
  const result = await generatePanel(
    { script: 'science' },
    async () => ({ output: { text: ++calls === 1 ? 'unknown' : code }, receipt: { cost: 0.00015 } }),
    () => {},
    (x) => events.push(x),
  )
  assert.deepEqual(events, [code])
  assert.equal(result.lang, code)
  assert.equal(result.receipts.length, 2)
})
test('Screen-only requests have two slots and count against the shared day limit', async () => {
  let data
  const db = {
    load: async () => data && { data: structuredClone(data) },
    save: async (_, x) => {
      data = x
      return true
    },
  }
  for (let i = 0; i < 2; i++) assert.equal(await reserve('guest', 'redesign', 'edit' + i, db, 0), 'ok')
  assert.equal(await reserve('guest', 'redesign', 'another', db, 0), 'edits')
  assert.equal(await reserve('guest', 'monid', 'fresh', db, 0), 'ok')
  assert.equal(data.attempts.length, 3)
})
test('Temporary provider failures share the validation retry budget and never retry a price error', async () => {
  let calls = 0
  const fail = () => {
    calls++
    throw Object.assign(Error('No output'), { name: 'ProviderRunFailed' })
  }
  const retry = await generatePanel({}, () =>
    calls ? { output: code, receipt: { cost: 0.00015 } } : fail(),
  )
  assert.equal(retry.lang, code)
  calls = 0
  assert.equal((await generatePanel({}, fail)).lang, undefined)
  assert.equal(calls, 2)
  calls = 0
  await assert.rejects(generatePanel({}, () => {
    calls++
    throw Error('Unexpected Monid quote')
  }), /quote/)
  assert.equal(calls, 1)
})
test('Conditional updates request the stored representation and fail closed without a strong version', async () => {
  const path = 'usage/example.json'
  const data = { attempts: Array.from({ length: 12 }, () => ({ visitor: 'v'.repeat(100) })) }
  const current = await loadLedger(path, async (_, options) => {
    assert.equal(options.useCache, false)
    assert.equal(options.headers['Accept-Encoding'], 'identity')
    return { blob: { etag: '"version"' }, stream: JSON.stringify(data) }
  })
  assert.deepEqual(current, { data, etag: '"version"' })
  for (const etag of ['', 'W/"version"']) {
    await assert.rejects(loadLedger(path, async () => ({ blob: { etag } })), /validator/)
  }
})
