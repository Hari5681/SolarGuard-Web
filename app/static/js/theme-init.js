(function () {
  const saved = localStorage.getItem('sg_theme') || 'dark';
  const resolved = saved === 'system'
    ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
    : saved;
  document.documentElement.setAttribute('data-theme', resolved);
})();
