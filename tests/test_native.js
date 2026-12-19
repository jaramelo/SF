// Testa a mesclagem de mods em tempo de execução (executável) contra o resultado do build.
const fs = require('fs'), vm = require('vm'), path = require('path'), cp = require('child_process');
const dir = path.resolve(process.argv[2]);
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const loadData = () => { const ctx = { console, Math, JSON }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(dir, 'js/data.bundle.js'), 'utf8').replace("'use strict';", '') + fs.readFileSync(path.join(dir, 'js/core.js'), 'utf8').replace("'use strict';", '') + ';globalThis.__D = DATA; globalThis.__A = applyRuntimeMods;', ctx); return ctx; };
// referência: build com o mod ativado
const modJson = path.join(dir, 'mods/exemplo/mod.json'), orig = fs.readFileSync(modJson, 'utf8');
let ref;
try { fs.writeFileSync(modJson, orig.replace('"enabled": false', '"enabled": true')); cp.execSync('node tools/build-data.js', { cwd: dir }); ref = JSON.parse(JSON.stringify(loadData().__D)); }
finally { fs.writeFileSync(modJson, orig); cp.execSync('node tools/build-data.js', { cwd: dir }); }
// tempo de execução: base + pacote como o Rust devolve
const ctx = loadData();
const tables = {}; for (const f of fs.readdirSync(path.join(dir, 'mods/exemplo'))) if (f !== 'mod.json') tables[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, 'mods/exemplo', f), 'utf8'));
const n = ctx.__A([{ dir: 'exemplo', meta: Object.assign(JSON.parse(orig), { enabled: true }), tables, errors: [] }]);
const D = ctx.__D;
ok(n === 1, 'um mod aplicado');
ok(JSON.stringify(D.buildings) === JSON.stringify(ref.buildings), 'prédios idênticos ao build');
ok(JSON.stringify(D.weapons) === JSON.stringify(ref.weapons), 'armas idênticas ao build');
ok(JSON.stringify(D.blueprints) === JSON.stringify(ref.blueprints), 'projetos idênticos ao build ($append)');
const ctx2 = loadData(); ctx2.__A([{ dir: 'exemplo', meta: JSON.parse(orig), tables, errors: [] }]);
ok(!ctx2.__D.buildings.silo_grande, 'mod com enabled:false é ignorado');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
process.exit(fails ? 1 : 0);
