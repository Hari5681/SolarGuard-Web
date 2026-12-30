/* Compact Alert Notification Center, Offline Voice Toggle & Warehouse LED/Buzzer/OLED Preview */
document.addEventListener('DOMContentLoaded', () => {
  async function loadAlerts() {
    const origin = SG.getOrigin();
    const [aRes, wRes] = await Promise.all([
      SG.api(`/web-api/alerts?origin=${encodeURIComponent(origin)}`),
      SG.api(`/web-api/warehouse/alert-state?origin=${encodeURIComponent(origin)}`),
    ]);

    if (aRes.ok) {
      const voice = aRes.data.voice || {};
      const vt = document.getElementById('alert-voice-toggle');
      const whVt = document.getElementById('wh-voice-toggle');
      const vol = document.getElementById('alert-voice-vol');
      if (vt) vt.checked = Boolean(voice.voice_enabled);
      if (whVt) whVt.checked = Boolean(voice.voice_enabled);
      if (vol && voice.volume != null) vol.value = String(voice.volume);

      const body = document.getElementById('alert-history-body');
      if (body) {
        const list = aRes.data.alerts || [];
        if (!list.length) {
          body.innerHTML = '<tr><td colspan="7" class="muted">—</td></tr>';
        } else {
          body.innerHTML = list.map(a => `<tr>
            <td class="mono">${SG.esc(a.alert_id)}</td>
            <td><span class="pill ${a.data_origin === 'device' ? 'pill-healthy' : 'pill-info'}">${SG.esc(a.data_origin)}</span></td>
            <td>${SG.esc(a.condition.replaceAll('_', ' '))}</td>
            <td><span class="pill ${a.severity === 'critical' ? 'pill-critical' : a.severity === 'warning' ? 'pill-warning' : 'pill-info'}">${SG.esc(a.severity)}</span></td>
            <td>${SG.esc(a.message)}</td>
            <td class="mono">${SG.esc(a.led_color)} (${SG.esc(a.led_pattern)}) / ${SG.esc(a.buzzer_pattern)}</td>
            <td>${a.acknowledged ? '<span class="faint">Acked</span>' : `<button class="btn btn-sm" type="button" data-alert-ack="${SG.esc(a.alert_id)}">Ack</button>`}</td>
          </tr>`).join('');
          body.querySelectorAll('[data-alert-ack]').forEach(btn => {
            btn.addEventListener('click', async () => {
              const r = await SG.api('/web-api/alerts/ack', { method: 'POST', json: { alert_id: btn.dataset.alertAck } });
              if (r.ok) { SG.toast('Alert acknowledged', 'healthy'); loadAlerts(); }
              else SG.toast(r.data?.error || 'Ack failed', 'critical');
            });
          });
        }
      }
    }

    if (wRes.ok) {
      const w = wRes.data;
      const dot = document.getElementById('wh-led-dot');
      if (dot && w.rgb_led?.rgb) {
        const [r, g, b] = w.rgb_led.rgb;
        dot.style.background = `rgb(${r},${g},${b})`;
        dot.title = `${w.rgb_led.color} (${w.rgb_led.pattern})`;
      }
      const o1 = document.getElementById('wh-oled-1');
      const o2 = document.getElementById('wh-oled-2');
      const bz = document.getElementById('wh-buzzer');
      const pill = document.getElementById('wh-alarm-pill');
      if (o1) o1.textContent = w.oled_line1 || 'SOLARGUARD OK';
      if (o2) o2.textContent = w.oled_line2 || '—';
      if (bz) bz.textContent = w.hardware_alarm_allowed ? w.buzzer_pattern : `${w.buzzer_preview || w.buzzer_pattern} (sim muted)`;
      if (pill) {
        pill.className = 'pill ' + (w.severity === 'critical' ? 'pill-critical' : w.severity === 'warning' ? 'pill-warning' : 'pill-healthy');
        pill.textContent = w.hardware_alarm_allowed ? w.condition.replaceAll('_', ' ') : `SIM · ${w.condition.replaceAll('_', ' ')}`;
      }
    }
  }

  async function saveVoice(enabled, volume) {
    const body = {};
    if (enabled !== undefined) body.enabled = enabled;
    if (volume !== undefined) body.volume = Number(volume);
    const r = await SG.api('/web-api/alerts/voice', { method: 'POST', json: body });
    if (r.ok) SG.toast(`Voice ${r.data.voice_enabled ? 'on' : 'off'} (${r.data.volume}%)`, 'healthy');
    loadAlerts();
  }

  document.getElementById('alert-voice-toggle')?.addEventListener('change', e => saveVoice(e.target.checked, undefined));
  document.getElementById('wh-voice-toggle')?.addEventListener('change', e => saveVoice(e.target.checked, undefined));
  document.getElementById('alert-voice-vol')?.addEventListener('change', e => saveVoice(undefined, e.target.value));
  document.getElementById('alert-refresh-btn')?.addEventListener('click', loadAlerts);
  document.getElementById('wh-refresh-alert-btn')?.addEventListener('click', loadAlerts);

  document.getElementById('alert-test-emit-btn')?.addEventListener('click', async () => {
    const condition = document.getElementById('alert-test-cond').value;
    const panel_id = document.getElementById('alert-test-panel').value;
    const r = await SG.api('/web-api/alerts/emit', {
      method: 'POST',
      json: { condition, panel_id, data_origin: 'simulated', force: true, speak: document.getElementById('alert-voice-toggle')?.checked ?? false },
    });
    if (r.ok) { SG.toast(`Emitted simulated ${condition}`, 'accent'); loadAlerts(); }
    else SG.toast(r.data?.error || 'Emit failed', 'critical');
  });

  window.addEventListener('sg:origin-change', loadAlerts);
  loadAlerts();
});
