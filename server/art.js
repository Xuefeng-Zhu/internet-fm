import { api } from './live.js'
import { isDeepStrictEqual } from 'node:util'
import { setTimeout as pause } from 'node:timers/promises'
const art = { provider: 'minimax', endpoint: '/v1/image_generation' }
export const artCost = 0.0035
function check(r) {
  const p = r.price
  if (
    r.provider !== art.provider ||
    r.endpoint !== art.endpoint ||
    p?.type !== 'PER_RESULT' ||
    p.flatFee != null ||
    !isDeepStrictEqual(p.amount, { currency: 'USD', value: artCost })
  )
    throw Error('Cover quote changed')
}
export async function cover(subject, call = api) {
  check(await call('inspect', art))
  const body = {
    model: 'image-01',
    n: 1,
    aspect_ratio: '3:2',
    response_format: 'base64',
    prompt:
      'Original vintage Japanese travel screenprint for a radio cassette sleeve. Full bleed landscape, dramatic navy ink shadows, vermilion and golden yellow accents, warm paper grain, clean block shapes. No people, text, lettering, logos, frame or cassette. Scene: ' +
      subject.replace(/[^\p{L}\p{N} ,.-]/gu, ' ').slice(0, 95),
  }
  let r = await call('run', { ...art, input: { body }, maxCost: artCost })
  const id = r.runId
  for (let i = 0; i < 40; i++) {
    if (!/^[\w-]{1,100}$/.test(id || '') || r.runId !== id) throw Error('Missing art receipt')
    check(r)
    if (r.status === 'COMPLETED' && r.providerResponse?.httpStatus === 200) {
      const image = r.output?.data?.image_base64?.[0]
      if (typeof image !== 'string' || image.length > 2600000 || !/^([A-Za-z0-9+/]+)={0,2}$/.test(image))
        throw Error('Invalid sleeve')
      const type = image.startsWith('/9j/') ? 'jpeg' : image.startsWith('iVBOR') ? 'png' : null
      if (!type) throw Error('Unsupported sleeve')
      const a = r.billing?.actualCost
      const cost =
        a?.currency === 'USD' && a.unit === 'MICRO_DOLLAR'
          ? a.value / 1e6
          : r.cost?.currency === 'USD'
            ? r.cost.value
            : null
      if (cost != null && (!Number.isFinite(cost) || cost < 0 || cost > artCost))
        throw Error('Unexpected cover charge')
      return {
        image: 'data:image/' + type + ';base64,' + image,
        receipt: { provider: 'MiniMax image-01', cost },
      }
    }
    if (!['RUNNING', 'READY'].includes(r.status)) break
    await pause(1300)
    r = await call('runs/' + id)
  }
  throw Error('Cover unavailable')
}
