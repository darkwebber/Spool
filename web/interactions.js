for (const button of document.querySelectorAll('[data-open]'))
  button.onclick = () => $(button.dataset.open).showModal()
for (const button of document.querySelectorAll('[data-close]'))
  button.onclick = () => $(button.dataset.close).close()
// A small, deterministic tile gives the paper fibers without a bitmap download.
function printPaper() {
  const tile = $('grain'),
    ctx = tile.getContext('2d')
  let seed = 417
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const pixels = ctx.createImageData(240, 240)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = Math.floor(rand() * 255)
    pixels.data.set([value, value, value, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  for (let i = 0; i < 1150; i++) {
    const x = rand() * 240,
      y = rand() * 240
    ctx.strokeStyle = rand() > 0.5 ? '#563c1b80' : '#fff8df99'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + rand() * 6 - 3, y + rand() * 2)
    ctx.stroke()
  }
  document.querySelector('.desk').style.setProperty('--fiber', 'url(' + tile.toDataURL() + ')')
}
// Registration lines curve around the deck like tape coming off a spindle.
function engrave() {
  const plate = $('grooves')
  for (let i = 0; i < 25; i++) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    line.setAttribute(
      'd',
      `M -40 ${710 + 6 * i} C ${120 + i * 3} ${680 + 4 * i}, ${150 + i * 5} ${990 - i * 3}, 580 ${920 + 3 * i} S 1010 ${680 + i * 6},1240 ${710 + i * 4} M ${920 + 9 * i} -60 Q ${1090 + i * 8} 12,1240 ${210 + i * 9}`,
    )
    plate.append(line)
  }
}
printPaper()
engrave()

// A damped spring and short noise burst make a latch. Never trigger it on capture.
let fx
$('clicks').checked = data.clicks === true
function latch(freq, seconds) {
  if (!$('clicks').checked || mode || starting || pending || !window.AudioContext) return
  try {
    fx ??= new AudioContext()
    fx.resume().catch(() => {})
    const sr = fx.sampleRate,
      buffer = fx.createBuffer(1, Math.round(sr * seconds), sr)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) {
      const t = i / sr
      samples[i] =
        0.045 *
        Math.exp((-6 * t) / seconds) *
        (Math.sin(2 * Math.PI * freq * t) + Math.random() - 0.5)
      if (t > 0.017)
        samples[i] +=
          0.018 * Math.sin(2 * Math.PI * freq * 0.58 * (t - 0.017)) * Math.exp(-155 * (t - 0.017))
    }
    const sound = fx.createBufferSource()
    sound.buffer = buffer
    sound.connect(fx.destination)
    sound.start()
  } catch {
    /* Audio feedback is optional. */
  }
}
$('clicks').onchange = () => {
  data.clicks = $('clicks').checked
  if (!demoMode) localStorage.liveAgent = JSON.stringify(data)
  latch(980, 0.045)
}
document.addEventListener('click', (event) => {
  const key = event.target.closest('#keys button,.mode button,.segments button,#counter,.cue,#demo')
  if (key && !key.disabled)
    latch(
      key.id === 'eject' ? 280 : key.id === 'play' ? 430 : 820,
      key.closest('#keys') ? 0.085 : 0.045,
    )
})
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
const strip = $('filters')
function moveMarker() {
  const key = strip.querySelector('[aria-pressed="true"]')
  strip.style.setProperty('--start', key.offsetLeft + 'px')
  strip.style.setProperty('--size', key.offsetWidth + 'px')
}
new ResizeObserver(moveMarker).observe(strip)
strip.addEventListener('click', moveMarker)
const wheels = document.querySelectorAll('.wheel')
function spinEffect() {
  if (reduced.matches || mode || loaded) return
  for (const wheel of wheels)
    wheel.animate([{ rotate: '0deg' }, { rotate: '28deg' }, { rotate: '24deg' }], {
      duration: 360,
      easing: 'ease-out',
    })
}
document.querySelector('.mode').addEventListener('click', spinEffect)
if (demoMode) {
  $('scope').textContent = 'Try the reels, rewind the tune or explore the sample notes.'
  $('demo').hidden = true
  $('route').hidden = true
  $('deviceName').textContent = 'Off in demo'
  $('demoFlag').textContent = 'Demo'
  $('settings').querySelector('.account').open = true
}

// Three quick taps on the logo coax a little cassette out of the paper.
function looseGrain() {
  const desk = document.querySelector('.desk')
  const layer = desk.querySelector('.loose-grain')
  const brand = document.querySelector('button.brand')
  const mark = brand.querySelector('svg')
  const taps = []
  let gust, wink, frame, canvas
  function reset() {
    taps.length = 0
    gust?.cancel()
    wink?.cancel()
    cancelAnimationFrame(frame)
    canvas?.remove()
    canvas = null
  }
  document.addEventListener('visibilitychange', () => {
    desk.classList.toggle('paused', document.hidden)
    if (document.hidden) reset()
  })
  reduced.addEventListener('change', reset)
  // Use the independent translate property so the long drift never restarts.
  function stir(x) {
    if (reduced.matches || document.hidden || canvas) return
    const d = x < innerWidth / 2 ? 1 : -1
    gust?.cancel()
    gust = layer.animate(
      [
        { translate: '0 0' },
        { translate: d * 2.5 + 'px -1px', offset: 0.24 },
        { translate: -d * 0.5 + 'px 0.4px', offset: 0.67 },
        { translate: '0 0' },
      ],
      { duration: 850, easing: 'ease-out' },
    )
  }
  document.addEventListener('click', (e) => {
    if (e.target.closest('.mode button, #filters button')) return stir(e.clientX)
    if (e.target.closest('dialog, input, textarea, button, a, summary, label')) return
    if (e.target.matches('html,body,main,header,.book,.routes')) stir(e.clientX)
  })
  brand.addEventListener('click', () => {
    if (reduced.matches || document.hidden || canvas) return
    const now = performance.now()
    while (taps.length && now - taps[0] > 1200) taps.shift()
    taps.push(now)
    stir(0)
    if (taps.length < 3) return
    taps.length = 0
    const duration = 1880
    const bounds = brand.getBoundingClientRect()
    const left = demoMode ? $('demoFlag').getBoundingClientRect().right : bounds.right
    const room = document.querySelector('header > .row').getBoundingClientRect().left - left
    if (room < 78)
      wink = mark.animate(
        [{ opacity: 1 }, { opacity: 0, offset: 0.18 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }],
        { duration },
      )
    canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.left = (room < 78 ? mark.clientWidth / 2 : left - bounds.left + 36) + 'px'
    brand.append(canvas)
    canvas.width = canvas.height = 160
    const g = canvas.getContext('2d')
    g.setTransform(2, 0, 0, 2, 80, 80)
    const dots = []
    function fleck(x, y, eye = false) {
      const angle = Math.random() * Math.PI * 2
      const r = 18 + Math.random() * 20
      dots.push({
        x,
        y,
        eye,
        dx: r * Math.cos(angle),
        dy: r * Math.sin(angle),
        size: 0.7 + Math.random() * 0.65,
      })
    }
    // Cassette shell, two spindles and a little smile, all drawn from flecks.
    for (let i = 0; i < 72; i++) {
      const a = (i * Math.PI) / 36
      const rounded = (n) => Math.sign(n) * Math.pow(Math.abs(n), 0.38)
      fleck(15 * rounded(Math.cos(a)), 11 * rounded(Math.sin(a)))
      if (i % 2 === 0)
        for (const side of [-1, 1])
          fleck(side * 6 + 2 * Math.cos(a), -2 + 2 * Math.sin(a), side === 1)
    }
    for (let x = -4; x <= 4; x += 0.5) fleck(x, 6 - (x * x) / 8)
    function drawDust(t) {
      const p = (t - now) / duration
      if (p >= 1) {
        reset()
        return
      }
      const amount = Math.min(1, Math.max(0, Math.min(p, 1 - p) * 3.5))
      const scatter = (1 - amount) ** 2
      const squint = Math.max(0, 1 - Math.abs(p - 0.54) * 13)
      g.clearRect(-40, -40, 80, 80)
      g.fillStyle = '#e65319'
      g.globalAlpha = amount
      for (const d of dots) {
        const y = d.eye ? -2 + (d.y + 2) * (1 - squint) : d.y
        g.beginPath()
        g.arc(
          d.x + d.dx * scatter,
          y + d.dy * scatter,
          d.size * (1 - 0.52 * scatter),
          0,
          Math.PI * 2,
        )
        g.fill()
      }
      frame = requestAnimationFrame(drawDust)
    }
    frame = requestAnimationFrame(drawDust)
  })
}
looseGrain()
