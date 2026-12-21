import { adventure, episodeEstimate } from '../server/adventure.js'
import { monidClient, panelFor } from '../server/live.js'
import { validatePanel } from '../src/panel.js'
import { key } from '../server/account.js'
import { estimates, parseTopic, prepare, record } from '../server/shows.js'
import { limits, reserve } from '../server/limits.js'
import { archive, edition, hourKey, lockEdition, readTape, readSleeve } from '../server/archive.js'
import { cover } from '../server/art.js'
import { desks, hosts } from '../src/band.js'
import { compile } from '../src/program.js'
const available = !!key && !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
const messages = {
  edits:
    'This network has used its two daily screen changes. Your previous screen is still available.',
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
      if (method === 'status')
        return res.json({
          hosted: true,
          enabled,
          personalKey: true,
          estimates,
          limits,
          episodeEstimate,
        })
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
    if (
      req.method !== 'POST' ||
      !req.headers.host ||
      req.headers.origin !== (localOrigin || 'https://' + req.headers.host) ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-radio'] !== 'create'
    )
      return res.status(403).json({ error: 'Create a station on the Internet FM website.' })
    // Require both the billing choice and the credential. Never silently switch payers.
    const personal = req.body?.personalKey === true
    const auth = req.headers.authorization
    let call
    if (personal || auth !== undefined) {
      if (
        !personal ||
        !['monid', 'clip', 'wiki'].includes(method) ||
        typeof auth !== 'string' ||
        !/^Bearer [!-~]{1,512}$/.test(auth) ||
        auth.includes(',')
      )
        return res.status(400).json({ error: 'Enter a valid Monid API key for this station.' })
      call = monidClient(auth.slice(7))
    } else if (!enabled)
      return res
        .status(503)
        .json({ error: 'New stations are temporarily unavailable. Try a preset.' })
    if (method === 'adventure') {
      if (req.headers.accept !== 'application/x-ndjson')
        return res.status(400).json({ error: 'Use the radio.' })
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
      const emit = (event) => {
        if (!res.destroyed) res.write(JSON.stringify(event) + '\n')
      }
      try {
        const result = await adventure(req.body, {
          claim,
          ip: req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown',
          report: (step, label) => emit({ point: { step, label } }),
          publish: (program) => emit({ program }),
        })
        emit({ result })
      } catch (e) {
        console.error('Adventure studio unavailable', e.name)
        emit({
          result: {
            error: 'Studio connection lost. Reconnect to check your episode.',
            pending: true,
          },
        })
      }
      return res.end()
    }
    const topic = parseTopic(method, req.body)
    if (!topic) return res.status(400).json({ error: 'Check your topic or story and try again.' })
    const revision = method === 'redesign'
    let previous
    if ((revision || method === 'ask') && req.body.previous) {
      try {
        previous = validatePanel(req.body.previous).code
      } catch {
        return res.status(400).json({ error: 'Invalid previous screen.' })
      }
    }
    const context = typeof req.body.context === 'string' ? req.body.context.slice(0, 550) : ''
    if (revision && !context) return res.status(400).json({ error: 'Select a station first.' })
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
      if (!personal) {
        const decision = await claim(ip, method, hour || topic)
        if (decision !== 'ok') return res.status(429).json({ error: messages[decision] })
      }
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
      const publish = (lang) => {
        if (stream) send({ lang })
      }
      if (revision) {
        stage = 'design'
        const panel = await panelFor(
          { script: context, previous, request: topic },
          { report, publish },
        )
        if (!panel.lang) throw Error('No valid screen')
        return done({ lang: panel.lang, receipts: panel.receipts.map(publicReceipt), trace })
      }
      const local = await setup(method, topic, call)
      stage = 'broadcast'
      const { bytes, station } = await produce(topic, local, undefined, {
        call,
        desk,
        host,
        question,
        report,
        publish,
        previous,
      })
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
        const art = await illustrate(data.title + ' ' + data.scene, call).catch(() => null)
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
          personal && error.name === 'MonidDeclined'
            ? 'Monid declined this request. Check your API key, permissions and balance.'
            : revision
              ? 'Could not build this screen. The original is unchanged.'
              : stage === 'prepare' && method === 'wiki'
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
