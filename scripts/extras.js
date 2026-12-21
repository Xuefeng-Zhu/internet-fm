// Explicit, one-time production of built-in Monid recordings and sleeves.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { hidden, hosts } from '../src/band.js'
import { synthesize } from '../server/speech.js'
import { cover } from '../server/art.js'
import { key } from '../server/account.js'
if (!key || !process.argv.includes('--record')) throw Error('Needs Monid and --record')
const scenes = {
  tokyo: 'Tokyo Tower above railway at sunset',
  sea: 'Humpback whale diving beneath arctic waves',
  alps: 'Red alpine train winding through distant snowy peaks',
  market: 'Lanterns and steaming bowls at Taiwanese night market',
  gate: 'Miyajima vermilion torii over the sea',
  aurora: 'Emerald aurora above a pine forest and icy lake',
  ghost: 'An abandoned radio tower in blue mist',
  capsule: '1960s Tokyo skyline with the Tokyo tower and a postage stamp',
  alien: 'Outer space alien planet and a lone satellite dish',
  numbers: 'Railway viaduct over a blue gorge, Swiss scenery',
  midnight: 'Midnight city clock in a dark alley with glowing windows',
  lost: 'Forgotten train station on a dreamlike island',
}
const path = 'src/extras.json'
const meta = existsSync(path) ? JSON.parse(readFileSync(path)) : {}
mkdirSync('public/sleeves', { recursive: true })
mkdirSync('.cache/extras', { recursive: true })
const save = (id, patch) => {
  meta[id] = { ...meta[id], ...patch }
  writeFileSync(path, JSON.stringify(meta, null, 2) + '\n')
}
const run = async (id, fn) => {
  const lock = '.cache/extras/' + id
  if (existsSync(lock)) throw Error('Check previous run before retry: ' + id)
  writeFileSync(lock, 'pending', { flag: 'wx' })
  await fn()
  writeFileSync(lock, 'done')
}
for (const item of hidden) {
  if (meta[item.id]?.recording) continue
  await run(item.id + '-voice', async () => {
    const {
      bytes,
      receipt: { id, ...recording },
    } = await synthesize(item.script, hosts[item.host].voice)
    writeFileSync('public/audio/' + item.id + '.mp3', bytes)
    save(item.id, { recording })
    console.log(item.id, recording.cost, recording.ms)
  })
}
for (const [name, subject] of Object.entries(scenes)) {
  if (meta[name]?.sleeve) continue
  await run(name + '-art', async () => {
    const { image, receipt } = await cover(subject)
    const sleeve = '/sleeves/' + name + (image.startsWith('data:image/png') ? '.png' : '.jpg')
    const bytes = Buffer.from(image.split(',')[1], 'base64')
    writeFileSync('public' + sleeve, bytes)
    save(name, { sleeve, art: receipt })
    console.log(name, receipt.cost, bytes.length)
  })
}
