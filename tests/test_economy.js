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
const logs = () => G.log.map(l => l.msg || '').join(' | ');
initGame(303); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
Object.assign(G.res, { concrete: 4000, steel: 1500, food: 4000, money: 50000, explosives: 100, medicine: 100 });
run(1.1);
const pref = G.buildings.find(b => b.type === 'prefeitura');
const free = (x0, y0, w, h) => { for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { if (!inb(x, y)) return false; const k = idx(x, y); if (G.bgrid[k] || G.road[k] || G.terrain[k] !== 0 || G.rail[k]) return false; } return true; };
const spot = (w, h, t) => { for (let r = 4; r < 40; r++) for (let a = 0; a < 6.28; a += 0.25) { const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); if (free(x, y, w, h) && (!t || canPlace(t, x, y, true).ok)) return [x, y]; } };
const mk = (t) => { const s = spot(B[t].w, B[t].h, t); for (let j = s[1] - 1; j < s[1] + B[t].h + 1; j++) for (let i = s[0] - 1; i < s[0] + B[t].w + 1; i++) G.explored[idx(i, j)] = 1; const b = placeBuilding(t, s[0], s[1], false, true); b.built = true; b.progress = 1; b.need = null; autoConnect(b, false); bootstrapNets(); return b; };
// 1) impostos por classe
ensureBudget();
ok(Math.abs(classTaxFactor() - 1) < 1e-9, 'alíquotas padrão não mudam a arrecadação (fator ' + classTaxFactor().toFixed(2) + ')');
G.budget.classTax[0] = 30; G.budget.classTax[1] = 30; G.budget.classTax[2] = 30;
ok(classTaxFactor() > 1.9, 'dobrar alíquotas dobra o fator (' + classTaxFactor().toFixed(2) + ')');
const poor = G.agents.find(a => a.cls === 0 && a.ageG === 'a');
ok(classTaxGriev(poor) > 5, 'imposto alto revolta a classe (+' + classTaxGriev(poor).toFixed(0) + ')');
const t0 = G.lastBudget.tax; run(1); const t1 = G.lastBudget.tax;
ok(t1 > t0 * 1.5, 'arrecadação sobe: ' + t0.toFixed(0) + ' → ' + t1.toFixed(0) + '₴');
G.budget.classTax = { 0: 15, 1: 15, 2: 15 };
// 2) departamentos
const hosp = mk('postoSaude'); run(0.3);
ok(hosp && deptOf(hosp.type) === 'saude', 'posto de saúde pertence à Saúde');
const c100 = deptCostDay(); const s100 = G.deptSpend.saude; G.budget.dept.saude = 40; const c40 = deptCostDay();
ok(c40 < c100, 'cortar a Saúde reduz o gasto (' + c100.toFixed(1) + ' → ' + c40.toFixed(1) + ')');
run(0.2); const e40 = hosp.eff; G.budget.dept.saude = 120; run(0.2); const e120 = hosp.eff;
ok(e120 > e40, 'eficiência do hospital acompanha a verba (' + e40.toFixed(2) + ' → ' + e120.toFixed(2) + ')');
G.budget.dept.saude = 100;
// 3) distritos
const D = newDistrict(); paintDistrict(bcx(hosp), bcy(hosp), D.id, 6); G.budget.district[D.id] = 50;
ok(Math.abs(deptMult(hosp) - 0.5) < 1e-9, 'verba distrital multiplica a do departamento');
G.budget.district[D.id] = 100;
// 4) empresas privadas
const shop = mk('z_loja'); shop.zone = 4; shop.level = 1; shop.store = { food: 30, goods: 10 };
run(2);
ok(shop.cash !== undefined && G.enterprise.n >= 1, 'empresa com caixa: ' + (shop.cash || 0).toFixed(1) + '₴ (lucro ' + (shop.profit || 0).toFixed(2) + '/d)');
G.budget.sectorTax.com = 40; run(0.2); const effHi = shop.eff; G.budget.sectorTax.com = 0; run(0.2); const effLo = shop.eff;
ok(effLo > effHi, 'imposto alto sobre comércio reduz a produção privada (' + effHi.toFixed(2) + ' vs ' + effLo.toFixed(2) + ')');
G.budget.sectorTax.com = 12;
shop.cash = -100; const dn = shop.down || 0; economyDay();
ok((shop.down || 0) > dn, 'empresa falida acelera a decadência do lote');
// 5) fortificação
const blk = G.buildings.find(b => b.built && b.type === 'bloco');
const hp0 = blk.maxHp; ok(!fortify(blk) && blk.fortified && blk.maxHp > hp0, 'bloco fortificado (' + hp0 + ' → ' + blk.maxHp + ' de resistência)');
ok(fortMul({ x: blk.x - 0.5, y: blk.y + 0.5 }) < 1 && fortMul({ x: blk.x - 8, y: blk.y }) === 1, 'tropas junto ao prédio fortificado tomam menos dano');
// 6) minas
const ms = spot(3, 3); for (let j = ms[1]; j < ms[1] + 3; j++) for (let i = ms[0]; i < ms[0] + 3; i++) G.explored[idx(i, j)] = 1;
ok(placeMine(ms[0] + 1, ms[1] + 1) && G.mines[idx(ms[0] + 1, ms[1] + 1)] === 1, 'mina plantada');
const ex0 = G.res.explosives; placeMine(ms[0] + 2, ms[1] + 1); ok(G.res.explosives < ex0, 'mina gasta explosivos');
const en = spawnVehicle(ENEMY_BP.hanseTank, 1, ms[0] + 1.5, ms[1] + 1.5); const hp1 = en.hp !== undefined ? en.hp : 0;
warFrame();
ok(G.mines[idx(ms[0] + 1, ms[1] + 1)] === 0 && (G.minesHit || 0) >= 1, 'blindado inimigo detona a mina');
// 7) alerta e abrigos
const ab = mk('abrigoAntiaereo'); run(0.3); svcRefresh();
ok(G.alert === true && /SIRENES|Ataque/.test(logs()), 'inimigo perto do Palácio dispara as sirenes');
const sheltered = G.agents.filter(a => a.home && bunkerAt(bById(a.home)));
ok(sheltered.length > 0, sheltered.length + ' moradores têm abrigo antiaéreo ao alcance');
let g = 0, seenShelter = false; while (g++ < 200) { simTick(0.05); runSystems('frame', 0.05); if (!seenShelter && G.agents.some(a => a.dest === ab.id)) seenShelter = true; }
ok(seenShelter, 'durante o alerta, moradores vão para o abrigo');
en.alive = false; G.units = G.units.filter(u => u.alive); G.shells = []; G.time += 0.06; warFrame();
ok(!G.alert, 'fim do alerta');
// 8) blecaute
G.blackout = true; const fac = G.buildings.find(b => b.built && B[b.type].out && !B[b.type].gen && b.eff > 0.3);
let gg = 0; while (!isNight() && gg++ < 5000) { simTick(0.05); runSystems('frame', 0.05); }
if (fac) { G.blackout = false; runSystems('hour', 1 / 24); const eOn = fac.eff; G.blackout = true; runSystems('hour', 1 / 24); ok(fac.eff < eOn, 'blecaute noturno reduz a produção (' + eOn.toFixed(2) + ' → ' + fac.eff.toFixed(2) + ')'); }
G.blackout = false;
// 9) refugiados
const pop0 = totalPop(), ref0 = G.agents.filter(a => a.orig === 'ref').length;
G.refugeePolicy = 'acolher'; const _r = rng; let k = 0; rng = () => (k++ === 0 ? 0 : _r()); refugeeDay(); rng = _r;
ok(totalPop() > pop0 + 10 && G.agents.filter(a => a.orig === 'ref').length > ref0, 'onda de refugiados acolhida: +' + (totalPop() - pop0));
G.refugeePolicy = 'fechar'; const pop1 = totalPop(); k = 0; rng = () => (k++ === 0 ? 0 : _r()); refugeeDay(); rng = _r;
ok(totalPop() === pop1 && /Fronteira fechada/.test(logs()), 'fronteira fechada: ninguém entra');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
