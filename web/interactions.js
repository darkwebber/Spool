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
