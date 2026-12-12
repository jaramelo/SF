'use strict';
// =====================================================================
// LOGÍSTICA FÍSICA — Fase 1
// Estoques locais, armazéns, acesso viário, rotas por estrada,
// caminhões visíveis com despacho automático e esteiras transportadoras.
// =====================================================================

const CARGO_CLASS = { coal: 'granel', iron: 'granel', concrete: 'granel', fertilizer: 'granel', crude: 'liq', diesel: 'liq', nafta: 'liq' };
function cargoClass(k) { return CARGO_CLASS[k] || 'bau'; }
const CARGO_NAME = { granel: 'granel', liq: 'líquidos', bau: 'carga geral' };
const TRUCKS = {
  basc: { name: 'Basculante (granel)', cls: 'granel', cap: 22, cost: { steel: 6, money: 120 }, color: '#b8892f' },
  tanq: { name: 'Caminhão-Tanque (líquidos)', cls: 'liq', cap: 16, cost: { steel: 7, money: 140 }, color: '#aeb4b8' },
  bau: { name: 'Caminhão Baú (carga geral)', cls: 'bau', cap: 12, cost: { steel: 5, money: 120 }, color: '#6f7d4f' },
};
const MAX_TRUCKS_PER_OFFICE = 14;
const TRUCK_DIESEL_PER_TILE = 0.00012; // t
const LINK_RATE = 70;    // t/dia por esteira
const LINK_MAX = 30;     // tiles

// ---------- Estoque global = visão dos armazéns ----------
let RESRAW = null;
function makeResProxy(raw) {
  RESRAW = raw;
  return new Proxy(raw, {
    set(t, k, v) {
      if (k === 'money' || !(k in RES)) { t[k] = v; return true; }
      const d = v - (t[k] || 0);
      if (d > 1e-9) addRes(k, d); else if (d < -1e-9) takeRes(k, -d);
      return true;
    },
  });
}
function isStorage(b) { return b.built && !!B[b.type].storage; }
function storageAccepts(b, k) { const s = B[b.type].storage; return !!s && (s.accepts === '*' || s.accepts.includes(k)); }
function storeUsed(b) { let t = 0; for (const k in b.store) t += b.store[k]; return t; }
function storeIncoming(b) { let t = 0; for (const k in b.inc) t += Math.max(0, b.inc[k]); return t; }
function storeSpace(b) { return Math.max(0, B[b.type].storage.cap - storeUsed(b) - storeIncoming(b)); }
let _storCache = null, _storCacheArr = null;
function storages() { // cached while CITY isn't dirty: addRes/takeRes call this per resource per building
  if (_storCache && _storCacheArr === G.buildings && !G.dirtyB) return _storCache;
  _storCache = G.buildings.filter(isStorage); _storCacheArr = G.buildings;
  return _storCache;
}
function homePoint() { const p = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); return p ? [p.x + 1.5, p.y + 1.5] : [MAP_W / 2, MAP_H / 2]; }
function bcx(b) { return b.x + b.w / 2; } function bcy(b) { return b.y + b.h / 2; }

let overflowLogT = -99;
function addRes(k, q, x, y) {
  if (x === undefined) [x, y] = homePoint();
  const cands = storages().filter(b => storageAccepts(b, k)).sort((a, b) => sortStore(a, x, y) - sortStore(b, x, y));
  let left = q;
  for (const b of cands) {
    if (left <= 1e-6) break;
    const put = Math.min(left, Math.max(0, B[b.type].storage.cap - storeUsed(b)));
    if (put <= 0) continue;
    b.store[k] = (b.store[k] || 0) + put; left -= put;
  }
  const stored = q - left;
  RESRAW[k] = (RESRAW[k] || 0) + stored;
  if (cands.length && stored > 0) { // warn once per day per resource before storage silently destroys overflow
    const capT = cands.reduce((a, b) => a + B[b.type].storage.cap, 0), usedT = cands.reduce((a, b) => a + storeUsed(b), 0);
    const day = Math.floor(G.time);
    G._ovfWarn = G._ovfWarn || {};
    if (capT > 0 && usedT / capT > 0.9 && G._ovfWarn[k] !== day) { G._ovfWarn[k] = day; log(`Armazéns de ${RES[k].name} com ${Math.round(usedT / capT * 100)}% cheios: o excedente será perdido. Construa armazenagem.`, 'warn'); }
  }
  if (left > 0.5 && G.time - overflowLogT > 1) { overflowLogT = G.time; log(`Armazéns cheios: ${left.toFixed(1)} de ${RES[k].name} sem lugar — perdido. Construa armazenagem.`, 'bad'); }
  return stored;
}
function sortStore(b, x, y) { return dist(bcx(b), bcy(b), x, y) + (B[b.type].storage.want ? 500 : 0) + (b.type === 'prefeitura' ? 30 : 0); }
function takeRes(k, q, x, y) {
  if (x === undefined) [x, y] = homePoint();
  const cands = storages().filter(b => (b.store[k] || 0) > 0).sort((a, b) => sortStore(a, x, y) - sortStore(b, x, y));
  let left = q;
  for (const b of cands) {
    if (left <= 1e-6) break;
    const t = Math.min(left, b.store[k]);
    b.store[k] -= t; left -= t;
    if (b.store[k] < 1e-6) delete b.store[k];
  }
  const taken = q - left;
  RESRAW[k] = Math.max(0, (RESRAW[k] || 0) - taken);
  return taken;
}
function takeLocal(b, k, q) {
  const t = Math.min(q, b.store[k] || 0);
  if (t <= 0) return 0;
  b.store[k] -= t;
  if (isStorage(b)) RESRAW[k] = Math.max(0, (RESRAW[k] || 0) - t);
  return t;
}
function syncRes() {
  for (const k in RES) if (k !== 'money') RESRAW[k] = 0;
  for (const b of G.buildings) if (isStorage(b)) for (const k in b.store) RESRAW[k] = (RESRAW[k] || 0) + b.store[k];
}

// ---------- Buffers locais de produção ----------
function outOf(b) { const d = B[b.type]; return d.modes ? d.modes[b.mode].out : d.out; }
function bufCap(b, k) {
  const d = B[b.type];
  const r = (d.in && d.in[k]) || (d.boost && d.boost[k]);
  if (r) return Math.max(r * 4, Math.min(10, r * 15), 1);
  const o = outOf(b);
  if (o && o[k]) return Math.max(20, o[k] * 3);
  return 0;
}
function needsLogistics(b) { if (!b.built && b.need) return true; const d = B[b.type]; return !!(d.in || d.out || d.modes || d.storage || d.dispatch || d.boost); }

// ---------- Rede viária ----------
function setRoad(k, v) {
  if (G.streets) { G.streets.loose = G.streets.loose.filter(e => e[0] !== k); if (v) G.streets.loose.push([k, v]); rasterAll(); return; }
  G.road[k] = v; G.roadVer = (G.roadVer || 0) + 1; G.terrainDirty = true; }
function accessTile(b) {
  if (b._accV === G.roadVer && b._acc !== undefined) return b._acc;
  let acc = -1;
  // vias de acesso: tudo menos via expressa (4) e pedestres (5); aceita recuo de até 2 tiles (16 m)
  const tryT = (x, y) => { if (acc >= 0 || !inb(x, y)) return; const k = idx(x, y), r = G.road[k]; if (r && r !== 4 && r !== 5 && !G.bgrid[k]) acc = k; };
  for (let r = 1; r <= 2 && acc < 0; r++) {
    for (let i = 1 - r; i < b.w + r - 1; i++) tryT(b.x + i, b.y + b.h + r - 1);
    for (let j = 1 - r; j < b.h + r - 1; j++) { tryT(b.x + b.w + r - 1, b.y + j); tryT(b.x - r, b.y + j); }
    for (let i = 1 - r; i < b.w + r - 1; i++) tryT(b.x + i, b.y - r);
  }
  b._acc = acc; b._accV = G.roadVer;
  return acc;
}

const RPF = { g: new Float32Array(MAP_W * MAP_H), came: new Int32Array(MAP_W * MAP_H), stamp: new Uint32Array(MAP_W * MAP_H), closed: new Uint32Array(MAP_W * MAP_H), gen: 1 };
const RCACHE = new Map(); let rcacheVer = -1;
const ROAD_PATH_COST = { 1: 1.6, 2: 1, 3: 0.8, 4: 0.6, 5: 99 };
function roadCost(k) { return ROAD_PATH_COST[G.road[k]] || 1.6; }
function roadPath(a, b) {
  if (a < 0 || b < 0) return null;
  if (rcacheVer !== G.roadVer) { RCACHE.clear(); rcacheVer = G.roadVer; }
  const key = a * 100003 + b;
  if (RCACHE.has(key)) return RCACHE.get(key);
  if (a === b) { RCACHE.set(key, [a]); return [a]; }
  const gen = ++RPF.gen, tx = b % MAP_W, ty = (b / MAP_W) | 0;
  const heap = [];
  RPF.g[a] = 0; RPF.stamp[a] = gen; RPF.came[a] = -1;
  heapPush(heap, [0, a]);
  let found = false, n = 0;
  while (heap.length && n++ < 200000) {
    const [, cur] = heapPop(heap);
    if (RPF.closed[cur] === gen) continue;
    RPF.closed[cur] = gen;
    if (cur === b) { found = true; break; }
    const cx = cur % MAP_W, cy = (cur / MAP_W) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (!inb(nx, ny)) continue;
      const nk = idx(nx, ny);
      if (!G.road[nk] || G.road[nk] === 5 || (G.bgrid[nk] && nk !== b) || RPF.closed[nk] === gen) continue;
      const ng = RPF.g[cur] + roadCost(nk);
      if (RPF.stamp[nk] !== gen || ng < RPF.g[nk]) { RPF.stamp[nk] = gen; RPF.g[nk] = ng; RPF.came[nk] = cur; heapPush(heap, [ng + Math.abs(nx - tx) + Math.abs(ny - ty), nk]); }
    }
  }
  let path = null;
  if (found) { path = []; let c = b; while (c !== -1) { path.push(c); c = RPF.came[c]; } path.reverse(); }
  RCACHE.set(key, path);
  return path;
}

// Constrói estrada de terra do edifício até a malha existente.
function autoConnect(b, pay) {
  if (accessTile(b) >= 0) return 0;
  const gen = ++RPF.gen, q = [];
  const starts = [];
  for (let i = 0; i < b.w; i++) starts.push([b.x + i, b.y + b.h], [b.x + i, b.y - 1]);
  for (let j = 0; j < b.h; j++) starts.push([b.x - 1, b.y + j], [b.x + b.w, b.y + j]);
  const passable = k => !G.bgrid[k] && G.terrain[k] !== T.RUBBLE && (G.terrain[k] !== T.WATER || G.road[k]);
  for (const [x, y] of starts) { if (!inb(x, y)) continue; const k = idx(x, y); if (!passable(k)) continue; RPF.stamp[k] = gen; RPF.came[k] = -1; q.push(k); }
  let goal = -1;
  for (let qi = 0; qi < q.length && qi < 60000; qi++) {
    const cur = q[qi];
    if (G.road[cur]) { goal = cur; break; }
    const cx = cur % MAP_W, cy = (cur / MAP_W) | 0;
    if (Math.abs(cx - bcx(b)) > 90 || Math.abs(cy - bcy(b)) > 90) continue;
    for (let d = 0; d < 4; d++) {
      const nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (!inb(nx, ny)) continue; const nk = idx(nx, ny);
      if (RPF.stamp[nk] === gen || !passable(nk)) continue;
      RPF.stamp[nk] = gen; RPF.came[nk] = cur; q.push(nk);
    }
  }
  if (goal < 0) return -1;
  const tiles = []; let c = RPF.came[goal];
  while (c !== -1 && c !== undefined) { tiles.push(c); c = RPF.came[c]; }
  if (pay) { const cost = tiles.length * 0.1; if (G.res.concrete < cost) return -2; G.res.concrete -= cost; }
  if (G.streets) streetsFromTiles([goal].concat(tiles), -1);
  else { for (const k of tiles) G.road[k] = 1; G.roadVer = (G.roadVer || 0) + 1; G.terrainDirty = true; }
  return tiles.length;
}

// ---------- Caminhões ----------
function spawnTruck(office, type) {
  const a = accessTile(office);
  const k = a >= 0 ? a : idx(office.x, office.y + office.h);
  const t = { id: G.nextTruck = (G.nextTruck || 0) + 1, oid: office.id, type, x: k % MAP_W + 0.5, y: ((k / MAP_W) | 0) + 0.5, ang: 0, st: 'idle', path: null, pi: 0, job: null, cargo: 0, ck: null, t: 0, phase: null, idleT: 0, fuelAcc: 0 };
  G.trucks.push(t);
  return t;
}
function officeTrucks(o) { return G.trucks.filter(t => t.oid === o.id); }
function buyTruck(o, type) {
  if (officeTrucks(o).length >= MAX_TRUCKS_PER_OFFICE) { log('Garagem lotada.', 'bad'); return false; }
  const c = TRUCKS[type].cost;
  if (!canAfford(c)) { log('Recursos insuficientes para o caminhão.', 'bad'); return false; }
  pay(c); spawnTruck(o, type); log(`Novo ${TRUCKS[type].name} entregue ao escritório.`, 'good');
  return true;
}
function sellTruck(o, type) {
  const t = G.trucks.find(t => t.oid === o.id && t.type === type && t.st === 'idle');
  if (!t) { log('Nenhum caminhão desse tipo parado na garagem.', 'bad'); return; }
  G.trucks.splice(G.trucks.indexOf(t), 1); G.res.steel += TRUCKS[type].cost.steel * 0.4;
}

function releaseJob(t) {
  const j = t.job; if (!j) return;
  const s = bById(j.s), d = bById(j.d);
  if (s && !t.loaded) s.rsv[j.k] = Math.max(0, (s.rsv[j.k] || 0) - j.q);
  if (d) d.inc[j.k] = Math.max(0, (d.inc[j.k] || 0) - j.q);
  t.job = null; t.loaded = false;
}

function truckTile(t) { return idx(clamp(Math.floor(t.x), 0, MAP_W - 1), clamp(Math.floor(t.y), 0, MAP_H - 1)); }
function sendTruck(t, target, phase) {
  const from = truckTile(t);
  const p = roadPath(G.road[from] ? from : nearestRoad(from), target);
  if (!p) return false;
  t.path = p; t.pi = 0; t.st = 'go'; t.phase = phase;
  return true;
}
function nearestRoad(k) {
  const x = k % MAP_W, y = (k / MAP_W) | 0;
  for (let r = 1; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (!inb(x + dx, y + dy)) continue; const n = idx(x + dx, y + dy); if (G.road[n] && G.road[n] !== 5 && !G.bgrid[n]) return n; }
  return k;
}
// Veículos civis andam em TEMPO DE JOGO: uma viagem de 2 km a 50 km/h leva ~3 minutos de jogo,
// não horas. Como isso daria centenas de tiles por segundo, há um teto visual (CIV_CAP) que
// mantém a proporção entre os tipos de via; mesmo no teto, a viagem dura minutos de jogo.
const CIV_KMH = { 1: 30, 2: 50, 3: 70, 4: 90, 5: 12 }, CIV_CAP = 60;
function gameTps(kmh) { return kmh * 1000 / TILE_M * realSecToDays(1) * 24; } // tiles por segundo real
function civScale() { return Math.min(1, CIV_CAP / gameTps(90)); }
function civTps(kmh) { return gameTps(kmh) * civScale(); }
function gameHoursToRealSec(h) { return h / 24 / realSecToDays(1); }
function truckSpeed(k) {
  const r = G.road[k];
  if (!r) return civTps(15);
  let v = civTps(CIV_KMH[r] || 50);
  const s = seasonIdx();
  if (r === 1 && (s === 0 || G.rain)) v *= 0.5;
  if (s === 3) v *= r === 1 ? 0.6 : 0.85;
  return v;
}

// ---------- Zonas de perigo ----------
let dangerList = [];
function refreshDanger() { dangerList = G.units.filter(e => e.alive && e.side === 1 && e.kind !== 'drone' && e.seen0).map(e => [e.x, e.y]); }
function inDanger(x, y, r) { r = r || 9; for (const [ex, ey] of dangerList) if (Math.abs(ex - x) < r && Math.abs(ey - y) < r && dist(ex, ey, x, y) < r) return true; return false; }
function bDanger(b) { return inDanger(bcx(b), bcy(b), 10); }
let dangerLogT = -99;

// ---------- Despacho automático ----------
let dispatchT = 0;
function buildDemands() {
  const dem = [], off = [];
  for (const b of G.buildings) {
    if (!b.built && b.need && accessTile(b) >= 0) { // canteiros de obra
      for (const k in b.need) {
        const def = b.need[k] - (b.store[k] || 0) - (b.inc[k] || 0);
        if (def > 0.02) dem.push({ b, k, def, urg: 0.75, site: true });
      }
      continue;
    }
    if (!b.built || b.priority === 0 || accessTile(b) < 0) continue;
    const d = B[b.type];
    const ins = Object.assign({}, d.in || {}, d.boost || {});
    for (const k in ins) {
      const cap = bufCap(b, k), have = (b.store[k] || 0) + (b.inc[k] || 0);
      const def = cap * 0.85 - have;
      if (def > Math.min(4, cap * 0.25)) dem.push({ b, k, def, urg: 1 - have / cap + (d.boost && d.boost[k] ? -0.4 : 0) });
    }
    if (d.storage && d.storage.want) for (const k in d.storage.want) {
      const want = d.storage.want[k], have = (b.store[k] || 0) + (b.inc[k] || 0);
      if (want - have > 4) dem.push({ b, k, def: want - have, urg: 0.6 * (1 - have / want), store: true });
    }
    const o = outOf(b);
    if (o) for (const k in o) {
      const avail = (b.store[k] || 0) - (b.rsv[k] || 0);
      if (avail >= 3) off.push({ b, k, avail, full: (b.store[k] || 0) / bufCap(b, k) });
    }
  }
  return { dem, off };
}
function storageAvail(b, k) {
  let a = (b.store[k] || 0) - (b.rsv[k] || 0);
  const w = B[b.type].storage.want; if (w && w[k]) a -= w[k];
  return a;
}

// Reservas derivadas dos trabalhos ativos: nenhuma reserva órfã sobrevive.
function rebuildReservations() {
  for (const b of G.buildings) { b.rsv = {}; b.inc = {}; }
  for (const t of G.trucks) {
    const j = t.job; if (!j) continue;
    const s = bById(j.s), d = bById(j.d);
    if (s && !t.loaded) s.rsv[j.k] = (s.rsv[j.k] || 0) + j.q;
    if (d) d.inc[j.k] = (d.inc[j.k] || 0) + (t.loaded ? Math.min(j.q, t.cargo) : j.q);
  }
}

function dispatch() {
  const offices = G.buildings.filter(b => b.built && B[b.type].dispatch && b.priority > 0);
  if (!offices.length) return;
  refreshDanger();
  rebuildReservations();
  const { dem, off } = buildDemands();
  const stores = storages().filter(b => accessTile(b) >= 0);
  const lowDiesel = RESRAW.diesel < 0.05;
  for (const o of offices) {
    const R = B[o.type].radius, ox = bcx(o), oy = bcy(o);
    const inR = b => dist(bcx(b), bcy(b), ox, oy) <= R;
    const trucks = officeTrucks(o);
    const usable = Math.ceil(trucks.length * clamp(o.staff, 0, 1));
    let busy = trucks.filter(t => t.job).length;
    for (const t of trucks) {
      if (busy >= usable) break;
      if (t.job || (t.st !== 'idle' && t.st !== 'wait' && !(t.st === 'go' && t.phase === 'home'))) continue;
      if (lowDiesel && t.type !== 'tanq') continue;
      const cls = TRUCKS[t.type].cls, cap = TRUCKS[t.type].cap;
      const cands = [];
      for (const dm of dem) {
        if (dm.def <= (dm.site ? 0.02 : 0.5) || cargoClass(dm.k) !== cls || !inR(dm.b)) continue;
        let best = null, bd = 1e9;
        const srcs = []; // try the nearest REACHABLE source, not just the nearest on the map
        for (const of of off) if (of.k === dm.k && of.avail >= Math.min(3, dm.def) && of.b !== dm.b && inR(of.b)) srcs.push({ src: of.b, of, d: dist(bcx(of.b), bcy(of.b), bcx(dm.b), bcy(dm.b)) });
        for (const s of stores) if (s !== dm.b && !(dm.store && B[s.type].storage.want) && storageAvail(s, dm.k) >= Math.min(3, dm.def) - 1e-6 && inR(s)) srcs.push({ src: s, d: dist(bcx(s), bcy(s), bcx(dm.b), bcy(dm.b)) });
        srcs.sort((a, b) => a.d - b.d);
        for (const cand of srcs.slice(0, 3)) { if (roadPath(accessTile(cand.src), accessTile(dm.b))) { best = cand; bd = cand.d; break; } }
        if (!best && srcs.length) { best = srcs[0]; bd = srcs[0].d; }
        if (!best) continue;
        const travel = dist(t.x, t.y, bcx(best.src), bcy(best.src)) + bd;
        cands.push({ score: 60 + dm.urg * 100 - travel * 0.4, src: best.src, dst: dm.b, k: dm.k, dm, of: best.of });
      }
      for (const of of off) {
        if (of.avail < 3 || cargoClass(of.k) !== cls || !inR(of.b)) continue;
        let best = null, bd = 1e9;
        for (const s of stores) if (s !== of.b && storageAccepts(s, of.k) && storeSpace(s) >= 3 && inR(s)) { const d = dist(bcx(s), bcy(s), bcx(of.b), bcy(of.b)) + (B[s.type].storage.want ? 15 : 0) + (s.type === 'prefeitura' ? 40 : 0); if (d < bd) { bd = d; best = s; } }
        if (!best) continue;
        const travel = dist(t.x, t.y, bcx(of.b), bcy(of.b)) + bd;
        cands.push({ score: 15 + of.full * 70 - travel * 0.4, src: of.b, dst: best, k: of.k, of });
      }
      cands.sort((a, b) => b.score - a.score);
      for (const c of cands.slice(0, 6)) {
        if (dangerList.length && (bDanger(c.src) || bDanger(c.dst))) continue;
        const sa = accessTile(c.src), da = accessTile(c.dst);
        if (!roadPath(sa, da)) continue;
        const from = G.road[truckTile(t)] ? truckTile(t) : nearestRoad(truckTile(t));
        if (!roadPath(from, sa)) continue;
        const avail = c.of ? c.of.avail : storageAvail(c.src, c.k);
        let q = Math.min(cap, avail);
        if (c.dm) q = Math.min(q, c.dm.site ? c.dm.def : Math.max(c.dm.def, cap * 0.75));
        if (isStorage(c.dst) && !c.dm) q = Math.min(q, storeSpace(c.dst));
        if (q < (c.dm && c.dm.site ? Math.min(1, c.dm.def - 0.01) : 1) || q <= 0.01) continue;
        c.src.rsv[c.k] = (c.src.rsv[c.k] || 0) + q;
        c.dst.inc[c.k] = (c.dst.inc[c.k] || 0) + q;
        if (c.dm) c.dm.def -= q;
        if (c.of) c.of.avail -= q;
        t.job = { s: c.src.id, d: c.dst.id, k: c.k, q };
        t.loaded = false;
        sendTruck(t, sa, 'src');
        busy++;
        break;
      }
    }
  }
}

// ---------- Movimento e operação ----------
let ambushT = 0;
function updateTrucks(dt) {
  dispatchT -= dt; if (dispatchT <= 0) { dispatchT = 0.6; dispatch(); }
  const lowDiesel = RESRAW.diesel < 0.05;
  if (lowDiesel && G.trucks.length && G.time - (G.noDieselLogT || -99) > 2) { G.noDieselLogT = G.time; log('SEM DIESEL: a frota de caminhões está parada (só caminhões-tanque rodam). Poço+refinaria, usina Fischer-Tropsch ou compra da Comuna.', 'bad'); if (typeof uiAlert === 'function') uiAlert('FROTA SEM DIESEL'); }
  for (let i = G.trucks.length - 1; i >= 0; i--) {
    const t = G.trucks[i];
    const o = bById(t.oid);
    if (!o) { releaseJob(t); G.trucks.splice(i, 1); continue; }
    if (t.st === 'go') {
      if (lowDiesel && t.type !== 'tanq') { t.stalled = true; continue; }
      t.stalled = false;
      if (!t.path || t.pi >= t.path.length) { arrive(t, o); continue; }
      const k = t.path[t.pi];
      if (dangerList.length && t.phase !== 'home' && (t.pi & 3) === 0 && inDanger(t.x, t.y, 7)) {
        if (G.time - dangerLogT > 1) { dangerLogT = G.time; log('Comboio recuou: inimigos na rota. Rotas na zona de combate suspensas.', 'event'); }
        if (t.cargo > 0) redirectCargo(t, o); else failJob(t, o);
        continue;
      }
      if (!G.road[k] && t.pi > 0) { // estrada destruída: recalcula
        const goal = t.path[t.path.length - 1];
        if (!sendTruck(t, goal, t.phase)) { failJob(t, o); }
        continue;
      }
      // vários tiles por quadro quando a velocidade passa de 1 tile/passo
      let budget = truckSpeed(truckTile(t)) * dt;
      while (budget > 0 && t.pi < t.path.length) {
        const kk = t.path[t.pi]; if (!G.road[kk] && t.pi > 0) break;
        const tx = kk % MAP_W + 0.5, ty = ((kk / MAP_W) | 0) + 0.5;
        const dx = tx - t.x, dy = ty - t.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= budget) { t.x = tx; t.y = ty; t.pi++; t.fuelAcc += TRUCK_DIESEL_PER_TILE; budget -= d; if (d > 1e-6) t.ang = Math.atan2(dy, dx); }
        else { t.x += dx / d * budget; t.y += dy / d * budget; t.ang = Math.atan2(dy, dx); budget = 0; }
      }
      if (t.fuelAcc > 0.02) { G.res.diesel -= t.fuelAcc; t.fuelAcc = 0; }
    } else if (t.st === 'load' || t.st === 'unload') {
      t.t -= dt;
      if (t.t <= 0) (t.st === 'load' ? doLoad : doUnload)(t, o);
    } else if (t.st === 'wait') {
      t.idleT += dt;
      if (t.idleT > 3) { t.idleT = 0; if (!sendTruck(t, accessTile(o), 'home')) t.st = 'idle'; }
    }
  }
  // emboscadas a comboios
  ambushT -= dt;
  if (ambushT <= 0) {
    ambushT = 1;
    for (let i = G.trucks.length - 1; i >= 0; i--) {
      const t = G.trucks[i]; if (t.st !== 'go') continue;
      for (const e of G.units) {
        if (!e.alive || e.side !== 1 || e.kind === 'drone' || dist(e.x, e.y, t.x, t.y) > 5) continue;
        if (rng() < 0.12) {
          releaseJob(t); spawnBoom(t.x, t.y, 0.7); fxText(t.x, t.y - 0.5, 'COMBOIO EMBOSCADO', '#ff7a2f');
          log(`${TRUCKS[t.type].name} emboscado por ${FACTIONS[e.faction || 'bandos'].short}. Carga e veículo perdidos.`, 'bad');
          G.wrecks.push({ x: t.x, y: t.y, ang: t.ang, len: 6, wid: 2.4, cls: 'roda', t: 0, side: 0, mass: 3, burn: 20 });
          G.trucks.splice(i, 1);
        }
        break;
      }
    }
  }
}
function arrive(t, o) {
  if (t.phase === 'src') { t.st = 'load'; t.t = gameHoursToRealSec(0.25); } // carregar/descarregar: ~15 min de jogo
  else if (t.phase === 'dst') { t.st = 'unload'; t.t = gameHoursToRealSec(0.25); }
  else { t.st = 'idle'; t.path = null; }
}
function failJob(t, o) {
  releaseJob(t); t.cargo = 0; t.ck = null;
  if (!sendTruck(t, accessTile(o), 'home')) { const a = accessTile(o); if (a >= 0) { t.x = a % MAP_W + 0.5; t.y = ((a / MAP_W) | 0) + 0.5; } t.st = 'idle'; }
}
function doLoad(t, o) {
  const j = t.job; const s = j && bById(j.s);
  if (!s) { failJob(t, o); return; }
  s.rsv[j.k] = Math.max(0, (s.rsv[j.k] || 0) - j.q);
  const q = Math.min(j.q, s.store[j.k] || 0);
  takeLocal(s, j.k, q);
  t.loaded = true;
  if (q < Math.min(0.5, j.q * 0.9) || q <= 0.005) { failJob(t, o); return; }
  t.cargo = q; t.ck = j.k;
  const d = bById(j.d);
  if (!d || !sendTruck(t, accessTile(d), 'dst')) redirectCargo(t, o);
}
function spaceFor(b, k) {
  if (!b.built && b.need) return Math.max(0, (b.need[k] || 0) - (b.store[k] || 0));
  if (isStorage(b)) return storageAccepts(b, k) ? Math.max(0, B[b.type].storage.cap - storeUsed(b)) : 0;
  return Math.max(0, bufCap(b, k) * 1.1 - (b.store[k] || 0));
}
function doUnload(t, o) {
  const j = t.job; const d = j && bById(j.d);
  if (d) {
    d.inc[j.k] = Math.max(0, (d.inc[j.k] || 0) - j.q);
    const put = Math.min(t.cargo, spaceFor(d, t.ck));
    d.store[t.ck] = (d.store[t.ck] || 0) + put;
    if (isStorage(d)) RESRAW[t.ck] = (RESRAW[t.ck] || 0) + put;
    t.cargo -= put;
  }
  t.job = null; t.loaded = false;
  if (t.cargo > 0.05) { redirectCargo(t, o); return; }
  t.cargo = 0; t.ck = null; t.st = 'wait'; t.idleT = 0;
}
function redirectCargo(t, o) {
  const k = t.ck;
  t.job = null;
  const s = storages().filter(b => storageAccepts(b, k) && storeSpace(b) >= 1 && accessTile(b) >= 0).sort((a, b) => dist(bcx(a), bcy(a), t.x, t.y) - dist(bcx(b), bcy(b), t.x, t.y))[0];
  if (s) {
    const q = Math.min(t.cargo, storeSpace(s));
    s.inc[k] = (s.inc[k] || 0) + q;
    t.job = { s: -1, d: s.id, k, q }; t.loaded = true;
    if (sendTruck(t, accessTile(s), 'dst')) return;
    releaseJob(t);
  }
  log(`Sem destino para ${t.cargo.toFixed(1)} t de ${RES[k].name}: carga descartada.`, 'bad');
  t.cargo = 0; t.ck = null; t.job = null;
  if (!sendTruck(t, accessTile(o), 'home')) t.st = 'idle';
}

// ---------- Esteiras transportadoras ----------
function linkResource(a, b) {
  const ks = [];
  if (isStorage(a)) for (const k in a.store) ks.push(k); else { const o = outOf(a); if (o) for (const k in o) ks.push(k); }
  const accepts = k => isStorage(b) ? storageAccepts(b, k) : !!((B[b.type].in && B[b.type].in[k]) || (B[b.type].boost && B[b.type].boost[k]));
  return ks.find(accepts) || null;
}
function createLink(a, b) {
  if (a === b) return 'Escolha dois edifícios diferentes.';
  const len = Math.ceil(dist(bcx(a), bcy(a), bcx(b), bcy(b)));
  if (len > LINK_MAX) return `Distância ${len} tiles: o máximo para esteira/duto é ${LINK_MAX}.`;
  const k = linkResource(a, b);
  if (!k) return 'Nenhuma carga compatível entre esses edifícios.';
  if (G.links.some(l => l.a === a.id && l.b === b.id && l.k === k)) return 'Já existe esta ligação.';
  const cost = { steel: +(len * 0.6).toFixed(1) };
  if (!canAfford(cost)) return `Aço insuficiente (${cost.steel} t).`;
  pay(cost);
  G.links.push({ id: (G.nextLink = (G.nextLink || 0) + 1), a: a.id, b: b.id, k, len });
  log(`${cargoClass(k) === 'liq' ? 'Duto' : 'Esteira'} instalada: ${B[a.type].name} → ${B[b.type].name} (${RES[k].name}, ${LINK_RATE} t/dia).`, 'good');
  return null;
}
function removeLink(id) { const i = G.links.findIndex(l => l.id === id); if (i >= 0) { const l = G.links[i]; G.links.splice(i, 1); G.res.steel += l.len * 0.25; } }
function linksHour(h) {
  for (let i = G.links.length - 1; i >= 0; i--) {
    const l = G.links[i]; const a = bById(l.a), b = bById(l.b);
    if (!a || !b) { G.links.splice(i, 1); continue; }
    if (!a.built || !b.built) continue;
    const avail = isStorage(a) ? storageAvail(a, l.k) + ((B[a.type].storage.want || {})[l.k] || 0) * 0 : (a.store[l.k] || 0) - (a.rsv[l.k] || 0);
    const q = Math.min(LINK_RATE * h * Math.max(0.2, G.power.ratio), Math.max(0, avail), isStorage(b) ? storeSpace(b) : Math.max(0, bufCap(b, l.k) - (b.store[l.k] || 0) - (b.inc[l.k] || 0)));
    if (q <= 0.001) { l.flow = 0; continue; }
    takeLocal(a, l.k, q);
    b.store[l.k] = (b.store[l.k] || 0) + q;
    if (isStorage(b)) RESRAW[l.k] = (RESRAW[l.k] || 0) + q;
    l.flow = q / h;
  }
}

registerSystem({ name: 'logistica', phase: 'frame', order: 30, fn: updateTrucks });
