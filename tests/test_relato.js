// Testa o sistema de relato (0.29): contexto, texto, URL de issue, armazenamento e formulário.
// Uso: node test_relato.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = `
globalThis.window = { innerWidth: 1280, innerHeight: 720, addEventListener: () => {} };
globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = v; } };
globalThis.navigator = { userAgent: 'teste-headless' };
globalThis.esc = s => String(s);
`;
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js', 'censo.js', 'relato.js', 'relato_ui.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); rebuildUID(); ensureMetro(); initResearch(true);
const c = relatoContext();
ok(typeof c.versao === 'string' && c.modo === 'campanha' && c.dia >= 1 && typeof c.seed === 'number', 'contexto técnico com versão, modo, dia e seed (' + c.versao + ', dia ' + c.dia + ')');
ok(typeof c.populacao === 'number' && typeof c.tesouro === 'number' && Array.isArray(c.log), 'contexto com população, tesouro e eventos recentes');
const txt = relatoTexto('bug', 'Rua quebrada', 'Ao desenhar a rua o jogo fechou.', 'eu@exemplo.com', true);
ok(txt.includes('# Bug: Rua quebrada') && txt.includes('Ao desenhar') && txt.includes('## Contexto técnico') && txt.includes('## Últimos eventos'), 'texto do relatório com título, descrição, contexto e eventos');
const semCtx = relatoTexto('ideia', 'Mais lazer', 'Sugiro um cinema popular.', '', false);
ok(!semCtx.includes('Contexto técnico'), 'contexto pode ser omitido');
const url = relatoIssueUrl('bug', 'Rua quebrada', txt);
ok(url.startsWith(RELATO_REPO + '/issues/new?title=') && url.includes('body=') && url.includes('%5BBug%5D'), 'URL de issue do GitHub codificada');
ok(relatoSalvar({ tipo: 'Bug', titulo: 'x' }) === true && relatoLista().length === 1 && relatoLista()[0].titulo === 'x', 'relato guardado e listado localmente');
const html = relatoHTML();
ok(html.includes('Relatar bug ou enviar feedback') && html.includes('rlMsg') && html.includes('Abrir issue no GitHub'), 'formulário de relato monta com campos e ações');
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_relato.js' });
