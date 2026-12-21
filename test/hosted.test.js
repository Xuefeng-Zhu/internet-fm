import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handler } from '../api/[method].js'
import { reserve } from '../server/limits.js'
import { estimates } from '../server/shows.js'

const post = {
  url: '/api/monid',
  method: 'POST',
  headers: {
    host: 'radio.test',
    origin: 'https://radio.test',
    'x-radio': 'create',
    'content-type': 'application/json',
  },
  body: { topic: 'Meteor showers', estimate: estimates.monid },
}
const invoke = async (run, req = post) => {
  const response = {
    code: 200,
    status(code) {
      this.code = code
      return this
    },
    json(data) {
      this.data = data
    },
    setHeader() {},
  }
  await run(req, response)
  return response
}
test('Only valid, same-origin requests reserve quota. No private IDs in the result', async () => {
  let attempts = 0
  const run = handler({
    enabled: true,
    claim: async () => {
      attempts++
      return 'ok'
    },
    setup: async () => null,
    produce: async () => ({
      station: {
        recording: { id: 'private', cost: 0.01 },
        receipts: [{ id: 'private', cost: 0.008 }],
      },
      bytes: Buffer.from('audio'),
    }),
  })
  assert.equal(
    (await invoke(run, { ...post, headers: { ...post.headers, origin: 'https://other.example' } }))
      .code,
    403,
  )
  assert.equal((await invoke(run, { ...post, body: { ...post.body, topic: ' ' } })).code, 400)
  assert.equal(attempts, 0)
  const result = await invoke(run)
  assert.equal(attempts, 1)
  assert.deepEqual(result.data, {
    mp3: Buffer.from('audio').toString('base64'),
    receipts: [{ cost: 0.008 }],
    recording: { cost: 0.01 },
  })
})
test('A quota failure prevents any provider request', async () => {
  let called = false
  const run = handler({
    enabled: true,
    claim: async () => 'daily',
    setup: () => {
      called = true
    },
  })
  assert.equal((await invoke(run)).code, 429)
  assert.equal(called, false)
})
test('Parallel claims cannot spend twice. Limits are per UTC day and shared across visitors.', async () => {
  const map = new Map()
  const db = {
    load: async (k) => structuredClone(map.get(k)),
    save: async (k, data, etag) => {
      if (map.get(k)?.etag !== etag) return false
      map.set(k, { data, etag: String(data.attempts.length) })
      return true
    },
  }
  const claim = (visitor, n, now = 0) => reserve(visitor, 'monid', 'question ' + n, db, now)
  assert.deepEqual((await Promise.all([claim('visitor', 1), claim('visitor', 1)])).sort(), [
    'duplicate',
    'ok',
  ])
  for (let n = 2; n <= 4; n++) assert.equal(await claim('visitor', n), 'ok')
  assert.equal(await claim('visitor', 5), 'visitor')
  for (let n = 0; n < 26; n++) assert.equal(await claim('another ' + n, n), 'ok')
  assert.equal(await claim('brand new', 0), 'daily')
  assert.equal(await claim('visitor', 1, 86400000), 'ok')
  assert.ok(!JSON.stringify([...map.values()]).includes('question '))
})

const personalRequest = (token, topic = 'Comets') => ({
  ...post,
  headers: { ...post.headers, authorization: 'Bearer ' + token },
  body: { ...post.body, topic, personalKey: true, share: true },
})

test('Concurrent personal keys stay request-scoped through recording and artwork, outside free quota', async (t) => {
  const requests = []
  const archives = []
  let claims = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.ok(url.startsWith('https://api.monid.ai/v1/'))
    const { topic, stage } = JSON.parse(options.body)
    requests.push([topic, stage, options.headers.Authorization])
    return Response.json({ receipt: { cost: 0.0035 } })
  })
  const run = handler({
    enabled: true,
    claim: async () => {
      claims++
      return 'daily'
    },
    setup: async (_, topic, call) => call('inspect', { topic, stage: 'setup' }),
    produce: async (topic, _, id, { call }) => {
      await call('run', { topic, stage: 'record' })
      return {
        station: { title: topic, scene: 'sea', recording: { id: 'private', cost: 0.01 } },
        bytes: Buffer.from('audio'),
      }
    },
    illustrate: async (title, call) => call('run', { topic: title.split(' ')[0], stage: 'art' }),
    save: async (data) => {
      archives.push(data)
      return data
    },
  })
  const results = await Promise.all([
    invoke(run, personalRequest('listener-A', 'Mars')),
    invoke(run, personalRequest('listener-B', 'Earth')),
  ])
  assert.deepEqual(
    results.map((x) => x.code),
    [200, 200],
  )
  assert.equal(archives.length, 2)
  assert.doesNotMatch(JSON.stringify([archives, results]), /listener-|personalKey|private/)
  assert.equal(claims, 0)
  for (const [topic, id] of [
    ['Mars', 'A'],
    ['Earth', 'B'],
  ])
    assert.deepEqual(
      requests.filter(([name]) => name === topic),
      ['setup', 'record', 'art'].map((stage) => [topic, stage, 'Bearer listener-' + id]),
    )
  assert.equal((await invoke(run)).code, 429)
  assert.equal(claims, 1)
  assert.equal(requests.length, 6)
})

test('Missing, malformed, unsupported or declined personal credentials never use host credits', async (t) => {
  let attempts = 0,
    calls = 0
  const run = handler({
    enabled: true,
    claim: async () => {
      attempts++
      return 'daily'
    },
  })
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    calls++
    assert.equal(options.headers.Authorization, 'Bearer revoked')
    return new Response(null, { status: 401 })
  })
  const bad = personalRequest('revoked')
  for (const req of [
    { ...bad, headers: post.headers },
    { ...bad, body: post.body },
    { ...bad, url: '/api/adventure' },
    personalRequest('a b'),
    personalRequest(''),
  ])
    assert.equal((await invoke(run, req)).code, 400)
  assert.equal(calls, 0)
  const result = await invoke(run, bad)
  assert.match(result.data.error, /Monid declined/)
  assert.doesNotMatch(JSON.stringify(result.data), /revoked/)
  assert.equal(attempts, 0)
  assert.equal(calls, 1)
})
