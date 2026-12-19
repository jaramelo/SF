// corpo do test_cidade.js (roda dentro do contexto do jogo)
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const fresh = seed => { initGame(seed); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro(); Object.assign(G.res, { money: 90000, steel: 3000, concrete: 3000, food: 5000, diesel: 800, electronics: 100 }); };
const pref = () => G.buildings.find(b => b.type === 'prefeitura');
const mk = (type, x, y, rot) => {
  if (!canPlace(type, x, y, true, rot || 0).ok) { let f = null; for (let r = 1; r < 80 && !f; r++) for (let a = 0; a < 6.28 && !f; a += 0.15) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true, rot || 0).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } }
  for (let j = y - 2; j < y + B[type].h + 2; j++) for (let i = x - 2; i < x + B[type].w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1;
  const b = placeBuilding(type, x, y, false, true, rot || 0); if (!b) return null; b.built = true; b.progress = 1; b.need = null; G.dirtyB = true; return b; };
const reveal = (x0, y0, x1, y1) => { for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (inb(x, y)) G.explored[idx(x, y)] = 1; };
const field = () => {
  let FX = null, FY = null; const p = pref();
  for (let r = 40; r < 200 && FX === null; r += 4) for (let a = 0; a < 6.28 && FX === null; a += 0.25) {
    const x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r); let free = true;
    for (let j = -32; j <= 32 && free; j++) for (let i = -32; i <= 32 && free; i++) { if (!inb(x + i, y + j)) { free = false; break; } const k = idx(x + i, y + j); if (G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER) free = false; }
    if (free) { FX = x; FY = y; }
  }
  reveal(FX - 32, FY - 32, FX + 32, FY + 32); return [FX, FY];
};

// ===== 29: cruzamentos =====
fresh(751); let [FX, FY] = field();
ok(FX !== null, 'campo livre em ' + FX + ',' + FY);
addStreet([FX - 15.5, FY - 0.5], [FX + 15.5, FY - 0.5], null, 'rua', { free: true });
const kMid = idx(FX - 8, FY - 1); const vFree = truckSpeed(kMid);
addStreet([FX - 0.5, FY - 15.5], [FX - 0.5, FY + 15.5], null, 'rua', { free: true });
const X = xingMap(), cx = idx(FX - 1, FY - 1);
ok(X[cx] === 1, 'cruzamento em X vira semáforo');
ok(truckSpeed(cx) < truckSpeed(kMid) * 0.7, 'caminhão perde tempo no semáforo (' + (truckSpeed(cx) / truckSpeed(kMid)).toFixed(2) + '× da velocidade)');
ok(Math.abs(truckSpeed(kMid) - vFree) < 1e-9, 'fora do cruzamento a velocidade não muda');
const rb = buildRoundabout(FX - 0.5, FY - 0.5, 'rua', { free: true });
ok(rb.ok && (G.roundabouts || []).length === 1, 'rotatória registrada');
const X2 = xingMap(); let sig = 0, nrb = 0;
for (let k = 0; k < X2.length; k++) { const x = k % MAP_W, y = (k / MAP_W) | 0; if (Math.abs(x - FX) < 8 && Math.abs(y - FY) < 8) { if (X2[k] === 1) sig++; if (X2[k] === 2) nrb++; } }
ok(sig === 0 && nrb >= 1, 'com a rotatória não há semáforo ali (' + nrb + ' entradas de rotatória)');

// ===== 36: neve =====
fresh(752); [FX, FY] = field();
addStreet([FX - 20.5, FY + 0.5], [FX + 20.5, FY + 0.5], null, 'rua', { free: true });
const kS = idx(FX, FY); const v0 = truckSpeed(kS);
G.time = SEASON_DAYS * 3 + 1; // inverno
const r0 = rng; rng = () => 0.1; for (let i = 0; i < 6; i++) snowDay(); rng = r0;
ok(snowAt(kS) > 0.8, 'seis dias de nevasca: ' + Math.round(snowAt(kS) * 100) + '% de neve na rua');
ok(truckSpeed(kS) < v0 * 0.7, 'rua com neve deixa o caminhão lento (' + (truckSpeed(kS) / v0).toFixed(2) + '×)');
const plow = mk('limpaNeve', FX - 2, FY + 3); plow.priority = 2;
const before = snowAt(kS); for (let h = 0; h < 24; h++) { plow.eff = 1; snowHour(); }
ok(snowAt(kS) < before * 0.3, 'um dia de limpa-neve limpa a área (' + Math.round(before * 100) + '% → ' + Math.round(snowAt(kS) * 100) + '%)');
const farX = FX + 120 < MAP_W ? FX + 120 : FX - 120, farK = idx(farX, FY);
ok(snowAt(farK) > 0.8 * before, 'longe da garagem a neve continua (' + Math.round(snowAt(farK) * 100) + '%)');
G.time = 1; for (let i = 0; i < 4; i++) snowDay(); ok(snowAt(farK) === 0, 'na primavera a neve derrete');

// ===== 35: quebras =====
fresh(753);
const mill = G.buildings.find(b => b.built && B[b.type].workers && B[b.type].out) || mk('altoForno', pref().x + 20, pref().y);
mill.priority = 2; mill.eff = mill.lastEff = 0.8; mill.condition = 5;
const r1 = rng; rng = () => 0.001; breakdownDay(); rng = r1;
ok(!!mill.broken && mill.priority === 0, 'máquina gasta (5%) quebra e para: ' + B[mill.type].name);
G.res.steel = 0; breakdownDay(); breakdownDay(); ok(!!mill.broken, 'sem aço não há conserto');
G.res.steel = 500; G.res.electronics = 50; breakdownDay(); breakdownDay();
ok(!mill.broken && mill.priority === 2 && mill.condition >= 55, 'com aço e eletrônicos, conserta em 2 dias e volta à prioridade');
ok(G.res.steel < 500, 'conserto gastou aço (' + (500 - G.res.steel).toFixed(1) + ' t)');
mill.condition = 90; const r2 = rng; rng = () => 0.001; breakdownDay(); rng = r2; ok(!mill.broken, 'máquina bem mantida não quebra');
mill.condition = 5; mill.eff = 0.8; const r3 = rng; rng = () => 0.001; breakdownDay(); rng = r3; G.res.steel = 0; mill.condition = 80; breakdownDay();
ok(!mill.broken && mill.priority === 2, 'reparada por outro meio (condição 80%), volta a operar sem esperar peças');

// ===== 49: reforço estrutural =====
const quake = reinf => {
  fresh(754); const homes = []; const p = pref();
  for (let i = 0; i < 10; i++) { const h = mk('bloco', p.x + 8 + (i % 5) * 6, p.y + 8 + Math.floor(i / 5) * 4, 0); if (h) { h.residents = 200; h.condition = 50; homes.push(h); } }
  if (reinf) for (const h of homes) reinforceBuilding(h, true);
  const r3 = rng; let s = 12345; rng = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  earthquake(7, bcx(p) + 15, bcy(p) + 10); rng = r3;
  const hpLost = homes.reduce((a, h) => a + (G.buildings.includes(h) ? h.maxHp - h.hp : h.maxHp), 0);
  return { hpLost, n: homes.length, fell: homes.filter(h => !G.buildings.includes(h)).length };
};
const qa = quake(false), qb = quake(true);
ok(qa.n >= 6 && qb.n === qa.n, 'mesmas ' + qa.n + ' moradias nos dois cenários');
ok(qb.hpLost < qa.hpLost * 0.6, 'reforçadas sofrem bem menos (' + Math.round(qa.hpLost) + ' → ' + Math.round(qb.hpLost) + ' de dano)');
ok(qb.fell === 0, 'nenhuma reforçada desaba (sem reforço: ' + qa.fell + ')');
fresh(755); const hh = mk('bloco', pref().x + 10, pref().y + 10, 0); const c0 = G.res.concrete; const rr = reinforceBuilding(hh);
ok(rr.ok && hh.reinforced && G.res.concrete < c0, 'reforço custa material (' + JSON.stringify(rr.cost) + ')');
ok(!reinforceBuilding(hh).ok, 'não reforça duas vezes');

// ===== 45: microrrayon com modelos =====
fresh(756); [FX, FY] = field();
const mP = planMicrorrayon(FX - 14, FY - 14, FX + 14, FY + 14, 'padrao'); const nP = mP.blocks; G.plans.b = []; G.plans.s = [];
const mV = planMicrorrayon(FX - 14, FY - 14, FX + 14, FY + 14, 'verde'); const parks = G.plans.b.filter(p => p.type === 'parque').length; G.plans.b = []; G.plans.s = [];
const mD = planMicrorrayon(FX - 14, FY - 14, FX + 14, FY + 14, 'denso');
ok(mP.ok && mV.ok && mD.ok, 'os três modelos cabem na área');
ok(mV.blocks < nP && parks >= 1, 'verde: menos blocos (' + mV.blocks + ' × ' + nP + ') e ' + parks + ' praças');
ok(mD.blocks > nP, 'denso: mais blocos (' + mD.blocks + ' × ' + nP + ')');
const pb = G.plans.b.find(p => p.type === 'bloco'), nb = G.plans.b.length;
const rm = removePlanAt(pb.px + 0.5, pb.py + 0.5); ok(rm && rm.kind === 'b' && G.plans.b.length === nb - 1, 'Alt+clique tira um bloco da planta');
const ns = G.plans.s.length, s0 = G.plans.s[0], q = samplePolyline(s0.p0, s0.ctrl, s0.p1)[1];
const rm2 = removePlanAt(q[0], q[1]); ok(rm2 && G.plans.s.length === ns - 1, 'e também um trecho de via');
G.microModel = 'denso'; G.plans.b = []; G.plans.s = []; const mDef = planMicrorrayon(FX - 14, FY - 14, FX + 14, FY + 14); ok(mDef.blocks === mD.blocks, 'a ferramenta usa o modelo escolhido');

console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
