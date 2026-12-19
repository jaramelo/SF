// Testa o setor privado (0.23): dono com perfil, receita diária consistente,
// condição do prédio, modernização sem tocar no contador do zoneamento,
// caixa limitado, leilão com troca de dono e guardas contra NaN.
// Uso: node test_privado.js ..\soberania-de-ferro
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance };
vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'economia2.js', 'urbanwar.js', 'metropole.js', 'terreno.js', 'classes.js', 'fundacao.js', 'gestao.js', 'ferramentas2.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'pops.js', 'cidade2.js', 'sistemas04.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
initGame(77, 'campanha'); G.testFast = true; rebuildUID(); ensureMetro(); initResearch(true); ensureBudget();
function P(type, x, y) { if (!canPlace(type, x, y, true).ok) { for (let r = 1; r < 50; r++) for (let a = 0; a < 6.28; a += 0.3) { const px = Math.round(x + Math.cos(a) * r), py = Math.round(y + Math.sin(a) * r); if (canPlace(type, px, py, true).ok) { x = px; y = py; r = 99; break; } } } for (let j = y - 2; j < y + B[type].h + 2; j++) for (let i = x - 2; i < x + B[type].w + 2; i++) if (inb(i, j)) G.explored[idx(i, j)] = 1; const b = placeBuilding(type, x, y, false, true); if (b) { b.built = true; b.progress = 1; b.need = null; } return b; }

// 1) dono e perfil atribuídos de forma estável
const s1 = P('z_loja', 120, 120); if (s1) { s1.zone = 4; s1.staff = 0; s1.cash = 100; }
economyDay();
ok(s1 && typeof s1.firmOwner === 'string' && s1.firmOwner.length > 3 && FIRM_TYPES.some(t => t.id === s1.firmType), 'empresa tem dono e perfil: ' + (s1 && s1.firmOwner) + ' (' + (s1 && s1.firmType) + ')');
const ownerBefore = s1 && s1.firmOwner, typeBefore = s1 && s1.firmType;
economyDay();
ok(s1.firmOwner === ownerBefore && s1.firmType === typeBefore, 'dono/perfil estáveis entre dias');

// 2) receita diária: servedDay vira receita e é zerado (sem depender da hora)
const s2 = P('z_loja', 140, 120); if (s2) { s2.zone = 4; s2.staff = 0; s2.cash = 100; s2.condition = 100; s2.servedDay = 2400; }
const c20 = s2 && s2.cash;
economyDay();
ok(s2 && s2.cash > c20 && s2.servedDay === 0, 'servedDay virou receita e foi zerado (caixa ' + (c20 || 0).toFixed(2) + ' → ' + (s2 && s2.cash.toFixed(2)) + ')');

// 3) condição do prédio pesa na receita
const s3 = P('z_loja', 160, 120); if (s3) { s3.zone = 4; s3.staff = 0; s3.cash = 100; s3.condition = 100; s3.servedDay = 2400; }
const s4 = P('z_loja', 180, 120); if (s4) { s4.zone = 4; s4.staff = 0; s4.cash = 100; s4.condition = 5; s4.servedDay = 2400; }
const c30 = s3 && s3.cash, c40 = s4 && s4.cash;
economyDay();
ok(s3 && s4 && (s3.cash - c30) > (s4.cash - c40), 'prédio conservado rende mais (' + (s3.cash - c30).toFixed(3) + ' vs ' + (s4.cash - c40).toFixed(3) + ')');

// 4) modernização usa contador próprio (não o do zoneamento)
const s5 = P('z_loja', 200, 120); if (s5) { s5.zone = 4; s5.staff = 0; s5.cash = 100; s5.condition = 100; s5.up = 0; s5.eup = 0; s5.modern = 0; }
for (let i = 0; i < 12 && s5; i++) { s5.servedDay = 2400; s5.cash = Math.max(s5.cash, 50); economyDay(); }
ok(s5 && (s5.modern || 0) >= 1 && (s5.up || 0) === 0, 'modernizou sem tocar no contador do zoneamento (modern=' + (s5 && s5.modern) + ' up=' + (s5 && s5.up) + ')');

// 5) caixa limitado e sem NaN
const s6 = P('z_loja', 220, 120); if (s6) { s6.zone = 4; s6.staff = 0; s6.cash = 100000; }
economyDay();
ok(s6 && isFinite(s6.cash) && s6.cash <= 4000, 'caixa limitado a 4000 (' + (s6 && s6.cash) + ')');
if (s6) { s6.cash = NaN; economyDay(); }
ok(s6 && isFinite(s6.cash), 'caixa NaN foi saneado (' + (s6 && s6.cash) + ')');

// 6) leilão troca dono e conta a venda
if (s1) { const o0 = s1.firmOwner; let trocou = false; for (let i = 0; i < 12 && !trocou; i++) { s1.cash = -500; s1.down = 6; s1.auctionAt = 0; economyDay(); if (s1.firmOwner !== o0) trocou = true; } ok(trocou && (s1.firmSales || 0) >= 1, 'leilão trocou dono (' + o0 + ' → ' + s1.firmOwner + ')'); }

// 7) estatísticas do setor
ok(G.privateSector && G.privateSector.firms >= 4 && Object.values(G.privateSector.byType).reduce((a, b) => a + b, 0) === G.privateSector.firms, 'estatísticas do setor privado: ' + JSON.stringify(G.privateSector && { firms: G.privateSector.firms, jobs: G.privateSector.jobs, profit: Math.round(G.privateSector.profit) }));

// 8) painel do orçamento monta com o resumo do setor
globalThis.esc = s => String(s);
globalThis.slider = () => '';
try { const h = economiaHTML(); ok(h.includes('Empregos privados') && h.includes('Perfis de dono'), 'painel do orçamento mostra o setor privado'); } catch (e) { ok(false, 'economiaHTML lançou: ' + e.message); }

console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx, { filename: 'test_privado.js' });
