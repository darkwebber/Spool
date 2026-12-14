render()
routing()
window.onresize()
;(demoMode
  ? Promise.resolve({ configured: false })
  : fetch('/status')
      .then((r) => r.json())
      .catch(() => ({ configured: false }))
).then((v) => {
  online = v.configured
  $('badge').classList.toggle('ready', online)
  if (!online) $('method').value = 'find'
  syncPicks()
  $('badge').textContent = online ? 'Codex & privacy' : 'Codex offline'
  $('hint').textContent = online
    ? 'Codex uses this Mac’s ChatGPT sign-in.'
    : 'Sign in to Codex and refresh to enable Astra.'
  if (demoMode) {
    $('demoFlag').hidden = $('fiction').hidden = false
    $('badge').textContent = 'About this demo'
    $('hint').textContent =
      'The demo runs in memory. No account, microphone or screen access is used.'
    $('devices').disabled = true
    $('micStatus').textContent = 'Microphone access is off in the demo.'
    $('sample').hidden = true
    $('engine').value = 'local'
    $('engine').disabled = true
    routing()
    syncPicks()
  }
  controls()
})
