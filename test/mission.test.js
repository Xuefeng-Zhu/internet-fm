import test from 'node:test'
import assert from 'node:assert/strict'
import moon from '../src/moon.json' with { type: 'json' }
import relay from '../src/relay.json' with { type: 'json' }
import { mission, outcome } from '../src/mission.js'
import { tune, createRun, advance, commit, keysFor, requestFor } from '../src/expedition.js'
import { adventure, episodeEstimate, personalize } from '../server/adventure.js'
import { reserve } from '../server/limits.js'

const spec = mission(moon.code)
const locked = () => ({ ...tune(createRun('Moon Rescue', moon), 2, 1), path: 'Morse' })
test('OpenUI expressions determine unlock, input coupling, goals and dispatch', () => {
  const sonar = mission(
    moon.code
      .replace('Wave', 'Radar')
      .replace('== 2', '== 3')
      .replace('Signal', 'Depth')
      .replace('Voice', 'Dive'),
  )
  assert.equal(spec.at(2, 0).open, true)
  assert.equal(sonar.at(2, 0).open, false)
  assert.equal(sonar.at(3, 0).open, true)
  assert.equal(sonar.at(3, 0).ready, false)
  assert.equal(sonar.at(3, 1).ready, true)
  assert.throws(() => outcome(sonar, { path: 'Voice', dial: 3, mode: 1 }, 100))
  for (const invalid of ['level >= 104', 'level >= $other', 'load()'])
    assert.throws(() => mission(moon.code.replace('level >= 72', invalid)))
  assert.throws(() => mission(moon.code.replace('Dispatch', 'Run')))
  assert.throws(() => mission(moon.code.replace('22 *', '0 *')))
})
test('Same choice, different result, adaptive second mission and controls', async () => {
  const run = locked(),
    off = tune(run, 0, 1)
  assert.ok(off.open)
  assert.equal(commit(off), off)
  const low = commit(tune(off, 2, off.mode))
  const high = commit(tune(run, 2, 0))
  assert.deepEqual(low.result, relay.result)
  assert.equal(high.result.energy, 80)
  assert.equal(commit(low), low)
  const adapt = (result) =>
    personalize(relay.chapter, result, async () => ({
      output: 'Boost selected, 96% charge remaining. Key the message.',
    }))
  const a = await adapt(low.result),
    b = await adapt(high.result)
  assert.match(a.line, /^Morse received on Boost\. 8 percent charge left\./)
  assert.match(b.line, /^Morse received on Eco\. 80 percent charge left\./)
  assert.doesNotMatch(a.line, /96/)
  const live = await personalize(relay.chapter, low.result, async () => ({
    output: 'Key the beacon before the rover disappears.',
  }))
  assert.match(live.line, /8 percent charge left\. Key the beacon/)
  const silent = await personalize(relay.chapter, low.result, async () => {
    throw Object.assign(Error(), { name: 'ProviderUnavailable' })
  })
  assert.equal(silent.line, a.line)
  assert.ok(mission(a.code).target < mission(b.code).target)
  assert.equal(keysFor(mission(a.code), 8).length, 3)
  assert.equal(keysFor(mission(b.code), 80).length, 4)
  const tuned = tune(advance(low, a, 'Live'), 3, 1)
  assert.equal(commit(tuned, true), tuned)
  assert.ok(commit({ ...tuned, pulses: 3 }, true).complete)
})
test('Long session, last four decisions, no fixed chapter limit or double spend', () => {
  let run = createRun('Radio', moon)
  for (let i = 1; i <= 40; i++) {
    const r = commit({ ...tune(run, 2, 0), path: 'Voice' })
    assert.ok(!r.ended)
    assert.equal(commit(r), r)
    run = advance(r, moon, 'Test')
    assert.equal(run.energy, r.result.energy)
    assert.equal(run.round, i + 1)
    assert.equal(run.history.length, Math.min(4, i))
  }
})
function ledger() {
  let map = new Map()
  return {
    load: async (key) => structuredClone(map.get(key)),
    save: async (key, data, etag) => {
      if (map.get(key)?.etag !== etag) return false
      map.set(key, { etag: (etag || 0) + 1, data })
      return true
    },
  }
}
test('Holds consume one available slot, expire and never count twice across UTC days', async () => {
  const db = ledger(),
    now = 86400000
  const use = (method, id, at = now) => reserve('visitor', method, id, db, at)
  for (let n = 0; n < 3; n++) assert.equal(await use('show', n), 'ok')
  assert.deepEqual((await Promise.all([use('prepare', 'x'), use('prepare', 'x')])).sort(), [
    'duplicate',
    'ok',
  ])
  assert.equal(await use('show', 4), 'visitor')
  assert.equal(await use('resolve', 'x'), 'ok')
  assert.equal(await use('resolve', 'x'), 'duplicate')
  assert.equal(await use('show', 4, now * 2), 'ok')
  assert.equal(await use('prepare', 'y', now * 2), 'ok')
  for (let n = 1; n <= 3; n++) assert.equal(await use('show', n, now * 2 + 600001), 'ok')
  assert.equal(await use('resolve', 'y', now * 2 + 600001), 'visitor')
  for (let n = 0; n < 29; n++)
    assert.equal(await reserve('guest' + n, 'show', 'z', db, now * 3), 'ok')
  assert.equal(await use('prepare', 'z', now * 3), 'daily')
})
test('Draft, streaming chapter, dropped connection, cached recording and replay are idempotent', async () => {
  const files = new Map(),
    calls = []
  const db = {
    get: (k) => files.get(k),
    put: (k, v) => files.set(k, structuredClone(v)),
    lock: () => true,
  }
  const deps = {
    claim: async () => {
      calls.push('claim')
      return 'ok'
    },
    db,
    report: () => {},
    publish: (p) => {
      calls.push(p.result.energy)
    },
    design: async () => relay.chapter,
    adapt: async (draft) => draft,
    speak: async () => {
      calls.push('voice')
      return { mp3: 'sample' }
    },
  }
  const run = locked(),
    req = (phase) => requestFor(run, phase, episodeEstimate)
  assert.ok((await adventure(req('prepare'), { ...deps, claim: () => 'daily' })).quota)
  assert.ok((await adventure(req('prepare'), deps)).draft)
  assert.ok((await adventure(req('prepare'), deps)).cached)
  const next = req('resolve')
  assert.ok((await adventure({ ...next, replayOnly: true }, deps)).pending)
  assert.equal((await adventure(next, deps)).mp3, 'sample')
  assert.equal((await adventure(next, deps)).cached, true)
  assert.deepEqual(calls, ['claim', 'claim', 8, 'voice'])
  const fresh = requestFor(createRun('Ocean'), 'start', episodeEstimate)
  const silent = await adventure(fresh, {
    ...deps,
    publish: () => {},
    speak: () => {
      throw Error()
    },
  })
  assert.ok(silent.silent && silent.chapter.line)
})
