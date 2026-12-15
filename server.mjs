import { activity } from './activity.mjs'
import { archive } from './archive.mjs'
const tapes = archive(process.env.SPOOL_TAPE_DIR)
setInterval(() => {
  try {
    tapes.sweep()
  } catch {
    console.error('Tape cleanup failed')
  }
}, 30000).unref()
import { run, respond, signedIn, instructions } from './processing.mjs'
import http from 'node:http'
import { readFileSync } from 'node:fs'
// Serve only the app shell. Never expose the project tree or recordings.
const assets = new Map(
  [
    'recorder.css',
    'desk.css',
    'demo.js',
    'app.js',
    'player.js',
    'interactions.js',
    'boot.js',
    'office.js',
    'spool.svg',
  ].map((name) => [
    '/web/' + name,
    name.endsWith('css') ? 'text/css' : name.endsWith('svg') ? 'image/svg+xml' : 'text/javascript',
  ]),
)
import { fileURLToPath } from 'node:url'
const port = Number(process.env.SPOOL_PORT || 4873)
let active = 0
http
  .createServer(async (req, res) => {
    const reply = (code, obj) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(obj))
    }
    if (req.headers.host !== '127.0.0.1:' + port) return reply(403, {})
    if (req.method === 'GET' && assets.has(req.url)) {
      res.writeHead(200, { 'Content-Type': assets.get(req.url), 'Cache-Control': 'no-store' })
      return res.end(readFileSync(new URL('.' + req.url, import.meta.url)))
    }
    if (req.method === 'GET' && req.url.split('?')[0] === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy':
          "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'",
      })
      return res.end(readFileSync(new URL('./index.html', import.meta.url)))
    }
    if (req.url === '/status') return reply(200, { configured: await signedIn() })
    if (
      req.method !== 'POST' ||
      !['/astra', '/local', '/screen', '/tape', '/activity'].includes(req.url) ||
      req.headers.origin !== 'http://' + req.headers.host ||
      req.headers['content-type'] !== 'application/json'
    )
      return reply(403, {})
    if (active >= 4) return reply(429, { error: 'Busy. Try again shortly.' })
    active++
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 14000000)
          return reply(413, { error: 'Clip too large. Try a shorter recording.' })
      }
      if (req.url === '/activity') return await activity(JSON.parse(raw), res, reply)
      if (req.url === '/tape') {
        const result = tapes.request(JSON.parse(raw))
        if (result.bytes) {
          res.writeHead(200, { 'Content-Type': 'audio/webm', 'Cache-Control': 'no-store' })
          return res.end(result.bytes)
        }
        return reply(200, result)
      }
      const { mode, audio, query, notes, language, frame } = JSON.parse(raw)
      if (req.url === '/screen') {
        if (!frame?.startsWith('data:image/jpeg;base64,'))
          return reply(400, { error: 'Invalid frame' })
        const { out } = await run(
          fileURLToPath(new URL('./.local/vision', import.meta.url)),
          [],
          Buffer.from(frame.split(',')[1], 'base64'),
          15000,
        )
        const text = out
          .split('\n')
          .filter(
            (x) =>
              !/(password|secret|token|private key|api.?key|bearer |sk-|verification code|one.time pass|[a-z0-9_-]{36,})/i.test(
                x,
              ),
          )
          .join('\n')
          .slice(0, 1600)
        return reply(200, { text })
      }
      if (req.url === '/local') {
        if (!audio) return reply(400, { error: 'Missing recording.' })
        return reply(200, await respond('local', audio))
      }
      if (!Object.hasOwn(instructions, mode)) return reply(400, { error: 'Invalid mode' })
      if (!(await signedIn()))
        return reply(403, { error: 'Sign in to Codex with ChatGPT and reload.' })
      if (['capture', 'inspect'].includes(mode) && !audio)
        return reply(400, { error: 'Missing recording.' })
      const result = await respond(mode, audio, query, notes, language)
      reply(200, { result })
    } catch (e) {
      reply(502, {
        error:
          e.message.startsWith('Codex') || e.message.startsWith('Request')
            ? e.message
            : 'Could not process this request. Try again.',
      })
    } finally {
      active--
    }
  })
  .listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
