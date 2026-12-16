/* Pikado – zaslon igre, rezultat, kviz */
(function (G) {
  'use strict';
  const D = G.D, App = D.App, esc = D.esc;

  let P = null; // stanje trenutne igre na zaslonu

  function build() { return D.Engine.build(P.rec.type, P.rec.cfg, P.rec.turns, P.pending); }
  function baseState() { return D.Engine.build(P.rec.type, P.rec.cfg, P.rec.turns); }

  async function wakeOn() {
    if (!App.data.settings.wake || !('wakeLock' in navigator)) return;
    try { P.wake = await navigator.wakeLock.request('screen'); } catch (e) { /* */ }
  }
  function wakeOff() { try { if (P && P.wake) P.wake.release(); } catch (e) { /* */ } }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && P && App.cur === 'play') wakeOn(); });

  App.screens.play = {
    render(p) {
      const rec = App.data.games.find((g) => g.id === p.id);
      if (!rec) return D.topbar('Igra') + '<main class="pad"><div class="empty">Igre ni mogoče najti.</div></main>';
      if (rec.status !== 'active') { P = null; return D.topbar('Igra') + '<main class="pad"><div class="empty">Ta igra je že končana.<br><br><button class="btn primary" data-a="go" data-s="detail" data-p=\'{"id":"' + rec.id + '"}\'>Poglej podrobnosti</button></div></main>'; }
      if (!P || P.rec.id !== rec.id) {
        const g = D.GAMES[rec.type];
        P = { rec: rec, g: g, pending: [], mult: 1, typed: '', board: false, busy: false,
          mode: g.input === 'darts' ? 'darts' : (App.data.settings.inputMode || 'total') };
      }
      const st = build();
      P.st = st;
      const g = P.g, v = g.view(st);
      const curPl = st.cfg.players[st.cur];
      const isBot = !!(curPl && curPl.bot) && !st.over;
      let html = '<header class="top play-top"><button class="btn icon ghost" data-a="exit" aria-label="Domov">' + D.ic('home') + '</button>' +
        '<h1>' + esc(v.title) + '<small>' + esc(v.sub || '') + '</small></h1><div class="tr">' +
        '<button class="btn" data-a="undo"' + (P.rec.turns.length || P.pending.length ? '' : ' disabled') + '>' + D.ic('undo') + 'Razveljavi</button>' +
        '<button class="btn icon ghost" data-a="menu" aria-label="Meni">' + D.ic('more') + '</button></div></header>';
      html += '<main class="play"><section class="score">';
      html += '<div class="cards n' + v.cards.length + '">' + v.cards.map((c, i) =>
        '<div class="pcard' + (i === st.cur && !st.over ? ' active' : '') + (c.dim ? ' dim' : '') + '">' +
        '<div class="pn">' + esc(st.cfg.players[i].name) + (st.cfg.players[i].bot ? '<i class="tag">bot</i>' : '') + '</div>' +
        '<div class="big">' + esc(c.big) + '</div>' +
        '<div class="sm">' + c.small.map(esc).join('<br>') + '</div>' +
        (c.hint ? '<div class="co">' + esc(c.hint) + '</div>' : '') + '</div>').join('') + '</div>';
      if (v.grid) {
        html += '<table class="crgrid"><thead><tr>' + v.grid.head.map((h) => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
          v.grid.rows.map((r) => '<tr class="' + r.cls + '">' + r.cells.map((c, i) => i === 0 ? '<th>' + esc(c) + '</th>' : '<td>' + D.crMark(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
      }
      const recent = P.rec.turns.slice(-8).reverse();
      if (recent.length) {
        html += '<div class="recent"><h4>Zadnji krogi</h4>' + recent.map((t) => {
          const tx = t.darts ? t.darts.map(D.label).join('  ') : (t.bustTyped ? t.bustTyped + ' (bust)' : String(t.total));
          const sum = t.darts ? t.darts.reduce((a, d) => a + D.val(d), 0) : null;
          return '<div class="rt"><b>' + esc(st.cfg.players[t.p].name) + '</b><span>' + esc(tx) + '</span>' + (sum !== null ? '<em>' + sum + '</em>' : '') + '</div>';
        }).join('') + '</div>';
      }
      html += '</section><section class="input">';
      const hint = st.over ? '' : g.hint(st, P.pending.length);
      html += '<div class="turnbar"><div class="who">' + (st.over ? 'Konec igre' : 'Na vrsti: <b>' + esc(curPl.name) + '</b>') + '</div>' +
        '<div class="darts3">' + [0, 1, 2].map((i) => '<span class="' + (P.pending[i] ? 'f' : '') + '">' + (P.pending[i] ? D.label(P.pending[i]) : '·') + '</span>').join('') +
        (st.pendingScore !== undefined && P.pending.length ? '<em>= ' + st.pendingScore + '</em>' : '') + '</div></div>';
      html += '<div class="hint">' + (st.msg ? '<b class="msg">' + esc(st.msg) + '</b> ' : '') + esc(hint) + '</div>';
      if (st.over) {
        html += '<div class="overbox"><button class="btn primary big" data-a="finish">Shrani in poglej rezultat</button></div>';
      } else if (isBot) {
        html += '<div class="overbox botbox">' + esc(curPl.name) + ' meče …</div>';
      } else {
        if (g.input === 'both') {
          html += '<div class="seg2"><button class="' + (P.mode === 'total' ? 'on' : '') + '" data-a="mode" data-v="total">Skupni rezultat</button>' +
            '<button class="' + (P.mode === 'darts' ? 'on' : '') + '" data-a="mode" data-v="darts">Po puščicah</button></div>';
        }
        html += P.mode === 'total' && g.input === 'both' ? totalPad() : dartPad();
      }
      html += '</section></main>';
      return html;
    },
    after() {
      if (!P || P.rec.status !== 'active') return;
      wakeOn();
      App.leave = () => { clearTimeout(P && P.botT); wakeOff(); };
      if (P.board) {
        const b = document.querySelector('.input svg.board');
        if (b) b.addEventListener('pointerdown', boardTap);
      }
      const st = P.st;
      const pl = st.cfg.players[st.cur];
      if (!st.over && pl && pl.bot && !P.busy) {
        clearTimeout(P.botT);
        P.botT = setTimeout(botStep, App.data.settings.botSpeed || 700);
      }
      if (st.over && !P.finishing) { P.finishing = true; setTimeout(() => { if (App.cur === 'play' && P && P.st.over) finish(); }, 900); }
    },
    on: {
      mode(el) { P.mode = el.dataset.v; P.pending = []; P.typed = ''; if (App.data.settings.inputMode !== P.mode && P.g.id === 'x01') { App.data.settings.inputMode = P.mode; App.saveSettings(); } App.render(); },
      mult(el) { const m = +el.dataset.m; P.mult = P.mult === m ? 1 : m; App.render(); },
      num(el) {
        const n = +el.dataset.n;
        let d;
        if (n === 0) d = D.miss();
        else if (n === 25) d = { s: 25, m: P.mult === 2 ? 2 : 1 };
        else if (n === 50) d = { s: 25, m: 2 };
        else d = { s: n, m: P.mult };
        P.mult = 1;
        addDart(d);
      },
      board() { P.board = !P.board; App.render(); },
      key(el) {
        const k = el.dataset.k;
        if (k === 'del') P.typed = P.typed.slice(0, -1);
        else if (P.typed.length < 3) P.typed = (P.typed + k).replace(/^0+(?=\d)/, '');
        App.render();
      },
      quick(el) { P.typed = el.dataset.v; submitTotal(); },
      ok() { submitTotal(); },
      rest() { restMode(); },
      undo() { undo(); },
      exit() { App.show('home'); },
      finish() { finish(); },
      async menu() {
        const ch = await App.choose('Meni', [
          { label: 'Nadaljuj igro', v: 'cont' },
          { label: 'Shrani in zapri (nadaljuj kasneje)', v: 'exit' },
          { label: 'Končaj igro predčasno', v: 'end', cls: 'danger' },
          { label: 'Zavrzi igro (izbriši)', v: 'del', cls: 'danger' }]);
        if (ch === 'exit') App.show('home');
        if (ch === 'end') {
          if (!await App.confirm('Končam igro?', 'Igra se shrani kot nedokončana. Vrženi krogi štejejo v statistiko (npr. povprečje), rekordi treningov pa ne.', 'Končaj')) return;
          await finish(true);
        }
        if (ch === 'del') {
          if (!await App.confirm('Izbrišem igro?', 'Igra bo trajno izbrisana.', 'Izbriši', true)) return;
          await App.delGame(P.rec.id); P = null; App.show('home');
        }
      }
    }
  };

  function totalPad() {
    const quick = [26, 41, 45, 60, 81, 85, 100, 140, 180];
    return '<div class="tpad"><div class="tdisp">' + (P.typed || '<span class="muted">vpiši rezultat kroga</span>') + '</div>' +
      '<div class="quick">' + quick.map((q) => '<button class="btn" data-a="quick" data-v="' + q + '">' + q + '</button>').join('') + '</div>' +
      '<div class="keys">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => '<button class="key" data-a="key" data-k="' + k + '">' + k + '</button>').join('') +
      '<button class="key" data-a="key" data-k="del" aria-label="Briši">' + D.ic('del') + '</button><button class="key" data-a="key" data-k="0">0</button>' +
      '<button class="key ok" data-a="ok">' + (P.typed ? 'Vnesi' : '0 / bust') + '</button></div>' +
      (P.g.id === 'x01' ? '<button class="btn small rest" data-a="rest">Vnesi ostanek namesto rezultata</button>' : '') + '</div>';
  }
  function dartPad() {
    if (P.board) {
      return '<div class="boardwrap">' + D.boardSVG('input') + '</div><div class="row center"><button class="btn" data-a="num" data-n="0">Miss</button><button class="btn" data-a="board">' + D.ic('keypad') + 'Tipke</button></div>';
    }
    let h = '<div class="dpad"><div class="mods">' +
      '<button class="mod dbl' + (P.mult === 2 ? ' on' : '') + '" data-a="mult" data-m="2">Double</button>' +
      '<button class="mod tre' + (P.mult === 3 ? ' on' : '') + '" data-a="mult" data-m="3">Treble</button></div><div class="nums">';
    for (let n = 1; n <= 20; n++) h += '<button class="num" data-a="num" data-n="' + n + '">' + (P.mult === 3 ? 'T' : P.mult === 2 ? 'D' : '') + n + '</button>';
    h += '</div><div class="nums last"><button class="num" data-a="num" data-n="25"' + (P.mult === 3 ? ' disabled' : '') + '>' + (P.mult === 2 ? 'Bull' : '25') + '</button>' +
      '<button class="num" data-a="num" data-n="50">Bull</button><button class="num miss" data-a="num" data-n="0">Miss</button>' +
      '<button class="num" data-a="board">' + D.ic('target') + 'Tarča</button></div></div>';
    return h;
  }
  function boardTap(e) {
    const svg = e.currentTarget, r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 400 - 200;
    const y = ((e.clientY - r.top) / r.height) * 400 - 200;
    addDart(D.hitAt(x, -y));
  }

  function addDart(d) {
    if (P.busy || P.st.over) return;
    App.buzz();
    P.pending.push(d);
    const st = build();
    if (st.turnClosed || P.pending.length >= 3 || st.over) {
      P.busy = true;
      App.render();
      setTimeout(() => { P.busy = false; commitDarts(); }, 350);
    } else App.render();
  }
  async function commitDarts() {
    if (!P || !P.pending.length) return;
    const st0 = baseState();
    const turn = { p: st0.cur, darts: P.pending.slice() };
    P.pending = [];
    await commit(turn, st0);
  }
  async function commit(turn, st0) {
    P.rec.turns.push(turn);
    const st = build();
    announce(turn, st0, st);
    await App.saveGame(P.rec);
    App.render();
  }
  function announce(turn, st0, st) {
    if (P.g.id === 'x01') {
      const l = st.last[turn.p];
      if (!l) return;
      if (l.fin) App.speak('Game shot');
      else if (l.bust) App.speak(App.data.settings.voiceLang === 'sl-SI' ? 'Preveč' : 'No score');
      else App.speak(l.v === 0 ? (App.data.settings.voiceLang === 'sl-SI' ? 'Nič' : 'No score') : l.v);
    } else if (P.g.id === 'highscore') {
      const l = st.last[turn.p]; if (l) App.speak(l.v);
    }
  }

  async function submitTotal() {
    if (P.busy) return;
    const st0 = baseState();
    const total = P.typed === '' ? 0 : parseInt(P.typed, 10);
    if (!D.validTotal(total)) { App.toast(total + ' ni mogoč rezultat s tremi puščicami.'); P.typed = ''; App.render(); return; }
    const turn = { p: st0.cur, total: total };
    if (P.g.id === 'x01') {
      const rem = st0.rem[st0.cur], out = st0.outMode;
      if (total > rem) { App.toast('Več kot ostane – vneseno kot BUST.'); turn.total = 0; turn.bustTyped = total; }
      const fin = turn.total === rem;
      if (fin && out !== 'straight' && !D.canFinish(rem, out)) { App.toast(rem + ' ni mogoče zaključiti.'); P.typed = ''; App.render(); return; }
      if (out !== 'straight' && App.data.settings.askDoubles) {
        P.busy = true;
        try {
          if (fin) {
            const min = D.minDarts(rem, out);
            const nOpts = [1, 2, 3].filter((n) => n >= min);
            turn.n = nOpts.length === 1 ? nOpts[0] : await App.choose('Koliko puščic za zaključek?', nOpts.map((n) => ({ label: n + (n === 1 ? ' puščica' : ' puščici' + (n > 2 ? 'e' : '')), v: n })));
            const ddOpts = []; for (let i = 1; i <= turn.n; i++) ddOpts.push(i);
            turn.dd = ddOpts.length === 1 ? 1 : await App.choose('Koliko puščic na dvojni?', ddOpts.map((n) => ({ label: String(n), v: n })), 'Vključno z zadnjo, ki je zadela.');
          } else if (D.canFinish(rem, out) && rem <= 50) {
            turn.dd = await App.choose('Puščic na dvojni?', [0, 1, 2, 3].map((n) => ({ label: String(n), v: n })), 'Koliko puščic je šlo na zaključni dvojni (tudi zgrešene)?');
          }
        } finally { P.busy = false; }
      }
    }
    P.typed = '';
    await commit(turn, st0);
  }
  async function restMode() {
    const st0 = baseState();
    const rem = st0.rem[st0.cur];
    const v = await App.prompt('Koliko ti ostane? (zdaj ' + rem + ')', '', 'number');
    if (v === null || v === '') return;
    const sc = rem - parseInt(v, 10);
    if (isNaN(sc) || sc < 0) { App.toast('Neveljaven ostanek.'); return; }
    P.typed = String(sc);
    submitTotal();
  }

  async function undo() {
    clearTimeout(P.botT);
    if (P.pending.length) { P.pending.pop(); App.render(); return; }
    const turns = P.rec.turns;
    if (!turns.length) return;
    // odstrani krog(e) bota in zadnji krog človeka
    let t;
    do {
      t = turns.pop();
    } while (turns.length && P.rec.cfg.players[t.p].bot);
    if (t && !P.rec.cfg.players[t.p].bot && t.darts) P.pending = t.darts.slice(0, -1);
    P.finishing = false;
    await App.saveGame(P.rec);
    App.render();
  }

  function botStep() {
    if (!P || App.cur !== 'play') return;
    const st = build();
    const pl = st.cfg.players[st.cur];
    if (st.over || !pl || !pl.bot) return;
    const aim = P.g.botAim(st, P.pending.length);
    P.pending.push(D.botThrow(aim, pl.bot));
    const st2 = build();
    if (st2.turnClosed || P.pending.length >= 3 || st2.over) {
      App.render();
      P.botT = setTimeout(() => { commitDarts(); }, 450);
      P.busy = true;
      setTimeout(() => { P.busy = false; }, 460);
    } else App.render();
  }

  async function finish(early) {
    if (!P) return;
    clearTimeout(P.botT);
    const rec = P.rec, g = P.g;
    P.pending = [];
    const st = build();
    const before = App.doneGames().filter((x) => x.id !== rec.id);
    rec.status = st.over && !early ? 'done' : 'aborted';
    rec.end = Date.now();
    rec.summary = {}; rec.metric = {};
    st.cfg.players.forEach((pl, i) => {
      if (pl.bot) return;
      rec.summary[pl.id] = g.summary(st, i);
      const m = rec.status === 'done' ? g.metricOf(st, i) : null;
      rec.metric[pl.id] = m === undefined ? null : m;
    });
    rec.winner = st.winner !== null && st.winner !== undefined && rec.status === 'done' ? st.cfg.players[st.winner].id : null;
    await App.saveGame(rec);
    const after = App.doneGames();
    const recs = {};
    rec.pids.forEach((pid) => { recs[pid] = D.Stats.newRecords(before, after, pid, rec.id); });
    App.lastRecords = { id: rec.id, recs: recs };
    P = null;
    App.show('result', { id: rec.id }, true);
    history.replaceState({ screen: 'result', params: { id: rec.id } }, '');
  }

  /* ================= REZULTAT ================= */
  App.screens.result = {
    render(p) {
      const rec = App.data.games.find((g) => g.id === p.id);
      if (!rec) return D.topbar('Rezultat') + '<main class="pad"></main>';
      let html = D.topbar('Rezultat', { right: '' }) + '<main class="pad">';
      html += '<div class="card center"><h2>' + esc(D.gameLabel(rec.type, rec.cfg)) + '</h2>' +
        (rec.winner ? '<div class="winner"><small>Zmagovalec</small>' + esc(App.pname(rec.winner)) + '</div>' : (rec.status === 'done' && rec.cfg.players.length > 1 ? '<div class="winner"><small>Zmagovalec</small>' + (rec.cfg.players.some((x) => x.bot) ? 'DartBot' : 'neodločeno') + '</div>' : '')) +
        (rec.status === 'aborted' ? '<p class="muted">Igra je bila končana predčasno.</p>' : '') + '</div>';
      const lr = App.lastRecords && App.lastRecords.id === rec.id ? App.lastRecords.recs : {};
      Object.keys(lr).forEach((pid) => {
        if (lr[pid].length) html += '<div class="card pb"><h3>Nov osebni rekord, ' + esc(App.pname(pid)) + '</h3>' + lr[pid].map((r) => '<div>' + esc(r.label) + ': <b>' + esc(r.txt) + '</b></div>').join('') + '</div>';
      });
      html += D.gameSummaryHTML(rec);
      html += '<div class="row wrap center mt">';
      if (App.routineRun) {
        const r = App.data.routines.find((x) => x.id === App.routineRun.rid);
        const nx = r && r.items[App.routineRun.idx + 1];
        html += nx ? '<button class="btn primary big" data-a="nextR">Naprej: ' + esc(D.GAMES[nx.type].name) + '</button>' : '<button class="btn primary big" data-a="nextR">Zaključi rutino</button>';
      } else {
        html += '<button class="btn primary big" data-a="again">Igraj znova</button>';
      }
      html += '<button class="btn big" data-a="go" data-s="home">Domov</button>' +
        '<button class="btn big" data-a="go" data-s="stats">Statistika</button></div>';
      html += '<label class="lbl mt">Opomba k igri<input class="inp" id="note" placeholder="npr. nove puščice, utrujen …" value="' + esc(rec.note || '') + '" data-c="note"></label>';
      return html + '</main>';
    },
    on: {
      async again() {
        const old = App.data.games.find((g) => g.id === App.params.id);
        const players = old.cfg.players.slice();
        if (old.type === 'x01' && players.length > 1) players.push(players.shift()); // menjava začetnika
        const rec = await D.newGame(old.type, Object.assign({}, old.cfg.opts), players);
        App.show('play', { id: rec.id });
      },
      nextR() { App.routineRun.idx++; D.startRoutineItem(); },
      async note(el) { const rec = App.data.games.find((g) => g.id === App.params.id); rec.note = el.value; await App.saveGame(rec); App.toast('Opomba shranjena'); }
    }
  };

  /* Povzetek igre (rezultat in podrobnosti v zgodovini) */
  D.gameSummaryHTML = function (rec) {
    if (rec.type === 'quiz') {
      return '<div class="kpis">' + rec.pids.map((pid) => { const s = rec.summary[pid] || {}; return D.kpi('Pravilnih', s.correct + ' / ' + s.total, '') + D.kpi('Uspešnost', Math.round(rec.metric[pid] || 0) + ' %', '') + D.kpi('Čas', Math.round((s.ms || 0) / 1000) + ' s', ''); }).join('') + '</div>';
    }
    const g = D.GAMES[rec.type];
    const pls = rec.cfg.players;
    let h = '<div class="card"><table class="tbl"><thead><tr><th></th>' + pls.map((p) => '<th>' + esc(p.name) + '</th>').join('') + '</tr></thead><tbody>';
    const st = D.Engine.build(rec.type, rec.cfg, rec.turns);
    const row = (label, fn) => { h += '<tr><th>' + label + '</th>' + pls.map((p, i) => '<td>' + fn(i) + '</td>').join('') + '</tr>'; };
    if (rec.type === 'x01') {
      row('3-dart povprečje', (i) => D.avg3(st.s[i].pts, st.s[i].darts).toFixed(2));
      row('First 9', (i) => D.avg3(st.s[i].f9p, st.s[i].f9d).toFixed(2));
      row('Checkout', (i) => st.s[i].coAtt ? st.s[i].coHit + '/' + st.s[i].coAtt + ' (' + (st.s[i].coHit / st.s[i].coAtt * 100).toFixed(1) + ' %)' : '–');
      row('Legi', (i) => st.s[i].legsWon + (st.setsTo ? ', seti ' + st.sets[i] : ''));
      row('Puščic', (i) => st.s[i].darts);
      row('60+ / 100+ / 140+', (i) => st.s[i].c60 + ' / ' + st.s[i].c100 + ' / ' + st.s[i].c140);
      row('180', (i) => st.s[i].c180);
      row('Najvišji krog', (i) => st.s[i].high);
      row('Najvišji zaključek', (i) => st.s[i].highCo || '–');
      row('Najboljši leg', (i) => st.s[i].legDarts.length ? Math.min.apply(null, st.s[i].legDarts) + ' puščic' : '–');
    } else {
      row(esc(g.metric.label), (i) => { const v = g.metricOf(st, i); return D.Stats.fmtMetric(v, g.metric); });
      row('Puščic', (i) => st.s[i].darts);
      if (rec.type === 'bob27') row('Zadeti dvojni', (i) => st.s[i].hit);
      if (rec.type === 'catch40' || rec.type === 'c121' || rec.type === 'randco') row('Uspešnih', (i) => st.results.filter((r) => r.ok).length + ' / ' + st.results.length);
    }
    h += '</tbody></table></div>';
    if (rec.type === 'x01') {
      // potek povprečja po krogih (prvi igralec) – graf
      const series = pls.map((p, i) => {
        const vals = [];
        rec.turns.forEach((t, k) => { if (t.p !== i) return; const pre = D.Engine.build(rec.type, rec.cfg, rec.turns.slice(0, k + 1)); vals.push(pre.last[i] ? pre.last[i].v : 0); });
        return { name: p.name, vals: vals, cls: 's' + i, dots: true };
      });
      if (rec.turns.length < 400) h += '<div class="card"><h3>Rezultat po krogih</h3>' + D.lineChart({ series: series, h: 220, min: 0 }) + '</div>';
    }
    if (rec.type === 'catch40' || rec.type === 'c121' || rec.type === 'randco') {
      h += '<div class="card"><h3>Poskusi</h3><div class="pills">' + st.results.map((r) => '<span class="pill ' + (r.ok ? 'ok' : 'no') + '">' + r.t + (r.ok ? ' v ' + r.d : '') + '</span>').join('') + '</div></div>';
    }
    return h;
  };

  /* ================= KVIZ ================= */
  let Q = null;
  function genQuestion(mode, r) {
    if (mode === 'math') {
      const kind = r() < 0.5 ? 'sub' : 'sum';
      if (kind === 'sub') {
        const rem = D.randInt(r, 100, 501), sc = D.randInt(r, 20, Math.min(180, rem - 2));
        if (!D.validTotal(sc)) return genQuestion(mode, r);
        return { q: 'Ostane ti ' + rem + '. Vržeš ' + sc + '. Koliko ostane?', a: rem - sc };
      }
      const ds = [];
      for (let i = 0; i < 3; i++) { const s = D.randInt(r, 1, 20), m = [1, 1, 2, 3, 3][D.randInt(r, 0, 4)]; ds.push({ s: s, m: m }); }
      return { q: 'Koliko je ' + ds.map(D.label).join(' + ') + '?', a: ds.reduce((a, d) => a + D.val(d), 0) };
    }
    let sc;
    do { sc = D.randInt(r, 41, 170); } while (!D.canFinish(sc, 'double'));
    const correct = D.routeText(D.checkout(sc, 3, 'double'));
    const opts = [correct];
    let guard = 0;
    while (opts.length < 4 && guard++ < 200) {
      const off = D.randInt(r, -12, 12);
      if (!off) continue;
      const rt = D.checkout(sc + off, 3, 'double');
      if (!rt) continue;
      const tx = D.routeText(rt);
      if (opts.indexOf(tx) < 0) opts.push(tx);
    }
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = opts[i]; opts[i] = opts[j]; opts[j] = t; }
    return { q: 'Kako zaključiš ' + sc + '?', opts: opts, a: correct, sc: sc };
  }
  App.screens.quiz = {
    render() {
      if (!Q) {
        return D.topbar('Kviz') + '<main class="pad"><p class="muted">20 vprašanj. Rezultat se shrani v statistiko kot trening.</p><div class="glist">' +
          '<button class="gcard" data-a="start" data-m="checkout"><b>Zaključki (checkout)</b><small>Izberi pravo pot zaključka za dani ostanek (41–170, double out).</small></button>' +
          '<button class="gcard" data-a="start" data-m="math"><b>Računanje</b><small>Hitro odštevanje ostanka in seštevanje treh puščic.</small></button></div></main>';
      }
      if (Q.i >= Q.n) {
        const pct = Math.round(Q.ok / Q.n * 100);
        return D.topbar('Kviz') + '<main class="pad"><div class="card center"><h2>' + Q.ok + ' / ' + Q.n + ' (' + pct + ' %)</h2><p>Čas: ' + Math.round((Q.end - Q.t0) / 1000) + ' s</p>' +
          '<div class="row center wrap"><button class="btn primary big" data-a="restart">Znova</button><button class="btn big" data-a="go" data-s="home">Domov</button></div></div>' +
          (Q.wrong.length ? '<div class="card"><h3>Napake</h3>' + Q.wrong.map((w) => '<div>' + esc(w.q) + ' <b>' + esc(w.a) + '</b> <span class="muted">(tvoj odgovor: ' + esc(w.y) + ')</span></div>').join('') + '</div>' : '') + '</main>';
      }
      const q = Q.q;
      let html = D.topbar('Kviz, ' + (Q.i + 1) + ' / ' + Q.n) + '<main class="pad quiz"><div class="qq">' + esc(q.q) + '</div>';
      if (Q.fb) html += '<div class="fb ' + (Q.fb.ok ? 'ok' : 'no') + '">' + (Q.fb.ok ? 'Pravilno' : 'Napačno. Pravilno je ' + esc(q.a)) + '</div>';
      if (q.opts) html += '<div class="qopts">' + q.opts.map((o) => '<button class="btn big" data-a="ans" data-v="' + esc(o) + '"' + (Q.fb ? ' disabled' : '') + '>' + esc(o) + '</button>').join('') + '</div>';
      else {
        html += '<div class="tpad"><div class="tdisp">' + (Q.typed || '&nbsp;') + '</div><div class="keys">' +
          [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => '<button class="key" data-a="qk" data-k="' + k + '">' + k + '</button>').join('') +
          '<button class="key" data-a="qk" data-k="del" aria-label="Briši">' + D.ic('del') + '</button><button class="key" data-a="qk" data-k="0">0</button><button class="key ok" data-a="qok">Potrdi</button></div></div>';
      }
      return html + '</main>';
    },
    on: {
      start(el) {
        if (!App.humans().length) { App.toast('Najprej dodaj igralca (Domov).'); return; }
        Q = { mode: el.dataset.m, n: 20, i: 0, ok: 0, r: D.rng(Date.now()), t0: Date.now(), wrong: [], typed: '' };
        Q.q = genQuestion(Q.mode, Q.r);
        App.render();
      },
      restart() { const m = Q.mode; Q = null; App.screens.quiz.on.start({ dataset: { m: m } }); },
      ans(el) { answer(el.dataset.v); },
      qk(el) { const k = el.dataset.k; Q.typed = k === 'del' ? Q.typed.slice(0, -1) : (Q.typed + k).slice(0, 4); App.render(); },
      qok() { if (Q.typed !== '') answer(Q.typed); }
    }
  };
  App.screens.quiz.after = () => { App.leave = () => { if (Q && (Q.i >= Q.n || Q.i === 0)) Q = null; }; };
  async function answer(v) {
    if (Q.fb) return;
    const ok = String(v) === String(Q.q.a);
    if (ok) Q.ok++; else Q.wrong.push({ q: Q.q.q, a: Q.q.a, y: v });
    Q.fb = { ok: ok };
    App.buzz(ok ? 15 : 80);
    App.render();
    setTimeout(async () => {
      Q.fb = null; Q.typed = ''; Q.i++;
      if (Q.i >= Q.n) {
        Q.end = Date.now();
        const pid = App.data.settings.lastPid && App.player(App.data.settings.lastPid) ? App.data.settings.lastPid : App.humans()[0].id;
        const rec = { id: D.uid(), type: 'quiz', key: 'quiz:' + Q.mode, cfg: { mode: Q.mode, players: [{ id: pid, name: App.pname(pid) }], opts: {} }, turns: [], status: 'done',
          start: Q.t0, end: Q.end, pids: [pid], hasBot: false, summary: {}, metric: {}, winner: null, note: '' };
        rec.summary[pid] = { correct: Q.ok, total: Q.n, ms: Q.end - Q.t0, darts: 0 };
        rec.metric[pid] = Q.ok / Q.n * 100;
        await App.saveGame(rec);
      } else Q.q = genQuestion(Q.mode, Q.r);
      App.render();
    }, ok ? 500 : 1600);
  }
})(typeof window !== 'undefined' ? window : globalThis);
