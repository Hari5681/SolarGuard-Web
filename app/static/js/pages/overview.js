document.addEventListener('DOMContentLoaded', () => {
  async function loadChart(origin) {
    const res = await SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=60`);
    const chartEl = document.getElementById('overview-power-chart');
    if (!res.ok) {
      SGCharts.renderPowerComparison(chartEl, []);
      return;
    }
    const pts = (res.data.events || []).slice().reverse().map((row) => {
      try {
        const p = JSON.parse(row.payload);
        return { actual: p.power_w, expected: p.expected_power_w, panel: p.panel_id };
      } catch {
        return null;
      }
    }).filter((x) => x && x.actual !== null);
    SGCharts.renderPowerComparison(chartEl, pts);
  }

  function renderStatus(s) {
    const origin = s.origin_filter || SG.getOrigin();
    const banner = document.getElementById('origin-banner');
    if (banner) {
      if (origin === 'simulated') {
        banner.style.display = 'flex';
        banner.className = 'status-banner status-banner-info';
        banner.innerHTML = '<span><strong>Simulated data active</strong> — Displayed measurements are synthetic backend fixtures, not physical hardware readings.</span>';
      } else if (origin === 'replay') {
        banner.style.display = 'flex';
        banner.className = 'status-banner';
        banner.innerHTML = '<span><strong>Replay mode</strong> — Displaying historical replayed records.</span>';
      } else {
        banner.style.display = 'none';
      }
    }

    let totalP = 0, totalE = 0, hasP = false, hasE = false;
    ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
      const p = (s.panels || {})[pid];
      const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
      const card = document.querySelector(`[data-panel-card="${pid}"]`);
      if (card) {
        const badge = card.querySelector('[data-field="conn"]');
        badge.className = 'pill ' + (conn.status === 'online' ? 'pill-healthy' : conn.status === 'stale' ? 'pill-warning' : 'pill-critical');
        badge.textContent = conn.status;
        card.querySelector('[data-field="power"]').textContent = p && p.power_w != null ? SG.fmtNum(p.power_w, 2) : '—';
        card.querySelector('[data-field="vi"]').textContent = p && p.voltage_v != null ? `${SG.fmtNum(p.voltage_v, 2)} V · ${SG.fmtNum(p.current_a, 2)} A` : 'Unavailable';
        card.querySelector('[data-field="exp"]').textContent = p && p.expected_power_w != null ? `${SG.fmtNum(p.expected_power_w, 2)} W (${SG.fmtNum((p.relative_performance || 0) * 100, 0)}%)` : 'Unknown';
        card.querySelector('[data-field="tq"]').textContent = p ? `${p.panel_temp_c != null ? SG.fmtNum(p.panel_temp_c, 1) + ' °C' : 'N/A'} · ${p.quality}` : 'No data';
      }
      if (p && p.power_w != null) { totalP += Number(p.power_w); hasP = true; }
      if (p && p.energy_wh != null) { totalE += Number(p.energy_wh); hasE = true; }
    });

    SGAnimate.animateValue(document.getElementById('m-total-power'), hasP ? totalP : null, 2);
    SGAnimate.animateValue(document.getElementById('m-total-energy'), hasE ? totalE : null, 3);
    document.getElementById('m-power-meta').textContent = `Source: ${origin} · updated ${SG.fmtTime(s.now)}`;

    const faults = s.faults || [];
    const openCount = faults.filter((f) => f.state !== 'resolved').length;
    SGAnimate.animateValue(document.getElementById('m-fault-count'), openCount, 0);
    const alarm = origin === 'simulated' ? (s.simulated_alarm || {}) : (s.alarm || {});
    document.getElementById('m-alarm-meta').textContent = alarm.critical
      ? `CRITICAL (${alarm.critical_count || 1})`
      : alarm.warning_escalation ? 'Warning escalation (>3)' : 'No critical alarms';

    const r = s.robot;
    const d = s.dock;
    SGAnimate.animateValue(document.getElementById('m-robot-soc'), r ? r.battery_soc : null, 1);
    document.getElementById('m-robot-meta').textContent = d ? `Dock: ${d.contact_confirmed ? 'Confirmed' : 'Open'}` : 'Dock: Unknown';

    document.getElementById('ov-r-state').textContent = r ? r.state || 'Unknown' : 'Unknown';
    document.getElementById('ov-r-target').textContent = r && r.target_panel ? r.target_panel : 'None';
    document.getElementById('ov-r-pos').textContent = r ? String(r.position_valid) : 'Unknown';
    document.getElementById('ov-d-contact').textContent = d ? (d.contact_confirmed ? 'Confirmed' : 'Not confirmed') : 'Unknown';
    document.getElementById('ov-d-charge').textContent = d ? (d.charge_allowed ? 'Allowed' : 'Disabled') : 'Unknown';

    loadChart(origin);
  }

  SGLive.subscribe(renderStatus);
  SGLive.startSSE(SG.getOrigin());
});
