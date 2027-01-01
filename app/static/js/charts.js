/* Crisp custom SVG animated charts (zero fabricated points — renders exact backend arrays) */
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
      areaPath = `<path d="M ${actualPts.join(' L ')} L ${lastX},${baseY} L ${firstX},${baseY} Z" fill="url(#sgPowerGrad)" opacity="0.35"/>`;
    }

    const lastActual = actualPts.length ? actualPts[actualPts.length - 1].split(',') : null;
    const pulseDot = lastActual
      ? `<circle cx="${lastActual[0]}" cy="${lastActual[1]}" r="9" fill="none" stroke="var(--accent)" stroke-width="1.5" opacity="0.5"><animate attributeName="r" values="5;13;5" dur="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.7;0;0.7" dur="2.2s" repeatCount="indefinite"/></circle>`
        + `<circle cx="${lastActual[0]}" cy="${lastActual[1]}" r="4" fill="var(--accent)"/>`
      : '';

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Actual versus expected power chart">
        <defs>
          <linearGradient id="sgPowerGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#F47B32" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#F47B32" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaPath}
        ${expPts.length > 1 ? `<polyline points="${expPts.join(' ')}" fill="none" stroke="var(--healthy)" stroke-width="1.75" stroke-dasharray="5 4" opacity="0.85"/>` : ''}
        ${actualPts.length > 1 ? `<polyline class="chart-line-draw" points="${actualPts.join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1"/>` : ''}
        ${pulseDot}
        <text x="${pad.left}" y="${h - 6}" fill="var(--text-faint)" font-size="10.5">W (actual orange · expected dashed teal)</text>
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
      const color = b.color || (val < 0 ? 'var(--warning)' : 'var(--healthy)');
      return `<div style="margin-bottom:14px">
        <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px">
          <span>${SG.esc(b.label)}</span>
          <span class="tabular" style="font-weight:600">${val.toFixed(3)} ${unit}</span>
        </div>
        <div style="height:8px;background:var(--surface);border-radius:999px;overflow:hidden">
          <div style="height:100%;width:${pct.toFixed(1)}%;background:${color};border-radius:999px;transition:width 0.7s var(--ease-out)"></div>
        </div>
      </div>`;
    }).join('');
  }

  function renderDonut(container, slices, options = {}) {
    if (!container) return;
    const valid = (slices || []).filter((s) => Number.isFinite(Number(s.value)) && Number(s.value) > 0);
    const total = valid.reduce((sum, s) => sum + Number(s.value), 0);
    if (!valid.length || total <= 0) {
      container.innerHTML = `<div class="chart-empty">${SG.esc(options.emptyText || 'No readings for this source yet.')}</div>`;
      return;
    }
    const size = options.size || 132;
    const stroke = options.stroke || 18;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const unit = options.unit || '';
    const digits = options.digits ?? 1;
    const centerVal = options.centerValue != null ? options.centerValue : `${SG.fmtNum(total, digits)}${unit ? ' ' + unit : ''}`;
    const centerLbl = options.centerLabel || 'Total';

    let offset = 0;
    const segs = valid.map((s, idx) => {
      const v = Number(s.value);
      const frac = v / total;
      const len = Math.max(0.5, frac * c);
      const dash = `${len.toFixed(2)} ${(c - len).toFixed(2)}`;
      const rot = (offset / c) * 360 - 90;
      offset += len;
      const pct = (frac * 100).toFixed(1);
      return `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}"
        fill="none" stroke="${SG.esc(s.color || 'var(--accent)')}" stroke-width="${stroke}"
        stroke-dasharray="${dash}" transform="rotate(${rot.toFixed(2)} ${size / 2} ${size / 2})"
        tabindex="0" role="img" aria-label="${SG.esc(s.label)}: ${SG.fmtNum(v, digits)} ${SG.esc(unit)} (${pct}%)"
        data-idx="${idx}" data-val="${SG.esc(SG.fmtNum(v, digits) + (unit ? ' ' + unit : ''))}" data-lbl="${SG.esc(s.label)}" data-pct="${pct}%" />`;
    }).join('');

    const legend = valid.map((s, idx) => {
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
      const idx = seg.dataset.idx;
      seg.addEventListener('pointerenter', () => highlight(idx));
      seg.addEventListener('focus', () => highlight(idx));
      seg.addEventListener('pointerleave', reset);
      seg.addEventListener('blur', reset);
    });
    container.querySelectorAll('.donut-leg-item').forEach((btn) => {
      const idx = btn.dataset.legIdx;
      btn.addEventListener('pointerenter', () => highlight(idx));
      btn.addEventListener('focus', () => highlight(idx));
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
      const bx = cx - barW - 2;
      const ax = cx + 2;
      const d = g.delta != null ? `${g.delta > 0 ? '+' : ''}${SG.fmtNum(g.delta, 1)}${unit}` : '';
      return `<g class="gbar-group">
        <rect class="gbar-rect" x="${bx.toFixed(1)}" y="${(pad.top + ih - bH).toFixed(1)}" width="${barW}" height="${bH.toFixed(1)}" rx="4" fill="#94A3B8">
          <title>${SG.esc(g.label)} Before: ${SG.fmtNum(bVal, 1)}${SG.esc(unit)}</title>
        </rect>
        <rect class="gbar-rect" x="${ax.toFixed(1)}" y="${(pad.top + ih - aH).toFixed(1)}" width="${barW}" height="${aH.toFixed(1)}" rx="4" fill="var(--teal)">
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
    const valid = (pts || []).filter((p) => p && Number.isFinite(Number(p.value)));
    if (!valid.length) {
      container.innerHTML = `<div class="chart-empty">${SG.esc(options.emptyText || 'No trend samples recorded yet.')}</div>`;
      return;
    }
    const unit = options.unit || '';
    const digits = options.digits ?? 1;
    const color = options.color || 'var(--teal)';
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

    const xAt = (i) => pad.left + (valid.length === 1 ? iw / 2 : (i / (valid.length - 1)) * iw);
    const yAt = (v) => pad.top + ih - ((v - lo) / (hi - lo)) * ih;

    const grid = [0, 0.5, 1].map((f) => {
      const v = lo + (hi - lo) * f;
      const y = yAt(v).toFixed(1);
      return `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--chart-grid)"/>`
        + `<text x="${pad.left - 6}" y="${Number(y) + 4}" text-anchor="end" fill="var(--text-faint)" font-size="10">${v.toFixed(digits === 0 ? 0 : 1)}</text>`;
    }).join('');

    const coords = valid.map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.value)).toFixed(1)}`);
    const area = valid.length > 1
      ? `<path d="M ${coords.join(' L ')} L ${xAt(valid.length - 1).toFixed(1)},${(pad.top + ih).toFixed(1)} L ${xAt(0).toFixed(1)},${(pad.top + ih).toFixed(1)} Z" fill="${color}" opacity="0.12"/>`
      : '';
    const refLine = (options.threshold != null && options.threshold >= lo && options.threshold <= hi)
      ? `<line x1="${pad.left}" y1="${yAt(options.threshold).toFixed(1)}" x2="${w - pad.right}" y2="${yAt(options.threshold).toFixed(1)}" stroke="var(--warning)" stroke-dasharray="4 4" stroke-width="1.2"/>`
      : '';
    const dots = valid.map((p, i) => {
      const tLbl = p.ts ? (Number.isFinite(Date.parse(p.ts)) ? fmtTimeUTC.format(Date.parse(p.ts)) : String(p.ts)) : `#${i + 1}`;
      return `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(Number(p.value)).toFixed(1)}" r="2.8" fill="${color}"><title>${SG.esc(tLbl)}: ${SG.fmtNum(p.value, digits)} ${SG.esc(unit)}</title></circle>`;
    }).join('');

    const firstLbl = valid[0].label || (valid[0].ts && Number.isFinite(Date.parse(valid[0].ts)) ? fmtTimeUTC.format(Date.parse(valid[0].ts)) : 'start');
    const lastLbl = valid.at(-1).label || (valid.at(-1).ts && Number.isFinite(Date.parse(valid.at(-1).ts)) ? fmtTimeUTC.format(Date.parse(valid.at(-1).ts)) : 'now');
    const gradLabel = options.label ? `<text x="${pad.left}" y="12" fill="var(--text-muted)" font-size="10.5" font-weight="600">${SG.esc(options.label)}</text>` : '';

    container.innerHTML = `<div class="trend-wrap" style="position:relative">
      <svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="${SG.esc(options.label || 'Trend chart')}">
        ${gradLabel}${grid}${refLine}${area}
        ${valid.length > 1 ? `<polyline class="chart-line-draw" pathLength="1" style="stroke-dasharray:1;stroke-dashoffset:1" points="${coords.join(' ')}" fill="none" stroke="${color}" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
        ${dots}
        <text x="${pad.left}" y="${h - 6}" fill="var(--text-faint)" font-size="10">${SG.esc(firstLbl)}</text>
        <text x="${w - pad.right}" y="${h - 6}" text-anchor="end" fill="var(--text-faint)" font-size="10">${SG.esc(lastLbl)}</text>
      </svg>
      <output class="trend-tip" hidden></output>
    </div>`;

    const svg = container.querySelector('svg');
    const tip = container.querySelector('.trend-tip');
    if (!svg || !tip) return;
    let idx = valid.length - 1;
    const show = (i) => {
      idx = i;
      const p = valid[i];
      const tLbl = p.label || (p.ts ? (Number.isFinite(Date.parse(p.ts)) ? new Date(p.ts).toISOString().slice(11, 19) + ' UTC' : String(p.ts)) : `#${i + 1}`);
      tip.textContent = `${tLbl} · ${SG.fmtNum(p.value, digits)}${unit ? ' ' + unit : ''}`;
      tip.hidden = false;
      const xPx = (xAt(i) / w) * (svg.getBoundingClientRect().width || w);
      tip.style.left = Math.max(0, Math.min((svg.getBoundingClientRect().width || w) - tip.offsetWidth, xPx - tip.offsetWidth / 2)) + 'px';
    };
    svg.addEventListener('pointermove', (e) => {
      const rect = svg.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / Math.max(1, rect.width)) * w;
      show(valid.reduce((best, _, i) => Math.abs(xAt(i) - px) < Math.abs(xAt(best) - px) ? i : best, 0));
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; });
    svg.setAttribute('tabindex', '0');
    svg.addEventListener('focus', () => show(idx));
    svg.addEventListener('blur', () => { tip.hidden = true; });
    svg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') tip.hidden = true;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        show(Math.max(0, Math.min(valid.length - 1, idx + (e.key === 'ArrowRight' ? 1 : -1))));
      }
    });
  }

  function renderRadialGauge(pct, options = {}) {
    const size = options.size || 54;
    const stroke = options.stroke || 6;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const val = pct != null && Number.isFinite(Number(pct)) ? Math.max(0, Math.min(100, Number(pct))) : null;
    const dash = val != null ? `${((val / 100) * c).toFixed(2)} ${c.toFixed(2)}` : `0 ${c.toFixed(2)}`;
    const color = val == null ? 'var(--divider-strong)' : val >= 80 ? 'var(--healthy)' : val >= 60 ? 'var(--warning)' : 'var(--critical)';
    return `<div class="radial-gauge" style="width:${size}px;height:${size}px" aria-label="Performance ${val == null ? 'unavailable' : val.toFixed(0) + '%'}">
      <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="var(--surface)" stroke-width="${stroke}"/>
        <circle class="radial-arc" cx="${size / 2}" cy="${size / 2}" r="${r.toFixed(2)}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${dash}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
      </svg>
      <span class="tabular">${val == null ? '—' : Math.round(val) + '%'}</span>
    </div>`;
  }

  return { renderPowerComparison, renderBarComparison, renderDonut, renderGroupedBars, renderLineTrend, renderRadialGauge };
})();
