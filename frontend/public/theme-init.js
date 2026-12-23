// Applies the saved display theme before first paint (a display preference only; no account data).
;(function () {
  var t = null
  try { t = localStorage.getItem('saarthi-theme') } catch (e) { /* storage blocked */ }
  if (t !== 'light' && t !== 'dark') t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.dataset.theme = t
})()
