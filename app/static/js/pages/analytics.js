document.addEventListener('DOMContentLoaded', () => {
  let sequence = 0;
  async function load() {
    const id = ++sequence;
    const runId = document.getElementById('an-run')?.value;
    const filter = runId ? '&run_id='+encodeURIComponent(runId) : '';
    const origin = SG.getOrigin();
    const bucket = document.getElementById('an-bucket').value;
    document.getElementById('an-csv-link').href = `/web-api/export.csv?origin=${encodeURIComponent(origin)}`;
    document.getElementById('an-pdf-link').href = `/web-api/reports/summary.pdf?origin=${encodeURIComponent(origin)}`;

    const [eRes, pRes, bRes] = await Promise.all([
      SG.api(`/web-api/energy/summary?origin=${encodeURIComponent(origin)}&bucket=${encodeURIComponent(bucket)}${filter}`),
      SG.api(`/web-api/analytics/predictive?origin=${encodeURIComponent(origin)}${filter}`),
      SG.api('/web-api/simulation/benchmarks'),
    ]);

    if (id !== sequence) return;
    const noteEl = document.getElementById('an-mixed-note');
    const grid = document.getElementById('an-panels-grid');
    if (eRes.ok) {
      const d = eRes.data;
      if (d.mixed_simulation_runs && !runId) {
        const select = document.createElement('select');
        select.id = 'an-run';
        select.className = 'select';
        select.setAttribute('aria-label','Simulation run');
        Object.keys(d.by_run).forEach(run => select.add(new Option(run,run)));
        select.onchange = load;
        noteEl.replaceChildren(select);
        return load();
      }
      const srcPanels = d.panels;
      const history = document.getElementById('an-history');
      history.replaceChildren();
      const series = d.series || [];
      const max = Math.max(.01, ...series.map(x => x.avg_power_w));
      for (const pid of ['SG-P01','SG-P02','SG-P03']) {
        const points = series.filter(x => x.panel_id === pid).slice(-24);
        if (!points.length) continue;
        const row = document.createElement('div');
        row.className = 'period-bars';
        row.append(pid);
        points.forEach(x => {
          const bar = document.createElement('span');
          bar.title = x.bucket+' · '+x.avg_power_w+' W';
          bar.style.height = (x.avg_power_w/max*42)+'px';
          row.append(bar);
        });
        history.append(row);
      }
      grid.innerHTML = ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => {
        const s = (srcPanels || {})[pid] || {};
        return `<div class="glass-panel">
          <strong style="font-size:15px">${pid}</strong>
          <div class="kv-row"><span class="kv-key">Avg power</span><span class="kv-val">${s.avg_power_w != null ? SG.fmtNum(s.avg_power_w, 3) + ' W' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Performance</span><span class="kv-val">${s.relative_performance != null ? SG.fmtNum(s.relative_performance * 100, 1) + '%' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Energy delta</span><span class="kv-val">${s.energy_delta_wh != null ? SG.fmtNum(s.energy_delta_wh, 4) + ' Wh' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Estimated loss</span><span class="kv-val">${s.estimated_loss_w == null ? "—" : SG.fmtNum(s.estimated_loss_w,2)+" W"}</span></div>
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
