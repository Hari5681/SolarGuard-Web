/* Dependency-free, CSP-safe SVG charts for SolarGuard AI v0.8.
 * Zero fabricated points, zero CDN scripts, explicit gaps for missing samples.
 */
window.SGCharts = (function () {
  const fmtTimeUTC = new Intl.DateTimeFormat('en-GB', { timeStyle: 'medium', timeZone: 'UTC' });

  function renderPowerComparison(container, points) {
    if (!container) return;
    if (!points || !points.length) {
      container.innerHTML = '<div class="empty-state"><strong>No telemetry series yet</strong>Start a simulation run or connect ESP32 devices to populate power history.</div>';
      return;
    }
    const w = container.clientWidth || 680;
    const h = container.clientHeight || 240;
    const pad = { top: 18, right: 20, bottom: 28, left: 44 };
    const iw = Math.max(120, w - pad.left - pad.right);
    const ih = Math.max(80, h - pad.top - pad.bottom);

    const vals = points.flatMap((p) => [p.actual, p.expected]).filter((v) => v !== null && v !== undefined && Number.isFinite(v));
    const maxV = Math.max(1, ...(vals.length ? vals : [10])) * 1.15;
    const xAt = (i) => pad.left + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
    const yAt = (v) => pad.top + ih - (Math.max(0, v) / maxV) * ih;

    const actualPts = points.map((p, i) => (p.actual !== null && p.actual !== undefined ? `${xAt(i).toFixed(1)},${yAt(p.actual).toFixed(1)}` : null)).filter(Boolean);
    const expPts = points.map((p, i) => (p.expected !== null && p.expected !== undefined ? `${xAt(i).toFixed(1)},${yAt(p.expected).toFixed(1)}` : null)).filter(Boolean);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const y = (pad.top + ih * (1 - f)).toFixed(1);
      const lbl = (maxV * f).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--chart-grid)" stroke-width="1"/>`
        + `<text x="${pad.left - 8}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10.5">${lbl}</text>`;
    }).join('');

    let areaPath = '';
    if (actualPts.length > 1) {
      const firstX = actualPts[0].split(',')[0];
      const lastX = actualPts[actualPts.length - 1].split(',')[0];
      const baseY = (pad.top + ih).toFixed(1);
      areaPath = `<path d="M ${actualPts.join(' L ')} L ${lastX},${baseY} L ${firstX},${baseY} Z" fill="url(#sgPowerGrad)" opacity="0.28"/>`;
    }

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Actual versus expected power chart">
        <defs>
          <linearGradient id="sgPowerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.45"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaPath}
        ${expPts.length > 1 ? `<polyline points="${expPts.join(' ')}" fill="none" stroke="var(--expected-line)" stroke-width="1.75" stroke-dasharray="5 4" opacity="0.9"/>` : ''}
        ${actualPts.length > 1 ? `<polyline points="${actualPts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        <text x="${pad.left}" y="${h - 6}" fill="var(--text-faint)" font-size="10.5">W (actual blue · expected dashed slate)</text>
      </svg>`;
  }

  function renderBarComparison(container, bars, unit = 'Wh') {
    if (!container) return;
    if (!bars || !bars.length) {
      container.innerHTML = '<div class="empty-state"><strong>No comparison data yet</strong>Run a benchmark or collect telemetry first.</div>';
      return;
    }
    const maxV = Math.max(0.01, ...bars.map((b) => Math.abs(Number(b.value) || 0)));
    container.innerHTML = bars.map((b) => {
      const val = Number(b.value) || 0;
      const pct = Math.min(100, (Math.abs(val) / maxV) * 100);
      const color = b.color || (val < 0 ? 'var(--warning)' : 'var(--teal)');
      return `<div style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;gap:12px">
          <span>${SG.esc(b.label)}</span>
          <span class="tabular" style="font-weight:600;white-space:nowrap">${SG.fmtNum(val, 3)} ${SG.esc(unit)}</span>
        </div>
        <div style="height:8px;background:var(--surface);border-radius:999px;overflow:hidden">
          <div style="height:100%;width:${pct.toFixed(1)}%;background:${color};border-radius:999px;transition:width 0.35s var(--ease-out)"></div>
        </div>
      </div>`;
    }).join('');
  }

  function renderDonut(container, slices, options = {}) {
    if (!container) return;
    const items = (slices || []).filter((s) => s && Number.isFinite(Number(s.value)) && Number(s.value) > 0);
    const total = items.reduce((acc, s) => acc + Number(s.value), 0);
    const size = options.size || 156;
    const stroke = options.stroke || 18;
    const r = (size - stroke) / 2;
    const circ = 2 * Math.PI * r;
    const unit = options.unit || '';
    const digits = options.digits ?? 2;
    const centerLbl = options.centerLabel || 'Total';

    if (!items.length || total <= 0) {
      container.innerHTML = `<div class="donut-empty">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-label="${SG.esc(options.ariaLabel || centerLbl)}">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="var(--surface)" stroke-width="${stroke}"/>
          <text x="${size / 2}" y="${size / 2 + 4}" text-anchor="middle" fill="var(--text-faint)" font-size="12">—</text>
        </svg>
        <div class="donut-empty-text">${SG.esc(options.emptyText || 'No valid readings yet')}</div>
      </div>`;
      return;
    }

    const centerVal = options.centerValue || `${SG.fmtNum(total, digits)}${unit ? ' ' + unit : ''}`;
    let offset = 0;
    const segs = items.map((s, idx) => {
      const v = Number(s.value);
      const frac = v / total;
      const len = Math.max(0.5, frac * circ);
      const pct = (frac * 100).toFixed(1);
      const seg = `<circle class="donut-seg" data-idx="${idx}" data-lbl="${SG.esc(s.label)}" data-val="${SG.fmtNum(v, digits)}${unit ? ' ' + SG.esc(unit) : ''}" data-pct="${pct}%" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="${SG.esc(s.color || 'var(--accent)')}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" tabindex="0"/>`;
      offset += len;
      return seg;
    }).join('');

    const legend = items.map((s, idx) => {
      const v = Number(s.value);
      const pct = ((v / total) * 100).toFixed(1);
      return `<button type="button" class="donut-leg-item" data-leg-idx="${idx}">
        <span class="donut-swatch" style="background:${SG.esc(s.color || 'var(--accent)')}"></span>
        <span class="donut-leg-label">${SG.esc(s.label)}</span>
        <span class="donut-leg-val tabular">${SG.fmtNum(v, digits)}${unit ? ' ' + SG.esc(unit) : ''} <small>(${pct}%)</small></span>
      </button>`;
    }).join('');

    container.innerHTML = `<div class="donut-wrap">
      <div class="donut-svg-box" style="width:${size}px;height:${size}px">
        <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-label="${SG.esc(options.ariaLabel || centerLbl)}">
          <circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="var(--surface)" stroke-width="${stroke}"/>
          ${segs}
        </svg>
        <div class="donut-center">
          <strong class="tabular" data-donut-val>${SG.esc(centerVal)}</strong>
          <span data-donut-lbl>${SG.esc(centerLbl)}</span>
        </div>
      </div>
      <div class="donut-legend">${legend}</div>
    </div>`;

    const cValEl = container.querySelector('[data-donut-val]');
    const cLblEl = container.querySelector('[data-donut-lbl]');
    const reset = () => {
      if (cValEl) cValEl.textContent = centerVal;
      if (cLblEl) cLblEl.textContent = centerLbl;
      container.querySelectorAll('.donut-seg').forEach((el) => el.classList.remove('active'));
    };
    const highlight = (idx) => {
      const seg = container.querySelector(`.donut-seg[data-idx="${idx}"]`);
      if (!seg) return;
      container.querySelectorAll('.donut-seg').forEach((el) => el.classList.toggle('active', el === seg));
      if (cValEl) cValEl.textContent = seg.dataset.val;
      if (cLblEl) cLblEl.textContent = `${seg.dataset.lbl} · ${seg.dataset.pct}`;
    };
    container.querySelectorAll('.donut-seg').forEach((seg) => {
      seg.addEventListener('pointerenter', () => highlight(seg.dataset.idx));
      seg.addEventListener('focus', () => highlight(seg.dataset.idx));
      seg.addEventListener('pointerleave', reset);
      seg.addEventListener('blur', reset);
    });
    container.querySelectorAll('.donut-leg-item').forEach((btn) => {
      btn.addEventListener('pointerenter', () => highlight(btn.dataset.legIdx));
      btn.addEventListener('focus', () => highlight(btn.dataset.legIdx));
      btn.addEventListener('pointerleave', reset);
      btn.addEventListener('blur', reset);
    });
  }

  function renderGroupedBars(container, groups, options = {}) {
    if (!container) return;
    if (!groups || !groups.length) {
      container.innerHTML = `<div class="chart-empty">${SG.esc(options.emptyText || 'No paired before/after jobs recorded yet.')}</div>`;
      return;
    }
    const items = groups.slice(0, 8);
    const unit = options.unit || '%';
    const w = Math.max(280, container.clientWidth || 640);
    const h = options.height || 195;
    const pad = { top: 24, right: 16, bottom: 38, left: 42 };
    const iw = Math.max(100, w - pad.left - pad.right);
    const ih = Math.max(60, h - pad.top - pad.bottom);
    const vals = items.flatMap((g) => [g.before, g.after]).filter((v) => v != null && Number.isFinite(Number(v))).map(Number);
    const maxV = Math.max(options.maxValue || 100, ...vals, 1);
    const slotW = iw / items.length;
    const barW = Math.min(26, Math.max(10, (slotW - 18) / 2));
    const yAt = (v) => pad.top + ih - (Math.max(0, Number(v) || 0) / maxV) * ih;

    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const v = maxV * f;
      const y = yAt(v).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--chart-grid)"/>`
        + `<text x="${pad.left - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10">${Math.round(v)}${SG.esc(unit)}</text>`;
    }).join('');

    const bars = items.map((g, i) => {
      const cx = pad.left + slotW * i + slotW / 2;
      const bVal = Number(g.before) || 0;
      const aVal = Number(g.after) || 0;
      const bH = Math.max(1, (bVal / maxV) * ih);
      const aH = Math.max(1, (aVal / maxV) * ih);
      const d = g.delta != null ? `${g.delta > 0 ? '+' : ''}${SG.fmtNum(g.delta, 1)}${unit}` : '';
      return `<g class="gbar-group">
        <rect class="gbar-rect" x="${(cx - barW - 2).toFixed(1)}" y="${(pad.top + ih - bH).toFixed(1)}" width="${barW}" height="${bH.toFixed(1)}" rx="4" fill="#94A3B8">
          <title>${SG.esc(g.label)} Before: ${SG.fmtNum(bVal, 1)}${SG.esc(unit)}</title>
        </rect>
        <rect class="gbar-rect" x="${(cx + 2).toFixed(1)}" y="${(pad.top + ih - aH).toFixed(1)}" width="${barW}" height="${aH.toFixed(1)}" rx="4" fill="var(--teal)">
          <title>${SG.esc(g.label)} After: ${SG.fmtNum(aVal, 1)}${SG.esc(unit)} (${d})</title>
        </rect>
        ${d ? `<text x="${cx.toFixed(1)}" y="${Math.max(12, Math.min(yAt(bVal), yAt(aVal)) - 6).toFixed(1)}" text-anchor="middle" fill="var(--healthy)" font-size="10" font-weight="600">${SG.esc(d)}</text>` : ''}
        <text x="${cx.toFixed(1)}" y="${h - 18}" text-anchor="middle" fill="var(--text-muted)" font-size="10.5">${SG.esc(g.label)}</text>
        ${g.sub ? `<text x="${cx.toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--text-faint)" font-size="9.5">${SG.esc(g.sub)}</text>` : ''}
      </g>`;
    }).join('');

    container.innerHTML = `<div class="gbar-wrap">
      <div class="gbar-legend">
        <span><i style="background:#94A3B8"></i>Before cleaning</span>
        <span><i style="background:var(--teal)"></i>After cleaning</span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Before versus after cleaning comparison chart">
        ${grid}${bars}
      </svg>
    </div>`;
  }

  function renderLineTrend(container, pts, options = {}) {
    if (!container) return;
    const series = pts || [];
    const valid = series.filter((p) => p && p.value != null && Number.isFinite(Number(p.value)));
    if (!valid.length) {
      container.innerHTML = `<div class="chart-empty">${SG.esc(options.emptyText || 'No trend samples recorded yet.')}</div>`;
      return;
    }
    const unit = options.unit || '';
    const digits = options.digits ?? 1;
    const color = options.color || 'var(--accent)';
    const w = Math.max(240, container.clientWidth || 540);
    const h = options.height || 168;
    const pad = { top: 20, right: 16, bottom: 26, left: 46 };
    const iw = Math.max(100, w - pad.left - pad.right);
    const ih = Math.max(50, h - pad.top - pad.bottom);

    const vals = valid.map((p) => Number(p.value));
    let lo = options.minY != null ? options.minY : Math.min(...vals);
    let hi = options.maxY != null ? options.maxY : Math.max(...vals);
    if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
    const m = (options.minY == null || options.maxY == null) ? (hi - lo) * 0.12 : 0;
    if (options.minY == null) lo = Math.max(0, lo - m);
    if (options.maxY == null) hi = hi + m;

    const xAt = (i) => pad.left + (series.length === 1 ? iw / 2 : (i / (series.length - 1)) * iw);
    const yAt = (v) => pad.top + ih - ((v - lo) / (hi - lo)) * ih;

    const grid = [0, 0.5, 1].map((f) => {
      const v = lo + (hi - lo) * f;
      const y = yAt(v).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--chart-grid)"/>`
        + `<text x="${pad.left - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10">${v.toFixed(digits === 0 ? 0 : 1)}</text>`;
    }).join('');

    // Explicit gap breaks when null values appear
    let pathD = '';
    let prevValid = false;
    series.forEach((p, i) => {
      if (p && p.value != null && Number.isFinite(Number(p.value))) {
        const cmd = prevValid ? 'L' : 'M';
        pathD += `${cmd} ${xAt(i).toFixed(1)} ${yAt(Number(p.value)).toFixed(1)} `;
        prevValid = true;
      } else {
        prevValid = false;
      }
    });

    const refLine = (options.threshold != null && options.threshold >= lo && options.threshold <= hi)
      ? `<line x1="${pad.left}" y1="${yAt(options.threshold).toFixed(1)}" x2="${w - pad.right}" y2="${yAt(options.threshold).toFixed(1)}" stroke="var(--warning)" stroke-dasharray="4 4" stroke-width="1.2"/>`
      : '';
    const dots = series.map((p, i) => {
      if (!p || p.value == null || !Number.isFinite(Number(p.value))) return '';
      const tLbl = p.ts ? (Number.isFinite(Date.parse(p.ts)) ? fmtTimeUTC.format(Date.parse(p.ts)) : String(p.ts)) : `#${i + 1}`;
      return `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(Number(p.value)).toFixed(1)}" r="2.8" fill="${color}"><title>${SG.esc(tLbl)}: ${SG.fmtNum(p.value, digits)} ${SG.esc(unit)}</title></circle>`;
    }).join('');
    const firstLbl = valid[0].label || (valid[0].ts && Number.isFinite(Date.parse(valid[0].ts)) ? fmtTimeUTC.format(Date.parse(valid[0].ts)) : 'start');
    const lastLbl = valid.at(-1).label || (valid.at(-1).ts && Number.isFinite(Date.parse(valid.at(-1).ts)) ? fmtTimeUTC.format(Date.parse(valid.at(-1).ts)) : 'now');
    const lbl = options.label ? `<text x="${pad.left}" y="12" fill="var(--text-muted)" font-size="10.5" font-weight="600">${SG.esc(options.label)}</text>` : '';

    container.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="${SG.esc(options.label || 'Trend chart')}">
      ${lbl}${grid}${refLine}
      ${pathD ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${dots}
      <text x="${pad.left}" y="${h - 6}" fill="var(--text-faint)" font-size="9.5">${SG.esc(firstLbl)}</text>
      <text x="${w - pad.right}" y="${h - 6}" text-anchor="end" fill="var(--text-faint)" font-size="9.5">${SG.esc(lastLbl)} (${SG.esc(unit)})</text>
    </svg>`;
  }

  function renderScatterPlot(container, points, options = {}) {
    if (!container) return;
    const valid = (points || []).filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)));
    if (!valid.length) {
      container.innerHTML = `<div class="chart-empty">${SG.esc(options.emptyText || 'No paired irradiance and power samples recorded yet.')}</div>`;
      return;
    }
    const w = Math.max(260, container.clientWidth || 560);
    const h = options.height || 220;
    const pad = { top: 20, right: 20, bottom: 38, left: 56 };
    const iw = Math.max(120, w - pad.left - pad.right);
    const ih = Math.max(80, h - pad.top - pad.bottom);

    const xs = valid.map((p) => Number(p.x));
    const ys = valid.map((p) => Number(p.y));
    const xMax = Math.max(options.xMax || 0, ...xs, 0.1) * 1.05;
    const yMax = Math.max(options.yMax || 0, ...ys, 1.0) * 1.12;
    const xAt = (x) => pad.left + (Math.max(0, x) / xMax) * iw;
    const yAt = (y) => pad.top + ih - (Math.max(0, y) / yMax) * ih;

    const gridY = [0, 0.5, 1].map((f) => {
      const v = yMax * f;
      const y = yAt(v).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--chart-grid)"/>`
        + `<text x="${pad.left - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10">${v.toFixed(1)}</text>`;
    }).join('');
    const gridX = [0, 0.5, 1].map((f) => {
      const v = xMax * f;
      const x = xAt(v).toFixed(1);
      return `<line x1="${x}" y1="${pad.top}" x2="${x}" y2="${pad.top + ih}" stroke="var(--chart-grid)"/>`
        + `<text x="${x}" y="${pad.top + ih + 15}" text-anchor="middle" fill="var(--text-faint)" font-size="10">${v.toFixed(2)}</text>`;
    }).join('');

    const panelColors = { 'SG-P01': 'var(--blue)', 'SG-P02': 'var(--teal)', 'SG-P03': '#6366F1' };
    const dots = valid.map((p) => {
      const col = p.color || panelColors[p.panel_id] || 'var(--accent)';
      const tip = `${p.panel_id || 'Panel'} · ${options.xLabel || 'Light'}=${SG.fmtNum(p.x, 3)} · ${options.yLabel || 'Power'}=${SG.fmtNum(p.y, 2)} ${options.yUnit || 'W'}`;
      return `<circle cx="${xAt(Number(p.x)).toFixed(1)}" cy="${yAt(Number(p.y)).toFixed(1)}" r="4.2" fill="${col}" fill-opacity="0.78" stroke="var(--card)" stroke-width="1"><title>${SG.esc(tip)}</title></circle>`;
    }).join('');

    container.innerHTML = `<div class="gbar-wrap">
      <div class="gbar-legend">
        <span><i style="background:var(--blue)"></i>SG-P01</span>
        <span><i style="background:var(--teal)"></i>SG-P02</span>
        <span><i style="background:#6366F1"></i>SG-P03</span>
      </div>
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="Irradiance versus generated power scatter plot">
        ${gridY}${gridX}${dots}
        <text x="${pad.left + iw / 2}" y="${h - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="10.5">${SG.esc(options.xLabel || 'Relative light (uncalibrated)')}</text>
        <text x="12" y="${pad.top + ih / 2}" text-anchor="middle" transform="rotate(-90 12 ${pad.top + ih / 2})" fill="var(--text-muted)" font-size="10.5">${SG.esc(options.yLabel || 'Power (W)')}</text>
      </svg>
    </div>`;
  }

  function renderConfusionMatrix(container, classes, matrix) {
    if (!container) return;
    const labels = classes && classes.length
      ? classes
      : ['apparently_clean', 'visible_soiling', 'visible_debris', 'shading', 'visible_damage', 'unknown'];
    const hasMatrix = matrix && typeof matrix === 'object' && Object.keys(matrix).length > 0;
    const shortLbl = (c) => c.replaceAll('apparently_', '').replaceAll('visible_', '').replaceAll('_', ' ');
    let maxVal = 1;
    if (hasMatrix) {
      labels.forEach((t) => labels.forEach((p) => {
        const v = Number((matrix[t] || {})[p] || 0);
        if (v > maxVal) maxVal = v;
      }));
    }
    const header = labels.map((c) => `<th title="${SG.esc(c)}">${SG.esc(shortLbl(c))}</th>`).join('');
    const rows = labels.map((t) => {
      const cells = labels.map((p) => {
        if (!hasMatrix) return '<td class="cm-cell cm-empty">—</td>';
        const v = Number((matrix[t] || {})[p] || 0);
        const alpha = v > 0 ? (0.14 + 0.65 * (v / maxVal)).toFixed(2) : '0';
        const cls = t === p ? 'cm-diag' : '';
        const bg = v > 0 ? (t === p ? `rgba(13,148,136,${alpha})` : `rgba(220,38,38,${alpha})`) : 'transparent';
        return `<td class="cm-cell ${cls}" style="background:${bg}" title="True: ${SG.esc(t)} | Pred: ${SG.esc(p)} | Count: ${v}">${v}</td>`;
      }).join('');
      return `<tr><th>${SG.esc(shortLbl(t))}</th>${cells}</tr>`;
    }).join('');
    const note = hasMatrix
      ? 'Rows = true held-out labels · Columns = predicted labels'
      : 'NO_TRAINED_VISION_MODEL_INSTALLED — matrix populates after real held-out evaluation.';
    container.innerHTML = `<div class="cm-wrap">
      <div class="table-wrap"><table class="cm-table"><thead><tr><th>True \\ Pred</th>${header}</tr></thead><tbody>${rows}</tbody></table></div>
      <div class="muted" style="font-size:11.5px;margin-top:8px">${SG.esc(note)}</div>
    </div>`;
  }

  return {
    renderPowerComparison,
    renderBarComparison,
    renderDonut,
    renderGroupedBars,
    renderLineTrend,
    renderScatterPlot,
    renderConfusionMatrix,
  };
})();
