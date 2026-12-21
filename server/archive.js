import { get, put } from '@vercel/blob'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

const hosted = !!process.env.VERCEL
const folder = '.cache/vault/'
export const ttlDays = 14
export function hourKey(id, now = Date.now()) {
  return 'hour-' + id + '-' + Math.floor(now / 3600000)
}
export const tapeId = (id) =>
  typeof id === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)
async function read(path) {
  if (!hosted) {
    try {
      return await readFile(folder + path)
    } catch (e) {
      if (e.code === 'ENOENT') return null
      throw e
    }
  }
  const r = await get('radio/' + path, { access: 'private', useCache: false })
  return r ? Buffer.from(await new Response(r.stream).arrayBuffer()) : null
}
async function write(path, content, type = 'application/json', ttl = ttlDays) {
  if (!hosted) {
    await mkdir(folder, { recursive: true })
    return writeFile(folder + path, content, { flag: 'wx' })
  }
  return put('radio/' + path, content, {
    access: 'private',
    contentType: type,
    ttlDays: ttl,
    addRandomSuffix: false,
    allowOverwrite: false,
  })
}
export async function readTape(id) {
  if (!tapeId(id)) return null
  const file = await read(id + '.json')
  const tape = file && JSON.parse(file.toString())
  return tape?.expires > Date.now() ? tape : null
}
export async function readSleeve(id) {
  if (!tapeId(id)) return null
  return read(id + '.art')
}
export async function edition(hour) {
  const file = await read(hour + '.index')
  return file ? readTape(file.toString()) : null
}
export async function lockEdition(hour) {
  try {
    await write(hour + '.lock', '1', 'text/plain', 1)
    return true
  } catch (e) {
    if (e.code === 'EEXIST' || /already exists|precondition failed/i.test(e.message)) return false
    throw e
  }
}
export async function archive(data, art, hour) {
  const tape = randomUUID()
  const copy = { ...data, tape, expires: Date.now() + ttlDays * 86400000 }
  if (art) {
    await write(
      tape + '.art',
      Buffer.from(art.image.split(',')[1], 'base64'),
      art.image.startsWith('data:image/png') ? 'image/png' : 'image/jpeg',
    )
    copy.sleeve = '/api/sleeve?id=' + tape
    copy.art = art.receipt
  }
  await write(tape + '.json', JSON.stringify(copy))
  if (hour) await write(hour + '.index', tape, 'text/plain', 1)
  return copy
}

// Private, unguessable stage IDs. Never exposed through tape lookup.
export const stages = {
  async get(id) {
    const data = await read('mission-' + id + '.json')
    return data && JSON.parse(data.toString())
  },
  async put(id, data) {
    return write('mission-' + id + '.json', JSON.stringify(data), 'application/json', 1)
  },
  async lock(id) {
    return lockEdition('mission-' + id)
  },
}
