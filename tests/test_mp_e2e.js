// End-to-end MP test: real relay (tools/mp-server.js), real WebSockets, real handshake and
// lockstep gating. Two headless clients; checks seed sync, progress, P2 control, money, resync.
// Usage: node test_mp_e2e.js
const fs = require('fs'), vm = require('vm'), path = require('path'), { spawn } = require('child_process');
const dir = path.resolve(__dirname, '..');
const FILES = fs.readFileSync(path.join(__dirname, 'test_pvp.js'), 'utf8').match(/const FILES = (\[[^\]]+\])/)[1];
const SRC = JSON.parse(FILES.replace(/'/g, '"')).map(f => fs.readFileSync(path.join(dir, 'js', f), 'utf8').replace("'use strict';", '')).join('\n');
const PORT = 7790 + Math.floor(Math.random() * 100);
let fails = 0;
const ok = (c, m) => { console.log((c ? 'OK    ' : 'FALHA ') + m); if (!c) fails++; };
const wait = ms => new Promise(r => setTimeout(r, ms));

function client(name) {
  const ctx = { console, Math, JSON, Date, WebSocket, URLSearchParams, performance: require('perf_hooks').performance, setTimeout, setInterval, clearInterval };
  ctx.window = { addEventListener() { }, removeEventListener() { } };
  ctx.localStorage = { getItem: () => null, setItem() { } };
  ctx.document = { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, classList: { add() { }, remove() { }, toggle() { } }, querySelector: () => null, appendChild() { } }), body: { classList: { toggle() { }, add() { }, remove() { } }, appendChild() { } } };
  ctx.UI = { contractor: false, placing: null, rot: 0, planMode: false, buildOpen: false, bp: null, formation: 'bloco', modal: null, cat: 'hab', buildQuery: '' };
  ctx.cv = { width: 1280, height: 720 };
  vm.createContext(ctx);
  vm.runInContext(SRC + `
if (typeof cam === 'undefined') globalThis.cam = { x: 0, y: 0, z: 6 };
initGame(1, 'campanha'); G.sel = []; G.selB = null;
globalThis.__logs = []; const __log0 = log; log = function (m, t) { __logs.push(m); return __log0.apply(this, arguments); };
// main.js frame loop, MP branch only (fixed 0.1 s steps gated by the peer)
globalThis.__frame = function (rdt) {
  if (!G.mp || !G.mp.active) return 0;
  G._mpAcc = (G._mpAcc || 0) + rdt; let guard = 0, n = 0;
  while (G._mpAcc >= 0.1 && guard++ < 8 && mpCanStep()) { G._mpAcc -= 0.1; simTick(0.1); runSystems('frame', 0.1); n++; }
  if (guard >= 8) G._mpAcc = 0; return n;
};`, ctx, { filename: name + '.js' });
  return ctx;
}
const run = (c, code) => vm.runInContext(code, c);

(async () => {
  const relay = spawn(process.execPath, [path.join(dir, 'tools', 'mp-server.js'), String(PORT)], { stdio: 'pipe' });
  await new Promise(r => relay.stdout.once('data', r));
  const A = client('A'), B = client('B');
  try {
    run(A, `mpConnect('auto', 'ws://127.0.0.1:${PORT}/teste')`); await wait(150);
    run(B, `mpConnect('auto', 'ws://127.0.0.1:${PORT}/teste')`);
    for (let i = 0; i < 40 && !(run(A, 'G.mp && G.mp.active') && run(B, 'G.mp && G.mp.active')); i++) await wait(50);
    ok(run(A, 'G.mp.active') && run(B, 'G.mp.active'), 'os dois clientes entram no duelo sozinhos');
    ok(run(A, 'G.mp.side') === 0 && run(B, 'G.mp.side') === 1, 'primeiro é o jogador 1, segundo o jogador 2');
    ok(run(A, 'G.seed') === run(B, 'G.seed') && run(A, 'G.mode') === 'pvp', 'mesma semente nos dois (' + run(A, 'G.seed') + ')');
    ok(run(A, 'mpHash()') === run(B, 'mpHash()'), 'estado inicial idêntico');
    ok(run(B, 'mySide()') === 1, 'jogador 2 controla o lado 1');
    // play: frames of ~33 ms on both, with real network in between
    const playTicks = async target => { for (let i = 0; i < 4000 && (run(A, 'G.mp.tick') < target || run(B, 'G.mp.tick') < target); i++) { run(A, '__frame(0.12)'); run(B, '__frame(0.12)'); await wait(2); } };
    await playTicks(30);
    ok(run(A, 'G.mp.tick') >= 30 && run(B, 'G.mp.tick') >= 30, 'a partida avança (ticks ' + run(A, 'G.mp.tick') + '/' + run(B, 'G.mp.tick') + ') — sem travar no tick 0');
    // P2 builds a block next to its palace and moves its militia; P1 builds too
    run(B, `{ const p = G.buildings.find(b => b.type === 'prefeitura' && b.owner === 1); let done = false;
      for (let r = 6; r < 30 && !done; r++) for (let a = 0; a < 6.28 && !done; a += 0.4) { const x = Math.round(p.x + Math.cos(a) * r), y = Math.round(p.y + Math.sin(a) * r); if (canPlace('bloco', x, y, false, 0).ok) { globalThis.__bx = [x, y]; tryPlace('bloco', x, y, false, 0); done = true; } } }`);
    run(B, `{ const us = G.units.filter(u => u.side === 1 && u.alive); orderMove(us, us[0].x - 6, us[0].y, false); }`);
    run(B, `{ const us = G.units.filter(u => u.side === 0 && u.alive); orderMove(us, 300, 250, false); }`); // must be ignored: not P2's units
    run(A, `{ const p = G.buildings.find(b => b.type === 'prefeitura' && (b.owner || 0) === 0); for (let r = 6; r < 30; r++) { const x = p.x + r, y = p.y + 6; if (canPlace('bloco', x, y, false, 0).ok) { tryPlace('bloco', x, y, false, 0); break; } } }`);
    const t0 = run(A, 'G.mp.tick');
    await playTicks(t0 + 20);
    const own1 = c => run(c, `G.buildings.filter(b => b.owner === 1 && b.type === 'bloco').length`);
    ok(own1(A) === 1 && own1(B) === 1, 'obra do jogador 2 aparece nos dois clientes, com dono = jogador 2');
    ok(run(A, 'G.units.filter(u => u.side === 0 && u.alive).every(u => !u.order || u.order.type !== "move" || Math.abs(u.order.x - 300) > 1)'), 'jogador 2 não consegue mandar nas tropas do jogador 1');
    ok(run(A, 'G.units.some(u => u.side === 1 && u.order)') && run(B, 'G.units.some(u => u.side === 1 && u.order)'), 'ordem do jogador 2 chega às tropas dele nos dois lados');
    ok(run(A, 'mpHash()') === run(B, 'mpHash()'), 'hash igual depois dos comandos cruzados');
    // longer run to the first hash exchange
    await playTicks(620);
    ok(run(A, 'mpHash()') === run(B, 'mpHash()') && !run(A, '__logs.some(m => /DESSINCRONIA/.test(m))'), 'sem dessincronia até o tick ' + run(A, 'G.mp.tick'));
    // forced desync on the joiner → detected at the next check → host snapshot → identical again
    run(B, 'G.res.money += 777');
    await playTicks(1220);
    await wait(300); run(A, '__frame(0.12)'); run(B, '__frame(0.12)'); await wait(300);
    ok(run(B, '__logs.some(m => /DESSINCRONIA/.test(m))'), 'dessincronia forçada é detectada');
    ok(run(B, '__logs.some(m => /ressincronizado/.test(m))'), 'snapshot do anfitrião aplicado no jogador 2');
    await playTicks(run(A, 'G.mp.tick') + 30);
    ok(run(A, 'mpHash()') === run(B, 'mpHash()'), 'depois do snapshot os estados voltam a bater (' + run(A, 'mpHash()') + ')');
    // a third player is refused; disconnect pauses the peer
    const C = client('C'); run(C, `mpConnect('auto', 'ws://127.0.0.1:${PORT}/teste')`); await wait(300);
    ok(run(C, '__logs.some(m => /já tem dois/.test(m))'), 'terceiro jogador é recusado');
    run(B, 'G.mp.ws.close()'); await wait(300);
    ok(!run(A, 'G.mp.active') && run(A, '__logs.some(m => /desconectou/.test(m))'), 'queda do adversário pausa a partida');
  } catch (e) { console.error(e); fails++; }
  relay.kill();
  console.log(fails ? fails + ' FALHA(S)' : 'TODOS OS TESTES PASSARAM');
  process.exit(fails ? 1 : 0);
})();
