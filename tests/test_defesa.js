// Testa a defesa em camadas (0.36): torre de MG, canhão AT, SAM e centro de comando.
// Uso: node test_defesa.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js', 'sistemas04.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(404); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
Object.assign(G.res, { concrete: 8000, steel: 3000, ammo: 500, money: 90000 });
const pref = G.buildings.find(b => b.type === 'prefeitura');
function findFree(w, h) {
  for (let r = 20; r < 140; r += 3) for (let a = 0; a < 6.28; a += 0.3) {
    const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); let free = true;
    for (let j = -2; j < h + 2 && free; j++) for (let i = -2; i < w + 2 && free; i++) { if (!inb(x + i, y + j)) free = false; else { const k = idx(x + i, y + j); if (G.bgrid[k] || G.terrain[k] === T.WATER) free = false; } }
    if (free) return [x, y];
  }
  return null;
}
function build(type, x, y) { for (let j = y - 2; j < y + B[type].h + 2; j++) for (let i = x - 2; i < x + B[type].w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1; const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; b.need = null; b.store.ammo = 10; } return b; }

// 1) torre de MG: abate infantaria parada
const p1 = findFree(1, 1); const t1 = p1 && build('torreMG', p1[0], p1[1]);
const foe1 = t1 && spawnInf('milicia', 1, t1.x + 4, t1.y + 1, { morale: 100 });
const men0 = foe1 ? foe1.men : 0;
if (t1 && foe1) for (let i = 0; i < 600; i++) { foe1.seen0 = true; updateTowers(0.1); }
ok(!!t1 && !!foe1 && (foe1.men < men0 || !foe1.alive), 'torre de MG abate infantaria (' + men0 + ' -> ' + (foe1 && foe1.men) + ')');

// 2) canhão AT: mira veículo primeiro e penetra
const p2 = findFree(2, 2); const t2 = p2 && build('canhaoAT', p2[0], p2[1]);
const veh = t2 && spawnVehicle(REF_BP[2], 1, t2.x + 5, t2.y + 2);
const infJunto = t2 && spawnInf('milicia', 1, t2.x + 3, t2.y + 1);
const hp0 = veh ? veh.hp : 0;
if (t2 && veh) for (let i = 0; i < 600; i++) { veh.seen0 = true; if (infJunto) infJunto.seen0 = true; updateTowers(0.1); }
ok(!!t2 && !!veh && (veh.hp < hp0 || !veh.alive), 'canhão AT fere o blindado (' + Math.round(hp0) + ' -> ' + Math.round(veh && veh.hp) + ')');

// 3) centro de comando: guarnição segura mais o Palácio
function perdaComando(comCentro) {
  const pal = G.buildings.find(b => b.type === 'prefeitura');
  const hpAntes = pal.hp;
  const guards = []; for (let i = 0; i < 10; i++) guards.push(spawnInf('regulares', 0, bcx(pal) + 2 + (i % 3), bcy(pal) + 2 + Math.floor(i / 3)));
  let cc = null;
  if (comCentro) { for (let r = 4; r < 30 && !cc; r++) { const cp = canPlace('centroDefesa', pal.x + r, pal.y + 2, true, 0); if (cp.ok) cc = build('centroDefesa', pal.x + r, pal.y + 2); } }
  damageBuilding(pal, 1000, 1);
  const perda = hpAntes - pal.hp;
  for (const gd of guards) if (gd) gd.alive = false;
  G.units = G.units.filter(u => !guards.includes(u));
  if (cc) { removeBuilding(cc, false); }
  pal.hp = hpAntes;
  return perda;
}
const perdaSem = perdaComando(false), perdaCom = perdaComando(true);
ok(perdaCom < perdaSem * 0.9, 'centro de comando reforça a guarnição do Palácio (' + Math.round(perdaSem) + ' vs ' + Math.round(perdaCom) + ' de dano)');

// 4) SAM: mais letal que a ZU-23 contra aeronave
const p4 = findFree(2, 2); const sam = p4 && build('bateriaSAM', p4[0], p4[1]);
const air = sam && spawnAircraft('jato', 1, null, { home: [sam.x + 2, sam.y + 2], tx: sam.x + 3, ty: sam.y + 3, raid: null });
const ahp0 = air ? air.hp : 0;
const r0 = rng; rng = () => 0; // garante os sorteios
if (air && sam) for (let i = 0; i < 200; i++) antiAir(0.1);
rng = r0;
ok(!!sam && !!air && air.hp < ahp0, 'bateria SAM atinge aeronave (' + Math.round(ahp0) + ' -> ' + Math.round(air && air.hp) + ')');

// 5) defesa de zona: guarnição ociosa sai ao encontro de invasor avistado a ~25 tiles (fora do alcance de tiro)
{ const pal = G.buildings.find(b => b.type === 'prefeitura'); const gd = spawnInf('regulares', 0, bcx(pal) + 3, bcy(pal) + 3);
  const raid = { faction: 'bandos', spawned: true, done: false, units: [] }; G.raids.push(raid);
  const foe = spawnInf('milicia', 1, gd.x + 25, gd.y, { faction: 'bandos', raid }); const d0 = dist(gd.x, gd.y, foe.x, foe.y);
  const sb0 = seenBySide; seenBySide = () => true; gd.anchor = null; gd.order = null; gd.stance = 'defensiva'; think(gd); seenBySide = sb0;
  ok(gd.chasing && gd.path && gd.path.length > 0, 'guarnição ociosa responde a invasor a ' + d0.toFixed(0) + ' tiles');
  gd.stance = 'segurar'; gd.chasing = false; gd.path = null; think(gd); ok(!gd.path, 'segurar fogo não sai do posto');
  const art = spawnVehicle(ENEMY_BP.krivoyArty, 0, gd.x + 1, gd.y + 1); ok(art && hasIndirect(art), 'artilharia de teste criada'); if (art) { const sb1 = seenBySide; seenBySide = () => true; art.order = null; art.stance = 'defensiva'; art.path = null; art.chasing = false; think(art); seenBySide = sb1; ok(!art.chasing, 'artilharia não sai ao encontro (atira de longe)'); }
  G.raids.splice(G.raids.indexOf(raid), 1); gd.alive = false; foe.alive = false; }
// 6) explosão rompe a tubulação; a manutenção religa no dia seguinte gastando aço
{ const pal = G.buildings.find(b => b.type === 'prefeitura'); let k = -1;
  for (let r = 6; r < 60 && k < 0; r++) { const x = Math.round(bcx(pal) + r), y = Math.round(bcy(pal)); if (inb(x, y) && !G.bgrid[idx(x, y)] && G.terrain[idx(x, y)] !== T.WATER) k = idx(x, y); }
  G.nets.heat[k] = 1; G.netBroken = []; const r0 = rng; rng = () => 0; netsBlast(k % MAP_W + 0.5, Math.floor(k / MAP_W) + 0.5, 0.6); rng = r0;
  const cut = !G.nets.heat[k]; const st0 = G.res.steel; G.raids = G.raids.filter(r => !r.spawned || r.done);
  repairNetsDay(); const early = !G.nets.heat[k]; G.time += 1.1; repairNetsDay();
  ok(cut && early && G.nets.heat[k] === 1 && G.res.steel < st0, 'explosão rompe tubulação e a manutenção religa no dia seguinte'); }
// 7) incursão acampada há mais de 4 dias se retira (unidade sem rota não fica para sempre)
{ const r = { faction: 'krivoy', spawned: true, done: false, retreat: false, day: G.time - 5, units: [], lost: 0, value0: 1 };
  const u = spawnInf('milicia', 1, 10, 10, { faction: 'krivoy', raid: r }); r.units.push(u); G.raids.push(r); updateRaids(0.1);
  ok(r.retreat, 'incursão com mais de 4 dias em campo recua'); u.alive = false; G.raids.splice(G.raids.indexOf(r), 1); }
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_defesa.js' });
