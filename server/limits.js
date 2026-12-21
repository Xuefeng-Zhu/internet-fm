import { get, put, BlobPreconditionFailedError } from '@vercel/blob'
import { randomUUID, createHash } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

export const limits = { site: 30, visitor: 4, redesign: 2 }
const store = {
  async load(path) {
    const file = await get(path, { access: 'private', useCache: false })
    if (!file) return null
    return { etag: file.blob.etag, data: await new Response(file.stream).json() }
  },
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
  for (let i = 0; i < 5; i++) {
    const current = await db.load(path)
    const data = current?.data || { salt: randomUUID(), attempts: [] }
    const hash = (...args) =>
      createHash('sha256')
        .update(JSON.stringify([data.salt, ...args]))
        .digest('hex')
    const visitor = hash(ip)
    const request = hash(ip, method, topic)
    if (data.attempts.length >= limits.site) return 'daily'
    if (method === 'live' && data.attempts.some((x) => x.channel === topic)) return 'busy'
    const edit = method === 'redesign'
    const own = data.attempts.filter((x) => x.visitor === visitor && !!x.edit === edit)
    if (edit && own.length >= limits.redesign) return 'edits'
    if (own.length >= limits.visitor) return 'visitor'
    if (own.some((x) => x.request === request && now - x.at < 240000)) return 'duplicate'
    data.attempts.push({
      visitor,
      request,
      at: now,
      ...(edit ? { edit: true } : {}),
      ...(method === 'live' ? { channel: topic } : {}),
    })
    if (await db.save(path, data, current?.etag)) return 'ok'
    await sleep(40 + i * 75)
  }
  return 'busy'
}
