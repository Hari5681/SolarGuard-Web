document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-open-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelector(`.tab-btn[data-tab="${btn.dataset.openTab}"]`)?.click();
    });
  });
  const source = document.getElementById('ev-origin');
  if (SG.getOrigin() === 'replay') {
    source.closest('form').querySelectorAll('input,select,button').forEach(el => el.disabled = true);
    source.add(new Option('Replay · read only','replay'));
  }
  if (SG.getOrigin() !== 'simulated') {
    for (const id of ['ev-cfg','fuse-cfg']) document.getElementById(id).value = '';
  }
  source.value = SG.getOrigin();
  source.disabled = true;
  const dialog = document.getElementById('review');
  const form = document.getElementById('review-form');
  const photo = document.getElementById('review-photo');
  const save = document.getElementById('save-review');
  document.getElementById('cancel-review').onclick = () => dialog.close();
  photo.onload = () => { save.disabled = false; };
  photo.onerror = () => { photo.alt = 'Image unavailable'; save.disabled = true; };
  form.onsubmit = async event => {
    event.preventDefault();
    save.disabled = true;
    const r = await SG.api('/web-api/evidence/review', {
      method:'POST', json:{evidence_id:form.dataset.eid, vision_class:form.elements.observation.value, quality:form.elements.quality.value}
    });
    save.disabled = false;
    if (r.ok) { dialog.close(); SG.toast('Review saved','healthy'); load(); }
    else SG.toast(r.data.error || 'Review failed','critical');
  };
  async function load() {
    const [evRes, mRes, dRes, pRes] = await Promise.all([
      SG.api('/web-api/evidence'),
      SG.api('/web-api/ai/models'),
      SG.api('/web-api/ai/decisions'),
      SG.api('/web-api/ai/pipeline-status'),
    ]);

    const pEl = document.getElementById('ai-pipeline-status');
    if (pEl && pRes.ok) {
      const pipe = pRes.data.pipeline || {};
      const mb = pRes.data.mobilenet_v3_small || {};
      const deps = pipe.dependencies || {};
      pEl.innerHTML = `<div class="grid-3">
        <div class="glass-panel glass-panel-flat">
          <strong>Classical OpenCV baseline</strong>
          <div style="margin-top:8px"><span class="pill ${pipe.classical_opencv_ready ? 'pill-healthy' : 'pill-warning'}">${pipe.classical_opencv_ready ? 'Ready' : 'Optional deps missing'}</span></div>
        </div>
        <div class="glass-panel glass-panel-flat">
          <strong>MobileNetV3-Small (CPU)</strong>
          <div style="margin-top:8px"><span class="pill ${mb.ready ? 'pill-healthy' : 'pill-warning'}">${mb.ready ? 'Runtime ready' : 'Optional torch missing'}</span></div>
        </div>
        <div class="glass-panel glass-panel-flat">
          <strong>Local packages</strong>
          <div style="margin-top:6px;font-size:12px" class="muted">${Object.entries(deps).map(([k, v]) => `${SG.esc(k)}: ${v ? 'yes' : 'no'}`).join(' · ')}</div>
        </div>
      </div>`;
    } else if (pEl) pEl.textContent = '—';

    const tbody = document.getElementById('ai-evidence-body');
    const evidence = evRes.ok ? (evRes.data.evidence || []).filter(e => e.data_origin === SG.getOrigin()) : [];
    if (evidence.length) {
      tbody.innerHTML = evidence.map((e) => `<tr>
        <td class="mono">${SG.esc(e.evidence_id)}</td>
        <td>${SG.esc(e.panel_id)}</td>
        <td>${SG.esc(e.data_origin)}</td>
        <td><span class="pill ${e.quality === 'valid' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(e.quality)}</span></td>
        <td>${SG.esc(e.vision_class || 'unknown')}</td>
        <td>${e.reviewed_by ? SG.esc(e.reviewed_by) : '<span class="faint">Pending</span>'}</td>
        <td><button class="btn btn-sm" data-review-id="${SG.esc(e.evidence_id)}">Review</button></td>
      </tr>`).join('');
      tbody.querySelectorAll('[data-review-id]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.dataset.reviewId;
          form.reset();
          form.dataset.eid = eid;
          save.disabled = true;
          photo.src = '/web-api/evidence/'+encodeURIComponent(eid)+'/image';
          dialog.showModal();
        });
      });
    } else {
      tbody.innerHTML = '<tr><td colspan="7" class="muted">—</td></tr>';
    }

    const bannerEl = document.getElementById('ai-model-banner');
    const bannerText = bannerEl?.querySelector('span') || bannerEl;
    if (bannerText) {
      bannerText.textContent = !mRes.ok ? 'Model registry unavailable' :
        mRes.data.models?.length ? 'See Models & Pipeline for evaluation status.' : 'No model registered. Review camera evidence manually.';
    }
    bannerEl?.classList.toggle('registry', Boolean(mRes.ok && mRes.data.models?.length));
    const mEl = document.getElementById('ai-models-list');
    if (mRes.ok && (mRes.data.models || []).length) {
      mEl.innerHTML = mRes.data.models.map((m) => `
        <div class="kv-row">
          <span class="kv-key"><strong>${SG.esc(m.model_id)}</strong> (${SG.esc(m.version)})</span>
          <span class="kv-val"><span class="pill ${m.status === 'evaluated' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(m.status)}</span></span>
        </div>`).join('');
    } else mEl.textContent = 'No models registered.';

    const dEl = document.getElementById('ai-decisions-list');
    const decisions = dRes.ok ? (dRes.data.decisions || []).filter(d => d.data_origin === SG.getOrigin()) : [];
    if (decisions.length) {
      dEl.innerHTML = decisions.slice(0, 8).map((d) => `
        <div class="kv-row">
          <span class="kv-key">${SG.esc(d.panel_id)} · ${SG.esc(d.fault_category)}</span>
          <span class="kv-val"><span class="pill">${SG.esc(d.recommended_action)}</span></span>
        </div>`).join('');
    } else dEl.textContent = 'No fusion decisions recorded yet.';
  }

  document.getElementById('evidence-upload-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('ev-file').files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('panel_id', document.getElementById('ev-panel').value);
    fd.append('data_origin', document.getElementById('ev-origin').value);
    fd.append('event_id', document.getElementById('ev-event').value);
    fd.append('config_rev', document.getElementById('ev-cfg').value);
    fd.append('file', file);
    const res = await SG.api('/web-api/evidence/upload', { method: 'POST', body: fd });
    if (res.ok) { SG.toast(`Uploaded ${res.data.evidence_id}`, 'healthy'); load(); }
    else SG.toast(`HTTP ${res.status}: ${res.data.error || 'Upload rejected'}`, 'critical');
  });

  document.getElementById('ai-fuse-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await SG.api('/web-api/ai/fuse', {
      method: 'POST',
      json: {
        panel_id: document.getElementById('fuse-panel').value,
        origin: SG.getOrigin(),
        evidence_id: document.getElementById('fuse-ev').value || null,
        event_id: document.getElementById('fuse-event').value || null,
        expected_config_rev: document.getElementById('fuse-cfg').value || null,
      },
    });
    const out = document.getElementById('ai-fuse-result');
    if (!res.ok) {
      out.innerHTML = `<div class="status-banner status-banner-critical">${SG.esc(res.data.error || 'Fusion error')}</div>`;
      return;
    }
    const dec = res.data.decision;
    out.innerHTML = `<div class="glass-panel glass-panel-flat">
      <div class="kv-row"><span class="kv-key">Category</span><span class="kv-val">${SG.esc(dec.fault_category)}</span></div>
      <div class="kv-row"><span class="kv-key">Recommendation</span><span class="kv-val"><span class="pill pill-accent">${SG.esc(dec.recommendation_label || dec.recommended_action)}</span></span></div>
      <div class="kv-row"><span class="kv-key">Vision trusted</span><span class="kv-val">${dec.vision_trusted ? 'Yes' : 'No'}</span></div>
      <div class="kv-row"><span class="kv-key">Reason</span><span class="kv-val">${SG.esc(dec.reason)}</span></div>
      <div class="kv-row"><span class="kv-key">Physical actuation</span><span class="kv-val" style="color:var(--critical)">Unauthorized (false)</span></div>
    </div>`;
    load();
  });

  document.getElementById('ai-refresh-btn')?.addEventListener('click', load);
  load();
});
