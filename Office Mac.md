# Spool for a work Mac

This is a source package for macOS 14 or later, tested on one Apple silicon Mac. It contains no browser data, recordings, account credentials, installed programs or AI model weights. Use an approved transfer method. Ask your IT team whether local capture, installation and any cloud use with work data are permitted. You can use Spool locally without signing into Codex.

## Install once

1. Unzip into a writable local folder. Use an approved Mac with Chrome, Homebrew and Apple's Command Line Tools. If required, have IT provide these prerequisites. The scripts are unsigned. Follow your workplace software policy if they are blocked.
2. Double-click **Set Up Spool.command**. It checks for Node, FFmpeg and whisper.cpp, installs missing programs through Homebrew, downloads a roughly 148 MB multilingual Whisper model from Hugging Face, checks its checksum and compiles three Swift helpers with Swift 6. It needs internet access. Use Node 22 or later.
3. Double-click **Start Live Agent.command** and keep its Terminal window open. Use Chrome at http://127.0.0.1:4873/ in one regular browser profile. To stop the server, stop recording first, wait for processing and press Control-C in Terminal.

## Optional Codex sign-in

Spool checks for the codex executable on PATH and in the standard ChatGPT Mac app bundle. If your IT team allows the standalone CLI, install it from the [official CLI guide](https://developers.openai.com/codex/cli/) or run `npm install -g @openai/codex` with an approved npm configuration. Run `codex login` and choose ChatGPT sign-in with the approved account and workspace. Verify with `codex login status`. Relaunch Spool from the same shell using `./Start\ Live\ Agent.command` if the CLI is on a custom PATH. Do not copy login files. Access to GPT-6.3 Astra and experimental audio tools depends on your organization and CLI version. This app does not sync with other laptops, phone apps or any chat thread.

## Audio routing

The default is Astra native audio. Confirm recording only if sending the mic feed to OpenAI is permitted. Each interval and the final partial interval are sent as a WAV via the signed-in Codex CLI audio tool. No local transcript is substituted. This is asynchronous, with short gaps possible between recordings. Five minutes and six recording requests per session are the defaults. In Listening, choose 30 seconds, two minutes or five minutes and a per-session request limit. The cap stops both sources. Other Codex tasks do not count toward this cap. Each request uses plan allowance, which depends on length and model. For a private recording, switch Listening to Local before starting. Check this after a reload because the default resets to Astra.

## Record

Choose the input in Settings. Office uses the microphone and can sample a selected tab, screen or window for visible text about every 20 seconds. You can include shared sound in the mic recording and select Mac apps for activity logging. See [Office journal](OFFICE.md) before enabling these options. Choose one window, close confidential content, and get permission from people before recording. Approve microphone and screen sharing for Chrome when prompted. Use Stop recording or the browser's stop sharing control. Current audio finishes processing. Thought uses only the microphone. Leave the Mac awake. This browser pilot may miss fast changes, backgrounded tabs, graphics, code, multilingual speech or text. No video archive is created.

## Data handling

The local web server listens only on the Mac. New Office and Thought clips are kept as WebM files under `~/Library/Application Support/Spool/Tapes` with private file permissions. They are not separately encrypted. The note in this browser profile contains the playback reference. Keep the same profile. Clearing browser data can orphan saved files, so discard saved recordings before clearing it. Voice questions are not archived. No historical recordings can be recovered from text-only notes.

Temporary audio becomes unavailable 12 hours after archiving. The server removes expired files on access, at startup and on a 30-second housekeeping interval while running. When the Mac is asleep or the server is offline, physical removal waits until service resumes. Save keeps the audio on this Mac until discarded. Discard removes audio and keeps the text note. Deleting a note also deletes attached recordings. Local deletion cannot recall audio already processed by Codex or copies made by backups.

Press the counter to see tapes. Press Play on a note or tap the reels to play the newest tape. Turn either reel or drag the waveform to scrub, tap the left or right reel for ten seconds back or forward, and eject to return to recording. Demo tape plays a locally synthesized tune without activating the microphone.

Screenshots go to Apple Vision locally via stdin. Temporary audio and transcription files are removed after processing except in a crash. In local mode the optional send-to-Astra shortcut is available for the last clip for up to 90 seconds. Audio replay has its own 12-hour lifetime. Saved text and feedback are unencrypted in browser storage, with no automatic expiry. Delete individual notes and clear feedback separately. Derived answers, corrections, reviews and feedback may retain information from deleted notes. Do not capture secrets. Filtering is incomplete.

The question bar separately defaults to Astra when signed in. Choose Local to search by keyword without sending a question. After confirmation, a question sends up to 80 recent entries, a work summary sends up to 144 entries from the past 24 hours, and manual review in local mode sends a single audio clip. Captured screen text may be included. These actions use ChatGPT plan usage and are subject to workspace settings. The answer is shown in Spool. No remote connection to your personal laptop is required.
