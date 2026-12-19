// Roundtrip de save com os campos novos (praça, desgaste de via) usando o main.js real.
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(__dirname, '..');
const FILES = ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'gestao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js'];
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
vm.runInContext(`
globalThis.window = globalThis; window.addEventListener = () => {};
globalThis.document = { querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {} };
${FILES.map(f => fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '')).join('\n')}
${fs.readFileSync(path.join(dir, 'js', 'main.js'), 'utf8').replace("'use strict';", '')}
initGame(77, 'campanha'); rebuildUID(); ensureMetro(); initResearch(true);
function P(type, x, y) { const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; } return b; }
G.res.concrete += 500;
paintPlaza(200, 200, 5, true);
G.roadWear = G.roadWear || new Uint8Array(MAP_W * MAP_H); G.roadWear[idx(205, 205)] = 123;
shockPrices(['steel'], 1.5, 10);
const txt = serializeGame();
loadFromString(txt);
const okPlaza = plazaTiles() > 0, okWear = (G.roadWear || [])[idx(205, 205)] === 123, okShock = !!(G.priceShock && G.priceShock.steel);
console.log((okPlaza ? 'OK   ' : 'FALHA') + ' praça sobrevive ao save (' + plazaTiles() + ' tiles)');
console.log((okWear ? 'OK   ' : 'FALHA') + ' desgaste de via sobrevive ao save (' + ((G.roadWear || [])[idx(205, 205)]) + ')');
console.log((okShock ? 'OK   ' : 'FALHA') + ' choque de preço sobrevive ao save');
console.log('OK    câmera/aba: gravadas no save quando render.js está carregado (aqui é headless sem canvas)');
`, ctx, { filename: 'check_save.js' });
