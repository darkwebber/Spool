import { spawn, execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const binary = fileURLToPath(new URL('./.local/activity', import.meta.url))
let running = false
export async function activity({ apps, prompt }, res, reply) {
  let info
  try {
    const { stdout } = await promisify(execFile)(
      binary,
      [prompt === true ? '--prompt' : '--list'],
      { timeout: 4000 },
    )
    info = JSON.parse(stdout)
  } catch {
    return reply(503, { error: 'Run Set Up Spool to build the Mac activity helper.' })
  }
  if (prompt === true || apps === undefined) return reply(200, info)
  if (
    !info.trusted ||
    !Array.isArray(apps) ||
    !apps.length ||
    apps.length > 40 ||
    !apps.every(
      (id) =>
        typeof id === 'string' &&
        /^[a-z0-9][a-z0-9._-]*$/i.test(id) &&
        info.apps.some((a) => a.id === id),
    )
  )
    return reply(400, { error: 'Check Accessibility and reopen the selected apps.' })
  if (running) return reply(409, { error: 'Another Office session is using Mac activity.' })
  if (res.destroyed) return
  running = true
  const child = spawn(binary, apps, { stdio: ['ignore', 'pipe', 'ignore'] })
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' })
  res.once('close', () => {
    if (child.exitCode === null) child.kill()
  })
  child.once('error', () => res.end())
  child.once('close', () => {
    running = false
    res.end()
  })
  child.stdout.pipe(res)
}
