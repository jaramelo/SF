// PvP lockstep test: two headless clients, same seed, commands relayed
// in-memory. Final state hashes must match after 200 days of fixed steps.
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.resolve(__dirname, '..');
const FILES = ['data.bundle.js', 'data.js', 'core.js', 'engineering.js', 'world.js', 'combat.js', 'logistics.js', 'transport.js', 'networks.js', 'needs.js', 'rail.js', 'regional.js', 'politics.js', 'research.js', 'streets.js', 'zoning.js', 'agents.js', 'services.js', 'economy.js', 'urbanwar.js', 'metropole.js', 'poder.js', 'polimento.js', 'batalha.js', 'angulo.js', 'profundidade.js', 'profundidade2.js', 'cidade2.js', 'sistemas04.js', 'main.js', 'mp.js'];
const SRC = FILES.map(f => fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '')).join('\n');
let failures = 0;
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!failures && !c) failures = 1; };

function makeClient(side) {
  const ctx = { console, Math, JSON, Date, performance: require('perf_hooks').performance, setTimeout, setInterval, clearInterval };
  ctx.window = { addEventListener() { }, removeEventListener() { } };
  ctx.document = { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() { }, remove() { }, toggle() { } }, querySelector: () => null, appendChild() { } }), body: { classList: { toggle() { }, add() { }, remove() { } }, appendChild() { } } };
  ctx.UI = { contractor: false, placing: null, rot: 0, planMode: false, buildOpen: false, bp: null, formation: 'bloco', modal: null, cat: 'hab', buildQuery: '' };
  ctx.__inbox = [];
  ctx.__ws = { readyState: 1, send(s) { const o = JSON.parse(s); const peer = ctx.__peer; if (!peer) return; if (o.type === 'cmd') peer.__inbox.push(o.cmd); } };
  vm.createContext(ctx);
  vm.runInContext(SRC + `
initGame(4242, 'pvp'); G.daySec = 12; G.sel = []; G.selB = null; rebuildUID(); ensureMetro(); revealAround(420, 250, 80);
G.mp = { active: true, side: ${side}, tick: 0, peerTick: 1e9, pending: [], hashes: {}, replaying: false, ws: globalThis.__ws };
`, ctx, { filename: 'pvp' + side + '.js' });
  return ctx;
}
const A = makeClient(0), B = makeClient(1);
A.__peer = B; B.__peer = A;

const DAYS = 200, STEPS = 12;
let stepCount = 0;
for (let day = 0; day < DAYS; day++) {
  for (let s = 0; s < STEPS; s++) {
    stepCount++;
    if (stepCount === 500) vm.runInContext(`tryPlace('bloco', 195, 240, false, 0);`, A);
    if (stepCount === 700) vm.runInContext(`tryPlace('bloco', 408, 240, false, 0);`, B);
    if (stepCount === 900) vm.runInContext(`{ const us = G.units.filter(u => u.side === 0 && u.kind === 'inf'); orderMove(us, 300, 250, false); }`, A);
    if (stepCount === 1100) vm.runInContext(`{ const us = G.units.filter(u => u.side === 1 && u.kind === 'inf'); orderMove(us, 300, 254, false); }`, B);
    for (const ctx of [A, B]) {
      vm.runInContext(`{ const q = globalThis.__inbox; for (const c of q) { G.mp.pending.push(c); G.mp.peerTick = Math.max(G.mp.peerTick, c.tick || 0); } q.length = 0; }`, ctx);
      vm.runInContext(`simTick(1.0); runSystems('frame', 1.0);`, ctx);
    }
    if (stepCount % 120 === 0) {
      const ha = vm.runInContext(`mpHash()`, A), hb = vm.runInContext(`mpHash()`, B);
      if (ha !== hb) {
        const det2 = c => vm.runInContext(`({ m0: Math.round(G.res.money), p0: totalPop(), b: G.buildings.length, u: G.units.filter(u => u.alive).length, t: Math.round(G.time * 100) / 100 })`, c);
        console.log('primeira divergencia passo', stepCount, ha, hb, 'A:', JSON.stringify(det2(A)), 'B:', JSON.stringify(det2(B)));
        break;
      }
    }
  }
  if (vm.runInContext(`mpHash()`, A) !== vm.runInContext(`mpHash()`, B)) break;
}
const hashA = vm.runInContext(`mpHash()`, A);
const hashB = vm.runInContext(`mpHash()`, B);
const cnt = c => vm.runInContext(`({ b0: G.buildings.filter(b => (b.owner || 0) === 0).length, b1: G.buildings.filter(b => b.owner === 1).length, tick: G.mp.tick })`, c);
const ca = cnt(A), cb = cnt(B);
const det = c => vm.runInContext(`({ m0: Math.round(G.res.money), m1: G.p1 ? Math.round(G.p1.res.money) : -1, p0: totalPop(), p1: totalPop1(), hp: Math.round(G.buildings.reduce((a, b) => a + b.hp, 0)), u0: G.units.filter(u => u.alive && u.side === 0).length, u1: G.units.filter(u => u.alive && u.side === 1).length, rngState: 'n/a' })`, c);
console.log('A:', JSON.stringify(det(A)));
console.log('B:', JSON.stringify(det(B)));
ok(ca.b1 > 0 && cb.b0 > 0, `construcoes cruzaram (A ve b1=${ca.b1}, B ve b0=${cb.b0})`);
ok(hashA === hashB, `hash final igual (${hashA} vs ${hashB}) ticks ${ca.tick}/${cb.tick}`);
console.log(failures ? 'FALHOU' : 'TODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
