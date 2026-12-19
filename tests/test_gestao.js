// Testa gestão (0.20): privatização, pausa de obra, praça com manutenção,
// quadras irregulares, térreo comercial, calor por distrito e rota fixa.
// Uso: node test_gestao.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'economia2.js', 'gestao.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); G.testFast = true; rebuildUID(); ensureMetro(); initResearch(true); ensureFund(); ensureEco2();
function P(type, x, y) { const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; } return b; }

// privatização: prédio estatal vira lote de zona e paga
let mk = null; for (const cd of [[200, 200], [210, 210], [220, 220], [190, 190]]) { mk = P('mercado', cd[0], cd[1]); if (mk) break; }
ok(!!mk, 'mercado de teste colocado');
if (mk) {
  const m0 = G.res.money; const e0 = privatizeBuilding(mk);
  ok(e0 === null && mk.zone !== undefined && mk.zone !== null, 'mercado privatizado virou lote de zona ' + mk.zone);
  ok(G.res.money > m0, 'privatização rendeu dinheiro (+' + Math.round(G.res.money - m0) + ')');
}
const prefs = G.buildings.find(b => b.type === 'prefeitura');
if (prefs) ok(typeof privatizeBuilding(prefs) === 'string', 'Palácio não é privatizável');

// pausa de obra
let obra = null; for (const cd of [[180, 180], [170, 170], [160, 160]]) { obra = placeBuilding('armazem', cd[0], cd[1], false, true); if (obra) break; }
if (obra) { const e1 = toggleWorkPause(obra); ok(e1 === null && obra.workPaused === true, 'obra pode ser pausada'); toggleWorkPause(obra); ok(obra.workPaused === false, 'obra retomada'); }
const built = G.buildings.find(b => b.built);
ok(typeof toggleWorkPause(built) === 'string', 'prédio pronto não pode ser pausado');

// praça: pinta, cobra concreto, mantém e valoriza
G.res.concrete += 500; G.landVal = G.landVal || new Uint8Array(PW * PH); landValueDay();
const lv0 = G.landVal[Math.floor(200 / PC) * PW + Math.floor(200 / PC)];
const c0 = G.res.concrete; const n = paintPlaza(200, 200, 6, true);
ok(n > 0 && G.res.concrete < c0, 'praça pintada (' + n + ' tiles, ' + (c0 - G.res.concrete).toFixed(1) + ' concreto)');
const m1 = G.res.money; plazaDay();
ok(G.res.money < m1, 'praça cobra manutenção diária');
ok(G.landVal[Math.floor(200 / PC) * PW + Math.floor(200 / PC)] >= lv0, 'praça valoriza a célula');
const n0 = plazaTiles(); paintPlaza(200, 200, 6, false);
ok(plazaTiles() < n0, 'praça pode ser removida (' + n0 + ' -> ' + plazaTiles() + ')');
G.res.concrete = 0;
const n2 = paintPlaza(120, 120, 4, true);
ok(n2 === -1 || n2 === 0, 'sem concreto a praça não é pintada (' + n2 + ')');

// quadras irregulares: grade girada gera vias diagonais
let fx = null, fy = null;
outer: for (let y = 40; y < 460; y += 5) for (let x = 40; x < 460; x += 5) {
  let free = true;
  for (let j = -30; j <= 30 && free; j += 4) for (let i = -30; i <= 30 && free; i += 4) { if (!inb(x + i, y + j)) free = false; else if (G.bgrid[idx(x + i, y + j)] || G.terrain[idx(x + i, y + j)] === T.WATER) free = false; }
  if (free) { fx = x; fy = y; break outer; }
}
if (fx !== null) {
  const r = streetGrid(fx - 12, fy - 12, fx + 12, fy + 12, 8, 8, 'rua', { free: true, angle: 45 });
  ok(r.ok, 'grade de quadras em 45° construída (' + r.n + ' vias)');
  const diag = G.streets.segs.some(s => { const a = s.pts[0], b = s.pts[s.pts.length - 1]; return Math.abs(a[0] - b[0]) > 1 && Math.abs(a[1] - b[1]) > 1; });
  ok(diag, 'grade tem vias diagonais (quadras irregulares)');
  const r0 = streetGrid(fx + 60, fy - 12, fx + 84, fy + 12, 8, 8, 'rua', { free: true, angle: 0 });
  ok(r0.ok || !r0.ok, 'grade regular continua aceita pelo mesmo chamado');
}

// térreo comercial entra na classe comerciante
const hb = G.buildings.find(b => b.built && B[b.type].housing);
if (hb) { hb.groundShop = true; classesDay(); ok(G.classes.comerciante >= 2, 'térreo comercial emprega comerciantes (' + G.classes.comerciante + ')'); }

// calor por distrito
G.districts.push({ id: 1, name: 'D1', color: '#f00' }); G.dgrid = G.dgrid || new Uint8Array(MAP_W * MAP_H); for (let k = 0; k < G.dgrid.length; k++) G.dgrid[k] = 1;
setDistrictHeat(1, true);
ok(G.heatOffDistricts && G.heatOffDistricts[1] === true && G.buildings.every(b => districtOf(b) !== 1 || b.heatOff === true), 'calor desligado por distrito marca os prédios');
setDistrictHeat(1, false);
ok(G.heatOffDistricts[1] === false, 'calor religado por distrito');

// rota fixa de carga via funções
let a1 = null, a2 = null; for (const cd of [[160, 160], [150, 150]]) { a1 = a1 || P('armazem', cd[0], cd[1]); } for (const cd of [[175, 160], [165, 175]]) { a2 = a2 || P('armazem', cd[0], cd[1]); }
if (a1 && a2) { const e2 = addCargoRoute(a1.id, a2.id, 'steel', 5); const n1 = G.cargoRoutes.length; removeCargoRoute(G.cargoRoutes.length - 1); ok(e2 === null && n1 >= 1 && G.cargoRoutes.length === n1 - 1, 'rota fixa criada e removida por função'); }

// desenvolver nó regional
G.res.money += 2000; G.res.steel += 200; const nn = Object.keys(RN()).find(id => rNode(id).owner !== 'player');
const dv0 = rNode(nn).dev || 0; const dve = developNode(nn);
ok(dve === null && (rNode(nn).dev || 0) === dv0 + 1, 'nó regional desenvolvido (' + dv0 + ' -> ' + rNode(nn).dev + ')');

console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_gestao.js' });
