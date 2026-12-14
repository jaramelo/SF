'use strict';
// =====================================================================
// FERRAMENTAS DE CIDADE 2 (0.10): promover tipo de via, traço livre.
// Simulação determinística (sem rng novo); desenho em ferramentas2_ui.js.
// =====================================================================

// custo de trocar o tipo de um segmento (só a diferença positiva é cobrada)
function streetUpgradeCost(s, newType) {
  const cn = streetCheck(s.pts, newType, false);
  if (!cn.ok) return cn;
  const co = streetCheck(s.pts, s.type, true);
  const diff = {};
  for (const r in cn.cost) { const d = cn.cost[r] - (co.ok ? co.cost[r] || 0 : 0); if (d > 0.001) diff[r] = +d.toFixed(2); }
  return { ok: true, cost: diff, len: cn.len, from: s.type, to: newType };
}
function upgradeStreet(segId, newType, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'streetUp', sid: segId, type: newType }); return { ok: true, mp: true }; }
  const s = G.streets.segs.find(z => z.id === segId);
  if (!s) return { ok: false, why: 'Via não encontrada (talvez demolida).' };
  if (s.tunnel) return { ok: false, why: 'Túnel não pode ser promovido por cima.' };
  if (s.type === newType) return { ok: false, why: 'A via já é desse tipo.' };
  const chk = streetUpgradeCost(s, newType);
  if (!chk.ok) return chk;
  if (!opt.free) {
    if (!canAfford(chk.cost)) return { ok: false, why: 'Materiais insuficientes para promover: ' + Object.keys(chk.cost).map(k => `${chk.cost[k]} ${RES[k].short}`).join(', ') };
    pay(chk.cost);
  }
  s.type = newType;
  s.bridge = s.pts.some((p, i) => i && overWater(s.pts[i - 1], p));
  rasterAll();
  if (typeof G.autoNets !== 'undefined' && G.autoNets && RTYPES()[newType].raster !== 5) { const nets = NETS.filter(n => G.autoNets[n]); if (nets.length && typeof netsAlong === 'function') netsAlong(s.pts, nets, !!opt.free); }
  return { ok: true, cost: chk.cost, from: chk.from };
}

// ---------- traço livre (rua desenhada à mão, arrastando o mouse) ----------
function simplifyFreehand(pts) {
  if (!pts || pts.length < 2) return pts || [];
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const q = out[out.length - 1]; if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) >= 0.8) out.push(pts[i]); }
  const last = pts[pts.length - 1], q = out[out.length - 1];
  if (Math.hypot(last[0] - q[0], last[1] - q[1]) >= 0.5) out.push(last); // < 0.5 seria "muito curta" e derrubaria o traço inteiro
  return out;
}
function freehandCost(pts, type, tunnel) {
  const P = simplifyFreehand(pts);
  if (P.length < 2) return { ok: false, why: 'Traço muito curto.' };
  const total = {}; let len = 0;
  for (let i = 1; i < P.length; i++) {
    const chk = streetCheck([P[i - 1], P[i]], type, tunnel);
    if (!chk.ok) return { ok: false, why: chk.why };
    for (const r in chk.cost) total[r] = +((total[r] || 0) + chk.cost[r]).toFixed(2);
    len += chk.len;
  }
  return { ok: true, cost: total, len, pts: P };
}
function buildFreehand(pts, type, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'streetFree', pts: simplifyFreehand(pts), type, tunnel: !!opt.tunnel }); return { ok: true, mp: true }; }
  const chk = freehandCost(pts, type, !!opt.tunnel);
  if (!chk.ok) return chk;
  if (!opt.free) {
    if (!canAfford(chk.cost)) return { ok: false, why: 'Materiais insuficientes: ' + Object.keys(chk.cost).map(k => `${chk.cost[k]} ${RES[k].short}`).join(', ') };
    pay(chk.cost);
  }
  const P = chk.pts;
  // redes automáticas uma vez só, sobre o traço inteiro (com custo normal)
  const savedNets = G.autoNets; G.autoNets = {};
  let n = 0;
  for (let i = 1; i < P.length; i++) { const r = addStreet(P[i - 1], P[i], null, type, { tunnel: !!opt.tunnel, free: true }); if (r && r.ok) n++; }
  G.autoNets = savedNets;
  if (savedNets && RTYPES()[type].raster !== 5 && !opt.tunnel && typeof netsAlong === 'function') { const nets = NETS.filter(x => savedNets[x]); if (nets.length) netsAlong(P, nets, !!opt.free); }
  return { ok: true, cost: chk.cost, segs: n, len: chk.len };
}
