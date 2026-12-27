/* Smooth UI animations: real numeric odometer rolls, button ripple, safe reduced-motion guard */
window.SGAnimate = (function () {
  function reduced() {
    return (
      document.documentElement.getAttribute('data-motion') === 'reduced'
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function animateValue(el, nextValue, digits = 2, suffix = '') {
    if (!el) return;
    if (nextValue === null || nextValue === undefined || Number.isNaN(Number(nextValue))) {
      el.textContent = 'Unknown';
      delete el.dataset.num;
      return;
    }
    const target = Number(nextValue);
    const prev = el.dataset.num !== undefined ? Number(el.dataset.num) : null;
    el.dataset.num = String(target);
    if (reduced() || prev === null || Math.abs(target - prev) < 1e-6) {
      el.textContent = target.toFixed(digits) + suffix;
      return;
    }
    const start = performance.now();
    const duration = 520;
    el.classList.remove('metric-updated');
    void el.offsetWidth;
    el.classList.add('metric-updated');

    function frame(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const cur = prev + (target - prev) * eased;
      el.textContent = cur.toFixed(digits) + suffix;
      if (t < 1) requestAnimationFrame(frame);
      else el.textContent = target.toFixed(digits) + suffix;
    }
    requestAnimationFrame(frame);
  }

  // Tactile ripple feedback on buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn');
    if (!btn || reduced() || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const circle = document.createElement('span');
    circle.className = 'ripple-circle';
    circle.style.width = circle.style.height = `${size}px`;
    circle.style.left = `${e.clientX - rect.left - size / 2}px`;
    circle.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(circle);
    setTimeout(() => circle.remove(), 580);
  });

  return { animateValue, reduced };
})();
