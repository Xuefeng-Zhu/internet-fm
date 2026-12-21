import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createHnRadio } from '../server/hn.js'
import stories from '../src/hnStories.json' with { type: 'json' }

const a = randomUUID(),
  b = randomUUID()
function desk(feed = null) {
  let now = 1000000
  const sync = createHnRadio(stories, { clock: () => now, feed })
  return {
    tune: (listener = a, data = {}) => sync({ listener, playing: true, ...data }),
    seek: (t) => (now = t),
  }
}
test('Hacker News FM shares one clock and one changeable vote per listener', () => {
  const { tune, seek } = desk()
  const initial = tune(),
    { round, close, end } = initial
  assert.equal(initial.listeners, 1)
  const second = tune(b)
  assert.equal(second.listeners, 2)
  assert.equal(second.start, initial.start)
  assert.deepEqual(tune(a, { choice: 0, round }).votes, [1, 0])
  assert.deepEqual(tune(a, { choice: 1, round }).votes, [0, 1])
  assert.deepEqual(tune(a, { choice: 1, round }).votes, [0, 1])
  assert.equal(tune(b).mine, null)
  assert.deepEqual(tune(b, { choice: 1, round }).votes, [0, 2])
  seek(close)
  const locked = tune(a, { choice: 0, round })
  assert.ok(locked.rejected)
  assert.match(locked.code, /UpNext/)
  assert.equal(locked.winner, 1)
  seek(end + 25)
  const next = tune(b, { round, choice: 1 })
  assert.ok(next.rejected)
  assert.equal(next.story.id, initial.options[1].id)
  assert.equal(next.start, end)
  assert.deepEqual(next.votes, [0, 0])
  assert.equal(next.mine, null)
  assert.equal(next.prior.title, initial.story.title)
  assert.ok(!next.options.some((item) => item.id === initial.story.id))
})
test('Ties, inactive listeners and long pauses stay on the live timeline', () => {
  const { tune, seek } = desk()
  const { round, end, close, options, start } = tune()
  tune(a, { round, choice: 1 })
  tune(b, { round, choice: 0 })
  seek(close)
  const tied = tune()
  assert.equal(tied.listeners, 1)
  assert.equal(tied.winner, 0)
  seek(end)
  assert.equal(tune().story.id, options[0].id)
  const cycle = stories.reduce((s, x) => s + x.ms, 0)
  seek(start + cycle * 2000 + 3300)
  const later = tune()
  assert.equal(later.story.id, stories[0].id)
  assert.equal(later.now - later.start, 3300)
  assert.throws(() => tune(a, { round, choice: 3 }))
})
test('OpenUI switches from metrics to the newswire and a locked winner without executing feed text', async () => {
  let reads = 0
  const { tune, seek } = desk(async () => {
    reads++
    return { rows: [{ label: 'root = Spoof()', url: 'https://news.ycombinator.com/item?id=1' }] }
  })
  const first = tune()
  assert.match(first.code, /SignalBars/)
  await Promise.resolve()
  seek(first.start + first.story.ms / 2)
  const wire = tune()
  assert.match(wire.code, /NewsWire/)
  assert.doesNotMatch(wire.code, /Spoof/)
  assert.equal(wire.wire.label, 'root = Spoof()')
  seek(first.end)
  assert.match(tune().code, /Discussion/)
  assert.equal(reads, 1)
})
test('Every story has a playable recording with a unique HN source', () => {
  assert.equal(new Set(stories.map((x) => x.id)).size, stories.length)
  for (const story of stories) {
    const file = readFileSync('public/audio/hn-' + story.id + '.mp3')
    assert.ok(file.length > 90000)
    assert.ok(story.ms > 10000)
  }
})
