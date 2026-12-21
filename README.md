# Internet FM

[Turn on the radio](https://internet-fm.vercel.app/) · [Play Deep Blue](https://internet-fm.vercel.app/?tape=sea)

One minute the dial is a radio tuner. The next it takes you 4,000 metres into the abyss. Internet FM is a playable web receiver built for the [OpenUI Wildcard track](https://www.burnthechat.com/). You can listen, interrupt a host, ask for evidence and send a friend the same listening challenge. No account or listener API key is required.

## Take it for a spin

1. Press **2**, play **Deep Blue** and click **Sonar**. Drag Tuning up or right, scroll or press the arrow keys. Watch the depth, light and species change. The instruments are simulations.
2. Press **HOLD** or H. Check **Evidence** or ask Atlas a question. Enter text or hold the microphone button in browsers with dictation support. A new answer includes an English recording, source, instrument and quiz. Resume the original track where you left it.
3. Drag the scale to **90.9**. Release when you find the unknown signal. **Stations → Hidden signals** lists clues. One frequency opens at local midnight and another after you collect the five presets. Discovered recordings and direct tape links can be replayed later.
4. Solve a listening challenge with the same knob and press it to lock in. The first tape opens **100.0 FM**. **Share tape** makes an illustrated cassette and a QR code. Friends can play the original audio and challenge without starting a new generation.
5. Open **Live** for World Now, Hacker FM, Reddit After Dark, Somewhere on Earth, Launch Radar (Product Hunt) and Weird Internet. The first request for a channel in each UTC hour starts a new web search and recording. Listeners share that edition. No background purchases run. Sources may be unavailable or out of date. Check Story and Signal info for the source, search window and timestamp.

**New station** accepts a public topic, English Wikipedia title or short text. Choose a host or let the scene select one. Try volcanoes, Mars or ancient history. Space plays or pauses, keys 1–5 jump to presets, and Volume toggles mute on click.

## How it works

The LCD uses the official `@openuidev/react-lang` Renderer. `src/program.js` compiles typed components for tuning, playback, HOLD, story, instruments, games and results. An AI show can select one of nine instruments and a choice or meter challenge. Invalid component types cannot become executable Lang. The recording end event remaps the dial to the challenge unless you are still exploring. **Signal info** shows the actual programs.

Monid routes search to Tavily, composition to Gemini through LiteScrape, speech to MiniMax speech-2.8-turbo and cover illustration to MiniMax image-01. The browser draws pixel scenery and synthesizes ambience and static. All spoken audio comes from Monid. Browser dictation is optional input. Wikipedia and pasted text use local question generation and Monid narration. If the composition cannot be validated, a station can use a short attributed search excerpt with a locally built listening game. Follow-ups require a valid answer. The studio streams progress and provider costs as newline-delimited JSON. Saved station metadata omits private provider IDs. See `src/voices.json`, `src/aurora.json` and `src/extras.json` for the twelve included broadcasts and illustrations.

## Hosting, privacy and cost

Set MONID_API_KEY as a sensitive Vercel production variable and connect a private Vercel Blob store with BLOB_READ_WRITE_TOKEN. Deploy from main. Keep all credentials server-side. The host pays. Before making purchases the API checks quotes and reserves an attempt in a shared daily ledger. The quota is 30 attempts per UTC day, up to four per IP including questions and new live editions. Failed attempts count. These are request limits. Actual spend depends on usage. At the checked prices, search is $0.008, writing $0.00015, narration $0.000060 per billed character and cover art $0.0035. A 450-character shared show is estimated at $0.03865 plus infrastructure. Playback is free.

Use only public material. Text and questions go to providers. Station metadata and MP3s are saved in the listener's browser. Clearing site data removes them. The ledger stores salted hashes and timestamps. Live editions and stations with sharing enabled additionally save the recording, story, source, challenge and artwork on the server for 14 days. Anyone with the link can play and keep a copy. Pasted text defaults to private. Follow-up answers are never published. If illustration fails, a built-in sleeve is used. If archiving fails, the recording still plays locally.

## Run and test

Use Node 24 and npm. The twelve included stations need no credentials. For generation, set MONID_API_KEY in a private .env.local or point IFM_MONID_ENV at an existing environment file. The loopback development server stores test archives in .cache/vault. Do not expose it publicly.

```sh
npm ci
npm test
npm run build
npm start
# In a separate terminal with Chrome installed
npm run smoke
npm run wildcard
```

Open [the local receiver](http://127.0.0.1:4217). For development use `npm run dev`. The browser checks block all API purchases. Both accept RADIO_URL with a trailing slash. The separate `node test/live.js --paid` test creates a real shared station. Add `--live` for an hourly edition and replay, or `--ask` for a spoken follow-up. These tests and the explicit recording scripts can spend credits.
