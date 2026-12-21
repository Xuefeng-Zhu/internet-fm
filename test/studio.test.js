import test from 'node:test'
import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { hidden, desks, hosts, secrets, customBand } from '../src/band.js'
import { band as gameBand } from '../src/gameBand.js'
import { presets } from '../src/stations.js'
import extras from '../src/extras.json' with { type: 'json' }
import { compile, selectScene, instruments } from '../src/program.js'
import { estimates, parseTopic } from '../server/shows.js'
import { handler } from '../api/[method].js'
import { hourKey, tapeId } from '../server/archive.js'
test('Midnight and five-preset requirements are independent. The band has no collisions.', () => {
  const ids = presets.map((p) => p.id)
  assert.equal(secrets([], 13).length, 4)
  assert.equal(secrets([...ids.slice(1), 'aurora'], 0).length, 5)
  assert.equal(secrets(ids, 0).length, 6)
  const band = [
    ...customBand,
    100,
    92.7,
    ...[...presets, ...hidden, ...desks, ...gameBand].map((s) => s.freq),
  ]
  assert.equal(band.length, new Set(band).size)
  for (const s of hidden) {
    assert.equal(extras[s.id].recording.voice, hosts[s.host].voice)
    assert.ok(statSync('public/audio/' + s.id + '.mp3').size > 20000)
    assert.ok(s.choices[s.answer])
  }
  for (const x of Object.values(extras)) assert.ok(statSync('public' + x.sleeve).size > 20000)
})
test('OpenUI remaps the dial to each instrument and compiles HOLD and scanning', () => {
  for (const [scene, name] of Object.entries(instruments))
    assert.match(compile({ ...presets[0], scene }, 'explore'), new RegExp(name + '\\(100\\)'))
  for (const [word, scene] of [
    ['Mars', 'space'],
    ['Magma', 'volcano'],
    ['Ancient Rome', 'history'],
  ])
    assert.equal(selectScene(word), scene)
  assert.match(compile(presets[0], 'hold'), /Hold\(\)/)
  assert.match(compile(presets[0], 'scan'), /Scanner\(\)/)
})
test('Only known channels can make a new edition. Tape lookup accepts archive IDs.', () => {
  assert.equal(parseTopic('live', { topic: 'arbitrary', estimate: estimates.live }), null)
  assert.equal(parseTopic('artwork', { topic: 'anything', estimate: estimates.artwork }), null)
  assert.equal(tapeId('hour-world-1'), false)
  assert.equal(tapeId(crypto.randomUUID()), true)
  assert.notEqual(hourKey('odd', 0), hourKey('odd', 3600000))
})
test('A streamed edition has real stage reports. Replays skip quota and all provider calls.', async () => {
  let archive,
    claims = 0
  const run = handler({
    enabled: true,
    claim: async () => {
      claims++
      return 'ok'
    },
    readEdition: async () => archive,
    acquire: async () => true,
    setup: async () => null,
    produce: async (topic, local, id, { report, host, desk }) => {
      assert.equal(host, desks[0].host)
      assert.equal(desk.id, 'world')
      report('voice', 'Recording', 0.01)
      return {
        station: { ...presets[0], recording: { id: 'private', cost: 0.01 } },
        bytes: Buffer.from('mp3'),
      }
    },
    illustrate: async () => null,
    save: async (data) => (archive = { ...data, tape: crypto.randomUUID() }),
  })
  async function listen() {
    const events = []
    await run(
      {
        url: '/api/live',
        method: 'POST',
        headers: {
          host: 'fm.test',
          origin: 'https://fm.test',
          'content-type': 'application/json',
          'x-radio': 'create',
          accept: 'application/x-ndjson',
        },
        body: { topic: 'world', estimate: estimates.live },
      },
      { setHeader() {}, write: (line) => events.push(JSON.parse(line)), end() {} },
    )
    return events
  }
  const events = await listen()
  assert.ok(events.some((e) => e.point?.step === 'render'))
  assert.equal(events.at(-1).show.recording.id, undefined)
  const replay = await listen()
  assert.equal(replay.at(-1).show.tape, archive.tape)
  assert.equal(replay.at(-1).show.cached, true)
  assert.equal(claims, 1)
})

import { decodeShow } from '../server/live.js'
test('Model commentary can wrap a valid station. Broken JSON uses a real source only for listening games.', () => {
  const sources = [
    { excerpt: 'The expedition counted 76 deep sea corals near an underwater volcanic ridge.' },
  ]
  const good = {
    title: 'Dive',
    script: sources[0].excerpt,
    source: 0,
    game: { type: 'Choice', question: 'How many?', choices: ['76', '36', '66'], answer: 0 },
  }
  assert.deepEqual(
    decodeShow('Here is the show.\n' + JSON.stringify(good) + '\nEnjoy.', sources),
    good,
  )
  const excerpt = decodeShow('{invalid', sources)
  assert.equal(excerpt.excerptEdition, true)
  assert.equal(excerpt.game.choices[excerpt.game.answer], '76')
  assert.ok(excerpt.script.includes(sources[0].excerpt))
  assert.throws(() => decodeShow('broken', sources, { question: 'Which corals?' }))
  assert.throws(() => decodeShow('broken', []))
})
