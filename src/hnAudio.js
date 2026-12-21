// Schedule both sides of the handoff on one audio clock. Returning from pause
// rejoins the station's playhead rather than resuming an old recording.
export function livePlayer() {
  const buffers = new Map(),
    scheduled = new Map()
  let ctx,
    gain,
    level = 0.74,
    connected = false
  function unlock() {
    if (!ctx) {
      ctx = new AudioContext()
      gain = ctx.createGain()
      gain.connect(ctx.destination)
      gain.gain.value = level
    }
    connected = true
    return ctx.resume()
  }
  function volume(v) {
    level = v / 100
    if (gain) gain.gain.setTargetAtTime(level, ctx.currentTime, 0.025)
  }
  function buffer(id) {
    if (!buffers.has(id)) {
      const audio = fetch('/audio/hn-' + id + '.mp3')
        .then((r) => {
          if (!r.ok) throw Error('No recording')
          return r.arrayBuffer()
        })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .catch((err) => {
          buffers.delete(id)
          throw err
        })
      buffers.set(id, audio)
    }
    return buffers.get(id)
  }
  function stop(start) {
    const entry = scheduled.get(start)
    entry?.source?.stop()
    scheduled.delete(start)
  }
  async function cue(id, start, ms, offset) {
    const existing = scheduled.get(start)
    const target = ctx.currentTime + (start - Date.now() - offset) / 1000
    if (existing && Math.abs(existing.target - target) < 0.28) return
    if (existing) stop(start)
    const track = { target }
    scheduled.set(start, track)
    try {
      const clip = await buffer(id)
      if (!connected || scheduled.get(start) !== track) return
      const when = Math.max(ctx.currentTime, target)
      const skip = when - target
      if (skip >= clip.duration || skip >= ms / 1000) return
      const source = ctx.createBufferSource()
      source.buffer = clip
      source.connect(gain)
      source.start(when, skip, ms / 1000 - skip)
      track.source = source
    } catch (e) {
      if (scheduled.get(start) === track) scheduled.delete(start)
      throw e
    }
  }
  async function sync(data, offset) {
    if (!connected) return
    for (const start of scheduled.keys()) if (start < data.start) stop(start)
    for (const option of data.options) buffer(option.id).catch(() => {})
    const current = cue(data.story.id, data.start, data.story.ms, offset)
    const next = data.options[data.winner]
    if (next) await Promise.all([current, cue(next.id, data.end, next.ms, offset)])
    else await current
  }
  function pause() {
    connected = false
    for (const start of scheduled.keys()) stop(start)
  }
  return {
    unlock,
    sync,
    pause,
    volume,
    close() {
      pause()
      ctx?.close()
    },
  }
}
