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
