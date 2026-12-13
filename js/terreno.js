'use strict';
// =====================================================================
// TERRENO & VALOR DA TERRA (0.11): campo de valor por célula (4×4 tiles),
// declividade construtiva, limpeza de floresta e terraplenagem paga.
// Simulação determinística (rng()); desenho em terreno_ui.js.
// =====================================================================

// ---------- declividade ----------
function slopeDiff(x, y, w, h) {
  if (!G.height) return 0;
  let mn = 255, mx = 0;
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { if (!inb(i, j)) continue; const v = G.height[idx(i, j)]; if (v < mn) mn = v; if (v > mx) mx = v; }
  return mx - mn;
}
const SLOPE_COST_MIN = 12, SLOPE_BLOCK = 34;
function slopeBlocked(x, y, w, h) { return G.height && slopeDiff(x, y, w, h) > SLOPE_BLOCK; }
// custo extra do local: fundação em encosta + limpeza de floresta // (lote por segmento fica em zoning.js)
function siteExtraCost(type, x, y, rot) {
  const d = B[type]; if (!d || d.road) return {};
  const W = rot & 1 ? d.h : d.w, H = rot & 1 ? d.w : d.h;
  const cx = coarseOf(x), cy = coarseOf(y);
  const sd = slopeDiff(cx, cy, W, H);
  let forest = 0;
  for (let j = cy; j < cy + H; j++) for (let i = cx; i < cx + W; i++) if (inb(i, j) && G.terrain[idx(i, j)] === T.FOREST) forest++;
  const c = {};
  const found = sd > SLOPE_COST_MIN ? Math.ceil((sd - SLOPE_COST_MIN) * 0.35 * W * H * 0.12) : 0;
  if (found > 0) c.concrete = (c.concrete || 0) + found;
  if (forest > 0) c.concrete = (c.concrete || 0) + forest * 2;
  return c;
}

// ---------- terraplenagem ----------
function flattenCost(x0, y0, x1, y1) {
  if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0];
  x0 = clamp(Math.round(x0), 0, MAP_W - 1); x1 = clamp(Math.round(x1), 0, MAP_W - 1);
  y0 = clamp(Math.round(y0), 0, MAP_H - 1); y1 = clamp(Math.round(y1), 0, MAP_H - 1);
  let sum = 0, n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { sum += G.height[idx(x, y)]; n++; }
  const avg = n ? sum / n : 0;
  let tot = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tot += Math.abs(G.height[idx(x, y)] - avg);
  return { ok: n > 0, cost: { concrete: Math.max(1, Math.ceil(tot * 0.25)) }, avg: Math.round(avg), x0, y0, x1, y1, tiles: n };
}
function flattenArea(x0, y0, x1, y1, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'flatten', x0, y0, x1, y1 }); return { ok: true, mp: true }; }
  const fc = flattenCost(x0, y0, x1, y1);
  if (!fc.ok) return fc;
  if (!opt.free) {
    if (!canAfford(fc.cost)) return { ok: false, why: 'Materiais insuficientes para terraplenar: ' + fc.cost.concrete + ' ' + RES.concrete.short };
    pay(fc.cost);
  }
  for (let y = fc.y0; y <= fc.y1; y++) for (let x = fc.x0; x <= fc.x1; x++) G.height[idx(x, y)] = fc.avg;
  G.flatEdits = G.flatEdits || []; G.flatEdits.push({ x0: fc.x0, y0: fc.y0, x1: fc.x1, y1: fc.y1, v: fc.avg });
  G.terrainDirty = true; G.pathDirty = true;
  return { ok: true, cost: fc.cost, avg: fc.avg, tiles: fc.tiles };
}

// ---------- campo de valor da terra (célula 4×4 tiles, 0–100) ----------
function ensureLandVal() {
  if (!G.landVal || G.landVal.length !== PW * PH) G.landVal = new Uint8Array(PW * PH);
  G.flatEdits = G.flatEdits || [];
}
function landValueAt(wx, wy) {
  if (!G.landVal) return 50;
  return G.landVal[pcell(Math.floor(wx), Math.floor(wy))] || 0;
}
function splatVal(cx, cy, rTiles, amt) {
  const r = Math.max(1, Math.round(rTiles / PC));
  const ccx = clamp(Math.floor(cx / PC), 0, PW - 1), ccy = clamp(Math.floor(cy / PC), 0, PH - 1);
  for (let y = ccy - r; y <= ccy + r; y++) for (let x = ccx - r; x <= ccx + r; x++) {
    if (x < 0 || y < 0 || x >= PW || y >= PH || Math.hypot(x - ccx, y - ccy) > r) continue;
    const k = y * PW + x;
    const fall = 1 - Math.hypot(x - ccx, y - ccy) / (r + 0.001);
    G.landVal[k] = clamp(Math.round(G.landVal[k] + amt * (0.35 + 0.65 * fall)), 0, 100);
  }
}
const SVC_TYPES = ['escolaPrimaria', 'hospital', 'mercado', 'parque', 'clube', 'creche', 'postoSaude'];
let LV_SCRATCH = null;
function landValueDay() {
  ensureLandVal();
  if (G._lightMode && Math.floor(G.time) % 2 === 1) return; // modo leve 100k+: recalcula em dias alternados
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const pcx = pref ? bcx(pref) : CITY_C[0], pcy = pref ? bcy(pref) : CITY_C[1];
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const wx = x * PC + PC / 2, wy = y * PC + PC / 2;
    const dc = dist(wx, wy, pcx, pcy);
    let v = clamp(58 * (1 - dc / 170), 4, 58);
    if (G.poll) v -= (G.poll[y * PW + x] / 160) * 26;
    G.landVal[y * PW + x] = clamp(Math.round(v), 0, 100);
  }
  for (const b of G.buildings) {
    if (!b.built) continue;
    const d = B[b.type]; if (!d) continue;
    const cx = bcx(b), cy = bcy(b);
    if (d.park) splatVal(cx, cy, 18, 22);
    else if (d.school || d.shop || SVC_TYPES.includes(b.type)) splatVal(cx, cy, 22, 12);
    if (typeof pollEmission === 'function') { const e = pollEmission(b, d); if (e > 1.2) splatVal(cx, cy, 16, -Math.min(26, e * 3)); }
  }
  // vista: uma varredura dos tiles marca as células perto de água/floresta (rápido)
  if (!LV_SCRATCH || LV_SCRATCH.length !== PW * PH) LV_SCRATCH = new Uint8Array(PW * PH);
  LV_SCRATCH.fill(0);
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const t = G.terrain[idx(x, y)];
    if (t !== T.WATER && t !== T.FOREST) continue;
    const amt = t === T.WATER ? 10 : 4;
    const ccx = (x / PC) | 0, ccy = (y / PC) | 0;
    for (let j = ccy - 1; j <= ccy + 1; j++) for (let i = ccx - 1; i <= ccx + 1; i++) {
      if (i < 0 || j < 0 || i >= PW || j >= PH) continue;
      const k = j * PW + i;
      if (LV_SCRATCH[k] < amt) LV_SCRATCH[k] = amt;
    }
  }
  for (let k = 0; k < PW * PH; k++) if (LV_SCRATCH[k]) G.landVal[k] = clamp(G.landVal[k] + LV_SCRATCH[k], 0, 100);
  G.landValVer = (G.landValVer || 0) + 1;
}
registerSystem({ name: 'valor_terra', phase: 'day', order: 56, fn: landValueDay });
