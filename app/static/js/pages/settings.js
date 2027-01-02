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

  const [res, mqRes, thRes] = await Promise.all([
    SG.api('/web-api/health'),
    SG.api('/web-api/communication/mqtt-status'),
    SG.api('/web-api/analytics/thresholds'),
  ]);
  const el = document.getElementById('set-health');
  if (el) {
    el.innerHTML = res.ok
      ? `<span class="pill pill-healthy">OK · schema v${res.data.schema_version}</span>`
      : '<span class="pill pill-critical">Offline</span>';
  }
  const mqEl = document.getElementById('set-mqtt-status');
  if (mqEl) {
    mqEl.textContent = mqRes.ok
      ? (mqRes.data.paho_mqtt_installed ? `paho-mqtt ${mqRes.data.paho_mqtt_version} (disabled)` : 'Optional · not installed (HTTP REST active)')
      : '—';
  }
  if (thRes.ok) {
    const t = thRes.data;
    const setV = (id, v) => { const n = document.getElementById(id); if (n && v != null) n.value = v; };
    setV('th-low', t.low_perf_ratio);
    setV('th-rec', t.recovery_perf_ratio);
    setV('th-crit', t.critical_perf_ratio);
    setV('th-temp', t.temp_warning_c);
    setV('th-pers', t.persistence_samples);
    setV('th-res', t.battery_reserve_pct);
  }
  document.getElementById('set-thresholds-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await SG.api('/web-api/analytics/thresholds', {
      method: 'POST',
      json: {
        low_perf_ratio: Number(document.getElementById('th-low').value),
        recovery_perf_ratio: Number(document.getElementById('th-rec').value),
        critical_perf_ratio: Number(document.getElementById('th-crit').value),
        temp_warning_c: Number(document.getElementById('th-temp').value),
        persistence_samples: parseInt(document.getElementById('th-pers').value, 10),
        battery_reserve_pct: Number(document.getElementById('th-res').value),
      },
    });
    if (r.ok) SG.toast('Thresholds saved', 'healthy');
    else SG.toast(r.data.error || 'Failed to save thresholds', 'critical');
  });
});
