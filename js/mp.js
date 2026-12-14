'use strict';
// Multiplayer PvP lockstep client (whole-city duel, mode 'pvp').
// Commands are stamped with the simulation tick and applied identically
// on both clients; the relay server only forwards. Fixed 0.1 s steps in
// MP mode (see main.js) keep both simulations in the same tick sequence.
const MP_DELAY = 3; // input delay in ticks: a command recorded at tick t runs at t+3 on both clients
function mpHash() {
  let h = 0;
  const mix = n => { h = (h * 31 + Math.round(n * 100)) | 0; };
  mix(G.res.money); if (G.p1) mix(G.p1.res.money);
  mix(totalPop()); if (G.p1) mix(totalPop1());
  mix(G.buildings.length); mix(G.buildings.filter(b => b.owner === 1).length);
  mix(G.units.filter(u => u.alive && u.side === 0).length); mix(G.units.filter(u => u.alive && u.side === 1).length);
  mix(G.buildings.reduce((a, b) => a + b.hp, 0));
  return (h >>> 0).toString(16);
}
function mpSend(obj) {
  const mp = G.mp; if (!mp || !mp.ws || mp.ws.readyState !== 1) return;
  try { mp.ws.send(JSON.stringify(obj)); } catch (e) { /* relay will report */ }
}
function mpRecord(cmd) {
  const mp = G.mp; if (!mp || !mp.active || mp.replaying) return;
  cmd.tick = mp.tick + MP_DELAY; cmd.owner = mp.side;
  mp.pending.push(cmd); // local execution deferred to the same lockstep tick as the peer
  mpSend({ type: 'cmd', cmd });
}
function mpApply(cmd) {
  const mp = G.mp; if (!mp) return;
  mp.replaying = true;
  // player 2 pays from its own treasury (G.p1); materials stay pooled in the shared storages
  const swap = cmd.owner === 1 && G.p1 && ['build', 'streetUp', 'streetFree', 'flatten', 'trade'].includes(cmd.k);
  const m0 = G.res.money; if (swap) G.res.money = G.p1.res.money;
  const own = ids => (ids || []).map(uById).filter(u => u && u.side === cmd.owner);
  try {
    if (cmd.k === 'build') { if (tryPlace(cmd.type, cmd.x, cmd.y, true, cmd.rot || 0)) { const b = buildingAt(cmd.x, cmd.y); if (b) b.owner = cmd.owner; } }
    else if (cmd.k === 'omove') { const us = own(cmd.ids); if (us.length) orderMove(us, cmd.x, cmd.y, cmd.am); }
    else if (cmd.k === 'oatk') { const us = own(cmd.ids), t = uById(cmd.tid); if (us.length && t) orderAttack(us, t); }
    else if (cmd.k === 'demo') { const b = bById(cmd.bid); if (b && (b.owner || 0) === cmd.owner) demolish(b); }
    else if (cmd.k === 'law') { if (cmd.owner === 1 && G.p1) { G.p1.laws[cmd.axis] = cmd.val; } else if (typeof setLaw === 'function') setLaw(cmd.axis, cmd.val); }
    else if (cmd.k === 'research') { if (cmd.owner === 1 && G.p1) G.p1.research.current = cmd.tech; else G.research.current = cmd.tech; }
    else if (cmd.k === 'trade') { if (cmd.owner === 1 && typeof p1Trade === 'function') p1Trade(cmd.fid, cmd.res, cmd.buy); else doTrade(cmd.fid, cmd.res, cmd.buy); }
    else if (cmd.k === 'pdiplo') { if (typeof applyPvpDiplo === 'function') applyPvpDiplo(cmd.kind); }
    else if (cmd.k === 'budget') { const B0 = cmd.owner === 1 && G.p1 ? G.p1.budget : ensureBudget(); const id = cmd.id, v = cmd.v; if (id[0] === 'c') B0.classTax[id.slice(1)] = v; else if (id[0] === 's') B0.sectorTax[id.slice(1)] = v; else if (id[0] === 'd') B0.dept[id.slice(1)] = v; else if (id[0] === 'x') B0.district[id.slice(1)] = v; }
    else if (cmd.k === 'nukeAir') { if (typeof launchNukeAir === 'function') launchNukeAir(cmd.x, cmd.y, cmd.kind); }
    else if (cmd.k === 'nukeSilo') { if (typeof launchNukeSilo === 'function') launchNukeSilo(cmd.x, cmd.y, cmd.kind, cmd.bid ? bById(cmd.bid) : null); }
    else if (cmd.k === 'plant') { const u = uById(cmd.uid); if (u && typeof plantNuke === 'function') plantNuke(u, cmd.x, cmd.y, cmd.kind); }
    else if (cmd.k === 'streetUp') { if (typeof upgradeStreet === 'function') upgradeStreet(cmd.sid, cmd.type, { replay: true }); }
    else if (cmd.k === 'streetFree') { if (typeof buildFreehand === 'function') buildFreehand(cmd.pts, cmd.type, { tunnel: cmd.tunnel, replay: true }); }
    else if (cmd.k === 'flatten') { if (typeof flattenArea === 'function') flattenArea(cmd.x0, cmd.y0, cmd.x1, cmd.y1, { replay: true }); }
    else if (cmd.k === 'barter') { if (typeof barterTrade === 'function') barterTrade(cmd.fid, cmd.giveRes, cmd.giveQ, cmd.getRes, { replay: true }); }
    else if (cmd.k === 'gsell') { if (typeof globalSell === 'function') globalSell(cmd.res, cmd.q, { replay: true }); }
    else if (cmd.k === 'plock') { if (typeof setPriceLock === 'function') setPriceLock(cmd.res, cmd.min, cmd.max, { replay: true }); }
    else if (cmd.k === 'subsidio') { if (typeof setSubsidy === 'function') setSubsidy(cmd.sector, cmd.amount, { replay: true }); }
    else if (cmd.k === 'nodeDev') { if (typeof developNode === 'function') developNode(cmd.id, { replay: true }); }
    else if (cmd.k === 'treaty') { if (typeof proposeTreaty === 'function') proposeTreaty(cmd.fid, cmd.type, cmd.terms); }
    else if (cmd.k === 'dheat') { if (typeof setDistrictHeat === 'function') setDistrictHeat(cmd.id, cmd.off, { replay: true }); }
    else if (cmd.k === 'cargoAdd') { if (typeof addCargoRoute === 'function') addCargoRoute(cmd.from, cmd.to, cmd.res, cmd.amount, { replay: true }); }
    else if (cmd.k === 'cargoDel') { if (typeof removeCargoRoute === 'function') removeCargoRoute(cmd.i, { replay: true }); }
    else if (cmd.k === 'bact') { const bb = bById(cmd.bid); if (bb) { if (cmd.act === 'pause') toggleWorkPause(bb, { replay: true }); else privatizeBuilding(bb, { replay: true }); } }
  } catch (e) { console.error('mp apply', e); }
  if (swap) { G.p1.res.money = G.res.money; G.res.money = m0; }
  mp.replaying = false;
}
function mpCanStep() {
  const mp = G.mp;
  if (!mp || !mp.active) return true;
  return mp.peerTick >= mp.tick - MP_DELAY + 1;
}
function mpFrame() {
  const mp = G.mp; if (!mp || !mp.active) return;
  // apply due remote commands in stamp order, then advance the tick
  mp.pending.sort((a, b) => a.tick - b.tick);
  while (mp.pending.length && mp.pending[0].tick <= mp.tick) mpApply(mp.pending.shift());
  mp.tick++;
  mpSend({ type: 'hb', tick: mp.tick });
  if (mp.tick % 600 === 0) {
    const hv = mpHash(); mp.hashes[mp.tick] = hv; mpSend({ type: 'hash', tick: mp.tick, value: hv });
    const ph = mp.peerHash; // peer got here first: compare now
    if (ph && ph.tick === mp.tick && ph.value !== hv) { log(`MP: DESSINCRONIA no tick ${mp.tick} — ressincronizando pelo anfitrião.`, 'bad'); if (mp.role === 'host') mpSnapshot(mp); else mpSend({ type: 'snapreq' }); }
    mp.peerHash = null;
  }
}
registerSystem({ name: 'mp04', phase: 'frame', order: 99, fn: mpFrame });

// command capture at the existing entry points (local actions only)
(function hookMp() {
  const tp = tryPlace;
  tryPlace = function (type, x, y, quiet, rot) {
    if (G && G.mp && G.mp.active && !G.mp.replaying && !quiet) { mpRecord({ k: 'build', type, x, y, rot: rot || 0 }); return true; } // deferred to the lockstep tick
    return tp.apply(this, arguments);
  };
  const om = orderMove;
  orderMove = function (units, x, y, attackMove, opts) {
    if (G && G.mp && G.mp.active && !G.mp.replaying && units && units.length) { mpRecord({ k: 'omove', ids: units.map(u => u.id), x, y, am: !!attackMove }); return; }
    return om.apply(this, arguments);
  };
  const oa = orderAttack;
  orderAttack = function (units, target) {
    if (G && G.mp && G.mp.active && !G.mp.replaying && units && units.length && target) { mpRecord({ k: 'oatk', ids: units.map(u => u.id), tid: target.id }); return; }
    return oa.apply(this, arguments);
  };
  const dm = demolish;
  demolish = function (b) {
    if (G && G.mp && G.mp.active && !G.mp.replaying && b) { mpRecord({ k: 'demo', bid: b.id }); return true; }
    return dm.apply(this, arguments);
  };
  const sl = setLaw;
  setLaw = function (axis, val) {
    if (G && G.mp && G.mp.active && !G.mp.replaying) { mpRecord({ k: 'law', axis, val }); return; }
    return sl.apply(this, arguments);
  };
  const dt2 = doTrade;
  doTrade = function (fid, res, buying) {
    if (G && G.mp && G.mp.active && !G.mp.replaying) { mpRecord({ k: 'trade', fid, res, buy: !!buying }); return; }
    return dt2.apply(this, arguments);
  };
})();

// ---------- connection ----------
// Host decides the seed and starts the duel when the relay pairs both players; the joiner
// rebuilds the same world from that seed. Both then run fixed 0.1 s lockstep ticks.
function mpBegin(mp, seed, quiet) {
  newGame('pvp', { seed });
  Object.assign(mp, { active: true, tick: 0, peerTick: 0, pending: [], hashes: {}, replaying: false, seed });
  G.mp = mp; G._mpAcc = 0; G.paused = false; G.speed = 1;
  if (typeof UI !== 'undefined' && UI.modal && typeof closeModal === 'function') closeModal(); // menu backdrop drift would drag the camera
  centerOnPalace(6);
  if (!quiet) log(`MP: duelo iniciado — você é o jogador ${mp.side + 1} (${mp.side ? 'leste' : 'oeste'} do rio). Semente ${seed}. Trégua de 35 dias.`, 'event');
}
function mpSnapshot(mp) { // host: send its state and reload it so both sides hold the identical save
  const txt = serializeGame(), tick = mp.tick, pend = mp.pending.slice();
  mpSend({ type: 'snap', data: txt, tick, pending: pend });
  loadFromString(txt); G.mp = mp; mp.pending = pend;
}
function mpUrlDefault() {
  try { const q = new URLSearchParams(location.search).get('mp'); if (q) return q; } catch (e) { /* no URL */ }
  try { const s = localStorage.getItem('sdf_mp_url'); if (s) return s; } catch (e) { /* no storage */ }
  return 'ws://localhost:7777';
}
function mpConnect(role, url) {
  if (typeof WebSocket === 'undefined') { log('WebSocket indisponível neste ambiente.', 'bad'); return null; }
  if (typeof location !== 'undefined' && location.protocol === 'https:' && /^ws:\/\//.test(url) && !/^ws:\/\/(localhost|127\.0\.0\.1)/.test(url)) {
    log('MP: esta página é HTTPS — o navegador bloqueia ws://. Use um endereço wss:// (ex.: túnel do servidor) ou rode o jogo localmente.', 'bad'); return null;
  }
  try { localStorage.setItem('sdf_mp_url', url); } catch (e) { /* ignore */ }
  if (G && G.mp && G.mp.ws) try { G.mp.ws.close(); } catch (e) { /* already closed */ }
  let ws; try { ws = new WebSocket(url); } catch (e) { log('MP: endereço inválido (' + url + ').', 'bad'); return null; }
  const mp = { active: false, side: role === 'host' ? 0 : 1, role, tick: 0, peerTick: 0, pending: [], hashes: {}, replaying: false, ws };
  G.mp = mp;
  ws.onopen = () => log(`MP: conectado ao servidor (${url}). Aguardando o adversário…`, 'good');
  ws.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    if (m.type === 'side') { mp.side = m.side; mp.role = m.side === 0 ? 'host' : 'join'; }
    else if (m.type === 'full') log('MP: a sala já tem dois jogadores.', 'bad');
    else if (m.type === 'start') {
      if (mp.role === 'host') { const seed = 1 + Math.floor(Math.random() * 0x7ffffffe); mpSend({ type: 'init', seed }); mpBegin(mp, seed); }
    }
    else if (m.type === 'init' && mp.role !== 'host') mpBegin(mp, m.seed);
    else if (m.type === 'cmd') { mp.pending.push(m.cmd); }
    else if (m.type === 'hb') mp.peerTick = Math.max(mp.peerTick, m.tick || 0);
    else if (m.type === 'hash') {
      const mine = mp.hashes[m.tick];
      if (mine && mine !== m.value) { log(`MP: DESSINCRONIA no tick ${m.tick} (${mine} ≠ ${m.value}) — ressincronizando pelo anfitrião.`, 'bad'); if (mp.role === 'host') mpSnapshot(mp); else mpSend({ type: 'snapreq' }); }
      else if (!mine) mp.peerHash = m;
    }
    else if (m.type === 'snapreq' && mp.role === 'host') mpSnapshot(mp);
    else if (m.type === 'snap' && mp.role !== 'host') {
      const mine = mp.pending.filter(c => c.owner === mp.side && c.tick > m.tick);
      loadFromString(m.data); G.mp = mp; mp.tick = m.tick; mp.peerTick = m.tick; mp.hashes = {};
      mp.pending = (m.pending || []).concat(mine.filter(c => !(m.pending || []).some(p => p.tick === c.tick && p.owner === c.owner && p.k === c.k)));
      log('MP: estado do anfitrião aplicado — ressincronizado.', 'good');
    }
    else if (m.type === 'peer-off') { mp.active = false; log('MP: adversário desconectou — partida em pausa.', 'bad'); }
  };
  ws.onclose = () => { if (mp.active) log('MP: conexão encerrada.', 'bad'); mp.active = false; };
  ws.onerror = () => log(typeof location !== 'undefined' && location.protocol === 'https:' && /^ws:\/\//.test(url) ? 'MP: o navegador bloqueou ws:// nesta página HTTPS. Exponha o servidor por um túnel HTTPS e use o endereço wss:// (veja MULTIPLAYER.md).' : 'MP: erro de conexão — o servidor está rodando? (node tools/mp-server.js)', 'bad');
  return mp;
}
// ---------- connection UI ----------

window.addEventListener('load', () => {
  const sys = document.getElementById('sys'); if (!sys) return;
  const btn = document.createElement('button'); btn.textContent = 'MP'; btn.title = 'Duelo PvP (lockstep): hospedar ou entrar numa partida';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;top:60px;right:8px;z-index:40;background:#1a1e23;border:1px solid #4a5056;padding:10px;width:280px;display:none';
  panel.innerHTML = `<b style="color:#d99b26">DUELO PvP</b><div class="small dim">Dois jogadores, mesmo mapa. Os dois apontam para o mesmo servidor (<span class="dim">node tools/mp-server.js</span>); o primeiro a conectar é o jogador 1 e o duelo começa sozinho quando o segundo entra. Em página HTTPS use wss://.</div>
    <label class="chk">Servidor <input id="mpUrl" style="width:170px"></label>
    <div class="row"><button id="mpHost">Conectar e jogar</button></div><div id="mpStat" class="small dim"></div>`;
  document.body.appendChild(panel); sys.appendChild(btn);
  btn.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
  panel.querySelector('#mpUrl').value = mpUrlDefault();
  panel.querySelector('#mpHost').onclick = () => mpConnect('auto', panel.querySelector('#mpUrl').value.trim());
  setInterval(() => {
    const mp = G && G.mp, st = panel.querySelector('#mpStat'); if (!st) return;
    st.textContent = !mp ? 'Desconectado.' : !mp.ws || mp.ws.readyState !== 1 ? 'Sem conexão.' : !mp.active ? 'Conectado — aguardando o adversário…' : `Jogador ${mp.side + 1} · tick ${mp.tick} · adversário ${mp.peerTick}${mpCanStep() ? '' : ' · esperando rede'}`;
  }, 500);
});
