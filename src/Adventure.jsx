import React, { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, CassetteTape, CodeXml, Moon, Radio, RotateCcw } from 'lucide-react'
import { MissionPanel, MissionSource } from './MissionPanel.jsx'
import { Controls } from './controls.jsx'
import { clickSound, player } from './audio.js'
import { saveRecording } from './recordings.js'
import { RecordingDeck } from './RecordingDeck.jsx'
import { mission } from './mission.js'
import {
  tapes,
  storeTape,
  createRun,
  commit,
  tune,
  advance,
  requestFor,
  transmit,
} from './expedition.js'
import relay from './relay.json'
import moon from './moon.json'
import './adventure.css'

function open(id) {
  location.assign(id ? '?adventure=' + id : './')
}
function createMoon() {
  return { ...createRun('Moon Rescue', moon), moon: true }
}
function initialize(id) {
  if (id === 'moon') return createMoon()
  const saved = tapes().find((t) => t.id === id)
  return saved ? { ...saved, source: 'Saved program' } : null
}
export default function Adventure({ id }) {
  const [run, render] = useState(() => initialize(id)),
    current = useRef(run)
  const [config, setConfig] = useState({}),
    [active, highlight] = useState([3]),
    [source, inspect] = useState(false)
  const [topic, type] = useState(''),
    [state, sound] = useState('idle'),
    [volume, setVolume] = useState(70)
  const [status, show] = useState(''),
    [busy, working] = useState(false),
    [warning, warn] = useState('')
  const [hold, pause] = useState(false),
    held = useRef(false),
    pending = useRef(false),
    binding = useRef(),
    alive = useRef(true)
  const engine = useRef()
  if (!engine.current)
    engine.current = player(
      sound,
      () => {},
      () => {},
      () => warn('Recording unavailable. The transcript is below.'),
    )
  const radio = engine.current
  const spec = useMemo(
    () => (run?.chapter ? mission(run.chapter.code) : null),
    [run?.chapter?.code],
  )
  useEffect(() => {
    alive.current = true
    fetch('/api/status')
      .then((r) => r.json())
      .then(setConfig)
      .catch(() => setConfig({ enabled: false }))
    return () => {
      alive.current = false
      radio.stop()
    }
  }, [])
  useEffect(() => radio.setVolume(volume / 100), [volume])
  function save(next) {
    if (!alive.current) return
    current.current = next
    render(next)
    if (!storeTape(next)) {
      warn('Storage unavailable. Keep this tab open to play.')
      return
    }
    if (new URLSearchParams(location.search).get('adventure') !== next.id)
      history.replaceState(null, '', '?adventure=' + next.id)
  }
  function change(delta) {
    save({ ...current.current, ...delta })
  }
  function play() {
    if (held.current) return toggleHold()
    if (state === 'playing' || state === 'loading')
      return state === 'loading' ? radio.stop() : radio.pause()
    if (state === 'paused') return radio.resume()
    if (run?.chapter?.audio) radio.play(run.chapter)
    else warn(busy ? 'Luna is still recording.' : 'Use the transcript below.')
  }
  function toggleHold() {
    if (held.current) {
      held.current = false
      pause(false)
      if (state === 'paused') radio.resume()
      else if (run?.chapter?.audio) radio.play(run.chapter)
    } else {
      held.current = true
      pause(true)
      if (state === 'playing') radio.pause()
      else if (state === 'loading') radio.stop()
    }
  }
  function pick(i, j) {
    const r = current.current
    if (held.current || r.result || r.ended) return
    const next = tune(r, i ?? r.dial, j ?? r.mode)
    save(next)
    highlight(!r.open && next.open ? [4, 5] : [i == null ? 4 : 3, 5, 6])
    clickSound(volume / 100)
  }
  function move(n) {
    binding.current?.(Math.min(4, Math.max(0, current.current.dial + n)))
  }

  // A single stage request may emit a playable chapter before its MP3. Never
  // replace the controls (or reset the dial) when that recording arrives.
  async function generate(phase) {
    if (pending.current || !alive.current) return
    const base = current.current
    if (!config.enabled) {
      warn('Studio unavailable. You can keep playing and retry.')
      return
    }
    const body = requestFor(base, phase, config.episodeEstimate)
    pending.current = true
    working(true)
    change({ stage: phase, issue: null })
    show(phase === 'prepare' ? 'Writing a new instrument…' : 'Contacting the studio…')
    let shown = false
    const publish = ({ chapter, result, cached }) => {
      if (shown || !alive.current) return
      mission(chapter.code)
      const r = current.current
      const source = cached ? 'Recovered program' : 'Live program'
      const next =
        phase === 'start' ? { ...r, chapter, source, stage: null } : advance(r, chapter, source)
      if (result && JSON.stringify(result) !== JSON.stringify(r.result))
        throw Error('Stale transmission')
      radio.stop()
      save({ ...next, voiceRequest: body })
      highlight([3])
      shown = true
      show('Luna is recording…')
    }
    let nextPhase
    try {
      const result = await transmit(config, body, (m) => {
        if (m.point) show(m.point.label + '…')
        if (m.program) publish(m.program)
      })
      if (!alive.current) return
      if (result.error) {
        change({ issue: result, stage: null })
        show('')
      } else if (phase === 'prepare') {
        mission(result.draft.code)
        change({ draft: result.draft.title, stage: null })
        show('')
        if (current.current.result && !current.current.ended) nextPhase = 'resolve'
      } else {
        publish(result)
        if (!result.awaitingVoice) await receiveVoice(result, body.id)
        else show('')
      }
    } catch {
      if (!shown)
        change({
          issue: { error: 'Signal interrupted. Reconnect to check the studio.', pending: true },
          stage: null,
        })
      show('')
    } finally {
      pending.current = false
      working(false)
      if (nextPhase) generate(nextPhase)
      else if (shown && current.current.path && !current.current.ended && !current.current.draft)
        generate('prepare')
    }
  }
  async function receiveVoice(result, id) {
    if (!alive.current || current.current?.voiceRequest?.id !== id) return
    const rec = result.mp3 ? await saveRecording({ mp3: result.mp3 }) : {}
    const r = current.current
    if (!alive.current || r.voiceRequest?.id !== id) return
    if (rec.temporary) warn('Audio will only be available in this tab.')
    const chapter = { ...r.chapter, audio: rec.audio, recording: result.recording }
    change({ chapter, voiceRequest: null })
    show('')
    if (!rec.audio) warn('Voice unavailable. Continue using the transcript.')
    else if (!held.current && !r.result && !r.ended) radio.play(chapter)
  }
  async function recover() {
    if (pending.current) return
    const req = current.current.voiceRequest
    pending.current = true
    working(true)
    try {
      const r = await transmit(config, { ...req, replayOnly: true }, () => {})
      if (r.chapter) await receiveVoice(r, req.id)
      else warn('Audio is still unavailable. Keep playing with the transcript.')
    } catch {
      warn('Check your connection and try again.')
    } finally {
      working(false)
      pending.current = false
    }
  }
  function choose(path) {
    if (held.current || current.current.path || !spec.paths.includes(path)) return
    change({ path })
    highlight([7])
    generate('prepare')
  }
  function pulse() {
    if (held.current) return
    change({ pulses: (current.current.pulses || 0) + 1 })
    clickSound(volume / 100)
    highlight([6, 7])
  }
  function replay() {
    const next = advance(
      { ...current.current, id: crypto.randomUUID() },
      relay.chapter,
      'Saved replay',
    )
    save(next)
    highlight([3])
    radio.play(next.chapter)
  }
  function send(finish = false) {
    if (held.current || current.current.result) return
    const next = commit(current.current, finish === true)
    if (!next.result) return
    radio.stop()
    save(next)
    highlight([6, 7])
    if (!next.ended && !pending.current && !next.issue) generate(next.draft ? 'resolve' : 'prepare')
  }
  function resume() {
    const r = current.current
    if (r.issue?.retry) change({ ticket: crypto.randomUUID(), draft: null })
    generate(!r.chapter ? 'start' : current.current.draft && r.result ? 'resolve' : 'prepare')
  }
  function start(e) {
    e.preventDefault()
    if (!topic.trim() || pending.current) return
    if (/[<>]/.test(topic)) return warn('Please use a topic without angle brackets.')
    warn('')
    save(createRun(topic.trim()))
    generate('start')
  }
  useEffect(() => {
    function key(e) {
      if (
        !spec ||
        e.target.matches('textarea,input[type=text]') ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      if (e.code === 'KeyH' && !e.repeat) toggleHold()
      if (e.code === 'Space' && e.target.tagName !== 'BUTTON') {
        e.preventDefault()
        play()
      }
      if (hold || run.result || run.ended) return
      if (e.key.startsWith('Arrow') && !e.target.closest('.knob')) {
        e.preventDefault()
        move(['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 1)
      }
      if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') send()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const issue = run?.issue
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!issue?.quota || issue.reset <= Date.now()) return
    const timer = setTimeout(() => refresh((n) => n + 1), issue.reset - Date.now() + 100)
    return () => clearTimeout(timer)
  }, [issue])
  const retry = issue?.quota && issue.reset > Date.now()
  const notice = issue?.quota
    ? !retry
      ? 'Daily slots renewed · resume when ready'
      : 'Daily slots used · resets ' +
        new Date(issue.reset).toLocaleString([], {
          weekday: 'short',
          hour: 'numeric',
          minute: '2-digit',
        })
    : issue?.error
  const backup = run?.path && !busy && !run.ended && (issue || run.stage || !run.draft)
  const enabled = !!config.enabled
  const last = run?.result
  return (
    <>
      <header className="crew-header">
        <button className="wordmark" onClick={() => open()}>
          <img src="/mark.svg" alt="" />
          Internet FM
        </button>
        <nav>
          {spec && (
            <button
              aria-label="OpenUI source"
              aria-pressed={source}
              className="inspect-key"
              onClick={() => inspect(!source)}
            >
              <CodeXml />
              <span>OpenUI</span>
            </button>
          )}
          <button aria-label="Back to radio" onClick={() => open()}>
            <ArrowLeft />
            <span>Radio</span>
          </button>
          <button aria-label="My tapes" onClick={() => open('tapes')}>
            <CassetteTape />
            <span>My tapes</span>
          </button>
          <button aria-label="New adventure" className="create" onClick={() => open('new')}>
            <Radio />
            <span>New adventure</span>
          </button>
        </nav>
      </header>
      {!spec ? (
        <main className="crew-lobby">
          <section>
            <span className="crew-kicker">INTERNET FM / INTERACTIVE</span>
            <h1>{id === 'tapes' ? 'My adventures' : 'Start an adventure'}</h1>
            {id === 'tapes' ? (
              <>
                {tapes().length === 0 && <p>Your next adventure will be saved in this browser.</p>}
                {tapes().map((t) => (
                  <button className="save-row" key={t.id} onClick={() => open(t.id)}>
                    <CassetteTape />
                    <span>
                      {t.topic}
                      <small>
                        Episode {t.round} ·{' '}
                        {t.complete
                          ? 'Completed'
                          : t.ended
                            ? 'Ended'
                            : t.result
                              ? 'Resume after ' + t.result.path
                              : t.chapter?.title || 'In studio'}{' '}
                        · {t.result?.energy ?? t.energy}%
                      </small>
                    </span>
                    <ArrowRight />
                  </button>
                ))}
              </>
            ) : run ? (
              <>
                {busy ? (
                  <RecordingDeck title={run.topic} steps={[{ step: 'design', label: status }]} />
                ) : (
                  <>
                    <p>
                      {run.topic} · {notice || 'Resume this recording.'}
                    </p>
                    <button className="action" disabled={!enabled || retry} onClick={resume}>
                      Reconnect
                    </button>
                  </>
                )}
              </>
            ) : (
              <form onSubmit={start}>
                {config.enabled === false && (
                  <p>Studio offline. The saved Moon Rescue opening is available below.</p>
                )}
                <label>
                  What world should Luna take you to?
                  <input
                    autoFocus
                    type="text"
                    value={topic}
                    onChange={(e) => type(e.target.value)}
                    placeholder="A lost library beneath Venice"
                    maxLength={80}
                    required
                  />
                </label>
                <button className="action" disabled={!topic.trim() || !enabled}>
                  Create station <ArrowRight />
                </button>
                <p>
                  Public topics only. Monid receives the premise and your decisions. Programs and
                  audio are kept in this browser and cached privately for up to a day for recovery.
                  Daily limits apply. Fictional simulations.
                </p>
              </form>
            )}
            <button className="moon-link" onClick={() => open('moon')}>
              <Moon /> Play Moon Rescue <ArrowRight />
            </button>
          </section>
          {warning && <strong role="alert">{warning}</strong>}
        </main>
      ) : (
        <main className={'adventure ' + (source ? 'transparent' : '')}>
          {source && <MissionSource {...{ run, spec, active, status }} />}
          <div className="device">
            <div className="antenna">
              <i />
              <b />
            </div>
            <div className="feet" />
            <section className="cabinet" aria-label="Adventure receiver">
              <div className="hardware">
                <div className="driver">
                  <div className="grille">
                    <div />
                  </div>
                  <div className="brand">
                    <i />
                    <i />
                    <i />
                    <i />
                    <b>IFM-01</b>
                    <button className="holdKey" aria-label="Hold broadcast" onClick={toggleHold}>
                      {hold ? 'RESUME' : 'HOLD'}
                    </button>
                  </div>
                </div>
                <div className="unit">
                  <div className="bezel">
                    <div className="screen crew">
                      <div className="crew-top">
                        <span>
                          <i className={state === 'playing' ? 'is-on' : ''} /> {run.chapter.title}
                        </span>
                        <b>
                          EP {String(run.round).padStart(2, '0')} · {last?.energy ?? run.energy}%
                        </b>
                      </div>
                      {!last ? (
                        <MissionPanel {...{ run, spec, pick, binding, choose, send, pulse }} />
                      ) : (
                        <div className="crew-transfer" role="status">
                          <span>
                            {run.complete
                              ? 'MISSION COMPLETE'
                              : run.ended
                                ? 'END OF TRANSMISSION'
                                : busy
                                  ? 'INCOMING TRANSMISSION'
                                  : 'MISSION SAVED'}
                          </span>
                          <strong>
                            {last.path} · {last.mode} · {last.energy}% left
                          </strong>
                          {busy && <div className="crew-meterline" />}
                          <small>
                            {run.complete
                              ? 'Tape saved · ' + run.round + ' episodes'
                              : run.ended
                                ? 'Reserve depleted'
                                : status || notice || 'Episode ' + run.round + ' complete'}
                          </small>
                          {backup &&
                            (!retry ? (
                              <button disabled={!enabled} onClick={resume}>
                                Resume adventure
                              </button>
                            ) : run.moon &&
                              run.round === 1 &&
                              JSON.stringify(last) === JSON.stringify(relay.result) ? (
                              <button className="saved-reply" onClick={replay}>
                                Play saved reply
                              </button>
                            ) : null)}
                        </div>
                      )}
                      {hold && (
                        <div className="crew-pause">
                          <b>Broadcast on hold</b>
                          <button onClick={toggleHold}>Resume</button>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="crew-strip">
                    <div className="moon-icon" />
                    <span>
                      {status ||
                        notice ||
                        (run.draft
                          ? 'Next · ' + run.draft
                          : run.result
                            ? 'Saved in My tapes'
                            : run.source + ' · ' + run.freq + ' FM')}
                    </span>
                    <em>{state === 'playing' ? 'ON AIR' : 'LUNA'}</em>
                  </div>
                </div>
              </div>
              <Controls
                adventure
                playing={state === 'playing'}
                state={state}
                volume={volume}
                setVolume={setVolume}
                tune={move}
                turn={move}
                mode="patch"
                value={run.dial}
                station={run}
                stations={[]}
                patchMax={4}
                check={send}
                onPlay={play}
                setStep={(i) => binding.current?.(i)}
              />
            </section>
          </div>
          <div className="guide crew-guide">
            <span>{last ? 'Transmission logged' : run.chapter.line}</span>
            {run.voiceRequest && !busy && !last && <button onClick={recover}>Recover audio</button>}
            {backup && !last && !retry && <button onClick={resume}>Reconnect</button>}
            {run.moon && (
              <button aria-label="Restart Moon Rescue" onClick={() => open('moon')}>
                <RotateCcw />
                Restart
              </button>
            )}
            {warning && <strong role="alert">{warning}</strong>}
          </div>
        </main>
      )}
    </>
  )
}
