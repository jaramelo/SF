'use strict';
// =====================================================================
// DESLOCAMENTO DE CIDADÃOS E TRANSPORTE COLETIVO — Fase 3
// Cidadãos agregados por moradia; emprego decidido pelo custo da viagem
// (a pé ou de ônibus). Ônibus visíveis rodam linhas desenhadas pelo jogador.
// Engenheiros/técnicos continuam num pool global (carros de serviço).
// =====================================================================

const WALK_R = 75;        // tiles a pé (casa → trabalho)
const STOP_R = 25;
const CAR_R = WALK_R * 6;  // tiles de carro (~7 km)         // tiles a pé até um ponto
const BUS_CAP = 40;
const BUS_DIESEL_PER_TILE = 0.00015;
const LINE_COLORS = ['#d99b26', '#4f9fd1', '#c0504d', '#8fbf6a', '#b07ad1', '#e07a3a', '#5ac8b8', '#d1d14f'];

function commuteEff(t) { return clamp(1.05 - t / 160, 0.5, 1); }

// ---------- Geometria das linhas ----------
function lineGeom(l) {
  if (l._geoV === G.roadVer && l._geo) return l._geo;
  const segs = []; let len = 0, ok = true;
  const stops = l.stops.map(bById).filter(Boolean);
  for (let i = 0; i < stops.length; i++) {
    const a = stops[i], b = stops[(i + 1) % stops.length];
    const p = l.kind === 'metro' ? { length: Math.max(1, Math.round(dist(bcx(a), bcy(a), bcx(b), bcy(b)))), pts: [[bcx(a), bcy(a)], [bcx(b), bcy(b)]] } : (l.rail ? railPath(railAccess(a), railAccess(b)) : roadPath(accessTile(a), accessTile(b)));
    if (!p) { ok = false; segs.push(null); continue; }
    segs.push(p); len += p.length;
  }
  l._geo = { segs, len: Math.max(1, len), ok: ok && stops.length >= 2 }; l._geoV = G.roadVer;
  return l._geo;
}
function activeBuses(l) { if (l.rail) return (G.trains || []).filter(t => t.line === l.id && !t.stalled).length; return G.buses.filter(b => b.line === l.id && !b.stalled).length; }
function lineCapacity(l) {
  if (l.kind === 'carga') return 0;
  const g = lineGeom(l); if (!g.ok) return 0;
  const n = activeBuses(l); if (!n) return 0;
  const loops = (gameDaySec() * (l.rail ? 9 : 6)) / g.len;
  return n * (l.kind === 'metro' ? 400 : l.rail ? PASS_TRAIN_CAP : BUS_CAP) * Math.min(3, loops);
}
// distância ao longo da linha de stop i → stop j (sentido da linha)
function rideLen(l, i, j) {
  const g = lineGeom(l); let d = 0, k = i;
  while (k !== j) { d += g.segs[k] ? g.segs[k].length : 999; k = (k + 1) % l.stops.length; if (d > 5000) break; }
  return d;
}

// ---------- Alocação de trabalhadores (substitui o pool global) ----------
function commuteAllocate(m) {
  const total = laborPool(m);
  const pop = Math.max(1, totalPop());
  const share = total / pop;
  const homes = [];
  let cap = 0; for (const b of G.buildings) if (b.built && B[b.type].housing) cap += B[b.type].housing * housingMult();
  const fill = Math.min(1, pop / Math.max(1, cap));
  const HF = typeof housingFill === 'function' ? housingFill(pop) : null; // moradores escolhem as melhores moradias primeiro
  let placed = 0;
  for (const b of G.buildings) {
    if (!b.built || !B[b.type].housing) continue;
    const res = B[b.type].housing * housingMult() * (HF && HF.has(b.id) ? HF.get(b.id) : fill); placed += res;
    b.residents = res; b.workersHome = res * share; b.employed = 0;
    homes.push({ b, x: bcx(b), y: bcy(b), avail: res * share, carAvail: res * share * (typeof carRateNow === 'function' ? carRateNow() : 0) });
  }
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const homeless = Math.max(0, pop - placed);
  if (homeless > 1 && pref) homes.push({ b: pref, x: bcx(pref), y: bcy(pref), avail: homeless * share, squat: true });

  // pontos próximos de cada moradia (cache horário)
  const stops = G.buildings.filter(b => b.built && (b.type === 'ponto' || B[b.type].passenger));
  const stopLines = {};
  for (const l of G.lines) { if (l.kind === 'carga') continue; const g = lineGeom(l); if (!g.ok) continue; l._capLeft = lineCapacity(l); l._load = 0; l.stops.forEach((sid, i) => { (stopLines[sid] = stopLines[sid] || []).push([l, i]); }); }
  const nearStops = (x, y) => stops.filter(s => dist(bcx(s), bcy(s), x, y) <= STOP_R && stopLines[s.id]).map(s => ({ s, d: dist(bcx(s), bcy(s), x, y) }));
  for (const h of homes) h.stops = nearStops(h.x, h.y);

  let eng = G.pop.engineers;
  const L = { total, used: 0, eng, engUsed: 0, walk: 0, bus: 0, unreach: 0 };
  for (const b of (G.sortedB || G.buildings)) { // chamada direta antes do refreshCaches não quebra
    const d = B[b.type];
    b.walkers = 0; b.riders = 0; b.unreach = false;
    if (!b.built || b.priority === 0) { b.staff = 0; b.engStaff = d.eng ? 0 : 1; continue; }
    const w = d.workers || 0, e = d.eng || 0;
    const ae = Math.min(e, eng); eng -= ae; L.engUsed += ae;
    b.engStaff = e ? ae / e : 1;
    if (!w) { b.staff = 1; b.commute = 1; continue; }
    const wx = bcx(b), wy = bcy(b);
    const ws = nearStops(wx, wy);
    const opts = [];
    let reachable = false;
    for (const h of homes) {
      const dd = dist(h.x, h.y, wx, wy);
      if (dd <= WALK_R * 2.5) reachable = true;
      if (h.avail < 0.5) continue;
      if (dd <= WALK_R) opts.push({ h, t: dd * 2, line: null });
      else if (dd <= WALK_R * 2.5) opts.push({ h, t: dd * 4.5, line: null, longWalk: true }); // caminhada exaustiva
      // quem tem carro alcança empregos bem mais longe (o engarrafamento entra depois como atraso)
      if (dd > WALK_R && dd <= CAR_R && h.carAvail > 0.5) { opts.push({ h, t: dd * 1.2 + 20, line: null, car: true }); reachable = true; }
      if (!h.stops.length || !ws.length) continue;
      let best = null;
      for (const hs of h.stops) for (const [l, i] of stopLines[hs.s.id]) for (const wsx of ws) {
        const lj = (stopLines[wsx.s.id] || []).find(x => x[0] === l); if (!lj || lj[1] === i) continue;
        const n = Math.max(1, activeBuses(l));
        const t = hs.d * 2 + rideLen(l, i, lj[1]) * (l.rail ? 0.22 : 0.35) + wsx.d * 2 + (lineGeom(l).len * 0.35) / (2 * n);
        if (!best || t < best.t) best = { h, t, line: l };
      }
      if (best) reachable = true;
      if (best && (dd > WALK_R || best.t < dd * 2)) opts.push(best);
    }
    opts.sort((a, b) => a.t - b.t);
    let need = w, effSum = 0;
    for (const o of opts) {
      if (need <= 0) break;
      let take = Math.min(need, o.h.avail);
      if (o.line) take = Math.min(take, Math.max(0, o.line._capLeft));
      if (o.car) take = Math.min(take, o.h.carAvail);
      if (take <= 0) continue;
      o.h.avail -= take; need -= take; effSum += take * commuteEff(o.t); if (o.car) { o.h.carAvail -= take; L.car = (L.car || 0) + take; }
      o.h.b.employed = (o.h.b.employed || 0) + take;
      if (o.line) { o.line._capLeft -= take; o.line._load += take; b.riders += take; L.bus += take; } else { b.walkers += take; L.walk += take; }
    }
    const got = w - need;
    b.staff = got / w; b.commute = got > 0 ? effSum / got : 1;
    b.unreach = need > 0.5 && !reachable;
    b.laborShort = need > 0.5 && reachable;
    if (b.unreach) L.unreach++;
    L.used += got;
  }
  let idle = 0; for (const h of homes) idle += h.avail;
  L.idle = idle; L.used = Math.round(L.used);
  for (const l of G.lines) l.load = l._load || 0;
  G.labor = L;
}

// ---------- Linhas e ônibus ----------
function createLine(stopIds) {
  const stops = stopIds.map(bById).filter(Boolean);
  if (stops.length < 2) return 'Uma linha precisa de pelo menos 2 pontos.';
  const gar = G.buildings.filter(b => b.built && b.type === 'garagem').sort((a, b) => dist(bcx(a), bcy(a), bcx(stops[0]), bcy(stops[0])) - dist(bcx(b), bcy(b), bcx(stops[0]), bcy(stops[0])))[0];
  if (!gar) return 'Construa uma Garagem de Ônibus primeiro.';
  const l = { id: (G.nextLine = (G.nextLine || 0) + 1), name: 'Linha ' + (G.nextLine), color: LINE_COLORS[(G.nextLine - 1) % LINE_COLORS.length], stops: stopIds.slice(), garage: gar.id, load: 0, kind: 'bus' };
  const g = lineGeom(l);
  if (!g.ok) return 'Os pontos não estão ligados pela malha viária (ou algum ponto está sem acesso).';
  G.lines.push(l);
  addBus(l); addBus(l);
  log(`${l.name} criada: ${stopIds.length} pontos, ${g.len} tiles de percurso.`, 'good');
  return null;
}
function addBus(l) {
  const c = { steel: 8, money: 200 };
  if (!canAfford(c)) { log('Recursos insuficientes para o ônibus (8 t aço, 200₴).', 'bad'); return false; }
  const gar = bById(l.garage); if (!gar) return false;
  if (G.buses.filter(b => b.garage === gar.id).length >= 16) { log('Garagem lotada (16 ônibus).', 'bad'); return false; }
  pay(c);
  const a = accessTile(gar) >= 0 ? accessTile(gar) : accessTile(bById(l.stops[0]));
  const n = G.buses.filter(b => b.line === l.id).length;
  G.buses.push({ id: (G.nextBus = (G.nextBus || 0) + 1), line: l.id, garage: gar.id, x: a % MAP_W + 0.5, y: ((a / MAP_W) | 0) + 0.5, ang: 0, seg: n % l.stops.length, pi: 0, wait: n * 2, toStart: true, path: null, fuelAcc: 0, stalled: false });
  return true;
}
function removeBus(l) { const i = G.buses.findIndex(b => b.line === l.id); if (i >= 0) { G.buses.splice(i, 1); G.res.steel += 3; } }
function deleteLine(id) { G.lines = G.lines.filter(l => l.id !== id); G.buses = G.buses.filter(b => b.line !== id); }

function updateBuses(dt) {
  const noDiesel = RESRAW.diesel < 0.05;
  for (let i = G.buses.length - 1; i >= 0; i--) {
    const bus = G.buses[i];
    const l = G.lines.find(x => x.id === bus.line);
    const gar = bById(bus.garage);
    if (!l || !gar) { G.buses.splice(i, 1); continue; }
    if (l.stops.some(id => !bById(id))) { l.stops = l.stops.filter(id => bById(id)); l._geo = null; if (l.stops.length < 2) { deleteLine(l.id); log(`${l.name} desativada: pontos destruídos.`, 'bad'); continue; } bus.seg = 0; bus.path = null; }
    const g = lineGeom(l);
    const staffOk = gar.built && gar.staff > 0.2;
    bus.stalled = noDiesel || !g.ok || !staffOk;
    if (bus.stalled) continue;
    if (bus.wait > 0) { const hh = (G.time % 1) * 24, peak = (hh >= 6.5 && hh <= 9.5) || (hh >= 16.5 && hh <= 19.5), night = hh < 5 || hh > 22; bus.wait -= dt * (peak ? 1.7 : night ? 0.45 : 1); continue; } // pico: mais frequência; madrugada: menos
    if (!bus.path) {
      const from = G.road[truckTile(bus)] ? truckTile(bus) : nearestRoad(truckTile(bus));
      const target = accessTile(bById(l.stops[bus.seg]));
      bus.path = roadPath(from, target); bus.pi = 0;
      if (!bus.path) { bus.seg = (bus.seg + 1) % l.stops.length; bus.wait = gameHoursToRealSec(0.1); continue; }
    }
    if (bus.pi >= bus.path.length) { bus.path = null; bus.seg = (bus.seg + 1) % l.stops.length; bus.wait = gameHoursToRealSec(0.05); continue; } // parada no ponto: ~3 min de jogo
    let budget = (typeof busSpeed === 'function' ? busSpeed(truckTile(bus)) : truckSpeed(truckTile(bus)) * 0.85) * dt;
    while (budget > 0 && bus.pi < bus.path.length) {
      const k = bus.path[bus.pi];
      const tx = k % MAP_W + 0.5, ty = ((k / MAP_W) | 0) + 0.5;
      const dx = tx - bus.x, dy = ty - bus.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d <= budget) { bus.x = tx; bus.y = ty; bus.pi++; bus.fuelAcc += BUS_DIESEL_PER_TILE; budget -= d; if (d > 1e-6) bus.ang = Math.atan2(dy, dx); }
      else { bus.x += dx / d * budget; bus.y += dy / d * budget; bus.ang = Math.atan2(dy, dx); budget = 0; }
    }
    if (bus.fuelAcc > 0.02) { G.res.diesel -= bus.fuelAcc; bus.fuelAcc = 0; }
  }
}

// ---------- Renderização ----------
function drawLinesOverlay() {
  const z = cam.z;
  for (const l of G.lines) {
    const g = lineGeom(l); ctx.strokeStyle = hexA(l.color, 0.55); ctx.lineWidth = Math.max(2, z * 0.18);
    for (const p of g.segs) { if (!p) continue; ctx.beginPath(); if (p.pts) p.pts.forEach((pt, i) => { const [x, y] = w2s(pt[0], pt[1]); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); else p.forEach((k, i) => { const [x, y] = w2s(k % MAP_W + 0.5, ((k / MAP_W) | 0) + 0.5); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); }
    ctx.lineWidth = 1;
  }
  for (const s of G.buildings) if (s.built && s.type === 'ponto') { const [x, y] = w2s(bcx(s), bcy(s)); ctx.strokeStyle = 'rgba(159,211,255,0.35)'; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.arc(x, y, STOP_R * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  const sel = G.selB;
  if (sel && (B[sel.type].workers || B[sel.type].housing)) { const [x, y] = w2s(bcx(sel), bcy(sel)); ctx.strokeStyle = 'rgba(143,191,106,0.7)'; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(x, y, WALK_R * z, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  if (UI.lineDraft && UI.lineDraft.length) {
    ctx.strokeStyle = '#ffd27a'; ctx.setLineDash([4, 4]); ctx.beginPath();
    UI.lineDraft.forEach((id, i) => { const s = bById(id); if (!s) return; const [x, y] = w2s(bcx(s), bcy(s)); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    if (UI.mouseTile) { const [x, y] = w2s(UI.mouseTile[0] + 0.5, UI.mouseTile[1] + 0.5); ctx.lineTo(x, y); }
    ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawBuses() {
  const z = cam.z, L = Math.max(9, z * 1.0), W = Math.max(4, z * 0.34);
  for (const b of G.buses) {
    const [x, y] = w2s(b.x, b.y);
    if (x < -20 || y < -20 || x > cv.width + 20 || y > cv.height + 20) continue;
    const l = G.lines.find(q => q.id === b.line);
    ctx.save(); ctx.translate(x, y); ctx.rotate(b.ang);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-L / 2 + 1, -W / 2 + 1, L, W);
    ctx.fillStyle = l ? l.color : '#ccc'; ctx.fillRect(-L / 2, -W / 2, L, W);
    ctx.fillStyle = 'rgba(20,30,40,0.7)'; for (let i = 0; i < 4; i++) ctx.fillRect(-L / 2 + 2 + i * L / 4.5, -W / 2 + 1, L / 6, W - 2);
    if (b.stalled) { ctx.fillStyle = '#d9533b'; ctx.fillRect(-1, -W, 2, 2); }
    ctx.restore();
  }
}

registerSystem({ name: 'transporte', phase: 'frame', order: 40, fn: updateBuses });
