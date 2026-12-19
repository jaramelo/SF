// Testa o Censo (0.24) conciliado e o modo compacto da HUD.
// Uso: node test_censo.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js', 'censo.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); rebuildUID(); ensureMetro(); initResearch(true);
ensureClasses();
const c = censo();
ok(Number.isInteger(c.populacao) && c.populacao === Math.round(totalPop()) && c.jovens === undefined, 'censo conta todos os moradores uma vez só (' + c.populacao + ')');
ok(c.piramide.criancas + c.piramide.adultos + c.piramide.idosos === c.populacao, 'pirâmide fecha com os moradores (' + [c.piramide.criancas, c.piramide.adultos, c.piramide.idosos].join('+') + '=' + c.populacao + ')');
ok(c.populacao >= 0 && c.moradia.sem_teto >= 0 && c.trabalho.disponivel >= 0, 'nada negativo');
// população unificada: subgrupos não criam gente
{ const P = G.pop; P.veterans = 40; G.cov = Object.assign(G.cov || {}, { clinics: 3 }); const t0 = totalPop(); popsDayDetail(); ok(totalPop() === t0 && P.veterans < 40, 'reabilitar veteranos não cria moradores (' + t0 + ')'); }
{ const u = spawnInf('milicia', 0, 200, 200); u.men = 8; G.res.money = -1000; G.pop.unsupported = 0; const t0 = totalPop(), m0 = u.men; for (let i = 0; i < 10; i++) classesDay();
  ok(totalPop() === t0 && u.men < m0, 'deserção devolve soldados à vida civil sem duplicar gente (' + (m0 - u.men) + ' desertaram)'); G.res.money = 5000; }
{ const D = G.demo || { c: 0.22, a: 0.62, i: 0.16 }; classesDay(); ok(G.pop.dependents === Math.round(totalPop() * (D.c + D.i)), 'dependentes = crianças + idosos da pirâmide'); }
{ const t0 = totalPop(); G.pop.unsupported = 100; G.laws.assistencia = 'nenhuma'; const d0 = G.dayStats.deaths; classesDay(); ok(totalPop() < t0 && G.dayStats.deaths > d0, 'desamparados sem auxílio morrem e partem de verdade (' + (t0 - totalPop()) + ')'); }
{ const d = MIGRATIONS[17]({ pop: { commoners: 100, youth: 30, unsupported: 500 } }); ok(d.pop.commoners === 130 && d.pop.youth === undefined && d.pop.unsupported === 130, 'save 17→18: jovens voltam aos commoners'); }
// crescimento: vagas de emprego sem moradia pedem casas (RCI)
{ G.cov = Object.assign(G.cov || {}, { housingCap: totalPop(), favelaCap: 0 }); const jv0 = jobVacancies; jobVacancies = () => 0; const r0 = zoneDemand().res; jobVacancies = () => 300; const r1 = zoneDemand().res; jobVacancies = jv0;
  ok(famPerJob() > 1.5 && r1 > r0 + 50, 'vagas de emprego sem moradia elevam a demanda residencial (' + r0.toFixed(0) + ' → ' + r1.toFixed(0) + ')'); }
ok(Array.isArray(c.avisos), 'avisos de conciliação presentes (' + c.avisos.length + ')');
G.classes = { operario: 100, tecnico: 20, militar: 10, comerciante: 5, elite: 2, dependentes: 50 };
const c2 = censo();
ok(c2.classeSoma === 137 && c2.classes.operario === 100, 'classes vêm de classes.js (' + c2.classeSoma + ')');
G.labor = { total: 100, used: 80, idle: 20 };
const c3 = censo();
ok(c3.trabalho.disponivel === 100 && c3.trabalho.empregado === 80 && c3.trabalho.ocioso === 20, 'força de trabalho reflete o pool');
`;
src += `
// UI: painel do censo anexado ao modal Moradores
globalThis.moradoresHTML = () => '<h2>Moradores</h2>';
`;
src += fs.readFileSync(path.join(dir, 'js', 'censo_ui.js'), 'utf8').replace("'use strict';", '') + '\n';
src += `
globalThis.esc = s => String(s);
const ph = moradoresHTML();
ok(ph.startsWith('<h2>Censo</h2>') && ph.includes('Força de trabalho') && ph.includes('Amostra de moradores'), 'painel do censo abre o modal com as seções');
ok(ph.includes('Números conciliados') || ph.includes('Conciliação pendente'), 'painel mostra o estado da conciliação');
`;
src += `
// HUD compacta
globalThis.UI = globalThis.UI || {};
const __handlers = {}, __els = {};
globalThis.window = globalThis;
window.addEventListener = (ev, fn) => { (__handlers[ev] = __handlers[ev] || []).push(fn); };
const __mkEl = id => {
  const cls = new Set();
  return __els[id] || (__els[id] = { id, checked: false, onclick: null, children: [], addEventListener() {}, appendChild(c) { this.children.push(c); return c; }, classList: { toggle(c, on) { on ? cls.add(c) : cls.delete(c); }, contains: c => cls.has(c) }, insertAdjacentHTML(p, h) { this.html = (this.html || '') + h; } });
};
globalThis.document = { body: __mkEl('body'), getElementById: id => __mkEl(id), querySelector: () => null, querySelectorAll: () => [] };
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
`;
src += fs.readFileSync(path.join(dir, 'js', 'hud.js'), 'utf8').replace("'use strict';", '') + '\n';
src += `
for (const fn of (__handlers.load || [])) fn();
ok(document.body.classList.contains('hud-compact') === false, 'HUD normal no início');
const pressF3 = () => { for (const fn of (__handlers.keydown || [])) fn({ key: 'F3', preventDefault() {} }); };
pressF3();
ok(UI.hudLevel === 1 && document.body.classList.contains('hud-compact') && !document.body.classList.contains('hud-min'), 'F3 -> HUD compacta');
pressF3();
ok(UI.hudLevel === 2 && document.body.classList.contains('hud-min'), 'F3 -> HUD mínima');
pressF3();
ok(UI.hudLevel === 0 && !document.body.classList.contains('hud-compact'), 'F3 -> HUD completa');
document.getElementById('resMore').onclick();
ok(UI.resShort === true && document.getElementById('res').classList.contains('short'), 'botão ⋯ encurta a barra de recursos');
ok(JSON.parse(localStorage.getItem('sdf_hud')).r === true, 'preferência da HUD é lembrada');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_censo.js' });
