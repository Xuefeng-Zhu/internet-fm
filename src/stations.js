import voices from './voices.json' with { type: 'json' }
export const presets = [
  {
    freq: 88.1,
    title: 'Tokyo After Dark',
    scene: 'tokyo',
    voice: 'English_CaptivatingStoryteller',
    script:
      "You're listening to Internet F M. The last train is leaving, and Tokyo Tower is still glowing. Look closely. What most of us call red is actually international orange. The white bands help the tower stand out. Now, can you tune in the tower's true color?",
    game: {
      type: 'Palette',
      question: 'Which color lights up our tower?',
      choices: ['Ruby red', 'International orange', 'Sunflower'],
      answer: 1,
    },
    source: 'Tokyo Tower · Towerpedia',
    url: 'https://en.tokyotower.co.jp/plan/towerpedia',
  },
  {
    freq: 93.5,
    title: 'Deep Blue',
    scene: 'sea',
    voice: 'English_Deep-VoicedGentleman',
    script:
      'We’re dropping a microphone into the quiet waters of Glacier Bay. In the distance, a humpback sings. When the sea is still, a song like this can travel about fifty miles. How far away could our singer be? Turn the dial, and let’s find out.',
    game: { type: 'Meter', question: 'How far can the song carry?', unit: 'mi', max: 100, answer: 50 },
    source: 'National Park Service · Humpback whales',
    url: 'https://home.nps.gov/glba/learn/nature/upload/Whale_Fact_Sheet_updated_April2018_508.pdf',
  },
  {
    freq: 98.7,
    title: 'Alpine Express',
    scene: 'alps',
    voice: 'English_Graceful_Lady',
    script:
      "Welcome aboard the slowest express train in the world. From Zermatt to Saint Moritz, the Glacier Express dives into ninety one tunnels, and rolls across two hundred and ninety one bridges. Did you catch those numbers? Let's put the journey back together.",
    game: {
      type: 'Choice',
      question: 'Which route did you just hear?',
      choices: ['91 bridges · 29 tunnels', '291 bridges · 91 tunnels', '91 bridges · 291 tunnels'],
      answer: 1,
    },
    source: 'Glacier Express · First class through the Alps',
    url: 'https://glacierexpress.ch/server/uploads/ap-uploads/61ba0584bf08a3c1bf86eb2f3915fe51.pdf',
  },
  {
    freq: 102.3,
    title: 'Night Market',
    scene: 'market',
    voice: 'English_Upbeat_Woman',
    script:
      'Follow the sound of the griddle through a night market in Taiwan. The vendor slices open a sticky rice sausage, tucks a smaller pork sausage inside, then adds garlic and pickled greens. Your turn at the stall. Which ingredient is holding everything together?',
    game: {
      type: 'Choice',
      question: 'What wraps the pork sausage?',
      choices: ['A steamed bun', 'An omelet', 'Sticky rice sausage'],
      answer: 2,
    },
    source: 'Taiwan night market food guide',
    url: 'https://jia-tw.com/detail/517508.html',
  },
  {
    freq: 106.7,
    title: 'Floating Gate',
    scene: 'gate',
    voice: 'English_expressive_narrator',
    script:
      'Our last transmission comes from Miyajima, in Japan. As the tide rises around Itsukushima Shrine, the water hides the base of its great gate. For a moment, it seems to float. Turn the dial and bring the water all the way up to high tide.',
    game: {
      type: 'Tide',
      question: 'Make the gate float at high tide.',
      unit: '%',
      max: 100,
      answer: 100,
    },
    source: 'Japan National Tourism Organization · Miyajima',
    url: 'https://www.japan.travel/en/sg/story/miyajima-hiroshimas-most-iconic-spot',
  },
].map((p, i) => ({
  ...p,
  id: p.scene,
  recording: voices[p.scene],
  audio: '/audio/' + p.scene + '.mp3',
  origin: 'Saved Monid search · Tavily · Dec 20, 2026',
  slot: i + 1,
}))
