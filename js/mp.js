'use strict';
// Multiplayer PvP lockstep client (whole-city duel, mode 'pvp').
// Commands are stamped with the simulation tick and applied identically
// on both clients; the relay server only forwards. Fixed 0.1 s steps in
// MP mode (see main.js) keep both simulations in the same tick sequence.
let mpState = null;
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
  cmd.tick = mp.tick + 2; cmd.owner = mp.side;
  mp.pending.push(cmd); // local execution deferred to the same lockstep tick as the peer
  mpSend({ type: 'cmd', cmd });
}
function mpApply(cmd) {
  const mp = G.mp; if (!mp) return;
  mp.replaying = true;
  try {
    if (cmd.k === 'build') { if (tryPlace(cmd.type, cmd.x, cmd.y, true, cmd.rot || 0)) { const b = buildingAt(cmd.x, cmd.y); if (b) b.owner = cmd.owner; } }
    else if (cmd.k === 'omove') { const us = (cmd.ids || []).map(uById).filter(Boolean); if (us.length) orderMove(us, cmd.x, cmd.y, cmd.am); }
    else if (cmd.k === 'oatk') { const us = (cmd.ids || []).map(uById).filter(Boolean), t = uById(cmd.tid); if (us.length && t) orderAttack(us, t); }
    else if (cmd.k === 'demo') { const b = bById(cmd.bid); if (b) demolish(b); }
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
  } catch (e) { console.error('mp apply', e); }
  mp.replaying = false;
}
function mpCanStep() {
  const mp = G.mp;
  if (!mp || !mp.active) return true;
  return mp.peerTick >= mp.tick + 1;
}
function mpFrame() {
  const mp = G.mp; if (!mp || !mp.active) return;
  // apply due remote commands in stamp order, then advance the tick
  mp.pending.sort((a, b) => a.tick - b.tick);
  while (mp.pending.length && mp.pending[0].tick <= mp.tick) mpApply(mp.pending.shift());
  mp.tick++;
  if (mp.tick % 5 === 0) mpSend({ type: 'hb', tick: mp.tick });
  if (mp.tick % 1800 === 0) { const hv = mpHash(); mp.hashes[mp.tick] = hv; mpSend({ type: 'hash', tick: mp.tick, value: hv }); }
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

// ---------- connection UI ----------
function mpConnect(role, url) {
  if (typeof WebSocket === 'undefined') { log('WebSocket indisponível neste ambiente.', 'bad'); return; }
  const ws = new WebSocket(url);
  G.mp = { active: false, side: role === 'host' ? 0 : 1, tick: 0, peerTick: 0, pending: [], hashes: {}, replaying: false, ws };
  ws.onopen = () => { log(`MP: conectado como jogador ${G.mp.side + 1} (${url}).`, 'good'); };
  ws.onmessage = ev => {
    let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
    const mp = G.mp; if (!mp) return;
    if (m.type === 'side') { mp.side = m.side; }
    else if (m.type === 'start') { mp.active = true; log('MP: adversário conectado — duelo iniciado (trégua de 35 dias).', 'event'); }
    else if (m.type === 'cmd') { mp.pending.push(m.cmd); mp.peerTick = Math.max(mp.peerTick, m.cmd.tick || 0); }
    else if (m.type === 'hb') mp.peerTick = Math.max(mp.peerTick, m.tick || 0);
    else if (m.type === 'hash') {
      mp.peerTick = Math.max(mp.peerTick, m.tick || 0);
      const mine = mp.hashes[m.tick];
      if (mine && mine !== m.value) { log(`DESYNC no dia ${Math.floor(m.tick / 1800)} (hash ${mine} ≠ ${m.value}) — pedindo snapshot ao anfitrião.`, 'bad'); mpSend({ type: 'snapreq' }); }
    } else if (m.type === 'snap' && role === 'join') { loadFromString(m.data); G.mp = mp; mp.active = true; log('MP: snapshot do anfitrião aplicado (ressincronizado).', 'good'); }
    else if (m.type === 'snapreq' && role === 'host') {
      // host answers with a full save string (saveGame writes it to the local slot)
      try { saveGame('mp-snap', true); const raw = localStorage.getItem('soberania_save_mp-snap') || localStorage.getItem('soberania_save'); if (raw) mpSend({ type: 'snap', data: raw }); } catch (e) { console.error(e); }
    } else if (m.type === 'peer-off') { log('MP: adversário desconectou.', 'bad'); }
  };
  ws.onclose = () => { log('MP: conexão encerrada.', 'warn'); if (G.mp) G.mp.active = false; };
  ws.onerror = () => log('MP: erro de conexão (servidor rodando? tools/mp-server.js, porta 7777).', 'bad');
}
window.addEventListener('load', () => {
  const sys = document.getElementById('sys'); if (!sys) return;
  const btn = document.createElement('button'); btn.textContent = 'MP'; btn.title = 'Duelo PvP (lockstep): hospedar ou entrar numa partida';
  const panel = document.createElement('div');
  panel.style.cssText = 'position:fixed;top:60px;right:8px;z-index:40;background:#1a1e23;border:1px solid #4a5056;padding:10px;width:280px;display:none';
  panel.innerHTML = `<b style="color:#d99b26">DUELO PvP</b><div class="small dim">Modo "Duelo PvP" no Novo Jogo, dois jogadores, mesmo mapa. Servidor: <span class="dim">node tools/mp-server.js</span></div>
    <label class="chk">Servidor <input id="mpUrl" value="ws://localhost:7777" style="width:170px"></label>
    <div class="row"><button id="mpHost">Hospedar (jogador 1)</button><button id="mpJoin">Entrar (jogador 2)</button></div>
    <button id="mpStart" class="big">Iniciar novo duelo</button><div id="mpStat" class="small dim"></div>`;
  document.body.appendChild(panel); sys.appendChild(btn);
  btn.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
  panel.querySelector('#mpHost').onclick = () => mpConnect('host', panel.querySelector('#mpUrl').value.trim());
  panel.querySelector('#mpJoin').onclick = () => mpConnect('join', panel.querySelector('#mpUrl').value.trim());
  panel.querySelector('#mpStart').onclick = () => { newGame('pvp'); panel.style.display = 'none'; log('Duelo PvP iniciado localmente — conecte o adversário pelo botão MP.', 'event'); };
});
