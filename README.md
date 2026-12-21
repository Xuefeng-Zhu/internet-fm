# Internet FM

[Turn on the radio](https://internet-fm.vercel.app/) · [Play the AI pendulum](https://internet-fm.vercel.app/?tape=pendulum) · [Play Deep Blue](https://internet-fm.vercel.app/?tape=sea)

One minute the dial is a radio tuner. The next it takes you 4,000 metres into the abyss. Internet FM is a playable web receiver built for the [OpenUI Wildcard track](https://www.burnthechat.com/). You can listen, interrupt a host, ask for evidence and send a friend the same listening challenge. No account or listener API key is required.

## [Play Moon Rescue](https://internet-fm.vercel.app/?adventure=moon)

Press Play, turn Tuning to **95.4** and watch the highlighted OpenUI condition unlock Power. Select **Morse**, switch from Eco to Boost and press **Link**. The same signal now costs 92% of the battery. The next instrument arrives before its voice. Try its controls while Luna records a reply to your decision. In a Keys episode, tap out SOS, plus coordinates if you have enough charge. Finish or choose a route and keep going.

[Start an adventure](https://internet-fm.vercel.app/?adventure=new) with your own fictional premise. Every custom opening and continuation uses the studio. Moon Rescue starts with a saved Gemini program and Monid recording. At the daily limit, the exact 95.4 / Morse / Boost result can also play a separately labeled saved reply from an earlier run. The original adventure remains in [My tapes](https://internet-fm.vercel.app/?adventure=tapes) for live continuation. These saves only work in this browser.

**What OpenUI does.** Gemini writes five OpenUI Lang assignments. The receiver supplies a root and two initial state fields. The OpenUI renderer binds the physical dial and secondary control, evaluates their shared score, cost, unlock and submission expressions, and sends the selected actions back to the receiver. React supplies reusable instruments and retains the unlock. The validator checks a restricted grammar and evaluates all ten input pairs with the OpenUI runtime. Changing the program can change the unlock, meter, goal, routes and which actions win. See `src/mission.js`, `src/MissionPanel.jsx` and `test/mission.test.js`.

**What gets generated.** Selecting a route requests the next instrument while the current controls stay live. Confirming fixes the result. The server chooses a reachable target for the remaining charge and asks Gemini for a response, then streams the validated chapter and the complete Monid MP3 as separate events. A missing voice leaves the transcript playable. An episode starting at 15% or less earns a 25-point rescue cell if you finish with power left. Reaching zero ends the run. There is no episode count limit.

**Costs and recovery.** One custom opening uses one broadcast. Preparing a continuation uses a screen edit and holds a broadcast slot for ten minutes. Confirming consumes that slot or requests a fresh slot after expiry. The shared limits below still apply. Retrying an interrupted stage uses the same request ID. The hosted studio privately caches results for recovery for one day. Never include personal information. Topics, recent decisions and the previous chapter inform generation. A saved game stores the latest program, controls, result and up to four recent decisions in the browser. Clearing site data deletes saves. Resume from My tapes after the next UTC reset.

## Watch OpenUI change the radio

Open the [pendulum](https://internet-fm.vercel.app/?tape=pendulum) and press Play. This saved Monid broadcast includes the original Gemini-generated OpenUI Lang program. Turn Tuning to 1 m. The source highlights the input, output and note driving the screen. Check the answer.

Press **HOLD → Change screen** and type “Keep these lengths. Plot the period on the Moon as bars in seconds.” Gemini receives the current program, narration and request. Try the new challenge with the same physical dial. Ask again or undo a change. Revisions are personal to the browser. Sharing a tape shares its original screen.

Try a new subject in **New station** to see the validated program and play with its controls while the voice and cover finish. **OpenUI** toggles the source alongside the radio on desktop. On narrow screens the panels stack. The numbers and goals are AI-generated educational examples and may be inaccurate.

## Take it for a spin

1. Press **2**, play **Deep Blue** and click **Sonar**. Drag Tuning up or right, scroll or press the arrow keys. Watch the depth, light and species change. The instruments are simulations.
2. Press **HOLD** or H. Check **Evidence** or ask Atlas a question. Enter text or hold the microphone button in browsers with dictation support. A new answer includes an English recording, source, instrument and quiz. Resume the original track where you left it.
3. Drag the scale to **90.9**. Release when you find the unknown signal. **Stations → Hidden signals** lists clues. One frequency opens at local midnight and another after you collect the five presets. Discovered recordings and direct tape links can be replayed later.
4. Solve a listening challenge with the same knob and press it to lock in. The first tape opens **100.0 FM**. **Share tape** makes an illustrated cassette and a QR code. Friends can play the original audio and challenge without starting a new generation.
5. Open **Live** for World Now, Hacker FM, Reddit After Dark, Somewhere on Earth, Launch Radar (Product Hunt) and Weird Internet. The first request for a channel in each UTC hour starts a new web search and recording. Listeners share that edition. No background purchases run. Sources may be unavailable or out of date. Check Story and Signal info for the source, search window and timestamp.

**New station** accepts a public topic, English Wikipedia title or short text. Choose a host or let the scene select one. Try volcanoes, Mars or ancient history. Space plays or pauses, keys 1–5 jump to presets, and Volume toggles mute on click.

## How it works

Gemini writes OpenUI Lang directly. It composes a Slider, Selector or Timeline with one or two visualizations (Gauge, Chart, Bars, Canvas or Map), optional notes and a Target. It supplies the arrays, units, labels and challenge. The same index connects the physical dial, highlighted program values, rendered instrument and answer. See `server/panel.js`, `src/panel.js` and `src/Lab.jsx`.

The server validates the complete program against the component library and checks binding lengths, ranges and the goal index. It sends the accepted text in a progress event. The browser checks it again before the official `@openuidev/react-lang` Renderer renders the registered React components. No generated JavaScript runs. If two proposed programs fail validation, a new show retains the standard receiver and a failed edit leaves the previous screen intact.

The receiver itself uses `src/program.js` to build OpenUI Lang for tuning, playback, HOLD, story, nine standard instruments, games and results. The source viewer distinguishes RECEIVER from AI PROGRAM.

Monid routes search to Tavily, composition to Gemini through LiteScrape, speech to MiniMax speech-2.8-turbo and cover illustration to MiniMax image-01. The browser draws pixel scenery and synthesizes ambience and static. All spoken audio comes from Monid. Browser dictation is optional input. Wikipedia and pasted text use local question generation and Monid narration. If the composition cannot be validated, a station can use a short attributed search excerpt with a locally built listening game. Follow-ups require a valid answer. The studio streams progress and provider costs as newline-delimited JSON. Saved station metadata omits private provider IDs. See `src/voices.json`, `src/aurora.json`, `src/extras.json` and `src/pendulum.json` for the included broadcasts and illustrations.

## Hosting, privacy and cost

Set MONID_API_KEY as a sensitive Vercel production variable and connect a private Vercel Blob store with BLOB_READ_WRITE_TOKEN. Deploy from main. Keep all credentials server-side. The host pays. Before making purchases the API checks quotes and reserves an attempt in a shared daily ledger. The quota is 30 attempts per UTC day, with up to four broadcast requests per IP including questions and new live editions, plus up to two screen-only edits per IP within the same site cap. Failed attempts count. These are request limits. Actual spend depends on usage. At the checked prices, search is $0.008, writing $0.00015, narration $0.000060 per billed character and cover art $0.0035. Screen generation or revision adds up to $0.00030 for two attempts. A 450-character shared show with a screen is estimated at $0.03895 plus infrastructure. Playback is free.

Use only public material. Text and questions go to providers. Station metadata and MP3s are saved in the listener's browser. Clearing site data removes them. The ledger stores salted hashes and timestamps. Live editions and stations with sharing enabled additionally save the recording, story, source, challenge and artwork on the server for 14 days. Anyone with the link can play and keep a copy. Pasted text defaults to private. Follow-up answers are never published. If illustration fails, a built-in sleeve is used. If archiving fails, the recording still plays locally.

## Run and test

Use Node 24 and npm. The included stations need no credentials. For generation, set MONID_API_KEY in a private .env.local or point IFM_MONID_ENV at an existing environment file. The loopback development server stores test archives in .cache/vault. Do not expose it publicly.

```sh
npm ci
npm test
npm run build
npm start
# In a separate terminal with Chrome installed
npm run smoke
npm run wildcard
node test/panel.js
node test/adventure.js
```

Open [the local receiver](http://127.0.0.1:4217). For development use `npm run dev`. The browser checks block all API purchases. The smoke and wildcard tests accept RADIO_URL with a trailing slash. The separate `node test/live.js --paid` test creates a real shared station. Add `--live` for an hourly edition and replay, or `--ask` for a spoken follow-up. These tests and the explicit recording scripts can spend credits.
