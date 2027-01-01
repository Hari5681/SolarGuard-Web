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
    // Group interleaved per-panel readings into chronological timestamp buckets
    // so Production/Sparkline show clean array-level totals (or means) without sawtooth jumps.
    const buckets = new Map();
    events.forEach((ev) => {
      const rawTs = ev.source_time_utc || ev.event_time || ev.recorded_at || ev.ts || ev._recorded_at || '';
      const rawMs = Date.parse(rawTs);
      if (!Number.isFinite(rawMs) || !['SG-P01','SG-P02','SG-P03'].includes(ev.panel_id)) return;
      const key = Math.floor(rawMs / 1000) * 1000;
      if (!buckets.has(key)) buckets.set(key, { ts: new Date(key).toISOString(), panels: new Map() });
      const pid = ev.panel_id || ev.source_id || 'array';
      buckets.get(key).panels.set(pid, ev);
    });

    const out = [];
    Array.from(buckets.entries())
      .sort((a,b) => a[0]-b[0])
      .forEach(([, bucket]) => {
        const list = Array.from(bucket.panels.values());
        if (!list.length) return;
        const sumField = (k) => {
          const vals = list.map(x => x.quality === 'valid' ? x[k] : null).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length === 3 ? vals.reduce((a, b) => a + b, 0) : null;
        };
        const avgField = (k) => {
          const vals = list.map(x => x.quality === 'valid' ? x[k] : null).filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v))).map(Number);
          return vals.length === 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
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

  const plot = document.getElementById('overview-power-chart');
  const fmtTime = new Intl.DateTimeFormat('en-GB', {timeStyle:'medium', timeZone:'UTC'});
  const fmtDate = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', timeZone:'UTC'});

  function renderMainChart() {
    const meta = METRIC_META[activeMetric];
    document.getElementById('prod-chart-title').textContent = meta.label;
    const pts = lastEvents.map(p => ({
      time: Date.parse(p.ts), actual: p[activeMetric], expected: p[meta.expectedKey]
    }));
    const values = pts.flatMap(p => [p.actual,p.expected]).filter(Number.isFinite);
    plot.replaceChildren();
    if (!values.length) {
      plot.textContent = 'No complete array samples';
      return;
    }
    const width = plot.clientWidth, left = 48, right = width-32;
    const top = 40, bottom = plot.clientHeight-32;
    const lo = Math.min(...values), hi = Math.max(...values);
    const margin = Math.max(.01, (hi-lo)*.15, Math.abs(hi)*.015);
    const min = lo-margin, max = hi+margin;
    const digits = Math.max(1,Math.ceil(-Math.log10((max-min)/4))+1);
    const start = pts[0].time, end = pts.at(-1).time;
    const x = p => left+(right-left)*(end===start ? .5 : (p.time-start)/(end-start));
    const y = v => bottom-(bottom-top)*(v-min)/(max-min);
    const intervals = pts.slice(1).map((p,i) => p.time-pts[i].time).sort((a,b)=>a-b);
    const cadence = intervals[Math.floor((intervals.length-1)/2)];
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width','100%');
    svg.setAttribute('height','100%');
    svg.setAttribute('aria-label',meta.label+' over time, UTC');
    const grid = Array.from({length:5},(_,i) => {
      const v = min+(max-min)*i/4;
      return `<path d="M${left} ${y(v)}H${right}" stroke="var(--chart-grid)"/>
        <text x="42" y="${y(v)+4}" text-anchor="end">${v.toFixed(digits)}</text>`;
    });
    const count = Math.min(pts.length,Math.max(2,Math.floor((right-left)/84)+1));
    for (let i=0;i<count;i++) {
      const t = start + (end-start)*i/Math.max(1,count-1);
      const label = end-start >= 86400000 ? fmtDate.format(t) : fmtTime.format(t);
      grid.push(`<text x="${x({time:t})}" y="${bottom+22}" text-anchor="middle">${label}</text>`);
    }
    function line(key,color,dash) {
      return pts.map((p,i) => {
        const v=p[key], prev=pts[i-1];
        if (!Number.isFinite(v)) return '';
        const segment = prev && Number.isFinite(prev[key]) && p.time-prev.time <= cadence*1.5
          ? `<path d="M${x(prev)} ${y(prev[key])}L${x(p)} ${y(v)}" stroke="${color}" stroke-width="2" stroke-dasharray="${dash}"/>` : '';
        return segment+`<circle cx="${x(p)}" cy="${y(v)}" r="${key==='actual'?3:1.5}" fill="${color}" stroke="var(--card)"/>`;
      }).join('');
    }
    svg.innerHTML = grid.join('')+line('expected','var(--expected-line)','5 4')+line('actual','var(--accent)','none');
    const legend = document.createElement('div');
    legend.className = 'plot-key';
    legend.innerHTML = '<span>Actual</span>'+(meta.expectedKey ? '<span>Expected</span>' : '')+' UTC';
    const cursor = document.createElement('output');
    cursor.hidden = true;
    plot.append(svg,legend,cursor);
    let index = pts.length-1;
    function inspect(i) {
      index = i;
      const p = pts[i];
      const reading = v => Number.isFinite(v) ? SG.fmtNum(v,meta.unit==='Wh'?3:2)+' '+meta.unit : '—';
      cursor.textContent = new Date(p.time).toISOString().slice(0,19).replace('T',' ')+' UTC\nActual  '+reading(p.actual)
        +(meta.expectedKey ? '\nExpected  '+reading(p.expected) : '');
      cursor.hidden = false;
      cursor.style.left = Math.max(0,Math.min(width-cursor.offsetWidth,x(p)-cursor.offsetWidth/2))+'px';
    }
    const point = event => {
      const px = event.clientX-svg.getBoundingClientRect().left;
      inspect(pts.reduce((best,p,i) => Math.abs(x(p)-px)<Math.abs(x(pts[best])-px)?i:best,0));
    };
    svg.onpointermove = svg.onpointerdown = point;
    svg.onpointerleave = () => { cursor.hidden = true; };
    svg.setAttribute('tabindex','0');
    svg.onfocus = () => inspect(index);
    svg.onblur = () => { cursor.hidden = true; };
    svg.onkeydown = e => {
      if (e.key==='Escape') cursor.hidden=true;
      if (['ArrowLeft','ArrowRight'].includes(e.key)) {
        e.preventDefault();
        inspect(Math.max(0,Math.min(pts.length-1,index+(e.key==='ArrowRight'?1:-1))));
      }
    };
  }

  let ovResizeRaf = 0;
  new ResizeObserver(() => {
    if (!lastEvents.length) return;
    cancelAnimationFrame(ovResizeRaf);
    ovResizeRaf = requestAnimationFrame(renderMainChart);
  }).observe(plot);

  let run, request = 0;
  async function loadChart(origin) {
    const id = ++request;
    const fetchLimit = historyLimit * 3;
    const res = await SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=${fetchLimit}`);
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

  let lastStatusKey = '';
  let lastOriginLoaded = null;

  function setText(el, val) {
    if (!el) return;
    const s = String(val ?? '—');
    if (el.textContent !== s) el.textContent = s;
  }

  function renderStatus(s) {
    const origin = s.origin_filter || SG.getOrigin();
    if (run !== s.activeRun) {
      lastEvents = [];
      renderMainChart();
    }
    run = s.activeRun;
    const latest = Object.values(s.panels || {}).map(p => p?.received_at).filter(Boolean).sort().pop();
    setText(document.getElementById('snapshot'), latest ? 'Last received · ' + SG.fmtTime(latest) : 'No readings');
    const v = origin === 'simulated' && (!run || s.vision?.sim_run_id !== run) ? null : s.vision;
    setText(document.getElementById('ov-ai-badge'), v?.class?.replaceAll('_',' ') || 'No inspection');
    setText(document.getElementById('ov-ai-text'), [v?.panel_id, v?.model_version === 'SIM-FIXTURE-NO-MODEL' ? 'Simulation fixture' : v?.model_version].filter(Boolean).join(' · '));
    let totalP = 0, totalE = 0, hasP = 0, hasE = 0;

    const perfList = [];

    ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
      const p = (s.panels || {})[pid];
      const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
      const rel = p && p.relative_performance != null ? Number(p.relative_performance) : null;
      const pct = rel != null ? Number((rel * 100).toFixed(1)) : null;
      const isHealthy = p && p.quality === 'valid' && (rel === null || rel >= 0.80);

      if (rel != null && p.quality === "valid") perfList.push(rel);

      setText(document.getElementById('topo-p'+pid.at(-1)+'-sub'), p?.power_w == null ? '—' : SG.fmtNum(p.power_w,2)+' W');
      const card = document.querySelector(`[data-panel-card="${pid}"]`);
      if (card) {
        const badge = card.querySelector('[data-field="status-pill"]');
        if (!p) {
          badge.className = 'pill'; badge.textContent = 'No data';
         } else if (conn.status !== 'online') {
          badge.className = 'pill pill-warning'; badge.textContent = conn.status;
        } else if (isHealthy) {
          badge.className = 'pill pill-healthy'; badge.textContent = 'Healthy';
        } else {
          badge.className = 'pill pill-warning'; badge.textContent = 'Inspect';
        }
        setText(card.querySelector('.electrical'), p ? [p.voltage_v == null ? '—' : SG.fmtNum(p.voltage_v, 2)+' V', p.current_a == null ? '—' : SG.fmtNum(p.current_a, 2)+' A'].join('  ·  ') : '—');
        badge.title = `Connectivity: ${conn.status}`;
        card.querySelector('[data-field="power"]').textContent = p && p.power_w != null ? SG.fmtNum(p.power_w, 2) : '—';
        card.querySelector('[data-field="temp"]').textContent = p && p.panel_temp_c != null ? `${SG.fmtNum(p.panel_temp_c, 1)} °C` : '—';
        card.querySelector('[data-field="perf"]').textContent = pct != null ? `${pct}%` : '—';
        const bar = card.querySelector('[data-field="bar"]');
        bar.style.width = `${Math.max(0, Math.min(100, pct || 0))}%`;
        bar.className = 'prog-fill' + (pct != null && pct < 80 ? ' warn' : '');
      }
      if (p?.quality === 'valid' && p.power_w != null) { totalP += Number(p.power_w); hasP++; }
      if (p?.quality === 'valid' && p.energy_wh != null) { totalE += Number(p.energy_wh); hasE++; }
    });

    SGAnimate.animateValue(document.getElementById('m-total-power'), hasP === 3 ? totalP : null, 2);
    SGAnimate.animateValue(document.getElementById('m-total-energy'), hasE === 3 ? totalE : null, 3);

    // Performance ring
    const avgPerf = perfList.length === 3 ? (perfList.reduce((a, b) => a + b, 0) / perfList.length) : null;
    setText(document.getElementById('m-perf-pct'), avgPerf == null ? '—' : SG.fmtNum(avgPerf*100,1)+'%');
    const r = s.robot;
    setText(document.getElementById('battery'), r?.battery_soc == null ? '—' : SG.fmtNum(r.battery_soc, 0)+'%');
    setText(document.getElementById('ov-target'), r?.target_panel || '—');
    const robotStatus = s.connectivity?.robot?.status || 'offline';
    const robotLive = robotStatus === 'online';
    const rConnEl = document.getElementById('ov-r-conn');
    if (rConnEl) {
      rConnEl.className = 'pill ' + (robotStatus === 'online' ? 'pill-healthy' : robotStatus === 'stale' ? 'pill-warning' : 'pill-critical');
      rConnEl.textContent = robotStatus[0].toUpperCase() + robotStatus.slice(1);
    }
    setText(document.getElementById('ov-r-mission'), robotLive ? r?.state : r?.state ? r.state+' (last)' : '—');
    const distTxt = r?.distance_cm != null ? `${SG.fmtNum(r.distance_cm, 1)} cm` : null;
    const rollTxt = r?.roll_deg != null ? `${SG.fmtNum(r.roll_deg, 1)}°` : null;
    const pitchTxt = r?.pitch_deg != null ? `${SG.fmtNum(r.pitch_deg, 1)}°` : null;
    const tiltTxt = (rollTxt && pitchTxt) ? `${rollTxt} / ${pitchTxt}` : null;
    const sensorParts = [distTxt, tiltTxt].filter(Boolean);
    setText(document.getElementById('ov-r-sensors'), sensorParts.length ? sensorParts.join(' · ') : '—');
    const rawCharger = s.dock?.charger_status ? s.dock.charger_status.replaceAll('simulated_', '').replaceAll('SIMULATED_', '').replaceAll('_', ' ').toLowerCase() : null;
    const dockLabel = s.atDock ? 'Docked'
      : s.connectivity?.dock?.status === 'online' ? (rawCharger ? rawCharger[0].toUpperCase() + rawCharger.slice(1) : 'Online')
      : (s.connectivity?.dock?.status ? s.connectivity.dock.status[0].toUpperCase() + s.connectivity.dock.status.slice(1) : '—');
    setText(document.getElementById('ov-d-status'), dockLabel);
    const sprite = document.getElementById('ov-robot-sprite');
    sprite.setAttribute('visibility', s.atDock ? 'visible' : 'hidden');
    setText(document.getElementById('map-location'), s.atDock ? 'Dock confirmed' : 'Location unconfirmed');

    // Faults card
    const faults = (s.faults || []).filter(f => f.state !== 'resolved').sort((a,b) =>
      Number(b.severity === 'critical')-Number(a.severity === 'critical') || Date.parse(b.last_seen)-Date.parse(a.last_seen));
    document.getElementById('ov-fault-pill').className = 'pill '+(!faults.length ? 'pill-healthy' : faults[0].severity === 'critical' ? 'pill-critical' : 'pill-warning');
    document.getElementById('ov-fault-pill').textContent = `${faults.length} open`;
    if (faults.length) {
      const latest = faults[0];
      document.getElementById('ov-fault-text').textContent = `${latest.panel_id} — ${latest.code?.replaceAll('_',' ').toLowerCase()}`;
      document.getElementById('ov-fault-time').textContent = SG.fmtTime(latest.last_seen);
    } else {
      document.getElementById('ov-fault-text').textContent = 'No active alerts';
      document.getElementById('ov-fault-time').textContent = '';
    }

    // Panel contribution donut (strictly real/selected-origin power readings)
    if (window.SGCharts?.renderDonut) {
      const panelSlices = [
        { pid: 'SG-P01', label: 'P01', color: 'var(--p1)' },
        { pid: 'SG-P02', label: 'P02', color: 'var(--p2)' },
        { pid: 'SG-P03', label: 'P03', color: 'var(--p3)' },
      ].map((m) => {
        const p = (s.panels || {})[m.pid];
        return { label: m.label, color: m.color, value: (p?.quality === 'valid' && Number.isFinite(Number(p.power_w))) ? Number(p.power_w) : 0 };
      });
      SGCharts.renderDonut(document.getElementById('ov-contrib-donut'), panelSlices, {
        unit: 'W', digits: 2, size: 122, stroke: 16, centerLabel: 'Array power', emptyText: 'No valid panel power yet.',
      });

      const sevCounts = { critical: 0, warning: 0, info: 0 };
      faults.forEach((f) => {
        const k = f.severity === 'critical' ? 'critical' : f.severity === 'info' ? 'info' : 'warning';
        sevCounts[k] += 1;
      });
      const faultSlices = [
        { label: 'Critical', value: sevCounts.critical, color: 'var(--critical)' },
        { label: 'Warning', value: sevCounts.warning, color: 'var(--warning)' },
        { label: 'Info', value: sevCounts.info, color: 'var(--info)' },
      ];
      SGCharts.renderDonut(document.getElementById('ov-fault-donut'), faultSlices, {
        unit: '', digits: 0, size: 122, stroke: 16, centerValue: `${faults.length}`, centerLabel: faults.length ? 'Open alerts' : 'Clear',
        emptyText: 'No open faults for this source.',
      });
    }

    // Cleaning queue & Before/after card (strictly from real backend sim_jobs)
    const jobs = s.simulation.jobs;
    document.getElementById('ov-cq-stepper').style.display = jobs.length ? '' : 'none';
    const comparison = document.getElementById('ov-ba-wrap');
    comparison.textContent = '—';
    comparison.parentElement.hidden = true;
    if (!jobs.length) {
      setText(document.getElementById('ov-cq-pill'), '—');
      setText(document.getElementById('ov-cq-sub'), r?.state ? 'Last robot state · '+r.state : 'No recorded mission');
      document.querySelectorAll('.cq-step').forEach(el => el.className = 'cq-step');
    } else {
      const j = jobs[0];
      document.getElementById('ov-cq-pill').textContent = j.state;
      document.getElementById('ov-cq-sub').textContent = `${j.panel_id} (${j.data_origin})`;
      const order = { requested: 0, accepted: 1, running: 2, returning: 3, verifying: 3, verified: 4, escalated: -1 };
      const idx = order[j.state] ?? 0;
      document.querySelectorAll('#ov-cq-stepper .cq-step').forEach((el, i) => {
        el.className = 'cq-step ' + (idx === -1 && i === 1 ? 'failed' : i < idx ? 'done' : i === idx ? 'active' : '');
      });
      if (j.before?.power_w != null && j.after?.power_w != null && j.before.expected_power_w > 0 && j.after.expected_power_w > 0) {
        comparison.parentElement.hidden = false;
        const bp = Math.round((j.before.power_w / j.before.expected_power_w) * 100);
        const ap = Math.round((j.after.power_w / j.after.expected_power_w) * 100);
        document.getElementById('ov-ba-wrap').innerHTML = `
          <div class="ba-col"><span class="ba-pct">${bp}%</span><div class="ba-bar" style="height:${Math.max(0, bp * 0.7)}px"></div><span class="ba-lbl">Before<br>(sim)</span></div>
          <div class="ba-col"><span class="ba-pct">${ap}%</span><div class="ba-bar ba-bar-after" style="height:${Math.max(0, ap * 0.7)}px"></div><span class="ba-lbl">After<br>(sim)</span></div>`;
      }
    }

    const statusKey = JSON.stringify([origin,run,Object.values(s.panels || {}).map(p => [p?.boot_id,p?.seq,p?.received_at])]);
    if (statusKey !== lastStatusKey || origin !== lastOriginLoaded) {
      lastStatusKey = statusKey;
      lastOriginLoaded = origin;
      loadChart(origin);
    }
  }

  // Metric tabs
  document.querySelectorAll('[data-metric-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.metricTab === activeMetric) return;
      document.querySelectorAll('[data-metric-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      activeMetric = btn.dataset.metricTab;
      renderMainChart();
    });
  });

  document.getElementById('samples').addEventListener('change', e => {
    historyLimit = Number(e.target.value);
    if (lastOriginLoaded) loadChart(SG.getOrigin());
  });

  SGLive.subscribe(renderStatus);
  SGLive.startSSE(SG.getOrigin());
});
