// Soberania de Ferro 0.6 "Poder": eleições, golpe, revolução, eventos, personagens, cerco e ocupação.
// Uso: node test_poder.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const step = sec => { for (let i = 0; i < sec / 0.05; i++) { simTick(0.05); runSystems('frame', 0.05); } };
const days = d => { const t = G.time + d; while (G.time < t && !G.gameOver) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(G._pick || 0); } };
const fresh = seed => { initGame(seed); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro(); Object.assign(G.res, { money: 50000, steel: 2000, concrete: 2000, food: 5000, ammo: 500, diesel: 500 }); };

// 1) eleições: campanha começa 10 dias antes; vitória com boa aprovação
fresh(61); G.laws.regime = 'democracia'; G.lastElection = G.time - 49.5; G.soc.approval = 75; G.soc.morale = 70;
for (const b in G.politics.blocs) G.politics.blocs[b].approval = 70;
days(1);
ok(!!G.election, 'campanha eleitoral aberta 10 dias antes (adversário ' + (G.election && G.election.oppName) + ')');
const p0 = electionPoll(); ok(campaignAction('comicio') === null && electionPoll() > p0, 'comício sobe a pesquisa (' + p0.toFixed(1) + ' → ' + electionPoll().toFixed(1) + ')');
ok(campaignAction('obras') === null && (G.campaignPromises || []).length === 1, 'promessa de obra registrada (' + B[G.campaignPromises[0].type].name + ')');
const el0 = G.hist.elections || 0; G._pick = 0; days(11);
ok(!G.gameOver && (G.hist.elections || 0) === el0 + 1 && !G.election, 'eleição apurada: reeleito');
// derrota: escolha "autogolpe" mantém o jogo e vira Junta
fresh(62); G.laws.regime = 'democracia'; G.lastElection = G.time - 49.5; G.soc.approval = 10; G.soc.morale = 20;
for (const b in G.politics.blocs) G.politics.blocs[b].approval = 10;
G.politics.blocs.militares.approval = 60; G.politics.blocs.militares.power = 50;
days(1); G.election.bonus = -200; // escândalo devastador: derrota garantida
G._pick = 2; days(11);
ok(!G.gameOver && G.laws.regime === 'junta', 'derrota + autogolpe: o jogo segue sob a Junta');
ok((G.revolt || 0) >= 30, 'autogolpe acende a pressão revolucionária (' + Math.round(G.revolt) + '%)');
// derrota aceita = fim de jogo
fresh(63); G.laws.regime = 'democracia'; G.lastElection = G.time - 49.5; G.soc.approval = 10; G.soc.morale = 20;
for (const b in G.politics.blocs) G.politics.blocs[b].approval = 10;
days(1); G.election.bonus = -200;
G._pick = 0; days(11);
ok(!!G.gameOver && /Derrota eleitoral/.test(G.gameOver), 'reconhecer a derrota encerra o governo');

// 2) golpe jogável: rebeldes vão ao Palácio; esmagados = governo fica
fresh(64); G.politics.blocs.militares.power = 45;
const pref = G.buildings.find(b => b.type === 'prefeitura');
const loyal = []; for (let i = 0; i < 4; i++) loyal.push(spawnInf('regulares', 0, bcx(pref) + i - 2, pref.y + pref.h + 1.5));
startCoup('teste');
ok(!!G.coup && G.coup.raid.units.length >= 3, 'golpe começa com ' + (G.coup && G.coup.raid.units.length) + ' unidades rebeldes');
for (const u of G.coup.raid.units) { u.alive = false; } step(1);
ok(!G.coup && !G.gameOver && G.politics.coupRisk === 0, 'golpe esmagado: governo segue e conspiração zera');
// golpe sem defesa: Palácio cercado 30 s = fim
fresh(65); const pr2 = G.buildings.find(b => b.type === 'prefeitura');
for (const u of G.units) if (u.side === 0) u.alive = false; G.units = G.units.filter(u => u.alive); rebuildUID();
startCoup('teste'); for (const u of G.coup.raid.units) { u.x = bcx(pr2) + 1; u.y = pr2.y + pr2.h + 1; u.path = null; }
for (let i = 0; i < 45 && !G.gameOver; i++) { for (const u of (G.coup ? G.coup.raid.units : [])) if (u.alive) { u.x = bcx(pr2) + 1; u.y = pr2.y + pr2.h + 1; } step(1); }
ok(!!G.gameOver && /Golpe consumado/.test(G.gameOver), 'Palácio cercado sem tropas leais: golpe consumado');
// conspiração acumulada no politicsDay vira golpe jogável (não fim instantâneo)
fresh(66); for (let i = 0; i < 80 && !G.coup && !G.gameOver; i++) { const m = G.politics.blocs.militares; G.politics.coupRisk = 2; m.power = 60; m.approval = 10; politicsDay(); }
ok(!G.gameOver && !!G.coup, 'golpe do Alto Comando agora é combate, não tela de fim');

// 3) revolução: pressão alta → evento → constituinte muda o regime
fresh(67); G.allowDrama = true; G.revolt = 95; G.soc.radical = 90; G.soc.morale = 10;
revoltDay(); ok(G.activeEvent && /Povo nas Ruas/.test(G.activeEvent.title), 'pressão > 80%: o povo vai às ruas');
resolveEvent(1); ok(G.activeEvent && /Constituinte/.test(G.activeEvent.title), 'Assembleia Constituinte convocada');
resolveEvent(1); ok(G.laws.regime === 'comuna' && G.revolt === 0, 'Constituinte proclama a Comuna e a pressão some');
fresh(68); G.allowDrama = true; G.revolt = 95; revoltDay(); resolveEvent(0);
ok(!!G.coup && G.coup.kind === 'revolucao' && G.coup.raid.units.length >= 4, 'reprimir: revolucionários armados nas ruas (' + (G.coup && G.coup.raid.units.length) + ')');
for (const u of G.coup.raid.units) u.alive = false; step(1); ok(!G.coup && G.revolt === 0, 'revolução esmagada');

// 4) eventos novos e personagens
fresh(69); ok(['smog_protesto', 'desertor', 'jornalista', 'sabotagem', 'casamento', 'veteranos', 'reconstrucao', 'mercado_negro'].every(id => EVENTS.some(e => e.id === id)), '8 eventos novos registrados');
G.allowDrama = false; ok(!EVENTS.find(e => e.id === 'jornalista').check(), 'eventos novos desligados nos testes antigos');
G.allowDrama = true; ensureAgents(); G.time = 5;
for (let i = 0; i < 60 && !(G.notables || []).length; i++) notablesDay();
const n = (G.notables || [])[0]; ok(!!n && n.act === 1 && n.log.length === 1, 'personagem surgiu: ' + (n && n.name) + ' — ' + (n && ARCS[n.arc].title));
n.next = 0; G.activeEvent = null; notablesDay(); ok(G.activeEvent && G.activeEvent.options.length === 3, '2º ato é uma escolha (' + (G.activeEvent && G.activeEvent.title) + ')');
resolveEvent(0); n.next = 0; notablesDay(); ok(n.done && n.act === 3 && n.log.length >= 3, 'história concluída: ' + n.log[n.log.length - 1].text);

// 5) região: cerco por fome, ocupação, guerrilha, levante e reforços
fresh(70); G.allowDrama = true;
const tgt = Object.keys(G.region.nodes).find(id => id !== 'capital' && G.region.nodes[id].owner && G.region.nodes[id].owner !== 'bandos');
const N = G.region.nodes[tgt]; N.mil = 8;
const army = []; for (let i = 0; i < 6; i++) army.push(spawnInf('regulares', 0, 100 + i, 100));
ok(sendExpedition(army.map(u => u.id), tgt) === null, 'expedição enviada para ' + RN()[tgt].name);
const e = G.region.exped[0]; setSiegeMode(e.id, 'cerco'); e.eta = G.time; G.region.diplo[N.owner].war = true;
let got = false; for (let d = 0; d < 40 && !got; d++) { regionDay(); got = N.owner === 'player'; }
ok(got, 'cerco: a guarnição se rendeu (' + e.siegeDays + ' dias)');
ok(!!G.region.occ[tgt] && G.region.occ[tgt].unrest >= 35, 'cidade ocupada com resistência inicial ' + G.region.occ[tgt].unrest.toFixed(0) + '%');
const g0 = N.garrison; G.region.occ[tgt].unrest = 85; N.garrison = 0.5; N.pop = 20000;
let lost = false, guer = 0; for (let d = 0; d < 30 && !lost; d++) { const before = N.garrison; occupationDay(); if (N.garrison < before) guer++; lost = N.owner !== 'player'; }
ok(guer > 0 || lost, 'guerrilha ataca a guarnição');
ok(lost, 'resistência a 90% com guarnição fraca: levante expulsa a ocupação');
// reforço numa cidade própria
fresh(71); const own = Object.keys(G.region.nodes).find(id => id !== 'capital' && G.region.nodes[id].owner === 'bandos') || Object.keys(G.region.nodes).find(id => id !== 'capital');
transferNode(own, 'player', 2); const gar0 = G.region.nodes[own].garrison;
const rf = [spawnInf('regulares', 0, 120, 120), spawnInf('regulares', 0, 121, 120)];
ok(sendExpedition(rf.map(u => u.id), own) === null, 'reforços enviados à cidade ocupada');
G.region.exped[0].eta = G.time; regionDay(); regionDay();
ok(G.region.nodes[own].garrison > gar0 + 1, 'guarnição reforçada (' + gar0.toFixed(1) + ' → ' + G.region.nodes[own].garrison.toFixed(1) + ')');
ok(!G.region.exped.some(x => x.reinforce && x.state !== 'return') , 'tropas de reforço ficaram na guarnição');
setOccupation(own, 'dura'); ok(G.region.occ[own].policy === 'dura', 'política de mão de ferro aplicada');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
