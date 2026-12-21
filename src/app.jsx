import { Lab, LangView, ProgramPreview, ChangeScreen } from './Lab.jsx'
import { validatePanel } from './panel.js'
import demo from './pendulum.json'
import { Moon, CodeXml } from 'lucide-react'
import { RecordingDeck } from './RecordingDeck.jsx'
import { saveRecording, topicId } from './recordings.js'
import React, { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { CassetteTape, Plus, Radio, ArrowRight, X, ArrowLeft, ListMusic, Info } from 'lucide-react'
import '@fontsource-variable/dm-sans'
import '@fontsource/ibm-plex-mono/500.css'
import './style.css'
import './wildcard.css'
import './adventure.css'
import { ambience, unlockAudio } from './soundscape.js'
import { build } from './service.js'
import { mysteries, Secrets, Share, Trace, Ask, Live, sleeve } from './studio.jsx'
import { customBand, desks, hostFor, hosts, secrets } from './band.js'
import extras from './extras.json'
import bonus from './aurora.json'
import { presets } from './stations.js'
import { compile, fromArticle, selectScene } from './program.js'
import { Display } from './display.jsx'
import { Scene } from './scenes.jsx'
import { Controls, Scale } from './controls.jsx'
import { clickSound, player } from './audio.js'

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
function Modal({ name, close, children, busy }) {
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
          <button className="close" disabled={busy} aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Create({ config, complete, busy, setBusy, custom }) {
  const [program, showProgram] = useState('')
  const [publish, setPublish] = useState(true),
    [steps, trace] = useState([]),
    [host, setHost] = useState('')
  const [method, methodSet] = useState('monid')
  const [text, setText] = useState(''),
    [error, setError] = useState('')
  const clip = method === 'clip',
    paid = method === 'monid'
  async function send(e) {
    e.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true)
    showProgram('')
    setError('')
    try {
      if (clip) fromArticle(text)
      trace([])
      const requestId = await topicId(['lang', method, host, publish], text)
      const saved = custom.find((s) => s.requestId === requestId && !(s.expires < Date.now()))
      if (saved) return complete(saved)
      const data = await build(config, method, text.trim(), {
        host,
        share: publish,
        onProgram: showProgram,
        report: (p) => trace((a) => [...a, p]),
      })
      complete({ ...data, requestId })
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (busy && program)
    return (
      <ProgramPreview code={program} title="Generated screen">
        <p role="status">{steps.at(-1)?.label}</p>
      </ProgramPreview>
    )
  if (busy)
    return (
      <RecordingDeck title={clip ? 'Listener story' : text.trim()} steps={steps}>
        <Trace steps={steps} />
      </RecordingDeck>
    )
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
              setPublish(k !== 'clip')
              trace([])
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
          ? 'Paste a short English story. Monid receives the text for narration and screen design. Use only public material.'
          : paid
            ? 'Gemini writes the show and designs a playable OpenUI screen using web sources through Monid. Only use public topics.'
            : 'Tune an English Wikipedia article into a listening game. Monid receives the excerpt for narration and screen design.'}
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
          {['Volcanoes', 'Mars', 'Ancient Rome'].map((t) => (
            <button disabled={busy} key={t} type="button" onClick={() => setText(t)}>
              {t}
            </button>
          ))}
        </div>
      )}
      <label className="hostSelect">
        Host
        <select disabled={busy} value={host} onChange={(e) => setHost(e.target.value)}>
          <option value="">Auto · match the scene</option>
          {Object.entries(hosts).map(([k, v]) => (
            <option key={k} value={k}>
              {k} · {v.style}
            </option>
          ))}
        </select>
      </label>
      <label className="publish">
        <input
          type="checkbox"
          checked={publish}
          disabled={busy}
          onChange={(e) => setPublish(e.target.checked)}
        />
        Make a shareable cassette
      </label>
      <p className="price">
        {publish
          ? 'Save audio, story, artwork and challenge on the server for 14 days. Anyone with the link can play.'
          : 'Keep the recording in this browser only.'}
      </p>
      <Trace steps={steps} busy={busy} />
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
              : 'Create with voice · ~$' +
                (config.estimates[method] + (publish ? config.estimates.artwork : 0)).toFixed(5)}
          <ArrowRight />
        </button>
      )}
      {config.enabled && (
        <p className="price">
          {config.hosted
            ? 'No API key needed. Up to ' +
              config.limits.visitor +
              ' free requests per network each day, while shared slots last.'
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
            {only ? (
              <img src={s.expires < Date.now() ? extras.aurora.sleeve : sleeve(s)} alt="" />
            ) : (
              <Scene scene={s.scene} />
            )}
          </div>
          <span>
            <b>{s.title}</b>
            <small>
              {s.freq.toFixed(1)} FM · {hostFor(s)}{' '}
              {s.edition ? new Date(s.edition).toLocaleString() : ''}{' '}
              {tapes.includes(s.id) ? ' · Collected' : ''}
            </small>
          </span>
          <ArrowRight />
        </button>
      ))}
    </div>
  )
}
function InfoPanel({ s, lang }) {
  return (
    <>
      <h3>{s.title}</h3>
      <p>
        {s.origin} · {hostFor(s)}
      </p>
      {s.edition && (
        <p>
          {s.channel} · {new Date(s.edition).toLocaleString()} · Search window of one {s.window}
        </p>
      )}
      {s.published && <p>Source published {new Date(s.published).toLocaleString()}</p>}
      {s.cached && (
        <p>
          Replayed from this hour’s archive at no extra charge. Original production details below.
        </p>
      )}
      <Trace steps={s.trace} />
      <p>
        MiniMax speech via Monid · {s.recording.voice.replace(/^English_/, '').replaceAll('_', ' ')}{' '}
        · {s.recording.cost == null ? 'Check Monid billing' : '$' + s.recording.cost.toFixed(5)}
        <br />
        {s.slot
          ? 'Original music · saved broadcast'
          : s.id === 'aurora'
            ? 'Secret frequency · saved broadcast'
            : s.mystery
              ? 'Hidden broadcast'
              : s.id === demo.id
                ? 'AI example · saved broadcast'
                : s.tape
                  ? 'Archived broadcast'
                  : 'Custom broadcast · saved locally'}
      </p>
      {s.receipts?.map((x, i) => (
        <p key={x.provider + i}>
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
      {(s.art || extras[s.id]?.art) && (
        <p>MiniMax image-01 · sleeve · ${(s.art || extras[s.id].art).cost?.toFixed(5)}</p>
      )}
      <h3>OpenUI Lang</h3>
      {lang && <pre>{lang}</pre>}
      <pre>
        {['listen', ...(lang ? [] : ['explore']), 'hold', 'game', 'result']
          .map((m) => compile(s, m))
          .join('\n\n')}
      </pre>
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
  const [found, discover] = useLocal('ifm:signals:1')
  const [revisions, revise] = useLocal('ifm:revisions:1')
  const [transparent, inspect] = useState(false)
  const [feedback, respond] = useState('')
  const [hour, setHour] = useState(new Date().getHours())
  const [scan, setScan] = useState(null),
    [question, setQuestion] = useState('')
  const seeking = useRef(null)
  const eligible = secrets(tapes, hour)
  const available = mysteries.filter((m) => eligible.some((x) => m.id === x.id))
  const unlocked = tapes.length > 0 || found.includes('aurora')
  const collection = [
    ...presets,
    ...(found.includes(demo.id) ? [demo] : []),
    ...custom,
    ...(unlocked ? [bonus] : []),
    ...mysteries.filter((m) => found.includes(m.id)),
  ]
  const [s, setS] = useState(presets[0]),
    [mode, setMode] = useState('listen'),
    [value, setValue] = useState(0)
  const edits = revisions.filter((x) => x.id === s.id)
  const lang = edits[0]?.lang || s.lang
  const detail = React.useMemo(() => (lang ? validatePanel(lang) : null), [lang])
  const patch = mode === 'patch' && !!detail
  const [modal, setModal] = useState(''),
    [volume, setVolume] = useState(74),
    [busy, setBusy] = useState(false)
  const [state, setState] = useState('idle'),
    [progress, setProgress] = useState(0),
    [error, setError] = useState('')
  const [config, configure] = useState({})
  const playing = state === 'playing',
    active = playing || state === 'loading'
  const stations = collection
    .filter(
      (x) =>
        !x.desk ||
        x === s ||
        ((!s.desk || x.desk !== s.desk) && custom.find((y) => y.desk === x.desk) === x),
    )
    .sort((a, b) => a.freq - b.freq)
  const exploring = useRef(false)
  exploring.current = mode === 'explore' || !!patch
  const engine = useRef()
  if (!engine.current)
    engine.current = player(
      setState,
      setProgress,
      () => {
        if (!exploring.current) {
          setValue(0)
          setMode('game')
        }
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
    const timer = setInterval(() => setHour(new Date().getHours()), 15000)
    const incoming = new URLSearchParams(location.search).get('tape')
    if (incoming) {
      const shared = [...collection, demo, bonus, ...mysteries].find(
        (m) => m.id === incoming || m.tape === incoming,
      )
      if (shared) select(shared, false)
      else {
        setBusy(true)
        setError('Loading shared tape…')
        fetch('/api/tape?id=' + encodeURIComponent(incoming))
          .then((r) => r.json())
          .then(async (item) => {
            if (!item.tape) throw Error('This tape is unavailable or expired.')
            complete(await saveRecording(item), false)
          })
          .catch((e) => setError(e.message))
          .finally(() => setBusy(false))
      }
    }
    document.addEventListener('pointerdown', unlockAudio)
    document.addEventListener('keydown', unlockAudio)
    return () => {
      clearInterval(timer)
      radio.stop()
      document.removeEventListener('pointerdown', unlockAudio)
      document.removeEventListener('keydown', unlockAudio)
    }
  }, [])
  useEffect(() => radio.setVolume(volume / 100), [volume])
  const level = mode === 'explore' ? value : 50
  useEffect(() => {
    if (scan) return ambience('static', (volume / 100) * (1 - scan.power / 110))
    if (!modal && (playing || mode === 'explore')) return ambience(s.scene, volume / 100, level)
  }, [scan, playing, mode, modal, s, volume, level])
  const noise = (t = false) => clickSound(volume / 100, t)
  function select(next, autoplay = active) {
    if ((next.mystery || next === bonus || next === demo) && !found.includes(next.id))
      discover([...found, next.id])
    radio.stop()
    setError('')
    setS(next)
    setModal('')
    const generated = next.lang || revisions.some((x) => x.id === next.id)
    setMode(generated ? 'patch' : 'listen')
    if (generated) inspect(true)
    respond('')
    setValue(0)
    noise(true)
    if (autoplay) radio.play(next)
  }
  function preview(freq) {
    if (!seeking.current) {
      seeking.current = { active }
      if (playing) radio.pause()
      if (state === 'loading') radio.stop()
    }
    const f = Math.max(88, Math.min(108, Math.round(freq * 10) / 10))
    const nearest = (list) =>
      list.reduce((a, b) => (Math.abs(a.freq - f) <= Math.abs(b.freq - f) ? a : b))
    const near = nearest([...stations, ...available])
    const power = Math.max(0, Math.round(100 - 100 * Math.abs(near.freq - f)))
    seeking.current.next = power >= 65 ? near : nearest(stations)
    setScan({
      f,
      power,
      label:
        power < 15
          ? 'White noise'
          : power < 65
            ? 'Weak signal'
            : stations.includes(near)
              ? near.title
              : 'Unknown signal',
    })
  }
  function release(cancel) {
    const pending = seeking.current
    if (!pending) return
    seeking.current = null
    setScan(null)
    if (!cancel && pending.next !== s) select(pending.next, pending.active)
    else if (pending.active) resume()
  }
  function resume() {
    setModal('')
    if (detail && value >= detail.values.length) dial(0)
    setMode(detail ? 'patch' : 'listen')
    if (state === 'paused') radio.resume()
    else if (!active) radio.play(s)
  }
  function hold() {
    if (mode === 'hold') return resume()
    if (playing) radio.pause()
    if (state === 'loading') radio.stop()
    setMode('hold')
  }
  const tune = (delta) =>
    select(
      stations[
        (((stations.indexOf(s) + delta) % stations.length) + stations.length) % stations.length
      ],
    )
  function dial(v) {
    respond('')
    setValue(v)
  }
  function apply(code, title) {
    validatePanel(code)
    revise(
      [
        { lang: code, title, id: s.id },
        ...revisions.filter((x) => x.id !== s.id || x.lang !== code),
      ].slice(0, 36),
    )
    setModal('')
    setMode('patch')
    dial(0)
    inspect(true)
    if (state === 'paused') radio.resume()
  }
  function turn(delta) {
    if (patch) {
      noise()
      respond('')
      return setValue((v) => Math.max(0, Math.min(detail.values.length - 1, v + delta)))
    }
    if (mode === 'explore') {
      noise()
      return setValue((v) => Math.max(0, Math.min(100, v + delta * 5)))
    }
    if (mode !== 'game') return tune(delta)
    noise()
    const n = s.game.choices?.length
    setValue((v) => (n ? (((v + delta) % n) + n) % n : Math.max(0, Math.min(100, v + delta * 10))))
  }
  const won = s.game.answer === value
  function check() {
    noise()
    if (patch) {
      const ok = value === detail.task.answer
      respond(ok ? 'Signal locked!' : 'Try a different setting')
      if (ok && !tapes.includes(s.id)) save([...tapes, s.id])
      return
    }
    if (won && !tapes.includes(s.id)) save([...tapes, s.id])
    setMode('result')
  }
  function open(view) {
    if (view === 'secret') return select(bonus, true)
    if (view === 'next') return tune(1)
    if (view === 'explore' && lang) {
      dial(0)
      return setMode('patch')
    }
    if (view === 'explore') setValue(0)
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
    if (!patch) setMode('listen')
    setError('')
    if (state === 'paused') radio.resume()
    else radio.play(s)
  }
  function popup(name) {
    if (playing) radio.pause()
    if (state === 'loading') radio.stop()
    setModal(name)
  }
  function complete(item, play = true) {
    const existing = custom.find(
      (x) => x.audio === item.audio || (item.tape && x.tape === item.tape),
    )
    if (existing) return select(existing, play)
    const freq =
      desks.find((d) => d.id === item.desk)?.freq ||
      item.freq ||
      customBand.find((f) => !custom.some((x) => x.freq === f))
    const next = {
      ...item,
      scene: item.scene || selectScene(item.script),
      freq: freq || 90.4,
      id: item.tape || crypto.randomUUID(),
    }
    if (freq) addCustom([next, ...custom])
    select(next, play)
    if (!freq) setError('Band full. This shared tape plays until you tune away.')
    else if (next.temporary) setError('Storage unavailable. Keep this tab open to listen.')
    else if (next.archiveError) setError('Archive unavailable. Recorded in this browser only.')
  }
  useEffect(() => {
    function key(e) {
      if (modal || scan || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.code === 'Space' && e.target.tagName !== 'INPUT') {
        e.preventDefault()
        onPlay()
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (patch && e.target.tagName === 'INPUT') return
        e.preventDefault()
        turn(e.key === 'ArrowLeft' ? -1 : 1)
        if (mode === 'game' && e.target.tagName === 'BUTTON') e.target.blur()
      }
      if (
        e.key === 'Enter' &&
        (mode === 'game' || patch) &&
        (e.target.tagName !== 'BUTTON' || e.target.closest('.answers'))
      ) {
        e.preventDefault()
        check()
      }
      if (e.code === 'KeyH' && !e.repeat) hold()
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
          <button
            className="moon-key"
            aria-label="Moon Rescue"
            onClick={() => location.assign('?adventure=moon')}
          >
            <Moon />
            <span>Moon Rescue</span>
          </button>
          <button
            className="inspect-key"
            aria-label="OpenUI source"
            aria-pressed={transparent}
            onClick={() => inspect(!transparent)}
          >
            <CodeXml />
            <span>OpenUI</span>
          </button>
          <button
            aria-label="Live channels"
            className="liveKey"
            onClick={() => popup('Live channels')}
          >
            <Radio /> <span>Live</span>
          </button>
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
      <main className={transparent ? 'transparent' : ''}>
        {transparent && (
          <LangView
            title={s.title}
            generated={!!patch && !scan}
            code={scan ? compile(s, 'scan') : patch ? lang : compile(s, mode)}
            index={value}
            detail={!scan && patch ? detail : null}
          >
            {patch && <small>Illustrative model · check the source in Signal info</small>}
            <div className="lang-actions">
              {detail && !patch && <button onClick={() => open('explore')}>Show AI screen</button>}
              {!detail && <button onClick={() => select(demo, true)}>Play AI example</button>}
              {mode !== 'hold' && (
                <button onClick={() => popup('Change screen')}>Change screen</button>
              )}
              {edits.length > 0 && (
                <button
                  onClick={() => {
                    revise(revisions.filter((x) => x !== edits[0]))
                    dial(0)
                    setMode(edits.length > 1 || s.lang ? 'patch' : 'listen')
                  }}
                >
                  Undo
                </button>
              )}
            </div>
            {patch && <small>{edits[0]?.title || s.topic || 'Original model output'}</small>}
          </LangView>
        )}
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
                  <button
                    className="holdKey"
                    aria-label="Hold broadcast"
                    title="Pause and ask the host (H)"
                    onClick={hold}
                  >
                    {mode === 'hold' ? 'RESUME' : 'HOLD'}
                  </button>
                </div>
              </div>
              <div className="unit">
                <div className="bezel">
                  {patch && !scan ? (
                    <Lab
                      lang={lang}
                      index={value}
                      change={dial}
                      feedback={feedback}
                      check={check}
                      back={() => open('listen')}
                    />
                  ) : (
                    <Display
                      {...{
                        s,
                        hasProgram: !!lang,
                        redesign: () => popup('Change screen'),
                        mode: scan ? 'scan' : mode,
                        scan,
                        resume,
                        ask: (q) => {
                          setQuestion(q)
                          popup('Ask the host')
                        },
                        share: () => popup('Share tape'),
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
                  )}
                </div>
                <Scale {...{ stations, s, select, scan, preview, release }} />
              </div>
            </div>
            <Controls
              {...{
                playing,
                scan,
                preview,
                release,
                state,
                onPlay,
                volume,
                setVolume,
                tune,
                turn,
                mode,
                check,
                stations,
                patchMax: patch ? detail.values.length - 1 : null,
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
                {patch
                  ? 'Adjust'
                  : mode === 'game'
                    ? 'Choose'
                    : mode === 'explore'
                      ? 'Explore'
                      : 'Tune'}
              </span>
              <span>
                <kbd>{mode === 'game' || patch ? 'Enter' : 'Space'}</kbd>
                {mode === 'game' || patch ? 'Lock in' : 'Play / pause'}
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
          <button onClick={() => popup('Share tape')}>
            <CassetteTape />
            Share tape
          </button>
        </div>
      </main>
      {modal && (
        <Modal
          name={modal}
          busy={busy}
          close={() => {
            if (!busy) setModal('')
          }}
        >
          {modal === 'New station' && !busy && (
            <button className="quest-entry" onClick={() => location.assign('?adventure=new')}>
              <Radio /> Create an interactive adventure <ArrowRight />
            </button>
          )}
          {modal === 'My tapes' && (
            <button className="quest-entry" onClick={() => location.assign('?adventure=tapes')}>
              <CassetteTape /> Adventure saves <ArrowRight />
            </button>
          )}
          {modal === 'New station' ? (
            custom.filter((x) => !x.desk).length >= 13 ? (
              <p>All thirteen custom frequencies are in use.</p>
            ) : (
              <Create {...{ config, complete, busy, setBusy, custom }} />
            )
          ) : modal === 'Share tape' ? (
            <>
              {edits.length > 0 && (
                <p>
                  Sharing the original recording and screen. Personal changes stay in this browser.
                </p>
              )}
              <Share s={s} />
            </>
          ) : modal === 'Live channels' ? (
            <Live {...{ config, complete, busy, setBusy, custom }} />
          ) : modal === 'Change screen' ? (
            <ChangeScreen
              {...{
                config,
                s,
                previous: lang,
                busy,
                setBusy,
                apply,
                history: edits.slice(1),
                restore: (v) => apply(v.lang, v.title),
              }}
            />
          ) : modal === 'Ask the host' ? (
            <Ask
              {...{
                config,
                busy,
                setBusy,
                s,
                initial: question,
                resume,
                volume,
                previous: lang,
                apply,
              }}
            />
          ) : modal === 'Signal info' ? (
            <InfoPanel s={s} lang={lang} />
          ) : (
            <>
              {modal === 'Stations' && (
                <Secrets
                  {...{
                    available,
                    select,
                    found: found.filter((x) => x !== 'aurora' && x !== demo.id),
                  }}
                />
              )}
              <Collection
                stations={collection}
                tapes={tapes}
                only={modal === 'My tapes'}
                select={(s) => select(s, true)}
              />
            </>
          )}
        </Modal>
      )}
    </>
  )
}
const id = new URLSearchParams(location.search).get('adventure')
const Adventure = React.lazy(() => import('./Adventure.jsx'))
createRoot(document.getElementById('root')).render(
  id ? (
    <React.Suspense fallback={<main>Tuning in…</main>}>
      <Adventure id={id} />
    </React.Suspense>
  ) : (
    <App />
  ),
)
