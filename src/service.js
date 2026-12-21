import { saveRecording } from './recordings.js'

export async function build(
  config,
  method,
  topic,
  {
    host,
    share = false,
    report = () => {},
    onProgram = () => {},
    context,
    previous,
    monidKey,
  } = {},
) {
  const r = await fetch('/api/' + method, {
    method: 'POST',
    redirect: 'error',
    headers: {
      accept: 'application/x-ndjson',
      'content-type': 'application/json',
      'x-radio': config.hosted ? 'create' : config.token,
      ...(monidKey ? { Authorization: 'Bearer ' + monidKey } : {}),
    },
    body: JSON.stringify({
      topic,
      host,
      share,
      context,
      previous,
      estimate: config.estimates[method],
      personalKey: monidKey !== undefined,
    }),
  })
  if (!r.ok) {
    const info = await r.json().catch(() => null)
    throw Error(info?.error || 'Studio unavailable. Try a saved station.')
  }
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      if (!line.trim()) continue
      const item = JSON.parse(line)
      if (item.error) throw Error(item.error)
      if (item.lang) onProgram(item.lang)
      if (item.point) report(item.point)
      if (item.show) return saveRecording(item.show)
    }
  }
  throw Error('The signal was interrupted. Check your station list before retrying.')
}
