import { createHnRadio } from './hn.js'
import stories from '../src/hnStories.json' with { type: 'json' }
import { gamesApi } from './radioGames.js'
import { episodeEstimate } from './adventure.js'
import { handler } from '../api/[method].js'
import { mp3 } from './media.js'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { estimates, parseTopic, prepare, record } from './shows.js'
import { key } from './account.js'

const port = Number(process.env.PORT || 4217)
const dev = process.argv.includes('--dev')
const vite =
  dev &&
  (await (await import('vite')).createServer({ server: { middlewareMode: true, hmr: false } }))
const types = {
  jpg: 'image/jpeg',
  html: 'text/html',
  mp3: 'audio/mpeg',
  js: 'text/javascript',
  css: 'text/css',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
async function produce(method, topic) {
  // Persist a claim before any purchase. An ambiguous interruption stays blocked.
  await mkdir('.cache/shows', { recursive: true, mode: 0o700 })
  const digest = createHash('sha256')
    .update(JSON.stringify([method, topic]))
    .digest('hex')
  const file = '.cache/shows/' + digest
  try {
    return JSON.parse(await readFile(file + '.json', 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const local = await prepare(method, topic)
  await writeFile(file + '.pending', 'started', { flag: 'wx', mode: 0o600 })
  const { bytes, station } = await record(topic, local, (id) =>
    writeFile(file + '.pending', id, { mode: 0o600 }),
  )
  const filename = randomUUID() + '.mp3'
  await writeFile('.cache/shows/' + filename, bytes, { flag: 'wx', mode: 0o600 })
  const show = { ...station, audio: '/recordings/' + filename }
  await writeFile(file + '.json', JSON.stringify(show), { flag: 'wx', mode: 0o600 })
  return show
}
export function makeServer({ generate = produce, enabled = !!key } = {}) {
  const token = randomUUID(),
    jobs = new Map()
  const hn = createHnRadio(stories)
  const radioGames = gamesApi({ enabled, jobs })
  return createServer(async (req, res) => {
    function send(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    const host = '127.0.0.1:' + req.socket.localPort
    if (req.headers.host !== host) return send(403, {})
    const path = req.url.split('?')[0]
    if (
      path === '/api/tape' ||
      path === '/api/sleeve' ||
      (req.method === 'POST' &&
        req.headers.accept === 'application/x-ndjson' &&
        path.startsWith('/api/'))
    ) {
      if (req.method === 'POST' && req.headers['x-radio'] !== token) return send(403, {})
      if (req.method === 'POST') {
        let body = ''
        for await (const chunk of req) {
          body += chunk
          if (body.length > 6500) return send(413, {})
        }
        try {
          req.body = JSON.parse(body)
        } catch {
          return send(400, {})
        }
        req.headers['x-radio'] = 'create'
      }
      res.status = (n) => {
        res.statusCode = n
        return res
      }
      res.json = (x) => send(res.statusCode, x)
      return handler({
        enabled,
        localOrigin: 'http://' + host,
        claim: async (ip, method, topic) => {
          const id = JSON.stringify(['stream', method, topic])
          if (jobs.has(id)) return 'duplicate'
          if (jobs.size >= 13) return 'daily'
          jobs.set(id, true)
          return 'ok'
        },
      })(req, res)
    }
    if (path === '/api/status')
      return send(200, {
        enabled,
        hnLive: true,
        personalKey: true,
        estimates,
        token,
        episodeEstimate,
      })
    if (path.startsWith('/api/')) {
      if (
        req.headers.authorization !== undefined ||
        (!enabled && path !== '/api/games' && path !== '/api/hn') ||
        req.method !== 'POST' ||
        req.headers.origin !== 'http://' + host ||
        req.headers['x-radio'] !== token ||
        req.headers['content-type'] !== 'application/json'
      )
        return send(403, {})
      try {
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 3000) return send(413, {})
        }
        const data = JSON.parse(body),
          method = path.slice(5)
        if (data.personalKey) return send(400, {})
        if (method === 'hn') {
          try {
            return send(200, hn(data))
          } catch {
            return send(400, { error: 'Invalid station request' })
          }
        }
        if (method === 'games') {
          try {
            return send(200, await radioGames(data))
          } catch (e) {
            console.warn('Radio Games', data.op, e.name)
            return send(422, {
              error:
                e.message === 'Studio limit'
                  ? 'Studio limit reached. Quick remixes still work.'
                  : data.op === 'remix' || data.op === 'broadcast-remix'
                    ? 'No new playable program. Try a quick remix.'
                    : data.op === 'voice'
                      ? 'Recording unavailable. Try the station intro.'
                      : 'This broadcast is unavailable. Try another station.',
            })
          }
        }
        const topic = parseTopic(method, data)
        if (!topic) return send(400, {})
        const requestId = JSON.stringify([method, topic])
        if (!jobs.has(requestId)) {
          if (jobs.size >= 13) return send(429, {})
          jobs.set(requestId, generate(method, topic))
        }
        return send(200, await jobs.get(requestId))
      } catch {
        return send(502, {})
      }
    }
    if (/^\/recordings\/[0-9a-f-]{36}\.mp3$/.test(path)) {
      try {
        const bytes = await readFile('.cache/shows/' + path.slice(12))
        return mp3(req, res, bytes)
      } catch {
        return send(404, {})
      }
    }
    if (dev) return vite.middlewares(req, res)
    const file = path === '/' ? '/index.html' : path
    if (/^\/(assets\/|sleeves\/|audio\/)?[\w.-]+\.(html|js|css|svg|woff2|jpg|mp3)$/.test(file)) {
      try {
        const bytes = await readFile('dist' + file)
        if (file.endsWith('.mp3')) return mp3(req, res, bytes)
        res.writeHead(200, {
          'Content-Type': types[file.split('.').pop()],
          'Content-Length': bytes.length,
        })
        return res.end(bytes)
      } catch {}
    }
    res.writeHead(404).end()
  })
}
if (import.meta.main)
  makeServer().listen(port, '127.0.0.1', () =>
    console.log('Internet FM · http://127.0.0.1:' + port, key ? 'Monid connected' : 'Presets only'),
  )
