'use strict';
// =====================================================================
// RUAS VETORIAIS · GRADE FINA (4 m) · ZONEAMENTO · PLANTAS
//
// Fonte da verdade das vias: G.streets (grafo de nós e segmentos com curvas).
// G.road (grade de 8 m) é DERIVADO por rasterização — logística, combate,
// redes e ferrovia continuam lendo G.road sem saber que as ruas são vetoriais.
// FG (grade fina 2×2 por tile, não salva) guarda ocupação de prédios e vias.
// =====================================================================

const FINE = 2, FW = MAP_W * FINE, FH = MAP_H * FINE;
const FG = { bld: new Int32Array(FW * FH), road: new Uint8Array(FW * FH), near: new Uint8Array(FW * FH), nearVer: -1 };
const RTYPES = () => DATA.roads.types;
const RPRIO = { 0: -1, 5: 0, 1: 1, 2: 2, 3: 3, 4: 4 }; // pedestre nunca sobrescreve via de veículos
const RCODE_TYPE = { 1: 'trilha', 2: 'rua', 3: 'avenida', 4: 'rodovia', 5: 'pedestre' };
function fidx(fx, fy) { return fy * FW + fx; }
function finb(fx, fy) { return fx >= 0 && fy >= 0 && fx < FW && fy < FH; }

function initStreets() {
  G.streets = { nodes: [], segs: [], nextN: 1, nextS: 1, loose: [] };
  G.zone = new Uint8Array(FW * FH);
  G.plans = { b: [], s: [] };
}
function ensureStreets() {
  if (!G.streets) { initStreets(); vectorizeFromRaster(); }
  if (!G.zone || G.zone.length !== FW * FH) G.zone = G.zone && G.zone.length === FW * FH ? Uint8Array.from(G.zone) : new Uint8Array(FW * FH);
  if (!(G.zone instanceof Uint8Array)) G.zone = Uint8Array.from(G.zone);
  if (!G.plans) G.plans = { b: [], s: [] };
  G.streets.loose = G.streets.loose || [];
  rebuildFineBuildings(); rasterAll();
}

// ---------- geometria ----------
function nodeById(id) { return G.streets.nodes.find(n => n.id === id); }
function segLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
function samplePolyline(p0, ctrl, p1) {
  const out = [];
  if (ctrl) {
    const L = Math.hypot(ctrl[0] - p0[0], ctrl[1] - p0[1]) + Math.hypot(p1[0] - ctrl[0], p1[1] - ctrl[1]);
    const n = Math.max(4, Math.ceil(L / 0.6));
    for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t; out.push([a * p0[0] + b * ctrl[0] + c * p1[0], a * p0[1] + b * ctrl[1] + c * p1[1]]); }
  } else out.push([p0[0], p0[1]], [p1[0], p1[1]]);
  return out;
}
function distPtSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + t * dx, qy = ay + t * dy;
  return [Math.hypot(px - qx, py - qy), qx, qy, t];
}
function nearestOnPolyline(pts, x, y) {
  let best = [1e9, 0, 0, 0, 0];
  for (let i = 1; i < pts.length; i++) { const r = distPtSeg(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); if (r[0] < best[0]) best = [r[0], r[1], r[2], i, r[3]]; }
  return best; // dist, x, y, índice do trecho, t
}
function segIntersect(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

// ---------- nós e segmentos ----------
function newNode(x, y) { const n = { id: G.streets.nextN++, x, y }; G.streets.nodes.push(n); return n; }
function snapNode(x, y, r) { let best = null, bd = r; for (const n of G.streets.nodes) { const d = Math.hypot(n.x - x, n.y - y); if (d < bd) { bd = d; best = n; } } return best; }
function segAt(x, y, extra) {
  let best = null, bd = 1e9;
  for (const s of G.streets.segs) { const r = nearestOnPolyline(s.pts, x, y); const lim = RTYPES()[s.type].width / 2 + (extra || 0.3); if (r[0] < lim && r[0] < bd) { bd = r[0]; best = s; } }
  return best;
}
function makeSeg(a, b, pts, type, flags) {
  const s = { id: G.streets.nextS++, a: a.id, b: b.id, type, pts, tunnel: !!(flags && flags.tunnel), bridge: false };
  s.bridge = !s.tunnel && pts.some((p, i) => i && overWater(pts[i - 1], p));
  G.streets.segs.push(s); return s;
}
function overWater(p, q) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / 0.25));
  for (let i = 0; i <= n; i++) { const x = Math.floor(p[0] + (q[0] - p[0]) * i / n), y = Math.floor(p[1] + (q[1] - p[1]) * i / n); if (inb(x, y) && G.terrain[idx(x, y)] === T.WATER) return true; }
  return false;
}
// divide um segmento no ponto (x,y) mais próximo; devolve o nó criado (ou a ponta existente)
function splitSeg(s, x, y) {
  const [, qx, qy, i] = nearestOnPolyline(s.pts, x, y);
  const A = nodeById(s.a), Bn = nodeById(s.b);
  if (Math.hypot(qx - A.x, qy - A.y) < 0.35) return A;
  if (Math.hypot(qx - Bn.x, qy - Bn.y) < 0.35) return Bn;
  const n = newNode(qx, qy);
  const p1 = s.pts.slice(0, i).concat([[qx, qy]]), p2 = [[qx, qy]].concat(s.pts.slice(i));
  G.streets.segs.splice(G.streets.segs.indexOf(s), 1);
  makeSeg(A, n, p1, s.type, s); makeSeg(n, Bn, p2, s.type, s);
  return n;
}
// encaixe: nó existente → ponto sobre via → ângulo de 15° (Shift = livre) → grade de 4 m
function snapPoint(wx, wy, from) {
  const n = snapNode(wx, wy, 0.7); if (n) return [n.x, n.y, 'nó'];
  const s = segAt(wx, wy, 0.2); if (s) { const r = nearestOnPolyline(s.pts, wx, wy); return [r[1], r[2], 'via']; }
  if (from && !(typeof KEYS !== 'undefined' && KEYS && KEYS['shift'])) {
    const dx = wx - from[0], dy = wy - from[1], L = Math.round(Math.hypot(dx, dy) * 2) / 2, st = Math.PI / 12;
    const a = Math.round(Math.atan2(dy, dx) / st) * st;
    return [from[0] + Math.cos(a) * L, from[1] + Math.sin(a) * L, Math.round(((a * 180 / Math.PI) + 360) % 360) + '°'];
  }
  return [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2, ''];
}
function nodeAt(x, y) {
  const n = snapNode(x, y, 0.6); if (n) return n;
  const s = segAt(x, y, 0.1); if (s && !s.tunnel) return splitSeg(s, x, y);
  return newNode(x, y);
}
function nodeDegree(id) { let d = 0; for (const s of G.streets.segs) { if (s.a === id) d++; if (s.b === id) d++; } return d; }
function pruneNodes() { const used = new Set(); for (const s of G.streets.segs) { used.add(s.a); used.add(s.b); } G.streets.nodes = G.streets.nodes.filter(n => used.has(n.id)); }

// ---------- validação e custo ----------
function streetCheck(pts, type, tunnel) {
  const T0 = RTYPES()[type]; if (!T0) return { ok: false, why: 'Tipo de via desconhecido' };
  const L = segLen(pts); if (L < 0.5) return { ok: false, why: 'Muito curta' };
  let land = 0, water = 0, forest = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1], q = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / 0.25));
    for (let j = 0; j < n; j++) {
      const x = p[0] + (q[0] - p[0]) * (j + 0.5) / n, y = p[1] + (q[1] - p[1]) * (j + 0.5) / n, tx = Math.floor(x), ty = Math.floor(y);
      if (!inb(tx, ty)) return { ok: false, why: 'Fora do mapa' };
      const k = idx(tx, ty), t = G.terrain[k];
      if (!tunnel) {
        if (G.bgrid[k]) return { ok: false, why: 'Prédio no caminho (use túnel ou demola)' };
        if (t === T.RUBBLE) return { ok: false, why: 'Escombros no caminho (limpe antes)' };
        const fb = FG.bld[fidx(Math.floor(x * FINE), Math.floor(y * FINE))]; if (fb) return { ok: false, why: 'Prédio no caminho' };
      }
      if (t === T.WATER && !tunnel) water += l / n; else land += l / n;
      if (t === T.FOREST && !tunnel) forest += l / n; // limpeza da mata entra no custo da via
    }
  }
  const cost = {}, mult = tunnel ? DATA.roads.tunnel.mult : 1;
  for (const r in T0.cost) cost[r] = +((land * mult + water * DATA.roads.bridge.mult) * T0.cost[r]).toFixed(2);
  if (water > 0) cost.steel = +((cost.steel || 0) + water * DATA.roads.bridge.steel).toFixed(2);
  if (forest > 0) cost.concrete = +((cost.concrete || 0) + forest * 0.8).toFixed(2);
  return { ok: true, cost, len: L, water };
}

// Cria uma via de p0 a p1 (ctrl = ponto de controle de curva). Divide e liga cruzamentos.
function addStreet(p0, p1, ctrl, type, opt) {
  opt = opt || {};
  const pts = samplePolyline(p0, ctrl, p1);
  const chk = streetCheck(pts, type, opt.tunnel);
  if (!chk.ok) return chk;
  if (!opt.free) { if (!canAfford(chk.cost)) return { ok: false, why: 'Materiais insuficientes: ' + Object.keys(chk.cost).map(k => `${chk.cost[k]} ${RES[k].short}`).join(', ') }; pay(chk.cost); }
  // cruzamentos com vias existentes (exceto túnel e viadutos de via expressa)
  const cuts = []; // [índice do trecho novo, t, ponto, seg existente]
  const over = s => opt.tunnel || s.tunnel || ((RTYPES()[type].overpass || RTYPES()[s.type].overpass) && type !== s.type);
  for (const s of G.streets.segs.slice()) {
    if (over(s)) continue;
    for (let i = 1; i < pts.length; i++) for (let j = 1; j < s.pts.length; j++) {
      const X = segIntersect(pts[i - 1], pts[i], s.pts[j - 1], s.pts[j]);
      if (X && Math.hypot(X[0] - p0[0], X[1] - p0[1]) > 0.4 && Math.hypot(X[0] - p1[0], X[1] - p1[1]) > 0.4) cuts.push([i, Math.hypot(X[0] - pts[i - 1][0], X[1] - pts[i - 1][1]), X, s]);
    }
  }
  cuts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const A = nodeAt(p0[0], p0[1]);
  let cur = A, curPts = [[A.x, A.y]], ci = 0;
  for (let i = 1; i < pts.length; i++) {
    while (ci < cuts.length && cuts[ci][0] === i) {
      const [, , X, s] = cuts[ci++];
      const live = G.streets.segs.find(z => z.id === s.id) || segAt(X[0], X[1], 0.05);
      const n = live ? splitSeg(live, X[0], X[1]) : nodeAt(X[0], X[1]);
      curPts.push([n.x, n.y]);
      if (n !== cur && segLen(curPts) > 0.2) makeSeg(cur, n, curPts, type, opt);
      cur = n; curPts = [[n.x, n.y]];
    }
    curPts.push(pts[i]);
  }
  const Bn = nodeAt(p1[0], p1[1]);
  curPts[curPts.length - 1] = [Bn.x, Bn.y];
  if (Bn !== cur && segLen(curPts) > 0.2) makeSeg(cur, Bn, curPts, type, opt);
  pruneNodes(); rasterAll();
  return { ok: true, cost: chk.cost, end: [Bn.x, Bn.y] };
}
function removeSeg(s, refund) {
  const i = G.streets.segs.indexOf(s); if (i < 0) return;
  G.streets.segs.splice(i, 1);
  if (refund) { const c = streetCheck(s.pts, s.type, true); if (c.ok) for (const r in c.cost) G.res[r] += c.cost[r] * 0.3 / (s.tunnel ? DATA.roads.tunnel.mult : 1); }
  pruneNodes(); rasterAll();
}

// ---------- rasterização: grafo → G.road (8 m) e FG.road (4 m) ----------
function rasterAll() {
  G.road.fill(0); FG.road.fill(0);
  for (const [k, v] of G.streets.loose) G.road[k] = v;
  const segs = G.streets.segs.slice().sort((a, b) => RPRIO[RTYPES()[a.type].raster] - RPRIO[RTYPES()[b.type].raster]);
  for (const s of segs) rasterSeg(s);
  G.roadVer = (G.roadVer || 0) + 1; G.terrainDirty = true; G.pathDirty = true; FG.nearVer = -1;
}
function rasterSeg(s) {
  const T0 = RTYPES()[s.type], code = T0.raster, r = T0.width / 2;
  const put = (tx, ty) => { if (!inb(tx, ty)) return; const k = idx(tx, ty); if (G.bgrid[k] && !s.tunnel) return; if (RPRIO[code] >= RPRIO[G.road[k]]) G.road[k] = code; };
  // linha central com cobertura 4-conexa (caminhões andam em 4 direções)
  let px = null, py = null;
  for (let i = 1; i < s.pts.length; i++) {
    const p = s.pts[i - 1], q = s.pts[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.1));
    for (let j = 0; j <= n; j++) {
      const tx = Math.floor(p[0] + (q[0] - p[0]) * j / n), ty = Math.floor(p[1] + (q[1] - p[1]) * j / n);
      if (tx === px && ty === py) continue;
      if (px !== null && tx !== px && ty !== py) { const k1 = inb(px, ty) ? idx(px, ty) : -1; if (k1 >= 0 && !G.bgrid[k1]) put(px, ty); else put(tx, py); }
      put(tx, ty); px = tx; py = ty;
    }
  }
  // vias largas: tiles cujo centro cai dentro da largura
  if (r > 0.55 && !s.tunnel) for (let i = 1; i < s.pts.length; i++) {
    const p = s.pts[i - 1], q = s.pts[i];
    for (let ty = Math.floor(Math.min(p[1], q[1]) - r); ty <= Math.max(p[1], q[1]) + r; ty++) for (let tx = Math.floor(Math.min(p[0], q[0]) - r); tx <= Math.max(p[0], q[0]) + r; tx++)
      if (distPtSeg(tx + 0.5, ty + 0.5, p[0], p[1], q[0], q[1])[0] <= r) put(tx, ty);
  }
  if (s.tunnel) return;
  // grade fina: células cujo centro cai dentro da largura
  for (let i = 1; i < s.pts.length; i++) {
    const p = s.pts[i - 1], q = s.pts[i];
    const fx0 = Math.floor((Math.min(p[0], q[0]) - r) * FINE), fx1 = Math.ceil((Math.max(p[0], q[0]) + r) * FINE), fy0 = Math.floor((Math.min(p[1], q[1]) - r) * FINE), fy1 = Math.ceil((Math.max(p[1], q[1]) + r) * FINE);
    for (let fy = fy0; fy <= fy1; fy++) for (let fx = fx0; fx <= fx1; fx++) {
      if (!finb(fx, fy)) continue;
      if (distPtSeg((fx + 0.5) / FINE, (fy + 0.5) / FINE, p[0], p[1], q[0], q[1])[0] <= r) { const f = fidx(fx, fy); if (!FG.bld[f]) { FG.road[f] = Math.max(FG.road[f], code); G.zone[f] = 0; } }
    }
  }
}

// ---------- conversão de estradas em tiles (mapa inicial, saves antigos, autoConnect) ----------
function vectorizeFromRaster() {
  const S = G.streets, nodeAtTile = new Map();
  const nt = (x, y) => { const k = idx(x, y); let n = nodeAtTile.get(k); if (!n) { n = newNode(x + 0.5, y + 0.5); nodeAtTile.set(k, n); } return n; };
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const v = G.road[idx(x, y)]; if (!v) continue;
    const isolated = !(x + 1 < MAP_W && G.road[idx(x + 1, y)]) && !(y + 1 < MAP_H && G.road[idx(x, y + 1)]) && !(x > 0 && G.road[idx(x - 1, y)]) && !(y > 0 && G.road[idx(x, y - 1)]);
    if (isolated) { S.loose.push([idx(x, y), v]); continue; }
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const w = G.road[idx(nx, ny)]; if (!w) continue;
      const type = RCODE_TYPE[Math.min(v, w)] || 'trilha';
      const a = nt(x, y), b = nt(nx, ny);
      S.segs.push({ id: S.nextS++, a: a.id, b: b.id, type, pts: [[a.x, a.y], [b.x, b.y]], tunnel: false, bridge: G.terrain[idx(x, y)] === T.WATER || G.terrain[idx(nx, ny)] === T.WATER });
    }
  }
  mergeChains();
}
// funde segmentos colineares do mesmo tipo ligados por nós de grau 2
function mergeChains() {
  const S = G.streets;
  let changed = true;
  while (changed) {
    changed = false;
    const inc = new Map(); for (const s of S.segs) { for (const id of [s.a, s.b]) { if (!inc.has(id)) inc.set(id, []); inc.get(id).push(s); } }
    const dead = new Set();
    for (const [id, list] of inc) {
      if (list.length !== 2) continue;
      const [s1, s2] = list; if (dead.has(s1.id) || dead.has(s2.id) || s1 === s2 || s1.type !== s2.type || s1.tunnel !== s2.tunnel || s1.bridge !== s2.bridge) continue;
      const o1 = s1.b === id ? s1.pts : s1.pts.slice().reverse(); // termina em id
      const o2 = s2.a === id ? s2.pts : s2.pts.slice().reverse(); // começa em id
      const d1 = [o1[o1.length - 1][0] - o1[o1.length - 2][0], o1[o1.length - 1][1] - o1[o1.length - 2][1]], d2 = [o2[1][0] - o2[0][0], o2[1][1] - o2[0][1]];
      if (Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) > 1e-6 || d1[0] * d2[0] + d1[1] * d2[1] <= 0) continue;
      const a = s1.b === id ? s1.a : s1.b, b = s2.a === id ? s2.b : s2.a; if (a === b) continue;
      s1.a = a; s1.b = b; s1.pts = [o1[0], o2[o2.length - 1]];
      dead.add(s2.id); changed = true;
    }
    if (dead.size) S.segs = S.segs.filter(s => !dead.has(s.id));
  }
  pruneNodes();
}
// caminho em tiles (autoConnect) → segmentos de trilha
function streetsFromTiles(tiles, goal) {
  const all = goal >= 0 ? tiles.concat([goal]) : tiles;
  if (all.length === 1) { G.streets.loose.push([all[0], 1]); rasterAll(); return; }
  for (let i = 1; i < all.length; i++) {
    const a = all[i - 1], b = all[i];
    const pa = [a % MAP_W + 0.5, ((a / MAP_W) | 0) + 0.5], pb = [b % MAP_W + 0.5, ((b / MAP_W) | 0) + 0.5];
    const na = snapNode(pa[0], pa[1], 0.05) || newNode(pa[0], pa[1]), nb = snapNode(pb[0], pb[1], 0.05) || newNode(pb[0], pb[1]);
    makeSeg(na, nb, [pa, pb], 'trilha');
  }
  mergeChains(); rasterAll();
}

// ---------- grade fina de prédios ----------
function footFine(px, py, w, h) { return [Math.round(px * FINE), Math.round(py * FINE), w * FINE, h * FINE]; }
function stampFine(b, v) {
  const [fx, fy, fw, fh] = footFine(b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y, b.w, b.h);
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) if (finb(fx + i, fy + j)) { FG.bld[fidx(fx + i, fy + j)] = v; }
}
function rebuildFineBuildings() { FG.bld.fill(0); for (const b of G.buildings) stampFine(b, b.id); }
// tile (8 m) de um prédio em meia-posição: tiles cujo CENTRO cai dentro do prédio
function coarseOf(p) { return Math.ceil(p - 0.5); }
function fineCheck(px, py, w, h) {
  const [fx, fy, fw, fh] = footFine(px, py, w, h);
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    if (!finb(fx + i, fy + j)) return 'Fora do mapa';
    const f = fidx(fx + i, fy + j);
    if (FG.bld[f]) return 'Ocupado';
    if (FG.road[f]) return 'Via no local';
  }
  return null;
}

// ---------- zoneamento ----------
function zoneDef(code) { return DATA.roads.zones[code]; }
function updateNear() {
  if (FG.nearVer === G.roadVer) return;
  const N = FG.near; N.fill(255); const q = [];
  for (let f = 0; f < FW * FH; f++) { const c = FG.road[f]; if (c && c !== 4) { N[f] = 0; q.push(f); } }
  for (let qi = 0; qi < q.length; qi++) {
    const f = q[qi], d = N[f]; if (d >= 20) continue;
    const x = f % FW, y = (f / FW) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const nx = x + dx, ny = y + dy; if (!finb(nx, ny)) continue; const g = fidx(nx, ny); if (N[g] > d + 1) { N[g] = d + 1; q.push(g); } }
  }
  FG.nearVer = G.roadVer;
}
// pinta zona num círculo de raio r (células finas); code 0 apaga
function paintZone(wx, wy, code, r) {
  updateNear();
  const cx = Math.floor(wx * FINE), cy = Math.floor(wy * FINE); let n = 0;
  const depth = code ? zoneDef(code).depth * FINE : 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r) continue;
    const fx = cx + dx, fy = cy + dy; if (!finb(fx, fy)) continue; const f = fidx(fx, fy);
    if (!code) { if (G.zone[f]) { G.zone[f] = 0; n++; } continue; }
    if (FG.bld[f] || FG.road[f] || FG.near[f] > depth) continue;
    const t = G.terrain[idx(fx >> 1, fy >> 1)]; if (t === T.WATER || t === T.RUBBLE) continue;
    if (G.zone[f] !== code) { G.zone[f] = code; n++; }
  }
  if (n) G.zoneVer = (G.zoneVer || 0) + 1;
  return n;
}
function zoneStats() { const c = {}; for (let f = 0; f < FW * FH; f++) if (G.zone[f]) c[G.zone[f]] = (c[G.zone[f]] || 0) + 1; return c; }

// ---------- grade de quadras automática ----------
function streetGrid(x0, y0, x1, y1, bw, bh, type, opt) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  const xs = [], ys = [];
  for (let x = ax; x <= bx + 0.01; x += bw) xs.push(x); if (bx - xs[xs.length - 1] > 1.5) xs.push(bx);
  for (let y = ay; y <= by + 0.01; y += bh) ys.push(y); if (by - ys[ys.length - 1] > 1.5) ys.push(by);
  if (xs.length < 2 && ys.length < 2) return { ok: false, why: 'Área pequena demais' };
  // custo total antecipado
  let lines = [];
  for (const y of ys) lines.push([[xs[0], y], [xs[xs.length - 1], y]]);
  for (const x of xs) lines.push([[x, ys[0]], [x, ys[ys.length - 1]]]);
  // quadras irregulares: gira a grade (graus) ou segue a rua mais próxima ('auto')
  {
    const a0 = opt && opt.angle;
    let ang = 0;
    if (a0 === 'auto') { const s = segAt((ax + bx) / 2, (ay + by) / 2, 8); if (s && s.pts.length > 1) { const p0 = s.pts[0], p1 = s.pts[s.pts.length - 1]; ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); } }
    else ang = (+a0 || 0) * Math.PI / 180;
    if (ang) {
      const cx = (ax + bx) / 2, cy = (ay + by) / 2, co = Math.cos(ang), si = Math.sin(ang);
      const rot = p => [cx + (p[0] - cx) * co - (p[1] - cy) * si, cy + (p[0] - cx) * si + (p[1] - cy) * co];
      lines = lines.map(([p, q]) => [rot(p), rot(q)]);
    }
  }
  if (opt && opt.plan) { let n = 0; for (const [p, q] of lines) if (planStreet(p, q, null, type, false).ok) n++; return { ok: n > 0, why: 'Nenhuma via válida', n, plan: true }; }
  const total = {};
  for (const [p, q] of lines) { const c = streetCheck([p, q], type, false); if (!c.ok) return { ok: false, why: c.why }; for (const k in c.cost) total[k] = (total[k] || 0) + c.cost[k]; }
  if (!(opt && opt.free) && !canAfford(total)) return { ok: false, why: 'Materiais insuficientes: ' + Object.keys(total).map(k => `${total[k].toFixed(1)} ${RES[k].short}`).join(', ') };
  for (const [p, q] of lines) addStreet(p, q, null, type, opt);
  return { ok: true, cost: total, n: lines.length };
}

// ---------- plantas (planejar sem gastar) ----------
function planStreet(p0, p1, ctrl, type, tunnel) {
  const chk = streetCheck(samplePolyline(p0, ctrl, p1), type, tunnel);
  if (!chk.ok) return chk;
  G.plans.s.push({ p0, p1, ctrl, type, tunnel: !!tunnel }); return chk;
}
function planBuilding(type, px, py, rot) {
  const cp = canPlace(type, px, py, false, rot);
  if (!cp.ok) return cp;
  const d = B[type], w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h;
  if (G.plans.b.some(p => px < p.px + p.w && p.px < px + w && py < p.py + p.h && p.py < py + h)) return { ok: false, why: 'Sobrepõe outra planta' };
  G.plans.b.push({ type, px, py, rot, w, h }); return cp;
}
function planCost() {
  const c = {};
  for (const s of G.plans.s) { const k = streetCheck(samplePolyline(s.p0, s.ctrl, s.p1), s.type, s.tunnel); if (k.ok) for (const r in k.cost) c[r] = (c[r] || 0) + k.cost[r]; }
  for (const p of G.plans.b) { const k = scaledCost(p.type, false); if (!isPhysical(p.type, false)) for (const r in k) c[r] = (c[r] || 0) + k[r]; }
  return c;
}
function commitPlans() {
  let ok = 0, fail = 0; const why = [];
  for (const s of G.plans.s.splice(0)) { const r = addStreet(s.p0, s.p1, s.ctrl, s.type, { tunnel: s.tunnel }); if (r.ok) ok++; else { fail++; why.push(r.why); } }
  for (const p of G.plans.b.splice(0)) { const r = tryPlaceAt(p.type, p.px, p.py, p.rot, true); if (r) ok++; else { fail++; why.push(B[p.type].name); } }
  return { ok, fail, why };
}

// ---------- demolição em área ----------
function demolishArea(x0, y0, x1, y1) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  let nb = 0, ns = 0, np = 0;
  for (const b of G.buildings.slice()) { const px = b.px !== undefined ? b.px : b.x, py = b.py !== undefined ? b.py : b.y; if (px >= ax && py >= ay && px + b.w <= bx && py + b.h <= by && b.type !== 'prefeitura') { if (demolish(b) !== false) nb++; } }
  for (const s of G.streets.segs.slice()) if (s.pts.every(p => p[0] >= ax && p[0] <= bx && p[1] >= ay && p[1] <= by)) { removeSeg(s, true); ns++; }
  G.streets.loose = G.streets.loose.filter(([k]) => { const x = k % MAP_W, y = (k / MAP_W) | 0; const inside = x >= ax && x < bx && y >= ay && y < by; if (inside) ns++; return !inside; });
  const n0 = G.plans.b.length + G.plans.s.length;
  G.plans.b = G.plans.b.filter(p => !(p.px >= ax && p.py >= ay && p.px + p.w <= bx && p.py + p.h <= by));
  G.plans.s = G.plans.s.filter(s => !([s.p0, s.p1].every(p => p[0] >= ax && p[0] <= bx && p[1] >= ay && p[1] <= by)));
  np = n0 - G.plans.b.length - G.plans.s.length;
  if (ns) rasterAll();
  return { nb, ns, np };
}
