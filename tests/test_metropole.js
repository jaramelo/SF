// Soberania de Ferro 0.5 "Metrópole": poluição, desastres, trânsito, redes nas ruas, rotatória, paralela, microrrayon.
// Uso: node test_metropole.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'ferramentas2.js', 'terreno.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const run = days => { const t = G.time + days; while (G.time < t) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
initGame(505); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true); ensureMetro();
Object.assign(G.res, { concrete: 9000, steel: 3000, food: 4000, money: 90000, coal: 900, electronics: 200, diesel: 400 });
const pref = G.buildings.find(b => b.type === 'prefeitura');
const mk = (type, x, y, rot) => {
  if (!canPlace(type, x, y, true, rot || 0).ok) { let f = null; for (let r = 1; r < 80 && !f; r++) for (let a = 0; a < 6.28 && !f; a += 0.15) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true, rot || 0).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } }
  for (let j = y - 2; j < y + B[type].h + 2; j++) for (let i = x - 2; i < x + B[type].w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1;
  const b = placeBuilding(type, x, y, false, true, rot || 0); if (!b) return null; b.built = true; b.progress = 1; b.need = null; G.dirtyB = true; return b; };
const reveal = (x0, y0, x1, y1) => { for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) if (inb(x, y)) G.explored[idx(x, y)] = 1; };
// campo livre longe do centro
let FX = null, FY = null;
for (let r = 40; r < 200 && FX === null; r += 4) for (let a = 0; a < 6.28 && FX === null; a += 0.25) {
  const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); let free = true;
  for (let j = -22; j <= 22 && free; j++) for (let i = -22; i <= 22 && free; i++) { if (!inb(x + i, y + j)) { free = false; break; } const k = idx(x + i, y + j); if (G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER) free = false; }
  if (free) { FX = x; FY = y; }
}
ok(FX !== null, 'campo livre de 44×44 tiles: ' + FX + ',' + FY); reveal(FX - 22, FY - 22, FX + 22, FY + 22);

// 1) poluição: termelétrica a carvão suja o ar e piora a satisfação de quem mora ao lado
G.research.done.filtros = false; // mede a usina sem filtros de chaminé
const plant = mk('termeletrica', FX - 4, FY - 4); plant.eff = plant.lastEff = 1;
for (let i = 0; i < 48; i++) { plant.eff = plant.lastEff = 1; pollutionHour(); }
const near = pollAt(bcx(plant), bcy(plant)), far = pollAt(bcx(plant) + 60, bcy(plant) + 60);
ok(near > 60 && far < near / 4, 'poluição concentrada junto à usina (' + near + ') e baixa a 1 km (' + far + ')');
const home = mk('bloco', Math.floor(bcx(plant)) + 4, Math.floor(bcy(plant)), 0);
ok(pollPenalty(home) > 5, 'moradia ao lado da usina perde ' + pollPenalty(home).toFixed(0) + ' pontos de satisfação');
home.residents = 250; home.sat = 70; const s0 = home.sat; for (let i = 0; i < 24; i++) pollutionSat();
ok(home.sat < s0 - 5, 'satisfação cai com o smog (' + s0 + ' → ' + home.sat.toFixed(0) + ')');
const h0 = G.soc.health; pollutionDay(); ok(G.pollExpo > 0, 'exposição média registrada (' + (G.pollExpo * 100).toFixed(0) + '%)');
G.poll.fill(0); G.rain = true; for (let i = 0; i < 6; i++) pollutionHour(); G.rain = false;

// 2) desastres
G.allowDisasters = true;
const bs0 = G.buildings.filter(b => b.built).length;
const q = earthquake(7.0, bcx(pref), bcy(pref));
ok(q.dmg > 0, 'terremoto 7,0 no centro avaria ' + q.dmg + ' prédios (' + q.fell + ' desabaram)');
ok(G.buildings.includes(pref), 'o Palácio resiste');
const chem = mk('quimico', FX + 8, FY + 8); chem.staff = 1; const p0 = pollAt(bcx(chem), bcy(chem)), c0 = G.pop.commoners;
industrialAccident(chem);
ok(pollAt(bcx(chem), bcy(chem)) > p0 + 100, 'acidente químico solta nuvem tóxica');
ok(G.pop.commoners < c0, 'acidente mata operários');
// enchente: só fora dos diques
const nf = floodDisaster(true);
ok(nf > 0 && G.floods.length === nf, 'enchente alaga ' + nf + ' tiles junto ao rio');
// a água segue o relevo: nada alagado acima do nível máximo da cheia
const maxW = (() => { let m = 0; for (let k = 0; k < MAP_W * MAP_H; k++) if (G.terrain[k] === T.WATER && G.height[k] > m) m = G.height[k]; return m; })();
ok(G.floods.every(f => G.height[f.k] <= maxW + 13), 'tiles alagados ficam abaixo do nível da cheia (relevo)');
const firstSet = new Set(G.floods.map(f => f.k));
const fk = G.floods[0].k, fx = fk % MAP_W, fy = (fk / MAP_W) | 0;
G.floods = [];
const lev = mk('dique', fx, fy); ok(!!lev && B.dique.levee && isLevee(idx(lev.x, lev.y)), 'dique construído na margem conta como barreira');
const nf2 = floodDisaster(true); ok(nf2 > 0, 'um dique isolado não segura o rio (' + nf2 + ' tiles alagados mesmo assim)');
G.floods = [];
// margem inteira fechada (toda a orla seca encostada na água vira dique): nada alaga
const bank = new Set(); for (let k = 0; k < MAP_W * MAP_H; k++) { if (G.terrain[k] === T.WATER) continue; const x = k % MAP_W, y = (k / MAP_W) | 0; if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inb(x + dx, y + dy) && G.terrain[idx(x + dx, y + dy)] === T.WATER)) bank.add(k); }
const isL0 = isLevee; isLevee = k => bank.has(k) || isL0(k);
const nf3 = floodDisaster(true); ok(nf3 === 0, 'margem toda fechada por diques: nenhum tile alagado (' + nf3 + ')');
const gap = [...bank].filter(k => firstSet.has(k)).sort((a, b) => G.height[a] - G.height[b])[0]; bank.delete(gap);
const r0 = rng; rng = () => 0.99; const nf4 = floodDisaster(true); rng = r0; // cheia máxima ok(nf4 > 0 && G.floods.some(f => f.k === gap), 'uma brecha no ponto mais baixo deixa a água entrar (' + nf4 + ' tiles)');
isLevee = isL0;
G.floods = []; G.allowDisasters = false;
run(4); ok(G.floods.length === 0, 'disasterDay não sorteia desastres nos testes antigos (testFast)');

// 3) redes ao longo das ruas
G.autoNets = { power: true, water: true, heat: true };
const r1 = addStreet([FX - 20.5, FY + 15.5], [FX + 10.5, FY + 15.5], null, 'rua', {});
let pw = 0, wt = 0, ht = 0; for (let x = FX - 20; x <= FX + 10; x++) { const k = idx(x, FY + 15); pw += G.nets.power[k]; wt += G.nets.water[k]; ht += G.nets.heat[k]; }
ok(r1.ok && pw >= 28 && wt >= 28 && ht >= 28, 'rua nova recebe energia, água e calor automaticamente (' + pw + '/' + wt + '/calor ' + ht + ')');
G.autoNets = {};
const est = netsAlongCost(['heat']); ok(est.tiles > 0, 'orçamento de calor nas ruas existentes: ' + est.tiles + ' tiles');

// 4) rotatória num cruzamento
addStreet([FX - 15.5, FY - 18.5], [FX - 15.5, FY - 4.5], null, 'rua', { free: true });
addStreet([FX - 22.5, FY - 11.5], [FX - 8.5, FY - 11.5], null, 'rua', { free: true });
const segs0 = G.streets.segs.length;
const rb = buildRoundabout(FX - 15.5, FY - 11.5, 'rua', { free: true });
ok(rb.ok, 'rotatória construída' + (rb.ok ? ' (raio ' + (rb.R * TILE_M).toFixed(0) + ' m, ' + rb.removed + ' trechos internos removidos)' : ': ' + rb.why));
ok(!G.streets.nodes.some(n => dist(n.x, n.y, FX - 15.5, FY - 11.5) < 0.5), 'o cruzamento central sumiu (anel no lugar)');
const ringNodes = G.streets.nodes.filter(n => Math.abs(dist(n.x, n.y, FX - 15.5, FY - 11.5) - rb.R) < 0.4).length;
ok(ringNodes >= 4, 'anel tem ' + ringNodes + ' nós (4 entradas + arcos)');
const pa = roadPath(idx(FX - 22, FY - 12), idx(FX - 9, FY - 12)); ok(!!pa, 'dá para atravessar pela rotatória');

// 5) rua paralela
const base = G.streets.segs.find(s => s.pts.some(p => Math.abs(p[1] - (FY + 15.5)) < 0.01));
const nseg = G.streets.segs.length, pr = buildParallel(base, 1, 4, { free: true });
ok(pr.ok && G.streets.segs.length > nseg, 'paralela criada');
ok(pr.ok && pr.pts.every(p => Math.abs(Math.abs(p[1] - (FY + 15.5)) - 4) < 0.05), 'paralela a 4 tiles (64 m) da original');

// 6) microrrayon em planta
const m = planMicrorrayon(FX + 2, FY - 20, FX + 21, FY - 3);
ok(m.ok && m.blocks >= 4, 'microrrayon planejado: ' + m.blocks + ' blocos, ' + m.streets + ' vias, ' + (m.extras || []).join(', '));
ok(G.plans.b.filter(p => p.type === 'bloco').every(p => [0, 1, 2, 3].includes(p.rot)), 'blocos com rotação de fachada');
const mBad = planMicrorrayon(FX, FY, FX + 5, FY + 5); ok(!mBad.ok, 'área pequena recusada: ' + mBad.why);
G.plans.b = []; G.plans.s = [];

// 7) trânsito: muitos operários numa rua estreita congestionam e atrasam caminhões
const homes = [], jobs = [];
addStreet([FX - 20.5, FY + 20.5], [FX + 20.5, FY + 20.5], null, 'trilha', { free: true });
for (let i = 0; i < 4; i++) { const h = mk('bloco', FX - 19 + i * 5, FY + 21, 0); if (h) { h.residents = 250; homes.push(h); } }
for (let i = 0; i < 2; i++) { const j = mk('municao', FX + 8 + i * 5, FY + 21, 0); if (j) { j.staff = 1; jobs.push(j); } }
G.labor.used = 3000; G.res.diesel = 400; G.time = Math.floor(G.time) + 7.5 / 24;
G._od = []; for (const h of homes) for (const j of jobs) G._od.push({ a: accessTile(h), b: accessTile(j), w: 250, job: j.id }); G._odDay = Math.floor(G.time); G._odVer = G.roadVer;
trafficHour();
ok((G.trafficStat.trips || 0) > 50, 'hora do rush: ' + G.trafficStat.trips + ' carros/h (' + Math.round(G.trafficStat.carRate * 100) + '% de carro)');
ok(G._tPaths.length > 0 && G.trafficStat.worst > 1, 'trilha de terra congestiona (pior trecho ' + G.trafficStat.worst.toFixed(1) + '× a capacidade)');
let jk = -1, jc = 0; for (const t of G._tPaths) for (const k of t.path) if (congestion(k) > jc) { jc = congestion(k); jk = k; }
const vSlow = truckSpeed(jk), saved = TRAF[jk]; TRAF[jk] = 0; const vFree = truckSpeed(jk); TRAF[jk] = saved;
ok(vSlow < vFree * 0.6, 'caminhão no engarrafamento: ' + (vSlow / vFree * 100).toFixed(0) + '% da velocidade livre');
ok(jobs.some(j => j.traffPen > 0), 'fábrica com operários atrasados pelo trânsito (pen ' + Math.max(...jobs.map(j => j.traffPen || 0)).toFixed(2) + ')');
G.time = Math.floor(G.time) + 3 / 24; G._odDay = Math.floor(G.time); trafficHour(); ok(G.trafficStat.trips < 50, 'madrugada quase sem carros (' + G.trafficStat.trips + ')');

// 8) save: grade de poluição compacta
const packed = packTA(G.poll), un = unpackTA(packed, Uint8Array); ok(un.length === G.poll.length && un.every((v, i) => v === G.poll[i]), 'poluição ida e volta no save (' + JSON.stringify(packed).length + ' bytes)');
// 9) mortes: todas as classes podem morrer e o total devolvido é o que de fato morreu
Object.assign(G.pop, { commoners: 900, engineers: 50, scientists: 20, elite: 30 });
let kp0 = totalPop(), kd = killPop(500); ok(kp0 - totalPop() === kd && kd === 500, 'killPop tira exatamente o que devolve (' + kd + ')');
Object.assign(G.pop, { commoners: 0, engineers: 0, scientists: 0, elite: 200 }); kd = 0; for (let i = 0; i < 20; i++) kd += killPop(5);
ok(kd > 0 && G.pop.elite === 200 - kd, 'elite também morre (' + kd + ')');
Object.assign(G.pop, { commoners: 3, engineers: 0, scientists: 0, elite: 0 }); ok(killPop(50) === 3 && G.pop.commoners === 0, 'sem gente, não conta mortos inexistentes');
// determinismo: o tráfego não pode depender do cache de rotas que os moradores visuais enchem (PvP lockstep)
{ const runT = warm => { G.time = Math.floor(G.time) + 7.5 / 24; G._od = []; for (const h of homes) for (const j of jobs) G._od.push({ a: accessTile(h), b: accessTile(j), w: 250, job: j.id }); G._odDay = Math.floor(G.time); G._odVer = G.roadVer;
    RCACHE.clear(); if (warm) roadPath(G._od[0].a, G._od[0].b); const r0 = rng; let seed = 5; rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); trafficHour(); rng = r0; return G._tPaths.map(t => t.path.length + ':' + t.w.toFixed(3)).join(',') + '|' + jobs.map(j => (j.traffPen || 0).toFixed(3)).join(','); };
  ok(runT(false) === runT(true), 'tráfego igual com o cache de rotas vazio ou cheio'); }
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
