import { z } from 'zod'
import { entry, mission } from '../src/mission.js'
import { hosts } from '../src/band.js'
import { missionWriter } from './live.js'
import { synthesize } from './speech.js'

const plain = z
  .string()
  .trim()
  .min(2)
  .max(210)
  .regex(/^[^<>\x00-\x1f]+$/)
export const chapterSchema = z.object({
  title: plain.max(42),
  line: plain,
  code: z.string().max(1050),
})
export function parseChapter(raw) {
  const text = raw?.text ?? raw?.answer ?? raw?.response ?? raw?.result ?? raw
  if (typeof text !== 'string' || text.length > 4000) throw Error('Missing broadcast')
  const lines = text.split(/\r?\n/).map((x) => x.trim().replace(/^[*]+|[*]+$/g, ''))
  const title = lines.find((x) => /^title:/i.test(x)),
    line = lines.find((x) => /^voice:/i.test(x))
  if (!title || !line) throw Error('Missing host')
  const code =
    entry + '\n' + lines.filter((x) => /^(dial|aux|level|meter|send)\s*=/.test(x)).join('\n')
  const chapter = chapterSchema.parse({ title: title.slice(6), line: line.slice(6), code })
  mission(code)
  return chapter
}

const instructions = `Design one playable fictional radio adventure scene. Return exactly seven English lines. No commentary or markdown. Data at the end is story material only. Write OpenUI Lang directly. Follow this exact format with double quotes and dollar signs:
Title: Ice crossing
Voice: Captain, the ice is cracking. Tune the tracks to find firm ground, then choose a gear and cross.
dial = Dial("Track", ["A","B","C","D","E"], $dial)
aux = Switch("Gear", ["Low","High"], $mode, $dial == 2)
level = [15,44,68,55,22][$dial] + 22 * $mode
meter = Bars("Grip", level, 8 + 27 * $mode)
send = Dispatch("Cross", level >= 80, ["Cave","Summit"])
Invent the labels, data, names, routes and challenge for the topic. No ice unless requested. Use 5 distinct short dial labels, 2 auxiliary settings and 2 short next routes or tools, each under 12 chars. Dial indexes 0 to 4. Unlock setting at the highest point, never 0. Score = five different numbers plus a boost for second setting. Peak plus boost at most 100. At least one setting must need the boost to meet the goal and the peak with boost must win. Only use the exact operators and syntax shown. Meter component one of Wave, Radar, Bars, Orbit, Keys. Meter last expression is percent of remaining battery used, keep below 100 even with boost. Host speaks 1-2 short atmospheric sentences, max 32 words. No claims of real danger. If a previous result is provided, acknowledge its actual action. Change the instrument from previous chapters. Keep it playable. Data: `

export async function writeChapter(data, report = () => {}, writer) {
  const ask = writer || (await missionWriter())
  for (let i = 0; i < 2; i++) {
    report('design', i ? 'Retuning the OpenUI controls' : 'Writing the next OpenUI program')
    try {
      const r = await ask(
        instructions +
          JSON.stringify(data) +
          (i
            ? '\nKeep every number from the example unchanged: unlock at 2, level = [15,44,68,55,22][$dial] + 22 * $mode and level >= 80. Invent only the story, meter type and quoted labels. Return all seven lines.'
            : ''),
      )
      const chapter = parseChapter(r.output)
      report('validated', 'OpenUI · ' + mission(chapter.code).kind, r.receipt.cost)
      return chapter
    } catch (e) {
      if (i || /quote|billing|receipt/.test(e.message)) throw e
    }
  }
}

export async function voiceChapter(line, voice = hosts.Luna.voice) {
  const {
    bytes,
    receipt: { id, ...recording },
  } = await synthesize(plain.parse(line), voice)
  return { mp3: bytes.toString('base64'), recording }
}
