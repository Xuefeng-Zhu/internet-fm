import { RecordingDeck } from './RecordingDeck.jsx'
import React, { createContext, useContext, useState, useMemo, useRef, useEffect } from 'react'
import { Renderer } from '@openuidev/react-lang'
import { Check, X, Mic, Radio, ArrowRight, CodeXml } from 'lucide-react'
import { panelLibrary, validatePanel } from './panel.js'
import { build } from './service.js'
import './lab.css'

const Machine = createContext(null)
const useMachine = () => useContext(Machine)
const number = (x) =>
  typeof x === 'number'
    ? Number(x.toPrecision(5)).toLocaleString('en-US', { maximumSignificantDigits: 5 })
    : x
function Input({ props: p }) {
  const { index, change } = useMachine()
  const values = p.values || p.labels
  return (
    <div className="lab-input">
      <div>
        <span>{p.label}</span>
        <strong>
          {number(values[index])} {p.unit}
        </strong>
      </div>
      <input
        type="range"
        min="0"
        max={values.length - 1}
        step={1}
        value={index}
        aria-label={p.label}
        aria-valuetext={String(values[index]) + ' ' + (p.unit || '')}
        onChange={(e) => change(+e.target.value)}
      />
      <div className="lab-ticks">
        {values.map((v, i) => (
          <button key={i} title={String(v)} aria-pressed={index === i} onClick={() => change(i)}>
            {number(v)}
          </button>
        ))}
      </div>
    </div>
  )
}
function Timeline({ props: p }) {
  const { index, change } = useMachine()
  return (
    <div className="lab-input">
      <div>
        <span>{p.label}</span>
        <strong>{p.labels[index]}</strong>
      </div>
      <div className="lab-ticks epochs">
        {p.labels.map((v, i) => (
          <button key={i} aria-pressed={index === i} onClick={() => change(i)}>
            {v}
          </button>
        ))}
      </div>
    </div>
  )
}
const visual = (kind) =>
  function Visual({ props: p }) {
    const { index, change } = useMachine()
    const v = p.values || p.places
    const lo = p.values ? Math.min(0, ...v) : 0,
      hi = p.values ? Math.max(0, ...v) : 1
    const norm = (n) => (n - lo) / (hi - lo || 1)
    const x = (i) => 14 + (192 * i) / (v.length - 1),
      y = (n) => 91 - 78 * norm(n)
    const size = norm(v[index])
    const path = p.values ? v.map((n, i) => x(i) + ',' + y(n)).join(' ') : ''
    return (
      <div className="lab-visual">
        <div>
          <span>{p.label || 'Location'}</span>
          <strong>
            {number(v[index])} {p.unit}
          </strong>
        </div>
        <svg viewBox="0 0 220 106" aria-label={kind + ' · ' + (p.label || 'Locations')} role="img">
          {[14, 40, 66, 92].map((n) => (
            <path key={n} d={'M6 ' + n + 'H214'} stroke="#a4ddff30" strokeDasharray="3 4" />
          ))}
          {kind === 'Chart' && (
            <>
              <polygon points={'14,91 ' + path + ' 206,91'} fill="#5aebbe25" />
              <polyline
                points={path}
                stroke="#86ffe0"
                strokeWidth="3"
                strokeLinejoin="round"
                fill="none"
              />
              {v.map((n, i) => (
                <circle
                  key={i}
                  onClick={() => change(i)}
                  cx={x(i)}
                  cy={y(n)}
                  r={index === i ? 7 : 4}
                  fill={index === i ? '#ffc25b' : '#9effe0'}
                />
              ))}
            </>
          )}
          {kind === 'Bars' &&
            v.map((n, i) => (
              <rect
                key={i}
                onClick={() => change(i)}
                x={8 + (207 * i) / v.length}
                y={Math.min(y(n), y(0))}
                width={170 / v.length}
                height={Math.max(2, Math.abs(y(n) - y(0)))}
                rx="3"
                fill={i === index ? '#ffc25b' : '#62dfbf'}
              />
            ))}
          {kind === 'Gauge' && (
            <>
              <path
                d="M31 89 A79 79 0 0 1 189 89"
                stroke="#64dbc5"
                strokeWidth="11"
                strokeDasharray="4 3"
                fill="none"
              />
              <path
                d="M110 88L43 88"
                transform={'rotate(' + size * 180 + ' 110 88)'}
                stroke="#ffc25b"
                strokeWidth="5"
              />
              <circle cx="110" cy="88" r="8" fill="#ffc25b" />
            </>
          )}
          {kind === 'Canvas' && <Drawing shape={p.shape} t={size} />}
          {kind === 'Map' && (
            <>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                <path key={i} d={'M' + (10 + 25 * i) + ' 3v100'} stroke="#a4ddff30" />
              ))}
              <polyline
                points={p.lon.map((n, i) => 110 + n * 0.55 + ',' + (53 - p.lat[i] * 0.52)).join(' ')}
                stroke="#80fbe2"
                fill="none"
              />
              {v.map((n, i) => (
                <circle
                  key={i}
                  onClick={() => change(i)}
                  cx={110 + p.lon[i] * 0.55}
                  cy={53 - p.lat[i] * 0.52}
                  r={i === index ? 6 : 3}
                  fill={i === index ? '#ffc25b' : '#aaffeb'}
                />
              ))}
              <text x="8" y="104" fill="#ffefc5" fontSize="9">
                {p.lat[index]}° / {p.lon[index]}°
              </text>
            </>
          )}
        </svg>
      </div>
    )
  }
function Drawing({ shape, t }) {
  if (shape === 'wave')
    return (
      <polyline
        points={Array.from(
          { length: 211 },
          (_, i) => i + 5 + ',' + (53 + (4 + 40 * t) * Math.sin(i * 0.09)),
        ).join(' ')}
        fill="none"
        stroke="#7cfbde"
        strokeWidth="3"
      />
    )
  if (shape === 'dots')
    return Array.from({ length: 1 + Math.round(t * 59) }, (_, i) => (
      <circle
        key={i}
        cx={20 + 20 * (i % 10)}
        cy={13 + 16 * Math.floor(i / 10)}
        r={5}
        fill={i % 4 ? '#7cfbde' : '#ffc25b'}
      />
    ))
  if (shape === 'slope')
    return (
      <polygon
        points={'12,90 208,90 208,' + (87 - t * 75)}
        stroke="#ffc25b"
        strokeWidth="3"
        fill="#7cfbde66"
      />
    )
  if (shape === 'rings')
    return Array.from({ length: 1 + Math.round(t * 7) }, (_, i) => (
      <circle
        key={i}
        cx="110"
        cy="53"
        r={6 + i * 6}
        stroke={i % 2 ? '#ffc25b' : '#7cfbde'}
        strokeWidth="2"
        fill="none"
      />
    ))
  const radius = 21 + t * 70
  return (
    <>
      <circle cx="110" cy="53" r="11" fill="#ffd06f" />
      <ellipse
        cx="110"
        cy="53"
        rx={radius}
        ry={radius * 0.48}
        stroke="#7cfbde"
        fill="none"
        strokeWidth="2"
      />
      <circle cx={110 + radius} cy="53" r="7" fill="#7cfbde" />
    </>
  )
}
function Goal({ props }) {
  const { index, check, feedback } = useMachine()
  return (
    <div className="lab-goal">
      <span aria-live="polite">{feedback || props.question}</span>
      <button onClick={() => check(index === props.answer)}>
        {feedback === 'Signal locked!' ? <Check /> : 'Check'}
      </button>
    </div>
  )
}
const lib = panelLibrary({
  Panel: ({ props, renderNode }) => <div className="generated">{renderNode(props.parts)}</div>,
  Slider: Input,
  Selector: Input,
  Timeline,
  Chart: visual('Chart'),
  Bars: visual('Bars'),
  Canvas: visual('Canvas'),
  Gauge: visual('Gauge'),
  Map: visual('Map'),
  Notes: ({ props }) => <div className="lab-note">{props.labels[useMachine().index]}</div>,
  Target: Goal,
})
export function Lab({ lang, index, change, feedback, check, back }) {
  return (
    <div className="screen lab-screen">
      <Machine.Provider value={{ index, change, feedback, check }}>
        <Renderer key={lang} library={lib} response={lang} isStreaming={false} />
      </Machine.Provider>
      {back && (
        <button className="back" onClick={back} aria-label="Back to station">
          <X />
        </button>
      )}
    </div>
  )
}
// Preserve the exact model text, including spaces and trailing decimal zeros.
function boundArgs(text, index) {
  if (index == null) return text
  const chunks = []
  const arrays = /\[(?:[^\]"\\]|"(?:[^"\\]|\\.)*")*\]/g
  let cursor = 0
  for (const match of text.matchAll(arrays)) {
    const token = [...match[0].matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)][index]
    if (!token) continue
    const start = match.index + token.index
    chunks.push(text.slice(cursor, start), <mark key={start}>{token[0]}</mark>)
    cursor = start + token[0].length
  }
  return [...chunks, text.slice(cursor)]
}
export function LangView({ code, generated, title, index, detail, children }) {
  return (
    <section className="lang-view">
      <div className="lang-head">
        <CodeXml /> OpenUI Lang <small>{generated ? 'AI PROGRAM' : 'RECEIVER'}</small>
      </div>
      <h3>{title}</h3>
      <pre>
        {code.split('\n').map((line, i) => {
          const pos = line.indexOf('(')
          return (
            <span key={i} className="lang-line">
              {pos < 0 ? (
                line
              ) : (
                <>
                  {line.slice(0, line.indexOf('=') + 1)}
                  <b>{line.slice(line.indexOf('=') + 1, pos)}</b>
                  {boundArgs(line.slice(pos), detail && i > 0 ? index : null)}
                </>
              )}
              {i < code.split('\n').length - 1 ? '\n' : ''}
            </span>
          )
        })}
      </pre>
      {detail && (
        <div className="binding">
          <Radio /> <b>dial[{index}]</b>
          <span>
            {number(detail.values[index])} {detail.control.unit} → {detail.visual}
          </span>
        </div>
      )}
      {children}
    </section>
  )
}
export function ProgramPreview({ code, title, children }) {
  const [index, setIndex] = useState(0),
    [note, setNote] = useState('')
  const detail = useMemo(() => validatePanel(code), [code])
  return (
    <section className="program-preview">
      <LangView code={code} generated title={title} index={index} detail={detail} />
      <div className="lab-mini">
        <Lab
          lang={code}
          index={index}
          change={(v) => {
            setNote('')
            setIndex(v)
          }}
          check={(ok) => setNote(ok ? 'Signal locked!' : 'Try a different setting')}
          feedback={note}
        />
        {children}
      </div>
    </section>
  )
}
export function ChangeScreen({ config, s, previous, setBusy, busy, apply, history, restore }) {
  const [text, setText] = useState(''),
    [error, fail] = useState(''),
    [stage, show] = useState(''),
    [listening, hear] = useState(false)
  const mic = useRef(null)
  useEffect(() => () => mic.current?.abort(), [])
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition
  function dictate() {
    if (listening) return mic.current?.stop()
    const rec = (mic.current = new Speech())
    rec.lang = 'en-US'
    rec.onresult = (e) => setText(e.results[0][0].transcript.slice(0, 160))
    rec.onerror = () => fail('Could not hear you. Type your request instead.')
    rec.onend = () => hear(false)
    try {
      rec.start()
      hear(true)
    } catch {
      fail('Microphone unavailable. Type instead.')
    }
  }
  async function send(e) {
    e.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true)
    fail('')
    show('Contacting the studio')
    try {
      const data = await build(config, 'redesign', text.trim(), {
        context: s.title + ' · ' + s.script,
        previous,
        report: (p) => show(p.label),
      })
      apply(data.lang, text.trim())
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (busy) return <RecordingDeck title={text.trim()} steps={[{ step: 'design', label: stage }]} />
  return (
    <form onSubmit={send}>
      <p>Keep {s.title} on the dial. Describe what you want to change.</p>
      <label>
        New screen
        <input
          autoFocus
          disabled={busy || listening}
          maxLength={160}
          required
          value={text}
          placeholder="Compare the same values as bars"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="suggestions">
        {Speech && (
          <button type="button" disabled={busy} onClick={dictate}>
            <Mic />
            {listening ? 'Stop' : 'Speak'}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setText('Make it a timeline with a new challenge.')}
        >
          Timeline
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setText('Show the same data as bars. Change the goal.')}
        >
          Compare bars
        </button>
      </div>
      <button className="action" disabled={busy || !text.trim() || !config.enabled || listening}>
        {busy ? stage : 'Generate screen'}
        <ArrowRight />
      </button>
      <p className="price">
        Monid receives this request, the story and current program.{' '}
        {config.hosted
          ? 'Two screen changes per network daily.'
          : 'Up to $' + (config.estimates?.redesign || 0).toFixed(5) + ' per change.'}{' '}
        Changes stay in this browser. Simulations are illustrative.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {history.length > 0 && (
        <div className="versions">
          <b>Previous screens</b>
          {history.map((v, i) => (
            <button type="button" disabled={busy} key={i} onClick={() => restore(v)}>
              {v.title}
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
    </form>
  )
}
