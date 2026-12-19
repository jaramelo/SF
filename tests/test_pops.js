// Testa o pops detalhado (0.18): migração interna pelo bairro, veteranos em
// reabilitação, fome localizada, templos rivais e painel.
// Uso: node test_pops.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); G.testFast = true; rebuildUID(); ensureMetro(); initResearch(true);
ensurePops();
ok(!!G.districtScore && !!G.districtPop, 'estado do pops inicializado');

// migração interna: a qualidade de moradia segue o valor do bairro
const hb = G.buildings.find(b => B[b.type].housing);
G.dgrid = G.dgrid || new Uint8Array(MAP_W * MAP_H);
for (let k = 0; k < G.dgrid.length; k++) G.dgrid[k] = 1;
G.districtScore = { 1: 95 };
const qAlto = housingQuality(hb);
G.districtScore = { 1: 10 };
const qBaixo = housingQuality(hb);
ok(qAlto > qBaixo + 20, 'bairro valorizado atrai moradores (qualidade ' + qAlto.toFixed(0) + ' vs ' + qBaixo.toFixed(0) + ')');

// veteranos em reabilitação com clínica
G.cov.clinics = 3; G.pop.veterans = 100; G.pop.commoners = 1000;
const v0 = G.pop.veterans, c0 = G.pop.commoners;
popsDayDetail();
ok(G.pop.veterans < v0 && G.pop.commoners === c0, 'clínicas reabilitam veteranos sem criar moradores (' + v0 + ' -> ' + G.pop.veterans + ')');

// sem clínica, veteranos ficam fora
G.cov.clinics = 0; G.pop.veterans = 100;
popsDayDetail();
ok(G.pop.veterans === 100, 'sem clínica, veteranos continuam afastados');

// fome localizada: distrito sem loja e armazém curto (população do distrito vem dos moradores)
G.lastFoodRatio = 0.5;
G.districts.push({ id: 1, name: 'Faminto', color: '#f00' });
G.districtNeeds = { 1: { food: 0.25, crime: 10, trash: 0, faiths: 0 } };
if (hb) hb.residents = 3000;
const died0 = G.hist.deaths7 || 0;
G.pop.commoners = 5000;
popsDayDetail();
ok(G.districtNeeds[1].starving === true, 'distrito sem loja e armazém curto marcado como faminto');
ok((G.hist.deaths7 || 0) > died0, 'fome localizada causa mortes (' + Math.round((G.hist.deaths7 || 0) - died0) + ')');
ok(hb && hb.starved === true, 'prédio do distrito marcado starved');

// armazém cheio: não é fome
G.lastFoodRatio = 1; G.hist.deaths7 = died0;
popsDayDetail();
ok(G.districtNeeds[1].starving !== true, 'com armazém cheio o distrito não passa fome');

// templos rivais corroem coesão
G.districtNeeds = { 1: { food: 1, faiths: 2 } }; G.soc.cohesion = 60;
popsDayDetail();
ok(G.soc.cohesion < 60, 'templos rivais reduzem coesão (' + G.soc.cohesion.toFixed(2) + ')');

// painel: a UI anexa a seção demográfica ao modal Moradores
globalThis.moradoresHTML = () => '<h2>Moradores</h2>';
`;
src += fs.readFileSync(path.join(dir, 'js', 'pops_ui.js'), 'utf8').replace("'use strict';", '') + '\n';
src += `
const h = moradoresHTML();
ok(h.includes('Demografia detalhada') && h.includes('Dependentes desamparados'), 'painel demográfico anexado ao modal Moradores');
G.districtPop = { 1: 2500 }; G.districtPopD = { 1: -120 };
const h2 = moradoresHTML();
ok(h2.includes('Migração interna') && h2.includes('-120'), 'painel mostra migração interna com saldo');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_pops.js' });
