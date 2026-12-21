import { saveRecording, topicId } from './recordings.js'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { CassetteTape, Plus, Radio, ArrowRight, X, ArrowLeft, ListMusic, Info } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource/ibm-plex-mono/500.css'
import './style.css'
import bonus from './aurora.json'
import { presets } from './stations.js'
import { compile, fromArticle, selectScene } from './program.js'
import { Display } from './display.jsx'
import { Scene } from './scenes.jsx'
import { Controls, Scale } from './controls.jsx'
import { clickSound, player, post } from './audio.js'

function useLocal(key) {
  const [v, set] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(key)) || []
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v.filter((item) => !item.temporary)))
    } catch {}
  }, [key, v])
  return [v, set]
}
function Modal({ name, close, children }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
    const m = ref.current
    return () => m.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      aria-label={name}
    >
      <div className="paper">
        <div className="modal-head">
          <h2>{name}</h2>
          <button className="close" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Create({ config, complete, busy, setBusy, custom }) {
  const [method, methodSet] = useState('monid')
  const [text, setText] = useState(''),
    [error, setError] = useState('')
  const clip = method === 'clip',
    paid = method === 'monid'
  async function send(e) {
    e.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true)
    setError('')
    try {
      if (clip) fromArticle(text)
      const requestId = await topicId(method, text)
      const saved = custom.find((s) => s.requestId === requestId)
      if (saved) return complete(saved)
      const r = await post(method, { topic: text.trim(), estimate: config.estimates[method] }, config)
      const data = await r.json().catch(() => null)
      if (!r.ok || !data)
        throw Error(data?.error || 'Station unavailable. Try another topic or play a preset.')
      complete({ ...(await saveRecording(data)), requestId })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={send}>
      <div className="methods">
        {[
          ['wiki', 'Wikipedia'],
          ['clip', 'Paste text'],
          ['monid', 'Monid AI'],
        ].map(([k, n]) => (
          <button
            type="button"
            aria-pressed={method === k}
            key={k}
            disabled={busy}
            onClick={() => {
              methodSet(k)
              setError('')
              setText('')
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <p>
        {clip
          ? 'Paste a short English story. Monid will receive the text for narration. Use only public material.'
          : paid
            ? 'Tavily finds sources and Gemini writes a short show and a dial challenge through Monid. Only use public topics.'
            : 'Tune an English Wikipedia article into a listening game. Monid will receive the excerpt for narration.'}
      </p>
      <label>
        {clip ? 'Story' : paid ? 'Topic' : 'Article title'}
        {clip ? (
          <textarea
            disabled={busy}
            maxLength={520}
            required
            placeholder="Paste 35–520 characters…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        ) : (
          <input
            required
            disabled={busy}
            maxLength={80}
            placeholder={paid ? 'How whales navigate' : 'Aurora'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        )}
      </label>
      {!clip && (
        <div className="suggestions">
          {['Aurora', 'Mars', 'Jazz'].map((t) => (
            <button disabled={busy} key={t} type="button" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      {!config.enabled ? (
        <p>
          {config.enabled === undefined
            ? 'Connecting to the studio…'
            : 'New stations are temporarily unavailable. You can still play the presets.'}
        </p>
      ) : (
        <button className="action" disabled={!text.trim() || busy}>
          {busy
            ? 'Building your station…'
            : config.hosted
              ? 'Create station'
              : 'Create with voice · ~$' + config.estimates[method].toFixed(5)}
          <ArrowRight />
        </button>
      )}
      {config.enabled && (
        <p className="price">
          {config.hosted
            ? 'No API key needed. Up to ' +
              config.limits.visitor +
              ' free requests per network each day, while shared slots last. Recordings stay in this browser.'
            : 'Includes MiniMax voice via Monid. Estimate uses the longest script. Actual charges depend on billed characters. Replay is free.'}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
function Collection({ stations, tapes, only, select }) {
  const entries = stations.filter((s) => !only || tapes.includes(s.id))
  if (!entries.length)
    return (
      <div className="empty">
        <CassetteTape />
        <h3>No tapes yet</h3>
        <p>Listen to a broadcast and solve its dial challenge to save your first tape.</p>
      </div>
    )
  return (
    <div className="station-list">
      {entries.map((s) => (
        <button key={s.id} onClick={() => select(s)}>
          <div className={'art ' + (only ? 'tape' : '')}>
            <Scene scene={s.scene} />
          </div>
          <span>
            <b>{s.title}</b>
            <small>
              {s.freq.toFixed(1)} FM {tapes.includes(s.id) ? ' · Collected' : ''}
            </small>
          </span>
          <ArrowRight />
        </button>
      ))}
    </div>
  )
}
function InfoPanel({ s }) {
  return (
    <>
      <h3>{s.title}</h3>
      <p>{s.origin}</p>
      <p>
        MiniMax speech via Monid · {s.recording.voice.replace(/^English_/, '').replaceAll('_', ' ')} ·{' '}
        {s.recording.cost == null ? 'Check Monid billing' : '$' + s.recording.cost.toFixed(5)}
        <br />
        {s.slot
          ? 'Original music · saved broadcast'
          : s.id === 'aurora'
            ? 'Secret frequency · saved broadcast'
            : 'Custom broadcast · saved locally'}
      </p>
      {s.receipts?.map((x) => (
        <p key={x.provider}>
          {x.provider} · {x.cost === null ? 'See Monid for cost' : '$' + x.cost}
          {x.id && (
            <>
              <br />
              {x.id}
            </>
          )}
        </p>
      ))}
      {s.excerpt && <blockquote>{s.excerpt}</blockquote>}
      {s.url && (
        <a href={s.url} rel="noreferrer" target="_blank">
          {s.source} ↗
        </a>
      )}
      <h3>OpenUI Lang</h3>
      <pre>{compile(s, 'listen') + '\n\n' + compile(s, 'game')}</pre>
      <p>
        Turn the tuning knob or use the arrow keys. Press play to listen. The same knob controls the
        challenge after each story.
      </p>
    </>
  )
}
function App() {
  const [custom, addCustom] = useLocal('ifm:stations:1'),
    [tapes, save] = useLocal('ifm:tapes:1')
  const unlocked = tapes.length > 0
  const stations = [...presets, ...custom, ...(unlocked ? [bonus] : [])].sort((a, b) => a.freq - b.freq)
  const [s, setS] = useState(presets[0]),
    [mode, setMode] = useState('listen'),
    [value, setValue] = useState(0)
  const [modal, setModal] = useState(''),
    [volume, setVolume] = useState(74),
    [busy, setBusy] = useState(false)
  const [state, setState] = useState('idle'),
    [progress, setProgress] = useState(0),
    [error, setError] = useState('')
  const [config, configure] = useState({})
  const playing = state === 'playing',
    active = playing || state === 'loading'
  const engine = useRef()
  if (!engine.current)
    engine.current = player(
      setState,
      setProgress,
      () => {
        setValue(0)
        setMode('game')
      },
      () => {
        setError('Audio unavailable. Read the story to play.')
        setMode('read')
      },
    )
  const radio = engine.current
  useEffect(() => {
    fetch('/api/status')
      .then((r) => r.json())
      .then(configure)
      .catch(() => configure({ enabled: false }))
    return radio.stop
  }, [])
  useEffect(() => radio.setVolume(volume / 100), [volume])
  const noise = (t = false) => clickSound(volume / 100, t)
  function select(next, autoplay = active) {
    radio.stop()
    setError('')
    setS(next)
    setModal('')
    setMode('listen')
    setValue(0)
    noise(true)
    if (autoplay) radio.play(next)
  }
  const tune = (delta) =>
    select(
      stations[(((stations.indexOf(s) + delta) % stations.length) + stations.length) % stations.length],
    )
  function turn(delta) {
    if (mode !== 'game') return tune(delta)
    noise()
    const n = s.game.choices?.length
    setValue((v) => (n ? (((v + delta) % n) + n) % n : Math.max(0, Math.min(100, v + delta * 10))))
  }
  const won = s.game.answer === value
  function check() {
    noise()
    if (won && !tapes.includes(s.id)) save([...tapes, s.id])
    setMode('result')
  }
  function open(view) {
    if (view === 'secret') return select(bonus, true)
    if (view === 'next') return tune(1)
    if (view === 'game') {
      radio.stop()
      setValue(0)
    }
    setMode(view)
  }
  function onPlay() {
    noise()
    if (playing) return radio.pause()
    if (state === 'loading') return radio.stop()
    setMode('listen')
    setError('')
    if (state === 'paused') radio.resume()
    else radio.play(s)
  }
  function popup(name) {
    if (playing) radio.pause()
    if (state === 'loading') radio.stop()
    setModal(name)
  }
  function complete(item) {
    const existing = custom.find((x) => x.audio === item.audio)
    if (existing) return select(existing, true)
    const n = custom.length
    const freq = [90.4, 96, 100.5, 104.5, 107.9, 89.3, 92, 94.8, 97.5, 99.6, 101.4, 103.4, 105.6][n]
    if (!freq) throw Error('Your band is full.')
    const next = { ...item, scene: selectScene(item.script), freq, id: crypto.randomUUID() }
    addCustom([...custom, next])
    select(next, true)
    if (next.temporary)
      setError('Storage unavailable. This station is playable until you close the page.')
  }
  useEffect(() => {
    function key(e) {
      if (modal || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
        e.preventDefault()
        onPlay()
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        turn(e.key === 'ArrowLeft' ? -1 : 1)
        if (mode === 'game' && e.target.tagName === 'BUTTON') e.target.blur()
      }
      if (
        e.key === 'Enter' &&
        mode === 'game' &&
        (e.target.tagName !== 'BUTTON' || e.target.closest('.answers'))
      ) {
        e.preventDefault()
        check()
      }
      if (e.key === 'Escape') open('listen')
      if (/^[1-5]$/.test(e.key)) select(presets[+e.key - 1])
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <>
      <header>
        <div className="wordmark">
          <img src="/mark.svg" alt="" />
          Internet FM
        </div>
        <nav>
          <button aria-label="Station list" onClick={() => popup('Stations')}>
            <ListMusic />
            <span>Stations</span>
          </button>
          <button aria-label="My tapes" onClick={() => popup('My tapes')}>
            <CassetteTape />
            <span>My tapes{tapes.length ? ' (' + tapes.length + ')' : ''}</span>
          </button>
          <button className="create" aria-label="New station" onClick={() => popup('New station')}>
            <Plus />
            <span>New station</span>
          </button>
        </nav>
      </header>
      <main>
        <div className="device">
          <div className="antenna">
            <i />
            <b />
          </div>
          <div className="feet" />
          <section className="cabinet" aria-label="Internet FM receiver">
            <div className="hardware">
              <div className="driver">
                <div className="grille">
                  <div />
                </div>
                <div className="brand">
                  <i />
                  <i />
                  <i />
                  <i /> <b>IFM-01</b>
                  <span>STEREO</span>
                </div>
              </div>
              <div className="unit">
                <div className="bezel">
                  <Display
                    {...{
                      s,
                      mode,
                      progress,
                      playing,
                      value,
                      open,
                      check,
                      won,
                      secret: won && tapes.length === 1 && s.id !== bonus.id,
                    }}
                    choose={setValue}
                    replay={onPlay}
                    showCode={() => popup('Signal info')}
                  />
                </div>
                <Scale stations={stations} s={s} select={select} />
              </div>
            </div>
            <Controls
              {...{
                playing,
                state,
                onPlay,
                volume,
                setVolume,
                tune,
                turn,
                mode,
                check,
                stations,
                value,
              }}
              station={s}
            />
          </section>
        </div>
        <div className="guide">
          {error ? (
            <span role="alert">{error}</span>
          ) : (
            <>
              <span>
                <kbd>
                  <ArrowLeft />
                </kbd>
                <kbd>
                  <ArrowRight />
                </kbd>
                {mode === 'game' ? 'Choose' : 'Tune'}
              </span>
              <span>
                <kbd>{mode === 'game' ? 'Enter' : 'Space'}</kbd>
                {mode === 'game' ? 'Lock in' : 'Play / pause'}
              </span>
              <span>
                <kbd>1–5</kbd>Presets
              </span>
            </>
          )}
          <button onClick={() => popup('Signal info')}>
            <Info />
            Signal info
          </button>
        </div>
      </main>
      {modal && (
        <Modal
          name={modal}
          close={() => {
            if (!busy) setModal('')
          }}
        >
          {modal === 'New station' ? (
            custom.length >= 13 ? (
              <p>All thirteen custom frequencies are in use.</p>
            ) : (
              <Create {...{ config, complete, busy, setBusy, custom }} />
            )
          ) : modal === 'Signal info' ? (
            <InfoPanel s={s} />
          ) : (
            <Collection
              stations={stations}
              tapes={tapes}
              only={modal === 'My tapes'}
              select={(s) => select(s, true)}
            />
          )}
        </Modal>
      )}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
