<div align="center">

<img src="web/spool.svg" width="64" alt="">

# Spool

**A reel-to-reel notebook for the moment you ask “Where did I leave off?”**

[Try the demo](#play-the-demo) · [Record on macOS](#record-on-macos) · [Privacy](#what-leaves-your-mac) · [Contribute](CONTRIBUTING.md)

</div>

![An orange tape deck beside five fictional field notes, including a playable piano take and a design decision](docs/studio.jpg)

## Play the demo

[Download the source](https://github.com/darkwebber/Spool/archive/refs/heads/main.zip), unzip it and open **index.html** in Chrome. The demo runs offline. You can also use Git on a Mac.

```sh
git clone https://github.com/darkwebber/Spool.git
cd Spool
open index.html
```

<img align="right" src="docs/rewind.gif" alt="The reels and waveform move together, then wind back" width="255">

### Side A · After Hours

Press **Play demo tape**. The browser synthesizes a 16-second electric piano tune from scratch.

- Drag a reel clockwise, then wind it back.
- Tap the left or right reel to skip ten seconds.
- Eject, then type **launch** to find the Telugu and English note about Monday.
- Turn on **Mechanical clicks** in Settings for a little resistance you can hear.

The notes, dates and events in these images are fictional. The demo uses no microphone, account, network service or personal notebook. Reload to reset it.

<br clear="right">

## Record on macOS

The recorder is a prototype for **macOS 14+, Chrome, Node 22+, Homebrew and Apple Command Line Tools**. It has been tested on Apple silicon. The narrow layout supports touch controls. There is no native phone recorder or cross-device sync yet.

From the project folder, review and run the two scripts below. Setup installs missing Homebrew packages, downloads the multilingual Whisper base model and compiles two Swift helpers.

```sh
./Set\ Up\ Spool.command
./Start\ Live\ Agent.command
```

Keep Terminal open. Visit [Spool on this Mac](http://127.0.0.1:4873/) for the recorder or [its isolated demo](http://127.0.0.1:4873/?demo). See the [Mac setup guide](Office%20Mac.md) for sign-in, permissions and storage.

<img align="right" src="docs/pocket.jpg" width="210" alt="Compact playback layout with scrubbing, rewind, play, fast forward and eject">

### Side B · A working day

**Office** pairs microphone audio with text read from a window you choose. For a design review, share just the design window. Stop when the review ends. Ask “Which label did we choose?” and follow the numbered links back to the notes.

**Thought** uses only the microphone. Record a short idea in the language you think in. Try mixing Telugu, Hindi, Tamil, Kannada and English. Review important details, especially names, dates and commitments.

**Field notes** keep sound, screen text and written notes together. Find a tape with the counter, play it back and decide whether to keep it. Discarding audio leaves the text in place.

<br clear="right">

## What leaves your Mac?

**Check Listening before you record.** Each reload defaults to Astra. Only record with permission from everyone involved and use an account approved for the material.

| Choice | Processing |
| --- | --- |
| Astra audio | After confirmation, microphone audio goes to GPT-6.3 Astra through your signed-in Codex CLI. Default batches are five minutes, up to six per session. Stopping sends the last partial batch. Usage counts toward your plan. |
| Local audio | Whisper.cpp transcribes speech, Apple SoundAnalysis labels sound events, and a pitch estimator tracks sustained tones. No automatic audio upload. |
| Screen | Apple Vision reads visible text locally about every 20 seconds. No video archive. Sensitive text can be captured. |
| Local search | Keyword matches from browser notes. Select this separately in the question bar. |
| Astra questions and recaps | After confirmation, send up to 80 recent entries for a question or 144 entries from the last day for a recap. These can include screen text. Voice questions and manual audio review also send audio. |

New tapes expire after **12 hours** unless saved. Audio files live under `~/Library/Application Support/Spool/Tapes`. Notes and feedback live in the current browser profile. Neither store is separately encrypted. Read [data handling](Office%20Mac.md#data-handling) before clearing browser data.

Spool works in batches. Browser sleep can interrupt recording. Audio input through Codex is experimental and depends on CLI version, model access and workspace policy. A failed Astra request stops capture. Spool does not silently switch providers.

## Build with us

Try a small change you can feel. Improve a reel gesture, tune a multilingual search match or help test keyboard navigation. The [contributor guide](CONTRIBUTING.md) covers the code, design decisions, synthetic fixtures and tests.

Astra is the only cloud model integrated today. A future provider interface could support other native-audio models, including Gemini. We want to preserve the distinction between listening to a recording and reading a transcript.

[MIT](LICENSE) · External tools, services and separately downloaded models retain their own terms.
