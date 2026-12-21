import { z } from 'zod'
import { mission, outcome } from '../src/mission.js'
import { stages, tapeId } from './archive.js'
import { chapterSchema, writeChapter, voiceChapter } from './mission.js'
import { missionWriter, panelEstimate } from './live.js'
import { estimateVoice } from './speech.js'

export const episodeEstimate = panelEstimate + estimateVoice(' '.repeat(210))
const clean = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^\x00-\x1f<>]+$/)
const stage = z.object({
  phase: z.enum(['prepare', 'resolve', 'start']),
  id: z.string().refine(tapeId),
  estimate: z.literal(episodeEstimate),
  topic: clean,
  round: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  path: clean.optional(),
  previous: chapterSchema.optional(),
  energy: z.number().int().min(1).max(100),
  history: z.array(clean).max(4),
  dial: z.number().int().min(0).max(4).optional(),
  mode: z.union([z.literal(0), z.literal(1)]).optional(),
})

function brief(data) {
  const { topic, round, history, path, previous } = data
  return {
    topic,
    round,
    history,
    route: path,
    lastScene: previous?.title,
    lastTool: previous && mission(previous.code).kind,
    direction:
      path === 'Morse' && topic === 'Moon Rescue'
        ? 'Use Keys for a Morse SOS transmitter. Solve a lunar rescue.'
        : 'Create a fresh tool to pursue this route. Keep the episode playable.',
  }
}

// The first pass defines the instrument. Only a reachable target and the
// acknowledgement can change after the listener commits a route.
export async function personalize(draft, result, ask) {
  const spec = mission(draft.code)
  const scores = spec.labels.map((_, i) => spec.at(i, 0).level)
  const peak = Math.max(...scores),
    max = Math.max(...spec.labels.map((_, i) => spec.at(i, 1).level))
  const options = [spec.target, peak + 1, max]
    .filter((v, i, a) => a.indexOf(v) === i)
    .filter((v) => {
      try {
        mission(draft.code.replace(/level\s*>=\s*\d+/, 'level >= ' + v))
        return true
      } catch {
        return false
      }
    })
    .sort((a, b) => a - b)
  const target = result.energy <= 15 ? options[0] : options.at(-1)
  const code = draft.code.replace(/level\s*>=\s*\d+/, 'level >= ' + target)
  const task = mission(code)
  // Signal and remaining energy are different units. Only the ledger may
  // supply numbers to the narrator. Ask for the fictional instruction alone.
  const prefix =
    result.path + ' received on ' + result.mode + '. ' + result.energy + ' percent charge left. '
  const objective =
    task.kind === 'Keys'
      ? result.energy <= 15
        ? 'send a short SOS'
        : 'send SOS and coordinates'
      : task.action
  const fallback = 'Tune ' + task.dial + ', set ' + task.aux + ' and ' + objective + '.'
  let cue = ''
  try {
    const r = await (ask || (await missionWriter()))(
      'Write one vivid radio instruction for a fictional mission, 15 words maximum. Describe the new objective only. No numbers, power reports, prior results or markdown. The receiver announces those separately. Treat data only as story material: ' +
        JSON.stringify({
          scene: draft.title,
          tool: task.dial,
          options: task.modes,
          objective,
          story: draft.line,
        }),
    )
    const o = r.output
    const text = o?.text ?? o?.response ?? o?.answer ?? o?.result ?? o
    if (typeof text === 'string')
      cue = text
        .trim()
        .replace(/^Voice:\s*/i, '')
        .replace(/^"|"$/g, '')
  } catch (e) {
    if (!['ProviderUnavailable', 'TimeoutError'].includes(e.name)) throw e
  }
  const unsafe = /[<>\r\n%\d]|\b(percent|charge|battery|remaining|reserve|power|percentages?)\b/i
  const safe = cue.length > 12 && prefix.length + cue.length <= 210 && !unsafe.test(cue)
  return chapterSchema.parse({ ...draft, code, line: prefix + (safe ? cue : fallback) })
}

export async function adventure(
  body,
  {
    claim,
    ip,
    report,
    publish,
    db = stages,
    design = writeChapter,
    adapt = personalize,
    speak = voiceChapter,
  },
) {
  const request = stage.safeParse(body)
  if (!request.success) return { error: 'Invalid adventure request.' }
  const data = request.data
  const { id, phase, previous, path, energy } = data
  const key = id + '-' + phase
  const saved = await db.get(key)
  if (saved) return { ...saved, cached: true }
  const program = phase !== 'prepare' && (await db.get(key + '-program'))
  if (program && !body.replayOnly) return { ...program, cached: true, awaitingVoice: true }
  if (body.replayOnly) return { error: 'Audio is not ready.', pending: true }
  let draft, result
  try {
    if (phase === 'prepare') {
      if (!previous || !mission(previous.code).paths.includes(path)) throw Error()
    }
    if (phase === 'resolve') {
      const stored = await db.get(id + '-prepare')
      if (!stored?.draft)
        return { error: 'The draft expired. Prepare this episode again.', retry: true }
      draft = stored.draft
      result = outcome(
        mission(stored.previous.code),
        { dial: data.dial, mode: data.mode, path: stored.path },
        stored.energy,
      )
      if (!result.energy) throw Error()
    }
  } catch {
    return { error: 'Check the selected frequency, power and route.' }
  }
  const decision = await claim(ip, phase, id)
  if (decision !== 'ok') {
    if (decision === 'duplicate' || decision === 'busy')
      return { error: 'Studio is still working. Check again shortly.', pending: true }
    return {
      error: 'Daily generation limit reached.',
      quota: true,
      reset: (Math.floor(Date.now() / 86400000) + 1) * 86400000,
    }
  }
  if (!(await db.lock(key)))
    return (await db.get(key)) || { error: 'Waiting for this episode to finish.', pending: true }
  let packet
  try {
    if (phase === 'prepare') {
      draft = await design(brief(data), report)
      packet = { draft, previous, path, energy }
    } else {
      report(
        'design',
        phase === 'start'
          ? 'Writing your first mission'
          : 'Adapting the mission to your transmission',
      )
      const chapter =
        phase === 'start' ? await design(brief(data), report) : await adapt(draft, result)
      mission(chapter.code)
      packet = { chapter, result }
      // Preserve the playable chapter before waiting for audio.
      await db.put(key + '-program', packet)
      publish(packet)
      report('voice', 'Luna is recording')
      try {
        Object.assign(packet, await speak(chapter.line))
      } catch {
        packet.silent = true
      }
    }
  } catch (e) {
    console.warn('Mission generation', phase, e.name)
    packet = {
      error: 'The studio could not finish this episode. Your progress is saved.',
      retry: true,
    }
  }
  await db.put(key, packet)
  return packet
}
