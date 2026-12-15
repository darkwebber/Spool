const $ = (id) => document.getElementById(id)
const el = (tag, t) => {
  let n = document.createElement(tag)
  n.textContent = t
  return n
}
const btn = (t, f) => {
  let b = el('button', t)
  b.onclick = f
  return b
}
const data = demoMode
  ? exampleData()
  : JSON.parse(localStorage.liveAgent || '{"notes":[],"feedback":[],"id":0}')
$('language').value = data.language || 'auto'
$('language').onchange = () => {
  data.language = $('language').value
  render()
}
$('aliases').value = data.aliases || ''
$('aliases').oninput = () => {
  data.aliases = $('aliases').value
  if (!demoMode) localStorage.liveAgent = JSON.stringify(data)
}
let online = false,
  busy = false,
  mode = '',
  stream,
  recorder,
  timer,
  generation = 0
let toast
const notice = (t) => {
  clearTimeout(toast)
  $('notice').textContent = t
  if (t) toast = setTimeout(() => ($('notice').textContent = ''), 9500)
}
$('notice').onclick = () => notice('')
const openNotes = new Set()
function decision(
  detail,
  action = 'Send to Astra',
  subject = 'Share with Astra?',
  feedback = false,
) {
  const sheet = $('decision')
  $('detail').textContent = detail
  $('subject').textContent = subject
  $('proceed').textContent = action
  $('extra').hidden = !feedback
  $('extra').value = ''
  sheet.returnValue = ''
  sheet.showModal()
  return new Promise((resolve) => (sheet.onclose = () => resolve(sheet.returnValue === 'yes')))
}
let deckVisible = true
function dock() {
  $('dock').hidden = !mode || deckVisible
}
new IntersectionObserver(([entry]) => {
  deckVisible = entry.isIntersecting
  dock()
}).observe($('listen'))
$('quickStop').onclick = () => stop()
document.addEventListener('keydown', (e) => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === 'k' &&
    !document.querySelector('dialog[open]')
  ) {
    e.preventDefault()
    $('question').focus()
    $('question').select()
  }
})
window.addEventListener('beforeunload', (e) => {
  if (mode || pending) {
    e.preventDefault()
    e.returnValue = ''
  }
})
const native = () => $('engine').value === 'astra'
const duration = () => Number($('span').value)
let sent = 0,
  failed = false
function routing() {
  $('nativeOptions').hidden = !native()
  $('localCopy').hidden = native()
  $('routeName').textContent = native()
    ? 'Astra · ' + (duration() >= 60 ? duration() / 60 + ' min' : '30 sec')
    : 'Local · Whisper'
  $('estimate').textContent =
    'Up to ' + (duration() * Number($('limit').value)) / 60 + ' minutes at this setting.'
  controls()
}
for (const id of ['engine', 'span', 'limit']) $(id).onchange = routing
$('method').onchange = controls
const mask = Array.from({ length: 6 }, (_, i) => {
  const t = (i * Math.PI) / 3
  return (
    'radial-gradient(circle at ' +
    (50 + 30 * Math.cos(t)) +
    '% ' +
    (50 + 30 * Math.sin(t)) +
    '%,transparent 0 11%,black 11.6%)'
  )
})
for (const wheel of document.querySelectorAll('.wheel')) {
  wheel.style.maskImage = mask.join(',')
  wheel.style.maskComposite = 'intersect'
}
let office = true,
  screenStream,
  frameTimer,
  watch,
  context,
  level,
  started = 0,
  prior = '',
  frames = 0,
  filter = 'All',
  starting = false
const categories = (n) =>
  n.source.startsWith('Screen')
    ? 'Screen'
    : n.source.startsWith('Thought')
      ? 'Thoughts'
      : /review|digest|recap/.test(n.source)
        ? 'Reviews'
        : /Local|Audio/.test(n.source)
          ? 'Audio'
          : 'Notes'
$('filters').onclick = (e) => {
  if (e.target.tagName !== 'BUTTON') return
  filter = e.target.textContent
  for (const b of $('filters').children) b.setAttribute('aria-pressed', b === e.target)
  render()
}
function selectMode(value) {
  office = value
  $('office').setAttribute('aria-pressed', office)
  $('thought').setAttribute('aria-pressed', !office)
  $('scope').textContent = demoMode
    ? 'Try the reels, rewind the tune or explore the sample notes.'
    : office
      ? 'Choose a window when you start. Screen text stays local during capture.'
      : 'Microphone only. Stop to save your thought.'
  controls()
}
$('office').onclick = () => selectMode(true)
$('thought').onclick = () => selectMode(false)
$('mic').onchange = () => ($('deviceName').textContent = $('mic').selectedOptions[0].text)
$('question').onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    ask()
  }
}
function draw() {
  if (loaded) {
    updateHead()
    return
  }
  const c = $('meter'),
    w = (c.width = c.clientWidth * 2),
    h = (c.height = 46),
    g = c.getContext('2d')
  const samples = new Uint8Array(256)
  if (level) level.getByteTimeDomainData(samples)
  for (let i = 0; i < 72; i++) {
    const v = level ? Math.min(1, Math.abs(samples[i * 3] - 128) / 32) : 0
    const height = level ? 6 + 40 * v : i % 6 === 0 ? 19 : i % 3 === 0 ? 12 : 6
    g.fillStyle = level ? '#ff7c47' : i % 6 === 0 ? '#d8d3c5' : '#827f75'
    g.fillRect((i * w) / 72, (h - height) / 2, w / 120, height)
  }
  if (mode) {
    let seconds = Math.floor((Date.now() - started) / 1000)
    $('elapsed').textContent = $('timer').textContent = [
      Math.floor(seconds / 3600),
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ]
      .map((x) => String(x).padStart(2, '0'))
      .join(':')
  }
}
window.onresize = () => {
  draw()
  $('question').placeholder = innerWidth < 370 ? 'Ask Spool…' : 'Where did I leave off?'
}
function monitor() {
  started = Date.now()
  if (window.AudioContext) {
    try {
      context = new AudioContext()
      level = context.createAnalyser()
      level.fftSize = 256
      context.createMediaStreamSource(stream).connect(level)
    } catch {
      level = null
    }
  }
  draw()
  watch = setInterval(draw, 120)
}
async function captureScreen(sid) {
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = screenStream
  await video.play()
  const canvas = document.createElement('canvas')
  const capture = async () => {
    if (!screenStream || session !== sid) return
    try {
      const scale = Math.min(1, 1600 / video.videoWidth, 1200 / video.videoHeight)
      canvas.width = Math.round(video.videoWidth * scale)
      canvas.height = Math.round(video.videoHeight * scale)
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
      const time = Date.now(),
        frame = canvas.toDataURL('image/jpeg', 0.83)
      canvas.width = 0
      const r = await fetch('/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frame }),
      })
      if (!r.ok) throw Error('Screen reading failed')
      const { text } = await r.json()
      if (!screenStream || session !== sid) return
      const seen = new Set(prior.split('\n'))
      const delta = text
        .split('\n')
        .filter((x) => x.trim().length >= 3 && !seen.has(x))
        .join('\n')
      if (delta.length >= 12) {
        const n = data.notes.find((n) => n.visual === sid && time - n.time < 600000)
        if (n && n.text.length + delta.length < 3100) n.text += '\n' + clock(time) + ' · ' + delta
        else
          data.notes.unshift({
            id: ++data.id,
            visual: sid,
            source: 'Screen · OCR',
            text: clock(time) + ' · ' + delta,
            time,
          })
        render()
        controls()
      }
      prior = text
      frames++
      $('scope').textContent =
        frames +
        (frames === 1 ? ' screen check · ' : ' screen checks · ') +
        clock(time) +
        ' · local OCR'
      frameTimer = setTimeout(capture, !text && frames < 3 ? 1200 : 20000)
    } catch (e) {
      if (session === sid && screenStream) {
        stop()
        notice('Office capture stopped. ' + e.message)
      }
    }
  }
  capture()
}

function render() {
  if (!demoMode)
    try {
      localStorage.liveAgent = JSON.stringify(data)
    } catch {
      if (mode) stop()
      notice('Notebook storage full. Export your journal and free space before recording again.')
    }
  $('history').replaceChildren()
  refreshShelf()
  const visible = [...data.notes]
    .sort((a, b) => b.time - a.time)
    .filter(
      (n) =>
        filter === 'All' || categories(n) === filter || (filter === 'Tapes' && liveTapes(n).length),
    )
  if (!visible.length) {
    const box = el('div', '')
    box.className = 'empty'
    const tape = el('span', '')
    tape.className = 'tiny'
    box.append(
      tape,
      el(
        'strong',
        filter === 'All'
          ? 'Ready for your first take'
          : filter === 'Tapes'
            ? 'No tapes on the shelf'
            : 'No ' + filter.toLowerCase() + ' entries yet',
      ),
      el(
        'p',
        filter === 'All'
          ? 'Record a thought or start an office session. Your notes will appear here.'
          : filter === 'Tapes'
            ? 'Record a thought or office session. You have 12 hours to save the audio. Older text-only notes have no recording.'
            : 'Switch back to All to see your other notes.',
      ),
    )
    const action = btn(
      filter === 'All' ? (demoMode ? 'Reset demo' : 'Explore demo') : 'Show all',
      () => (filter === 'All' ? openDemo() : $('filters').firstElementChild.click()),
    )
    action.className = 'key'
    box.append(action)
    $('history').append(box)
  }
  let day = ''
  for (const n of visible) {
    const date = new Date(n.time),
      label = date.toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    if (label !== day) {
      day = label
      const heading = el('div', day)
      heading.className = 'day'
      $('history').append(heading)
    }
    let a = el('article', '')
    a.id = 'n' + n.id
    const category = categories(n)
    a.dataset.type = category
    const entry = btn('', () => {
      if (openNotes.has(n.id)) openNotes.delete(n.id)
      else openNotes.add(n.id)
      expand()
    })
    function expand() {
      entry.setAttribute('aria-expanded', openNotes.has(n.id))
      a.classList.toggle('expanded', openNotes.has(n.id))
    }
    expand()
    entry.className = 'entry'
    const tape = el('span', '')
    tape.className = 'tiny'
    tape.style.setProperty(
      '--label',
      { Screen: '#84b5c4', Thoughts: '#b6a2dc', Notes: '#f1c44c', Reviews: '#8bbd91' }[category] ||
        '#ff7540',
    )
    const copy = el('span', ''),
      meta = el('span', '')
    meta.className = 'meta'
    meta.append(
      el('b', n.source.split(' · corrected')[0]),
      el('time', date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
    )
    const preview = el('span', n.text)
    preview.className = 'preview'
    copy.append(meta, preview)
    entry.append(tape, copy)
    entry.insertAdjacentHTML(
      'beforeend',
      '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
    )
    let row = el('div', '')
    row.className = 'row actions'
    row.append(
      btn('Edit', () => {
        $('note').value = n.text
        editing = n
        $('notebook').querySelector('h2').textContent = 'Edit note'
        $('notebook').showModal()
      }),
      btn('Delete', async () => {
        if (
          !(await decision(
            'This removes the note and any attached recordings, including saved audio. Existing recaps and feedback keep their own copies.',
            'Delete',
            'Delete this note?',
          ))
        )
          return
        if (!(await eraseAll(n))) return
        data.notes = data.notes.filter((x) => x !== n)
        invalidate()
      }),
    )
    a.append(entry)
    attachTapes(a, n)
    a.append(row)
    $('history').append(a)
  }

  $('count').textContent = 'Feedback log (' + data.feedback.length + ')'
  $('log').replaceChildren(...data.feedback.map((f) => el('article', f)))
}
function invalidate() {
  generation++
  controls()
  $('answer').replaceChildren()
  speechSynthesis.cancel()
  render()
}
function save(text, source, time = Date.now()) {
  data.notes.unshift({ text, source, time, id: ++data.id, officeId: activeOffice?.id })
  render()
  controls()
}
let editing
$('notebook').onclose = () => {
  editing = null
  $('note').value = ''
  $('notebook').querySelector('h2').textContent = 'New field note'
}
$('add').onsubmit = (e) => {
  e.preventDefault()
  let t = $('note').value.trim()
  if (t && editing) {
    delete editing.block
    delete editing.visual
    editing.text = t
    invalidate()
    $('notebook').close()
    return
  }
  if (t) {
    $('filters').firstElementChild.click()
    save(t, 'Note')
    $('note').value = ''
    $('notebook').close()
  }
}
function openDemo() {
  if (mode || pending) {
    notice('Finish recording before opening the demo.')
    return
  }
  location.href = '?demo'
}
$('sample').onclick = openDemo
$('clear').onclick = () => {
  data.feedback = []
  render()
}
async function astra(payload) {
  let r = await fetch('/astra', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  let v = await r.json()
  if (!r.ok) throw Error(v.error || 'Request failed')
  return v.result
}
const groups = `humming,hum,hummed,గునగున,गुनगुनाना,ஹம்மிங்,ಹಮ್ಮಿಂಗ್
launch,లాంచ్,लॉन्च,லாஞ்ச்,ಲಾಂಚ್
meeting,samavesam,baithak,kootam,sabhe,మీటింగ్,సమావేశం,बैठक,मीटिंग,மீட்டிங்,கூட்டம்,ಮೀಟಿಂಗ್,ಸಭೆ
tomorrow,repu,రేపు,நாளை,naalai,ನಾಳೆ,naale
monday,somavaram,somvar,somwar,thingal,somavara,సోమవారం,सोमवार,திங்கள்,ಸೋಮವಾರ
friday,shukravaram,shukravar,vellikizhamai,shukravara,శుక్రవారం,शुक्रवार,வெள்ளிக்கிழமை,ಶುಕ್ರವಾರ
payment,పేమెంట్,చెల్లింపు,भुगतान,पेमेंट,பணம்,பேமெண்ட்,ಪಾವತಿ,ಪೇಮೆಂಟ್
deadline,డెడ్‌లైన్,समयसीमा,காலக்கெடு,ಗಡುವು`
const normalize = (t) =>
  t
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u200c\u200d]/g, '')
const tokens = (t) => normalize(t).match(/[\p{L}\p{M}\p{N}]+/gu) || []
const skip = new Set(
  tokens(
    'what when where who how why did was the and about our have that for are you from this with decide ఎప్పుడు ఏమిటి eppudu कब क्या है का kab kya எப்போது எப்போ என்ன eppo ಯಾವಾಗ ಏನು yavaga',
  ),
)
function local(q, notes) {
  const terms = new Set(tokens(q).filter((w) => !skip.has(w)))
  for (const line of (groups + '\n' + (data.aliases || '')).split('\n')) {
    const variants = line
      .split(',')
      .map((v) => normalize(v.trim()))
      .filter(Boolean)
    if (variants.some((v) => terms.has(v) || (v.includes(' ') && normalize(q).includes(v))))
      variants.forEach((v) => terms.add(v))
  }
  if (/where (did i leave off|was i)|what was i (doing|working on)|resume work/i.test(q)) {
    return (
      notes
        .filter((n) => !n.source.startsWith('Example'))
        .slice(0, 4)
        .map(
          (n) =>
            new Date(n.time).toLocaleTimeString() + ' · ' + n.text.slice(-500) + ' [' + n.id + ']',
        )
        .join('\n\n') || 'No work captured yet.'
    )
  }
  const hits = notes
    .filter((n) => {
      const words = tokens(n.text)
      return [...terms].some(
        (w) =>
          words.includes(w) ||
          (w.length >= 4 && !/^[a-z0-9]+$/.test(w) && normalize(n.text).includes(w)) ||
          (w.includes(' ') && normalize(n.text).includes(w)),
      )
    })
    .slice(0, 4)
  return (
    hits.map((n) => n.text + ' [' + n.id + ']').join('\n\n') ||
    'No matching notes. Try a keyword from the memory or add a personal search term.'
  )
}
function readAnswer(text) {
  speechSynthesis.cancel()
  const scripts = [
    ['te', /\p{Script=Telugu}/u],
    ['hi', /\p{Script=Devanagari}/u],
    ['ta', /\p{Script=Tamil}/u],
    ['kn', /\p{Script=Kannada}/u],
    ['en', /[a-z]/i],
  ]
  let runs = []
  for (const ch of text.replace(/\[\d+\]/g, '')) {
    const lang = scripts.find(([, re]) => re.test(ch))?.[0]
    if (lang && lang !== runs.at(-1)?.lang) runs.push({ lang, text: '' })
    if (!runs.length) runs.push({ lang: 'en', text: '' })
    runs.at(-1).text += ch
  }
  for (const run of runs) {
    if (!run.text.trim()) continue
    let u = new SpeechSynthesisUtterance(run.text)
    u.lang = run.lang + '-IN'
    u.onerror = (e) => {
      if (!['canceled', 'interrupted'].includes(e.error))
        notice('Could not read part of this reply. Check installed voices.')
    }
    speechSynthesis.speak(u)
  }
}
async function ask(audio) {
  let q = audio ? 'Voice question' : $('question').value.trim()
  if (!q || busy) return
  if (
    online &&
    $('method').value === 'ask' &&
    !audio &&
    !(await decision(
      'Send this question and up to 80 recent notes, including captured screen text, to Codex?',
    ))
  )
    return
  let notes = data.notes
    .slice(0, 80)
    .map((n) => ({ id: n.id, text: n.text, source: n.source, time: new Date(n.time).toString() }))
  const gen = generation
  busy = true
  controls()
  notice('Looking through memory…')
  $('answer').replaceChildren()
  try {
    const useCloud = online && $('method').value === 'ask'
    let result = useCloud
      ? await astra({ mode: 'ask', query: q, notes, audio, language: $('language').value })
      : local(q, data.notes)
    notice('')
    if (gen !== generation) return
    let box = $('answer')
    box.append(el('small', useCloud ? 'ASTRA' : 'LOCAL MATCHES · NEWEST FIRST'), el('br', ''))
    for (let part of result.split(/(\[\d+\])/)) {
      let id = Number(part.slice(1, -1))
      if (/^\[\d+\]$/.test(part) && data.notes.some((n) => n.id === id)) {
        let a = el('a', part)
        a.href = '#n' + id
        a.onclick = () => {
          openNotes.add(id)
          $('filters').firstElementChild.click()
        }
        box.append(a)
      } else box.append(part)
    }
    let row = el('div', '')
    row.className = 'row'
    for (let label of [
      'Helpful',
      'Wrong memory',
      'Missing detail',
      'Language issue',
      'Other issue',
    ])
      row.append(
        btn(label, async () => {
          if (
            label !== 'Helpful' &&
            !(await decision(
              'Saved in this browser with the question and answer.',
              'Save feedback',
              'What should change?',
              true,
            ))
          )
            return
          let comment = label === 'Helpful' ? '' : $('extra').value
          data.feedback.unshift([new Date().toLocaleString(), label, q, result, comment].join('\n'))
          render()
          row.replaceChildren(el('small', 'Saved to local feedback log'))
        }),
      )
    box.append(row)
    if ($('speak').checked && !mode) {
      readAnswer(result)
    }
  } catch (e) {
    notice(e.message)
  } finally {
    busy = false
    controls()
  }
}
$('ask').onsubmit = (e) => {
  e.preventDefault()
  ask()
}
function controls() {
  if (loaded) {
    $('voice').disabled = true
    $('submit').disabled = busy
    return
  }
  dock()
  $('demo').disabled = !!mode || starting
  $('submit').disabled = busy || mode === 'ask'
  const cloud = online && $('method').value === 'ask'
  $('voice').disabled = !cloud || pending > 0 || busy || mode === 'listen' || starting
  $('listen').disabled = mode === 'ask' || starting || (!mode && pending > 0)
  $('office').disabled = $('thought').disabled = !!mode || starting
  $('inspect').disabled = !online || !latest || busy || mode === 'ask'
  $('digest').disabled = !online || busy || mode === 'ask' || !recent().length
  $('method').disabled = busy || mode === 'ask' || !online
  $('route').disabled = !!mode || starting || pending > 0
  $('inspect').hidden = !latest || native() || !online
  $('submit').setAttribute('aria-label', cloud ? 'Ask Astra' : 'Search notes')
  $('voice').setAttribute('aria-label', mode === 'ask' ? 'Finish question' : 'Voice question')
  $('voice').title = mode === 'ask' ? 'Finish question' : 'Voice question'
  $('voice').innerHTML = mode === 'ask' ? '■ Finish' : '<svg><use href="#m"/></svg>'
  $('listen').textContent = starting
    ? 'Connecting…'
    : !mode && pending
      ? 'Finishing recording…'
      : mode === 'listen'
        ? 'Stop recording'
        : demoMode
          ? 'Play demo tape'
          : office
            ? 'Start office mode'
            : 'Record thought'
  $('state').textContent = mode === 'listen' ? 'Recording' : mode ? 'Question' : 'Standby'
  $('inputs').textContent =
    mode === 'ask' || !office
      ? 'Mic only'
      : mode && !$('ocr').checked
        ? mix
          ? 'Mixed audio'
          : 'Mic only'
        : mix
          ? 'Screen + mix'
          : 'Screen + mic'
  $('unit').classList.toggle('live', !!mode)
  $('mic').disabled = $('speak').disabled = !!mode
  $('devices').disabled = demoMode || !!mode
}
function input() {
  return navigator.mediaDevices.getUserMedia({
    audio: {
      noiseSuppression: false,
      echoCancellation: false,
      autoGainControl: false,
      ...($('mic').value ? { deviceId: { exact: $('mic').value } } : {}),
    },
  })
}
$('devices').onclick = async () => {
  try {
    let s = await input()
    s.getTracks().forEach((t) => t.stop())
    $('mic').replaceChildren(new Option('System default', ''))
    for (let d of await navigator.mediaDevices.enumerateDevices())
      if (d.kind === 'audioinput') $('mic').add(new Option(d.label, d.deviceId))
    $('micStatus').textContent = 'Select your input before recording.'
    $('mic').onchange()
  } catch (e) {
    $('micStatus').textContent = e.message
  }
}
let queue = Promise.resolve(),
  pending = 0,
  latest,
  expiry,
  processed = 0,
  session = 0
const recent = () =>
  data.notes
    .filter(
      (n) =>
        ['Screen', 'Audio', 'Thoughts', 'Notes'].includes(categories(n)) &&
        !n.source.startsWith('Example') &&
        n.time > Date.now() - 86400000,
    )
    .slice(0, 144)
const clock = (t) =>
  new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })

function record({ sounds, text }, time, sid, thought, attached) {
  processed++
  $('progress').textContent = processed + ' clips processed locally · 0 automatic Codex calls'
  if (!attached && !text && !Object.keys(sounds).length) {
    $('sounds').textContent = 'No clear speech or sound event in the latest clip.'
    return
  }
  let n = data.notes.find(
    (x) => x.block?.session === sid && time >= x.time && time - x.time < 600000,
  )
  if (!n) {
    n = {
      id: ++data.id,
      time,
      source: thought ? 'Thought · mic' : 'Local · office',
      block: { session: sid, lines: [], sounds: {} },
    }
    data.notes.unshift(n)
  }
  if (attached) (n.tapes ??= []).push(attached)
  const b = n.block
  if (text) b.lines.push(clock(time) + ' · ' + text)
  for (const [key, v] of Object.entries(sounds)) {
    const a = (b.sounds[key] ??= { seconds: 0, clips: 0, peak: 0, first: time + 1000 * v.first })
    if (v.low) {
      a.low = Math.min(a.low ?? v.low, v.low)
      a.high = Math.max(a.high ?? v.high, v.high)
    }
    a.seconds += v.seconds
    a.clips++
    a.peak = Math.max(a.peak, v.peak)
    a.last = time + 1000 * v.end
  }
  const labels = Object.entries(b.sounds)
    .sort((a, b) => b[1].seconds - a[1].seconds)
    .map(
      ([k, v]) =>
        k.replaceAll('_', ' ') +
        (v.low ? ' (' + v.low + '–' + v.high + ' Hz, source unknown)' : '') +
        ' · ~' +
        Math.round(v.seconds) +
        's in ' +
        v.clips +
        ' clip(s) · ' +
        clock(v.first) +
        '–' +
        clock(v.last) +
        (v.low ? '' : ' · peak score ' + v.peak + '%'),
    )
  $('sounds').textContent = labels.length
    ? 'Possible sounds in this window: ' + labels.slice(0, 4).join(' / ')
    : 'Speech detected'
  n.text =
    [...b.lines, ...(labels.length ? ['Possible sounds (approximate)', ...labels] : [])].join(
      '\n',
    ) || 'Quiet recording'
  render()
  controls()
}
async function review(kind) {
  if (busy) return
  if (
    !(await decision(
      kind === 'inspect'
        ? 'Send the last audio clip to Codex?'
        : 'Send up to 144 notes including captured screen text from the last 24 hours to Codex?',
    ))
  )
    return
  const clip = latest,
    gen = generation
  const payload =
    kind === 'inspect'
      ? { mode: kind, audio: clip.audio }
      : {
          mode: kind,
          notes: recent().map(({ id, time, text }) => ({
            id,
            time: new Date(time).toString(),
            text,
          })),
          query: 'Consolidate these observations.',
        }
  busy = true
  controls()
  notice('Reviewing with Astra…')
  try {
    const answer = await astra(payload)
    if (gen !== generation) {
      notice('Memories changed. Please retry.')
      return
    }
    if (answer !== 'SKIP') $('filters').firstElementChild.click()
    if (answer !== 'SKIP')
      save(answer, kind === 'inspect' ? 'Sound review · ' + clock(clip.time) : '24 hour digest')
    notice(answer === 'SKIP' ? 'No clear event.' : 'Review saved in Memory.')
  } catch (e) {
    notice(e.message)
  } finally {
    busy = false
    controls()
  }
}
$('inspect').onclick = () => review('inspect')
$('digest').onclick = () => review('digest')
function stop() {
  clearTimeout(timer)
  endJournal()
  clearTimeout(frameTimer)
  clearInterval(watch)
  screenStream?.getTracks().forEach((t) => t.stop())
  screenStream = null
  context?.close()
  level = context = null
  mode = ''
  draw()
  $('scope').textContent = 'Capture off · all inputs stopped'
  if (recorder?.state === 'recording') recorder.stop()
  stream?.getTracks().forEach((t) => t.stop())
  controls()
}
function clip() {
  const kind = mode,
    thought = !office,
    sid = session,
    time = Date.now(),
    officeId = thought ? undefined : sid,
    useNative = kind === 'listen' && native()
  const seconds = useNative ? duration() : 30,
    limit = Number($('limit').value)
  let batch = 0,
    attached = null
  const r = (recorder = new MediaRecorder(stream, {
    mimeType: 'audio/webm;codecs=opus',
    audioBitsPerSecond: 64000,
  }))
  r.ondataavailable = (e) => {
    if (e.data.size < 600) {
      $('progress').textContent = 'Recording too short to process.'
      controls()
      return
    }

    const elapsed = (Date.now() - time) / 1000
    pending++
    if (useNative) batch = ++sent
    controls()
    if (kind === 'listen')
      $('progress').textContent = useNative ? 'Sending audio to Astra…' : 'Processing on your Mac…'
    queue = queue
      .then(async () => {
        const audio = await new Promise((resolve, reject) => {
          let f = new FileReader()
          f.onload = () => resolve(f.result.replace(/^data:.*?;base64,/, 'data:audio/webm;base64,'))
          f.onerror = reject
          f.readAsDataURL(e.data)
        })
        if (kind === 'ask') return ask(audio)
        const label = thought ? 'Thought' : 'Audio'
        try {
          const item = await tapeRequest({ op: 'create', audio })
          attached = { ...item, seconds: elapsed, time }
        } catch {
          notice('Audio storage unavailable. This note will have no replay.')
        }
        if (useNative && failed) {
          if (attached)
            saveTapeNote('Audio only · processing interrupted', label, time, attached, officeId)
          return
        }
        if (useNative) {
          if (failed) return
          $('progress').textContent =
            'Astra is listening to recording ' + batch + ' of ' + limit + '…'
          const result = await astra({ mode: 'capture', audio })
          if (result.trim() !== 'SKIP' || attached)
            saveTapeNote(
              result.trim() === 'SKIP' ? 'Quiet recording' : result.trim(),
              label + ' · Astra',
              time,
              attached,
              officeId,
            )
          $('progress').textContent =
            batch +
            ' of ' +
            limit +
            ' audio requests used' +
            (batch >= limit
              ? ' · session limit reached'
              : result.trim() === 'SKIP'
                ? ' · silence'
                : ' · notes saved')
          return
        }
        latest = { audio, time, id: attached?.id }
        clearTimeout(expiry)
        expiry = setTimeout(() => {
          latest = null
          controls()
        }, 90000)
        controls()
        const response = await fetch('/local', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audio }),
        })
        if (!response.ok) throw Error('Local processing failed. Check local tools and storage.')
        record(await response.json(), time, sid, thought, attached)
      })
      .catch((e) => {
        failed = true
        if (session === sid) stop()
        if (attached && !data.notes.some((n) => n.tapes?.includes(attached)))
          saveTapeNote(
            'Audio only · analysis unavailable',
            thought ? 'Thought' : 'Audio',
            time,
            attached,
            officeId,
          )
        $('progress').textContent =
          'Recording stopped. ' + (attached ? 'Audio kept for replay. ' : '') + e.message
      })
      .finally(() => {
        pending--
        controls()
      })
  }
  r.onerror = () => {
    stop()
    notice('Recording interrupted. Check the mic.')
  }
  r.start()
  timer = setTimeout(() => {
    if (kind === 'ask' || (useNative && sent + 1 >= limit) || pending >= 3) {
      stop()
      if (pending >= 3) notice('Stopped due to processing backlog.')
      return
    }
    r.stop()
    clip()
  }, seconds * 1000)
}

async function start(kind) {
  if (loaded) eject()
  if (demoMode || mode || starting || pending) return
  starting = true
  controls()
  speechSynthesis.cancel()
  notice('')
  try {
    const work = kind === 'listen' && office
    if (work && withScreen()) {
      if (!navigator.mediaDevices?.getDisplayMedia)
        throw Error('Open Spool in Chrome on this Mac for screen sharing.')
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1 },
        audio: $('shared').checked,
        systemAudio: 'include',
        selfBrowserSurface: 'exclude',
      })
      screenStream.getVideoTracks()[0].onended = () => {
        stop()
        notice('Screen sharing ended. Microphone stopped too.')
      }
    }
    stream = await input()
    if (work && withScreen() && !screenStream?.active) throw Error('Screen sharing stopped.')
    stream.getAudioTracks()[0].onended = () => {
      stop()
      notice('Mic disconnected. Capture stopped.')
    }
    if (work && $('shared').checked) await mixShared()
    sent = 0
    failed = false
    mode = kind
    session = Date.now()
    frames = processed = 0
    prior = ''
    $('progress').textContent = $('sounds').textContent = ''
    if (work) await beginJournal(session)
    if (work && withScreen() && !screenStream?.active) throw Error('Screen sharing stopped.')
    clip()
    monitor()
    if (kind === 'listen' && native())
      $('progress').textContent =
        'Sending to Astra every ' +
        (duration() < 60 ? '30 seconds' : duration() / 60 + ' minutes') +
        ' and on stop · limit ' +
        $('limit').value +
        ' requests'
    if (screenStream && $('ocr').checked) {
      const sid = session
      captureScreen(sid).catch((e) => {
        if (session === sid && screenStream) {
          stop()
          notice(e.message)
        }
      })
    } else
      $('scope').textContent = work
        ? activeOffice.sources.join(' · ')
        : kind === 'listen'
          ? 'Recording a thought · mic only'
          : 'Voice question for Codex'
  } catch (e) {
    stop()
    notice(
      e.name === 'NotAllowedError'
        ? 'Capture cancelled or permission unavailable. Check Chrome and macOS permissions.'
        : e.message,
    )
  } finally {
    starting = false
    controls()
  }
}
$('voice').onclick = async () => {
  if (mode) return stop()
  if (await decision('Send your voice question and up to 80 recent notes to Codex?')) start('ask')
}
$('listen').onclick = () => {
  if (mode) return stop()
  if (demoMode) {
    openTape({ demo: true })
    return
  }
  if (native() && !online) {
    $('routing').showModal()
    $('estimate').textContent = 'Sign in to Codex and refresh, or choose local Whisper.'
    return
  }
  officeOptions()
  $('consent').showModal()
}
$('begin').onclick = () => {
  if (office && $('activity').checked && !chosenApps().length) {
    $('appList').prepend(el('p', 'Select at least one app or turn off Mac app activity.'))
    return
  }
  $('consent').close()
  start('listen')
}
window.addEventListener('pagehide', () => {
  if (mode) stop()
})
