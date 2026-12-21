import { loadRecording } from './recordings.js'
let sound
export function clickSound(volume, tune = false) {
  try {
    sound ??= new AudioContext()
    if (sound.state === 'suspended') sound.resume()
    const duration = tune ? 0.21 : 0.04
    const buf = sound.createBuffer(1, Math.round(duration * sound.sampleRate), sound.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2)
    const player = sound.createBufferSource(),
      amp = sound.createGain(),
      filter = sound.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = tune ? 2400 : 800
    player.buffer = buf
    amp.gain.value = volume * (tune ? 0.22 : 0.5)
    player.connect(filter).connect(amp).connect(sound.destination)
    player.start()
  } catch {}
}
export const post = (route, data, config) =>
  fetch('/api/' + route, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-radio': config.hosted ? 'create' : config.token },
    body: JSON.stringify(data),
  })
export function player(setState, progress, onEnd, onError) {
  let audio,
    current,
    objectUrl,
    volume = 0.74
  function stop() {
    current = null
    if (audio) {
      audio.onended = audio.ontimeupdate = audio.onerror = null
      audio.pause()
      audio = null
    }
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl)
      objectUrl = null
    }
    setState('idle')
    progress(0)
  }
  function end() {
    stop()
    onEnd()
  }
  const failed = () => {
    stop()
    onError()
  }
  async function play(s) {
    stop()
    const key = (current = {})
    setState('loading')
    if (!s.audio) return failed()
    let src = s.audio
    if (src.startsWith('/listener/')) {
      try {
        const blob = await loadRecording(src)
        if (current !== key) return
        src = objectUrl = URL.createObjectURL(blob)
      } catch {
        if (current === key) failed()
        return
      }
    }
    audio = new Audio(src)
    audio.volume = volume
    audio.onended = end
    audio.ontimeupdate = () => progress(audio?.duration ? audio.currentTime / audio.duration : 0)
    audio.onerror = failed
    try {
      await audio.play()
      if (current === key) setState('playing')
    } catch {
      if (current === key) failed()
    }
  }
  return {
    stop,
    play,
    setVolume(v) {
      volume = v
      if (audio) audio.volume = v
    },
    pause() {
      if (audio) audio.pause()
      setState('paused')
    },
    resume() {
      const source = audio
      if (source)
        source.play().catch(() => {
          if (source === audio) failed()
        })
      setState('playing')
    },
  }
}
