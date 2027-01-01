document.addEventListener('DOMContentLoaded', () => {
  async function loadScenarios() {
    const res = await SG.api('/web-api/simulation/scenarios');
    const sel = document.getElementById('sim-scenario');
    if (res.ok && sel) {
      sel.innerHTML = (res.data.scenarios || []).map((s) => `<option value="${SG.esc(s.scenario)}">${SG.esc(s.scenario)} (${s.total_steps} steps)</option>`).join('');
    }
  }

  async function loadRuns() {
    const res = await SG.api('/web-api/simulation/runs');
    const tbody = document.getElementById('sim-runs-body');
    if (!res.ok || !(res.data.runs || []).length) {
      tbody.innerHTML = '<tr><td colspan="7" class="muted">No simulation runs yet.</td></tr>';
      return;
    }
    tbody.innerHTML = res.data.runs.map((r) => `<tr>
      <td class="mono">${SG.esc(r.run_id)}</td>
      <td>${SG.esc(r.scenario)}</td>
      <td>${SG.esc((r.config || {}).policy || 'no_clean')}</td>
      <td><span class="pill ${r.state === 'completed' ? 'pill-healthy' : r.state === 'paused' ? 'pill-warning' : 'pill-accent'}">${SG.esc(r.state)}</span></td>
      <td>${r.step_index}/${r.total_steps}<progress aria-label="Run progress" value="${Number(r.step_index)}" max="${Number(r.total_steps)}"></progress></td>
      <td>${SG.fmtTime(r.virtual_time_utc)}</td>
      <td class="row-actions">
        <button class="btn btn-sm" data-sim-act="step" data-rid="${SG.esc(r.run_id)}">Step</button>
        <button class="btn btn-sm" data-sim-act="pause" data-rid="${SG.esc(r.run_id)}">Pause</button>
        <button class="btn btn-sm" data-sim-act="resume" data-rid="${SG.esc(r.run_id)}">Resume</button>
        <button class="btn btn-sm" data-sim-act="stop" data-rid="${SG.esc(r.run_id)}">Stop</button>
        <button class="btn btn-sm" data-sim-act="reset" data-rid="${SG.esc(r.run_id)}">Reset</button>
      </td>
    </tr>`).join('');
    tbody.querySelectorAll('tr').forEach((row,i) => {
      const run = res.data.runs[i];
      if (run.step_index >= run.total_steps || run.state === 'stopped') {
        row.querySelectorAll('[data-sim-act]:not([data-sim-act="reset"])').forEach(btn => btn.remove());
      }
    });
    tbody.querySelectorAll('[data-sim-act]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await SG.api(`/web-api/simulation/runs/${btn.dataset.rid}/control`, {
          method: 'POST', json: { action: btn.dataset.simAct },
        });
        if (res.ok) { SG.toast(`Run ${btn.dataset.simAct}: ${res.data.state}`, 'healthy'); loadRuns(); }
        else SG.toast(res.data.error || 'Action denied', 'critical');
      });
    });
  }

  async function createRun(autoRun) {
    const res = await SG.api('/web-api/simulation/runs', {
      method: 'POST',
      json: {
        scenario: document.getElementById('sim-scenario').value,
        policy: document.getElementById('sim-policy').value,
        seed: Number(document.getElementById('sim-seed').value || 42),
        ingest_events: document.getElementById('sim-ingest').checked,
        auto_run: autoRun,
      },
    });
    if (res.ok) {
      SG.toast(`Created ${res.data.run_id} (${res.data.state})`, 'healthy');
      loadRuns();
    } else SG.toast(res.data.error || 'Failed to start run', 'critical');
  }

  document.getElementById('sim-create-form')?.addEventListener('submit', (e) => { e.preventDefault(); createRun(true); });
  document.getElementById('sim-step-create-btn')?.addEventListener('click', () => createRun(false));
  document.getElementById('sim-refresh-btn')?.addEventListener('click', loadRuns);

  document.getElementById('sim-run-bench-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('sim-run-bench-btn');
    btn.disabled = true;
    btn.textContent = 'Running…';
    const res = await SG.api('/web-api/simulation/benchmarks', {
      method: 'POST',
      json: { scenarios: ['healthy', 'shading', 'long_gradual_dust', 'long_mixed_soiling_and_shade'], seeds: [11, 22] },
    });
    btn.disabled = false;
    btn.textContent = 'Run paired benchmark';
    if (!res.ok) { SG.toast(res.data.error || 'Benchmark failed', 'critical'); return; }
    const agg = res.data.aggregates || {};
    SGCharts.renderBarComparison(
      document.getElementById('sim-bench-bars'),
      Object.entries(agg).map(([p, v]) => ({ label: `${p} (false=${v.total_false_dispatches}, clean=${v.total_cleanings})`, value: v.sum_recovered_wh, color: p === 'evidence_gated' ? 'var(--healthy)' : 'var(--accent)' })),
      'Wh recovered'
    );
    document.getElementById('sim-bench-summary').innerHTML = `<div class="status-banner status-banner-info">Synthetic benchmark <strong>${SG.esc(res.data.bench_id)}</strong> complete (uncalibrated; not field savings).</div>`;
    SG.toast('Benchmark complete', 'healthy');
  });

  // Interactive Physics Simulation Lab (canonical v0.1 simulated API)
  const labHistory = [];
  const labSnapshots = [];
  let labTimer = null;

  function syncSliderLabels() {
    const map = [
      ['lab-sunlight', 'lab-sunlight-val', (v) => Number(v).toFixed(2)],
      ['lab-temp', 'lab-temp-val', (v) => `${v} °C`],
      ['lab-dust', 'lab-dust-val', (v) => `${v}%`],
      ['lab-shading', 'lab-shading-val', (v) => `${v}%`],
      ['lab-battery', 'lab-battery-val', (v) => `${v}%`],
    ];
    map.forEach(([id, outId, fmt]) => {
      const el = document.getElementById(id);
      const out = document.getElementById(outId);
      if (el && out) out.textContent = fmt(el.value);
    });
  }

  function renderLabCharts() {
    if (!window.SGCharts?.renderLineTrend) return;
    SGCharts.renderLineTrend(
      document.getElementById('lab-power-chart'),
      labHistory.map((h) => ({ ts: h.timestamp_utc, value: h.total_power_w })),
      { unit: 'W', digits: 2, color: 'var(--accent)', height: 145, label: 'Array power (W · simulated)', emptyText: 'Step or stream to plot array power (W).' }
    );
    SGCharts.renderLineTrend(
      document.getElementById('lab-battery-chart'),
      labHistory.map((h) => ({ ts: h.timestamp_utc, value: h.battery_soc })),
      { unit: '%', digits: 0, minY: 0, maxY: 100, threshold: 25, color: 'var(--teal)', height: 145, label: 'Robot battery SOC (% · simulated)', emptyText: 'Step or stream to plot robot battery (%).' }
    );
  }

  function renderSnapshots() {
    const wrap = document.getElementById('lab-snap-wrap');
    const tbody = document.getElementById('lab-snapshots-body');
    if (!wrap || !tbody) return;
    wrap.hidden = !labSnapshots.length;
    tbody.innerHTML = labSnapshots.map((s, idx) => {
      const ratio = s.total_expected_w > 0 ? `${SG.fmtNum((s.total_power_w / s.total_expected_w) * 100, 1)}%` : '—';
      return `<tr>
        <td>${idx + 1}</td>
        <td>${SG.esc(s.target_panel)}${s.sensor_fault_panel ? ` · fault ${SG.esc(s.sensor_fault_panel)}` : ''}${s.connectivity_offline ? ' · offline' : ''}</td>
        <td class="tabular">${SG.fmtNum(s.sunlight, 2)}</td>
        <td class="tabular">${SG.fmtNum(s.dust_pct, 0)}% / ${SG.fmtNum(s.shading_pct, 0)}%</td>
        <td class="tabular">${SG.fmtNum(s.total_power_w, 2)} W</td>
        <td class="tabular">${SG.fmtNum(s.total_expected_w, 2)} W</td>
        <td class="tabular"><strong>${ratio}</strong></td>
        <td class="tabular">${SG.fmtNum(s.battery_soc, 0)}%</td>
      </tr>`;
    }).join('');
  }

  function labPayload() {
    return {
      sunlight: Number(document.getElementById('lab-sunlight')?.value || 0.85),
      ambient_temp_c: Number(document.getElementById('lab-temp')?.value || 30),
      dust_pct: Number(document.getElementById('lab-dust')?.value || 0),
      shading_pct: Number(document.getElementById('lab-shading')?.value || 0),
      target_panel: document.getElementById('lab-target')?.value || 'SG-P02',
      sensor_fault_panel: document.getElementById('lab-fault')?.value || null,
      robot_battery_soc: Number(document.getElementById('lab-battery')?.value || 85),
      obstacle: Boolean(document.getElementById('lab-obstacle')?.checked),
      connectivity_offline: Boolean(document.getElementById('lab-offline')?.checked),
      speed: Number(document.getElementById('lab-speed')?.value || 1),
    };
  }

  async function labStep() {
    const res = await SG.api('/web-api/simulation/interactive/step', {
      method: 'POST',
      json: labPayload(),
    });
    if (!res.ok) {
      stopLabStream();
      SG.toast(res.data?.error || 'Simulation step denied', 'critical');
      return;
    }
    const snap = res.data;
    labHistory.push(snap);
    if (labHistory.length > 40) labHistory.shift();
    const meta = document.getElementById('lab-meta-out');
    if (meta) {
      const rp = snap.total_expected_w > 0 ? SG.fmtNum((snap.total_power_w / snap.total_expected_w) * 100, 1) + '%' : '—';
      meta.textContent = `Step #${snap.step} · ${SG.fmtNum(snap.total_power_w, 2)}/${SG.fmtNum(snap.total_expected_w, 2)} W (${rp}) · ${snap.events_emitted} events`;
    }
    const pill = document.getElementById('lab-state-pill');
    if (pill) {
      pill.className = 'pill ' + (snap.connectivity_offline ? 'pill-warning' : 'pill-healthy');
      pill.textContent = snap.connectivity_offline ? 'Offline sim · dropped' : labTimer ? 'Streaming · Simulated' : 'Stepped · Simulated';
    }
    renderLabCharts();
  }

  function stopLabStream() {
    if (labTimer) {
      clearInterval(labTimer);
      labTimer = null;
    }
    const btn = document.getElementById('lab-toggle-btn');
    if (btn) btn.textContent = 'Auto-stream';
    const pill = document.getElementById('lab-state-pill');
    if (pill && pill.textContent.startsWith('Streaming')) pill.textContent = 'Paused · Simulated';
  }

  ['lab-sunlight', 'lab-temp', 'lab-dust', 'lab-shading', 'lab-battery'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', syncSliderLabels);
  });
  document.getElementById('lab-step-btn')?.addEventListener('click', labStep);
  document.getElementById('lab-toggle-btn')?.addEventListener('click', () => {
    if (labTimer) {
      stopLabStream();
      return;
    }
    const speed = Number(document.getElementById('lab-speed')?.value || 1);
    const intervalMs = Math.max(400, Math.round(1600 / speed));
    document.getElementById('lab-toggle-btn').textContent = 'Pause stream';
    labStep();
    labTimer = setInterval(labStep, intervalMs);
  });
  document.getElementById('lab-snap-btn')?.addEventListener('click', () => {
    if (!labHistory.length) { SG.toast('Run at least one step before saving a snapshot', 'warning'); return; }
    labSnapshots.push(labHistory.at(-1));
    renderSnapshots();
    SG.toast(`Saved snapshot #${labSnapshots.length}`, 'healthy');
  });
  document.getElementById('lab-reset-btn')?.addEventListener('click', async () => {
    stopLabStream();
    const res = await SG.api('/web-api/simulation/interactive/reset', { method: 'POST', json: {} });
    if (!res.ok) { SG.toast(res.data?.error || 'Reset denied', 'critical'); return; }
    labHistory.length = 0;
    labSnapshots.length = 0;
    renderLabCharts();
    renderSnapshots();
    const meta = document.getElementById('lab-meta-out');
    if (meta) meta.textContent = 'Lab reset — ready';
    const pill = document.getElementById('lab-state-pill');
    if (pill) { pill.className = 'pill pill-info'; pill.textContent = 'Idle · Simulated'; }
    SG.toast('Simulation lab reset', 'healthy');
  });
  window.addEventListener('beforeunload', stopLabStream);
  syncSliderLabels();

  let simLoaded = false;
  function ensureLoaded() {
    if (simLoaded) return;
    simLoaded = true;
    loadScenarios();
    loadRuns();
  }
  window.addEventListener('sg:tab-change', (e) => {
    if (e.detail?.tab === 'simulation') ensureLoaded();
  });
  if (!document.querySelector('[data-tab-panel="simulation"]') ||
      document.querySelector('.tab-panel[data-tab-panel="simulation"]')?.classList.contains('active')) {
    ensureLoaded();
  }
});
