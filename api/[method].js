import { key } from '../server/account.js'
import { estimates, parseTopic, prepare, record } from '../server/shows.js'
import { limits, reserve } from '../server/limits.js'

const available = !!key && !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
const messages = {
  daily: 'Today’s free station slots are full. Try again after midnight UTC or play a preset.',
  visitor: 'This network has used its four free stations today. Try again after midnight UTC.',
  duplicate: 'This show was recently requested. Check Stations or try again in four minutes.',
  busy: 'The studio is busy. Please try again in a moment.',
}

export function handler({
  enabled = available,
  claim = reserve,
  setup = prepare,
  produce = record,
} = {}) {
  return async function radio(req, res) {
    res.setHeader('Cache-Control', 'private, no-store')
    const method = req.url.split('?')[0].slice(5)
    if (method === 'status' && req.method === 'GET') {
      return res.json({ hosted: true, enabled, estimates, limits })
    }
    if (!enabled)
      return res.status(503).json({ error: 'New stations are temporarily unavailable. Try a preset.' })
    if (
      req.method !== 'POST' ||
      !req.headers.host ||
      req.headers.origin !== 'https://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['x-radio'] !== 'create'
    ) {
      return res.status(403).json({ error: 'Create a station on the Internet FM website.' })
    }
    const topic = parseTopic(method, req.body)
    if (!topic) return res.status(400).json({ error: 'Check your topic or story and try again.' })
    const ip = req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown'
    let stage = 'quota'
    try {
      const decision = await claim(ip, method, topic)
      if (decision !== 'ok') return res.status(429).json({ error: messages[decision] })
      stage = 'prepare'
      const local = await setup(method, topic)
      stage = 'broadcast'
      const { bytes, station } = await produce(topic, local)
      const { recording, receipts, ...show } = station
      // Return playable audio in the response, never the signed provider URL or run IDs.
      const publicReceipt = ({ id, ...rest }) => rest
      return res.json({
        ...show,
        receipts: receipts?.map(publicReceipt),
        recording: publicReceipt(recording),
        mp3: bytes.toString('base64'),
      })
    } catch (error) {
      console.error('Radio unavailable', stage, error.name)
      return res
        .status(502)
        .json({
          error:
            stage === 'prepare' && method === 'wiki'
              ? 'Could not read this article. Try an exact English Wikipedia title.'
              : 'The studio could not finish this station. Try another topic or play a preset.',
        })
    }
  }
}
export default handler()
