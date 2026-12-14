'use strict';
// =====================================================================
// SERVIÇOS E SEGURANÇA — Fase F
// Cobertura por TEMPO de deslocamento (Dijkstra multi-origem na malha viária),
// polícia/gangues/prisões/polícia secreta, incêndios e bombeiros, ambulâncias,
// defesa civil, reparos, cemitérios, assistência social, templos por fé.
// =====================================================================

const SVC = () => DATA.services;
function SST() { return G.svcStats || (G.svcStats = { fires: 0, extinguished: 0, burned: 0, incidents: 0, rescued: 0, diedWaiting: 0, arrests: 0 }); }
const SVC_PRED = {
  police: d => !!d.police, fire: d => !!d.fireStation, health: d => !!d.health, amb: d => !!d.ambulances,
  school: d => !!d.school && (d.slevel || 1) === 1, school2: d => !!d.school && d.slevel === 2, creche: d => !!d.creche,
  leisure: d => !!d.leisure, shop: d => !!d.shop, faith: d => !!d.faith, social: d => !!(d.soup || d.shelter),
  civil: d => !!d.civil, repair: d => !!d.repair,
};
const REACH = {}; let svcSigCache = -1, svcG = null;

function svcSig() { let s = (G.roadVer || 0) * 1e7 + G.nextId; for (const b of G.buildings) if (b.built) s += b.id * 3; return s; }
const SVC_LIST = {};
function svcList(kind) { let L = SVC_LIST[kind]; if (!L || L.key !== svcSigCache || L.g !== G) L = SVC_LIST[kind] = { key: svcSigCache, g: G, list: G.buildings.filter(s => s.built && SVC_PRED[kind](B[s.type])) }; return L.list; }
function svcRefresh() {
  if (svcG !== G) { svcG = G; svcSigCache = -1; for (const k in REACH) REACH[k].key = -1; } // partida nova: caches não vazam
  const s = svcSig(); if (s !== svcSigCache) { svcSigCache = s; for (const k in REACH) REACH[k].key = -1; }
}
function reachField(kind) {
  let F = REACH[kind];
  if (F && F.key === svcSigCache) return F;
  // Float64: com Float32 o custo arredondado para baixo (3,2 → 3,1999998) fazia "c > cost[k]" descartar o nó
  if (!F) F = REACH[kind] = { cost: new Float64Array(MAP_W * MAP_H), src: new Int32Array(MAP_W * MAP_H), key: -1 };
  F.cost.fill(Infinity); F.src.fill(0);
  const walk = SVC().kinds[kind].walk, lim = SVC().kinds[kind].reach * 2, heap = [];
  for (const b of G.buildings) {
    if (!b.built || !SVC_PRED[kind](B[b.type])) continue;
    const k = accessTile(b); if (k < 0) continue;
    if (F.cost[k] > 0) { F.cost[k] = 0; F.src[k] = b.id; heapPush(heap, [0, k]); }
  }
  while (heap.length) {
    const [c, k] = heapPop(heap); if (c > F.cost[k]) continue;
    const x = k % MAP_W, y = (k / MAP_W) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + (d === 0 ? 1 : d === 1 ? -1 : 0), ny = y + (d === 2 ? 1 : d === 3 ? -1 : 0);
      if (!inb(nx, ny)) continue; const nk = idx(nx, ny), r = G.road[nk];
      if (!r || G.bgrid[nk] || (r === 5 && !walk)) continue;
      const nc = c + (walk ? (r === 4 ? 99 : 1) : roadCost(nk));
      if (nc < F.cost[nk] && nc <= lim) { F.cost[nk] = nc; F.src[nk] = F.src[k]; heapPush(heap, [nc, nk]); }
    }
  }
  F.key = svcSigCache;
  return F;
}
// serviço que atende o prédio b (por tempo de deslocamento); sem acesso viário, cai no raio antigo
function svcReach(b, kind, pred, reach) {
  const R = reach || SVC().kinds[kind].reach;
  const k = accessTile(b);
  if (k < 0) { // sem acesso viário: raio em linha reta, só entre os prédios daquele serviço (lista em cache)
    let best = null, bd = R * 0.7; const bx = bcx(b), by = bcy(b);
    for (const s of svcList(kind)) { if (!s.built || (pred && !pred(s))) continue; const d = dist(bcx(s), bcy(s), bx, by); if (d <= bd) { bd = d; best = s; } }
    return best;
  }
  const F = reachField(kind), c = F.cost[k];
  if (!(c <= R)) return null;
  const s = bById(F.src[k]); return s && (!pred || pred(s)) ? s : null;
}
function svcTime(b, kind) { const k = accessTile(b); if (k < 0) return Infinity; return reachField(kind).cost[k]; }

// ---------- veículos de serviço (viaturas, caminhões de bombeiro, ambulâncias, reparos) ----------
const VEH_COL = { police: '#3a6fd0', fire: '#c8322a', amb: '#f2f2f2', repair: '#c9a13b' };
function svcDispatch(kind, from, target, job) {
  const a = accessTile(from), t = accessTile(target);
  const p = a >= 0 && t >= 0 ? roadPath(a, t) : null;
  if (!p) return null;
  const v = { id: G.nextSvc = (G.nextSvc || 0) + 1, kind, from: from.id, to: target.id, path: p, pi: 0, x: p[0] % MAP_W + 0.5, y: ((p[0] / MAP_W) | 0) + 0.5, st: 'go', job: job || null, t: 0 };
  (G.svcVeh = G.svcVeh || []).push(v); return v;
}
function busyVeh(b, kind) { return (G.svcVeh || []).filter(v => v.from === b.id && v.kind === kind).length; }
function svcVehFrame(dt) {
  if (!G.svcVeh || !G.svcVeh.length) return;
  const hrs = realSecToHours(dt), step = SVC().vehTilesPerHour * hrs;
  for (const v of G.svcVeh.slice()) {
    if (v.st === 'work') { v.t -= hrs; if (v.t <= 0) vehDone(v); continue; }
    let budget = step * (G.rain ? 0.8 : 1);
    while (budget > 0) {
      const k = v.path[v.pi + 1];
      if (k === undefined) { vehArrive(v); break; }
      const tx = k % MAP_W + 0.5, ty = ((k / MAP_W) | 0) + 0.5, d = Math.hypot(tx - v.x, ty - v.y);
      if (d <= budget) { v.x = tx; v.y = ty; v.pi++; budget -= d; } else { v.x += (tx - v.x) / d * budget; v.y += (ty - v.y) / d * budget; budget = 0; }
    }
  }
}
function vehArrive(v) {
  if (v.st === 'back') { G.svcVeh.splice(G.svcVeh.indexOf(v), 1); return; }
  const tb = bById(v.to);
  if (v.kind === 'fire') { v.st = 'work'; v.t = 99; return; }
  if (v.kind === 'amb') { v.st = 'work'; v.t = 0.3; return; }
  if (v.kind === 'repair') { v.st = 'work'; v.t = tb ? 2 + 4 * (1 - tb.hp / tb.maxHp) : 0; return; }
  if (v.kind === 'police') { v.st = 'work'; v.t = 0.5 + rng() * 1.5; return; }
  vehDone(v);
}
function vehDone(v) {
  const tb = bById(v.to), home = bById(v.from);
  if (v.kind === 'amb' && v.job) { const inc = v.job; inc.picked = true; G.pop.wounded += inc.n; SST().rescued += inc.n; }
  if (v.kind === 'repair' && tb) { const c = Math.min(G.res.concrete, tb.maxHp * (1 - tb.hp / tb.maxHp) * 0.01); G.res.concrete -= c; tb.hp = Math.min(tb.maxHp, tb.hp + c / 0.01); if (B[tb.type].housing) tb.condition = Math.min(100, (tb.condition || 0) + 15); tb.repairing = false; }
  if (v.kind === 'police' && home) { // patrulha: escolhe outro ponto
    const pts = G.buildings.filter(b => b.built && B[b.type].housing && accessTile(b) >= 0 && svcReach(b, 'police') === home);
    const nxt = pts.length ? pickA(pts) : null;
    if (nxt && G.svcVeh.filter(x => x.from === home.id && x.kind === 'police').length <= policeCars(home)) { const p = roadPath(accessTile(tb || home), accessTile(nxt)); if (p) { Object.assign(v, { path: p, pi: 0, st: 'go', to: nxt.id }); return; } }
  }
  // volta para a base
  const p = home && tb ? roadPath(accessTile(tb), accessTile(home)) : null;
  if (!p) { G.svcVeh.splice(G.svcVeh.indexOf(v), 1); return; }
  Object.assign(v, { path: p, pi: 0, st: 'back', job: null });
}

// ---------- polícia, prisões, gangues, polícia secreta ----------
function policeCars(st) { const d = B[st.type]; return Math.max(0, Math.round((d.police.cars || 2) * (st.staff || 0))); }
function policeCovAt(home) {
  if (!home) return 0;
  const st = svcReach(home, 'police', s => s.staff > 0.2);
  return st ? (st.pcov || 0) : 0;
}
function prisonCap() { let c = 0; for (const b of G.buildings) if (b.built && B[b.type].prison) c += B[b.type].prison * Math.min(1, (b.staff || 0) + 0.3); return c; }
function secretMode() { return G.buildings.some(b => b.built && B[b.type].secret && b.staff > 0.3) ? (G.secret || 'off') : 'off'; }
function secretFx() { return SVC().secret[secretMode()]; }

function policeDay() {
  const W = agentW();
  // cobertura de cada delegacia = efetivo / moradores na sua área
  const catch_ = new Map();
  for (const h of G.buildings) { if (!h.built || !B[h.type].housing) continue; const st = svcReach(h, 'police'); if (st) catch_.set(st.id, (catch_.get(st.id) || 0) + (h.residents || 0)); }
  for (const st of G.buildings) {
    const d = B[st.type]; if (!st.built || !d.police) continue;
    const officers = d.police.officers * (st.staff || 0) * Math.max(0.3, st.eff || 0);
    st.pcov = clamp(officers * SVC().officersPer / Math.max(1, catch_.get(st.id) || 0), 0, 1);
    const want = policeCars(st), have = busyVeh(st, 'police');
    for (let i = have; i < want; i++) { const pts = G.buildings.filter(b => b.built && B[b.type].housing && accessTile(b) >= 0 && svcReach(b, 'police') === st); if (pts.length) svcDispatch('police', st, pickA(pts)); }
  }
  // prisões: os mais propensos ao crime nas áreas cobertas
  const det = SVC().deterrence[G.laws.penal] || 1, sentence = SVC().sentence[G.laws.penal] || 20;
  let arrests = 0;
  for (const a of G.agents) {
    if (a.jail > G.time || a.ageG !== 'a' || a.crim < 0.15) continue;
    const cov = policeCovAt(bById(a.home) || squat());
    if (rng() < a.crim * cov * 0.12 * det) { a.jail = G.time + sentence; a.home = 0; a.job = 0; a.path = null; arrests++; if (a.gang) { const g = (G.gangs || []).find(x => x.id === a.gang); if (g) g.strength -= 3; a.gang = 0; } }
  }
  for (const a of G.agents) if (a.jail && a.jail <= G.time) { a.jail = 0; a.crim *= 0.7; }
  const jailed = G.agents.filter(a => a.jail > G.time).length, cap = prisonCap();
  // presos no agregado: removidos da força de trabalho comum
  const want = Math.round(jailed * W), delta = want - (G.jailedPop || 0);
  if (delta > 0) G.pop.commoners = Math.max(0, G.pop.commoners - delta);
  else G.pop.commoners += -delta;
  G.pop.prisoners = Math.max(0, (G.pop.prisoners || 0) + delta); G.jailedPop = want;
  if (want > cap * 1.05) { // superlotação: soltura antecipada e rebelião
    const free = G.agents.filter(a => a.jail > G.time).sort((x, y) => x.jail - y.jail).slice(0, Math.ceil((want - cap) / W));
    for (const a of free) a.jail = G.time;
    if (cap > 0 && rng() < 0.15) { G.soc.radical += 2; log('Rebelião no presídio superlotado: colchões queimados, guardas feridos.', 'bad'); addIncident(G.buildings.find(b => B[b.type].prison), 3 + ((rng() * 6) | 0), 'rebelião'); }
    else if (!cap && arrests) log('Sem presídio: detidos soltos após fichamento (a polícia perde o efeito dissuasório).', 'event');
  }
  SST().arrests = arrests;
  // gangues
  gangDay();
  // polícia secreta
  const fx = secretFx();
  if (fx.morale) G.soc.morale = clamp(G.soc.morale - fx.morale, 0, 100);
  if (secretMode() === 'terror') for (const a of G.agents) if (a.ageG === 'a' && a.griev > 85 && (a.ideo === 'lib' || a.ideo === 'teo') && rng() < 0.03) { a.jail = G.time + 60; a.home = 0; a.job = 0; SST().disappeared = (SST().disappeared || 0) + 1; }
}
function gangDay() {
  G.gangs = G.gangs || [];
  const S = SVC(), fx = secretFx(), gs = G.groupStats || {};
  for (const g in gs) {
    const st = gs[g]; if (G.gangs.some(x => x.turf === +g)) continue;
    if (st.crime >= 6 && G.soc.blackMarket > 25 && rng() < 0.08) {
      const used = new Set(G.gangs.map(x => x.name)), name = S.gangNames.find(n => !used.has(n)) || 'Gangue ' + (G.gangs.length + 1);
      G.gangs.push({ id: (G.gangs.reduce((m, x) => Math.max(m, x.id), 0)) + 1, name, turf: +g, strength: 15, born: G.time });
      log(`Nasce uma gangue ${groupName(+g)}: "${name}". Extorsão, contrabando e recrutamento de jovens sem futuro.`, 'bad');
    }
  }
  for (const gg of G.gangs.slice()) {
    const members = G.agents.filter(a => a.gang === gg.id && !(a.jail > G.time));
    for (const a of G.agents) if (!a.gang && a.ageG === 'a' && !(a.jail > G.time) && a.crim > 0.3 && groupOf(a) === gg.turf && rng() < 0.05) a.gang = gg.id;
    const st = gs[gg.turf] || { crime: 0 }, home = G.buildings.filter(b => b.built && B[b.type].housing && districtOf(b) === gg.turf);
    const cov = home.length ? home.reduce((s, h) => s + policeCovAt(h), 0) / home.length : 0;
    gg.strength = clamp(gg.strength + st.crime * 0.4 + members.length * 0.15 - cov * 9 - fx.gang, 0, 100);
    gg.members = members.length; gg.cov = cov;
    G.res.money -= gg.strength * 0.25; // extorsão
    G.soc.blackMarket = clamp(G.soc.blackMarket + gg.strength * 0.015, 0, 100);
    if (cov > 0.4 && gg.strength > 30 && rng() < 0.12) { const n = 1 + ((rng() * 4) | 0); addIncident(pickA(home) || squat(), n, 'tiroteio'); gg.strength -= 8; log(`Tiroteio entre a polícia e "${gg.name}": ${n} feridos.`, 'bad'); }
    if (gg.strength <= 2) { for (const a of G.agents) if (a.gang === gg.id) a.gang = 0; G.gangs.splice(G.gangs.indexOf(gg), 1); log(`A gangue "${gg.name}" foi desmantelada.`, 'good'); }
  }
  if (G.gangs.length >= 2 && rng() < 0.1) { const [a, b] = G.gangs.slice().sort((x, y) => y.strength - x.strength); const n = 2 + ((rng() * 5) | 0); addIncident(squat(), n, 'guerra de gangues'); a.strength -= 4; b.strength -= 6; log(`Guerra de gangues: "${a.name}" contra "${b.name}". ${n} feridos.`, 'bad'); }
}

// ---------- incidentes e ambulâncias ----------
function addIncident(b, n, kind) {
  if (!b || n <= 0) return;
  G.incidents = G.incidents || [];
  const inc = { id: G.time + Math.random(), bid: b.id, n, kind, t: G.time, picked: false, sent: false };
  G.incidents.push(inc); SST().incidents += 1;
  return inc;
}
function ambulanceHour() {
  if (!G.incidents || !G.incidents.length) return;
  for (const inc of G.incidents.slice()) {
    if (inc.picked) { G.incidents.splice(G.incidents.indexOf(inc), 1); continue; }
    const b = bById(inc.bid);
    if (!inc.sent && b) {
      const h = svcReach(b, 'amb', s => s.staff > 0.2 && busyVeh(s, 'amb') < Math.round(B[s.type].ambulances * s.staff));
      if (h && svcDispatch('amb', h, b, inc)) inc.sent = true;
    }
    if (G.time - inc.t > 0.5 && !inc.picked) { // ninguém veio: parte morre na rua
      const dead = Math.round(inc.n * 0.35); G.pop.commoners = Math.max(0, G.pop.commoners - dead); G.dayStats.deaths += dead; G.pop.wounded += inc.n - dead; SST().diedWaiting += dead;
      if (dead) log(`Sem socorro a tempo (${inc.kind}): ${dead} mortos.`, 'bad');
      inc.picked = true;
    }
  }
}

// ---------- incêndios ----------
function flammability(d, b) { return b.type === 'favela' || b.type === 'z_barraco' ? 3 : d.out && d.workers ? 1.4 : d.housing ? 1 : 0.6; }
function igniteBuilding(b, why) {
  if (!b || !b.built || b.fire || B[b.type].road || B[b.type].wall || B[b.type].teeth) return false;
  b.fire = 0.15; b.fireWhy = why || 'acidente'; SST().fires++;
  if (G.time - (G.fireLogT || -9) > 0.3) { log(`🔥 Incêndio: ${B[b.type].name} (${b.fireWhy}).`, 'bad'); G.fireLogT = G.time; }
  return true;
}
function fireDay() {
  const winter = seasonIdx() === 3, kom = housingMult() > 1;
  for (const b of G.buildings) {
    if (!b.built || b.fire || b.type === 'prefeitura') continue; const d = B[b.type];
    let p = 0;
    if (b.type === 'favela' || b.type === 'z_barraco') p = 0.004;
    else if (d.out && d.workers) p = 0.0015 * (1 + (100 - (b.condition || 100)) / 40);
    else if (d.housing) p = 0.0006;
    if (d.housing && winter) p *= 2.2; if (d.housing && kom) p *= 1.5;
    if (rng() < p) igniteBuilding(b, d.housing && winter ? 'aquecedor improvisado' : d.out ? 'acidente industrial' : 'curto-circuito');
  }
}
function fireHour(h) {
  const F = SVC().fire;
  for (const b of G.buildings.slice()) {
    if (!b.fire) continue; const d = B[b.type];
    const trucks = (G.svcVeh || []).filter(v => v.kind === 'fire' && v.to === b.id && v.st === 'work').length;
    b.fire = clamp(b.fire + (F.growPerHour * flammability(d, b) * (G.rain ? 0.5 : 1) - F.selfFight - trucks * F.fightPerHour * (b.watered > 0.5 || b.waterGrid >= 0 ? 1.4 : 1)) * h, 0, 1);
    // chama os bombeiros
    if (b.fire > 0 && !(G.svcVeh || []).some(v => v.kind === 'fire' && v.to === b.id)) {
      const st = svcReach(b, 'fire', s => s.staff > 0.2 && busyVeh(s, 'fire') < Math.round(B[s.type].fireStation.trucks * s.staff));
      if (st) svcDispatch('fire', st, b);
    }
    if (b.fire <= 0) { b.fire = 0; for (const v of (G.svcVeh || [])) if (v.kind === 'fire' && v.to === b.id && v.st === 'work') v.t = 0; SST().extinguished++; continue; }
    b.hp -= b.maxHp * F.dmgPerHour * b.fire * h;
    // propagação
    if (rng() < b.fire * 0.22 * h) {
      const nb = G.buildings.filter(o => o !== b && o.built && !o.fire && Math.max(o.x - (b.x + b.w), b.x - (o.x + o.w), o.y - (b.y + b.h), b.y - (o.y + o.h)) < F.spreadR);
      if (nb.length) { const o = pickA(nb); if (rng() < 0.5 * flammability(B[o.type], o)) igniteBuilding(o, 'fogo que se alastrou'); }
    }
    if (rng() < 0.3 * h) G.smokes.push({ x: bcx(b) + rnd(-0.3, 0.3), y: bcy(b), r: 0.8 + b.fire, t: 0, life: 6 });
    if (b.hp <= 0) {
      const res = b.residents || 0, civ = civilCovAt(b);
      const dead = Math.round(res * 0.04 * (1 - civ * 0.7)), hurt = Math.round(res * 0.08);
      if (dead) { G.pop.commoners = Math.max(0, G.pop.commoners - dead); G.dayStats.deaths += dead; }
      if (hurt) addIncident(b, hurt, 'incêndio');
      log(`${B[b.type].name} destruído pelo fogo.${dead ? ` ${dead} mortos.` : ''}`, 'bad');
      SST().burned++;
      for (const v of G.svcVeh || []) if (v.to === b.id) v.t = 0;
      removeBuilding(b, true);
    } else if (b.fire > 0.5 && b.residents && rng() < 0.15 * h) addIncident(b, 1 + ((rng() * 3) | 0), 'incêndio');
  }
}

// ---------- defesa civil, reparos, cemitérios, assistência, fé ----------
function civilCovAt(b) { return svcReach(b, 'civil', s => s.staff > 0.2) ? 1 : 0; }
function repairDay() {
  for (const st of G.buildings) {
    const d = B[st.type]; if (!st.built || !d.repair || (st.staff || 0) < 0.2) continue;
    let free = Math.round(d.repair * st.staff) - busyVeh(st, 'repair');
    if (free <= 0) continue;
    const todo = G.buildings.filter(b => b.built && !b.fire && !b.repairing && (b.hp < b.maxHp * 0.92 || (B[b.type].housing && b.condition < 60)) && svcReach(b, 'repair') === st)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
    for (const b of todo) { if (free <= 0 || G.res.concrete < 1) break; if (svcDispatch('repair', st, b)) { b.repairing = true; free--; } }
  }
}
function burialDay() {
  const deaths = G.lastDayDeaths || 0;
  G.burial = G.burial || { backlog: 0, buried: 0, cremated: 0 };
  const Bu = G.burial; Bu.backlog += deaths;
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || Bu.backlog <= 0) continue;
    if (d.cremate && (b.staff || 0) > 0.2) { const n = Math.min(Bu.backlog, d.cremate * b.staff, (G.res.coal || 0) / 0.02); Bu.backlog -= n; G.res.coal -= n * 0.02; Bu.cremated += n; }
    if (d.cemetery) { b.graves = b.graves || 0; const n = Math.min(Bu.backlog, d.cemetery - b.graves, 40); b.graves += n; Bu.backlog -= n; Bu.buried += n; }
  }
  const informal = Bu.backlog * 0.2; Bu.backlog -= informal; Bu.informal = (Bu.informal || 0) + informal; // famílias enterram em quintais e terrenos baldios
  if (Bu.backlog > SVC().burial.backlogHealth + totalPop() * 0.02) {
    G.soc.health = clamp(G.soc.health - 0.6, 0, 100); G.soc.morale = clamp(G.soc.morale - 0.4, 0, 100);
    if (G.politics && G.politics.blocs && G.politics.blocs.igreja) G.politics.blocs.igreja.approval = Math.max(0, G.politics.blocs.igreja.approval - 1);
    if (Math.floor(G.time) % 5 === 0) log(`${Math.round(Bu.backlog)} corpos sem sepultura: risco de epidemia. Construa um cemitério ou crematório.`, 'bad');
  }
}
function socialDay2() {
  // abrigos e refeitórios: sem-teto atendidos
  let beds = 0, soup = 0;
  const shelters = G.buildings.filter(b => b.built && B[b.type].shelter && (b.staff || 0) > 0.2);
  const kitchens = G.buildings.filter(b => b.built && B[b.type].soup && (b.staff || 0) > 0.2);
  for (const s of shelters) s.left = B[s.type].shelter / agentW();
  for (const k of kitchens) k.left = Math.min(B[k.type].soup, ((k.store && k.store.food) || 0) / 0.0015) / agentW();
  const sq = squat();
  for (const a of G.agents) {
    a.sheltered = false; a.fed = false;
    if (a.home || a.jail > G.time) continue;
    const at = sq;
    const s = shelters.find(x => x.left >= 1 && (!at || dist(bcx(x), bcy(x), bcx(at), bcy(at)) < 40)); if (s) { s.left--; a.sheltered = true; beds++; }
    const k = kitchens.find(x => x.left >= 1); if (k) { k.left--; a.fed = true; soup++; }
  }
  const W = agentW();
  for (const k of kitchens) { const used = (B[k.type].soup / W - k.left) * W * 0.0015; takeLocal(k, 'food', used); }
  SST().sheltered = Math.round(beds * W); SST().fed = Math.round(soup * W);
}
function faithBonus(a, home) {
  if (a.rel === 'ate' || !home) return 0;
  const t = svcReach(home, 'faith', s => (B[s.type].faith === true ? 'ort' : B[s.type].faith) === a.rel);
  return t ? 6 : -3;
}
function crecheLabor() { let c = 0; for (const b of G.buildings) if (b.built && B[b.type].creche) c += B[b.type].creche * (b.staff || 0); return Math.min(c, totalPop() * 0.06) * 0.5; }

function servicesDay() {
  G.svcStats = Object.assign({ fires: 0, extinguished: 0, burned: 0, incidents: 0, rescued: 0, diedWaiting: 0, arrests: 0 }, G.svcStats && Math.floor(G.time) % 30 ? G.svcStats : {});
  svcRefresh();
  if (G.agents) { policeDay(); socialDay2(); }
  fireDay(); repairDay(); burialDay();
}
function servicesHour(dDays) { svcRefresh(); fireHour(dDays * 24); ambulanceHour(); } // a fase 'hour' recebe o tempo em DIAS

// ---------- interface ----------
function coverageShare(kind) {
  let tot = 0, cov = 0;
  for (const b of G.buildings) { if (!b.built || !B[b.type].housing || b.type === 'prefeitura') continue; const r = b.residents || 0; tot += r; if (svcReach(b, kind)) cov += r; }
  return tot ? cov / tot : 0;
}
function segurancaHTML() {
  svcRefresh();
  const S = SVC(), st = G.svcStats || {}, cap = prisonCap(), K = S.kinds;
  const stations = G.buildings.filter(b => b.built && B[b.type].police);
  let h = `<h2>Segurança e Serviços Urbanos</h2><div class="cols"><div>
    <h4>Polícia e justiça</h4>
    <div class="kv"><span>Delegacias</span><b>${stations.length} · cobertura média ${stations.length ? Math.round(stations.reduce((s, b) => s + (b.pcov || 0), 0) / stations.length * 100) : 0}%</b></div>
    <div class="kv"><span>Crimes ontem</span><b>${G.crime ? G.crime.total : 0}</b> · prisões ontem <b>${st.arrests || 0}</b></div>
    <div class="kv"><span>Presos</span><b class="${(G.jailedPop || 0) > cap ? 'bad' : ''}">${fmt(G.jailedPop || 0)} / vagas ${fmt(Math.round(cap))}</b></div>
    <div class="kv"><span>Sistema penal</span><b>${LAWS.penal.opts[G.laws.penal].name}</b></div>
    <h4>Polícia secreta</h4>
    <select id="selSecret">${Object.keys(S.secret).map(k => `<option value="${k}" ${(G.secret || 'off') === k ? 'selected' : ''}>${S.secret[k].name}</option>`).join('')}</select>
    <div class="small dim">${G.buildings.some(b => b.built && B[b.type].secret) ? `Ativa: <b>${S.secret[secretMode()].name}</b>. Informantes: +10 no limiar de protesto, −6/dia na força das gangues, medo (+3 revolta). Terror: +25 / −15, desaparecimentos de dissidentes, −moral diária.` : '<span class="bad">Construa um Quartel-General da Segurança do Estado.</span>'}</div>
    ${st.disappeared ? `<div class="small bad">Desaparecidos este mês: ${Math.round(st.disappeared * agentW())}</div>` : ''}
    <h4>Espionagem urbana</h4>
    <div class="kv"><span>Agentes ativos</span><b>${(G.citySpies || []).length}</b></div>
    <div class="row"><button id="hireSpy">Recrutar espião (300₴)</button><button id="tglCounter">${G.counterIntel ? '✔ Contra-inteligência ligada' : 'Contra-inteligência (8₴/dia)'}</button></div>
    <div class="small dim">Agentes infiltrados vazam dinheiro e sabotam prédios; contra-inteligência caça infiltrados de facções rivais.</div>
    <h4>Gangues e máfias</h4>${(G.gangs || []).map(g => `<div class="kv"><span>"${esc(g.name)}" ${groupName(g.turf)}</span><b>força ${Math.round(g.strength)} · ${g.members || 0} membros · policiamento ${Math.round((g.cov || 0) * 100)}%</b></div>`).join('') || '<div class="small dim">Nenhuma organizada.</div>'}
    <div class="kv"><span>Mercado negro</span><b>${Math.round(G.soc.blackMarket)}</b></div>
  </div><div>
    <h4>Emergências (este mês)</h4>
    <div class="kv"><span>Incêndios</span><b>${st.fires || 0} · apagados ${st.extinguished || 0} · destruídos ${st.burned || 0}</b></div>
    <div class="kv"><span>Ocorrências com feridos</span><b>${st.incidents || 0} · socorridos ${st.rescued || 0} · mortos sem socorro ${st.diedWaiting || 0}</b></div>
    <div class="kv"><span>Em chamas agora</span><b class="${G.buildings.some(b => b.fire) ? 'bad' : ''}">${G.buildings.filter(b => b.fire).length}</b></div>
    <div class="kv"><span>Corpos aguardando sepultura</span><b class="${G.burial && G.burial.backlog > 25 ? 'bad' : ''}">${Math.round(G.burial ? G.burial.backlog : 0)}</b></div>
    <div class="kv"><span>Sem-teto em abrigos</span><b>${fmt(st.sheltered || 0)}</b> · refeições populares <b>${fmt(st.fed || 0)}</b></div>
    <h4>Cobertura das moradias (por tempo de deslocamento)</h4>
    ${Object.keys(K).filter(k => k !== 'amb').map(k => { const c = coverageShare(k); return `<div class="kv"><span><button class="mini" data-cov="${k}" style="border-color:${K[k].color}">${G.overlay === 'cov:' + k ? '◉' : '○'}</button> ${K[k].name}</span><b class="${c < 0.5 ? 'bad' : ''}">${Math.round(c * 100)}%</b></div>`; }).join('')}
    <div class="small dim">Clique para ver no mapa: verde = atendido, vermelho = fora do alcance. Alcance medido pelas ruas, não em linha reta.</div>
  </div></div>`;
  return h;
}
function bindSeguranca() {
  const m = document.getElementById('modalBody');
  const hs = m.querySelector('#hireSpy'); if (hs) hs.onclick = () => { if (typeof hireCitySpy === 'function') hireCitySpy(); renderModal(); };
  const tc = m.querySelector('#tglCounter'); if (tc) tc.onclick = () => { if (typeof toggleCounterIntel === 'function') toggleCounterIntel(); renderModal(); };
  const s = m.querySelector('#selSecret'); if (s) s.onchange = e => { G.secret = e.target.value; renderModal(); };
  m.querySelectorAll('[data-cov]').forEach(el => el.onclick = () => { const o = 'cov:' + el.dataset.cov; G.overlay = G.overlay === o ? null : o; renderModal(); });
}
function drawCoverageOverlay() {
  if (!G.overlay || !G.overlay.startsWith('cov:')) return;
  const kind = G.overlay.slice(4), z = cam.z, col = SVC().kinds[kind].color;
  svcRefresh();
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    const [x, y] = w2s(b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y);
    if (SVC_PRED[kind](d)) { ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.strokeRect(x - 2, y - 2, b.w * z + 4, b.h * z + 4); ctx.lineWidth = 1; continue; }
    if (!d.housing) continue;
    const t = svcTime(b, kind), R = SVC().kinds[kind].reach, ok = t <= R;
    ctx.fillStyle = ok ? `rgba(110,200,90,${0.55 - 0.3 * t / R})` : 'rgba(217,83,59,0.45)'; ctx.fillRect(x, y, b.w * z, b.h * z);
  }
}
function drawServices() {
  const z = cam.z, blink = (performance.now() / 250 | 0) % 2;
  for (const b of G.buildings) if (b.fire) {
    const [x, y] = w2s(b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y); const w = b.w * z, hh = b.h * z;
    for (let i = 0; i < 3 + b.fire * 6; i++) { const fx = x + ((i * 37 + (performance.now() / 90 | 0) * 13) % 100) / 100 * w, fh = (0.3 + b.fire) * z * (0.5 + ((i * 53 + (performance.now() / 70 | 0)) % 10) / 10); ctx.fillStyle = i % 2 ? 'rgba(255,120,30,0.85)' : 'rgba(255,200,60,0.8)'; ctx.beginPath(); ctx.moveTo(fx - z * 0.15, y + hh * 0.4); ctx.lineTo(fx, y + hh * 0.4 - fh); ctx.lineTo(fx + z * 0.15, y + hh * 0.4); ctx.fill(); }
  }
  for (const v of G.svcVeh || []) {
    const [x, y] = w2s(v.x, v.y), L = Math.max(5, z * 0.5), Wd = Math.max(3, z * 0.28);
    ctx.fillStyle = VEH_COL[v.kind]; ctx.fillRect(x - L / 2, y - Wd / 2, L, Wd);
    if (v.kind !== 'repair' && v.st === 'go') { ctx.fillStyle = v.kind === 'police' ? (blink ? '#ff3030' : '#3060ff') : (blink ? '#ffffff' : '#ff3030'); ctx.fillRect(x - 1.5, y - Wd / 2 - 2, 3, 2); }
  }
}

registerSystem({ name: 'servicos', phase: 'day', order: 36, fn: servicesDay });
registerSystem({ name: 'emergencias', phase: 'hour', order: 20, fn: servicesHour });
registerSystem({ name: 'viaturas', phase: 'frame', order: 45, fn: svcVehFrame });
