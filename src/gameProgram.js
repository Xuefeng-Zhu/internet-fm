import { createParser, createLibrary, defineComponent, reactive } from '@openuidev/react-lang'
import { z } from 'zod'
import { formats } from './gameBand.js'

export function gameLibrary(views = {}) {
  const component = (name, props) =>
    defineComponent({ name, props: z.object(props), component: views[name] || (() => null) })
  const s = z.string(),
    n = z.number()
  const parts = [
    component('Prompt', { label: s }),
    ...Object.keys(formats).map((mode) =>
      component(mode, { metric: s, progress: reactive(z.number()) }),
    ),
    component('Meter', { label: s, value: n }),
    component('Sprint', { seconds: n, value: n }),
    component('Lock', { label: s, ready: z.boolean() }),
    component('Score', { points: n }),
    component('Reveal', { metric: s }),
    component('Encore', { label: s }),
  ]
  return createLibrary({
    root: 'GameBoard',
    components: [
      component('GameBoard', { parts: z.array(z.union(parts.map((p) => p.ref))) }),
      ...parts,
    ],
  })
}
const parser = createParser(gameLibrary().toJSONSchema())
const modes = Object.keys(formats)
export function checkProgram(code, station) {
  const error = () => {
    throw Error('Invalid game program')
  }
  if (typeof code !== 'string' || code.length > 640) error()
  const lines = code.split('\n').map((l) => l.trim())
  if (
    lines.length !== 6 ||
    !/^root\s*=\s*GameBoard\(\[\s*intro\s*,\s*play\s*,\s*meter\s*,\s*lock\s*\]\)$/.test(lines[0]) ||
    !/^\$progress\s*=\s*0$/.test(lines[1])
  )
    error()
  const intro = lines[2].match(/^intro\s*=\s*Prompt\("([^"\\<>$\x00-\x1f]{1,36})"\)$/)
  const play = lines[3].match(/^play\s*=\s*([A-Za-z]+)\("([a-z]+)",\s*\$progress\)$/)
  const meter = lines[4].match(
    /^meter\s*=\s*(?:Meter\("([^"\\<>$\x00-\x1f]{1,18})"|Sprint\((15|20|30|45|60)),\s*\$progress\)$/,
  )
  const lock = lines[5].match(
    /^lock\s*=\s*Lock\("([^"\\<>$\x00-\x1f]{1,16})",\s*\$progress\s*(?:==|>=)\s*100\)$/,
  )
  if (
    !intro ||
    !meter ||
    !lock ||
    !play ||
    !modes.includes(play[1]) ||
    !station.modes[play[1]]?.includes(play[2])
  )
    error()
  const { root, meta } = parser.parse(code)
  if (
    !root ||
    meta.errors.length ||
    meta.unresolved.length ||
    meta.incomplete ||
    meta.orphaned.length ||
    root.props.parts.length !== 4 ||
    root.props.parts[1].props.progress?.n !== '$progress'
  )
    error()
  return {
    code,
    mode: play[1],
    field: play[2],
    seconds: Number(meter[2] || 0),
    headline: intro[1],
    button: lock[1],
  }
}
export function resultCode(result) {
  return (
    'root = GameBoard([score, chart, next])\nscore = Score(' +
    result.score +
    ')\nchart = Reveal("' +
    result.field +
    '")\nnext = Encore("Next round")'
  )
}
export function compose(mode, field, headline, seconds = 0) {
  return [
    'root = GameBoard([intro, play, meter, lock])',
    '$progress = 0',
    'intro = Prompt("' + headline + '")',
    'play = ' + mode + '("' + field + '", $progress)',
    'meter = ' + (seconds ? 'Sprint(' + seconds : 'Meter("Ready"') + ', $progress)',
    'lock = Lock("Lock in", $progress == 100)',
  ].join('\n')
}
export function extractProgram(raw, station) {
  const s = raw?.text ?? raw?.answer ?? raw?.response ?? raw?.result ?? raw
  if (typeof s !== 'string' || s.length > 4200) throw Error('No program')
  return checkProgram(
    s
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter((x) => /^(?:root|\$progress|intro|play|meter|lock)\s*=/.test(x))
      .join('\n'),
    station,
  )
}
