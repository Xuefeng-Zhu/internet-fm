import React, { createContext, useContext, useLayoutEffect } from 'react'
import { Renderer, useStateField, useTriggerAction } from '@openuidev/react-lang'
import { CodeXml, LockKeyhole, Radio, RadioTower } from 'lucide-react'
import { keysFor } from './expedition.js'
import { missionLibrary } from './mission.js'

const Desk = createContext(null)
const useDesk = () => useContext(Desk)
function Group({ props, renderNode }) {
  return <div className="crew-grid">{renderNode(props.parts)}</div>
}

function Dial({ props: p }) {
  const field = useStateField('dial', p.field)
  const { binding, pick } = useDesk()
  function set(i) {
    field.setValue(i)
    pick(i, null)
  }
  useLayoutEffect(() => {
    binding.current = set
    return () => {
      binding.current = null
    }
  })
  return (
    <div className="crew-dial">
      <div className="crew-pair">
        <span>{p.label}</span>
        <strong>{p.labels[field.value]}</strong>
      </div>
      <input
        type="range"
        aria-label={p.label}
        value={field.value}
        aria-valuetext={p.labels[field.value]}
        min="0"
        max="4"
        step="1"
        onChange={(e) => set(+e.target.value)}
      />
      <div className="crew-ticks">
        {p.labels.map((x, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={field.value === i}
            title={x}
            onClick={() => set(i)}
          >
            {x}
          </button>
        ))}
      </div>
    </div>
  )
}

function Switch({ props: p }) {
  const field = useStateField('mode', p.field)
  const { run, pick } = useDesk()
  if (!p.unlocked && !run.open)
    return (
      <div className="crew-locked">
        <LockKeyhole />
        Tune to unlock {p.label}
      </div>
    )
  return (
    <div className="crew-mode">
      <span>{p.label}</span>
      {p.labels.map((x, i) => (
        <button
          type="button"
          key={x}
          aria-pressed={field.value === i}
          onClick={() => {
            field.setValue(i)
            pick(null, i)
          }}
        >
          {x}
        </button>
      ))}
    </div>
  )
}

function Scope({ kind, n }) {
  const wave = Array.from(
    { length: 151 },
    (_, x) =>
      x + ',' + (30 + Math.sin(x * 0.17) * n * 0.25 + Math.sin(x * 5.1) * (100 - n) * 0.085),
  ).join(' ')
  return (
    <svg className="crew-scope" viewBox="0 0 150 60" role="img" aria-label={kind + ' ' + n}>
      {[10, 30, 50].map((y) => (
        <path key={y} d={'M0 ' + y + 'h150'} stroke="#b2ffed31" strokeDasharray="2 2" />
      ))}
      {kind === 'Wave' ? (
        <polyline points={wave} fill="none" stroke="currentColor" strokeWidth="2" />
      ) : kind === 'Keys' ? (
        <g>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => (
            <rect
              key={v}
              x={v * 16 + 4}
              y={v > 2 && v < 6 ? 13 : 24}
              width="11"
              height={v > 2 && v < 6 ? 34 : 12}
              rx="5"
              fill={n >= v * 11 ? 'currentColor' : '#395262'}
            />
          ))}
        </g>
      ) : kind === 'Bars' ? (
        Array.from({ length: 12 }, (_, i) => (
          <rect
            key={i}
            x={i * 12 + 5}
            y={47 - i * 3.4}
            width="8"
            height={8 + i * 3.4}
            rx="2"
            fill={n > i * 8 ? 'currentColor' : '#32435b'}
          />
        ))
      ) : (
        <g fill="none" stroke="currentColor">
          {[1, 2, 3].map((v) => (
            <ellipse
              key={v}
              cx="75"
              cy="30"
              rx={v * (kind === 'Radar' ? 9 : 21)}
              ry={v * 9}
              opacity=".5"
            />
          ))}
          {kind === 'Radar' && (
            <path
              d="M75 30L75 2 A28 28 0 0 1 103 30Z"
              fill="#72edd634"
              transform={'rotate(' + n * 3.6 + ' 75 30)'}
            />
          )}
          <circle
            r="5"
            fill="#ffba4b"
            stroke="none"
            cx={75 + (kind === 'Radar' ? 22 : 49) * Math.cos(n * 0.0628)}
            cy={30 + 21 * Math.sin(n * 0.0628)}
          />
          <circle r="3" cx="75" cy="30" fill="currentColor" />
        </g>
      )}
    </svg>
  )
}
function meter(kind) {
  return function Meter({ props: p }) {
    const { spec, run } = useDesk()
    return (
      <div className="crew-meter" data-level={p.level}>
        <div className="crew-pair">
          <span>{p.label}</span>
          <strong>
            {p.level}
            <em> / {spec.target}</em>
          </strong>
        </div>
        <Scope kind={kind} n={p.level} />
        <span>
          After · {run.energy - Math.ceil((run.energy * p.cost) / 100)}%
          {run.energy <= 15 && run.energy > Math.ceil((run.energy * p.cost) / 100) ? ' +25%' : ''}
        </span>
      </div>
    )
  }
}
function Dispatch({ props: p }) {
  const { run, spec } = useDesk()
  const trigger = useTriggerAction()
  const ready = run.open && p.ready
  const keys = keysFor(spec, run.energy)
  const step = run.pulses || 0
  const task = keys.length ? 'Sent' : p.label
  return (
    <div className="crew-choice">
      {!ready ? (
        <strong>
          {run.open ? 'Adjust ' + spec.aux + ' or retune' : 'Tune to unlock'} · {spec.label} ≥{' '}
          {spec.target}
        </strong>
      ) : step < keys.length ? (
        <>
          <span>
            {keys.length === 3 ? 'SOS · one burst' : 'SOS + coordinates'} · {step}/{keys.length}
          </span>
          <button className="crew-key" onClick={() => trigger('key')}>
            {keys[step]}
          </button>
        </>
      ) : run.path ? (
        <>
          <span>{run.path} selected</span>
          <button className="crew-fire" aria-label={p.label} onClick={() => trigger('send')}>
            {p.label} ↗
          </button>
        </>
      ) : (
        <>
          {run.round > 1 ? (
            <button className="crew-end" onClick={() => trigger('finish')}>
              Finish
            </button>
          ) : (
            <span>{task} via</span>
          )}
          {run.round > 1 && <span>or</span>}
          {p.paths.map((path, i) => (
            <button key={path} className="crew-route" onClick={() => trigger('path' + i)}>
              {path}
            </button>
          ))}
        </>
      )}
    </div>
  )
}
const library = missionLibrary({
  Mission: Group,
  Dial,
  Switch,
  Dispatch,
  Wave: meter('Wave'),
  Radar: meter('Radar'),
  Bars: meter('Bars'),
  Orbit: meter('Orbit'),
  Keys: meter('Keys'),
})

export function MissionPanel({ run, spec, pick, binding, choose, send, pulse }) {
  const initial = React.useMemo(() => ({ $dial: run.dial, $mode: run.mode }), [run.id, run.round])
  return (
    <Desk.Provider value={{ run, spec, pick, binding }}>
      <Renderer
        key={run.id + ':' + run.round}
        library={library}
        response={spec.code}
        initialState={initial}
        isStreaming={false}
        onAction={({ humanFriendlyMessage: m }) => {
          if (m === 'send') send()
          if (m === 'key') pulse()
          if (m === 'finish') send(true)
          if (m === 'path0' || m === 'path1') choose(spec.paths[Number(m.at(-1))])
        }}
      />
    </Desk.Provider>
  )
}

export function MissionSource({ run, spec, active, status }) {
  const result = spec.at(run.dial, run.mode)
  const lines = spec.code.split('\n')
  return (
    <section className="lang-view mission-source">
      <div className="lang-head">
        <CodeXml /> OpenUI Lang <small>{run.source}</small>
      </div>
      <h3>{run.chapter.title}</h3>
      <pre>
        {lines.map((line, i) => {
          const m = line.match(/^(.*?= )([A-Z]\w+)(.*)$/)
          return (
            <span key={i} className={active.includes(i) ? 'lit' : ''}>
              {m ? (
                <>
                  {m[1]}
                  <b>{m[2]}</b>
                  {m[3]}
                </>
              ) : (
                line
              )}
              {i < lines.length - 1 ? '\n' : ''}
            </span>
          )
        })}
      </pre>
      <div className="binding">
        <Radio />
        $dial {run.dial} · $mode {run.mode}
        <span>
          → {result.level} / {spec.target}
        </span>
      </div>
      {run.last && (
        <div className="mission-log">
          Last call · {run.last.path} / {run.last.mode} · {run.last.energy}% left
          {run.last.recharge ? ' (+25% rescue cell)' : ''}
        </div>
      )}
      <small>
        <RadioTower />{' '}
        {status ||
          (run.result
            ? 'Transmission saved · ' + run.result.energy + '% left'
            : run.path
              ? 'Route locked · ' + run.path + ' · confirm to transmit'
              : !run.open
                ? 'Turn Tuning to unlock ' + spec.aux
                : result.ready
                  ? spec.kind === 'Keys' && (run.pulses || 0) < keysFor(spec, run.energy).length
                    ? 'Signal locked · tap the Morse key'
                    : spec.label + ' locked · select a route'
                  : spec.aux + ' unlocked · reach ' + spec.target + ' to continue')}
      </small>
    </section>
  )
}
