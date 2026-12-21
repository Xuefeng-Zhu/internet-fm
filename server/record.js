import { presets } from '../src/stations.js'
import { synthesize } from './speech.js'
import { key } from './account.js'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
if (!key || !process.argv.includes('--record')) throw Error('Requires Monid and explicit --record')
mkdirSync('.cache/voice', { recursive: true })
for (const s of presets) {
  const stem = '.cache/voice/' + s.scene
  if (existsSync(stem + '.mp3')) continue
  let resume
  if (existsSync(stem + '.id')) {
    resume = readFileSync(stem + '.id', 'utf8')
    if (!resume) throw Error('Check Monid activity first')
  } else writeFileSync(stem + '.id', '', { flag: 'wx' })
  const { bytes, receipt } = await synthesize(s.script, s.voice, {
    resume,
    onId: (id) => writeFileSync(stem + '.id', id),
  })
  console.log(s.scene, receipt.voice, receipt.ms, receipt.cost, bytes.length)
  writeFileSync(stem + '.json', JSON.stringify(receipt))
  writeFileSync(stem + '.mp3', bytes)
}
