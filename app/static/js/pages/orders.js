document.addEventListener('DOMContentLoaded', () => {
  const STAGES = ['requested', 'accepted', 'running', 'returning', 'verifying', 'verified'];
  function stepperHtml(state) {
    const idx = STAGES.indexOf(state);
    return '<div class="stepper">' + STAGES.map((st, i) => {
      const cls = state === 'escalated' && i === 1 ? 'failed' : (i < idx ? 'done' : (i === idx ? 'active' : ''));
      return `<span class="step-dot ${cls}" title="${st}"></span>${i < STAGES.length - 1 ? `<span class="step-line ${i < idx ? 'done' : ''}"></span>` : ''}`;
    }).join('') + '</div>';
  }

  async function load() {
    const res = await SG.api(`/web-api/status?origin=${encodeURIComponent(SG.getOrigin())}`);
    const jBody = document.getElementById('orders-body');
    const aBody = document.getElementById('orders-audit-body');
    if (!res.ok) {
      jBody.innerHTML = '<tr><td colspan="7" class="muted">Backend unreachable.</td></tr>';
      return;
    }
    const sim = res.data.simulation || {};
    const jobs = sim.jobs || [];
    if (jobs.length) {
      jBody.innerHTML = jobs.map((j) => {
        const b = j.before ? `${SG.fmtNum(j.before.power_w, 1)}W` : '—';
        const a = j.after ? `${SG.fmtNum(j.after.power_w, 1)}W` : '—';
        return `<tr>
          <td class="mono">${SG.esc(j.job_id.slice(0, 14))}</td>
          <td>${SG.esc(j.panel_id)}</td>
          <td>${stepperHtml(j.state)}</td>
          <td><span class="pill ${j.state === 'verified' ? 'pill-healthy' : j.state === 'escalated' ? 'pill-critical' : 'pill-accent'}">${SG.esc(j.state)}</span></td>
          <td>${b} &rarr; ${a}</td>
          <td class="muted">${SG.esc(j.reason)}</td>
          <td>${SG.fmtTime(j.updated_at)}</td>
        </tr>`;
      }).join('');
    } else {
      jBody.innerHTML = '<tr><td colspan="7" class="muted">No simulated cleaning jobs recorded yet.</td></tr>';
    }
    const audit = sim.audit || [];
    aBody.innerHTML = audit.length
      ? audit.slice(0, 40).map((a) => `<tr><td>${SG.fmtTime(a.created_at)}</td><td class="mono">${SG.esc(String(a.run_id || '').slice(0, 12))}</td><td class="mono">${SG.esc(String(a.job_id || '—').slice(0, 12))}</td><td><span class="pill">${SG.esc(a.state)}</span></td><td class="muted">${SG.esc(a.reason)}</td></tr>`).join('')
      : '<tr><td colspan="5" class="muted">No audit entries yet.</td></tr>';
  }
  document.getElementById('orders-refresh-btn')?.addEventListener('click', load);
  load();
});
