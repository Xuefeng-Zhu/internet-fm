import { ProgramPreview } from './Lab.jsx'
import { RecordingDeck } from './RecordingDeck.jsx'
import React, { useState, useEffect, useRef } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Mic, Copy, Radio } from 'lucide-react'
import { desks, hostFor, hidden } from './band.js'
import extras from './extras.json'
import { build } from './service.js'
import { loadRecording } from './recordings.js'
import { Display } from './display.jsx'

export const mysteries = hidden.map((x) => ({
  ...x,
  ...extras[x.id],
  audio: '/audio/' + x.id + '.mp3',
  source: x.kind,
  origin: x.kind + ' · recorded broadcast',
  game: { type: 'Choice', question: x.question, choices: x.choices, answer: x.answer },
  mystery: true,
}))
export const sleeve = (s) =>
  s.sleeve || extras[s.id]?.sleeve || extras[s.scene]?.sleeve || extras.aurora.sleeve
export function Trace({ steps, busy }) {
  const [elapsed, tick] = useState(0)
  useEffect(() => {
    if (!busy) return
    const start = Date.now()
    tick(0)
    const t = setInterval(() => tick(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(t)
  }, [busy])
  if (!busy && !steps?.length) return null
  return (
    <section className="trace">
      <b>Inside the radio {busy ? ' · ' + elapsed + 's' : ''}</b>
      <div aria-live="polite">
        {steps?.map((p, i) => (
          <div key={i}>
            <small>{(p.ms / 1000).toFixed(1)}s</small>
            <span>{p.label}</span>
            {Number.isFinite(p.cost) && <em>${p.cost.toFixed(5)}</em>}
          </div>
        ))}
      </div>
    </section>
  )
}
export function Share({ s }) {
  const [note, notify] = useState('')
  const id = s.tape || (extras[s.id] || s.id === 'pendulum' ? s.id : null)
  const url = location.origin + '/?tape=' + id
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      notify('Copied!')
    } catch {
      notify('Select the link to copy it.')
    }
  }
  return (
    <>
      <div className="sleeve">
        <img
          src={sleeve(s)}
          alt=""
          onError={(e) => {
            if (!e.currentTarget.src.endsWith(extras.aurora.sleeve))
              e.currentTarget.src = extras.aurora.sleeve
          }}
        />
        <div>
          <b>{s.title}</b>
          <small>
            IFM · {s.freq.toFixed(1)} / {hostFor(s)}
          </small>
        </div>
        <div className="spools">
          <i />
          <span> SIDE A </span>
          <i />
        </div>
      </div>
      <p>
        {s.game.question}{' '}
        {s.url && (
          <a target="_blank" rel="noreferrer" href={s.url}>
            {s.source} ↗
          </a>
        )}
      </p>
      {id && !(s.expires < Date.now()) ? (
        <>
          <div className="shareRow">
            <QRCodeSVG value={url} size={112} marginSize={2} />
            <div>
              <b>Pass the dial</b>
              <p>
                Scan to play the recording and challenge for free.
                {s.expires
                  ? ' Anyone with this link can listen until ' +
                    new Date(s.expires).toLocaleDateString() +
                    '.'
                  : ''}
              </p>
            </div>
          </div>
          <input readOnly aria-label="Tape link" value={url} onFocus={(e) => e.target.select()} />
          <button className="action" onClick={copy}>
            <Copy />
            {note || 'Copy tape link'}
          </button>
        </>
      ) : (
        <p>
          {s.archiveError
            ? 'Archive unavailable.'
            : s.expires
              ? 'Link expired.'
              : 'Private recording.'}{' '}
          This tape plays in your browser only.
        </p>
      )}
    </>
  )
}
export function Secrets({ available, select, found }) {
  return (
    <details className="secrets">
      <summary>Hidden signals · {found.length} / 6 found</summary>
      <p>
        Drag the scale until the static clears. Release to catch the signal, or use a shortcut
        below.
      </p>
      {mysteries.map((s, i) => {
        const enabled = available.includes(s)
        return (
          <button key={s.id} disabled={!enabled} onClick={() => select(s, true)}>
            {s.freq.toFixed(1)} FM ·{' '}
            {found.includes(s.id)
              ? s.title
              : [
                  'An echo',
                  'A year in the tower',
                  'Beyond Earth',
                  'A code',
                  'Midnight to 1 AM local',
                  'Collect all five presets',
                ][i]}
            {!enabled ? ' · Locked' : ''}
          </button>
        )
      })}
    </details>
  )
}
export function Live({ config, busy, setBusy, complete, custom, joinHN }) {
  const [program, showProgram] = useState('')
  const [channel, setChannel] = useState('')
  const [steps, trace] = useState([]),
    [error, fail] = useState(''),
    [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])
  async function tune(d, existing) {
    if (busy) return
    if (existing) return complete(existing)
    setChannel(d.name)
    showProgram('')
    setBusy(true)
    fail('')
    trace([])
    try {
      complete(
        await build(config, 'live', d.id, {
          onProgram: showProgram,
          report: (p) => trace((a) => [...a, p]),
        }),
      )
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (busy && program)
    return (
      <ProgramPreview code={program} title={channel}>
        <p role="status">{steps.at(-1)?.label}</p>
      </ProgramPreview>
    )
  if (busy)
    return (
      <RecordingDeck title={channel} steps={steps}>
        <Trace steps={steps} />
      </RecordingDeck>
    )
  return (
    <>
      <p>
        {config.hnLive
          ? 'Tune to 91.3 FM to listen together and vote on the next story. Other channels play hourly editions.'
          : 'Choose a channel to air this hour’s edition. The first listener triggers a web search and recording. Everyone else replays it free.'}
      </p>
      <div className="desks">
        {desks.map((d) => {
          if (d.id === 'hacker' && config.hnLive)
            return (
              <button key={d.id} className="hn-tune" onClick={joinHN}>
                <small>
                  <Radio /> 91.3 · ON AIR
                </small>
                <b>Hacker News FM</b>
                <span>Listen &amp; vote live →</span>
              </button>
            )
          const current = custom.find(
            (s) =>
              s.desk === d.id &&
              Math.floor(Date.parse(s.edition) / 3600000) === Math.floor(now / 3600000),
          )
          return (
            <button
              key={d.id}
              disabled={!config.enabled && !current}
              onClick={() => tune(d, current)}
            >
              <small>
                <Radio /> {d.freq} · {d.host}
              </small>
              <b>{d.name}</b>
              <span>
                {current
                  ? 'Replay · ' +
                    new Date(current.edition).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : d.id === 'hunt'
                    ? 'Product Hunt · week ↗'
                    : d.window === 'day'
                      ? 'News · past day ↗'
                      : 'Past week ↗'}
              </span>
            </button>
          )
        })}
      </div>
      <p className="price">
        {config.enabled === false
          ? config.hnLive
            ? 'Hacker News FM is free. Hourly generation is offline. '
            : 'Studio offline. '
          : config.hosted
            ? 'No key needed. A new edition uses one daily request. '
            : config.enabled
              ? 'New edition estimate $' +
                (config.estimates.live + config.estimates.artwork).toFixed(5) +
                '. '
              : ''}
        Hourly editions are shared for 14 days. Check Story for sources.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}
function Reply({ answer, s, resume }) {
  const [mode, open] = useState('read')
  const [value, choose] = useState(0)
  const [result, setResult] = useState('')
  function navigate(next) {
    choose(0)
    setResult('')
    open(next === 'listen' ? 'read' : next)
  }
  return (
    <>
      <div className="methods">
        {['read', 'explore', 'game'].map((key, i) => (
          <button key={key} aria-pressed={mode === key} onClick={() => navigate(key)}>
            {['Answer', 'Explore', 'Quiz'][i]}
          </button>
        ))}
      </div>
      {mode === 'explore' && answer.lang ? (
        <ProgramPreview code={answer.lang} title={answer.title} />
      ) : (
        <div className="reply">
          <Display
            compact
            s={{ ...answer, freq: s.freq }}
            mode={mode}
            value={value}
            choose={choose}
            open={mode === 'read' ? resume : navigate}
            check={() =>
              setResult(
                answer.game.answer === value ? 'Signal received!' : 'Listen again for the clue.',
              )
            }
            showCode={() => document.querySelector('.trace')?.scrollIntoView()}
          />
        </div>
      )}
      {result && <p role="status">{result}</p>}
    </>
  )
}
export function Ask({ config, busy, setBusy, s, initial, resume, volume, previous, apply }) {
  const [program, showProgram] = useState('')
  const [q, edit] = useState(initial),
    [steps, trace] = useState([]),
    [error, fail] = useState(''),
    [answer, setAnswer] = useState(),
    [src, setSrc] = useState(''),
    [listening, listens] = useState(false)
  const mic = useRef(),
    audio = useRef()
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
  useEffect(
    () => () => {
      mic.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (audio.current) audio.current.volume = volume / 100
    return () => {
      if (src) URL.revokeObjectURL(src)
    }
  }, [src, volume])
  function dictate() {
    if (!Recognition || listening) return
    fail('')
    const input = (mic.current = new Recognition())
    input.lang = 'en-US'
    input.onresult = (e) => edit(e.results[0][0].transcript.slice(0, 115))
    input.onerror = () => fail('Could not hear you. Type a question instead.')
    input.onend = () => listens(false)
    try {
      input.start()
      listens(true)
    } catch {
      fail('Microphone unavailable. Type instead.')
    }
  }
  async function send(e) {
    e.preventDefault()
    if (!q.trim() || busy) return
    setBusy(true)
    trace([])
    showProgram('')
    fail('')
    try {
      const topic = (q.trim() + ' | ' + s.title + ' ' + s.script).slice(0, 245)
      const a = await build(config, 'ask', topic, {
        host: hostFor(s),
        onProgram: showProgram,
        previous,
        report: (p) => trace((v) => [...v, p]),
      })
      setSrc(URL.createObjectURL(await loadRecording(a.audio)))
      setAnswer(a)
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (busy && program)
    return (
      <ProgramPreview code={program} title="Host response">
        <p role="status">{steps.at(-1)?.label}</p>
      </ProgramPreview>
    )
  return (
    <>
      {answer ? (
        <>
          <h3>
            {hostFor(s)} · {answer.title}
          </h3>
          <audio controls autoPlay ref={audio} src={src} />
          {answer.lang && (
            <button className="action" onClick={() => apply(answer.lang, q)}>
              Use this AI screen
            </button>
          )}
          <Reply {...{ answer, s, resume }} />
          <button className="action" onClick={resume}>
            ▶ Resume {s.title}
          </button>
        </>
      ) : (
        <form onSubmit={send}>
          <p>
            {hostFor(s)} is holding your place in {s.title}. Your question and a short story excerpt
            go to Monid along with the current program for research and narration.
          </p>
          <label>
            Listener question
            <input
              required
              maxLength={115}
              disabled={busy || listening}
              value={q}
              placeholder="How does it work?"
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <div className="suggestions">
            {Recognition && (
              <button
                type="button"
                disabled={busy}
                onPointerDown={dictate}
                onPointerUp={() => mic.current?.stop()}
                onPointerCancel={() => mic.current?.abort()}
                onClick={(e) => {
                  if (e.detail === 0) listening ? mic.current?.stop() : dictate()
                }}
              >
                <Mic /> {listening ? 'Listening…' : 'Hold to speak'}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => edit('What is one surprising detail about this?')}
            >
              Surprise me
            </button>
          </div>
          <button className="action" disabled={!config.enabled || busy || listening || !q.trim()}>
            {busy ? 'On the line…' : 'Ask ' + hostFor(s)}
          </button>
          <p className="price">
            {config.hosted
              ? 'Uses one free request.'
              : config.enabled
                ? 'Estimated $' + config.estimates.ask.toFixed(5)
                : 'Studio unavailable.'}{' '}
            Speech input uses browser dictation when available.
          </p>
        </form>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <Trace steps={steps} busy={busy} />
    </>
  )
}
