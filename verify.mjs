import assert from 'node:assert/strict'
import { tonal, summarize } from './local.mjs'
const pcm = Int16Array.from(
  { length: 128000 },
  (_, i) => 5000 * Math.sin((2 * Math.PI * 180 * i) / 16000),
)
assert.equal(tonal(new Int16Array(48000)).length, 0)
const s = summarize(
  [
    ...tonal(pcm),
    ...[0, 1.5, 3].map((start) => ({ label: 'humming', score: 70, start, duration: 3 })),
  ],
  pcm,
)
assert.equal(s.sounds.humming.seconds, 6)
assert.equal(s.sounds.sustained_tone.seconds, 8)
assert.ok(Math.abs(s.sounds.sustained_tone.low - 180) < 5)
console.log('Silence, pitch and overlapping humming windows passed')

import { archive } from './archive.mjs'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
const folder = mkdtempSync(join(tmpdir(), 'spool-test-'))
try {
  let now = 1700000000000
  const clock = () => now,
    store = archive(folder, clock)
  const make = () => store.request({ op: 'create', audio: 'data:audio/webm;base64,GkXfo0AB' }).id
  const first = make(),
    second = make(),
    third = make()
  store.request({ op: 'save', id: second })
  store.request({ op: 'discard', id: third })
  assert(store.request({ op: 'read', id: third }).gone)
  now += 12 * 60 * 60 * 1000 - 1
  assert(store.request({ op: 'read', id: first }).bytes)
  now++
  const reopened = archive(folder, clock)
  assert(reopened.request({ op: 'read', id: first }).gone)
  assert(reopened.request({ op: 'read', id: second }).bytes)
  assert.equal(readdirSync(folder).length, 1)
  reopened.request({ op: 'discard', id: second })
  assert.equal(readdirSync(folder).length, 0)
  console.log('12-hour expiry, saved tapes and discard passed')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
