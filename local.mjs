import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
const asset = (name) => fileURLToPath(new URL('./.local/' + name, import.meta.url))
const speech = new Set(['speech', 'whispering', 'chatter', 'babble', 'shout', 'yell'])
export function summarize(rows, pcm) {
  const sounds = {}
  let talking = false
  for (const { start, duration, label, score, low, high } of rows) {
    const from = Math.round(start * 16000),
      to = Math.min(pcm.length, Math.round((start + duration) * 16000))
    let energy = 0
    for (let i = from; i < to; i++) energy += pcm[i] * pcm[i]
    if (to <= from || energy / (to - from) < 32 ** 2) continue
    if (speech.has(label)) {
      talking = true
      continue
    }
    if (
      label === 'silence' ||
      score < (/^(humming|sigh|whistling|laughter|singing)$/.test(label) ? 26 : 48)
    )
      continue
    const s = (sounds[label] ??= { seconds: 0, peak: 0, end: 0, first: start })
    s.seconds += Math.max(0, to / 16000 - Math.max(s.end, start))
    s.end = to / 16000
    if (low) {
      s.low = Math.min(s.low ?? low, low)
      s.high = Math.max(s.high ?? high, high)
    }
    s.peak = Math.max(score, s.peak)
  }
  return { talking, sounds }
}
export async function analyze(wav, run) {
  const bytes = await readFile(wav)
  const start = bytes.indexOf('data', 36) + 8
  const pcm = new Int16Array(
    bytes.buffer,
    bytes.byteOffset + start,
    Math.floor((bytes.length - start) / 2),
  )
  if (!pcm.some((x) => Math.abs(x) > 64)) return { sounds: {}, text: '' }
  const rows = JSON.parse((await run(asset('sound'), [wav])).out)
  const { talking, sounds } = summarize([...rows, ...tonal(pcm)], pcm)
  let text = ''
  if (talking || (!rows.length && pcm.length < 48000)) {
    await run('whisper-cli', [
      '-m',
      asset('base.bin'),
      '-f',
      wav,
      '-l',
      'auto',
      '-nt',
      '-np',
      '-t',
      '4',
      '-otxt',
      '-of',
      wav,
    ])
    text = (await readFile(wav + '.txt', 'utf8')).trim().replace(/\s+/g, ' ')
  }
  return { sounds, text }
}

// Normalized autocorrelation over 80 ms frames. A periodic sound can also be a motor.
export function tonal(pcm) {
  const spans = []
  let run = []
  function finish() {
    if (run.length >= 8) {
      const pitches = run.map((x) => x.hz).sort((a, b) => a - b)
      spans.push({
        start: run[0].t,
        duration: run.length * 0.2,
        label: 'sustained_tone',
        score: Math.round(100 * Math.max(...run.map((x) => x.r))),
        low: pitches[Math.floor(pitches.length * 0.1)],
        high: pitches[Math.floor(pitches.length * 0.9)],
      })
    }
    run = []
  }
  for (let i = 0; i + 1280 <= pcm.length; i += 3200) {
    let x = new Float64Array(320),
      mean = 0
    for (let j = 0; j < 320; j++) {
      const k = i + j * 4
      x[j] = (pcm[k] + pcm[k + 1] + pcm[k + 2] + pcm[k + 3]) / 4
      mean += x[j] / 320
    }
    let energy = 0
    for (let j = 0; j < 320; j++) {
      x[j] -= mean
      if (j < 256) energy += x[j] * x[j]
    }
    if (energy < 256 * 48 ** 2) {
      finish()
      continue
    }
    let prev = 0,
      peak = null
    for (let lag = 6; lag <= 54; lag++) {
      let dot = 0,
        e = 0
      for (let j = 0; j < 256; j++) {
        dot += x[j] * x[j + lag]
        e += x[j + lag] ** 2
      }
      const r = dot / Math.sqrt(energy * e || 1)
      if (lag >= 10 && prev > 0.88 && prev > r) {
        peak = { t: i / 16000, r: prev, hz: Math.round(4000 / (lag - 1)) }
        break
      }
      prev = r
    }
    if (!peak) {
      finish()
      continue
    }
    run.push(peak)
  }
  finish()
  return spans
}
