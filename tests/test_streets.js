const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'ferramentas2.js', 'terreno.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const seed = 77;
const raw = genMap(seed).road;
initGame(seed); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
G.res.concrete = 5000; G.res.steel = 2000;
// 1) vetorização preserva as estradas do mapa
let lost = 0, tot = 0; for (let k = 0; k < raw.length; k++) if (raw[k]) { tot++; if (!G.road[k]) lost++; }
ok(tot > 50 && lost === 0, 'vetorização preserva ' + tot + ' tiles de estrada (perdidos: ' + lost + ')');
ok(G.streets.segs.length > 0 && G.streets.segs.length < tot, 'segmentos fundidos: ' + G.streets.segs.length + ' para ' + tot + ' tiles');
// área livre de teste
const free = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const k = idx(x, y); if (G.bgrid[k] || G.road[k] || G.terrain[k] === T.WATER || G.terrain[k] === T.RUBBLE || (G.rail && G.rail[k])) return false; } return true; };
let ax = -1, ay = -1;
for (let y = 20; y < MAP_H - 50 && ax < 0; y += 3) for (let x = 20; x < MAP_W - 50; x += 3) if (free(x, y, 30, 30)) { ax = x; ay = y; break; }
ok(ax >= 0, 'área livre 30×30 em ' + ax + ',' + ay);
// 2) via diagonal: caminhões conseguem percorrer (raster 4-conexo)
const r1 = addStreet([ax + 1.5, ay + 1.5], [ax + 15.5, ay + 15.5], null, 'rua', {});
ok(r1.ok, 'rua diagonal construída');
const pd = roadPath(idx(ax + 1, ay + 1), idx(ax + 15, ay + 15));
ok(pd && pd.length >= 29, 'rota de caminhão na diagonal: ' + (pd && pd.length) + ' tiles');
// 3) cruzamento vira nó
const nb = G.streets.nodes.length;
const r2 = addStreet([ax + 1.5, ay + 15.5], [ax + 15.5, ay + 1.5], null, 'rua', {});
ok(r2.ok && G.streets.nodes.length === nb + 3, 'cruzamento em X cria esquina (nós ' + nb + ' → ' + G.streets.nodes.length + ')');
const deg = Math.max(...G.streets.nodes.map(n => nodeDegree(n.id)));
ok(deg === 4, 'esquina com 4 ramos');
// 4) curva
const r3 = addStreet([ax + 18.5, ay + 2.5], [ax + 28.5, ay + 12.5], [ax + 28.5, ay + 2.5], 'avenida', {});
const sc = G.streets.segs[G.streets.segs.length - 1];
ok(r3.ok && sc.pts.length > 5, 'avenida em curva (' + sc.pts.length + ' pontos)');
ok(roadPath(idx(ax + 18, ay + 2), idx(ax + 28, ay + 12)), 'curva percorrível por caminhões');
// 5) pedestres bloqueiam caminhões
const r4 = addStreet([ax + 2.5, ay + 25.5], [ax + 12.5, ay + 25.5], null, 'pedestre', {});
ok(r4.ok && G.road[idx(ax + 6, ay + 25)] === 5 && !roadPath(idx(ax + 2, ay + 25), idx(ax + 12, ay + 25)), 'rua de pedestres não passa caminhão');
// 6) prédio em meia-posição e rotação
const P0 = [ax + 19, ay + 18.5];
const cpa = canPlace('bloco', P0[0], P0[1], true, 1);
ok(cpa.ok, 'bloco girado em meio tile pode ser posto: ' + (cpa.why || ''));
const bb = placeBuilding('bloco', P0[0], P0[1], false, true, 1);
ok(bb && bb.w === B.bloco.h && bb.h === B.bloco.w && bb.py === ay + 18.5 && bb.y === coarseOf(ay + 18.5), 'rotação troca largura/altura e guarda posição fina');
ok(!canPlace('bloco', P0[0] + 0.5, P0[1], true, 1).ok, 'sobreposição na grade fina é recusada');
ok(canPlace('bloco', P0[0] + bb.w, P0[1], true, 1).ok, 'vizinho colado (grade fina) é aceito');
ok(!canPlace('bloco', ax + 1, ay + 1, true, 0).ok, 'não constrói sobre a via');
// 7) acesso com recuo
const acc = placeBuilding('cantina', ax + 4, ay + 27, false, true, 0);
addStreet([ax + 2.5, ay + 29.5 + 0.5], [ax + 12.5, ay + 29.5 + 0.5], null, 'rua', {});
ok(accessTile(acc) >= 0, 'prédio com recuo de até 16 m acessa a rua');
// 8) zoneamento
const zn = paintZone(ax + 8.5, ay + 4, 1, 4);
ok(zn > 10, 'zona residencial pintada junto à via: ' + zn + ' células');
const far = paintZone(ax + 25, ay + 27, 1, 2);
ok(far === 0, 'zona longe das vias é recusada');
ok(G.zone[fidx(Math.floor((ax + 1.5) * 2), Math.floor((ay + 1.5) * 2))] === 0, 'zona não fica sobre a via');
// 9) ponte
const wk = (() => { for (let y = 10; y < MAP_H - 10; y++) for (let x = 10; x < MAP_W - 10; x++) if (G.terrain[idx(x, y)] === T.WATER && G.terrain[idx(x - 4, y)] !== T.WATER && G.terrain[idx(x + 4, y)] !== T.WATER && !G.bgrid[idx(x - 4, y)] && !G.bgrid[idx(x + 4, y)] && G.terrain[idx(x - 4, y)] !== T.RUBBLE && G.terrain[idx(x + 4, y)] !== T.RUBBLE) { let okk = true; for (let i = -4; i <= 4; i++) if (G.bgrid[idx(x + i, y)] || G.terrain[idx(x + i, y)] === T.RUBBLE) okk = false; if (okk) return [x, y]; } return null; })();
if (wk) { const chk = streetCheck([[wk[0] - 3.5, wk[1] + 0.5], [wk[0] + 4.5, wk[1] + 0.5]], 'rua', false); ok(chk.ok && chk.water > 0 && chk.cost.steel > 0, 'ponte sobre o rio custa aço (' + JSON.stringify(chk.cost) + ')'); }
// 10) grade de quadras + plantas + demolição em área
let gx = -1, gy = -1;
for (let y = 15; y < MAP_H - 30 && gx < 0; y += 4) for (let x = 15; x < MAP_W - 30; x += 4) if (free(x, y, 26, 18) && !(x < ax + 31 && ax < x + 26 && y < ay + 31 && ay < y + 18)) { gx = x; gy = y; break; }
const n0 = G.streets.segs.length;
const gr = streetGrid(gx + 0.5, gy + 0.5, gx + 24.5, gy + 16.5, 8, 6, 'rua', { plan: true });
ok(gr.ok && G.plans.s.length === gr.n && G.streets.segs.length === n0, 'grade em modo planta: ' + gr.n + ' vias planejadas sem construir');
const conc0 = G.res.concrete; const cr = commitPlans();
ok(cr.ok === gr.n && G.res.concrete < conc0 && G.streets.segs.length > n0 + gr.n, 'plantas executadas: ' + cr.ok + ' vias, ' + (G.streets.segs.length - n0) + ' segmentos com esquinas');
ok(roadPath(idx(gx, gy), idx(gx + 24, gy + 16)), 'grade conectada de canto a canto');
const da = demolishArea(gx, gy, gx + 25, gy + 17);
ok(da.ns >= gr.n && G.road[idx(gx + 8, gy + 3)] === 0, 'demolição em área removeu ' + da.ns + ' trechos');
// 11) autoConnect gera trilha vetorial
const lone = placeBuilding('cantina', ax + 24, ay + 22, false, true, 0);
const ac = autoConnect(lone, false);
ok(ac > 0 && accessTile(lone) >= 0, 'autoConnect cria trilha de ' + ac + ' tiles');
// 12) simulação roda com as novas vias
const t0 = G.time; while (G.time < t0 + 3) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); }
ok(!G.gameOver, 'simulação de 3 dias estável');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
