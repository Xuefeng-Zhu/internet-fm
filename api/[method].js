import { key } from '../server/account.js'
import { estimates, parseTopic, prepare, record } from '../server/shows.js'
import { limits, reserve } from '../server/limits.js'
import { archive, edition, hourKey, lockEdition, readTape, readSleeve } from '../server/archive.js'
import { cover } from '../server/art.js'
import { desks, hosts } from '../src/band.js'
import { compile } from '../src/program.js'
const available = !!key && !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
const messages = {
  daily: 'Today’s free station slots are full. Try again after midnight UTC or play a preset.',
  visitor: 'This network has used its four free stations today. Try again after midnight UTC.',
  duplicate: 'This show was recently requested. Check Stations or try again in four minutes.',
  busy: 'The studio is busy. Please try again in a moment.',
}
const publicReceipt = ({ id, ...rest }) => rest
export function handler({
  enabled = available,
  claim = reserve,
  setup = prepare,
  produce = record,
  localOrigin,
  readEdition = edition,
  save = archive,
  acquire = lockEdition,
  illustrate = cover,
} = {}) {
  return async function radio(req, res) {
    res.setHeader('Cache-Control', 'private, no-store')
    const url = new URL(req.url, 'https://radio.invalid')
    const method = url.pathname.slice(5)
    if (req.method === 'GET') {
      if (method === 'status') return res.json({ hosted: true, enabled, estimates, limits })
      const id = url.searchParams.get('id')
      if (method === 'tape') {
        const data = await readTape(id).catch(() => null)
        return data
          ? res.json(data)
          : res.status(404).json({ error: 'This tape has expired or is unavailable.' })
      }
      if (method === 'sleeve') {
        const file = await readSleeve(id).catch(() => null)
        if (!file) return res.status(404).end()
        res.setHeader('Cache-Control', 'private, max-age=86400')
        res.setHeader('Content-Type', file[0] === 137 ? 'image/png' : 'image/jpeg')
        return res.end(file)
      }
    }
    if (!enabled)
      return res.status(503).json({ error: 'New stations are temporarily unavailable. Try a preset.' })
    if (
      req.method !== 'POST' ||
      !req.headers.host ||
      req.headers.origin !== (localOrigin || 'https://' + req.headers.host) ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-radio'] !== 'create'
    )
      return res.status(403).json({ error: 'Create a station on the Internet FM website.' })
    const topic = parseTopic(method, req.body)
    if (!topic) return res.status(400).json({ error: 'Check your topic or story and try again.' })
    const desk = method === 'live' ? desks.find((x) => x.id === topic) : null
    const host =
      desk?.host ||
      (typeof req.body.host === 'string' && Object.hasOwn(hosts, req.body.host)
        ? req.body.host
        : undefined)
    const question = method === 'ask' ? topic.split(' | ')[0].slice(0, 115) : undefined
    const share = !!desk || (method !== 'ask' && req.body.share === true)
    const stream = req.headers.accept === 'application/x-ndjson'
    const ip = req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
    const hour = desk && hourKey(desk.id)
    const start = Date.now(),
      trace = []
    function send(event) {
      if (!res.destroyed) res.write(JSON.stringify(event) + '\n')
    }
    function report(step, label, cost) {
      if (!stream) return
      const point = { step, label, cost, ms: Date.now() - start }
      trace.push(point)
      send({ point })
    }
    function done(show) {
      if (!stream) return res.json(show)
      send({ show })
      res.end()
    }
    let stage = 'quota'
    try {
      if (stream) res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      if (hour) {
        const saved = await readEdition(hour)
        if (saved) {
          report('replay', 'This hour’s edition · no new charge')
          return done({ ...saved, cached: true })
        }
      }
      const decision = await claim(ip, method, hour || topic)
      if (decision !== 'ok') return res.status(429).json({ error: messages[decision] })
      if (hour && !(await acquire(hour)))
        return res.status(409).json({
          error: 'This hour’s edition is being prepared or missed its slot. Try another channel.',
        })
      stage = 'prepare'
      report(
        'setup',
        method === 'wiki'
          ? 'Reading Wikipedia'
          : method === 'clip'
            ? 'Arranging your clipping'
            : 'Opening the studio',
      )
      const local = await setup(method, topic)
      stage = 'broadcast'
      const { bytes, station } = await produce(topic, local, undefined, { desk, host, question, report })
      const { recording, receipts, ...show } = station
      const data = {
        ...show,
        receipts: receipts?.map(publicReceipt),
        recording: publicReceipt(recording),
        mp3: bytes.toString('base64'),
      }
      if (stream) {
        const code = compile({ ...data, freq: desk?.freq || 90.4 }, 'game')
        report('render', 'OpenUI · ' + code.split('\n')[1].split(' = ')[1])
        data.trace = trace
      }
      if (share) {
        stage = 'sleeve'
        report('art', 'MiniMax · printing the sleeve')
        const art = await illustrate(data.title + ' ' + data.scene).catch(() => null)
        report(
          'archive',
          art ? 'Packing the cassette' : 'Using the illustrated station sleeve',
          art?.receipt.cost,
        )
        stage = 'archive'
        const tape = await save(data, art, hour).catch(() => null)
        if (tape) return done(tape)
        data.archiveError = true
      }
      return done(data)
    } catch (error) {
      console.error('Radio unavailable', stage, error.name)
      const problem = {
        error:
          stage === 'prepare' && method === 'wiki'
            ? 'Could not read this article. Try an exact English Wikipedia title.'
            : desk
              ? 'No edition available. Try another frequency.'
              : 'The studio could not finish this station. Try another topic or play a preset.',
      }
      if (res.headersSent) {
        send(problem)
        return res.end()
      }
      return res.status(502).json(problem)
    }
  }
}
export default handler()
