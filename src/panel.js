// A bounded subset of OpenUI Lang. The renderer receives the exact validated text.
import { createParser, createLibrary, defineComponent } from '@openuidev/react-lang'
import { z } from 'zod'
const label = z
  .string()
  .trim()
  .min(1)
  .max(38)
  .regex(/^[^<>$\\\x00-\x1f]+$/)
const number = z.number().finite().min(-1e10).max(1e10)
const unit = label.max(15)
const series = z.array(number).min(3).max(9)
const strings = z.array(label.max(26)).min(3).max(9)
const metric = { label, unit, values: series }
export const spec = {
  Slider: { label, unit, values: series },
  Timeline: { label, labels: strings },
  Selector: { label, labels: strings },
  Chart: metric,
  Gauge: metric,
  Bars: metric,
  Canvas: { shape: z.enum(['orbit', 'wave', 'rings', 'dots', 'slope']), ...metric },
  Map: { places: strings, lat: series, lon: series },
  Notes: { labels: z.array(label).min(3).max(9) },
  Target: { question: label.max(76), answer: z.number().int().min(0).max(8) },
}
export function panelLibrary(views = {}) {
  const component = (name, props) =>
    defineComponent({
      name,
      description: name,
      props: z.object(props),
      component: views[name] || (() => null),
    })
  const parts = Object.entries(spec).map(([k, v]) => component(k, v))
  const panel = component('Panel', { parts: z.array(z.union(parts.map((c) => c.ref))) })
  return createLibrary({ root: 'Panel', components: [panel, ...parts] })
}
const parser = createParser(panelLibrary().toJSONSchema(), 'Panel')
export function validatePanel(input) {
  if (typeof input !== 'string' || input.length > 2200) throw Error('Expected a short OpenUI program')
  const code = input
    .trim()
    .replace(/^\x60{3}[^\n]*\n/, '')
    .replace(/\x60{3}$/, '')
    .trim()
  const lines = code
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  const root = lines.shift()?.match(/^root\s*=\s*Panel\(\s*\[([a-zA-Z0-9_, ]+)\]\s*\)$/)
  const ids = root?.[1].split(',').map((x) => x.trim())
  if (
    !ids ||
    ids.length !== lines.length ||
    ids.length < 3 ||
    ids.length > 4 ||
    new Set(ids).size !== ids.length
  )
    throw Error('Expected Panel with 3 or 4 references')
  const items = new Map()
  for (const line of lines) {
    const m = line.match(/^([a-z][a-z0-9_]{0,16})\s*=\s*([A-Z][a-zA-Z]+)\((.*)\)$/)
    if (
      !m ||
      !ids.includes(m[1]) ||
      items.has(m[1]) ||
      !Object.hasOwn(spec, m[2]) ||
      m[1] === 'root' ||
      m[1] in Object.prototype
    )
      throw Error('Invalid component')
    const shape = spec[m[2]]
    const args = JSON.parse('[' + m[3] + ']')
    if (args.length !== Object.keys(shape).length) throw Error('Wrong argument count')
    const props = z
      .object(shape)
      .parse(Object.fromEntries(Object.keys(shape).map((k, i) => [k, args[i]])))
    items.set(m[1], { name: m[2], props })
  }
  const order = ids.map((id) => items.get(id))
  const controls = order.filter((x) => ['Slider', 'Selector', 'Timeline'].includes(x.name))
  const visuals = order.filter((x) => ['Chart', 'Gauge', 'Canvas', 'Bars', 'Map'].includes(x.name))
  if (
    controls.length !== 1 ||
    !visuals.length ||
    visuals.length > 2 ||
    order.filter((x) => x.name === 'Target').length !== 1
  )
    throw Error('Expected one control, one or two visuals and one Target')
  const control = controls[0].props
  const values = control.labels || control.values
  const task = order.find((x) => x.name === 'Target').props
  if (task.answer >= values.length || new Set(values).size !== values.length)
    throw Error('Unreachable target')
  for (const { props } of order) {
    for (const a of Object.values(props))
      if (Array.isArray(a) && a.length !== values.length) throw Error('Series lengths differ')
    if (props.lat?.some((v) => Math.abs(v) > 90) || props.lon?.some((v) => Math.abs(v) > 180))
      throw Error('Invalid coordinates')
  }
  const parsed = parser.parse(code)
  if (
    !parsed.root ||
    parsed.meta.errors.length ||
    parsed.meta.incomplete ||
    parsed.meta.unresolved.length ||
    parsed.meta.orphaned.length ||
    parsed.root.props.parts.length !== order.length
  )
    throw Error('Incomplete OpenUI')
  for (const [i, x] of parsed.root.props.parts.entries()) {
    if (
      x.typeName !== order[i].name ||
      JSON.stringify(x.props) !== JSON.stringify(order[i].props) ||
      x.hasDynamicProps
    )
      throw Error('Unexpected OpenUI binding')
  }
  return { code, values, control, task, visual: visuals.map((v) => v.name).join(' + ') }
}
