(function () {
  const saved = localStorage.getItem('sg_theme') || 'light';
  const resolved = saved === 'system'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : saved;
  document.documentElement.setAttribute('data-theme', resolved);
})();
