import React from 'react'
const layers = [
  ['Sunlit zone', 'Reef fish', '☀'],
  ['Twilight zone', 'Lanternfish', '·'],
  ['Midnight zone', 'Anglerfish', '✧'],
  ['Abyss', 'Sea cucumber', '◌'],
  ['Trench', 'Snailfish', '✧'],
]
function Depth({ value }) {
  const [name, animal] = layers[Math.min(4, Math.floor(value / 20))]
  const m = [0, 200, 1000, 4000, 6000, 10000],
    idx = Math.min(4, Math.floor(value / 20))
  const depth = m[idx] + ((m[idx + 1] - m[idx]) * (value - idx * 20)) / 20
  return (
    <>
      <div className="scopeRadar" style={{ '--turn': value * 3.6 + 'deg' }}>
        <i />
        <b />
        <em />
      </div>
      <strong>{depth.toLocaleString('en-US')} m</strong>
      <p>
        {name} · {animal}
      </p>
    </>
  )
}
function Recipe({ value }) {
  return (
    <>
      <div className="bowl">
        {Array.from({ length: 24 }, (_, i) => (
          <i
            key={i}
            style={{
              background: i / 24 < value / 100 ? '#f56237' : '#fff1cd',
              left: 9 + (i % 8) * 10 + '%',
              top: 16 + Math.floor(i / 8) * 17 + '%',
            }}
          />
        ))}
      </div>
      <strong>{value}% chili</strong>
      <p>
        {100 - value}% rice · {value > 70 ? 'Fire bowl' : value < 25 ? 'Mild bowl' : 'Street bowl'}
      </p>
    </>
  )
}
export function Instrument({ s, value, choose, open }) {
  const hour = 17 + Math.floor(value * 0.12),
    minute = Math.round(((value * 0.12) % 1) * 60)
  const clock = [hour % 24, minute].map((x) => String(x).padStart(2, '0')).join(':')
  const title = {
    sea: 'Dive log',
    tokyo: 'City clock',
    alps: 'Rail window',
    gate: 'Harbor tide',
    aurora: 'Solar wind',
    market: 'Remix the bowl',
    history: 'Time machine',
    volcano: 'Magma pressure',
    space: 'Telescope',
  }[s.scene]
  return (
    <>
      <div className="dialHeading">{title} · simulation</div>
      <div className="instrument">
        {s.scene === 'space' ? (
          <>
            <div
              className="planetDisc"
              style={{
                transform: 'scale(' + (0.2 + value / 80) + ')',
                filter: 'blur(' + Math.abs(70 - value) / 9 + 'px)',
              }}
            />
            <strong>{value + 10}×</strong>
            <p>{value === 70 ? 'In focus · gas giant' : 'Adjust focus'}</p>
          </>
        ) : s.scene === 'volcano' ? (
          <>
            <div className={'peak ' + (value >= 75 ? 'burst' : '')} style={{ '--heat': value + '%' }} />
            <strong>{value}%</strong>
            <p>{value < 40 ? 'Magma chamber' : value < 75 ? 'Pressure rising' : 'Eruption'}</p>
          </>
        ) : s.scene === 'history' ? (
          <>
            <strong>{Math.round(1000 + value * 10)} CE</strong>
            <p>{value < 45 ? 'Manuscripts' : value < 80 ? 'Printing press' : 'Steam & electricity'}</p>
          </>
        ) : s.scene === 'sea' ? (
          <Depth value={value} />
        ) : s.scene === 'market' ? (
          <Recipe value={value} />
        ) : s.scene === 'tokyo' ? (
          <>
            <strong>{clock}</strong>
            <p>
              {value < 25
                ? 'Dusk · trains departing'
                : value < 65
                  ? 'Neon · windows glow'
                  : value < 92
                    ? 'Last train · city sleeps'
                    : 'First light'}
            </p>
          </>
        ) : s.scene === 'alps' ? (
          <>
            <strong>{value}%</strong>
            <p>
              {value < 35 ? 'Zermatt' : value < 70 ? 'Mountain pass' : 'St. Moritz'} ·{' '}
              {Math.round(value * 2.91)} / 291 bridges
            </p>
          </>
        ) : s.scene === 'gate' ? (
          <>
            <strong>{value}%</strong>
            <p>{value < 30 ? 'Exposed shoreline' : value < 70 ? 'Incoming tide' : 'The gate floats'}</p>
          </>
        ) : (
          <>
            <strong>{value}%</strong>
            <p>{value < 30 ? 'Quiet sky' : value < 70 ? 'Green curtains' : 'Aurora storm'}</p>
          </>
        )}
      </div>
      <div className="instrumentBar">
        <input
          aria-label={title}
          type="range"
          value={value}
          min={0}
          max={100}
          step={5}
          onChange={(e) => choose(+e.target.value)}
        />
        <button onClick={() => open('game')}>Play challenge →</button>
      </div>
    </>
  )
}
export function Hold({ s, ask, resume, showCode }) {
  return (
    <>
      <div className="dialHeading">Broadcast on hold</div>
      <h2>{s.title}</h2>
      <div className="holdKeys">
        <button onClick={showCode}>Evidence ↗</button>
        <button onClick={() => ask('Tell me more about this story.')}>Go deeper</button>
        <button onClick={() => ask('')}>Ask the host</button>
      </div>
      <button className="continue" onClick={resume}>
        ▶ Resume broadcast
      </button>
    </>
  )
}
