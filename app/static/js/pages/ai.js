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
  let modelsLoaded = false;
  async function loadModelsTab(force = false) {
    if (modelsLoaded && !force) return;
    modelsLoaded = true;
    const [mRes, dRes, pRes] = await Promise.all([
      SG.apiCached('/web-api/ai/models', 8000),
      SG.apiCached('/web-api/ai/decisions', 6000),
      SG.apiCached('/web-api/ai/pipeline-status', 15000),
    ]);
    updateModelStrip(mRes);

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

    const mEl = document.getElementById('ai-models-list');
    if (mRes.ok && (mRes.data.models || []).length) {
      mEl.innerHTML = mRes.data.models.map((m) => `
        <div class="kv-row">
          <span class="kv-key"><strong>${SG.esc(m.model_id)}</strong> (${SG.esc(m.version)})</span>
          <span class="kv-val"><span class="pill ${m.status === 'evaluated' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(m.status)}</span></span>
        </div>`).join('');
    } else if (mEl) mEl.textContent = 'No models registered.';

    const dEl = document.getElementById('ai-decisions-list');
    const decisions = dRes.ok ? (dRes.data.decisions || []).filter(d => d.data_origin === SG.getOrigin()) : [];
    if (decisions.length && dEl) {
      dEl.innerHTML = decisions.slice(0, 8).map((d) => `
        <div class="kv-row">
          <span class="kv-key">${SG.esc(d.panel_id)} · ${SG.esc(d.fault_category)}</span>
          <span class="kv-val"><span class="pill">${SG.esc(d.recommended_action)}</span></span>
        </div>`).join('');
    } else if (dEl) dEl.textContent = 'No fusion decisions recorded yet.';
    loadDatasetSummary();
  }

  function updateModelStrip(mRes) {
    const pill = document.getElementById('ai-model-pill');
    const note = document.getElementById('ai-model-note');
    if (!pill || !note) return;
    if (!mRes?.ok) {
      pill.className = 'pill pill-warning';
      pill.textContent = 'Registry offline';
      note.textContent = '';
      return;
    }
    const evaluated = (mRes.data.models || []).filter(m => m.status === 'evaluated');
    if (evaluated.length) {
      pill.className = 'pill pill-healthy';
      pill.textContent = `${evaluated.length} evaluated model`;
      note.textContent = evaluated[0].version;
    } else {
      pill.className = 'pill pill-info';
      pill.textContent = 'Manual review mode';
      note.textContent = 'No trained vision model installed';
    }
  }

  async function load() {
    const [evRes, mRes] = await Promise.all([
      SG.api('/web-api/evidence'),
      SG.apiCached('/web-api/ai/models', 10000),
    ]);
    updateModelStrip(mRes);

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
    if (document.querySelector('.tab-panel[data-tab-panel="models"]')?.classList.contains('active')) {
      loadModelsTab(true);
    }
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
    const stepsHtml = Array.isArray(dec.maintenance_steps) && dec.maintenance_steps.length
      ? `<ul style="margin:10px 0 0 18px;padding:0;font-size:12.5px;color:var(--text-muted)">${dec.maintenance_steps.map(st => `<li>${SG.esc(st)}</li>`).join('')}</ul>`
      : '';
    const uncClass = dec.uncertainty === 'low' ? 'pill-healthy' : dec.uncertainty === 'medium' ? 'pill-warning' : 'pill-critical';
    out.innerHTML = `<div class="glass-panel glass-panel-flat">
      <div class="kv-row"><span class="kv-key">Category</span><span class="kv-val">${SG.esc(dec.fault_category)}</span></div>
      <div class="kv-row"><span class="kv-key">Recommendation</span><span class="kv-val"><span class="pill pill-accent">${SG.esc(dec.recommendation_label || dec.recommended_action)}</span></span></div>
      <div class="kv-row"><span class="kv-key">Uncertainty</span><span class="kv-val"><span class="pill ${uncClass}">${SG.esc(dec.uncertainty || 'unknown')}</span></span></div>
      <div class="kv-row"><span class="kv-key">Vision trusted</span><span class="kv-val">${dec.vision_trusted ? 'Yes' : 'No'}</span></div>
      <div class="kv-row"><span class="kv-key">Reason</span><span class="kv-val">${SG.esc(dec.reason)}</span></div>
      ${dec.confidence_note ? `<div class="muted" style="font-size:12px;margin-top:8px">${SG.esc(dec.confidence_note)}</div>` : ''}
      ${stepsHtml}
      <div class="kv-row" style="margin-top:8px"><span class="kv-key">Physical actuation</span><span class="kv-val" style="color:var(--critical)">Disabled (false)</span></div>
    </div>`;
    modelsLoaded = false;
    load();
  });

  // USB camera probe, capture, ROI, CPU inference & local dataset collection
  let lastEvidenceId = null;

  async function loadDatasetSummary() {
    const out = document.getElementById('ds-summary-out');
    if (!out) return;
    const res = await SG.api('/web-api/ai/dataset/summary');
    if (!res.ok) { out.textContent = '—'; return; }
    const d = res.data;
    const bal = Object.entries(d.class_balance || {}).map(([k, v]) => `${SG.esc(k.replaceAll('_', ' '))}: <strong>${v}</strong>`).join(' · ');
    out.innerHTML = `<div class="row-actions" style="margin-bottom:6px">
      <span class="pill pill-info">${d.total_items} samples</span>
      <span class="pill ${d.ready_for_grouped_split ? 'pill-healthy' : 'pill-warning'}">${d.distinct_session_scene_pairs} groups (${d.ready_for_grouped_split ? 'split ready' : 'need ≥3'})</span>
      <span class="pill ${d.valid ? 'pill-healthy' : 'pill-critical'}">${d.valid ? 'no leakage / dupes' : 'validation issues'}</span>
    </div><div style="font-size:12px" class="muted">${bal}</div>`;
  }

  document.getElementById('cam-probe-btn')?.addEventListener('click', async () => {
    const pill = document.getElementById('cam-status-pill');
    if (pill) { pill.className = 'pill'; pill.textContent = 'Probing…'; }
    const res = await SG.api('/web-api/ai/cameras');
    if (!res.ok || !res.data.ok) {
      if (pill) { pill.className = 'pill pill-warning'; pill.textContent = res.data?.reason || 'OpenCV unavailable'; }
      return;
    }
    const cams = res.data.cameras || [];
    if (!cams.length) {
      if (pill) { pill.className = 'pill pill-warning'; pill.textContent = 'No camera detected'; }
    } else {
      const c = cams[0];
      if (pill) { pill.className = 'pill pill-healthy'; pill.textContent = `Camera #${c.index} (${c.width}×${c.height})`; }
    }
  });

  document.getElementById('cam-capture-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const rx = document.getElementById('roi-x').value;
    const ry = document.getElementById('roi-y').value;
    const rw = document.getElementById('roi-w').value;
    const rh = document.getElementById('roi-h').value;
    const roi = (rw && rh) ? { x: Number(rx || 0), y: Number(ry || 0), w: Number(rw), h: Number(rh) } : null;
    const panel_id = document.getElementById('cam-panel').value;
    const res = await SG.api('/web-api/ai/camera/capture', {
      method: 'POST',
      json: {
        device_index: Number(document.getElementById('cam-idx').value || 0),
        panel_id,
        roi,
        data_origin: SG.getOrigin() === 'replay' ? 'device' : SG.getOrigin(),
        save_evidence: true,
      },
    });
    const out = document.getElementById('cam-quality-out');
    if (!res.ok) {
      out.textContent = `${res.data?.reason || res.data?.error || 'Capture failed'}`;
      SG.toast(out.textContent, 'critical');
      return;
    }
    const d = res.data;
    const img = document.getElementById('cam-preview-img');
    const empty = document.getElementById('cam-preview-empty');
    if (d.preview_base64 && img) {
      img.src = `data:${d.mime_type || 'image/jpeg'};base64,${d.preview_base64}`;
      img.hidden = false;
      if (empty) empty.hidden = true;
    }
    const q = d.quality || {};
    out.innerHTML = `<span class="pill ${q.quality === 'valid' ? 'pill-healthy' : 'pill-warning'}">${SG.esc(q.quality || 'unknown')}</span> `
      + `Brightness <strong>${SG.fmtNum(q.brightness, 1)}</strong> · Glare <strong>${SG.fmtNum((q.glare_ratio || 0) * 100, 1)}%</strong> · Blur var <strong>${SG.fmtNum(q.blur_variance, 1)}</strong>`
      + (q.reason_codes?.length ? ` · ${SG.esc(q.reason_codes.join(', '))}` : '');
    if (d.evidence?.evidence_id) {
      lastEvidenceId = d.evidence.evidence_id;
      document.getElementById('cam-infer-btn').disabled = false;
      document.getElementById('ds-ev-id').value = lastEvidenceId;
      document.getElementById('ds-panel').value = panel_id;
      document.getElementById('fuse-ev').value = lastEvidenceId;
      load();
    }
  });

  document.getElementById('cam-infer-btn')?.addEventListener('click', async () => {
    if (!lastEvidenceId) return;
    const res = await SG.api('/web-api/ai/infer', {
      method: 'POST',
      json: { panel_id: document.getElementById('cam-panel').value, evidence_id: lastEvidenceId },
    });
    const out = document.getElementById('cam-quality-out');
    if (!res.ok) { SG.toast(res.data?.error || 'Inference error', 'critical'); return; }
    const d = res.data;
    out.innerHTML += `<div style="margin-top:8px">Inference: <span class="pill ${d.class === 'unknown' ? 'pill-warning' : 'pill-accent'}">${SG.esc(d.class)}</span> `
      + `· uncertainty <strong>${SG.esc(d.uncertainty || '—')}</strong> · <strong>${d.inference_ms != null ? d.inference_ms + ' ms' : '—'}</strong>`
      + (d.reason_codes?.length ? ` · ${SG.esc(d.reason_codes.join(', '))}` : '')
      + (d.model_version ? ` · model ${SG.esc(d.model_version)}` : '') + `</div>`;
  });

  document.getElementById('ds-label-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await SG.api('/web-api/ai/dataset/label', {
      method: 'POST',
      json: {
        evidence_id: document.getElementById('ds-ev-id').value.trim(),
        panel_id: document.getElementById('ds-panel').value,
        label: document.getElementById('ds-label').value,
        session_id: document.getElementById('ds-session').value.trim(),
      },
    });
    if (res.ok) { SG.toast(`Added ${res.data.id} to local dataset`, 'healthy'); loadDatasetSummary(); }
    else SG.toast(res.data?.error || 'Label rejected', 'critical');
  });

  document.getElementById('ds-split-btn')?.addEventListener('click', async () => {
    const res = await SG.api('/web-api/ai/dataset/split', { method: 'POST', json: { seed: 42 } });
    if (res.ok) {
      const sp = res.data.splits || {};
      SG.toast(`Split assigned: train=${sp.train}, val=${sp.val}, test=${sp.test}`, 'healthy');
      loadDatasetSummary();
    } else SG.toast(res.data?.error || 'Split failed', 'critical');
  });

  document.getElementById('ai-bench-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('ai-bench-btn');
    const out = document.getElementById('ai-bench-out');
    if (!btn || !out) return;
    btn.disabled = true;
    btn.textContent = 'Measuring…';
    const res = await SG.api('/web-api/ai/benchmark-cpu');
    btn.disabled = false;
    btn.textContent = 'Measure CPU latency';
    if (!res.ok) {
      out.innerHTML = `<div class="chart-empty">${SG.esc(res.data?.error || 'CPU timing probe failed')}</div>`;
      return;
    }
    const d = res.data;
    if (!d.ok) {
      out.innerHTML = `<div class="chart-empty">${SG.esc(d.reason || 'Optional OpenCV runtime unavailable in backend environment')}</div>`;
      return;
    }
    out.innerHTML = `<div class="glass-panel glass-panel-flat">
      <div class="row-actions" style="justify-content:space-between;margin-bottom:8px">
        <strong>Synthetic CPU timing probe (${SG.esc(d.probe_resolution || '640x480')} · ${SG.esc(String(d.iterations || 10))} runs)</strong>
        <span class="pill pill-info">Latency only · not accuracy</span>
      </div>
      <div class="kv-row"><span class="kv-key">OpenCV 9-feature extraction</span><span class="kv-val">${d.baseline_9_feat_p50_ms != null ? SG.fmtNum(d.baseline_9_feat_p50_ms, 2) + ' ms p50 · ' + SG.fmtNum(d.baseline_9_feat_p95_ms, 2) + ' ms p95' : '—'}</span></div>
      <div class="kv-row"><span class="kv-key">OpenCV 14-feature extraction</span><span class="kv-val">${d.extended_14_feat_p50_ms != null ? SG.fmtNum(d.extended_14_feat_p50_ms, 2) + ' ms p50 · ' + SG.fmtNum(d.extended_14_feat_p95_ms, 2) + ' ms p95' : '—'}</span></div>
      <div class="kv-row"><span class="kv-key">Centroid lookup overhead</span><span class="kv-val">${d.centroid_lookup_p50_ms != null ? SG.fmtNum(d.centroid_lookup_p50_ms, 3) + ' ms p50' : '—'}</span></div>
      <div class="muted" style="font-size:11.5px;margin-top:6px">${SG.esc(d.note || 'CPU timing probe using a synthetic frame only — NOT model accuracy.')}</div>
    </div>`;
  });

  document.getElementById('ai-refresh-btn')?.addEventListener('click', () => { modelsLoaded = false; load(); });
  window.addEventListener('sg:tab-change', (e) => {
    if (e.detail?.tab === 'models') loadModelsTab(false);
  });
  load();
  if (document.querySelector('.tab-panel[data-tab-panel="models"]')?.classList.contains('active')) {
    loadModelsTab(false);
  }
});
