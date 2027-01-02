document.addEventListener('DOMContentLoaded', () => {
  let sequence = 0;

  async function loadResearchGuide() {
    const [physRes, mlRes] = await Promise.all([
      SG.api('/web-api/physics/model'),
      SG.api('/web-api/ai/ml-candidates'),
    ]);
    const metaEl = document.getElementById('an-physics-meta');
    const eqEl = document.getElementById('an-physics-eqs');
    const assumpEl = document.getElementById('an-physics-assumptions');
    if (physRes.ok && metaEl && eqEl && assumpEl) {
      const m = physRes.data;
      metaEl.textContent = `Model: ${m.model_version} · Engine: ${m.active_engine} · pvlib installed: ${m.pvlib_installed ? m.pvlib_version : 'no'} · Calibration status: ${m.calibration_status}`;
      eqEl.innerHTML = (m.equations || []).map((eq) => `<div class="research-eq-card">
        <strong>${SG.esc(eq.name)}</strong>
        <code>${SG.esc(eq.formula)}</code>
        <small>Units: ${SG.esc(eq.units)}</small>
      </div>`).join('');
      assumpEl.innerHTML = (m.assumptions || []).map((a) => `<li>${SG.esc(a)}</li>`).join('');
    }
    const mlBody = document.getElementById('an-ml-candidates-body');
    if (mlBody && mlRes.ok) {
      mlBody.innerHTML = (mlRes.data.candidates || []).map((c) => `<tr>
        <td><strong>${SG.esc(c.id)}</strong></td>
        <td class="mono">${SG.esc(c.package)}</td>
        <td>${c.installed ? '<span class="pill pill-healthy">Yes</span>' : '<span class="pill">No</span>'}</td>
        <td class="mono">${SG.esc(c.version || '—')}</td>
        <td>${SG.esc(c.license)}</td>
        <td>${SG.esc(c.readiness)}</td>
      </tr>`).join('');
    }
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val ?? '—');
  }

  async function load() {
    const id = ++sequence;
    const runSelect = document.getElementById('an-run');
    const runId = runSelect && runSelect.value !== '__all__' ? runSelect.value : '';
    const filter = runId ? '&run_id=' + encodeURIComponent(runId) : '';
    const origin = SG.getOrigin();
    const bucket = document.getElementById('an-bucket').value;
    const isSim = origin === 'simulated';
    document.getElementById('an-bench-body').closest('.section').hidden = !isSim;
    document.getElementById('an-csv-link').href = `/web-api/export.csv?origin=${encodeURIComponent(origin)}`;
    document.getElementById('an-pdf-link').href = `/web-api/reports/summary.pdf?origin=${encodeURIComponent(origin)}`;

    const [eRes, pRes, cRes, lRes, hRes, bRes] = await Promise.all([
      SG.api(`/web-api/energy/summary?origin=${encodeURIComponent(origin)}&bucket=${encodeURIComponent(bucket)}${filter}`),
      SG.api(`/web-api/analytics/predictive?origin=${encodeURIComponent(origin)}${filter}`),
      SG.api(`/web-api/analytics/cleaning-comparison?origin=${encodeURIComponent(origin)}${filter}`),
      SG.api(`/web-api/analytics/lab-summary?origin=${encodeURIComponent(origin)}${filter}`),
      SG.api(`/web-api/history?type=panel.telemetry&origin=${encodeURIComponent(origin)}&limit=180`),
      isSim ? SG.api('/web-api/simulation/benchmarks') : Promise.resolve(null),
    ]);

    if (id !== sequence) return;
    const noteEl = document.getElementById('an-mixed-note');
    const grid = document.getElementById('an-panels-grid');
    if (eRes.ok) {
      const d = eRes.data;
      if (d.mixed_simulation_runs && !runSelect) {
        const select = document.createElement('select');
        select.id = 'an-run';
        select.className = 'select';
        select.setAttribute('aria-label', 'Simulation run scope');
        select.add(new Option('All simulated runs (comparison)', '__all__'));
        Object.keys(d.by_run).forEach((run) => select.add(new Option(run, run)));
        select.value = '__all__';
        select.onchange = load;
        noteEl.replaceChildren(select);
      }
      let srcPanels = d.panels || {};
      const hasData = Object.values(srcPanels).some((v) => v && v.avg_power_w != null);
      if (!hasData && d.by_run) {
        const entries = Object.entries(d.by_run);
        const picked = entries.find(([k, v]) => k.startsWith('SIM-DEMO-') && v?.['SG-P01']?.avg_power_w != null)
          || entries.find(([, v]) => v?.['SG-P01']?.avg_power_w != null)
          || entries.at(-1);
        if (picked) {
          srcPanels = picked[1] || {};
          const tag = document.createElement('small');
          tag.className = 'muted';
          tag.style.display = 'block';
          tag.style.marginTop = '6px';
          tag.textContent = `Showing unmixed per-panel energy metrics for ${picked[0]} (pick any run above to inspect it individually).`;
          noteEl.append(tag);
        }
      }
      const history = document.getElementById('an-history');
      history.replaceChildren();
      const series = d.series || [];
      const periods = [...new Set(series.map((x) => x.bucket))].sort().slice(-24);
      const max = Math.max(0.01, ...series.map((x) => x.avg_power_w).filter(Number.isFinite));
      if (periods.length) {
        const caption = document.createElement('small');
        caption.textContent = 'Average power (W) · ' + (periods.length === 1 ? periods[0] : periods[0] + ' – ' + periods.at(-1));
        history.append(caption);
      }
      for (const pid of ['SG-P01', 'SG-P02', 'SG-P03']) {
        if (!periods.length) continue;
        const points = new Map(series.filter((x) => x.panel_id === pid).map((x) => [x.bucket, x.avg_power_w]));
        const row = document.createElement('div');
        row.dataset.panel = pid;
        row.append(pid.slice(-3));
        if (periods.length === 1) {
          row.className = 'period-summary';
          const val = points.get(periods[0]);
          const meter = document.createElement('meter');
          meter.max = max;
          meter.setAttribute('aria-label', pid + ' average power in watts');
          const label = document.createElement('strong');
          if (Number.isFinite(val)) { meter.value = val; label.textContent = SG.fmtNum(val, 2) + ' W'; }
          else { meter.style.visibility = 'hidden'; label.textContent = '—'; }
          row.append(meter, label);
        } else {
          row.className = 'period-bars';
          periods.forEach((period) => {
            const val = points.get(period);
            const bar = document.createElement('span');
            bar.title = period + ' · ' + (Number.isFinite(val) ? val + ' W' : '—');
            bar.style.height = Number.isFinite(val) ? (val / max * 42) + 'px' : '0';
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
        const s = srcPanels[pid] || {};
        return `<div class="glass-panel">
          <strong style="font-size:15px">${pid}</strong>
          <div class="kv-row"><span class="kv-key">Avg power</span><span class="kv-val">${s.avg_power_w != null ? SG.fmtNum(s.avg_power_w, 3) + ' W' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Performance</span><span class="kv-val">${s.relative_performance != null ? SG.fmtNum(s.relative_performance * 100, 1) + '%' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Energy delta</span><span class="kv-val">${s.energy_delta_wh != null ? SG.fmtNum(s.energy_delta_wh, 4) + ' Wh' : '—'}</span></div>
          <div class="kv-row"><span class="kv-key">Estimated loss</span><span class="kv-val">${s.estimated_loss_w == null ? '—' : SG.fmtNum(s.estimated_loss_w, 2) + ' W'}</span></div>
          <div class="kv-row"><span class="kv-key">Resets / Gaps</span><span class="kv-val">${s.counter_resets || 0} / ${s.missing_intervals || 0}</span></div>
        </div>`;
      }).join('');
    }

    // Lab analytics summary KPIs, energy donut, fault donut & power-loss graph
    if (lRes.ok) {
      const ls = lRes.data;
      const cm = ls.cleaning_metrics || {};
      const rt = ls.response_times || {};
      setText('an-kpi-robot-wh', `${SG.fmtNum(cm.total_robot_energy_wh, 2)} Wh`);
      setText('an-kpi-jobs-sub', `${cm.verified_jobs || 0} verified / ${cm.total_jobs || 0} jobs`);
      setText('an-kpi-net-wh', `${cm.net_energy_benefit_wh >= 0 ? '+' : ''}${SG.fmtNum(cm.net_energy_benefit_wh, 2)} Wh`);
      setText('an-kpi-resp-s', rt.mean_fault_to_job_s != null ? `${SG.fmtNum(rt.mean_fault_to_job_s, 1)} s` : '—');
      setText('an-kpi-dur-sub', rt.mean_job_duration_s != null ? `Duration: ${SG.fmtNum(rt.mean_job_duration_s, 1)} s` : 'Duration: —');
      setText('an-kpi-delta-pct', cm.avg_recovery_delta_pct != null ? `+${SG.fmtNum(cm.avg_recovery_delta_pct, 1)}%` : '—');
      setText('an-kpi-pair-sub', cm.avg_before_pct != null && cm.avg_after_pct != null ? `${SG.fmtNum(cm.avg_before_pct, 1)}% → ${SG.fmtNum(cm.avg_after_pct, 1)}%` : 'Paired PR delta');

      if (window.SGCharts?.renderDonut) {
        const ec = ls.energy_contribution_wh || {};
        const cols = { 'SG-P01': 'var(--blue)', 'SG-P02': 'var(--teal)', 'SG-P03': '#6366F1' };
        SGCharts.renderDonut(
          document.getElementById('an-donut-chart'),
          ['SG-P01', 'SG-P02', 'SG-P03'].map((pid) => ({ label: pid, value: Number(ec[pid]) || 0, color: cols[pid] })),
          { size: 152, stroke: 18, unit: 'Wh', digits: 3, centerLabel: 'Energy Wh', emptyText: 'No valid Wh samples yet' }
        );
        const byCode = (ls.fault_distribution || {}).by_code || {};
        const fCols = ['var(--warning)', 'var(--critical)', 'var(--blue)', 'var(--teal)', '#6366F1'];
        SGCharts.renderDonut(
          document.getElementById('an-fault-donut'),
          Object.entries(byCode).map(([code, cnt], idx) => ({
            label: code.replaceAll('_', ' ').toLowerCase(),
            value: Number(cnt) || 0,
            color: fCols[idx % fCols.length],
          })),
          { size: 152, stroke: 18, unit: '', digits: 0, centerLabel: 'Faults', emptyText: 'No faults recorded' }
        );
      }
      if (window.SGCharts?.renderLineTrend) {
        SGCharts.renderLineTrend(
          document.getElementById('an-loss-chart'),
          (ls.power_loss_series || []).map((pt) => ({ ts: pt.ts, value: pt.loss_w })),
          { unit: 'W', digits: 2, color: 'var(--warning)', height: 210, label: 'Power loss (expected − actual, W)', emptyText: 'No paired expected/actual loss samples yet.' }
        );
      }
    }

    // Irradiance vs generated power scatter plot
    if (hRes.ok && window.SGCharts?.renderScatterPlot) {
      const scatterPts = [];
      (hRes.data.events || []).forEach((row) => {
        try {
          const p = JSON.parse(row.payload);
          if (p.data_origin !== origin || p.quality !== 'valid') return;
          if (origin === 'simulated' && runId && p.sim_run_id !== runId) return;
          if (p.reference_light_value != null && p.power_w != null) {
            scatterPts.push({ x: Number(p.reference_light_value), y: Number(p.power_w), panel_id: p.panel_id });
          }
        } catch { /* skip malformed */ }
      });
      SGCharts.renderScatterPlot(document.getElementById('an-scatter-chart'), scatterPts, {
        xLabel: 'Reference light (relative, uncalibrated)',
        yLabel: 'Generated power (W)',
        yUnit: 'W',
        emptyText: 'No valid paired irradiance/power samples recorded yet.',
      });
    }

    // Before vs after cleaning grouped bars (uses exact keys from build_cleaning_comparisons!)
    if (window.SGCharts?.renderGroupedBars) {
      const comps = cRes.ok ? (cRes.data.comparisons || []) : [];
      SGCharts.renderGroupedBars(
        document.getElementById('an-clean-compare'),
        comps
          .filter((c) => c.before_ratio_pct != null || c.after_ratio_pct != null)
          .map((c) => ({
            label: c.panel_id || c.job_id,
            sub: c.state,
            before: c.before_ratio_pct,
            after: c.after_ratio_pct,
            delta: c.recovery_delta_pct,
          })),
        { unit: '%', emptyText: 'Run the automated demo or a cleaning workflow to populate paired before/after ratios.' }
      );
    }

    // Trends table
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

    // Benchmarks table & policy comparison bars
    const tbody = document.getElementById('an-bench-body');
    const policyBars = document.getElementById('an-policy-bars');
    if (bRes?.ok && (bRes.data.benchmarks || []).length) {
      const list = bRes.data.benchmarks;
      tbody.innerHTML = list.map((b) => `<tr>
        <td class="mono">${SG.esc(b.bench_id)}</td>
        <td>${SG.fmtTime(b.created_at)}</td>
        <td>${(b.scenarios || []).length}</td>
        <td>${SG.esc((b.seeds || []).join(', '))}</td>
        <td><a class="btn btn-sm" href="/web-api/simulation/benchmarks/${SG.esc(b.bench_id)}/export.csv">CSV</a></td>
      </tr>`).join('');
      const agg = (lRes.ok && lRes.data.latest_benchmark?.aggregates) || list[0].aggregates || {};
      if (policyBars && window.SGCharts?.renderBarComparison) {
        SGCharts.renderBarComparison(
          policyBars,
          Object.entries(agg).map(([pol, v]) => ({
            label: `${pol} (false=${v.total_false_dispatches ?? 0}, clean=${v.total_cleanings ?? 0})`,
            value: Number(v.sum_recovered_wh) || 0,
            color: pol === 'evidence_gated' ? 'var(--teal)' : 'var(--blue)',
          })),
          'Wh'
        );
      }
    } else {
      tbody.innerHTML = '<tr><td colspan="5" class="muted">—</td></tr>';
      if (policyBars && window.SGCharts?.renderBarComparison) {
        SGCharts.renderBarComparison(policyBars, [], 'Wh');
      }
    }
  }

  document.getElementById('an-bucket')?.addEventListener('change', load);
  load();
  loadResearchGuide();
});
