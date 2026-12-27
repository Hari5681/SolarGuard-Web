document.addEventListener('DOMContentLoaded', () => {
  const X_BY_TARGET = { 'SG-P01': 130, 'SG-P02': 310, 'SG-P03': 490 };

  function render(s) {
    const r = s.robot;
    const d = s.dock;
    ['SG-P01', 'SG-P02', 'SG-P03'].forEach((pid, i) => {
      const p = (s.panels || {})[pid];
      const lbl = document.getElementById(`topo-p${i + 1}-sub`);
      if (lbl) lbl.textContent = p && p.power_w != null ? `${SG.fmtNum(p.power_w, 1)} W` : 'Unknown';
    });

    document.getElementById('rb-state').textContent = r ? r.state || 'Unknown' : 'Unknown';
    document.getElementById('rb-target').textContent = r && r.target_panel ? r.target_panel : 'None';
    document.getElementById('rb-soc').textContent = r && r.battery_soc != null ? `${SG.fmtNum(r.battery_soc, 1)}%` : 'Unknown';
    document.getElementById('rb-pos').textContent = r ? String(r.position_valid) : 'Unknown';
    document.getElementById('rb-safety').textContent = r ? `obs=${r.obstacle} · stop=${r.stop_active}` : 'Unknown';

    document.getElementById('dk-contact').textContent = d ? (d.contact_confirmed ? 'Confirmed' : 'Open') : 'Unknown';
    document.getElementById('dk-motion').textContent = d ? String(d.motion_disabled) : 'Unknown';
    document.getElementById('dk-charge').textContent = d ? (d.charge_allowed ? 'Allowed' : 'Disabled') : 'Unknown';
    document.getElementById('dk-status').textContent = d ? d.charger_status || 'Unknown' : 'Unknown';
    document.getElementById('topo-dock-sub').textContent = d ? (d.contact_confirmed ? 'Docked' : 'Open') : 'Unknown';

    // Glide robot strictly from observed target_panel/state
    const g = document.getElementById('topo-robot');
    const lbl = document.getElementById('topo-robot-label');
    if (g && lbl) {
      let x = 650;
      let text = 'Dock / Unknown';
      if (r && r.state === 'docked') {
        x = 650; text = 'Docked';
      } else if (r && r.target_panel && X_BY_TARGET[r.target_panel]) {
        x = X_BY_TARGET[r.target_panel];
        text = `${r.state || 'Active'} · ${r.target_panel}`;
      }
      g.setAttribute('transform', `translate(${x}, 168)`);
      lbl.textContent = text;
    }
  }

  document.getElementById('test-cmd-block-btn')?.addEventListener('click', async () => {
    const res = await SG.api('/web-api/command', { method: 'POST', json: { action: 'move_test' } });
    if (res.status === 403) {
      SG.toast(`Denied safely (HTTP 403): ${res.data.reason || 'HARDWARE_ACTUATION_DISABLED'}`, 'healthy');
    } else {
      SG.toast(`Unexpected status ${res.status}`, 'critical');
    }
  });

  SGLive.subscribe(render);
  SGLive.startSSE(SG.getOrigin());
});
