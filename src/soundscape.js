// Original procedural ambience. Speech is always a recorded MiniMax track.
let engine
export function unlockAudio() {
  try {
    engine ??= new AudioContext()
    if (engine.state === 'suspended') engine.resume().catch(() => {})
  } catch {}
}
export function ambience(scene, volume, depth = 50) {
  const ctx = engine
  if (!ctx || !volume) return
  const bus = ctx.createGain()
  const now = ctx.currentTime
  bus.gain.setValueAtTime(0, now)
  bus.gain.linearRampToValueAtTime(volume * 0.16, now + 0.14)
  bus.connect(ctx.destination)
  const sources = []
  function source(node, gain, dest = bus) {
    const g = ctx.createGain()
    g.gain.value = gain
    node.connect(g).connect(dest)
    node.start()
    sources.push(node)
    return g
  }
  function wave(hz, level, to) {
    const osc = ctx.createOscillator()
    osc.frequency.value = hz
    return source(osc, level, to)
  }
  const clip = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const data = clip.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = clip
  noise.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value =
    {
      sea: 520 - depth * 3,
      gate: 850,
      market: 3600,
      alps: 1100,
      tokyo: 1900,
      aurora: 470,
      static: 6900,
    }[scene] || 1200
  filter.connect(bus)
  const bed = source(noise, scene === 'static' ? 0.62 : scene === 'market' ? 0.13 : 0.32, filter)
  if (scene === 'sea' || scene === 'gate') {
    wave(0.18, 0.18, bed.gain)
    const call = ctx.createOscillator()
    call.frequency.value = scene === 'sea' ? 245 - depth : 182
    wave(0.16, 35, call.frequency)
    const echo = source(call, 0.095)
    wave(0.24, 0.072, echo.gain)
  } else if (scene === 'alps') {
    wave(3.2 + depth / 30, 0.31, bed.gain)
    wave(84, 0.12)
  } else if (scene === 'tokyo') {
    const hum = wave(119, 0.075)
    wave(0.31, 0.062, hum.gain)
  } else if (scene === 'aurora' || scene === 'market') {
    for (const f of [220, 330, 440]) {
      const note = wave(f, 0.042)
      wave(f / 1300, 0.038, note.gain)
    }
  } else if (scene === 'static') {
    const ping = wave(760, 0.05)
    wave(4, 0.05, ping.gain)
  }
  return () => {
    const t = ctx.currentTime
    bus.gain.cancelScheduledValues(t)
    bus.gain.setTargetAtTime(0, t, 0.025)
    for (const src of sources) src.stop(t + 0.13)
    setTimeout(() => bus.disconnect(), 200)
  }
}
