// Testa a fase 6: trem de carga, trem de passageiros, alfândega/caravana, save.
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(11); G.testFast = true; rebuildUID();
G.raids = []; G.nextRaidDay = 9999;
const mk = (t, x, y) => { const b = placeBuilding(t, x, y, false, true); if (!b) throw new Error('falha ' + t); b.built = true; b.progress = 1; G.dirtyB = true; return b; };
// --- carga
const A = mk('estacaoCarga', 96, 79), Bs = mk('estacaoCarga', 140, 79);
for (let x = 95; x <= 144; x++) placeRail(x, 78, true);
ok(railAccess(A) >= 0 && railAccess(Bs) >= 0, 'estações encostam no trilho');
ok(!!railPath(railAccess(A), railAccess(Bs)), 'caminho ferroviário existe');
A.store.coal = 200; syncRes();
G.res.money += 5000; G.res.steel += 200;
const err = createRailLine([A.id, Bs.id]);
ok(!err, 'linha de carga criada ' + (err || ''));
const L = G.lines.find(l => l.kind === 'carga');
L.load[A.id] = ['coal'];
const bCoal0 = Bs.store.coal || 0;
for (let i = 0; i < 1400; i++) { simTick(0.05); runSystems('frame', 0.05); }
const moved = (Bs.store.coal || 0) - bCoal0 + (G.trains[0] ? (G.trains[0].cargo.coal || 0) : 0);
ok((Bs.store.coal || 0) > 30, 'carvão chegou à estação B por trem: ' + (Bs.store.coal || 0).toFixed(1) + ' t (A: ' + (A.store.coal || 0).toFixed(1) + ')');
// --- passageiros
// estação junto às moradias e outra numa zona de trabalho distante; trilho em L entre elas
const P1 = mk('estacaoPass', 112, 104), P2 = mk('estacaoPass', 150, 104);
for (let x = 110; x <= 154; x++) { const fb = buildingAt(x, 106); if (fb && fb.type === 'favela') removeBuilding(fb, false); }
for (let x = 110; x <= 154; x++) placeRail(x, 106, true);
ok(railAccess(P1) >= 0 && railAccess(P2) >= 0, 'estações de passageiros no trilho');
const e2 = createRailLine([P1.id, P2.id]);
ok(!e2, 'linha de passageiros criada ' + (e2 || ''));
const LP = G.lines.find(l => l.kind === 'pass');
for (let i = 0; i < 300; i++) { simTick(0.05); runSystems('frame', 0.05); }
ok(lineCapacity(LP) > 100, 'capacidade do trem de passageiros: ' + Math.round(lineCapacity(LP)));
// --- fronteira
const money0 = G.res.money;
doTrade('hanse', 'electronics', true);
ok(G.caravans.length === 0, 'sem alfândega: compra instantânea via contrabando');
const post = mk('alfandega', 2, 84);
const elec0 = post.store.electronics || 0;
doTrade('hanse', 'electronics', true);
ok(G.caravans.length === 1, 'com alfândega: caravana a caminho');
for (let i = 0; i < 600; i++) { simTick(0.05); runSystems('frame', 0.05); }
ok((post.store.electronics || 0) > elec0, 'caravana entregou eletrônicos na alfândega');
ok(!canPlace('alfandega', 120, 90, true).ok, 'alfândega recusada longe da borda');
// --- save round-trip (formato)
const data = JSON.parse(JSON.stringify(Object.assign({}, G, { res: Object.assign({}, G.res), rail: Array.from(G.rail), terrain: [], road: [], bgrid: [], explored: [], visible: [], nets: {} })));
ok(data.trains.length >= 2 && data.rail.filter(v => v).length > 50, 'trens e trilhos serializáveis');
const old = JSON.parse(JSON.stringify(data)); delete old.rail; delete old.trains; delete old.caravans; old.saveVersion = 5;
const mig = migrateSave(old);
ok(mig.saveVersion === SAVE_VERSION && Array.isArray(mig.trains), 'migração v5 → v' + SAVE_VERSION);
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
