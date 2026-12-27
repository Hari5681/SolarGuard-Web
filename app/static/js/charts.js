/* Crisp custom SVG animated charts (zero fabricated points — renders exact backend arrays) */
window.SGCharts = (function () {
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

  return { renderPowerComparison, renderBarComparison };
})();
