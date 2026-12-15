# Office journal in the browser

For the standalone recorder and its separate Markdown archive, see [Spool for the Mac menu bar](native/README.md).

Imagine a review interrupted by a phone call. You return to the design window and wonder whether the team approved Thursday or merely discussed it. Search the journal for a project name. Look for a spoken correction, a change to the schedule and a nearby control event. A click alone cannot establish a commitment.

## Start a session

Use one recorder tab in Chrome on an awake Mac. Reload after updating Spool. Re-run Set Up Spool.command to compile the new helper with Swift 6. Record only approved material with everyone's agreement. Choose Listening first. Astra sends batches through your Codex sign-in and stops at your chosen request cap. Whisper processes locally. A reload resets Listening to Astra.

Press **Start office mode**. The microphone is always included. These options reset each session.

| Source | Default | Evidence | Gaps |
| --- | --- | --- | --- |
| Read screen text | On | Changed lines from a chosen surface, via local Apple Vision every ~20 seconds | Small text, fast changes and mixed scripts can be missed. Visible typing and confidential information can be included. No video archive. |
| Include shared audio | Off | One mix of microphone and the sound Chrome supplies from the chosen surface | Choose a tab and enable audio sharing in the picker. Availability depends on the surface. If no sound track is supplied, startup fails. Headphones reduce echo. Sources cannot be separated reliably after mixing. |
| Mac app activity | Off | Foreground transitions, accessible control paths, mouse-down targets and bursts of edits in selected running apps | All windows of selected apps qualify, including private browsing. No clipboard, key presses, field values or window titles are requested by the helper. Labels may reveal private information. |

Mac app activity requires Accessibility permission. Use **Request Mac access** if prompted, then review the requesting process in System Settings → Privacy & Security → Accessibility. The process can differ between Terminal and a background service. The OS grant is broader than the selection in Spool. Only approve a host you trust. Turn Mac app activity off and back on to recheck. Select apps each session. The app selection only limits Accessibility, independently of the surface shared with Chrome. Disable screen reading to exclude visible text. Selecting shared audio still requires Chrome screen sharing.

Work in another window while leaving the tab open. Stop from the deck, Chrome's sharing indicator, or the Spool menu bar item when the Mac helper is active. Stop ends collection and processes the partial recording. Verify Standby before switching to sensitive work. The browser can throttle timers, suspend capture or lose the last partial clip on a crash. A frozen tab may delay responding to the helper's exit. This prototype does not launch at login or record with Chrome closed.

## Read and review

**Office journal** opens a snapshot. Reopen it to refresh during capture. A search filters locally. Open a session to see events newest first. Select a note to jump to the editable source and any remaining replay. Markdown exports the full selected session in time order, even if the view was filtered. Exports contain private text. Store them accordingly.

**Ask Astra** prepares a local evidence preview for a written question. Matching uses normalized words, time strings and nearby events in the same session. Inspect Evidence before sending. Up to 24 excerpts of 900 characters each can go to Codex after confirmation. Numbered references correspond to this preview. The main question bar still searches field notes separately.

**Last 7 days** groups sessions by local start date and shows note counts and a recent title. Optional Astra synthesis samples up to 56 note excerpts and activity summaries across this rolling period. No background Codex review runs. You can save the recap as a field note. It can outlive its sources. A small sample can omit an important correction.

## Protocol v1

| Record | Identifier | Storage |
| --- | --- | --- |
| Session | Start in Unix milliseconds in this browser | IndexedDB spool-office / sessions, with end time, sources and optional pin or summary |
| Accessibility event | Session, Unix milliseconds and UUID | IndexedDB events, indexed by this composite key |
| Note | Local numeric ID | Existing browser notebook, joined by officeId, visual or block.session |
| Tape | Random UUID | Private Mac tape folder, referenced by the note |

The Node server checks loopback host, origin and JSON content type. POST /activity lists apps on request, verifies selected running bundle IDs and streams newline-delimited JSON from a Swift subprocess. Closing the stream terminates that helper. The server keeps no activity database. The browser adds session and event IDs. A missing end time may indicate interruption. Times use the Mac clock. Use one browser tab for capture and editing to avoid concurrent notebook writes.

A fictional event as it crosses the local stream follows.

    {"kind":"click","time":1797272285783,"app":"Studio","detail":"Window › Toolbar › Button Export"}

Kinds are switch, away, focus, click and edit. A switch is observed by sampling every 450 ms. A path lists up to six Accessibility roles with selected short control labels. Secure fields are skipped when identified. Edit events report supported value-change notifications at most once every three seconds. An app may omit roles, notifications or label text. The helper does not take a complete UI tree snapshot. Screen evidence and audio notes cover time ranges and may be grouped. Treat time proximity as a clue.

The journal joins current note text at read time. Markdown headings use UTC ISO timestamps, event kind and stable source ID. Bodies are indented as literal text. The export includes neither audio nor playback keys. Example excerpt follows.

    ## 2026-12-14T18:18:05.783Z · click · 08b6d5bf-779a-4c2b-815c-92bcb19e1db3

        Studio
        Window › Toolbar › Button Export

## Retention

Temporary tapes expire after 12 hours unless saved. Unpinned session activity is replaced with counts per app and event type seven days after session start. Cleanup runs at page startup, hourly while open and on journal access. Pin detail in advance for a session worth preserving. Unpinning an older session permits immediate compaction. Removed labels and timestamps cannot be recovered from counts.

Field notes, including OCR and speech, persist until separately removed. Remove activity erases the journal session and its events while leaving notes and tapes. Browser storage and exported text are unencrypted. Storage is finite. Incognito data can vanish when the window closes, leaving tapes without a visible playback reference. Clearing storage does not retract prior cloud requests or exports.

## Verification and next steps

Run npm run test:office after npm ci. The test uses a fresh Chrome profile with synthetic inputs, intercepted requests, a backdated pin and an expired session. The native helper and actual cloud model need separate testing. For a workday pilot, compare a small consented task list with recorded evidence and check gaps after sleep, storage usage, wrong labels and mistaken inferences. A native signed host, separate audio tracks, protected long-term note storage and per-project retention are future work.
