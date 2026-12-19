// Soberania de Ferro 0.65 — bloco A (furos de lógica): tempo dos veículos, carregadores, falência,
// regime, obras privadas, carros, parques, mortes por classe, sem-teto, aeronaves, fuga e tempo tático.
// Uso: node test_polimento.js ..\soberania-de-ferro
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
const days = d => { const t = G.time + d; while (G.time < t && !G.gameOver) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
const fresh = seed => { initGame(seed); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro(); Object.assign(G.res, { money: 50000, steel: 2000, concrete: 2000, food: 5000, ammo: 500, diesel: 500 }); };
const pal = () => G.buildings.find(b => b.type === 'prefeitura');
const place = (type, x, y, built) => { if (!canPlace(type, x, y, true).ok) { let f = null; for (let r = 1; r < 60 && !f; r++) for (let a = 0; a < 6.28 && !f; a += 0.2) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } } for (let j = y - 3; j < y + 8; j++) for (let i = x - 3; i < x + 8; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1; const b = placeBuilding(type, x, y, false, !!built); if (b && built) { b.built = true; b.progress = 1; b.need = null; } return b; };

// 1) veículos civis em tempo de jogo, com proporção entre vias
fresh(801); G.testFast = false; G.daySec = 180;
const k1 = G.road.findIndex(r => r === 1), k3 = G.road.findIndex(r => r === 3);
ok(truckSpeed(k3) > truckSpeed(k1) * 1.8, 'avenida mais rápida que trilha (' + truckSpeed(k3).toFixed(1) + ' × ' + truckSpeed(k1).toFixed(1) + ' tiles/s)');
ok(truckSpeed(k3) <= CIV_CAP + 0.01, 'teto visual respeitado (' + truckSpeed(k3).toFixed(1) + ' ≤ ' + CIV_CAP + ')');
const tiles2km = 2000 / TILE_M, gameMin = tiles2km / truckSpeed(G.road.findIndex(r => r === 2)) / 180 * 24 * 60;
ok(gameMin <= 35, '2 km de caminhão numa rua levam ' + gameMin.toFixed(0) + ' min de jogo (antes: horas)');
ok(gameHoursToRealSec(0.25) > 1 && gameHoursToRealSec(0.25) < 3, 'carregar o caminhão leva 15 min de jogo (' + gameHoursToRealSec(0.25).toFixed(1) + ' s reais)');
G.testFast = true; delete G.daySec;

// 2) carregadores: obra leve perto do Palácio recebe material a pé; ninho de metralhadora recebe munição
fresh(802); const p = pal();
const site = place('torre', p.x + 4, p.y + p.h + 3, false);
ok(!!site && !!site.need, 'obra leve (torre) agora é canteiro físico (precisa de material)');
p.store.concrete = 40; syncRes(); const c0 = G.res.concrete; for (let i = 0; i < 6; i++) porterHour();
ok((site.store.concrete || 0) > 0 && G.res.concrete < c0, 'carregadores levaram ' + (site.store.concrete || 0).toFixed(1) + ' t de concreto ao canteiro');
const tw = place('torre', p.x - 4, p.y + p.h + 3, true); tw.store = {};
ok(!(tw.store.ammo > 0), 'torre nova sem munição');
porterHour(); porterHour(); ok((tw.store.ammo || 0) > 0.5, 'munição chegou ao ninho a pé (' + (tw.store.ammo || 0).toFixed(1) + ' t)');
const far = place('torre', p.x + 120, p.y + 120, true); far.store = {}; porterHour(); ok(!(far.store.ammo > 0), 'ninho a 2 km de qualquer armazém não é abastecido a pé');
{ const s2 = place('torre', p.x + 8, p.y + p.h + 6, false); for (const st of G.buildings) if (isStorage(st) && dist(bcx(st), bcy(st), bcx(s2), bcy(s2)) < PORTER_R + 2) takeLocal(st, 'concrete', 1e9);
  const g0 = G.res.concrete; porterHour(); porterHour();
  ok(g0 > 0 && !(s2.store.concrete > 0) && G.res.concrete === g0, 'sem concreto nos armazéns próximos, carregadores não teleportam do estoque distante'); }
const foe = spawnInf('milicia', 1, bcx(far) + 3, bcy(far)); foe.seen0 = true; const m0 = foe.men; updateTowers(5); ok(foe.men === m0, 'torre sem munição não atira');

// 3) falência
fresh(803); G.res.money = -3000; const before = G.res.money; debtDay();
ok(G.res.money < before, 'dívida rende juros (' + Math.round(before) + ' → ' + Math.round(G.res.money) + ')');
ok(!!G.activeEvent && /Credores/.test(G.activeEvent.title), 'credores oferecem empréstimo');
resolveEvent(0); ok(!!G.loan && G.res.money > before, 'empréstimo aceito: +dinheiro, vencimento em 30 dias');
G.loan.due = G.time; G.res.money = -100; debtDay(); ok(!G.loan && G.factions.hanse.rel < 0, 'calote: Hanse rompe');
fresh(804); G.res.money = -999999; for (let i = 0; i < 11 && !G.gameOver; i++) { G.activeEvent = null; debtDay(); }
ok(!!G.gameOver && /Falência/.test(G.gameOver), 'dívida acima do limite por 10 dias: falência do Estado');

// 4) regime só por crise
fresh(805); const r0 = G.laws.regime; setLaw('regime', r0 === 'junta' ? 'democracia' : 'junta');
ok(G.laws.regime === r0, 'regime não muda por decreto');
const jo = Object.keys(LAWS.jornada.opts).find(k => k !== G.laws.jornada); setLaw('jornada', jo); ok(G.laws.jornada === jo, 'demais leis continuam livres');

// 5) obras privadas compram material
fresh(806); for (const f of G.buildings) f.cash = 0; const sb = place('z_barraco', pal().x + 10, pal().y + 10, false);
let money0 = G.res.money; privateSale(sb);
ok(G.res.money === money0, 'sem caixa privado, a obra privada não cria dinheiro do nada');
const firm = G.buildings.find(f => f !== sb); firm.cash = 3000; money0 = G.res.money; privateSale(sb);
ok(G.res.money > money0 && Math.abs((3000 - firm.cash) - (G.res.money - money0)) < 1e-6, 'construção privada paga ao Estado com o caixa das empresas (+' + Math.round(G.res.money - money0) + '₴)');

// 6) carros: combustível e alcance
fresh(807); days(0.6); const st = G.trafficStat || {};
ok(carRateNow() > 0, 'parcela de carros: ' + Math.round(carRateNow() * 100) + '%');
G.res.diesel = 0; ok(carRateNow() < 0.06, 'sem diesel quase ninguém sai de carro');

// 7) parques absorvem poluição
fresh(808); const pk = place('parque', pal().x + 30, pal().y + 30, true);
G.poll.fill(0); const cIdx = pcell(bcx(pk), bcy(pk)); G.poll[cIdx] = 200; pollutionHour(); const withPark = G.poll[cIdx];
removeBuilding(pk, false); G.poll.fill(0); G.poll[cIdx] = 200; pollutionHour(); const noPark = G.poll[cIdx];
ok(withPark < noPark * 0.7, 'parque reduz a poluição na célula (' + withPark + ' × ' + noPark + ')');

// 8) mortes por classe
fresh(809); G.pop.commoners = 9000; G.pop.engineers = 1000; G.pop.scientists = 0; killPop(500);
ok(G.pop.engineers < 1000 && G.pop.engineers > 900, 'engenheiros também morrem (' + (1000 - G.pop.engineers) + ' de 500)');

// 9) sem-teto: refeitório ou fome
fresh(810); G.pop.commoners += 3000; needsHour(1 / 24);
ok((G.hungryHomeless || 0) > 0, 'sem refeitório: ' + Math.round(G.hungryHomeless) + ' sem-teto passam fome');
const pop0 = totalPop(); hungerDay(); ok(totalPop() < pop0, 'fome mata ou expulsa sem-teto');
const rf = place('refeitorio', pal().x - 12, pal().y + 8, true); rf.staff = 1; rf.eff = 1; needsHour(1 / 24);
ok(G.hungryHomeless < G.homeless, 'com refeitório parte dos sem-teto come');

// 10) aeronaves na escala, fuga e tempo tático
ok(AIR.jato.speed < kmhToTps(300), 'jato mais lento na escala do jogo (' + AIR.jato.speed.toFixed(1) + ' t/s)');
fresh(811); G.testFast = false;
const myU = spawnInf('regulares', 0, pal().x, pal().y + 8); orderMove([myU], pal().x + 20, pal().y + 8);
ok(!combatActive(), 'tropa só se deslocando não liga o tempo tático');
fxTracer(0, 0, 1, 1); ok(combatActive(), 'tiro liga o tempo tático');
step(10); ok(!combatActive() || G.units.some(u => u.side === 1 && u.seen0), 'sem tiros por 8 s, o tempo tático desliga');
G.testFast = true;
const raid = { faction: 'bandos', spawned: true, units: [], value0: 1, lost: 1, retreat: true, objective: null };
const U = urbanBox(); const runner = spawnInf('milicia', 1, U.x1 + 30, (U.y0 + U.y1) / 2, { raid }); raid.units.push(runner); runner.home = 'E'; runner.seen0 = false; G.raids.push(raid);
think(runner); ok(!runner.alive && runner.gone, 'inimigo em fuga fora da vista some do mapa');

// 11) bloco B: dificuldade e regras
fresh(812); const st0 = G.res.money; applyRules({ diff: 'facil', raids: false, disasters: false, politics: false });
ok(G.res.money > st0 * 1.4, 'fácil: +50% de recursos iniciais (até a capacidade dos armazéns)');
G.nextRaidDay = 0; G.time = 30; scheduleRaids(); ok(!G.raids.length, 'regra sem ataques: nenhuma incursão agendada');
startCoup('teste'); ok(!G.coup, 'regra sem crises políticas: conspiração não vira golpe');
G.testFast = false; G.allowDisasters = true; const nfl = G.floods.length; G.rain = true; for (let i = 0; i < 200; i++) disasterDay(); ok(G.floods.length === nfl && !(G.disasterLog || []).length, 'regra sem desastres: nada acontece'); G.testFast = true;
fresh(813); applyRules({ diff: 'dificil' }); const c1 = raidComposition('krivoy', 3).reduce((a, c) => a + c.n, 0);
fresh(814); applyRules({ diff: 'facil' }); const c2 = raidComposition('krivoy', 3).reduce((a, c) => a + c.n, 0);
ok(c1 > c2, 'difícil manda incursões maiores (' + c1 + ' × ' + c2 + ' unidades)');
// fim narrado dos personagens
fresh(815); ensureAgents(); G.allowDrama = true; G.time = 6; G.notables = [{ aid: 999999, name: 'Teste Personagem', arc: 'heroina', act: 1, next: 99, log: [], done: false }];
notablesDay(); const nn = G.notables[0]; ok(nn.done && nn.log.length === 1 && !/desapareceu/.test(nn.log[0].text), 'personagem que saiu ganha desfecho narrado: ' + nn.log[0].text);
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
