document.addEventListener('DOMContentLoaded', () => {
  const tabs = [...document.querySelectorAll('[data-tab]')];
  let selected = new URLSearchParams(location.search).get('panel');
  const initial = tabs.find(t => t.dataset.tab === selected) || tabs[0];
  selected = initial.dataset.tab;
  initial.click();

  const PANEL_COLORS = { 'SG-P01': 'var(--p1)', 'SG-P02': 'var(--p2)', 'SG-P03': 'var(--p3)' };
  const METRIC_META = {
    power_w: { label: 'Power', unit: 'W', digits: 2, expected: true },
    energy_wh: { label: 'Energy', unit: 'Wh', digits: 3, expected: false },
    voltage_v: { label: 'Voltage', unit: 'V', digits: 2, expected: false },
    current_a: { label: 'Current', unit: 'A', digits: 3, expected: false },
    panel_temp_c: { label: 'Temperature', unit: '°C', digits: 1, expected: false },
  };
  const fmtTime = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'UTC' });
  const fmtDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

  let events = [], run, activeMetric = 'power_w', periodLimit = 60, resizeRaf = 0;
  tabs.forEach(t => t.addEventListener('click', () => {
    selected = t.dataset.tab;
    history.replaceState(null, '', '?panel=' + selected);
    renderHistory();
  }));
  document.getElementById('panel-metric')?.addEventListener('change', (e) => {
    activeMetric = e.target.value;
    renderHistory();
  });
  document.getElementById('panel-period')?.addEventListener('change', (e) => {
    periodLimit = Number(e.target.value || 60);
    load();
  });

  async function load() {
    const origin = SG.getOrigin();
    const fetchLimit = Math.min(600, periodLimit * 3);
    const [stRes, histRes] = await Promise.all([
      SG.apiCached(`/web-api/status?origin=${encodeURIComponent(origin)}`, 3000),
      SG.apiCached(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=${fetchLimit}`, 3000),
    ]);
    if (stRes.ok) {
      const s = stRes.data;
      run = Object.fromEntries(Object.entries(s.panels || {}).map(([id, p]) => [id, p?.sim_run_id]));
      ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
        const p = (s.panels || {})[pid];
        const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
        const el = document.getElementById(`array-panel-${pid}`);
        if (!el) return;
        if (!p) {
          el.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><strong>No ${SG.esc(origin)} telemetry for ${pid}</strong>—</div>`;
          return;
        }
        const pct = p.relative_performance == null ? null : p.relative_performance * 100;
        const gauge = window.SGCharts?.renderRadialGauge ? SGCharts.renderRadialGauge(pct, { size: 54, stroke: 6 }) : '';
        el.innerHTML = `
          <div>
            <div class="panel-diag-head">
              ${gauge}
              <div>
                <strong style="font-size:15px">${pid}</strong>
                <div style="margin-top:3px"><span class="pill ${conn.status === 'online' ? 'pill-healthy' : conn.status === 'stale' ? 'pill-warning' : 'pill-critical'}">${SG.esc(conn.status)}</span></div>
              </div>
            </div>
            <div class="kv-row"><span class="kv-key">Voltage</span><span class="kv-val">${SG.fmtNum(p.voltage_v, 3)} V</span></div>
            <div class="kv-row"><span class="kv-key">Current</span><span class="kv-val">${SG.fmtNum(p.current_a, 4)} A</span></div>
            <div class="kv-row"><span class="kv-key">Power</span><span class="kv-val">${SG.fmtNum(p.power_w, 3)} W</span></div>
            <div class="kv-row"><span class="kv-key">Performance</span><span class="kv-val">${pct == null ? '—' : SG.fmtNum(pct, 1) + '%'}</span></div>
            <div class="kv-row"><span class="kv-key">Expected power</span><span class="kv-val">${SG.fmtNum(p.expected_power_w, 3)} W</span></div>
          </div>
          <div>
            <div class="kv-row"><span class="kv-key">Accumulated energy</span><span class="kv-val">${SG.fmtNum(p.energy_wh, 4)} Wh</span></div>
            <div class="kv-row"><span class="kv-key">Panel temperature</span><span class="kv-val">${p.panel_temp_c != null ? SG.fmtNum(p.panel_temp_c, 2) + ' °C' : '—'}</span></div>
            <div class="kv-row"><span class="kv-key">Light reference</span><span class="kv-val">${p.reference_light_value != null ? `${SG.fmtNum(p.reference_light_value, 3)} (${SG.esc(p.reference_light_unit || 'relative')})` : '—'}</span></div>
            <div class="kv-row"><span class="kv-key">Quality / Calibration</span><span class="kv-val">${SG.esc(p.quality)} · ${SG.esc(p.calibration_id || '—')}</span></div>
            <div class="kv-row"><span class="kv-key">Received at</span><span class="kv-val">${SG.fmtTime(p.received_at)}</span></div>
          </div>`;
      });
    }
    events = histRes.ok ? histRes.data.events || [] : [];
    renderHistory();
  }

  function renderPanelChart(graph, rows) {
    graph.replaceChildren();
    graph.dataset.panel = selected;
    const meta = METRIC_META[activeMetric] || METRIC_META.power_w;
    const sub = document.getElementById('panel-chart-sub');
    if (sub) sub.textContent = `${meta.label} (${meta.unit}) · interactive UTC series`;
    const pts = rows
      .map(r => {
        const ts = Date.parse(r.reading.source_time_utc || r.received_at);
        const valid = r.reading.quality === 'valid';
        const rawActual = r.reading[activeMetric];
        const rawExp = meta.expected ? r.reading.expected_power_w : null;
        return {
          time: ts,
          actual: valid && rawActual != null && Number.isFinite(Number(rawActual)) ? Number(rawActual) : null,
          expected: valid && rawExp != null && Number.isFinite(Number(rawExp)) ? Number(rawExp) : null,
        };
      })
      .filter(p => Number.isFinite(p.time))
      .sort((a, b) => a.time - b.time)
      .slice(-periodLimit);

    const vals = pts.flatMap(p => [p.actual, p.expected]).filter(Number.isFinite);
    if (!vals.length) {
      graph.innerHTML = '<div class="empty-state">No valid readings for selected period</div>';
      return;
    }

    const width = Math.max(260, graph.clientWidth || 680);
    const height = 210;
    const left = 48, right = width - 20, top = 32, bottom = height - 28;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const pad = Math.max(0.05, (hi - lo) * 0.18, Math.abs(hi) * 0.04);
    const min = activeMetric === 'panel_temp_c' ? lo - pad : Math.max(0, lo - pad);
    const max = hi + pad;
    const digits = Math.max(1, Math.ceil(-Math.log10(Math.max(0.01, (max - min) / 4))) + 1);
    const start = pts[0].time, end = pts.at(-1).time;
    const x = p => left + (right - left) * (end === start ? 0.5 : (p.time - start) / (end - start));
    const y = v => bottom - (bottom - top) * (v - min) / (max - min);
    const intervals = pts.slice(1).map((p, i) => p.time - pts[i].time).sort((a, b) => a - b);
    const cadence = intervals.length ? intervals[Math.floor((intervals.length - 1) / 2)] : 0;
    const color = PANEL_COLORS[selected] || 'var(--accent)';

    const grid = Array.from({ length: 5 }, (_, i) => {
      const v = min + (max - min) * i / 4;
      return `<path d="M${left} ${y(v)}H${right}" stroke="var(--chart-grid)"/>`
        + `<text x="42" y="${y(v) + 4}" text-anchor="end">${v.toFixed(digits)}</text>`;
    });
    const tickCount = Math.min(pts.length, Math.max(2, Math.floor((right - left) / 96) + 1));
    for (let i = 0; i < tickCount; i++) {
      const t = start + (end - start) * i / Math.max(1, tickCount - 1);
      const lbl = end - start >= 86400000 ? fmtDate.format(t) : fmtTime.format(t);
      grid.push(`<text x="${x({ time: t })}" y="${bottom + 20}" text-anchor="middle">${lbl}</text>`);
    }

    const drawSeries = (key, stroke, dash, radius) => {
      let d = '';
      const dots = [];
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i], v = p[key], prev = pts[i - 1];
        if (!Number.isFinite(v)) continue;
        const cont = prev && Number.isFinite(prev[key]) && (cadence === 0 || p.time - prev.time <= cadence * 1.5);
        d += `${cont ? 'L' : 'M'}${x(p).toFixed(1)} ${y(v).toFixed(1)}`;
        dots.push(`<circle cx="${x(p).toFixed(1)}" cy="${y(v).toFixed(1)}" r="${radius}" fill="${stroke}"/>`);
      }
      return (d ? `<path d="${d}" stroke="${stroke}" stroke-width="${key === 'actual' ? 2.2 : 1.7}" stroke-dasharray="${dash}" fill="none"/>` : '') + dots.join('');
    };

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-label', `${selected} ${meta.label} in ${meta.unit} over UTC time`);
    svg.innerHTML = grid.join('')
      + (meta.expected ? drawSeries('expected', 'var(--expected-line)', '5 4', 1.5) : '')
      + drawSeries('actual', color, 'none', 2.8);

    const legend = document.createElement('div');
    legend.className = 'plot-key';
    legend.innerHTML = `<span style="--line-color:${color}">${selected} ${meta.label} (${meta.unit})</span>${meta.expected ? '<span>Expected (W)</span>' : ''} UTC`;

    const cursor = document.createElement('output');
    cursor.hidden = true;
    graph.append(svg, legend, cursor);

    let index = pts.length - 1;
    function inspect(i) {
      index = i;
      const p = pts[i];
      const fmt = v => Number.isFinite(v) ? `${SG.fmtNum(v, meta.digits)} ${meta.unit}` : '—';
      cursor.textContent = `${new Date(p.time).toISOString().slice(0, 19).replace('T', ' ')} UTC\n${meta.label}  ${fmt(p.actual)}`
        + (meta.expected ? `\nExpected  ${fmt(p.expected)}` : '');
      cursor.hidden = false;
      cursor.style.left = Math.max(0, Math.min(width - cursor.offsetWidth, x(p) - cursor.offsetWidth / 2)) + 'px';
    }
    const onPtr = e => {
      const px = e.clientX - svg.getBoundingClientRect().left;
      inspect(pts.reduce((best, p, i) => Math.abs(x(p) - px) < Math.abs(x(pts[best]) - px) ? i : best, 0));
    };
    svg.onpointermove = svg.onpointerdown = onPtr;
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

  function renderHistory() {
    const rows = events
      .map(row => ({ ...row, reading: JSON.parse(row.payload) }))
      .filter(row => row.reading.panel_id === selected && (SG.getOrigin() !== 'simulated' || (run?.[selected] && row.reading.sim_run_id === run[selected])));
    const graph = document.getElementById('panel-history');
    if (graph) renderPanelChart(graph, rows);
    const tbody = document.getElementById('array-history-body');
    if (rows.length) {
      tbody.innerHTML = rows.slice(0, 40).map((row) => {
        const p = row.reading;
        return `<tr>
          <td>${SG.fmtTime(p.source_time_utc || row.received_at)}</td><td><strong>${SG.esc(p.panel_id)}</strong></td>
          <td>${SG.fmtNum(p.voltage_v, 2)}</td><td>${SG.fmtNum(p.current_a, 3)}</td>
          <td>${SG.fmtNum(p.power_w, 2)}</td><td>${SG.fmtNum(p.expected_power_w, 2)}</td>
          <td>${p.panel_temp_c != null ? SG.fmtNum(p.panel_temp_c, 1) + '°C' : '—'}</td>
          <td><span class="pill ${p.quality === 'valid' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(p.quality)}</span></td>
        </tr>`;
      }).join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">—</td></tr>';
    }
  }

  new ResizeObserver(() => {
    if (!events.length) return;
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(renderHistory);
  }).observe(document.getElementById('panel-history'));
  document.getElementById('array-refresh-btn')?.addEventListener('click', load);
  load();
});
