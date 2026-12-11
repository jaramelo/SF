// Gera js/data.bundle.js a partir de data/*.json + mods/<mod>/*.json
// Uso: node tools/build-data.js   (rodar após editar qualquer JSON ou mod)
//
// Regras de mod:
//  - mods/<nome>/mod.json  { "name", "version", "load_order": 100, "enabled": true }
//  - mods/<nome>/<tabela>.json  é mesclado por cima de data/<tabela>.json (merge profundo)
//  - valor null remove a chave (ex.: { "buildings": { "favela": null } })
//  - arrays são substituídos inteiros, exceto blueprints/resourceBar: use { "$append": [...] }
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const dataDir = path.join(root, 'data'), modsDir = path.join(root, 'mods');

function merge(base, over) {
  if (over && typeof over === 'object' && !Array.isArray(over) && over.$append) return (Array.isArray(base) ? base : []).concat(over.$append);
  if (Array.isArray(over) || typeof over !== 'object' || over === null) return over;
  const r = Object.assign({}, base);
  for (const k in over) {
    if (over[k] === null) delete r[k];
    else r[k] = (base && typeof base[k] === 'object' && base[k] !== null) ? merge(base[k], over[k]) : over[k];
  }
  return r;
}

const DATA = {};
for (const f of fs.readdirSync(dataDir).filter(f => f.endsWith('.json'))) DATA[f.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'));

const loaded = [];
if (fs.existsSync(modsDir)) {
  const mods = fs.readdirSync(modsDir).filter(d => fs.existsSync(path.join(modsDir, d, 'mod.json')))
    .map(d => ({ dir: d, meta: JSON.parse(fs.readFileSync(path.join(modsDir, d, 'mod.json'), 'utf8')) }))
    .filter(m => m.meta.enabled !== false)
    .sort((a, b) => (a.meta.load_order || 100) - (b.meta.load_order || 100));
  for (const m of mods) {
    for (const f of fs.readdirSync(path.join(modsDir, m.dir)).filter(f => f.endsWith('.json') && f !== 'mod.json')) {
      const table = f.slice(0, -5);
      if (!(table in DATA)) { console.warn(`[${m.dir}] tabela desconhecida: ${table} (ignorada)`); continue; }
      DATA[table] = merge(DATA[table], JSON.parse(fs.readFileSync(path.join(modsDir, m.dir, f), 'utf8')));
    }
    loaded.push(`${m.meta.name || m.dir} ${m.meta.version || ''}`.trim());
  }
}

// validação mínima
const errs = [];
for (const [id, b] of Object.entries(DATA.buildings)) {
  for (const k of Object.keys(Object.assign({}, b.cost, b.in, b.out))) if (!DATA.resources[k]) errs.push(`buildings.${id}: recurso desconhecido "${k}"`);
  if (b.cat && !DATA.buildCategories.some(c => c.id === b.cat)) errs.push(`buildings.${id}: categoria desconhecida "${b.cat}"`);
}
for (const [id, w] of Object.entries(DATA.weapons)) if (!w.ammo || !Object.keys(w.ammo).length) errs.push(`weapons.${id}: sem munição`);
if (errs.length) { console.error('ERROS NOS DADOS:\n' + errs.join('\n')); process.exit(1); }

DATA.__mods = loaded;
fs.writeFileSync(path.join(root, 'js/data.bundle.js'), '// GERADO por tools/build-data.js — não edite à mão; edite data/*.json ou mods/\n\'use strict\';\nconst DATA = ' + JSON.stringify(DATA) + ';\n');
console.log(`data.bundle.js: ${Object.keys(DATA).length - 1} tabelas, mods: ${loaded.join(', ') || 'nenhum'}`);
