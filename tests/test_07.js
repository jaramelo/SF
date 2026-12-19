// Soberania de Ferro 0.7 — guerra, leis, crimes, pesquisa e sociedade.
// Uso: node test_07.js ..\soberania-de-ferro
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
const fresh = (seed, mode) => { initGame(seed, mode); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro(); Object.assign(G.res, { money: 90000, steel: 3000, concrete: 3000, food: 5000, ammo: 800, diesel: 800, medicine: 200 }); };
const pal = () => G.buildings.find(b => b.type === 'prefeitura');
const mk = (type, x, y) => { if (!canPlace(type, x, y, true).ok) { let f = null; for (let r = 1; r < 80 && !f; r++) for (let a = 0; a < 6.28 && !f; a += 0.15) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } } for (let j = y - 3; j < y + 8; j++) for (let i = x - 3; i < x + 8; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1; const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; b.need = null; b.staff = 1; b.eff = 1; } return b; };

// ===== GUERRA =====
// tripulações
fresh(701);
const v1 = spawnVehicle(G.blueprints[0], 0, pal().x + 5, pal().y + 8);
ok(v1.novice === true, 'sem Escola de Blindados o blindado sai com tripulação novata');
const school = mk('escolaBlindados', pal().x + 8, pal().y + 10);
const v2 = spawnVehicle(G.blueprints[0], 0, pal().x + 6, pal().y + 9);
ok(v2.novice === false && v2.vet >= 1, 'com a escola funcionando sai veterano');
const foe = spawnInf('milicia', 1, v1.x + 3, v1.y); const w = v1.weapons[0], wd = WEAPONS[w.id];
const pN = hitChance(v1, w, wd, foe, 3), pV = hitChance(v2, w, wd, foe, 3);
ok(pN < pV, 'novatos acertam menos (' + pN.toFixed(2) + ' × ' + pV.toFixed(2) + ')');
v1.x = bcx(school) + 4; v1.y = bcy(school) + 4; for (let i = 0; i < 3; i++) crewDay();
ok(!v1.novice, 'três dias perto da escola formam a tripulação');
const v3 = spawnVehicle(G.blueprints[0], 0, pal().x + 120, pal().y + 120); v3.kills = 2; crewDay(); ok(!v3.novice, 'dois abates em combate também formam veteranos');
// polícia contra gangues
fresh(702);
const ps = G.buildings.find(b => B[b.type].police && b.built) || mk('policia', pal().x + 10, pal().y - 8) || mk(Object.keys(B).find(k => B[k].police), pal().x + 10, pal().y - 8);
if (ps) { ps.staff = 1; ps.eff = 1; }
ok(!!ps, 'distrito policial disponível');
G.buildings.push(Object.assign({}, pal(), { id: 888888, type: 'favela', x: pal().x - 30, y: pal().y, w: 1, h: 1, built: true })); rebuildBIDX();
G.forceRaid = 'gangues'; G.nextRaidDay = 0; scheduleRaids(); const rg = G.raids[G.raids.length - 1]; spawnRaid(rg);
const cops = G.units.filter(u => u.police && u.alive);
ok(cops.length >= 2, 'gangue nas ruas: ' + cops.length + ' esquadrões da polícia de choque saem');
ok(cops.every(u => u.order && u.order.type === 'amove'), 'polícia avança atacando rumo à gangue');
ok(dispatchPolice(rg) === 0, 'delegacia com esquadrões na rua não gera policiais de novo');
ok(dispatchPolice({ faction: 'gangues', units: [{ x: bcx(ps) + POLICE_R + 40, y: bcy(ps) }] }) === 0 || G.units.filter(u => u.police && u.alive).length === cops.length, 'delegacia longe do tumulto não responde');
for (const u of rg.units) u.alive = false; rg.units = []; rg.done = true;
for (const u of cops) { u.x = bcx(ps); u.y = ps.y + ps.h + 0.6; }
step(1); ok(!G.units.some(u => u.police && u.alive), 'sem gangue, a polícia volta ao distrito e sai do mapa');
ok(INF.policia.hidden === true, 'polícia de choque marcada como oculta no recrutamento');
// líderes das facções
fresh(703); for (const f of FAC_IDS) leader(f);
ok(Object.keys(G.leaders).length >= 5 && G.leaders.krivoy.name && G.leaders.krivoy.traits.length >= 1, 'líderes: ' + G.leaders.krivoy.title + ' ' + G.leaders.krivoy.name + ' (' + G.leaders.krivoy.traits.map(t => LEADER_TRAITS[t]).join(', ') + ')');
G.leaders.hanse.traits = ['mercador']; const pm = tradePrice('hanse', 'electronics', true); G.leaders.hanse.traits = ['ganancioso']; const pg = tradePrice('hanse', 'electronics', true);
ok(pm != null && pg != null && pm < pg, 'mercador vende mais barato que ganancioso (' + Math.round(pm) + ' × ' + Math.round(pg) + ')');
G.leaders.krivoy.since = G.time - 100; let changed = false; const n0 = G.leaders.krivoy.name; for (let i = 0; i < 600 && !changed; i++) { leadersDay(); changed = G.leaders.krivoy.name !== n0; }
ok(changed, 'líderes caem e são substituídos com o tempo');
// caravanas emboscadas
fresh(704); G.factions.bandos.rel = -90; G.caravans = []; let lost = 0;
for (let i = 0; i < 200; i++) G.caravans.push({ fid: 'hanse', k: 'steel', q: 10, post: -1, x0: 0, y0: 0, t0: 0, arrive: 0 });
G.res.steel = 0; const s0 = G.res.steel; caravansHour(); lost = 200 - G.caravans.length - Math.round((G.res.steel - s0) / 10);
ok(G.caravans.length === 0, 'todas as caravanas chegaram ou foram atacadas');
const amb = G.log.filter(l => /emboscada na estrada/.test(l.msg)).length;
ok(amb >= 4 && amb <= 40, 'parte das caravanas foi emboscada na estrada (' + amb + ' de 200, risco ~9%)');

// ===== LEIS =====
fresh(705);
G.laws.religiao = 'tolerancia'; ok(relConflictMult() === 0.5, 'tolerância: brigas religiosas pela metade');
G.laws.religiao = 'oficial'; ok(relConflictMult() > 1, 'religião oficial: mais atrito com as minorias');
const ig0 = G.politics.blocs.igreja.approval; G.laws.religiao = 'ateismo'; lawsDay(); ok(G.politics.blocs.igreja.approval < ig0, 'ateísmo de Estado irrita a igreja');
G.laws.seguranca = 'rigorosa'; ok(accidentMult() < 0.5 && lawMods().prod < 1.01, 'inspeção rigorosa: menos acidentes e menos produção');
G.laws.seguranca = 'minima'; ok(accidentMult() === 2, 'normas mínimas: acidentes dobram');
G.laws.penal = 'trabalho'; G.pop.prisoners = 100; const h0 = G.factions.hanse.rel; lawsDay(); ok(G.factions.hanse.rel < h0, 'trabalho forçado custa relações diplomáticas');
fresh(706); G.laws.regime = 'junta'; G.laws.penal = 'sumario'; G.laws.fiscal = 'confisco';
const e0 = G.pop.engineers, c0 = G.soc.corruption; for (let i = 0; i < 60; i++) lawsDay();
ok(authIndex() >= 3 && G.pop.engineers < e0 && G.soc.corruption > c0, 'ditadura tem custos ocultos: fuga de cérebros (' + (e0 - G.pop.engineers) + ') e corrupção crescente');

// ===== CRIMES =====
fresh(707); G.crime = { total: 80 };
const gHigh = gangPressure(); const pol = G.buildings.filter(b => B[b.type].police && b.built); ok(gHigh > 0, 'crime alto aumenta a pressão das gangues (' + gHigh.toFixed(2) + ')');
G.crime = { total: 0 }; ok(gangPressure() <= 0 || pol.length === 0, 'crime zero e polícia nas ruas: gangues sem fôlego');
const bm0 = G.soc.blackMarket; borderDay(); const noPost = !G.buildings.some(b => b.built && B[b.type].border);
ok(noPost ? G.soc.blackMarket > bm0 : G.soc.blackMarket < bm0, 'fronteira ' + (noPost ? 'aberta aumenta' : 'com posto reduz') + ' o contrabando');

// ===== PESQUISA =====
fresh(708); ok(Object.keys(TECHS()).length >= 32, 'árvore com ' + Object.keys(TECHS()).length + ' tecnologias');
const plant = G.buildings.find(b => B[b.type].gen && B[b.type].in && B[b.type].in.coal) || mk('termeletrica', pal().x + 20, pal().y + 20);
G.research.done.filtros = false; const em0 = pollEmission(plant, B[plant.type]); G.research.done.filtros = true; ok(pollEmission(plant, B[plant.type]) < em0 * 0.7, 'filtros de chaminé cortam a poluição');
G.research.done.logistica = false; const t0 = civTps(50); G.research.done.logistica = true; ok(civTps(50) > t0 * 1.1, 'logística científica acelera os veículos');
const inst = mk('instituto', pal().x - 20, pal().y + 14); G.pop.scientists = 0; const r0 = researchRate(); G.pop.scientists = 20; ok(researchRate() > r0 * 3, 'pesquisa depende dos cientistas (' + r0.toFixed(1) + ' → ' + researchRate().toFixed(1) + ')');
G.research.done.medicina2 = true; G.pop.commoners = 10000; G._disease = true; const k0 = G.pop.commoners; killPop(100); G._disease = false; ok(k0 - G.pop.commoners <= 55, 'medicina corta pela metade as mortes por doença');
G.allowDisasters = true; mk('defesaCivil', pal().x + 14, pal().y - 14).staff = 1; const q = earthquake(7.2, bcx(pal()), bcy(pal())); ok(q && q.M < 7.2, 'antissísmica reduz a força efetiva do terremoto (' + q.M.toFixed(1) + ')');

// ===== SOCIEDADE =====
fresh(709, 'zero');
const good = mk('bloco', pal().x + 12, pal().y + 10), bad = mk('bloco', pal().x - 14, pal().y + 10); good.sat = 90; good.condition = 100; bad.sat = 15; bad.condition = 30;
const pop0 = totalPop(), HF = housingFill(B.bloco.housing * 1.2);
ok((HF.get(good.id) || 0) > (HF.get(bad.id) || 0), 'moradores escolhem o melhor bloco primeiro (' + (HF.get(good.id) || 0).toFixed(2) + ' × ' + (HF.get(bad.id) || 0).toFixed(2) + ')');
G.laws.moradia = 'fila'; const HF2 = housingFill(B.bloco.housing * 1.2); ok(HF2.get(bad.id) > HF.get(bad.id) - 0.001, 'na fila estatal a escolha pesa menos');
const hosp = mk('hospital', pal().x + 25, pal().y - 10); hosp._loadPrev = 30000; ok(svcCapFactor(hosp, 'health') < 0.5, 'hospital lotado atende pior (' + svcCapFactor(hosp, 'health').toFixed(2) + ')');
hosp._loadPrev = 500; ok(svcCapFactor(hosp, 'health') === 1, 'hospital com folga atende normal');
G.demo = null; G.pop.commoners = 5000; const b0 = G.hist.births || 0; for (let i = 0; i < 60; i++) demoDay();
ok(G.demo && Math.abs(G.demo.c + G.demo.a + G.demo.i - 1) < 0.001 && (G.hist.births || 0) > b0, 'pirâmide etária: ' + Math.round(G.demo.c * 100) + '% crianças, ' + Math.round(G.demo.a * 100) + '% adultos, ' + Math.round(G.demo.i * 100) + '% idosos; ' + ((G.hist.births || 0) - b0) + ' nascimentos');
G.demo.a = 0.5; const lab = lawMods().labor; G.demo.a = 0.62; ok(lab < lawMods().labor, 'menos adultos = menos mão de obra');
ensureAgents(); const park = mk('parque', pal().x - 10, pal().y - 10); assignServices(); ok(G.agents.some(a => a.leis), 'moradores adotam um lugar de lazer (' + G.agents.filter(a => a.leis).length + ')');
const ag = G.agents.find(a => a.leis && a.ageG === 'a'); if (ag) { const dws = Math.floor(G.time) % 7; G.time += (6 - dws + 7) % 7; ok(desired(ag, 15) === ag.leis, 'domingo à tarde o morador vai ao lazer'); }
// derrotas
fresh(710); G.allowDefeats = true; G.hist.peakPop = 5000; G.time = 20; G.pop.commoners = 30; G.pop.engineers = 0; defeatsDay(); ok(/Êxodo/.test(G.gameOver || ''), 'cidade esvaziada: fim por êxodo');
fresh(711); G.allowDefeats = true; G.lastFoodRatio = 0.1; for (let i = 0; i < 12; i++) defeatsDay(); ok(/fome/.test(G.gameOver || ''), 'doze dias de fome: colapso');
fresh(712); G.allowDefeats = true; removeBuilding(pal(), false); defeatsDay(); ok(/Palácio caiu/.test(G.gameOver || ''), 'sem Palácio, fim de jogo');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
