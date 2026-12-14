'use strict';
// =====================================================================
// FERROVIA E FRONTEIRA — Fase 6
// Trilhos (camada de tiles), estações de carga (armazéns ferroviários),
// estações de passageiros (integradas ao deslocamento), trens visíveis
// com sinalização por blocos, e alfândegas com importação física.
// =====================================================================

const RAIL_COST = { steel: 0.4, concrete: 0.2 };
const WAGON_CAP = 40, PASS_TRAIN_CAP = 300;
const TRAIN_SPEED = 9; // tiles/s em via
const TRAIN_DIESEL_PER_TILE = 0.0006;
const FREIGHT_TRAIN_COST = { steel: 50, money: 900 }, PASS_TRAIN_COST = { steel: 40, money: 800 }, METRO_TRAIN_COST = { steel: 30, money: 600 };

function ensureRail() {
  if (!G.rail || G.rail.length !== MAP_W * MAP_H) G.rail = new Uint8Array(MAP_W * MAP_H);
  G.trains = G.trains || []; G.caravans = G.caravans || [];
  if (G.railVer === undefined) G.railVer = 1;
}
function railTileOk(k) { return !G.bgrid[k] && G.terrain[k] !== T.RUBBLE; }
function placeRail(x, y, free) {
  if (!inb(x, y)) return false;
  const k = idx(x, y);
  if (G.rail[k] || !railTileOk(k)) return false;
  if (!free) {
    if (!G.explored[k]) return false;
    const m = G.terrain[k] === T.WATER ? 3 : 1;
    const c = { steel: RAIL_COST.steel * m, concrete: RAIL_COST.concrete * m };
    if (!canAfford(c)) return false; pay(c);
  }
  G.rail[k] = 1; G.railVer++;
  return true;
}
function removeRail(k) { if (G.rail[k]) { G.rail[k] = 0; G.railVer++; G.res.steel += RAIL_COST.steel * 0.4; } }

function railAccess(b) {
  if (b._raV === G.railVer && b._ra !== undefined) return b._ra;
  let acc = -1;
  for (let j = -1; j <= b.h && acc < 0; j++) for (let i = -1; i <= b.w && acc < 0; i++) {
    if (i >= 0 && i < b.w && j >= 0 && j < b.h) continue;
    const x = b.x + i, y = b.y + j; if (!inb(x, y)) continue;
    const k = idx(x, y); if (G.rail[k]) acc = k;
  }
  b._ra = acc; b._raV = G.railVer; return acc;
}
const RLCACHE = new Map(); let rlVer = -1;
function railPath(a, b) {
  if (a < 0 || b < 0) return null;
  if (rlVer !== G.railVer) { RLCACHE.clear(); rlVer = G.railVer; }
  const key = a * 100003 + b; if (RLCACHE.has(key)) return RLCACHE.get(key);
  if (a === b) { RLCACHE.set(key, [a]); return [a]; }
  const gen = ++RPF.gen; const q = [a]; RPF.stamp[a] = gen; RPF.came[a] = -1;
  let found = false;
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi]; if (cur === b) { found = true; break; }
    const cx = cur % MAP_W, cy = (cur / MAP_W) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = cy + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (!inb(nx, ny)) continue; const nk = idx(nx, ny);
      if (!G.rail[nk] || RPF.stamp[nk] === gen) continue;
      RPF.stamp[nk] = gen; RPF.came[nk] = cur; q.push(nk);
    }
  }
  let p = null; if (found) { p = []; let c = b; while (c !== -1) { p.push(c); c = RPF.came[c]; } p.reverse(); }
  RLCACHE.set(key, p); return p;
}

// ---------- Linhas ferroviárias ----------
function createRailLine(stationIds) {
  const st = stationIds.map(bById).filter(Boolean);
  if (st.length < 2) return 'Uma linha precisa de pelo menos 2 estações.';
  const pass = st.every(s => B[s.type].passenger), cargo = st.every(s => B[s.type].cargoStation);
  if (!pass && !cargo) return 'Não misture estações de carga e de passageiros na mesma linha.';
  if (st.some(s => railAccess(s) < 0)) return 'Alguma estação não encosta em trilho.';
  const l = { id: (G.nextLine = (G.nextLine || 0) + 1), name: (pass ? 'Trem ' : 'Carga ') + G.nextLine, color: LINE_COLORS[(G.nextLine + 3) % LINE_COLORS.length], stops: stationIds.slice(), rail: true, kind: pass ? 'pass' : 'carga', load: {}, load2: null, load3: null };
  const g = lineGeom(l);
  if (!g.ok) return 'As estações não estão ligadas por trilhos.';
  G.lines.push(l);
  addTrain(l);
  log(`${l.name} criada: ${st.length} estações, ${g.len} tiles de via.${cargo ? ' Defina no painel de cada estação o que o trem embarca ali.' : ''}`, 'good');
  return null;
}
function createMetroLine(stationIds) { // underground passenger line between metro stations (tunnelled, no rails needed)
  const st = stationIds.map(bById).filter(Boolean);
  if (st.length < 2) return 'Uma linha de metrô precisa de pelo menos 2 estações de metrô.';
  if (st.some(s => !B[s.type].passenger)) return 'O metrô só para em estações de metrô ou de passageiros.';
  const l = { id: (G.nextLine = (G.nextLine || 0) + 1), name: 'Metrô ' + G.nextLine, color: LINE_COLORS[(G.nextLine + 5) % LINE_COLORS.length], stops: stationIds.slice(), rail: true, kind: 'metro', load: {}, load2: null, load3: null };
  G.lines.push(l); l._geo = null;
  if (!addTrain(l)) { G.lines = G.lines.filter(x => x !== l); return 'Sem recursos para o primeiro trem do metrô (30 t aço, 600₴).'; }
  log(`${l.name} inaugurada: ${st.length} estações ligadas por túnel, trens elétricos de 400 lugares.`, 'good');
  return null;
}
function addTrain(l) {
  if (l.kind === 'metro') {
    if (!canAfford(METRO_TRAIN_COST)) { log('Recursos insuficientes para o trem do metrô (30 t aço, 600₴).', 'bad'); return false; }
    pay(METRO_TRAIN_COST);
    const s0 = bById(l.stops[0]); const n = G.trains.filter(t => t.line === l.id).length;
    G.trains.push({ id: (G.nextTrain = (G.nextTrain || 0) + 1), line: l.id, x: bcx(s0), y: bcy(s0), ang: 0, seg: (n + 1) % l.stops.length, path: null, pi: 0, wait: n * 3, cargo: {}, wagons: 0, trail: [], stalled: false, waitSig: 0, fuelAcc: 0, metro: true });
    return true;
  }
  const c = l.kind === 'pass' ? PASS_TRAIN_COST : FREIGHT_TRAIN_COST;
  if (!canAfford(c)) { log(`Recursos insuficientes para o trem (${c.steel} t aço, ${c.money}₴).`, 'bad'); return false; }
  pay(c);
  const s0 = bById(l.stops[0]); const a = railAccess(s0);
  const n = G.trains.filter(t => t.line === l.id).length;
  G.trains.push({ id: (G.nextTrain = (G.nextTrain || 0) + 1), line: l.id, x: a % MAP_W + 0.5, y: ((a / MAP_W) | 0) + 0.5, ang: 0, seg: n % l.stops.length, path: null, pi: 0, wait: n * 3, cargo: {}, wagons: l.kind === 'pass' ? 0 : 4, trail: [], stalled: false, waitSig: 0, fuelAcc: 0 });
  return true;
}
function removeTrain(l) { const i = G.trains.findIndex(t => t.line === l.id); if (i >= 0) { const t = G.trains[i]; for (const k in t.cargo) addRes(k, t.cargo[k]); G.trains.splice(i, 1); G.res.steel += 15; } }
function trainCap(t) { return t.wagons * WAGON_CAP; }
function trainLoad(t) { let s = 0; for (const k in t.cargo) s += t.cargo[k]; return s; }

// operação numa estação de carga: desembarca o que não é embarcado ali, depois embarca a lista da estação
function stationExchange(t, l, s) {
  const loadList = (l.load[s.id] || []);
  const cap0 = B[s.type].storage ? B[s.type].storage.cap : 400; // estação sem armazenagem própria usa buffer padrão
  for (const k of Object.keys(t.cargo)) {
    if (loadList.includes(k) || t.cargo[k] <= 0.01) continue;
    const space = Math.max(0, cap0 - storeUsed(s));
    const put = Math.min(space, t.cargo[k]);
    s.store[k] = (s.store[k] || 0) + put; RESRAW[k] = (RESRAW[k] || 0) + put;
    t.cargo[k] -= put; if (t.cargo[k] < 0.01) delete t.cargo[k];
    if (t.cargo[k] > 0 && G.time - (G.railFullLog || -9) > 1) { G.railFullLog = G.time; log(`Estação ${s.id} lotada: trem não conseguiu descarregar ${RES[k].name}.`, 'bad'); }
  }
  let free = trainCap(t) - trainLoad(t);
  for (const k of loadList) {
    if (free <= 0.5) break;
    const avail = (s.store[k] || 0) - (s.rsv[k] || 0);
    const q = Math.min(free, Math.max(0, avail));
    if (q <= 0.01) continue;
    takeLocal(s, k, q);
    t.cargo[k] = (t.cargo[k] || 0) + q; free -= q;
  }
}

// ---------- Movimento, sinalização por blocos ----------
function updateTrains(dt) {
  if (!G.trains || !G.trains.length) return;
  const noDiesel = RESRAW.diesel < 0.05;
  const occ = new Map();
  for (const t of G.trains) { const k = truckTile(t); occ.set(k, t.id); if (t.path) for (let i = t.pi; i < Math.min(t.path.length, t.pi + 2); i++) occ.set(t.path[i], t.id); }
  for (let i = G.trains.length - 1; i >= 0; i--) {
    const t = G.trains[i];
    const l = G.lines.find(x => x.id === t.line);
    if (!l) { for (const k in t.cargo) addRes(k, t.cargo[k]); G.trains.splice(i, 1); continue; }
    if (l.stops.some(id => !bById(id))) { l.stops = l.stops.filter(id => bById(id)); l._geo = null; if (l.stops.length < 2) { G.lines = G.lines.filter(x => x !== l); log(`${l.name} desativada: estações destruídas.`, 'bad'); continue; } t.seg = 0; t.path = null; }
    const g = lineGeom(l);
    t.stalled = l.kind === 'metro' ? !g.ok : (noDiesel || !g.ok); // metro trains are electric
    if (t.stalled) continue;
    if (t.wait > 0) { t.wait -= dt; continue; }
    if (l.kind === 'metro') { // tunnelled: straight between stations, no rails/signals
      const s = bById(l.stops[t.seg]);
      if (!s) { t.seg = (t.seg + 1) % l.stops.length; continue; }
      const dx = bcx(s) - t.x, dy = bcy(s) - t.y, d = Math.hypot(dx, dy);
      const step = Math.min(civTps(90) * dt, 3);
      if (d <= step + 0.3) { t.x = bcx(s); t.y = bcy(s); t.trail.unshift([t.x, t.y]); if (t.trail.length > 12) t.trail.length = 12; t.seg = (t.seg + 1) % l.stops.length; t.wait = gameHoursToRealSec(0.1); }
      else { t.x += dx / d * step; t.y += dy / d * step; t.ang = Math.atan2(dy, dx); }
      continue;
    }
    if (!t.path) {
      const target = railAccess(bById(l.stops[t.seg]));
      const from = G.rail[truckTile(t)] ? truckTile(t) : target;
      t.path = railPath(from, target); t.pi = 0;
      if (!t.path) { t.seg = (t.seg + 1) % l.stops.length; t.wait = gameHoursToRealSec(0.2); continue; }
    }
    if (t.pi >= t.path.length) {
      const s = bById(l.stops[t.seg]);
      if (s && l.kind === 'carga') stationExchange(t, l, s);
      t.path = null; t.seg = (t.seg + 1) % l.stops.length; t.wait = gameHoursToRealSec(0.15); continue;
    }
    const k = t.path[t.pi];
    if (!G.rail[k]) { t.path = null; continue; } // trilho destruído: recalcula
    const holder = occ.get(k);
    if (holder !== undefined && holder !== t.id) {
      t.waitSig += dt;
      if (t.waitSig < 10) continue;
      if (G.time - (G.sigLog || -9) > 2) { G.sigLog = G.time; log('Sinalização: trens bloqueados em via simples. Construa desvios ou via dupla.', 'bad'); }
      if (t.waitSig < 14) continue; // após espera longa o despachante libera a passagem
    }
    t.waitSig = 0;
    const tx = k % MAP_W + 0.5, ty = ((k / MAP_W) | 0) + 0.5;
    const dx = tx - t.x, dy = ty - t.y, d = Math.sqrt(dx * dx + dy * dy);
    // trem em tempo de jogo (80 km/h), com o mesmo teto visual dos caminhões; até 3 tiles por passo
    const step = Math.min(civTps(80) * (seasonIdx() === 3 ? 0.8 : 1) * dt, 3);
    if (d <= step) {
      t.trail.unshift([t.x, t.y]); if (t.trail.length > 12) t.trail.length = 12;
      t.x = tx; t.y = ty; t.pi++; t.fuelAcc += TRAIN_DIESEL_PER_TILE * (1 + trainLoad(t) / 200);
      occ.set(k, t.id);
    } else { t.x += dx / d * step; t.y += dy / d * step; t.ang = Math.atan2(dy, dx); }
    if (t.fuelAcc > 0.03) { G.res.diesel -= t.fuelAcc; t.fuelAcc = 0; }
  }
}

// ---------- Fronteira: alfândegas e caravanas ----------
function edgeOfFaction(fid) { const e = FACTIONS[fid].edge; return e === '?' ? 'W' : e; }
function edgePos(e) { return e === 'N' ? [MAP_W / 2, 0] : e === 'S' ? [MAP_W / 2, MAP_H - 1] : e === 'W' ? [0, MAP_H / 2] : [MAP_W - 1, MAP_H / 2]; }
function borderPost(fid) {
  const posts = G.buildings.filter(b => b.built && B[b.type].border);
  if (!posts.length) return null;
  const [ex, ey] = edgePos(edgeOfFaction(fid));
  return posts.sort((a, b) => dist(bcx(a), bcy(a), ex, ey) - dist(bcx(b), bcy(b), ex, ey))[0];
}
function nearBorder(x, y, w, h) { return x <= 8 || y <= 8 || x + w >= MAP_W - 8 || y + h >= MAP_H - 8; }
// chamado por doTrade ao comprar: a carga viaja até a alfândega
function deliverImport(fid, k, q) {
  const post = borderPost(fid);
  if (!post) { G.res[k] += q; return; }
  const [ex, ey] = edgePos(edgeOfFaction(fid));
  const travel = 0.3 + dist(ex, ey, bcx(post), bcy(post)) / 160;
  G.caravans.push({ fid, k, q, post: post.id, x0: ex, y0: ey, t0: G.time, arrive: G.time + travel });
}
function caravansHour() {
  if (!G.caravans || !G.caravans.length) return;
  for (let i = G.caravans.length - 1; i >= 0; i--) {
    const c = G.caravans[i];
    if (G.time < c.arrive) continue;
    G.caravans.splice(i, 1);
    const post = bById(c.post);
    // caravana interceptada se inimigos rondam a alfândega
    if (post && G.units.some(u => u.alive && u.side === 1 && dist(u.x, u.y, bcx(post), bcy(post)) < 10) && rng() < 0.5) {
      log(`Caravana de ${(FACTIONS[c.fid] || {}).short || 'comerciantes'} saqueada na estrada: perdemos ${c.q} de ${RES[c.k].name}.`, 'bad'); continue;
    }
    if (post) {
      const put = Math.min(c.q, Math.max(0, (B[post.type].storage ? B[post.type].storage.cap : 400) - storeUsed(post)));
      post.store[c.k] = (post.store[c.k] || 0) + put; RESRAW[c.k] = (RESRAW[c.k] || 0) + put;
      if (c.q - put > 0.01) addRes(c.k, c.q - put);
    } else addRes(c.k, c.q);
  }
}

// ---------- Renderização ----------
function drawRail() {
  if (!G.rail) return;
  const z = cam.z;
  const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(MAP_W - 1, Math.ceil(cam.x + cv.width / z)), y1 = Math.min(MAP_H - 1, Math.ceil(cam.y + cv.height / z));
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = Math.max(2, z * 0.42); ctx.beginPath();
  const seg = (sx, sy, ex, ey) => { ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (!G.rail[k]) continue;
    const [sx, sy] = w2s(x + 0.5, y + 0.5);
    if (x < MAP_W - 1 && G.rail[k + 1]) seg(sx, sy, sx + z, sy);
    if (y < MAP_H - 1 && G.rail[k + MAP_W]) seg(sx, sy, sx, sy + z);
    if (!(x > 0 && G.rail[k - 1]) && !(x < MAP_W - 1 && G.rail[k + 1]) && !(y > 0 && G.rail[k - MAP_W]) && !(y < MAP_H - 1 && G.rail[k + MAP_W])) seg(sx - 1, sy, sx + 1, sy);
  }
  ctx.stroke();
  ctx.strokeStyle = '#9aa0a4'; ctx.lineWidth = Math.max(1, z * 0.08); ctx.beginPath();
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (!G.rail[k]) continue;
    const [sx, sy] = w2s(x + 0.5, y + 0.5); const o = z * 0.13;
    if (x < MAP_W - 1 && G.rail[k + 1]) { seg(sx, sy - o, sx + z, sy - o); seg(sx, sy + o, sx + z, sy + o); }
    if (y < MAP_H - 1 && G.rail[k + MAP_W]) { seg(sx - o, sy, sx - o, sy + z); seg(sx + o, sy, sx + o, sy + z); }
  }
  ctx.stroke(); ctx.lineWidth = 1;
}
function drawTrains() {
  if (!G.trains) return;
  const z = cam.z, L = Math.max(9, z * 0.95), W = Math.max(5, z * 0.45);
  for (const t of G.trains) {
    const l = G.lines.find(x => x.id === t.line);
    const cars = [[t.x, t.y, t.ang]];
    const nW = l && l.kind === 'pass' ? 3 : t.wagons;
    for (let i = 0; i < nW; i++) { const p = t.trail[Math.min(t.trail.length - 1, i * 1 + 1)] || [t.x, t.y]; const q = t.trail[Math.min(t.trail.length - 1, i + 2)] || p; cars.push([p[0], p[1], Math.atan2(p[1] - q[1], p[0] - q[0]) || t.ang]); }
    cars.forEach((c, i) => {
      const [x, y] = w2s(c[0], c[1]);
      if (x < -30 || y < -30 || x > cv.width + 30 || y > cv.height + 30) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(c[2]);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 1, -W / 2 + 1, L, W);
      ctx.fillStyle = i === 0 ? '#7a2e24' : (l && (l.kind === 'pass' || l.kind === 'metro') ? (l.color || '#4f7a8c') : '#5a5a52'); ctx.fillRect(-L / 2, -W / 2, L - 1, W);
      if (i === 0) { ctx.fillStyle = '#d99b26'; ctx.fillRect(L / 2 - 3, -W / 2, 2, W); }
      else if (l && l.kind === 'carga') { const f = Math.min(1, trainLoad(t) / Math.max(1, trainCap(t))); ctx.fillStyle = '#2a2a2a'; ctx.fillRect(-L / 2 + 1, -W / 2 + 1, (L - 3) * f, W - 2); }
      ctx.restore();
    });
    if (t.stalled) { const [x, y] = w2s(t.x, t.y); ctx.fillStyle = '#d9533b'; ctx.fillRect(x - 2, y - W, 4, 3); }
  }
}
function drawCaravans() {
  if (!G.caravans) return;
  for (const c of G.caravans) {
    const post = bById(c.post); if (!post) continue;
    const f = clamp((G.time - c.t0) / Math.max(0.01, c.arrive - c.t0), 0, 1);
    const wx = c.x0 + (bcx(post) - c.x0) * f, wy = c.y0 + (bcy(post) - c.y0) * f;
    const [x, y] = w2s(wx, wy);
    ctx.fillStyle = FACTIONS[c.fid].color; ctx.fillRect(x - 4, y - 3, 8, 6); ctx.strokeStyle = '#111'; ctx.strokeRect(x - 4, y - 3, 8, 6);
  }
}

registerSystem({ name: 'ferrovia', phase: 'frame', order: 45, fn: updateTrains });
registerSystem({ name: 'fronteira', phase: 'hour', order: 20, fn: caravansHour });
