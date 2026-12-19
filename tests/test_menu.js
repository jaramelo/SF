// Teste do menu inicial (0.12) com DOM mínimo simulado.
// Uso: node test_menu.js ../soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = `
let __els = {}, __calls = { save: [], load: [], modal: [], close: 0 };
function __el(id) {
  if (!__els[id]) { const cls = new Set(); __els[id] = { id, style: {}, disabled: false, textContent: '', innerHTML: '', onclick: null, classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) } }; }
  return __els[id];
}
let UI = {};
let G = { paused: false, gameOver: '', buildings: [], mp: null };
function $(id) { return __el(id); }
let __meta = {};
function saveMeta() { return __meta; }
function saveGame(slot, quiet) { __calls.save.push(slot); }
function loadGame(slot) { __calls.load.push(slot); }
function loadFromString(s) { return 'loaded'; }
function newGame() { return 'new'; }
function openModal(k) { UI.modal = k; __calls.modal.push(k); if (typeof window !== 'undefined' && window.renderModal) window.renderModal(true); }
function closeModal() { UI.modal = null; __calls.close++; }
function log() {}
function renderModal() { const b = $('modalBody'); if (b) b.innerHTML = 'prev'; }
let __loadHandlers = [];
`;
src += fs.readFileSync(path.join(dir, 'js', 'menu.js'), 'utf8').replace("'use strict';", '');
src += `
// window precisa existir antes dos ganchos: emula o navegador
`;
const prelude = `
globalThis.window = globalThis;
window.addEventListener = (ev, fn) => { if (ev === 'load') __loadHandlers.push(fn); };
`;
ctx.__src = prelude + src + `
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
// save mais recente
__meta = { slot1: { at: 100, day: 5, pop: 900, mode: 'zero' }, auto0: { at: 300, day: 9, pop: 1200, mode: 'zero' }, principal: { at: 200, day: 7, pop: 1000, mode: 'campanha' } };
ok(latestSaveSlot() === 'auto0', 'latestSaveSlot escolhe o mais recente');
// mostrar menu pausa e habilita Continuar
showMainMenu();
ok(UI.menuOpen === true && G.paused === true, 'menu aberto pausa o jogo');
ok($('mainMenu').classList.contains('show'), 'overlay visível');
ok($('mmContinue').disabled === false, 'Continuar habilitado com save');
// sem save: Continuar desabilitado
__meta = {}; showMainMenu();
ok($('mmContinue').disabled === true, 'Continuar desabilitado sem save');
// esconder retoma
hideMainMenu();
ok(UI.menuOpen === false && G.paused === false && !$('mainMenu').classList.contains('show'), 'fechar o menu retoma o jogo');
// novo jogo fecha o menu (gancho)
showMainMenu(); newGame();
ok(UI.menuOpen === false, 'newGame fecha o menu');
// carregar fecha o menu (gancho)
showMainMenu(); loadFromString('x');
ok(UI.menuOpen === false, 'loadFromString fecha o menu');
// retorno com confirmação salva no principal
__calls.save = [];
UI.menuOpen = false;
askReturnMenu();
ok(UI.modal === 'menuConfirm', 'confirmação de retorno abre');
ok(($('modalBody').innerHTML || '').includes('Salvar e voltar'), 'confirmação renderizada');
ok(typeof $('mmSaveExit').onclick === 'function', 'botão Salvar e voltar ligado');
$('mmSaveExit').onclick();
ok(__calls.save.includes('principal'), 'retorno salvou no Principal');
ok(UI.menuOpen === true && G.paused === true, 'voltou ao menu pausado');
// cancelar não sai
closeModal(); hideMainMenu();
ok(UI.menuOpen === false && G.paused === false, 'cancelar/retomar volta ao jogo');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
globalThis.__fails = fails;
`;
vm.runInContext(ctx.__src, ctx, { filename: 'test_menu.js' });
if (ctx.__fails) process.exit(1);
