'use strict';
// =====================================================================
// REDES DE UTILIDADE — Fase 4
// Três camadas de tiles: energia (linhas), calor (tubulação), água (adutora).
// Componentes conectados por flood-fill; cada rede isolada tem seu balanço.
// Conexão de um edifício: algum tile da rede encostado no seu perímetro.
// Energia: consumidores também ligam via subestação conectada (raio SUB_R).
// =====================================================================

const NETS = ['power', 'heat', 'water'];
const SUB_R = 38;
const HEAT_DEMAND = b => { const d = B[b.type]; if (!d.heat) return 0; return d.housing ? d.housing / 250 * 4 : 3; };

function ensureNets() {
  if (!G.nets) G.nets = {};
  for (const n of NETS) if (!G.nets[n] || G.nets[n].length !== MAP_W * MAP_H) G.nets[n] = new Uint8Array(MAP_W * MAP_H);
  if (G.netVer === undefined) G.netVer = 1;
}
function netTileOk(n, k) {
  if (G.bgrid[k]) return false;
  const t = G.terrain[k];
  if (t === T.RUBBLE) return false;
  if (t === T.WATER && !NETWORKS[n].overWater && !G.road[k]) return false;
  return true;
}
function setNet(n, k, v) { G.nets[n][k] = v; G.netVer++; }
function placeNet(n, x, y, free) {
  if (!inb(x, y)) return false;
  const k = idx(x, y);
  if (G.nets[n][k] || !netTileOk(n, k)) return false;
  if (!G.explored[k] && !free) return false;
  if (!free) { const c = NETWORKS[n].cost; if (!canAfford(c)) return false; pay(c); }
  setNet(n, k, 1);
  return true;
}

// ---------- Componentes ----------
const COMP = {}; let compVer = -1;
function rebuildComponents() {
  if (compVer === G.netVer) return;
  for (const n of NETS) {
    const a = G.nets[n], c = COMP[n] && COMP[n].length === a.length ? COMP[n] : new Int32Array(a.length);
    c.fill(-1); let id = 0; const q = [];
    for (let s = 0; s < a.length; s++) {
      if (!a[s] || c[s] >= 0) continue;
      c[s] = id; q.length = 0; q.push(s);
      for (let qi = 0; qi < q.length; qi++) {
        const cur = q[qi], x = cur % MAP_W, y = (cur / MAP_W) | 0;
        if (x > 0 && a[cur - 1] && c[cur - 1] < 0) { c[cur - 1] = id; q.push(cur - 1); }
        if (x < MAP_W - 1 && a[cur + 1] && c[cur + 1] < 0) { c[cur + 1] = id; q.push(cur + 1); }
        if (y > 0 && a[cur - MAP_W] && c[cur - MAP_W] < 0) { c[cur - MAP_W] = id; q.push(cur - MAP_W); }
        if (y < MAP_H - 1 && a[cur + MAP_W] && c[cur + MAP_W] < 0) { c[cur + MAP_W] = id; q.push(cur + MAP_W); }
      }
      id++;
    }
    // usinas, subestações, caldeiras e estações de tratamento são nós: unem as linhas que encostam nelas
    const parent = Array.from({ length: id }, (_, i) => i);
    const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (const b of G.buildings) {
      if (!b.built) continue; const d = B[b.type];
      const node = n === 'power' ? (d.gen || d.substation) : n === 'heat' ? d.heatOut : d.water;
      if (!node) continue;
      let first = -1;
      for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
        if (i >= 0 && i < b.w && j >= 0 && j < b.h) continue;
        const x = b.x + i, y = b.y + j; if (!inb(x, y)) continue;
        const v = c[idx(x, y)]; if (v < 0) continue;
        if (first < 0) first = find(v); else parent[find(v)] = first;
      }
    }
    for (let k = 0; k < c.length; k++) if (c[k] >= 0) c[k] = find(c[k]);
    COMP[n] = c;
  }
  compVer = G.netVer;
}
// componente da rede n encostado no edifício (-1 = desconectado)
function bComp(b, n) {
  rebuildComponents();
  const c = COMP[n];
  for (let j = -1; j <= b.h; j++) for (let i = -1; i <= b.w; i++) {
    if (i >= 0 && i < b.w && j >= 0 && j < b.h) continue;
    const x = b.x + i, y = b.y + j; if (!inb(x, y)) continue;
    const v = c[idx(x, y)]; if (v >= 0) return v;
  }
  return -1;
}

// ---------- Balanço horário ----------
// Retorna gen/demand e define b.grid e b.powerRatio para cada edifício.
function powerBalance(genOf, demandOf) {
  rebuildComponents();
  const subs = G.buildings.filter(b => b.built && B[b.type].substation).map(s => ({ s, c: bComp(s, 'power') })).filter(x => x.c >= 0);
  const comps = {};
  let gen = 0, demand = 0;
  for (const b of G.buildings) {
    if (!b.built) { b.grid = -1; continue; }
    const d = B[b.type];
    if (!d.gen && !d.power) { b.grid = -1; continue; }
    let c = bComp(b, 'power');
    if (c < 0 && d.power) { let best = 1e9; for (const x of subs) { const dd = dist(bcx(x.s), bcy(x.s), bcx(b), bcy(b)); if (dd <= SUB_R && dd < best) { best = dd; c = x.c; } } }
    b.grid = c;
    if (c < 0) continue;
    const g = comps[c] || (comps[c] = { gen: 0, dem: 0 });
    if (d.gen) { const v = genOf(b); g.gen += v; gen += v; }
    if (d.power) { const v = demandOf(b); g.dem += v; demand += v; }
  }
  let grids = 0;
  for (const k in comps) { const g = comps[k]; g.ratio = g.dem > 0 ? Math.min(1, g.gen / g.dem) : 1; if (g.gen > 0 || g.dem > 0) grids++; }
  for (const b of G.buildings) b.powerRatio = b.grid >= 0 && comps[b.grid] ? comps[b.grid].ratio : 0;
  let unconnected = 0; for (const b of G.buildings) if (b.built && B[b.type].power && b.grid < 0) unconnected++;
  return { gen, demand, ratio: demand > 0 ? Math.min(1, gen / demand) : 1, grids, unconnected, comps };
}

function heatBalance() {
  rebuildComponents();
  const comps = {};
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    const c = (d.heatOut || d.heat) ? bComp(b, 'heat') : -1;
    b.heatGrid = c; if (c < 0) continue;
    const g = comps[c] || (comps[c] = { sup: 0, dem: 0 });
    if (d.heatOut) g.sup += d.heatOut * Math.min(1, b.eff + 0.1);
    if (d.heat) g.dem += HEAT_DEMAND(b);
  }
  let cap = 0, heated = 0;
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || !d.housing) continue;
    cap += d.housing;
    const g = b.heatGrid >= 0 ? comps[b.heatGrid] : null;
    const r = g && g.dem > 0 ? Math.min(1, g.sup / g.dem) : 0;
    b.heatRatio = d.heat ? r : 0;
    b.heated = d.heat && r >= 0.6 && !b.heatOff;
    heated += d.housing * (d.heat ? r : 0);
  }
  return { cov: cap ? heated / cap : 0, comps };
}

function waterBalance() {
  rebuildComponents();
  const comps = {};
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (!d.water && !d.housing) continue;
    const c = bComp(b, 'water'); b.waterGrid = c; if (c < 0) continue;
    const g = comps[c] || (comps[c] = { sup: 0, dem: 0 });
    if (d.water) g.sup += d.water * b.eff;
    if (d.housing) g.dem += b.residents || 0;
  }
  let served = 0;
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || !d.housing) continue;
    const g = b.waterGrid >= 0 ? comps[b.waterGrid] : null;
    const r = g && g.dem > 0 ? Math.min(1, g.sup / g.dem) : 0;
    b.watered = r; served += (b.residents || 0) * r;
  }
  G.waterServed = served;
  return served;
}

// ---------- Construção automática (QoL e cidade inicial) ----------
// Liga o edifício à rede n mais próxima (ou a um alvo) por BFS; paga o custo.
function netConnect(b, n, doPay, target) {
  ensureNets(); rebuildComponents();
  if (!target && bComp(b, n) >= 0) return 0;
  const gen = ++RPF.gen, q = [];
  const ring = (bb, f) => { for (let j = -1; j <= bb.h; j++) for (let i = -1; i <= bb.w; i++) { if (i >= 0 && i < bb.w && j >= 0 && j < bb.h) continue; const x = bb.x + i, y = bb.y + j; if (inb(x, y)) f(idx(x, y)); } };
  const goalSet = new Set(); if (target) ring(target, k => goalSet.add(k));
  ring(b, k => { if (netTileOk(n, k) || G.nets[n][k]) { RPF.stamp[k] = gen; RPF.came[k] = -1; q.push(k); } });
  let goal = -1;
  // alcance da busca: escala real (16 m/tile) — cobre a distância até o alvo com folga
  const span = target ? Math.max(60, Math.abs(bcx(target) - bcx(b)) + 25, Math.abs(bcy(target) - bcy(b)) + 25) : 120;
  for (let qi = 0; qi < q.length && qi < 400000; qi++) {
    const cur = q[qi];
    if (target ? goalSet.has(cur) : G.nets[n][cur]) { goal = cur; break; }
    const cx = cur % MAP_W, cy = (cur / MAP_W) | 0;
    if (Math.abs(cx - bcx(b)) > span || Math.abs(cy - bcy(b)) > span) continue;
    for (let d = 0; d < 4; d++) {
      const nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (!inb(nx, ny)) continue; const nk = idx(nx, ny);
      if (RPF.stamp[nk] === gen || !(netTileOk(n, nk) || G.nets[n][nk])) continue;
      RPF.stamp[nk] = gen; RPF.came[nk] = cur; q.push(nk);
    }
  }
  if (goal < 0) return -1;
  const tiles = []; let c = goal;
  while (c !== -1 && c !== undefined) { if (!G.nets[n][c]) tiles.push(c); c = RPF.came[c]; }
  if (doPay) {
    const cost = {}; for (const k in NETWORKS[n].cost) cost[k] = NETWORKS[n].cost[k] * tiles.length;
    if (!canAfford(cost)) return -2; pay(cost);
  }
  for (const k of tiles) G.nets[n][k] = 1;
  G.netVer++;
  return tiles.length;
}

// danos de explosão às redes
function netsBlast(x, y, r) {
  if (!G.nets) return;
  let hit = 0;
  for (let ty = Math.floor(y - r); ty <= y + r; ty++) for (let tx = Math.floor(x - r); tx <= x + r; tx++) {
    if (!inb(tx, ty) || dist(tx + 0.5, ty + 0.5, x, y) > r) continue;
    const k = idx(tx, ty);
    for (const n of NETS) if (G.nets[n][k] && rng() < 0.6) { G.nets[n][k] = 0; hit++; (G.netBroken || (G.netBroken = [])).push([n, k, G.time]); }
  }
  if (hit) { G.netVer++; if (G.time - (G.netHitLog || -9) > 0.5) { G.netHitLog = G.time; log('Explosão rompeu linhas/tubulações: verifique as redes de energia, calor e água.', 'bad'); } }
}

// manutenção: trechos rompidos por explosão são religados no dia seguinte (0,05 t de aço cada), longe de inimigos
const NET_FIX_STEEL = 0.05;
function repairNetsDay() {
  if (!G.netBroken || !G.netBroken.length) return;
  const foes = G.units.filter(u => u.alive && u.side === 1); // equipes não entram onde ainda há combate (20 tiles)
  let fixed = 0; const keep = [];
  for (const e of G.netBroken) {
    const x = e[1] % MAP_W, y = (e[1] / MAP_W) | 0;
    if (G.time - e[2] < 1 || (G.res.steel || 0) < NET_FIX_STEEL || foes.some(u => Math.abs(u.x - x) < 20 && Math.abs(u.y - y) < 20)) { keep.push(e); continue; }
    if (!G.nets[e[0]][e[1]]) { /* o cano já existia ali, inclusive sob prédio construído depois */ G.nets[e[0]][e[1]] = 1; G.res.steel -= NET_FIX_STEEL; fixed++; }
  }
  G.netBroken = keep;
  if (fixed) { G.netVer++; log(`Manutenção religou ${fixed} trecho(s) de linhas e tubulações rompidos.`, 'good'); }
}
registerSystem({ name: 'reparo_redes', phase: 'day', order: 12, fn: repairNetsDay });

// ---------- Renderização ----------
function drawNets(overlay) {
  if (!G.nets) return;
  const z = cam.z;
  const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(MAP_W - 1, Math.ceil(cam.x + cv.width / z)), y1 = Math.min(MAP_H - 1, Math.ceil(cam.y + cv.height / z));
  const draw = (n, off, width, alpha) => {
    const a = G.nets[n]; ctx.strokeStyle = hexA(NETWORKS[n].color, alpha); ctx.lineWidth = width; ctx.beginPath();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = idx(x, y); if (!a[k]) continue;
      const [sx, sy] = w2s(x + 0.5 + off, y + 0.5 + off);
      let any = false;
      if (x < MAP_W - 1 && a[k + 1]) { ctx.moveTo(sx, sy); ctx.lineTo(sx + z, sy); any = true; }
      if (y < MAP_H - 1 && a[k + MAP_W]) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + z); any = true; }
      if (!any) { ctx.moveTo(sx - 1, sy); ctx.lineTo(sx + 1, sy); }
    }
    ctx.stroke();
    if (n === 'power' && z >= 12) { ctx.fillStyle = '#3a3226'; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (a[idx(x, y)] && (x + y) % 3 === 0) { const [sx, sy] = w2s(x + 0.5 + off, y + 0.5 + off); ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3); } }
  };
  const ov = overlay === 'nets';
  draw('water', 0.18, Math.max(1, z * (ov ? 0.16 : 0.08)), ov ? 0.95 : 0.45);
  draw('heat', -0.18, Math.max(1.5, z * (ov ? 0.2 : 0.11)), ov ? 0.95 : 0.55);
  draw('power', 0, Math.max(1, z * (ov ? 0.1 : 0.05)), ov ? 1 : 0.6);
  ctx.lineWidth = 1;
  if (ov) {
    for (const b of G.buildings) {
      if (!b.built) continue; const d = B[b.type];
      const [x, y] = w2s(b.x, b.y);
      if (d.substation) { const [cx, cy] = w2s(bcx(b), bcy(b)); ctx.strokeStyle = 'rgba(232,210,122,0.5)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cy, SUB_R * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      const bad = (d.power && b.grid < 0) || (d.heat && b.heatGrid < 0) || (d.housing && !d.water && b.waterGrid < 0);
      if (bad) { ctx.strokeStyle = '#d9533b'; ctx.lineWidth = 2; ctx.strokeRect(x, y, b.w * z, b.h * z); ctx.lineWidth = 1; }
    }
  }
}

// Constrói gratuitamente as redes para os edifícios existentes (cidade inicial / saves antigos).
function bootstrapNets() {
  ensureNets();
  const built = G.buildings.filter(b => b.built);
  const gens = built.filter(b => B[b.type].gen && !B[b.type].solar);
  const subs = built.filter(b => B[b.type].substation);
  if (gens.length) {
    for (const s of subs) netConnect(s, 'power', false, gens[0]);
    for (const g of gens.slice(1)) netConnect(g, 'power', false);
    for (const b of built) {
      const d = B[b.type]; if (!d.power || d.gen) continue;
      if (!subs.some(s => dist(bcx(s), bcy(s), bcx(b), bcy(b)) <= SUB_R)) { if (netConnect(b, 'power', false) < 0) netConnect(b, 'power', false, gens[0]); }
    }
  }
  const chain = (n, isSrc, isUser) => {
    const srcs = built.filter(isSrc); if (!srcs.length) return;
    const s0 = srcs[0];
    const users = built.filter(isUser).sort((a, b) => dist(bcx(a), bcy(a), bcx(s0), bcy(s0)) - dist(bcx(b), bcy(b), bcx(s0), bcy(s0)));
    let any = G.nets[n].some(v => v);
    for (const u of users) { if (!any) { netConnect(u, n, false, s0); any = true; } else netConnect(u, n, false); }
    for (const s of srcs) netConnect(s, n, false);
  };
  chain('heat', b => B[b.type].heatOut, b => B[b.type].heat);
  chain('water', b => B[b.type].water, b => B[b.type].housing && b.type !== 'favela');
  G.needsNetBootstrap = false;
}
registerSystem({ name: 'redes', phase: 'hour', order: 5, fn: () => rebuildComponents() });
