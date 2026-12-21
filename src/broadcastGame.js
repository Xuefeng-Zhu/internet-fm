import { checkProgram, compose } from './gameProgram.js'

export const broadcastModes = { Tune: ['missing'], Match: ['missing'], Timeline: ['airplay'] }
const names = { Tune: 'Lost Signal', Match: 'Fill the Gaps', Timeline: 'Rewind the Tape' }
const orders = [
  [1, 2, 0],
  [2, 0, 1],
  [1, 0, 2],
  [2, 1, 0],
  [0, 2, 1],
]
const skip = new Set(
  (
    'the a an are have has should can could your what how many just turn dial listening ' +
    'take this that when where which with without their there about here from into through across ' +
    'over under between after before like still while around comes welcome tonight listen again then ' +
    'those these all now out and for our you would will they who first last lets true ready find most internet follow together seems leaving dropping actually away hundred transmission moment full call aboard did look closely brings bring'
  ).split(' '),
)

// Use positions in the original script, never model-generated answers or HTML.
function words(text) {
  const parts = new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)
  return Array.from(parts)
    .filter((p) => p.isWordLike)
    .map(({ segment, index }) => {
      const key = segment.toLowerCase()
      const weight =
        skip.has(key) || /^(you|we|it|let|that|there)['’]/i.test(key)
          ? -10
          : Math.min(segment.length, 10) +
            (/^\p{Lu}/u.test(segment) ? 3 : 0) +
            (/\d/.test(segment) ? 10 : 0)
      return { word: segment, key, index, end: index + segment.length, weight }
    })
}
function excerpt(text, w, start, end, limit = 61) {
  const before = text.slice(start, w.index),
    after = text.slice(w.end, end)
  let prefix = before.split(/[.!?。！？]\s*/u).at(-1)
  prefix = prefix.trimStart()
  let suffix = after.match(/^[^.!?。！？]*[.!?。！？]?/u)[0]
  suffix = suffix.trimEnd()
  const budget = Math.max(10, limit - w.word.length)
  const right = Math.max(Math.floor(budget * 0.46), budget - prefix.length)
  const left = Math.max(budget - right, budget - suffix.length)
  if (prefix.length > left) prefix = '…' + prefix.slice(-left).replace(/^\S{1,12}\s/, '')
  if (suffix.length > right) suffix = suffix.slice(0, right).replace(/\s\S{1,12}$/, '') + '…'
  return {
    prefix,
    suffix,
    quote: prefix + w.word + suffix,
    blank: prefix + '____' + suffix,
    word: w.word,
    index: w.index,
  }
}
export function broadcastFor(s, position = 0) {
  const text = s.script?.replace(/\s+/g, ' ').trim()
  if (!text) return null
  const full = words(text)
  const distinct = new Set(full.map((w) => w.key))
  if (distinct.size < 3) return null
  const tokens = full.filter((w) => w.word.length <= 20)
  const useful = tokens.filter(
    (w) =>
      w.weight >= 3 && !/^[a-z]{1,2}$/i.test(w.word) && (!/^[A-Z]/.test(w.word) || w.index > 0),
  )
  const pool = [useful, tokens, full].find((list) => new Set(list.map((w) => w.key)).size >= 3)
  return {
    show: s,
    id: 'broadcast-' + s.id,
    title: s.title,
    freq: s.freq,
    color: '#ffb870',
    broadcast: true,
    source: s.source || s.title,
    text,
    pool,
    modes: broadcastModes,
    anchor: Math.round(text.length * Math.max(0, Math.min(1, position))),
    at: Date.now(),
  }
}
function clues(station, round) {
  const { text, pool, anchor } = station
  const targets = [0, 0.34, 0.68].map((t) =>
    t === 0 && !round
      ? anchor
      : (anchor + Math.floor((t + round * 0.19) * text.length)) % text.length,
  )
  const picks = []
  for (const target of targets) {
    const available = pool.filter((w) => !picks.some((p) => p.key === w.key))
    function merit(w) {
      const sameSentence = picks.some(
        (p) => !/[.!?。！？]/u.test(text.slice(Math.min(p.end, w.end), Math.max(p.index, w.index))),
      )

      const gap = Math.min(...picks.map((p) => Math.abs(w.index - p.index)), text.length)
      const distance = Math.abs(w.index - target)
      return (
        w.weight -
        (sameSentence ? 18 : 0) -
        distance * 0.15 -
        Math.max(0, Math.min(38, text.length * 0.24) - gap)
      )
    }
    picks.push(available.reduce((a, b) => (merit(a) >= merit(b) ? a : b)))
  }
  // Even a one-sentence clipping can yield three distinct, non-overlapping fragments.
  const ordered = [...picks].sort((a, b) => a.index - b.index)
  const cuts = [0]
  for (let i = 1; i < ordered.length; i++) {
    const start = ordered[i - 1].end,
      end = ordered[i].index
    const between = text.slice(start, end)
    const punct = between.search(/[.!?。！？]/u)
    const middle = Math.floor(between.length / 2)
    const space = between.slice(middle).search(/\s/u)
    cuts.push(punct >= 0 ? start + punct + 1 : space >= 0 ? start + middle + space : end)
  }
  cuts.push(text.length)
  const excerpts = picks.map((w) => {
    const i = ordered.indexOf(w)
    return excerpt(text, w, cuts[i], cuts[i + 1])
  })
  if (new Set(excerpts.map((e) => e.quote)).size !== 3) {
    return picks.map((w) => excerpt(text, w, w.index, w.end))
  }
  return excerpts
}
export function broadcastRound(station, round = 0, options = {}) {
  const mode = options.mode || Object.keys(broadcastModes)[round % 3]
  const field = broadcastModes[mode]?.[0]
  const spec = checkProgram(
    options.code || compose(mode, field, names[mode], options.seconds),
    station,
  )
  const selected = clues(station, round)
  const seed = selected.reduce((a, c) => a + c.index, round)
  const sequence = [...selected].sort((a, b) => a.index - b.index)
  const rowOrder = orders[seed % orders.length]
  const entries = spec.mode === 'Timeline' ? rowOrder.map((i) => sequence[i]) : selected
  const labels = entries.map((entry) => {
    if (spec.mode === 'Timeline') return entry.quote
    const ambiguous =
      !/[\p{L}\p{N}]/u.test(entry.blank) ||
      entries.some((e) => e !== entry && e.blank === entry.blank)
    return ambiguous
      ? 'Word ' + (words(station.text.slice(0, entry.index)).length + 1) + ' · ' + entry.blank
      : entry.blank
  })
  const choices = [...entries].sort((a, b) => a.word.localeCompare(b.word)).map((c) => c.word)
  const correct =
    spec.mode === 'Timeline'
      ? sequence.map((c) => entries.indexOf(c))
      : entries.map((c) => choices.indexOf(c.word))
  return {
    ...spec,
    origin: options.code ? 'Live AI' : 'On device',
    station: station.id,
    at: station.at,
    round,
    labels,
    id: station.id + '-' + round + '-' + spec.mode,
    broadcast: true,
    entries,
    correct,
    choices,
  }
}
export function scoreBroadcast(game, input) {
  const { mode, field, correct, entries } = game
  const single = mode === 'Tune'
  const hits = single
    ? Number(input === correct[0])
    : correct.filter((v, i) => v === input[i]).length
  const values = entries.map((e, i) =>
    mode === 'Timeline' ? '#' + (correct.indexOf(i) + 1) : e.word,
  )
  return {
    mode,
    field,
    correct,
    input,
    values,
    score: Math.round((100 * hits) / (single ? 1 : 3)),
    detail: single
      ? hits
        ? 'Signal restored!'
        : 'Listen for “' + values[0] + '”'
      : hits + ' of 3 ' + (mode === 'Timeline' ? 'in place' : 'matched'),
  }
}
