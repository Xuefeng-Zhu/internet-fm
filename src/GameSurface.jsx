import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { Renderer, useStateField, useTriggerAction } from '@openuidev/react-lang'
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  Minus,
  Plus,
  ArrowRight,
  Clock3,
} from 'lucide-react'
import { gameLibrary, resultCode } from './gameProgram.js'
import { bounds, instruction } from './gameBand.js'
import { land } from './land.js'

const Desk = createContext(null)
const useGame = () => useContext(Desk)
const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [2, 0, 1],
  [2, 1, 0],
  [1, 2, 0],
  [1, 0, 2],
]
export function initial(g) {
  if (g.mode === 'Rank' || g.mode === 'Timeline') return [0, 1, 2]
  if (g.mode === 'Allocate') return [0, 0, 0]
  if (g.mode === 'Match') return [-1, -1, -1]
  if (g.mode === 'Predict') {
    const [a, b, step] = bounds(g.field)
    return Math.round((a + b) / 2 / step) * step
  }
  return null
}
export function percent(g, v) {
  if (g.mode === 'Match') return Math.round((v.filter((x) => x >= 0).length * 100) / 3)
  if (g.mode === 'Allocate') return v.reduce((a, b) => a + b, 0)
  return v == null ? 0 : 100
}
function Group({ props, renderNode }) {
  return <div className="rg-layout">{renderNode(props.parts)}</div>
}
function Prompt({ props }) {
  const { station, game } = useGame()
  return (
    <div className="rg-prompt">
      <strong>{props.label}</strong>
      <span>{instruction(station, game.mode, game.field)}</span>
    </div>
  )
}
function useAnswer(props) {
  const value = useStateField('progress', props.progress)
  const ctx = useGame()
  function change(next) {
    if (ctx.busy) return
    value.setValue(percent(ctx.game, next))
    ctx.update(next)
  }
  useLayoutEffect(() => {
    ctx.dial.current = change
    return () => {
      ctx.dial.current = null
    }
  })
  return { ...ctx, change }
}
function Ranking({ props }) {
  const { game, answer, change } = useAnswer(props)
  const [mark, select] = useState(null)
  const drag = useRef(null)
  function shift(from, to) {
    if (from == null || from === to || to < 0 || to > 2) return select(null)
    const order = [...answer]
    order.splice(to, 0, order.splice(from, 1)[0])
    change(order)
    select(null)
  }
  return (
    <div className={'rg-order ' + (game.mode === 'Timeline' ? 'rg-history' : '')}>
      {answer.map((id, i) => (
        <div
          key={id}
          className={mark === i ? 'selected' : ''}
          draggable
          onDragStart={(e) => {
            drag.current = i
            e.dataTransfer.setData('text/plain', String(i))
            select(i)
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            shift(drag.current, i)
          }}
          onDragEnd={() => {
            drag.current = null
            select(null)
          }}
        >
          <button
            className="rg-row"
            title={game.labels[id]}
            onClick={() => (mark == null ? select(i) : shift(mark, i))}
          >
            <GripVertical />
            <b>{i + 1}</b>
            <span>{game.labels[id]}</span>
          </button>
          <button
            aria-label={'Move ' + (i + 1) + ' up'}
            disabled={!i}
            onClick={() => shift(i, i - 1)}
          >
            <ArrowUp />
          </button>
          <button
            aria-label={'Move ' + (i + 1) + ' down'}
            disabled={i === 2}
            onClick={() => shift(i, i + 1)}
          >
            <ArrowDown />
          </button>
        </div>
      ))}
    </div>
  )
}
function Predict({ props }) {
  const { game, answer, change } = useAnswer(props)
  const [min, max, step] = bounds(props.metric)
  return (
    <div className="rg-guess">
      <span>{game.labels[0]}</span>
      <b>{answer}</b>
      <div>
        <button
          aria-label="Lower"
          onClick={() => change(Math.max(min, +(answer - step).toFixed(1)))}
        >
          <Minus />
        </button>
        <input
          type="range"
          aria-label="Your prediction"
          min={min}
          max={max}
          step={step}
          value={answer}
          onChange={(e) => change(+e.target.value)}
        />
        <button
          aria-label="Higher"
          onClick={() => change(Math.min(max, +(answer + step).toFixed(1)))}
        >
          <Plus />
        </button>
      </div>
    </div>
  )
}
function Allocate({ props }) {
  const { answer, game, change, cursor, focus } = useAnswer(props)
  const left = 100 - percent(game, answer)
  return (
    <div className="rg-order rg-bids">
      {game.labels.map((label, i) => (
        <div
          key={i}
          style={{ '--bid': answer[i] + '%' }}
          className={cursor === i ? 'selected' : ''}
        >
          <button className="rg-row" onClick={() => focus(i)} title={label}>
            <span>{label}</span>
          </button>
          {[-1, 1].map((n) => (
            <React.Fragment key={n}>
              {n > 0 && <b>{answer[i]}</b>}
              <button
                aria-label={(n === 1 ? 'Add to ' : 'Remove from ') + (i + 1)}
                disabled={n > 0 ? !left : !answer[i]}
                onClick={() => {
                  focus(i)
                  change(answer.map((x, j) => (i === j ? x + 10 * n : x)))
                }}
              >
                {n === 1 ? <Plus /> : <Minus />}
              </button>
            </React.Fragment>
          ))}
        </div>
      ))}
    </div>
  )
}
function Tune({ props }) {
  const { game, answer, change } = useAnswer(props)
  const [prefix, suffix] = game.labels[0].split('____')
  return (
    <div className="rg-match rg-tune">
      <blockquote>
        {prefix}
        <mark>{game.choices[answer] ?? '____'}</mark>
        {suffix}
      </blockquote>
      <section>
        {game.choices.map((word, i) => (
          <button key={i} aria-pressed={i === answer} onClick={() => change(i)}>
            {word}
          </button>
        ))}
      </section>
    </div>
  )
}
function Match({ props }) {
  const { answer, game, change, cursor, focus } = useAnswer(props)
  const pitch = props.metric === 'pitch'
  const question = pitch ? game.choices : game.labels
  const replies = pitch ? game.labels : game.choices
  const picked = pitch ? answer.indexOf(cursor) : answer[cursor]
  function choose(i) {
    const next = answer.map((v, a) => (pitch ? (v === cursor ? -1 : v) : v === i ? -1 : v))
    if (pitch) next[i] = cursor
    else next[cursor] = i
    change(next)
    const todo = question.findIndex((_, j) => (pitch ? !next.includes(j) : next[j] < 0))
    if (todo >= 0) focus(todo)
  }
  return (
    <div className="rg-match">
      <div>
        {question.map((_, i) => (
          <button
            key={i}
            aria-pressed={cursor === i}
            aria-label={'Pair ' + (i + 1)}
            onClick={() => focus(i)}
          >
            {(pitch ? answer.includes(i) : answer[i] >= 0) ? <Check /> : i + 1}
          </button>
        ))}
        <strong>{question[cursor]}</strong>
      </div>
      <section>
        {replies.map((x, i) => (
          <button key={i} onClick={() => choose(i)} aria-pressed={i === picked}>
            {x}
          </button>
        ))}
      </section>
    </div>
  )
}
function MapGrid({ pin, answer, onPick }) {
  const marker = (pt, color) => (
    <g transform={'translate(' + (180 + pt[0]) + ' ' + (90 - pt[1]) + ')'} fill={color}>
      <circle r="9" fill="none" stroke={color} strokeWidth="1.5" />
      <circle r="4" />
    </g>
  )
  return (
    <svg
      className="rg-map"
      viewBox="0 0 360 180"
      role="img"
      aria-label="World map"
      onClick={(e) => {
        const svg = e.currentTarget,
          p = svg.createSVGPoint()
        p.x = e.clientX
        p.y = e.clientY
        const v = p.matrixTransform(svg.getScreenCTM().inverse())
        if (v.x >= 0 && v.x <= 360 && v.y >= 0 && v.y <= 180)
          onPick?.([Math.round(v.x) - 180, 90 - Math.round(v.y)])
      }}
    >
      <path d={land} fill="#549b94" fillRule="evenodd" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
        <path key={i} d={'M' + i * 30 + ' 0v180 M0 ' + i * 30 + 'h360'} stroke="#acede233" />
      ))}
      {pin && marker(pin, '#ffb552')}
      {answer && marker(answer, '#e7fff7')}
    </svg>
  )
}
function Locate({ props }) {
  const { game, answer, change } = useAnswer(props)
  return (
    <div className="rg-geo">
      <MapGrid pin={answer} onPick={change} />
      <div>
        <b>{game.labels[0]}</b>
        <small>
          {answer ? answer[1] + '° lat · ' + answer[0] + '° lon' : 'Tap the map to place a pin'}
        </small>
      </div>
    </div>
  )
}
function Meter({ props }) {
  const { game } = useGame()
  return (
    <div className="rg-meter">
      <span>{game.mode === 'Allocate' ? 100 - props.value + ' left' : props.label}</span>
      <i>
        <b style={{ width: props.value + '%' }} />
      </i>
    </div>
  )
}
function Sprint({ props }) {
  const { left, game } = useGame()
  return (
    <div className="rg-meter">
      <Clock3 />
      {left ?? props.seconds}s ·{' '}
      {game.mode === 'Allocate' ? 100 - props.value + ' left' : props.value + '%'}
    </div>
  )
}
function Lock({ props }) {
  const act = useTriggerAction(),
    { busy } = useGame()
  return (
    <button className="rg-submit" disabled={!props.ready || busy} onClick={() => act('submit')}>
      {props.label}
      <ArrowRight />
    </button>
  )
}
function Score({ props }) {
  const { result } = useGame()
  return (
    <div className="rg-score">
      <b>
        {props.points}
        <small>/100</small>
      </b>
      <span>{result.detail}</span>
    </div>
  )
}
function Reveal() {
  const { result, game } = useGame()
  if (result.mode === 'Tune') {
    const { prefix, suffix, word } = game.entries[0]
    return (
      <div className="rg-match rg-tune">
        <blockquote>
          {prefix}
          <mark>{word}</mark>
          {suffix}
        </blockquote>
        <small>Your pick · {game.choices[result.input]}</small>
      </div>
    )
  }
  if (result.mode === 'Locate')
    return (
      <div className="rg-geo">
        <MapGrid pin={result.input} answer={result.values[0]} />
        <div>
          <b>{game.labels[0]}</b>
          <small>
            Orange · your pin
            <br />
            White · epicenter
          </small>
        </div>
      </div>
    )
  const ids = result.mode === 'Predict' ? [0] : result.mode === 'Match' ? [0, 1, 2] : result.correct
  return (
    <div className={'rg-reveal ' + (result.field === 'pitch' ? 'pitches' : '')}>
      {ids.map((id, i) => {
        const answer = result.values[id]
        const numeric = typeof answer === 'number'
        const mark =
          result.mode === 'Match'
            ? result.correct[id] === result.input[id]
              ? '✓'
              : '×'
            : result.mode === 'Allocate'
              ? result.input[id] + ' pts'
              : result.mode === 'Predict'
                ? null
                : '#' + (result.input.indexOf(id) + 1)
        const v = !numeric
          ? 0
          : result.field === 'position'
            ? (100 * (51 - answer)) / 50
            : (100 * answer) / Math.max(1, ...result.values)
        return (
          <div key={id} style={{ '--value': v + '%', '--delay': i * 0.12 + 's' }}>
            <span>
              {mark && <em title="Your pick">{mark}</em>}
              {game.labels[id]}
            </span>
            <b>{String(answer)}</b>
          </div>
        )
      })}
    </div>
  )
}
function Encore({ props }) {
  const act = useTriggerAction()
  return (
    <>
      <button className="rg-more" onClick={() => act('sources')}>
        Answer key ↗
      </button>
      <button className="rg-submit" onClick={() => act('next')}>
        {props.label}
        <ArrowRight />
      </button>
    </>
  )
}
const library = gameLibrary({
  GameBoard: Group,
  Prompt,
  Tune,
  Rank: Ranking,
  Timeline: Ranking,
  Allocate,
  Match,
  Predict,
  Locate,
  Meter,
  Sprint,
  Lock,
  Score,
  Reveal,
  Encore,
})
export function GameSurface(ctx) {
  const code = ctx.result ? resultCode(ctx.result) : ctx.game.code
  const [initialState] = useState(() => ({ $progress: percent(ctx.game, ctx.answer) }))
  return (
    <Desk.Provider value={ctx}>
      <Renderer
        library={library}
        response={code}
        initialState={initialState}
        isStreaming={false}
        onAction={({ humanFriendlyMessage: m }) => ctx.action(m)}
      />
    </Desk.Provider>
  )
}
export function dialInfo(game, answer, cursor) {
  if (game.mode === 'Tune') return { value: answer ?? 1, max: 2, set: (v) => v }
  if (game.mode === 'Predict') {
    const [lo, hi, s] = bounds(game.field)
    return {
      value: Math.round((answer - lo) / s),
      max: Math.round((hi - lo) / s),
      set: (v) => +(lo + v * s).toFixed(1),
    }
  }
  if (game.mode === 'Allocate')
    return {
      value: answer[cursor] / 10,
      max: 10,
      set: (v) =>
        answer.map((x, i) =>
          i === cursor ? Math.min(100 - percent(game, answer) + x, v * 10) : x,
        ),
    }
  if (game.mode === 'Locate')
    return { value: (answer?.[0] || 0) + 180, max: 360, set: (v) => [v - 180, answer?.[1] || 0] }
  if (game.mode === 'Match') return { value: cursor, max: 2, set: (v) => v }
  return {
    value: orders.findIndex((o) => o.join() === answer.join()),
    max: 5,
    set: (v) => orders[v],
  }
}
