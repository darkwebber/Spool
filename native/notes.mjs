import { respond, signedIn } from './processing.mjs'
import { isAbsolute } from 'node:path'
const [, , route, path] = process.argv
try {
  if (!['local', 'astra'].includes(route) || !isAbsolute(path) || !path.endsWith('.m4a'))
    throw Error()
  if (route === 'astra') {
    if (!(await signedIn())) throw Error()
    const note = await respond('capture', null, null, null, null, path)
    console.log(note.trim() === 'SKIP' ? 'Quiet recording' : note)
  } else {
    const { text, sounds } = await respond('local', null, null, null, null, path)
    const tags = Object.keys(sounds).slice(0, 5).join(', ')
    console.log(
      [text, tags ? 'Possible sounds · ' + tags : ''].filter(Boolean).join('\n') ||
        'No clear speech or sound event',
    )
  }
} catch {
  process.exitCode = 1
}
