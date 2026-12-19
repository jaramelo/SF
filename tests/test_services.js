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
const logs = () => G.log.map(l => l.msg || l.txt || l.text || String(l)).join(' | ');
initGame(202); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
Object.assign(G.res, { concrete: 4000, steel: 1500, food: 4000, money: 90000, medicine: 200, coal: 500, electronics: 100 });
const pref = G.buildings.find(b => b.type === 'prefeitura');
const free = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { if (!inb(x, y)) return false; const k = idx(x, y); if (G.bgrid[k] || G.road[k] || G.terrain[k] !== T.GRASS && G.terrain[k] !== undefined && G.terrain[k] !== 0 || G.rail[k]) return false; } return true; };
const find = (w, h, avoid) => { for (let r = 6; r < 80; r += 2) for (let a = 0; a < 6.28; a += 0.2) { const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); if (free(x, y, w, h) && !(avoid || []).some(([ax, ay, aw, ah]) => x < ax + aw + 2 && ax < x + w + 2 && y < ay + ah + 2 && ay < y + h + 2)) return [x, y]; } return null; };
const reveal = (x, y, w, h) => { for (let j = y - 2; j < y + h + 2; j++) for (let i = x - 2; i < x + w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1; };
const mk = (type, x, y) => {
  // escala real: tamanhos mudaram; se o ponto pedido não couber, procura em espiral o lugar válido mais próximo
  if (!canPlace(type, x, y, true).ok) { let f = null; for (let r = 1; r < 60 && !f; r++) for (let a = 0; a < 6.28 && !f; a += 0.2) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } }
  for (let j = y - 2; j < y + B[type].h + 2; j++) for (let i = x - 2; i < x + B[type].w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1;
  const b = placeBuilding(type, x, y, false, true); if (!b) return null; b.built = true; b.progress = 1; b.need = null; G.dirtyB = true; return b; };
// 1) cobertura pelas ruas, não em linha reta: U de 34 tiles
const U = find(36, 8); ok(!!U, 'área para o teste de alcance: ' + U); const [ux, uy] = U; reveal(ux, uy, 36, 8);
addStreet([ux + 0.5, uy + 2.5], [ux + 34.5, uy + 2.5], null, 'rua', { free: true });
addStreet([ux + 34.5, uy + 2.5], [ux + 34.5, uy + 5.5], null, 'rua', { free: true });
addStreet([ux + 34.5, uy + 5.5], [ux + 0.5, uy + 5.5], null, 'rua', { free: true });
const st = mk('bombeiros', ux + 1, uy); const hNear = mk('z_casa', ux + 10, uy + 1), hFar = mk('z_casa', ux + 2, uy + 6);
svcRefresh();
ok(svcTime(hNear, 'fire') <= 12, 'casa a 10 tiles pela rua: coberta (' + svcTime(hNear, 'fire').toFixed(0) + ')');
ok(dist(bcx(hFar), bcy(hFar), bcx(st), bcy(st)) < 8 && svcTime(hFar, 'fire') > 35, 'casa a ' + dist(bcx(hFar), bcy(hFar), bcx(st), bcy(st)).toFixed(0) + ' tiles em linha reta mas ' + svcTime(hFar, 'fire').toFixed(0) + ' pela rua: fora do alcance');
// 2) bombeiros: incêndio apagado / sem cobertura, barraco queima e alastra
run(0.5);
igniteBuilding(hNear, 'teste'); run(0.4);
ok((G.svcVeh || []).some(v => v.kind === 'fire') || !hNear.fire, 'caminhão de bombeiro despachado');
run(0.6);
ok(G.buildings.includes(hNear) && !hNear.fire, 'incêndio apagado pelos bombeiros');
const A2 = find(10, 6, [[ux, uy, 36, 8]]); reveal(A2[0], A2[1], 10, 6);
const s1 = mk('z_barraco', A2[0] + 2, A2[1] + 2), s2 = mk('z_barraco', A2[0] + 3, A2[1] + 2), s3 = mk('z_barraco', A2[0] + 4, A2[1] + 2);
removeBuilding(st, false); s1.fire = 0.6; G.rain = false;
for (let i = 0; i < 8 && G.buildings.includes(s1); i++) { G.rain = false; run(0.25); }
ok(!G.buildings.includes(s1), 'barraco sem bombeiros queima até o fim');
ok(SST().fires >= 2 || !G.buildings.includes(s2) || s2.fire > 0 || !G.buildings.includes(s3) || s3.fire > 0, 'fogo se alastra para barracos vizinhos (incêndios: ' + SST().fires + ')');
// 3) ambulância
const hosp = G.buildings.find(b => b.type === 'hospital') || mk('hospital', ...find(3, 2, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6]]));
autoConnect(hosp, false); run(0.3);
const home = G.buildings.find(b => b.built && b.type === 'bloco' && svcReach(b, 'amb'));
if (home) { const w0 = G.pop.wounded; const inc = addIncident(home, 5, 'teste'); run(0.3); ok(inc.picked && SST().rescued >= 5, 'ambulância socorre 5 feridos (resgatados: ' + SST().rescued + ')'); }
else ok(false, 'hospital alcança alguma moradia');
// sem ambulância: mortes
const far2 = hFar; const d0 = SST().diedWaiting; addIncident(far2, 10, 'teste'); run(0.7);
ok(SST().diedWaiting > d0, 'sem ambulância ao alcance, feridos morrem na rua (' + (SST().diedWaiting - d0) + ')');
// 4) polícia, prisões
const pl = find(2, 2, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6]]); reveal(pl[0], pl[1], 2, 2);
const dp = mk('delegacia', pl[0], pl[1]); autoConnect(dp, false);
for (const a of G.agents) if (a.ageG === 'a') { a.vice = 2; }
G.soc.blackMarket = 60;
run(2.2);
ok(dp.pcov > 0, 'delegacia com cobertura ' + Math.round(dp.pcov * 100) + '%');
ok((G.svcVeh || []).some(v => v.kind === 'police'), 'viaturas patrulhando');
ok(G.agents.some(a => a.jail > G.time) || SST().arrests > 0 || /Sem presídio/.test(logs()), 'polícia prende (sem presídio: ficha e solta)');
const pr = find(3, 3, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6], [pl[0], pl[1], 2, 2]]); reveal(pr[0], pr[1], 3, 3);
const prison = mk('presidio', pr[0], pr[1]); autoConnect(prison, false);
run(3);
ok(G.jailedPop > 0 && G.pop.prisoners >= G.jailedPop, 'com presídio, detentos cumprem pena: ' + G.jailedPop + ' presos');
ok(G.agents.filter(a => a.jail > G.time).every(a => !a.home && !a.job), 'presos perdem casa e emprego');
// 5) gangues
G.gangs = []; G.groupStats = { 0: { n: 100, people: 800, griev: 60, crime: 30, tension: 0.1 } }; G.soc.blackMarket = 60;
for (let i = 0; i < 80 && !G.gangs.length; i++) gangDay();
ok(G.gangs.length === 1, 'gangue nasce com crime e mercado negro: "' + (G.gangs[0] && G.gangs[0].name) + '"');
const m0 = G.res.money; gangDay();
ok(G.res.money < m0, 'gangue extorque');
// 6) polícia secreta
const sp = find(2, 2, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6], [pl[0], pl[1], 2, 2], [pr[0], pr[1], 3, 3]]); reveal(sp[0], sp[1], 2, 2);
const qg = mk('segEstado', sp[0], sp[1]); autoConnect(qg, false); G.secret = 'terror'; run(0.5);
ok(secretMode() === 'terror' && secretFx().protest === 25, 'polícia secreta em modo terror');
const gs0 = G.gangs[0] ? G.gangs[0].strength : 0; gangDay();
ok(!G.gangs[0] || G.gangs[0].strength < gs0 + 20, 'terror enfraquece gangues');
// 7) reparos
const rp = find(2, 2, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6], [pl[0], pl[1], 2, 2], [pr[0], pr[1], 3, 3], [sp[0], sp[1], 2, 2]]); reveal(rp[0], rp[1], 2, 2);
const rb = mk('reparos', rp[0], rp[1]); autoConnect(rb, false); run(0.3);
const dmg = G.buildings.find(b => b.built && b.type === 'bloco' && svcReach(b, 'repair'));
if (dmg) { dmg.hp = dmg.maxHp * 0.4; run(1.5); ok(dmg.hp > dmg.maxHp * 0.6, 'brigada de reparos recupera prédio danificado (' + Math.round(dmg.hp / dmg.maxHp * 100) + '%)'); }
else ok(false, 'reparos alcançam algum bloco');
// 8) sepultamento
G.burial = { backlog: 0, buried: 0, cremated: 0 }; G.lastDayDeaths = 200; const h0 = G.soc.health; burialDay();
ok(G.burial.backlog > 25 && G.soc.health < h0, 'sem cemitério, corpos acumulam e a saúde cai');
const cm = find(3, 3, [[ux, uy, 36, 8], [A2[0], A2[1], 10, 6], [pl[0], pl[1], 2, 2], [pr[0], pr[1], 3, 3], [sp[0], sp[1], 2, 2], [rp[0], rp[1], 2, 2]]); reveal(cm[0], cm[1], 3, 3);
mk('cemiterio', cm[0], cm[1]); G.lastDayDeaths = 0; for (let i = 0; i < 6; i++) burialDay();
ok(G.burial.backlog < 5 && G.burial.buried >= 60, 'cemitério sepulta os mortos');
// 9) fé
const mus = G.agents.find(a => a.rel === 'mus' && a.home);
if (mus) { // mesquita colada à casa: o alcance é por estrada, então o teste mede a cobertura de verdade
  const b0 = faithBonus(mus, bById(mus.home)), home = bById(mus.home); let m = null;
  for (let r = 2; r <= 6 && !m; r++) for (let a = 0; a < 6.28 && !m; a += 0.3) {
    const px = Math.round(bcx(home) + Math.cos(a) * r), py = Math.round(bcy(home) + Math.sin(a) * r);
    if (!canPlace('mesquita', px, py, true).ok) continue;
    reveal(px, py, 2, 2);
    const cand = placeBuilding('mesquita', px, py, false, true); if (!cand) continue;
    cand.built = true; cand.progress = 1; cand.need = null; autoConnect(cand, false); m = cand;
  }
  svcRefresh(); const b1 = faithBonus(mus, bById(mus.home)); ok(!!m && b1 > b0, 'mesquita ao alcance acalma muçulmanos (' + b0 + ' → ' + b1 + ')');
}
// 10) níveis de saúde
ok(SVC().hlevel[B.postoSaude.hlevel] < SVC().hlevel[B.hospital.hlevel], 'posto de saúde vale menos que hospital');
// 11) creche libera mão de obra
for (const b of G.buildings) if (B[b.type].creche) b.staff = 0; // zera creches iniciais: o teto do bônus não pode estar saturado
const lp0 = laborPool(); const cr = find(1, 2, []); reveal(cr[0], cr[1], 1, 2); const c = mk('creche', cr[0], cr[1]); c.staff = 1; ok(laborPool() > lp0, 'creche devolve pais às fábricas (+' + (laborPool() - lp0) + ')');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
