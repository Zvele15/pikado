/* Pikado – računalniški nasprotnik (DartBot): meri na cilj, raztros glede na nivo */
(function (G) {
  'use strict';
  const D = G.D;
  // standardni odklon v mm za nivoje 1–10 (umerjeno na pribl. 3-dart povprečje)
  D.BOT_SIGMA = [0, 29.9, 22.4, 17.9, 15.1, 13.2, 11.7, 9.9, 8, 7, 5.8];
  D.BOT_AVG = [0, 30, 40, 48, 55, 62, 70, 78, 86, 95, 105];
  function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  D.botThrow = function (aim, level, rand) {
    rand = rand || Math.random;
    const p = D.aimPoint(aim);
    const sg = D.BOT_SIGMA[level] || 30;
    return D.hitAt(p.x + gauss(rand) * sg, p.y + gauss(rand) * sg);
  };
})(typeof window !== 'undefined' ? window : globalThis);
