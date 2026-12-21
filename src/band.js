// The recurring desks have reserved slots outside the five push-button presets.
export const desks = [
  {
    id: 'world',
    name: 'World Now',
    freq: 89.8,
    scene: 'tokyo',
    host: 'Atlas',
    query: 'World news today culture science community top stories',
    news: true,
    window: 'day',
  },
  {
    id: 'hacker',
    name: 'Hacker FM',
    freq: 91.3,
    scene: 'aurora',
    host: 'Max',
    query: 'Show HN new open source projects software tools',
    domains: ['news.ycombinator.com', 'github.com'],
    window: 'week',
  },
  {
    id: 'reddit',
    name: 'Reddit After Dark',
    freq: 94.7,
    scene: 'market',
    host: 'Pepper',
    query: 'Reddit interesting discussion today I learned surprising facts',
    domains: ['reddit.com'],
    window: 'week',
  },
  {
    id: 'city',
    name: 'Somewhere on Earth',
    freq: 96.8,
    scene: 'gate',
    host: 'Luna',
    query: 'local culture events this week in ',
    window: 'week',
  },
  {
    id: 'hunt',
    name: 'Launch Radar',
    freq: 101.9,
    scene: 'alps',
    host: 'Max',
    query: 'newly launched products on Product Hunt this week',
    domains: ['producthunt.com'],
    window: 'week',
  },
  {
    id: 'odd',
    name: 'Weird Internet',
    freq: 105.1,
    scene: 'sea',
    host: 'Echo',
    query: 'odd discoveries unusual science animals curious news',
    news: true,
    window: 'week',
  },
]
export const hosts = {
  Luna: { voice: 'English_Graceful_Lady', style: 'quiet, unhurried field notes' },
  Atlas: { voice: 'English_Deep-VoicedGentleman', style: 'precise documentary observations' },
  Max: { voice: 'English_Trustworth_Man', style: 'fast, practical and curious about how things work' },
  Pepper: { voice: 'English_Upbeat_Woman', style: 'playful and conversational' },
  Echo: { voice: 'English_expressive_narrator', style: 'mysterious, with short vivid sentences' },
  Sora: { voice: 'English_CaptivatingStoryteller', style: 'cinematic city storyteller' },
}
export const hostsByScene = {
  tokyo: 'Sora',
  sea: 'Atlas',
  alps: 'Luna',
  market: 'Pepper',
  gate: 'Echo',
  aurora: 'Echo',
}
export function hostFor(s) {
  return (
    s.host ||
    Object.keys(hosts).find((k) => hosts[k].voice === s.recording?.voice) ||
    hostsByScene[s.scene] ||
    'Echo'
  )
}
export const hidden = [
  {
    id: 'ghost',
    freq: 90.9,
    title: 'Ghost Frequency',
    scene: 'tokyo',
    host: 'Echo',
    kind: 'Radio fiction',
    script:
      'Do you hear the echo? A station that went quiet years ago is calling back. Two knocks, then silence, then three. Five knocks in all. Turn the dial to send the same number back.',
    question: 'How many knocks did you hear about?',
    choices: ['Three', 'Five', 'Eight'],
    answer: 1,
  },
  {
    id: 'capsule',
    freq: 95.6,
    title: 'Time Capsule',
    scene: 'alps',
    host: 'Luna',
    kind: 'Archive · Tokyo Tower',
    url: 'https://en.tokyotower.co.jp/plan/towerpedia',
    script:
      'A postcard from Tokyo. Before nineteen eighty-six, the tower above the main observatory was divided into eleven bands. Now there are seven. Wind the dial back. How many were there before the change?',
    question: 'Before 1986, how many bands?',
    choices: ['Seven', 'Nine', 'Eleven'],
    answer: 2,
  },
  {
    id: 'alien',
    freq: 97.9,
    title: 'Orbit Unknown',
    scene: 'aurora',
    host: 'Echo',
    kind: 'Radio fiction',
    script:
      'An incoming signal from the imaginary moon of an uncharted planet. Listen to its pattern. Two, four, eight, sixteen. Each pulse doubles. Send the next number before the moon drops below the horizon.',
    question: 'Decode the next pulse · 2, 4, 8, 16…',
    choices: ['32', '24', '18'],
    answer: 0,
  },
  {
    id: 'numbers',
    freq: 103.7,
    title: 'Numbers Station',
    scene: 'alps',
    host: 'Max',
    kind: 'Glacier Express · route data',
    url: 'https://glacierexpress.ch/server/uploads/ap-uploads/61ba0584bf08a3c1bf86eb2f3915fe51.pdf',
    script:
      'Dispatch to the observation car. On the Glacier Express route we counted two hundred and ninety-one bridges, and ninety-one tunnels. Subtract the tunnels from the bridges. Set your dial to the difference.',
    question: '291 bridges minus 91 tunnels',
    choices: ['182', '200', '382'],
    answer: 1,
  },
  {
    id: 'midnight',
    freq: 104.9,
    title: 'Midnight Window',
    scene: 'tokyo',
    host: 'Luna',
    kind: 'Radio fiction · midnight only',
    script:
      'It is the hour between days. Somewhere in the city a clock has forgotten how to stop. It chimes twelve times, rests, then adds one more. Count the chimes before the window closes.',
    question: 'How many chimes in the midnight loop?',
    choices: ['Eleven', 'Twelve', 'Thirteen'],
    answer: 2,
  },
  {
    id: 'lost',
    freq: 107.5,
    title: 'The Lost Station',
    scene: 'gate',
    host: 'Pepper',
    kind: 'Radio fiction · five-tape finale',
    script:
      'You made it. The tower, the whale, the train, the market, and the gate. Five tapes, one last message. Which of those five adventures put you on rails?',
    question: 'Which tape brought you here by rail?',
    choices: ['Deep Blue', 'Alpine Express', 'Floating Gate'],
    answer: 1,
  },
]
export function secrets(tapes, hour = new Date().getHours()) {
  return hidden.filter((x) =>
    x.id === 'midnight'
      ? hour === 0
      : x.id !== 'lost' || ['tokyo', 'sea', 'alps', 'market', 'gate'].every((id) => tapes.includes(id)),
  )
}
export const customBand = [
  90.4, 96, 100.5, 104.5, 107.9, 89.3, 92, 94.2, 97.5, 99.6, 101.4, 103.1, 105.6,
]
export function channelQuery(d, date) {
  return d.id !== 'city'
    ? d.query
    : d.query +
        ['Osaka', 'Melbourne', 'Mexico City', 'Vancouver', 'Oslo', 'Singapore', 'Cape Town', 'Lisbon'][
          date.getUTCHours() % 8
        ]
}
