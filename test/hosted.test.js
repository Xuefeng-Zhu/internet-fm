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
      station: { recording: { id: 'private', cost: 0.01 }, receipts: [{ id: 'private', cost: 0.008 }] },
      bytes: Buffer.from('audio'),
    }),
  })
  assert.equal(
    (await invoke(run, { ...post, headers: { ...post.headers, origin: 'https://other.example' } })).code,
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
