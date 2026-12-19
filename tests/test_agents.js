const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const runTo = hour => { let g = 0; while (Math.abs(hourOfDay() - hour) > 0.2 && g++ < 5000) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
const run = days => { const t = G.time + days; while (G.time < t) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
const logs = () => G.log.map(l => l.msg || l.txt || l.text || String(l)).join(' | ');
initGame(123); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); G.res.food = 4000; G.res.money = 20000;
run(1.2);
const A = G.agents, W = agentW();
ok(A.length >= 100 && Math.abs(A.length - totalPop() / DATA.society.sampleDiv) < 5, 'amostra: ' + A.length + ' moradores (≈' + W.toFixed(1) + ' pessoas cada)');
ok(new Set(A.map(a => a.orig)).size === 3 && new Set(A.map(a => a.rel)).size >= 3 && new Set(A.map(a => a.ideo)).size >= 4, 'origens, religiões e ideologias variadas');
ok(A.some(a => a.ageG === 'c' && a.par && AGIDX.get(a.par)), 'crianças ligadas a pais (famílias)');
const engA = A.filter(a => a.prof === 'eng').length, adults = A.filter(isAdult).length;
ok(Math.abs(engA / adults - G.pop.engineers / totalPop()) < 0.03, 'engenheiros na amostra espelham o agregado (' + engA + ')');
// moradia: capacidade respeitada
const occ = {}; for (const a of A) if (a.home && a.ageG !== 'c') occ[a.home] = (occ[a.home] || 0) + 1;
const over = Object.entries(occ).filter(([id, n]) => n > B[bById(+id).type].housing / W + 1.5).length;
ok(over === 0, 'nenhum prédio acima da capacidade');
const crianca = A.find(a => a.ageG === 'c' && a.par && AGIDX.get(a.par).home);
ok(!crianca || crianca.home === AGIDX.get(crianca.par).home, 'criança mora com os pais');
// empregos
const wk = A.filter(a => isAdult(a) && workerProf(a)), empShare = wk.filter(a => a.job).length / wk.length, aggShare = G.labor.used / Math.max(1, G.labor.total);
ok(Math.abs(empShare - aggShare) < 0.15, 'emprego da amostra ' + Math.round(empShare * 100) + '% ≈ cidade ' + Math.round(aggShare * 100) + '%');
// rotina
runTo(10.5);
const emp = A.filter(a => a.job && !(a.prot > G.time));
ok(emp.filter(a => a.dest === a.job).length / emp.length > 0.8, 'às 10h a maioria está no trabalho (' + emp.filter(a => a.dest === a.job).length + '/' + emp.length + ')');
runTo(23.5);
ok(A.filter(a => a.home && a.dest === a.home).length / A.filter(a => a.home).length > 0.85, 'às 23h quase todos em casa');
runTo(6.8);
const moving = A.filter(a => a.path).length;
runTo(7.1);
ok(moving + A.filter(a => a.path).length > 0, 'deslocamentos visíveis no horário de pico (' + moving + ' a caminho)');
// falta de moradia → fila e sem-teto; lei de mérito prioriza engenheiros
G.pop.commoners += 2500; G.laws.moradia = 'merito'; run(2);
const homeless = A.filter(a => !a.home && a.ageG !== 'c');
ok(homeless.length > 20, 'sem-teto com falta de moradia: ' + homeless.length + ' agentes');
const engHoused = G.agents.filter(a => a.prof === 'eng'), engH = engHoused.filter(a => a.home).length / Math.max(1, engHoused.length);
const opH = G.agents.filter(a => a.prof === 'op' && a.home).length / Math.max(1, G.agents.filter(a => a.prof === 'op').length);
ok(engH > opH, 'mérito: engenheiros têm mais casa (' + Math.round(engH * 100) + '% vs operários ' + Math.round(opH * 100) + '%)');
// kommunalka
const cap0 = G.cov.housingCap; G.laws.moradia = 'kommunalka'; run(1);
ok(G.cov.housingCap > cap0 * 1.4, 'kommunalka amplia capacidade ' + Math.round(cap0) + ' → ' + Math.round(G.cov.housingCap));
G.laws.moradia = 'fila';
// crime sobe com miséria
const crime0 = (G.crimeHist || []).slice(-2).reduce((a, b) => a + b, 0);
for (const a of G.agents) if (isAdult(a)) { a.vice = 2; }
G.soc.blackMarket = 80; run(2);
const crime1 = G.crimeHist.slice(-2).reduce((a, b) => a + b, 0);
ok(crime1 > crime0, 'crime sobe com vício e mercado negro (' + crime0 + ' → ' + crime1 + ' em 2 dias)');
ok(G.soc.addiction > 20, 'vício da amostra puxa o índice agregado: ' + G.soc.addiction.toFixed(0));
// protesto / motim
for (const a of G.agents) if (isAdult(a)) a.griev = 95;
for (const b of G.buildings) if (B[b.type].housing) b.sat = 5;
G.protestCd = 0; const L0 = G.log.length; socialDay();
ok(G.agents.some(a => a.prot > G.time) && /MOTIM|Protesto/.test(logs()), 'revolta alta gera protesto/motim no Palácio');
// brigas religiosas/ideológicas
let brawl = false; for (let i = 0; i < 25 && !brawl; i++) { for (const a of G.agents) if (isAdult(a)) a.griev = 95; G.protestCd = G.time + 99; socialDay(); brawl = /Conflito religioso|Briga política/.test(logs()); }
ok(brawl, 'tensão religiosa/ideológica gera brigas');
// manutenção
const home = G.buildings.find(b => b.built && b.type === 'bloco');
G.maintHousing = false; home.condition = 9;
for (let i = 0; i < 80 && G.buildings.includes(home); i++) socialDay();
ok(!G.buildings.includes(home), 'sem manutenção o bloco degradado desaba');
const h2 = G.buildings.find(b => b.built && b.type === 'bloco'); const c0 = h2.condition;
G.maintHousing = true; h2.condition = 60; socialDay(); 
ok(h2.condition > 60, 'manutenção recupera a conservação (custo ' + (G.maintCost || 0).toFixed(1) + ' ₴/dia)');
// serialização
const ser = JSON.parse(JSON.stringify(G.agents.map(a => Object.assign({}, a, { path: null }))));
G.agents = ser; ensureAgents(); run(0.3);
ok(G.agents.length === ser.length && AGIDX.size === ser.length, 'moradores sobrevivem a salvar/carregar');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
