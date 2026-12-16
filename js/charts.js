/* Pikado – grafi (SVG) in risanje tarče */
(function (G) {
  'use strict';
  const D = G.D;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* Črtni graf. series: [{name, vals:[number|null], cls, dots}], labels: [string] (os x) */
  D.lineChart = function (o) {
    const W = 800, H = o.h || 260, L = 46, R = 14, Tp = 14, B = 30;
    const all = [];
    o.series.forEach((s) => s.vals.forEach((v) => { if (v !== null && v !== undefined && isFinite(v)) all.push(v); }));
    if (o.goal !== undefined && o.goal !== null) all.push(o.goal);
    if (!all.length) return '<div class="empty">Ni še podatkov za graf.</div>';
    let lo = o.min !== undefined ? o.min : Math.min.apply(null, all);
    let hi = o.max !== undefined ? o.max : Math.max.apply(null, all);
    if (hi === lo) { hi += 1; lo -= 1; }
    const pad = (hi - lo) * 0.08;
    if (o.min === undefined) lo -= pad;
    if (o.max === undefined) hi += pad;
    const n = Math.max.apply(null, o.series.map((s) => s.vals.length));
    const x = (i) => L + (n <= 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1));
    const y = (v) => Tp + (hi - v) / (hi - lo) * (H - Tp - B);
    let svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">';
    // mreža
    for (let k = 0; k <= 4; k++) {
      const v = lo + (hi - lo) * k / 4, yy = y(v);
      svg += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '"/>';
      svg += '<text class="ax" x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + (Math.abs(hi - lo) < 10 ? v.toFixed(1) : Math.round(v)) + '</text>';
    }
    if (o.labels && o.labels.length) {
      const step = Math.max(1, Math.ceil(o.labels.length / 6));
      o.labels.forEach((lb, i) => {
        if (i % step && i !== o.labels.length - 1) return;
        svg += '<text class="ax" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(lb) + '</text>';
      });
    }
    if (o.goal !== undefined && o.goal !== null) {
      svg += '<line class="goal" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(o.goal) + '" y2="' + y(o.goal) + '"/>';
      svg += '<text class="ax goalt" x="' + (W - R) + '" y="' + (y(o.goal) - 5) + '" text-anchor="end">cilj ' + o.goal + '</text>';
    }
    o.series.forEach((s) => {
      let d = '', pen = false;
      s.vals.forEach((v, i) => {
        if (v === null || v === undefined || !isFinite(v)) { pen = false; return; }
        d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
        pen = true;
      });
      svg += '<path class="ln ' + (s.cls || '') + '" d="' + d + '"/>';
      if (s.dots) s.vals.forEach((v, i) => { if (v !== null && v !== undefined && isFinite(v)) svg += '<circle class="dt ' + (s.cls || '') + '" cx="' + x(i) + '" cy="' + y(v) + '" r="' + (n > 60 ? 2.2 : 4) + '"/>'; });
    });
    svg += '</svg>';
    const leg = o.series.filter((s) => s.name).map((s) => '<span class="lg ' + (s.cls || '') + '"><i></i>' + esc(s.name) + '</span>').join('');
    return svg + (leg ? '<div class="legend">' + leg + '</div>' : '');
  };

  /* Stolpčni graf (npr. puščice po tednih) */
  D.barChart = function (vals, labels, h) {
    const W = 800, H = h || 180, L = 40, B = 26, Tp = 10;
    const mx = Math.max.apply(null, vals.concat([1]));
    const bw = (W - L - 10) / vals.length;
    let svg = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '">';
    svg += '<text class="ax" x="' + (L - 6) + '" y="' + (Tp + 8) + '" text-anchor="end">' + mx + '</text>';
    vals.forEach((v, i) => {
      const bh = v / mx * (H - Tp - B);
      svg += '<rect class="cbar" x="' + (L + i * bw + 2) + '" y="' + (H - B - bh) + '" width="' + Math.max(1, bw - 4) + '" height="' + bh + '"/>';
      if (labels && (i % Math.ceil(vals.length / 8) === 0)) svg += '<text class="ax" x="' + (L + i * bw + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(labels[i]) + '</text>';
    });
    return svg + '</svg>';
  };

  /* ---------- Tarča ---------- */
  function arc(r1, r2, a1, a2) {
    // koti v stopinjah, 0 = zgoraj, v smeri urinega kazalca; y navzdol za SVG
    const p = (r, a) => { const t = a * Math.PI / 180; return (r * Math.sin(t)).toFixed(2) + ' ' + (-r * Math.cos(t)).toFixed(2); };
    return 'M' + p(r1, a1) + 'L' + p(r2, a1) + 'A' + r2 + ' ' + r2 + ' 0 0 1 ' + p(r2, a2) + 'L' + p(r1, a2) + 'A' + r1 + ' ' + r1 + ' 0 0 0 ' + p(r1, a1) + 'Z';
  }
  /* mode: 'input' (klasične barve, klikljivo) ali 'heat' (counts -> intenziteta) */
  D.boardSVG = function (mode, counts) {
    const R = D.R;
    let mx = 0;
    if (counts) Object.keys(counts).forEach((k) => { if (k !== 'M') mx = Math.max(mx, counts[k]); });
    const fill = (key, base) => {
      if (mode !== 'heat') return base;
      const c = counts[key] || 0;
      if (!c) return '#25332d';
      const t = Math.sqrt(c / mx);
      // tabla -> medenina -> rdeča
      const A = [46, 62, 55], B = [210, 168, 72], C = [196, 55, 45];
      const mix = (x, y, k) => x.map((v, i) => Math.round(v + (y[i] - v) * k));
      const rgb = t < 0.6 ? mix(A, B, t / 0.6) : mix(B, C, (t - 0.6) / 0.4);
      return 'rgb(' + rgb.join(',') + ')';
    };
    let s = '<svg class="board ' + mode + '" viewBox="-200 -200 400 400">';
    s += '<circle r="200" fill="#141b18"/>';
    D.ORDER.forEach((n, i) => {
      const a1 = i * 18 - 9, a2 = i * 18 + 9;
      const dark = i % 2 === 0;
      const segCol = dark ? '#1c1f1d' : '#ede4cc';
      const ringCol = dark ? '#c4372d' : '#2f8f5b';
      const parts = [
        ['S' + n, R.obull, R.tin, segCol],
        ['T' + n, R.tin, R.tout, ringCol],
        ['S' + n, R.tout, R.din, segCol],
        ['D' + n, R.din, R.dout, ringCol]
      ];
      parts.forEach((pt) => {
        s += '<path data-k="' + pt[0] + '" d="' + arc(pt[1], pt[2], a1, a2) + '" fill="' + fill(pt[0], pt[3]) + '" stroke="#8a8f80" stroke-width="0.6"/>';
      });
      const t = i * 18 * Math.PI / 180;
      s += '<text class="bn" x="' + (184 * Math.sin(t)).toFixed(1) + '" y="' + (-184 * Math.cos(t) + 6).toFixed(1) + '" text-anchor="middle">' + n + '</text>';
    });
    s += '<circle data-k="SB" r="' + R.obull + '" fill="' + fill('SB', '#2f8f5b') + '" stroke="#8a8f80" stroke-width="0.6"/>';
    s += '<circle data-k="DB" r="' + R.bull + '" fill="' + fill('DB', '#c4372d') + '" stroke="#8a8f80" stroke-width="0.6"/>';
    s += '</svg>';
    return s;
  };
})(typeof window !== 'undefined' ? window : globalThis);
