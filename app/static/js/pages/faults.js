document.addEventListener('DOMContentLoaded', () => {
  let cachedFaults = [];

  function renderFaults() {
    const tbody = document.getElementById('faults-body');
    if (!tbody) return;
    const sev = document.getElementById('fault-filter-severity')?.value || 'all';
    const st = document.getElementById('fault-filter-state')?.value || 'all';
    const pan = document.getElementById('fault-filter-panel')?.value || 'all';
    const filtered = cachedFaults.filter((f) =>
      (sev === 'all' || f.severity === sev)
      && (st === 'all' || f.state === st)
      && (pan === 'all' || f.panel_id === pan)
    );
    if (filtered.length) {
      tbody.innerHTML = filtered.map((f) => `<tr>
        <td class="mono">${SG.esc(f.fault_id)}</td>
        <td>${SG.esc(f.panel_id)}</td>
        <td>${SG.esc(f.code)}</td>
        <td><span class="pill ${f.severity === 'critical' ? 'pill-critical' : f.severity === 'info' ? 'pill-info' : 'pill-warning'}">${SG.esc(f.severity)}</span></td>
        <td><span class="pill ${f.state === 'resolved' ? 'pill-healthy' : ''}">${SG.esc(f.state)}</span></td>
        <td>${f.recurrence_count || 1}</td>
        <td>${SG.fmtTime(f.last_seen)}</td>
        <td class="row-actions">
          <button class="btn btn-sm" data-fault-ack="${SG.esc(f.fault_id)}">Ack</button>
          <button class="btn btn-sm" data-fault-res="${SG.esc(f.fault_id)}">Resolve</button>
        </td>
      </tr>`).join('');
      tbody.querySelectorAll('[data-fault-ack]').forEach((b) => b.addEventListener('click', () => updateFault(b.dataset.faultAck, 'acknowledged')));
      tbody.querySelectorAll('[data-fault-res]').forEach((b) => b.addEventListener('click', () => updateFault(b.dataset.faultRes, 'resolved')));
    } else {
      tbody.innerHTML = `<tr><td colspan="8" class="muted">${cachedFaults.length ? 'No faults match selected filters.' : 'No faults for selected origin.'}</td></tr>`;
    }
  }

  async function load() {
    const origin = SG.getOrigin();
    const [stRes, nRes] = await Promise.all([
      SG.api(`/web-api/status?origin=${encodeURIComponent(origin)}`),
      SG.api(`/web-api/notifications?origin=${encodeURIComponent(origin)}`),
    ]);
    cachedFaults = stRes.ok ? (stRes.data.faults || []) : [];
    renderFaults();

    const nEl = document.getElementById('notif-list');
    if (nRes.ok && (nRes.data.notifications || []).length) {
      nEl.innerHTML = nRes.data.notifications.slice(0, 8).map((n) => `
        <div class="kv-row">
          <span class="kv-key">${SG.esc(n.title)} — ${SG.esc(n.message)}</span>
          <span class="kv-val">${n.state === 'open' ? `<button class="btn btn-sm" data-notif-ack="${n.id}">Ack</button>` : `<span class="pill pill-healthy">${SG.esc(n.state)}</span>`}</span>
        </div>`).join('');
      nEl.querySelectorAll('[data-notif-ack]').forEach((b) => b.addEventListener('click', async () => {
        const r = await SG.api('/web-api/notifications/ack', { method: 'POST', json: { id: Number(b.dataset.notifAck) } });
        if (r.ok) { SG.toast('Notification acknowledged', 'healthy'); load(); }
      }));
    } else nEl.textContent = 'No notifications.';

    const mEl = document.getElementById('maint-list');
    const maint = stRes.ok ? (stRes.data.maintenance || []) : [];
    mEl.innerHTML = maint.length
      ? maint.slice(0, 8).map((m) => `<div class="kv-row"><span class="kv-key"><strong>${SG.esc(m.panel_id)}</strong> · ${SG.esc(m.description)}</span><span class="kv-val">${SG.esc(m.state)}</span></div>`).join('')
      : 'No manual maintenance tickets yet.';
  }

  ['fault-filter-severity', 'fault-filter-state', 'fault-filter-panel'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', renderFaults);
  });

  async function updateFault(faultId, state) {
    const res = await SG.api('/web-api/fault/state', { method: 'POST', json: { fault_id: faultId, state, reason: 'web_operator_action' } });
    if (res.ok) { SG.toast(`Fault ${state}`, 'healthy'); load(); }
    else SG.toast(res.data.error || 'Update denied', 'critical');
  }

  document.getElementById('maint-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await SG.api('/web-api/maintenance', {
      method: 'POST',
      json: {
        panel_id: document.getElementById('mt-panel').value,
        fault_id: document.getElementById('mt-fault').value || null,
        description: document.getElementById('mt-desc').value,
      },
    });
    if (res.ok) {
      SG.toast(`Ticket #${res.data.id} created`, 'healthy');
      document.getElementById('mt-desc').value = '';
      load();
    } else SG.toast(res.data.error || 'Failed to create ticket', 'critical');
  });

  document.getElementById('faults-refresh-btn')?.addEventListener('click', load);
  load();
});
