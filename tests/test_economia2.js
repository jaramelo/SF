// Testa a economia 2 (0.19): fases por pesquisa, escambo, mercado global,
// travas de preço, subsídio, perecimento, falência definitiva e gargalos.
// Uso: node test_economia2.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'economia2.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); G.testFast = true; rebuildUID(); ensureMetro(); initResearch(true); ensureBudget(); ensureEco2();
G.research.done = G.research.done || {};
for (const k of ['eco_sub', 'eco_serv', 'eco_ind', 'eco_ter']) delete G.research.done[k]; // initResearch(true) libera tudo: recomeça as fases do zero

// fases pela árvore de pesquisa
ok(ecoPhase() === 0, 'sem pesquisa econômica: fase 1 (extrativismo)');
ok(!!ecoPhaseMin(1, 'escambar'), 'escambo exigido antes da fase de serviços');
G.research.done.eco_serv = true;
ok(ecoPhase() === 1 && ecoPhaseMin(1, 'escambar') === null, 'serviços liberam o escambo');
G.research.done.eco_ind = true; G.research.done.eco_ter = true;
ok(ecoPhase() === 3, 'fase final com setor terciário');

// escambo: confiança melhora a taxa
G.factions.krivoy.rel = 80; const qHigh = barterQuote('krivoy', 'steel', 10, 'food');
G.factions.krivoy.rel = -20; const qLow = barterQuote('krivoy', 'steel', 10, 'food');
ok(qHigh && qLow && qHigh.getQ > qLow.getQ, 'confiança melhora o escambo (' + qHigh.getQ + ' vs ' + qLow.getQ + ')');
G.factions.krivoy.rel = 10;
G.region.fac.krivoy.stocks.food = 500; G.res.steel = 100; const food0 = G.res.food;
const berr = barterTrade('krivoy', 'steel', 10, 'food');
ok(berr === null && G.res.steel === 90 && G.res.food > food0, 'escambo move estoque (' + food0.toFixed(1) + ' -> ' + G.res.food.toFixed(1) + ' comida)');
G.region.fac.krivoy.stocks.food = 0;
ok(typeof barterTrade('krivoy', 'steel', 10, 'food') === 'string', 'escambo recusado sem estoque da facção');

// mercado global
G.res.goods = 100; const m0 = G.res.money;
const gerr = globalSell('goods', 10);
ok(gerr === null && G.res.goods === 90 && G.res.money > m0, 'mercado global vende com taxa (+' + Math.round(G.res.money - m0) + '₴)');
ok(typeof globalSell('goods', 999) === 'string', 'venda global recusada sem estoque');

// trava de preço bloqueia comércio normal
G.priceLocks.food = { min: 999, max: 0 };
G.res.food += 100; G.res.money += 10000; const mt0 = G.res.money;
doTrade('krivoy', 'food', false);
ok(G.res.money === mt0 && G.res.food >= 100, 'trava mínima bloqueia a venda abaixo do preço');
delete G.priceLocks.food;

// subsídio sai do caixa
G.res.money = 1000;
setSubsidy('ind', 50);
const ms0 = G.res.money;
ecoMadurezaDay();
ok(G.subsidy.amount === 50 && G.res.money === ms0 - 50, 'subsídio debita 50₴/dia (' + ms0 + ' -> ' + G.res.money + ')');
setSubsidy(null, 0);
ok(G.subsidy.sector === null, 'subsídio removido');

// perecimento só de comida
addRes('food', 500); addRes('steel', 500); const fb = G.res.food, sb = G.res.steel;
ecoMadurezaDay();
ok(G.res.food < fb && G.res.steel === sb, 'comida perece (' + fb.toFixed(1) + ' -> ' + G.res.food.toFixed(1) + ') e o aço não (' + sb + ' -> ' + G.res.steel + ')');

// falência definitiva: empresa insolvente acumula dias
function P(type, x, y) { const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; } return b; }
const firm = P('z_fabrica', 200, 200) || G.buildings.find(b => B[b.type].zoned && B[b.type].zkind && B[b.type].zkind !== 'res');
if (firm) { firm.cash = -500; ecoMadurezaDay(); }
ok(!firm || firm.insolDays >= 1 || !G.buildings.includes(firm), 'empresa insolvente acumula dias para fechar: ' + (firm ? firm.insolDays : 'removida'));

// gargalo encadeado visível
G.power = { ratio: 0.5, demand: 10, gen: 5 };
ecoPhaseHour();
ok(G.cascade === 'energia', 'gargalo de energia detectado');
G.power = { ratio: 1, demand: 10, gen: 10 }; G.res.water = 5;
ecoPhaseHour();
ok(G.cascade === 'água', 'gargalo de água detectado');
G.res.water = 100;
ecoPhaseHour();
ok(G.cascade === null, 'sem gargalo com tudo suprido');

// motivo de parada com insumo faltando
const fab = G.buildings.find(b => B[b.type].in && Object.keys(B[b.type].in).length && b.built);
if (fab) { fab.store = {}; for (const k in B[fab.type].in) G.res[k] = 0; }
ok(fab ? buildingBlockReason(fab).some(r => r.includes('insumo')) : true, 'painel mostra insumo faltando: ' + (fab ? buildingBlockReason(fab).join(' | ') : 'sem prédio'));

console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_economia2.js' });
