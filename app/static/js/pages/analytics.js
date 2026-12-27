document.addEventListener('DOMContentLoaded', () => {
  async function load() {
    const origin = SG.getOrigin();
    const bucket = document.getElementById('an-bucket').value;
    document.getElementById('an-csv-link').href = `/web-api/export.csv?origin=${encodeURIComponent(origin)}`;
    document.getElementById('an-pdf-link').href = `/web-api/reports/summary.pdf?origin=${encodeURIComponent(origin)}`;

    const [eRes, pRes, bRes] = await Promise.all([
      SG.api(`/web-api/energy/summary?origin=${encodeURIComponent(origin)}&bucket=${encodeURIComponent(bucket)}`),
      SG.api(`/web-api/analytics/predictive?origin=${encodeURIComponent(origin)}`),
      SG.api('/web-api/simulation/benchmarks'),
    ]);

    const noteEl = document.getElementById('an-mixed-note');
    const grid = document.getElementById('an-panels-grid');
    if (eRes.ok) {
      const d = eRes.data;
      noteEl.innerHTML = d.mixed_simulation_runs
        ? `<div class="status-banner">Multiple simulation runs detected (${(d.simulation_runs_seen || []).length}). Counters are partitioned per run.</div>`
        : '';
      const srcPanels = d.mixed_simulation_runs ? (Object.values(d.by_run || {})[0] || d.panels) : d.panels;
      grid.innerHTML = ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => {
        const s = (srcPanels || {})[pid] || {};
        return `<div class="glass-panel">
          <strong style="font-size:15px">${pid}</strong>
          <div class="kv-row"><span class="kv-key">Avg power</span><span class="kv-val">${s.avg_power_w != null ? SG.fmtNum(s.avg_power_w, 3) + ' W' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Paired rel. perf.</span><span class="kv-val">${s.relative_performance != null ? SG.fmtNum(s.relative_performance * 100, 1) + '%' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Energy delta</span><span class="kv-val">${s.energy_delta_wh != null ? SG.fmtNum(s.energy_delta_wh, 4) + ' Wh' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Resets / Gaps</span><span class="kv-val">${s.counter_resets || 0} / ${s.missing_intervals || 0}</span></div>
        </div>`;
      }).join('');
    }

    const predBody = document.getElementById('an-pred-body');
    if (predBody && pRes.ok) {
      const panels = pRes.data.panels || {};
      predBody.innerHTML = ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => {
        const info = panels[pid] || {};
        const t = info.trend || {};
        const ce = info.cleaning_evaluation || {};
        const worthBadge = ce.worthwhile === true
          ? '<span class="pill pill-healthy">Yes</span>'
          : ce.worthwhile === false ? '<span class="pill pill-warning">No</span>' : '—';
        const trendPill = t.status === 'declining'
          ? '<span class="pill pill-warning">Declining</span>'
          : t.status === 'improving' ? '<span class="pill pill-healthy">Improving</span>'
          : t.status === 'stable' ? '<span class="pill pill-info">Stable</span>' : '—';
        return `<tr>
          <td><strong>${pid}</strong></td>
          <td>${trendPill}</td>
          <td>${t.slope_per_sample != null ? SG.fmtNum(t.slope_per_sample, 4) : '—'}</td>
          <td>${info.recurrence_total ?? 0}</td>
          <td>${ce.estimated_net_wh != null ? SG.fmtNum(ce.estimated_net_wh, 2) + ' Wh' : '—'}</td>
          <td>${worthBadge}</td>
          <td>${SG.esc(ce.recommendation || '—')}</td>
        </tr>`;
      }).join('');
    }

    const tbody = document.getElementById('an-bench-body');
    if (bRes.ok && (bRes.data.benchmarks || []).length) {
      tbody.innerHTML = bRes.data.benchmarks.map((b) => `<tr>
        <td class="mono">${SG.esc(b.bench_id)}</td>
        <td>${SG.fmtTime(b.created_at)}</td>
        <td>${(b.scenarios || []).length}</td>
        <td>${SG.esc((b.seeds || []).join(', '))}</td>
        <td><a class="btn btn-sm" href="/web-api/simulation/benchmarks/${SG.esc(b.bench_id)}/export.csv">CSV</a></td>
      </tr>`).join('');
    } else {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">—</td></tr>';
    }
  }
  document.getElementById('an-bucket')?.addEventListener('change', load);
  window.addEventListener('sg:origin-change', load);
  load();
});
