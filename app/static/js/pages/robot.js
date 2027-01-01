document.addEventListener('DOMContentLoaded', () => {
  let lastKey;
  async function activity(s) {
    const key = [s.activeRun, s.robot?.boot_id, s.robot?.seq].join('/');
    if (key === lastKey) return;
    lastKey = key;
    const el = document.getElementById('activity');
    const batChart = document.getElementById('rb-battery-chart');
    const timeline = document.getElementById('rb-mission-timeline');
    el.replaceChildren('—');
    if (!s.robot || (s.origin_filter === 'simulated' && !s.activeRun)) {
      if (batChart) batChart.innerHTML = '<div class="chart-empty">No battery readings recorded for this source.</div>';
      if (timeline) timeline.innerHTML = '<div class="chart-empty">No state transitions recorded yet.</div>';
      return;
    }
    const res = await SG.api('/web-api/history?type=robot.status&origin='+s.origin_filter+'&limit=100');
    if (!res.ok || key !== lastKey) return;
    const states = [];
    const batPts = [];
    for (const row of (res.data.events || []).reverse()) {
      const r = JSON.parse(row.payload);
      if (r.data_origin !== s.origin_filter || (s.activeRun && r.sim_run_id !== s.activeRun)) continue;
      if (r.battery_soc != null && Number.isFinite(Number(r.battery_soc))) {
        batPts.push({ ts: r.source_time_utc || row.event_time || row.recorded_at, value: Number(r.battery_soc) });
      }
      const prev = states.at(-1);
      if (prev?.state !== r.state || prev?.target_panel !== r.target_panel) states.push(r);
    }
    if (key !== lastKey) return;
    if (states.length) el.replaceChildren(...states.slice(-6).map(r => {
      const label = document.createElement('span');
      label.className = 'pill pill-info';
      label.textContent = [r.source_time_utc?.slice(11,19),r.state,r.target_panel].filter(Boolean).join(' · ');
      label.title = r.source_time_utc || '';
      return label;
    }));
    if (batChart && window.SGCharts?.renderLineTrend) {
      SGCharts.renderLineTrend(batChart, batPts.slice(-40), {
        unit: '%', digits: 0, minY: 0, maxY: 100, threshold: 25,
        color: 'var(--teal)', height: 150, label: 'Battery SOC (%) · dashed reserve 25%',
        emptyText: 'Battery SOC not reported by current robot node.',
      });
    }
    if (timeline) {
      if (!states.length) {
        timeline.innerHTML = '<div class="chart-empty">No state transitions recorded yet.</div>';
      } else {
        timeline.innerHTML = states.slice(-10).reverse().map((r) => {
          const ts = r.source_time_utc ? SG.esc(r.source_time_utc.slice(11, 19)) : '—';
          const warn = r.obstacle ? '<span class="pill pill-warning">obstacle</span>' : r.tilt_warning ? '<span class="pill pill-critical">tilt</span>' : '';
          const soc = r.battery_soc != null ? `<span class="tabular muted">${SG.fmtNum(r.battery_soc, 0)}%</span>` : '';
          return `<div class="timeline-item">
            <span class="timeline-time">${ts}</span>
            <div class="timeline-meta"><span class="pill pill-info">${SG.esc(r.state || 'unknown')}</span>${r.target_panel ? `<strong>${SG.esc(r.target_panel)}</strong>` : ''}${warn}</div>
            <span>${soc}</span>
          </div>`;
        }).join('');
      }
    }
  }

  function setPill(id, text, kind) {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = 'pill' + (kind ? ` pill-${kind}` : '');
    if (el.textContent !== text) el.textContent = text;
  }

  function connKind(status) {
    if (status === 'online') return 'healthy';
    if (status === 'stale') return 'warning';
    return 'critical';
  }

  function connLabel(status) {
    if (status === 'online') return 'Online';
    if (status === 'stale') return 'Stale';
    if (status === 'offline') return 'Offline';
    return 'Unknown';
  }

  function fmtMetric(val, unit, digits = 1, hasRobot = false) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) {
      return hasRobot ? 'Unavailable' : '—';
    }
    return `${SG.fmtNum(val, digits)} ${unit}`;
  }

  function renderFaults(r) {
    const el = document.getElementById('rb-sensor-faults');
    if (!el) return;
    if (!r) {
      el.textContent = '—';
      return;
    }
    const codes = Array.isArray(r.reason_codes) ? r.reason_codes : [];
    const faultCodes = codes.filter((c) => c !== 'MOTORS_DISABLED' && c !== 'OBSTACLE_DETECTED' && c !== 'EXCESSIVE_TILT');
    if (r.mpu6050_ok === false && !faultCodes.some((c) => c.includes('MPU'))) faultCodes.push('MPU6050_UNAVAILABLE');
    if (r.hcsr04_ok === false && !faultCodes.some((c) => c.includes('HCSR04'))) faultCodes.push('HCSR04_UNAVAILABLE');
    const nodes = [];
    if (r.sensor_fault === true && !faultCodes.length) faultCodes.push('SENSOR_FAULT');
    if (faultCodes.length) {
      faultCodes.forEach((code) => {
        const span = document.createElement('span');
        span.className = 'pill pill-critical';
        span.textContent = code.replaceAll('_', ' ');
        nodes.push(span);
      });
      el.replaceChildren(...nodes);
      el.style.display = 'inline-flex';
      el.style.gap = '4px';
      el.style.flexWrap = 'wrap';
      el.style.justifyContent = 'flex-end';
    } else if (r.mpu6050_ok === true && r.hcsr04_ok === true) {
      const span = document.createElement('span');
      span.className = 'pill pill-healthy';
      span.textContent = 'None';
      el.replaceChildren(span);
    } else {
      el.textContent = r.sensor_fault === false ? 'None' : 'Unavailable';
    }
  }

  function render(s) {
    activity(s);
    const r = s.robot, d = s.dock;
    const origin = s.origin_filter || SG.getOrigin();
    const isRealDevice = origin === 'device' && r?.data_origin === 'device';
    const conn = s.connectivity?.robot || { status: 'offline', age_s: null };
    const show = (id, value) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== String(value ?? '—')) el.textContent = value ?? '—';
    };
    const flag = (v, yes, no) => v == null ? '—' : v ? yes : no;
    ['SG-P01','SG-P02','SG-P03'].forEach((pid,i) => {
      const w = s.panels?.[pid]?.power_w;
      show(`topo-p${i+1}-sub`, w == null ? '—' : SG.fmtNum(w,2)+' W');
    });

    const originText = origin === 'device' ? 'Real device' : origin === 'simulated' ? 'Simulated data' : 'Replay data';
    setPill('rb-origin-pill', originText, origin === 'device' ? 'healthy' : 'info');
    setPill('rb-conn-pill', connLabel(conn.status), connKind(conn.status));
    setPill('rb-quality-pill', r?.quality ? `Quality: ${r.quality}` : 'No telemetry', r?.quality === 'valid' ? 'healthy' : r?.quality === 'invalid' ? 'critical' : '');

    const ageStr = conn.age_s == null ? '' : ` (${SG.fmtNum(conn.age_s, 0)}s ago)`;
    const clockNote = r?.time_quality === 'unsynced' ? ' · device clock unsynced' : '';
    show('rb-conn-text', `${connLabel(conn.status)}${ageStr}`);
    show('rb-last-update', r?.received_at ? `${SG.fmtTime(r.received_at)}${clockNote}` : 'Never received');
    show('site-age', [connLabel(conn.status), r?.received_at && SG.fmtTime(r.received_at)].filter(Boolean).join(' · ') || '—');

    if (origin === 'simulated') {
      show('rb-source-note', 'Simulated source selected — not real hardware measurements');
    } else if (origin === 'replay') {
      show('rb-source-note', 'Replay source selected — historical playback, not live hardware');
    } else if (isRealDevice) {
      show('rb-source-note', `Live SG-ROBOT telemetry · motors disabled`);
    } else {
      show('rb-source-note', 'No real hardware telemetry received yet');
    }

    show('rb-state', r?.state);
    show('rb-target', r?.target_panel);
    show('rb-soc', r?.battery_soc == null ? 'Unavailable' : r.battery_soc+'%');
    show('rb-pos', s.atDock ? 'Warehouse' : '—');
    show('rb-safety', flag(r?.obstacle,'Detected','Clear')+' / '+flag(r?.stop_active,'Active','Inactive'));

    // Phase 02 real hardware sensor readouts (never substitute 0 for missing/faulted readings)
    show('rb-distance', fmtMetric(r?.distance_cm, 'cm', 1, Boolean(r)));
    show('rb-roll', fmtMetric(r?.roll_deg, '°', 1, Boolean(r)));
    show('rb-pitch', fmtMetric(r?.pitch_deg, '°', 1, Boolean(r)));

    const obsFlag = r?.obstacle_warning ?? r?.obstacle;
    const obsEl = document.getElementById('rb-obstacle-warn');
    if (obsEl) {
      if (!r || obsFlag == null) obsEl.textContent = r ? 'Unavailable' : '—';
      else {
        const sp = document.createElement('span');
        sp.className = 'pill ' + (obsFlag ? 'pill-warning' : 'pill-healthy');
        sp.textContent = obsFlag ? 'Warning: Obstacle detected' : 'Clear';
        obsEl.replaceChildren(sp);
      }
    }

    const tiltEl = document.getElementById('rb-tilt-warn');
    if (tiltEl) {
      if (!r || r.tilt_warning == null) tiltEl.textContent = r ? 'Unavailable' : '—';
      else {
        const sp = document.createElement('span');
        sp.className = 'pill ' + (r.tilt_warning ? 'pill-critical' : 'pill-healthy');
        sp.textContent = r.tilt_warning ? 'Warning: Excessive tilt' : 'Safe';
        tiltEl.replaceChildren(sp);
      }
    }

    renderFaults(r);

    show('dk-contact', flag(d?.contact_confirmed,'Confirmed','Open'));
    show('dk-motion', flag(d?.motion_disabled,'Yes','No'));
    show('dk-charge', flag(d?.charge_allowed,'Allowed','Disabled'));
    show('dk-status', d?.charger_status?.replaceAll('_',' ').toLowerCase());
    document.getElementById('topo-robot').setAttribute('visibility', s.atDock ? 'visible' : 'hidden');
    show('topo-robot-label', s.atDock ? 'Dock confirmed' : 'Location unconfirmed');
  }

  SGLive.subscribe(render);
  SGLive.startSSE(SG.getOrigin());
});
