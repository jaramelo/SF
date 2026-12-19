'use strict';
// =====================================================================
// METRÓPOLE (0.5): poluição, desastres físicos, trânsito de carros,
// redes ao longo das ruas, rotatórias, ruas paralelas e microrrayon.
// Simulação determinística (usa rng()); o desenho fica em cidade_ui.js.
// =====================================================================

// Única saída de população: tira de cada classe na proporção (subgrupos — soldados, veteranos, feridos, desamparados — moram nos commoners).
// killPop = mortes (entram na estatística); removePop = emigração/partidas.
function killPop(n) {
  const d = removePop(n);
  if (d && G.dayStats) { G.dayStats.deaths += d; G.hist.deaths7 = (G.hist.deaths7 || 0) + d; }
  return d;
}
function removePop(n) {
  n = Math.max(0, Math.floor(n)); if (!n) return 0;
  const P = G.pop, tot = Math.max(1, totalPop()); let dead = 0;
  for (const k of ['engineers', 'scientists', 'elite']) { const q = Math.min(P[k] || 0, n - dead, Math.floor(n * (P[k] || 0) / tot + rng())); P[k] = (P[k] || 0) - q; dead += q; }
  const c = Math.min(Math.max(0, P.commoners), n - dead); P.commoners -= c;
  for (const k of ['veterans', 'wounded', 'unsupported', 'traumatized']) if ((P[k] || 0) > P.commoners) P[k] = P.commoners;
  return dead + c;
}
// ---------- grade de poluição (célula de 4 × 4 tiles = 64 m) ----------
const PC = 4, PW = Math.ceil(MAP_W / PC), PH = Math.ceil(MAP_H / PC);
let POLL_F = null, TRAF = null, FOREST_F = null, FOREST_V = -1;
function ensureMetro() {
  if (!G.poll || G.poll.length !== PW * PH) G.poll = new Uint8Array(PW * PH);
  else if (!(G.poll instanceof Uint8Array)) G.poll = Uint8Array.from(G.poll);
  G.floods = G.floods || [];
  if (G.autoNets === undefined) G.autoNets = { power: true, water: true, heat: true }; // energia+água+calor acompanham ruas novas (sem calor, o inverno mata mesmo com caldeira)
  G.disasterLog = G.disasterLog || [];
  if (!TRAF || TRAF.length !== MAP_W * MAP_H) TRAF = new Float32Array(MAP_W * MAP_H);
  if (ensureMetro._g !== G) { ensureMetro._g = G; TRAF.fill(0); } // partida nova: trânsito antigo não vaza
}
function pcell(x, y) { return clamp(Math.floor(y / PC), 0, PH - 1) * PW + clamp(Math.floor(x / PC), 0, PW - 1); }
function pollAt(x, y) { return G.poll ? G.poll[pcell(x, y)] : 0; }
// emissão por hora na eficiência total (dados podem sobrepor com "pollute")
function pollEmission(b, d) { const e = pollEmission0(b, d); return b.filter ? e * 0.5 : e; }
function pollEmission0(b, d) {
  if (d.pollute !== undefined) return d.pollute;
  if (b.type === 'altoForno') return 9;
  if (b.type === 'refinaria') return 7;
  if (b.type === 'quimico') return 6;
  if (d.gen && d.in && d.in.coal) return 8;
  if (d.gen && d.in && d.in.diesel) return 2.5;
  if (d.in && d.in.coal) return 3; // caldeiras e afins a carvão
  if (d.deposit !== undefined) return 2;
  if (d.out && d.workers) return 1.2;
  return 0;
}
function pollutionHour() {
  ensureMetro();
  const P = G.poll, F = POLL_F && POLL_F.length === P.length ? POLL_F : (POLL_F = new Float32Array(P.length));
  for (let i = 0; i < P.length; i++) F[i] = P[i];
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type], e = pollEmission(b, d); if (!e) continue;
    const eff = d.gen ? (b.eff || 0) : (b.lastEff !== undefined ? b.lastEff : b.eff || 0);
    if (eff > 0.01) F[pcell(bcx(b), bcy(b))] += e * eff * 14;
  }
  // parques e florestas absorvem fumaça
  for (const b of G.buildings) if (b.built && (b.type === 'parque' || B[b.type].park)) { const c = pcell(bcx(b), bcy(b)); F[c] *= 0.5; for (const dd of [1, -1, PW, -PW]) if (F[c + dd] !== undefined) F[c + dd] *= 0.75; }
  if (!FOREST_F || FOREST_V !== G) { FOREST_F = new Float32Array(PW * PH); for (let k = 0; k < MAP_W * MAP_H; k++) if (G.terrain[k] === T.FOREST) FOREST_F[pcell(k % MAP_W, (k / MAP_W) | 0)] += 1 / (PC * PC); FOREST_V = G; }
  for (let i = 0; i < F.length; i++) if (FOREST_F[i] > 0) F[i] *= 1 - 0.3 * FOREST_F[i];
  // escapamentos: volume de carros nas ruas
  if (TRAF) for (let k = 0; k < TRAF.length; k++) if (TRAF[k] > 1) F[pcell(k % MAP_W, (k / MAP_W) | 0)] += TRAF[k] * 0.004;
  // difusão, vento (sopra de oeste no verão, do norte no inverno) e dissipação (chuva lava o ar)
  const wx = seasonIdx() === 3 ? 0 : 1, wy = seasonIdx() === 3 ? 1 : 0, decay = G.rain ? 0.86 : 0.93;
  const N = new Float32Array(F.length);
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const i = y * PW + x, c = F[i];
    const l = x > 0 ? F[i - 1] : c, r = x < PW - 1 ? F[i + 1] : c, u = y > 0 ? F[i - PW] : c, dn = y < PH - 1 ? F[i + PW] : c;
    const up = F[clamp(y - wy, 0, PH - 1) * PW + clamp(x - wx, 0, PW - 1)];
    N[i] = (c * 0.5 + (l + r + u + dn) * 0.0875 + up * 0.15) * decay;
  }
  for (let i = 0; i < P.length; i++) P[i] = N[i] > 255 ? 255 : N[i] < 0.5 ? 0 : Math.round(N[i]);
}
// penalidade de satisfação por moradia (aplicada depois do cálculo de necessidades)
function pollPenalty(b) { return clamp((pollAt(bcx(b), bcy(b)) - 20) / 5, 0, 25); }
function pollutionSat() {
  let w = 0, s = 0;
  for (const b of G.buildings) {
    if (!b.built || !B[b.type].housing) continue;
    const pen = pollPenalty(b); b.pollPen = pen;
    if (pen > 0 && b.sat !== undefined) b.sat = Math.max(0, b.sat - pen * 0.08);
    if (b.residents > 0 && b.sat !== undefined) { w += b.residents; s += b.sat * b.residents; }
  }
  if (w) G.satAvg = s / w;
}
// exposição diária: saúde, mortes por doença respiratória e ódio da Comuna
function pollutionDay() {
  ensureMetro();
  let w = 0, s = 0;
  for (const b of G.buildings) if (b.built && B[b.type].housing && b.residents > 0) { w += b.residents; s += pollAt(bcx(b), bcy(b)) * b.residents; }
  const expo = w ? s / w / 255 : 0; G.pollExpo = expo;
  if (expo > 0.08) G.soc.health = Math.max(0, G.soc.health - expo * 6);
  if (expo > 0.3) {
    const deaths = Math.floor(totalPop() * expo * 0.0006 + rng());
    if (deaths > 0) { killPop(deaths); if (rng() < 0.3) log(`Smog industrial: ${deaths} mortes por doença respiratória. Afaste moradias das chaminés ou reduza a produção suja.`, 'bad'); }
  }
  if (expo > 0.25 && G.factions && G.factions.comuna) G.factions.comuna.rel -= expo * 2;
}

// ---------- desastres físicos ----------
const HAZARD = { altoForno: 1, refinaria: 1.4, quimico: 1.6, municao: 1.8 };
function disasterDay() {
  ensureMetro();
  // enchentes em andamento: contagem regressiva
  for (const f of G.floods) f.t--;
  G.floods = G.floods.filter(f => f.t > 0);
  if (G.testFast && !G.allowDisasters) return; // os testes antigos não contam com eventos aleatórios
  if (G.rules && G.rules.disasters === false) return; // regra da partida: sem desastres
  const si = seasonIdx();
  const paceOk = typeof eventPacingOk !== 'function' || eventPacingOk(); // ritmo 15–50 dias (+0,5%/dia)
  const paceMark = () => { if (typeof eventPacingMark === 'function') eventPacingMark(); };
  if (paceOk && G.rain && rng() < (si === 0 ? 0.25 : 0.008)) { floodDisaster(); paceMark(); } // thaw floods: spring rain almost guarantees one per season
  if (paceOk && rng() < 0.0025) { earthquake(); paceMark(); }
  if (!paceOk) return;
  for (const b of G.buildings) {
    const h = HAZARD[b.type] || (B[b.type].explosive && B[b.type].workers ? 1 : 0);
    if (!h || !b.built || !(b.staff > 0.2)) continue;
    const p = (0.0008 + (1 - (b.condition === undefined ? 100 : b.condition) / 100) * 0.004 + (G.laws.jornada === 'total' ? 0.0015 : 0)) * h * (typeof accidentMult === 'function' ? accidentMult() : 1);
    if (rng() < p) { industrialAccident(b); paceMark(); break; }
  }
}
function isLevee(k) { const id = G.bgrid[k]; if (!id) return false; const b = BIDX.get(id); return !!(b && b.built && B[b.type].levee); }
function floodDisaster(force) {
  const U = urbanBox(), x0 = clamp(Math.floor(U.x0) - 70, 0, MAP_W - 1), y0 = clamp(Math.floor(U.y0) - 70, 0, MAP_H - 1), x1 = clamp(Math.ceil(U.x1) + 70, 0, MAP_W - 1), y1 = clamp(Math.ceil(U.y1) + 70, 0, MAP_H - 1);
  const H = G.height; if (!H) return 0;
  const rise = 10 + Math.floor(rng() * 22), days = 2 + Math.floor(rng() * 3), maxD = 34;
  // sementes: tiles secos encostados na água; a água avança enquanto o terreno estiver abaixo do nível da cheia
  const seen = new Map(), q = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (G.terrain[k] !== T.WATER) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue; const nk = idx(nx, ny); if (G.terrain[nk] === T.WATER || seen.has(nk) || isLevee(nk)) continue; const lvl = H[k] + rise; if (H[nk] <= lvl) { seen.set(nk, [lvl, 1]); q.push(nk); } }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const k = q[qi], [lvl, d] = seen.get(k); if (d >= maxD) continue; const x = k % MAP_W, y = (k / MAP_W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < x0 || ny < y0 || nx > x1 || ny > y1) continue; const nk = idx(nx, ny); if (G.terrain[nk] === T.WATER || seen.has(nk) || isLevee(nk) || H[nk] > lvl) continue; seen.set(nk, [lvl, d + 1]); q.push(nk); }
  }
  let n = 0; const hitB = new Set();
  for (const k of q) { G.floods.push({ k, t: days }); n++; const b = G.bgrid[k] ? BIDX.get(G.bgrid[k]) : null; if (b) hitB.add(b); }
  let homeless = 0;
  for (const b of hitB) {
    if (B[b.type].levee || B[b.type].wall) continue;
    damageBuilding(b, b.maxHp * 0.15, 2); b.condition = Math.max(5, (b.condition || 100) - 18);
    if (B[b.type].housing) { b.sat = Math.max(0, (b.sat || 50) - 30); homeless += b.residents || 0; }
  }
  if (n) {
    log(`ENCHENTE: o rio subiu e alagou as partes baixas por ${days} dias — ${n} tiles, ${hitB.size} prédios atingidos${homeless ? `, ${Math.round(homeless)} moradores desabrigados` : ''}. Diques só seguram a água se fecharem a margem sem brechas.`, 'bad');
    if (typeof uiAlert === 'function') uiAlert('ENCHENTE');
    G.disasterLog.push({ t: G.time, kind: 'enchente', n: hitB.size });
  }
  return n;
}
function earthquake(mag, ex, ey) {
  const U = urbanBox();
  const M = mag || 5 + rng() * 2.2, cx = ex !== undefined ? ex : U.x0 + (U.x1 - U.x0) * rng(), cy = ey !== undefined ? ey : U.y0 + (U.y1 - U.y0) * rng(), R = (M - 4) * 45;
  let dmg = 0, fell = 0, dead = 0, fires = 0;
  for (const b of G.buildings.slice()) {
    if (!b.built || b.type === 'prefeitura' || B[b.type].road) continue;
    const d = dist(bcx(b), bcy(b), cx, cy); if (d > R) continue;
    const I = 1 - d / R, cond = (b.condition === undefined ? 100 : b.condition) / 100;
    if (rng() < I * (M - 4.5) / 2.5 * (1.5 - cond)) {
      dmg++; damageBuilding(b, b.maxHp * I * (0.2 + rng() * 0.4), 2); b.condition = Math.max(0, (b.condition || 100) - 25 * I);
      if (b.condition < 25 && rng() < I * 0.5) { if (B[b.type].housing) dead += Math.round((b.residents || 0) * 0.08); fell++; removeBuilding(b, true); continue; }
      if (rng() < 0.12 * I && typeof igniteBuilding === 'function' && igniteBuilding(b, 'terremoto')) fires++;
    }
  }
  if (dead) killPop(dead);
  log(`TERREMOTO de magnitude ${M.toFixed(1)}: ${dmg} prédios avariados, ${fell} desabaram${dead ? `, ${dead} mortos nos escombros` : ''}${fires ? `, ${fires} incêndios` : ''}. Prédios mal conservados sofrem mais.`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('TERREMOTO');
  G.soc.morale = Math.max(0, G.soc.morale - Math.min(15, fell * 2 + dead * 0.1));
  G.disasterLog.push({ t: G.time, kind: 'terremoto', mag: +M.toFixed(1), fell, dead });
  return { M, dmg, fell, dead };
}
function industrialAccident(b) {
  const d = B[b.type], cx = bcx(b), cy = bcy(b);
  spawnExplosion(cx, cy, 3, { kind: 'he', pen: 40, inf: 4, blast: 3, bld: 250 }, 2);
  damageBuilding(b, b.maxHp * 0.5, 2); b.condition = Math.max(0, (b.condition || 100) - 40);
  if (typeof igniteBuilding === 'function') igniteBuilding(b, 'acidente industrial');
  const dead = Math.max(1, Math.round((d.workers || 10) * (b.staff || 0.5) * (0.03 + rng() * 0.05)));
  killPop(dead);
  const toxic = b.type === 'quimico' || b.type === 'refinaria';
  if (toxic) { ensureMetro(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = pcell(cx + dx * PC, cy + dy * PC); G.poll[i] = Math.min(255, G.poll[i] + (dx || dy ? 90 : 160)); } }
  log(`ACIDENTE INDUSTRIAL em ${d.name}: explosão, incêndio e ${dead} operários mortos${toxic ? '; nuvem tóxica sobre o bairro' : ''}. Manutenção em dia e jornadas menores reduzem o risco.`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('ACIDENTE INDUSTRIAL');
  G.soc.morale = Math.max(0, G.soc.morale - 3);
  G.disasterLog.push({ t: G.time, kind: 'acidente', type: b.type, dead });
}

// ---------- trânsito de carros particulares ----------
// parcela dos operários com carro: cresce com a riqueza; sem combustível nas bombas, quase todos deixam o carro em casa
function carRateNow() { return clamp(0.04 + (typeof wealth === 'function' ? wealth() : 0.3) * 0.22, 0.03, 0.35) * ((G.res.diesel || 0) > 5 ? 1 : 0.15); }
const ROAD_CAP = { 1: 60, 2: 180, 3: 600, 4: 1200, 5: 0 }; // carros/hora por tile
function congestion(k) { const c = ROAD_CAP[G.road[k]]; return c && TRAF ? TRAF[k] / c : 0; }
// pares casa → trabalho sorteados uma vez por dia (limita o custo do roteamento)
function trafficOD() {
  const homes = G.buildings.filter(b => b.built && B[b.type].housing && b.residents > 0);
  const jobs = G.buildings.filter(b => b.built && B[b.type].workers && b.staff > 0.05);
  G._od = []; if (!homes.length || !jobs.length) return;
  let jw = 0; const cum = jobs.map(b => (jw += B[b.type].workers * b.staff));
  const pickJob = () => { const r = rng() * jw; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; } return jobs[lo]; };
  for (const h of homes) for (let i = 0; i < 2; i++) { const j = pickJob(), a = accessTile(h), b = accessTile(j); if (a >= 0 && b >= 0 && a !== b) G._od.push({ a, b, w: h.residents, job: j.id }); }
}
function trafficHour() {
  ensureMetro();
  TRAF.fill(0); G._tPaths = [];
  const hr = hourOfDay(), peak = (hr >= 6 && hr < 9) || (hr >= 16 && hr < 19) ? 1 : (hr >= 22 || hr < 5) ? 0.08 : 0.35;
  const carRate = carRateNow();
  const trips = (G.labor.used || 0) * carRate * peak;
  G.trafficStat = { trips: Math.round(trips), carRate, worst: 0, jammed: 0 };
  if (trips < 1) { for (const b of G.buildings) b.traffPen = 0; return; }
  if (!G._od || G._odDay !== Math.floor(G.time) || G._odVer !== G.roadVer) { trafficOD(); G._odDay = Math.floor(G.time); G._odVer = G.roadVer; }
  const od = G._od; if (!od.length) return;
  let wsum = 0; for (const o of od) wsum += o.w;
  const K = Math.min(80, od.length), jobC = {};
  let fresh = 8; // rota nova custa ~4 ms numa cidade de 100 mil: no máximo 8 por hora
  for (let s = 0; s < K; s++) {
    let r = rng() * wsum, o = od[0]; for (const q of od) { r -= q.w; if (r <= 0) { o = q; break; } }
    // a rota fica no próprio par O-D (refeito por dia/malha): não depende do cache de roadPath, que os moradores visuais também enchem
    if (o.p === undefined) { if (fresh-- <= 0) continue; o.p = roadPath(o.a, o.b); }
    const path = o.p; if (!path || path.length < 2) continue;
    G._tPaths.push({ path, w: 0, job: o.job });
  }
  const w = G._tPaths.length ? trips / G._tPaths.length : 0; // o volume total de viagens se reparte entre as amostras válidas
  for (const t of G._tPaths) { t.w = w; for (const k of t.path) TRAF[k] += w; }
  // congestionamento médio de cada trajeto → atraso dos operários daquele local de trabalho
  for (const b of G.buildings) b.traffPen = 0;
  let worst = 0, jammed = 0;
  for (const t of G._tPaths) {
    // tempo extra de viagem: cada tile congestionado demora c vezes mais
    let c = 0; for (const k of t.path) { const q = congestion(k); c += q > 1 ? q : 1; if (q > worst) worst = q; } c /= t.path.length;
    const j = jobC[t.job] || (jobC[t.job] = [0, 0]); j[0] += c; j[1]++;
  }
  for (let k = 0; k < TRAF.length; k++) if (TRAF[k] > 0 && congestion(k) > 1) jammed++;
  for (const id in jobC) { const b = bById(+id); if (b) b.traffPen = clamp((jobC[id][0] / jobC[id][1] - 1) * 0.4, 0, 0.3); }
  G.trafficStat.worst = worst; G.trafficStat.jammed = jammed;
  // combustível dos carros: ~9 L/100 km, vendido à população (receita do Estado)
  let km = 0; for (const t of G._tPaths) km += t.path.length * TILE_M / 1000 * t.w;
  const liters = km * 0.09, tons = liters * 0.00084, got = Math.min(tons, Math.max(0, (G.res.diesel || 0) - 2));
  if (got > 0) { G.res.diesel -= got; G.res.money += got * (RES.diesel.price || 20) * 1.3; }
  G.trafficStat.fuelT = got;
}

// ---------- redes ao longo das ruas ----------
function tilesAlong(pts) {
  const out = new Set();
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.3)); for (let j = 0; j <= n; j++) { const x = Math.floor(p[0] + (q[0] - p[0]) * j / n), y = Math.floor(p[1] + (q[1] - p[1]) * j / n); if (inb(x, y)) out.add(idx(x, y)); } }
  return [...out];
}
// lança as redes marcadas sobre as vias; devolve quantos tiles de cada rede foram feitos
function netsAlong(pts, nets, free) {
  const made = {}; ensureNets();
  for (const n of nets) {
    made[n] = 0;
    for (const k of tilesAlong(pts)) { if (G.nets[n][k]) continue; if (placeNet(n, k % MAP_W, (k / MAP_W) | 0, free)) made[n]++; else if (!free && !canAfford(NETWORKS[n].cost)) break; }
  }
  return made;
}
function netsOnAllStreets(nets, free) {
  const tot = {}; for (const n of nets) tot[n] = 0;
  for (const s of G.streets.segs) { if (s.tunnel || RTYPES()[s.type].raster === 5) continue; const m = netsAlong(s.pts, nets, free); for (const n in m) tot[n] += m[n]; }
  return tot;
}
function netsAlongCost(nets) {
  let tiles = 0; const seen = new Set();
  for (const s of G.streets.segs) { if (s.tunnel) continue; for (const k of tilesAlong(s.pts)) seen.add(k); }
  const c = {}; for (const n of nets) { let m = 0; for (const k of seen) if (!G.nets[n][k]) m++; tiles += m; for (const r in NETWORKS[n].cost) c[r] = (c[r] || 0) + NETWORKS[n].cost[r] * m; }
  return { tiles, cost: c };
}

// ---------- rotatória ----------
// Anel de 4 arcos em volta de um cruzamento; os trechos dentro do anel são removidos.
function buildRoundabout(x, y, type, opt) {
  opt = opt || {}; type = type || 'rua';
  const n = snapNode(x, y, 2.5); if (n) { x = n.x; y = n.y; }
  const R = RTYPES()[type].width * 1.6 + 1.2, k = R * Math.SQRT2;
  const P = a => [x + Math.cos(a) * R, y + Math.sin(a) * R], C = a => [x + Math.cos(a) * k, y + Math.sin(a) * k];
  const arcs = [0, 1, 2, 3].map(i => [P(i * Math.PI / 2), C(i * Math.PI / 2 + Math.PI / 4), P((i + 1) * Math.PI / 2)]);
  // custo total antes de construir
  const total = {};
  for (const [a, c, b] of arcs) { const chk = streetCheck(samplePolyline(a, c, b), type, false); if (!chk.ok) return { ok: false, why: chk.why }; for (const r in chk.cost) total[r] = (total[r] || 0) + chk.cost[r]; }
  if (!opt.free && !canAfford(total)) return { ok: false, why: 'Materiais insuficientes para a rotatória' };
  for (const [a, c, b] of arcs) addStreet(a, b, c, type, opt);
  // remove o miolo: trechos com as duas pontas dentro do anel
  let removed = 0;
  for (const s of G.streets.segs.slice()) {
    const a = s.pts[0], b = s.pts[s.pts.length - 1];
    if (dist(a[0], a[1], x, y) < R * 0.97 && dist(b[0], b[1], x, y) < R * 1.03 || dist(b[0], b[1], x, y) < R * 0.97 && dist(a[0], a[1], x, y) < R * 1.03) { removeSeg(s, false); removed++; }
  }
  return { ok: true, cost: total, removed, R };
}

// ---------- rua paralela ----------
function buildParallel(seg, side, gap, opt) {
  opt = opt || {};
  const pts = seg.pts, type = seg.type, out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    out.push([pts[i][0] - (b[1] - a[1]) / L * side * gap, pts[i][1] + (b[0] - a[0]) / L * side * gap]);
  }
  // simplifica curvas longas em trechos de ~4 pontos
  const step = out.length > 6 ? Math.ceil(out.length / 6) : 1, keep = [];
  for (let i = 0; i < out.length; i += step) keep.push(out[i]); if (keep[keep.length - 1] !== out[out.length - 1]) keep.push(out[out.length - 1]);
  let total = {};
  for (let i = 1; i < keep.length; i++) { const chk = streetCheck([keep[i - 1], keep[i]], type, false); if (!chk.ok) return { ok: false, why: chk.why }; for (const r in chk.cost) total[r] = (total[r] || 0) + chk.cost[r]; }
  if (!opt.free && !canAfford(total)) return { ok: false, why: 'Materiais insuficientes' };
  for (let i = 1; i < keep.length; i++) addStreet(keep[i - 1], keep[i], null, type, opt);
  return { ok: true, cost: total, pts: keep };
}

// ---------- microrrayon ----------
// Superquadra soviética: rua no perímetro, caminhos de pedestres em cruz, blocos Khrushchyovka
// com a fachada para a rua, escola, mercado e caldeira no miolo. Tudo vira planta (modo planta)
// para o jogador conferir o custo e mandar construir.
function planMicrorrayon(x0, y0, x1, y1) {
  if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0];
  x0 = Math.round(x0 * 2) / 2; y0 = Math.round(y0 * 2) / 2; x1 = Math.round(x1 * 2) / 2; y1 = Math.round(y1 * 2) / 2;
  if (x1 - x0 < 14 || y1 - y0 < 12) return { ok: false, why: 'Área pequena: o microrrayon precisa de pelo menos 14 × 12 tiles (~220 × 190 m)' };
  if (x1 - x0 > 60 || y1 - y0 > 60) return { ok: false, why: 'Área grande demais (máx. 60 × 60 tiles, ~1 km)' };
  const P = G.plans; const nS = P.s.length, nB = P.b.length;
  const edges = [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]];
  for (const [a, b] of edges) if (!segAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.1)) planStreet(a, b, null, 'rua', false);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  planStreet([mx, y0 + 0.5], [mx, y1 - 0.5], null, 'pedestre', false);
  planStreet([x0 + 0.5, my], [x1 - 0.5, my], null, 'pedestre', false);
  const r = RTYPES().rua.width / 2, set = 0.6;
  const tryB = (type, px, py, rot) => { const res = planBuilding(type, px, py, rot); return res && res.ok; };
  let blocks = 0;
  // fileiras de blocos ao longo do perímetro, fachada para fora (rua)
  const dims = (t, rot) => rot & 1 ? [B[t].h, B[t].w] : [B[t].w, B[t].h];
  const [bw] = dims('bloco', 0);
  for (let x = x0 + 1.5; x + bw <= mx - 0.8; x += bw + 1) { if (tryB('bloco', x, y0 + r + set, 2)) blocks++; if (tryB('bloco', x, y1 - r - set - 1, 0)) blocks++; }
  for (let x = mx + 0.8; x + bw <= x1 - 1.5; x += bw + 1) { if (tryB('bloco', x, y0 + r + set, 2)) blocks++; if (tryB('bloco', x, y1 - r - set - 1, 0)) blocks++; }
  for (let y = y0 + 3; y + bw <= my - 0.8; y += bw + 1) { if (tryB('bloco', x0 + r + set, y, 1)) blocks++; if (tryB('bloco', x1 - r - set - 1, y, 3)) blocks++; }
  for (let y = my + 0.8; y + bw <= y1 - 3; y += bw + 1) { if (tryB('bloco', x0 + r + set, y, 1)) blocks++; if (tryB('bloco', x1 - r - set - 1, y, 3)) blocks++; }
  // equipamentos no miolo (um em cada quadrante que couber)
  const quad = [[x0 + (mx - x0) / 2, y0 + (my - y0) / 2], [mx + (x1 - mx) / 2, y0 + (my - y0) / 2], [x0 + (mx - x0) / 2, my + (y1 - my) / 2], [mx + (x1 - mx) / 2, my + (y1 - my) / 2]];
  const extras = ['escolaPrimaria', 'mercado', 'caldeira'].filter(t => B[t]);
  const placed = [];
  for (let i = 0; i < extras.length; i++) { const t = extras[i], [w, h] = dims(t, 0), [qx, qy] = quad[i]; if (tryB(t, Math.round((qx - w / 2) * 2) / 2, Math.round((qy - h / 2) * 2) / 2, 0)) placed.push(B[t].name); }
  const homes = blocks * (B.bloco.housing || 250);
  return { ok: blocks > 0, why: blocks ? '' : 'Nenhum bloco coube (terreno ocupado, rio ou área inexplorada)', streets: P.s.length - nS, buildings: P.b.length - nB, blocks, homes, extras: placed };
}

let busSpeed = null;
// ---------- integração com o resto da simulação ----------
(function hookMetro() {
  // carros lentos também atrasam caminhões
  const ts = truckSpeed;
  truckSpeed = function (k) { const v = ts(k); const c = congestion(k); return c > 1 ? v * Math.max(0.35, 1 / c) : v; };
  // ônibus também param no engarrafamento, exceto na faixa exclusiva das avenidas
  busSpeed = k => (G.road[k] === 3 ? ts(k) : truckSpeed(k)) * 0.85;
  // operários presos no trânsito chegam atrasados
  const ca = commuteAllocate;
  commuteAllocate = function (m) { const r = ca(m); for (const b of G.buildings) if (b.traffPen && b.commute !== undefined) b.commute *= 1 - b.traffPen; return r; };
  // redes automáticas ao traçar ruas
  const as = addStreet;
  addStreet = function (p0, p1, ctrl, type, opt) {
    const r = as(p0, p1, ctrl, type, opt);
    if (r && r.ok && G.autoNets && RTYPES()[type].raster !== 5 && !(opt && opt.tunnel)) { const nets = NETS.filter(n => G.autoNets[n]); if (nets.length) netsAlong(samplePolyline(p0, ctrl, p1), nets, opt && opt.free); }
    return r;
  };
})();
// poluição e trânsito rodam na meia hora, para não somarem ao pico da economia na virada da hora
function metroHalfHour() { const h = Math.floor(G.time * 24 - 0.5); if (G._metroH === h) return; const first = G._metroH === undefined; G._metroH = h; if (first) return; trafficHour(); pollutionHour(); }
registerSystem({ name: 'metropole', phase: 'frame', order: 90, fn: metroHalfHour });
registerSystem({ name: 'poluicao_sat', phase: 'hour', order: 16, fn: pollutionSat }); // logo depois das necessidades
registerSystem({ name: 'poluicao_dia', phase: 'day', order: 60, fn: pollutionDay });
registerSystem({ name: 'desastres', phase: 'day', order: 70, fn: disasterDay });
