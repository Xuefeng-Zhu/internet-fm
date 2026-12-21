# Internet FM

[Play Internet FM](https://internet-fm.vercel.app/) · No login or API key needed.

A radio that asks you to tune the answer. Turn the dial to hear a story, then use the same dial to match a color, measure a whale song or change the tide. Your first correct answer unlocks a hidden frequency. Collect the broadcasts as tapes.

## Listen on Vercel

Visitors can choose **New station**, enter a public topic and press **Create station** without providing credentials. The host pays for Monid calls. The five presets and the unlockable bonus always work without spending credits.

Configure MONID_API_KEY as a sensitive production variable and connect a private Vercel Blob store to this project. Deploy from main. The hosted API checks the price before requesting each service and reserves a slot in private storage before spending. It accepts up to 30 creation attempts per UTC day, including up to four from each IP. Interrupted attempts count. These are request limits, not a guaranteed dollar ceiling. The daily ledger contains salted hashes and timestamps. It does not store scripts, raw IP addresses or audio.

Generated MP3s return directly to the browser, which keeps recordings in the Cache API and station metadata in local storage. Clearing site data will remove them. Reentering an identical topic in the same browser replays its saved station. If browser storage is unavailable, keep the tab open to listen.

## Listen locally

Use Node 24 and npm. Start from this folder.

```sh
npm ci
npm run build
npm start
```

Open [Internet FM](http://127.0.0.1:4217). Five presets plus a hidden broadcast work offline without an account. Use the orange play button, the number keys, arrow keys, Space and Enter. Drag a knob up or right to increase its value, click Volume to mute and press Tuning to lock in an answer. Story opens the transcript and source. Signal info shows provenance, the cost of narration and the actual OpenUI Lang for this station. The frequencies belong to this web radio.

For development use `npm run dev`. The local server binds to loopback. Keep it private. Only share the source package or a separately secured deployment.

## Make a new station

Set MONID_API_KEY in the server environment or in a private .env.local and restart. An optional IFM_MONID_ENV can point to an existing file that defines that key. The key stays on the server. Never put a key in VITE variables.

- **Monid AI** uses Tavily search, Gemini via LiteScrape to write a source-linked script and select the game, then MiniMax speech-2.8-turbo to narrate it.
- **Wikipedia** retrieves an English article summary. **Paste text** accepts a short English clipping. These modes choose a listening question locally and use Monid for all speech. Only enter public text that can be sent to these services.
- The local button displays the estimate for a full-length script. At the checked rates, a generated station uses $0.008 search, $0.00015 composition and $0.000060 per billed voice character. A 450-character show is estimated at $0.03515. Monid maxCost checks the estimate. Actual character charges may vary. Creating a station requires a click. Playing a recording is free.
- Each local server process accepts up to 13 distinct creation requests. Duplicate requests share a promise. The server keeps created shows in .cache/shows, including a request marker to block automatic retries after interruptions. Check Monid activity before recovering a failed request. The station list and tapes are stored in this browser. Clearing browser storage resets the collection. Removing the server cache breaks locally created recordings.

## What is live

The radio uses the official @openuidev/react-lang Renderer for its LCD. The receiver compiles a bounded set of components for the broadcast, story, question and result. The audio end event switches programs and remaps the physical tuning dial. Source text stays in React context. The model controls the choice of a numeric meter or multiple-choice challenge for new Monid topics. The pixel illustrations and physical controls are original browser graphics.

The five preset scripts are editorial adaptations of saved Monid searches. Their original music beds accompany five different MiniMax voices generated through Monid. Green Sky FM is a saved end-to-end Monid production about green auroras, with its own source, quiz and three itemized charges. Inspect the receipts in src/voices.json and src/aurora.json. Private run identifiers are omitted. The demo records actual interactions with saved audio. It requires no live spending.

## Check the build

```sh
npm test
npm run build
npm start
# In another terminal with Chrome installed
npm run smoke
```

The offline tests cover component selection, price validation, authorization, duplicate requests and byte ranges. The browser test blocks every POST. The separate test/live.js --paid and server/record.js --record scripts can spend credit. They are never part of regular tests. Audio production uses the latter to cache voice files, then scripts/mix.py with NumPy, SoundFile and FFmpeg. The supplied audio is ready for playback.
