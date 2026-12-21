import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { band } from '../src/gameBand.js'

const folder = '.cache/games/editions/'
export const day = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)
export function feedURL(id, date) {
  return {
    hn: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=40',
    songs: 'https://rss.marketingtools.apple.com/api/v2/us/music/most-played/50/songs.json',
    launch: 'https://www.producthunt.com/feed',
    earth: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
    time:
      'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/' +
      date.slice(5).replace('-', '/'),
  }[id]
}
function decode(s) {
  return s
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
export function rowsFrom(id, text) {
  let rows
  if (id === 'launch') {
    rows = text
      .split('<entry>')
      .slice(1, 51)
      .map((x, i) => ({
        label: decode(x.match(/<title>([^<]+)<\/title>/)?.[1] || ''),
        pitch: decode(x.match(/&lt;p&gt;([\s\S]*?)&lt;\/p&gt;/)?.[1] || ''),
        url: x.match(/<link[^>]* href="([^"]+)"/)?.[1],
        position: i + 1,
      }))
      .filter((r) => r.pitch && r.pitch.length <= 100)
  } else {
    const j = JSON.parse(text)
    if (id === 'hn')
      rows = j.hits
        .map((r) => ({
          label: r.title,
          points: r.points,
          comments: r.num_comments,
          url: 'https://news.ycombinator.com/item?id=' + r.objectID,
        }))
        .filter((r) => r.points > 0 && r.comments >= 1 && r.points <= 2000 && r.comments <= 1500)
    if (id === 'songs')
      rows = j.feed.results.map((r, i) => ({
        label: r.name,
        artist: r.artistName,
        position: i + 1,
        url: r.url,
      }))
    if (id === 'earth')
      rows = j.features
        .map(({ properties: p, geometry: g }) => ({
          label: p.place,
          url: p.url,
          magnitude: Math.round(p.mag * 10) / 10,
          depth: Math.round(g.coordinates[2]),
          epicenter: g.coordinates.slice(0, 2),
        }))
        .filter(
          (r) =>
            r.depth >= 0 &&
            r.depth <= 800 &&
            r.magnitude >= 4 &&
            r.magnitude <= 10 &&
            r.epicenter.every(Number.isFinite),
        )
    if (id === 'time')
      rows = j.events
        .map((e) => ({
          label: e.text,
          year: e.year,
          url: e.pages?.[0]?.content_urls?.desktop?.page,
        }))
        .filter(
          (r) =>
            r.year >= 1000 &&
            r.year <= 2030 &&
            !/\b(?:killed|murder|massacre|victims|killing|shooting|dead|deaths|executed|dies|assassinat\w*)\b/i.test(
              r.label,
            ) &&
            !String(r.label).includes(String(r.year)),
        )
  }
  const clean = rows.filter(
    (r) => r.label && r.label.length <= (id === 'time' ? 98 : 68) && /^https:\/\//.test(r.url),
  )
  if (clean.length < 3) throw Error('Incomplete broadcast')
  return clean
}
function digest(s) {
  return createHash('sha256').update(s).digest('hex').slice(0, 16)
}
export function shuffle(list, salt) {
  return list
    .map((x, i) => [x, digest(salt + ':' + i)])
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map((x) => x[0])
}
export function deal(feed, round) {
  const rows = shuffle(feed.rows, feed.key + ':' + round)
  const chosen = []
  for (const r of rows) {
    if (
      chosen.some(
        (p) =>
          r.label === p.label ||
          Object.keys(r).some((k) => !['url', 'epicenter'].includes(k) && r[k] === p[k]),
      )
    )
      continue
    chosen.push(r)
    if (chosen.length === 3) break
  }
  if (chosen.length !== 3) throw Error('Not enough distinct records')
  return chosen
}
export async function storeFeed(id, text, at = Date.now()) {
  const rows = rowsFrom(id, text)
  const key = digest(id + day(at) + JSON.stringify(rows))
  const data = { id, at, rows, key, source: feedURL(id, day(at)) }
  deal(data, 0)
  await mkdir(folder, { recursive: true })
  for (const path of [key, id]) await writeFile(folder + path + '.json', JSON.stringify(data))
  await writeFile(folder + day(at) + id + '.json', JSON.stringify(data), { flag: 'wx' }).catch(
    (e) => {
      if (e.code !== 'EEXIST') throw e
    },
  )
  return data
}
async function load(key) {
  return JSON.parse(await readFile(folder + key + '.json', 'utf8'))
}
const loading = new Map()
export async function editionFor(id, key, refresh = false) {
  if (!band.some((b) => b.id === id)) throw Error('Unknown station')
  if (key) {
    if (!/^[a-f0-9]{16}$/.test(key)) throw Error('Invalid key')
    const item = await load(key)
    if (item.id !== id) throw Error('Mismatched station')
    return item
  }
  const saved = await load(id).catch(() => null)
  if (saved && day(saved.at) === day() && (!refresh || Date.now() - saved.at < 60000)) return saved
  if (!loading.has(id))
    loading.set(
      id,
      (async () => {
        try {
          const res = await fetch(feedURL(id, day()), {
            signal: AbortSignal.timeout(12000),
            headers: {
              'User-Agent': 'InternetFM-Local/1.0 (https://github.com/Xuefeng-Zhu/internet-fm)',
            },
          })
          if (!res.ok) throw Error('No data')
          return await storeFeed(id, await res.text())
        } catch (e) {
          if (saved) return { ...saved, stale: true }
          throw e
        }
      })().finally(() => loading.delete(id)),
    )
  return loading.get(id)
}
export async function dailyFeed(id) {
  return load(day() + id).catch(() => editionFor(id))
}
