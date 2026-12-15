# Contributing to Spool

Open the [offline demo](README.md#play-the-demo) first. Wind the tape with your pointer. Try it again with just the keyboard. If a control surprises you, describe what you expected and what happened in an [issue](https://github.com/darkwebber/Spool/issues).

## Work on the interface

There is no frontend build step. Edit the files and reload `index.html` for the demo. Run `node server.mjs` from the project root for the full app after [Mac setup](Office%20Mac.md). Use an isolated browser profile and a temporary tape folder for experiments.

```sh
SPOOL_PORT=4890 SPOOL_TAPE_DIR="$(mktemp -d)" node server.mjs
```

| Area | Start here |
| --- | --- |
| Layout, labels, tape deck | `index.html`, `web/recorder.css`, `web/desk.css` |
| Screen sampling, recording, search, notes | `web/app.js` |
| Tape transport, audio synthesis and menus | `web/player.js` |
| Paper, edge marks, sound effects and motion | `web/interactions.js` |
| Demo fixtures and startup | `web/demo.js`, `web/boot.js` |
| Loopback server, Codex audio bridge, tape expiry | `server.mjs`, `clip.mjs`, `archive.mjs` |
| Local transcription, audio events and OCR | `local.mjs`, `sound.swift`, `vision.swift` |

## Design for the hand and ear

- **Paper and metal.** Keep the grain on the desk and the grooves at the margins. The controls and reading surfaces need clear contrast. The registration marks echo a tape scale. The lines behind the deck follow the path of unwinding tape.
- **Type.** System sans lets the operating system select glyphs for mixed scripts. Use fixed-width numerals for elapsed time and counters so neighboring controls stay still.
- **Motion.** The waveform, tape packs and reels show playback position. A moving underline tracks the active filter. Preserve reduced-motion support and keep every pointer gesture available through a button or keyboard control.
- **Sound.** Machine clicks are off by default. The browser synthesizes short damped impulses on selected controls and suppresses them during capture. Keep cues optional. The tune and logo are original project assets.
- **Small screens.** Check a 320-pixel window, a phone-sized touch viewport, a tablet and a wide desktop. Keep a stop control within reach during recording.

## Verify a change

With Node 22+, run `npm test` for signal processing and expiry tests. For browser tests install the development dependencies with `npm ci`. They use Chrome in a fresh profile.

```sh
npm test
npm run test:ui
npm run showcase
```

The last command needs FFmpeg. It reproduces the README screenshots and animation solely from the offline demo. Only regenerate them if the visual change warrants it. Run `npm run format` on source changes. The Mac source bundle is built with `sh package.sh`.

Before a pull request, describe the user-visible effect, the tests you ran and any remaining gaps. Include desktop and narrow screenshots for visual changes. For capture changes, exercise cancellation, a disconnected device, the final partial clip, save, discard and expiry. Use synthetic media. Never attach private recordings, screenshots, authentication files, browser storage or personal logs.

## Good first experiments

- Improve keyboard feedback when the playback head lands at the start of a tape.
- Add a search fixture that changes script mid-sentence and contains a corrected date.
- Test whether a sound is counted twice across adjacent analysis windows.

For a new model provider, open a design issue first. Describe which data leaves the Mac, how authentication works, what the provider accepts as audio, how errors are surfaced and how to test without credentials. Preserve explicit consent, local operation and the recording cap.

## Office journal

See [the event protocol](OFFICE.md). The native source is Activity.swift, the local stream is activity.mjs and browser storage, review and export are in web/office.js. Run npm run test:office with Chrome to exercise the journal without collecting real media or sending model requests.
