export const band = [
  {
    id: 'hn',
    title: 'Hacker FM',
    freq: 88.9,
    scene: 'aurora',
    source: 'Hacker News',
    color: '#ff995b',
    modes: {
      Rank: ['points', 'comments'],
      Predict: ['points', 'comments'],
      Allocate: ['points', 'comments'],
      Match: ['points', 'comments'],
    },
  },
  {
    id: 'songs',
    title: 'Chart Attack',
    freq: 94.9,
    scene: 'tokyo',
    source: 'Apple Music · US',
    color: '#ff95b9',
    modes: {
      Match: ['artist', 'position'],
      Rank: ['position'],
      Predict: ['position'],
      Allocate: ['position'],
    },
  },
  {
    id: 'earth',
    title: 'Earth Signal',
    freq: 96.4,
    scene: 'volcano',
    source: 'USGS · 4.5+',
    color: '#79e9ce',
    modes: {
      Locate: ['epicenter'],
      Predict: ['depth', 'magnitude'],
      Rank: ['magnitude', 'depth'],
      Match: ['magnitude', 'depth'],
    },
  },
  {
    id: 'launch',
    title: 'Launch Radar',
    freq: 101.0,
    scene: 'space',
    source: 'Product Hunt',
    color: '#ffd571',
    modes: {
      Match: ['pitch', 'position'],
      Rank: ['position'],
      Predict: ['position'],
      Allocate: ['position'],
    },
  },
  {
    id: 'time',
    title: 'Time Machine',
    freq: 106.1,
    scene: 'history',
    source: 'Wikipedia · On this day',
    color: '#baabff',
    modes: { Timeline: ['year'], Predict: ['year'], Match: ['year'], Rank: ['year'] },
  },
]
export const formats = {
  Tune: 'Tune',
  Rank: 'Rank',
  Match: 'Match',
  Locate: 'Locate',
  Allocate: 'Allocate',
  Predict: 'Predict',
  Timeline: 'Timeline',
}
export const fields = {
  missing: 'missing words',
  airplay: 'broadcast order',
  points: 'points',
  comments: 'comments',
  artist: 'artist',
  position: 'feed position',
  pitch: 'tagline',
  year: 'year',
  magnitude: 'magnitude',
  depth: 'depth (km)',
  epicenter: 'epicenter',
}
export function metric(station, key) {
  return station.id === 'songs' && key === 'position' ? 'chart rank' : fields[key]
}
export const intros = {
  hn: [
    'Max',
    'Hacker FM! Three headlines. How well can you read the internet? Place your picks, then lock them in.',
  ],
  songs: [
    'Pepper',
    "You're on Chart Attack. Three songs from the American chart. Trust your ears, or trust your gut.",
  ],
  earth: [
    'Atlas',
    'This is Earth Signal. A real tremor, recorded by the Geological Survey. How close can you get?',
  ],
  launch: [
    'Sora',
    'Welcome to Launch Radar. Three real products. Can you see through the buzzwords?',
  ],
  time: [
    'Echo',
    'Time Machine is on air. Different years, same day. Can you put history back together?',
  ],
  perfect: ['Pepper', "Perfect signal! That's a hundred points. Think you can do it twice?"],
  good: ['Max', "Nicely played. Here's what the numbers actually said."],
  miss: ['Luna', 'A twist in the signal. Take a look at what came through.'],
}
export function instruction(station, mode, key) {
  if (station.broadcast)
    return {
      Tune: 'Which word did you hear?',
      Match: 'Restore three missing words',
      Timeline: 'First heard → last heard',
    }[mode]
  const name = metric(station, key)
  return mode === 'Locate'
    ? 'Drop a pin near the epicenter'
    : mode === 'Match'
      ? 'Match each ' +
        name +
        ' to its ' +
        { songs: 'song', launch: 'product', hn: 'story', time: 'event', earth: 'location' }[
          station.id
        ]
      : mode === 'Allocate'
        ? 'Split 100 credits · back the ' + (key === 'position' ? 'highest placed' : 'most ' + name)
        : mode === 'Timeline'
          ? 'Oldest first · newest last'
          : mode === 'Rank'
            ? key === 'position'
              ? 'Top of the list first'
              : key === 'year'
                ? 'Most recent first'
                : 'Most ' + name + ' first'
            : 'Predict the ' + name
}
export function bounds(key) {
  return {
    points: [0, 2000, 10],
    comments: [0, 1500, 5],
    position: [1, 50, 1],
    year: [1000, 2030, 1],
    magnitude: [4, 10, 0.1],
    depth: [0, 800, 1],
  }[key]
}
