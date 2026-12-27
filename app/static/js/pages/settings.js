document.addEventListener('DOMContentLoaded', async () => {
  const sel = document.getElementById('tz-select');
  if (sel) {
    sel.value = localStorage.getItem('sg_tz') || '';
    sel.addEventListener('change', () => {
      localStorage.setItem('sg_tz', sel.value);
      SG.toast('Timezone updated', 'healthy');
    });
  }
  const res = await SG.api('/web-api/health');
  const el = document.getElementById('set-health');
  if (el) {
    el.innerHTML = res.ok
      ? `<span class="pill pill-healthy">OK · schema v${res.data.schema_version}</span>`
      : '<span class="pill pill-critical">Offline</span>';
  }
});
