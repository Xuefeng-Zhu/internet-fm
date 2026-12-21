import React, { useRef } from 'react'
import { Volume2, VolumeX, SkipBack, SkipForward, Play, Pause, LoaderCircle } from 'lucide-react'
function Knob({ label, value, max, change, press, rotation, step = 1, icon, sweep, release }) {
  const origin = useRef(null)
  const travel = label === 'Volume' ? 1.5 : 20
  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId)
    origin.current = { start: e.clientX - e.clientY, dragged: false }
  }
  function move(e) {
    const o = origin.current
    if (!o) return
    const shift = e.clientX - e.clientY - o.start
    if (!o.dragged && Math.abs(shift) < 6) return
    if (sweep) {
      o.dragged = true
      sweep(shift / travel)
      return
    }
    const delta = Math.trunc(shift / travel)
    if (delta) {
      change(delta * step)
      o.start += delta * travel
      o.dragged = true
    }
  }
  return (
    <div className={'dial ' + label.toLowerCase()}>
      <div className="notches" />
      <button
        type="button"
        className="knob"
        aria-label={label}
        aria-valuemin="0"
        aria-valuenow={value}
        aria-valuemax={max}
        role="slider"
        title={
          label === 'Volume'
            ? 'Drag to change volume · Click to mute'
            : 'Drag or scroll to tune · Click to advance or confirm'
        }
        onPointerDown={down}
        onPointerMove={move}
        onPointerCancel={() => {
          origin.current = null
          release?.(true)
        }}
        onPointerUp={() => {
          if (!origin.current?.dragged) press()
          else release?.(false)
          origin.current = null
        }}
        onClick={(e) => {
          if (e.detail === 0) press()
        }}
        onKeyDown={(e) => {
          if (e.key.startsWith('Arrow')) {
            e.preventDefault()
            e.stopPropagation()
            change(['ArrowLeft', 'ArrowDown'].includes(e.key) ? -step : step)
          }
        }}
        onWheel={(e) => change(Math.sign(e.deltaY) * step)}
      >
        <span style={{ transform: 'rotate(' + rotation + 'deg)' }} />
      </button>
      <label>
        {icon}
        {label}
      </label>
    </div>
  )
}
export function Controls({
  playing,
  patchMax,
  adventure,
  setStep,
  state,
  onPlay,
  volume,
  setVolume,
  tune,
  station,
  stations,
  turn,
  value,
  mode,
  check,
  scan,
  preview,
  release,
}) {
  const muted = useRef(74)
  const lab = mode === 'explore'
  const game = mode === 'game'
  const max =
    patchMax ??
    (lab ? 100 : game ? (station.game.max ?? station.game.choices.length - 1) : stations.length - 1)
  const idx = game || lab || patchMax ? value : stations.indexOf(station)
  return (
    <div className="controls">
      <Knob
        label="Volume"
        value={volume}
        max={100}
        rotation={-138 + 2.76 * volume}
        change={(d) => setVolume((v) => Math.min(100, Math.max(0, v + d)))}
        press={() => {
          if (volume) muted.current = volume
          setVolume(volume ? 0 : muted.current)
        }}
        icon={volume ? <Volume2 /> : <VolumeX />}
      />
      <div className="transport">
        <button
          aria-label={adventure ? 'Previous setting' : 'Previous station'}
          onClick={() => tune(-1)}
        >
          <SkipBack />
        </button>
        <button aria-label={playing ? 'Pause' : 'Play'} className="play" onClick={onPlay}>
          {state === 'loading' ? <LoaderCircle className="spin" /> : playing ? <Pause /> : <Play />}
        </button>
        <button aria-label={adventure ? 'Next setting' : 'Next station'} onClick={() => tune(1)}>
          <SkipForward />
        </button>
      </div>
      <div className="presets">
        <div className="legend">{adventure ? 'Dial steps' : 'Presets'}</div>
        <div className="keybed">
          {adventure
            ? [0, 1, 2, 3, 4].map((i) => (
                <button
                  key={i}
                  aria-pressed={idx === i}
                  onClick={() => setStep(i)}
                  aria-label={'Step ' + (i + 1)}
                >
                  {i + 1}
                </button>
              ))
            : stations
                .filter((s) => s.slot)
                .map((s, i) => (
                  <button
                    key={s.id}
                    title={s.title}
                    aria-label={'Preset ' + (i + 1) + ' ' + s.title}
                    aria-pressed={s === station}
                    onClick={() => tune(stations.indexOf(s) - stations.indexOf(station))}
                  >
                    {i + 1}
                  </button>
                ))}
        </div>
      </div>
      <Knob
        label="Tuning"
        value={idx}
        max={max}
        rotation={
          -136 + (game || lab || patchMax ? idx / max : ((scan?.f ?? station.freq) - 88) / 20) * 272
        }
        sweep={
          game || lab || patchMax
            ? null
            : (delta) => {
                const at = Math.min(stations.length - 1, Math.max(0, idx + delta))
                const a = stations[Math.floor(at)],
                  b = stations[Math.ceil(at)]
                preview(a.freq + (b.freq - a.freq) * (at % 1))
              }
        }
        release={release}
        change={turn}
        press={game || patchMax ? check : () => turn(1)}
      />
    </div>
  )
}
export function Scale({ stations, s, select, scan, preview, release }) {
  const track = useRef()
  const drag = (e) => {
    const b = track.current.getBoundingClientRect()
    const f = 88 + (20 * (e.clientX - b.left)) / b.width
    preview(f)
  }
  return (
    <div className="scale">
      <div
        ref={track}
        onPointerUp={() => release(false)}
        onPointerCancel={() => release(true)}
        className="rail"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e)
        }}
      >
        {Array.from({ length: 101 }, (_, i) => (
          <i
            style={{ left: i + '%' }}
            key={i}
            className={i % 10 === 0 ? 'major' : i % 5 === 0 ? 'mid' : ''}
          >
            {i % 10 === 0 && <b>{i / 5 + 88}</b>}
          </i>
        ))}
        {stations.map((x) => (
          <button
            key={x.id}
            className={x.interactive ? 'pin game-pin' : 'pin'}
            title={
              x.title + ' · ' + x.freq.toFixed(1) + ' FM' + (x.interactive ? ' · Live game' : '')
            }
            aria-label={'Tune ' + x.freq}
            onClick={(e) => {
              if (e.detail === 0) select(x)
            }}
            style={{ left: (x.freq - 88) * 5 + '%' }}
          />
        ))}
        <div
          className="needle"
          style={{
            transition: scan ? 'none' : undefined,
            left: ((scan?.f ?? s.freq) - 88) * 5 + '%',
          }}
        />
      </div>
    </div>
  )
}
