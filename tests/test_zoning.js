const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const run = days => { const t = G.time + days; while (G.time < t) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
initGame(91); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
G.res.concrete = 3000; G.res.steel = 800; G.res.food = 3000; G.res.money = 50000;
const pref = G.buildings.find(b => b.type === 'prefeitura');
const free = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { if (!inb(x, y)) return false; const k = idx(x, y); if (G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER || G.terrain[k] === T.RUBBLE || G.terrain[k] === T.FOREST || G.rail[k]) return false; } return true; };
let A = null;
for (let r = 8; r < 60 && !A; r += 2) for (let a = 0; a < 6.28 && !A; a += 0.25) { const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); if (free(x, y, 22, 14)) A = [x, y]; }
ok(!!A, 'área livre perto da prefeitura: ' + A);
const [ax, ay] = A;
for (let y = ay - 3; y < ay + 17; y++) for (let x = ax - 3; x < ax + 25; x++) if (inb(x, y)) G.explored[idx(x, y)] = 1;
// liga a área à malha existente
const near = (() => { let best = null, bd = 1e9; for (const n of G.streets.nodes) { const d = Math.hypot(n.x - ax, n.y - ay); if (d < bd) { bd = d; best = n; } } return best; })();
const g = streetGrid(ax + 0.5, ay + 0.5, ax + 20.5, ay + 12.5, 10, 6, 'rua', { free: true });
ok(g.ok, 'grade de quadras construída');
const link = addStreet([near.x, near.y], [ax + 0.5, ay + 0.5], null, 'trilha', { free: true });
ok(roadPath(idx(ax, ay), idx(Math.floor(near.x), Math.floor(near.y))) !== null || link.ok, 'bairro ligado à cidade');
// zoneia
let cells = 0;
for (let y = ay + 1; y < ay + 12; y += 1.5) for (let x = ax + 1; x < ax + 20; x += 1.5) cells += paintZone(x, y, 2, 3);
for (let x = ax + 2; x < ax + 9; x += 1.5) paintZone(x, ay + 6.5, 4, 2);
ok(cells > 200, 'zonas pintadas: ' + cells + ' células');
// demanda: gente sem casa
{ const cap = G.buildings.filter(b => b.built && B[b.type].housing).reduce((s, b) => s + B[b.type].housing, 0); G.pop.commoners += Math.max(600, cap - totalPop() + 600); } run(1); // a cidade inicial maior já tem moradia sobrando // a cidade inicial maior já tem moradia sobrando
const d0 = zoneDemand();
ok(d0.res > 30, 'demanda residencial com sem-teto: ' + d0.res.toFixed(0));
const conc0 = G.res.concrete;
run(12);
const zb = G.buildings.filter(b => b.zone);
ok(zb.length >= 6, 'prédios nasceram nas zonas: ' + zb.length + ' (' + Array.from(new Set(zb.map(b => b.type))).join(', ') + ')');
ok(zb.filter(b => b.built).length >= 3, 'autoconstrução concluída: ' + zb.filter(b => b.built).length);
ok(G.res.concrete < conc0, 'materiais saíram do estoque da cidade (' + (conc0 - G.res.concrete).toFixed(1) + ' t concreto)');
ok(zb.every(b => accessTile(b) >= 0), 'todos os lotes têm acesso viário');
// quintais: nenhum prédio de zona encosta em outro
let touching = 0; for (const a of zb) for (const b of zb) if (a !== b) { const ax0 = a.px, ay0 = a.py, bx0 = b.px, by0 = b.py; if (ax0 < bx0 + b.w + 0.5 && bx0 < ax0 + a.w + 0.5 && ay0 < by0 + b.h + 0.5 && by0 < ay0 + a.h + 0.5) touching++; }
ok(touching === 0, 'lotes respeitam quintal/recuo de 4 m');
ok(new Set(zb.map(b => b.var)).size > 1, 'variantes visuais distintas');
// ritmo lento: sem demanda, nada nasce
G.pop.commoners = Math.max(100, G.cov.housingCap - 400);
const n1 = G.buildings.filter(b => b.zone).length; run(5);
ok(G.buildings.filter(b => b.zone).length - n1 <= 12, 'sem demanda o ritmo é lento (' + (G.buildings.filter(b => b.zone).length - n1) + ' em 5 dias, vs 37 em 12 com demanda)');
// evolução: satisfação alta sustentada
const h0 = G.buildings.find(b => b.zone && b.built && b.level === 0);
const lv0 = h0.type;
h0.sat = 95; zoneQuality = b => (b === h0 || b.id === h0.id) ? 95 : 40; G.zdem.res = 50;
const _zd = zoneDemand; zoneDemand = () => G.zdem = { res: 50, com: 0, ind: 0, agr: 0 };
h0.up = 200; zoningDay();
const up = G.buildings.find(b => b.zone && b.level === 1 && b.px === h0.px && b.py === h0.py) || G.buildings.find(b => b.zone && b.level === 1);
ok(!!up && up.type === ladder(2)[1], 'evolução: ' + B[lv0].name + ' → ' + (up && B[up.type].name));
// decadência
up.built = true; up.progress = 1; up.need = null; up.level = 1;
zoneQuality = b => b.id === up.id ? 10 : 40; up.down = 200; zoningDay();
const down = G.buildings.find(b => b.zone && b.px === up.px && b.py === up.py);
ok(down && down.level === 0 && down.built, 'decadência: volta a ' + (down && B[down.type].name));
down.down = 500; zoningDay();
ok(!G.buildings.includes(down) && G.terrain[idx(down.x, down.y)] === T.RUBBLE, 'abandono prolongado vira ruína');
zoneQuality = b => 50; zoneDemand = _zd;
// distritos
const D = newDistrict(); D.name = 'Vila Operária';
paintDistrict(ax + 10, ay + 6, D.id, 30);
const st = districtStats()[D.id];
ok(st.tiles > 100 && st.zoned > 0, 'distrito pintado: ' + st.tiles + ' tiles, ' + st.zoned + ' prédios de zona, ' + st.pop + ' moradores');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
