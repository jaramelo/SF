// Soberania de Ferro 0.66 — bloco C: batalha tática regional e prédios em ângulo livre.
// Uso: node test_bloco_c.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'ferramentas2.js', 'terreno.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const step = sec => { for (let i = 0; i < sec / 0.05; i++) { simTick(0.05); runSystems('frame', 0.05); } };
const fresh = seed => { initGame(seed, 'zero'); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro(); Object.assign(G.res, { money: 90000, steel: 3000, concrete: 3000, food: 5000, ammo: 800, diesel: 800 }); };
const pal = () => G.buildings.find(b => b.type === 'prefeitura');

// ===== PRÉDIOS EM ÂNGULO =====
fresh(901);
let FX = null, FY = null;
for (let r = 40; r < 200 && FX === null; r += 4) for (let a = 0; a < 6.28 && FX === null; a += 0.25) {
  const x = Math.round(pal().x + Math.cos(a) * r), y = Math.round(pal().y + Math.sin(a) * r); let free = true;
  for (let j = -20; j <= 20 && free; j++) for (let i = -20; i <= 20 && free; i++) { if (!inb(x + i, y + j)) { free = false; break; } const k = idx(x + i, y + j); if (G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER) free = false; }
  if (free) { FX = x; FY = y; }
}
for (let y = FY - 22; y <= FY + 22; y++) for (let x = FX - 22; x <= FX + 22; x++) G.explored[idx(x, y)] = 1;
ok(FX !== null, 'campo livre para a rua diagonal');
// rua diagonal a 37°
addStreet([FX - 16.5, FY - 12.5], [FX + 16.5, FY + 12.5], null, 'rua', { free: true });
const seg = G.streets.segs[G.streets.segs.length - 1];
ok(isDiagonal(seg, FX, FY), 'via a ~37° é diagonal');
const F = rotFootprint(FX, FY, 4, 1, 0.6);
ok(Math.abs(F.tiles.length - 4) <= 2, 'pegada girada ocupa ~ a área do prédio (' + F.tiles.length + ' tiles para 4×1)');
// encaixe: fachada virada para a rua, encostada nela
const s = angledSnapFor('bloco', seg, FX + 3, FY - 3);
const dRoad = nearestOnPolyline(seg.pts, s.cx, s.cy)[0];
ok(Math.abs(dRoad - (RTYPES().rua.width / 2 + 0.35 + B.bloco.h / 2)) < 0.05, 'centro do prédio à distância certa da via (' + dRoad.toFixed(2) + ')');
const frontX = s.cx - Math.sin(s.ang) * B.bloco.h / 2, frontY = s.cy + Math.cos(s.ang) * B.bloco.h / 2;
ok(nearestOnPolyline(seg.pts, frontX, frontY)[0] < dRoad, 'a fachada (+y local) fica do lado da rua');
const cp = canPlaceAngled('bloco', s.cx, s.cy, s.ang, false); ok(cp.ok, 'cabe junto à rua diagonal' + (cp.ok ? '' : ': ' + cp.why));
const b1 = placeAngled('bloco', s.cx, s.cy, s.ang, false, true); b1.built = true; b1.progress = 1; b1.need = null;
ok(b1.tiles.every(k => G.bgrid[k] === b1.id), 'bgrid marca só a pegada girada');
const aabb = b1.w * b1.h; ok(b1.tiles.length < aabb, 'pegada (' + b1.tiles.length + ') menor que a caixa envolvente (' + aabb + ')');
ok(accessTile(b1) >= 0, 'prédio girado tem acesso pela rua diagonal');
// vizinho dentro da caixa envolvente sobrevive à demolição do girado
let nb = null; for (let j = 0; j < b1.h && !nb; j++) for (let i = 0; i < b1.w && !nb; i++) { const k = idx(b1.x + i, b1.y + j); if (!G.bgrid[k] && !G.road[k] && G.terrain[k] !== T.WATER && !FG.bld[fidx((b1.x + i) * FINE, (b1.y + j) * FINE)]) { const t = placeBuilding('torre', b1.x + i, b1.y + j, false, true); if (t) nb = t; } }
if (nb) { removeBuilding(b1, false); ok(G.bgrid[idx(nb.x, nb.y)] === nb.id, 'demolir o girado não apaga o vizinho dentro da caixa envolvente'); }
else ok(true, '(sem espaço livre na caixa envolvente para testar o vizinho)');
// zonas crescem alinhadas à rua diagonal
for (let t = -14; t <= 14; t += 1) { paintZone(FX + t * 0.8 + 0.9, FY + t * 0.6 - 1.2, 2, 4); paintZone(FX + t * 0.8 - 0.9, FY + t * 0.6 + 1.2, 2, 4); }
indexZoneCells(); let angledN = 0, total = 0;
for (let i = 0; i < 40; i++) { const z = spawnZoned(2); if (z) { total++; if (z.ang !== undefined) angledN++; } indexZoneCells(); }
ok(angledN > 0, 'zona ao longo da rua diagonal gera ' + angledN + ' de ' + total + ' lotes girados');
const za = G.buildings.find(b => b.zone && b.ang !== undefined);
if (za) {
  za.built = true; za.progress = 1; za.need = null; za.level = 0; const ang0 = za.ang;
  const up = upgradeZoned(za);
  ok(!up || (up.ang === ang0 && up.level === 1), 'evolução do lote girado mantém o ângulo' + (up ? ' (' + B[up.type].name + ')' : ' (bloqueada por espaço)'));
}
ok(JSON.parse(JSON.stringify(G.buildings.filter(b => b.ang !== undefined).slice(0, 1)))[0].tiles.length > 0, 'prédio girado vai inteiro para o save');

// ===== BATALHA TÁTICA REGIONAL =====
fresh(902);
const tgt = Object.keys(G.region.nodes).find(id => id !== 'capital' && G.region.nodes[id].owner && G.region.nodes[id].owner !== 'bandos');
G.region.nodes[tgt].mil = 6;
const army = []; for (let i = 0; i < 6; i++) army.push(spawnInf('regulares', 0, pal().x + i, pal().y + 6));
army.push(spawnVehicle(G.blueprints[0], 0, pal().x + 8, pal().y + 6));
ok(sendExpedition(army.map(u => u.id), tgt) === null, 'expedição enviada');
const e = G.region.exped[0]; e.mode = 'tatica'; e.eta = G.time; G.region.diplo[G.region.nodes[tgt].owner].war = true;
regionDay(); regionDay();
ok(G.activeEvent && /chegou/.test(G.activeEvent.title), 'chegada pergunta como lutar: ' + (G.activeEvent && G.activeEvent.title));
resolveEvent(0);
ok(!!G.battle && G.battle.node === tgt, 'batalha tática começou');
const box = G.battle.box, mine = G.units.filter(u => G.battle.pids.includes(u.id));
const U = urbanBox(); ok(box.x1 < U.x0 - 20 || box.x0 > U.x1 + 20 || box.y1 < U.y0 - 20 || box.y0 > U.y1 + 20, 'campo de batalha longe da cidade');
ok(mine.length === 7 && mine.every(u => u.x >= box.x0 && u.x <= box.x1), 'a força desembarcou no campo (' + mine.length + ' unidades)');
const r = battleRaid(); ok(r && r.defend && r.units.length > 0, 'guarnição de ' + r.units.length + ' unidades entrincheirada');
ok(r.units.some(u => u.dug) && inCover(r.units.find(u => u.dug)), 'infantaria entrincheirada conta como em cobertura');
const holdX = r.units[0].x; step(3); ok(Math.abs(r.units[0].x - holdX) < 2 || r.units[0].engaging, 'defensores seguram a posição');
// vitória: guarnição destruída
for (const u of r.units) { u.alive = false; r.lost += unitValue(u); }
step(0.5);
ok(!G.battle && G.region.nodes[tgt].owner === 'player', 'vitória: local anexado');
ok(e.state === 'return' && e.units.length > 0 && !G.units.some(u => mine.some(m => m.id === u.id)), 'sobreviventes saem do campo e voltam como expedição (' + e.units.length + ')');
// retirada
fresh(903);
const t2 = Object.keys(G.region.nodes).find(id => id !== 'capital' && G.region.nodes[id].owner && G.region.nodes[id].owner !== 'bandos');
G.region.nodes[t2].mil = 10; const m0 = G.region.nodes[t2].mil;
const a2 = []; for (let i = 0; i < 4; i++) a2.push(spawnInf('regulares', 0, pal().x + i, pal().y + 6));
sendExpedition(a2.map(u => u.id), t2); const e2 = G.region.exped[0]; e2.mode = 'tatica'; e2.eta = G.time; G.region.diplo[G.region.nodes[t2].owner].war = true;
regionDay(); regionDay(); resolveEvent(0);
const r2 = battleRaid(); r2.units[0].alive = false; r2.lost += unitValue(r2.units[0]);
retreatBattle(); step(0.5);
ok(!G.battle && G.region.nodes[t2].owner !== 'player' && e2.state === 'return', 'retirada: o local continua com o dono e a força volta');
ok(G.region.nodes[t2].mil < m0, 'a guarnição sente as baixas da batalha (' + m0 + ' → ' + G.region.nodes[t2].mil.toFixed(1) + ')');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
