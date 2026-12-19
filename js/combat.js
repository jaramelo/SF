'use strict';
// =====================================================================
// COMBATE RTS: unidades, balística terminal, dano por componentes,
// pathfinding, visibilidade, logística de campo e IA de ataques.
// =====================================================================

const INF_SPEED = kmhToTps(18);
const RIFLE_RANGE = mToTiles(400), RPG_RANGE = mToTiles(300), KONKURS_RANGE = mToTiles(3000), FPV_RANGE = mToTiles(2500);
const JAM_RADIUS = mToTiles(150);
const SNIPER_RANGE = mToTiles(800), MORTAR_RANGE = mToTiles(3000);
const UID = new Map();
function uById(id) { return UID.get(id) || null; }

// ---------- Criação ----------
function spawnVehicle(bp, side, x, y, opts) {
  bp = cloneBP(bp);
  const st = computeBP(bp);
  const ch = CHASSIS[bp.chassis];
  const u = {
    id: G.nextUnit++, side, kind: 'veh', alive: true, bp, st, name: bp.name, cls: ch.cls, x, y,
    ang: side === 0 ? -Math.PI / 2 : Math.PI / 2, tAng: 0, hp: ch.hp, maxHp: ch.hp,
    comp: { mob: 1, eng: 1, sens: 1, wpn: 1 }, crew: ch.crew, maxCrew: ch.crew, fire: 0, fuel: ch.fuel, wear: 0,
    weapons: st.weaponList.map(w => ({ slot: w.slot, id: w.id, ammo: WEAPONS[w.id].mag, sel: Object.keys(WEAPONS[w.id].ammo)[0], cd: rnd(0, 1), dis: 0, tgt: null })),
    era: bp.mods.era ? 8 : 0, aps: bp.mods.aps ? 4 : 0, smoke: bp.mods.smoke ? 3 : 0,
    battery: bp.mods.battery ? 30 : 3, jamOn: !!bp.mods.jammer, silent: false, silentT: 0,
    compDmg: { f: 0, s: 0, r: 0, t: 0 }, vet: 0, kills: 0, order: null, path: null, pathI: 0, target: null,
    thinkT: rnd(0, 0.4), lastHit: -99, mobRepair: 0, flashT: 0, revealT: 0, moving: false, legPhase: 0, raid: null, faction: null,
  };
  u.tAng = u.ang;
  if (opts) Object.assign(u, opts);
  G.units.push(u); UID.set(u.id, u);
  return u;
}

function spawnInf(type, side, x, y, opts) {
  const d = INF[type];
  const u = {
    id: G.nextUnit++, side, kind: 'inf', type, alive: true, name: d.name, cls: 'inf', x, y, ang: 0,
    men: d.men, maxMen: d.men, acc: d.acc, morale: d.morale, supp: 0,
    rifleCd: rnd(0, 1), rpgCd: rnd(2, 5), rpgAmmo: d.rpg ? 6 : 0, atgmCd: 3, atgmAmmo: d.atgm ? 4 : 0, droneCd: 4, drones: d.fpv ? 8 : 0, kordCd: 0,
    exo: !!d.exo, merc: !!d.merc, penal: !!d.usesPrisoners, nvg: type !== 'milicia' && type !== 'penal',
    vet: 0, kills: 0, order: null, path: null, pathI: 0, target: null, thinkT: rnd(0, 0.4), flashT: 0, revealT: 0, moving: false, raid: null, faction: null,
  };
  if (opts) Object.assign(u, opts);
  if (u.fanatic) u.morale = 95;
  G.units.push(u); UID.set(u.id, u);
  return u;
}

function rebuildUID() { UID.clear(); for (const u of G.units) UID.set(u.id, u); }
// estado da facção (cria para facções novas em saves antigos)
function facState(f) { return G.factions[f] || (G.factions[f] = { rel: FACTIONS[f] ? FACTIONS[f].rel : -30, strength: 1, tribute: 0 }); }

function unitValue(u) { return u.kind === 'veh' ? u.st.total : u.kind === 'inf' ? u.maxMen * 0.6 : 0; }

function killUnit(u, silent, cookoff) {
  if (!u.alive) return;
  u.alive = false;
  if (u.kind === 'veh') {
    if (u.side === 1) captureParts(u);
    G.wrecks.push({ x: u.x, y: u.y, ang: u.ang, len: CHASSIS[u.bp.chassis].len, wid: CHASSIS[u.bp.chassis].wid, cls: u.cls, legs: CHASSIS[u.bp.chassis].legs, t: 0, side: u.side, mass: u.st.total, burn: cookoff ? 60 : 25 });
    if (u.side === 0) soldierCasualties(cookoff ? u.crew : Math.ceil(u.crew * 0.35), 'blindado');
    if (!silent) {
      fxText(u.x, u.y - 0.5, cookoff ? 'COOK-OFF!' : 'DESTRUÍDO', '#ff7a2f');
      log(`${u.side === 0 ? 'Perdemos' : 'Destruímos'} ${u.name}${cookoff ? ' — detonação do paiol, a torre voou' : ''}.`, u.side === 0 ? 'bad' : 'good');
    }
    if (cookoff) spawnBoom(u.x, u.y, 1.8, '#ffb347');
  } else if (u.kind === 'inf') {
    if (u.side === 0 && u.men > 0 && !u.merc && !u.penal) soldierCasualties(u.men);
    u.men = 0;
  }
  if (u.raid) u.raid.lost += unitValue(u);
  if (G.direct === u.id) exitDirect();
}

// ---------- Efeitos visuais ----------
function fxTracer(x1, y1, x2, y2, color, life) { G.fireCool = 8; G.fx.push({ type: 'tracer', x1, y1, x2, y2, color: color || '#ffd27a', t: 0, life: life || 0.12 }); }
function spawnBoom(x, y, r, color) { G.fx.push({ type: 'boom', x, y, r, color: color || '#ff9a3c', t: 0, life: 0.6 + r * 0.25 }); }
function fxText(x, y, txt, color) { G.fx.push({ type: 'text', x, y, txt, color: color || '#fff', t: 0, life: 1.6 }); }
function fxSpark(x, y) { G.fx.push({ type: 'spark', x, y, t: 0, life: 0.25 }); }

// ---------- Pathfinding (A* 8 direções) ----------
const PF = { g: new Float32Array(MAP_W * MAP_H), came: new Int32Array(MAP_W * MAP_H), stamp: new Uint32Array(MAP_W * MAP_H), closed: new Uint32Array(MAP_W * MAP_H), gen: 1 };
function tileCost(cls, k, side, amphib) {
  const bid = G.bgrid[k];
  if (bid) {
    const b = BIDX.get(bid); const d = b ? B[b.type] : null;
    if (d) {
      if (d.teeth) return cls === 'inf' ? 1.3 : side === 1 ? 22 : Infinity;
      if (side === 1) return d.wall ? 16 : 30;
      return Infinity;
    }
  }
  const t = G.terrain[k];
  if (G.road[k]) return ROAD_COST[cls];
  if (t === T.WATER) return amphib ? 3 : Infinity;
  return MOVE_COST[cls][t];
}
function heapPush(h, item) { h.push(item); let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function heapPop(h) { const top = h[0]; const last = h.pop(); if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } } return top; }

function findPath(u, tx, ty, maxNodes) {
  const cls = u.cls === 'inf' ? 'inf' : u.cls;
  const amphib = u.kind === 'veh' && CHASSIS[u.bp.chassis].amphib;
  const sx = clamp(Math.floor(u.x), 0, MAP_W - 1), sy = clamp(Math.floor(u.y), 0, MAP_H - 1);
  tx = clamp(Math.floor(tx), 0, MAP_W - 1); ty = clamp(Math.floor(ty), 0, MAP_H - 1);
  const gen = ++PF.gen;
  const wk = new Set(); for (const w of G.wrecks || []) if (w.mass > 10) wk.add(idx(clamp(Math.floor(w.x), 0, MAP_W - 1), clamp(Math.floor(w.y), 0, MAP_H - 1))); // wrecks slow movement through their tile
  const start = idx(sx, sy), goal = idx(tx, ty);
  const heap = [];
  PF.g[start] = 0; PF.stamp[start] = gen; PF.came[start] = -1;
  const hfun = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 0.55; };
  heapPush(heap, [hfun(sx, sy), start]);
  let best = start, bestH = hfun(sx, sy), n = 0;
  maxNodes = maxNodes || 20000;
  while (heap.length && n++ < maxNodes) {
    const [, cur] = heapPop(heap);
    if (PF.closed[cur] === gen) continue;
    PF.closed[cur] = gen;
    if (cur === goal) { best = cur; break; }
    const cx = cur % MAP_W, cy = (cur / MAP_W) | 0;
    const hh = hfun(cx, cy); if (hh < bestH) { bestH = hh; best = cur; }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy; if (!inb(nx, ny)) continue;
      const nk = idx(nx, ny);
      if (PF.closed[nk] === gen) continue;
      let c = nk === goal && G.bgrid[nk] ? 1 : tileCost(cls, nk, u.side, amphib);
      if (isFinite(c) && wk.has(nk)) c *= 6;
      if (!isFinite(c)) continue;
      if (dx && dy) { // sem cortar quinas
        if (!isFinite(tileCost(cls, idx(cx + dx, cy), u.side, amphib)) || !isFinite(tileCost(cls, idx(cx, cy + dy), u.side, amphib))) continue;
        c *= 1.414;
      }
      const ng = PF.g[cur] + c;
      if (PF.stamp[nk] !== gen || ng < PF.g[nk]) {
        PF.stamp[nk] = gen; PF.g[nk] = ng; PF.came[nk] = cur;
        heapPush(heap, [ng + hfun(nx, ny), nk]);
      }
    }
  }
  const path = [];
  let c = best, guard = 0;
  while (c !== -1 && c !== start && guard++ < 5000) { path.push([c % MAP_W + 0.5, ((c / MAP_W) | 0) + 0.5]); c = PF.came[c]; }
  path.reverse();
  return path;
}

// ---------- Ordens ----------
// Formações: posições relativas ao destino, orientadas na direção do deslocamento.
//  bloco = grade · linha = lado a lado (frente larga) · coluna = em fila (estradas) · cunha = ponta de lança
const FORMATIONS = ['bloco', 'linha', 'coluna', 'cunha'];
function formationSlots(units, x, y, form) {
  const n = units.length; if (!n) return [];
  let cx = 0, cy = 0; for (const u of units) { cx += u.x; cy += u.y; } cx /= n; cy /= n;
  let dx = x - cx, dy = y - cy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const px = -dy, py = dx, sp = units.some(u => u.kind === 'veh') ? 1.7 : 1.3;
  const pos = [];
  for (let i = 0; i < n; i++) {
    let a = 0, b = 0; // a = ao longo da frente (perpendicular), b = para trás
    if (form === 'linha') a = (i - (n - 1) / 2) * sp;
    else if (form === 'coluna') b = i * sp;
    else if (form === 'cunha') { const k = Math.ceil(i / 2); a = (i % 2 ? -1 : 1) * k * sp * 0.9; b = k * sp * 0.9; }
    else { const cols = Math.ceil(Math.sqrt(n)); a = (i % cols - (cols - 1) / 2) * sp; b = Math.floor(i / cols) * sp; }
    pos.push([x + px * a - dx * b, y + py * a - dy * b]);
  }
  // distribui sem cruzar: ordena unidades e vagas pela coordenada lateral (e pela distância, na coluna)
  const key = (qx, qy) => form === 'coluna' ? -((qx - x) * dx + (qy - y) * dy) : (qx - cx) * px + (qy - cy) * py;
  const us = units.slice().sort((p, q) => key(p.x, p.y) - key(q.x, q.y));
  const ps = pos.slice().sort((p, q) => key(p[0], p[1]) - key(q[0], q[1]));
  return us.map((u, i) => [u, ps[i]]);
}
function issueOrder(u, o) {
  u.order = o; u.target = null; u.tgtB = null; u.chasing = false;
  const p = o.type === 'patrol' ? o.pts[o.leg] : [o.x, o.y];
  u.path = findPath(u, p[0], p[1]); u.pathI = 0;
}
// opts: { queue: Shift (acrescenta destino), formation, patrol: [x0, y0] }
function orderMove(units, x, y, attackMove, opts) {
  opts = opts || {};
  const form = opts.formation || 'bloco';
  for (const [u, [tx, ty]] of formationSlots(units, x, y, form)) {
    const o = opts.patrol ? { type: 'patrol', pts: [[u.x, u.y], [tx, ty]], leg: 1 } : { type: attackMove ? 'amove' : 'move', x: tx, y: ty };
    const busy = u.order && (u.order.type === 'move' || u.order.type === 'amove') && u.path && u.pathI < u.path.length;
    if (opts.queue && busy && !opts.patrol) { u.queue = u.queue || []; if (u.queue.length < 3) u.queue.push(o); continue; } // max 3 queued destinations
    u.queue = [];
    issueOrder(u, o);
  }
}
function nextQueued(u) {
  if (!u.queue || !u.queue.length) { u.order = null; return; }
  issueOrder(u, u.queue.shift());
}
// recuar para o ponto de apoio mais próximo (oficina, depósito, quartel ou palácio)
function orderRetreat(units) {
  const safe = G.buildings.filter(b => b.built && (B[b.type].supply || B[b.type].barracks || b.type === 'prefeitura'));
  for (const u of units) {
    let best = null, bd = 1e9; for (const b of safe) { const d = dist(u.x, u.y, bcx(b), bcy(b)); if (d < bd) { bd = d; best = b; } }
    if (!best) continue;
    u.queue = []; issueOrder(u, { type: 'move', x: bcx(best) + rnd(-2, 2), y: best.y + best.h + 1 + rnd(0, 2) });
  }
}
function setStance(units, s) { for (const u of units) u.stance = s; }
const STANCE_NAME = { defensiva: 'defensiva (atira e sai ao encontro de invasores a até ~560 m do posto)', agressiva: 'agressiva (persegue até ~400 m)', segurar: 'segurar fogo' };
function unitKindKey(u) { return u.kind === 'veh' ? 'v:' + u.bp.name : 'i:' + u.type; }
function orderAttack(units, target) {
  for (const u of units) { u.order = { type: 'attack', id: target.id }; u.target = target.id; u.path = null; u.repathT = 0; }
}
// ---------- Geometria / visibilidade ----------
function smokeBlocks(ax, ay, bx, by) {
  for (const s of G.smokes) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    let t = ((s.x - ax) * dx + (s.y - ay) * dy) / L2; t = clamp(t, 0, 1);
    const px = ax + dx * t, py = ay + dy * t;
    if (dist(px, py, s.x, s.y) < s.r) return true;
  }
  return false;
}
function losBlocked(ax, ay, bx, by) { // buildings, dense forest and ridges block direct sight/fire past ~100 m
  const d = dist(ax, ay, bx, by); if (d < 6) return false;
  const steps = Math.min(40, Math.max(2, Math.floor(d / 1.5)));
  let blocked = 0;
  const h0 = G.height ? G.height[idx(clamp(Math.floor(ax), 0, MAP_W - 1), clamp(Math.floor(ay), 0, MAP_H - 1))] : 0;
  const h1 = G.height ? G.height[idx(clamp(Math.floor(bx), 0, MAP_W - 1), clamp(Math.floor(by), 0, MAP_H - 1))] : 0;
  const ridge = Math.min(h0, h1) + 30;
  for (let i = 1; i < steps; i++) {
    const t = i / steps, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    const xi = Math.floor(x), yi = Math.floor(y); if (!inb(xi, yi)) continue;
    const k = idx(xi, yi);
    if (G.bgrid[k] || G.terrain[k] === T.FOREST) blocked++;
    else if (G.height && G.height[k] > ridge) blocked++;
  }
  return blocked / steps > 0.35;
}
function inCover(u) {
  const x = Math.floor(u.x), y = Math.floor(u.y); if (!inb(x, y)) return false;
  const t = G.terrain[idx(x, y)];
  if (t === T.FOREST || t === T.RUBBLE) return true;
  for (const w of G.wrecks || []) if (w.mass > 10 && dist(w.x, w.y, u.x, u.y) < 1.6) return true; // burnt wrecks are cover too
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inb(x + dx, y + dy) && G.bgrid[idx(x + dx, y + dy)]) return true;
  return false;
}
function inBuilding(u) { const x = Math.floor(u.x), y = Math.floor(u.y); if (!inb(x, y)) return null; const id = G.bgrid[idx(x, y)]; return id ? BIDX.get(id) : null; }
function unitSight(u) {
  const n = nightLevel();
  if (u.kind === 'veh') {
    const sensDown = u.battery <= 0 && u.st.kW > CHASSIS[u.bp.chassis].crew * 0 + ENGINES[u.bp.engine].kWe;
    let day = u.st.sightDay, night = u.st.sightNight;
    if (sensDown) { day = 1500; night = 150; }
    let r = mToTiles(day * (1 - n) + night * n) * (0.35 + 0.65 * u.comp.sens);
    if (G.rain) r *= 0.8;
    return r;
  }
  const day = 1500, night = u.nvg ? 700 : 150;
  return mToTiles(day * (1 - n) + night * n) * (G.rain ? 0.8 : 1) * (inBuilding(u) ? 1.3 : 1); // rooftop vision when garrisoned
}
function isThermal(u) { return u.kind === 'veh' && u.st.thermal && u.comp.sens > 0.3 && u.battery > 0; }
function detectMult(target, observerThermal) {
  let m = 1;
  if (target.kind === 'veh') {
    m = target.st.detect;
    if (observerThermal && nightLevel() > 0.5) m *= Math.sqrt(target.st.heatSig) * 1.1;
    if (target.silent) m *= 0.5;
    if (target.moving) m *= 1.1;
  } else if (target.kind === 'inf') {
    m = 0.75 * (inCover(target) ? 0.6 * fortMul(target) : 1) * (target.moving ? 1.15 : 1) * (observerThermal ? 1.2 : 1);
  }
  if (target.flashT > 0) m *= 1.6;
  return m;
}
let visT = 0;
// A visão dos prédios só muda quando um prédio muda ou a luz do dia muda de faixa:
// fica em cache (VIS_B) e é copiada a cada atualização; só as unidades são marcadas de novo.
let VIS_B = null, VIS_SIG = '', VIS_G = null, VIS_UNITS = false;
function computeVisibility() {
  const V = G.visible;
  const n = nightLevel();
  const obs0 = [], obs1 = [];
  const mark = (A, cx, cy, r) => {
    r = Math.min(r, 34);
    const r2 = r * r, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(MAP_W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(MAP_H - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) { const dy = y + 0.5 - cy; for (let x = x0; x <= x1; x++) { const dx = x + 0.5 - cx; if (dx * dx + dy * dy <= r2) { const k = idx(x, y); A[k] = 1; G.explored[k] = 1; } } }
  };
  let built = 0, ids = 0;
  for (const b of G.buildings) if (b.built && !B[b.type].road) { built++; ids += b.id; }
  const nb = Math.round(n * 8), sig = G.buildings.length + ':' + built + ':' + ids + ':' + nb;
  const rebuild = sig !== VIS_SIG || VIS_G !== G || !VIS_B || VIS_B.length !== V.length;
  if (rebuild) { if (!VIS_B || VIS_B.length !== V.length) VIS_B = new Uint8Array(V.length); else VIS_B.fill(0); VIS_SIG = sig; VIS_G = G; }
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (d.road) continue;
    const r = (d.sight || 5) * (1 - 0.35 * nb / 8) + (d.tower ? 3 * nb / 8 : 0);
    const o = { x: b.x + b.w / 2, y: b.y + b.h / 2, sight: r, thermal: false };
    obs0.push(o); if (rebuild) mark(VIS_B, o.x, o.y, r);
  }
  V.set(VIS_B);
  for (const u of G.units) {
    if (!u.alive || u.kind === 'drone') continue;
    const s = unitSight(u);
    u._sight = s;
    if (u.side === 0) { obs0.push({ x: u.x, y: u.y, sight: s, thermal: isThermal(u) }); mark(V, u.x, u.y, s); }
    else obs1.push({ x: u.x, y: u.y, sight: s, thermal: isThermal(u) });
  }
  const sigint = G.cov.sigint > 0;
  for (const u of G.units) {
    if (!u.alive) continue;
    const list = u.side === 0 ? obs1 : obs0;
    let seen = false;
    if (u.side === 1 && (u.revealT > 0 || (sigint && u.jamOn))) seen = true;
    for (let i = 0; i < list.length && !seen; i++) {
      const o = list[i];
      const r = o.sight * detectMult(u, o.thermal);
      const dx = o.x - u.x, dy = o.y - u.y;
      if (dx * dx + dy * dy <= r * r && !smokeBlocks(o.x, o.y, u.x, u.y) && !losBlocked(o.x, o.y, u.x, u.y) && !(u.silent && Math.sqrt(dx * dx + dy * dy) > 6 && !o.thermal)) seen = true;
    }
    if (u.side === 1) u.seen0 = seen; else u.seen1 = seen;
  }
  if (rebuild || G.units.length || VIS_UNITS) fogDirty = true; // névoa só é redesenhada quando algo mudou
  VIS_UNITS = G.units.length > 0;
}

// ---------- Balística terminal ----------
function faceOf(target, sx, sy) {
  const a = Math.atan2(sy - target.y, sx - target.x);
  let rel = a - target.ang; while (rel > Math.PI) rel -= 2 * Math.PI; while (rel < -Math.PI) rel += 2 * Math.PI;
  const deg = Math.abs(rel) * 180 / Math.PI;
  if (deg < 45) return { face: 'f', off: deg };
  if (deg > 135) return { face: 'r', off: 180 - deg };
  return { face: 's', off: Math.abs(90 - deg) };
}

// Retorna 'pen' | 'nopen' | 'ricochet' | 'era' | 'aps'
function armorHit(t, sx, sy, ammo, distTiles, opts) {
  opts = opts || {};
  if (!t.alive) return 'none';
  const bp = t.bp, at = ARMOR_TYPES[bp.armorType];
  let fo = opts.top ? { face: 't', off: 0 } : faceOf(t, sx, sy);
  const thick = bp.armor[fo.face] * (t.side === 1 && G.evFlags.techLeak ? 1.2 : 1);
  const slope = fo.face === 'f' ? bp.slope.f : fo.face === 's' ? bp.slope.s : 0;
  const compound = Math.cos(slope * Math.PI / 180) * Math.cos(fo.off * Math.PI / 180);
  const angDeg = Math.acos(clamp(compound, -1, 1)) * 180 / Math.PI;
  t.lastHit = G.time;
  // APS / Shtora contra mísseis, RPG e drones
  if (opts.guided || opts.rocket) {
    if (t.aps > 0 && t.battery > 0 && rng() < 0.8) { t.aps--; spawnBoom(t.x + (sx - t.x) * 0.1, t.y + (sy - t.y) * 0.1, 0.4, '#9fd3ff'); fxText(t.x, t.y - 0.7, 'APS INTERCEPTOU', '#9fd3ff'); return 'aps'; }
  }
  if (ammo.kind === 'ke' && angDeg > 70) { fxSpark(t.x, t.y); fxText(t.x, t.y - 0.6, 'RICOCHETE', '#cfd6dc'); return 'ricochet'; }
  let mult = ammo.kind === 'ke' ? at.ke : ammo.kind === 'heat' ? at.heat : 1;
  let eff = thick * mult / Math.max(0.2, compound);
  if (bp.armorType === 'comp') eff *= 1 - 0.5 * Math.min(1, t.compDmg[fo.face]);
  let pen = ammo.pen;
  if (ammo.kind === 'ke') pen *= Math.max(0.55, 1 - (distTiles * TILE_M / RANGE_SCALE) / 9000);
  if (ammo.kind === 'heat' && t.era > 0 && fo.face !== 'r') {
    t.era--;
    spawnBoom(t.x, t.y, 0.5, '#ffe08a');
    for (const f of G.units) if (f.alive && f.side === t.side && f.kind === 'inf' && dist(f.x, f.y, t.x, t.y) < 1.1) { infCasualties(f, rndi(1, 2), null); fxText(f.x, f.y, 'ERA FERIU ALIADOS', '#ffb3a0'); }
    if (!ammo.tandem) pen *= 0.35; else pen *= 0.9;
  }
  if (ammo.kind === 'he') { pen = ammo.pen; }
  if (bp.armorType === 'comp') t.compDmg[fo.face] = Math.min(1, t.compDmg[fo.face] + 0.25);
  if (pen > eff) {
    penetrate(t, ammo, pen - eff, opts);
    return 'pen';
  }
  // não perfurou: spalling
  if (pen > eff * 0.6 && !bp.mods.spall && rng() < 0.4) {
    if (rng() < 0.5) { t.crew--; fxText(t.x, t.y - 0.6, 'SPALLING: tripulante ferido', '#ffb3a0'); if (t.side === 0) soldierCasualties(1); }
    else { t.comp.sens = Math.max(0, t.comp.sens - 0.4); fxText(t.x, t.y - 0.6, 'SPALLING: rádios/sensores', '#ffb3a0'); }
    if (t.crew <= 0) { killUnit(t); return 'pen'; }
  } else if (ammo.kind === 'he' && rng() < 0.25) { t.comp.sens = Math.max(0, t.comp.sens - 0.25); }
  if (ammo.kind !== 'he') fxSpark(t.x, t.y);
  return 'nopen';
}

function penetrate(t, ammo, over, opts) {
  const legs = t.cls === 'perna';
  t.hp -= 20 + over * 0.4 + (ammo.kind === 'he' ? ammo.bld * 0.1 : 0);
  if (opts && opts.harpoon && legs) { t.comp.mob = 0; fxText(t.x, t.y - 0.6, 'ARPÃO NA JUNTA!', '#ffd27a'); return; }
  const r = rng() * 100;
  const wMob = legs ? 34 : 22;
  let acc = 0;
  const precise = opts && opts.precise;
  if (r < (acc += wMob)) {
    t.comp.mob = 0; t.mobRepair = 0;
    fxText(t.x, t.y - 0.6, legs ? 'ATUADOR DA PERNA DESTRUÍDO' : 'LAGARTA/RODA: MOBILITY KILL', '#ffd27a');
  } else if (r < (acc += 18)) {
    t.comp.eng = 0; t.fire = 0.01; // engine destroyed: stops and burns
    fxText(t.x, t.y - 0.6, 'MOTOR DESTRUÍDO — INCÊNDIO', '#ff8a3a');
  } else if (r < (acc += 14)) {
    const w = pick(t.weapons); if (w) { w.dis = 30; fxText(t.x, t.y - 0.6, 'ARMA AVARIADA', '#ffd27a'); }
  } else if (r < (acc += 22 - (precise ? 8 : 0))) {
    const safe = TURRETS[t.bp.turret].crewSafe;
    if (rng() > safe) { t.crew--; if (t.side === 0) soldierCasualties(1); fxText(t.x, t.y - 0.6, 'TRIPULANTE ATINGIDO', '#ffb3a0'); }
    else fxText(t.x, t.y - 0.6, 'CÁPSULA BLINDADA SALVOU A TRIPULAÇÃO', '#9fd3ff');
  } else if (r < (acc += 12 + (precise ? 8 : 0))) {
    const volatile = t.weapons.some(w => WEAPONS[w.id].volatile && w.ammo > 0);
    if (volatile) { spawnExplosion(t.x, t.y, 3, { kind: 'he', pen: 60, inf: 8, blast: 3, bld: 300, thermo: true }, 2); killUnit(t, false, true); return; }
    if (t.bp.mods.blowout) { for (const w of t.weapons) w.ammo = Math.floor(w.ammo * 0.2); fxText(t.x, t.y - 0.6, 'PAINÉIS DE ALÍVIO: paiol ejetado', '#9fd3ff'); }
    else { killUnit(t, false, true); return; }
  } else {
    t.comp.sens = Math.max(0, t.comp.sens - 0.6); fxText(t.x, t.y - 0.6, 'ÓPTICA DESTRUÍDA', '#ffd27a');
  }
  if (t.crew <= 0) { fxText(t.x, t.y - 0.9, 'TRIPULAÇÃO ABATIDA', '#ffb3a0'); killUnit(t); return; }
  if (t.hp <= 0) killUnit(t);
}

function infCasualties(u, k, attacker) {
  if (!u.alive || k <= 0) return;
  if (INF[u.type] && INF[u.type].medic) k = Math.round(k * 0.85); // squad medic saves some of the hit
  if (k <= 0) return;
  k = Math.min(u.men, k);
  u.men -= k;
  u.morale = Math.max(0, u.morale - k * 7 * (u.fanatic ? 0.3 : 1));
  u.supp = Math.min(100, u.supp + 25 * k);
  if (u.side === 0 && !u.merc && !u.penal) soldierCasualties(k);
  if (u.raid) u.raid.lost += k * 0.6;
  if (attacker) attacker.kills += k * 0.25;
  if (u.men <= 0) { u.alive = false; if (u.raid) { } if (u.side === 0) log(`Esquadrão ${u.name} aniquilado.`, 'bad'); }
}

function spawnExplosion(x, y, r, ammo, side, attacker) {
  G.fireCool = 8;
  spawnBoom(x, y, r * 0.6, ammo.thermo ? '#ffcf5a' : '#ff9a3c');
  if (ammo.bld >= 80) netsBlast(x, y, r * 0.6);
  for (const u of G.units) {
    if (!u.alive || u.kind === 'drone') continue;
    const d = dist(u.x, u.y, x, y); if (d > r) continue;
    const fall = 1 - d / r;
    if (u.kind === 'inf') {
      let k = ammo.inf * fall * (inCover(u) && !ammo.thermo ? (inBuilding(u) ? 0.35 : 0.5) * fortMul(u) : 1) * (u.exo ? 0.5 : 1);
      k = Math.floor(k + rng());
      u.supp = Math.min(100, u.supp + 60 * fall);
      infCasualties(u, k, attacker);
    } else if (u.kind === 'veh') {
      if (d < Math.max(0.35, r * 0.25)) armorHit(u, x, y, { kind: 'he', pen: ammo.pen * (ammo.thermo ? 1.3 : 0.6), bld: ammo.bld, inf: 0 }, 0, { top: true });
      else if (rng() < 0.35 * fall) {
        if (ammo.bld >= 200 && rng() < 0.4) { u.comp.mob = Math.min(u.comp.mob, 0.4); fxText(u.x, u.y - 0.6, 'ESTILHAÇOS NAS LAGARTAS', '#ffd27a'); }
        else u.comp.sens = Math.max(0, u.comp.sens - 0.2);
        if (u.cls === 'roda' && u.bp.armor.s < 10 && rng() < 0.5) { u.hp -= ammo.bld * 0.15 * fall; if (u.hp <= 0) killUnit(u); }
      }
    }
  }
  const x0 = Math.floor(x - r), x1 = Math.ceil(x + r), y0 = Math.floor(y - r), y1 = Math.ceil(y + r);
  const hit = new Set();
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!inb(tx, ty)) continue; const b = buildingAt(tx, ty); if (!b || hit.has(b)) continue;
    const d = dist(tx + 0.5, ty + 0.5, x, y); if (d > r) continue;
    hit.add(b); damageBuilding(b, ammo.bld * (1 - d / r * 0.7), side);
  }
}

// ---------- Disparo ----------
function sizeFactor(t) {
  if (t.kind === 'inf') return 0.55 * (inCover(t) ? (inBuilding(t) ? 0.5 : 0.65) * fortMul(t) : 1);
  if (t.kind === 'bld') return 1.6;
  if (t.cls === 'perna') return 1.3;
  if (t.cls === 'roda') return 0.9;
  return t.st.height < 2.4 ? 0.9 : 1;
}
function hitChance(s, w, wd, t, d) {
  let p = (wd.acc || 0.5) * (1 - 0.55 * d / Math.max(1, weaponRange(wd)));
  if (s.kind === 'veh') {
    p *= 1 + s.st.fcs;
    if (s.moving) p *= d < 3 ? 0.8 : STABS[s.bp.stab].move;
    if (CHASSIS[s.bp.chassis].cls === 'perna' && wd.recoil && wd.recoil === CHASSIS[s.bp.chassis].recoil && !CHASSIS[s.bp.chassis].anchor) p *= 0.75;
    if (!s.st.thermal && nightLevel() > 0.5) p *= 0.75;
    if (s.comp.sens < 0.5) p *= 0.7;
  }
  p *= 1 + 0.08 * s.vet;
  if (typeof UI !== 'undefined' && s.side === 0 && UI.formation === 'linha') p *= 1.15;
  p *= sizeFactor(t);
  if (G.rain) p *= 0.9;
  return clamp(p, 0.03, 0.97);
}
function weaponRange(wd) { return wd.rangeTiles || mToTiles(wd.range); }

function pickAmmo(w, wd, t) {
  const keys = Object.keys(wd.ammo);
  if (keys.length === 1) return keys[0];
  if (t.kind === 'veh') return wd.ammo.AP ? 'AP' : keys[0];
  return wd.ammo.HE ? 'HE' : keys[0];
}
function weaponSuits(wd, t) {
  const best = Object.values(wd.ammo).reduce((a, b) => (b.pen > a.pen ? b : a));
  if (t.kind === 'veh') {
    const minArm = Math.min(t.bp.armor.s, t.bp.armor.r || t.bp.armor.s) * (t.bp.armorType === 'comp' ? 1.3 : 1);
    return best.pen > minArm * 0.6 || best.harpoon;
  }
  if (t.kind === 'inf') return Object.values(wd.ammo).some(a => a.inf >= 0.25) && !wd.guided;
  if (t.kind === 'bld') return Object.values(wd.ammo).some(a => a.bld >= 8);
  return false;
}

function fireWeapon(s, w, t, tx, ty, precise) {
  const wd = WEAPONS[w.id];
  const ammoKey = w.manual ? w.sel : pickAmmo(w, wd, t || { kind: 'bld' });
  w.sel = ammoKey;
  const ammo = wd.ammo[ammoKey];
  w.ammo--; w.cd = wd.rof * (0.9 + rng() * 0.2) * (s.crew < s.maxCrew ? 1.4 : 1);
  s.flashT = 1.5;
  const sx = s.x, sy = s.y;
  if (!t) { // tiro livre (comando direto, sem alvo)
    const d = dist(sx, sy, tx, ty);
    if (wd.indirect) { if (d < mToTiles(800)) return; G.shells.push({ x0: sx, y0: sy, tx: tx + rnd(-1, 1) * d * 0.02, ty: ty + rnd(-1, 1) * d * 0.02, t: 0, flight: 1.5 + d * 0.03, ammo, side: s.side, sid: s.id }); return; }
    fxTracer(sx, sy, tx, ty, ammo.kind === 'he' ? '#ffb070' : '#ffe9a0');
    if (ammo.blast > 0) spawnExplosion(tx, ty, ammo.blast, ammo, s.side, s);
    const b = buildingAt(Math.floor(tx), Math.floor(ty)); if (b) damageBuilding(b, ammo.bld, s.side);
    return;
  }
  const tpx = t.kind === 'bld' ? t.x : t.x, tpy = t.y;
  const d = dist(sx, sy, tpx, tpy);
  if (wd.indirect) {
    if (d < mToTiles(800)) return; // artillery cannot fire closer than ~800 m
    const spread = (1 - wd.acc) * 4.5 * (1 + d / 60);
    const n = wd.burst || 1;
    for (let i = 0; i < n; i++) G.shells.push({ x0: sx, y0: sy, tx: tpx + rnd(-spread, spread), ty: tpy + rnd(-spread, spread), t: -i * 0.35, flight: 1.4 + d * 0.035, ammo, side: s.side, sid: s.id });
    if (s.side === 1 && (G.cov.radar > 0 || G.units.some(u => u.side === 0 && u.alive && u.kind === 'veh' && u.bp.mods.radar))) { s.revealT = 25; if (!s._radarLogged) { s._radarLogged = true; log('Radar de contrabateria: posição da artilharia inimiga revelada!', 'event'); } }
    return;
  }
  if (wd.guided) {
    G.missiles.push({ x: sx, y: sy, tid: t.kind === 'bld' ? null : t.id, tx: tpx, ty: tpy, speed: wd.missileSpeed || 8, ammo, side: s.side, sid: s.id, life: 14, lock: 2, bld: t.kind === 'bld' ? t.b : null });
    if (t.kind === 'veh') reactToLaunch(t);
    return;
  }
  const p = hitChance(s, w, wd, t, d) * (precise ? 1.15 : 1);
  if (ammo.blast >= 1.5 && wd.rof >= 8) { // salvas de foguetes
    for (let i = 0; i < 6; i++) G.shells.push({ x0: sx, y0: sy, tx: tpx + rnd(-1.6, 1.6), ty: tpy + rnd(-1.6, 1.6), t: -i * 0.08, flight: 0.5 + d * 0.02, ammo: Object.assign({}, ammo, { inf: ammo.inf * 0.4, bld: ammo.bld * 0.35, blast: ammo.blast * 0.6 }), side: s.side, sid: s.id, rocket: true });
    return;
  }
  const hit = rng() < p;
  const ex = hit ? tpx + rnd(-0.15, 0.15) : tpx + rnd(-1.2, 1.2), ey = hit ? tpy + rnd(-0.15, 0.15) : tpy + rnd(-1.2, 1.2);
  fxTracer(sx, sy, ex, ey, ammo.kind === 'he' ? '#ffb070' : (wd.mag > 50 ? '#ffd27a' : '#fff3c0'), wd.mag > 50 ? 0.08 : 0.15);
  if (ammo.fire) fxTracer(sx, sy, ex, ey, '#ff6a00', 0.3);
  if (!hit) {
    // stray round: a miss can still hit a friendly standing at the beaten zone
    const ally = G.units.find(a2 => a2.alive && a2.side === s.side && a2 !== s && a2 !== t && dist(a2.x, a2.y, ex, ey) < 1.2);
    if (ally) { if (ally.kind === 'inf') { infCasualties(ally, 1, s); fxText(ally.x, ally.y - 0.6, 'FOGO AMIGO', '#ffb3a0'); } else if (ally.kind === 'veh') armorHit(ally, sx, sy, ammo, d); }
    if (ammo.blast > 0) spawnExplosion(ex, ey, ammo.blast * 0.8, ammo, s.side, s); return;
  }
  if (t.kind === 'inf') {
    let k = ammo.inf * rnd(0.6, 1.4) * (t.exo ? 0.5 : 1);
    if (ammo.blast > 0) { spawnExplosion(ex, ey, ammo.blast, ammo, s.side, s); return; }
    infCasualties(t, Math.floor(k + rng()), s);
  } else if (t.kind === 'veh') {
    const res = armorHit(t, sx, sy, ammo, d, { harpoon: ammo.harpoon, precise });
    if (res === 'pen' && !t.alive) { s.kills++; s.vet = Math.min(3, Math.floor(s.kills / 2)); }
    if (ammo.blast > 0) spawnExplosion(ex, ey, ammo.blast * 0.5, Object.assign({}, ammo, { pen: 0 }), s.side, s);
  } else if (t.kind === 'bld') {
    damageBuilding(t.b, ammo.bld, s.side);
    if (ammo.blast > 0) spawnExplosion(ex, ey, ammo.blast, ammo, s.side, s);
  }
}

function reactToLaunch(t) {
  if (!t.alive || t.smoke <= 0) return;
  const warned = t.st.thermal || t.bp.mods.shtora || t.bp.sensor === 'flir3' || t.bp.sensor === 'mastro';
  if (warned && rng() < (t.side === 0 ? 0.75 : 0.6)) popSmoke(t);
}
function popSmoke(u) {
  if (u.smoke <= 0) return false;
  u.smoke--;
  G.smokes.push({ x: u.x + Math.cos(u.ang) * 0.8, y: u.y + Math.sin(u.ang) * 0.8, r: 2.6, t: 0, life: 10 });
  fxText(u.x, u.y - 0.6, 'FUMAÇA MULTIESPECTRAL', '#cfd6dc');
  return true;
}

// ---------- Drones FPV ----------
function launchDrone(s, t) {
  if (s.side === 0) {
    if (G.res.electronics < 0.15 || G.res.explosives < 0.1) return false;
    G.res.electronics -= 0.15; G.res.explosives -= 0.1;
  } else { if (s.drones <= 0) return false; s.drones--; }
  const fiber = s.side === 1 ? rng() < (G.time > 40 ? 0.35 : 0.1) : !!G.fiberDrones;
  const D = INF[s.type] || {};
  G.drones.push({ x: s.x, y: s.y, tid: t.id, side: s.side, speed: D.droneSpeed || 3.2, life: D.droneLife || 18, pen: D.dronePen || 260, fiber, jamChecked: false, ang: 0 });
  return true;
}

// ---------- Ataques (raids) ----------
function scheduleRaids() {
  for (const f in G.factions) G.factions[f].strength += (1 - G.factions[f].strength) * 0.03;
  // aviso SIGINT
  for (const r of G.raids) if (!r.spawned && !r.warned && G.cov.sigint > 0 && r.day - G.time <= 2.5) {
    r.warned = true;
    log(`SIGINT: interceptamos rádio de ${FACTIONS[r.faction].short}. Ataque em ~${Math.max(1, Math.round(r.day - G.time))} dia(s) pelo ${({ N: 'norte', S: 'sul', E: 'leste', W: 'oeste' })[r.edge]}. Composição: ${r.preview}.`, 'event');
  }
  if (G.time < G.nextRaidDay || G.raids.some(r => !r.spawned)) return;
  const w = {};
  w.bandos = 3;
  if (G.time > 18 && G.factions.krivoy.rel < 25) w.krivoy = seasonIdx() >= 2 ? 3 : 1.4;
  if (G.time > 12 && G.factions.rionegro.rel < 5) w.rionegro = 2;
  if (G.time > 25 && G.factions.comuna.rel < -5) w.comuna = 2.2;
  if (G.time > 30 && G.factions.hanse.rel < -25) w.hanse = 1.2;
  // agressores sem Estado: tribos (mais no frio), gangues (favelas e moral baixa), PMC contratada por um vizinho hostil
  if (G.time > 14) w.tribos = 1 + (seasonIdx() === 3 ? 1 : 0);
  // gangues não são exército invasor: ficam no sistema de crime/polícia (G.gangs), não nas incursões.
  // Ataques à cidade vêm só de invasões de facções armadas.
  if (G.time > 30 && ['krivoy', 'rionegro', 'hanse'].some(f => G.factions[f] && G.factions[f].rel < -20)) w.pmc = 1;
  for (const f in w) if (facState(f).tribute > G.time || regionBlocksRaid(f)) delete w[f];
  for (const f in w) if (G.region && G.region.fac[f] && G.region.fac[f].hungry) w[f] *= 1.6;
  if (G.forceRaid && regionBlocksRaid(G.forceRaid)) G.forceRaid = null;
  let fid = G.forceRaid && w[G.forceRaid] !== undefined ? G.forceRaid : null;
  if (!fid && G.forceRaid) fid = G.forceRaid;
  G.forceRaid = null;
  if (!fid) { let tot = 0; for (const f in w) tot += w[f]; let r = rng() * tot; for (const f in w) { r -= w[f]; if (r <= 0) { fid = f; break; } } }
  if (!fid) fid = 'bandos';
  const s = Math.min(2.2, 0.7 + G.time / 36) * facState(fid).strength * (G.time < 30 ? clamp(0.4 + G.time / 75, 0.4, 1) : 1); // early raids start weaker; late escalation is capped so defense can keep up
  const edge = FACTIONS[fid].edge === '?' ? pick(['N', 'S', 'W']) : FACTIONS[fid].edge;
  const comp = raidComposition(fid, s);
  const lead = G.cov.sigint > 0 ? rnd(2.2, 3) : rnd(0.3, 1);
  G.raids.push({ faction: fid, s, edge, comp, day: G.time + lead, spawned: false, warned: false, units: [], lost: 0, value0: 0, preview: comp.map(c => c.n + '× ' + c.label).join(', ') });
  G.nextRaidDay = G.time + Math.max(6, rnd(9, 15) - G.time / 40);
}

function raidComposition(fid, s) {
  const C = [];
  const add = (kind, key, n, label, extra) => { if (n > 0) C.push({ kind, key, n, label, extra }); };
  switch (fid) {
    case 'bandos':
      add('veh', 'technical', 1 + Math.floor(s * 0.6), 'Technical'); add('veh', 'technicalRocket', s > 2 ? 1 : 0, 'Technical Foguetes');
      add('inf', 'milicia', 1 + Math.floor(s * 0.5), 'Bando armado'); break;
    case 'krivoy':
      add('veh', 'krivoyTank', 1 + Math.floor(s * 0.35), 'T-72 Krivoy'); add('veh', 'krivoyHeavy', s > 3.5 ? Math.floor((s - 2) / 2) : 0, 'Obj-640');
      add('veh', 'krivoyQuad', s > 2 ? 1 : 0, 'Quadrúpede M-80'); add('veh', 'krivoyArty', s > 2.6 ? 1 + Math.floor((s - 2.6) / 2) : 0, 'Obuseiro 152');
      add('inf', 'regulares', 1 + Math.floor(s * 0.4), 'Fuzileiros'); add('air', 'jato', s > 3 ? 1 : 0, 'Caça-bombardeiro Su-25'); break;
    case 'rionegro':
      add('veh', 'technical', 1 + Math.floor(s * 0.4), 'Technical'); add('veh', 'technicalATGM', Math.floor(s * 0.45), 'Technical ATGM');
      add('inf', 'fpv', 1 + Math.floor(s * 0.3), 'Operadores FPV'); add('inf', 'regulares', 1, 'Sicários'); break;
    case 'comuna':
      add('inf', 'milicia', 2 + Math.floor(s * 0.8), 'Fanáticos', { fanatic: true }); add('veh', 'comunaWalker', Math.floor(s * 0.4), 'Caminhante agrícola lança-chamas');
      add('inf', 'regulares', Math.floor(s * 0.3), 'Guarda da Fé', { fanatic: true }); add('veh', 'comunaMortar', Math.floor(s * 0.3), 'Picape armada'); break;
    case 'hanse':
      add('veh', 'hanseWalker', 1 + Math.floor(s * 0.3), 'PHCP-12 mercenário'); add('veh', 'hanseTank', s > 3 ? 1 : 0, 'Obj-640 turbina');
      add('inf', 'merc', 2, 'PMC'); break;
    case 'tribos':
      add('veh', 'technical', 1 + Math.floor(s * 0.5), 'Picape tribal'); add('inf', 'milicia', 2 + Math.floor(s * 0.7), 'Cavaleiros das estepes');
      add('inf', 'sniper', s > 2 ? 1 : 0, 'Caçadores'); break;
    case 'gangues':
      add('inf', 'milicia', 1 + Math.floor(s * 0.35), 'Gangue armada'); add('inf', 'regulares', s > 3 ? 1 : 0, 'Pistoleiros do cartel'); break;
    case 'pmc':
      add('inf', 'merc', 2 + Math.floor(s * 0.3), 'Contratados PMC'); add('inf', 'manpads', 1, 'Equipe MANPADS');
      add('veh', 'pmcShilka', 1, 'Picape AA ZU-23'); add('veh', 'hanseWalker', s > 2 ? 1 : 0, 'PHCP-12 alugado');
      add('air', 'helo', 1 + (s > 4 ? 1 : 0), 'Helicóptero de ataque'); break;
  }
  return C;
}

// Escala real: o mapa tem 8 km; atacantes surgem ~560 m além da área construída, numa frente larga.
function urbanBox() {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const b of G.buildings) { if (!b.built) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  if (x0 > x1) { x0 = CITY_C[0] - 20; x1 = CITY_C[0] + 20; y0 = CITY_C[1] - 20; y1 = CITY_C[1] + 20; }
  return { x0, y0, x1, y1 };
}
function edgePoint(edge, spread) {
  const U = urbanBox(), M = 35;
  for (let tries = 0; tries < 200; tries++) {
    let x, y;
    const f = spread / MAP_W + rnd(-0.06, 0.06); // posição ao longo da frente (0..1)
    if (edge === 'N') { x = U.x0 + (U.x1 - U.x0) * f; y = U.y0 - M - rnd(0, 6); } else if (edge === 'S') { x = U.x0 + (U.x1 - U.x0) * f; y = U.y1 + M + rnd(0, 6); }
    else if (edge === 'W') { x = U.x0 - M - rnd(0, 6); y = U.y0 + (U.y1 - U.y0) * f; } else { x = U.x1 + M + rnd(0, 6); y = U.y0 + (U.y1 - U.y0) * f; }
    x = clamp(x, 0.5, MAP_W - 0.5); y = clamp(y, 0.5, MAP_H - 0.5);
    const k = idx(Math.floor(x), Math.floor(y));
    if (G.terrain[k] !== T.WATER && G.terrain[k] !== T.RUBBLE && !G.bgrid[k]) return [x, y];
  }
  return [MAP_W / 2, 1];
}

function spawnRaid(r) {
  r.spawned = true;
  const spread = rnd(MAP_W * 0.3, MAP_W * 0.7);
  let enemyBP = ENEMY_BP;
  const inside = FACTIONS[r.faction] && FACTIONS[r.faction].inside;
  for (const c of r.comp) for (let i = 0; i < c.n; i++) {
    const [x, y] = inside ? insidePoint() : edgePoint(r.edge, spread);
    if (c.kind === 'air') { spawnAircraft(c.key, 1, r.edge, { raid: r, faction: r.faction, delay: 6 + i * 4 }); continue; }
    let u;
    if (c.kind === 'veh') u = spawnVehicle(enemyBP[c.key], 1, x, y, { faction: r.faction, raid: r });
    else u = spawnInf(c.key, 1, x, y, Object.assign({ faction: r.faction, raid: r }, c.extra || {}));
    if (u.kind === 'veh') { const U = urbanBox(); u.ang = Math.atan2((U.y0 + U.y1) / 2 - y, (U.x0 + U.x1) / 2 - x); u.tAng = u.ang; }
    u.home = r.edge;
    r.units.push(u); r.value0 += unitValue(u);
  }
  r.objective = pickRaidObjective(r);
  assignRaidRoles(r);
  log(`CONTATO! ${FACTIONS[r.faction].name} ataca pelo ${({ N: 'norte', S: 'sul', E: 'leste', W: 'oeste' })[r.edge]}!`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('ATAQUE: ' + FACTIONS[r.faction].short);
}

function pickRaidObjective(r, from) {
  const built = G.buildings.filter(b => b.built && !B[b.type].road && !B[b.type].wall && !B[b.type].teeth);
  if (!built.length) return null;
  const pref = built.find(b => b.type === 'prefeitura' && !b.owner);
  let cands;
  switch (r.faction) {
    case 'bandos': cands = built.filter(b => ['minaCarvao', 'minaFerro', 'fazenda', 'deposito', 'poco', 'gerador', 'eta'].includes(b.type)); break;
    case 'rionegro': cands = built.filter(b => ['oficina', 'deposito', 'eletronicos', 'farmaceutico'].includes(b.type)); break;
    case 'hanse': cands = built.filter(b => ['eletronicos', 'oficina', 'fundicao'].includes(b.type)); break;
    case 'comuna': cands = built.filter(b => ['fazenda', 'quimico', 'altoForno', 'refinaria', 'farmaceutico'].includes(b.type)); break;
    case 'tribos': cands = built.filter(b => B[b.type].seasonal || (B[b.type].storage && [].concat(B[b.type].storage.accepts || []).some(k => k === 'food' || k === 'diesel' || k === 'all' || k === '*'))); break;
    case 'gangues': cands = built.filter(b => B[b.type].shop || (B[b.type].storage && !B[b.type].supply)); break;
    case 'pmc': cands = built.filter(b => B[b.type].workshop || B[b.type].barracks || B[b.type].sigint || B[b.type].radar || B[b.type].airfield); break;
    default: cands = pref ? [pref] : [];
  }
  if (!cands || !cands.length) cands = pref ? [pref] : built;
  const ux = from ? from.x : (r.units[0] ? r.units[0].x : MAP_W / 2), uy = from ? from.y : (r.units[0] ? r.units[0].y : 0);
  cands.sort((a, b) => dist(a.x, a.y, ux, uy) - dist(b.x, b.y, ux, uy));
  return cands[0].id;
}

// Há combate no mapa? Ataque em curso, tropa em deslocamento ou unidade com alvo.
// Usado para desacelerar o relógio (tempo tático).
function combatActive() {
  if (!G) return false;
  if ((G.fireCool || 0) > 0) return true;
  if (G.aircraft && G.aircraft.some(a => !a.dead && !a.gone && a.state !== 'wait')) return true;
  if (G.units) for (const u of G.units) if (u.alive && !u.gone && u.side === 1 && u.seen0) return true;
  return false;
}

function updateRaids(dt) {
  for (const r of G.raids) {
    if (!r.spawned) {
      if (G.time >= r.day && ((r.faction !== 'bandos' && r.faction !== 'gangues') || isNight() || G.time > r.day + 1)) spawnRaid(r);
      continue;
    }
    r.units = r.units.filter(u => u.alive && !u.gone);
    const thr = { bandos: 0.35, rionegro: 0.5, krivoy: 0.62, comuna: 0.85, hanse: 0.45, tribos: 0.4, gangues: 0.3, pmc: 0.45 }[r.faction] || 0.6;
    if (!r.retreat && r.value0 > 0 && r.lost / r.value0 > thr) { r.retreat = true; log(`${FACTIONS[r.faction].short} está recuando!`, 'good'); }
    if (!r.retreat && G.time - r.day > 4) { r.retreat = true; log(`${FACTIONS[r.faction].short} sem suprimentos: a coluna se retira.`, 'good'); } // unidade sem rota não fica acampada para sempre
    if (r.units.length === 0) r.done = true;
  }
  for (const r of G.raids.filter(r => r.done)) {
    G.raids.splice(G.raids.indexOf(r), 1);
    if (!r.internal) {
      G.hist.raidsRepelled++;
      if (r.faction === 'krivoy') G.factions.krivoy.rel += 6; else facState(r.faction).rel -= 4;
      facState(r.faction).strength = Math.max(0.5, facState(r.faction).strength - 0.15);
      G.soc.morale += 3; G.soc.approval += 4; G.soc.loyalty += 3;
    }
    let salv = 0;
    for (const w of G.wrecks) if (!w.salvaged) { w.salvaged = true; salv += w.mass * 0.3; }
    G.res.steel += salv;
    log(`Ataque repelido. Equipes de engenharia rebocaram destroços: +${salv.toFixed(1)} t de aço recuperado.`, 'good');
  }
}


// ---------- papéis da incursão: assalto, flanco e cerco ----------
// Incursões com 4+ unidades mandam parte da força por um ponto de desvio lateral (flanco).
// Incursões grandes (força > 2,5 ou 8+ unidades) dividem-se em pinça dos dois lados (cerco).
function assignRaidRoles(r) {
  const us = r.units.filter(u => u.alive && !hasIndirect(u));
  const ob = bById(r.objective); if (!ob || us.length < 4 || (FACTIONS[r.faction] && FACTIONS[r.faction].inside)) return;
  let cx = 0, cy = 0; for (const u of us) { cx += u.x; cy += u.y; } cx /= us.length; cy /= us.length;
  const ox = bcx(ob), oy = bcy(ob), L = dist(cx, cy, ox, oy) || 1, dx = (ox - cx) / L, dy = (oy - cy) / L, px = -dy, py = dx;
  const pincer = r.s > 2.5 || us.length >= 8, sides = pincer ? [-1, 1] : [rng() < 0.5 ? -1 : 1];
  const nFlank = Math.floor(us.length * (pincer ? 0.5 : 0.3));
  const cand = us.slice().sort((a, b) => (a.kind === 'inf') - (b.kind === 'inf')); // blindados rápidos flanqueiam primeiro
  for (let i = 0; i < nFlank; i++) {
    const u = cand[i], side = sides[i % sides.length], off = (pincer ? 30 : 22) + rnd(-4, 4);
    const t = L * 0.55, wx = clamp(cx + dx * t + px * side * off, 1, MAP_W - 1), wy = clamp(cy + dy * t + py * side * off, 1, MAP_H - 1);
    u.wp = [wx, wy]; u.role = 'flanco';
  }
  for (const u of us) if (!u.role) u.role = 'assalto';
  r.tactic = pincer ? 'cerco' : 'flanco';
  if (G.cov && G.cov.sigint > 0) log(`SIGINT: ${FACTIONS[r.faction].short} ${pincer ? 'divide a força em pinça para cercar o objetivo' : 'manda um grupo pelo flanco'}.`, 'event');
}
// ponto de surgimento dentro da cidade (gangues): junto a uma favela ou moradia na periferia
function insidePoint() {
  const pool = G.buildings.filter(b => b.built && (b.type === 'favela' || B[b.type].housing));
  for (let t = 0; t < 40 && pool.length; t++) {
    const b = pool[Math.floor(rng() * pool.length)], x = clamp(bcx(b) + rnd(-4, 4), 1, MAP_W - 1), y = clamp(b.y + b.h + rnd(0.5, 3), 1, MAP_H - 1), k = idx(Math.floor(x), Math.floor(y));
    if (G.terrain[k] !== T.WATER && !G.bgrid[k]) return [x, y];
  }
  return edgePoint('S', MAP_W / 2);
}

// ---------- AVIAÇÃO E ANTIAÉREA ----------
// Aeronaves ficam em G.aircraft (fora de G.units): só armas antiaéreas, MANPADS e baterias as atingem.
const AIR = {
  helo: { name: 'Helicóptero de ataque Mi-24', hp: 60, speed: kmhToTps(110), flares: 2, ammo: 16, orbit: 75 },
  jato: { name: 'Caça-bombardeiro Su-25', hp: 50, speed: kmhToTps(240), flares: 3, bombs: 4 },
};
const AA_BATTERY_R = mToTiles(2500), MANPADS_R = mToTiles(4000), HELO_ATK_R = mToTiles(1500);
function edgeXY(edge, near) {
  const U = urbanBox(), cx = near ? near[0] : (U.x0 + U.x1) / 2, cy = near ? near[1] : (U.y0 + U.y1) / 2;
  return edge === 'N' ? [cx, 1] : edge === 'S' ? [cx, MAP_H - 1] : edge === 'W' ? [1, cy] : [MAP_W - 1, cy];
}
function spawnAircraft(type, side, edge, opts) {
  G.aircraft = G.aircraft || [];
  const A = AIR[type], o = opts || {};
  const home = o.home || edgeXY(edge || 'N');
  const a = { id: (G.nextAir = (G.nextAir || 0) + 1), type, side, x: home[0], y: home[1], ang: 0, hp: A.hp, maxHp: A.hp, state: o.delay ? 'wait' : 'in', wait: o.delay || 0, home, tx: o.tx, ty: o.ty, ammo: A.ammo || 0, bombs: A.bombs || 0, nuke: o.nuke || null, flares: A.flares, cd: 0, t: 0, raid: o.raid || null, faction: o.faction || null, dead: false, gone: false };
  G.aircraft.push(a);
  return a;
}
// alvo das aeronaves inimigas: objetivo da incursão ou o prédio mais valioso
function airTargetPoint(a) {
  if (a.tx !== undefined) return [a.tx, a.ty];
  const ob = a.raid && bById(a.raid.objective);
  const b = ob || G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  return b ? [bcx(b), bcy(b)] : [MAP_W / 2, MAP_H / 2];
}
function airHit(a, dmg, by) {
  if (a.dead) return;
  a.hp -= dmg; fxSpark(a.x, a.y);
  if (a.hp <= 0) {
    a.dead = true; spawnBoom(a.x, a.y, 1.4, '#ffb347');
    G.wrecks.push({ x: a.x, y: a.y, ang: a.ang, len: 1.4, wid: 1, cls: 'roda', t: 0, side: a.side, mass: 8, burn: 40 });
    log(a.side === 1 ? `${AIR[a.type].name} inimigo derrubado${by ? ' por ' + by : ''}!` : `Perdemos um ${AIR[a.type].name}${by ? ' (' + by + ')' : ''}.`, a.side === 1 ? 'good' : 'bad');
    if (a.side === 0 && G.air) G.air.lost = (G.air.lost || 0) + 1;
  } else if (a.hp < a.maxHp * 0.4 && a.state !== 'out') { a.state = 'out'; fxText(a.x, a.y - 0.8, 'AVARIADO — RETORNANDO', '#ffd27a'); }
}
// tenta enganar um míssil com flares
function airDodge(a) { if (a.flares > 0 && rng() < 0.5) { a.flares--; fxText(a.x, a.y - 0.6, 'FLARES', '#ffd27a'); return true; } return false; }
function updateAir(dt) {
  if (!G.aircraft || !G.aircraft.length) return;
  for (const a of G.aircraft) {
    if (a.dead || a.gone) continue;
    if (a.state === 'wait') { a.wait -= dt; if (a.wait <= 0) { a.state = 'in'; if (a.side === 1) { log(`${AIR[a.type].name} inimigo no espaço aéreo! Antiaérea e MANPADS podem derrubá-lo.`, 'bad'); if (typeof uiAlert === 'function') uiAlert('AERONAVE INIMIGA'); } } continue; }
    const A = AIR[a.type]; a.t += dt; a.cd -= dt;
    const [tx, ty] = a.state === 'out' ? a.home : airTargetPoint(a);
    const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
    if (a.type === 'helo') {
      if (a.state === 'in' && d < HELO_ATK_R * 0.6) a.state = 'atk';
      if (a.state === 'atk') {
        // orbita o alvo e dispara foguetes em unidades e prédios do outro lado
        const ang = Math.atan2(a.y - ty, a.x - tx) + 0.35 * dt;
        const r = HELO_ATK_R * 0.5, nx = tx + Math.cos(ang) * r, ny = ty + Math.sin(ang) * r;
        a.ang = Math.atan2(ny - a.y, nx - a.x); const st = Math.min(Math.hypot(nx - a.x, ny - a.y), A.speed * 0.5 * dt); a.x += Math.cos(a.ang) * st; a.y += Math.sin(a.ang) * st;
        if (a.cd <= 0 && a.ammo > 0) {
          let best = null, bd = HELO_ATK_R;
          for (const u of G.units) if (u.alive && u.side !== a.side && u.kind !== 'drone') { const du = dist(u.x, u.y, a.x, a.y); if (du < bd) { bd = du; best = u; } }
          const ammo = { kind: 'heat', pen: 350, inf: 1.2, blast: 0.6, bld: 35 };
          if (best) { a.cd = 2.5; a.ammo -= 2; fxTracer(a.x, a.y, best.x, best.y, '#ffb070', 0.15); if (best.kind === 'veh') armorHit(best, a.x, a.y, ammo, bd); else spawnExplosion(best.x + rnd(-0.5, 0.5), best.y + rnd(-0.5, 0.5), 0.9, ammo, a.side, null); }
          else { const b = buildingAt(Math.floor(tx), Math.floor(ty)); if (b) { a.cd = 3; a.ammo -= 2; fxTracer(a.x, a.y, tx, ty, '#ffb070', 0.15); damageBuilding(b, ammo.bld * 2, a.side); spawnBoom(tx + rnd(-1, 1), ty + rnd(-1, 1), 0.6); } }
        }
        if (a.ammo <= 0 || a.t > A.orbit) a.state = 'out';
      } else { a.ang = Math.atan2(dy, dx); const st = Math.min(d, A.speed * dt); a.x += dx / d * st; a.y += dy / d * st; }
    } else {
      // jato: passagem única; bombas sobre o alvo, depois segue reto e volta para casa
      a.ang = Math.atan2(dy, dx); const st = Math.min(d, A.speed * dt); a.x += dx / d * st; a.y += dy / d * st;
      if (a.state === 'in' && d < 1.5) {
        if (a.nuke) { nukeDetonate(tx, ty, a.nuke, a.side); a.nuke = null; }
        else for (let i = 0; i < a.bombs; i++) {
          const bx = tx + rnd(-2.2, 2.2), by = ty + rnd(-2.2, 2.2);
          G.shells.push({ x0: a.x, y0: a.y, tx: bx, ty: by, t: -i * 0.12, flight: 0.6, ammo: { kind: 'he', pen: 60, inf: 6, blast: 3.2, bld: 300 }, side: a.side, sid: 0 });
        }
        a.bombs = 0; a.state = 'out';
        if (a.side === 1) log(`${AIR[a.type].name} bombardeou a cidade!`, 'bad');
      }
    }
    if (a.state === 'out' && dist(a.x, a.y, a.home[0], a.home[1]) < 2) {
      a.gone = true;
      if (a.side === 0 && G.air) { G.air.out = Math.max(0, (G.air.out || 0) - 1); G.air.readyAt = G.time + realSecToDays(40); }
    }
  }
  antiAir(dt);
  G.aircraft = G.aircraft.filter(a => !a.dead && !a.gone);
}
// fogo antiaéreo: armas com "aa" em veículos, torres/baterias e equipes MANPADS
function antiAir(dt) {
  for (const a of G.aircraft) {
    if (a.dead || a.gone || a.state === 'wait') continue;
    const air = a.type === 'jato' ? 0.45 : 1; // jatos são mais difíceis de acertar
    for (const u of G.units) {
      if (!u.alive || u.side === a.side) continue;
      if (u.kind === 'veh' && u.crew > 0) {
        for (const w of u.weapons) {
          const wd = WEAPONS[w.id]; if (!wd.aa || w.ammo <= 0 || w.dis > 0) continue;
          const R = weaponRange(wd) * 1.1, d = dist(u.x, u.y, a.x, a.y); if (d > R) continue;
          w.ammo = Math.max(0, w.ammo - 0.6 * dt); if (rng() < 0.3 * dt * 4) fxTracer(u.x, u.y, a.x + rnd(-0.6, 0.6), a.y + rnd(-0.6, 0.6), '#ffe9a0', 0.08);
          if (rng() < wd.aa * 0.35 * air * dt * (1 - d / R * 0.5)) airHit(a, rnd(6, 14), WEAPONS[w.id].name.split(' ')[0]);
        }
      } else if (u.kind === 'inf' && INF[u.type] && INF[u.type].manpads && !u.routed) {
        if (u.manpadsAmmo === undefined) u.manpadsAmmo = 4;
        u.manpadsCd = (u.manpadsCd || 0) - dt;
        if (u.manpadsCd > 0 || u.manpadsAmmo <= 0) continue;
        const d = dist(u.x, u.y, a.x, a.y); if (d > MANPADS_R) continue;
        u.manpadsCd = 25; u.manpadsAmmo--; u.flashT = 2; fxTracer(u.x, u.y, a.x, a.y, '#ffffff', 0.35);
        if (!airDodge(a) && rng() < (a.type === 'jato' ? 0.45 : 0.6)) airHit(a, 45, 'MANPADS');
      }
    }
    // baterias antiaéreas e torres do jogador
    if (a.side === 1) for (const b of G.buildings) {
      const d0 = B[b.type]; if (!b.built || !(d0.aaBattery || d0.tower)) continue;
      const R = d0.aaBattery ? AA_BATTERY_R : mToTiles(1200), d = dist(bcx(b), bcy(b), a.x, a.y); if (d > R || (b.store.ammo || 0) < 0.003) continue;
      const sam = !!d0.sam;
      b.store.ammo = Math.max(0, b.store.ammo - dt / 300); if (rng() < 0.4 * dt * 4) fxTracer(bcx(b), bcy(b), a.x + rnd(-0.6, 0.6), a.y + rnd(-0.6, 0.6), '#ffe9a0', 0.08);
      if (rng() < (d0.aaBattery ? (sam ? 0.95 : 0.8) : 0.12) * 0.35 * air * dt * (1 - d / R * 0.5)) airHit(a, rnd(8, 16) * (sam ? 2 : 1), sam ? 'bateria SAM' : d0.aaBattery ? 'bateria ZU-23' : 'torre de guarda');
    }
  }
  // baterias também derrubam drones FPV
  for (const b of G.buildings) {
    if (!b.built || !B[b.type].aaBattery) continue;
    for (const dr of G.drones) if (dr.side === 1 && !dr.dead && dist(dr.x, dr.y, bcx(b), bcy(b)) < 10 && rng() < 0.6 * dt * 2) { dr.dead = true; spawnBoom(dr.x, dr.y, 0.25); }
  }
}
// ataque aéreo do jogador (aeródromo): devolve mensagem de erro ou null
function airStatus() {
  const fields = G.buildings.filter(b => b.built && B[b.type].airfield);
  const hangars = G.buildings.filter(b => b.built && b.type === 'hangar').length;
  G.air = G.air || { lost: 0, out: 0, readyAt: 0 };
  const planes = Math.max(0, fields.length * 2 + hangars - (G.air.lost || 0));
  return { fields, planes, hangars, free: Math.max(0, planes - (G.air.out || 0)), ready: G.time >= (G.air.readyAt || 0) };
}
const AIRSTRIKE_COST = { diesel: 1.5, explosives: 1.2 };
function playerAirStrike(x, y) {
  const s = airStatus();
  if (!s.fields.length) return 'Construa um Aeródromo de Campanha (aba Militar).';
  if (s.planes <= 0) return 'Nenhum avião disponível: todos foram perdidos. Encomende reposição no painel do aeródromo.';
  if (s.free <= 0) return 'Todos os aviões estão em missão.';
  if (!s.ready) return 'A tripulação ainda está rearmando o avião.';
  if (!canAfford(AIRSTRIKE_COST)) return 'Faltam diesel ou explosivos para a surtida (1,5 t diesel + 1,2 t explosivos).';
  pay(AIRSTRIKE_COST);
  const f = s.fields[0];
  spawnAircraft('jato', 0, null, { home: [bcx(f), bcy(f)], tx: x, ty: y });
  G.air.out = (G.air.out || 0) + 1;
  log('Su-25 decolou para o ataque aéreo.', 'event');
  return null;
}
function replacePlane() {
  const c = { money: 1500, steel: 25, electronics: 10 };
  if (!G.air || !G.air.lost) return 'Nenhum avião a repor.';
  if (!canAfford(c)) return 'Reposição custa 1.500 ₴, 25 t de aço e 10 eletrônicos.';
  pay(c); G.air.lost--; log('Novo Su-25 entregue ao aeródromo.', 'good'); return null;
}

// ---------- Nuclear weapons (3 yields, 3 delivery modes) ----------
const NUKE_TYPES = {
  bombaTatica: { r: 16, falloutDays: 10, emp: false, label: 'Tática (0,3 kt)' },
  bombaTeatro: { r: 40, falloutDays: 30, emp: true, label: 'Teatro (2 kt)' },
  bombaEstrategica: { r: 90, falloutDays: 9999, emp: true, label: 'Estratégica (15 kt)' },
};
function nukeStock(type) { let n = Math.floor(G.res[type] || 0); for (const b of G.buildings) if (b.type === 'plantaNuclear') n += Math.floor(b.store[type] || 0); return n; }
function nukeTake(type) { // consume from plant stores first, then the city stockpile
  let need = 1;
  for (const b of G.buildings) { if (!need) break; if (b.type !== 'plantaNuclear') continue; const t = Math.min(need, Math.floor(b.store[type] || 0)); b.store[type] -= t; need -= t; }
  if (need > 0) G.res[type] -= need;
}
function nukeBest() { return nukeStock('bombaEstrategica') > 0 ? 'bombaEstrategica' : nukeStock('bombaTeatro') > 0 ? 'bombaTeatro' : nukeStock('bombaTatica') > 0 ? 'bombaTatica' : null; }
function nukeDetonate(x, y, kind, side) {
  const N = NUKE_TYPES[kind]; if (!N) return;
  const ex = x + rnd(-N.r * 0.15, N.r * 0.15), ey = y + rnd(-N.r * 0.15, N.r * 0.15); // dispersion grows with yield
  G.fx.push({ type: 'nuke', x: ex, y: ey, r: N.r, t: 0, life: 6, color: '#ffb070' });
  if (side === 0 && !G.nukeFirstUseAt) G.nukeFirstUseAt = G.time;
  log(`DETONAÇÃO NUCLEAR (${N.label}) em ${Math.round(ex * TILE_M)} m — cogumelo sobre o alvo.`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('☢ DETONAÇÃO NUCLEAR');
  for (const u of G.units.slice()) {
    if (!u.alive || u.kind === 'drone') continue;
    const d = dist(u.x, u.y, ex, ey);
    if (u.kind === 'inf') {
      const b = inBuilding(u);
      if (b && B[b.type].bunker) continue; // deep shelter survives
      if (d < N.r) infCasualties(u, u.men, null);
      else if (d < N.r * 1.6 && rng() < 0.5) infCasualties(u, Math.ceil(u.men * 0.4), null);
    } else if (u.kind === 'veh' && d < N.r) {
      armorHit(u, ex, ey, { kind: 'he', pen: 9999, inf: 0, blast: 1, bld: 999 }, 1, { top: true });
      if (u.alive && d < N.r * 0.5) killUnit(u, false, true);
    }
  }
  const x0 = Math.floor(ex - N.r), x1 = Math.ceil(ex + N.r), y0 = Math.floor(ey - N.r), y1 = Math.ceil(ey + N.r);
  const hit = new Set();
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!inb(tx, ty)) continue;
    const b = buildingAt(tx, ty); if (!b || hit.has(b)) continue;
    const d = dist(tx + 0.5, ty + 0.5, ex, ey); if (d > N.r) continue;
    hit.add(b);
    if (B[b.type].bunker || B[b.type].levee) damageBuilding(b, b.maxHp * 0.5, side);
    else damageBuilding(b, 99999, side);
  }
  if (N.emp) { // grid dies inside the radius for 7 days; vehicle electronics fry
    for (let ty = Math.floor(ey - N.r * 1.2); ty <= Math.ceil(ey + N.r * 1.2); ty++) for (let tx = Math.floor(ex - N.r * 1.2); tx <= Math.ceil(ex + N.r * 1.2); tx++) {
      if (!inb(tx, ty)) continue;
      if (dist(tx + 0.5, ty + 0.5, ex, ey) <= N.r * 1.2) { const ii = idx(tx, ty); if (G.nets.power[ii]) { G.nets.power[ii] = 0; (G.empTiles = G.empTiles || []).push({ i: ii, until: G.time + 7 }); } }
    }
    G.netVer++;
    for (const u of G.units) if (u.alive && u.kind === 'veh' && dist(u.x, u.y, ex, ey) <= N.r * 1.2) { u.battery = 0; u.comp.sens = 0; }
    log('EMP: a rede elétrica queimou num raio largo — reconstrua as linhas destruídas.', 'bad');
  }
  G.fallout = G.fallout || [];
  G.fallout.push({ x: ex, y: ey, r: N.r * 1.4, until: G.time + N.falloutDays, wx: 2, wy: 0.5, kind });
  G.soc.morale = clamp(G.soc.morale - 8, 0, 100);
}
function launchNukeAir(x, y, kind) {
  kind = kind || nukeBest();
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function') { mpRecord({ k: 'nukeAir', x, y, kind }); return null; }
  if (!kind) return 'Sem ogiva nuclear em estoque.';
  if (nukeStock(kind) < 1) return 'Sem ogiva ' + NUKE_TYPES[kind].label + ' em estoque.';
  const s = airStatus();
  if (!s.fields.length) return 'Construa um Aeródromo de Campanha (aba Militar).';
  if (s.free <= 0) return 'Todos os aviões estão em missão.';
  if (!s.ready) return 'A tripulação ainda está rearmando o avião.';
  nukeTake(kind);
  const f = s.fields[0];
  spawnAircraft('jato', 0, null, { home: [bcx(f), bcy(f)], tx: x, ty: y, nuke: kind });
  G.air.out = (G.air.out || 0) + 1;
  log(`Bombardeiro nuclear (${NUKE_TYPES[kind].label}) a caminho do alvo. Abata-o antes da soltura!`, 'bad');
  return null;
}
function launchNukeSilo(x, y, kind, siloB) {
  kind = kind || nukeBest();
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function') { mpRecord({ k: 'nukeSilo', x, y, kind, bid: siloB && siloB.id }); return null; }
  if (!kind) return 'Sem ogiva nuclear em estoque.';
  if (nukeStock(kind) < 1) return 'Sem ogiva em estoque.';
  const silo = siloB || G.buildings.find(b => b.built && b.type === 'siloMissil');
  if (!silo) return 'Construa um Silo de Mísseis (aba Militar).';
  nukeTake(kind);
  G.missiles.push({ x: bcx(silo), y: bcy(silo), tid: null, tx: x, ty: y, speed: 14, ammo: { kind: 'he', pen: 999, inf: 0, blast: 0, bld: 0 }, side: 0, sid: 0, life: 60, nuke: kind });
  log(`Lançamento de míssil com ogiva ${NUKE_TYPES[kind].label} a partir do silo.`, 'bad');
  return null;
}
function plantNuke(squad, x, y, kind) {
  kind = kind || nukeBest();
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function') { mpRecord({ k: 'plant', uid: squad.id, x, y, kind }); return null; }
  if (!kind) return 'Sem ogiva nuclear em estoque.';
  if (nukeStock(kind) < 1) return 'Sem ogiva em estoque.';
  nukeTake(kind);
  squad.plantNuke = { x, y, kind, t: 10 };
  squad.path = findPath(squad, x, y); squad.pathI = 0; squad.order = { type: 'move', x, y };
  log(`${squad.name}: levando a ogiva ${NUKE_TYPES[kind].label} ao alvo — 10 s para detonar no ponto.`, 'warn');
  return null;
}

// ---------- IA / comportamento por unidade ----------
let _foeCache = null, _foeAt = 0, _foeG = null;
function enemiesOf(u) { // per-side lists cached per sim-time quantum (deterministic: never wall-clock, lockstep-safe)
  const qt = Math.floor((typeof G !== 'undefined' && G ? G.time : 0) * 240);
  if (!_foeCache || qt !== _foeAt || _foeG !== G) { _foeCache = { 0: G.units.filter(e => e.alive && e.side === 0 && e.kind !== 'drone'), 1: G.units.filter(e => e.alive && e.side === 1 && e.kind !== 'drone') }; _foeAt = qt; _foeG = G; }
  return _foeCache[u.side === 0 ? 1 : 0] || [];
}
function seenBySide(e, side) { return side === 0 ? e.seen0 : e.seen1; }

function unitMaxRange(u) {
  if (u.kind === 'inf') { let r = RIFLE_RANGE; if (u.exo) r = mToTiles(1200); if (u.atgmAmmo > 0) r = Math.max(r, KONKURS_RANGE); if (u.drones > 0 || (u.side === 0 && INF[u.type].fpv)) r = Math.max(r, FPV_RANGE); if (INF[u.type].sniper) r = SNIPER_RANGE; if (INF[u.type].mortar) r = MORTAR_RANGE * 0.8; return r; }
  let r = 0; for (const w of u.weapons) if (w.ammo > 0 && !w.dis && !WEAPONS[w.id].indirect) r = Math.max(r, weaponRange(WEAPONS[w.id])); return r;
}
function hasIndirect(u) { return u.kind === 'veh' && u.weapons.some(w => WEAPONS[w.id].indirect && w.ammo > 0); }

function think(u) {
  const foes = enemiesOf(u);
  const sight = u._sight || unitSight(u);
  // alvo direto mais próximo visível
  let best = null, bd = 1e9;
  const maxR = unitMaxRange(u);
  for (const e of foes) {
    if (!e.alive || !seenBySide(e, u.side)) continue;
    if (G.mode === 'pvp' && G.pvpDiplo && G.time < (G.pvpDiplo.napUntil || 0) && !e.raid && !e.faction) continue; // human-vs-human truce
    const d = dist(u.x, u.y, e.x, e.y);
    if (d > Math.max(maxR, 3) * 1.05) continue;
    if (d > sight * detectMult(e, isThermal(u)) && !(u.kind === 'inf' && d < 3)) continue;
    if (e.silent && d > 6 && !isThermal(u)) continue; // silent assault stays unseen past ~100 m
    let score = d;
    if (u.kind === 'veh') { const anyAT = u.weapons.some(w => weaponSuits(WEAPONS[w.id], e)); if (!anyAT) score += 50; }
    if (u.side === 1) score -= (e.kind === 'veh' ? 1 - e.hp / e.maxHp : e.kind === 'inf' ? 1 - e.men / e.maxMen : 0) * 4; // concentra fogo
    if (score < bd) { bd = score; best = e; }
  }
  if (u.order && u.order.type === 'attack') { const t = uById(u.order.id); if (t && t.alive) best = t; else u.order = null; }
  u.target = best ? best.id : null;

  if (u.side === 1) thinkEnemy(u, best);
  else thinkPlayer(u, best);
}

const GUARD_R = 35; // ~560 m: raio de resposta da guarnição ociosa
function thinkPlayer(u, best) {
  const o = u.order;
  if (!o) {
    // defesa de zona: ocioso que não está segurando fogo vai ao encontro de invasores avistados a até GUARD_R do seu posto
    const pvp = G.mode === 'pvp' && !(G.pvpDiplo && G.time < (G.pvpDiplo.napUntil || 0)); // no PvP (fora da trégua) a ameaça também é o exército do outro jogador
    if (!best && u.stance !== 'segurar' && u.kind !== 'drone' && !hasIndirect(u) && (pvp || G.raids.some(r => r.spawned && !r.done))) {
      const a = u.anchor || [u.x, u.y]; let g = null, gd = GUARD_R;
      for (const e of enemiesOf(u)) if (e.alive && (e.raid || pvp) && e.kind !== 'air' && seenBySide(e, u.side)) { const d = dist(e.x, e.y, a[0], a[1]); if (d < gd) { gd = d; g = e; } }
      if (g) { u.anchor = a; if (!u.path || u.pathI >= u.path.length || (u.repathT = (u.repathT || 0) - 0.4) <= 0) { u.path = findPath(u, g.x, g.y, 6000); u.pathI = 0; u.repathT = 3; } u.chasing = true; return; }
    }
    // postura agressiva: persegue inimigos avistados, mas sem se afastar mais de ~25 tiles de onde estava
    if (u.stance === 'agressiva' && best && u.kind !== 'drone') {
      if (!u.anchor) u.anchor = [u.x, u.y];
      const d = dist(u.x, u.y, best.x, best.y), far = dist(best.x, best.y, u.anchor[0], u.anchor[1]) > 25;
      if (!far && d > unitMaxRange(u) * 0.85 && (!u.path || u.pathI >= u.path.length || (u.repathT = (u.repathT || 0) - 0.4) <= 0)) { u.path = findPath(u, best.x, best.y, 6000); u.pathI = 0; u.repathT = 3; u.chasing = true; }
      else if (d <= unitMaxRange(u) * 0.85 && u.chasing) { u.path = null; }
    } else if (u.chasing && !best && u.anchor) { u.chasing = false; u.path = findPath(u, u.anchor[0], u.anchor[1], 6000); u.pathI = 0; }
    else if (!u.chasing && (!u.path || u.pathI >= u.path.length)) u.anchor = [u.x, u.y];
    return;
  }
  u.anchor = null;
  if (o.type === 'patrol') {
    if (u.path && u.pathI >= u.path.length) { o.leg = 1 - o.leg; const p = o.pts[o.leg]; u.path = findPath(u, p[0], p[1]); u.pathI = 0; }
    return;
  }
  if (o.type === 'attack') {
    const t = uById(o.id); if (!t || !t.alive) { u.order = null; return; }
    const d = dist(u.x, u.y, t.x, t.y);
    if (d > unitMaxRange(u) * 0.9 || !seenBySide(t, 0)) {
      if (!u.path || u.pathI >= u.path.length || (u.repathT -= 0.4) <= 0) { u.path = findPath(u, t.x, t.y, 6000); u.pathI = 0; u.repathT = 3; }
    } else u.path = null;
  } else if (o.type === 'attackB') {
    const b = bById(o.bid); if (!b) { u.order = null; u.tgtB = null; return; }
    const d = dist(u.x, u.y, b.x + b.w / 2, b.y + b.h / 2);
    if (d > Math.max(3, unitMaxRange(u) * 0.8)) { if (!u.path || u.pathI >= u.path.length) { u.path = findPath(u, b.x + b.w / 2, b.y + b.h + 0.5, 6000); u.pathI = 0; } }
    else u.path = null;
  } else if (o.type === 'amove') {
    if (best && dist(u.x, u.y, best.x, best.y) <= unitMaxRange(u)) u.holdFire = false;
    if (!u.path || u.pathI >= u.path.length) nextQueued(u);
  } else if (o.type === 'move') {
    if (!u.path || u.pathI >= u.path.length) nextQueued(u);
  }
}

function thinkEnemy(u, best) {
  const r = u.raid;
  if (!r) return;
  // recuo individual: blindado muito avariado/sem munição, ou esquadra dizimada e abalada
  if (!u.fallback && !u.fanatic && ((u.kind === 'veh' && (u.hp < u.maxHp * 0.3 || u.comp.mob < 0.4 || u.weapons.every(w => w.ammo <= 0 || w.dis > 0))) || (u.kind === 'inf' && u.men < u.maxMen * 0.4 && u.morale < 30))) {
    u.fallback = true; if (u.seen0) fxText(u.x, u.y - 0.7, 'RECUANDO', '#a6e3a1');
  }
  if (r.retreat || u.fallback || (u.kind === 'inf' && u.morale < 25)) {
    if (u.kind === 'inf' && u.morale < 25 && !r.retreat) {
      // rendição se cercado por forças do jogador (fanáticos nunca rendem)
      const near = G.units.some(p => p.alive && p.side === 0 && dist(p.x, p.y, u.x, u.y) < 5);
      const quad = [0, 0, 0, 0];
      for (const p of G.units) if (p.alive && p.side === 0 && dist(p.x, p.y, u.x, u.y) < 8) quad[(p.x >= u.x ? 1 : 0) + (p.y >= u.y ? 2 : 0)] = 1;
      const encircled = quad.filter(Boolean).length >= 3;
      if ((near || encircled) && rng() < (encircled ? 0.3 : 0.5) && !u.fanatic) { G.pop.prisoners += u.men; log(`${u.men} combatentes de ${(FACTIONS[u.faction] || {}).short || 'forças rebeldes'} se renderam: prisioneiros de guerra.`, 'event'); u.alive = false; u.gone = true; r.lost += unitValue(u); return; }
    }
    if (!u.retreating) {
      u.retreating = true;
      const [ex, ey] = u.home === 'N' ? [u.x, 0.5] : u.home === 'S' ? [u.x, MAP_H - 0.5] : u.home === 'W' ? [0.5, u.y] : [MAP_W - 0.5, u.y];
      u.path = findPath(u, ex, ey, 30000); u.pathI = 0; u.tgtB = null;
    }
    const U = r._ub || (r._ub = urbanBox());
    const away = u.x < U.x0 - 22 || u.x > U.x1 + 22 || u.y < U.y0 - 22 || u.y > U.y1 + 22;
    if (u.vet >= 1 && u.retreating && !r.retreat && !G.units.some(e => e.alive && e.side === 0 && dist(e.x, e.y, u.x, u.y) < 10)) { // recuo em ordem: veterano reagrupa em vez de debandar
      u.retreating = false; u.fallback = false; u.morale = Math.max(u.morale, 35); u.path = null;
      if (u.seen0) fxText(u.x, u.y - 0.7, 'REAGRUPOU', '#a6e3a1');
      return;
    }
    if ((away && !u.seen0) || u.x < 1.2 || u.y < 1.2 || u.x > MAP_W - 1.2 || u.y > MAP_H - 1.2 || !u.path || u.pathI >= u.path.length) { u.alive = false; u.gone = true; }
    return;
  }
  // artilharia: posição de tiro afastada
  if (hasIndirect(u)) {
    if (!u.firePos) { u.firePos = true; const tx = u.x + (MAP_W / 2 - u.x) * 0.18, ty = u.y + (MAP_H / 2 - u.y) * 0.18; u.path = findPath(u, tx, ty, 6000); u.pathI = 0; }
    const tb = bById(r.objective) || bById(pickRaidObjective(r, u) || -1);
    u.tgtB = tb ? tb.id : null;
    return;
  }
  // engajar alvo visível
  if (best) {
    const d = dist(u.x, u.y, best.x, best.y);
    if (d <= unitMaxRange(u)) { u.engaging = true; return; }
  }
  u.engaging = false;
  // flanco/cerco: passa primeiro pelo ponto de desvio antes de ir ao objetivo
  if (u.wp) {
    if (dist(u.x, u.y, u.wp[0], u.wp[1]) < 3) u.wp = null;
    else { if (!u.path || u.pathI >= u.path.length || (u.repathT = (u.repathT || 0) - 0.4) <= 0) { u.path = findPath(u, u.wp[0], u.wp[1], 30000); u.pathI = 0; u.repathT = 10; if (!u.path) u.wp = null; } return; }
  }
  // objetivo
  let ob = bById(r.objective);
  if (!ob) { r.objective = pickRaidObjective(r, u); ob = bById(r.objective); if (!ob) { r.retreat = true; return; } }
  const cx = ob.x + ob.w / 2, cy = ob.y + ob.h / 2, d = dist(u.x, u.y, cx, cy);
  const atkR = u.kind === 'inf' ? 2.5 : Math.min(8, Math.max(3, unitMaxRange(u) * 0.5));
  if (d <= atkR + Math.max(ob.w, ob.h) / 2) {
    u.tgtB = ob.id; u.path = null;
    const LOOT = { bandos: ['food', 'diesel', 'ammo', 'steel'], tribos: ['food', 'fertilizer', 'diesel'], gangues: ['money', 'goods', 'narcotics', 'medicine'] }[r.faction];
    if (LOOT) {
      u.lootT = (u.lootT || 0) + 0.4;
      if (u.lootT > 7 && !r.looted) {
        r.looted = true;
        const got = [];
        for (const k of LOOT) { const q = Math.min(G.res[k] || 0, k === 'money' ? rnd(150, 400) : rnd(8, 22)); if (q > 0.05) { G.res[k] -= q; got.push(k === 'money' ? `−${q.toFixed(0)} ₴` : `−${q.toFixed(0)} t ${RES[k].short}`); } }
        log(`${FACTIONS[r.faction].short} saquearam ${B[ob.type].name}: ${got.join(', ') || 'nada de valor'}.`, 'bad');
        r.retreat = true;
      }
    }
  } else if (!u.path || u.pathI >= u.path.length || (u.repathT = (u.repathT || 0) - 0.4) <= 0) {
    u.path = findPath(u, cx, ob.y + ob.h + 0.5, 30000); u.pathI = 0; u.repathT = 8;
  }
}

// ---------- Movimento ----------
function terrainSpeed(u) {
  const x = Math.floor(u.x), y = Math.floor(u.y);
  if (!inb(x, y)) return 0.5;
  const k = idx(x, y), t = G.terrain[k];
  if (u.kind === 'inf') return INF_SPEED * (u.exo ? 0.8 : 1) / (G.road[k] ? ROAD_COST.inf : MOVE_COST.inf[t] || 1.5) * (G.road[k] >= 3 ? 1.7 : 1); // avenida/rodovia: marcha bem mais rápida
  const st = u.st;
  if (G.road[k]) return kmhToTps(st.vRoad);
  const rel = MOVE_COST[u.cls][T.GRASS] / (isFinite(MOVE_COST[u.cls][t]) ? MOVE_COST[u.cls][t] : (t === T.WATER ? 3 : 6));
  const bearing = groundBearing();
  const gp = clamp(bearing / st.pressure, 0.22, 1);
  return kmhToTps(st.vOff) * rel * gp;
}

function moveUnit(u, dt) {
  u.moving = false;
  if (u.kind === 'veh') {
    if (u.comp.mob <= 0 || u.fuel <= 0 || u.crew <= 0) return;
  }
  if (u.kind === 'inf' && u.supp > 65 && u.side === 1 && !u.fanatic) return;
  if (!u.path || u.pathI >= u.path.length) return;
  // veículos sem estabilizador param para atirar
  if (u.engaging && u.side === 1) return;
  if (u.kind === 'veh' && u.side === 0 && u.order && (u.order.type === 'amove' || u.order.type === 'patrol') && u.target && STABS[u.bp.stab].move < 0.6) return;
  if (u.kind === 'veh' && u.order && u.order.type === 'attack' && u.target && !u.path) return;
  const [px, py] = u.path[u.pathI];
  const nk = idx(Math.floor(px), Math.floor(py));
  const blocker = G.bgrid[nk] ? BIDX.get(G.bgrid[nk]) : null;
  if (blocker && u.side === 1 && !(B[blocker.type].teeth && u.kind === 'inf')) {
    u.tgtB = blocker.id; u.breaching = true; return;
  }
  u.breaching = false;
  const dx = px - u.x, dy = py - u.y, d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.25) { u.pathI++; return; }
  let spd = terrainSpeed(u) * (G._campBoost || 1); // campanha: fora de contato, marcha ×6 (determinístico via seen0)
  if (u.side === 0 && typeof UI !== 'undefined' && UI.formation === 'coluna') spd *= 1.1;
  if (u.kind === 'veh') {
    spd *= 0.3 + 0.7 * u.comp.mob;
    spd *= u.comp.eng > 0 ? 0.5 + 0.5 * u.comp.eng : 0.25;
    // giro do casco
    const want = Math.atan2(dy, dx);
    let da = want - u.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const turn = (u.cls === 'perna' ? 4 : u.cls === 'lagarta' ? 1.3 : 1.6) * dt;
    if (Math.abs(da) > turn) { u.ang += Math.sign(da) * turn; if (Math.abs(da) > 1.2 && u.cls !== 'perna') spd *= 0.15; }
    else u.ang = want;
    const ch = CHASSIS[u.bp.chassis], en = ENGINES[u.bp.engine];
    if (!u.silent) u.fuel -= u.st.fuelLph * COMBAT_H_PER_SEC * dt;
    if (u.fuel <= 0 && u.crew > 0 && !u.abandoned) { u.abandoned = true; if (u.side === 0) { G.pop.wounded += u.crew; log(`${u.name}: sem combustível — tripulação abandonou o veículo (vira destroço).`, 'warn'); } killUnit(u, true); return; }
    u.wear += dt * (ch.hydraulic || u.bp.engine === 'turbina' ? 0.45 : 0.12) * (u.st.load > 1 ? 2 : 1);
    if (u.cls === 'perna') u.legPhase += spd * dt * 6;
  } else { u.ang = Math.atan2(dy, dx); if (u.supp > 65) spd *= 0.35; }
  const step = Math.min(d, spd * dt * (u.kind === 'veh' && u.moving === false ? 1 : 1));
  u.x += dx / d * step; u.y += dy / d * step;
  u.moving = step > 0.0005;
}

// ---------- Atualização de uma unidade ----------
function updateUnit(u, dt) {
  if (u.flashT > 0) u.flashT -= dt;
  if (u.revealT > 0) u.revealT -= dt;
  u.thinkT -= dt;
  if (u.thinkT <= 0) { u.thinkT = 0.4; think(u); }

  if (u.kind === 'veh') {
    // elétrico
    const kWe = u.comp.eng > 0 && !u.silent ? ENGINES[u.bp.engine].kWe : 0;
    let draw = u.st.kW - (u.jamOn ? 0 : (MODULES.jammer.kW * (u.bp.mods.jammer ? 1 : 0)));
    if (u.silent) draw += 25;
    const deficit = draw - kWe;
    if (deficit > 0) u.battery = Math.max(0, u.battery - deficit * COMBAT_H_PER_SEC * dt * 3);
    else u.battery = Math.min(u.bp.mods.battery ? 30 : 3, u.battery + 0.05 * dt);
    if (u.silent && u.battery <= 0) { u.silent = false; if (u.side === 0) log(`${u.name}: baterias esgotadas, diesel religado.`); }
    if (u.battery <= 0 && u.jamOn) u.jamOn = false;
    // fogo
    if (u.fire > 0) {
      u.fire += dt;
      if (u.bp.mods.halon && u.fire > 1.2) { u.fire = 0; fxText(u.x, u.y - 0.6, 'HALON APAGOU O FOGO', '#9fd3ff'); }
      else if (u.fire > 9) { killUnit(u, false, rng() < 0.5); return; }
    }
    // reparo de mobilidade em campo
    if (u.comp.mob <= 0 && u.crew > 0 && G.time - u.lastHit > realSecToDays(20)) { u.mobRepair += dt; if (u.mobRepair > 20) { u.comp.mob = 0.5; u.mobRepair = 0; fxText(u.x, u.y - 0.6, 'LAGARTA REPARADA', '#a6e3a1'); } }
    for (const w of u.weapons) if (w.dis > 0) w.dis -= dt;
    // quebras por desgaste (MTBF)
    if (u.wear > 100 && rng() < 0.004 * dt * 10) { u.comp.mob = Math.min(u.comp.mob, 0.3); u.wear = 60; if (u.side === 0) log(`${u.name}: bomba hidráulica/transmissão quebrou por falta de manutenção.`, 'bad'); }
  } else if (u.kind === 'inf') {
    if (u.plantNuke) { const pn = u.plantNuke; if (dist(u.x, u.y, pn.x, pn.y) < 1.5) { pn.t -= dt; if (pn.t <= 0) { u.plantNuke = null; nukeDetonate(pn.x, pn.y, pn.kind, u.side); infCasualties(u, u.men, null); } } }
    u.supp = Math.max(0, u.supp - 14 * dt);
    if (u.morale < 100) u.morale = Math.min(INF[u.type].morale + (u.fanatic ? 40 : 0) + (u.side === 0 && typeof UI !== 'undefined' && UI.formation === 'cunha' ? 8 : 0), u.morale + 0.6 * dt);
    if (u.side === 0 && u.morale < 25 && !u.routed) { u.routed = true; log(`${u.name} entrou em pânico e correu para cobertura!`, 'bad'); let covB = null, covD = 45; for (const b of G.buildings) { if (!b.built || B[b.type].road) continue; const dd = dist(u.x, u.y, bcx(b), bcy(b)); if (dd < covD) { covD = dd; covB = b; } } const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); const dst = covB || pref; if (dst) { u.path = findPath(u, bcx(dst), bcy(dst)); u.pathI = 0; u.order = { type: 'move' }; } }
    if (u.routed && u.morale > 35) u.routed = false;
    if (u.penal && u.morale < 18 && rng() < 0.02 * dt) { log('O Batalhão Penal desertou para os ermos.', 'bad'); u.alive = false; u.gone = true; return; }
    if (u.merc && u.side === 0 && u.men < u.maxMen * 0.5 && rng() < 0.03 * dt) { log('Os mercenários consideraram a batalha sangrenta demais e foram embora.', 'bad'); u.alive = false; u.gone = true; return; }
  }
  if (G.direct !== u.id) moveUnit(u, dt);
  combatStep(u, dt);
}

// postura "segurar fogo": só atira com ordem de ataque explícita
function holdingFire(u) { return u.side === 0 && u.stance === 'segurar' && !(u.order && (u.order.type === 'attack' || u.order.type === 'attackB')); }
function combatStep(u, dt) {
  const tgt = u.target ? uById(u.target) : null;
  if (u.kind === 'inf') { if (holdingFire(u)) { u.rifleCd -= dt; u.rpgCd -= dt; u.atgmCd -= dt; u.droneCd -= dt; return; } infCombat(u, dt, tgt); return; }
  if (u.crew <= 0) return;
  const isDirect = G.direct === u.id;
  // torre
  let aimAng = null;
  if (isDirect) aimAng = Math.atan2(G.aimY - u.y, G.aimX - u.x);
  else if (tgt) aimAng = Math.atan2(tgt.y - u.y, tgt.x - u.x);
  else if (u.tgtB) { const b = bById(u.tgtB); if (b) aimAng = Math.atan2(b.y + b.h / 2 - u.y, b.x + b.w / 2 - u.x); }
  const tu = TURRETS[u.bp.turret];
  if (aimAng !== null) {
    if (tu.traverse === 0 && u.cls !== 'perna') { // casamata: gira o casco
      if (!u.moving) { let da = aimAng - u.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const tr = 1.3 * dt; u.ang += Math.abs(da) < tr ? da : Math.sign(da) * tr; }
      u.tAng = u.ang;
    } else {
      const rate = (u.cls === 'perna' ? 120 : tu.traverse) * Math.PI / 180 * dt;
      let da = aimAng - u.tAng; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      u.tAng += Math.abs(da) < rate ? da : Math.sign(da) * rate;
    }
  } else if (!isDirect) {
    let da = u.ang - u.tAng; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; u.tAng += da * Math.min(1, dt);
  }
  const aligned = a => { let da = a - u.tAng; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return Math.abs(da) < 0.14; };
  for (const w of u.weapons) {
    w.cd -= dt;
    if (w.cd > 0 || w.ammo <= 0 || w.dis > 0) continue;
    const wd = WEAPONS[w.id];
    if (isDirect) continue; // disparo manual
    if (holdingFire(u)) continue;
    const rng_ = weaponRange(wd);
    let t = null;
    if (wd.indirect) {
      // artilharia: alvo avistado pelo lado, ou edifício
      if (tgt && dist(u.x, u.y, tgt.x, tgt.y) <= rng_ && seenBySide(tgt, u.side) && tgt.kind !== 'drone') t = tgt;
      else {
        let bd = 1e9;
        for (const e of G.units) if (e.alive && e.side !== u.side && e.kind !== 'drone' && seenBySide(e, u.side)) { const d = dist(u.x, u.y, e.x, e.y); if (d < rng_ && d > 4 && d < bd) { bd = d; t = e; } }
        if (!t && u.tgtB) { const b = bById(u.tgtB); if (b && dist(u.x, u.y, b.x, b.y) < rng_) t = { kind: 'bld', b, x: b.x + b.w / 2, y: b.y + b.h / 2 }; }
      }
      if (t && u.moving && !CHASSIS[u.bp.chassis].anchor && u.side === 0) continue;
      if (t) fireWeapon(u, w, t);
      continue;
    }
    // escolher alvo por arma
    if (tgt && weaponSuits(wd, tgt) && dist(u.x, u.y, tgt.x, tgt.y) <= rng_) t = tgt;
    else {
      let bd = 1e9;
      for (const e of G.units) {
        if (!e.alive || e.side === u.side || e.kind === 'drone' || !seenBySide(e, u.side)) continue;
        const d = dist(u.x, u.y, e.x, e.y); if (d > rng_ || d >= bd) continue;
        if (!weaponSuits(wd, e)) continue;
        if (d > (u._sight || 10) * detectMult(e, isThermal(u))) continue;
        bd = d; t = e;
      }
    }
    if (!t && u.tgtB) { const b = bById(u.tgtB); if (b && weaponSuits(wd, { kind: 'bld' })) { const bx = b.x + b.w / 2, by = b.y + b.h / 2; if (dist(u.x, u.y, bx, by) <= rng_ + b.w / 2) t = { kind: 'bld', b, x: bx, y: by }; } }
    if (!t) continue;
    if (t.kind !== 'bld' && smokeBlocks(u.x, u.y, t.x, t.y)) continue;
    const isMain = w.slot === 'main' || w.slot === 'dorsal';
    if (isMain && tu.traverse >= 0 && !aligned(Math.atan2(t.y - u.y, t.x - u.x)) && u.cls !== 'perna') continue;
    if (u.moving && STABS[u.bp.stab].move < 0.3 && dist(u.x, u.y, t.x, t.y) > 3 && u.side === 0 && u.order && u.order.type === 'move') continue;
    fireWeapon(u, w, t);
  }
  // anti-drone automático
  for (const w of u.weapons) {
    const wd = WEAPONS[w.id]; if (!wd.aa || w.ammo <= 0 || w.dis > 0) continue;
    for (const dr of G.drones) if (dr.side !== u.side && !dr.dead && dist(dr.x, dr.y, u.x, u.y) < 4.5) { if (rng() < wd.aa * dt * 2) { dr.dead = true; spawnBoom(dr.x, dr.y, 0.25); w.ammo -= 0.5; } }
  }
}

function infCombat(u, dt, tgt) {
  u.rifleCd -= dt; u.rpgCd -= dt; u.atgmCd -= dt; u.droneCd -= dt; u.kordCd -= dt;
  const pinned = u.supp > 65;
  const acc = u.acc * (1 - clamp((u.supp || 0) / 100, 0, 1) * 0.6) * (1 + 0.1 * u.vet) * (G.rain ? 0.9 : 1); // suppression only drains accuracy
  const foes = [];
  if (tgt) foes.push(tgt);
  // alvo de oportunidade
  if (!tgt) {
    let bd = 1e9, b = null;
    for (const e of G.units) { if (!e.alive || e.side === u.side || e.kind === 'drone' || !seenBySide(e, u.side)) continue; const d = dist(u.x, u.y, e.x, e.y); if (d < bd) { bd = d; b = e; } }
    if (b) foes.push(b);
  }
  const t = foes[0];
  const d = t ? dist(u.x, u.y, t.x, t.y) : 1e9;
  const vis = t && d <= (u._sight || 8) * detectMult(t, false) * 1.1 && !smokeBlocks(u.x, u.y, t.x, t.y);
  const D = INF[u.type] || {};
  // atiradores de elite: um disparo preciso a cada ~4 s, só contra infantaria, quase sem revelar a posição
  if (D.sniper) {
    if (u.rifleCd <= 0) {
      u.rifleCd = 3.5 + rng();
      if (t && t.kind === 'inf' && d <= SNIPER_RANGE && d <= (u._sight || 8) * 1.6 && !smokeBlocks(u.x, u.y, t.x, t.y)) {
        u.flashT = 0.3;
        if (rng() < acc * (1 - d / SNIPER_RANGE * 0.4) * (inCover(t) ? 0.6 : 1)) infCasualties(t, 1, u);
        t.supp = Math.min(100, t.supp + 25); t.morale = Math.max(0, t.morale - 2);
        fxTracer(u.x, u.y, t.x, t.y, '#fff3c0', 0.05);
      }
    }
    return;
  }
  // morteiro: fogo indireto em qualquer inimigo avistado pelo lado, ou no prédio-alvo
  if (D.mortar) {
    u.mortarCd = (u.mortarCd || 0) - dt;
    if (u.mortarCd <= 0 && !pinned) {
      let mt = null, bd = MORTAR_RANGE;
      for (const e of G.units) if (e.alive && e.side !== u.side && e.kind !== 'drone' && seenBySide(e, u.side)) { const dd = dist(u.x, u.y, e.x, e.y); if (dd > mToTiles(300) && dd < bd) { bd = dd; mt = e; } }
      let tx, ty; if (mt) { tx = mt.x; ty = mt.y; } else if (u.tgtB) { const b = bById(u.tgtB); if (b && dist(u.x, u.y, bcx(b), bcy(b)) < MORTAR_RANGE && dist(u.x, u.y, bcx(b), bcy(b)) > mToTiles(300)) { tx = bcx(b); ty = bcy(b); } }
      const hasAmmo = u.side === 1 || (G.res.ammo || 0) >= 0.05;
      if (tx !== undefined && hasAmmo) {
        u.mortarCd = 6; u.flashT = 1.5; if (u.side === 0) G.res.ammo -= 0.05;
        const dd = dist(u.x, u.y, tx, ty), sp = 0.8 + dd * 0.03;
        G.shells.push({ x0: u.x, y0: u.y, tx: tx + rnd(-sp, sp), ty: ty + rnd(-sp, sp), t: 0, flight: 1.2 + dd * 0.03, ammo: { kind: 'he', pen: 10, inf: 1.6, blast: 0.9, bld: 25 }, side: u.side, sid: u.id });
      } else u.mortarCd = 2;
    }
    return;
  }
  // fuzis
  if (u.rifleCd <= 0) {
    u.rifleCd = 2.0 + rng() * 0.8;
    if (vis && d <= RIFLE_RANGE) {
      u.flashT = 1.2;
      if (t.kind === 'inf') {
        if (d < 2) { // point-blank: melee exchange instead of a volley
          infCasualties(t, 1 + ((rng() * 2) | 0), u);
          if (rng() < 0.5) infCasualties(u, 1, t);
          u.flashT = 0.6;
          fxTracer(u.x, u.y, t.x, t.y, '#ffe9a0', 0.1);
        } else {
        const k = u.men * acc * (1 - d / RIFLE_RANGE * 0.6) * (inCover(t) ? (inBuilding(t) ? 0.35 : 0.5) * fortMul(t) : 1) * (t.exo ? 0.4 : 1) * 0.18 * (G.units.length > 150 ? 1.3 : 1) * (typeof UI !== 'undefined' && UI.formation === 'bloco' && t.side === 0 ? 0.9 : 1) * (typeof UI !== 'undefined' && UI.formation === 'linha' && u.side === 0 ? 1.15 : 1);
        infCasualties(t, Math.floor(k + rng()), u);
        t.supp = Math.min(100, t.supp + u.men * 3);
        fxTracer(u.x, u.y, t.x + vrnd(-0.4, 0.4), t.y + vrnd(-0.4, 0.4), '#ffe9a0', 0.06);
        }
      } else if (t.kind === 'veh') {
        if (rng() < acc * 2) armorHit(t, u.x, u.y, { kind: 'ke', pen: u.exo ? 22 : 7, inf: 0 }, d);
        fxTracer(u.x, u.y, t.x, t.y, '#ffe9a0', 0.05);
      }
      if (u.exo && u.kordCd <= 0) { u.kordCd = 0.6; }
    } else if (u.tgtB) {
      const b = bById(u.tgtB); if (b && dist(u.x, u.y, b.x + b.w / 2, b.y + b.h / 2) < RIFLE_RANGE * 0.6 + b.w) { damageBuilding(b, u.men * 1.2 * (u.exo ? 4 : 1), u.side); fxTracer(u.x, u.y, b.x + b.w / 2, b.y + b.h / 2, '#ffe9a0', 0.05); }
    }
  }
  // RPG
  if (u.rpgAmmo > 0 && u.rpgCd <= 0) {
    if (vis && t.kind === 'veh' && d <= RPG_RANGE) {
      u.rpgCd = 9; u.rpgAmmo--; u.flashT = 2;
      G.missiles.push({ x: u.x, y: u.y, tid: t.id, tx: t.x, ty: t.y, speed: 7, ammo: { kind: 'heat', pen: 300, inf: 1, blast: 0.4, bld: 40 }, side: u.side, sid: u.id, life: 2, rpg: true, acc: acc * 1.6 + 0.2 });
    } else if (u.tgtB && !vis) {
      const b = bById(u.tgtB); if (b && dist(u.x, u.y, b.x + b.w / 2, b.y + b.h / 2) < RPG_RANGE + b.w) { u.rpgCd = 9; u.rpgAmmo--; damageBuilding(b, 45, u.side); spawnBoom(b.x + b.w / 2, b.y + b.h / 2, 0.5); }
    }
  }
  // ATGM Konkurs
  if (u.atgmAmmo > 0 && u.atgmCd <= 0 && vis && t.kind === 'veh' && d <= KONKURS_RANGE) {
    u.atgmCd = 20; u.atgmAmmo--; u.flashT = 2;
    G.missiles.push({ x: u.x, y: u.y, tid: t.id, tx: t.x, ty: t.y, speed: 6, ammo: { kind: 'heat', pen: 600, inf: 1, blast: 0.5, bld: 80 }, side: u.side, sid: u.id, life: 12, lock: 2 });
    reactToLaunch(t);
  }
  // Drones FPV
  if (INF[u.type].fpv && u.droneCd <= 0) {
    let best = null, bd = FPV_RANGE;
    for (const e of G.units) if (e.alive && e.side !== u.side && (e.kind === 'veh' || (e.kind === 'inf' && !best)) && seenBySide(e, u.side)) { const dd = dist(u.x, u.y, e.x, e.y) - (e.kind === 'veh' ? 20 : 0); if (dd < bd) { bd = dd; best = e; } }
    if (best && launchDrone(u, best)) u.droneCd = 9;
    else u.droneCd = 2;
  }
}

// ---------- Mísseis, granadas, drones ----------
function updateProjectiles(dt) {
  for (const m of G.missiles) {
    m.life -= dt;
    const t = m.tid ? uById(m.tid) : null;
    if (!m.rpg && !m.nuke && !m.lost) { // EW: jammers break guided missile links inside ~150 m (segment test: no tunneling at large dt)
      for (const j of G.units) { if (!j.alive || j.side === m.side || j.kind !== 'veh' || !j.jamOn) continue; const sx2 = m.tx - m.x, sy2 = m.ty - m.y, L2 = sx2 * sx2 + sy2 * sy2; let tt = L2 > 0 ? ((j.x - m.x) * sx2 + (j.y - m.y) * sy2) / L2 : 0; tt = clamp(tt, 0, 1); if (dist(j.x, j.y, m.x + sx2 * tt, m.y + sy2 * tt) < JAM_RADIUS) { m.lost = true; m.tx = m.x; m.ty = m.y; fxText(m.x, m.y, 'EW BLOQUEOU O MÍSSIL', '#9fd3ff'); break; } }
    }
    if (t && t.alive && !m.lost) {
      if (m.lock > 0) m.lock -= dt; // seeker lock-on takes ~2 s: missile flies to the launch-time point first
      else if (smokeBlocks(m.x, m.y, t.x, t.y) && !m.rpg) { m.lost = true; m.tx = m.x; m.ty = m.y; fxText(m.x, m.y, 'TRAVA PERDIDA', '#cfd6dc'); }
      else { m.tx = t.x; m.ty = t.y; }
    }
    const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.sqrt(dx * dx + dy * dy);
    if (m.nuke && !m.lost) { // enemy AA gets chances to kill the incoming warhead in flight
      const aaNear = G.units.some(a2 => a2.alive && a2.side !== m.side && a2.kind === 'veh' && a2.weapons.some(w => WEAPONS[w.id].aa) && dist(a2.x, a2.y, m.x, m.y) < 8);
      if (aaNear && rng() < dt * 0.35) { m.dead = true; m.lost = true; fxText(m.x, m.y, 'AA DERRUBOU A OGIVA', '#9fd3ff'); spawnBoom(m.x, m.y, 0.8); continue; }
    }
    const step = m.speed * dt;
    if (d <= step + 0.15) {
      m.dead = true;
      if (m.nuke) { nukeDetonate(m.tx, m.ty, m.nuke, m.side); continue; }
      if (t && t.alive && !m.lost) {
        if (t.kind === 'veh') {
          if (!m.rpg && t.bp.mods.shtora && t.battery > 0 && rng() < 0.45) { fxText(t.x, t.y - 0.6, 'SHTORA DESPISTOU O MÍSSIL', '#9fd3ff'); spawnBoom(t.x + rnd(-2, 2), t.y + rnd(-2, 2), 0.5); continue; }
          if (m.rpg && rng() > (m.acc || 0.5)) { spawnBoom(t.x + rnd(-1, 1), t.y + rnd(-1, 1), 0.4); continue; }
          const s = uById(m.sid);
          const res = armorHit(t, s ? s.x : m.x, s ? s.y : m.y, m.ammo, 2, { guided: !m.rpg, rocket: m.rpg });
          spawnBoom(t.x, t.y, 0.5, '#ffcf8a');
          if (res === 'pen' && !t.alive && s) { s.kills++; s.vet = Math.min(3, Math.floor(s.kills / 2)); }
        } else if (t.kind === 'inf') spawnExplosion(t.x, t.y, 1, m.ammo, m.side);
      } else if (m.bld) { damageBuilding(m.bld, m.ammo.bld, m.side); spawnBoom(m.tx, m.ty, 0.6); }
      else spawnExplosion(m.tx, m.ty, 0.7, m.ammo, m.side);
      continue;
    }
    m.x += dx / d * step; m.y += dy / d * step;
    if (m.life <= 0) { m.dead = true; spawnBoom(m.x, m.y, 0.4); }
  }
  G.missiles = G.missiles.filter(m => !m.dead);

  for (const s of G.shells) {
    s.t += dt;
    if (s.t >= s.flight) {
      s.dead = true;
      if (s.side === 1 && G.blackout && isNight() && !s.bo) { s.bo = true; s.tx += rnd(-2.5, 2.5); s.ty += rnd(-2.5, 2.5); } // blecaute: o inimigo atira às cegas
      spawnExplosion(s.tx, s.ty, s.ammo.blast, s.ammo, s.side, uById(s.sid));
    }
  }
  G.shells = G.shells.filter(s => !s.dead);

  for (const dr of G.drones) {
    if (dr.dead) continue;
    dr.life -= dt;
    const t = uById(dr.tid);
    if (!t || !t.alive) { // reatribui
      let best = null, bd = 12;
      for (const e of G.units) if (e.alive && e.side !== dr.side && e.kind !== 'drone') { const d = dist(dr.x, dr.y, e.x, e.y); if (d < bd) { bd = d; best = e; } }
      if (best) dr.tid = best.id; else { dr.dead = true; continue; }
      continue;
    }
    // RF jamming: inside jammer radius (~150 m) the link dies (fiber drones are immune)
    if (!dr.fiber) {
      for (const j of G.units) if (j.alive && j.side !== dr.side && j.kind === 'veh' && j.jamOn && dist(j.x, j.y, dr.x, dr.y) < JAM_RADIUS) {
        dr.dead = true; fxText(dr.x, dr.y, 'DRONE BLOQUEADO (EW)', '#9fd3ff'); spawnBoom(dr.x + rnd(-1, 1), dr.y + rnd(-1, 1), 0.3);
        break;
      }
      if (dr.dead) continue;
    }
    const dx = t.x - dr.x, dy = t.y - dr.y, d = Math.sqrt(dx * dx + dy * dy);
    dr.ang = Math.atan2(dy, dx);
    if (d < 0.3) {
      dr.dead = true;
      if (t.kind === 'veh') {
        if (t.bp.mods.cage && rng() < 0.7) { spawnBoom(t.x, t.y, 0.4, '#ffe08a'); fxText(t.x, t.y - 0.6, 'COPE CAGE DETONOU O DRONE', '#9fd3ff'); if (rng() < 0.3) t.comp.sens = Math.max(0, t.comp.sens - 0.3); }
        else { armorHit(t, dr.x, dr.y, { kind: 'heat', pen: dr.pen || 260, inf: 1, blast: 0.4, bld: 30 }, 1, { top: true, rocket: true }); spawnBoom(t.x, t.y, 0.5); }
      } else spawnExplosion(t.x, t.y, 0.8, { kind: 'he', pen: 10, inf: 2.2, blast: 0.8, bld: 20 }, dr.side);
      continue;
    }
    const step = dr.speed * dt;
    dr.x += dx / d * step; dr.y += dy / d * step;
    if (dr.life <= 0) dr.dead = true;
  }
  G.drones = G.drones.filter(d => !d.dead);

  for (const s of G.smokes) s.t += dt;
  G.smokes = G.smokes.filter(s => s.t < s.life);
  for (const f of G.fx) f.t += dt;
  G.fx = G.fx.filter(f => f.t < f.life);
  for (const w of G.wrecks) w.t += dt;
  if (G.wrecks.length > 60) G.wrecks.splice(0, G.wrecks.length - 60);
}

// ---------- Torres de guarda ----------
function updateTowers(dt) {
  for (const b of G.buildings) {
    if (!b.built || !B[b.type].tower) continue;
    b.cd -= dt; if (b.cd > 0) continue;
    if ((b.store.ammo || 0) < 0.003) continue; // sem munição no ninho
    const d = B[b.type], cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = mToTiles(1200);
    // Centro de Comando da Guarda: torres por perto atiram mais rápido e mais forte
    let cmd = 0; for (const o of G.buildings) if (o.built && B[o.type].command && dist(bcx(o), bcy(o), cx, cy) < 22) cmd++;
    cmd = Math.min(2, cmd);
    let best = null, bd = R, bs = -1e18;
    for (const e of G.units) {
      if (!e.alive || e.side !== 1 || !e.seen0) continue;
      const dd = dist(cx, cy, e.x, e.y); if (dd > R) continue;
      let sc = -dd;
      if (d.atGun) sc += e.kind === 'veh' ? 80 : e.kind === 'inf' ? 8 : 0; // canhão AT: veículo primeiro
      else sc += e.kind === 'inf' ? 30 : e.kind === 'veh' ? 12 : 0;        // ninhos de MG: infantaria primeiro
      if (sc > bs) { bs = sc; best = e; bd = dd; }
    }
    if (!best) continue;
    b.cd = (d.atGun ? 2.0 : 0.8) / (1 + 0.15 * cmd);
    b.store.ammo -= 1 / 400;
    fxTracer(cx, cy, best.x, best.y, d.atGun ? '#ffb070' : '#ffd27a', 0.07);
    if (d.atGun) {
      const p = clamp(0.55 * (1 + 0.12 * cmd) * (1 - 0.4 * bd / R) * sizeFactor(best), 0.1, 0.93);
      if (rng() < p) {
        if (best.kind === 'veh') armorHit(best, cx, cy, { kind: 'ke', pen: 320 * (1 + 0.15 * cmd), inf: 0.6, blast: 0.7, bld: 70 }, bd);
        else if (best.kind === 'inf') { infCasualties(best, 1, null); best.supp = Math.min(100, best.supp + 20); }
      }
    } else {
      const p = clamp(0.4 * (1 + 0.2 * cmd) * (1 - 0.5 * bd / R) * sizeFactor(best), 0.05, 0.93);
      if (rng() < p) {
        if (best.kind === 'inf') infCasualties(best, Math.floor(1 + rng() * (1 + cmd * 0.5)), null);
        else armorHit(best, cx, cy, WEAPONS.kord.ammo.AP, bd);
      }
      if (best.kind === 'inf') best.supp = Math.min(100, best.supp + 16);
    }
  }
}

// ---------- Logística: reabastecimento e reparo ----------
let supplyT = 0;
function updateSupply(dt) {
  supplyT -= dt; if (supplyT > 0) return; supplyT = 1;
  const sups = G.buildings.filter(b => b.built && B[b.type].supply);
  for (const u of G.units) {
    if (!u.alive || u.side !== 0 || u.kind === 'drone') continue;
    let inS = null;
    for (const b of sups) if (dist(u.x, u.y, b.x + b.w / 2, b.y + b.h / 2) <= B[b.type].supply) { inS = b; if (b.type === 'oficina') break; }
    u.inSupply = !!inS;
    if (!inS) continue;
    if (u.kind === 'veh') {
      const cap = u.st.fuelL * (G.soc.corruption > 50 ? 1 - (G.soc.corruption - 50) / 100 : 1);
      if (u.fuel < cap) { const need = Math.min(cap - u.fuel, 120); const got = supTake(inS, 'diesel', need / DIESEL_L_PER_T); u.fuel += got * DIESEL_L_PER_T; }
      for (const w of u.weapons) { const wd = WEAPONS[w.id]; if (w.ammo < wd.mag) { const n = Math.min(wd.mag - w.ammo, Math.ceil(wd.mag / 6)); const lots = n / wd.perLot; if (supHas(inS, 'ammo', lots) && (!wd.ligasPerLot || G.res.ligas >= lots * wd.ligasPerLot)) { supTake(inS, 'ammo', lots); if (wd.ligasPerLot) G.res.ligas -= lots * wd.ligasPerLot; w.ammo += n; } } }
      u.wear = Math.max(0, u.wear - 4);
      const shop = inS.type === 'oficina' || inS.type === 'deposito';
      if (shop && G.res.steel > 0.05) {
        const rate = inS.type === 'oficina' ? 0.08 : 0.03;
        let rep = false;
        for (const k of ['mob', 'eng', 'sens']) if (u.comp[k] < 1) { u.comp[k] = Math.min(1, u.comp[k] + rate); rep = true; }
        if (u.hp < u.maxHp) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * rate * 0.5); rep = true; }
        if (inS.type === 'oficina') {
          for (const f in u.compDmg) if (u.compDmg[f] > 0 && G.res.ligas > 0.02) { u.compDmg[f] = Math.max(0, u.compDmg[f] - 0.05); G.res.ligas -= 0.02; }
          if (u.bp.mods.era && u.era < 8 && G.res.explosives > 0.08) { u.era++; G.res.explosives -= 0.08; }
          if (u.bp.mods.aps && u.aps < 4 && G.res.electronics > 0.5) { u.aps++; G.res.electronics -= 0.5; }
          if (u.bp.mods.smoke && u.smoke < 3 && G.res.explosives > 0.02) { u.smoke++; G.res.explosives -= 0.02; }
          if (u.crew < u.maxCrew && laborPool() > 0) { u.crew++; }
        }
        if (rep) G.res.steel -= 0.04;
      }
      if (u.bp.mods.battery || true) u.battery = Math.min(u.bp.mods.battery ? 30 : 3, u.battery + 2);
    } else if (u.kind === 'inf') {
      const d = INF[u.type];
      if (d.rpg && u.rpgAmmo < 6 && supHas(inS, 'explosives', 0.03)) { u.rpgAmmo++; supTake(inS, 'explosives', 0.03); }
      if (d.atgm && u.atgmAmmo < 4 && G.res.explosives > 0.15 && G.res.electronics > 0.1) { u.atgmAmmo++; G.res.explosives -= 0.15; G.res.electronics -= 0.1; }
      // reforços: repõe homens a partir de operários livres
      if (u.men < u.maxMen && !u.merc && !u.penal && laborPool() > 0 && G.res.money > 10 && rng() < 0.25) { u.men++; G.res.money -= 10; }
      u.morale = Math.min(INF[u.type].morale, u.morale + 2);
    }
  }
}

// depósitos avançados só entregam o que os caminhões trouxeram
function supHas(b, k, q) { return b.type === 'deposito' ? (b.store[k] || 0) >= q : G.res[k] >= q; }
function supTake(b, k, q) {
  if (b.type === 'deposito') return takeLocal(b, k, q);
  const t = Math.min(q, G.res[k]); if (t > 0) G.res[k] -= t; return t;
}

// ---------- Separação ----------
function separate(dt) {
  const us = G.units;
  for (let i = 0; i < us.length; i++) {
    const a = us[i]; if (!a.alive || a.kind === 'drone') continue;
    for (let j = i + 1; j < us.length; j++) {
      const b = us[j]; if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      const r = (a.kind === 'veh' ? 0.55 : 0.35) + (b.kind === 'veh' ? 0.55 : 0.35);
      if (d2 < r * r && d2 > 1e-6) {
        const d = Math.sqrt(d2), push = (r - d) * 0.5 * Math.min(1, dt * 6);
        const nx = dx / d, ny = dy / d;
        if (G.direct !== a.id) { a.x -= nx * push; a.y -= ny * push; }
        if (G.direct !== b.id) { b.x += nx * push; b.y += ny * push; }
      }
    }
    // não entrar em edifícios
    const k = idx(clamp(Math.floor(a.x), 0, MAP_W - 1), clamp(Math.floor(a.y), 0, MAP_H - 1));
    if (G.bgrid[k] && !(a.kind === 'inf')) {
      const bb = BIDX.get(G.bgrid[k]);
      if (bb && !B[bb.type].teeth) { const cx = bb.x + bb.w / 2, cy = bb.y + bb.h / 2; const dx = a.x - cx, dy = a.y - cy, d = Math.sqrt(dx * dx + dy * dy) || 1; a.x += dx / d * 0.08; a.y += dy / d * 0.08; }
    }
    a.x = clamp(a.x, 0.2, MAP_W - 0.2); a.y = clamp(a.y, 0.2, MAP_H - 0.2);
  }
}

// ---------- Comando Direto ----------
function enterDirect(u) {
  if (!u || u.kind !== 'veh' || u.side !== 0 || !u.alive) return false;
  G.direct = u.id; u.order = null; u.path = null;
  for (const w of u.weapons) w.manual = true;
  log(`Comando direto assumido: ${u.name}. WASD dirigir · mouse mirar · clique disparar · Q munição · F fumaça · C sair.`, 'event');
  return true;
}
function exitDirect() {
  const u = uById(G.direct);
  if (u) for (const w of u.weapons) w.manual = false;
  G.direct = null;
}
function directDrive(u, dt, keys) {
  u.moving = false;
  if (u.comp.mob <= 0 || u.fuel <= 0 || u.crew <= 0) return;
  const turn = (u.cls === 'perna' ? 2.6 : u.cls === 'lagarta' ? 1.3 : 1.6) * dt;
  if (keys.a) u.ang -= turn; if (keys.d) u.ang += turn;
  let f = 0; if (keys.w) f = 1; if (keys.s) f = -0.45;
  if (!f) return;
  const spd = terrainSpeed(u) * (0.3 + 0.7 * u.comp.mob) * f;
  const nx = u.x + Math.cos(u.ang) * spd * dt, ny = u.y + Math.sin(u.ang) * spd * dt;
  const k = idx(clamp(Math.floor(nx), 0, MAP_W - 1), clamp(Math.floor(ny), 0, MAP_H - 1));
  if (!isFinite(tileCost(u.cls, k, 0, CHASSIS[u.bp.chassis].amphib))) return;
  u.x = nx; u.y = ny; u.moving = true;
  if (!u.silent) u.fuel -= u.st.fuelLph * COMBAT_H_PER_SEC * dt;
  if (u.cls === 'perna') u.legPhase += Math.abs(spd) * dt * 6;
}
function directFire(u) {
  if (!u || !u.alive) return;
  const ws = u.weapons.filter(w => w.cd <= 0 && w.ammo > 0 && w.dis <= 0);
  if (!ws.length) return;
  const w = ws.find(w => w.slot === 'main' || w.slot === 'dorsal' || w.slot === 'armR') || ws[0];
  const wd = WEAPONS[w.id];
  let da = Math.atan2(G.aimY - u.y, G.aimX - u.x) - u.tAng; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  if (Math.abs(da) > 0.2 && TURRETS[u.bp.turret].traverse > 0) return;
  const R = weaponRange(wd);
  let d = dist(u.x, u.y, G.aimX, G.aimY);
  // alvo sob a mira?
  let tgt = null, bd = 0.9;
  for (const e of G.units) if (e.alive && e.side === 1 && e.kind !== 'drone') { const dd = dist(e.x, e.y, G.aimX, G.aimY); if (dd < bd) { bd = dd; tgt = e; } }
  if (tgt && dist(u.x, u.y, tgt.x, tgt.y) <= R * 1.1) { fireWeapon(u, w, tgt, 0, 0, bd < 0.25); return; }
  if (d > R) { const k = R / d; G.aimX = u.x + (G.aimX - u.x) * k; G.aimY = u.y + (G.aimY - u.y) * k; }
  fireWeapon(u, w, null, G.aimX, G.aimY);
}
function directCycleAmmo(u) {
  for (const w of u.weapons) { const keys = Object.keys(WEAPONS[w.id].ammo); if (keys.length > 1) { w.sel = keys[(keys.indexOf(w.sel) + 1) % keys.length]; fxText(u.x, u.y - 0.8, (WEAPONS[w.id].ammo[w.sel].name || w.sel), '#ffd27a'); } }
}

// ---------- Loop de combate ----------
function updateCombat(dt) {
  visT -= dt; if (visT <= 0) { visT = 0.25; computeVisibility(); }
  G._campBoost = combatActive() ? 1 : 6; // marcha de campanha (0.14): sem contato à vista, anda ×6
  if (G.fireCool > 0) G.fireCool = Math.max(0, G.fireCool - dt);
  updateRaids(dt);
  const du = G.direct ? uById(G.direct) : null;
  if (du && typeof KEYS !== 'undefined') directDrive(du, dt, KEYS);
  for (const u of G.units) if (u.alive) updateUnit(u, dt);
  updateProjectiles(dt);
  updateAir(dt);
  updateTowers(dt);
  updateSupply(dt);
  separate(dt);
  // limpar mortos
  const before = G.units.length;
  G.units = G.units.filter(u => u.alive);
  if (G.units.length !== before) { rebuildUID(); if (G.sel) G.sel = G.sel.filter(id => UID.has(id)); }
}

registerSystem({ name: 'combate', phase: 'frame', order: 20, fn: updateCombat });
