// Runs before the first paint, from index.html. A file, not an inline script, so the page's
// Content-Security-Policy (vercel.json) can allow scripts from this site only.

// The theme goes on before the first paint, so the page never flashes the other one (theme.ts keeps it after).
// A saved Light or Dark wins; otherwise the device's own setting.
(function () {
  var p = null;
  try {
    p = localStorage.getItem('let-theme');
  } catch (e) {}
  var dark = p === 'dark' || (p !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#281e2b' : '#fffdfa');
})();

// Text size is always the default now that Display is gone: drop a size saved by an older version.
try {
  localStorage.removeItem('let-display');
} catch (e) {}
