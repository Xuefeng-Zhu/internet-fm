import { randomUUID } from 'node:crypto'
import { editionFor } from './gameData.js'

// Only trusted component names and numeric values enter the program. Text from HN
// is resolved by story ID in the component library, never parsed as OpenUI Lang.
export function airProgram({ story, options, votes, winner, phase, listeners }) {
  const { points, comments, id } = story
  const graphic =
    phase === 'wire'
      ? 'NewsWire("Front page")'
      : comments > points
        ? `Discussion(${comments}, ${points})`
        : `SignalBars(${points}, ${comments})`
  const ballot =
    winner == null
      ? `Ballot([${options.map((s) => s.id).join(', ')}], [${votes.join(', ')}])`
      : `UpNext(${options[winner].id}, ${votes[winner]}, ${votes[0] + votes[1]})`
  return [
    'root = Broadcast([station, story, pulse, poll])',
    `station = OnAir("Hacker News FM", 91.3, ${listeners})`,
    `story = Headline(${id})`,
    'pulse = ' + graphic,
    'poll = ' + ballot,
  ].join('\n')
}

export function createHnRadio(
  stories,
  { clock = Date.now, feed = () => editionFor('hn', null, true) } = {},
) {
  if (stories.length < 4 || stories.some((s) => !(s.ms > 5000))) throw Error('Incomplete HN reel')
  const queue = [...stories]
  const epoch = randomUUID()
  let start = null,
    turn = 0,
    prior,
    refreshAt = 0,
    latest
  const ballots = new Map(),
    audience = new Map()
  const totals = () => {
    const n = [0, 0]
    for (const vote of ballots.values()) n[vote]++
    return n
  }
  const end = () => start + queue[0].ms
  const round = () => epoch + '-' + turn
  function advance(now) {
    if (start == null) start = now
    while (now >= end()) {
      const [a, b] = totals()
      start = end()
      const outgoing = queue.shift()
      // In a tie the first title in rotation gets the slot.
      if (b > a) queue.push(queue.shift())
      queue.push(outgoing)
      prior = { id: outgoing.id, title: outgoing.title, a, b }
      turn++
      ballots.clear()
      // Skip whole unattended cycles without losing the station's time position.
      const cycle = queue.reduce((n, s) => n + s.ms, 0)
      const skip = Math.floor((now - start) / cycle)
      if (skip) {
        turn += skip * queue.length
        start += skip * cycle
        prior = { ...prior, a: 0, b: 0 }
      }
    }
  }
  function enrich(s) {
    const row = latest?.rows.find((r) => r.url.endsWith('=' + s.id))
    return row ? { ...s, points: row.points, comments: row.comments, at: latest.at } : s
  }
  return function sync({ listener, playing, choice, round: sending }) {
    const now = clock()
    if (!/^[a-f0-9-]{36}$/.test(listener) || (choice !== undefined && ![0, 1].includes(choice)))
      throw Error('Invalid listener or vote')
    advance(now)
    if (now >= refreshAt && feed) {
      refreshAt = now + 90000
      feed()
        .then((f) => {
          latest = f
        })
        .catch(() => {})
    }
    for (const [id, seen] of audience) if (now - seen > 5500) audience.delete(id)
    if (playing) audience.set(listener, now)
    else audience.delete(listener)
    const close = end() - 3200
    const locked = now >= close
    let rejected = false
    if (choice !== undefined) {
      if (sending !== round() || locked) rejected = true
      else ballots.set(listener, choice)
    }
    const votes = totals()
    const state = {
      now,
      round: round(),
      start,
      close,
      end: end(),
      prior,
      listeners: audience.size,
      story: enrich(queue[0]),
      options: queue.slice(1, 3).map(({ id, short, ms }) => ({ id, short, ms })),
      votes,
      mine: ballots.get(listener) ?? null,
      rejected,
      winner: locked ? Number(votes[1] > votes[0]) : null,
      phase: !locked && now - start > queue[0].ms * 0.43 && latest?.rows.length ? 'wire' : 'story',
    }
    if (state.phase === 'wire') {
      const rows = latest.rows.filter((x) => !x.url.endsWith('=' + queue[0].id))
      state.wire = { ...rows[turn % rows.length], at: latest.at, stale: !!latest.stale }
    }
    return { ...state, code: airProgram(state) }
  }
}
