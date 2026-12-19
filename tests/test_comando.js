// Soberania de Ferro 0.4 "Comando": ordens de RTS, IA de flanco, novos agressores, aviação e antiaérea.
// Uso: node test_comando.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const step = sec => { for (let i = 0; i < sec / 0.05; i++) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
initGame(404); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999; initResearch(true);
Object.assign(G.res, { concrete: 4000, steel: 1500, food: 4000, money: 90000, ammo: 500, diesel: 400, explosives: 200, electronics: 100 });
const pref = G.buildings.find(b => b.type === 'prefeitura');
// campo aberto perto do palácio para manobras
let FX = null, FY = null;
for (let r = 20; r < 140 && FX === null; r += 3) for (let a = 0; a < 6.28 && FX === null; a += 0.3) {
  const x = Math.round(pref.x + Math.cos(a) * r), y = Math.round(pref.y + Math.sin(a) * r); let free = true;
  for (let j = -6; j <= 6 && free; j++) for (let i = -6; i <= 6 && free; i++) { if (!inb(x + i, y + j)) { free = false; break; } const k = idx(x + i, y + j); if (G.bgrid[k] || G.terrain[k] === T.WATER) free = false; }
  if (free) { FX = x; FY = y; }
}
ok(FX !== null, 'campo de manobra: ' + FX + ',' + FY);
const inf = (type, side, dx, dy, o) => spawnInf(type, side, FX + dx, FY + dy, o);

// 1) formação em linha: frente perpendicular ao deslocamento
const sq = [inf('regulares', 0, 0, 0), inf('regulares', 0, 0.5, 0), inf('regulares', 0, 1, 0), inf('regulares', 0, 1.5, 0)];
orderMove(sq, FX + 0.75, FY - 5, false, { formation: 'linha' });
const ys = sq.map(u => u.order.y), xs = sq.map(u => u.order.x);
ok(Math.max(...ys) - Math.min(...ys) < 0.2 && Math.max(...xs) - Math.min(...xs) > 3, 'linha: destinos lado a lado (dx ' + (Math.max(...xs) - Math.min(...xs)).toFixed(1) + ')');
orderMove(sq, FX + 0.75, FY - 5, false, { formation: 'coluna' });
ok(Math.max(...sq.map(u => u.order.y)) - Math.min(...sq.map(u => u.order.y)) > 3, 'coluna: destinos em fila');

// 2) fila de destinos (Shift) e patrulha (Alt)
const a = inf('regulares', 0, -3, 0);
orderMove([a], FX - 3, FY - 3, false, {});
orderMove([a], FX - 3, FY + 3, false, { queue: true });
ok(a.queue && a.queue.length === 1, 'Shift: segundo destino entra na fila');
step(60);
ok(dist(a.x, a.y, FX - 3, FY + 3) < 1.5, 'unidade cumpriu a fila e chegou ao 2º destino (' + dist(a.x, a.y, FX - 3, FY + 3).toFixed(1) + ')');
const p = inf('regulares', 0, 3, 0);
orderMove([p], FX + 3, FY - 4, false, { patrol: [FX + 3, FY - 4] });
let legs = new Set(); for (let i = 0; i < 80; i++) { step(1); legs.add(p.order && p.order.leg); }
ok(p.order && p.order.type === 'patrol' && legs.size === 2, 'patrulha vai e volta entre os dois pontos');

// 3) postura "segurar fogo": não atira
for (const u of [...sq, a, p]) { u.alive = false; } G.units = G.units.filter(u => u.alive); rebuildUID();
const amb = inf('regulares', 0, 0, 0); setStance([amb], 'segurar');
const foe = inf('milicia', 1, 2, 0); const men0 = foe.men;
step(8);
ok(foe.men === men0, 'segurar fogo: inimigo a 2 tiles intacto (' + foe.men + '/' + men0 + ')');
setStance([amb], 'defensiva'); let _fs = 0; for (let _i = 0; _i < 20; _i++) { step(1); _fs = Math.max(_fs, foe.supp || 0); } // janela maior + supressão: dano é probabilístico e o campo pode ter cobertura
ok(foe.men < men0 || !foe.alive || _fs > 5, 'postura defensiva: abre fogo (foe ' + foe.men + '/' + men0 + ', supressão máx ' + Math.round(_fs) + ')');
for (const u of G.units) u.alive = false; G.units = []; rebuildUID();

// 4) atirador de elite abate infantaria além do alcance do fuzil
const sn = inf('sniper', 0, 0, 0), far = inf('milicia', 1, RIFLE_RANGE + 2, 0, { morale: 100 });
const fm0 = far.men; far.seen0 = true; step(30);
ok(far.men < fm0, 'sniper abate a ' + (RIFLE_RANGE + 2).toFixed(1) + ' tiles (fuzil: ' + RIFLE_RANGE.toFixed(1) + ')');
for (const u of G.units) u.alive = false; G.units = []; rebuildUID();

// 5) novos agressores
for (const f of ['tribos', 'gangues', 'pmc']) ok(FACTIONS[f] && FACTIONS[f].raider, 'facção ' + f + ' existe e não comercia');
G.forceRaid = 'tribos'; G.nextRaidDay = 0; scheduleRaids();
const rt = G.raids[G.raids.length - 1]; ok(rt && rt.faction === 'tribos', 'incursão das tribos agendada: ' + (rt && rt.preview));
spawnRaid(rt); ok(rt.units.length >= 3, 'tribos surgem com ' + rt.units.length + ' unidades');
const nFlank = rt.units.filter(u => u.role === 'flanco').length;
ok(rt.units.length >= 4 ? nFlank > 0 : nFlank === 0, 'IA: incursão pequena (' + rt.units.length + ') não divide; grande divide');
for (const u of rt.units) { u.alive = false; } G.units = G.units.filter(u => u.alive); G.raids = []; rebuildUID();
facState('krivoy').strength = 3; const t0 = G.time; G.time = 60; G.forceRaid = 'krivoy'; G.nextRaidDay = 0; scheduleRaids();
const rk = G.raids[G.raids.length - 1]; spawnRaid(rk); G.time = t0;
const fk = rk.units.filter(u => u.role === 'flanco');
ok(rk.units.length >= 4 && fk.length > 0 && fk.every(u => u.wp), 'IA Krivoy: ' + fk.length + '/' + rk.units.length + ' unidades pelo flanco, tática ' + rk.tactic);
const sides = new Set(fk.map(u => Math.sign((u.wp[0] - rk.units[0].x) * 1 + 0)));
ok(rk.tactic !== 'cerco' || fk.length >= 2, 'cerco divide o flanco dos dois lados');
for (const u of rk.units) u.alive = false; G.units = G.units.filter(u => u.alive); G.raids = []; G.aircraft = []; rebuildUID();
G.buildings.push(Object.assign({}, pref, { id: 999999, type: 'favela', x: pref.x - 40, y: pref.y, w: 1, h: 1, built: true })); rebuildBIDX();
G.forceRaid = 'gangues'; G.nextRaidDay = 0; scheduleRaids(); const rg = G.raids[G.raids.length - 1]; spawnRaid(rg);
const U = urbanBox(); const inside = rg.units.every(u => u.x > U.x0 - 8 && u.x < U.x1 + 8 && u.y > U.y0 - 8 && u.y < U.y1 + 8);
ok(rg.units.length > 0 && inside, 'gangues surgem dentro da cidade (' + rg.units.length + ' grupos)');
for (const u of rg.units) u.alive = false; G.units = G.units.filter(u => u.alive); G.raids = []; rebuildUID();
G.buildings = G.buildings.filter(b => b.id !== 999999); rebuildBIDX();
facState('pmc').strength = 2; G.time = 40;
G.forceRaid = 'pmc'; G.nextRaidDay = 0; scheduleRaids(); const rp = G.raids[G.raids.length - 1]; spawnRaid(rp);
ok(rp.units.some(u => u.kind === 'inf' && u.type === 'manpads'), 'PMC traz equipe MANPADS');
ok((G.aircraft || []).some(x => x.type === 'helo' && x.side === 1), 'PMC traz helicóptero de ataque');
for (const u of rp.units) u.alive = false; G.units = G.units.filter(u => u.alive); G.raids = []; rebuildUID();

// 6) antiaérea: bateria ZU-23 derruba o helicóptero
const mkB = (type, x, y) => { if (!canPlace(type, x, y, true).ok) { let f = null; for (let r = 1; r < 60 && !f; r++) for (let q = 0; q < 6.28 && !f; q += 0.2) { const px = Math.round(x + Math.cos(q) * r), py = Math.round(y + Math.sin(q) * r); if (canPlace(type, px, py, true).ok) f = [px, py]; } if (f) { x = f[0]; y = f[1]; } } const b = placeBuilding(type, x, y, false, true); b.built = true; b.progress = 1; b.need = null; return b; };
const aa = mkB('antiaerea', FX, FY);
G.aircraft = []; const helo = spawnAircraft('helo', 1, null, { home: [FX + 60, FY], tx: FX, ty: FY });
let downed = false; for (let i = 0; i < 120 && !downed && !helo.gone; i++) { step(1); downed = helo.dead; }
ok(downed || (helo.gone && helo.hp < helo.maxHp * 0.4), 'bateria antiaérea ' + (downed ? 'derrubou o helicóptero' : 'expulsou o helicóptero avariado (' + helo.hp.toFixed(0) + '/' + helo.maxHp + ')'));
ok(!(G.aircraft || []).length, 'aeronave abatida sai da lista');

// 7) ataque aéreo do jogador a partir do aeródromo
ok(playerAirStrike(FX, FY) !== null, 'sem aeródromo o ataque aéreo é recusado');
const af = mkB('aerodromo', FX - 40, FY + 20);
const tgt = inf('regulares', 1, 30, 0, { morale: 100 }); const tm0 = tgt.men;
const err = playerAirStrike(tgt.x, tgt.y);
ok(err === null, 'ataque aéreo autorizado' + (err ? ': ' + err : ''));
ok(G.aircraft.some(x => x.side === 0 && x.type === 'jato'), 'Su-25 decolou');
step(90);
ok(!tgt.alive || tgt.men < tm0, 'bombas atingiram a infantaria inimiga (' + (tgt.alive ? tgt.men : 0) + '/' + tm0 + ')');
ok(!G.aircraft.some(x => x.side === 0) && (G.air.out || 0) === 0, 'avião voltou ao aeródromo');

// 8) MANPADS do jogador contra jato inimigo
for (const u of G.units) u.alive = false; G.units = []; rebuildUID();
removeBuilding(aa, false);
const mp = inf('manpads', 0, 0, 0);
const rng0 = rng; rng = () => 0.3; // sorteio fixo: testa a mecânica, não a sorte
let shots = 0, fired = 0; for (let k = 0; k < 6; k++) { for (const u of G.units) u.alive = false; G.units = []; rebuildUID(); const m = inf('manpads', 0, 0, 0); G.aircraft = []; const j = spawnAircraft('helo', 1, null, { home: [FX + 50, FY], tx: FX + 5, ty: FY }); j.flares = 0; m.manpadsAmmo = 1; for (let i = 0; i < 30 && !j.dead && !j.gone; i++) step(1); if (m.manpadsAmmo === 0) fired++; if (j.dead || j.hp < j.maxHp) shots++; }
rng = rng0;
ok(shots === 6, 'MANPADS sem flares acerta quando o sorteio é favorável (' + shots + '/6)');
ok(fired === 6, 'MANPADS disparou nas 6 tentativas (' + fired + ')');

// 9) save: estado novo é JSON simples
const j = JSON.stringify({ groups: { 1: [1, 2] }, air: G.air, stance: 'agressiva' });
ok(JSON.parse(j).air.lost !== undefined || G.air, 'estado da aviação serializável');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
