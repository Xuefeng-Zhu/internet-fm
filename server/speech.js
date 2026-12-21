import { api } from './live.js'
import { setTimeout as pause } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
const tool = { provider: 'minimax', endpoint: '/v1/t2a_v2' }
export const model = 'speech-2.8-turbo'
export const estimateVoice = (script) => (script.length * 60) / 1e6
export function verifyVoice(info) {
  const p = info.price
  const prices = p?.variants?.filter((v) => v.when?.model === model)
  if (
    info.provider !== tool.provider ||
    info.endpoint !== tool.endpoint ||
    p?.type !== 'PER_UNIT_MATRIX' ||
    p.flatFee != null ||
    !isDeepStrictEqual(p.amount, { currency: 'USD', value: 60 }) ||
    p.selectors?.length !== 1 ||
    p.selectors[0].key !== 'model' ||
    p.selectors[0].in !== 'body' ||
    p.selectors[0].default !== model ||
    prices?.length !== 1 ||
    !isDeepStrictEqual(prices[0].when, { model }) ||
    !isDeepStrictEqual(prices[0].price, {
      type: 'PER_UNIT',
      amount: { value: 60, currency: 'USD' },
      per: 1000000,
      unit: 'character',
    })
  )
    throw Error('Voice price changed')
}
export async function inspectVoice(call = api) {
  verifyVoice(await call('inspect', tool))
}
export async function download(output, fetcher = fetch) {
  const u = new URL(output.data.audio)
  if (
    output.data.status !== 2 ||
    output.extra_info?.audio_format !== 'mp3' ||
    !Number.isFinite(output.extra_info.audio_length) ||
    output.extra_info.audio_length > 90000 ||
    u.origin !== 'https://speech.cdn.minimax.io' ||
    u.username ||
    u.password
  )
    throw Error('Unexpected audio response')
  const res = await fetcher(u, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(25000),
  })
  if (
    !res.ok ||
    !['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(
      res.headers.get('content-type')?.split(';')[0],
    )
  )
    throw Error('Voice file unavailable')
  const chunks = []
  let size = 0
  for await (const part of res.body) {
    if ((size += part.length) > 3000000) throw Error('Audio file too large')
    chunks.push(part)
  }
  const bytes = Buffer.concat(chunks)
  if (
    bytes.length < 1500 ||
    !(bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224))
  )
    throw Error('Invalid MP3')
  return bytes
}
export async function synthesize(
  script,
  voice = 'English_expressive_narrator',
  { call = api, fetcher = fetch, onId = () => {}, resume } = {},
) {
  if (typeof script !== 'string' || !script.trim() || script.length > 520) throw Error('Invalid script')
  const maxCost = estimateVoice(script)
  const body = {
    model,
    text: script,
    stream: false,
    output_format: 'url',
    voice_setting: { voice_id: voice },
    audio_setting: { format: 'mp3' },
  }
  if (resume && !/^[\w-]{1,100}$/.test(resume)) throw Error('Invalid receipt')
  await inspectVoice(call)
  let r = resume
    ? await call('runs/' + resume)
    : await call('run', { ...tool, input: { body }, maxCost })
  const id = resume || r.runId
  if (!/^[\w-]{1,100}$/.test(id || '')) throw Error('Missing speech receipt')
  await onId(id)
  for (let i = 0; i < 40; i++) {
    if (id !== r.runId) throw Error('Voice receipt mismatch')
    verifyVoice(r)
    if (r.status === 'COMPLETED' && r.providerResponse?.httpStatus === 200) {
      const actual = r.billing?.actualCost
      const cost =
        actual?.unit === 'MICRO_DOLLAR' && actual.currency === 'USD'
          ? actual.value / 1e6
          : r.cost?.currency === 'USD'
            ? r.cost.value
            : null
      if (cost !== null && (!Number.isFinite(cost) || cost < 0 || cost > 2 * maxCost))
        throw Error('Unexpected voice charge')
      return {
        bytes: await download(r.output, fetcher),
        receipt: {
          id,
          provider: 'MiniMax via Monid',
          model,
          voice,
          cost,
          ms: r.output.extra_info.audio_length,
        },
      }
    }
    if (!['READY', 'RUNNING'].includes(r.status)) break
    await pause(1300)
    r = await call('runs/' + id)
  }
  throw Error('Voice unavailable. Check the run in Monid.')
}
