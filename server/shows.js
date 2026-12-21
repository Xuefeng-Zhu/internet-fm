import { broadcast, estimate, wiki } from './live.js'
import { estimateVoice, inspectVoice, synthesize } from './speech.js'
import { fromArticle } from '../src/program.js'

export const estimates = {
  monid: estimate + estimateVoice(' '.repeat(450)),
  wiki: estimateVoice(' '.repeat(480)),
  clip: estimateVoice(' '.repeat(520)),
}

export function parseTopic(method, body) {
  if (!Object.hasOwn(estimates, method) || body?.estimate !== estimates[method]) return null
  const topic = typeof body.topic === 'string' && body.topic.trim()
  if (!topic || topic.length > (method === 'clip' ? 520 : 80)) return null
  if (method === 'clip') {
    try {
      fromArticle(topic)
    } catch {
      return null
    }
  }
  return topic
}

export async function prepare(method, topic) {
  const local = method === 'clip' ? fromArticle(topic) : method === 'wiki' ? await wiki(topic) : null
  await inspectVoice()
  return local
}

export async function record(topic, local, onId) {
  const station = local || (await broadcast(topic))
  const { bytes, receipt } = await synthesize(station.script, undefined, { onId })
  return { bytes, station: { ...station, recording: receipt } }
}
