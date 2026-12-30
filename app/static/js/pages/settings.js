document.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('test-cmd-block-btn')?.addEventListener('click', async () => {
    const res = await SG.api('/web-api/command', { method: 'POST', json: { action: 'move_test' } });
    if (res.status === 403) {
      SG.toast(`Denied safely (HTTP 403): ${res.data.reason || 'HARDWARE_ACTUATION_DISABLED'}`, 'healthy');
    } else {
      SG.toast(`Unexpected status ${res.status}`, 'critical');
    }
  });

  // Bind theme and motion controls without inline onclick (strict CSP compliance)
  const curTheme = localStorage.getItem('sg_theme') || 'system';
  document.querySelectorAll('[data-theme-btn]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.themeBtn === curTheme);
    btn.addEventListener('click', () => {
      SG.applyTheme(btn.dataset.themeBtn);
      SG.toast(`Theme: ${btn.dataset.themeBtn}`, 'healthy');
    });
  });

  const curMotion = localStorage.getItem('sg_motion') || 'full';
  document.querySelectorAll('[data-motion-btn]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.motionBtn === curMotion);
    btn.addEventListener('click', () => {
      SG.applyMotion(btn.dataset.motionBtn);
      document.querySelectorAll('[data-motion-btn]').forEach((b) => b.classList.toggle('active', b === btn));
      SG.toast(`Animations: ${btn.dataset.motionBtn}`, 'healthy');
    });
  });

  const sel = document.getElementById('tz-select');
  if (sel) {
    sel.value = localStorage.getItem('sg_tz') || '';
    sel.addEventListener('change', () => {
      localStorage.setItem('sg_tz', sel.value);
      SG.toast('Timezone updated', 'healthy');
    });
  }

  const res = await SG.api('/web-api/health');
  const el = document.getElementById('set-health');
  if (el) {
    el.innerHTML = res.ok
      ? `<span class="pill pill-healthy">OK · schema v${res.data.schema_version}</span>`
      : '<span class="pill pill-critical">Offline</span>';
  }
});
