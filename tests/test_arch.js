// Testa: mesclagem de mods, migração de save v1→v3 e registro de sistemas.
const fs = require('fs'), vm = require('vm'), path = require('path'), cp = require('child_process');
const dir = path.resolve(process.argv[2]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
function load() {
  const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
  let src = '';
  for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
    src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
  src += 'let fogDirty=false; globalThis.__api = { get DATA(){return DATA}, initGame, migrateSave, SYSTEMS, runSystems, simTick, get G(){return G}, set G(v){G=v}, rebuildBIDX, rebuildUID, makeResProxy, syncRes, totalPop, SAVE_VERSION };';
  vm.runInContext(src, ctx);
  return ctx.__api;
}
// 1) mod ativado
const modJson = path.join(dir, 'mods/exemplo/mod.json');
const orig = fs.readFileSync(modJson, 'utf8');
const BASE_BP = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'blueprints.json'), 'utf8')).length;
try {
  fs.writeFileSync(modJson, orig.replace('"enabled": false', '"enabled": true'));
  cp.execSync('node tools/build-data.js', { cwd: dir });
  const A = load();
  ok(!!A.DATA.buildings.silo_grande, 'mod adiciona prédio novo');
  ok(A.DATA.buildings.bloco.housing === 280 && A.DATA.buildings.bloco.cost.concrete === 30, 'mod altera campo e preserva o resto (merge profundo)');
  ok(A.DATA.weapons.kord.ammo.AP.pen === 25 && A.DATA.weapons.kord.ammo.AP.inf === 0.5, 'merge profundo em sub-objeto de arma');
  ok(A.DATA.blueprints.some(b => b.name.startsWith('Mod:')) && A.DATA.blueprints.length === BASE_BP + 1, '$append adiciona projeto');
} finally {
  fs.writeFileSync(modJson, orig);
  cp.execSync('node tools/build-data.js', { cwd: dir });
}
// 2) base sem mod
const A = load();
ok(!A.DATA.buildings.silo_grande && A.DATA.blueprints.length === BASE_BP, 'mod desativado não vaza para a base');
// 3) sistemas registrados
const names = A.SYSTEMS.map(s => s.name + ':' + s.phase).join(',');
ok(['economia:hour', 'sociedade:day', 'combate:frame', 'logistica:frame', 'transporte:frame'].every(n => names.includes(n)), 'sistemas registrados: ' + names);
// 4) migração de save v1 (sem logística/transporte)
A.initGame(5);
const raw = JSON.parse(JSON.stringify(Object.assign({}, A.G, { res: Object.assign({}, A.G.res), terrain: [], road: [], bgrid: [], explored: [], visible: [] })));
delete raw.nets; delete raw.trucks; delete raw.links; delete raw.lines; delete raw.buses; delete raw.saveVersion;
for (const b of raw.buildings) { delete b.store; delete b.rsv; delete b.inc; delete b.need; }
const mig = A.migrateSave(raw);
ok(mig.saveVersion === A.SAVE_VERSION && Array.isArray(mig.trucks) && Array.isArray(mig.lines) && mig.buildings.every(b => b.store && b.need !== undefined), 'migração v1 → v' + A.SAVE_VERSION);
let threw2 = false; try { A.migrateSave({ saveVersion: 14, terrain: new Array(240 * 180).fill(0), buildings: [] }); } catch (e) { threw2 = true; } ok(threw2, 'save da escala antiga (8 m) é recusado');
let threw = false; try { A.migrateSave({ saveVersion: 99, buildings: [] }); } catch (e) { threw = true; } ok(threw, 'save de versão futura é recusado');
// 5) simulação roda pelo registro
A.initGame(7); A.G.testFast = true; A.rebuildUID();
for (let i = 0; i < 800; i++) { A.simTick(0.05); A.runSystems('frame', 0.05); }
ok(A.G.time > 2.5 && A.totalPop() > 1000, `simulação via registro avançou (dia ${A.G.time.toFixed(1)}, pop ${A.totalPop()})`);
console.log(fails ? `${fails} FALHA(S)` : 'TODOS OS TESTES PASSARAM');
process.exit(fails ? 1 : 0);
