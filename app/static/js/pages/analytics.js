document.addEventListener('DOMContentLoaded', () => {
  async function load() {
    const origin = SG.getOrigin();
    const bucket = document.getElementById('an-bucket').value;
    document.getElementById('an-csv-link').href = `/web-api/export.csv?origin=${encodeURIComponent(origin)}`;
    document.getElementById('an-pdf-link').href = `/web-api/reports/summary.pdf?origin=${encodeURIComponent(origin)}`;

    const [eRes, bRes] = await Promise.all([
      SG.api(`/web-api/energy/summary?origin=${encodeURIComponent(origin)}&bucket=${encodeURIComponent(bucket)}`),
      SG.api('/web-api/simulation/benchmarks'),
    ]);

    const noteEl = document.getElementById('an-mixed-note');
    const grid = document.getElementById('an-panels-grid');
    if (eRes.ok) {
      const d = eRes.data;
      noteEl.innerHTML = d.mixed_simulation_runs
        ? `<div class="status-banner">Multiple simulation runs detected (${(d.simulation_runs_seen || []).length}). Counters are partitioned per run to avoid misleading totals.</div>`
        : '';
      const srcPanels = d.mixed_simulation_runs ? (Object.values(d.by_run || {})[0] || d.panels) : d.panels;
      grid.innerHTML = ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => {
        const s = (srcPanels || {})[pid] || {};
        return `<div class="glass-panel">
          <strong style="font-size:15px">${pid}</strong>
          <div class="kv-row"><span class="kv-key">Avg power</span><span class="kv-val">${SG.fmtNum(s.avg_power_w, 3)} W</span></div>
          <div class="kv-row"><span class="kv-key">Paired rel. perf.</span><span class="kv-val">${s.relative_performance != null ? SG.fmtNum(s.relative_performance * 100, 1) + '%' : 'Unknown'}</span></div>
          <div class="kv-row"><span class="kv-key">Energy delta</span><span class="kv-val">${SG.fmtNum(s.energy_delta_wh, 4)} Wh</span></div>
          <div class="kv-row"><span class="kv-key">Resets / Gaps</span><span class="kv-val">${s.counter_resets || 0} / ${s.missing_intervals || 0}</span></div>
        </div>`;
      }).join('');
    }

    const tbody = document.getElementById('an-bench-body');
    if (bRes.ok && (bRes.data.benchmarks || []).length) {
      tbody.innerHTML = bRes.data.benchmarks.map((b) => `<tr>
        <td class="mono">${SG.esc(b.bench_id)}</td>
        <td>${SG.fmtTime(b.created_at)}</td>
        <td>${(b.scenarios || []).length} scenarios</td>
        <td>${SG.esc((b.seeds || []).join(', '))}</td>
        <td><a class="btn btn-sm" href="/web-api/simulation/benchmarks/${SG.esc(b.bench_id)}/export.csv">CSV</a></td>
      </tr>`).join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">No persisted benchmarks yet. Run one in Simulation Lab.</td></tr>';
    }
  }
  document.getElementById('an-bucket')?.addEventListener('change', load);
  window.addEventListener('sg:origin-change', load);
  load();
});
