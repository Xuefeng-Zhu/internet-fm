import test from 'node:test'
import assert from 'node:assert/strict'
import { band } from '../src/gameBand.js'
import { checkProgram, compose, extractProgram } from '../src/gameProgram.js'
import { makeBoard, buildRound, scoreGame } from '../server/radioGames.js'
import { deal, rowsFrom } from '../server/gameData.js'

const [hn, , earth, , time] = band
const rows = [20, 90, 50].map((points, i) => ({
  points,
  comments: points + 1,
  label: 'Headline ' + i,
  url: 'https://example.org/' + i,
}))
const feed = { id: 'hn', key: 'sample', rows }
test('Every playable station and field passes the OpenUI parser', () => {
  for (const s of band) {
    for (const [mode, fields] of Object.entries(s.modes))
      for (const field of fields) {
        const spec = makeBoard(s, mode, field)
        assert.equal(spec.field, field)
        assert.equal(spec.mode, mode)
        assert.equal(makeBoard(s, mode, field, 30).seconds, 30)
      }
  }
})
test('A live remix can only use allowed controls, progress bindings and fields', () => {
  const code = compose('Predict', 'comments', 'Thread Rush', 30)
  assert.equal(extractProgram({ text: '~~~\n' + code + '\n~~~' }, hn).seconds, 30)
  assert.throws(() => checkProgram(code, earth))
  for (const variant of [
    code.replace('30', '999'),
    code.replace('Predict', 'Other'),
    code.replace('100', '50'),
    code.replace('comments', 'depth'),
    code + '\nbonus = Score(100)',
  ])
    assert.throws(() => checkProgram(variant, hn))
})
test('Remixes share one frozen deal. The public board omits the answer key', () => {
  const rank = buildRound(feed, 0, makeBoard(hn, 'Rank', 'points'))
  const timed = buildRound(feed, 0, makeBoard(hn, 'Allocate', 'points'))
  assert.deepEqual(timed.labels, rank.labels)
  assert.equal(timed.edition, rank.edition)
  assert.notEqual(timed.id, rank.id)
  assert.equal(timed.seconds, 45)
  assert.equal(rank.values, undefined)
  assert.equal(rank.urls, undefined)
  const paired = buildRound(feed, 0, makeBoard(hn, 'Match', 'comments'))
  const drawn = deal(feed, 0)
  const answers = drawn.map((r) => paired.choices.indexOf(r.comments))
  assert.equal(scoreGame(paired, drawn, answers).score, 100)
  assert.throws(() => scoreGame(paired, drawn, [1, 1, 1]))
})
test('Rank, split, date, prediction and distance score from the source', () => {
  const score = (s, m, f, r, a) => scoreGame(makeBoard(s, m, f), r, a).score
  assert.equal(score(hn, 'Rank', 'points', rows, [1, 2, 0]), 100)
  assert.equal(score(hn, 'Rank', 'points', rows, [1, 0, 2]), 67)
  assert.equal(score(hn, 'Allocate', 'points', rows, [10, 50, 40]), 70)
  assert.throws(() => score(hn, 'Allocate', 'points', rows, [10, 50, 30]))
  assert.equal(score(hn, 'Predict', 'points', rows, 20), 100)
  assert.throws(() => score(hn, 'Predict', 'points', rows, Infinity))
  assert.equal(
    score(
      time,
      'Timeline',
      'year',
      rows.map((r) => ({ year: 1900 + r.points })),
      [0, 2, 1],
    ),
    100,
  )
  const map = [{ epicenter: [179, 10] }, { epicenter: [20, 0] }, { epicenter: [5, 5] }]
  assert.equal(score(earth, 'Locate', 'epicenter', map, [-180, 10]), 100)
  assert.throws(() => score(earth, 'Locate', 'epicenter', map, [403, 0]))
})
test('Feed parsing retains source rank when items are filtered', () => {
  const results = ['', '.A', 'B', 'C'].map((name) => ({
    name,
    artistName: name,
    url: 'https://example.org',
  }))
  const songs = rowsFrom('songs', JSON.stringify({ feed: { results } }))
  assert.deepEqual(
    songs.map((r) => r.position),
    [2, 3, 4],
  )
  assert.throws(() => rowsFrom('launch', 'No feed'))
})

import { broadcastFor, broadcastRound, scoreBroadcast } from '../src/broadcastGame.js'
import { presets } from '../src/stations.js'
import { hidden } from '../src/band.js'
import pendulum from '../src/pendulum.json' with { type: 'json' }

test('Listening games use real words, distinct fragments and the original frequency', () => {
  for (const show of [
    ...presets,
    ...hidden,
    pendulum,
    { id: 'clip', script: 'Three fresh lemons rolled down the little river at sunrise.' },
    { id: 'news', script: '今晚的海风吹过码头，灯塔的微光照亮了海面。渔船驶回港口。' },
    { id: 'short', script: 'Cedar forest path' },
  ]) {
    for (const position of [0, 0.5, 1]) {
      const station = broadcastFor(show, position)
      assert.equal(station.freq, show.freq)
      for (const mode of ['Tune', 'Timeline', 'Match']) {
        const board = broadcastRound(station, 0, { mode })
        assert.equal(new Set(board.labels).size, 3, show.id + ' ' + mode)
        for (const entry of board.entries) {
          assert.equal(station.text.slice(entry.index, entry.index + entry.word.length), entry.word)
          assert.ok(station.text.includes(entry.quote.replace(/^…|…$/g, '')))
        }
        const answer = mode === 'Tune' ? board.correct[0] : board.correct
        assert.equal(scoreBroadcast(board, answer).score, 100)
        if (mode === 'Tune') assert.equal(scoreBroadcast(board, (answer + 1) % 3).score, 0)
        if (mode === 'Timeline') {
          const offsets = answer.map((i) => board.entries[i].index)
          assert.deepEqual(
            offsets,
            [...offsets].sort((a, b) => a - b),
          )
          assert.notDeepEqual(answer, [0, 1, 2])
        }
      }
    }
  }
})
test('Playback position shifts the first clue. A remix reuses the selected fragments.', () => {
  const early = broadcastRound(broadcastFor(presets[0]))
  const show = broadcastFor(presets[0], 0.5)
  const later = broadcastRound(show)
  assert.notEqual(early.entries[0].index, later.entries[0].index)
  const spec = compose('Timeline', 'airplay', 'Static Rush', 30)
  const remixed = broadcastRound(show, 0, { code: spec })
  assert.equal(remixed.seconds, 30)
  assert.deepEqual(
    remixed.entries.map((x) => x.index).sort(),
    later.entries.map((x) => x.index).sort(),
  )
  assert.throws(() =>
    broadcastRound(show, 0, { code: compose('Locate', 'epicenter', 'Wrong source') }),
  )
  assert.equal(broadcastFor({ script: 'echo echo echo' }), null)
})
