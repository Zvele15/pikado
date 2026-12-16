/* Pikado – shranjevanje v IndexedDB (lokalno na tablici) */
(function (G) {
  'use strict';
  const D = G.D;
  const NAME = 'pikado', VER = 1;
  const STORES = ['players', 'games', 'goals', 'routines', 'kv'];
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        STORES.forEach((s) => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' }); });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then((db) => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const os = t.objectStore(store);
      let out;
      const r = fn(os);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  D.DB = {
    all: (s) => tx(s, 'readonly', (os) => os.getAll()).then((x) => x || []),
    get: (s, id) => tx(s, 'readonly', (os) => os.get(id)),
    put: (s, obj) => tx(s, 'readwrite', (os) => os.put(obj)),
    del: (s, id) => tx(s, 'readwrite', (os) => os.delete(id)),
    clear: (s) => tx(s, 'readwrite', (os) => os.clear()),
    kvGet: (k) => tx('kv', 'readonly', (os) => os.get(k)).then((x) => x ? x.v : undefined),
    kvSet: (k, v) => tx('kv', 'readwrite', (os) => os.put({ id: k, v: v })),
    async exportAll() {
      const out = { app: 'pikado', version: 1, exported: Date.now() };
      for (const s of STORES) out[s] = await D.DB.all(s);
      return out;
    },
    async importAll(data, replace) {
      if (!data || data.app !== 'pikado') throw new Error('To ni varnostna kopija aplikacije Pikado.');
      for (const s of STORES) {
        if (!Array.isArray(data[s])) continue;
        if (replace) await D.DB.clear(s);
        for (const o of data[s]) await D.DB.put(s, o);
      }
    },
    async persist() {
      try {
        if (navigator.storage && navigator.storage.persist) {
          const already = await navigator.storage.persisted();
          return already || await navigator.storage.persist();
        }
      } catch (e) { /* ni podprto */ }
      return false;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
