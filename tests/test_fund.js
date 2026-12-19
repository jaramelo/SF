// Teste da UI da fundação (0.16) com DOM mínimo simulado.
// Uso: node test_fund.js ../soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance, setTimeout, setInterval, clearInterval };
vm.createContext(ctx);
const prelude = `
let __els = {}, __created = [], __handlers = {}, __ldCalls = 0;
function __mkEl(tag) {
  const el = { tag: tag || 'div', id: '', style: {}, textContent: '', value: '', checked: false, disabled: false, children: [],
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, contains(c) { return this._s.has(c); }, toggle(c) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } },
    appendChild(c) { this.children.push(c); return c; },
    insertAdjacentHTML(pos, html) { this.innerHTML = (this.innerHTML || '') + html; },
    querySelector(sel) { return __els[sel] || (__els[sel] = __mkEl('q')); },
    querySelectorAll() { return []; },
    addEventListener() {}, focus() {}, click() { if (this.onclick) this.onclick(); } };
  let _html = '';
  Object.defineProperty(el, 'innerHTML', { get() { return _html; }, set(v) { _html = v; } });
  return el;
}
function $(id) {
  const pool = Object.values(__els).concat(__created);
  const found = pool.find(e => e.id === id);
  if (found) return found;
  const el = __mkEl('div'); el.id = id; __els[id] = el; __created.push(el);
  return el;
}
globalThis.__getLd = () => __ldCalls;
globalThis.document = {
  createElement: tag => { const e = __mkEl(tag); __created.push(e); return e; },
  addEventListener: (ev, fn) => { (__handlers[ev] = __handlers[ev] || []).push(fn); },
  getElementById: id => $(id),
  querySelectorAll: () => [], querySelector: () => null,
  body: null, activeElement: null,
};
document.body = __mkEl('body');
globalThis.window = globalThis;
window.addEventListener = (ev, fn) => { (__handlers[ev] = __handlers[ev] || []).push(fn); };
let UI = { modal: null, cat: 'hab', showMarkers: true };
function esc(s) { return String(s); }
function buildingPanel(b) { return '<div>BASE</div>'; }
function districtListHTML() { return '<div>DIST</div>'; }
function bindDistrictList(list) {}
function districtStats() { return { 1: { pop: 100, homes: 1, sat: 50, jobs: 10, zoned: 0, tiles: 100, heat: 80 } }; }
function districtOf(b) { return 1; }
function buildingBlockReason(b) { return ['sem energia (fora da rede)']; }
function renderMini(dt) {}
function render() { return 'frame'; }
function renderModal(full) { const b = $('modalBody'); if (b) b.innerHTML = 'MODAL:' + UI.modal; }
function openModal(k) { UI.modal = k; renderModal(true); }
function closeModal() { UI.modal = null; }
function updateSide() {}
function log() {}
function loadFromString(s) { __ldCalls++; return 'loaded:' + s; }
function saveMeta() { return {}; }
let G = { buildings: [{ id: 7, type: 'mercado', x: 200, y: 200, w: 3, h: 2, built: true, store: { steel: 5 } }], districts: [{ id: 1, name: 'Centro' }], dgrid: new Uint8Array(250000), cargoRoutes: [], pop: { commoners: 1000, engineers: 10, scientists: 0, elite: 0 }, res: { money: 100, steel: 0, concrete: 0 }, laws: {}, soc: {}, mp: null, time: 5, overlay: null, sel: [] };
G.dgrid[250 * 500 + 250] = 1;
`;
let src = prelude;
for (const f of ['data.bundle.js', 'data.js']) src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += fs.readFileSync(path.join(dir, 'js', 'fundacao_ui.js'), 'utf8').replace("'use strict';", '');
src += `
// dispara handlers de load registrados
for (const fn of (__handlers.load || [])) fn();
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
// por-que-parou + botões de rota no painel do prédio
const ph = buildingPanel(G.buildings[0]);
ok(ph.includes('BASE') && ph.includes('sem energia'), 'painel do prédio ganhou motivos de parada');
ok(ph.includes('data-cargofrom'), 'painel ganhou botão de rota fixa');
// distritos: necessidades + botão de calor
const dh = districtListHTML();
ok(dh.includes('DIST'), 'lista de distritos preservada');
// busca global: Ctrl+K abre, digitar encontra o mercado
let kd = (__handlers.keydown || [])[0];
ok(typeof kd === 'function', 'atalho Ctrl+K registrado');
if (kd) kd({ ctrlKey: true, key: 'k', preventDefault() {} });
ok(UI.searchOpen === true, 'busca abriu com Ctrl+K');
const inp = document.querySelector('#searchInput') || $('searchInput');
ok(!!inp, 'input de busca existe');
// render da busca via oninput simulado (o handler foi ligado no load)
const resEl = $('searchRes');
ok(!!resEl, 'caixa de resultados existe');
// painel fixado: abrir um modal e fixar
UI.modal = 'soc'; renderModal(true);
const pinBtn = __created.find(e => e.id === 'btnPinModal') || $('btnPinModal');
ok(!!pinBtn.onclick, 'botão Fixar criado');
if (pinBtn.onclick) pinBtn.onclick();
const pinPanel = __created.find(e => e.id === 'pinPanel') || $('pinPanel');
ok(pinPanel.style.display === 'block', 'painel fixado visível');
window.render();
ok((pinPanel.innerHTML || '').includes('MODAL:soc') || ($('pinBody').innerHTML || '').includes('MODAL:soc'), 'conteúdo fixado renderizou ao lado');
// medidor FPS: checkbox liga o mostrador
const chk = $('chkFps'); chk.checked = true;
if (chk.onchange) chk.onchange();
const meter = $('fpsMeter');
ok(meter.style.display === 'block', 'medidor de FPS visível ao ligar');
// loading deferido
globalThis.__ldPromise = loadFromString('abc');
ok(__ldCalls === 0, 'loadFromString aguarda o quadro (loading)');
globalThis.__fails = fails;
`;
vm.runInContext(src, ctx, { filename: 'test_fund.js' });
setTimeout(() => {
  const ld = ctx.__getLd ? ctx.__getLd() : -1;
  console.log(ld === 1 ? 'OK    loadFromString executou após o loading' : 'FALHA loadFromString não executou (chamadas=' + ld + ')');
  const fails = ctx.__fails + (ld === 1 ? 0 : 1);
  console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
  process.exit(fails ? 1 : 0);
}, 150);
