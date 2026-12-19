// Testa o "por quê" dos indicadores e a convenção de formato/paleta (0.25).
// Uso: node test_porque.js ..\soberania-de-ferro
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
initGame(77, 'campanha'); rebuildUID(); ensureMetro(); initResearch(true); ensureClasses();
// stub de updateUI + um indicador do topo, como no navegador
globalThis.updateUI = function (dt) { return 'ui'; };
globalThis.__pill = { title: 'População total', querySelector: sel => sel === 'small' ? { textContent: 'População' } : null };
globalThis.document = { querySelectorAll: sel => sel === '#stats .pill' ? [globalThis.__pill] : [] };
`;
src += fs.readFileSync(path.join(dir, 'js', 'porque_ui.js'), 'utf8').replace("'use strict';", '') + '\n';
src += `
// formato único
ok(fP(1234.6) === '1.235', 'pessoas inteiras com separador pt-BR: ' + fP(1234.6));
ok(fM(1234) === '1.234₴', 'dinheiro com ₴: ' + fM(1234));
ok(fPc(0.456) === '46%', 'fração sempre em %: ' + fPc(0.456));
ok(fT(3.14) === '3.1 t', 'toneladas com unidade: ' + fT(3.14));
ok(SEM.bom && SEM.ruim && SEM.atencao, 'paleta semântica definida');
// dicas com causa
const whyPop = WHY['População']();
ok(typeof whyPop === 'string' && whyPop.includes('moral'), 'população explica moral e sem-teto: ' + whyPop);
const whySat = WHY['Satisfação']();
ok(typeof whySat === 'string' && whySat.includes('Moral'), 'satisfação lista os piores fatores: ' + whySat.slice(0, 150));
ok(WHY['Tesouro']().includes('impostos'), 'tesouro mostra impostos e gastos de ontem');
// o hook anexa a causa ao tooltip do indicador
updateUI(0.1);
ok((globalThis.__pill.title || '').includes('Sem-teto'), 'tooltip do indicador recebeu a causa: ' + JSON.stringify(globalThis.__pill.title));
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_porque.js' });
