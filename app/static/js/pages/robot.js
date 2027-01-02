document.addEventListener('DOMContentLoaded', () => {
  let lastKey;
  async function activity(s) {
    const key = [s.activeRun, s.robot?.boot_id, s.robot?.seq].join('/');
    if (key === lastKey) return;
    lastKey = key;
    const el = document.getElementById('activity');
    el.replaceChildren('—');
    if (!s.robot || (s.origin_filter === 'simulated' && !s.activeRun)) return;
    const res = await SG.api('/web-api/history?type=robot.status&origin='+s.origin_filter+'&limit=100');
    if (!res.ok || key !== lastKey) return;
    const states = [];
    for (const row of (res.data.events || []).reverse()) {
      const r = JSON.parse(row.payload);
      if (r.data_origin !== s.origin_filter || (s.activeRun && r.sim_run_id !== s.activeRun)) continue;
      const prev = states.at(-1);
      if (prev?.state !== r.state || prev?.target_panel !== r.target_panel) states.push(r);
    }
    if (key !== lastKey) return;
    if (states.length) el.replaceChildren(...states.slice(-6).map(r => {
      const label = document.createElement('span');
      label.className = 'pill pill-info';
      label.textContent = [r.source_time_utc?.slice(11,19),r.state,r.target_panel].filter(Boolean).join(' · ');
      label.title = r.source_time_utc || '';
      return label;
    }));
  }

  function render(s) {
    activity(s);
    const r = s.robot, d = s.dock;
    const show = (id, value) => {
      const el = document.getElementById(id);
      if (el.textContent !== String(value ?? '—')) el.textContent = value ?? '—';
    };
    const flag = (v, yes, no) => v == null ? '—' : v ? yes : no;
    ['SG-P01','SG-P02','SG-P03'].forEach((pid,i) => {
      const w = s.panels?.[pid]?.power_w;
      show(`topo-p${i+1}-sub`, w == null ? '—' : SG.fmtNum(w,2)+' W');
    });
    show('site-age', [s.connectivity?.robot?.status, r?.received_at && SG.fmtTime(r.received_at)].filter(Boolean).join(' · ') || '—');
    show('rb-state', r?.state);
    show('rb-target', r?.target_panel);
    show('rb-soc', r?.battery_soc == null ? '—' : r.battery_soc+'%');
    show('rb-pos', s.atDock ? 'Warehouse' : '—');
    show('rb-safety', flag(r?.obstacle,'Detected','Clear')+' / '+flag(r?.stop_active,'Active','Inactive'));
    show('rb-dist', r?.distance_cm == null ? '—' : SG.fmtNum(r.distance_cm, 1) + ' cm');
    show('rb-tilt', (r?.roll_deg == null && r?.pitch_deg == null) ? '—' : `${SG.fmtNum(r?.roll_deg, 1)}° / ${SG.fmtNum(r?.pitch_deg, 1)}°${r?.tilt_warning ? ' (warn)' : ''}`);
    show('rb-sensors', (r?.mpu6050_ok == null && r?.hcsr04_ok == null) ? '—' : `${flag(r?.mpu6050_ok,'OK','Fault')} / ${flag(r?.hcsr04_ok,'OK','Fault')}`);
    show('rb-motors', r?.motor_control_enabled == null ? '—' : (r.motor_control_enabled ? 'Enabled' : 'Disabled'));
    show('dk-contact', flag(d?.contact_confirmed,'Confirmed','Open'));
    show('dk-motion', flag(d?.motion_disabled,'Yes','No'));
    show('dk-charge', flag(d?.charge_allowed,'Allowed','Disabled'));
    show('dk-status', d?.charger_status?.replaceAll('_',' ').toLowerCase());
    document.getElementById('topo-robot').setAttribute('visibility', s.atDock ? 'visible' : 'hidden');
    show('topo-robot-label', s.atDock ? 'Dock confirmed' : 'Location unconfirmed');
  }

  SGLive.subscribe(render);
  SGLive.startSSE(SG.getOrigin());
});
