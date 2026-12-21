import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

export const limits = { site: 30, visitor: 4, redesign: 2 }
// A compressed HTTP response can carry a weak ETag. Read the stored JSON
// representation so the conditional write uses its original validator.
export async function loadLedger(path, read = get) {
  const file = await read(path, {
    access: 'private',
    useCache: false,
    headers: { 'Accept-Encoding': 'identity' },
  })
  if (!file) return null
  const etag = file.blob.etag
  if (!etag || etag.startsWith('W/')) throw Error('Missing strong ledger validator')
  return { etag, data: await new Response(file.stream).json() }
}

const store = {
  load: loadLedger,
  async save(path, data, etag) {
    try {
      await put(path, JSON.stringify(data), {
        access: 'private',
        addRandomSuffix: false,
        contentType: 'application/json',
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      })
      return true
    } catch (error) {
      if (
        error instanceof BlobPreconditionFailedError ||
        (!etag && /already exists/i.test(error.message))
      )
        return false
      throw error
    }
  },
}

// A conditional write must succeed before any billable call. A failed or timed-out
// generation keeps its reservation, including across deployments and cold starts.
export async function reserve(ip, method, topic, db = store, now = Date.now()) {
  const path = 'usage/' + new Date(now).toISOString().slice(0, 10) + '.json'
  const prepare = method === 'prepare'
  const episode = prepare || method === 'resolve' || method === 'start'
  for (let i = 0; i < 5; i++) {
    const current = await db.load(path)
    const data = current?.data || { salt: randomUUID(), attempts: [] }
    const hash = (...args) =>
      createHash('sha256')
        .update(JSON.stringify([data.salt, ...args]))
        .digest('hex')
    const visitor = hash(ip)
    const request = hash(ip, method, topic)
    // Reserve the voice slot alongside the draft. Only unused holds expire.
    data.attempts = data.attempts.filter((x) => !x.until || x.until > now)
    const ticket = episode ? hash(ip, 'episode', topic) : null
    if (episode && data.attempts.some((x) => x.request === request)) return 'duplicate'
    if (method === 'resolve') {
      const hold = data.attempts.find((x) => x.ticket === ticket && x.until)
      if (hold) {
        Object.assign(hold, { request, at: now })
        delete hold.until
        if (await db.save(path, data, current?.etag)) return 'ok'
        await sleep(40 + i * 75)
        continue
      }
    }
    if (data.attempts.length + (prepare ? 2 : 1) > limits.site) return 'daily'
    if (method === 'live' && data.attempts.some((x) => x.channel === topic)) return 'busy'
    const edit = prepare || method === 'redesign'
    const own = data.attempts.filter((x) => x.visitor === visitor && !!x.edit === edit)
    if (edit && own.length >= limits.redesign) return 'edits'
    if (
      prepare &&
      data.attempts.filter((x) => x.visitor === visitor && !x.edit).length >= limits.visitor
    )
      return 'visitor'
    if (own.length >= limits.visitor) return 'visitor'
    if (own.some((x) => x.request === request && now - x.at < 240000)) return 'duplicate'
    if (prepare) data.attempts.push({ visitor, ticket, at: now, until: now + 600000 })
    data.attempts.push({
      visitor,
      request,
      at: now,
      ...(edit ? { edit: true } : {}),
      ...(method === 'live' ? { channel: topic } : {}),
    })
    if (await db.save(path, data, current?.etag)) return 'ok'
    if (i === 4) console.warn('Radio ledger conflict', current ? 'update' : 'create')
    await sleep(40 + i * 75)
  }
  return 'busy'
}
