// Runs before the first paint, so a saved theme never flashes in the wrong colours.
try {
  const saved = localStorage.getItem('theme')
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved
} catch {} // storage is blocked in some private windows
