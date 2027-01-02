document.addEventListener('DOMContentLoaded', () => {
  let labTimer = null;
  let labHistory = [];
  let demoPaused = false;

  const bindSlider = (id, outId, fmt) => {
    const el = document.getElementById(id);
    const out = document.getElementById(outId);
    if (!el || !out) return;
    const sync = () => { out.textContent = fmt(el.value); };
    el.addEventListener('input', sync);
    sync();
  };
  bindSlider('lab-sun', 'lab-sun-val', (v) => Number(v).toFixed(2));
  bindSlider('lab-temp', 'lab-temp-val', (v) => `${v} °C`);
  bindSlider('lab-dust', 'lab-dust-val', (v) => `${v}%`);
  bindSlider('lab-shade', 'lab-shade-val', (v) => `${v}%`);
  bindSlider('lab-soc', 'lab-soc-val', (v) => `${v}%`);
  bindSlider('lab-speed', 'lab-speed-val', (v) => `${v}x`);

  function renderLabCharts() {
    if (!window.SGCharts?.renderLineTrend) return;
    SGCharts.renderLineTrend(
      document.getElementById('lab-power-chart'),
      labHistory.map((h) => ({ ts: h.timestamp_utc, value: h.connectivity_offline ? null : h.total_power_w })),
      { unit: 'W', digits: 2, color: 'var(--blue)', height: 148, label: 'Array power (W · simulated)', emptyText: 'Step or stream to plot simulated array power.' }
    );
    SGCharts.renderLineTrend(
      document.getElementById('lab-battery-chart'),
      labHistory.map((h) => ({ ts: h.timestamp_utc, value: h.battery_soc })),
      { unit: '%', digits: 0, color: 'var(--teal)', minY: 0, maxY: 100, threshold: 25, height: 148, label: 'Robot battery SoC (%)', emptyText: 'Step or stream to plot battery timeline.' }
    );
  }

  async function labStep() {
    const faultSel = document.getElementById('lab-sensor-fault')?.value || '';
    const payload = {
      sunlight: Number(document.getElementById('lab-sun').value),
      ambient_temp_c: Number(document.getElementById('lab-temp').value),
      dust_pct: Number(document.getElementById('lab-dust').value),
      shading_pct: Number(document.getElementById('lab-shade').value),
      robot_battery_soc: Number(document.getElementById('lab-soc').value),
      speed: Number(document.getElementById('lab-speed').value),
      target_panel: document.getElementById('lab-target').value,
      sensor_fault_panel: faultSel || null,
      obstacle: document.getElementById('lab-obstacle').checked,
      connectivity_offline: document.getElementById('lab-offline').checked,
    };
    const res = await SG.api('/web-api/simulation/interactive/step', { method: 'POST', json: payload });
    if (!res.ok) { SG.toast(res.data.error || 'Lab step failed', 'critical'); return; }
    labHistory.push(res.data);
    labHistory = labHistory.slice(-40);
    const pill = document.getElementById('lab-run-pill');
    if (pill) pill.textContent = `${res.data.run_id} · step ${res.data.step}`;
    renderLabCharts();
  }

  function stopStream() {
    if (labTimer) { clearInterval(labTimer); labTimer = null; }
    const btn = document.getElementById('lab-stream-btn');
    if (btn) btn.textContent = 'Start auto-stream';
  }

  document.getElementById('lab-step-btn')?.addEventListener('click', labStep);
  document.getElementById('lab-stream-btn')?.addEventListener('click', () => {
    if (labTimer) { stopStream(); return; }
    document.getElementById('lab-stream-btn').textContent = 'Stop auto-stream';
    labStep();
    labTimer = setInterval(labStep, 2000);
  });
  document.getElementById('lab-reset-btn')?.addEventListener('click', async () => {
    stopStream();
    const res = await SG.api('/web-api/simulation/interactive/reset', { method: 'POST', json: {} });
    if (res.ok) {
      labHistory = [];
      const pill = document.getElementById('lab-run-pill');
      if (pill) pill.textContent = `${res.data.run_id} · reset`;
      renderLabCharts();
      SG.toast('Interactive lab reset', 'healthy');
    }
  });
  renderLabCharts();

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
      tbody.innerHTML = '<tr><td colspan="9" class="muted">No saved simulation runs yet.</td></tr>';
      return;
    }
    tbody.innerHTML = res.data.runs.map((r) => {
      const m = (r.result || {}).metrics || {};
      const wh = (r.result || {}).total_generated_wh;
      return `<tr>
        <td class="mono">${SG.esc(r.run_id)}</td>
        <td>${SG.esc(r.scenario)}</td>
        <td>${SG.esc((r.config || {}).policy || 'no_clean')}</td>
        <td>${SG.esc(r.seed)}</td>
        <td><span class="pill ${r.state === 'completed' ? 'pill-healthy' : r.state === 'paused' ? 'pill-warning' : 'pill-info'}">${SG.esc(r.state)}</span></td>
        <td>${r.step_index}/${r.total_steps} <progress aria-label="Run progress" value="${Number(r.step_index)}" max="${Number(r.total_steps)}"></progress></td>
        <td>${m.cleaning_count ?? 0} / ${m.maintenance_escalations ?? 0}</td>
        <td>${wh != null ? SG.fmtNum(wh, 3) : '—'}</td>
        <td class="row-actions">
          <button class="btn btn-sm" data-sim-act="step" data-rid="${SG.esc(r.run_id)}">Step</button>
          <button class="btn btn-sm" data-sim-act="pause" data-rid="${SG.esc(r.run_id)}">Pause</button>
          <button class="btn btn-sm" data-sim-act="resume" data-rid="${SG.esc(r.run_id)}">Resume</button>
          <button class="btn btn-sm" data-sim-act="stop" data-rid="${SG.esc(r.run_id)}">Stop</button>
          <button class="btn btn-sm" data-sim-act="reset" data-rid="${SG.esc(r.run_id)}">Reset</button>
        </td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('tr').forEach((row, i) => {
      const run = res.data.runs[i];
      if (run.step_index >= run.total_steps || run.state === 'stopped') {
        row.querySelectorAll('[data-sim-act]:not([data-sim-act="reset"])').forEach((btn) => btn.remove());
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
    if (res.ok) { SG.toast(`Created ${res.data.run_id} (${res.data.state})`, 'healthy'); loadRuns(); }
    else SG.toast(res.data.error || 'Failed to start run', 'critical');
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
      Object.entries(agg).map(([p, v]) => ({
        label: `${p} (false=${v.total_false_dispatches}, clean=${v.total_cleanings})`,
        value: v.sum_recovered_wh,
        color: p === 'evidence_gated' ? 'var(--teal)' : 'var(--blue)',
      })),
      'Wh recovered'
    );
    document.getElementById('sim-bench-summary').innerHTML = `<div class="status-banner status-banner-info">Synthetic benchmark <strong>${SG.esc(res.data.bench_id)}</strong> complete (uncalibrated; not field savings).</div>`;
    SG.toast('Benchmark complete', 'healthy');
  });

  async function refreshDemoStatus() {
    const res = await SG.api('/web-api/simulation/demo/status');
    if (!res.ok) return;
    const d = res.data;
    demoPaused = Boolean(d.paused);
    const pill = document.getElementById('demo-status-pill');
    const startBtn = document.getElementById('demo-start-btn');
    const pauseBtn = document.getElementById('demo-pause-btn');
    const stopBtn = document.getElementById('demo-stop-btn');
    const meta = document.getElementById('demo-meta');
    if (pill) {
      pill.textContent = !d.running ? 'Stopped' : d.paused ? `Paused · ${d.stage || ''}` : `Running · ${String(d.stage || 'live').replaceAll('_', ' ')}`;
      pill.className = 'pill ' + (!d.running ? '' : d.paused ? 'pill-warning' : 'pill-healthy');
    }
    if (startBtn) startBtn.disabled = Boolean(d.running);
    if (pauseBtn) { pauseBtn.disabled = !d.running; pauseBtn.textContent = d.paused ? 'Resume' : 'Pause'; }
    if (stopBtn) stopBtn.disabled = !d.running;
    if (meta) {
      meta.textContent = d.run_id
        ? `${d.run_id} · step ${d.step_index}/${d.total_steps} · ${d.events_emitted} events${d.job_id ? ' · job active' : ''}`
        : '—';
    }
  }

  document.getElementById('demo-start-btn')?.addEventListener('click', async () => {
    const res = await SG.api('/web-api/simulation/demo/start', {
      method: 'POST',
      json: {
        scenario: document.getElementById('demo-scenario').value,
        policy: document.getElementById('demo-policy').value,
        interval_seconds: Number(document.getElementById('demo-interval').value),
        seed: 42,
        loop: true,
        prime_steps: 4,
      },
    });
    if (res.ok) { SG.toast(`8-stage demo started (${res.data.run_id})`, 'healthy'); refreshDemoStatus(); }
    else SG.toast(res.data?.error || 'Could not start demo', 'critical');
  });

  document.getElementById('demo-pause-btn')?.addEventListener('click', async () => {
    const ep = demoPaused ? '/web-api/simulation/demo/resume' : '/web-api/simulation/demo/pause';
    const res = await SG.api(ep, { method: 'POST', json: {} });
    if (res.ok) refreshDemoStatus();
  });

  document.getElementById('demo-stop-btn')?.addEventListener('click', async () => {
    const res = await SG.api('/web-api/simulation/demo/stop', { method: 'POST', json: {} });
    if (res.ok) { SG.toast('Continuous demo stopped', 'healthy'); refreshDemoStatus(); }
  });

  const demoPoll = setInterval(refreshDemoStatus, 2000);
  window.addEventListener('beforeunload', () => { stopStream(); clearInterval(demoPoll); });
  refreshDemoStatus();
  loadScenarios();
  loadRuns();
});
