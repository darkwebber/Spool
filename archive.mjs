import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from 'node:fs'

export function archive(
  dir = join(homedir(), 'Library', 'Application Support', 'Spool', 'Tapes'),
  now = Date.now,
) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const pattern = /^([0-9a-f-]{36})\.(\d+|saved)\.webm$/
  const file = (id, end) => join(dir, id + '.' + (end || 'saved') + '.webm')
  const ends = new Map()
  for (const name of readdirSync(dir)) {
    const m = name.match(pattern)
    if (m) ends.set(m[1], Number(m[2]) || 0)
  }
  function remove(id) {
    if (!ends.has(id)) return
    const path = file(id, ends.get(id))
    if (existsSync(path)) unlinkSync(path)
    ends.delete(id)
  }
  function sweep() {
    for (const [id, end] of ends) if (end && end <= now()) remove(id)
  }
  sweep()
  return {
    sweep,
    request({ op, id, audio }) {
      sweep()
      if (op === 'create') {
        if (typeof audio !== 'string' || !audio.startsWith('data:audio/webm;base64,'))
          throw Error('Invalid recording')
        const bytes = Buffer.from(audio.split(',')[1], 'base64')
        if (bytes.length < 4 || bytes.readUInt32BE(0) !== 0x1a45dfa3)
          throw Error('Invalid recording')
        id = randomUUID()
        const end = now() + 12 * 60 * 60 * 1000
        writeFileSync(file(id, end), bytes, { mode: 0o600, flag: 'wx' })
        ends.set(id, end)
        return { id, end }
      }
      if (!ends.has(id)) return { gone: true }
      const end = ends.get(id)
      if (op === 'read') return { end, bytes: readFileSync(file(id, end)) }
      if (op === 'save' && end) {
        renameSync(file(id, end), file(id, 0))
        ends.set(id, 0)
      }
      if (op === 'discard') {
        remove(id)
        return { gone: true }
      }
      return { id, end: ends.get(id) }
    },
  }
}
