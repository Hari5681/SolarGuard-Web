document.addEventListener('DOMContentLoaded', () => {
  let activeMetric = 'power_w';
  let historyLimit = 60;
  let lastEvents = [];

  const METRIC_META = {
    power_w: { label: 'Power output (W)', unit: 'W', expectedKey: 'expected_power_w' },
    energy_wh: { label: 'Energy (Wh)', unit: 'Wh', expectedKey: null },
    voltage_v: { label: 'Mean voltage (V)', unit: 'V', expectedKey: null },
    current_a: { label: 'Mean current (A)', unit: 'A', expectedKey: null },
    panel_temp_c: { label: 'Mean temperature (°C)', unit: '°C', expectedKey: null },
  };

  function aggregateSeries(events) {
    const buckets = new Map();
    events.forEach((ev) => {
      const rawTs = ev.source_time_utc || ev.event_time || ev.recorded_at || ev.ts || ev._recorded_at || '';
      const key = Date.parse(rawTs);
      if (!Number.isFinite(key) || !['SG-P01', 'SG-P02', 'SG-P03'].includes(ev.panel_id)) return;
      if (!buckets.has(key)) buckets.set(key, { ts: rawTs, panels: new Map() });
      buckets.get(key).panels.set(ev.panel_id, ev);
    });
    const out = [];
    Array.from(buckets.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([, bucket]) => {
        const list = Array.from(bucket.panels.values());
        if (!list.length) return;
        const sumField = (k) => {
          const vals = list.map(x => x.quality === 'valid' ? x[k] : null).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length === 3 ? vals.reduce((a, b) => a + b, 0) : null;
        };
        const avgField = (k) => {
          const vals = list.map(x => x.quality === 'valid' ? x[k] : null).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length === 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        };
        out.push({
          ts: bucket.ts,
          power_w: sumField('power_w'),
          expected_power_w: sumField('expected_power_w'),
          energy_wh: sumField('energy_wh'),
          voltage_v: avgField('voltage_v'),
          current_a: avgField('current_a'),
          panel_temp_c: avgField('panel_temp_c'),
        });
      });
    return out;
  }

  const plot = document.getElementById('overview-power-chart');
  const fmtTime = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'UTC' });
  const fmtDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  function renderMainChart() {
    if (!plot) return;
    const meta = METRIC_META[activeMetric];
    setText(document.getElementById('prod-chart-title'), meta.label);
    const pts = lastEvents.map(p => ({
      time: Date.parse(p.ts), actual: p[activeMetric], expected: meta.expectedKey ? p[meta.expectedKey] : null,
    }));
    const values = pts.flatMap(p => [p.actual, p.expected]).filter(Number.isFinite);
    plot.replaceChildren();
    if (!values.length) {
      plot.innerHTML = '<div class="empty-state">—</div>';
      return;
    }
    const width = Math.max(260, plot.clientWidth || 620);
    const height = Math.max(210, plot.clientHeight || 240);
    const left = 48, right = width - 20, top = 34, bottom = height - 28;
    const lo = Math.min(...values), hi = Math.max(...values);
    const margin = Math.max(0.01, (hi - lo) * 0.15, Math.abs(hi) * 0.02);
    const min = lo - margin, max = hi + margin;
    const digits = Math.max(1, Math.ceil(-Math.log10((max - min) / 4)) + 1);
    const start = pts[0].time, end = pts.at(-1).time;
    const x = p => left + (right - left) * (end === start ? 0.5 : (p.time - start) / (end - start));
    const y = v => bottom - (bottom - top) * (v - min) / (max - min);
    const intervals = pts.slice(1).map((p, i) => p.time - pts[i].time).sort((a, b) => a - b);
    const cadence = intervals.length ? intervals[Math.floor((intervals.length - 1) / 2)] : 0;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-label', meta.label + ' over time, UTC');
    const grid = Array.from({ length: 5 }, (_, i) => {
      const v = min + (max - min) * i / 4;
      return `<path d="M${left} ${y(v)}H${right}" stroke="var(--chart-grid)"/>`
        + `<text x="42" y="${y(v) + 4}" text-anchor="end">${v.toFixed(digits)}</text>`;
    });
    const count = Math.min(pts.length, Math.max(2, Math.floor((right - left) / 88) + 1));
    for (let i = 0; i < count; i++) {
      const t = start + (end - start) * i / Math.max(1, count - 1);
      const label = end - start >= 86400000 ? fmtDate.format(t) : fmtTime.format(t);
      grid.push(`<text x="${x({ time: t })}" y="${bottom + 20}" text-anchor="middle">${label}</text>`);
    }

    function line(key, color, dash, r) {
      return pts.map((p, i) => {
        const v = p[key], prev = pts[i - 1];
        if (!Number.isFinite(v)) return '';
        const seg = prev && Number.isFinite(prev[key]) && (cadence === 0 || p.time - prev.time <= cadence * 1.5)
          ? `<path d="M${x(prev)} ${y(prev[key])}L${x(p)} ${y(v)}" stroke="${color}" stroke-width="${key === 'actual' ? 2.2 : 1.7}" stroke-dasharray="${dash}" fill="none"/>` : '';
        return seg + `<circle cx="${x(p)}" cy="${y(v)}" r="${r}" fill="${color}" stroke="var(--card)"/>`;
      }).join('');
    }
    svg.innerHTML = grid.join('')
      + (meta.expectedKey ? line('expected', 'var(--expected-line)', '5 4', 1.5) : '')
      + line('actual', 'var(--accent)', 'none', 3);

    const legend = document.createElement('div');
    legend.className = 'plot-key';
    legend.innerHTML = '<span>Actual</span>' + (meta.expectedKey ? '<span>Expected</span>' : '') + ' UTC';
    const cursor = document.createElement('output');
    cursor.hidden = true;
    plot.append(svg, legend, cursor);

    let index = pts.length - 1;
    function inspect(i) {
      index = i;
      const p = pts[i];
      const reading = v => Number.isFinite(v) ? `${SG.fmtNum(v, meta.unit === 'Wh' ? 3 : 2)} ${meta.unit}` : '—';
      cursor.textContent = new Date(p.time).toISOString().slice(0, 19).replace('T', ' ') + ' UTC\nActual    ' + reading(p.actual)
        + (meta.expectedKey ? '\nExpected  ' + reading(p.expected) : '');
      cursor.hidden = false;
      cursor.style.left = Math.max(0, Math.min(width - cursor.offsetWidth, x(p) - cursor.offsetWidth / 2)) + 'px';
    }
    const point = e => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      inspect(pts.reduce((best, p, i) => Math.abs(x(p) - px) < Math.abs(x(pts[best]) - px) ? i : best, 0));
    };
    svg.onpointermove = svg.onpointerdown = point;
    svg.onpointerleave = () => { cursor.hidden = true; };
    svg.setAttribute('tabindex', '0');
    svg.onfocus = () => inspect(index);
    svg.onblur = () => { cursor.hidden = true; };
    svg.onkeydown = e => {
      if (e.key === 'Escape') cursor.hidden = true;
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        inspect(Math.max(0, Math.min(pts.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1))));
      }
    };
  }

  if (plot) new ResizeObserver(() => { if (lastEvents.length) renderMainChart(); }).observe(plot);

  let run, request = 0;
  let lastStatusKey = '';
  let lastOriginLoaded = null;

  function setText(el, val) {
    if (!el) return;
    const s = String(val ?? '—');
    if (el.textContent !== s) el.textContent = s;
  }

  async function loadChart(origin) {
    const id = ++request;
    const res = await SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=${historyLimit * 3}`);
    if (id !== request) return;
    if (!res.ok) { lastEvents = []; renderMainChart(); return; }
    const raw = (res.data.events || []).slice().reverse().map((row) => {
      try {
        const parsed = JSON.parse(row.payload);
        parsed._recorded_at = row.event_time || row.recorded_at || row.ts || '';
        return parsed;
      } catch { return null; }
    }).filter((x) => x && x.data_origin === origin && (origin !== 'simulated' || (run && x.sim_run_id === run)));
    lastEvents = aggregateSeries(raw).slice(-historyLimit);
    renderMainChart();
  }

  async function loadWarehouseAndVoice(origin) {
    const [wRes, aRes] = await Promise.all([
      SG.api(`/web-api/warehouse/alert-state?origin=${encodeURIComponent(origin)}`),
      SG.api(`/web-api/alerts?origin=${encodeURIComponent(origin)}`),
    ]);
    if (wRes.ok) {
      const w = wRes.data;
      const dot = document.getElementById('ov-wh-led');
      if (dot && w.rgb_led?.rgb) {
        dot.style.background = `rgb(${w.rgb_led.rgb.join(',')})`;
      }
      setText(document.getElementById('ov-wh-oled'), w.oled_line1 || 'SOLARGUARD OK');
      setText(document.getElementById('ov-wh-buzz'), w.hardware_alarm_allowed ? w.buzzer_pattern : 'muted');
    }
    if (aRes.ok) {
      const vt = document.getElementById('ov-voice-toggle');
      if (vt) vt.checked = Boolean(aRes.data.voice?.voice_enabled);
    }
  }

  function renderStatus(s) {
    const origin = s.origin_filter || SG.getOrigin();
    if (run !== s.activeRun) {
      lastEvents = [];
      renderMainChart();
    }
    run = s.activeRun;

    const latest = Object.values(s.panels || {}).map(p => p?.received_at).filter(Boolean).sort().pop();
    setText(document.getElementById('snapshot'), latest ? 'Updated ' + SG.fmtTime(latest) : '—');

    let totalP = 0, totalExp = 0, totalE = 0, hasP = 0, hasExp = 0, hasE = 0, healthyCnt = 0;
    const perfList = [];

    ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
      const p = (s.panels || {})[pid];
      const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
      const rel = p && p.relative_performance != null ? Number(p.relative_performance) : null;
      const pct = rel != null ? Number((rel * 100).toFixed(1)) : null;
      const isHealthy = p && p.quality === 'valid' && (rel === null || rel >= 0.80);
      if (isHealthy) healthyCnt++;
      if (rel != null && p.quality === 'valid') perfList.push(rel);

      setText(document.getElementById('topo-p' + pid.at(-1) + '-sub'), p?.power_w == null ? '—' : SG.fmtNum(p.power_w, 2) + ' W');
      const card = document.querySelector(`[data-panel-card="${pid}"]`);
      if (card) {
        const badge = card.querySelector('[data-field="status-pill"]');
        if (!p) {
          badge.className = 'pill'; badge.textContent = '—';
        } else if (conn.status !== 'online') {
          badge.className = 'pill pill-warning'; badge.textContent = conn.status;
        } else if (isHealthy) {
          badge.className = 'pill pill-healthy'; badge.textContent = 'Healthy';
        } else {
          badge.className = 'pill pill-warning'; badge.textContent = 'Inspect';
        }
        setText(card.querySelector('[data-field="power"]'), p?.power_w != null ? SG.fmtNum(p.power_w, 2) : '—');
        const metaParts = [];
        if (p?.voltage_v != null) metaParts.push(`${SG.fmtNum(p.voltage_v, 2)} V`);
        if (p?.current_a != null) metaParts.push(`${SG.fmtNum(p.current_a, 2)} A`);
        if (p?.panel_temp_c != null) metaParts.push(`${SG.fmtNum(p.panel_temp_c, 1)} °C`);
        setText(card.querySelector('[data-field="meta"]'), metaParts.length ? metaParts.join(' · ') : '—');
        setText(card.querySelector('[data-field="perf"]'), pct != null ? `${pct}%` : '—');
        const bar = card.querySelector('[data-field="bar"]');
        bar.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
        bar.className = 'prog-fill' + (pct != null && pct < 80 ? ' warn' : '');
      }
      if (p?.quality === 'valid' && p.power_w != null) { totalP += Number(p.power_w); hasP++; }
      if (p?.quality === 'valid' && p.expected_power_w != null) { totalExp += Number(p.expected_power_w); hasExp++; }
      if (p?.quality === 'valid' && p.energy_wh != null) { totalE += Number(p.energy_wh); hasE++; }
    });

    SGAnimate.animateValue(document.getElementById('m-total-power'), hasP === 3 ? totalP : null, 2);
    setText(document.getElementById('m-power-sub'), hasExp === 3 ? `Expected ${SG.fmtNum(totalExp, 2)} W` : '—');
    SGAnimate.animateValue(document.getElementById('m-total-energy'), hasE === 3 ? totalE : null, 3);
    const avgPerf = perfList.length === 3 ? perfList.reduce((a, b) => a + b, 0) / 3 : null;
    setText(document.getElementById('m-perf-pct'), avgPerf == null ? '—' : SG.fmtNum(avgPerf * 100, 1) + '%');
    setText(document.getElementById('m-health-sub'), hasP ? `${healthyCnt} of 3 healthy` : '—');

    const donutEl = document.getElementById('ov-panel-donut');
    if (donutEl && window.SGCharts?.renderDonut) {
      const colors = { 'SG-P01': 'var(--blue)', 'SG-P02': 'var(--teal)', 'SG-P03': '#6366F1' };
      const slices = ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => {
        const p = (s.panels || {})[pid];
        return {
          label: pid.slice(-3),
          value: p?.quality === 'valid' && p.power_w != null ? Number(p.power_w) : 0,
          color: colors[pid],
        };
      });
      SGCharts.renderDonut(donutEl, slices, {
        size: 146,
        stroke: 17,
        unit: 'W',
        digits: 2,
        centerLabel: 'Array power',
        emptyText: 'No valid live readings',
        ariaLabel: 'Live power contribution by solar panel',
      });
    }

    const r = s.robot;
    const robotLive = s.connectivity?.robot?.status === 'online';
    setText(document.getElementById('battery'), r?.battery_soc == null ? '—' : SG.fmtNum(r.battery_soc, 0) + '%');
    setText(document.getElementById('m-robot-sub'), r?.state ? (robotLive ? r.state : `${r.state} (last)`) : '—');
    setText(document.getElementById('ov-target'), r?.target_panel || '—');
    setText(document.getElementById('ov-r-mission'), robotLive ? r?.state : r?.state ? `${r.state} (last)` : '—');
    const rawCharger = s.dock?.charger_status ? s.dock.charger_status.replaceAll('simulated_', '').replaceAll('SIMULATED_', '').replaceAll('_', ' ').toLowerCase() : null;
    const dockLabel = s.atDock ? 'Docked'
      : s.connectivity?.dock?.status === 'online' ? (rawCharger ? rawCharger[0].toUpperCase() + rawCharger.slice(1) : 'Online')
      : (s.connectivity?.dock?.status ? s.connectivity.dock.status[0].toUpperCase() + s.connectivity.dock.status.slice(1) : '—');
    setText(document.getElementById('ov-d-status'), dockLabel);

    const sprite = document.getElementById('ov-robot-sprite');
    if (sprite) sprite.setAttribute('visibility', s.atDock ? 'visible' : 'hidden');
    setText(document.getElementById('map-location'), s.atDock ? 'Dock confirmed' : 'Location unconfirmed');

    // AI inspection summary
    const v = origin === 'simulated' && (!run || s.vision?.sim_run_id !== run) ? null : s.vision;
    const aiBadge = document.getElementById('ov-ai-badge');
    if (aiBadge) {
      aiBadge.textContent = v?.class ? v.class.replaceAll('_', ' ') : 'No model';
      aiBadge.className = 'pill ' + (v?.class === 'visible_soiling' ? 'pill-warning' : v?.class === 'apparently_clean' ? 'pill-healthy' : 'pill-info');
    }
    setText(document.getElementById('ov-ai-text'),
      v ? [v.panel_id, v.model_version === 'SIM-FIXTURE-NO-MODEL' ? 'Fixture label' : v.model_version].filter(Boolean).join(' · ')
        : 'NO_TRAINED_VISION_MODEL_INSTALLED');

    // Alerts / faults summary
    const faults = (s.faults || []).filter(f => f.state !== 'resolved').sort((a, b) =>
      Number(b.severity === 'critical') - Number(a.severity === 'critical') || Date.parse(b.last_seen) - Date.parse(a.last_seen));
    const fPill = document.getElementById('ov-fault-pill');
    if (fPill) {
      fPill.className = 'pill ' + (!faults.length ? 'pill-healthy' : faults[0].severity === 'critical' ? 'pill-critical' : 'pill-warning');
      fPill.textContent = `${faults.length} open`;
    }
    setText(document.getElementById('ov-fault-text'),
      faults.length ? `${faults[0].panel_id} — ${faults[0].code?.replaceAll('_', ' ').toLowerCase()}` : 'No active alerts');

    // Cleaning mission + inline before/after recovery
    const jobs = (s.simulation || {}).jobs || [];
    const stepper = document.getElementById('ov-cq-stepper');
    const baEl = document.getElementById('ov-ba-inline');
    if (!jobs.length) {
      setText(document.getElementById('ov-cq-pill'), 'Idle');
      setText(document.getElementById('ov-cq-sub'), r?.state ? `Last robot state · ${r.state}` : 'No active mission');
      if (stepper) stepper.style.display = 'none';
      if (baEl) baEl.hidden = true;
    } else {
      const j = jobs[0];
      setText(document.getElementById('ov-cq-pill'), j.state);
      setText(document.getElementById('ov-cq-sub'), `${j.panel_id} · ${j.data_origin}`);
      if (stepper) stepper.style.display = '';
      const order = { requested: 0, accepted: 1, running: 2, returning: 3, verifying: 3, verified: 4, escalated: -1 };
      const idx = order[j.state] ?? 0;
      document.querySelectorAll('#ov-cq-stepper .cq-step').forEach((el, i) => {
        el.className = 'cq-step ' + (idx === -1 && i === 1 ? 'failed' : i < idx ? 'done' : i === idx ? 'active' : '');
      });
      if (baEl && j.before?.power_w != null && j.after?.power_w != null && j.before.expected_power_w > 0 && j.after.expected_power_w > 0) {
        const bp = Math.round((j.before.power_w / j.before.expected_power_w) * 100);
        const ap = Math.round((j.after.power_w / j.after.expected_power_w) * 100);
        baEl.textContent = `Recovery: ${bp}% → ${ap}%`;
        baEl.hidden = false;
      } else if (baEl) {
        baEl.hidden = true;
      }
    }

    const statusKey = JSON.stringify([origin, run, Object.values(s.panels || {}).map(p => [p?.boot_id, p?.seq, p?.received_at])]);
    if (statusKey !== lastStatusKey || origin !== lastOriginLoaded) {
      lastStatusKey = statusKey;
      lastOriginLoaded = origin;
      loadChart(origin);
      loadWarehouseAndVoice(origin);
    }
  }

  document.getElementById('ov-voice-toggle')?.addEventListener('change', async (e) => {
    const r = await SG.api('/web-api/alerts/voice', { method: 'POST', json: { enabled: e.target.checked } });
    if (r.ok) SG.toast(`Voice ${r.data.voice_enabled ? 'enabled' : 'muted'}`, 'healthy');
  });

  document.querySelectorAll('[data-metric-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.metricTab === activeMetric) return;
      document.querySelectorAll('[data-metric-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      activeMetric = btn.dataset.metricTab;
      renderMainChart();
    });
  });

  document.getElementById('samples')?.addEventListener('change', e => {
    historyLimit = Number(e.target.value);
    if (lastOriginLoaded) loadChart(SG.getOrigin());
  });

  const demoBtn = document.getElementById('ov-demo-btn');
  let demoRunning = false;
  async function syncDemoBtn() {
    if (!demoBtn) return;
    if (SG.getOrigin() !== 'simulated') { demoBtn.hidden = true; return; }
    demoBtn.hidden = false;
    const r = await SG.api('/web-api/simulation/demo/status');
    if (!r.ok) return;
    demoRunning = Boolean(r.data.running);
    demoBtn.textContent = demoRunning ? 'Stop demo' : 'Start demo';
    demoBtn.classList.toggle('btn-primary', !demoRunning);
  }
  demoBtn?.addEventListener('click', async () => {
    demoBtn.disabled = true;
    const endpoint = demoRunning ? '/web-api/simulation/demo/stop' : '/web-api/simulation/demo/start';
    const body = demoRunning ? {} : { scenario: 'long_gradual_dust', policy: 'evidence_gated', seed: 42, interval_seconds: 2.0, loop: true, prime_steps: 4 };
    const r = await SG.api(endpoint, { method: 'POST', json: body });
    demoBtn.disabled = false;
    if (r.ok) {
      demoRunning = Boolean(r.data.running);
      demoBtn.textContent = demoRunning ? 'Stop demo' : 'Start demo';
      demoBtn.classList.toggle('btn-primary', !demoRunning);
      SG.toast(demoRunning ? `Auto demo running (${r.data.run_id})` : 'Auto demo stopped', 'healthy');
      SGLive.fetchOnce(SG.getOrigin());
    } else {
      SG.toast(r.data?.error || 'Demo control failed', 'critical');
    }
  });
  syncDemoBtn();

  SGLive.subscribe(renderStatus);
  SGLive.startSSE(SG.getOrigin());
});
