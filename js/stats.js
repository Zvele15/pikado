/* Pikado – statistika in napredek */
(function (G) {
  'use strict';
  const D = G.D;
  const DAY = 86400000;

  // katere nastavitve določajo "isto vrsto" treninga za primerjavo rezultatov
  const SUB = { x01: ['start'], atc: ['mode', 'bull'], highscore: ['rounds'], target: ['tgt', 'darts'], randco: ['range', 'per', 'count'],
    bob27: ['bull'], c121: ['startT', 'rounds'], shanghai: ['rounds'], halveit: ['seq'], cricket: ['variant'], killer: [], jdc: [], catch40: [] };
  D.gameKey = (type, cfg) => type + (SUB[type] || []).map((k) => ':' + (cfg && cfg.opts ? cfg.opts[k] : '')).join('');
  D.gameLabel = (type, cfg) => {
    if (type === 'quiz') return 'Kviz – ' + (cfg && cfg.mode === 'math' ? 'računanje' : 'zaključki');
    const g = D.GAMES[type];
    if (!g) return type;
    const parts = (SUB[type] || []).map((k) => {
      const o = g.opts.find((x) => x.k === k);
      const v = o && o.vals.find((x) => String(x[0]) === String(cfg.opts[k]));
      return v ? v[1] : '';
    }).filter(Boolean);
    return g.name + (parts.length ? ', ' + parts.join(', ') : '');
  };
  D.keyLabel = (key) => {
    const parts = key.split(':');
    const type = parts[0];
    if (type === 'quiz') return 'Kviz – ' + (parts[1] === 'math' ? 'računanje' : 'zaključki');
    const opts = {};
    (SUB[type] || []).forEach((k, i) => { opts[k] = parts[i + 1]; });
    return D.gameLabel(type, { opts: opts });
  };
  D.metricInfo = (type) => type === 'quiz' ? { label: 'Pravilni odgovori %', better: 'high', dec: 0 } : D.GAMES[type].metric;

  const S = D.Stats = {};

  S.filter = (games, f) => games.filter((g) => {
    if (f.pid && g.pids.indexOf(f.pid) < 0) return false;
    if (f.from && g.start < f.from) return false;
    if (f.to && g.start >= f.to) return false;
    if (f.type && g.type !== f.type) return false;
    if (f.key && g.key !== f.key) return false;
    if (f.done && g.status !== 'done') return false;
    if (f.noBots && g.hasBot) return false;
    return g.status !== 'active';
  });

  S.periodRange = (period) => {
    const now = Date.now();
    const len = { '7': 7, '30': 30, '90': 90, '365': 365 }[period];
    if (!len) return { from: 0, to: 0, prevFrom: 0, prevTo: 0 };
    return { from: now - len * DAY, to: 0, prevFrom: now - 2 * len * DAY, prevTo: now - len * DAY };
  };

  S.x01Agg = (games, pid) => {
    const a = { games: 0, won: 0, darts: 0, pts: 0, f9d: 0, f9p: 0, c60: 0, c100: 0, c140: 0, c180: 0, high: 0, coAtt: 0, coHit: 0,
      highCo: 0, busts: 0, legsWon: 0, legsPlayed: 0, bestLeg: 0, legDartsWon: 0, co100: 0 };
    games.forEach((g) => {
      if (g.type !== 'x01') return;
      const s = g.summary && g.summary[pid];
      if (!s || !s.darts) return;
      a.games++; if (g.winner === pid) a.won++;
      ['darts', 'pts', 'f9d', 'f9p', 'c60', 'c100', 'c140', 'c180', 'coAtt', 'coHit', 'busts', 'legsWon', 'legsPlayed'].forEach((k) => { a[k] += s[k] || 0; });
      a.high = Math.max(a.high, s.high || 0);
      a.highCo = Math.max(a.highCo, s.highCo || 0);
      (s.cos || []).forEach((c) => { if (c >= 100) a.co100++; });
      if (g.cfg.opts.start == 501) (s.legDarts || []).forEach((d) => { a.legDartsWon += d; if (!a.bestLeg || d < a.bestLeg) a.bestLeg = d; });
    });
    a.avg = D.avg3(a.pts, a.darts);
    a.f9 = D.avg3(a.f9p, a.f9d);
    a.co = a.coAtt ? a.coHit / a.coAtt * 100 : 0;
    a.dpl = a.legsWon ? a.legDartsWon / a.legsWon : 0;
    a.winPct = a.games ? a.won / a.games * 100 : 0;
    return a;
  };

  S.x01Series = (games, pid) => games.filter((g) => g.type === 'x01' && g.summary && g.summary[pid] && g.summary[pid].darts >= 9)
    .sort((a, b) => a.start - b.start)
    .map((g) => {
      const s = g.summary[pid];
      return { t: g.start, id: g.id, avg: D.avg3(s.pts, s.darts), f9: D.avg3(s.f9p, s.f9d), co: s.coAtt ? s.coHit / s.coAtt * 100 : null, darts: s.darts };
    });

  S.trainSeries = (games, pid, key) => games.filter((g) => g.key === key && g.status === 'done' && g.metric && g.metric[pid] !== null && g.metric[pid] !== undefined)
    .sort((a, b) => a.start - b.start)
    .map((g) => ({ t: g.start, id: g.id, v: g.metric[pid] }));

  S.rolling = (vals, n) => vals.map((v, i) => {
    const sl = vals.slice(Math.max(0, i - n + 1), i + 1).filter((x) => x !== null && x !== undefined);
    return sl.length ? sl.reduce((a, b) => a + b, 0) / sl.length : null;
  });
  S.mean = (vals) => { const v = vals.filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  S.keysPlayed = (games, pid) => {
    const m = {};
    games.forEach((g) => { if (g.pids.indexOf(pid) >= 0 && g.status === 'done' && g.type !== 'x01') m[g.key] = (m[g.key] || 0) + 1; });
    return Object.keys(m).sort((a, b) => m[b] - m[a]).map((k) => ({ key: k, n: m[k] }));
  };

  S.trainSummary = (games, pid, key) => {
    const ser = S.trainSeries(games, pid, key);
    const type = key.split(':')[0];
    const mi = D.metricInfo(type);
    const vals = ser.map((x) => x.v);
    let best = null, bestAt = null;
    ser.forEach((x) => { if (best === null || (mi.better === 'low' ? x.v < best : x.v > best)) { best = x.v; bestAt = x.t; } });
    return { n: ser.length, best: best, bestAt: bestAt, last10: S.mean(vals.slice(-10)), prev10: S.mean(vals.slice(-20, -10)), all: S.mean(vals), last: vals.length ? vals[vals.length - 1] : null, series: ser, info: mi };
  };

  S.doubles = (games, pid) => {
    const m = {};
    games.forEach((g) => {
      const s = g.summary && g.summary[pid];
      if (!s || !s.dbl) return;
      Object.keys(s.dbl).forEach((k) => { m[k] = m[k] || { a: 0, h: 0 }; m[k].a += s.dbl[k].a; m[k].h += s.dbl[k].h; });
    });
    return m;
  };
  S.hits = (games, pid, type) => {
    const m = {};
    games.forEach((g) => {
      if (type && g.type !== type) return;
      const s = g.summary && g.summary[pid];
      if (!s || !s.hits) return;
      Object.keys(s.hits).forEach((k) => { m[k] = (m[k] || 0) + s.hits[k]; });
    });
    return m;
  };

  S.totals = (games, pid) => {
    const t = { games: 0, darts: 0, ms: 0, days: 0, trainings: 0 };
    const days = {};
    games.forEach((g) => {
      if (g.pids.indexOf(pid) < 0) return;
      const s = g.summary && g.summary[pid];
      const darts = s ? s.darts || 0 : 0;
      t.games++; if (g.type !== 'x01' && g.type !== 'cricket' && g.type !== 'killer') t.trainings++;
      t.darts += darts;
      if (g.end && g.start) t.ms += Math.min(g.end - g.start, 3 * 3600000);
      days[D.dayKey(g.start)] = (days[D.dayKey(g.start)] || 0) + Math.max(darts, 1);
    });
    t.days = Object.keys(days).length;
    t.byDay = days;
    return t;
  };

  /* Osebni rekordi */
  S.records = (games, pid) => {
    const r = [];
    const x01 = games.filter((g) => g.type === 'x01' && g.summary && g.summary[pid]);
    let bestAvg = null, bestLeg = null, hiCo = null, hi = null, most180 = null;
    x01.forEach((g) => {
      const s = g.summary[pid];
      if (s.darts >= 15) { const a = D.avg3(s.pts, s.darts); if (!bestAvg || a > bestAvg.v) bestAvg = { v: a, t: g.start, id: g.id }; }
      if (g.cfg.opts.start == 501) (s.legDarts || []).forEach((d) => { if (!bestLeg || d < bestLeg.v) bestLeg = { v: d, t: g.start, id: g.id }; });
      if (s.highCo && (!hiCo || s.highCo > hiCo.v)) hiCo = { v: s.highCo, t: g.start, id: g.id };
      if (s.high && (!hi || s.high > hi.v)) hi = { v: s.high, t: g.start, id: g.id };
      if (s.c180 && (!most180 || s.c180 > most180.v)) most180 = { v: s.c180, t: g.start, id: g.id };
    });
    if (bestAvg) r.push({ k: 'x01avg', label: 'Najboljše povprečje (X01)', v: bestAvg.v, txt: bestAvg.v.toFixed(2), t: bestAvg.t, id: bestAvg.id });
    if (bestLeg) r.push({ k: 'x01leg', label: 'Najboljši leg 501 (puščic)', v: bestLeg.v, txt: String(bestLeg.v), t: bestLeg.t, id: bestLeg.id, low: true });
    if (hiCo) r.push({ k: 'x01co', label: 'Najvišji zaključek', v: hiCo.v, txt: String(hiCo.v), t: hiCo.t, id: hiCo.id });
    if (hi) r.push({ k: 'x01hi', label: 'Najvišji krog', v: hi.v, txt: String(hi.v), t: hi.t, id: hi.id });
    if (most180) r.push({ k: 'x01_180', label: 'Največ 180 v tekmi', v: most180.v, txt: String(most180.v), t: most180.t, id: most180.id });
    S.keysPlayed(games, pid).forEach((kp) => {
      const ts = S.trainSummary(games, pid, kp.key);
      if (ts.best === null) return;
      const bs = ts.series.find((x) => x.v === ts.best);
      r.push({ k: 't:' + kp.key, label: D.keyLabel(kp.key), v: ts.best, txt: fmtMetric(ts.best, ts.info), t: ts.bestAt, id: bs && bs.id, low: ts.info.better === 'low' });
    });
    return r;
  };
  function fmtMetric(v, info) {
    if (v === null || v === undefined) return '–';
    const s = info.dec ? v.toFixed(info.dec) : String(Math.round(v));
    return /%/.test(info.label) ? s + ' %' : s;
  }
  S.fmtMetric = fmtMetric;

  /* Novi rekordi, ki jih je prinesla zadnja igra */
  S.newRecords = (gamesBefore, gamesAfter, pid, gameId) => {
    const before = {};
    S.records(gamesBefore, pid).forEach((r) => { before[r.k] = r; });
    return S.records(gamesAfter, pid).filter((r) => r.id === gameId && (!before[r.k] || (r.low ? r.v < before[r.k].v : r.v > before[r.k].v)));
  };

  /* Cilji */
  D.GOAL_METRICS = [
    ['x01avg', 'X01 3-dart povprečje (zadnjih 30 dni)'],
    ['x01f9', 'X01 First 9 povprečje (zadnjih 30 dni)'],
    ['x01co', 'X01 checkout % (zadnjih 30 dni)'],
    ['days', 'Treningov dni v zadnjih 30 dneh'],
    ['darts', 'Vrženih puščic v zadnjih 30 dneh']
  ];
  S.goalValue = (games, goal) => {
    const from = Date.now() - 30 * DAY;
    const recent = S.filter(games, { pid: goal.pid, from: from });
    if (goal.metric === 'x01avg') return S.x01Agg(recent, goal.pid).avg;
    if (goal.metric === 'x01f9') return S.x01Agg(recent, goal.pid).f9;
    if (goal.metric === 'x01co') return S.x01Agg(recent, goal.pid).co;
    if (goal.metric === 'days') return S.totals(recent, goal.pid).days;
    if (goal.metric === 'darts') return S.totals(recent, goal.pid).darts;
    if (goal.metric.indexOf('t:') === 0) {
      const ts = S.trainSummary(games, goal.pid, goal.metric.slice(2));
      return ts.last10;
    }
    return null;
  };
  S.goalLabel = (metric) => {
    const m = D.GOAL_METRICS.find((x) => x[0] === metric);
    if (m) return m[1];
    if (metric.indexOf('t:') === 0) return D.keyLabel(metric.slice(2)) + ' (povpr. zadnjih 10)';
    return metric;
  };
  S.goalBetterLow = (metric) => metric.indexOf('t:') === 0 && D.metricInfo(metric.slice(2).split(':')[0]).better === 'low';
})(typeof window !== 'undefined' ? window : globalThis);
