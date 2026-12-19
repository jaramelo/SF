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
initGame(21); G.testFast = true; rebuildUID();
ok(!!G.region && Object.keys(G.region.nodes).length === 15, 'região inicializada (15 locais)');
// diplomacia
G.factions.hanse.rel = 40; proposeTreaty('hanse', 'trade');
ok(G.region.diplo.hanse.trade, 'acordo comercial aceito com boa relação');
G.factions.bandos.rel = -40; proposeTreaty('bandos', 'alliance');
ok(!G.region.diplo.bandos.alliance, 'aliança recusada com relação ruim');
G.factions.krivoy.rel = 30; proposeTreaty('krivoy', 'nap');
ok(regionBlocksRaid('krivoy'), 'pacto de não agressão bloqueia ataques de Krivoy');
// comércio usa estoques
const st0 = G.region.fac.hanse.stocks.electronics; G.res.money += 5000;
doTrade('hanse', 'electronics', true);
ok(G.region.fac.hanse.stocks.electronics < st0, 'compra reduz o estoque da facção');
toggleEmbargo('rionegro'); const m0 = G.res.money; doTrade('rionegro', 'explosives', true);
ok(G.res.money === m0, 'embargo bloqueia o comércio');
// espionagem
G.res.money += 2000; recruitAgent(); recruitAgent();
startMission('recon', 'minaTung');
// expedição: reforça o exército e ataca a Mina de Tungstênio (independente)
for (let i = 0; i < 3; i++) spawnVehicle(G.blueprints[2], 0, 125 + i * 2, 95);
for (let i = 0; i < 3; i++) spawnInf('regulares', 0, 126 + i, 97);
G.res.diesel += 200; G.res.ammo += 200; G.res.food += 200;
const ids = G.units.filter(u => u.side === 0 && u.alive).map(u => u.id);
const nUnits0 = ids.length;
const err = sendExpedition(ids, 'minaTung');
ok(!err && G.region.exped.length === 1 && G.units.filter(u => u.side === 0).length === 0, 'expedição partiu e as unidades saíram do mapa da cidade ' + (err || ''));
const day0 = G.time;
run(40);
ok(G.region.nodes.minaTung.owner === 'player', 'Mina de Tungstênio conquistada (dono: ' + G.region.nodes.minaTung.owner + ')');
ok(G.region.exped.length === 0 && G.units.filter(u => u.side === 0).length > 0, 'sobreviventes voltaram ao mapa (' + G.units.filter(u => u.side === 0).length + '/' + nUnits0 + ')');
ok(G.region.nodes.minaTung.reconUntil > day0 || G.region.spies.agents < 2, 'missão de reconhecimento resolvida');
// simulação longa: economia e guerras entre facções
run(80);
const changes = G.region.news.filter(n => /tomou|COLAPSOU|rebelou/.test(n.msg)).length;
console.log('   notícias de guerra:', changes, '| força das facções:', FAC_IDS.map(f => f + ' ' + Math.round(G.factions[f].strength * 100) + '%').join(', '));
console.log('   estoques Krivoy:', JSON.stringify(Object.fromEntries(Object.entries(G.region.fac.krivoy.stocks).map(([k, v]) => [k, Math.round(v)]))));
ok(FAC_IDS.every(f => isFinite(G.factions[f].strength)), 'forças das facções numéricas');
ok(G.caravans !== undefined, 'produção regional gera caravanas (' + G.caravans.length + ' em trânsito)');
// save
const data = JSON.parse(JSON.stringify({ region: G.region }));
ok(data.region.nodes.minaTung.owner === 'player', 'estado regional serializável');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
