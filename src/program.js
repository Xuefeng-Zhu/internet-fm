export const instruments = {
  tokyo: 'NightClock',
  sea: 'Sonar',
  market: 'RecipeMixer',
  alps: 'RailWindow',
  gate: 'TideTable',
  aurora: 'SolarWind',
  volcano: 'MagmaPressure',
  space: 'Telescope',
  history: 'TimeMachine',
}
export function compile(station, mode) {
  const g = station.game
  let pages = {
    listen: ['Broadcast', 'Scope', 'SoftKeys'],
    hold: ['Hold'],
    explore: [instruments[station.scene] || 'NightClock'],
    scan: ['Scanner'],
    read: ['Transcript', 'Source'],
    game: [g.type, 'Confirm'],
    result: ['Receipt', 'Source'],
  }[mode]
  if (!pages || !['Choice', 'Palette', 'Meter', 'Tide'].includes(g.type)) throw Error('Unknown program')
  const args = {
    Broadcast: [station.freq],
    Hold: [],
    Scanner: [],
    [instruments[station.scene] || 'NightClock']: [100],
    Scope: [],
    SoftKeys: [],
    Transcript: [],
    Source: [],
    Choice: [g.choices?.length],
    Palette: [g.choices?.length],
    Meter: [g.max],
    Tide: [g.max],
    Confirm: [],
    Receipt: [],
  }
  // The external text never becomes executable markup or a Lang statement.
  return [
    'root = Receiver([' + pages.map((_, i) => 'part' + i).join(', ') + '])',
    ...pages.map(
      (name, i) =>
        'part' + i + ' = ' + name + '(' + args[name].map((x) => JSON.stringify(x)).join(', ') + ')',
    ),
  ].join('\n')
}

export function fromArticle(input) {
  const script = input.trim().replace(/\s+/g, ' ')
  if (script.length < 35 || script.length > 520) throw Error('Use 35–520 characters for your broadcast.')
  const n = script.match(/\b([1-9]\d{1,3})\b(?![,.]\d)/)
  const words = [...new Set(script.toLowerCase().match(/[a-z]{5,}/g) || [])]
  if (!n && words.length < 3)
    throw Error(
      'Include a two to four digit number or three different English words of five letters or more.',
    )
  const word = words.sort((a, b) => b.length - a.length)[0] || 'Number'
  const title = script
    .split(/\s/)
    .slice(0, 4)
    .join(' ')
    .slice(0, 22)
    .replace(/[^\p{L}\p{N}]+$/gu, '')
  let game
  if (n) {
    const value = Number(n[1])
    const alternatives = [value, value + 3, Math.max(1, value - 5)]
    alternatives.sort((a, b) => a - b)
    const near = script.slice(Math.max(0, n.index - 18), n.index + n[1].length + 18).replace(n[1], '___')
    game = {
      type: 'Choice',
      question: '“' + near + '”',
      choices: alternatives.map(String),
      answer: alternatives.indexOf(value),
    }
  } else {
    const choices = words
      .slice(0, 3)
      .reverse()
      .map((w) => w.slice(0, 27))
    game = {
      type: 'Choice',
      question: 'Which word came first on air?',
      choices,
      answer: choices.indexOf(
        [...choices].sort(
          (a, b) => script.toLowerCase().indexOf(a) - script.toLowerCase().indexOf(b),
        )[0],
      ),
    }
  }
  return {
    title: title || word,
    scene: selectScene(script),
    script,
    game,
    origin: 'Your clipping · local arrangement',
    source: 'Listener submission',
  }
}

export function selectScene(text) {
  if (/volcano|lava|eruption|magma/i.test(text)) return 'volcano'
  if (/cosmos|galaxy|solar system|astronom|telescope|mars|jupiter|stars/i.test(text)) return 'space'
  if (/ancient|history|historic|century|dynasty/i.test(text)) return 'history'
  if (/aurora|northern lights|night sky|space|planet/i.test(text)) return 'aurora'
  if (/ocean|sea\b|whale|water|blue|river/i.test(text)) return 'sea'
  if (/mountain|snow|alp|train|cold/i.test(text)) return 'alps'
  if (/shrine|sunset|island|japan/i.test(text)) return 'gate'
  if (/food|dinner|market|fruit|kitchen/i.test(text)) return 'market'
  return 'tokyo'
}
