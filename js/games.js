/* Pikado – pravila iger. Vsaka igra se vedno zgradi znova iz seznama krogov (turns),
   zato sta razveljavitev in ponovni izračun statistike vedno pravilna. */
(function (G) {
  'use strict';
  const D = G.D;
  const GAMES = D.GAMES = {};
  const LIST = D.GAME_LIST = [];
  function def(g) { GAMES[g.id] = g; LIST.push(g); }

  /* ---------- skupni pripomočki ---------- */
  function base(cfg) {
    const n = cfg.players.length;
    return {
      cfg: cfg, n: n, cur: 0, round: 1, over: false, winner: null, turnClosed: false, msg: '',
      out: new Array(n).fill(false), last: new Array(n).fill(null),
      s: cfg.players.map(() => ({ darts: 0, pts: 0, hits: {} }))
    };
  }
  function rec(st, p, d) { const k = D.key(d); const h = st.s[p].hits; h[k] = (h[k] || 0) + 1; st.s[p].darts++; }
  function advance(st) {
    // naslednji igralec, ki je še v igri; ob prehodu čez začetek nov krog
    for (let i = 0; i < st.n; i++) {
      st.cur = (st.cur + 1) % st.n;
      if (st.cur === 0) st.round++;
      if (!st.out[st.cur]) return;
    }
  }
  function hitsOn(darts, test) { return darts.filter(test).length; }
  function bestIdx(arr, better) {
    let bi = 0;
    for (let i = 1; i < arr.length; i++) if (better === 'low' ? arr[i] < arr[bi] : arr[i] > arr[bi]) bi = i;
    const ties = arr.filter((v) => v === arr[bi]).length;
    return ties > 1 ? null : bi;
  }
  function sel(k, label, vals, d) { return { k: k, label: label, vals: vals, def: d }; }
  const T = (s, m) => ({ s: s, m: m });

  /* Kam meri bot pri odštevanju */
  D.x01Aim = function (rem, left, outMode, fav) {
    const r = D.checkout(rem, left, outMode, fav);
    if (r) return r[0];
    if (outMode === 'straight') return rem >= 60 ? T(20, 3) : T(Math.min(20, rem), 1);
    if (rem > 62) {
      const after = rem - 60;
      if (after < 2 || D.BOGEY.indexOf(after) >= 0) return T(19, 3);
      return T(20, 3);
    }
    const pref = [40, 32, 16, 36, 24, 20, 8, 12, 18, 10, 28, 4, 30, 26, 22, 14, 6, 34, 38, 2];
    for (let i = 0; i < pref.length; i++) {
      const s = rem - pref[i];
      if (s >= 1 && s <= 20) return T(s, 1);
    }
    return T(Math.min(20, Math.max(1, rem - 2)), 1);
  };

  /* =========================== X01 =========================== */
  function x01Stats() {
    return { darts: 0, pts: 0, f9d: 0, f9p: 0, c60: 0, c100: 0, c140: 0, c180: 0, high: 0, coAtt: 0, coHit: 0,
      highCo: 0, busts: 0, legsWon: 0, legsPlayed: 0, legDarts: [], dbl: {}, hits: {}, visits: 0, cos: [] };
  }
  def({
    id: 'x01', name: 'X01', cat: 'match', min: 1, max: 8, input: 'both', bot: true,
    desc: 'Odštevanje od začetnega števila do natanko 0. Pri dvojnem izhodu mora zadnja puščica zadeti dvojni ali Bull. Preseg (bust) – krog se ne šteje.',
    opts: [
      sel('start', 'Začetek', [[101, '101'], [201, '201'], [301, '301'], [501, '501'], [701, '701'], [1001, '1001']], 501),
      sel('out', 'Izhod', [['double', 'Double out'], ['straight', 'Straight out'], ['master', 'Master out']], 'double'),
      sel('in', 'Vhod', [['straight', 'Straight in'], ['double', 'Double in'], ['master', 'Master in']], 'straight'),
      sel('legs', 'Legi (first to)', [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']], 1),
      sel('sets', 'Seti (first to)', [[0, 'Brez setov'], [2, '2'], [3, '3'], [4, '4'], [5, '5']], 0)
    ],
    init(cfg) {
      const st = base(cfg);
      const o = cfg.opts;
      st.start = +o.start; st.outMode = o.out; st.inMode = o.in;
      st.legsTo = +o.legs; st.setsTo = +o.sets;
      st.rem = new Array(st.n).fill(st.start);
      st.opened = new Array(st.n).fill(o.in === 'straight');
      st.legs = new Array(st.n).fill(0); st.sets = new Array(st.n).fill(0);
      st.legVisits = new Array(st.n).fill(0); st.legDarts = new Array(st.n).fill(0);
      st.legStarter = 0; st.legNo = 1; st.legLog = [];
      st.s = cfg.players.map(x01Stats);
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, S = st.s[p], out = st.outMode;
      const startRem = st.rem[p];
      let rem = startRem, scored = 0, bust = false, fin = false, used = 0, opened = st.opened[p];
      if (t.darts) {
        for (let i = 0; i < t.darts.length; i++) {
          const d = t.darts[i];
          used++;
          const k = D.key(d); S.hits[k] = (S.hits[k] || 0) + 1;
          if (!opened) {
            if ((st.inMode === 'double' && d.m === 2) || (st.inMode === 'master' && d.m >= 2)) opened = true;
            else continue;
          }
          let att = null;
          if (out !== 'straight' && D.oneDartOut(rem, out)) {
            att = rem === 50 ? 'Bull' : (rem <= 40 && rem % 2 === 0) ? 'D' + (rem / 2) : 'T' + (rem / 3);
            S.coAtt++;
            S.dbl[att] = S.dbl[att] || { a: 0, h: 0 }; S.dbl[att].a++;
          }
          const v = D.val(d), nr = rem - v;
          if (nr < 0 || (out !== 'straight' && nr === 1) || (nr === 0 && !D.validFinishDart(d, out))) { bust = true; break; }
          rem = nr; scored += v;
          if (rem === 0) { fin = true; if (att) { S.coHit++; S.dbl[att].h++; } break; }
        }
      } else {
        const total = t.total; used = t.n || 3;
        if (!opened && total > 0) opened = true;
        if (total > startRem || (out !== 'straight' && startRem - total === 1) ||
            (total === startRem && out !== 'straight' && !D.canFinish(startRem, out))) bust = true;
        else { scored = total; rem = startRem - total; fin = rem === 0; }
        const dd = Math.max(t.dd || 0, fin && out !== 'straight' ? 1 : 0);
        S.coAtt += dd; if (fin && out !== 'straight') S.coHit++;
      }
      if (bust) { scored = 0; rem = startRem; S.busts++; opened = st.opened[p]; }
      st.opened[p] = opened;
      if (partial && !bust && !fin) {
        // predogled med vnosom posameznih puščic
        st.rem[p] = rem;
        st.pendingScore = scored;
        return;
      }
      if (partial && (bust || fin)) st.turnClosed = true;
      st.rem[p] = rem;
      S.darts += used; S.pts += scored; S.visits++;
      st.legDarts[p] += used;
      if (st.legVisits[p] < 3) { S.f9d += used; S.f9p += scored; }
      st.legVisits[p]++;
      if (scored >= 180) S.c180++; else if (scored >= 140) S.c140++; else if (scored >= 100) S.c100++; else if (scored >= 60) S.c60++;
      if (scored > S.high) S.high = scored;
      st.last[p] = { v: scored, bust: bust, fin: fin };
      st.msg = bust ? 'Bust' : '';
      if (fin) {
        S.highCo = Math.max(S.highCo, startRem); S.cos.push(startRem);
        S.legsWon++; S.legDarts.push(st.legDarts[p]);
        st.s.forEach((x) => x.legsPlayed++);
        st.legs[p]++;
        st.legLog.push({ w: p, darts: st.legDarts[p] });
        let matchOver = false;
        if (st.setsTo > 0) {
          if (st.legs[p] >= st.legsTo) {
            st.sets[p]++;
            st.legs = st.legs.map(() => 0);
            if (st.sets[p] >= st.setsTo) matchOver = true;
          }
        } else if (st.legs[p] >= st.legsTo) matchOver = true;
        if (matchOver) { st.over = true; st.winner = p; st.msg = 'Game shot, tekma'; st.turnClosed = true; return; }
        st.msg = 'Game shot';
        st.legNo++;
        st.rem = st.rem.map(() => st.start);
        st.opened = st.opened.map(() => st.inMode === 'straight');
        st.legVisits = st.legVisits.map(() => 0); st.legDarts = st.legDarts.map(() => 0);
        st.legStarter = (st.legStarter + 1) % st.n;
        st.cur = st.legStarter;
        st.turnClosed = true;
        return;
      }
      if (!partial) advance(st);
    },
    view(st) {
      return {
        title: st.start + ', ' + (st.outMode === 'double' ? 'Double out' : st.outMode === 'master' ? 'Master out' : 'Straight out'),
        sub: (st.setsTo ? 'Seti do ' + st.setsTo + ', ' : '') + 'Legi do ' + st.legsTo + ', Leg ' + st.legNo,
        cards: st.cfg.players.map((pl, i) => {
          const S = st.s[i];
          const small = ['Povpr. ' + D.round(D.avg3(S.pts, S.darts), 2).toFixed(2), 'Puščic v legu: ' + st.legDarts[i]];
          small.push((st.setsTo ? 'Seti ' + st.sets[i] + ', ' : '') + 'Legi ' + st.legs[i]);
          const l = st.last[i];
          if (l) small.push('Zadnji: ' + (l.bust ? 'bust' : l.v));
          const co = (st.outMode !== 'straight' && st.rem[i] <= 170) ? D.checkout(st.rem[i], 3, st.outMode, pl.fav) : null;
          return { big: st.rem[i], small: small, hint: co ? D.routeText(co) : '' };
        })
      };
    },
    hint(st, thrown) {
      const pl = st.cfg.players[st.cur];
      const rem = st.rem[st.cur];
      if (st.outMode === 'straight' || rem > 170) return '';
      const r = D.checkout(rem, 3 - thrown, st.outMode, pl.fav);
      if (r) return 'Zaključek: ' + D.routeText(r);
      if (D.BOGEY.indexOf(rem) >= 0) return rem + ' ni mogoče zaključiti s 3 puščicami';
      return '';
    },
    botAim(st, idx) { return D.x01Aim(st.rem[st.cur], 3 - idx, st.outMode, st.cfg.players[st.cur].fav); },
    metric: { label: '3-dart povprečje', better: 'high', dec: 2 },
    metricOf(st, p) { const S = st.s[p]; return S.darts ? D.avg3(S.pts, S.darts) : null; },
    summary(st, p) { return st.s[p]; }
  });

  /* =========================== CRICKET =========================== */
  const CR = [20, 19, 18, 17, 16, 15, 25];
  def({
    id: 'cricket', name: 'Cricket', cat: 'match', min: 1, max: 6, input: 'darts', bot: true,
    desc: 'Zapri številke 15–20 in Bull (3 zadetki; dvojni = 2, trojni = 3). Ko je številka zaprta pri tebi in ne pri nasprotniku, dobiš točke. Zmaga, kdor prvi zapre vse in ima največ točk (Cut-Throat: najmanj).',
    opts: [
      sel('variant', 'Različica', [['standard', 'Standard'], ['cutthroat', 'Cut-Throat'], ['noscore', 'Brez točk']], 'standard'),
      sel('rounds', 'Omejitev krogov', [[0, 'Brez'], [15, '15'], [20, '20'], [25, '25']], 20)
    ],
    init(cfg) {
      const st = base(cfg);
      st.variant = cfg.opts.variant; st.maxRounds = +cfg.opts.rounds;
      st.marks = cfg.players.map(() => { const o = {}; CR.forEach((t) => { o[t] = 0; }); return o; });
      st.score = new Array(st.n).fill(0);
      st.s.forEach((x) => { x.marks = 0; });
      return st;
    },
    closedAll(st, p) { return CR.every((t) => st.marks[p][t] >= 3); },
    leader(st) {
      const better = st.variant === 'cutthroat' ? 'low' : 'high';
      return bestIdx(st.score, better);
    },
    checkWin(st, p) {
      if (!this.closedAll(st, p)) return false;
      if (st.variant === 'noscore' || st.n === 1) return true;
      const me = st.score[p];
      return st.score.every((v, i) => i === p || (st.variant === 'cutthroat' ? me <= v : me >= v));
    },
    apply(st, t, partial) {
      const p = t.p;
      for (let i = 0; i < t.darts.length; i++) {
        const d = t.darts[i];
        rec(st, p, d);
        if (d.m === 0 || CR.indexOf(d.s) < 0) continue;
        const tgt = d.s;
        const before = st.marks[p][tgt];
        const allClosed = st.marks.every((m) => m[tgt] >= 3);
        if (allClosed) continue;
        st.s[p].marks += d.m;
        const use = Math.min(d.m, Math.max(0, 3 - before));
        st.marks[p][tgt] += use;
        const extra = d.m - use;
        if (extra > 0 && st.variant !== 'noscore') {
          const pts = extra * (tgt === 25 ? 25 : tgt);
          if (st.variant === 'cutthroat') {
            st.marks.forEach((m, q) => { if (q !== p && m[tgt] < 3) st.score[q] += pts; });
          } else if (st.marks.some((m, q) => q !== p && m[tgt] < 3)) {
            st.score[p] += pts; st.s[p].pts += pts;
          }
        }
        if (this.checkWin(st, p)) { st.over = true; st.winner = p; st.turnClosed = true; st.msg = 'Konec igre'; return; }
      }
      if (partial) return;
      advance(st);
      if (st.maxRounds && st.cur === 0 && st.round > st.maxRounds) {
        st.over = true;
        st.winner = this.leader(st);
        st.msg = 'Konec krogov';
      }
    },
    view(st) {
      const lab = (t) => t === 25 ? 'B' : String(t);
      const sym = (m) => Math.min(3, Math.max(0, m));
      return {
        title: 'Cricket, ' + (st.variant === 'cutthroat' ? 'Cut-Throat' : st.variant === 'noscore' ? 'brez točk' : 'Standard'),
        sub: 'Krog ' + Math.min(st.round, st.maxRounds || 999) + (st.maxRounds ? ' / ' + st.maxRounds : ''),
        cards: st.cfg.players.map((pl, i) => ({
          big: st.variant === 'noscore' ? CR.filter((t) => st.marks[i][t] >= 3).length + '/7' : st.score[i],
          small: ['MPR ' + D.round(st.s[i].darts ? st.s[i].marks / st.s[i].darts * 3 : 0, 2).toFixed(2)]
        })),
        grid: {
          head: [''].concat(st.cfg.players.map((p) => p.name)),
          rows: CR.map((t) => {
            const closedAll = st.marks.every((m) => m[t] >= 3);
            return { cls: closedAll ? 'dead' : '', cells: [lab(t)].concat(st.marks.map((m) => sym(m[t]))) };
          })
        }
      };
    },
    hint(st) {
      const t = CR.find((x) => st.marks[st.cur][x] < 3);
      return t ? 'Cilj: ' + (t === 25 ? 'Bull' : 'T' + t) : 'Pridobi točke';
    },
    botAim(st) {
      const p = st.cur;
      let t = CR.find((x) => st.marks[p][x] < 3 && !st.marks.every((m) => m[x] >= 3));
      if (!t) t = CR.find((x) => st.marks.some((m, q) => q !== p && m[x] < 3)) || 20;
      return t === 25 ? T(25, 2) : T(t, 3);
    },
    metric: { label: 'MPR (zadetki na krog)', better: 'high', dec: 2 },
    metricOf(st, p) { const S = st.s[p]; return S.darts ? S.marks / S.darts * 3 : null; },
    summary(st, p) { return { darts: st.s[p].darts, marks: st.s[p].marks, score: st.score[p], hits: st.s[p].hits }; }
  });

  /* =========================== AROUND THE CLOCK =========================== */
  def({
    id: 'atc', name: 'Around the Clock', cat: 'training', min: 1, max: 8, input: 'darts', bot: true,
    desc: 'Zadeni po vrsti 1 do 20 (in Bull). Šteje, koliko puščic potrebuješ. Različice: poljuben del številke, samo dvojni ali samo trojni.',
    opts: [
      sel('mode', 'Zadetek', [['single', 'Katerikoli del'], ['double', 'Samo dvojni'], ['treble', 'Samo trojni']], 'single'),
      sel('bull', 'Na koncu Bull', [[1, 'z Bullom'], [0, 'brez Bulla']], 1),
      sel('skip', 'D/T preskoči številke', [[0, 'Ne'], [1, 'Da']], 0)
    ],
    init(cfg) {
      const st = base(cfg);
      st.mode = cfg.opts.mode; st.skip = +cfg.opts.skip;
      st.seq = []; for (let i = 1; i <= 20; i++) st.seq.push(i);
      if (+cfg.opts.bull) st.seq.push(25);
      st.pos = new Array(st.n).fill(0); st.done = new Array(st.n).fill(null);
      st.s.forEach((x) => { x.hit = 0; });
      return st;
    },
    isHit(st, d, tgt) {
      if (d.m === 0 || d.s !== tgt) return false;
      if (tgt === 25) return st.mode === 'single' ? true : d.m === 2;
      if (st.mode === 'double') return d.m === 2;
      if (st.mode === 'treble') return d.m === 3;
      return true;
    },
    apply(st, t, partial) {
      const p = t.p;
      for (let i = 0; i < t.darts.length; i++) {
        const d = t.darts[i];
        rec(st, p, d);
        const tgt = st.seq[st.pos[p]];
        if (this.isHit(st, d, tgt)) {
          st.s[p].hit++;
          st.pos[p] += (st.skip && st.mode === 'single' && tgt !== 25) ? d.m : 1;
          if (st.pos[p] >= st.seq.length) {
            st.pos[p] = st.seq.length;
            st.done[p] = st.s[p].darts;
            st.over = true; st.winner = p; st.turnClosed = true; st.msg = 'Končano v ' + st.s[p].darts + ' puščicah';
            return;
          }
        }
      }
      if (!partial) advance(st);
    },
    tgtLabel(st, p) {
      const t = st.seq[Math.min(st.pos[p], st.seq.length - 1)];
      if (t === 25) return st.mode === 'single' ? 'Bull' : 'D-Bull';
      return (st.mode === 'double' ? 'D' : st.mode === 'treble' ? 'T' : '') + t;
    },
    view(st) {
      return {
        title: 'Around the Clock, ' + (st.mode === 'double' ? 'dvojni' : st.mode === 'treble' ? 'trojni' : 'katerikoli'),
        sub: 'Krog ' + st.round,
        cards: st.cfg.players.map((pl, i) => ({
          big: this.tgtLabel(st, i),
          small: [st.pos[i] + ' / ' + st.seq.length, 'Puščic: ' + st.s[i].darts,
            'Uspešnost: ' + (st.s[i].darts ? Math.round(st.s[i].hit / st.s[i].darts * 100) : 0) + ' %']
        }))
      };
    },
    hint(st) { return 'Cilj: ' + this.tgtLabel(st, st.cur); },
    botAim(st) {
      const t = st.seq[st.pos[st.cur]];
      if (t === 25) return T(25, st.mode === 'single' ? 1 : 2);
      return T(t, st.mode === 'double' ? 2 : st.mode === 'treble' ? 3 : 1);
    },
    metric: { label: 'Puščic do konca', better: 'low', dec: 0 },
    metricOf(st, p) { return st.done[p]; },
    summary(st, p) { return { darts: st.s[p].darts, hit: st.s[p].hit, done: st.done[p], hits: st.s[p].hits }; }
  });

  /* =========================== SHANGHAI =========================== */
  def({
    id: 'shanghai', name: 'Shanghai', cat: 'match', min: 1, max: 8, input: 'darts', bot: true,
    desc: 'V krogu 1 meriš na 1, v krogu 2 na 2 … Točke = vrednost zadetkov na ciljni številki. Single + double + triple iste številke v enem krogu (Shanghai) = takojšnja zmaga.',
    opts: [sel('rounds', 'Krogi', [[7, '1–7'], [10, '1–10'], [20, '1–20']], 7)],
    init(cfg) {
      const st = base(cfg);
      st.rounds = +cfg.opts.rounds; st.score = new Array(st.n).fill(0);
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, tgt = st.round;
      const ms = {};
      for (let i = 0; i < t.darts.length; i++) {
        const d = t.darts[i];
        rec(st, p, d);
        if (d.s === tgt && d.m > 0) { st.score[p] += D.val(d); st.s[p].pts += D.val(d); ms[d.m] = true; }
      }
      if (ms[1] && ms[2] && ms[3]) {
        st.over = true; st.winner = p; st.turnClosed = true; st.msg = 'Shanghai'; st.s[p].shanghai = 1; return;
      }
      if (partial) return;
      advance(st);
      if (st.cur === 0 && st.round > st.rounds) {
        st.round = st.rounds; st.over = true; st.winner = bestIdx(st.score, 'high'); st.msg = 'Konec';
      }
    },
    view(st) {
      return {
        title: 'Shanghai', sub: 'Krog ' + st.round + ' / ' + st.rounds + ', cilj ' + st.round,
        cards: st.cfg.players.map((pl, i) => ({ big: st.score[i], small: ['Puščic: ' + st.s[i].darts] }))
      };
    },
    hint(st) { return 'Cilj: ' + st.round + ' (S, D, T = Shanghai)'; },
    botAim(st, idx) { return T(st.round, idx === 0 ? 3 : idx === 1 ? 2 : 1); },
    metric: { label: 'Točke', better: 'high', dec: 0 },
    metricOf(st, p) { return st.score[p]; },
    summary(st, p) { return { darts: st.s[p].darts, score: st.score[p], hits: st.s[p].hits }; }
  });

  /* =========================== KILLER =========================== */
  def({
    id: 'killer', name: 'Killer', cat: 'match', min: 2, max: 8, input: 'darts', bot: true,
    desc: 'Vsak igralec dobi svojo številko. Ko zadeneš dvojni svoje številke, postaneš KILLER. Killer z zadetkom dvojnega nasprotnikove številke vzame življenje. Zadnji preživeli zmaga.',
    opts: [
      sel('lives', 'Življenja', [[3, '3'], [5, '5']], 3),
      sel('self', 'Killer zadene svoj dvojni', [[0, 'Brez učinka'], [1, 'Izgubi življenje']], 0)
    ],
    prepare(cfg) {
      const r = D.rng(Date.now());
      const pool = []; for (let i = 1; i <= 20; i++) pool.push(i);
      cfg.numbers = cfg.players.map(() => pool.splice(Math.floor(r() * pool.length), 1)[0]);
    },
    init(cfg) {
      const st = base(cfg);
      st.num = cfg.numbers; st.lives = new Array(st.n).fill(+cfg.opts.lives);
      st.killer = new Array(st.n).fill(false); st.self = +cfg.opts.self;
      return st;
    },
    apply(st, t, partial) {
      const p = t.p;
      for (let i = 0; i < t.darts.length; i++) {
        const d = t.darts[i];
        rec(st, p, d);
        if (d.m !== 2) continue;
        const q = st.num.indexOf(d.s);
        if (q < 0 || st.out[q]) continue;
        if (q === p) {
          if (!st.killer[p]) { st.killer[p] = true; st.msg = st.cfg.players[p].name + ' je killer'; }
          else if (st.self) { st.lives[p]--; }
        } else if (st.killer[p]) {
          st.lives[q]--;
          st.s[p].pts++;
        }
        st.lives.forEach((l, i2) => { if (l <= 0) st.out[i2] = true; });
        const alive = st.out.map((o, i2) => o ? -1 : i2).filter((x) => x >= 0);
        if (alive.length <= 1) { st.over = true; st.winner = alive.length ? alive[0] : null; st.turnClosed = true; st.msg = 'Konec igre'; return; }
        if (st.out[p]) { st.turnClosed = partial; break; }
      }
      if (!partial) advance(st);
    },
    view(st) {
      return {
        title: 'Killer', sub: 'Krog ' + st.round,
        cards: st.cfg.players.map((pl, i) => ({
          big: 'D' + st.num[i],
          small: [st.out[i] ? 'Izpadel' : 'Življenja: ' + Math.max(0, st.lives[i]), st.killer[i] ? 'Killer' : 'Še ni killer'],
          dim: st.out[i]
        }))
      };
    },
    hint(st) { return st.killer[st.cur] ? 'Napadi dvojne nasprotnikov' : 'Zadeni D' + st.num[st.cur]; },
    botAim(st) {
      const p = st.cur;
      if (!st.killer[p]) return T(st.num[p], 2);
      let best = -1;
      st.lives.forEach((l, q) => { if (q !== p && !st.out[q] && (best < 0 || l < st.lives[best])) best = q; });
      return T(st.num[best < 0 ? p : best], 2);
    },
    metric: { label: 'Odvzeta življenja', better: 'high', dec: 0 },
    metricOf(st, p) { return st.s[p].pts; },
    summary(st, p) { return { darts: st.s[p].darts, kills: st.s[p].pts, hits: st.s[p].hits }; }
  });

  /* =========================== HALVE-IT =========================== */
  const HALVE = {
    classic: [15, 16, 'D', 17, 18, 'T', 19, 20, 'B'],
    bermuda: [12, 13, 14, 'D', 15, 16, 17, 'T', 18, 19, 20, 'B']
  };
  function halveHit(tg, d) {
    if (d.m === 0) return false;
    if (tg === 'D') return d.m === 2;
    if (tg === 'T') return d.m === 3;
    if (tg === 'B') return d.s === 25;
    return d.s === tg;
  }
  def({
    id: 'halveit', name: 'Halve-It', cat: 'match', min: 1, max: 8, input: 'darts', bot: true,
    desc: 'V vsakem krogu je določen cilj (številka, katerikoli dvojni, trojni ali Bull). Točke = vrednost zadetkov. Če cilja v krogu ne zadeneš, se tvoj rezultat prepolovi.',
    opts: [
      sel('seq', 'Zaporedje', [['classic', 'Klasično (9 krogov)'], ['bermuda', 'Bermuda (12 krogov)']], 'classic'),
      sel('startPts', 'Začetne točke', [[40, '40'], [0, '0']], 40)
    ],
    init(cfg) {
      const st = base(cfg);
      st.seq = HALVE[cfg.opts.seq]; st.score = new Array(st.n).fill(+cfg.opts.startPts);
      st.s.forEach((x) => { x.halved = 0; });
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, tg = st.seq[st.round - 1];
      let got = 0;
      t.darts.forEach((d) => { rec(st, p, d); if (halveHit(tg, d)) got += D.val(d); });
      if (partial) { st.preview = got; return; }
      if (got > 0) { st.score[p] += got; st.s[p].pts += got; st.last[p] = { v: got }; }
      else { st.score[p] = Math.ceil(st.score[p] / 2); st.s[p].halved++; st.last[p] = { v: 0, bust: true }; st.msg = 'Prepolovljeno'; }
      advance(st);
      if (st.cur === 0 && st.round > st.seq.length) { st.round = st.seq.length; st.over = true; st.winner = bestIdx(st.score, 'high'); }
    },
    tgtText(tg) { return tg === 'D' ? 'katerikoli dvojni' : tg === 'T' ? 'katerikoli trojni' : tg === 'B' ? 'Bull' : String(tg); },
    view(st) {
      return {
        title: 'Halve-It', sub: 'Krog ' + st.round + ' / ' + st.seq.length + ', cilj: ' + this.tgtText(st.seq[st.round - 1]),
        cards: st.cfg.players.map((pl, i) => ({ big: st.score[i], small: ['Prepolovljeno: ' + st.s[i].halved + '×'] }))
      };
    },
    hint(st) { return 'Cilj: ' + this.tgtText(st.seq[st.round - 1]); },
    botAim(st) {
      const tg = st.seq[st.round - 1];
      if (tg === 'D') return T(20, 2); if (tg === 'T') return T(20, 3); if (tg === 'B') return T(25, 2);
      return T(tg, 3);
    },
    metric: { label: 'Točke', better: 'high', dec: 0 },
    metricOf(st, p) { return st.score[p]; },
    summary(st, p) { return { darts: st.s[p].darts, score: st.score[p], halved: st.s[p].halved, hits: st.s[p].hits }; }
  });

  /* =========================== HIGH SCORE / SCORE TRENING =========================== */
  def({
    id: 'highscore', name: 'High Score / Scoring', cat: 'training', min: 1, max: 8, input: 'both', bot: true,
    desc: 'Čim več točk v določenem številu krogov. 33 krogov (99 puščic) je standardni scoring trening – meri 3-dart povprečje.',
    opts: [sel('rounds', 'Krogi', [[5, '5'], [7, '7'], [10, '10'], [20, '20'], [33, '33 (99 puščic)']], 10)],
    init(cfg) {
      const st = base(cfg);
      st.rounds = +cfg.opts.rounds; st.score = new Array(st.n).fill(0);
      st.s.forEach((x) => { x.c60 = 0; x.c100 = 0; x.c140 = 0; x.c180 = 0; x.high = 0; });
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, S = st.s[p];
      let v = 0;
      if (t.darts) t.darts.forEach((d) => { rec(st, p, d); v += D.val(d); });
      else { v = t.total; S.darts += 3; }
      if (partial) { st.preview = v; return; }
      st.score[p] += v; S.pts += v; st.last[p] = { v: v };
      if (v >= 180) S.c180++; else if (v >= 140) S.c140++; else if (v >= 100) S.c100++; else if (v >= 60) S.c60++;
      S.high = Math.max(S.high, v);
      advance(st);
      if (st.cur === 0 && st.round > st.rounds) { st.round = st.rounds; st.over = true; st.winner = bestIdx(st.score, 'high'); }
    },
    view(st) {
      return {
        title: 'High Score', sub: 'Krog ' + st.round + ' / ' + st.rounds,
        cards: st.cfg.players.map((pl, i) => ({
          big: st.score[i],
          small: ['Povpr. ' + D.avg3(st.s[i].pts, st.s[i].darts).toFixed(2), 'Zadnji: ' + (st.last[i] ? st.last[i].v : '–')]
        }))
      };
    },
    hint() { return 'Meri na T20'; },
    botAim() { return T(20, 3); },
    metric: { label: '3-dart povprečje', better: 'high', dec: 2 },
    metricOf(st, p) { const S = st.s[p]; return S.darts ? D.avg3(S.pts, S.darts) : null; },
    summary(st, p) { const S = st.s[p]; return { darts: S.darts, pts: S.pts, score: st.score[p], c60: S.c60, c100: S.c100, c140: S.c140, c180: S.c180, high: S.high, hits: S.hits }; }
  });

  /* =========================== BOB'S 27 =========================== */
  def({
    id: 'bob27', name: "Bob's 27", cat: 'training', min: 1, max: 6, input: 'darts', bot: true,
    desc: 'Začneš s 27 točkami. Po vrsti 3 puščice na D1, D2 … D20 (in Bull). Vsak zadetek prišteje vrednost dvojnega, če ne zadeneš nobenega, se vrednost dvojnega odšteje. Pri 0 ali manj je igre konec.',
    opts: [
      sel('bull', 'Na koncu Bull', [[1, 'z Bullom'], [0, 'brez Bulla']], 1),
      sel('cont', 'Pod 0', [[0, 'Konec igre'], [1, 'Igraj do konca']], 0)
    ],
    init(cfg) {
      const st = base(cfg);
      st.seq = []; for (let i = 1; i <= 20; i++) st.seq.push(i);
      if (+cfg.opts.bull) st.seq.push(25);
      st.cont = +cfg.opts.cont;
      st.score = new Array(st.n).fill(27); st.reached = new Array(st.n).fill(0);
      st.s.forEach((x) => { x.hit = 0; x.dbl = {}; });
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, tg = st.seq[st.round - 1], S = st.s[p];
      const dv = tg === 25 ? 50 : tg * 2;
      let h = 0;
      t.darts.forEach((d) => { rec(st, p, d); if (d.s === tg && d.m === 2) h++; });
      if (partial) { st.preview = h; return; }
      const key = tg === 25 ? 'Bull' : 'D' + tg;
      S.dbl[key] = { a: 3, h: h }; S.hit += h;
      st.score[p] += h ? h * dv : -dv;
      st.last[p] = { v: h ? '+' + h * dv : '−' + dv };
      st.reached[p] = st.round;
      if (st.score[p] <= 0 && !st.cont) { st.out[p] = true; st.msg = st.cfg.players[p].name + ' je izpadel'; }
      if (st.out.every((o) => o)) { st.over = true; st.winner = bestIdx(st.score, 'high'); return; }
      advance(st);
      if (st.round > st.seq.length) { st.round = st.seq.length; st.over = true; st.winner = bestIdx(st.score, 'high'); }
    },
    view(st) {
      const tg = st.seq[st.round - 1];
      return {
        title: "Bob's 27", sub: 'Cilj: ' + (tg === 25 ? 'Bull' : 'D' + tg) + ', ' + st.round + ' / ' + st.seq.length,
        cards: st.cfg.players.map((pl, i) => ({
          big: st.score[i],
          small: ['Zadetki: ' + st.s[i].hit + ' / ' + (st.reached[i] * 3), st.out[i] ? 'Izpadel' : (st.last[i] ? 'Zadnji: ' + st.last[i].v : '')],
          dim: st.out[i]
        }))
      };
    },
    hint(st) { const tg = st.seq[st.round - 1]; return 'Cilj: ' + (tg === 25 ? 'Bull' : 'D' + tg); },
    botAim(st) { const tg = st.seq[st.round - 1]; return T(tg, 2); },
    metric: { label: 'Točke', better: 'high', dec: 0 },
    metricOf(st, p) { return st.score[p]; },
    summary(st, p) { const S = st.s[p]; return { darts: S.darts, score: st.score[p], hit: S.hit, dbl: S.dbl, reached: st.reached[p], hits: S.hits }; }
  });

  /* =========================== VAJE ZAKLJUČKOV (Catch 40, 121, naključni) =========================== */
  function coDrill(o) {
    return {
      id: o.id, name: o.name, cat: 'training', min: 1, max: 1, input: 'darts', bot: true, desc: o.desc, opts: o.opts,
      prepare: o.prepare,
      init(cfg) {
        const st = base(cfg);
        st.per = o.per(cfg); st.count = o.count(cfg);
        st.idx = 0; st.target = o.first(cfg); st.rem = st.target; st.used = 0; st.results = []; st.score = 0; st.best = st.target;
        st.s[0].coAtt = 0; st.s[0].coHit = 0;
        return st;
      },
      endAttempt(st, ok) {
        st.results.push({ t: st.target, ok: ok, d: st.used });
        if (ok) { st.s[0].coHit++; st.best = Math.max(st.best, st.target); }
        st.score += o.points(ok, st.used);
        st.msg = ok ? 'Zaključeno ' + st.target + ' (' + st.used + ' puščic)' : 'Ni uspelo: ' + st.target;
        st.idx++;
        if (st.idx >= st.count) { st.over = true; st.winner = 0; return; }
        st.target = o.next(st.cfg, st, ok);
        st.rem = st.target; st.used = 0;
      },
      apply(st, t, partial) {
        const visitStart = st.rem;
        let ended = false;
        for (let i = 0; i < t.darts.length; i++) {
          const d = t.darts[i];
          rec(st, 0, d); st.used++;
          if (D.oneDartOut(st.rem, 'double')) st.s[0].coAtt++;
          const nr = st.rem - D.val(d);
          if (nr < 0 || nr === 1 || (nr === 0 && d.m !== 2)) {
            st.rem = visitStart; st.used = Math.ceil(st.used / 3) * 3; st.msg = 'Bust';
            if (partial) st.turnClosed = true;
            break;
          }
          st.rem = nr;
          if (nr === 0) { ended = true; this.endAttempt(st, true); if (partial) st.turnClosed = true; break; }
        }
        if (!ended && !partial && st.used >= st.per) this.endAttempt(st, false);
        if (!partial) st.round++;
      },
      view(st) {
        const ok = st.results.filter((r) => r.ok).length;
        return {
          title: o.name, sub: 'Poskus ' + Math.min(st.idx + 1, st.count) + ' / ' + st.count + ', puščic na poskus: ' + st.per,
          cards: [{
            big: st.rem,
            small: ['Cilj ' + st.target + ', puščica ' + Math.min(st.used + 1, st.per) + '/' + st.per,
              o.scoreLabel + ': ' + o.scoreOf(st), 'Uspešnih: ' + ok + ' / ' + st.results.length]
          }]
        };
      },
      hint(st, thrown) {
        const left = Math.min(3 - thrown, st.per - st.used);
        const r = D.checkout(st.rem, Math.max(1, left), 'double', st.cfg.players[0].fav) || D.checkout(st.rem, 3, 'double', st.cfg.players[0].fav);
        return r ? 'Zaključek: ' + D.routeText(r) : '';
      },
      botAim(st, idx) { return D.x01Aim(st.rem, 3 - idx, 'double', st.cfg.players[0].fav); },
      metric: o.metric,
      metricOf(st) { return o.metricOf(st); },
      summary(st) { return { darts: st.s[0].darts, score: st.score, best: st.best, results: st.results, coAtt: st.s[0].coAtt, coHit: st.s[0].coHit, hits: st.s[0].hits }; }
    };
  }
  def(coDrill({
    id: 'catch40', name: 'Catch 40',
    desc: 'Zaključki od 61 do 100, za vsakega imaš 6 puščic. Zaključek v 2 puščicah = 3 točke, v 3 = 2 točki, v 4–6 = 1 točka. Največ 120 točk.',
    opts: [],
    per: () => 6, count: () => 40, first: () => 61,
    next: (cfg, st) => 61 + st.idx,
    points: (ok, used) => !ok ? 0 : used <= 2 ? 3 : used === 3 ? 2 : 1,
    scoreLabel: 'Točke', scoreOf: (st) => st.score,
    metric: { label: 'Točke (max 120)', better: 'high', dec: 0 },
    metricOf: (st) => st.score
  }));
  def(coDrill({
    id: 'c121', name: '121 (9 puščic)',
    desc: 'Začneš na 121 in imaš 9 puščic (3 kroge) za zaključek. Uspeh: naslednji cilj je za 1 višji. Neuspeh: cilj ostane enak. Rezultat je najvišji zaključen cilj.',
    opts: [sel('rounds', 'Število poskusov', [[10, '10'], [20, '20']], 10), sel('startT', 'Začetni cilj', [[121, '121'], [81, '81 (6 puščic)'], [61, '61']], 121)],
    per: (cfg) => +cfg.opts.startT === 121 ? 9 : 6, count: (cfg) => +cfg.opts.rounds, first: (cfg) => +cfg.opts.startT,
    next: (cfg, st, ok) => ok ? st.target + 1 : st.target,
    points: (ok) => ok ? 1 : 0,
    scoreLabel: 'Najvišji zaključen', scoreOf: (st) => st.results.some((r) => r.ok) ? st.best : '–',
    metric: { label: 'Najvišji zaključen cilj', better: 'high', dec: 0 },
    metricOf: (st) => st.results.some((r) => r.ok) ? st.best : 0
  }));
  def(coDrill({
    id: 'randco', name: 'Naključni zaključki',
    desc: 'Naključni zaključki iz izbranega razpona. Meri se odstotek uspešnih poskusov.',
    opts: [
      sel('range', 'Razpon', [['2-40', '2–40 (dvojni)'], ['41-60', '41–60'], ['61-100', '61–100'], ['101-170', '101–170'], ['2-170', '2–170']], '61-100'),
      sel('per', 'Puščic na poskus', [[3, '3'], [6, '6'], [9, '9']], 6),
      sel('count', 'Poskusov', [[10, '10'], [20, '20'], [30, '30']], 10)
    ],
    prepare(cfg) {
      const r = D.rng(Date.now()), lr = cfg.opts.range.split('-').map(Number);
      const list = [];
      while (list.length < +cfg.opts.count) {
        const v = D.randInt(r, lr[0], lr[1]);
        if (D.canFinish(v, 'double') && D.minDarts(v, 'double') <= +cfg.opts.per) list.push(v);
      }
      cfg.targets = list;
    },
    per: (cfg) => +cfg.opts.per, count: (cfg) => +cfg.opts.count, first: (cfg) => cfg.targets[0],
    next: (cfg, st) => cfg.targets[st.idx],
    points: (ok) => ok ? 1 : 0,
    scoreLabel: 'Uspešnost', scoreOf: (st) => st.results.length ? Math.round(st.score / st.results.length * 100) + ' %' : '–',
    metric: { label: 'Uspešnost %', better: 'high', dec: 0 },
    metricOf: (st) => st.results.length ? st.score / st.results.length * 100 : null
  }));

  /* =========================== JDC CHALLENGE =========================== */
  function jdcSpec() {
    const s = [];
    for (let n = 10; n <= 15; n++) s.push({ t: 'sh', n: n });
    const dbls = []; for (let n = 1; n <= 20; n++) dbls.push(n); dbls.push(25);
    for (let i = 0; i < 21; i += 3) s.push({ t: 'db', list: dbls.slice(i, i + 3) });
    for (let n = 15; n <= 20; n++) s.push({ t: 'sh', n: n });
    return s;
  }
  def({
    id: 'jdc', name: 'JDC Challenge', cat: 'training', min: 1, max: 6, input: 'darts', bot: true,
    desc: '1. del: Shanghai 10–15 (3 puščice na številko, točke = vrednost, Shanghai = +100). 2. del: po ena puščica na D1–D20 in Bull (50 točk za zadetek). 3. del: Shanghai 15–20.',
    opts: [],
    init(cfg) {
      const st = base(cfg);
      st.spec = jdcSpec(); st.score = new Array(st.n).fill(0);
      st.s.forEach((x) => { x.dblHit = 0; x.sh = 0; });
      return st;
    },
    apply(st, t, partial) {
      const p = t.p, sp = st.spec[st.round - 1];
      const ms = {};
      t.darts.forEach((d, i) => {
        rec(st, p, d);
        if (sp.t === 'sh') { if (d.s === sp.n && d.m > 0) { st.score[p] += D.val(d); ms[d.m] = true; } }
        else if (d.s === sp.list[i] && d.m === 2) { st.score[p] += 50; st.s[p].dblHit++; }
      });
      if (sp.t === 'sh' && ms[1] && ms[2] && ms[3]) { st.score[p] += 100; st.s[p].sh++; }
      if (partial) return;
      advance(st);
      if (st.cur === 0 && st.round > st.spec.length) { st.round = st.spec.length; st.over = true; st.winner = bestIdx(st.score, 'high'); }
    },
    tgt(st) { const sp = st.spec[st.round - 1]; return sp.t === 'sh' ? 'Shanghai ' + sp.n : sp.list.map((x) => x === 25 ? 'Bull' : 'D' + x).join(', '); },
    view(st) {
      return {
        title: 'JDC Challenge', sub: 'Krog ' + st.round + ' / ' + st.spec.length + ', ' + this.tgt(st),
        cards: st.cfg.players.map((pl, i) => ({ big: st.score[i], small: ['Dvojni: ' + st.s[i].dblHit + ' / 21', 'Shanghaiev: ' + st.s[i].sh] }))
      };
    },
    hint(st) { return 'Cilj: ' + this.tgt(st); },
    botAim(st, idx) { const sp = st.spec[st.round - 1]; return sp.t === 'sh' ? T(sp.n, 3 - idx) : T(sp.list[idx], 2); },
    metric: { label: 'Točke', better: 'high', dec: 0 },
    metricOf(st, p) { return st.score[p]; },
    summary(st, p) { return { darts: st.s[p].darts, score: st.score[p], dblHit: st.s[p].dblHit, sh: st.s[p].sh, hits: st.s[p].hits }; }
  });

  /* =========================== 100 PUŠČIC V TARČO =========================== */
  const TGT = [['T20', 'T20'], ['T19', 'T19'], ['T18', 'T18'], ['S20', 'Single 20'], ['D20', 'D20'], ['D16', 'D16'], ['D8', 'D8'], ['DB', 'Bull (50)'], ['B', 'Bull 25 ali 50']];
  def({
    id: 'target', name: 'Trening na tarčo', cat: 'training', min: 1, max: 4, input: 'darts', bot: true,
    desc: 'Izbereš tarčo (npr. T20, D16, Bull) in vržeš določeno število puščic. Meri se odstotek zadetkov.',
    opts: [
      sel('tgt', 'Tarča', TGT, 'T20'),
      sel('darts', 'Število puščic', [[30, '30'], [60, '60'], [99, '99'], [150, '150']], 99)
    ],
    init(cfg) {
      const st = base(cfg);
      st.tgt = cfg.opts.tgt; st.total = +cfg.opts.darts;
      st.s.forEach((x) => { x.hit = 0; });
      return st;
    },
    isHit(st, d) {
      if (st.tgt === 'B') return d.s === 25 && d.m > 0;
      if (st.tgt[0] === 'S') return d.m === 1 && d.s === +st.tgt.slice(1);
      return D.key(d) === st.tgt;
    },
    apply(st, t, partial) {
      const p = t.p;
      for (let i = 0; i < t.darts.length; i++) {
        if (st.s[p].darts >= st.total) break;
        const d = t.darts[i]; rec(st, p, d);
        if (this.isHit(st, d)) st.s[p].hit++;
        st.s[p].pts += D.val(d);
        if (partial && st.s[p].darts >= st.total) st.turnClosed = true;
      }
      if (partial) return;
      advance(st);
      if (st.cur === 0 && st.s.every((x) => x.darts >= st.total)) {
        st.over = true;
        st.winner = bestIdx(st.s.map((x) => x.hit), 'high');
      }
    },
    view(st) {
      const lab = TGT.find((x) => x[0] === st.tgt)[1];
      return {
        title: 'Trening: ' + lab, sub: 'Puščic: ' + st.total,
        cards: st.cfg.players.map((pl, i) => {
          const S = st.s[i];
          return { big: (S.darts ? Math.round(S.hit / S.darts * 100) : 0) + ' %', small: ['Zadetki ' + S.hit + ' / ' + S.darts, 'Preostane ' + (st.total - S.darts) + ' puščic'] };
        })
      };
    },
    hint(st) { return 'Meri na ' + TGT.find((x) => x[0] === st.tgt)[1]; },
    botAim(st) { return st.tgt === 'B' ? T(25, 2) : st.tgt[0] === 'S' ? T(+st.tgt.slice(1), 1) : D.fromKey(st.tgt); },
    metric: { label: 'Zadetki %', better: 'high', dec: 1 },
    metricOf(st, p) { const S = st.s[p]; return S.darts ? S.hit / S.darts * 100 : null; },
    summary(st, p) { const S = st.s[p]; return { darts: S.darts, hit: S.hit, tgt: st.tgt, pts: S.pts, hits: S.hits }; },
    subKey(cfg) { return cfg.opts.tgt; }
  });

  /* ---------- Mehanizem ---------- */
  D.Engine = {
    build(type, cfg, turns, pending) {
      const g = GAMES[type];
      const st = g.init(cfg);
      for (let i = 0; i < turns.length; i++) {
        if (st.over) break;
        st.turnClosed = false;
        g.apply(st, turns[i], false);
      }
      st.turnClosed = false;
      if (pending && pending.length && !st.over) g.apply(st, { p: st.cur, darts: pending }, true);
      return st;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
