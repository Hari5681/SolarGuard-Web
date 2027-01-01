document.addEventListener('DOMContentLoaded', () => {
  async function load() {
    const [dRes, aRes] = await Promise.all([
      SG.api('/web-api/devices'),
      SG.api('/web-api/audit/security'),
    ]);
    const dBody = document.getElementById('admin-devices-body');
    if (dRes.ok && (dRes.data.devices || []).length) {
      dBody.innerHTML = dRes.data.devices.map((d) => `<tr>
        <td><strong>${SG.esc(d.node_id)}</strong></td>
        <td>${SG.esc(d.data_origin)}</td>
        <td><span class="pill ${(d.connectivity || {}).status === 'online' ? 'pill-healthy' : (d.connectivity || {}).status === 'stale' ? 'pill-warning' : 'pill-critical'}">${SG.esc((d.connectivity || {}).status || 'offline')}</span></td>
        <td>${SG.fmtTime(d.last_seen)}</td>
        <td><button class="btn btn-sm" data-rot="${SG.esc(d.node_id)}">Rotate</button></td>
      </tr>`).join('');
      dBody.querySelectorAll('[data-rot]').forEach((btn) => btn.addEventListener('click', async () => {
        const r = await SG.api('/web-api/devices/rotate', { method: 'POST', json: { node_id: btn.dataset.rot } });
        if (r.ok) {
          document.getElementById('admin-token-out').innerHTML = `<div class="status-banner status-banner-info">New token for ${SG.esc(r.data.node_id)} (save now — shown once): <span class="mono">${SG.esc(r.data.token)}</span></div>`;
          SG.toast('Credential rotated', 'healthy');
          load();
        } else SG.toast(r.data.error || 'Rotate failed', 'critical');
      }));
    } else dBody.innerHTML = '<tr><td colspan="5" class="muted">No devices enrolled.</td></tr>';

    const aBody = document.getElementById('admin-audit-body');
    if (aRes.ok && (aRes.data.audit || []).length) {
      aBody.innerHTML = aRes.data.audit.slice(0, 30).map((a) => `<tr>
        <td>${SG.fmtTime(a.created_at)}</td>
        <td class="mono">${SG.esc(a.event_type)}</td>
        <td>${SG.esc(a.actor || '—')}</td>
        <td>${SG.esc(a.resource || '—')}</td>
        <td><span class="pill ${a.outcome === 'allowed' ? 'pill-healthy' : 'pill-critical'}">${SG.esc(a.outcome)}</span></td>
        <td class="muted">${SG.esc(a.detail || '')}</td>
      </tr>`).join('');
    } else aBody.innerHTML = '<tr><td colspan="6" class="muted">No security events logged.</td></tr>';
  }

  document.getElementById('admin-user-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await SG.api('/web-api/users', {
      method: 'POST',
      json: {
        username: document.getElementById('u-name').value,
        password: document.getElementById('u-pass').value,
        role: document.getElementById('u-role').value,
      },
    });
    if (res.ok) { SG.toast(`User ${res.data.username} created`, 'healthy'); e.target.reset(); load(); }
    else SG.toast(res.data.error || 'User creation failed', 'critical');
  });

  document.getElementById('admin-dev-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await SG.api('/web-api/devices/enroll', {
      method: 'POST',
      json: { node_id: document.getElementById('d-node').value, data_origin: document.getElementById('d-origin').value },
    });
    if (res.ok) {
      document.getElementById('admin-token-out').innerHTML = `<div class="status-banner status-banner-info">Issued token for ${SG.esc(res.data.node_id)} (${SG.esc(res.data.data_origin)}): <span class="mono">${SG.esc(res.data.token)}</span></div>`;
      SG.toast('Device enrolled', 'healthy');
      load();
    } else SG.toast(res.data.error || 'Enrollment blocked', 'critical');
  });

  let adminLoaded = false;
  function ensureAdminLoaded() {
    if (adminLoaded) return;
    adminLoaded = true;
    load();
  }
  window.addEventListener('sg:tab-change', (e) => {
    if (e.detail?.tab === 'users' || e.detail?.tab === 'audit') ensureAdminLoaded();
  });
  if (document.querySelector('.tab-panel[data-tab-panel="users"]')?.classList.contains('active') ||
      document.querySelector('.tab-panel[data-tab-panel="audit"]')?.classList.contains('active')) {
    ensureAdminLoaded();
  }
});
