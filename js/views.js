/* Pikado – zgodovina, podrobnosti igre, statistika */
(function (G) {
  'use strict';
  const D = G.D, App = D.App, esc = D.esc, S = D.Stats;
  const DAY = 86400000;

  /* ================= ZGODOVINA ================= */
  App.screens.history = {
    render() {
      const f = App._hist = App._hist || { pid: '', type: '', period: 'all', limit: 60 };
      const pr = S.periodRange(f.period);
      let games = App.data.games.filter((g) => g.status !== 'active');
      if (f.pid) games = games.filter((g) => g.pids.indexOf(f.pid) >= 0);
      if (f.type) games = games.filter((g) => g.type === f.type);
      if (pr.from) games = games.filter((g) => g.start >= pr.from);
      games.sort((a, b) => b.start - a.start);
      let html = D.topbar('Zgodovina') + '<main class="pad"><div class="filters">' +
        '<select class="inp" data-c="fp"><option value="">Vsi igralci</option>' + App.data.players.map((p) => '<option value="' + p.id + '"' + (p.id === f.pid ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>' +
        '<select class="inp" data-c="ft"><option value="">Vse igre</option>' + D.GAME_LIST.map((g) => '<option value="' + g.id + '"' + (g.id === f.type ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('') +
        '<option value="quiz"' + (f.type === 'quiz' ? ' selected' : '') + '>Kviz</option></select>' +
        D.periodChips(f.period, 'per') + '</div>';
      html += '<p class="muted">' + games.length + ' iger</p>';
      if (!games.length) html += '<div class="empty">Ni iger za izbrane filtre.</div>';
      html += '<div class="list">' + games.slice(0, f.limit).map((g) => {
        const res = g.pids.map((pid) => {
          const v = g.type === 'x01' ? (g.summary[pid] && g.summary[pid].darts ? D.avg3(g.summary[pid].pts, g.summary[pid].darts).toFixed(1) + ' povpr.' : '')
            : (g.metric[pid] !== null && g.metric[pid] !== undefined ? S.fmtMetric(g.metric[pid], D.metricInfo(g.type)) : '');
          return esc(App.pname(pid)) + (v ? ': <b>' + v + '</b>' : '');
        }).join(', ');
        return '<button class="li btnli" data-a="go" data-s="detail" data-p=\'{"id":"' + g.id + '"}\'><div><b>' + esc(D.gameLabel(g.type, g.cfg)) + '</b>' +
          (g.status === 'aborted' ? ' <span class="tag">nedokončana</span>' : '') + (g.hasBot ? ' <span class="tag">proti botu</span>' : '') + (g.routine ? ' <span class="tag">rutina</span>' : '') +
          '<br><span class="muted">' + D.fmtDate(g.start, true) + (g.winner && g.cfg.players.length > 1 ? ', zmagal ' + esc(App.pname(g.winner)) : '') + '</span>' +
          (g.note ? '<br><i class="muted">' + esc(g.note) + '</i>' : '') + '</div><div class="right">' + res + '</div></button>';
      }).join('') + '</div>';
      if (games.length > f.limit) html += '<button class="btn full" data-a="more">Pokaži več</button>';
      return html + '</main>';
    },
    on: {
      fp(el) { App._hist.pid = el.value; App.render(); },
      ft(el) { App._hist.type = el.value; App.render(); },
      per(el) { App._hist.period = el.dataset.v; App.render(); },
      more() { App._hist.limit += 60; App.render(); }
    }
  };

  /* ================= PODROBNOSTI IGRE ================= */
  App.screens.detail = {
    render(p) {
      const rec = App.data.games.find((g) => g.id === p.id);
      if (!rec) return D.topbar('Igra') + '<main class="pad"><div class="empty">Igra je izbrisana.</div></main>';
      let html = D.topbar(D.gameLabel(rec.type, rec.cfg)) + '<main class="pad">';
      html += '<p class="muted">' + D.fmtDate(rec.start, true) + (rec.end ? ', trajanje ' + D.fmtDur(rec.end - rec.start) : '') +
        (rec.status === 'aborted' ? ', končana predčasno' : '') + (rec.routine ? ', rutina: ' + esc(rec.routine) : '') + '</p>';
      if (rec.winner && rec.cfg.players.length > 1) html += '<div class="winner"><small>Zmagovalec</small>' + esc(App.pname(rec.winner)) + '</div>';
      html += D.gameSummaryHTML(rec);
      if (rec.turns.length && rec.type !== 'quiz') html += turnsHTML(rec);
      html += '<label class="lbl">Opomba<input class="inp" value="' + esc(rec.note || '') + '" data-c="note"></label>';
      html += '<div class="row between mt"><button class="btn danger" data-a="del">Izbriši igro</button>' +
        (rec.type !== 'quiz' ? '<button class="btn" data-a="again">Igraj z enakimi nastavitvami</button>' : '') + '</div>';
      return html + '</main>';
    },
    on: {
      async note(el) { const rec = App.data.games.find((g) => g.id === App.params.id); rec.note = el.value; await App.saveGame(rec); App.toast('Shranjeno'); },
      async del() {
        if (!await App.confirm('Izbrišem igro?', 'Igra in njena statistika bosta trajno izbrisani.', 'Izbriši', true)) return;
        await App.delGame(App.params.id); App.back();
      },
      async again() {
        const old = App.data.games.find((g) => g.id === App.params.id);
        const players = old.cfg.players.filter((x) => x.bot || App.player(x.id));
        const rec = await D.newGame(old.type, Object.assign({}, old.cfg.opts), players);
        App.show('play', { id: rec.id });
      }
    }
  };
  function turnsHTML(rec) {
    const pls = rec.cfg.players;
    let h = '<div class="card"><h3>Potek igre (krog za krogom)</h3><div class="turns">';
    let legNo = 1, prevLegs = 0;
    rec.turns.forEach((t, k) => {
      const st = D.Engine.build(rec.type, rec.cfg, rec.turns.slice(0, k + 1));
      let txt = t.darts ? t.darts.map(D.label).join(' ') : String(t.total);
      if (rec.type === 'x01') {
        const l = st.last[t.p];
        const legsNow = st.legLog.length;
        if (legsNow > prevLegs) { /* leg zaključen s tem krogom */ }
        txt += '  = ' + (l && l.bust ? 'bust' : (l ? l.v : '')) + (l && l.fin ? ', zaključek' : ', ostane ' + st.rem[t.p]);
        h += '<div class="trow' + (l && l.fin ? ' fin' : '') + '"><span class="tl">L' + legNo + '</span><b>' + esc(pls[t.p].name) + '</b><span>' + esc(txt) + '</span></div>';
        if (legsNow > prevLegs) { legNo++; prevLegs = legsNow; }
      } else {
        h += '<div class="trow"><span class="tl">' + (k + 1) + '</span><b>' + esc(pls[t.p].name) + '</b><span>' + esc(txt) + '</span></div>';
      }
    });
    return h + '</div></div>';
  }

  /* ================= STATISTIKA ================= */
  App.screens.stats = {
    render() {
      const hum = App.humans();
      if (!hum.length) return D.topbar('Statistika') + '<main class="pad"><div class="empty">Najprej dodaj igralca in odigraj nekaj iger.</div></main>';
      const f = App._st = App._st || {};
      if (!f.pid || !App.player(f.pid)) f.pid = App.data.settings.lastPid && App.player(App.data.settings.lastPid) ? App.data.settings.lastPid : hum[0].id;
      f.period = f.period || '30'; f.tab = f.tab || 'over';
      const pr = S.periodRange(f.period);
      const all = App.doneGames();
      const games = S.filter(all, { pid: f.pid, from: pr.from });
      const prev = pr.from ? S.filter(all, { pid: f.pid, from: pr.prevFrom, to: pr.prevTo }) : null;
      const tabs = [['over', 'Pregled'], ['x01', 'X01'], ['train', 'Treningi'], ['dbl', 'Dvojni'], ['heat', 'Tarča'], ['cal', 'Koledar'], ['rec', 'Rekordi']];
      let html = D.topbar('Statistika') + '<main class="pad"><div class="filters">' + (hum.length > 1 ? D.playerSelect(f.pid, 'pp') : '<b class="pname">' + esc(App.pname(f.pid)) + '</b>') +
        D.periodChips(f.period, 'per') + '</div><div class="tabs">' + tabs.map((t) => '<button class="tab' + (f.tab === t[0] ? ' on' : '') + '" data-a="tab" data-v="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
      html += TABS[f.tab](f, games, prev, all);
      return html + '</main>';
    },
    on: {
      pp(el) { App._st.pid = el.value; App.render(); },
      per(el) { App._st.period = el.dataset.v; App.render(); },
      tab(el) { App._st.tab = el.dataset.v; App.render(); },
      open(el) { App._st.key = App._st.key === el.dataset.k ? null : el.dataset.k; App.render(); },
      heatsrc(el) { App._st.heat = el.dataset.v; App.render(); }
    }
  };
  const cmpNote = (f) => f.period === 'all' ? '' : '<p class="muted small">Spremembe so izračunane glede na prejšnje obdobje enake dolžine.</p>';
  function k(label, val, cur, prv, better, dec) { return D.kpi(label, val, prv !== null && prv !== undefined ? D.trend(cur, prv, better, dec) : ''); }

  const TABS = {
    over(f, games, prev, all) {
      const a = S.x01Agg(games, f.pid), b = prev ? S.x01Agg(prev, f.pid) : null;
      const t = S.totals(games, f.pid), tp = prev ? S.totals(prev, f.pid) : null;
      let h = '<div class="kpis">' +
        k('Iger / treningov', t.games, t.games, tp && tp.games, 'high', 0) +
        k('Vrženih puščic', t.darts, t.darts, tp && tp.darts, 'high', 0) +
        k('Dni treninga', t.days, t.days, tp && tp.days, 'high', 0) +
        D.kpi('Čas igranja', D.fmtDur(t.ms), '') + '</div>';
      h += '<h3 class="sec">X01</h3><div class="kpis">' +
        k('3-dart povprečje', a.darts ? a.avg.toFixed(2) : '–', a.avg, b && b.darts ? b.avg : null, 'high', 2) +
        k('First 9', a.f9d ? a.f9.toFixed(2) : '–', a.f9, b && b.f9d ? b.f9 : null, 'high', 2) +
        k('Checkout %', a.coAtt ? a.co.toFixed(1) + ' %' : '–', a.co, b && b.coAtt ? b.co : null, 'high', 1) +
        k('180', a.c180, a.c180, b && b.c180, 'high', 0) + '</div>' + cmpNote(f);
      const ser = S.x01Series(all, f.pid);
      if (ser.length >= 2) {
        const vals = ser.map((x) => x.avg);
        h += '<div class="card"><h3>X01 povprečje skozi čas (vse igre)</h3>' + D.lineChart({
          series: [{ name: 'Povprečje igre', vals: vals, cls: 's0 thin', dots: true }, { name: 'Drseče povprečje 10 iger', vals: S.rolling(vals, 10), cls: 's1' }],
          labels: ser.map((x) => D.fmtDate(x.t).slice(0, 7)), goal: goalFor(f.pid, 'x01avg')
        }) + '</div>';
      }
      // treningi na kratko
      const keys = S.keysPlayed(all, f.pid).slice(0, 6);
      if (keys.length) {
        h += '<h3 class="sec">Treningi (povprečje zadnjih 10 proti prejšnjim 10)</h3><div class="list">' + keys.map((kp) => {
          const ts = S.trainSummary(all, f.pid, kp.key);
          return '<div class="li"><div><b>' + esc(D.keyLabel(kp.key)) + '</b><br><span class="muted">' + ts.n + '×, rekord ' + S.fmtMetric(ts.best, ts.info) + '</span></div><div class="right"><b>' +
            S.fmtMetric(ts.last10, ts.info) + '</b><br>' + (ts.prev10 !== null ? D.trend(ts.last10, ts.prev10, ts.info.better, ts.info.dec || 1) : '') + '</div></div>';
        }).join('') + '</div>';
      }
      return h;
    },
    x01(f, games, prev, all) {
      const a = S.x01Agg(games, f.pid), b = prev ? S.x01Agg(prev, f.pid) : null;
      if (!a.games) return '<div class="empty">V tem obdobju ni X01 iger.</div>';
      const bb = (key) => b && b.games ? b[key] : null;
      let h = '<div class="kpis">' +
        k('3-dart povprečje', a.avg.toFixed(2), a.avg, bb('avg'), 'high', 2) +
        k('First 9 povprečje', a.f9.toFixed(2), a.f9, bb('f9'), 'high', 2) +
        k('Checkout %', a.coAtt ? a.co.toFixed(1) + ' %' : '–', a.co, b && b.coAtt ? b.co : null, 'high', 1) +
        D.kpi('Checkout', a.coHit + ' / ' + a.coAtt, '') +
        k('Tekme (zmage)', a.games + ' (' + a.won + ')', a.winPct, bb('winPct'), 'high', 0) +
        D.kpi('Legi dobljeni', a.legsWon + ' / ' + a.legsPlayed, '') +
        k('Puščic na leg (501)', a.dpl ? a.dpl.toFixed(1) : '–', a.dpl, b && b.dpl ? b.dpl : null, 'low', 1) +
        D.kpi('Najboljši leg 501', a.bestLeg ? a.bestLeg + ' puščic' : '–', '') +
        k('60+', a.c60, a.c60 / Math.max(1, a.darts) * 300, b && b.darts ? b.c60 / b.darts * 300 : null, 'high', 2) +
        D.kpi('100+', a.c100, '') + D.kpi('140+', a.c140, '') + D.kpi('180', a.c180, '') +
        D.kpi('Najvišji krog', a.high, '') + D.kpi('Najvišji zaključek', a.highCo || '–', '') +
        D.kpi('100+ zaključki', a.co100, '') + D.kpi('Bust', a.busts, '') + '</div>' + cmpNote(f);
      h += '<p class="muted small">Pri 60+ / 100+ / 140+ trend primerja število na 100 krogov.</p>';
      const ser = S.x01Series(games, f.pid);
      if (ser.length) {
        const labels = ser.map((x) => D.fmtDate(x.t).slice(0, 7));
        h += '<div class="card"><h3>Povprečje po igrah</h3>' + D.lineChart({
          series: [{ name: '3-dart povprečje', vals: ser.map((x) => x.avg), cls: 's0 thin', dots: true }, { name: 'First 9', vals: ser.map((x) => x.f9), cls: 's2 thin' },
            { name: 'Drseče povpr. (10)', vals: S.rolling(ser.map((x) => x.avg), 10), cls: 's1' }],
          labels: labels, goal: goalFor(f.pid, 'x01avg')
        }) + '</div>';
        h += '<div class="card"><h3>Checkout % po igrah</h3>' + D.lineChart({
          series: [{ name: 'Checkout %', vals: ser.map((x) => x.co), cls: 's3 thin', dots: true }, { name: 'Drseče (10)', vals: S.rolling(ser.map((x) => x.co), 10), cls: 's1' }],
          labels: labels, min: 0, goal: goalFor(f.pid, 'x01co')
        }) + '</div>';
        // tedensko povprečje
        const wk = {};
        ser.forEach((x) => { const w = Math.floor((x.t - 4 * DAY) / (7 * DAY)); wk[w] = wk[w] || { p: 0, d: 0, t: x.t }; wk[w].p += x.avg * x.darts / 3; wk[w].d += x.darts; });
        const wks = Object.keys(wk).sort((p, q) => p - q);
        if (wks.length >= 2) h += '<div class="card"><h3>Povprečje po tednih</h3>' + D.lineChart({ series: [{ name: 'Tedensko povprečje', vals: wks.map((w) => D.avg3(wk[w].p, wk[w].d)), cls: 's1', dots: true }], labels: wks.map((w) => D.fmtDate(wk[w].t).slice(0, 7)) }) + '</div>';
      }
      return h;
    },
    train(f, games, prev, all) {
      const keys = S.keysPlayed(games, f.pid);
      if (!keys.length) return '<div class="empty">V tem obdobju ni končanih treningov ali drugih iger.</div>';
      return '<p class="muted">Tapni na trening za graf napredka.</p><div class="list">' + keys.map((kp) => {
        const tsAll = S.trainSummary(all, f.pid, kp.key);
        const tsP = S.trainSummary(games, f.pid, kp.key);
        const tsPrev = prev ? S.trainSummary(prev, f.pid, kp.key) : null;
        const info = tsAll.info;
        let h = '<div class="li col"><button class="row between btnli" data-a="open" data-k="' + esc(kp.key) + '"><div><b>' + esc(D.keyLabel(kp.key)) + '</b><br><span class="muted">' +
          esc(info.label) + ', ' + tsP.n + '× v obdobju, rekord ' + S.fmtMetric(tsAll.best, info) + (tsAll.bestAt ? ' (' + D.fmtDate(tsAll.bestAt) + ')' : '') + '</span></div><div class="right"><b>' +
          S.fmtMetric(tsP.all, info) + '</b><br>' + (tsPrev && tsPrev.n ? D.trend(tsP.all, tsPrev.all, info.better, info.dec || 1) : '') + '</div></button>';
        if (App._st.key === kp.key) {
          const vals = tsAll.series.map((x) => x.v);
          h += D.lineChart({ series: [{ name: 'Rezultat', vals: vals, cls: 's0 thin', dots: true }, { name: 'Drseče povpr. (5)', vals: S.rolling(vals, 5), cls: 's1' }],
            labels: tsAll.series.map((x) => D.fmtDate(x.t).slice(0, 7)), goal: goalFor(f.pid, 't:' + kp.key) }) +
            '<div class="kpis">' + D.kpi('Zadnji', S.fmtMetric(tsAll.last, info), '') + D.kpi('Povpr. zadnjih 10', S.fmtMetric(tsAll.last10, info), tsAll.prev10 !== null ? D.trend(tsAll.last10, tsAll.prev10, info.better, info.dec || 1) : '') +
            D.kpi('Povpr. vseh', S.fmtMetric(tsAll.all, info), '') + D.kpi('Rekord', S.fmtMetric(tsAll.best, info), '') + '</div>';
        }
        return h + '</div>';
      }).join('') + '</div>' + cmpNote(f);
    },
    dbl(f, games) {
      const m = S.doubles(games, f.pid);
      const keys = Object.keys(m);
      if (!keys.length) return '<div class="empty">Ni podatkov o dvojnih. Nastanejo pri X01 (vnos po puščicah), Bob\'s 27 …</div>';
      const order = []; for (let i = 20; i >= 1; i--) order.push('D' + i); order.push('Bull');
      const rows = order.filter((x) => m[x]).map((x) => ({ k: x, a: m[x].a, h: m[x].h, p: m[x].a ? m[x].h / m[x].a * 100 : 0 }));
      const tot = rows.reduce((s, r) => ({ a: s.a + r.a, h: s.h + r.h }), { a: 0, h: 0 });
      const best = rows.filter((r) => r.a >= 6).sort((p, q) => q.p - p.p);
      let h = '<div class="kpis">' + D.kpi('Skupaj na dvojnih', (tot.a ? (tot.h / tot.a * 100).toFixed(1) : 0) + ' %', '') + D.kpi('Zadetkov', tot.h + ' / ' + tot.a, '') +
        (best.length ? D.kpi('Najboljši', best[0].k + ', ' + best[0].p.toFixed(0) + ' %', '') + D.kpi('Najslabši', best[best.length - 1].k + ', ' + best[best.length - 1].p.toFixed(0) + ' %', '') : '') + '</div>';
      h += '<div class="card"><table class="tbl dbl"><thead><tr><th>Dvojni</th><th>Poskusi</th><th>Zadetki</th><th>%</th><th></th></tr></thead><tbody>' +
        rows.map((r) => '<tr><th>' + r.k + '</th><td>' + r.a + '</td><td>' + r.h + '</td><td>' + r.p.toFixed(1) + '</td><td class="barc"><i style="width:' + Math.min(100, r.p * 2) + '%"></i></td></tr>').join('') +
        '</tbody></table><p class="muted small">Najboljši/najslabši: samo dvojni z vsaj 6 poskusi. Pri X01 s skupnim vnosom aplikacija ne ve, na kateri dvojni si metal – zato za to tabelo uporabljaj vnos po puščicah.</p></div>';
      return h;
    },
    heat(f, games) {
      const src = App._st.heat || 'x01';
      const hits = S.hits(games, f.pid, src === 'all' ? null : src);
      const total = Object.keys(hits).reduce((s, x) => s + hits[x], 0);
      let h = '<div class="chips"><button class="chip' + (src === 'x01' ? ' on' : '') + '" data-a="heatsrc" data-v="x01">Samo X01</button><button class="chip' + (src === 'highscore' ? ' on' : '') + '" data-a="heatsrc" data-v="highscore">Scoring</button>' +
        '<button class="chip' + (src === 'all' ? ' on' : '') + '" data-a="heatsrc" data-v="all">Vse igre</button></div>';
      if (!total) return h + '<div class="empty">Ni podatkov. Toplotna karta nastane, ko vnašaš posamezne puščice.</div>';
      const seg = (n) => ['S', 'D', 'T'].reduce((s, p) => s + (hits[p + n] || 0), 0);
      const pct = (v) => (v / total * 100).toFixed(1) + ' %';
      const t20 = hits.T20 || 0, t19 = hits.T19 || 0;
      h += '<div class="heatwrap"><div class="boardwrap">' + D.boardSVG('heat', hits) + '</div><div class="kpis col">' +
        D.kpi('Puščic', total, '') + D.kpi('V segment 20', pct(seg(20)), '') + D.kpi('T20', pct(t20), '') + D.kpi('Sosednja 1 + 5', pct(seg(1) + seg(5)), '') +
        D.kpi('T19', pct(t19), '') + D.kpi('Bull (25+50)', pct((hits.SB || 0) + (hits.DB || 0)), '') + D.kpi('Miss', pct(hits.M || 0), '') + '</div></div>';
      const top = Object.keys(hits).sort((p, q) => hits[q] - hits[p]).slice(0, 12);
      h += '<div class="card"><h3>Najpogostejša polja</h3><div class="pills">' + top.map((x) => '<span class="pill">' + D.label(D.fromKey(x)) + ', ' + pct(hits[x]) + '</span>').join('') + '</div></div>';
      return h;
    },
    cal(f, games, prev, all) {
      const t = S.totals(S.filter(all, { pid: f.pid, from: Date.now() - 371 * DAY }), f.pid);
      const today = new Date(); today.setHours(0, 0, 0, 0);
      const weeks = 26;
      const start = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY - (weeks - 1) * 7 * DAY);
      let mx = 1; Object.keys(t.byDay).forEach((x) => { mx = Math.max(mx, t.byDay[x]); });
      let h = '<div class="card"><h3>Zadnjih ' + weeks + ' tednov (barva = število puščic)</h3><div class="cal">';
      for (let w = 0; w < weeks; w++) {
        h += '<div class="cw">';
        for (let d = 0; d < 7; d++) {
          const day = new Date(start.getTime() + (w * 7 + d) * DAY + 3600000 * 3);
          const v = t.byDay[D.dayKey(day.getTime())] || 0;
          const lvl = v ? Math.min(4, Math.ceil(v / mx * 4)) : 0;
          h += '<i class="l' + lvl + (day > today ? ' fut' : '') + '" title="' + D.fmtDate(day.getTime()) + ': ' + v + '"></i>';
        }
        h += '</div>';
      }
      h += '</div><p class="muted small">Vrstice si sledijo od ponedeljka do nedelje.</p></div>';
      // puščice po tednih
      const wk = [], lb = [];
      for (let w = 0; w < weeks; w++) {
        let s = 0;
        for (let d = 0; d < 7; d++) s += t.byDay[D.dayKey(start.getTime() + (w * 7 + d) * DAY + 3600000 * 3)] || 0;
        wk.push(s); lb.push(D.fmtDate(start.getTime() + w * 7 * DAY).slice(0, 7));
      }
      h += '<div class="card"><h3>Puščic na teden</h3>' + D.barChart(wk, lb) + '</div>';
      const tt = S.totals(all, f.pid);
      h += '<div class="kpis">' + D.kpi('Vse skupaj iger', tt.games, '') + D.kpi('Vse skupaj puščic', tt.darts, '') + D.kpi('Dni treninga', tt.days, '') + D.kpi('Skupni čas', D.fmtDur(tt.ms), '') + '</div>';
      return h;
    },
    rec(f, games, prev, all) {
      const r = S.records(all, f.pid);
      if (!r.length) return '<div class="empty">Še ni rekordov – odigraj nekaj iger.</div>';
      return '<p class="muted">Osebni rekordi (vse obdobje).</p><div class="list">' + r.map((x) =>
        '<button class="li btnli" data-a="go" data-s="detail" data-p=\'{"id":"' + x.id + '"}\'><div><b>' + esc(x.label) + '</b><br><span class="muted">' + D.fmtDate(x.t) + '</span></div><div class="right big2">' + esc(x.txt) + '</div></button>').join('') + '</div>';
    }
  };
  function goalFor(pid, metric) {
    const g = App.data.goals.find((x) => x.pid === pid && x.metric === metric);
    return g ? g.target : null;
  }
})(typeof window !== 'undefined' ? window : globalThis);
