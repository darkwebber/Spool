// Generate public images only from the offline demo in a fresh browser.
// No HTTP connections, recording permissions, credentials or profile imports.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const capture = process.argv.includes('--capture')
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] })
const temp = await mkdtemp(join(tmpdir(), 'spool-frames-'))
const failures = []
try {
  const page = await browser.newPage({
    viewport: { width: 1380, height: 1000 },
    deviceScaleFactor: capture ? 1.5 : 1,
    locale: 'en-US',
  })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (e) => failures.push(e.message))
  await page.route(/^https?:/, (r) => {
    failures.push('Unexpected network request')
    return r.abort()
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined })
    localStorage.setItem('liveAgent', 'DO NOT READ')
  })
  await page.goto(new URL('../index.html', import.meta.url).href)
  const click = (sel) => page.locator(sel).click()
  const shot = async (name) => {
    if (capture) await page.screenshot({ path: 'docs/' + name + '.jpg', quality: 92 })
  }
  await page.locator('#demoFlag').waitFor()
  assert.equal(await page.locator('#history article').count(), 5)
  if (capture) await mkdir('docs', { recursive: true })
  await shot('studio')
  await click('#listen')
  await page.locator('#state:text("Playing")').waitFor()
  await click('#play')
  await click('#fwd')
  const position = () => page.locator('#scrub').inputValue().then(Number)
  assert((await position()) >= 600)
  const rect = await page.locator('#turn').boundingBox()
  const x = rect.x + rect.width * 0.27,
    y = rect.y + rect.height * 0.48
  await page.mouse.move(x + 44, y)
  await page.mouse.down()
  for (let i = 0; i <= 15; i++)
    await page.mouse.move(x + 44 * Math.cos(-0.24 * i), y + 44 * Math.sin(-0.24 * i))
  await page.mouse.up()
  assert((await position()) < 490)
  if (capture) {
    await page.setViewportSize({ width: 970, height: 793 })
    const box = await page.locator('#unit').boundingBox()
    // Drive the actual tape position, including its reels, waveform, and elapsed counter.
    for (let i = 0; i < 60; i++) {
      const seconds =
        i < 42 ? 2 + i / 10 : 2 + (4.2 * (1 + Math.cos((Math.PI * (i - 42)) / 18))) / 2
      await page.locator('#scrub').evaluate((el, s) => {
        el.value = (s / 16) * 1000
        el.dispatchEvent(new Event('input'))
      }, seconds)
      await page.screenshot({
        clip: { x: box.x - 24, y: box.y - 20, width: box.width + 48, height: box.height + 48 },
        path: join(temp, String(i).padStart(3, '0') + '.png'),
      })
    }
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      '10',
      '-i',
      join(temp, '%03d.png'),
      '-filter_complex',
      'scale=440:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
      '-loop',
      '0',
      'docs/rewind.gif',
    ])
  }
  await page.setViewportSize({ width: 390, height: 845 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await shot('pocket')
  await click('#eject')
  await click('#filters button:text("Audio")')
  assert.equal(await page.locator('#history article').count(), 1)
  await click('#filters button:text("All")')
  await page.fill('#question', 'launch')
  await click('#submit')
  await page.locator('#answer:text("Monday")').waitFor()
  await click('[aria-label="Settings"]')
  await page.locator('#clicks').check()
  await click('#settings [data-close]')
  await click('#thought')
  await click('#office')
  for (const width of [320, 390, 665, 900, 970, 1280, 1600]) {
    await page.setViewportSize({ width, height: 830 })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await page.setViewportSize({ width: 1040, height: 780 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const logo = page.locator('button.brand')
  const wink = logo.locator('canvas')
  await logo.click({ clickCount: 3 })
  await wink.waitFor()
  await wink.waitFor({ state: 'detached' })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await logo.click({ clickCount: 3 })
  assert.equal(await wink.count(), 0)
  assert.equal(await page.locator('.loose-grain').evaluate(e => getComputedStyle(e).animationName), 'none')
  assert.equal(await page.evaluate(() => localStorage.getItem('liveAgent')), 'DO NOT READ')
  assert.deepEqual(failures, [])
  console.log(
    'Offline isolation, playback, reel drag, local search, controls and responsive layout passed.',
  )
} finally {
  await browser.close()
  await rm(temp, { recursive: true, force: true })
}
