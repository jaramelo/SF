'use strict';
// =====================================================================
// MUNDO, ECONOMIA FÍSICA, SOCIEDADE, LEIS, EVENTOS E COMÉRCIO
// =====================================================================

let G = null;

// ---------- RNG determinístico ----------
function mulberry32(a) { const f = function () { a |= 0; a = a + 0x6D2B79F5 | 0; f.s = a; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; f.s = a | 0; return f; }
let rng = Math.random;
function rnd(a, b) { return a + rng() * (b - a); }
function vrnd(a, b) { return a === undefined ? Math.random() : a + Math.random() * (b - a); } // visual-only randomness (never touches the sim PRNG)
function rndi(a, b) { return Math.floor(rnd(a, b + 1)); }
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function idx(x, y) { return y * MAP_W + x; }
function inb(x, y) { return x >= 0 && y >= 0 && x < MAP_W && y < MAP_H; }
function dist(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }

function log(msg, type) {
  if (!G) return;
  G.log.unshift({ t: G.time, msg, type: type || 'info' });
  if (G.log.length > 80) G.log.length = 80;
  if (typeof uiLogChanged === 'function') uiLogChanged();
}

// ---------- Tempo / clima ----------
function seasonIdx(t) { return Math.floor(((t === undefined ? G.time : t) % (SEASON_DAYS * 4)) / SEASON_DAYS); }
function season() { return SEASONS[seasonIdx()]; }
function hourOfDay() { return (G.time % 1) * 24; }
function isNight() { const h = hourOfDay(); return h >= 20 || h < 6; }
function nightLevel() { // 0 dia, 1 noite plena
  const h = hourOfDay();
  if (h >= 7 && h <= 18) return 0;
  if (h >= 21 || h <= 4) return 1;
  if (h > 18 && h < 21) return (h - 18) / 3;
  return (7 - h) / 3;
}
function getTemp() {
  const s = season();
  const dayPhase = Math.sin(((hourOfDay() - 9) / 24) * Math.PI * 2) * 0.5 + 0.5;
  return s.tmin + (s.tmax - s.tmin) * (0.25 + 0.5 * dayPhase) + G.weatherOffset;
}
function groundBearing() { let b = season().bearing; if (G.rain) b = Math.min(b, 15); return b; }
function dateStr() {
  const y = Math.floor(G.time / 80) + 1, d = Math.floor(G.time % 80) + 1;
  const h = Math.floor(hourOfDay()), m = Math.floor((hourOfDay() % 1) * 60);
  return `Ano ${2049 + y - 1} · Dia ${d} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ---------- Geração do mapa ----------
function valueNoise(seed) {
  const r = mulberry32(seed); const N = 64; const g = new Float32Array(N * N); for (let i = 0; i < g.length; i++) g[i] = r();
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    const a = g[((yi & 63) * N + (xi & 63))], b = g[((yi & 63) * N + ((xi + 1) & 63))], c = g[(((yi + 1) & 63) * N + (xi & 63))], d = g[(((yi + 1) & 63) * N + ((xi + 1) & 63))];
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
}

// Mapa de 8 × 8 km (500 × 500 tiles de 16 m). Centro urbano em (250,250).
const CITY_C = [250, 250];
function genMap(seed, genOpts) {
  const gAmp = (genOpts && genOpts.amp) || 1, gDep = (genOpts && genOpts.dep) || 1, rPhase = ((seed % 97) / 97) * 6.28, rOff = ((seed % 5) - 2) * 6;
  const terr = new Uint8Array(MAP_W * MAP_H), road = new Uint8Array(MAP_W * MAP_H), height = new Uint8Array(MAP_W * MAP_H), decor = [];
  const n1 = valueNoise(seed), n2 = valueNoise(seed + 7), n3 = valueNoise(seed + 13), n4 = valueNoise(seed + 29);
  const [cx0, cy0] = CITY_C;
  // rio largo e meandrante a leste (~150 m), com lago ao norte; posição varia com a seed
  const riverX = y => 362 + rOff + 34 * Math.sin(y / 62) + 11 * Math.sin(y / 21 + 1.3 + rPhase);
  const lake = (x, y) => ((x - 392) / 30) ** 2 + ((y - 118) / 17) ** 2;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const k = idx(x, y);
    // relevo: colinas suaves + vale do rio
    const rd = Math.abs(x - riverX(y));
    let h = (n3(x / 55, y / 55) * 0.65 + n4(x / 18, y / 18) * 0.25 + 0.1) * gAmp;
    h -= Math.max(0, 1 - rd / 40) * 0.35;
    height[k] = clamp(Math.round(h * 255), 0, 255);
    const v = n1(x / 22, y / 22) * 0.7 + n2(x / 7, y / 7) * 0.3;
    const dc = dist(x, y, cx0, cy0);
    terr[k] = v > 0.61 && dc > 70 ? T.FOREST : T.GRASS;
    if (rd < 4.6 || lake(x, y) < 1) terr[k] = T.WATER;
  }
  const blob = (cx, cy, r, type, dens) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      if (!inb(x, y) || terr[idx(x, y)] === T.WATER) continue;
      const d = dist(x, y, cx, cy) / r + (n2(x / 2, y / 2) - 0.5) * 0.6;
      if (d < 1 && (dens >= 1 || n1(x * 1.7, y * 1.7) < dens + 0.25)) terr[idx(x, y)] = type;
    }
  };
  // cinturão agrícola: lavouras retangulares entre 1 e 2,6 km do centro
  for (let gy = 0; gy < MAP_H; gy += 10) for (let gx = 0; gx < MAP_W; gx += 14) {
    const dc = dist(gx + 7, gy + 5, cx0, cy0);
    if (dc < 65 || dc > 165 || n3(gx / 9, gy / 9) < 0.45) continue;
    for (let y = gy + 1; y < gy + 9; y++) for (let x = gx + 1; x < gx + 13; x++) if (inb(x, y) && terr[idx(x, y)] === T.GRASS) terr[idx(x, y)] = T.FIELD;
  }
  // jazidas: carvão junto à zona industrial (oeste), ferro e petróleo mais longe
  blob(150, 272, 7 * gDep, T.COAL, 1); blob(70, 410, 8 * gDep, T.COAL, 1); blob(300, 60, 6 * gDep, T.COAL, 1);
  blob(320, 330, 6 * gDep, T.IRON, 1); blob(90, 110, 7 * gDep, T.IRON, 1); blob(430, 440, 6 * gDep, T.IRON, 1);
  blob(440, 300, 6 * gDep, T.OIL, 1); blob(170, 440, 5 * gDep, T.OIL, 1); blob(60, 250, 6 * gDep, T.OIL, 1);
  blob(430, 130, 6 * gDep, T.URANIUM, 1); blob(90, 430, 5 * gDep, T.URANIUM, 1);
  // ruínas antigas
  blob(212, 205, 9, T.RUBBLE, 0.6); blob(290, 290, 6, T.RUBBLE, 0.55); blob(130, 170, 8, T.RUBBLE, 0.55); blob(330, 200, 7, T.RUBBLE, 0.5); blob(200, 360, 7, T.RUBBLE, 0.5);
  // clareira urbana
  for (let y = cy0 - 60; y < cy0 + 60; y++) for (let x = cx0 - 95; x < cx0 + 75; x++) if (inb(x, y) && (terr[idx(x, y)] === T.FOREST || terr[idx(x, y)] === T.FIELD) && dist(x, y, cx0, cy0) < 62) terr[idx(x, y)] = T.GRASS;
  // malha herdada: avenidas cruzando o centro (3) e estradas de terra (1) para jazidas e aldeias
  for (let x = 0; x < MAP_W; x++) road[idx(x, cy0)] = 3;
  for (let y = 0; y < MAP_H; y++) road[idx(cx0, y)] = 3;
  const dirt = (x0, y0, x1, y1) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) if (!road[idx(x, y0)]) road[idx(x, y0)] = 1; for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) if (!road[idx(x1, y)]) road[idx(x1, y)] = 1; };
  dirt(150, cy0, 150, 262);
  // aldeias (decoração rural, fora da simulação) ligadas por terra
  const villages = [[120, 340], [380, 380], [150, 120], [310, 140], [90, 230], [260, 420]];
  for (const [vx, vy] of villages) {
    dirt(vx, vy, vx < cx0 ? cx0 : cx0, vy); // até a avenida N-S
    for (let i = 0; i < 9; i++) { const a = i * 2.39, r = 2 + (i % 4) * 1.6; decor.push({ k: 'house', x: vx + Math.cos(a) * r, y: vy - 1.5 + Math.sin(a) * r * 0.7, v: i }); }
    decor.push({ k: 'church', x: vx + 0.5, y: vy - 2.5 });
    for (let y = vy - 6; y <= vy + 5; y++) for (let x = vx - 7; x <= vx + 7; x++) if (inb(x, y) && terr[idx(x, y)] === T.FOREST) terr[idx(x, y)] = T.GRASS;
  }
  for (let i = 0; i < road.length; i++) if (road[i] && (terr[i] === T.FOREST || terr[i] === T.FIELD)) terr[i] = T.GRASS;
  return { terr, road, height, decor };
}

// ---------- Estado inicial ----------
function initGame(seed, mode, genOpts) {
  mode = mode || 'campanha';
  seed = seed || (Date.now() & 0xffffff);
  rng = mulberry32(seed);
  let EDG = genOpts, edFile = null;
  try { const ef = JSON.parse(localStorage.getItem('sdf_scen_file') || 'null'); if (ef && !EDG) EDG = { amp: ef.amp, dep: ef.dep }; } catch (e) { }
  const m = genMap(seed, EDG);
  try { const ef = JSON.parse(localStorage.getItem('sdf_scen_file') || 'null'); if (ef && ef.terrainEdits) for (const k in ef.terrainEdits) { const v = +ef.terrainEdits[k]; if (v >= 0 && v <= 7) m.terr[+k] = v; } if (ef) edFile = ef; } catch (e) { }
  G = {
    seed, genAmp: (genOpts && genOpts.amp) || 1, genDep: (genOpts && genOpts.dep) || 1, genOpts: genOpts || {}, time: 8 / 24, hourAcc: 0, lastDay: 0, speed: 1, paused: false,
    terrain: m.terr, road: m.road, height: m.height, decor: m.decor, bgrid: new Int32Array(MAP_W * MAP_H),
    explored: new Uint8Array(MAP_W * MAP_H), visible: new Uint8Array(MAP_W * MAP_H),
    buildings: [], nextId: 1, dirtyB: true, terrainDirty: true,
    pop: { commoners: Math.round(1300 * ((genOpts && genOpts.city) || 1)), engineers: 30, scientists: 0, elite: 0, dependents: 0, unsupported: 0, prisoners: 0, veterans: 0, traumatized: 0, wounded: 0 },
    soc: { morale: 52, health: 70, corruption: 12, blackMarket: 10, addiction: 4, radical: 10, approval: 55, loyalty: 62, cohesion: 50, despair: 35, inflation: 0 },
    laws: Object.assign({}, LAW_DEFAULT), lawCd: {},
    ration: 1, pensions: true, resCut: false,
    power: { gen: 0, demand: 0, ratio: 1 }, heatCov: 1, cov: {},
    labor: { total: 0, used: 0, idle: 0, eng: 0, engUsed: 0 },
    dayFood: { need: 0, got: 0 }, dayStats: { tax: 0, narco: 0, trade: 0, deaths: 0, coldDeaths: 0 },
    hist: { narcoShare: 0, narcoDays: 0, deaths7: 0, battlesWon: 0, battlesLost: 0, steelMade: 0, vehiclesBuilt: 0, raidsRepelled: 0, confiscoDays: 0 },
    factions: {}, raids: [], nextRaidDay: 11 + rnd(0, 2), weatherOffset: 0, rain: false,
    units: [], fx: [], missiles: [], shells: [], drones: [], smokes: [], wrecks: [], nextUnit: 1,
    blueprints: REF_BP.map(b => Object.assign(cloneBP(b), { produced: 0 })),
    prodQueue: [], trainQueue: [],
    evFlags: {}, evCd: {}, activeEvent: null, trustBroken: false, lastElection: 0,
    tradeToday: {}, log: [], objectivesDone: {}, scenarioWon: false, gameOver: null,
    direct: null, overlay: null,
  };
  for (const f in FACTIONS) G.factions[f] = { rel: FACTIONS[f].rel, strength: 1, tribute: 0 };
  BIDX.clear();
  ensureNets(); ensureRail();
  initStreets(); vectorizeFromRaster(); rebuildFineBuildings(); rasterAll(); ensureZoning();

  G.res = makeResProxy({ money: 2500 });
  for (const k in RES) if (k !== 'money') RESRAW[k] = 0;
  G.trucks = []; G.links = []; G.roadVer = 1; G.lines = []; G.buses = [];
  const P = (type, x, y, extra) => {
    const b = placeBuilding(type, x, y, false, true);
    if (!b) { console.warn('falha ao posicionar', type, x, y); return null; }
    Object.assign(b, extra || {});
    return b;
  };
  G.mode = mode;
  if (mode === 'zero') buildEmptyStart(P); else if (mode === 'deserto') { buildEmptyStart(P); G.weatherOffset = 18; } else if (mode === 'pvp') { buildEmptyStart(P, [185, 250], 0); buildEmptyStart(P, [420, 250], 1); } else if (mode === 'vila') buildVillageStart(P); else buildStartCity(P);
  if (mode === 'porto') buildPortExtras(P);
  for (const b of G.buildings) { b.built = true; b.progress = 1; }
  for (const b of G.buildings) autoConnect(b, false);
  bootstrapNets();
  // estoques iniciais distribuídos nos armazéns
  const start = { goods: 40, food: 70, coal: 140, iron: 40, concrete: 220, steel: 136, rha: 25, diesel: 160, explosives: 20, ammo: 70, electronics: 14, medicine: 12 };
  for (const k in start) addRes(k, start[k]);
  const SC = DATA.scenarios && DATA.scenarios[mode]; // scenario definitions (data/scenarios.json, moddable)
  if (SC && SC.bonus) for (const k in SC.bonus) { if (k === 'money') G.res.money += SC.bonus[k]; else addRes(k, SC.bonus[k]); }
  try { const ov = JSON.parse(localStorage.getItem('sdf_scen_editor') || '{}')[mode]; if (ov) { if (ov.bonus) for (const k in ov.bonus) { if (k === 'money') G.res.money += +ov.bonus[k] || 0; else if (+ov.bonus[k] > 0) addRes(k, +ov.bonus[k]); } for (const t of ov.extraBuildings || []) { if (!B[t]) continue; for (let r = 4; r <= 18 && !placeBuilding(t, CITY_C[0] + r, CITY_C[1] + r, false, true); r += 3) { } } } } catch (e) { /* editor override is best-effort */ }
  try { if (edFile && edFile.extraBuildings) for (const eb of edFile.extraBuildings) { if (B[eb.type]) placeBuilding(eb.type, eb.x, eb.y, false, true); } } catch (e) { }
  for (const b of G.buildings) { const d = B[b.type]; for (const k in (d.in || {})) b.store[k] = bufCap(b, k) * 0.6; }
  syncRes();
  const off = G.buildings.find(b => b.type === 'distribuicao');
  ['basc', 'basc', 'basc', 'basc', 'basc', 'tanq', 'tanq', 'bau', 'bau', 'bau'].forEach(t => spawnTruck(off, t));
  // linha inicial: bairro operário ↔ mina de carvão
  G.res.money += 400;
  const stopsIni = G.buildings.filter(b => b.type === 'ponto').map(b => b.id);
  if (stopsIni.length >= 2) { const errL = createLine(stopsIni); if (errL) console.warn('linha inicial:', errL); }
  if (G.lines[0]) G.lines[0].name = 'Linha 1 — Mina';
  if (mode === 'zero' || mode === 'deserto' || mode === 'pvp' || mode === 'vila') { // colonos, estoques de fundação e trégua inicial
    G.pop.commoners = 300; G.pop.engineers = 20;
    const extra = { money: 5000, concrete: 520, steel: 300, diesel: 320, food: 460, goods: 60 }; // cabe no pátio + armazém iniciais
    for (const k in extra) { if (k === 'money') G.res.money += extra[k]; else addRes(k, extra[k]); }
    syncRes(); G.nextRaidDay = 35;
    if (mode === 'vila') { G.pop.commoners = 140; G.pop.engineers = 10; } // povoado: começo pequeno
  }
  if (mode === 'pvp') { // second human city-state: lite parallel economy (own treasury, population, morale)
    G.p1 = { pop: { commoners: 320, engineers: 20, scientists: 0, prisoners: 0, veterans: 0, wounded: 0, traumatized: 0 }, soc: { morale: 52, health: 70 }, res: { money: 6000 }, laws: Object.assign({}, LAW_DEFAULT), budget: { classTax: { 0: 15, 1: 15, 2: 15 }, sectorTax: { ind: 12, com: 12, agr: 12 }, dept: {}, district: {} }, research: { done: {}, current: null, progress: {}, points: 0 } };
    G.pvpDiplo = { napUntil: 35, trade: false, tribRate: 0 };
    if (typeof ECO === 'function') for (const k in ECO().depts) G.p1.budget.dept[k] = 100;
    for (const b of G.buildings) if (b.owner === 1 && B[b.type].storage) { b.store.food = 200; b.store.diesel = 100; b.store.concrete = 300; b.store.steel = 150; b.store.goods = 30; }
  }

  // forças iniciais
  const pf = G.buildings.find(b => b.type === 'prefeitura' && !b.owner), qt = G.buildings.find(b => b.type === 'quartel') || pf;
  spawnInf('milicia', 0, bcx(pf) + 4, bcy(pf) + 3.5);
  spawnInf('milicia', 0, bcx(qt) + 2, bcy(qt) + 4);
  if (mode === 'pvp') { const pf1 = G.buildings.find(b => b.type === 'prefeitura' && b.owner === 1); if (pf1) { spawnInf('milicia', 1, bcx(pf1) - 4, bcy(pf1) + 3.5); spawnInf('milicia', 1, bcx(pf1) - 2, bcy(pf1) + 6); } }
  if (mode !== 'zero' && mode !== 'deserto' && mode !== 'vila') { spawnInf('regulares', 0, bcx(pf) - 3, bcy(pf) + 3.5); spawnInf('regulares', 0, bcx(pf) - 5, bcy(pf) + 5.5); spawnInf('exo', 0, bcx(qt) + 2, bcy(qt) + 2); spawnVehicle(G.blueprints[0], 0, bcx(qt) - 2, bcy(qt) + 4); }
  revealAround(CITY_C[0] - 10, CITY_C[1], (mode === 'zero' || mode === 'deserto' || mode === 'vila') ? 140 : 115);
  initRegion();
  initPolitics();
  initResearch(false);
  if (mode === 'vila') log('POVOADO: cinco casas, uma fonte e um mercado. O loop é curto: moradores trabalham, pagam impostos, recebem serviços e a cidade cresce. Pinte zonas ao longo das ruas.', 'event');
  else if (mode === 'zero' || mode === 'deserto') {
    log('CIDADE DO ZERO: 320 colonos acampados junto ao Palácio. Trace ruas, pinte zonas e construa moradia antes do inverno.', 'event');
    log('Dica: geradores a diesel bastam no começo; a mina de carvão fica a ~1,6 km a oeste (jazida escura). Saqueadores só devem aparecer depois do dia 35.', 'info');
    if (mode === 'deserto') log('DESERTO: calor permanente castiga lavouras e gargantas — ETA, sombra e água valem ouro aqui.', 'event');
  } else {
    log('Você herdou o complexo siderúrgico semi-abandonado. 60 dias até o inverno de −30 °C.', 'event');
    log('Reative a termelétrica, alimente o alto-forno e levante uma milícia contra os saqueadores.', 'info');
    log('Engenheiro-chefe: “O bloco leste está fora do raio da tubulação de calor. Antes do inverno, precisamos de uma caldeira distrital lá.”', 'event');
  }
  if (mode === 'porto') log('PORTO FLUVIAL: os cais da margem operam pesca, passageiros e carga pelo rio. Mantenha-os abastecidos e protegidos.', 'event');
  log('Logística: nada se move sem caminhão. Todo edifício precisa de acesso à estrada; o Escritório de Distribuição despacha a frota.', 'event');
  return G;
}

function revealAround(cx, cy, r) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (inb(x, y) && dist(x, y, cx, cy) <= r) G.explored[idx(x, y)] = 1;
}

// ---------- Cidade inicial espalhada (escala real, 8 × 8 km) ----------
// Centros separados: cívico (250,250), microrrayon a leste (300 km/h de rua),
// zona industrial a oeste junto à jazida de carvão (150,272), fazendas ao sul.
function buildStartCity(P) {
  const [CX, CY] = CITY_C;
  const place = (type, x, y, extra, radius) => {
    const d = B[type];
    let best = null, bestDep = -1;
    for (let r = 0; r <= (radius || 12); r++) for (let a = 0; a < 6.28; a += 0.35) {
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      const cp = canPlace(type, px, py, true, 0); if (!cp.ok) continue;
      if (d.deposit === undefined) { best = [px, py]; break; }
      if (cp.deposit > bestDep + 1e-6) { best = [px, py]; bestDep = cp.deposit; } // mina herdada fica sobre o veio, não na borda dele
    }
    if (!best) { console.warn('prédio inicial sem lugar:', type, x, y); return null; }
    return P(type, best[0], best[1], extra);
  };
  const street = (x0, y0, x1, y1, type) => addStreet([x0, y0], [x1, y1], null, type || 'rua', { free: true });
  // --- centro cívico: quarteirão ao norte da avenida
  place('prefeitura', CX - 8, CY - 8);
  place('quartel', CX - 14, CY - 11);
  place('escritorio', CX - 2, CY - 10);
  place('deposito', CX + 4, CY - 9);
  place('subestacao', CX - 6, CY - 5);
  place('garagem', CX + 8, CY - 9);
  // serviços que a cidade atual exige desde o começo (saúde, infância, comida e elite)
  place('hospital', CX + 2, CY - 5, null, 14);
  place('creche', CX - 20, CY - 6, null, 10);
  place('mercado', CX - 10, CY - 4, null, 10);
  place('mansao', CX + 12, CY - 13, null, 10);
  // --- microrrayon a leste (conjunto habitacional soviético)
  const MX = CX + 54, MY = CY;
  for (const y of [MY - 21, MY - 7, MY + 7, MY + 21]) street(MX - 25.5, y + 0.5, MX + 25.5, y + 0.5, 'rua');
  for (const x of [MX - 25.5, MX - 8.5, MX + 8.5, MX + 25.5]) street(x, MY - 20.5, x, MY + 22.5, 'rua');
  street(CX, CY - 0.5, MX - 25.5, CY - 0.5, 'avenida');
  place('bloco', MX - 16, MY - 15); place('bloco', MX - 3, MY - 15); place('bloco', MX + 11, MY - 15);
  place('bloco', MX - 16, MY - 1); place('bloco', MX - 3, MY - 1); place('bloco', MX + 11, MY - 1);
  place('bloco', MX - 16, MY + 13); place('bloco', MX - 3, MY + 13);
  place('tecnico', MX + 11, MY + 13); place('cantina', MX - 9, MY + 6);
  place('escolaPrimaria', MX + 10, MY + 8); place('mercado', MX - 9, MY - 8);
  place('postoSaude', MX - 20, MY + 15, null, 10);
  place('ponto', MX - 23, MY + 0.5); place('ponto', CX + 5, CY - 0.5);
  place('subestacao', MX + 20, MY - 7);
  // --- zona industrial a oeste, junto à jazida
  const IX = 150, IY = 272;
  street(CX, CY - 0.5, IX - 6.5, CY - 0.5, 'avenida');
  place('minaCarvao', IX, IY + 3, null, 16);
  place('termeletrica', IX + 12, IY - 12, { condition: 52 }, 16);
  place('altoForno', IX + 20, IY - 4, { priority: 0, condition: 45 }, 16);
  place('patio', IX + 24, IY + 6, null, 18); place('silo', IX + 16, IY + 10, null, 16);
  place('tanque', IX + 6, IY + 12, null, 16); place('armazem', IX + 30, IY - 8, null, 16);
  place('subestacao', IX + 18, IY - 20, null, 16);
  // --- cinturão agrícola ao sul
  place('fazenda', CX + 18, CY + 42, null, 25); place('fazenda', CX + 36, CY + 46, null, 25);
  place('eta', CX + 10, CY + 16, null, 18); place('pocoAgua', CX + 16, CY + 20, null, 18); place('distribuicao', CX - 2, CY + 11, null, 18);
  place('ponto', IX + 2, CY - 0.5, null, 12);
}
// ---------- Cenário "Cidade do zero" (modo livre, estilo city builder) ----------
// Só o essencial: Palácio, escritórios de obra e distribuição, armazém, tanque,
// geradores a diesel e um acampamento de colonos. O resto o jogador constrói.
function buildEmptyStart(P, C, owner) {
  const [CX, CY] = C || CITY_C;
  const place = (type, x, y, extra) => {
    for (let r = 0; r <= 14; r++) for (let a = 0; a < 6.28; a += 0.35) {
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (canPlace(type, px, py, true, 0).ok) return P(type, px, py, Object.assign({}, extra || {}, { owner: owner || 0 }));
    }
    console.warn('cenário do zero: sem lugar para', type); return null;
  };
  place('prefeitura', CX - 6, CY - 6);
  place('escritorio', CX + 3, CY - 5);
  place('distribuicao', CX + 3, CY + 3);
  place('armazem', CX - 7, CY + 3);
  place('tanque', CX - 12, CY + 3);
  place('patio', CX - 14, CY - 10); place('silo', CX - 8, CY - 12); // granel (concreto, carvão) e grãos: sem eles o estoque inicial se perde
  place('gerador', CX - 2, CY - 9); place('gerador', CX, CY - 9);
  place('caldeira', CX - 10, CY + 6); place('eta', CX + 8, CY + 8); // starter heat/water kit so founders don't freeze or thirst
  place('pocoAgua', CX - 14, CY + 2); place('reservatorio', CX + 12, CY + 10);
  place('subestacao', CX - 3, CY + 4);
  place('mercado', CX + 7, CY - 1); place('escolaPrimaria', CX + 11, CY - 1);
  place('postoSaude', CX + 9, CY + 3); place('quartel', CX - 16, CY - 6);
  place('favela', CX + 10, CY - 6); place('favela', CX + 14, CY - 6);
}
// ---------- Cenário "Povoado" (começo pequeno): o loop completo em miniatura ----------
// Reusa o kit de fundação e acrescenta o que faz o ciclo visível: cinco casas ao
// longo de uma rua, zona residencial pintada, hortas e um mercado (no kit).
function buildVillageStart(P) {
  const [CX, CY] = CITY_C;
  const put = (type, x, y, extra) => { // encaixa perto do ponto pedido (avenidas herdadas ocupam o centro)
    for (let r = 0; r <= 16; r++) for (let a = 0; a < 6.28; a += 0.35) {
      const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r);
      if (canPlace(type, px, py, true, 0).ok) return P(type, px, py, extra);
    }
    console.warn('povoado: sem lugar para', type); return null;
  };
  const street = (x0, y0, x1, y1) => addStreet([x0, y0], [x1, y1], null, 'rua', { free: true });
  street(CX - 24, CY + 12.5, CX + 24, CY + 12.5);
  street(CX - 14.5, CY - 16, CX - 14.5, CY + 20);
  // núcleo mínimo: palácio, obras, logística e estoque
  put('prefeitura', CX - 8, CY - 10); put('escritorio', CX + 8, CY - 6); put('distribuicao', CX + 9, CY + 2);
  put('armazem', CX - 10, CY + 2); put('patio', CX - 14, CY - 6); put('silo', CX - 9, CY - 8); put('tanque', CX - 12, CY + 9);
  // energia, água e calor: o kit de sobrevivência
  put('gerador', CX + 6, CY - 11); put('subestacao', CX + 2, CY - 3);
  put('pocoAgua', CX + 14, CY + 6); put('reservatorio', CX + 18, CY + 9); put('eta', CX + 17, CY + 2);
  put('caldeira', CX - 12, CY + 16);
  // a vida do povoado: mercado, horta e cinco casas
  put('mercado', CX + 10, CY + 16); put('z_horta', CX + 20, CY + 16);
  for (let i = 0; i < 5; i++) put('z_casa', CX - 18 + i * 7, CY + 15);
  for (let x = CX - 22; x <= CX + 22; x += 2) for (let y = CY + 11; y <= CY + 18; y += 2) paintZone(x, y, 1, 4);
  put('ponto', CX - 4, CY + 12.5, null, 6);
}

function buildPortExtras(P) { // river port scenario: wharves on the west bank, straddling land and water
  const riverX = y => 362 + 34 * Math.sin(y / 62) + 11 * Math.sin(y / 21 + 1.3);
  let placed = 0;
  for (let y = 205; y <= 300 && placed < 2; y += 6) {
    const rx = Math.round(riverX(y));
    for (let x = rx - 12; x <= rx - 3 && placed < 2; x++) {
      if (canPlace('cais', x, y, true, 0).ok) { P('cais', x, y); placed++; y += 18; break; }
    }
  }
  if (!placed) console.warn('cenario portuario: sem margem para cais');
}
// ---------- Edifícios ----------
const BIDX = new Map();
function rebuildBIDX() { BIDX.clear(); for (const b of G.buildings) BIDX.set(b.id, b); }
function buildingAt(x, y) { if (!inb(x, y)) return null; const id = G.bgrid[idx(x, y)]; return id ? (BIDX.get(id) || null) : null; }
function bById(id) { return BIDX.get(id) || null; }

function canPlace(type, x, y, ignoreExplored, rot) {
  const d = B[type]; if (!d) return { ok: false, why: '?' };
  const W = rot & 1 ? d.h : d.w, H = rot & 1 ? d.w : d.h, px = x, py = y;
  x = coarseOf(px); y = coarseOf(py);
  let depositTiles = 0, landTiles = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const tx = x + i, ty = y + j;
    if (!inb(tx, ty)) return { ok: false, why: 'Fora do mapa' };
    const k = idx(tx, ty);
    if (G.bgrid[k]) return { ok: false, why: 'Ocupado' };
    const t = G.terrain[k];
    if (d.road) { if (G.road[k] >= d.road) return { ok: false, why: 'Já há estrada' }; continue; }
    if (G.road[k]) return { ok: false, why: 'Estrada no local (demolir antes)' };
    if (G.rail && G.rail[k]) return { ok: false, why: 'Trilho no local (demolir antes)' };
    if (t === T.WATER) { if (!d.waterOk) return { ok: false, why: 'Rio' }; } else landTiles++;
    if (t === T.RUBBLE) return { ok: false, why: 'Escombros (limpe antes)' };
    if (!ignoreExplored && !G.explored[k]) return { ok: false, why: 'Área inexplorada' };
    if (d.deposit !== undefined && t === d.deposit) depositTiles++;
    for (const u of G.units) if (u.kind !== 'drone' && Math.floor(u.x) === tx && Math.floor(u.y) === ty && u.side === 1) return { ok: false, why: 'Inimigos no local' };
  }
  if (!d.road && G.streets) { const fc = fineCheck(px, py, W, H); if (fc) return { ok: false, why: fc }; }
  if (!d.road && !d.wall && !d.teeth && !d.waterOk && d.deposit === undefined && typeof slopeBlocked === 'function' && slopeBlocked(x, y, W, H)) return { ok: false, why: 'Declividade excessiva (terraplene antes)' };
  if (d.deposit !== undefined && depositTiles === 0) return { ok: false, why: 'Precisa de ' + TERRAIN_NAME[d.deposit] };
  if (d.waterOk && landTiles === 0) return { ok: false, why: 'Precisa encostar na margem (terra e água)' };
  if (!isUnlocked('buildings', type)) return { ok: false, why: 'Requer pesquisa: ' + lockTech('buildings', type).name };
  if (d.border && !nearBorder(x, y, W, H)) return { ok: false, why: 'Precisa ficar a até 8 tiles da borda do mapa' };
  return { ok: true, deposit: d.deposit !== undefined ? depositTiles / (W * H) : 1 };
}

function scaledCost(type, contractor) {
  const d = B[type]; const c = {};
  const leak = 1 + G.soc.corruption / 200;
  if (contractor) { let v = 0; for (const k in d.cost || {}) v += d.cost[k] * RES[k].price; c.money = Math.ceil(v * 2.2 + 20); return c; }
  for (const k in d.cost || {}) c[k] = +(d.cost[k] * leak).toFixed(1);
  return c;
}
// Obras leves (≤ 5 t) são pagas na hora; as demais viram canteiros abastecidos por caminhão.
function costTons(type) { let t = 0; for (const k in B[type].cost || {}) t += B[type].cost[k]; return t; }
// toda obra precisa do material no canteiro: caminhão ou, perto de um armazém, carregadores a pé (polimento.js)
function isPhysical(type, contractor) { const d = B[type]; return !contractor && !d.road && costTons(type) > 0; }
function siteMatFrac(b) {
  if (!b.need) return 1;
  let f = 1; for (const k in b.need) if (b.need[k] > 0) f = Math.min(f, (b.store[k] || 0) / b.need[k]);
  return clamp(f, 0, 1);
}
function canAfford(cost) { for (const k in cost) if ((G.res[k] || 0) < cost[k] - 1e-6) return false; return true; }
function pay(cost) { for (const k in cost) G.res[k] -= cost[k]; }

function placeBuilding(type, x, y, contractor, free, rot) {
  const d = B[type]; rot = rot || 0;
  const cp = canPlace(type, x, y, free, rot);
  const px = x, py = y; x = coarseOf(px); y = coarseOf(py);
  if (!cp.ok) return null;
  if (d.road) {
    const c = Object.assign({}, d.cost);
    if (!free) { if (!canAfford(c)) return null; pay(c); }
    setRoad(idx(x, y), d.road);
    return { road: true };
  }
  let need = null;
  if (!free) {
    const c = scaledCost(type, contractor);
    if (typeof siteExtraCost === 'function') { const ex = siteExtraCost(type, px, py, rot); for (const k in ex) c[k] = +((c[k] || 0) + ex[k]).toFixed(1); } // fundação em encosta + limpeza de floresta
    if (isPhysical(type, contractor)) need = c;
    else { if (!canAfford(c)) return null; pay(c); if (contractor) G.soc.corruption = Math.min(100, G.soc.corruption + 0.6); }
  }
  const b = {
    id: G.nextId++, type, x, y, px, py, rot, w: rot & 1 ? d.h : d.w, h: rot & 1 ? d.w : d.h, hp: d.hp, maxHp: d.hp, built: false, progress: 0, contractor: !!contractor,
    staff: 0, engStaff: 0, eff: 0, lastEff: 0, priority: d.dispatch ? 3 : 2, condition: 100, deposit: cp.deposit, mode: d.modes ? Object.keys(d.modes)[0] : null,
    heated: true, cd: 0, commute: 1, store: {}, rsv: {}, inc: {}, need,
  };
  G.buildings.push(b); BIDX.set(b.id, b);
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) { G.bgrid[idx(x + i, y + j)] = b.id; if (G.terrain[idx(x + i, y + j)] === T.FOREST) G.terrain[idx(x + i, y + j)] = T.GRASS; } // floresta é limpa pela obra
  if (G.streets) stampFine(b, b.id);
  G.dirtyB = true; G.pathDirty = true;
  return b;
}

function removeBuilding(b, toRubble) {
  const d = B[b.type];
  if (G.streets) stampFine(b, 0);
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) {
    const k = idx(b.x + i, b.y + j); if (G.bgrid[k] !== b.id) continue; // prédios girados: a caixa envolvente pode conter vizinhos
    G.bgrid[k] = 0;
    if (toRubble && !d.wall && !d.teeth && rng() < 0.75) { G.terrain[k] = T.RUBBLE; G.road[k] = 0; }
  }
  G.buildings.splice(G.buildings.indexOf(b), 1); BIDX.delete(b.id);
  if (d.storage) syncRes();
  G.dirtyB = true; G.pathDirty = true; G.terrainDirty = true;
  if (G.selB === b) G.selB = null;
}

function demolish(b) {
  if (b.type === 'prefeitura') return false;
  const d = B[b.type];
  if (b.built) for (const k in d.cost || {}) G.res[k] += d.cost[k] * 0.3;
  else if (b.need) { for (const k in b.store) if (b.store[k] > 0.01) addRes(k, b.store[k], bcx(b), bcy(b)); }
  else for (const k in d.cost || {}) G.res[k] += d.cost[k] * 0.8;
  removeBuilding(b, false);
  log(`${d.name} demolido.`);
  return true;
}

function clearRubble(x, y) {
  const k = idx(x, y);
  if (G.terrain[k] !== T.RUBBLE || !G.explored[k]) return false;
  if (G.res.money < 5) return false;
  G.res.money -= 5;
  G.terrain[k] = T.GRASS; G.terrainDirty = true; G.pathDirty = true;
  G.res.concrete += 3; G.res.steel += 1.2;
  if (rng() < 0.12) { G.res.electronics += 0.5; log('Catadores recuperaram capacitores e cobre intactos nas ruínas (+0,5 eletrônicos).'); }
  return true;
}

function damageBuilding(b, dmg, attackerSide) {
  if (!b || b.hp <= 0) return;
  if (b.type === 'prefeitura' && !b.owner && attackerSide && attackerSide !== 0) { // guarnição protege o Palácio
    let guard = 0;
    for (const u of G.units) if (u.alive && u.side === 0 && u.kind !== 'drone' && dist(u.x, u.y, bcx(b), bcy(b)) < 14) guard += u.kind === 'inf' ? u.men : 2;
    const cmdNear = G.buildings.some(o => o.built && B[o.type].command && dist(bcx(o), bcy(o), bcx(b), bcy(b)) < 16);
    if (guard > 0) dmg *= clamp(1 - guard * 0.01, cmdNear ? 0.3 : 0.45, 1); // com Centro de Comando, a guarnição segura até −70%
  }
  b.hp -= dmg;
  if (B[b.type].explosive && b.hp < b.maxHp * 0.3 && rng() < 0.04 * (dmg / 50)) {
    log(`${B[b.type].name} pegou fogo e explodiu!`, 'bad');
    spawnExplosion(b.x + b.w / 2, b.y + b.h / 2, 3, { kind: 'he', pen: 40, inf: 5, blast: 3, bld: 300 }, 2);
    b.hp = 0;
  }
  if (b.hp <= 0) {
    const d = B[b.type];
    if (d.housing && b.built) {
      const occ = Math.min(1, totalPop() / Math.max(1, G.cov.housingCap || 1));
      const dead = Math.floor(d.housing * occ * 0.12 * (1 - civilCovAt(b) * 0.6) * (G.alert && bunkerAt(b) ? 0.3 : 1));
      if (dead > 0) { killPop(dead); log(`${d.name} desabou: ${dead} civis mortos sob os escombros.`, 'bad'); G.soc.despair += 4; }
      G.soc.morale = clamp(G.soc.morale - Math.min(12, 4 + dead * 0.15), 0, 100); // collapsed homes crush civilian morale
    } else { log(`${d.name} foi destruído!`, 'bad'); if (b.built && (d.shop || d.school || d.hospital)) G.soc.morale = clamp(G.soc.morale - 3, 0, 100); }
    if (b.type === 'prefeitura') {
      if (G.mode === 'pvp') { const mine = (b.owner || 0) === (typeof mySide === 'function' ? mySide() : 0); showEvent({ title: mine ? 'O Palácio caiu' : 'Vitória sobre o rival', text: mine ? 'Seu Palácio foi destruído pelo adversário. A Cidade-Estado rival hasteia a bandeira nas ruínas.' : 'O Palácio rival caiu. A cidade inteira é sua — por enquanto.', options: [{ label: 'Encerrar a partida', fx: () => gameOver(mine ? 'O Palácio foi destruído pelo rival.' : 'Você destruiu o Palácio rival.') }] }); }
      else gameOver('A Prefeitura caiu. A Cidade-Estado deixou de existir.');
    }
    removeBuilding(b, true);
  }
}

// vagas de emprego abertas (prédios ativos sem equipe completa)
function jobVacancies() { return G.buildings.reduce((a, b) => { const d = B[b.type]; return a + (b.built && b.priority > 0 && d.workers ? Math.round(d.workers * (1 - (b.staff || 0))) : 0); }, 0); }
// moradores que cada vaga traz (o trabalhador e a família)
function famPerJob() { return 1 / Math.max(0.35, (G.demo ? G.demo.a : 0.62) * 0.9); }
function totalPop() { return G.pop.commoners + G.pop.engineers + (G.pop.scientists || 0) + (G.pop.elite || 0); }
// Imigração mista (0.13): quem chega depende das vagas e da riqueza — elite com capital, técnicos, resto operários.
function addImmigrants(n) {
  const P = G.pop; if (n <= 0) return;
  if (G.mode === 'pvp') n = Math.min(n, Math.max(0, 50000 - totalPop())); // teto do PvP vale para toda entrada (ondas inclusive)
  const hasMansao = G.buildings.some(b => b.built && b.type === 'mansao');
  let eliteN = 0;
  if (hasMansao || (G.satAvg || 50) > 68) eliteN = Math.floor(n * (0.03 + (typeof wealth === 'function' ? wealth() : 0.3) * 0.07));
  eliteN = Math.min(eliteN, Math.max(0, (G.cov.housingCap || 0) - totalPop()));
  let techN = 0;
  const engCap = (G.cov.engHousingCap || 0) + 20;
  if (P.engineers < engCap) techN = Math.min(Math.floor(n * 0.12), engCap - P.engineers);
  P.elite = (P.elite || 0) + eliteN;
  P.engineers += techN;
  P.commoners += Math.max(0, n - eliteN - techN);
  if (eliteN > 0) { G.res.money += eliteN * 180; log(`${eliteN} oligarca(s) chegaram com capital e compraram mansões.`, 'event'); }
}

// ---------- Leis ----------
function lawMods() {
  const L = G.laws, m = { prod: 1, build: 1, tax: 1, morale: 0, corrupt: 0, train: 1, milCost: 1, trade: 1, agro: 1, labor: 0.62, eng: 1, bm: 0, radical: 0 };
  switch (L.regime) {
    case 'democracia': m.prod *= 1.05; m.corrupt -= 6; m.morale += 4; m.eng *= 1.5; break;
    case 'tecnocracia': m.build *= 1.2; m.morale -= 5; m.eng *= 1.3; break;
    case 'junta': m.train *= 1.5; m.milCost *= 0.85; m.corrupt += 22; m.agro *= 0.7; m.tax *= 0.7; m.morale -= 4; break;
    case 'corporativo': m.tax *= 1.4; m.trade *= 0.85; m.morale -= 9; m.corrupt += 18; break;
    case 'comuna': m.prod *= 0.85; m.bm += 18; m.morale += 2; m.tax *= 0.6; break;
  }
  switch (L.jornada) {
    case 'j12': m.prod *= 1.35; m.morale -= 6; break;
    case 'total': m.prod *= 1.2; m.labor = 0.73; m.morale -= 8; break;
  }
  switch (L.penal) {
    case 'trabalho': m.morale -= 2; break;
    case 'sumario': m.bm -= 15; m.corrupt -= 8; m.morale -= 7; m.radical += 15; break;
  }
  switch (L.substancias) { case 'proibicao': m.bm += 18; break; case 'exportacao': m.corrupt += 10; break; }
  switch (L.servico) { case 'conscricao': m.morale -= 5; break; }
  switch (L.fiscal) { case 'progressivo': m.morale += 3; break; case 'flat': m.trade *= 0.9; m.tax *= 0.85; m.morale -= 2; break; case 'confisco': m.morale -= 10; break; }
  if (L.moeda === 'vales') { m.tax = 0; m.trade *= 1.3; }
  if (L.assistencia === 'ampla') { m.morale += 2; m.tax *= 0.97; }
  if (L.soldo === 'especie') m.morale -= 3;
  return cabinetMods(m);
}

function setLaw(axis, val) {
  if (G.laws[axis] === val) return;
  if ((G.lawCd[axis] || 0) > G.time) { log('Esta lei foi alterada há pouco tempo. Aguarde a crise de legitimidade passar.', 'bad'); return; }
  const prev = G.laws[axis];
  G.laws[axis] = val; G.lawCd[axis] = G.time + 5;
  G.soc.cohesion -= 3;
  if (G.laws.regime === 'democracia') {
    if ((axis === 'penal' && val !== 'civil') || (axis === 'fiscal' && val === 'confisco') || (axis === 'jornada' && val === 'total')) { G.soc.approval -= 12; log('O Conselho reage com indignação à medida autoritária (−12 aprovação).', 'bad'); }
  }
  if (axis === 'regime') {
    if (val === 'junta') { G.soc.loyalty += 10; log('Lei Marcial decretada. O Alto Comando assume.', 'event'); }
    if (val === 'democracia') { G.lastElection = G.time; log('Eleições municipais convocadas. O Conselho terá a palavra a cada 60 dias.', 'event'); }
    if (prev === 'junta' && val !== 'junta') { G.soc.loyalty -= 15; log('Os generais não gostaram de perder o poder (−15 lealdade).', 'bad'); }
  }
  if (axis === 'substancias' && val === 'exportacao') { G.factions.comuna.rel -= 40; log('A Comuna do Novo Amanhecer rompe relações com o “narcoestado”.', 'bad'); }
  log(`Lei alterada: ${LAWS[axis].name} → ${LAWS[axis].opts[val].name}.`);
}

function printMoney() {
  if (G.laws.moeda !== 'fiduciaria') return;
  const amt = 1500;
  G.res.money += amt;
  G.soc.inflation += amt / Math.max(200, totalPop() * 0.25) * 10;
  log(`Banco Central imprimiu ${amt}₴ sem lastro. Inflação: ${G.soc.inflation.toFixed(0)}%.`, 'bad');
}

// ---------- Cobertura / caches ----------
function refreshCaches() {
  let housing = 0, engHousing = 0, water = 0, health = 0, leisure = 0, favelaCap = 0, bars = 0, clinics = 0, schools = 0, sigint = 0, radar = 0, workshops = 0, barracks = 0;
  const homes = [];
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (d.housing) { housing += d.housing * housingMult(); homes.push(b); if (b.type === 'favela') favelaCap += d.housing; }
    if (d.engHousing) engHousing += d.housing;
    if (d.water) water += d.water * b.eff;
    if (d.health) health += d.health * b.eff;
    if (d.leisure) leisure += d.leisure * (d.workers ? b.eff : 1);
    if (d.bar) bars++; if (d.clinic && b.eff > 0.3) clinics++; if (d.school) schools += b.eff;
    if (d.sigint && b.eff > 0.3) sigint++; if (d.radar && b.eff > 0.3) radar++;
    if (d.workshop) workshops++; if (d.barracks) barracks++;
  }
  G.cov = { housingCap: housing, engHousingCap: engHousing, waterCap: G.waterServed || 0, healthCap: health, leisureCap: leisure, favelaCap, bars, clinics, schools, sigint, radar, workshops, barracks, homes };
  if (G.dirtyB) {
    // deslocamento casa-trabalho (Pilar I)
    for (const b of G.buildings) {
      const d = B[b.type]; if (!d.workers) { b.commute = 1; continue; }
      let best = 1e9; const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      for (const h of homes) best = Math.min(best, dist(cx, cy, h.x + h.w / 2, h.y + h.h / 2));
      b.commute = best > 22 ? 0.7 : best > 15 ? 0.85 : 1;
    }
    G.sortedB = G.buildings.slice().sort((a, b) => b.priority - a.priority || a.id - b.id);
    G.dirtyB = false;
  }
}

function soldierCount() {
  let s = 0;
  for (const u of G.units) if (u.side === 0 && u.alive) { if (u.kind === 'inf' && !u.prisoners && !u.merc) s += u.men; else if (u.kind === 'veh') s += u.crew; }
  for (const q of G.trainQueue) if (!INF[q.type].usesPrisoners && !INF[q.type].merc) s += INF[q.type].men;
  for (const q of G.prodQueue) s += 0; // tripulação só sai na conclusão
  return s;
}
function laborPool(m) {
  m = m || lawMods();
  const base = Math.floor(G.pop.commoners * m.labor);
  const prisonersLabor = G.laws.penal === 'trabalho' ? Math.floor(G.pop.prisoners * 0.8) : 0;
  const vets = G.cov.clinics ? 0 : Math.floor(G.pop.veterans * 0.8);
  return Math.max(0, base + prisonersLabor + Math.floor(crecheLabor()) - soldierCount() - Math.floor(G.pop.wounded) - vets);
}
function soldierCap() {
  const adults = G.pop.commoners * (G.demo ? G.demo.a : 0.62);
  return Math.floor(adults * (G.laws.servico === 'conscricao' ? 0.25 : G.laws.servico === 'penalmerc' ? 0.12 : 0.10) * (G.laws.regime === 'junta' ? 1.4 : 1));
}

// ---------- Tick econômico (1 hora de jogo) ----------
function prodMultiplier(m) {
  const s = G.soc;
  let k = m.prod;
  k *= 0.55 + 0.45 * clamp(s.morale / 60, 0, 1.15);
  k *= 1 - s.addiction / 200;
  if (G.strikeDays > 0) k *= 0.3;
  return k;
}

function econHour() {
  const h = 1 / 24, m = lawMods();
  refreshCaches();
  // --- Mão de obra: deslocamento casa → trabalho (a pé / ônibus)
  commuteAllocate(m);
  const pm = prodMultiplier(m);
  const condF = b => 0.4 + 0.6 * (b.condition / 100);
  const baseEff = b => b.staff * (0.3 + 0.7 * b.engStaff) * condF(b) * b.commute;

  // --- Geração elétrica (por rede)
  const night = isNight(), sIdx = seasonIdx();
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || !d.gen) continue;
    if (b.priority === 0) { b.eff = 0; continue; }
    let eff = d.workers ? baseEff(b) : condF(b);
    if (d.solar) eff = night ? 0 : (sIdx === 3 ? 0.5 : 1);
    if (d.wind) eff = clamp((0.3 + 0.7 * Math.abs(Math.sin(G.time * 18.85 + b.id * 1.7))) * (sIdx === 3 ? 1.25 : 1), 0, 1.3);
    if (accessTile(b) < 0 && d.in) b.noAccess = true; else b.noAccess = false;
    eff = consumeInputs(b, d.in, eff, h);
    b.eff = eff;
  }
  // --- Demanda e balanço por rede elétrica conectada
  const PB = powerBalance(b => B[b.type].gen * b.eff, b => {
    const d = B[b.type]; if (b.priority === 0) return 0;
    if (d.housing) return (!G.resCut || night) ? d.power : 0;
    return d.power * Math.max(0.2, b.staff);
  });
  const ratio = PB.ratio;
  G.power = { gen: PB.gen, demand: PB.demand, ratio, grids: PB.grids, unconnected: PB.unconnected };

  // --- Produção
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || d.gen) continue;
    if (d.shop) { b.eff = (d.workers ? b.staff : 1) * (d.power ? b.powerRatio : 1) * (b.priority > 0 ? 1 : 0); b.starved = false; continue; }
    if (d.housing || d.wall || d.teeth || d.substation || (d.storage && !d.workers)) { b.eff = d.power ? b.powerRatio : 1; continue; }
    if (b.priority === 0) { if (b.lastEff > 0.3 && d.furnace) { log('Alto-forno desligado de forma controlada.'); } b.eff = 0; b.lastEff = 0; continue; }
    let powerF = d.power ? b.powerRatio : 1;
    if (d.stablePower && b.powerRatio < 0.98) powerF = 0;
    if (d.furnace && b.lastEff > 0.3 && powerF < 0.5) {
      b.condition = Math.max(5, b.condition - 35);
      log('APAGÃO NO ALTO-FORNO: o metal solidificou dentro do forno! Estrutura gravemente danificada.', 'bad');
    }
    let eff = baseEff(b) * powerF * (d.workers ? pm : 1) * (d.deposit !== undefined ? 0.4 + 0.6 * b.deposit : 1);
    if (!d.workers && !d.power) eff = condF(b);
    const out = d.modes ? d.modes[b.mode].out : d.out;
    b.noAccess = needsLogistics(b) && accessTile(b) < 0;
    let mult = techProdMult(b.type);
    if (d.seasonal) {
      mult *= season().farm * m.agro;
      if (G.laws.fiscal === 'confisco') mult *= G.hist.confiscoDays > 20 ? 0.6 : 1.25;
    }
    // saída cheia trava a produção
    b.full = false;
    if (out) for (const k in out) {
      const need = out[k] * eff * h * mult;
      if (need > 0) { const space = bufCap(b, k) - (b.store[k] || 0); if (space < need) { eff *= clamp(space / need, 0, 1); b.full = true; } }
    }
    if (out || d.in) eff = consumeInputs(b, d.in, eff, h);
    if (d.poco && G.droughtDays > 0) eff = 0; // severe drought: wells run dry completely
    if (d.boost && (b.store.fertilizer || 0) >= d.boost.fertilizer * eff * h && eff > 0) { b.store.fertilizer -= d.boost.fertilizer * eff * h; mult *= 1.6; }
    b.eff = eff; b.lastEff = eff;
    if (!out) continue;
    for (const k in out) {
      const q = out[k] * eff * h * mult;
      b.store[k] = (b.store[k] || 0) + q;
      if (k === 'steel') G.hist.steelMade += q;
      if (k === 'narcotics') G.soc.addiction += q * 0.35; // 5% da carga vaza para as ruas
    }
  }

  // --- Construção física: equipes com raio + materiais entregues
  const crews = [];
  for (const b of G.buildings) if (b.built && b.type === 'escritorio' && b.priority > 0) crews.push({ b, f: b.eff, r: B.escritorio.radius });
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  if (pref) crews.push({ b: pref, f: 0.25, r: 45 }); // founding crew at the palace covers the first works nearby
  let idleF = 0;
  for (const b of G.buildings) {
    if (b.built) continue;
    if (b.workPaused) { b.noCrew = false; b.waitMat = false; continue; } // obra pausada pelo jogador
    const d = B[b.type];
    b.noCrew = false; b.waitMat = false;
    if (b.contractor) b.progress += h / (d.days * 0.5);
    else if (b.selfBuild || b.type === 'escritorio') { // construction offices self-build: no crew needed for the first office
      const mf = siteMatFrac(b);
      if (b.progress >= mf - 1e-4 && mf < 1) { b.waitMat = true; continue; }
      b.progress = Math.min(mf, b.progress + h / d.days);
    } else {
      const mf = siteMatFrac(b);
      if (b.progress >= mf - 1e-4 && mf < 1) { b.waitMat = true; continue; }
      const crew = crews.find(c => c.f > 0.01 && dist(bcx(c.b), bcy(c.b), bcx(b), bcy(b)) <= c.r);
      if (!crew) { b.noCrew = true; continue; }
      const f = Math.min(1, crew.f); crew.f -= f;
      b.progress = Math.min(mf, b.progress + f * h / d.days * m.build);
    }
    if (b.progress >= 1 - 1e-6) {
      if (b.need) { for (const k in b.need) { b.store[k] = Math.max(0, (b.store[k] || 0) - b.need[k]); if (b.store[k] < 0.01) delete b.store[k]; } b.need = null; }
      b.built = true; b.progress = 1; b.hp = b.maxHp; b.builtAt = G.time; G.dirtyB = true;
      for (const k in b.store) { addRes(k, b.store[k], bcx(b), bcy(b)); } b.store = {};
      if (!b.zone) log(`Obra concluída: ${d.name}.`, 'good'); else G.zoneBuilt = (G.zoneBuilt || 0) + 1;
    }
  }
  for (const c of crews) idleF += Math.max(0, c.f);
  G.frontsIdle = idleF;

  // --- Alimentação: consumo em needs.js (lojas de bairro); aqui só a perda por apodrecimento nos armazéns
  G.res.food *= 1 - (sIdx === 1 ? 0.004 : 0.0015) * h;

  // --- Aquecimento distrital (tubulação) e água (adutoras)
  const temp = getTemp();
  const HB = heatBalance();
  if (temp < 6) G.heatCov = HB.cov; else { G.heatCov = 1; for (const b of G.buildings) b.heated = true; }
  waterBalance();

  // --- Esteiras e sincronização dos armazéns
  linksHour(h);
  syncRes();
  // --- Produção militar / treino
  hourMilitary(h, m);
}

function consumeInputs(b, inp, eff, h) {
  if (!inp || eff <= 0) return eff;
  let frac = 1, lack = null;
  for (const k in inp) { const need = inp[k] * eff * h; if (need > 0) { const f = (b.store[k] || 0) / need; if (f < frac) { frac = f; lack = k; } } }
  frac = clamp(frac, 0, 1);
  eff *= frac;
  for (const k in inp) b.store[k] = Math.max(0, (b.store[k] || 0) - inp[k] * eff * h);
  b.starved = frac < 0.99;
  b.lack = b.starved ? lack : null;
  return eff;
}

// ---------- Oficina e Quartel ----------
function hourMilitary(h, m) {
  let shopEff = 0, shop = null;
  for (const b of G.buildings) if (b.built && b.type === 'oficina' && b.eff > shopEff) { shopEff = b.eff; shop = b; }
  if (G.prodQueue.length && shop) {
    const it = G.prodQueue[0];
    if (it.progress < 1) it.progress += h * shopEff / it.days;
    if (it.progress >= 1) {
      const crew = CHASSIS[it.bp.chassis].crew;
      if (laborPool(m) >= crew) {
        G.prodQueue.shift();
        const u = spawnVehicle(it.bp, 0, shop.x + shop.w / 2, shop.y + shop.h + 0.8);
        const bp = G.blueprints.find(x => x.name === it.bp.name); if (bp) bp.produced = (bp.produced || 0) + 1;
        G.hist.vehiclesBuilt++;
        log(`Oficina Estadual entregou: ${it.bp.name}.`, 'good');
        if (u) u.order = { type: 'move', x: shop.x + shop.w / 2 + rnd(-2, 2), y: shop.y + shop.h + 2 + rnd(0, 2) };
      } else it.waitCrew = true;
    }
  }
  let bar = null; for (const b of G.buildings) if (b.built && b.type === 'quartel') { bar = b; break; }
  if (G.trainQueue.length && bar) {
    const it = G.trainQueue[0];
    it.progress += h * m.train / it.days;
    if (it.progress >= 1) {
      G.trainQueue.shift();
      const u = spawnInf(it.type, 0, bar.x + bar.w / 2 + rnd(-1, 1), bar.y + bar.h + 0.7);
      log(`Quartel: ${INF[it.type].name} pronta para o serviço.`, 'good');
      if (u) u.order = { type: 'move', x: bar.x + rnd(-2, 4), y: bar.y + bar.h + 2 + rnd(0, 2) };
    }
  }
}

function queueVehicle(bp) {
  const st = computeBP(bp);
  if (st.errors.length) { log('Projeto inválido: ' + st.errors[0], 'bad'); return false; }
  const lp = lockedParts(bp); if (lp.length) { log(lp[0], 'bad'); return false; }
  if (!G.buildings.some(b => b.built && b.type === 'oficina')) { log('Construa a Oficina Estadual de Armamentos primeiro.', 'bad'); return false; }
  if (!bpCanAfford(st, G.res)) { log('Materiais insuficientes para ' + bp.name + '.', 'bad'); return false; }
  for (const k in st.cost) G.res[k] -= st.cost[k];
  G.prodQueue.push({ bp: cloneBP(bp), progress: 0, days: st.days });
  log(`Linha de montagem: ${bp.name} (${st.days} dias).`);
  return true;
}

function queueInfantry(type) {
  const d = INF[type];
  if (!isUnlocked('infantry', type)) { log('Requer pesquisa: ' + lockTech('infantry', type).name, 'bad'); return false; }
  if (!G.buildings.some(b => b.built && b.type === 'quartel')) { log('Construa um Quartel primeiro.', 'bad'); return false; }
  if (d.needLaw && G.laws.servico !== d.needLaw && !(d.merc && G.laws.regime === 'corporativo')) { log('Exige a lei “Batalhões Penais e Mercenários”.', 'bad'); return false; }
  if (d.usesPrisoners) { if (G.pop.prisoners < d.men) { log('Prisioneiros insuficientes.', 'bad'); return false; } }
  else if (!d.merc) {
    if (laborPool() < d.men) { log('Não há operários livres: todo soldado é um trabalhador a menos!', 'bad'); return false; }
    if (soldierCount() + d.men > soldierCap()) { log(`Teto de recrutamento atingido (${soldierCap()} pela lei de serviço militar).`, 'bad'); return false; }
  }
  const cost = Object.assign({}, d.cost);
  if (cost.money) cost.money *= lawMods().milCost * (1 + G.soc.inflation / 100);
  if (!canAfford(cost)) { log('Recursos insuficientes para treinar ' + d.name + '.', 'bad'); return false; }
  pay(cost);
  if (d.usesPrisoners) G.pop.prisoners -= d.men;
  const days = d.days * (G.laws.servico === 'conscricao' ? 0.8 : 1);
  G.trainQueue.push({ type, progress: 0, days });
  log(`Treinamento iniciado: ${d.name} (${days.toFixed(1)} dias).`);
  return true;
}

// ---------- Baixas (dilema fábrica × trincheira) ----------
function soldierCasualties(n, cause) {
  if (n <= 0) return;
  const hasHosp = G.buildings.some(b => b.built && b.type === 'hospital' && b.eff > 0.2);
  const surv = hasHosp && G.res.medicine > 0 ? 0.85 : 0.45;
  let dead = 0, wounded = 0;
  for (let i = 0; i < n; i++) { if (rng() < 0.4) dead++; else if (rng() < surv) wounded++; else dead++; }
  const mutil = Math.round(wounded * 0.25);
  G.pop.commoners = Math.max(0, G.pop.commoners - dead);
  G.pop.wounded += wounded - mutil;
  G.pop.veterans += mutil;
  G.pop.traumatized += wounded * 0.4;
  G.dayStats.deaths += dead;
  G.hist.deaths7 += dead;
  if (G.laws.regime === 'democracia') G.soc.approval -= dead * 0.12;
}

// ---------- Atualização diária ----------
function dailyUpdate() {
  const m = lawMods(), s = G.soc, P = G.pop;
  refreshCaches();
  const pop = totalPop();
  const fr = G.dayFood.need > 0 ? G.dayFood.got / G.dayFood.need : 1;
  G.lastFoodRatio = fr; G.dayFood = { need: 0, got: 0 };
  const temp = SEASONS[seasonIdx()].tmin * 0.6 + SEASONS[seasonIdx()].tmax * 0.4 + G.weatherOffset;
  const housingR = Math.min(1, G.cov.housingCap / Math.max(1, pop));
  const waterR = Math.min(1, G.cov.waterCap / Math.max(1, pop));
  const healthR = Math.min(1, G.cov.healthCap / Math.max(1, pop)) * (G.res.medicine > 0 ? 1 : 0.5);
  const leisureR = Math.min(1, G.cov.leisureCap / Math.max(1, pop));
  const unemp = G.labor.total > 0 ? G.labor.idle / G.labor.total : 0;
  const favShare = G.cov.housingCap ? G.cov.favelaCap / G.cov.housingCap : 0;
  const cold = temp < 5;
  const coldK = clamp((5 - temp) / 18, 0, 1); // severidade do frio

  // --- Mortes
  let deaths = 0;
  if (fr < 0.75) { const d = Math.floor(pop * (0.75 - fr) * 0.03 * (G.laws.regime === 'comuna' ? 0.7 : 1)); deaths += d; if (d) log(`Fome: ${d} mortos. Rações calóricas insuficientes.`, 'bad'); }
  if (temp < -8) {
    const shelterCap = G.buildings.reduce((a, b) => a + (b.built && b.type === 'abrigo' ? 150 : 0) + (b.built && b.type === 'refeitorio' ? 300 : 0), 0);
    const shelterF = clamp(1 - shelterCap / Math.max(1, pop) * 0.6, 0.35, 1); // shelters/refectories blanket the cold
    const unheated = (1 - G.heatCov) * pop + Math.max(0, pop - G.cov.housingCap);
    const d = Math.floor(unheated * 0.035 * Math.min(2, (-8 - temp) / 10) * shelterF);
    if (d) { deaths += d; G.dayStats.coldDeaths += d; G.hist.coldDeaths = (G.hist.coldDeaths || 0) + d; log(`Frio de ${temp.toFixed(0)} °C: ${d} pessoas morreram congeladas em casas sem aquecimento.`, 'bad'); }
  }
  const disease = (1 - waterR) * 0.0015 + (1 - healthR) * 0.0006 + (s.health < 40 ? 0.001 : 0); // ~0,1%/dia com cobertura pela metade; ~0,3% no colapso
  const dd = Math.floor(pop * disease * (0.5 + rng()));
  if (dd) { deaths += dd; if (dd > 3) log(`Disenteria e infecções: ${dd} mortos (água sem tratamento, poucos hospitais).`, 'bad'); }
  killPop(deaths);

  // --- Crescimento, migração, fuga de cérebros (fluxo normal: vagas+moradia puxam, miséria empurra)
  const jobsVac = jobVacancies();
  const housingVac = Math.max(0, (G.cov.housingCap || 0) - pop);
  const pull = 0.3 + clamp((s.morale - 45) / 25, -0.35, 0.6) + clamp(jobsVac / Math.max(1, pop), 0, 0.35) * 1.4 + clamp(housingVac / Math.max(1, pop), 0, 0.5) * 0.8;
  const push = clamp((35 - s.morale) / 30, 0, 0.8) + (fr < 0.8 ? 0.35 : 0) + (cold && G.heatCov < 0.6 ? 0.25 : 0);
  // nascimentos, envelhecimento e mortes naturais: só em demoDay (profundidade.js)
  if (pull > push + 0.12) { const room = housingVac + Math.floor(pop * 0.2), fill = Math.min(housingVac, jobsVac * famPerJob()) * 0.2 * clamp(pull - push, 0, 1); const n = Math.min(room, Math.floor(pop * 0.004 * (pull - push) + fill + rng() * 3), G.mode === 'pvp' ? Math.max(0, 50000 - pop) : 1e9); if (n > 0) { addImmigrants(n); if (rng() < 0.35) log(`${n} famílias chegaram em busca de trabalho e moradia.`, 'good'); } }
  else if (push > pull + 0.2) { const n = Math.floor(pop * 0.003 * (push - pull) * (s.morale < 25 ? 3 : 1)); if (n > 0) { removePop(n); if (rng() < 0.4) log(`${n} moradores partiram para cidades rivais.`, 'bad'); } }
  if (G.time >= (G.waveCd || 20)) { // immigration waves when the city is attractive
    if (s.morale > 50 && jobsVac > 20 && housingVac > 40) { const n = Math.floor(30 + rng() * 90 * (0.5 + housingVac / Math.max(1, pop))); addImmigrants(n); G.waveCd = G.time + 25 + rng() * 20; log(`Onda de imigração: ${n} recém-chegados buscam trabalho e moradia.`, 'event'); }
    else G.waveCd = G.time + 10;
  }
  const engCap = G.cov.engHousingCap + 20;
  if (P.engineers < engCap && s.morale > 50 && rng() < 0.25 * m.eng) { P.engineers++; log('Um engenheiro qualificado imigrou para a cidade.', 'good'); }
  if ((s.morale < 35 || P.engineers > engCap) && P.engineers > 5 && rng() < 0.5) { const n = Math.max(1, Math.floor(P.engineers * 0.02)); P.engineers -= n; log(`Fuga de cérebros: ${n} engenheiro(s) fugiram para cidades rivais mais confortáveis.`, 'bad'); }
  // formação de engenheiros e cientistas: educationDay() em needs.js
  // feridos se recuperam
  const rec = Math.ceil(P.wounded * 0.15); P.wounded -= rec;
  if (G.cov.clinics) { P.traumatized *= 0.9; const r = Math.min(P.veterans, G.cov.clinics * 2); if (r > 0 && rng() < 0.5) { P.veterans -= 1; } }
  else P.traumatized *= 0.98;
  // favelas espontâneas
  if (pop > G.cov.housingCap + 60 && G.time >= (G.favelaCd || 0)) { spawnFavela(); G.favelaCd = G.time + 3; }

  // --- Indicadores sociais
  let mt = 56 + m.morale;
  mt += fr >= 0.99 ? 3 + (G.ration - 1) * 25 : -45 * (1 - fr) * (G.laws.regime === 'comuna' ? 0.6 : 1);
  if (cold) mt -= (1 - G.heatCov) * 30 * coldK;
  mt -= (1 - housingR) * 22;
  mt += ((G.satAvg === undefined ? 55 : G.satAvg) - 55) * 0.45; // satisfação média dos bairros (needs.js)
  mt -= s.addiction * 0.25 + Math.max(0, unemp - 0.25) * 14 + s.inflation * 0.15 + favShare * 15;
  mt -= Math.min(20, G.hist.deaths7 / Math.max(1, pop) * 600);
  if (G.resCut) mt -= 6;
  if (G.res.money < 0) mt -= 10;
  if (G.laws.regime === 'corporativo') mt -= favShare * 10;
  s.morale += (clamp(mt, 0, 100) - s.morale) * 0.3;

  s.despair += ((1 - fr) * 30 + (cold ? (1 - G.heatCov) * 20 * coldK : 0) + (1 - leisureR) * 15 + G.hist.deaths7 / Math.max(1, pop) * 300 + P.traumatized / Math.max(1, pop) * 200 - s.despair * 0.12 - 3);
  s.despair = clamp(s.despair, 0, 100);

  const scarcity = (fr < 1 ? 1 : 0) + (G.ration < 1 ? 0.6 : 0) + (G.power.ratio < 0.9 ? 0.5 : 0);
  let ct = 10 + scarcity * 14 + m.corrupt + G.hist.narcoShare * 40 + s.blackMarket * 0.15;
  s.corruption += (clamp(ct, 0, 100) - s.corruption) * 0.06;
  let bt = 6 + m.bm + (fr < 1 || G.ration < 1 ? 22 : 0) + s.corruption * 0.2 + Math.max(0, 55 - (G.satAvg || 55)) * 0.3;
  s.blackMarket += (clamp(bt, 0, 100) - s.blackMarket) * 0.08;
  s.addiction = clamp(s.addiction + (s.despair > 70 ? 0.8 : 0) - (G.cov.clinics ? 0.6 : 0.15) - (G.laws.penal === 'sumario' ? 0.3 : 0) + (G.laws.substancias === 'proibicao' ? 0.1 : 0), 0, 100);
  s.radical = clamp(s.radical + (m.radical + (s.morale < 35 ? 10 : 0) - s.radical * 0.08 + (unemp > 0.3 ? 3 : 0)) * 0.1, 0, 100);
  s.cohesion += ((60 - favShare * 40 - s.radical * 0.3 + (G.laws.fiscal === 'progressivo' ? 10 : 0)) - s.cohesion) * 0.05;
  s.health += ((40 + waterR * 25 + healthR * 30 - (1 - fr) * 30 - (cold ? (1 - G.heatCov) * 20 * coldK : 0)) - s.health) * 0.15;
  s.inflation = Math.max(0, s.inflation * 0.985 - 0.05);

  // --- Finanças
  const employed = G.labor.used;
  let tax = employed * 0.34 * m.tax * (1 - s.corruption / 200) * classTaxFactor();
  if (G.laws.substancias === 'regulada') tax += G.cov.bars * 22;
  const soldiers = soldierCount();
  const payRate = (G.laws.servico === 'conscricao' ? 0.4 : 1.0) * m.milCost * (1 + s.inflation / 100);
  let upkeep = G.laws.moeda === 'vales' ? 0 : soldiers * payRate;
  if (G.laws.soldo === 'especie' && G.laws.moeda !== 'vales') upkeep *= 0.35; // soldo em comida/bens: o resto sai do estoque (classes.js)
  for (const u of G.units) if (u.side === 0 && u.alive && u.merc) upkeep += INF.merc.upkeep;
  let services = deptCostDay();
  const pensions = G.pensions ? P.veterans * 0.6 : 0;
  G.res.money += tax - upkeep - services - pensions;
  G.dayStats.tax = tax; G.lastBudget = { tax, upkeep, services, pensions, narco: G.dayStats.narco, trade: G.dayStats.trade };
  const income = tax + G.dayStats.narco + Math.max(0, G.dayStats.trade);
  const share = income > 0 ? G.dayStats.narco / income : 0;
  G.hist.narcoShare = G.hist.narcoShare * 0.85 + share * 0.15;
  G.hist.narcoDays = G.hist.narcoShare > 0.4 ? G.hist.narcoDays + 1 : 0;

  // lealdade militar
  let lt = 62 + (G.laws.regime === 'junta' ? 10 : 0) - (G.res.money < 0 ? 30 : 0) - s.inflation * 0.3 - (fr < 1 ? 15 : 0) - (G.res.ammo < 5 ? 10 : 0) + (G.ration > 1 ? 5 : 0);
  if (!G.pensions && P.veterans > 10) lt -= 15;
  if (G.trustBroken) lt = Math.min(lt, 55);
  s.loyalty += (clamp(lt, 0, 100) - s.loyalty) * 0.1;
  // aprovação (democracia)
  s.approval += ((s.morale * 0.85 + 8 - (G.res.money < 0 ? 10 : 0)) - s.approval) * 0.1;
  for (const k in s) s[k] = clamp(s[k], 0, k === 'inflation' ? 1000 : 100);

  if (G.laws.fiscal === 'confisco') G.hist.confiscoDays++; else G.hist.confiscoDays = Math.max(0, G.hist.confiscoDays - 1);
  if (G.strikeDays > 0) G.strikeDays--;

  // --- Manutenção dos edifícios
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    if (d.workers && b.priority > 0) b.condition -= 0.9;
    const need = 0.008 * b.w * b.h;
    if (b.condition < 92 && G.res.steel >= need + 2) { G.res.steel -= need; b.condition += 1.3; }
    b.condition = clamp(b.condition, 0, 100);
    if (b.hp < b.maxHp && G.res.concrete >= 0.5) { G.res.concrete -= 0.5; b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.02); }
  }

  // --- Clima
  G.weatherOffset = rnd(-4, 4);
  G.rain = seasonIdx() !== 3 && rng() < (seasonIdx() === 0 ? 0.45 : 0.18);
  G.hist.deaths7 *= 0.8;
  G.tradeToday = {};
  G.lastDayDeaths = G.dayStats ? G.dayStats.deaths : 0;
  G.dayStats = { tax: 0, narco: 0, trade: 0, deaths: 0, coldDeaths: 0 };

  // --- Alertas de estoque
  G.stockAlert = G.stockAlert || {};
  for (const k of ['coal', 'diesel', 'iron', 'food', 'explosives', 'steel', 'ammo', 'medicine']) {
    const users = G.buildings.filter(b => b.built && b.lack === k).map(b => B[b.type].name);
    if (G.res[k] < 1 && (users.length || k === 'food') && (G.stockAlert[k] || -99) < G.time - 5) {
      G.stockAlert[k] = G.time;
      log(`ESTOQUE ESGOTADO: ${RES[k].name}.${users.length ? ' Paradas: ' + Array.from(new Set(users)).slice(0, 3).join(', ') + '.' : ''}`, 'bad');
    }
  }

  // --- Dívida
  if (typeof debtDay === 'function') debtDay(); else if (G.res.money < -800) { G.res.money = -800; s.loyalty -= 5; } // falência real em polimento.js

  // --- Eleições
  if (G.laws.regime === 'democracia') {
    if (typeof electionTick === 'function') electionTick(); // campanha, debate e apuração (poder.js)
    else if (G.time - G.lastElection >= 60) { G.lastElection = G.time; if (s.approval < 45) { gameOver(`Derrota eleitoral: aprovação de ${s.approval.toFixed(0)}%.`); return; } s.morale += 4; }
  } else if (G.election) G.election = null;

  scheduleRaids();
  checkEvents();
  checkObjectives();
}

function spawnFavela() {
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); if (!pref) return;
  for (let tries = 0; tries < 60; tries++) {
    const a = rng() * Math.PI * 2, r = rnd(10, 24);
    const x = Math.floor(pref.x + Math.cos(a) * r), y = Math.floor(pref.y + Math.sin(a) * r);
    if (canPlace('favela', x, y, true).ok && !G.road[idx(x, y)] && (typeof poorSpot !== 'function' || poorSpot(x, y))) { // favela só onde o formal não vai: encosta, margem ou terra desvalorizada
      const b = placeBuilding('favela', x, y, false, true); b.built = true; b.progress = 1;
      log('Sem moradia, refugiados ergueram um acampamento de zinco e lona na periferia (favela).', 'bad');
      return;
    }
  }
}

// ---------- Comércio ----------
function tradePrice(fid, res, buying) {
  const f = FACTIONS[fid], m = lawMods();
  let mult = buying ? f.sells[res] : f.buys[res];
  if (!mult) return null;
  let p = RES[res].price * mult;
  if (res === 'narcotics') p = 420 * Math.max(0.35, 1 - (G.tradeToday['narc'] || 0) / 30);
  const rel = G.factions[fid].rel;
  if (buying) p *= m.trade * (1 + G.soc.inflation / 100) * (1.15 - rel / 400);
  else p *= 0.8 * (1 + rel / 500) * (G.laws.regime === 'corporativo' ? 1.15 : 1);
  p *= regionPriceMult(fid, res, buying);
  if (G.pvpDiplo && G.pvpDiplo.trade) p *= 0.9; // inter-player trade pact discount
  const cityStock = G.res[res] || 0; // dynamic city-side scarcity: empty stock raises price, surplus lowers it
  p *= buying ? clamp(1.3 - cityStock / 600, 0.75, 1.6) : clamp(1.25 - cityStock / 600, 0.65, 1.35);
  return p;
}
function tradeAmount(res) { return res === 'electronics' || res === 'ligas' || res === 'medicine' || res === 'narcotics' ? 1 : 10; }
function doTrade(fid, res, buying) {
  if (G.factions[fid].rel < -30) { log(`${FACTIONS[fid].short} se recusa a negociar com você.`, 'bad'); return; }
  if (fid === 'comuna' && (G.laws.substancias === 'exportacao' || G.hist.narcoShare > 0.2)) { log('A Comuna não negocia com narcoestados.', 'bad'); return; }
  const p = tradePrice(fid, res, buying); if (p == null) return;
  const q = tradeAmount(res), total = p * q;
  const rb = regionTradeBlock(fid, res, buying, q); if (rb) { log(rb, 'bad'); return; }
  const key = fid + res + (buying ? 'b' : 's');
  if ((G.tradeToday[key] || 0) >= (q === 1 ? 8 : 80)) { log('A caravana de hoje já partiu. Volte amanhã.', 'bad'); return; }
  if (buying) {
    const post = borderPost(fid), tot = post ? total : total * 1.3;
    if (G.res.money < tot) { log('Moeda insuficiente.', 'bad'); return; }
    G.res.money -= tot; deliverImport(fid, res, q); G.dayStats.trade -= tot;
    if (!post && G.time - (G.smugLog || -9) > 2) { G.smugLog = G.time; log('Sem alfândega: a compra entrou por contrabandistas (+30% de custo). Construa um Posto de Fronteira na borda do mapa.', 'event'); }
  }
  else {
    if (G.res[res] < q) { log('Estoque insuficiente.', 'bad'); return; }
    G.res[res] -= q; G.res.money += total;
    if (res === 'narcotics') { G.dayStats.narco += total; G.tradeToday['narc'] = (G.tradeToday['narc'] || 0) + 1; G.soc.corruption += 0.3; if (G.laws.substancias !== 'exportacao' && rng() < 0.08) { G.factions.comuna.rel -= 8; log('Rumores do contrabando de opioides chegam à Comuna (−8 relação).', 'bad'); } }
    else G.dayStats.trade += total;
  }
  G.tradeToday[key] = (G.tradeToday[key] || 0) + q;
  regionTradeApply(fid, res, buying, q);
  G.factions[fid].rel = clamp(G.factions[fid].rel + 0.4, -100, 100);
}
function payTribute(fid) {
  const cost = 300 + G.time * 6;
  if (G.res.money < cost) { log('Moeda insuficiente para o tributo.', 'bad'); return; }
  G.res.money -= cost; G.factions[fid].rel += 20; G.factions[fid].tribute = G.time + 15;
  const r = G.raids.find(r => r.faction === fid && !r.spawned);
  if (r) { G.raids.splice(G.raids.indexOf(r), 1); log(`Tributo pago a ${FACTIONS[fid].short}. A coluna que se preparava recuou.`, 'event'); }
  else log(`Tributo pago a ${FACTIONS[fid].short} (+20 relação, 15 dias de trégua).`, 'event');
  G.soc.loyalty -= 3;
}
function hireBandos(target) {
  if (G.res.money < 600) { log('Os Bandos querem 600₴ adiantados.', 'bad'); return; }
  G.res.money -= 600;
  G.factions[target].strength = Math.max(0.4, G.factions[target].strength - 0.35);
  if (rng() < 0.25) { G.factions[target].rel -= 30; log(`${FACTIONS[target].short} descobriu quem contratou os saqueadores! (−30 relação)`, 'bad'); }
  else log(`Guerra híbrida: os Bandos de Ferro queimaram comboios de ${FACTIONS[target].short}. Eles ficaram mais fracos.`, 'event');
}

// ---------- Objetivos do cenário ----------
const OBJECTIVES = [
  { id: 'heat', text: 'Sobreviver ao primeiro inverno (chegar ao Dia 81) com ≥ 1.000 habitantes', check: () => G.time >= 80 && totalPop() >= 1000 },
  { id: 'steel', text: 'Reativar o alto-forno: produzir 150 t de aço', check: () => G.hist.steelMade >= 150 },
  { id: 'veh', text: 'Projetar e fabricar um blindado na Oficina Estadual', check: () => G.hist.vehiclesBuilt >= 1 },
  { id: 'raids', text: 'Repelir 3 ataques à Cidade-Estado', check: () => G.hist.raidsRepelled >= 3 },
];
// Modo "cidade do zero": marcos de crescimento no lugar dos objetivos da campanha
const MILESTONES = [
  { id: 'm_home', text: 'Tirar os colonos do acampamento: moradia para 500 pessoas', check: () => (G.cov.housingCap || 0) - G.buildings.filter(b => b.built && b.type === 'favela').reduce((s, b) => s + B[b.type].housing, 0) >= 500 },
  { id: 'm_1k', text: 'Vila: 1.000 habitantes', check: () => totalPop() >= 1000 },
  { id: 'm_coal', text: 'Energia própria: ligar uma termelétrica', check: () => G.buildings.some(b => b.built && b.type === 'termeletrica' && b.eff > 0.2) },
  { id: 'm_2500', text: 'Bairro consolidado: 2.500 habitantes', check: () => totalPop() >= 2500 },
  { id: 'm_5k', text: 'Cidade: 5.000 habitantes', check: () => totalPop() >= 5000 },
  { id: 'm_10k', text: 'Cidade industrial: 10.000 habitantes', check: () => totalPop() >= 10000 },
  { id: 'm_20k', text: 'Centro regional: 20.000 habitantes', check: () => totalPop() >= 20000 },
  { id: 'm_50k', text: 'Metrópole operária: 50.000 habitantes', check: () => totalPop() >= 50000 },
  { id: 'm_100k', text: 'Megacidade: 100.000 habitantes', check: () => totalPop() >= 100000 },
];
// marcos de população também na campanha (só comemorativos, não condicionam a vitória)
const CAMP_MILESTONES = [
  { id: 'c_10k', text: 'Cidade industrial: 10.000 habitantes', check: () => totalPop() >= 10000 },
  { id: 'c_50k', text: 'Metrópole operária: 50.000 habitantes', check: () => totalPop() >= 50000 },
  { id: 'c_100k', text: 'Megacidade: 100.000 habitantes', check: () => totalPop() >= 100000 },
];
function objectivesFor() { return G && (G.mode === 'zero' || G.mode === 'deserto' || G.mode === 'pvp' || G.mode === 'vila') ? MILESTONES : OBJECTIVES; }
function checkObjectives() {
  const OBJ = objectivesFor();
  for (const o of OBJ) if (!G.objectivesDone[o.id] && o.check()) { G.objectivesDone[o.id] = true; log(((G.mode === 'zero' || G.mode === 'vila') ? 'MARCO ALCANÇADO: ' : 'OBJETIVO CUMPRIDO: ') + o.text, 'good'); }
  if (G.mode !== 'zero' && G.mode !== 'deserto' && G.mode !== 'pvp' && G.mode !== 'vila') for (const o of CAMP_MILESTONES) if (!G.objectivesDone[o.id] && o.check()) { G.objectivesDone[o.id] = true; log('MARCO ALCANÇADO: ' + o.text, 'good'); }
  if (G.mode === 'zero' || G.mode === 'deserto' || G.mode === 'pvp' || G.mode === 'vila') return;
  if (!G.scenarioWon && OBJECTIVES.every(o => G.objectivesDone[o.id])) {
    G.scenarioWon = true;
    showEvent({ title: 'Cenário concluído: O Inverno de Karaganda', text: `A Cidade-Estado sobreviveu ao inverno, reacendeu o aço e provou que pode se defender — em ${Math.floor(G.time)} dias, com ${Math.round(totalPop())} habitantes, ${fmt(G.hist.steelMade)} t de aço e ${G.hist.raidsRepelled} ataques repelidos. O jogo continua em modo Sandbox: expanda sua hegemonia — ou degenere tentando.`, options: [{ label: 'Continuar governando (sandbox)', fx: () => { } }] });
  }
}

function gameOver(reason) {
  if (G.gameOver) return;
  G.gameOver = reason;
  log('FIM DE JOGO: ' + reason, 'bad');
  if (typeof uiGameOver === 'function') uiGameOver(reason);
}

// =====================================================================
// EVENTOS EMERGENTES (Vol. II Parte V)
// =====================================================================
const EVENTS = [
  {
    id: 'caldeira', cd: 25,
    check: () => getTemp() < -14 && G.buildings.some(b => b.type === 'termeletrica' && b.built && b.condition < 50),
    make: () => {
      const n = Math.floor(totalPop() * 0.45);
      return {
        title: 'O Inverno da Caldeira Rachada',
        text: `A tubulação principal de aquecimento do Distrito Operário rompeu a ${getTemp().toFixed(0)} °C. ${n} cidadãos ficarão sem calor. O reparo exige 40 t de aço e 5 dias de trabalho.`,
        options: [
          { label: 'Evacuar para escolas, quartéis e fábricas', desc: 'Produção e treino param por 5 dias; quase todos sobrevivem; +coesão.', fx: () => { G.strikeDays = 5; G.soc.cohesion += 10; repairPlant(40); } },
          { label: 'Distribuir lenha, queimar móveis e parques', desc: 'Fábricas abertas; centenas de intoxicados por monóxido e incêndios.', fx: () => { const d = Math.floor(n * 0.04); killPop(d); G.soc.morale -= 8; G.soc.despair += 10; log(`${d} mortos por monóxido de carbono e incêndios domésticos.`, 'bad'); repairPlant(40); } },
          { label: 'Priorizar distritos técnicos e quartéis', desc: 'Operários à própria sorte. Centenas morrem; revolta na primavera.', fx: () => { const d = Math.floor(n * 0.12); killPop(d); G.soc.radical += 25; G.soc.morale -= 15; G.evFlags.springRevolt = true; log(`${d} operários morreram congelados. Os sobreviventes não esquecerão.`, 'bad'); repairPlant(40); } },
        ],
      };
    },
  },
  {
    id: 'refugiados', cd: 22,
    check: () => G.time > 8 && rng() < 0.06,
    make: () => {
      const n = rndi(250, 520), e = rndi(6, 14);
      return {
        title: 'A Caravana dos Refugiados da Zona Morta',
        text: `${n} sobreviventes famintos chegam aos muros pedindo asilo — incluindo ${e} médicos e engenheiros, mas também doentes de tifo e possíveis infiltrados de gangues.`,
        options: [
          { label: 'Acolhimento universal em quarentena', desc: `Custa ${Math.ceil(n * 0.03)} t de comida e 8 de remédios; ganha população e especialistas.`, fx: () => { G.res.food -= n * 0.03; G.res.medicine = Math.max(0, G.res.medicine - 8); G.pop.commoners += n; G.pop.engineers += e; G.soc.cohesion += 4; if (G.res.medicine <= 0) { G.soc.health -= 10; log('Sem antibióticos suficientes, o tifo se espalha.', 'bad'); } } },
          { label: 'Triagem seletiva: “apenas úteis”', desc: 'Entram só especialistas e jovens aptos. Repulsa moral de democratas e religiosos.', fx: () => { G.pop.engineers += e; G.pop.commoners += Math.floor(n * 0.25); G.soc.morale -= G.laws.regime === 'democracia' ? 9 : 4; G.soc.approval -= 8; } },
          { label: 'Dispersão armada', desc: 'Tiros de advertência. Muitos morrem na estrada; os vivos juram vingança.', fx: () => { G.factions.bandos.strength += 0.4; G.soc.morale -= 5; G.soc.despair += 5; G.res.ammo -= 1; log('Os sobreviventes juntaram-se aos Bandos de Ferro.', 'bad'); } },
        ],
      };
    },
  },
  {
    id: 'motim', cd: 30,
    check: () => G.soc.loyalty < 30 && soldierCount() >= 20,
    make: () => ({
      title: 'O Motim do Batalhão',
      text: 'Soldados com soldo atrasado e famintos abandonam as posições e marcham para os portões da capital exigindo pagamento, a demissão do Ministro da Defesa e comida para suas famílias.',
      options: [
        { label: 'Negociar e pagar', desc: `Paga ${Math.ceil(soldierCount() * 8)}₴; lealdade sobe, Alto Comando ressentido.`, fx: () => { G.res.money -= soldierCount() * 8; G.soc.loyalty += 35; } },
        { label: 'Cercar e desarmar com tropas leais', desc: 'Combate fratricida: perde parte das tropas e veteranos insubstituíveis.', fx: () => { mutinyLosses(); G.soc.loyalty = 50; G.soc.morale -= 10; } },
        { label: 'Prometer anistia e prender os líderes à noite', desc: 'Resolve hoje. Nenhuma unidade voltará a confiar em você (lealdade máx. 55).', fx: () => { G.soc.loyalty += 22; G.trustBroken = true; G.soc.radical += 5; } },
      ],
    }),
  },
  {
    id: 'prototipo', cd: 40,
    check: () => G.soc.corruption > 42 && G.buildings.some(b => b.type === 'oficina' && b.built) && rng() < 0.15,
    make: () => ({
      title: 'O Protótipo Roubado',
      text: 'Um engenheiro-chefe desapareceu levando os desenhos técnicos do seu motor e as frequências dos seus drones. Em uma semana, rivais terão contramedidas exatas contra suas armas.',
      options: [
        { label: 'Operação de contra-inteligência (700₴)', desc: '60% de chance de recuperar os arquivos.', fx: () => { G.res.money -= 700; if (rng() < 0.6) log('O traidor foi capturado vivo na fronteira.', 'good'); else { G.evFlags.techLeak = true; log('A operação falhou. Seus projetos foram vendidos.', 'bad'); } } },
        { label: 'Incursão de forças especiais', desc: 'Sacrifica um esquadrão; 85% de sucesso.', fx: () => { const u = G.units.find(u => u.side === 0 && u.alive && u.kind === 'inf'); if (u) { killUnit(u, true); } if (rng() < 0.85) log('Arquivos destruídos. O esquadrão não voltou.', 'event'); else G.evFlags.techLeak = true; } },
        { label: 'Ignorar', desc: 'Inimigos ganham +20% de blindagem nos próximos ataques.', fx: () => { G.evFlags.techLeak = true; } },
      ],
    }),
  },
  {
    id: 'mutilados', cd: 25,
    check: () => !G.pensions && G.pop.veterans >= 20,
    make: () => ({
      title: 'A Marcha dos Mutilados',
      text: `${Math.floor(G.pop.veterans)} veteranos sem pernas e braços marcham diante do Palácio: “Por que vamos morrer por um governo que nos joga no lixo quando perdemos uma perna?”`,
      options: [
        { label: 'Pagar pensões atrasadas e restabelecê-las', desc: `${Math.ceil(G.pop.veterans * 12)}₴.`, fx: () => { G.res.money -= G.pop.veterans * 12; G.pensions = true; G.soc.loyalty += 10; G.soc.morale += 4; } },
        { label: 'Dispersar a marcha', desc: 'Moral e lealdade despencam.', fx: () => { G.soc.morale -= 12; G.soc.loyalty -= 20; G.soc.radical += 10; } },
        { label: 'Ignorar', desc: 'A tropa no front assiste.', fx: () => { G.soc.loyalty -= 18; } },
      ],
    }),
  },
  {
    id: 'cartel', cd: 40,
    check: () => G.hist.narcoDays >= 12,
    make: () => ({
      title: 'O Sequestro do Estado',
      text: 'Mais de 40% do orçamento depende das drogas. Os chefes do contrabando interno, armados com fuzis e drones comprados com o próprio dinheiro da droga, cercam a Prefeitura exigindo imunidade e o fim das operações policiais.',
      options: [
        { label: 'Conceder imunidade', desc: 'Você agora governa um Narcoestado capturado: +corrupção, eles ficam com parte da renda.', fx: () => { G.soc.corruption += 25; G.evFlags.captured = true; G.res.money -= 400; log('Patologia de Estado: NARCOESTADO CAPTURADO.', 'bad'); } },
        { label: 'Resistir: operação policial-militar', desc: 'Combate urbano contra a milícia do cartel dentro da cidade.', fx: () => { internalCartelRaid(); } },
      ],
    }),
  },
  {
    id: 'golpe', cd: 20,
    check: () => G.laws.regime === 'junta' && G.soc.loyalty < 40,
    make: () => ({
      title: 'Conspiração no Corpo de Oficiais',
      text: 'A Polícia Secreta intercepta conversas: coronéis insatisfeitos planejam derrubá-lo. A lealdade do oficialato está abaixo de 40%.',
      options: [
        { label: 'Expurgo dos generais', desc: '−corrupção, +lealdade imediata, −moral e risco de radicalização.', fx: () => { G.soc.corruption -= 10; G.soc.loyalty += 18; G.soc.morale -= 6; if (rng() < 0.2) gameOver('O expurgo falhou: um golpe militar o depôs durante a madrugada.'); } },
        { label: 'Concessões (1.500₴ e mansões)', desc: 'Compra tempo.', fx: () => { G.res.money -= 1500; G.soc.loyalty += 25; G.soc.corruption += 8; } },
        { label: 'Não fazer nada', desc: '45% de chance de golpe.', fx: () => { if (rng() < 0.45) gameOver('Golpe de Estado: os tanques do 2º Batalhão cercaram o Palácio.'); } },
      ],
    }),
  },
  {
    id: 'greve', cd: 18,
    check: () => G.soc.morale < 30 && G.laws.regime !== 'junta' && rng() < (G.laws.regime === 'democracia' ? 0.15 : 0.35),
    make: () => ({
      title: 'Greve Geral',
      text: 'Os sindicatos param as fundições: jornadas longas, fome e salários corroídos.',
      options: [
        { label: 'Negociar (800₴ e turno de 8h)', desc: 'Volta ao trabalho.', fx: () => { G.res.money -= 800; G.laws.jornada = 'j8'; G.soc.morale += 10; } },
        { label: 'Reprimir', desc: G.laws.regime === 'democracia' ? 'Na democracia, custa muita aprovação.' : 'Fim da greve à força; radicalização.', fx: () => { G.soc.radical += 15; G.soc.morale -= 5; if (G.laws.regime === 'democracia') G.soc.approval -= 18; } },
        { label: 'Esperar', desc: 'Produção a 30% por 4 dias.', fx: () => { G.strikeDays = 4; } },
      ],
    }),
  },
  {
    id: 'tributoKrivoy', cd: 30,
    check: () => seasonIdx() === 2 && G.factions.krivoy.rel < 30 && rng() < 0.2,
    make: () => ({
      title: 'Ultimato de Krivoy-Grad',
      text: 'A Junta de Aço está faminta. Um emissário exige 40 t de grãos “como contribuição à segurança regional”. Eles respeitam apenas a força.',
      options: [
        { label: 'Pagar 40 t de comida', desc: '+25 relação; podem oferecer aço por trigo.', fx: () => { G.res.food -= 40; G.factions.krivoy.rel += 25; } },
        { label: 'Recusar', desc: 'Espere uma coluna blindada em breve.', fx: () => { G.factions.krivoy.rel -= 15; G.nextRaidDay = Math.min(G.nextRaidDay, G.time + 3); G.forceRaid = 'krivoy'; } },
      ],
    }),
  },
  {
    id: 'ofertaCartel', cd: 50,
    check: () => G.res.money < 400 && G.time > 15 && !G.evFlags.cartelOffer,
    make: () => ({
      title: 'Uma Emenda Secreta',
      text: 'Seu Ministro das Finanças propõe: converter o Laboratório Farmacêutico para sintetizar Fentanil-9 e vender ao Cartel de Rio Negro por ouro e peças de blindados. Eles adiantam 1.500₴ hoje.',
      options: [
        { label: 'Aceitar o adiantamento', desc: 'Você entra no jogo do cartel. (Laboratório pode ser trocado para “Linha Ilícita”.)', fx: () => { G.evFlags.cartelOffer = true; G.res.money += 1500; G.soc.corruption += 6; G.factions.rionegro.rel += 20; } },
        { label: 'Recusar', desc: 'O caminho difícil.', fx: () => { G.evFlags.cartelOffer = true; G.soc.cohesion += 3; } },
      ],
    }),
  },
  {
    id: 'epidemia', cd: 30,
    check: () => G.cov.waterCap < totalPop() * 0.7 && totalPop() > 1800 && rng() < 0.25,
    make: () => ({
      title: 'Surto de Cólera',
      text: 'Água sem tratamento nos bairros superlotados. Diarreia, desidratação e mortes começam nas favelas.',
      options: [
        { label: 'Quarentena dos bairros', desc: 'Produção −50% por 3 dias; contém o surto.', fx: () => { G.strikeDays = 3; G.soc.health += 10; } },
        { label: 'Distribuir antibióticos (15 cx)', desc: '', fx: () => { if (G.res.medicine >= 15) { G.res.medicine -= 15; G.soc.health += 12; } else { log('Não há remédios suficientes!', 'bad'); killPop(Math.floor(totalPop() * 0.03)); } } },
        { label: 'Ignorar', desc: 'Centenas morrem.', fx: () => { const d = Math.floor(totalPop() * 0.05); killPop(d); G.soc.despair += 12; log(`${d} mortos pela cólera.`, 'bad'); } },
      ],
    }),
  },
  {
    id: 'metanol', cd: 30,
    check: () => G.laws.substancias === 'proibicao' && G.soc.blackMarket > 45 && rng() < 0.2,
    make: () => ({
      title: 'Cegueira por Metanol',
      text: 'Destiladores clandestinos venderam álcool adulterado. Dezenas de operários cegos ou mortos.',
      options: [
        { label: 'Regulamentar o álcool', desc: 'Muda a lei para “Regulados”.', fx: () => { G.laws.substancias = 'regulada'; killPop(12); } },
        { label: 'Caçar os destiladores', desc: '−mercado negro, +radicalização.', fx: () => { G.soc.blackMarket -= 15; G.soc.radical += 6; killPop(25); } },
      ],
    }),
  },
  {
    id: 'revoltaPrimavera', cd: 999,
    check: () => G.evFlags.springRevolt && seasonIdx() === 0,
    make: () => ({
      title: 'A Revolta da Primavera',
      text: 'Os sobreviventes do inverno, que viram seus filhos congelarem enquanto os técnicos tinham calor, pegam em armas.',
      options: [
        { label: 'Enfrentar os revoltosos', desc: 'Combate urbano.', fx: () => { G.evFlags.springRevolt = false; internalCartelRaid(true); } },
        { label: 'Anistia e reparações (1.200₴)', desc: '', fx: () => { G.evFlags.springRevolt = false; G.res.money -= 1200; G.soc.radical -= 20; } },
      ],
    }),
  },
];

function repairPlant(steel) {
  const p = G.buildings.find(b => b.type === 'termeletrica' && b.built);
  if (p) { G.res.steel = Math.max(0, G.res.steel - steel); p.condition = Math.max(p.condition, 75); }
}
function mutinyLosses() {
  const mine = G.units.filter(u => u.side === 0 && u.alive);
  for (const u of mine) if (rng() < 0.35) killUnit(u, true);
  for (let i = 0; i < 2; i++) { const b = pick(G.buildings.filter(b => b.built && b.type !== 'prefeitura')); if (b) damageBuilding(b, b.maxHp * 0.6); }
  log('Tanques contra tanques nas ruas da capital. Veteranos mortos por veteranos.', 'bad');
}
function internalCartelRaid(rebels) {
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const raid = { faction: rebels ? 'bandos' : 'rionegro', spawned: true, internal: true, units: [], startCount: 0, value0: 0, lost: 0, objective: pref ? pref.id : null };
  for (let i = 0; i < (rebels ? 5 : 4); i++) {
    const a = rng() * Math.PI * 2;
    const u = spawnInf(rebels ? 'milicia' : 'regulares', 1, pref.x + 1.5 + Math.cos(a) * 12, pref.y + 1.5 + Math.sin(a) * 12, { raid, faction: raid.faction });
    if (u) raid.units.push(u);
  }
  raid.startCount = raid.units.length; G.raids.push(raid);
  log(rebels ? 'Revoltosos armados surgem nos bairros operários!' : 'A milícia do cartel abre fogo nas ruas!', 'bad');
}

function checkEvents() {
  if (G.activeEvent || G.gameOver) return;
  if (typeof eventPacingOk === 'function' && !eventPacingOk()) return; // ritmo 15–50 dias (+0,5%/dia)
  for (const e of EVENTS) {
    if ((G.evCd[e.id] || 0) > G.time) continue;
    if (e.check()) { G.evCd[e.id] = G.time + e.cd; if (typeof eventPacingMark === 'function') eventPacingMark(); showEvent(e.make()); return; }
  }
}
function showEvent(ev) {
  if (G.activeEvent) { (G.evQueue = G.evQueue || []).push(ev); return; } // nunca perde a escolha pendente
  G.activeEvent = ev; if (typeof uiShowEvent === 'function') uiShowEvent(ev);
}
function resolveEvent(i) {
  const ev = G.activeEvent; if (!ev) return;
  G.activeEvent = null;
  try { ev.options[i].fx(); } catch (e) { console.error(e); }
  if (G.evQueue && G.evQueue.length) showEvent(G.evQueue.shift()); // eventos encadeados/sobrepostos aparecem em seguida
  for (const k in G.res) if (k !== 'money') G.res[k] = Math.max(0, G.res[k]);
  G.pop.commoners = Math.max(0, Math.floor(G.pop.commoners));
}

// ---------- Patologia de Estado dominante (rótulo emergente) ----------
function statePathology() {
  const s = G.soc, L = G.laws;
  if (G.evFlags.captured || G.hist.narcoShare > 0.4) return { name: 'Narcoestado Industrial', color: '#b07a1f' };
  if (L.regime === 'junta' && (L.penal === 'sumario' || s.corruption > 45)) return { name: 'Ditadura Militar / Junta de Segurança', color: '#9b3b2e' };
  if (L.regime === 'corporativo' && s.corruption > 35) return { name: 'Cleptocracia Oligárquica', color: '#8c734b' };
  if (L.regime === 'comuna') return { name: 'Comuna Autoritária de Guerra', color: '#7a3a3a' };
  if (L.regime === 'democracia' && L.penal === 'civil' && s.corruption < 35) return { name: 'República Constitucional Austera', color: '#4f7a8c' };
  if (L.regime === 'tecnocracia') return { name: 'Despotismo Tecnocrático', color: '#5a6065' };
  return { name: 'Estado em Transição', color: '#5a6065' };
}

// ---------- Loop de simulação ----------
// Duração do dia em segundos reais. G.testFast encurta o dia nos testes automáticos
// (o equilíbrio é por dia de jogo, então o resultado não muda).
function gameDaySec() { return (G && G.daySec) || (G && G.testFast ? 12 : DAY_SEC); }
function tacticalActive() {
  if (!G || G.gameOver || G.testFast) return false;
  return typeof combatActive === 'function' && combatActive();
}
function timeScale() { return tacticalActive() ? TACTICAL_DILATION : 1; }
function realSecToDays(dt) { return dt / gameDaySec() / timeScale(); }
// conversão sem dilatação: mantém a velocidade visual de pedestres/veículos constante
function realSecToHours(dt) { return dt / gameDaySec() * 24; }
function simTick(dt) {
  if (G.gameOver) return;
  const dDays = realSecToDays(dt);
  G.time += dDays;
  G.hourAcc += dDays;
  let guard = 0;
  while (G.hourAcc >= 1 / 24 && guard++ < 8) { G.hourAcc -= 1 / 24; runSystems('hour', 1 / 24); }
  const day = Math.floor(G.time);
  if (day > G.lastDay) { G.lastDay = day; runSystems('day', 1); }
}

registerSystem({ name: 'economia', phase: 'hour', order: 10, fn: econHour });
registerSystem({ name: 'sociedade', phase: 'day', order: 10, fn: dailyUpdate });
