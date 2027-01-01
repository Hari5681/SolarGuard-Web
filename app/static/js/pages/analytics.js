document.addEventListener('DOMContentLoaded', () => {
  let sequence = 0;
  let benchLoaded = false;
  const benchSection = document.getElementById('an-bench-section');
  const benchDetails = document.getElementById('an-bench-details');
  if (benchSection) benchSection.hidden = SG.getOrigin() !== 'simulated';

  async function loadBenchmarks() {
    if (benchLoaded || SG.getOrigin() !== 'simulated') return;
    benchLoaded = true;
    const bRes = await SG.apiCached('/web-api/simulation/benchmarks', 15000);
    const tbody = document.getElementById('an-bench-body');
    if (bRes?.ok && (bRes.data.benchmarks || []).length) {
      tbody.innerHTML = bRes.data.benchmarks.map((b) => `<tr>
        <td class="mono">${SG.esc(b.bench_id)}</td>
        <td>${SG.fmtTime(b.created_at)}</td>
        <td>${(b.scenarios || []).length}</td>
        <td>${SG.esc((b.seeds || []).join(', '))}</td>
        <td><a class="btn btn-sm" href="/web-api/simulation/benchmarks/${SG.esc(b.bench_id)}/export.csv">CSV</a></td>
      </tr>`).join('');
    } else if (tbody) {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">No benchmarks recorded yet.</td></tr>';
    }
  }
  benchDetails?.addEventListener('toggle', () => {
    if (benchDetails.open) loadBenchmarks();
  });

  async function load() {
    const id = ++sequence;
    const runId = document.getElementById('an-run')?.value;
    const filter = runId ? '&run_id='+encodeURIComponent(runId) : '';
    const origin = SG.getOrigin();
    const bucket = document.getElementById('an-bucket').value;
    document.getElementById('an-csv-link').href = `/web-api/export.csv?origin=${encodeURIComponent(origin)}`;
    document.getElementById('an-pdf-link').href = `/web-api/reports/summary.pdf?origin=${encodeURIComponent(origin)}`;

    const [eRes, pRes, ccRes] = await Promise.all([
      SG.apiCached(`/web-api/energy/summary?origin=${encodeURIComponent(origin)}&bucket=${encodeURIComponent(bucket)}${filter}`, 5000),
      SG.apiCached(`/web-api/analytics/predictive?origin=${encodeURIComponent(origin)}${filter}`, 5000),
      SG.apiCached(`/web-api/analytics/cleaning-comparison?origin=${encodeURIComponent(origin)}${filter}`, 5000),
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
      const periods = [...new Set(series.map(x => x.bucket))].sort().slice(-24);
      const max = Math.max(.01, ...series.map(x => x.avg_power_w).filter(Number.isFinite));
      if (periods.length) {
        const caption = document.createElement('small');
        caption.textContent = 'Average power (W) · '+(periods.length === 1 ? periods[0] : periods[0]+' – '+periods.at(-1));
        history.append(caption);
      }
      for (const pid of ['SG-P01','SG-P02','SG-P03']) {
        if (!periods.length) continue;
        const points = new Map(series.filter(x => x.panel_id === pid).map(x => [x.bucket,x.avg_power_w]));
        const row = document.createElement('div');
        row.dataset.panel = pid;
        row.append(pid.slice(-3));
        if (periods.length === 1) {
          row.className = 'period-summary';
          const val = points.get(periods[0]);
          const meter = document.createElement('meter');
          meter.max = max;
          meter.setAttribute('aria-label',pid+' average power in watts');
          const label = document.createElement('strong');
          if (Number.isFinite(val)) {
            meter.value = val;
            label.textContent = SG.fmtNum(val,2)+' W';
          } else {
            meter.style.visibility = 'hidden';
            label.textContent = '—';
          }
          row.append(meter,label);
        } else {
          row.className = 'period-bars';
          periods.forEach(period => {
            const val = points.get(period);
            const bar = document.createElement('span');
            bar.title = period+' · '+(Number.isFinite(val) ? val+' W' : '—');
            bar.style.height = Number.isFinite(val) ? (val/max*42)+'px' : '0';
            row.append(bar);
          });
        }
        history.append(row);
      }
      if (periods.length === 1) {
        const axis = document.createElement('div');
        axis.className = 'period-axis';
        axis.innerHTML = `<span>0 W</span><span>${SG.fmtNum(max / 2, 1)} W</span><span>${SG.fmtNum(max, 1)} W</span>`;
        history.append(axis);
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

    const ccBody = document.getElementById('an-cc-body');
    const ccNote = document.getElementById('an-cc-note');
    if (ccBody && ccRes.ok) {
      if (ccNote && ccRes.data.note) ccNote.textContent = ccRes.data.note;
      const items = ccRes.data.comparisons || [];
      if (!items.length) {
        ccBody.innerHTML = '<tr><td colspan="7" class="muted">No recorded cleaning comparisons for this source.</td></tr>';
      } else {
        ccBody.innerHTML = items.map((c) => {
          const delta = c.recovery_delta_pct;
          const deltaBadge = delta == null ? '—' : `<span class="pill ${delta >= 15 ? 'pill-healthy' : delta > 0 ? 'pill-info' : 'pill-warning'}">${delta > 0 ? '+' : ''}${SG.fmtNum(delta, 1)}%</span>`;
          return `<tr>
            <td class="mono">${SG.esc(c.job_id)}</td>
            <td><strong>${SG.esc(c.panel_id)}</strong></td>
            <td><span class="pill ${c.state === 'verified' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(c.state)}</span></td>
            <td class="tabular">${c.before_ratio_pct != null ? SG.fmtNum(c.before_ratio_pct, 1) + '%' : '—'}</td>
            <td class="tabular">${c.after_ratio_pct != null ? SG.fmtNum(c.after_ratio_pct, 1) + '%' : '—'}</td>
            <td>${deltaBadge}</td>
            <td>${SG.fmtTime(c.updated_at)}</td>
          </tr>`;
        }).join('');
      }
    }
    if (benchDetails?.open) loadBenchmarks();
  }
  document.getElementById('an-bucket')?.addEventListener('change', load);
  load();
});
