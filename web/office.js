// Local, per-browser event index. Join notes at read time so edits and deletes
// don't leave a second copy of a transcript or a screen inside the journal.
const week = 7 * 86400000
let journalDB, activeOffice, mix, microphone, activityFeed
const dbReady = demoMode
  ? null
  : new Promise((resolve) => {
      const open = indexedDB.open('spool-office', 1)
      open.onupgradeneeded = () => {
        open.result.createObjectStore('sessions', { keyPath: 'id' })
        open.result.createObjectStore('events', { keyPath: ['sid', 'time', 'id'] })
      }
      open.onsuccess = () => {
        journalDB = open.result
        resolve(true)
      }
      open.onerror = open.onblocked = () => resolve(false)
    })
const rangeFor = (id) => IDBKeyRange.bound([id], [id, []])
function transaction(write, fn) {
  return new Promise((resolve, reject) => {
    const tx = journalDB.transaction(['sessions', 'events'], write ? 'readwrite' : 'readonly')
    tx.onabort = () => reject(Error('Office journal storage failed. Check browser storage.'))
    const value = fn(tx.objectStore('sessions'), tx.objectStore('events'))
    tx.oncomplete = () => resolve(value?.result)
  })
}
const sessions = () => transaction(false, (s) => s.getAll())
const eventsFor = (id) => transaction(false, (_, events) => events.getAll(rangeFor(id)))
function compact(events) {
  const counts = new Map()
  for (const e of events) {
    if (e.kind === 'away') continue
    const key = e.app + ' · ' + e.kind
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return (
    [...counts].map(([label, count]) => label + ' × ' + count).join('  /  ') || 'No app activity'
  )
}
async function rollup() {
  if (!(await dbReady)) return
  for (const s of await sessions()) {
    if (s.pinned || s.summary || s.id > Date.now() - week) continue
    await transaction(true, (store, events) => {
      const current = store.get(s.id)
      current.onsuccess = () => {
        const row = current.result
        if (!row || row.pinned || row.summary) return
        const r = events.getAll(rangeFor(row.id))
        r.onsuccess = () => {
          store.put({ ...row, summary: compact(r.result) })
          events.delete(rangeFor(row.id))
        }
      }
    })
  }
}
function logFailure(e) {
  if (activeOffice) stop()
  notice(e.message || 'Could not write to Office journal.')
}
function appendActivity(s, event) {
  if (s !== activeOffice) return
  $('journalLabel').textContent = ++s.count + ' events'
  transaction(true, (_, events) => {
    events.add({ ...event, id: crypto.randomUUID(), sid: s.id })
  }).catch(logFailure)
}
function endJournal() {
  const s = activeOffice
  activeOffice = null
  activityFeed?.abort()
  activityFeed = null
  mix?.close()
  mix = null
  microphone?.getTracks().forEach((t) => t.stop())
  microphone = null
  if (!s) return
  document.title = s.title
  $('journalLabel').textContent = 'Sessions'
  transaction(true, (store) => {
    const req = store.get(s.id)
    req.onsuccess = () => {
      if (req.result) store.put({ ...req.result, end: Date.now() })
    }
  }).catch(logFailure)
}
async function activityRequest(body, signal) {
  const r = await fetch('/activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!r.ok) throw Error((await r.json()).error || 'Mac activity is unavailable.')
  return r
}
$('activity').onchange = async () => {
  const box = $('appList')
  box.hidden = !$('activity').checked
  $('begin').disabled = !box.hidden
  if (box.hidden) {
    box.replaceChildren()
    return
  }
  box.replaceChildren(el('p', 'Checking Mac access…'))
  try {
    const { trusted, apps } = await (await activityRequest({})).json()
    if (!trusted)
      throw Error(
        'Accessibility unavailable. Check System Settings → Privacy & Security → Accessibility for the app running Spool. Toggle again to recheck.',
      )
    box.replaceChildren(
      el(
        'p',
        'Choose apps for all their windows, including private tabs. Record app switches, control paths, clicks and edit activity. No field values. Screen reading is separate.',
      ),
    )
    for (const [id, name] of new Map(apps.map((a) => [a.id, a.name]))) {
      const l = el('label', name),
        c = document.createElement('input')
      l.className = 'switch'
      c.type = 'checkbox'
      c.value = id
      l.append(c)
      box.append(l)
    }
  } catch (e) {
    box.replaceChildren(el('p', e.message))
    if (e.message.includes('Accessibility unavailable'))
      box.append(
        btn('Request Mac access', async () => {
          try {
            await activityRequest({ prompt: true })
            box.append(el('p', 'After approval, turn Mac app activity off and back on.'))
          } catch {
            box.append(el('p', 'Could not request permission.'))
          }
        }),
      )
  }
}
$('appList').onchange = () => {
  $('begin').disabled = !chosenApps().length
}
const chosenApps = () =>
  $('activity').checked
    ? [...$('appList').querySelectorAll('input:checked')].map((c) => c.value)
    : []
$('shared').onchange = () => {
  $('mixInfo').hidden = !$('shared').checked
  explainOffice()
}
$('ocr').onchange = () => explainOffice()
const withScreen = () => $('ocr').checked || $('shared').checked
function explainOffice() {
  $('begin').textContent = office && withScreen() ? 'Choose window' : 'Start recording'
  $('explain').textContent =
    (office && $('ocr').checked
      ? 'Local screen text every 20 seconds, including any visible typing. '
      : '') +
    (native()
      ? 'Send ' +
        (office && $('shared').checked ? 'mic and shared' : 'mic') +
        ' audio to Astra via Codex every ' +
        duration() +
        ' seconds and on stop. Up to ' +
        $('limit').value +
        ' requests on your plan.'
      : 'Whisper and Apple analyze audio locally. No automatic audio uploads.')
}
function officeOptions() {
  $('sources').hidden = !office
  $('shared').checked = $('activity').checked = false
  $('ocr').checked = true
  $('begin').disabled = false
  $('appList').replaceChildren()
  $('appList').hidden = $('mixInfo').hidden = true
  explainOffice()
}
async function readActivity(s, apps, signal) {
  const r = await activityRequest({ apps }, signal)
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader()
  let partial = ''
  while (!signal.aborted) {
    const { value, done } = await reader.read()
    if (done) throw Error('Mac activity ended. Office recording stopped.')
    const lines = (partial + value).split('\n')
    partial = lines.pop()
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.ready) $('journalLabel').textContent = 'Mac linked'
      else appendActivity(s, event)
    }
  }
}
async function beginJournal(id) {
  if (!(await dbReady)) throw Error('Office journal needs browser storage.')
  const apps = chosenApps()
  const sources = ['Mic', native() ? 'Astra' : 'Whisper']
  if ($('ocr').checked) sources.push('Screen')
  if ($('shared').checked) sources.push('Shared sound')
  if (apps.length) sources.push('Mac activity')
  if (session !== id || mode !== 'listen') throw Error('Session ended.')
  const s = (activeOffice = { id, count: 0, title: document.title, sources })
  document.title = '● Office recording · Spool'
  $('journalLabel').textContent = 'Recording'
  await transaction(true, (store) => {
    store.add({ id, sources })
  })
  if (activeOffice !== s) throw Error('Session ended.')
  if (apps.length) {
    activityFeed = new AbortController()
    readActivity(s, apps, activityFeed.signal).catch((e) => {
      if (activeOffice === s) logFailure(e)
    })
  }
}
async function mixShared() {
  const audio = screenStream?.getAudioTracks()[0]
  if (!audio || audio.readyState !== 'live')
    throw Error(
      'No shared audio. Select a tab with audio sharing enabled, or turn off Include shared audio.',
    )
  microphone = stream
  mix = new AudioContext()
  const dest = mix.createMediaStreamDestination()
  for (const source of [microphone, new MediaStream([audio])]) {
    const gain = mix.createGain()
    gain.gain.value = 0.7
    mix.createMediaStreamSource(source).connect(gain).connect(dest)
  }
  stream = dest.stream
  audio.onended = () => {
    stop()
    notice('Shared sound ended. Recording stopped.')
  }
  await mix.resume()
}
function linkedNotes(id) {
  return data.notes.filter((n) => n.officeId === id || n.visual === id || n.block?.session === id)
}
function timeline(s, events) {
  const rows = [
    ...(s.summary
      ? [{ time: s.id, kind: 'summary', app: 'Activity', id: 'summary-' + s.id, detail: s.summary }]
      : []),
    ...events,
    ...linkedNotes(s.id).map((n) => ({
      time: n.time,
      kind: 'note',
      app: n.source,
      detail: n.text,
      note: n.id,
      id: 'n' + n.id,
    })),
  ]
  return rows.sort((a, b) => a.time - b.time)
}
function exportJournal(s, rows) {
  const lines = [
    '# Spool Office · ' + new Date(s.id).toISOString(),
    '',
    'Session ' + s.id + ' · v1',
    s.sources.join(' / '),
    'End ' + (s.end ? new Date(s.end).toISOString() : 'open or interrupted'),
    '',
  ]
  for (const row of rows) {
    lines.push(
      '## ' + new Date(row.time).toISOString() + ' · ' + row.kind + ' · ' + row.id,
      '',
      ...(row.app + '\n' + row.detail).split('\n').map((t) => '    ' + t),
      '',
    )
  }
  const a = el('a', '')
  a.href = URL.createObjectURL(
    new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }),
  )
  a.download = 'Spool-' + s.id + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
function showNote(id) {
  $('logbook').close()
  openNotes.add(id)
  $('filters').firstElementChild.click()
  $('n' + id)?.scrollIntoView({ block: 'center' })
}
let journalPass = 0
async function showJournal() {
  const pass = ++journalPass
  const q = normalize($('findEvent').value.trim())
  const panel = $('moments')
  if (!(await dbReady)) {
    panel.textContent = 'Browser storage is unavailable.'
    return
  }
  await rollup()
  const list = (await sessions()).reverse()
  $('weekView').disabled = !list.some((s) => s.id >= Date.now() - week)
  $('journalAsk').disabled = !online || !q || !list.length || journalBusy
  const fragment = document.createDocumentFragment()
  for (const s of list) {
    if (pass !== journalPass) return
    const rows = timeline(s, await eventsFor(s.id))
    const matches = rows.filter((r) => normalize([r.app, r.kind, r.detail].join(' ')).includes(q))
    if (q && !matches.length) continue
    const box = document.createElement('details')
    const status = s.end
      ? Math.ceil((s.end - s.id) / 60000) + ' min'
      : activeOffice?.id === s.id
        ? 'Live'
        : 'Interrupted'
    box.append(
      el(
        'summary',
        new Date(s.id).toLocaleString() + ' · ' + status + (s.pinned ? ' · Pinned' : ''),
      ),
      el('p', s.sources.join(' / ')),
      el('p', s.summary || compact(rows.filter((e) => !e.note))),
    )
    const bar = el('nav', '')
    bar.append(btn('Markdown', () => exportJournal(s, rows)))
    if (s.end || activeOffice?.id !== s.id) {
      if (!s.summary)
        bar.append(
          btn(s.pinned ? 'Unpin' : 'Pin detail', async () => {
            await transaction(true, (store) => {
              const req = store.get(s.id)
              req.onsuccess = () => {
                if (req.result) store.put({ ...req.result, pinned: !s.pinned })
              }
            })
            showJournal()
          }),
        )
      bar.append(
        btn('Remove activity', async () => {
          if (
            !(await decision(
              'Remove this session from the journal and delete its activity. Field notes, audio and exports remain.',
              'Remove',
              'Remove activity?',
            ))
          )
            return
          await transaction(true, (store, events) => {
            store.delete(s.id)
            events.delete(rangeFor(s.id))
          })
          $('journalAnswer').replaceChildren()
          $('journalAnswer').hidden = true
          showJournal()
        }),
      )
    }
    box.append(bar)
    const drawRows = () => {
      box.querySelectorAll('.event,.moreRows').forEach((x) => x.remove())
      let i = matches.length
      function older() {
        for (let limit = Math.max(i - 60, 0); i > limit;) {
          const r = matches[--i],
            row = r.note ? btn('', () => showNote(r.note)) : el('div', '')
          row.className = 'event'
          row.append(
            el('small', clock(r.time) + ' · ' + r.kind + ' · ' + r.app),
            r.detail.slice(0, 240),
          )
          box.append(row)
        }
        if (i) {
          const more = btn('Earlier events', () => {
            more.remove()
            older()
          })
          more.className = 'moreRows'
          box.append(more)
        }
      }
      older()
    }
    box.ontoggle = () => {
      if (box.open) drawRows()
    }
    box.open = !fragment.childElementCount
    fragment.append(box)
  }
  if (pass === journalPass)
    panel.replaceChildren(
      fragment.childElementCount
        ? fragment
        : el(
            'p',
            q
              ? 'No matching activity.'
              : 'Start Office mode to link screen notes, sound and app activity here.',
          ),
    )
}
if (!demoMode) {
  $('journal').hidden = false
  $('journal').onclick = () => {
    $('logbook').showModal()
    showJournal().catch(logFailure)
  }
  $('findEvent').oninput = () => {
    $('journalAnswer').replaceChildren()
    $('journalAnswer').hidden = true
    showJournal().catch(logFailure)
  }
  $('logbook').onclose = () => {
    $('journalAnswer').replaceChildren()
    $('journalAnswer').hidden = true
    $('moments').replaceChildren()
    journalPass++
  }
  $('weekView').onclick = () => reviewOffice(true)
  $('journalAsk').onclick = () => reviewOffice(false)
  rollup().catch(logFailure)
  setInterval(() => rollup().catch(logFailure), 3600000)
}

// Build bounded evidence packets on demand. No background model calls.
let journalBusy = false
async function reviewOffice(weekly) {
  const out = $('journalAnswer')
  const question = $('findEvent').value.trim()
  const pass = journalPass
  if (journalBusy || (!weekly && !question)) return
  journalBusy = true
  $('journalAsk').disabled = true
  out.hidden = false
  out.textContent = 'Reading your journal…'
  try {
    const terms = [...new Set(tokens(question).filter((t) => !skip.has(t)))]
    const items = [],
      daily = new Map()
    for (const s of (await sessions()).reverse()) {
      if (weekly && s.id < Date.now() - week) continue
      const rows = timeline(s, await eventsFor(s.id))
      const date = new Date(s.id).toLocaleDateString()
      const day = daily.get(date) || { notes: 0, sessions: 0, first: '' }
      day.sessions++
      day.notes += rows.filter((r) => r.note).length
      day.first ||=
        rows
          .filter((r) => r.note && !r.app.startsWith('Screen'))
          .at(-1)
          ?.detail.split('\n')[0]
          .slice(0, 130) || ''
      daily.set(date, day)
      if (weekly) {
        const notes = rows.filter((r) => r.note)
        items.push(
          {
            time: s.id,
            kind: 'summary',
            app: 'Office',
            id: 's' + s.id,
            detail: s.summary || compact(rows.filter((r) => !r.note)),
          },
          ...notes,
        )
      } else {
        const ranked = rows.map((r) => {
          const value = normalize(
            [r.kind, r.app, r.detail, new Date(r.time).toLocaleString()].join(' '),
          )
          return { ...r, score: terms.filter((t) => value.includes(t)).length }
        })
        // Pull in the surrounding controls and closest preceding note from this same session.
        const related = new Set()
        let priorNote
        for (const [i, r] of ranked.entries()) {
          if (r.score) {
            for (const other of [ranked[i - 1], ranked[i + 1], priorNote]) {
              if (
                other &&
                !other.score &&
                Math.abs(other.time - r.time) <= (other.note ? 600000 : 30000)
              )
                related.add(other)
            }
            items.push(r)
          }
          if (r.note) priorNote = r
        }
        for (const other of related) items.push(other)
      }
    }
    if (pass !== journalPass) return
    out.replaceChildren()
    if (weekly) {
      out.append(el('strong', 'The last seven days'))
      for (const [date, d] of daily)
        out.append(
          el(
            'p',
            date +
              ' · ' +
              d.sessions +
              ' sessions · ' +
              d.notes +
              ' notes' +
              (d.first ? '\n' + d.first : ''),
          ),
        )
      if (!daily.size) {
        out.append(el('p', 'No recent sessions.'))
        return
      }
    }
    if (!items.length) {
      out.append(el('p', 'No matching evidence. Try the app name or an exact phrase.'))
      return
    }
    if (weekly) items.sort((a, b) => a.time - b.time)
    else items.sort((a, b) => b.score - a.score || b.time - a.time)
    // Sample across the whole week rather than truncating to the last morning.
    const chosen =
      weekly && items.length > 56
        ? Array.from({ length: 56 }, (_, i) => items[Math.round((i * (items.length - 1)) / 55)])
        : items.slice(0, weekly ? 56 : 24)
    const notes = chosen.map((r, i) => ({
      id: i + 1,
      time: new Date(r.time).toISOString(),
      source: r.app + ' · ' + r.kind,
      text: r.detail.slice(0, 900),
    }))
    const send = btn(weekly ? 'Summarize with Astra' : 'Send to Astra', async () => {
      if (
        journalBusy ||
        !(await decision(
          'Send ' +
            notes.length +
            ' selected journal excerpts and ' +
            (weekly ? 'a weekly recap request' : 'your question') +
            ' to Astra through Codex? Excerpts can include screen text, audio notes and app activity. No audio files.',
        ))
      )
        return
      send.disabled = true
      send.textContent = 'Reading evidence…'
      const response = el('p', '')
      out.prepend(response)
      try {
        const answer = await astra({
          mode: weekly ? 'digest' : 'ask',
          query: weekly
            ? 'Review this seven-day sample. Summarize decisions, changes, unresolved work and where to resume.'
            : question,
          notes,
          language: $('language').value,
        })
        response.textContent = answer
        if (weekly) {
          const keep = btn('Save weekly recap', () => {
            const text = answer.replace(/\[(\d+)\]/g, (match, id) => {
              const r = chosen[Number(id) - 1]
              return !r
                ? match
                : r.note
                  ? '[' + r.note + ']'
                  : '(' + new Date(r.time).toLocaleString() + ' · ' + r.app + ')'
            })
            save(text, 'Weekly recap · Astra')
            keep.disabled = true
            keep.textContent = 'Saved'
          })
          response.after(keep)
        }
        send.remove()
      } catch (e) {
        response.textContent = e.message
        send.disabled = false
        send.textContent = 'Retry'
      }
    })
    if (online) out.append(send)
    const evidence = document.createElement('details')
    evidence.append(el('summary', 'Evidence · ' + notes.length + ' of ' + items.length))
    for (const n of notes) {
      const r = chosen[n.id - 1]
      const text =
        '[' + n.id + '] ' + new Date(r.time).toLocaleString() + ' · ' + n.source + '\n' + n.text
      evidence.append(r.note ? btn(text, () => showNote(r.note)) : el('p', text))
    }
    out.append(evidence)
  } catch (e) {
    out.textContent = e.message
  } finally {
    journalBusy = false
    $('journalAsk').disabled = !online || !$('findEvent').value.trim()
  }
}
