const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(process.argv[2]);
const ctx = { console, Math, JSON, Date }; vm.createContext(ctx);
let src = '';
for (const f of ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js'])
  src += fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '') + '\n';
src += `
let fogDirty = false; let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + m); if (!c) fails++; };
const run = days => { const t = G.time + days; while (G.time < t) { simTick(0.05); runSystems('frame', 0.05); if (G.activeEvent) resolveEvent(0); } };
initGame(31); G.testFast = true; rebuildUID(); G.nextRaidDay = 9999;
ok(Object.keys(G.politics.blocs).length === 6 && Object.values(G.politics.cabinet).every(c => c && c.name), 'blocos e gabinete inicializados');
// ministro competente x incompetente altera produção
G.politics.cabinet.industria.comp = 1.0; const hi = lawMods().prod;
G.politics.cabinet.industria.comp = 0.1; const lo = lawMods().prod;
ok(hi > lo * 1.05, 'competência do Ministro da Indústria altera produção (' + hi.toFixed(2) + ' vs ' + lo.toFixed(2) + ')');
// leis movem a aprovação dos blocos
setLaw('jornada', 'j12'); run(12);
const sind12 = G.politics.blocs.sindicatos.approval;
G.lawCd = {}; setLaw('jornada', 'j8'); run(15);
ok(G.politics.blocs.sindicatos.approval > sind12 + 3, 'sindicatos aprovam turno de 8h (' + sind12.toFixed(0) + ' → ' + G.politics.blocs.sindicatos.approval.toFixed(0) + ')');
// exigência: força insatisfação nos militares e verifica geração e falha
G.politics.blocs.militares.power = 60; G.politics.blocs.militares.approval = 10;
G.politics.demands = [{ bloc: 'militares', id: 'municao', text: 'teste', check: 'res:ammo>=9999', fail: 'coup', until: G.time + 1 }];
const loy0 = G.soc.loyalty; run(2);
ok(G.soc.loyalty < loy0 && (G.politics.coupRisk || 0) >= 1, 'exigência ignorada gera conspiração e queda de lealdade');
G.politics.demands = [{ bloc: 'sindicatos', id: 'turno8', text: 'teste', check: 'law:jornada=j8', fail: 'strike', until: G.time + 5 }];
const ap0 = G.politics.blocs.sindicatos.approval; run(1.2);
ok(!G.politics.demands.some(d => d.id === 'turno8') && G.politics.blocs.sindicatos.approval > ap0, 'exigência atendida sai da lista e dá aprovação');
// nomeação
const cand = G.politics.candidates.defesa[0];
appoint('defesa', cand.id);
ok(G.politics.cabinet.defesa.id === cand.id && G.politics.candidates.defesa.length === 3, 'nomeação troca ministro e repõe candidatos');
// longa: estabilidade numérica
run(80);
ok(Object.values(G.politics.blocs).every(s => isFinite(s.power) && isFinite(s.approval)), 'blocos numéricos após 80 dias');
console.log('   blocos:', Object.entries(G.politics.blocs).map(([k, s]) => k + ' p' + Math.round(s.power) + '/a' + Math.round(s.approval)).join(' '));
console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
`;
vm.runInContext(src, ctx);
