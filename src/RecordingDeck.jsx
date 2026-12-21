import React, { useEffect, useState } from 'react'
import './deck.css'

const stageNames = {
  design: 'Designing the screen',
  validated: 'OpenUI program ready',
  invalid: 'Checking bindings',
  inspect: 'Checking the studio',
  search: 'Finding sources',
  write: 'Writing the show',
  program: 'Building the challenge',
  excerpt: 'Building a listening game',
  voice: 'Recording the host',
  voiceDone: 'Setting the dial',
  render: 'Tuning the display',
  art: 'Printing the sleeve',
  archive: 'Saving the tape',
  replay: 'Loading this hour’s tape',
}

export function RecordingDeck({ title, steps, children }) {
  const [elapsed, tick] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => tick(Math.floor((performance.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  const current = steps.at(-1)
  const stage = current?.step
  const seconds = [Math.floor(elapsed / 60), elapsed % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  return (
    <section className="deck">
      <div className="cassette" aria-hidden="true">
        <div className="tape-label">
          <div className="tape-name">
            <b>A</b>
            <strong>{title}</strong>
            <small>IFM</small>
          </div>
          <div className="tape-stripes">
            <div className="winding">
              <i className="hub" />
              <div className="tape-window">
                <span />
              </div>
              <i className="hub" />
            </div>
          </div>
          <div className="tape-foot">
            <span>INTERNET FM</span>
            <span>TYPE I &nbsp; / &nbsp; NORMAL</span>
          </div>
        </div>
        <div className="tape-edge">
          <i />
          <b />
          <b />
          <i />
        </div>
      </div>
      <div className="deck-status">
        <div className="deck-meter" aria-hidden="true">
          {Array.from({ length: 9 }, (_, i) => (
            <i
              key={i}
              style={{
                animationDelay: -((i * 7) % 11) * 0.11 + 's',
                animationDuration: 0.46 + (i % 4) * 0.13 + 's',
              }}
            />
          ))}
        </div>
        <strong role="status">{stageNames[stage] || (current?.label ?? 'Tuning in')}</strong>
        <time>{seconds}</time>
      </div>
      <p className="stage-note">
        {stageNames[stage] ? current.label : 'Keep this window open while your station loads.'}
      </p>
      {steps.length > 0 && (
        <details className="deck-log">
          <summary>Inside the radio</summary>
          {children}
        </details>
      )}
    </section>
  )
}
