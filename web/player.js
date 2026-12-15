// Tapes are accessed by a per-recording opaque ID. Only note text goes to recall.
let loaded = null,
  source = null,
  device = null,
  offset = 0,
  origin = 0,
  paint = 0,
  loading = 0,
  expiryTimer
const shortTime = (s) =>
  [Math.floor(s / 60), Math.floor(s % 60)].map((x) => String(x).padStart(2, '0')).join(':')
const liveTapes = (n) => (n.tapes || []).filter((t) => !t.end || t.end > Date.now())
const allTapes = () => data.notes.flatMap(liveTapes).sort((a, b) => b.time - a.time)
function saveTapeNote(text, source, time, tape, officeId) {
  data.notes.unshift({ id: ++data.id, text, time, source, officeId, tapes: tape ? [tape] : [] })
  render()
  controls()
}
async function tapeRequest(body) {
  const r = await fetch('/tape', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw Error('Cannot reach tape storage.')
  if (r.headers.get('Content-Type') === 'audio/webm') return r.arrayBuffer()
  return r.json()
}
function ttl(t) {
  const mins = Math.max(0, Math.ceil((t.end - Date.now()) / 60000))
  return !t.end
    ? 'Saved'
    : mins > 60
      ? Math.floor(mins / 60) + 'h ' + (mins % 60 ? (mins % 60) + 'm ' : '') + 'left'
      : mins + 'm left'
}
function refreshShelf() {
  playerTools()
  const list = allTapes(),
    total = list.length
  $('tally').replaceChildren(
    ...String(total)
      .padStart(3, '0')
      .split('')
      .map((x) => el('i', x)),
  )
  $('counter').setAttribute('aria-label', 'Open tapes, ' + total + ' recordings')
  $('turn').disabled = false
  $('turn').title = loaded
    ? 'Drag either reel to wind the tape'
    : total
      ? 'Play latest tape'
      : 'Play demo tape'
  $('turn').setAttribute('aria-label', $('turn').title)
  clearTimeout(expiryTimer)
  const wait = Math.min(...list.filter((t) => t.end).map((t) => t.end - Date.now()))
  if (isFinite(wait)) expiryTimer = setTimeout(expire, Math.max(10, wait + 5))
}
function expire() {
  let dirty = false
  for (const n of data.notes)
    if (n.tapes?.some((t) => t.end && t.end <= Date.now())) {
      n.tapes = liveTapes(n)
      dirty = true
    }
  if (loaded?.t.end && loaded.t.end <= Date.now()) eject()
  if (dirty) render()
  else refreshShelf()
}
window.addEventListener('pageshow', expire)
setInterval(() => {
  for (const node of document.querySelectorAll('[data-expiry]'))
    node.textContent = ttl({ end: +node.dataset.expiry })
}, 30000)
$('counter').onclick = () => {
  ;[...$('filters').children].find((b) => b.textContent === 'Tapes').click()
  $('filters').scrollLeft = 999
  $('filters').scrollIntoView({ block: 'nearest' })
}
async function eraseAll(n) {
  try {
    for (const t of liveTapes(n)) await removeTape(t)
    return true
  } catch {
    notice('Could not remove the recording. Your note is still here.')
    return false
  }
}
async function removeTape(t) {
  if (!t.demo) await tapeRequest({ op: 'discard', id: t.id })
  if (loaded?.t.id === t.id) eject()
  if (latest?.id === t.id) {
    latest = null
    controls()
  }
  t.end = 1
}
function tapeButtons(t) {
  const bar = el('div', '')
  bar.className = 'tapeActions'
  const stamp = el('small', ttl(t))
  stamp.dataset.expiry = t.end
  bar.append(stamp)
  if (t.end)
    bar.append(
      btn('Save', async () => {
        try {
          const result = t.demo ? { end: 0 } : await tapeRequest({ op: 'save', id: t.id })
          if (result.gone) {
            t.end = 1
            expire()
            notice('This tape has expired.')
            return
          }
          t.end = 0
          render()
          notice('Saved on this Mac until you discard it.')
        } catch {
          notice('Could not save the tape.')
        }
      }),
    )
  bar.append(
    btn('Discard', async () => {
      if (
        !(await decision(
          'The text note will stay. This deletes the audio from this Mac.',
          'Discard audio',
          'Discard this tape?',
        ))
      )
        return
      try {
        await removeTape(t)
        expire()
        notice('Audio discarded.')
      } catch {
        notice('Could not discard this tape.')
      }
    }),
  )
  return bar
}
function attachTapes(a, n) {
  const tapes = liveTapes(n)
  if (!tapes.length) return
  for (const t of tapes) {
    const row = el('div', '')
    row.className = 'clipRow'
    const play = btn('', () => openTape(t))
    play.className = 'cue'
    play.title = 'Play on the recorder'
    play.setAttribute('aria-label', 'Play recording at ' + clock(t.time))
    play.innerHTML =
      '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M7 4L20 12 7 20Z"/></svg>'
    play.append(shortTime(t.seconds))
    if (tapes.length > 1) play.append(el('small', clock(t.time)))
    row.append(play, tapeButtons(t))
    a.append(row)
  }
}
const current = () =>
  source ? Math.min(loaded.buffer.duration, offset + device.currentTime - origin) : offset
function updateHead() {
  if (!loaded) return
  if (loaded.t.end && loaded.t.end <= Date.now()) {
    expire()
    return
  }
  const s = current(),
    fraction = s / loaded.buffer.duration
  $('unit').style.setProperty('--wind', fraction)
  $('timer').textContent = shortTime(s)
  $('scrub').value = Math.round(fraction * 1000)
  $('scrub').setAttribute(
    'aria-valuetext',
    shortTime(s) + ' of ' + shortTime(loaded.buffer.duration),
  )
  $('wave').style.setProperty('--pos', 100 * fraction + '%')
  $('scrub').style.setProperty('--pos', 100 * fraction + '%')
  for (const [i, w] of [...document.querySelectorAll('.wheel')].entries())
    w.style.transform = 'rotate(' + (s * 56 + i * 26) + 'deg)'
  if (source) paint = requestAnimationFrame(updateHead)
}
function pauseTape() {
  cancelAnimationFrame(paint)
  if (source) {
    offset = current()
    source.onended = null
    source.stop()
    source.disconnect()
    source = null
  }
  $('play').innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 4L20 12 6 20Z"/></svg>'
  $('play').setAttribute('aria-label', 'Play')
  $('unit').classList.remove('rolling')
  $('state').textContent = 'Paused'
  updateHead()
}
function playTape() {
  if (!loaded || source) return
  if (loaded.t.end && loaded.t.end <= Date.now()) {
    expire()
    return
  }
  if (offset >= loaded.buffer.duration) offset = 0
  device.resume()
  source = device.createBufferSource()
  source.buffer = loaded.buffer
  source.connect(device.destination)
  source.onended = () => {
    offset = loaded.buffer.duration
    source.disconnect()
    source = null
    pauseTape()
    $('state').textContent = 'End'
  }
  origin = device.currentTime
  source.start(0, offset)
  $('play').innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>'
  $('play').setAttribute('aria-label', 'Pause')
  $('unit').classList.add('rolling')
  $('state').textContent = 'Playing'
  updateHead()
}
function seek(s) {
  if (!loaded) return
  const playing = !!source
  pauseTape()
  offset = Math.max(0, Math.min(loaded.buffer.duration, s))
  updateHead()
  if (playing && offset < loaded.buffer.duration) playTape()
}
function eject() {
  loading++
  if (!loaded) return
  cancelAnimationFrame(paint)
  if (source) {
    source.onended = null
    source.stop()
    source.disconnect()
    source = null
  }
  loaded = null
  offset = 0
  $('unit').classList.remove('replay', 'rolling')
  $('unit').style.removeProperty('--wind')
  $('transport').hidden = $('tapeActions').hidden = true
  $('tapeActions').replaceChildren()
  for (const w of document.querySelectorAll('.wheel')) w.style.transform = ''
  $('timer').textContent = '00:00:00'
  controls()
  draw()
  refreshShelf()
}
function playerTools() {
  if (!loaded) return
  $('tapeActions').replaceChildren(
    loaded.t.demo ? el('small', 'AFTER HOURS   /   DEMO TAPE') : tapeButtons(loaded.t),
  )
}
async function openTape(t) {
  if (mode || starting) {
    notice('Stop recording before playing a tape.')
    return
  }
  if (!t) return
  eject()
  const request = loading
  try {
    device ??= new AudioContext()
    device.resume()
    const bytes = t.demo ? {} : await tapeRequest({ op: 'read', id: t.id })
    if (bytes.gone) {
      t.end = 1
      expire()
      notice('This recording is no longer available.')
      return
    }
    const buffer = t.demo ? demoAudio() : await device.decodeAudioData(bytes)
    if (request !== loading || mode || starting || (t.end && t.end <= Date.now())) return
    loaded = { t, buffer }
    $('unit').classList.add('replay')
    $('transport').hidden = $('tapeActions').hidden = false
    $('title').textContent = t.demo ? 'AFTER HOURS' : 'TAPE  /  ' + clock(t.time)
    $('length').textContent = shortTime(buffer.duration)
    $('inputs').textContent = 'Playback'
    controls()
    refreshShelf()
    const c = $('wave'),
      g = c.getContext('2d'),
      x = buffer.getChannelData(0)
    c.width = 760
    c.height = 80
    g.fillStyle = '#f5eade'
    for (let i = 0; i < 152; i++) {
      let peak = 0
      for (let j = Math.floor((i * x.length) / 152); j < ((i + 1) * x.length) / 152; j += 8)
        peak = Math.max(peak, Math.abs(x[j]))
      const h = 4 + 72 * Math.sqrt(peak)
      g.fillRect(i * 5, 40 - h / 2, 3, h)
    }
    $('unit').scrollIntoView({ block: 'nearest' })
    playTape()
  } catch {
    notice('Could not play this recording. Check the local server or try Chrome.')
  }
}
$('play').onclick = () => (source ? pauseTape() : playTape())
$('rew').onclick = () => seek(current() - 10)
$('fwd').onclick = () => seek(current() + 10)
$('scrub').oninput = (e) => seek((+e.target.value / 1000) * loaded.buffer.duration)
$('eject').onclick = eject
let drag = null
$('turn').onpointerdown = (e) => {
  if (!loaded) return
  const rect = e.currentTarget.getBoundingClientRect(),
    left = e.clientX < rect.left + rect.width / 2
  const x = rect.left + rect.width * (left ? 0.27 : 0.73),
    y = rect.top + rect.height * 0.48
  drag = { x, y, last: Math.atan2(e.clientY - y, e.clientX - x), resume: !!source, dist: 0, left }
  pauseTape()
  e.currentTarget.setPointerCapture(e.pointerId)
}
$('turn').onpointermove = (e) => {
  if (!drag || !loaded) return
  const angle = Math.atan2(e.clientY - drag.y, e.clientX - drag.x),
    change = angle - drag.last
  drag.last = angle
  const amount = Math.atan2(Math.sin(change), Math.cos(change))
  drag.dist += Math.abs(amount)
  seek(offset + (amount * 180) / (56 * Math.PI))
}
$('turn').onlostpointercapture = () => {
  if (!drag) return
  const d = drag
  drag = null
  if (d.dist < 0.08) seek(offset + (d.left ? -10 : 10))
  if (d.resume) playTape()
}
$('turn').onclick = (e) => {
  if (!loaded) openTape(allTapes()[0] || { demo: true })
  else if (!e.detail) seek(current() - 10)
}
$('turn').onkeydown = (e) => {
  if (loaded && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    seek(current() + (e.key === 'ArrowLeft' ? -10 : 10))
  }
}
window.addEventListener('pagehide', eject)

// Keep native select values as the single source of truth for capture settings.
const pickers = []
function syncPicks() {
  for (const update of pickers) update()
}
for (let i = 0; i < 17; i++) {
  const loop = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse')
  for (const [key, val] of Object.entries({
    cx: 274,
    cy: 195,
    rx: 248 - i * 4,
    ry: 70 + i * 2.7,
    transform: 'rotate(' + (-36 + i * 2.1) + ' 274 195)',
  }))
    loop.setAttribute(key, val)
  $('echo').append(loop)
}
for (const id of ['engine', 'span', 'method', 'limit', 'mic', 'language']) {
  const select = $(id),
    segmented = ['engine', 'span'].includes(id)
  const label = select.parentElement
  const caption = select.getAttribute('aria-label') || label.firstChild.textContent
  if (label.tagName === 'LABEL') {
    const text = el('div', caption)
    text.className = 'caption'
    label.replaceWith(text)
    text.append(select)
  }
  select.hidden = true
  const root = el('div', '')
  root.className = segmented ? 'segments' : 'pick'
  select.after(root)
  const trigger = btn('', () => {
    if (menu.hidden) show()
    else close()
  })
  trigger.type = 'button'
  const menu = el('div', '')
  menu.className = 'options'
  if (!segmented) {
    menu.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    root.append(trigger)
  }
  root.append(menu)
  function close() {
    if (!segmented) {
      menu.hidden = true
      trigger.setAttribute('aria-expanded', 'false')
    }
  }
  function show() {
    if (select.disabled) return
    menu.hidden = false
    trigger.setAttribute('aria-expanded', 'true')
    menu.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true })
    menu.scrollIntoView({ block: 'nearest' })
  }
  function sync() {
    trigger.textContent = select.selectedOptions[0]?.text || 'Select'
    trigger.setAttribute('aria-label', caption + ', ' + trigger.textContent)
    trigger.disabled = select.disabled
    menu.replaceChildren()
    for (const option of select.options) {
      const item = btn(option.text, () => {
        select.value = option.value
        select.dispatchEvent(new Event('change'))
        sync()
        if (!segmented) {
          close()
          trigger.focus()
        } else menu.children[select.selectedIndex].focus()
      })
      item.type = 'button'
      item.disabled = select.disabled || option.disabled
      item.setAttribute('aria-pressed', option.selected)
      if (id === 'span')
        item.textContent = option.value === '30' ? '30 sec' : option.value / 60 + ' min'
      if (id === 'engine') {
        item.textContent = option.value === 'astra' ? 'Astra' : 'Whisper'
        item.append(el('small', option.value === 'astra' ? 'Native audio' : 'On this Mac'))
      }
      menu.append(item)
    }
  }
  root.onkeydown = (e) => {
    if (e.key === 'Escape' && !segmented && !menu.hidden) {
      e.preventDefault()
      e.stopPropagation()
      close()
      trigger.focus()
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      if (menu.hidden) {
        show()
        return
      }
      const index = [...menu.children].indexOf(document.activeElement),
        dir = ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : -1
      menu.children[(index + dir + menu.children.length) % menu.children.length]?.focus()
    }
  }
  root.onfocusout = (e) => {
    if (!root.contains(e.relatedTarget) && !segmented && e.relatedTarget) close()
  }
  document.addEventListener('pointerdown', (e) => {
    if (!root.contains(e.target)) close()
  })
  root.closest('dialog')?.addEventListener('close', close)
  new MutationObserver(sync).observe(select, {
    childList: true,
    attributes: true,
    attributeFilter: ['disabled'],
  })
  pickers.push(sync)
  sync()
}
$('tally').title = 'Audio is kept for 12 hours unless saved'

// An original, locally synthesized 16-second music box for trying the transport.
function demoAudio() {
  const rate = 24000,
    buffer = device.createBuffer(2, 16 * rate, rate)
  function pluck(start, key, level, decay, pan) {
    const freq = 440 * 2 ** ((key - 69) / 12)
    for (let side = 0; side < 2; side++) {
      const samples = buffer.getChannelData(side)
      const gain = level * Math.sqrt(side ? pan : 1 - pan)
      for (
        let j = 0, k = Math.round(start * rate);
        k < samples.length && j < rate * decay * 7;
        j++, k++
      ) {
        const t = j / rate,
          phase = 2 * Math.PI * freq * t + 0.08 * Math.sin(t * 16)
        samples[k] +=
          gain *
          (1 - Math.exp(-t * 180)) *
          Math.exp(-t / decay) *
          (Math.sin(phase) +
            0.22 * Math.sin(phase * 2.003) * Math.exp(-t * 3) +
            0.13 * Math.sin(phase * 4.01) * Math.exp(-t * 10))
      }
    }
  }
  const chords = [
    [41, 60, 64, 69, 72],
    [45, 60, 64, 67, 71],
    [38, 57, 62, 65, 69],
    [43, 59, 62, 65, 69],
    [41, 57, 60, 64, 67],
    [40, 55, 59, 62, 67],
    [38, 57, 60, 65, 69],
    [36, 55, 60, 64, 67],
  ]
  chords.forEach(([bass, ...keys], i) => {
    pluck(i * 1.85 + 0.1, bass, 0.135, 0.62, 0.5)
    keys.forEach((key, k) => pluck(i * 1.85 + 0.12 + k * 0.05, key, 0.059, 0.53, 0.28 + k * 0.15))
    if (i < 7)
      for (const [k, note] of [
        [0, 3],
        [1, 1],
        [2, 2],
      ])
        pluck(
          i * 1.85 + 0.54 + k * 0.46,
          keys[note] + (i % 2 ? 0 : 12),
          0.085,
          0.33,
          k % 2 ? 0.27 : 0.7,
        )
  })
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side)
    for (let i = rate * 0.35; i < samples.length; i++)
      samples[i] =
        (samples[i] + samples[i - rate * 0.35] * 0.2) * Math.min(1, (samples.length - i) / rate)
  }
  return buffer
}
$('demo').onclick = () => openTape({ demo: true })
