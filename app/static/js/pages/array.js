document.addEventListener('DOMContentLoaded', () => {
  const tabs = [...document.querySelectorAll('[data-tab]')];
  let selected = new URLSearchParams(location.search).get('panel');
  const initial = tabs.find(t => t.dataset.tab === selected) || tabs[0];
  selected = initial.dataset.tab;
  initial.click();
  let events = [], run;
  tabs.forEach(t => t.addEventListener('click', () => {
    selected = t.dataset.tab;
    history.replaceState(null, '', '?panel='+selected);
    renderHistory();
  }));
  async function load() {
    const origin = SG.getOrigin();
    const [stRes, histRes] = await Promise.all([
      SG.api(`/web-api/status?origin=${encodeURIComponent(origin)}`),
      SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=40`),
    ]);
    if (stRes.ok) {
      const s = stRes.data;
      run = Object.fromEntries(Object.entries(s.panels || {}).map(([id,p]) => [id,p?.sim_run_id]));
      ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid) => {
        const p = (s.panels || {})[pid];
        const conn = ((s.connectivity || {}).panels || {})[pid] || { status: 'offline' };
        const el = document.getElementById(`array-panel-${pid}`);
        if (!el) return;
        if (!p) {
          el.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><strong>No ${origin} telemetry for ${pid}</strong>Waiting for observations from backend.</div>`;
          return;
        }
        el.innerHTML = `
          <div>
            <div class="kv-row"><span class="kv-key">Connectivity</span><span class="kv-val"><span class="pill ${conn.status === 'online' ? 'pill-healthy' : conn.status === 'stale' ? 'pill-warning' : 'pill-critical'}">${conn.status}</span></span></div>
            <div class="kv-row"><span class="kv-key">Voltage</span><span class="kv-val">${SG.fmtNum(p.voltage_v, 3)} V</span></div>
            <div class="kv-row"><span class="kv-key">Current</span><span class="kv-val">${SG.fmtNum(p.current_a, 4)} A</span></div>
            <div class="kv-row"><span class="kv-key">Power</span><span class="kv-val">${SG.fmtNum(p.power_w, 3)} W</span></div>
            <div class="kv-row"><span class="kv-key">Performance</span><span class="kv-val">${p.relative_performance == null ? "—" : SG.fmtNum(p.relative_performance*100,1)+"%"}</span></div>
            <div class="kv-row"><span class="kv-key">Expected power</span><span class="kv-val">${SG.fmtNum(p.expected_power_w, 3)} W</span></div>
          </div>
          <div>
            <div class="kv-row"><span class="kv-key">Accumulated energy</span><span class="kv-val">${SG.fmtNum(p.energy_wh, 4)} Wh</span></div>
            <div class="kv-row"><span class="kv-key">Panel temperature</span><span class="kv-val">${p.panel_temp_c != null ? SG.fmtNum(p.panel_temp_c, 2) + ' °C' : 'Unavailable'}</span></div>
            <div class="kv-row"><span class="kv-key">Light reference</span><span class="kv-val">${SG.fmtNum(p.reference_light_value, 3)} (${SG.esc(p.reference_light_unit || 'unit unknown')})</span></div>
            <div class="kv-row"><span class="kv-key">Quality / Calibration</span><span class="kv-val">${SG.esc(p.quality)} · ${SG.esc(p.calibration_id || 'Unknown')}</span></div>
            <div class="kv-row"><span class="kv-key">Received at</span><span class="kv-val">${SG.fmtTime(p.received_at)}</span></div>
          </div>`;
      });
    }
    events = histRes.ok ? histRes.data.events || [] : [];
    renderHistory();
  }
  function renderHistory() {
    const rows = events.map(row => ({...row, reading: JSON.parse(row.payload)})).filter(row => row.reading.panel_id === selected && (SG.getOrigin() !== "simulated" || (run?.[selected] && row.reading.sim_run_id === run[selected])));
    const graph = document.getElementById('panel-history');
    graph.replaceChildren();
    graph.dataset.panel = selected;
    const values = rows.map(row => row.reading.quality === 'valid' ? row.reading.power_w : null);
    const max = Math.max(0.01, ...values.filter(Number.isFinite));
    values.forEach((value,i) => {
      const bar = document.createElement('span');
      bar.style.height = Number.isFinite(value) ? (100 * value / max)+'%' : '0';
      bar.title = SG.fmtTime(rows[i].reading.source_time_utc)+' · '+(Number.isFinite(value) ? value+' W' : '—');
      graph.prepend(bar);
    });
    const tbody = document.getElementById('array-history-body');
    if (rows.length) {
      tbody.innerHTML = rows.map((row) => {
        const p = row.reading;
        return `<tr>
          <td>${SG.fmtTime(row.received_at)}</td><td><strong>${SG.esc(p.panel_id)}</strong></td>
          <td>${SG.fmtNum(p.voltage_v, 2)}</td><td>${SG.fmtNum(p.current_a, 3)}</td>
          <td>${SG.fmtNum(p.power_w, 2)}</td><td>${SG.fmtNum(p.expected_power_w, 2)}</td>
          <td>${p.panel_temp_c != null ? SG.fmtNum(p.panel_temp_c, 1) + '°C' : '—'}</td>
          <td><span class="pill ${p.quality === 'valid' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(p.quality)}</span></td>
        </tr>`;
      }).join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">No telemetry records for this origin.</td></tr>';
    }
  }
  document.getElementById('array-refresh-btn')?.addEventListener('click', load);
  load();
});
