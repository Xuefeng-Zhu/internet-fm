import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Renderer, createLibrary, defineComponent, useTriggerAction } from '@openuidev/react-lang'
import { z } from 'zod'
import {
  Check,
  ArrowUpRight,
  Radio,
  Headphones,
  X,
  Link2,
  AudioLines,
  MessageCircle,
  Triangle,
} from 'lucide-react'
import { livePlayer } from './hnAudio.js'
import { LangView } from './Lab.jsx'
import './hacker.css'

export const hacker = {
  id: 'hn-live',
  title: 'Hacker News FM',
  freq: 91.3,
  host: 'Max',
  scene: 'aurora',
  color: '#ff9654',
  live: true,
}
const showURL = (id) => 'https://news.ycombinator.com/item?id=' + id
const Desk = createContext(null)
const useDesk = () => useContext(Desk)
const component = (name, props, view) =>
  defineComponent({ name, props: z.object(props), component: view })
function OnAir({ props }) {
  const { playing, offline } = useDesk()
  return (
    <div className="hn-top">
      <span>
        <i className={playing ? 'hn-glow' : ''} />
        {offline ? 'Offline' : playing ? 'Live' : 'Standby'}
      </span>
      {props.title} <b>{props.freq}</b>
      <span title="Listening now">
        <Headphones />
        {props.listeners}
      </span>
    </div>
  )
}
function Headline({ props }) {
  const { data, playing, play } = useDesk()
  return (
    <div className="hn-title">
      <a href={showURL(props.id)} target="_blank" rel="noreferrer">
        {data.story.title} <ArrowUpRight />
      </a>
      {playing ? (
        <div className="hn-waves" aria-hidden="true">
          {Array.from({ length: 19 }, (_, i) => (
            <i
              key={i}
              style={{
                animationDelay: -((i * 13) % 19) * 0.07 + 's',
                height: 25 + ((i * 7) % 11) * 7 + '%',
              }}
            />
          ))}
        </div>
      ) : (
        <button className="hn-join" onClick={play}>
          ▶ Listen
        </button>
      )}
    </div>
  )
}
function SignalBars({ props: { points, comments } }) {
  return (
    <div className="hn-stats">
      <span>
        <Triangle />
        {points} points
      </span>
      <div>
        <i style={{ width: (points * 100) / (points + comments) + '%' }} />
      </div>
      <span>
        <MessageCircle />
        {comments} comments
      </span>
    </div>
  )
}
function Discussion({ props: { comments, points } }) {
  return (
    <div className="hn-stats">
      <strong>Hot thread</strong>
      <span>
        <MessageCircle />
        {comments} comments
      </span>
      <span>{points} points</span>
    </div>
  )
}
function NewsWire({ props }) {
  const {
    data: { wire },
  } = useDesk()
  if (!wire) return null
  return (
    <a className="hn-wire" href={wire.url} target="_blank" rel="noreferrer" title={wire.label}>
      <strong>{wire.stale ? 'Saved' : props.label}</strong>
      <span>
        <b>{wire.label}</b>
      </span>
      <ArrowUpRight />
    </a>
  )
}
function Ballot({ props }) {
  const { data, left, focus, pending, offline } = useDesk()
  const act = useTriggerAction()
  const sum = props.votes[0] + props.votes[1]
  return (
    <div className="hn-poll">
      <div className="hn-label">
        <strong>{data.mine == null ? 'Vote for the next story' : 'Vote in · tap to change'}</strong>
        <span>
          {sum} vote{sum !== 1 ? 's' : ''} · {left}s
        </span>
      </div>
      <div className="hn-choices">
        {props.stories.map((id, i) => {
          const option = data.options.find((o) => o.id === id)
          if (!option) return null
          const mine = data.mine === i
          return (
            <button
              key={id}
              aria-pressed={mine}
              data-focused={focus === i}
              disabled={pending || offline || !left}
              onClick={() => act('vote-' + i)}
            >
              <i style={{ width: sum ? (100 * props.votes[i]) / sum + '%' : '0%' }} />
              <span>{mine ? <Check /> : String.fromCharCode(65 + i)}</span>
              <b>{option.short}</b>
              <em>{props.votes[i]}</em>
            </button>
          )
        })}
      </div>
    </div>
  )
}
function UpNext({ props }) {
  const { data, remaining } = useDesk()
  const tie = data.votes[0] === data.votes[1]
  return (
    <div className="hn-result" role="status">
      <div className="hn-label">
        <strong>
          {!props.total ? 'Station pick' : tie ? 'Tie · station pick' : 'Listeners chose'}
        </strong>
        <span>Up next · {remaining}s</span>
      </div>
      <div>
        <Radio />
        {data.options.find((s) => s.id === props.id)?.short}
        {props.total > 0 && (
          <em>
            {props.count} of {props.total} votes
          </em>
        )}
      </div>
    </div>
  )
}
const number = z.number(),
  string = z.string()
const parts = [
  component('OnAir', { title: string, freq: number, listeners: number }, OnAir),
  component('Headline', { id: number }, Headline),
  component('SignalBars', { points: number, comments: number }, SignalBars),
  component('Discussion', { comments: number, points: number }, Discussion),
  component('NewsWire', { label: string }, NewsWire),
  component('Ballot', { stories: z.array(number), votes: z.array(number) }, Ballot),
  component('UpNext', { id: number, count: number, total: number }, UpNext),
]
const library = createLibrary({
  root: 'Broadcast',
  components: [
    component(
      'Broadcast',
      { parts: z.array(z.union(parts.map((p) => p.ref))) },
      ({ props, renderNode }) => <div className="hn-board">{renderNode(props.parts)}</div>,
    ),
    ...parts,
  ],
})
function Screen(ctx) {
  const { data, offline, vote, offset } = ctx
  const [time, tick] = useState(Date.now)
  useEffect(() => {
    const clock = setInterval(() => tick(Date.now()), 150)
    return () => clearInterval(clock)
  }, [])
  const now = time + offset
  if (!data)
    return (
      <div className="screen rg-screen rg-loading">
        {offline ? 'Reconnecting to Hacker News FM…' : 'Tuning to 91.3…'}
      </div>
    )
  const left = Math.max(0, Math.ceil((data.close - now) / 1000))
  const remaining = Math.max(0, Math.ceil((data.end - now) / 1000))
  return (
    <div className="screen rg-screen hn-screen" data-round={data.round} data-story={data.story.id}>
      <Desk.Provider value={{ ...ctx, left, remaining }}>
        <Renderer
          key={data.round}
          library={library}
          response={data.code}
          isStreaming={false}
          onAction={({ humanFriendlyMessage: m }) => {
            if (m === 'vote-0' || m === 'vote-1') vote(Number(m.at(-1)))
          }}
        />
      </Desk.Provider>
      <div className="progress">
        <i
          style={{
            width: Math.min(100, Math.max(0, ((now - data.start) / data.story.ms) * 100)) + '%',
          }}
        />
      </div>
    </div>
  )
}
function Notes({ data, close }) {
  const dialog = useRef()
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="paper">
        <div className="modal-head">
          <h2>Hacker News FM</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <small>91.3 FM · MAX / MINIMAX VIA MONID</small>
        <h3>{data.story.title}</h3>
        <p>{data.story.script}</p>
        <a href={showURL(data.story.id)} target="_blank" rel="noreferrer">
          Read the Hacker News thread ↗
        </a>
        <p className="price">
          {data.story.points} points · {data.story.comments} comments ·{' '}
          {new Date(data.story.at).toLocaleString()}
        </p>
        <p>
          Six recorded stories share one live schedule. Pick A or B before voting closes. In a tie,
          A plays next. The front page and scores refresh every 90 seconds.
        </p>
        {data.prior && <p>Previously aired · {data.prior.title}</p>}
        <button className="action" onClick={close}>
          Back to live
        </button>
      </div>
    </dialog>
  )
}
function listenerId() {
  try {
    const id = localStorage.getItem('ifm:hn-listener')
    if (id && /^[a-f0-9-]{36}$/.test(id)) return id
    const fresh = crypto.randomUUID()
    localStorage.setItem('ifm:hn-listener', fresh)
    return fresh
  } catch {
    return crypto.randomUUID()
  }
}
export function useHackerLive({ config, volume, leave }) {
  const [active, activate] = useState(false)
  const [player] = useState(livePlayer)
  const listener = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [data, setData] = useState(null)
  const [offset, setOffset] = useState(0)
  const [focus, select] = useState(null)
  const [pending, setPending] = useState(false)
  const [offline, disconnect] = useState(false)
  const [message, notice] = useState('')
  const [notes, setNotes] = useState(null)
  const [copied, copy] = useState(false)
  const send = useRef(null)
  const restart = useRef(false)
  function pause() {
    player.pause()
    setPlaying(false)
  }
  function play() {
    if (playing) return pause()
    notice('')
    setPlaying(true)
    player.unlock().catch(() => {
      pause()
      notice('Tap Play to rejoin')
    })
  }
  function tune(_, autoplay) {
    activate(true)
    if (autoplay && !playing) play()
  }
  function off() {
    pause()
    activate(false)
    setData(null)
    setNotes(null)
    notice('')
    select(null)
    copy(false)
    const url = new URL(location.href)
    if (url.searchParams.get('live') === 'hn') {
      url.searchParams.delete('live')
      history.replaceState(history.state, '', url)
    }
  }
  function hold() {
    if (!data) return
    restart.current = playing
    pause()
    setNotes(data)
  }
  function close() {
    setNotes(null)
    if (restart.current) play()
  }
  useEffect(() => () => player.close(), [player])
  useEffect(() => player.volume(volume), [player, volume])
  useEffect(() => {
    if (!active || !config.token) return
    listener.current ??= listenerId()
    let closed = false,
      running = false,
      timer,
      round,
      sequence = 0
    const abort = new AbortController()
    async function poll(choice, ballotRound) {
      if (closed || (running && choice == null)) return
      const seq = ++sequence
      running = true
      clearTimeout(timer)
      const sent = Date.now()
      let next = 900
      try {
        const response = await fetch('/api/hn', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-radio': config.token },
          body: JSON.stringify({ listener: listener.current, playing, choice, round: ballotRound }),
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(4500)]),
        })
        if (!response.ok) throw Error('No signal')
        const current = await response.json()
        if (closed || seq !== sequence) return
        const received = Date.now()
        const delta = current.now - Math.round((sent + received) / 2)
        setOffset(delta)
        if (round !== current.round) {
          round = current.round
          select(null)
          notice('')
        }
        if (current.rejected) notice('Voting closed for that story')
        setData(current)
        disconnect(false)
        next = Math.min(
          900,
          Math.max(65, (current.winner == null ? current.close : current.end) - current.now + 12),
        )
        if (playing)
          player.sync(current, delta).catch(() => {
            if (!closed) {
              pause()
              notice('Audio unavailable · press Play to retry')
            }
          })
      } catch {
        if (!closed && seq === sequence) disconnect(true)
      } finally {
        if (!closed && seq === sequence) {
          running = false
          setPending(false)
          timer = setTimeout(() => poll(), next)
        }
      }
    }
    send.current = poll
    const refresh = () => {
      if (!document.hidden) poll()
    }
    document.addEventListener('visibilitychange', refresh)
    poll()
    return () => {
      closed = true
      abort.abort()
      send.current = null
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [active, config.token, playing, player])
  function vote(index) {
    if (!data || Date.now() + offset >= data.close || pending || offline || !send.current) return
    select(index)
    setPending(true)
    send.current(index, data.round)
  }
  async function share() {
    const url = location.origin + '/?live=hn'
    try {
      await navigator.clipboard.writeText(url)
      copy(true)
      setTimeout(() => copy(false), 2500)
    } catch {
      notice(url)
    }
  }
  const selection = focus ?? data?.mine ?? 0
  return {
    channel: active ? hacker : null,
    state: playing ? 'playing' : 'paused',
    modal: notes,
    tune,
    off,
    play,
    pause,
    hold,
    info: { value: selection, max: 1 },
    turn: (delta) => select(delta > 0 ? 1 : 0),
    submit: () => vote(selection),
    dialog: notes && <Notes data={notes} close={close} />,
    source: data && (
      <LangView title="Hacker News FM" code={data.code}>
        <div className="binding">
          <Radio />
          91.3 FM <span>{data.winner == null ? 'Ballot open' : 'Next story locked'}</span>
        </div>
        <small>
          Hacker News data and listener votes drive this OpenUI program. The winning story goes on
          air for everyone.
        </small>
      </LangView>
    ),
    screen: <Screen {...{ data, offset, playing, play, vote, focus, pending, offline }} />,
    guide: (
      <div className="guide rg-guide hn-guide">
        <span>{message || (offline ? 'Reconnecting…' : '← → Choose · Enter to vote')}</span>
        <button onClick={hold}>
          <AudioLines />
          Story
        </button>
        <button onClick={share}>
          {copied ? <Check /> : <Link2 />}
          {copied ? 'Link copied' : 'Share live'}
        </button>
        <button onClick={leave}>
          <X />
          Leave
        </button>
      </div>
    ),
  }
}
