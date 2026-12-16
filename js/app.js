/* Pikado – aplikacija: osnova, domači zaslon, nova igra, rutine, cilji, nastavitve */
(function (G) {
  'use strict';
  const D = G.D;
  const esc = D.esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const VERSION = '1.1.0';

  const DEFAULT_SETTINGS = {
    askDoubles: true, voice: false, voiceLang: 'en-GB', inputMode: 'total', lastExport: 0, lastPid: null,
    vibrate: true, botSpeed: 700, wake: true
  };

  const App = D.App = {
    version: VERSION,
    data: { players: [], games: [], goals: [], routines: [], settings: Object.assign({}, DEFAULT_SETTINGS) },
    screens: {},
    cur: null,
    params: null,

    async start() {
      App.root = document.getElementById('app');
      document.addEventListener('click', App.onClick);
      document.addEventListener('change', App.onChange);
      window.addEventListener('popstate', (e) => {
        if (App.modalOpen) { App.closeModal(); history.pushState(App.state(), ''); return; }
        const s = e.state;
        if (s && s.screen) App.show(s.screen, s.params, true);
        else App.show('home', {}, true);
      });
      try {
        const [players, games, goals, routines, settings] = await Promise.all([
          D.DB.all('players'), D.DB.all('games'), D.DB.all('goals'), D.DB.all('routines'), D.DB.kvGet('settings')
        ]);
        App.data.players = players.sort((a, b) => a.created - b.created);
        App.data.games = games;
        App.data.goals = goals;
        App.data.routines = routines;
        App.data.settings = Object.assign({}, DEFAULT_SETTINGS, settings || {});
      } catch (e) {
        App.root.innerHTML = '<div class="pad"><h2>Napaka pri odpiranju baze</h2><p>' + esc(e.message) + '</p></div>';
        return;
      }
      if (!App.data.routines.length) await App.seedRoutines();
      App.persisted = await D.DB.persist();
      history.replaceState({ screen: 'home', params: {} }, '');
      App.show('home', {}, true);
      App.registerSW();
    },

    state() { return { screen: App.cur, params: App.params }; },
    show(name, params, noPush) {
      if (App.leave) { try { App.leave(); } catch (e) { /* */ } App.leave = null; }
      App.cur = name; App.params = params || {};
      if (!noPush) history.pushState({ screen: name, params: App.params }, '');
      App.render();
      window.scrollTo(0, 0);
    },
    back() { history.back(); },
    render() {
      const sc = App.screens[App.cur];
      App.root.innerHTML = sc.render(App.params);
      App.root.className = 'scr-' + App.cur;
      if (sc.after) sc.after(App.params);
    },
    onClick(e) {
      const el = e.target.closest('[data-a]');
      if (!el) return;
      const a = el.getAttribute('data-a');
      if (a === 'go') { App.show(el.dataset.s, el.dataset.p ? JSON.parse(el.dataset.p) : {}); return; }
      if (a === 'back') { App.back(); return; }
      const sc = App.modalOpen && App.modalActs && App.modalActs[a] ? App.modalActs : App.screens[App.cur].on;
      if (sc && sc[a]) { e.preventDefault(); sc[a](el, e); }
    },
    onChange(e) {
      const el = e.target.closest('[data-c]');
      if (!el) return;
      const sc = App.screens[App.cur].on;
      const a = el.getAttribute('data-c');
      if (sc && sc[a]) sc[a](el, e);
    },

    /* ---- podatki ---- */
    async saveGame(g) { const i = App.data.games.findIndex((x) => x.id === g.id); if (i < 0) App.data.games.push(g); else App.data.games[i] = g; await D.DB.put('games', g); },
    async delGame(id) { App.data.games = App.data.games.filter((x) => x.id !== id); await D.DB.del('games', id); },
    async savePlayer(p) { const i = App.data.players.findIndex((x) => x.id === p.id); if (i < 0) App.data.players.push(p); else App.data.players[i] = p; await D.DB.put('players', p); },
    async saveSettings() { await D.DB.kvSet('settings', App.data.settings); },
    player(id) { return App.data.players.find((p) => p.id === id); },
    pname(id) { const p = App.player(id); return p ? p.name : (String(id).indexOf('bot') === 0 ? 'DartBot ' + id.split('-')[1] : '?'); },
    humans() { return App.data.players.filter((p) => !p.deleted); },
    doneGames() { return App.data.games.filter((g) => g.status !== 'active'); },

    /* ---- obvestila in pogovorna okna ---- */
    toast(msg, ms) {
      let t = document.getElementById('toast');
      if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
      t.innerHTML = msg; t.className = 'show';
      clearTimeout(App._tt); App._tt = setTimeout(() => { t.className = ''; }, ms || 2200);
    },
    modal(html, acts) {
      App.closeModal();
      const m = document.createElement('div');
      m.id = 'modal';
      m.innerHTML = '<div class="mbox">' + html + '</div>';
      m.addEventListener('click', (e) => { if (e.target === m && !(acts && acts.__sticky)) App.closeModal(); });
      document.body.appendChild(m);
      App.modalOpen = true; App.modalActs = acts || {};
      return m;
    },
    closeModal() { const m = document.getElementById('modal'); if (m) m.remove(); App.modalOpen = false; App.modalActs = null; },
    choose(title, opts, sub) {
      return new Promise((res) => {
        const acts = { __sticky: true, pick: (el) => { App.closeModal(); res(JSON.parse(el.dataset.v)); } };
        App.modal('<h3>' + esc(title) + '</h3>' + (sub ? '<p class="muted">' + esc(sub) + '</p>' : '') + '<div class="chooser">' +
          opts.map((o) => '<button class="btn big ' + (o.cls || '') + '" data-a="pick" data-v=\'' + esc(JSON.stringify(o.v)) + '\'>' + esc(o.label) + '</button>').join('') + '</div>', acts);
      });
    },
    confirm(title, text, okLabel, danger) {
      return App.choose(title, [{ label: 'Prekliči', v: false }, { label: okLabel || 'Potrdi', v: true, cls: danger ? 'danger' : 'primary' }], text);
    },
    prompt(title, value, type) {
      return new Promise((res) => {
        const acts = {
          ok: () => { const v = document.getElementById('pv').value; App.closeModal(); res(v); },
          cancel: () => { App.closeModal(); res(null); }
        };
        App.modal('<h3>' + esc(title) + '</h3><input id="pv" class="inp" type="' + (type || 'text') + '" value="' + esc(value || '') + '">' +
          '<div class="row end"><button class="btn" data-a="cancel">Prekliči</button><button class="btn primary" data-a="ok">V redu</button></div>', acts);
        setTimeout(() => { const i = document.getElementById('pv'); if (i) { i.focus(); i.select(); } }, 50);
      });
    },
    speak(txt) {
      if (!App.data.settings.voice || !('speechSynthesis' in window)) return;
      try {
        const u = new SpeechSynthesisUtterance(String(txt));
        u.lang = App.data.settings.voiceLang; u.rate = 1.05;
        speechSynthesis.cancel(); speechSynthesis.speak(u);
      } catch (e) { /* */ }
    },
    buzz(ms) { if (App.data.settings.vibrate && navigator.vibrate) try { navigator.vibrate(ms || 15); } catch (e) { /* */ } },

    /* ---- posodobitve (service worker) ---- */
    registerSW() {
      if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
      navigator.serviceWorker.register('sw.js').then((reg) => {
        App.swReg = reg;
        const offer = (w) => {
          App.waitingSW = w;
          App.toast('Nova verzija je na voljo. <button class="btn small primary" onclick="D.App.applyUpdate()">Posodobi</button>', 15000);
        };
        if (reg.waiting) offer(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) offer(nw); });
        });
      }).catch(() => { /* */ });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    },
    applyUpdate() { if (App.waitingSW) App.waitingSW.postMessage('skipWaiting'); },

    async seedRoutines() {
      const rs = [
        { id: D.uid(), name: 'Hitro ogrevanje', items: [
          { type: 'atc', opts: { mode: 'single', bull: 1, skip: 0 } },
          { type: 'highscore', opts: { rounds: 10 } },
          { type: 'bob27', opts: { bull: 1, cont: 0 } }] },
        { id: D.uid(), name: 'Dvojni in zaključki', items: [
          { type: 'target', opts: { tgt: 'D16', darts: 30 } },
          { type: 'catch40', opts: {} },
          { type: 'randco', opts: { range: '2-40', per: 3, count: 10 } }] },
        { id: D.uid(), name: 'Celoten trening (pribl. 45 min)', items: [
          { type: 'atc', opts: { mode: 'double', bull: 1, skip: 0 } },
          { type: 'highscore', opts: { rounds: 33 } },
          { type: 'jdc', opts: {} },
          { type: 'c121', opts: { rounds: 10, startT: 121 } },
          { type: 'x01', opts: { start: 501, out: 'double', in: 'straight', legs: 3, sets: 0 }, bot: 5 }] }
      ];
      for (const r of rs) { App.data.routines.push(r); await D.DB.put('routines', r); }
    }
  };

  /* ---------- skupni deli ---------- */
  D.topbar = (title, opts) => {
    opts = opts || {};
    return '<header class="top">' + (opts.noBack ? '<span class="logo">' + D.ic('target') + '</span>' : '<button class="btn icon ghost" data-a="back" aria-label="Nazaj">' + D.ic('back') + '</button>') +
      '<h1>' + esc(title) + '</h1><div class="tr">' + (opts.right || '') + '</div></header>';
  };
  D.selectHTML = (name, vals, cur, attrs) => '<select class="inp" name="' + name + '" ' + (attrs || '') + '>' +
    vals.map((v) => '<option value="' + esc(v[0]) + '"' + (String(v[0]) === String(cur) ? ' selected' : '') + '>' + esc(v[1]) + '</option>').join('') + '</select>';
  D.periodChips = (cur, act) => '<div class="chips">' + [['7', '7 dni'], ['30', '30 dni'], ['90', '90 dni'], ['365', 'Leto'], ['all', 'Vse']]
    .map((p) => '<button class="chip' + (p[0] === cur ? ' on' : '') + '" data-a="' + act + '" data-v="' + p[0] + '">' + p[1] + '</button>').join('') + '</div>';
  D.playerSelect = (cur, act) => '<select class="inp" data-c="' + act + '">' +
    App.humans().map((p) => '<option value="' + p.id + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select>';
  D.trend = (cur, prev, better, dec) => {
    if (cur === null || prev === null || cur === undefined || prev === undefined || !isFinite(cur) || !isFinite(prev)) return '';
    const diff = cur - prev;
    if (Math.abs(diff) < 1e-9) return '<span class="tr0">±0</span>';
    const good = better === 'low' ? diff < 0 : diff > 0;
    return '<span class="' + (good ? 'up' : 'down') + '">' + (diff > 0 ? '+' : '−') + Math.abs(diff).toFixed(dec === undefined ? 1 : dec) + '</span>';
  };

  /* ================= DOMOV ================= */
  App.screens.home = {
    render() {
      const s = App.data.settings;
      const active = App.data.games.filter((g) => g.status === 'active').sort((a, b) => b.start - a.start);
      const hum = App.humans();
      let html = D.topbar('Pikado', { noBack: true, right: '<button class="btn icon ghost" data-a="go" data-s="settings" aria-label="Nastavitve">' + D.ic('settings') + '</button>' });
      html += '<main class="pad home">';
      if (!hum.length) {
        html += '<section class="intro"><h2>Kdo meče?</h2><p>Dodaj igralca, da začneš. Igre, treningi in statistika se shranjujejo samo na tej tablici.</p>' +
          '<button class="btn primary big" data-a="addFirst">Dodaj igralca</button></section></main>';
        return html;
      }
      const doneCnt = App.doneGames().length;
      if (doneCnt >= 3 && Date.now() - (s.lastExport || 0) > 14 * 86400000) {
        html += '<div class="notice"><span>Varnostne kopije nisi izvozil ' + (s.lastExport ? Math.floor((Date.now() - s.lastExport) / 86400000) + ' dni.' : 'še nikoli.') +
          ' Podatki so samo na tej tablici.</span><button class="btn small" data-a="backup">Izvozi kopijo</button></div>';
      }
      if (active.length) {
        html += '<div class="resume">' + active.slice(0, 3).map((g) =>
          '<div class="resume-row"><div><b>Nedokončano: ' + esc(D.gameLabel(g.type, g.cfg)) + '</b><span>' + D.fmtDate(g.start, true) + ', ' + g.cfg.players.map((p) => esc(p.name)).join(', ') + '</span></div>' +
          '<div class="row"><button class="btn small ghost" data-a="discard" data-id="' + g.id + '">Zavrzi</button><button class="btn small primary" data-a="go" data-s="play" data-p=\'{"id":"' + g.id + '"}\'>Nadaljuj</button></div></div>').join('') + '</div>';
      }
      const pid = s.lastPid && App.player(s.lastPid) ? s.lastPid : hum[0].id;
      const games = App.doneGames();
      const now = Date.now(), DAY = 86400000;
      const cur = D.Stats.x01Agg(D.Stats.filter(games, { pid: pid, from: now - 30 * DAY }), pid);
      const prev = D.Stats.x01Agg(D.Stats.filter(games, { pid: pid, from: now - 60 * DAY, to: now - 30 * DAY }), pid);
      const tot = D.Stats.totals(D.Stats.filter(games, { pid: pid, from: now - 30 * DAY }), pid);
      const fig = (label, val, tr) => '<div class="fig"><b>' + val + '</b><span>' + esc(label) + (tr ? ' ' + tr : '') + '</span></div>';
      html += '<div class="home-grid"><section class="form-card">' +
        '<p class="who">' + esc(App.pname(pid)) + '<span>zadnjih 30 dni</span></p>' +
        '<div class="figs">' +
        fig('povprečje X01', cur.darts ? cur.avg.toFixed(2) : '–', cur.darts && prev.darts ? D.trend(cur.avg, prev.avg, 'high', 2) : '') +
        fig('checkout', cur.coAtt ? cur.co.toFixed(1) + ' %' : '–', cur.coAtt && prev.coAtt ? D.trend(cur.co, prev.co, 'high', 1) : '') +
        fig('dni treninga', tot.days, '') +
        fig('puščic', tot.darts, '') + '</div>' +
        '<button class="btn primary big full" data-a="quick501">Začni 501</button>' +
        '<p class="fine">Double out, en leg. Drugačne nastavitve izbereš pod Igre.</p></section>';
      const nav = [
        ['pick', '{"cat":"match"}', 'Igre', 'X01, Cricket, Shanghai, Killer, Halve-It'],
        ['pick', '{"cat":"training"}', 'Treningi', 'Bob\'s 27, Catch 40, 121, JDC, zaključki, tarča'],
        ['routines', '{}', 'Rutine', 'Več treningov zapored'],
        ['stats', '{}', 'Statistika', 'Povprečja, dvojni, napredek, rekordi'],
        ['history', '{}', 'Zgodovina', doneCnt + (doneCnt === 1 ? ' shranjena igra' : ' shranjenih iger')],
        ['goals', '{}', 'Cilji', App.data.goals.length ? App.data.goals.length + ' aktivnih' : 'Postavi si cilj'],
        ['quiz', '{}', 'Kviz', 'Poti zaključkov in računanje']
      ];
      html += '<nav class="menu">' + nav.map((n) => '<button class="menu-row" data-a="go" data-s="' + n[0] + '" data-p=\'' + n[1] + '\'><span><b>' + n[2] + '</b><small>' + esc(n[3]) + '</small></span>' + D.ic('chev') + '</button>').join('') + '</nav></div>';
      html += '</main>';
      return html;
    },
    on: {
      async addFirst() {
        const n = await App.prompt('Ime igralca', 'Anže');
        if (!n) return;
        const p = { id: D.uid(), name: n.trim(), fav: 16, created: Date.now() };
        await App.savePlayer(p);
        App.data.settings.lastPid = p.id; await App.saveSettings();
        App.render();
      },
      quick501() {
        if (!App.humans().length) { App.screens.home.on.addFirst(); return; }
        App.show('setup', { type: 'x01', preset: { start: 501, out: 'double', in: 'straight', legs: 1, sets: 0 } });
      },
      backup() { D.exportBackup(); },
      async discard(el) {
        if (!await App.confirm('Zavržem igro?', 'Nedokončana igra bo izbrisana.', 'Zavrzi', true)) return;
        await App.delGame(el.dataset.id); App.render();
      }
    }
  };
  function kpi(label, val, extra) { return '<div class="kpi"><small>' + esc(label) + '</small><b>' + val + '</b>' + (extra ? '<em>' + extra + '</em>' : '') + '</div>'; }
  D.kpi = kpi;

  /* ================= IZBIRA IGRE ================= */
  App.screens.pick = {
    render(p) {
      const list = D.GAME_LIST.filter((g) => g.cat === p.cat);
      return D.topbar(p.cat === 'match' ? 'Igre' : 'Treningi') + '<main class="pad"><div class="glist">' +
        list.map((g) => '<button class="gcard" data-a="go" data-s="setup" data-p=\'{"type":"' + g.id + '"}\'><b>' + esc(g.name) + '</b><small>' + esc(g.desc) + '</small><em>' +
          (g.max === 1 ? 'samo 1 igralec' : g.min + '–' + g.max + ' igralcev') + (g.bot ? ', DartBot' : '') + '</em></button>').join('') +
        (p.cat === 'training' ? '<button class="gcard" data-a="go" data-s="quiz"><b>Kviz zaključkov in računanja</b><small>Brez metanja – vadi checkout poti in hitro odštevanje.</small><em>1 igralec</em></button>' : '') +
        '</div></main>';
    }
  };

  /* ================= NASTAVITEV IGRE ================= */
  App.screens.setup = {
    render(p) {
      const g = D.GAMES[p.type];
      const s = App.data.settings;
      if (!App._setupSel || App._setupSel.type !== p.type) {
        const first = s.lastPid && App.player(s.lastPid) ? s.lastPid : (App.humans()[0] && App.humans()[0].id);
        App._setupSel = { type: p.type, list: first ? [{ id: first }] : [] };
      }
      const sel = App._setupSel.list;
      const opts = Object.assign({}, App.lastOpts(p.type), p.preset || {});
      let html = D.topbar(g.name) + '<main class="pad setup"><p class="muted">' + esc(g.desc) + '</p>';
      if (g.opts.length) {
        html += '<div class="card"><h3>Nastavitve</h3><div class="form">' + g.opts.map((o) =>
          '<label>' + esc(o.label) + D.selectHTML('opt_' + o.k, o.vals, opts[o.k] !== undefined ? opts[o.k] : o.def) + '</label>').join('') + '</div></div>';
      }
      html += '<div class="card"><h3>Igralci <small class="muted">(' + (g.max === 1 ? '1 igralec' : 'do ' + g.max + ', vrstni red = vrstni red metanja') + ')</small></h3><div class="sel-list">';
      sel.forEach((x, i) => {
        const nm = x.bot ? 'DartBot nivo ' + x.bot + ' (~' + D.BOT_AVG[x.bot] + ')' : App.pname(x.id);
        html += '<div class="sel-item"><span>' + (i + 1) + '. ' + esc(nm) + '</span><div class="row">' +
          (i > 0 ? '<button class="btn icon small ghost" data-a="up" data-i="' + i + '" aria-label="Premakni gor">' + D.ic('up') + '</button>' : '') +
          '<button class="btn icon small ghost" data-a="rm" data-i="' + i + '" aria-label="Odstrani">' + D.ic('close') + '</button></div></div>';
      });
      html += '</div>';
      if (sel.length < g.max) {
        const avail = App.humans().filter((h) => !sel.some((x) => x.id === h.id));
        html += '<div class="chips">' + avail.map((h) => '<button class="chip" data-a="addp" data-id="' + h.id + '">+ ' + esc(h.name) + '</button>').join('') +
          '<button class="chip" data-a="newp">+ Nov igralec</button>' +
          (g.bot && g.max > 1 ? '<button class="chip bot" data-a="addbot">+ DartBot</button>' : '') + '</div>';
      }
      html += '</div>';
      const ok = sel.length >= g.min && sel.length <= g.max;
      html += '<button class="btn primary big full" data-a="start"' + (ok ? '' : ' disabled') + '>Začni igro</button>';
      if (!ok) html += '<p class="muted center">Potrebno igralcev: ' + g.min + (g.max > g.min ? '–' + g.max : '') + '</p>';
      html += '</main>';
      return html;
    },
    on: {
      addp(el) { App._setupSel.list.push({ id: el.dataset.id }); App.render(); },
      rm(el) { App._setupSel.list.splice(+el.dataset.i, 1); App.render(); },
      up(el) { const l = App._setupSel.list, i = +el.dataset.i; const t = l[i]; l[i] = l[i - 1]; l[i - 1] = t; App.render(); },
      async newp() {
        const n = await App.prompt('Ime novega igralca', '');
        if (!n || !n.trim()) return;
        const p = { id: D.uid(), name: n.trim(), fav: 16, created: Date.now() };
        await App.savePlayer(p);
        App._setupSel.list.push({ id: p.id }); App.render();
      },
      async addbot() {
        const lv = await App.choose('Nivo DartBota', D.BOT_AVG.slice(1).map((a, i) => ({ label: 'Nivo ' + (i + 1) + ', povpr. ~' + a, v: i + 1 })));
        App._setupSel.list.push({ bot: lv, id: 'bot-' + lv }); App.render();
      },
      async start() {
        const p = App.params, g = D.GAMES[p.type];
        const opts = {};
        g.opts.forEach((o) => {
          const v = document.querySelector('[name="opt_' + o.k + '"]').value;
          opts[o.k] = typeof o.def === 'number' ? +v : v;
        });
        App.rememberOpts(p.type, opts);
        const players = App._setupSel.list.map((x) => x.bot ? { id: 'bot-' + x.bot, name: 'DartBot ' + x.bot, bot: x.bot } : { id: x.id, name: App.pname(x.id), fav: (App.player(x.id) || {}).fav || 16 });
        const hum = players.find((x) => !x.bot);
        if (hum) { App.data.settings.lastPid = hum.id; await App.saveSettings(); }
        const rec = await D.newGame(p.type, opts, players);
        App.show('play', { id: rec.id });
      }
    }
  };
  App.lastOpts = (type) => (App.data.settings.lastOpts || {})[type] || {};
  App.rememberOpts = (type, opts) => { App.data.settings.lastOpts = App.data.settings.lastOpts || {}; App.data.settings.lastOpts[type] = opts; App.saveSettings(); };

  D.newGame = async function (type, opts, players, extra) {
    const g = D.GAMES[type];
    const cfg = { opts: opts, players: players };
    if (g.prepare) g.prepare(cfg);
    const rec = Object.assign({
      id: D.uid(), type: type, key: D.gameKey(type, cfg), cfg: cfg, turns: [], status: 'active', start: Date.now(), end: null,
      pids: players.filter((x) => !x.bot).map((x) => x.id), hasBot: players.some((x) => x.bot), summary: {}, metric: {}, winner: null, note: ''
    }, extra || {});
    await App.saveGame(rec);
    return rec;
  };

  /* ================= RUTINE ================= */
  App.screens.routines = {
    render() {
      const rs = App.data.routines;
      let html = D.topbar('Rutine', { right: '<button class="btn small primary" data-a="newr">+ Nova</button>' }) + '<main class="pad">';
      html += '<p class="muted">Rutina je zaporedje treningov. Po vsakem končanem delu aplikacija ponudi naslednjega. Rezultati se shranijo kot običajni treningi.</p>';
      html += '<div class="list">' + rs.map((r) =>
        '<div class="li col"><div class="row between"><b>' + esc(r.name) + '</b><div class="row">' +
        '<button class="btn small" data-a="edit" data-id="' + r.id + '">Uredi</button>' +
        '<button class="btn small primary" data-a="run" data-id="' + r.id + '">Začni</button></div></div>' +
        '<ol class="muted small">' + r.items.map((it) => '<li>' + esc(D.gameLabel(it.type, { opts: Object.assign(defOpts(it.type), it.opts) })) + (it.bot ? ' (proti DartBot ' + it.bot + ')' : '') + '</li>').join('') + '</ol></div>').join('') + '</div>';
      return html + '</main>';
    },
    on: {
      newr() { App.show('routineEdit', { id: null }); },
      edit(el) { App.show('routineEdit', { id: el.dataset.id }); },
      async run(el) {
        const r = App.data.routines.find((x) => x.id === el.dataset.id);
        if (!App.humans().length) { App.toast('Najprej dodaj igralca.'); return; }
        let pid = App.data.settings.lastPid && App.player(App.data.settings.lastPid) ? App.data.settings.lastPid : App.humans()[0].id;
        if (App.humans().length > 1) pid = await App.choose('Kdo trenira?', App.humans().map((h) => ({ label: h.name, v: h.id })));
        App.routineRun = { rid: r.id, idx: 0, pid: pid };
        D.startRoutineItem();
      }
    }
  };
  function defOpts(type) { const o = {}; D.GAMES[type].opts.forEach((x) => { o[x.k] = x.def; }); return o; }
  D.defOpts = defOpts;
  D.startRoutineItem = async function () {
    const rr = App.routineRun;
    const r = App.data.routines.find((x) => x.id === rr.rid);
    if (!r || rr.idx >= r.items.length) { App.routineRun = null; App.toast('Rutina je končana.'); App.show('home'); return; }
    const it = r.items[rr.idx];
    const pl = App.player(rr.pid);
    const players = [{ id: pl.id, name: pl.name, fav: pl.fav || 16 }];
    if (it.bot && D.GAMES[it.type].max > 1) players.push({ id: 'bot-' + it.bot, name: 'DartBot ' + it.bot, bot: it.bot });
    const rec = await D.newGame(it.type, Object.assign(defOpts(it.type), it.opts), players, { routine: r.name });
    App.show('play', { id: rec.id });
  };

  App.screens.routineEdit = {
    render(p) {
      if (!App._redit || App._redit.src !== p.id) {
        const r = p.id ? D.clone(App.data.routines.find((x) => x.id === p.id)) : { id: D.uid(), name: 'Moja rutina', items: [] };
        App._redit = { src: p.id, r: r };
      }
      const r = App._redit.r;
      let html = D.topbar(p.id ? 'Uredi rutino' : 'Nova rutina') + '<main class="pad">';
      html += '<label class="lbl">Ime<input class="inp" id="rname" value="' + esc(r.name) + '"></label>';
      r.items.forEach((it, i) => {
        const g = D.GAMES[it.type];
        const o = Object.assign(defOpts(it.type), it.opts);
        html += '<div class="card"><div class="row between"><b>' + (i + 1) + '. ' + esc(g.name) + '</b><div class="row">' +
          (i > 0 ? '<button class="btn icon small ghost" data-a="up" data-i="' + i + '" aria-label="Premakni gor">' + D.ic('up') + '</button>' : '') +
          '<button class="btn icon small ghost" data-a="rm" data-i="' + i + '" aria-label="Odstrani">' + D.ic('close') + '</button></div></div><div class="form">' +
          g.opts.map((x) => '<label>' + esc(x.label) + D.selectHTML('r_' + i + '_' + x.k, x.vals, o[x.k], 'data-c="opt" data-i="' + i + '" data-k="' + x.k + '"') + '</label>').join('') +
          (g.bot && g.max > 1 ? '<label>Nasprotnik' + D.selectHTML('r_' + i + '_bot', [[0, 'Brez']].concat(D.BOT_AVG.slice(1).map((a, j) => [j + 1, 'DartBot ' + (j + 1) + ' (~' + a + ')'])), it.bot || 0, 'data-c="bot" data-i="' + i + '"') + '</label>' : '') +
          '</div></div>';
      });
      html += '<div class="row"><select class="inp" id="addtype">' + D.GAME_LIST.filter((g) => g.max >= 1).map((g) => '<option value="' + g.id + '">' + esc(g.name) + '</option>').join('') + '</select>' +
        '<button class="btn" data-a="add">+ Dodaj</button></div>';
      html += '<div class="row between mt">' + (p.id ? '<button class="btn danger" data-a="del">Izbriši rutino</button>' : '<span></span>') +
        '<button class="btn primary big" data-a="save">Shrani</button></div></main>';
      return html;
    },
    on: {
      add() { const r = App._redit.r; r.name = document.getElementById('rname').value; r.items.push({ type: document.getElementById('addtype').value, opts: {} }); App.render(); },
      rm(el) { const r = App._redit.r; r.name = document.getElementById('rname').value; r.items.splice(+el.dataset.i, 1); App.render(); },
      up(el) { const r = App._redit.r, i = +el.dataset.i; r.name = document.getElementById('rname').value; const t = r.items[i]; r.items[i] = r.items[i - 1]; r.items[i - 1] = t; App.render(); },
      opt(el) {
        const it = App._redit.r.items[+el.dataset.i];
        const o = D.GAMES[it.type].opts.find((x) => x.k === el.dataset.k);
        it.opts[el.dataset.k] = typeof o.def === 'number' ? +el.value : el.value;
      },
      bot(el) { App._redit.r.items[+el.dataset.i].bot = +el.value || 0; },
      async save() {
        const r = App._redit.r;
        r.name = document.getElementById('rname').value.trim() || 'Rutina';
        if (!r.items.length) { App.toast('Dodaj vsaj en trening.'); return; }
        const i = App.data.routines.findIndex((x) => x.id === r.id);
        if (i < 0) App.data.routines.push(r); else App.data.routines[i] = r;
        await D.DB.put('routines', r);
        App._redit = null; App.back();
      },
      async del() {
        if (!await App.confirm('Izbrišem rutino?', '', 'Izbriši', true)) return;
        const id = App._redit.r.id;
        App.data.routines = App.data.routines.filter((x) => x.id !== id);
        await D.DB.del('routines', id); App._redit = null; App.back();
      }
    }
  };

  /* ================= CILJI ================= */
  App.screens.goals = {
    render() {
      const games = App.doneGames();
      let html = D.topbar('Cilji', { right: '<button class="btn small primary" data-a="add">+ Nov cilj</button>' }) + '<main class="pad">';
      if (!App.data.goals.length) html += '<div class="empty">Ni ciljev. Primer: povprečje X01 vsaj 55 v zadnjih 30 dneh.</div>';
      html += App.data.goals.map((g) => {
        const v = D.Stats.goalValue(games, g);
        const low = D.Stats.goalBetterLow(g.metric);
        let pct = 0;
        if (v !== null && v !== undefined && isFinite(v)) pct = low ? Math.min(100, g.target / Math.max(v, 1e-9) * 100) : Math.min(100, v / g.target * 100);
        const done = v !== null && (low ? v <= g.target : v >= g.target);
        return '<div class="card goal' + (done ? ' done' : '') + '"><div class="row between"><div><b>' + esc(D.Stats.goalLabel(g.metric)) + '</b><br><span class="muted">' + esc(App.pname(g.pid)) +
          ', cilj ' + (low ? 'največ ' : 'vsaj ') + g.target + '</span></div><div class="gv">' + (v === null || v === undefined || !isFinite(v) ? '–' : (Math.round(v * 10) / 10)) + '<small>' + (done ? 'doseženo' : Math.round(pct) + ' % cilja') + '</small></div></div>' +
          '<div class="bar"><i style="width:' + pct.toFixed(0) + '%"></i></div><div class="row end"><button class="btn small" data-a="del" data-id="' + g.id + '">Izbriši</button></div></div>';
      }).join('');
      return html + '</main>';
    },
    on: {
      async add() {
        if (!App.humans().length) { App.toast('Najprej dodaj igralca.'); return; }
        const pid = App.humans().length > 1 ? await App.choose('Za katerega igralca?', App.humans().map((h) => ({ label: h.name, v: h.id }))) : App.humans()[0].id;
        const keys = D.Stats.keysPlayed(App.doneGames(), pid).map((k) => ['t:' + k.key, D.keyLabel(k.key)]);
        const metrics = D.GOAL_METRICS.concat(keys);
        const metric = await App.choose('Kaj želiš izboljšati?', metrics.map((m) => ({ label: m[1], v: m[0] })),
          keys.length ? '' : 'Ko odigraš treninge, se bodo tu pojavili tudi oni.');
        const t = await App.prompt('Ciljna vrednost', '', 'number');
        if (t === null || t === '' || isNaN(+t)) return;
        const g = { id: D.uid(), pid: pid, metric: metric, target: +t, created: Date.now() };
        App.data.goals.push(g); await D.DB.put('goals', g); App.render();
      },
      async del(el) {
        App.data.goals = App.data.goals.filter((g) => g.id !== el.dataset.id);
        await D.DB.del('goals', el.dataset.id); App.render();
      }
    }
  };

  /* ================= NASTAVITVE ================= */
  App.screens.settings = {
    render() {
      const s = App.data.settings;
      let html = D.topbar('Nastavitve') + '<main class="pad">';
      html += '<div class="card"><h3>Igralci</h3><div class="list">' + App.humans().map((p) =>
        '<div class="li"><div><b>' + esc(p.name) + '</b><br><span class="muted">Priljubljen dvojni: D' + (p.fav || 16) + '</span></div><div class="row">' +
        '<button class="btn small" data-a="ren" data-id="' + p.id + '">Preimenuj</button>' +
        '<button class="btn small" data-a="fav" data-id="' + p.id + '">Dvojni</button>' +
        '<button class="btn small danger" data-a="delp" data-id="' + p.id + '">Odstrani</button></div></div>').join('') +
        '</div><button class="btn" data-a="addp">+ Dodaj igralca</button></div>';
      html += '<div class="card"><h3>Vnos in igra</h3><div class="form">' +
        '<label>Privzeti vnos pri X01' + D.selectHTML('inputMode', [['total', 'Skupni rezultat kroga'], ['darts', 'Vsaka puščica posebej']], s.inputMode, 'data-c="set"') + '</label>' +
        '<label>Vprašaj za puščice na dvojni' + D.selectHTML('askDoubles', [['true', 'Da (točen checkout %)'], ['false', 'Ne']], String(s.askDoubles), 'data-c="set"') + '</label>' +
        '<label>Hitrost DartBota' + D.selectHTML('botSpeed', [[400, 'Hitro'], [700, 'Normalno'], [1100, 'Počasi']], s.botSpeed, 'data-c="set"') + '</label>' +
        '<label>Vibracija ob vnosu' + D.selectHTML('vibrate', [['true', 'Da'], ['false', 'Ne']], String(s.vibrate), 'data-c="set"') + '</label>' +
        '<label>Zaslon med igro ne ugasne' + D.selectHTML('wake', [['true', 'Da'], ['false', 'Ne']], String(s.wake), 'data-c="set"') + '</label>' +
        '<label>Glasovni klicatelj' + D.selectHTML('voice', [['false', 'Izklopljen'], ['true', 'Vklopljen']], String(s.voice), 'data-c="set"') + '</label>' +
        '<label>Jezik klicatelja' + D.selectHTML('voiceLang', [['en-GB', 'Angleščina (kot na TV)'], ['sl-SI', 'Slovenščina'], ['de-DE', 'Nemščina']], s.voiceLang, 'data-c="set"') + '</label>' +
        '</div><button class="btn mt" data-a="testv">Preizkusi glas</button></div>';
      html += '<div class="card"><h3>Varnostna kopija</h3><p class="muted">Vsi podatki so shranjeni samo na tej tablici. Če počistiš podatke Chroma ali se tablica pokvari, so izgubljeni – zato redno izvozi kopijo (npr. si jo pošlji na Gmail ali shrani na Google Drive).</p>' +
        '<dl class="facts"><dt>Zadnji izvoz</dt><dd>' + (s.lastExport ? D.fmtDate(s.lastExport, true) : 'še nikoli') + '</dd><dt>Trajna hramba</dt><dd>' + (App.persisted ? 'vklopljena' : 'ni potrjena') + '</dd></dl>' +
        '<div class="row wrap"><button class="btn primary" data-a="exp">Izvozi kopijo</button>' +
        '<button class="btn" data-a="csv">Izvozi zgodovino (CSV)</button>' +
        '<label class="btn">Uvozi kopijo<input type="file" accept=".json,application/json" data-c="imp" hidden></label></div></div>';
      html += '<div class="card"><h3>O aplikaciji</h3><p class="muted">Pikado v' + VERSION + ', iger v bazi: ' + App.data.games.length + '</p>' +
        '<div class="row wrap"><button class="btn" data-a="upd">Preveri posodobitve</button><button class="btn danger" data-a="wipe">Izbriši vse podatke</button></div></div>';
      return html + '</main>';
    },
    on: {
      async set(el) {
        const k = el.name; let v = el.value;
        if (v === 'true') v = true; else if (v === 'false') v = false; else if (k === 'botSpeed') v = +v;
        App.data.settings[k] = v; await App.saveSettings();
      },
      testv() {
        const old = App.data.settings.voice; App.data.settings.voice = true;
        App.speak(App.data.settings.voiceLang === 'sl-SI' ? 'Sto osemdeset!' : 'One hundred and eighty!');
        App.data.settings.voice = old;
      },
      async addp() {
        const n = await App.prompt('Ime igralca', ''); if (!n || !n.trim()) return;
        await App.savePlayer({ id: D.uid(), name: n.trim(), fav: 16, created: Date.now() }); App.render();
      },
      async ren(el) {
        const p = App.player(el.dataset.id); const n = await App.prompt('Novo ime', p.name); if (!n || !n.trim()) return;
        p.name = n.trim(); await App.savePlayer(p); App.render();
      },
      async fav(el) {
        const p = App.player(el.dataset.id);
        const v = await App.choose('Priljubljen dvojni za zaključke', [20, 16, 18, 12, 10, 8, 14, 6, 4, 2].map((x) => ({ label: 'D' + x, v: x })));
        p.fav = v; await App.savePlayer(p); App.render();
      },
      async delp(el) {
        if (!await App.confirm('Odstranim igralca?', 'Njegove igre ostanejo v zgodovini, igralec pa ne bo več na izbiro.', 'Odstrani', true)) return;
        const p = App.player(el.dataset.id); p.deleted = true; await App.savePlayer(p); App.render();
      },
      exp() { D.exportBackup(); },
      csv() { D.exportCSV(); },
      async imp(el) {
        const f = el.files && el.files[0]; if (!f) return;
        try {
          const data = JSON.parse(await f.text());
          const mode = await App.choose('Uvoz varnostne kopije', [{ label: 'Združi z obstoječimi podatki', v: 'merge' }, { label: 'Zamenjaj vse podatke', v: 'replace', cls: 'danger' }, { label: 'Prekliči', v: null }],
            'Kopija iz ' + D.fmtDate(data.exported || Date.now(), true) + ', iger: ' + (data.games || []).length);
          if (!mode) return;
          await D.DB.importAll(data, mode === 'replace');
          App.toast('Uvoz uspešen. Nalagam …');
          setTimeout(() => location.reload(), 800);
        } catch (e) { App.toast('Napaka pri uvozu: ' + esc(e.message), 4000); }
      },
      upd() { if (App.swReg) { App.swReg.update(); App.toast('Preverjam …'); } else App.toast('Posodobitve delujejo, ko je aplikacija objavljena (https).'); },
      async wipe() {
        if (!await App.confirm('Izbrišem VSE podatke?', 'Vse igre, statistika, igralci in cilji bodo izbrisani. Tega ni mogoče razveljaviti.', 'Nadaljuj', true)) return;
        if (!await App.confirm('Si prepričan?', 'Zadnja priložnost – priporočam, da prej izvoziš kopijo.', 'IZBRIŠI VSE', true)) return;
        for (const s of ['players', 'games', 'goals', 'routines', 'kv']) await D.DB.clear(s);
        location.reload();
      }
    }
  };

  /* ---------- izvoz ---------- */
  function download(name, text, mime) {
    const blob = new Blob([text], { type: mime });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const stamp = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1 + '').padStart(2, '0') + '-' + (d.getDate() + '').padStart(2, '0'); };
  D.exportBackup = async function () {
    const data = await D.DB.exportAll();
    const json = JSON.stringify(data);
    const name = 'pikado-kopija-' + stamp() + '.json';
    let shared = false;
    try {
      const file = new File([json], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        const how = await App.choose('Izvoz kopije', [{ label: 'Deli (Gmail, Drive …)', v: 'share' }, { label: 'Shrani v Prenose', v: 'dl' }]);
        if (how === 'share') { await navigator.share({ files: [file], title: 'Pikado varnostna kopija' }); shared = true; }
      }
    } catch (e) { /* uporabnik preklical */ }
    if (!shared) download(name, json, 'application/json');
    App.data.settings.lastExport = Date.now(); await App.saveSettings();
    App.toast('Kopija je izvožena.');
    if (App.cur === 'home' || App.cur === 'settings') App.render();
  };
  D.exportCSV = function () {
    const rows = [['datum', 'igra', 'status', 'igralec', 'puscic', 'metrika', 'vrednost', 'x01_povprecje', 'first9', 'checkout_pct', '180', 'zmagovalec']];
    App.data.games.filter((g) => g.status !== 'active').sort((a, b) => a.start - b.start).forEach((g) => {
      g.pids.forEach((pid) => {
        const s = g.summary[pid] || {};
        const mi = D.metricInfo(g.type);
        rows.push([D.fmtDate(g.start, true), D.gameLabel(g.type, g.cfg), g.status, App.pname(pid), s.darts || 0, mi.label,
          g.metric[pid] === null || g.metric[pid] === undefined ? '' : (+g.metric[pid]).toFixed(2),
          g.type === 'x01' && s.darts ? D.avg3(s.pts, s.darts).toFixed(2) : '', g.type === 'x01' && s.f9d ? D.avg3(s.f9p, s.f9d).toFixed(2) : '',
          g.type === 'x01' && s.coAtt ? (s.coHit / s.coAtt * 100).toFixed(1) : '', s.c180 || '', g.winner ? App.pname(g.winner) : '']);
      });
    });
    const csv = '﻿' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\n');
    download('pikado-zgodovina-' + stamp() + '.csv', csv, 'text/csv');
  };

  document.addEventListener('DOMContentLoaded', () => App.start());
})(typeof window !== 'undefined' ? window : globalThis);
