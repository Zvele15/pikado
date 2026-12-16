/* Pikado – jedro: puščice, tarča, checkout tabela */
(function (G) {
  'use strict';
  const D = G.D = G.D || {};

  D.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  D.clone = (o) => JSON.parse(JSON.stringify(o));
  D.round = (v, n) => { const f = Math.pow(10, n === undefined ? 1 : n); return Math.round(v * f) / f; };
  D.avg3 = (pts, darts) => darts > 0 ? pts / darts * 3 : 0;

  /* Puščica: {s: 0..20 ali 25, m: 0 (zgrešeno), 1, 2, 3}. Bull = {s:25,m:2}, zunanji bull = {s:25,m:1} */
  D.val = (d) => d ? d.s * d.m : 0;
  D.miss = () => ({ s: 0, m: 0 });
  D.label = (d) => {
    if (!d || d.m === 0 || d.s === 0) return 'Miss';
    if (d.s === 25) return d.m === 2 ? 'Bull' : '25';
    return (d.m === 3 ? 'T' : d.m === 2 ? 'D' : '') + d.s;
  };
  D.key = (d) => {
    if (!d || d.m === 0 || d.s === 0) return 'M';
    if (d.s === 25) return d.m === 2 ? 'DB' : 'SB';
    return (d.m === 3 ? 'T' : d.m === 2 ? 'D' : 'S') + d.s;
  };
  D.fromKey = (k) => {
    if (k === 'M') return D.miss();
    if (k === 'DB') return { s: 25, m: 2 };
    if (k === 'SB') return { s: 25, m: 1 };
    const m = k[0] === 'T' ? 3 : k[0] === 'D' ? 2 : 1;
    return { s: parseInt(k.slice(1), 10), m: m };
  };

  D.IMPOSSIBLE = [179, 178, 176, 175, 173, 172, 169, 166, 163];
  D.BOGEY = [169, 168, 166, 165, 163, 162, 159];
  D.validTotal = (t) => Number.isInteger(t) && t >= 0 && t <= 180 && D.IMPOSSIBLE.indexOf(t) < 0;

  /* Ali puščica veljavno zaključi glede na način izhoda */
  D.validFinishDart = (d, outMode) => {
    if (outMode === 'straight') return true;
    if (outMode === 'master') return d.m >= 2;
    return d.m === 2;
  };
  /* Ali je preostanek mogoče zaključiti z eno puščico */
  D.oneDartOut = (rem, outMode) => {
    if (outMode === 'straight') return rem >= 1 && (rem <= 20 || rem === 25 || rem === 50 || (rem <= 40 && rem % 2 === 0) || (rem <= 60 && rem % 3 === 0));
    if (rem === 50) return true;
    if (rem >= 2 && rem <= 40 && rem % 2 === 0) return true;
    if (outMode === 'master' && rem <= 60 && rem % 3 === 0) return true;
    return false;
  };

  /* ---------- Geometrija tarče (mm, y navzgor) ---------- */
  D.ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  D.R = { bull: 6.35, obull: 15.9, tin: 99, tout: 107, din: 162, dout: 170 };
  D.hitAt = (x, y) => {
    const r = Math.sqrt(x * x + y * y);
    if (r <= D.R.bull) return { s: 25, m: 2 };
    if (r <= D.R.obull) return { s: 25, m: 1 };
    if (r > D.R.dout) return D.miss();
    let ang = Math.atan2(x, y) * 180 / Math.PI; // 0 = zgoraj, v smeri urinega kazalca
    ang = (ang + 9 + 720) % 360;
    const s = D.ORDER[Math.floor(ang / 18) % 20];
    let m = 1;
    if (r >= D.R.din) m = 2;
    else if (r >= D.R.tin && r <= D.R.tout) m = 3;
    return { s: s, m: m };
  };
  D.aimPoint = (t) => {
    if (!t || t.s === 25) return t && t.m === 1 ? { x: 0, y: 11 } : { x: 0, y: 0 };
    const idx = D.ORDER.indexOf(t.s);
    const a = idx * 18 * Math.PI / 180;
    const r = t.m === 3 ? 103 : t.m === 2 ? 166 : 135;
    return { x: r * Math.sin(a), y: r * Math.cos(a) };
  };

  /* ---------- Checkout tabela ---------- */
  const ALL = [];
  for (let n = 1; n <= 20; n++) { ALL.push({ s: n, m: 1 }, { s: n, m: 2 }, { s: n, m: 3 }); }
  ALL.push({ s: 25, m: 1 }, { s: 25, m: 2 });

  const DBL_COST = { 20: 0, 16: 0, 8: 0.8, 18: 0.8, 12: 0.9, 10: 0.9, 4: 1.8, 6: 2.2, 14: 1.4, 2: 4, 25: 3.5 };
  function finalCost(d, fav) {
    let c;
    if (d.m === 2) c = DBL_COST[d.s] !== undefined ? DBL_COST[d.s] : 4.5;
    else if (d.m === 3) c = 3 + (20 - d.s) * 0.1;
    else c = 0.5 + (d.s === 25 ? 3 : (20 - d.s) * 0.05);
    if (fav && d.m === 2 && d.s === fav) c -= 0.7;
    return c;
  }
  function setupCost(d) {
    if (d.s === 25) return d.m === 2 ? 4.5 : 3.8;
    if (d.m === 3) return (20 - d.s) * 0.12 + Math.sqrt(20 - d.s) * 0.3;
    if (d.m === 1) return 0.6 + (20 - d.s) * 0.07;
    return 3 + (20 - d.s) * 0.1;
  }
  const tables = {};
  function buildTable(outMode, fav) {
    const finals = ALL.filter((d) => outMode === 'straight' ? true : outMode === 'master' ? d.m >= 2 : d.m === 2);
    const best = { 1: {}, 2: {}, 3: {} };
    const put = (n, sum, route, cost) => {
      if (sum < 2 && outMode !== 'straight') return;
      const cur = best[n][sum];
      if (!cur || cost < cur.c - 1e-9) best[n][sum] = { r: route, c: cost };
    };
    finals.forEach((f) => {
      const fc = finalCost(f, fav);
      put(1, D.val(f), [f], fc);
      ALL.forEach((a) => {
        const ac = setupCost(a);
        put(2, D.val(a) + D.val(f), [a, f], ac + fc);
        ALL.forEach((b) => {
          if (setupCost(b) < ac - 1e-9) return; // vrstni red: boljša puščica najprej
          put(3, D.val(a) + D.val(b) + D.val(f), [a, b, f], ac + setupCost(b) + fc);
        });
      });
    });
    return best;
  }
  D.checkout = (score, dartsLeft, outMode, fav) => {
    outMode = outMode || 'double';
    dartsLeft = dartsLeft || 3;
    const k = outMode + ':' + (fav || 0);
    if (!tables[k]) tables[k] = buildTable(outMode, fav);
    const t = tables[k];
    for (let n = 1; n <= dartsLeft; n++) {
      if (t[n][score]) return t[n][score].r;
    }
    return null;
  };
  D.minDarts = (score, outMode) => {
    for (let n = 1; n <= 3; n++) if (D.checkout(score, n, outMode)) return n;
    return 0;
  };
  D.canFinish = (score, outMode) => !!D.checkout(score, 3, outMode);
  D.routeText = (r) => r ? r.map(D.label).join('  ') : '';

  /* Ponovljiv naključni generator (za tarče, ki se shranijo v nastavitve igre) */
  D.rng = (seed) => {
    let s = seed >>> 0 || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  };
  D.randInt = (rand, a, b) => a + Math.floor(rand() * (b - a + 1));

  D.fmtDate = (ts, withTime) => {
    const d = new Date(ts);
    const p = (n) => (n < 10 ? '0' : '') + n;
    let s = p(d.getDate()) + '. ' + p(d.getMonth() + 1) + '. ' + d.getFullYear();
    if (withTime) s += ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    return s;
  };
  D.fmtDur = (ms) => {
    const m = Math.round(ms / 60000);
    if (m < 60) return m + ' min';
    return Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
  };
  D.dayKey = (ts) => { const d = new Date(ts); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
})(typeof window !== 'undefined' ? window : globalThis);
