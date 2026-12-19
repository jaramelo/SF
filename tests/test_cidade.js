// Soberania de Ferro 0.75 — cidade: cruzamentos, neve, quebras, reforço e microrrayon.
// Uso: node test_cidade.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
const mods = fs.readFileSync(path.join(__dirname, 'test_07.js'), 'utf8').match(/for \(const f of (\[[^\]]+\])/)[1];
for (const f of JSON.parse(mods.replace(/'/g, '"')))
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += fs.readFileSync(path.join(__dirname, 'test_cidade.body.js'), 'utf8');
vm.runInContext(src, ctx);
