import { createParser, createLibrary, defineComponent, reactive } from '@openuidev/react-lang'
import { evaluate } from '@openuidev/lang-core'
import { z } from 'zod'

// The model writes the assignments. The receiver owns the entry point and initial state.
export const entry = 'root = Mission([dial, aux, meter, send])\n$dial = 0\n$mode = 0'
const visuals = ['Wave', 'Radar', 'Bars', 'Keys', 'Orbit']
export function missionLibrary(views = {}) {
  const component = (name, props) =>
    defineComponent({ name, props: z.object(props), component: views[name] || (() => null) })
  const s = z.string(),
    n = z.number(),
    list = z.array(s)
  const parts = [
    component('Dial', { label: s, labels: list, field: reactive(z.number()) }),
    component('Switch', {
      label: s,
      labels: list,
      field: reactive(z.number()),
      unlocked: z.boolean(),
    }),
    ...visuals.map((kind) => component(kind, { label: s, level: n, cost: n })),
    component('Dispatch', { label: s, ready: z.boolean(), paths: list }),
  ]
  return createLibrary({
    root: 'Mission',
    components: [
      component('Mission', { parts: z.array(z.union(parts.map((p) => p.ref))) }),
      ...parts,
    ],
  })
}
const parser = createParser(missionLibrary().toJSONSchema())
const short = z
  .string()
  .min(1)
  .max(20)
  .regex(/^[^"<>$\\\x00-\x1f]+$/)
const options = (count) =>
  z
    .array(short.max(14))
    .length(count)
    .refine((a) => new Set(a).size === count)
function check(value) {
  if (!value) throw Error('Invalid mission program')
}

// Admit a small arithmetic grammar before invoking the OpenUI parser. No calls,
// external reads, nested references or executable strings in computed props.
export function mission(code) {
  check(typeof code === 'string' && code.length <= 1050 && code.startsWith(entry + '\n'))
  const [d, a, l, m, g, ...extra] = code.slice(entry.length + 1).split('\n')
  check(!extra.length && g)
  const band = d.match(/^dial\s*=\s*Dial\(\s*("[^"]+")\s*,\s*(\[.+\])\s*,\s*\$dial\s*\)$/)
  const aux = a.match(
    /^aux\s*=\s*Switch\(\s*("[^"]+")\s*,\s*(\[.+\])\s*,\s*\$mode\s*,\s*\$dial\s*(?:==|>=)\s*([1-4])\s*\)$/,
  )
  const level = l.match(
    /^level\s*=\s*\[\s*(\d{1,2}(?:\s*,\s*\d{1,2}){4})\s*\]\s*\[\$dial\]\s*\+\s*(\d{1,2})\s*\*\s*\$mode$/,
  )
  const meter = m.match(
    /^meter\s*=\s*([A-Z]\w*)\(\s*("[^"]+")\s*,\s*level\s*,\s*(\d{1,2})\s*\+\s*(\d{1,2})\s*\*\s*\$mode\s*\)$/,
  )
  const goal = g.match(
    /^send\s*=\s*Dispatch\(\s*("[^"]+")\s*,\s*level\s*>=\s*(\d{1,3})\s*,\s*(\[.+\])\s*\)$/,
  )
  check(band && aux && level && meter && goal && visuals.includes(meter[1]))
  for (const match of [band, aux, goal]) short.parse(JSON.parse(match[1]))
  short.parse(JSON.parse(meter[2]))
  check(!/\\/.test(code))
  const labels = options(5).parse(JSON.parse(band[2]))
  const modes = options(2).parse(JSON.parse(aux[2]))
  const paths = options(2).parse(JSON.parse(goal[3]))
  const parsed = parser.parse(code)
  const { meta, root } = parsed
  check(
    root?.typeName === 'Mission' &&
      !meta.incomplete &&
      !meta.errors.length &&
      !meta.unresolved.length &&
      !meta.orphaned.length,
  )
  const [dial, boost, view, send] = root.props.parts.map((p) => p.props)
  check(dial.field.n === '$dial' && boost.field.n === '$mode')
  const at = (i, j) => {
    check(Number.isInteger(i) && i >= 0 && i < 5 && (j === 0 || j === 1))
    const ctx = { getState: (name) => ({ $dial: i, $mode: j })[name], resolveRef: () => undefined }
    return {
      open: evaluate(boost.unlocked, ctx),
      level: evaluate(view.level, ctx),
      cost: evaluate(view.cost, ctx),
      ready: evaluate(send.ready, ctx),
    }
  }
  const rows = labels.flatMap((_, i) => [at(i, 0), at(i, 1)])
  check(
    rows.every(
      (r) =>
        Number.isInteger(r.level) &&
        r.level >= 0 &&
        r.level <= 100 &&
        r.cost >= 0 &&
        r.cost <= 100 &&
        typeof r.ready === 'boolean',
    ),
  )
  check(!rows[0].open && rows.some((r) => r.open) && rows.some((r) => r.open && r.ready))
  check(
    rows.some((r) => !r.ready) &&
      +meter[4] > 0 &&
      +level[2] > 0 &&
      new Set(rows.map((r) => r.level)).size > 2,
  )
  check(labels.some((_, i) => at(i, 0).ready !== at(i, 1).ready))
  return {
    code,
    labels,
    modes,
    paths,
    at,
    unlock: +aux[3],
    target: +goal[2],
    kind: meter[1],
    label: view.label,
    action: send.label,
    dial: dial.label,
    aux: boost.label,
  }
}

export function outcome(spec, settings, energy) {
  const { dial, mode, path } = settings
  const result = spec.at(dial, mode)
  check(spec.paths.includes(path) && Number.isInteger(energy) && energy >= 1 && energy <= 100)
  // Missed targets cannot spend energy. Cost is a percentage of the remaining reserve.
  check(result.ready)
  const spent = Math.min(energy, Math.ceil((energy * result.cost) / 100))
  const recharge = energy <= 15 && spent < energy ? 25 : 0
  return {
    path,
    dial: spec.labels[dial],
    mode: spec.modes[mode],
    level: result.level,
    energy: energy - spent + recharge,
    spent,
    ...(recharge ? { recharge } : {}),
  }
}
