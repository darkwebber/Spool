// Synthetic inputs in a disposable browser. All POSTs are intercepted.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 740 }, hasTouch: true })
  p.setDefaultTimeout(6000)
  const errors = [],
    calls = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/*', async (r) => {
    const path = new URL(r.request().url()).pathname
    const json = (body) => r.fulfill({ json: body })
    if (path === '/status') return json({ configured: true })
    if (path === '/activity') return json({ trusted: false, apps: [] })
    if (path === '/screen') return json({ text: 'Project Marigold agenda' })
    if (path === '/tape') return json({ id: 'example', end: Date.now() + 43200000 })
    if (path === '/astra') {
      const body = r.request().postDataJSON()
      calls.push(body)
      return json({ result: body.mode === 'capture' ? 'Decision on Thursday' : 'Review [1]' })
    }
    if (path === '/' || /^\/web\/[a-z]+\.(js|css|svg)$/.test(path))
      return r.fulfill({ path: path === '/' ? 'index.html' : path.slice(1) })
    return r.abort()
  })
  await p.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const c = document.createElement('canvas')
      c.width = 640
      c.height = 320
      const g = c.getContext('2d')
      setInterval(() => g.fillRect(0, 0, 100, 100), 200)
      const s = c.captureStream(2)
      const ctx = new AudioContext()
      const tone = ctx.createOscillator(),
        dest = ctx.createMediaStreamDestination()
      tone.connect(dest)
      tone.start()
      s.addTrack(dest.stream.getAudioTracks()[0])
      return (window.media = s)
    }
  })
  await p.goto('http://127.0.0.1:4899/')
  await p.waitForSelector('#badge.ready', { state: 'attached' })
  const click = (sel) => p.click(sel)
  await click('#listen')
  await click('#activity')
  await p.waitForSelector('#appList button')
  await click('#activity')
  await click('#shared')
  await click('#begin')
  await p.waitForSelector('#history article')
  await p.waitForFunction(
    () =>
      document.querySelector('#unit.live') &&
      document.querySelector('#unit').innerText.includes('00:00:01'),
  )
  await click('#listen')
  await p.waitForSelector('.cue')
  assert.equal(await p.evaluate(() => window.media.active), false)
  assert.deepEqual(
    calls.map((c) => c.mode),
    ['capture'],
  )
  await p.evaluate(async () => {
    const sid = (await sessions())[0].id
    const old = sid - 8 * 86400000
    await transaction(true, (store, events) => {
      for (const id of [old, old - 1, sid]) {
        if (id !== sid)
          store.put({ id, end: id + 1234, pinned: id === old, sources: ['Mac activity'] })
        events.add({
          sid: id,
          id: 'fixture',
          time: id + 123,
          kind: 'click',
          app: 'Studio',
          detail: 'Window › Button Sample' + (sid - id),
        })
      }
    })
  })
  await p.reload()
  await p.waitForSelector('#badge.ready', { state: 'attached' })
  await click('#journal')
  await p.waitForSelector('.event')
  assert.deepEqual(
    await p.evaluate(async () =>
      Promise.all(
        (await sessions()).map(async (s) => [
          !!s.pinned,
          !!s.summary,
          (await eventsFor(s.id)).length,
        ]),
      ),
    ),
    [
      [false, true, 0],
      [true, false, 1],
      [false, false, 1],
    ],
  )
  assert.match(await p.innerText('#moments'), /Thursday/)
  const waiting = p.waitForEvent('download')
  await click('#moments button:text("Markdown")')
  const md = await readFile(await (await waiting).path(), 'utf8')
  for (const term of ['Marigold', 'Thursday', 'Window › Button Sample0']) assert(md.includes(term))
  await p.fill('#findEvent', 'Sample0')
  await p.waitForSelector('#moments .event:text("Sample0")')
  await click('#journalAsk')
  await click('#journalAnswer button:text("Send to Astra")')
  assert.equal(calls.length, 1)
  await click('#proceed')
  await p.waitForSelector('#journalAnswer p:text("Review")')
  assert(calls[1].notes.some((n) => n.text.includes('Sample0')))
  await click('#weekView')
  await click('#journalAnswer button:text("Summarize with Astra")')
  await click('#proceed')
  await click('#journalAnswer button:text("Save weekly recap")')
  assert.equal(calls[2].mode, 'digest')
  assert(!calls[2].notes.some((n) => n.text.includes('691200000')))
  await click('#moments button:text("Remove activity")')
  await click('#proceed')
  await p.waitForSelector('#moments .event', { state: 'detached' })
  await click('[data-close="logbook"]')
  assert.match(await p.innerText('#history'), /Thursday/)
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390)
  assert.deepEqual(errors, [])
  console.log('Office mix, OCR links, expiry, pin, Markdown, consent, recap and removal passed')
} finally {
  await browser.close()
}
