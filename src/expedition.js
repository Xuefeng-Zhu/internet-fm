import { mission, outcome } from './mission.js'

const key = 'ifm:expeditions:1'
export function tapes() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]')
    return saved.filter((x) => {
      try {
        if (x.chapter) mission(x.chapter.code)
        return x.id && x.round > 0 && x.energy > 0
      } catch {
        return false
      }
    })
  } catch {
    return []
  }
}
export function storeTape(run) {
  try {
    localStorage.setItem(key, JSON.stringify([run, ...tapes().filter((x) => x.id !== run.id)]))
    return true
  } catch {
    return false
  }
}
export function createRun(topic, chapter) {
  return {
    id: crypto.randomUUID(),
    ticket: crypto.randomUUID(),
    topic,
    chapter,
    round: 1,
    energy: 100,
    dial: 0,
    mode: 0,
    open: false,
    history: [],
    source: chapter ? 'Saved opening' : 'Live program',
    freq: chapter
      ? 95.4
      : +(88.1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 199) / 10).toFixed(1),
  }
}

export function tune(run, dial, mode) {
  if (run.result || run.ended) return run
  const current = mission(run.chapter.code).at(dial, mode)
  return { ...run, dial, mode, open: run.open || current.open }
}
export function keysFor(spec, energy) {
  return spec.kind === 'Keys' ? ['S ···', 'O –––', 'S ···', ...(energy > 15 ? ['Coords'] : [])] : []
}
export function commit(run, finish = false) {
  if (run.result || run.ended || !run.open || (!run.path && !finish)) return run
  const spec = mission(run.chapter.code)
  if (!spec.at(run.dial, run.mode).ready || (run.pulses || 0) < keysFor(spec, run.energy).length)
    return run
  if (finish && run.round > 1 && !run.path) {
    const result = outcome(spec, { ...run, path: spec.paths[0] }, run.energy)
    return {
      ...run,
      result: { ...result, path: spec.kind === 'Keys' ? 'SOS sent' : spec.action },
      ended: true,
      complete: true,
    }
  }
  const result = outcome(spec, run, run.energy)
  return { ...run, result, ended: result.energy === 0 }
}
export function advance(run, chapter, source) {
  if (!run.result || run.ended) return run
  mission(chapter.code)
  const last = run.result
  const history = [
    ...run.history,
    (run.chapter.title + ' · ' + last.path + ' · ' + last.energy + '%').slice(0, 78),
  ].slice(-4)
  return {
    id: run.id,
    ticket: crypto.randomUUID(),
    topic: run.topic,
    freq: run.freq,
    moon: run.moon,
    chapter,
    round: run.round + 1,
    energy: last.energy,
    history,
    last,
    source,
    dial: 0,
    mode: 0,
    open: false,
  }
}
export function requestFor(run, phase, estimate) {
  return {
    phase,
    id: run.ticket,
    topic: run.topic,
    round: run.round + (phase === 'start' ? 0 : 1),
    energy: run.energy,
    history: run.history,
    estimate,
    previous: phase === 'prepare' ? run.chapter : undefined,
    path: run.path,
    dial: run.dial,
    mode: run.mode,
  }
}

export async function transmit(config, body, receive) {
  const response = await fetch('/api/adventure', {
    method: 'POST',
    headers: {
      accept: 'application/x-ndjson',
      'content-type': 'application/json',
      'x-radio': config.hosted ? 'create' : config.token,
    },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw Error('Studio unavailable')
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) throw Error('Transmission lost')
    const lines = (buffer + value).split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line) continue
      const message = JSON.parse(line)
      if (message.result) return message.result
      receive(message)
    }
  }
}
