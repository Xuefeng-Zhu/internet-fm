import { broadcast, estimate, wiki, panelFor, panelEstimate } from './live.js'
import { estimateVoice, inspectVoice, synthesize } from './speech.js'
import { fromArticle } from '../src/program.js'

import { desks, hosts, hostsByScene } from '../src/band.js'
import { artCost } from './art.js'
export const estimates = {
  artwork: artCost,
  redesign: panelEstimate,
  live: estimate + estimateVoice(' '.repeat(450)),
  ask: estimate + estimateVoice(' '.repeat(450)),
  monid: estimate + estimateVoice(' '.repeat(450)),
  wiki: panelEstimate + estimateVoice(' '.repeat(480)),
  clip: panelEstimate + estimateVoice(' '.repeat(520)),
}

export function parseTopic(method, body) {
  if (
    method === 'artwork' ||
    !Object.hasOwn(estimates, method) ||
    body?.estimate !== estimates[method]
  )
    return null
  const topic = typeof body.topic === 'string' && body.topic.trim()
  if (method === 'live' && !desks.some((d) => d.id === topic)) return null
  if (
    !topic ||
    topic.length >
      (method === 'clip' ? 520 : method === 'ask' ? 245 : method === 'redesign' ? 160 : 80)
  )
    return null
  if (method === 'clip') {
    try {
      fromArticle(topic)
    } catch {
      return null
    }
  }
  return topic
}

export async function prepare(method, topic, call) {
  const local =
    method === 'clip' ? fromArticle(topic) : method === 'wiki' ? await wiki(topic) : null
  await inspectVoice(call)
  return local
}

export async function record(topic, local, onId, options = {}) {
  const station = local || (await broadcast(topic, options.call, options))
  if (local) {
    const panel = await panelFor({ script: station.script }, options, options.call)
    station.lang = panel.lang
    station.receipts = panel.receipts
  }
  const host = options.host || hostsByScene[station.scene] || 'Echo'
  options.report?.('voice', 'MiniMax · ' + host + ' is recording')
  const { bytes, receipt } = await synthesize(station.script, hosts[host].voice, {
    onId,
    call: options.call,
  })
  options.report?.(
    'voiceDone',
    host + ' · ' + (receipt.ms / 1000).toFixed(1) + ' seconds',
    receipt.cost,
  )
  return { bytes, station: { ...station, host, recording: receipt } }
}
