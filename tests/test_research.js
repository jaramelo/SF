const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const run = days => { const t = G.time + days; while (G.time < t) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
initGame(41); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999;
const t72 = G.blueprints.find(b => b.chassis === 't72');
ok(!isUnlocked('chassis', 't72') && lockedParts(t72).length > 0, 'T-72 bloqueado no início');
ok(lockedParts(G.blueprints[0]).length === 0, 'Technical "Cão de Rua" liberado no início');
ok(!canPlace('fundicao', 140, 100, true).ok && /pesquisa/.test(canPlace('fundicao', 140, 100, true).why), 'Fundição bloqueada por pesquisa');
// sem instituto: zero pontos
G.research.current = 'aco_blindagem'; run(2);
ok(G.research.points === 0, 'sem Instituto não há pesquisa');
// instituto pronto
const pf = G.buildings.find(b => b.type === 'prefeitura');
let ip = null; for (let r = 3; r < 50 && !ip; r++) for (let a = 0; a < 6.28 && !ip; a += 0.2) { const px = Math.round(pf.x + Math.cos(a) * r), py = Math.round(pf.y + Math.sin(a) * r); if (canPlace('instituto', px, py, true).ok) ip = [px, py]; }
const inst = placeBuilding('instituto', ip[0], ip[1], false, true); inst.built = true; inst.progress = 1; G.dirtyB = true; autoConnect(inst, false); bootstrapNets();
run(3);
ok(G.research.points > 0.3, 'Instituto gera pontos (sem cientistas, devagar): ' + G.research.points.toFixed(2) + '/dia');
const p0 = G.research.points / Math.max(0.01, inst.eff);
G.pop.scientists = 20; run(1);
const withSci = G.research.points / Math.max(0.01, inst.eff);
ok(withSci > p0 * 3, 'cientistas multiplicam a pesquisa: ' + p0.toFixed(1) + ' → ' + withSci.toFixed(1) + ' pts/dia por eficiência');
for (let i = 0; i < 25 && !G.research.done.aco_blindagem; i++) run(1); // árvore mais lenta na 0.7
ok(G.research.done.aco_blindagem && isUnlocked('chassis', 't72') && isUnlocked('weapons', 'cn105'), 'Blindados de Aço pesquisados: chassi T-72 e canhão 105 mm liberados');
ok(lockedParts(t72).some(e => /Reciclagem/.test(e)), 'projeto T-72 ainda exige visão noturna (Reciclagem Eletrônica)');
// engenharia reversa
const before = techCost('protecao_ativa');
const enemy = spawnVehicle(ENEMY_BP.hanseTank, 1, 60, 30); killUnit(enemy, true);
ok(techCost('protecao_ativa') < before, 'engenharia reversa barateia Proteção Ativa (' + before + ' → ' + techCost('protecao_ativa') + ')');
// efeito de produção
const m0 = techProdMult('fazenda'); G.research.done.agronomia = true;
ok(techProdMult('fazenda') > m0, 'Agronomia aumenta a produção das fazendas');
// infantaria bloqueada
ok(!queueInfantry('atgm'), 'equipe ATGM exige pesquisa de mísseis');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
