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

  // Lazy-loaded configurable AI & anomaly thresholds (SQLite v8)
  const THR_MAP = {
    'thr-low': 'low_perf_ratio',
    'thr-rec': 'recovery_perf_ratio',
    'thr-crit': 'critical_perf_ratio',
    'thr-light': 'min_light_threshold',
    'thr-pers': 'persistence_samples',
    'thr-temp': 'temp_warning_c',
    'thr-slope': 'decline_slope_threshold',
    'thr-win': 'cleaning_window_hours',
    'thr-rob': 'robot_energy_wh',
    'thr-bat': 'battery_reserve_pct',
  };
  let thrLoaded = false;

  async function loadThresholds(force = false) {
    if (thrLoaded && !force) return;
    thrLoaded = true;
    const pill = document.getElementById('thr-meta-pill');
    const res = await SG.apiCached('/web-api/analytics/thresholds', 5000);
    if (!res.ok) {
      if (pill) { pill.className = 'pill pill-critical'; pill.textContent = 'Unavailable'; }
      return;
    }
    const d = res.data;
    Object.entries(THR_MAP).forEach(([id, key]) => {
      const input = document.getElementById(id);
      if (input && d[key] != null) input.value = String(d[key]);
    });
    if (pill) {
      pill.className = 'pill pill-healthy';
      pill.textContent = d.updated_at ? `Updated ${SG.fmtTime(d.updated_at)}` : 'Defaults';
    }
  }

  document.getElementById('thr-reload-btn')?.addEventListener('click', () => loadThresholds(true));
  document.getElementById('thr-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {};
    Object.entries(THR_MAP).forEach(([id, key]) => {
      const raw = document.getElementById(id)?.value;
      payload[key] = key === 'persistence_samples' ? parseInt(raw, 10) : parseFloat(raw);
    });
    const res = await SG.api('/web-api/analytics/thresholds', { method: 'POST', json: payload });
    if (res.ok) {
      SG.toast('Thresholds saved', 'healthy');
      loadThresholds(true);
    } else {
      SG.toast(res.data?.error || 'Validation failed', 'critical');
    }
  });

  window.addEventListener('sg:tab-change', (e) => {
    if (e.detail?.tab === 'thresholds') loadThresholds(false);
  });
  if (document.querySelector('.tab-panel[data-tab-panel="thresholds"]')?.classList.contains('active')) {
    loadThresholds(false);
  }

  const res = await SG.api('/web-api/health');
  const el = document.getElementById('set-health');
  if (el) {
    el.innerHTML = res.ok
      ? `<span class="pill pill-healthy">OK · schema v${res.data.schema_version}</span>`
      : '<span class="pill pill-critical">Offline</span>';
  }
});
