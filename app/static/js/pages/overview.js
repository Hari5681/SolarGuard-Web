document.addEventListener('DOMContentLoaded', () => {
  let activeMetric = 'power_w';
  let historyLimit = 60;
  let lastEvents = [];

  const METRIC_META = {
    power_w: { label: 'Production (W)', unit: 'W', expectedKey: 'expected_power_w' },
    energy_wh: { label: 'Energy (Wh)', unit: 'Wh', expectedKey: null },
    voltage_v: { label: 'Voltage (V)', unit: 'V', expectedKey: null },
    current_a: { label: 'Current (A)', unit: 'A', expectedKey: null },
    panel_temp_c: { label: 'Temperature (°C)', unit: '°C', expectedKey: null },
  };

  function renderSparkline(el, values) {
    if (!el || !values.length) { if (el) el.innerHTML = ''; return; }
    const w = 122, h = 48;
    const min = Math.min(...values);
    const max = Math.max(...values, min + 0.1);
    const pts = values.map((v, i) => {
      const x = values.length === 1 ? w / 2 : (i / (values.length - 1)) * (w - 8) + 4;
      const y = h - 6 - ((v - min) / (max - min)) * (h - 14);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const last = pts[pts.length - 1].split(',');
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%">
      <polyline class="chart-line-draw" points="${pts.join(' ')}" fill="none" stroke="var(--green)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="3.8" fill="var(--green)"/>
    </svg>`;
  }

  function renderMiniBars(el, values) {
    if (!el || !values.length) { if (el) el.innerHTML = ''; return; }
    const slice = values.slice(-14);
    const max = Math.max(...slice, 0.01);
    const w = 180, h = 34, bw = 8, gap = 4.5;
    const bars = slice.map((v, i) => {
      const bh = Math.max(4, (v / max) * (h - 4));
      return `<rect x="${(i * (bw + gap)).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw}" height="${bh.toFixed(1)}" rx="2.5" fill="var(--green)" opacity="0.65"/>`;
    }).join('');
    el.innerHTML = `<svg viewBox="0 0 ${Math.max(w, slice.length * (bw + gap))} ${h}" width="100%" height="100%">${bars}</svg>`;
  }

  function aggregateSeries(events) {
    // Group interleaved per-panel readings into chronological timestamp buckets
    // so Production/Sparkline show clean array-level totals (or means) without sawtooth jumps.
    const buckets = new Map();
    events.forEach((ev) => {
      const rawTs = ev.source_ts || ev.event_time || ev.recorded_at || ev.ts || ev._recorded_at || '';
      const key = rawTs ? String(rawTs).slice(0, 19) : `idx-${buckets.size}`;
      if (!buckets.has(key)) buckets.set(key, { ts: rawTs, panels: new Map() });
      const pid = ev.panel_id || ev.source_id || 'array';
      buckets.get(key).panels.set(pid, ev);
    });

    const out = [];
    Array.from(buckets.entries())
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
      .forEach(([, bucket]) => {
        const list = Array.from(bucket.panels.values());
        if (!list.length) return;
        const sumField = (k) => {
          const vals = list.map((x) => x[k]).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length ? vals.reduce((a, b) => a + b, 0) : null;
        };
        const avgField = (k) => {
          const vals = list.map((x) => x[k]).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        };
        out.push({
          ts: bucket.ts,
          panel_count: list.length,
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

  function formatShortTime(ts) {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      if (Number.isNaN(d.getTime())) return String(ts).slice(11, 16);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderMainChart() {
    const container = document.getElementById('overview-power-chart');
    if (!container) return;
    const meta = METRIC_META[activeMetric];
    document.getElementById('prod-chart-title').textContent = meta.label;
    if (!lastEvents.length) {
      container.innerHTML = '<div class="empty-state"><strong>No telemetry series yet</strong>Run a simulation or connect ESP32 hardware.</div>';
      return;
    }
    const pts = lastEvents.map((p) => ({
      ts: p.ts,
      actual: p[activeMetric],
      expected: meta.expectedKey ? p[meta.expectedKey] : null,
    })).filter((x) => x.actual !== null && x.actual !== undefined);

    if (!pts.length) {
      container.innerHTML = '<div class="empty-state"><strong>No valid samples for metric</strong></div>';
      return;
    }

    const w = container.clientWidth || 560;
    const h = container.clientHeight || 220;
    const hasExpected = pts.some((p) => p.expected != null);
    const pad = { top: 18, right: hasExpected ? 110 : 18, bottom: 28, left: 44 };
    const iw = Math.max(120, w - pad.left - pad.right);
    const ih = Math.max(80, h - pad.top - pad.bottom);

    const allVals = pts.flatMap((p) => [p.actual, p.expected]).filter((v) => v != null && Number.isFinite(v));
    const minRaw = Math.min(...allVals);
    const maxRaw = Math.max(...allVals);
    const minV = activeMetric === 'panel_temp_c' || activeMetric === 'voltage_v' ? Math.max(0, Math.floor(minRaw * 0.85)) : 0;
    const maxV = Math.max(minV + 1, maxRaw * 1.14);
    const span = maxV - minV;
    const xAt = (i) => pad.left + (pts.length === 1 ? iw / 2 : (i / (pts.length - 1)) * iw);
    const yAt = (v) => pad.top + ih - ((v - minV) / span) * ih;

    const aLine = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.actual).toFixed(1)}`);
    const eLine = pts.map((p, i) => (p.expected != null ? `${xAt(i).toFixed(1)},${yAt(p.expected).toFixed(1)}` : null)).filter(Boolean);

    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const y = (pad.top + ih * (1 - f)).toFixed(1);
      const val = minV + span * f;
      return `<line x1="${pad.left}" y1="${y}" x2="${pad.left + iw}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1"/>`
        + `<text x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10.5">${val.toFixed(meta.unit === 'Wh' || meta.unit === 'A' ? 2 : 0)}</text>`;
    }).join('');

    const tickCount = Math.min(5, pts.length);
    const xTicks = [];
    for (let t = 0; t < tickCount; t++) {
      const idx = tickCount === 1 ? 0 : Math.round((t / (tickCount - 1)) * (pts.length - 1));
      const lbl = formatShortTime(pts[idx].ts);
      if (lbl) {
        xTicks.push(`<text x="${xAt(idx).toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--text-faint)" font-size="10.5">${lbl}</text>`);
      }
    }

    const latestActual = pts[pts.length - 1].actual;
    const latestExpected = [...pts].reverse().find((p) => p.expected != null)?.expected;
    const legendX = pad.left + iw + 12;
    const legend = hasExpected ? `
      <g transform="translate(${legendX}, ${pad.top + 18})" font-size="11">
        <line x1="0" y1="0" x2="14" y2="0" stroke="var(--green)" stroke-width="2.4" stroke-linecap="round"/>
        <text x="19" y="4" fill="var(--text-muted)">Actual</text>
        <text x="19" y="19" fill="var(--text)" font-weight="700">${SG.fmtNum(latestActual, 1)} ${meta.unit}</text>
        <line x1="0" y1="38" x2="14" y2="38" stroke="var(--expected-line)" stroke-width="1.8" stroke-dasharray="4 3"/>
        <text x="19" y="42" fill="var(--text-muted)">Expected</text>
        <text x="19" y="57" fill="var(--text)" font-weight="700">${latestExpected != null ? SG.fmtNum(latestExpected, 1) + ' ' + meta.unit : '—'}</text>
      </g>` : '';

    const firstX = aLine[0].split(',')[0];
    const lastPt = aLine[aLine.length - 1].split(',');
    const baseY = (pad.top + ih).toFixed(1);
    const area = aLine.length > 1
      ? `<path d="M ${aLine.join(' L ')} L ${lastPt[0]},${baseY} L ${firstX},${baseY} Z" fill="url(#ovEcoGrad)"/>` : '';

    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="100%">
      <defs>
        <linearGradient id="ovEcoGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--green)" stop-opacity="0.30"/>
          <stop offset="100%" stop-color="var(--green)" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${grid}
      ${xTicks.join('')}
      ${area}
      ${eLine.length > 1 ? `<polyline points="${eLine.join(' ')}" fill="none" stroke="var(--expected-line)" stroke-width="1.8" stroke-dasharray="5 4" opacity="0.88"/>` : ''}
      ${aLine.length > 1 ? `<polyline class="chart-line-draw" points="${aLine.join(' ')}" fill="none" stroke="var(--green)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1"/>` : ''}
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="8" fill="none" stroke="var(--green)" stroke-width="1.5" opacity="0.45">
        <animate attributeName="r" values="4;12;4" dur="2.2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.7;0;0.7" dur="2.2s" repeatCount="indefinite"/>
      </circle>
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="4" fill="var(--green)"/>
      ${legend}
    </svg>`;
  }

  async function loadChart(origin) {
    const fetchLimit = Math.max(90, historyLimit * 3);
    const res = await SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=${fetchLimit}`);
    if (!res.ok) { lastEvents = []; renderMainChart(); return; }
    const raw = (res.data.events || []).slice().reverse().map((row) => {
      try {
        const parsed = JSON.parse(row.payload);
        parsed._recorded_at = row.event_time || row.recorded_at || row.ts || '';
        return parsed;
      } catch { return null; }
    }).filter((x) => x && x.quality === 'valid');

    lastEvents = aggregateSeries(raw).slice(-historyLimit);

    // Update KPI sparkline & energy mini-bars from aggregated array observations
    renderSparkline(document.getElementById('m-power-spark'), lastEvents.slice(-18).map((x) => Number(x.power_w) || 0));
    renderMiniBars(document.getElementById('m-energy-bars'), lastEvents.slice(-14).map((x) => Number(x.power_w) || 0));
    renderMainChart();
  }

  let lastStatusKey = '';
  let lastOriginLoaded = null;

  function setText(el, val) {
    if (!el) return;
    const s = String(val ?? '—');
    if (el.textContent !== s) el.textContent = s;
  }

  function renderStatus(s) {
    const origin = s.origin_filter || SG.getOrigin();
    const srcPill = document.getElementById('ov-source-pill');
    if (srcPill) {
      const lbl = origin === 'simulated' ? 'Simulation' : origin === 'device' ? 'Live Device' : 'Replay';
      setText(srcPill, lbl);
      const cls = 'pill ' + (origin === 'device' ? 'pill-healthy' : origin === 'simulated' ? 'pill-info' : 'pill-warning');
      if (srcPill.className !== cls) srcPill.className = cls;
    }

    let totalP = 0, totalE = 0, hasP = false, hasE = false;
    let healthyCount = 0;
    const perfList = [];

    ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
      const p = (s.panels || {})[pid];
      const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
      const rel = p && p.relative_performance != null ? Number(p.relative_performance) : null;
      const pct = rel != null ? Math.round(rel * 100) : null;
      const isHealthy = p && p.quality === 'valid' && (rel === null || rel >= 0.80);
      if (isHealthy) healthyCount += 1;
      if (rel != null) perfList.push(rel);

      const dot = document.getElementById(`hd-${pid}`);
      if (dot) {
        dot.className = 'health-dot ' + (!p ? '' : isHealthy ? 'healthy' : rel >= 0.50 ? 'inspect' : 'critical');
      }

      const card = document.querySelector(`[data-panel-card="${pid}"]`);
      if (card) {
        const badge = card.querySelector('[data-field="status-pill"]');
        if (!p) {
          badge.className = 'pill'; badge.textContent = 'No data';
        } else if (isHealthy) {
          badge.className = 'pill pill-healthy'; badge.textContent = 'Healthy';
        } else {
          badge.className = 'pill pill-warning'; badge.textContent = 'Inspect';
        }
        badge.title = `Connectivity: ${conn.status}`;
        card.querySelector('[data-field="power"]').textContent = p && p.power_w != null ? SG.fmtNum(p.power_w, 1) : '—';
        card.querySelector('[data-field="temp"]').textContent = p && p.panel_temp_c != null ? `${SG.fmtNum(p.panel_temp_c, 1)} °C` : '—';
        card.querySelector('[data-field="perf"]').textContent = pct != null ? `${pct}%` : '—';
        const bar = card.querySelector('[data-field="bar"]');
        bar.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
        bar.className = 'prog-fill' + (pct != null && pct < 50 ? ' crit' : pct != null && pct < 80 ? ' warn' : '');
      }
      if (p && p.power_w != null) { totalP += Number(p.power_w); hasP = true; }
      if (p && p.energy_wh != null) { totalE += Number(p.energy_wh); hasE = true; }
    });

    SGAnimate.animateValue(document.getElementById('m-total-power'), hasP ? totalP : null, 1);
    SGAnimate.animateValue(document.getElementById('m-total-energy'), hasE ? totalE : null, 2);

    // Performance ring
    const avgPerf = perfList.length ? (perfList.reduce((a, b) => a + b, 0) / perfList.length) : null;
    const ring = document.getElementById('m-perf-ring');
    const ringTxt = document.getElementById('m-perf-ring-txt');
    const perfBig = document.getElementById('m-perf-pct');
    if (avgPerf != null) {
      const pPct = Math.round(avgPerf * 100);
      const circ = 201.06;
      ring.style.strokeDashoffset = String(circ * (1 - Math.max(0, Math.min(1, avgPerf))));
      ringTxt.textContent = `${pPct}%`;
      perfBig.textContent = `${pPct}%`;
    } else {
      ring.style.strokeDashoffset = '201.06';
      ringTxt.textContent = '—';
      perfBig.textContent = '—';
    }
    document.getElementById('m-health-text').textContent = `${healthyCount} of 3 healthy`;

    // Robot & Warehouse card
    const r = s.robot;
    const d = s.dock;
    SGAnimate.animateValue(document.getElementById('ov-r-soc'), r ? r.battery_soc : null, 0);
    document.getElementById('ov-r-mission').textContent = r
      ? (r.target_panel ? `${r.state || 'Active'} ${r.target_panel}` : (r.state || 'Idle'))
      : 'Unknown';
    document.getElementById('ov-r-prog').style.width = r && r.target_panel ? '60%' : (r && r.state === 'docked' ? '100%' : '0%');
    document.getElementById('ov-d-status').textContent = d ? (d.contact_confirmed ? 'Ready' : 'Open') : 'Unknown';

    // Glide robot SVG strictly by observed backend state
    const sprite = document.getElementById('ov-robot-sprite');
    if (sprite) {
      const xMap = { 'SG-P01': 73, 'SG-P02': 155, 'SG-P03': 237 };
      const rx = (r && r.target_panel && r.state !== 'docked' && xMap[r.target_panel]) ? xMap[r.target_panel] : 256;
      sprite.setAttribute('transform', `translate(${rx}, 128)`);
    }

    // Faults card
    const faults = (s.faults || []).filter((f) => f.state !== 'resolved');
    document.getElementById('ov-fault-pill').textContent = `${faults.length} open`;
    if (faults.length) {
      const latest = faults[0];
      document.getElementById('ov-fault-text').textContent = `${latest.panel_id} — ${latest.code}`;
      document.getElementById('ov-fault-time').textContent = SG.fmtTime(latest.last_seen);
    } else {
      document.getElementById('ov-fault-text').textContent = 'No active alerts';
      document.getElementById('ov-fault-time').textContent = '';
    }

    // Cleaning queue & Before/after card (strictly from real backend sim_jobs)
    const jobs = ((s.simulation || {}).jobs) || [];
    if (jobs.length) {
      const j = jobs[0];
      document.getElementById('ov-cq-pill').textContent = j.state;
      document.getElementById('ov-cq-sub').textContent = `${j.panel_id} (${j.data_origin})`;
      const order = { requested: 0, accepted: 1, running: 2, returning: 3, verifying: 3, verified: 4, escalated: -1 };
      const idx = order[j.state] ?? 0;
      document.querySelectorAll('#ov-cq-stepper .cq-step').forEach((el, i) => {
        el.className = 'cq-step ' + (idx === -1 && i === 1 ? 'failed' : i < idx ? 'done' : i === idx ? 'active' : '');
      });
      if (j.before && j.after && j.before.expected_power_w > 0) {
        const bp = Math.round((j.before.power_w / j.before.expected_power_w) * 100);
        const ap = Math.round((j.after.power_w / j.after.expected_power_w) * 100);
        document.getElementById('ov-ba-wrap').innerHTML = `
          <div class="ba-col"><span class="ba-pct">${bp}%</span><div class="ba-bar" style="height:${Math.max(12, bp * 0.7)}px"></div><span class="ba-lbl">Before<br>(sim)</span></div>
          <div class="ba-col"><span class="ba-pct">${ap}%</span><div class="ba-bar ba-bar-after" style="height:${Math.max(12, ap * 0.7)}px"></div><span class="ba-lbl">After<br>(sim)</span></div>`;
      }
    }

    const statusKey = `${origin}|${(s.panels && JSON.stringify(s.panels)) || ''}|${(s.robot && s.robot.state) || ''}`;
    if (statusKey !== lastStatusKey || origin !== lastOriginLoaded) {
      lastStatusKey = statusKey;
      lastOriginLoaded = origin;
      loadChart(origin);
    }
  }

  // Metric tabs
  document.querySelectorAll('[data-metric-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-metric-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      activeMetric = btn.dataset.metricTab;
      renderMainChart();
    });
  });

  // Range pills
  document.querySelectorAll('[data-range-btn]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-range-btn]').forEach((b) => b.classList.toggle('active', b === btn));
      historyLimit = Number(btn.dataset.rangeBtn || 60);
      loadChart(SG.getOrigin());
    });
  });

  SGLive.subscribe(renderStatus);
  SGLive.startSSE(SG.getOrigin());
});
