// Keep MP3s out of localStorage. Metadata in the station list references a Cache API entry.
const name = 'internet-fm-recordings-v1'
const temporary = new Map()

export async function saveRecording({ mp3, ...station }) {
  if (!mp3) return station
  const audio = '/listener/' + crypto.randomUUID() + '.mp3'
  const bytes = Uint8Array.from(atob(mp3), (c) => c.charCodeAt(0))
  const blob = new Blob([bytes], { type: 'audio/mpeg' })
  try {
    const cache = await caches.open(name)
    await cache.put(audio, new Response(blob))
  } catch {
    temporary.set(audio, blob)
    station.temporary = true
  }
  return { ...station, audio }
}
export async function loadRecording(path) {
  if (temporary.has(path)) return temporary.get(path)
  const cache = await caches.open(name)
  const response = await cache.match(path)
  if (!response) throw Error('Recording unavailable')
  return response.blob()
}
export async function topicId(method, topic) {
  const bytes = new TextEncoder().encode(JSON.stringify([method, topic.trim()]))
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join('-')
}
