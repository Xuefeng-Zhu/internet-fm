import React, { useEffect, useState, useRef } from 'react'
import {
  CodeXml,
  CalendarDays,
  RotateCcw,
  Radio,
  Mic,
  Shuffle,
  X,
  RefreshCw,
  Users,
} from 'lucide-react'
import { band, metric, intros } from './gameBand.js'
import { GameSurface, initial, percent, dialInfo } from './GameSurface.jsx'
import { broadcastFor, broadcastRound, scoreBroadcast } from './broadcastGame.js'
import { resultCode } from './gameProgram.js'
import { player, clickSound } from './audio.js'
import { saveRecording } from './recordings.js'
import './games.css'

export const gameStations = band.map((s) => ({ ...s, host: intros[s.id][0], interactive: true }))
const stations = gameStations
const query = new URLSearchParams(location.search)
const tips = {
  Tune: 'Turn the dial or tap the missing word',
  Rank: 'Drag to rank or tap two rows',
  Timeline: 'Drag events into time order',
  Predict: 'Turn the tuning dial to guess',
  Allocate: 'Select a row, then turn the dial or tap +',
  Match: 'Pick a match for each clue',
  Locate: 'Tap the map to guess the epicenter',
}
const examples = {
  hn: 'Give me 30 seconds to predict comments',
  songs: 'Rank these songs in 20 seconds',
  earth: 'Guess the depth in 30 seconds',
  launch: 'Predict feed position in 30 seconds',
  time: 'Match events to years in 45 seconds',
}
function loadStats() {
  try {
    return JSON.parse(localStorage.getItem('ifm-scores')) || {}
  } catch {
    return {}
  }
}
const stamp = (at) => new Date(at).toISOString().slice(5, 16).replace('T', ' ') + ' UTC'
function Source({ game, station, progress, result, undo, previous, open, remix, busy }) {
  const options = Object.keys(station.modes)
  const quick =
    station.id === 'hn' && game.mode === 'Rank'
      ? 'Allocate'
      : options[(options.indexOf(game.mode) + 1) % options.length]
  const field = station.modes[quick][0]
  const title =
    previous?.game.mode === game.mode
      ? game.mode + ' · ' + (game.seconds ? game.seconds + 's' : metric(station, game.field))
      : previous?.game.mode + ' → ' + game.mode
  const code = result ? resultCode(result) : game.code
  return (
    <section className="lang-view rg-lang">
      <div className="lang-head">
        <CodeXml />
        OpenUI Lang<small>{result ? 'SCORECARD' : game.origin.toUpperCase()}</small>
      </div>
      <h3>{result ? 'The reveal' : previous ? title : 'Live Radio Games'}</h3>
      <small>
        {station.broadcast
          ? station.title + ' · On-air transcript'
          : station.source + ' · ' + (game.stale ? 'Offline · ' : '') + stamp(game.at)}
      </small>
      <pre>
        {code.split('\n').map((line, i) => (
          <span
            key={i}
            className={
              previous && !result && previous.game.code.split('\n')[i] !== line ? 'changed' : ''
            }
          >
            {line
              .split(/([A-Z]\w+|\$progress|"[^"]*")/g)
              .map((x, j) => (j % 2 ? <b key={j}>{x}</b> : x))}
            {'\n'}
          </span>
        ))}
      </pre>
      <div className="binding">
        {result ? 'Score' : '$progress'}{' '}
        <span>{result ? result.score + '/100' : progress + '%'}</span> ·{' '}
        {result ? 'Revealed' : progress === 100 ? 'Ready to lock' : 'Locked'}
      </div>
      <small>
        {result
          ? 'Replay the same data with different rules.'
          : previous
            ? 'Same source, same round. Highlighted lines changed.'
            : 'Remix this round to change the controls while keeping the same data.'}
      </small>
      <div className="lang-actions">
        <button disabled={!!busy} onClick={() => remix({ mode: quick, field })}>
          <Shuffle />
          Try {quick}
        </button>
        <button onClick={() => open('Remix')}>AI remix</button>
        {previous && (
          <button onClick={undo}>
            <RotateCcw />
            Undo
          </button>
        )}
      </div>
    </section>
  )
}
function Popup({ title, close, children }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="rg-dialog"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="paper">
        <div className="modal-head">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
// The tuner owns the selected frequency. Keep the latest round paused off-air.
export function useRadioGames({
  volume,
  config,
  paused,
  leave,
  select,
  engine,
  playback,
  position,
}) {
  const [channel, setChannel] = useState(() => stations.find((s) => s.id === query.get('games')))
  const station = channel || stations[0]
  const enabled = config.enabled && !!config.token
  const [round, setGame] = useState()
  const game = channel && round?.station === channel.id ? round : null
  const [answer, setAnswer] = useState(),
    [cursor, focus] = useState(0),
    [result, setResult] = useState(),
    [left, setLeft] = useState(0)
  const [previous, backup] = useState(),
    [rev, revision] = useState(0),
    [stats, record] = useState(loadStats)
  const [modal, display] = useState(''),
    [busy, work] = useState(''),
    [error, warn] = useState(''),
    [prompt, type] = useState('')
  const [feedState, sound] = useState('idle')
  const [target, beat] = useState(null),
    [copied, copy] = useState(false)
  const dial = useRef(),
    seq = useRef(0),
    resume = useRef(false),
    voices = useRef(new Map())
  const [feedPlayer] = useState(() =>
    player(
      sound,
      () => {},
      () => {},
      () => warn('Press Play for the station intro.'),
    ),
  )
  const local = station.broadcast
  const radio = local ? engine.current : feedPlayer
  const state = local ? playback : feedState
  const progress = game ? percent(game, answer) : 0,
    info = game ? dialInfo(game, answer, cursor) : { value: 0, max: 1 }
  const best = stats[station.id + game?.mode]
  const expired = game?.seconds > 0 && left === 0 && !result
  const challenge = game
    ? location.origin +
      '/?games=' +
      station.id +
      '&challenge=' +
      game.id +
      (result ? '&beat=' + result.score : '')
    : ''
  useEffect(() => {
    feedPlayer.setVolume(volume / 100)
  }, [volume])
  useEffect(() => {
    return () => {
      seq.current++
      feedPlayer.stop()
    }
  }, [])
  useEffect(() => {
    if (local || !channel || !config.token || round || busy || error) return
    if (query.has('challenge'))
      request({ op: 'tape', id: query.get('challenge') }, (g) => {
        start(g)
        if (/^(100|\d{1,2})$/.test(query.get('beat'))) beat(+query.get('beat'))
      })
    else deal(station)
  }, [config.token, channel])
  useEffect(() => {
    if (!game?.seconds || modal || paused || busy || result || expired) return
    const tick = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000)
    return () => clearInterval(tick)
  }, [game, modal, paused, busy, result, expired, rev])
  useEffect(() => {
    if (expired && progress === 100 && !busy && !error && !modal && !paused) submit()
  }, [expired, busy, modal, error, paused])
  function unpin() {
    if (!new URLSearchParams(location.search).has('games')) return
    const url = new URL(location.href)
    for (const key of ['games', 'challenge', 'beat']) url.searchParams.delete(key)
    history.replaceState(history.state, '', url)
  }
  function off() {
    seq.current++
    feedPlayer.stop()
    setChannel(null)
    display('')
    work('')
    warn('')
    resume.current = false
    unpin()
  }
  function fromBroadcast(show) {
    const next = broadcastFor(show, position)
    if (!next) return false
    off()
    setChannel(next)
    start(broadcastRound(next), null, true)
    return true
  }
  function tune(next, announce) {
    off()
    setChannel(next)
    if (round?.station === next.id) {
      if (announce) clip(next.id)
      return
    }
    deal(next, 0, announce)
  }
  async function request(data, done) {
    const ticket = ++seq.current
    warn('')
    work(
      data.prompt
        ? 'Writing OpenUI with Monid…'
        : data.op === 'voice'
          ? 'Recording with Monid…'
          : data.op === 'score'
            ? 'Checking…'
            : 'Tuning…',
    )
    try {
      const { token } = config
      const response = await fetch('/api/games', {
        method: 'POST',
        headers: { 'x-radio': token, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const value = await response.json()
      if (!response.ok) throw Error(value.error || 'Reconnect by reloading the radio.')
      if (ticket === seq.current) await done(value)
    } catch (e) {
      if (ticket === seq.current) warn(e.message)
    } finally {
      if (ticket === seq.current) work('')
    }
  }
  function open(name) {
    if (!game || busy) return
    resume.current = state === 'playing'
    if (resume.current) radio.pause()
    display(name)
    copy(false)
    warn('')
  }
  function close() {
    seq.current++
    display('')
    warn('')
    work('')
    if (resume.current) radio.resume()
    resume.current = false
  }
  function start(g, old, keep = false) {
    if (g.broadcast) {
      if (resume.current && state === 'paused') radio.resume()
    } else if (!keep) feedPlayer.stop()
    setGame(g)
    setResult(null)
    setAnswer(initial(g))
    setLeft(g.seconds)
    focus(0)
    backup(old)
    revision((n) => n + 1)
    warn('')
    display('')
    beat(null)
    type('')
    resume.current = false
    if (query.get('challenge') !== g.id) unpin()
  }
  function deal(s, round = 0, announce = false, refresh = false) {
    if (s.broadcast) return start(broadcastRound(s, round))
    if (announce) clip(s.id)
    request(
      {
        op: 'deal',
        station: s.id,
        round,
        refresh,
        ...(round > 0 && { mode: game.mode, field: game.field }),
      },
      (g) => start(g, null, announce),
    )
  }
  function remix(options) {
    const apply = (g) => {
      start(g, { game, answer, cursor, result, left, target })
      clickSound(volume / 100, true)
    }
    if (!local) return request({ op: 'remix', id: game.id, ...options }, apply)
    if (!options.prompt) return apply(broadcastRound(station, game.round, options))
    // Only the OpenUI layout and user's instruction leave the device.
    request({ op: 'broadcast-remix', code: game.code, prompt: options.prompt }, (spec) =>
      apply(broadcastRound(station, game.round, spec)),
    )
  }
  function undo() {
    if (busy) return
    start(previous.game)
    setAnswer(previous.answer)
    focus(previous.cursor)
    setLeft(previous.left)
    setResult(previous.result)
    beat(previous.target)
  }
  function clip(key) {
    radio.play({ audio: '/audio/play-' + key + '.mp3' })
  }
  const outro = (score) => (score === 100 ? 'perfect' : score >= 50 ? 'good' : 'miss')
  function play() {
    if (!game) return
    if (state === 'playing') return radio.pause()
    if (state === 'paused') return radio.resume()
    if (local) return radio.play(station.show)
    if (result) return clip(outro(result.score))
    if (voices.current.has(game.id)) return radio.play(voices.current.get(game.id))
    clip(station.id)
  }
  function read() {
    if (voices.current.has(game.id)) return radio.play(voices.current.get(game.id))

    const ticket = seq.current + 1
    request({ op: 'voice', id: game.id }, async (recording) => {
      const audio = await saveRecording(recording)
      voices.current.set(game.id, audio)
      if (ticket === seq.current) radio.play(audio)
    })
  }
  function turn(delta) {
    if (!game || busy || expired || result) return
    const next = info.set(Math.max(0, Math.min(info.value + delta, info.max)))
    if (game.mode === 'Match') focus(next)
    else dial.current?.(next)
  }
  function submit() {
    if (!game || busy) return
    if (result) return deal(station, game.round + 1)
    if (progress !== 100) return
    const finish = (r) => {
      setResult(r)
      if (!local) clip(outro(r.score))
      else clickSound(volume / 100, true)
      const statsKey = station.id + game.mode
      const next = { ...loadStats(), [statsKey]: Math.max(r.score, stats[statsKey] || 0) }
      if (
        !local &&
        game.round === 0 &&
        game.mode === Object.keys(station.modes)[0] &&
        game.field === station.modes[game.mode][0]
      ) {
        const date = new Date(game.at).toISOString().slice(0, 10)
        next[station.id] = {
          date,
          score: Math.max(stats[station.id]?.date === date ? stats[station.id].score : 0, r.score),
        }
      }
      record(next)
      try {
        localStorage.setItem('ifm-scores', JSON.stringify(next))
      } catch {}
    }
    if (local) return finish(scoreBroadcast(game, answer))
    request({ op: 'score', id: game.id, input: answer }, finish)
  }
  function action(name) {
    if (name === 'sources') open('Answer key')
    else if (name === 'submit' || name === 'next') submit()
  }
  const context = {
    game,
    station,
    answer,
    update: (v) => {
      setAnswer(v)
      clickSound(volume / 100)
    },
    cursor,
    focus,
    dial,
    action,
    busy: !!busy || expired,
    result,
    left,
  }
  const example = local
    ? game?.mode === 'Timeline'
      ? 'Match the missing words in 30 seconds'
      : 'Order the spoken clips in 30 seconds'
    : examples[station.id]
  return {
    channel,
    state,
    modal,
    tune,
    fromBroadcast,
    off,
    turn,
    play,
    submit,
    info,
    pause: radio.pause,
    hold: () => open('Remix'),
    source: game && (
      <Source {...{ game, station, result, progress, previous, undo, open, remix, busy }} />
    ),
    screen: !game ? (
      <div className="screen rg-screen rg-loading">
        <strong>
          {station.title} · {station.freq.toFixed(1)} FM
        </strong>
        <span role="status">{error || busy || 'Tuning…'}</span>
        {error && <button onClick={() => deal(station)}>Retry</button>}
        <button onClick={leave}>Back to station</button>
      </div>
    ) : (
      <div className="screen rg-screen">
        <div className="rg-top">
          <span>
            <i className={state === 'playing' ? 'on' : ''} />
            {station.title} · {station.freq.toFixed(1)} FM
          </span>
          <b>
            {target != null
              ? (result
                  ? (result.score === target
                      ? 'DRAW'
                      : result.score > target
                        ? 'YOU WIN'
                        : 'YOU LOSE') + ' · '
                  : '') +
                'BEAT ' +
                target
              : 'R' +
                String(game.round + 1).padStart(2, '0') +
                ' · ' +
                (best != null ? 'BEST ' + best : game.mode.toUpperCase())}
          </b>
          <button className="rg-back" aria-label="Back to station" onClick={leave}>
            <X />
          </button>
        </div>
        {expired && progress < 100 ? (
          <div className="rg-timeout">
            <strong>Time’s up</strong>
            <button onClick={() => start(game, previous)}>Try again</button>
            <button onClick={() => remix({ mode: game.mode, field: game.field, seconds: 0 })}>
              Play untimed
            </button>
          </div>
        ) : (
          <GameSurface key={game.id + ':' + rev + ':' + !!result} {...context} />
        )}
        {local && (
          <div className="progress rg-playhead">
            <i style={{ width: position * 100 + '%' }} />
          </div>
        )}
      </div>
    ),
    guide: game && (
      <div className="guide rg-guide">
        <span role="status">
          {busy ||
            error ||
            (result ? 'Best ' + best + ' / 100 · ' + metric(station, game.field) : tips[game.mode])}
        </span>
        {local && (
          <button onClick={() => radio.play(station.show)}>
            <RotateCcw />
            Replay audio
          </button>
        )}
        {!local && !result && enabled && (
          <button
            disabled={!!busy}
            title="Generate a reading with Monid · up to $0.013"
            onClick={read}
          >
            <Mic />
            Read aloud
          </button>
        )}
        {!local && (
          <button onClick={() => open('Daily games')}>
            <CalendarDays />
            Daily
          </button>
        )}
        {(!local || result) && (
          <button onClick={() => open('Challenge')}>
            <Users />
            Challenge
          </button>
        )}
        {local && !result && <button onClick={() => open('Transcript')}>Transcript</button>}
        <button onClick={() => open('Remix')}>
          <kbd>H</kbd> Remix
        </button>
      </div>
    ),
    dialog: game && modal && (
      <Popup title={modal} close={close}>
        {modal === 'Remix' && (
          <>
            <p>
              {local
                ? 'Keep the same quotes from ' +
                  station.title +
                  '. AI receives the layout and your instructions only.'
                : 'Keep the same ' +
                  station.source +
                  ' data. Ask AI to rewrite this game in OpenUI Lang.'}
            </p>
            {enabled && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (prompt.trim()) remix({ prompt: prompt.trim() })
                }}
              >
                <input
                  aria-label="Describe your game"
                  placeholder={example}
                  maxLength={160}
                  value={prompt}
                  onChange={(e) => type(e.target.value)}
                />
                <button className="action" disabled={!!busy || !prompt.trim()}>
                  <Radio />
                  Generate with Monid
                </button>
                <button
                  className="rg-example"
                  type="button"
                  disabled={!!busy}
                  onClick={() => type(example)}
                >
                  Use example
                </button>
              </form>
            )}
            <h4>Quick remixes</h4>
            <div className="rg-options">
              {Object.entries(station.modes).flatMap(([mode, keys]) =>
                keys.map((field) => (
                  <button
                    key={mode + field}
                    disabled={!!busy || (mode === game.mode && field === game.field)}
                    onClick={() => remix({ mode, field })}
                  >
                    {mode} · {metric(station, field)}
                  </button>
                )),
              )}
              <button
                disabled={!!busy}
                onClick={() =>
                  remix({
                    mode: game.mode,
                    field: game.field,
                    seconds: game.seconds ? 0 : 30,
                  })
                }
              >
                {game.seconds ? 'Remove timer' : 'Add 30s timer'}
              </button>
            </div>
            {previous && (
              <button className="rg-link" onClick={undo}>
                <RotateCcw />
                Undo remix
              </button>
            )}
          </>
        )}
        {modal === 'Challenge' && (
          <>
            <p>
              {result
                ? 'Pass the radio and see who can beat your ' + result.score + ' points.'
                : 'Send someone the same round, without the answers.'}
            </p>
            {result && (
              <button
                className="action"
                onClick={() => {
                  start(game)
                  beat(result.score)
                }}
              >
                <Users />
                Pass the radio
              </button>
            )}
            {!local && (
              <>
                <p>Local replay link · works on this computer while the server is running.</p>
                <input
                  aria-label="Replay link"
                  readOnly
                  value={challenge}
                  onFocus={(e) => e.target.select()}
                />
                <button
                  className="rg-link"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(challenge)
                      copy(true)
                    } catch {
                      warn('Select the link and copy it.')
                    }
                  }}
                >
                  {copied ? 'Copied' : 'Copy challenge link'}
                </button>
              </>
            )}
          </>
        )}
        {modal === 'Daily games' && (
          <>
            <p>
              Five broadcasts, one daily round each. Scores stay on this device. Resets at midnight
              UTC.
            </p>
            {stations.map((s) => (
              <button
                key={s.id}
                className="rg-item"
                onClick={() => (s === station ? deal(s, 0, true) : select(s, true))}
              >
                <span>
                  {s.title}
                  <small>{s.source}</small>
                </span>
                <b>
                  {stats[s.id]?.date === new Date().toISOString().slice(0, 10)
                    ? stats[s.id].score + '/100'
                    : 'Play'}
                </b>
              </button>
            ))}
            <button
              className="rg-link"
              disabled={!!busy}
              onClick={() => deal(station, 1, true, true)}
            >
              <RefreshCw />
              Refresh {station.source} for practice
            </button>
          </>
        )}
        {local && (modal === 'Transcript' || modal === 'Answer key') && (
          <>
            <h3>
              {station.title} · {station.freq.toFixed(1)} FM
            </h3>
            {modal === 'Answer key' &&
              game.entries
                .slice(0, game.mode === 'Tune' ? 1 : 3)
                .sort((a, b) => a.index - b.index)
                .map((e) => (
                  <p className="rg-evidence" key={e.index}>
                    {e.prefix}
                    <mark>{e.word}</mark>
                    {e.suffix}
                  </p>
                ))}
            <p>{station.text}</p>
            <small>{station.source}</small>
          </>
        )}
        {!local && modal === 'Answer key' && result && (
          <>
            <p>
              {metric(station, game.field)} ·{' '}
              <a href={game.source} target="_blank" rel="noreferrer">
                {station.source}
              </a>{' '}
              · {stamp(game.at)}
            </p>
            {game.labels.map((x, i) => (
              <a key={i} className="rg-item" href={result.urls[i]} target="_blank" rel="noreferrer">
                <span>
                  {x}
                  <small>{String(result.values[i])}</small>
                </span>
                ↗
              </a>
            ))}
            {station.id === 'earth' && (
              <p>
                Map by{' '}
                <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
                  Natural Earth
                </a>
              </p>
            )}
          </>
        )}
        {(error || busy) && <p role="status">{busy || error}</p>}
      </Popup>
    ),
  }
}
