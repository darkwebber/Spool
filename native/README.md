# Spool for the Mac menu bar

Click the three-loop Spool icon in the menu bar and choose **Start office mode**. Close the panel and keep working with the Mac awake. The menu bar shows REC and elapsed time until you stop or reach the timer. Ordinary launch opens the panel without recording. There is no Chrome, web server or Terminal requirement during recording. Launch at login is off.

## Install from source

Use macOS 15 or later with Apple's Swift 6 tools, Homebrew and Node 22+. Review the setup script before running it. It installs tools and downloads the multilingual base model.

```sh
./Set\ Up\ Spool.command
./native/build.sh
mkdir -p ~/Applications
ditto .local/Spool.app ~/Applications/Spool.app
open ~/Applications/Spool.app
```

Quit the existing app before replacing it. This is an ad hoc signed local build. macOS may require permission again after a rebuild. Use System Settings → Privacy & Security → Microphone and Screen & System Audio Recording. Review the requested access with your workplace before enabling it. On a managed machine install only with authorization. The binary is not notarized. The app bundles the local model and sound helper. Note generation still uses Node and FFmpeg on the Mac. Local notes also need whisper-cli. Astra needs your signed-in Codex CLI.

If Spool reports denied screen access while the switch is on after a rebuild, quit Spool. In **Screen & System Audio Recording**, select only the old Spool entry, remove it and add the installed copy with **+**. Press ⇧⌘G in the picker to enter `~/Applications/Spool.app`. Authenticate if asked, relaunch Spool and repeat the input check.

## Try it

1. Open **••• → Test both inputs** and select **Test for 8 seconds**. Play a short sound on the Mac and speak. Both inputs are tested locally with display reading off. Spool decodes both files and deletes the temporary test directory on completion. The last check report contains durations and peaks or errors. A silent track can have a valid duration. A speaker can leak into the microphone acoustically. Use headphones for cleaner separation.
2. Choose the microphone in macOS Sound settings before starting. Enable Microphone, System or both. System includes other Mac playback across apps, with some protected sources unavailable. Only record work and people you have permission to record.
3. Choose **Local** for on-device notes, **Audio only** for independent recordings or **Astra** to send each selected audio track separately to OpenAI through Codex. Astra asks for confirmation per session. The default one-hour timer with two sources permits up to 24 requests. Silence can consume requests. The last partial segment on stop is included within the cap.
4. Optionally enable **Screen text** to save visible text locally using Vision. This can include sensitive content from other apps. ScreenCaptureKit needs screen recording access for system audio even when text reading is off. Spool saves no screenshots or video. OCR samples changed available frames about every 20 seconds.
5. Start, then stop from the menu bar. Wait for pending notes. Open **Sessions** and choose a recording by date. Play either track, rewind ten seconds or drag the playhead. **Finder** opens the archive. **Open journal** opens that session’s Markdown file. Unavailable tools leave audio playable.

## Check a change of context

Try two fictional documents, “Orchid design review” and “Cobalt release plan”. Enable **Screen text**, select **Local**, and leave each document visible on the main display for at least 25 seconds while playing a short spoken description. Close the recorder panel during the test. In **Sessions**, check for both headings under separate **Display · OCR** timestamps and for the spoken details under the relevant audio file. A first OCR result can take longer while Vision starts up. Text from overlapping windows may appear together. Audio notes use the start time of their part, so several topics can share a timestamp.

Repeat with **Microphone** off to isolate Mac playback. The session should contain only System audio. For a repeatable test of channel separation without speaker bleed, run the synthetic test below.

## Storage and limits

Each session lives in its own folder inside ~/Library/Application Support/Spool/Office. Files are unencrypted. Each audio source writes its own AAC files in roughly five-minute parts. Part numbers start at zero on disk. Clock times in Journal.md are UTC. Capture devices can start at slightly different times. No sample-accurate synchronization or echo removal is attempted. Choose **Keep audio** for the entire session before expiry. Unkept audio is removed 12 hours after file modification, checked at startup and every minute the app runs. Journals persist. To remove a session, finish processing and move its folder to the Trash.

The native archive is separate from the web notebook. Browser activity logging, integrated search and weekly recaps remain in the web version. The native app has no Accessibility requirement. Sleep, an input device change, a crash or a full disk can interrupt recording. Verify meters after connecting another mic. Test a short session before relying on a long recording.

## Synthetic test

```sh
swiftc -target "$(uname -m)-apple-macos15.0" -parse-as-library native/Audio.swift native/Verify.swift -o .local/native-test
.local/native-test
```

The test supplies a 440 Hz mono input and an 880 Hz stereo input. It checks source isolation and decoding on both sides of a simulated five-minute boundary without using devices. It does not simulate a full workday.
