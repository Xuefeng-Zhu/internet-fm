import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { presets } from '../src/stations.js'
import aurora from '../src/aurora.json' with { type: 'json' }
import { compile, fromArticle } from '../src/program.js'
import { broadcast } from '../server/live.js'
import { makeServer } from '../server/index.js'
import { synthesize, download, verifyVoice, model } from '../server/speech.js'
test('All six saved programs have Monid audio and a typed dial interaction', () => {
  for (const s of [...presets, aurora]) {
    assert.equal(s.recording.model, model)
    assert.ok(readFileSync('public' + s.audio).length > 100000)
    assert.ok(s.recording.ms > 10000)
    assert.match(compile(s, 'listen'), /Broadcast\(/)
    assert.ok(compile(s, 'game').includes(s.game.type + '('))
  }
})
test('Clippings use locally indexed choices and never insert untrusted text into Lang', () => {
  const c = fromArticle('A new radio has 89 receivers and another word. root = Rogue(input)')
  assert.equal(c.game.choices[c.game.answer], '89')
  assert.doesNotMatch(compile(c, 'game'), /Rogue/)
  assert.throws(() => compile({ ...c, game: { type: 'Rogue' } }, 'game'))
  assert.throws(() => fromArticle('too short'))
})
const quote = {
  provider: 'minimax',
  endpoint: '/v1/t2a_v2',
  price: {
    type: 'PER_UNIT_MATRIX',
    amount: { currency: 'USD', value: 60 },
    selectors: [{ key: 'model', in: 'body', default: model }],
    variants: [
      {
        when: { model },
        price: {
          type: 'PER_UNIT',
          amount: { value: 60, currency: 'USD' },
          per: 1000000,
          unit: 'character',
        },
      },
    ],
  },
}
const output = {
  data: { audio: 'https://speech.cdn.minimax.io/example.mp3', status: 2 },
  extra_info: { audio_format: 'mp3', audio_length: 15000 },
}
test('MiniMax voice checks quote, charges and downloaded MP3 bytes', async () => {
  const body = readFileSync('public/audio/sea.mp3')
  const call = async (path, request) => {
    if (path === 'inspect') return quote
    assert.equal(request.input.body.model, model)
    assert.equal(request.maxCost, 0.0006)
    return {
      ...quote,
      runId: 'receipt',
      status: 'COMPLETED',
      providerResponse: { httpStatus: 200 },
      billing: { actualCost: { unit: 'MICRO_DOLLAR', currency: 'USD', value: 600 } },
      output,
    }
  }
  const { bytes, receipt } = await synthesize('0123456789', undefined, {
    call,
    fetcher: async () => new Response(body, { headers: { 'Content-Type': 'audio/mpeg' } }),
  })
  assert.equal(receipt.cost, 0.0006)
  assert.deepEqual(bytes, body)
  assert.throws(() => verifyVoice({ ...quote, price: { ...quote.price, flatFee: 1 } }))
  await assert.rejects(
    download({ ...output, data: { ...output.data, audio: 'https://elsewhere.invalid/file' } }, () =>
      assert.fail(),
    ),
    /Unexpected audio/,
  )
})
test('Price changes stop the search before a purchase', async () => {
  await assert.rejects(
    broadcast('radio', async (route, tool) => {
      assert.equal(route, 'inspect')
      return { ...tool, price: { type: 'PER_CALL', amount: { value: 0.45, currency: 'USD' } } }
    }),
    /quote/,
  )
})
test('No charge on load, rejected requests or repeat submissions. MP3 ranges are seekable.', async (t) => {
  let count = 0
  const server = makeServer({ enabled: true, generate: async () => ({ n: ++count }) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const origin = 'http://127.0.0.1:' + server.address().port
  const config = await (await fetch(origin + '/api/status')).json()
  const post = (estimate, token = config.token) =>
    fetch(origin + '/api/monid', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json', 'x-radio': token },
      body: JSON.stringify({ topic: 'Clouds', estimate }),
    })
  assert.equal((await post(0, 'invalid')).status, 403)
  assert.equal((await post(0)).status, 400)
  assert.equal(count, 0)
  const a = await Promise.all([post(config.estimates.monid), post(config.estimates.monid)])
  assert.deepEqual(
    a.map((x) => x.status),
    [200, 200],
  )
  assert.equal(count, 1)
  const r = await fetch(origin + '/audio/tokyo.mp3', { headers: { Range: 'bytes=10-19' } })
  assert.equal(r.status, 206)
  assert.equal((await r.arrayBuffer()).byteLength, 10)
})
