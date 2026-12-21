import React, { createContext, useContext } from 'react'
import { createLibrary, defineComponent, Renderer } from '@openuidev/react-lang'
import { z } from 'zod'
import {
  ArrowUpRight,
  Headphones,
  Check,
  Radio,
  Signal,
  Gamepad2,
  BookOpen,
  CassetteTape,
  RotateCcw,
  X,
} from 'lucide-react'
import { Scene } from './scenes.jsx'
import { Instrument, Hold } from './instruments.jsx'
import { hostFor } from './band.js'
import { compile, instruments } from './program.js'
const Air = createContext()
const useAir = () => useContext(Air)
const component = (name, schema, view) =>
  defineComponent({ name, description: name, props: z.object(schema), component: view })

function Digits({ value }) {
  const all = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgecd', 'abc', 'abcdefg', 'abcdfg']
  const paths = [
    'M4 0H25L28 3L25 6H4L1 3Z',
    'M26 6L29 3V24L26 27L23 24V9Z',
    'M26 28L29 31V52L23 46V31Z',
    'M4 49H22L28 55H3L0 52Z',
    'M3 28L6 31V46L0 52V31Z',
    'M0 4L6 10V24L3 27L0 24Z',
    'M7 24.5H22L25 27.5L22 30.5H7L4 27.5Z',
  ]
  const chars = value.toFixed(1).split('')
  return (
    <svg
      className="digits"
      role="img"
      aria-label={value + ' FM'}
      viewBox={'0 0 ' + ((chars.length - 1) * 35 + 9) + ' 56'}
    >
      {chars.map((d, i) =>
        d === '.' ? (
          <rect key={i} x={i * 35} y="49" width="6" height="6" rx="1" />
        ) : (
          <g key={i} transform={'translate(' + (i * 35 - (i === chars.length - 1 ? 25 : 0)) + ' 0)'}>
            {paths.map((p, j) => (all[d].includes('abcdefg'[j]) ? <path key={j} d={p} /> : null))}
          </g>
        ),
      )}
    </svg>
  )
}
function Broadcast({ props }) {
  const { s, playing } = useAir()
  return (
    <>
      <div className="status">
        <span className={'dot ' + (playing ? 'on' : '')} />
        {playing ? 'ON AIR' : 'STANDBY'}
        <span className="hostName">
          / {hostFor(s)}
          {s.desk ? ' · WEB' : ''}
        </span>
        <Signal strokeWidth={3} />
      </div>
      <div className="readout">
        <Digits value={props.frequency} />
        <b>FM</b>
      </div>
      <h1 className={s.title.length > 18 ? 'smaller' : ''}>{s.title}</h1>
    </>
  )
}
function Scope() {
  const { playing, progress } = useAir()
  return (
    <div className="progress">
      <i style={{ width: progress * 100 + '%' }} />
      {playing && (
        <div className="levels">
          {Array.from({ length: 18 }, (_, i) => (
            <b
              key={i}
              style={{
                animationDelay: -((i * 13) % 17) * 0.1 + 's',
                animationDuration: 0.36 + (i % 4) * 0.09 + 's',
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
function SoftKeys() {
  const { open, s, hasProgram } = useAir()
  return (
    <div className="soft">
      <button
        aria-label={hasProgram ? 'AI screen' : undefined}
        className="labKey"
        onClick={() => open('explore')}
      >
        {hasProgram
          ? 'AI screen'
          : {
              sea: 'Sonar',
              tokyo: 'Clock',
              alps: 'Ride',
              market: 'Mix',
              gate: 'Tides',
              aurora: 'Sky',
              space: 'Focus',
              volcano: 'Pressure',
              history: 'Rewind',
            }[s.scene] || 'Explore'}
      </button>
      <button onClick={() => open('read')}>
        <BookOpen />
        Story
      </button>
      <button onClick={() => open('game')}>
        <Gamepad2 />
        {
          { Palette: 'Color hunt', Meter: 'Range test', Tide: 'Tide control', Choice: 'On-air quiz' }[
            s.game.type
          ]
        }
      </button>
    </div>
  )
}
function Scanner() {
  const { scan } = useAir()
  return (
    <>
      <div className="dialHeading">SCANNING · {scan.power}%</div>
      <div className="readout">
        <Digits value={scan.f} />
        <b>FM</b>
      </div>
      <h1>{scan.label}</h1>
      <div className="strength">
        <b style={{ width: scan.power + '%' }} />
      </div>
    </>
  )
}
function Transcript() {
  const { s } = useAir()
  return (
    <>
      <h2>{s.title}</h2>
      <p tabIndex={0} className="story">
        {s.script}
      </p>
    </>
  )
}
function Source() {
  const { s, showCode } = useAir()
  return (
    <div className="credit">
      {s.url ? (
        <a target="_blank" rel="noreferrer" href={s.url}>
          {s.source} <ArrowUpRight />
        </a>
      ) : (
        <span>{s.source}</span>
      )}
      <button onClick={showCode}>Signal info</button>
    </div>
  )
}
function Choices({ props }) {
  const {
    s: { game },
    value,
    choose,
  } = useAir()
  return (
    <>
      <h2>{game.question}</h2>
      <div className={'answers ' + game.type}>
        {game.choices.slice(0, props.count).map((v, i) => (
          <button key={i} aria-pressed={i === value} onClick={() => choose(i)}>
            {game.type === 'Palette' && (
              <i style={{ background: ['#d72540', '#ff5700', '#ffcc11'][i] }} />
            )}
            {v}
          </button>
        ))}
      </div>
    </>
  )
}
function Gauge({ props }) {
  const {
    s: { game },
    value,
    choose,
  } = useAir()
  return (
    <>
      <h2>{game.question}</h2>
      <div className="gauge">
        <strong>
          {value} {game.unit}
        </strong>
        <input
          type="range"
          min="0"
          max={props.max}
          step="10"
          value={value}
          onChange={(e) => choose(+e.target.value)}
          aria-label={game.question}
        />
      </div>
    </>
  )
}
function Confirm() {
  const { check } = useAir()
  return (
    <div className="confirm">
      <span>{useAir().compact ? 'Pick your answer' : 'Turn TUNING to choose'}</span>
      <button onClick={check}>
        Lock in <Check />
      </button>
    </div>
  )
}
function Receipt() {
  const { s, won, open, replay, secret, share } = useAir()
  return (
    <>
      <div className="prize">
        {won ? <CassetteTape /> : <Headphones />}
        <b>{won ? 'Tape collected!' : 'Try another frequency'}</b>
      </div>
      <p>
        {won
          ? (s.game.choices?.[s.game.answer] || s.game.answer + ' ' + s.game.unit) +
            ' · Saved to My tapes'
          : 'Listen for the clue in the broadcast.'}
      </p>
      <div className="again">
        {won && <button onClick={share}>Share tape</button>}
        <button onClick={replay}>
          <RotateCcw />
          Replay
        </button>
        <button onClick={() => open(secret ? 'secret' : won ? 'next' : 'game')}>
          {secret ? 'Secret 100.0 FM' : won ? 'Tune onward' : 'Try again'}
          <Radio />
        </button>
      </div>
    </>
  )
}
const leaves = [
  component('Scanner', {}, Scanner),
  component('Hold', {}, () => <Hold {...useAir()} />),
  ...Object.values(instruments).map((name) =>
    component(name, { range: z.number() }, () => <Instrument {...useAir()} />),
  ),
  component('Broadcast', { frequency: z.number() }, Broadcast),
  component('Scope', {}, Scope),
  component('SoftKeys', {}, SoftKeys),
  component('Transcript', {}, Transcript),
  component('Source', {}, Source),
  ...['Choice', 'Palette'].map((name) => component(name, { count: z.number() }, Choices)),
  ...['Meter', 'Tide'].map((name) => component(name, { max: z.number() }, Gauge)),
  component('Confirm', {}, Confirm),
  component('Receipt', {}, Receipt),
]
const receiver = component(
  'Receiver',
  { parts: z.array(z.union(leaves.map((c) => c.ref))) },
  ({ props, renderNode }) => <div className="program">{renderNode(props.parts)}</div>,
)
const library = createLibrary({ root: 'Receiver', components: [receiver, ...leaves] })
export function Display(ctx) {
  const { s, mode, open, value } = ctx
  return (
    <div className={'screen ' + mode}>
      <Scene
        scene={s.scene}
        level={mode === 'explore' ? value : undefined}
        tide={mode === 'explore' || (s.game.type === 'Tide' && mode === 'game') ? value : 52}
      />
      {ctx.scan && <i className="snow" style={{ opacity: (100 - ctx.scan.power) * 0.008 + 0.06 }} />}
      <Air.Provider value={ctx}>
        {!['listen', 'scan'].includes(mode) && (
          <button className="back" onClick={() => open('listen')} aria-label="Back to station">
            <X />
          </button>
        )}
        <Renderer key={s.id + mode} library={library} response={compile(s, mode)} isStreaming={false} />
      </Air.Provider>
    </div>
  )
}
