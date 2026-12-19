'use strict';
// =====================================================================
// LOOP PRINCIPAL, ENTRADA E SALVAMENTO
// =====================================================================

const KEYS = {};
const mouse = { x: 0, y: 0, down: false, btn: -1, wx: 0, wy: 0, mid: false, lastX: 0, lastY: 0 };

function newGame(mode, rules) {
  initGame(rules && rules.seed ? rules.seed : undefined, mode, rules);
  if (typeof applyRules === 'function') applyRules(rules);
  G.sel = []; G.selB = null; G.aimX = 0; G.aimY = 0;
  rebuildUID();
  centerOnPalace(mode === 'zero' || mode === 'vila' ? 10 : 6);
  G.terrainDirty = true;
  computeVisibility();
  UI.bp = null;
}

// ---------- Salvar / carregar ----------
// vários espaços de salvamento: 'principal', 'slot1'…'slot5' e 'auto0'/'auto1' (automático)
function saveMeta() { try { return JSON.parse(localStorage.getItem('sdf_saves_meta') || '{}'); } catch (e) { return {}; } }
function serializeGame() {
    const raids = G.raids.map(r => Object.assign({}, r, { units: r.units.map(u => u.id), _ub: null })); // caches derivados não vão ao save
    const units = G.units.map(u => Object.assign({}, u, { raid: u.raid ? G.raids.indexOf(u.raid) : -1 }));
    const data = Object.assign({}, G, {
      saveVersion: SAVE_VERSION, raids, units, activeEvent: null, selB: null, _od: null, _tPaths: [], direct: null, sortedB: null, res: Object.assign({}, G.res),
      buildings: G.buildings.map(b => { const c = Object.assign({}, b, { path: null }); if (c.store && !Object.keys(c.store).length) c.store = null; if (c.rsv && !Object.keys(c.rsv).length) c.rsv = null; if (c.inc && !Object.keys(c.inc).length) c.inc = null; return c; }),
      uiState: (typeof cam !== 'undefined' && typeof UI !== 'undefined') ? { x: cam.x, y: cam.y, z: cam.z, cat: UI.cat } : null,
      rail: packTA(G.rail), nets: { power: packTA(G.nets.power), heat: packTA(G.nets.heat), water: packTA(G.nets.water) }, terrain: packTA(G.terrain), road: packTA(G.road), bgrid: packTA(G.bgrid), explored: packTA(G.explored), visible: [], zone: packTA(G.zone), dgrid: packTA(G.dgrid), height: null, decor: null, agents: (G.agents || []).map(a => Object.assign({}, a, { path: null })), mines: packTA(G.mines), poll: G.poll ? packTA(G.poll) : null, landVal: G.landVal ? packTA(G.landVal) : null, plaza: G.plaza ? packTA(G.plaza) : null, roadWear: G.roadWear ? packTA(G.roadWear) : null, flatEdits: G.flatEdits || [], _od: null, _tPaths: null,
      fx: [], missiles: [], shells: [], drones: [], aircraft: [], mp: null, rngS: rng.s,
    });
    return JSON.stringify(data, (k, v) => k === 'path' ? undefined : v); // rotas se recalculam ao carregar; cortam muito do tamanho
}
function saveGame(slot, quiet) {
  slot = slot || 'principal';
  try {
    const txt = serializeGame();
    const meta = saveMeta(); meta[slot] = { day: Math.floor(G.time) + 1, mode: G.mode, pop: Math.round(totalPop()), regime: G.laws.regime, at: Date.now(), diff: G.rules ? G.rules.diff : 'normal' };
    try { if (typeof miniCv !== 'undefined' && miniCv) meta[slot].thumb = miniCv.toDataURL('image/jpeg', 0.55); } catch (e) { /* thumbnail is best-effort */ }
    try { localStorage.setItem('sdf_saves_meta', JSON.stringify(meta)); } catch (e) { /* sem armazenamento */ }
    if (NATIVE) NATIVE.invoke('save_game', { slot, data: txt }).then(p => { if (!quiet) log('Jogo salvo em ' + p, 'good'); }).catch(e => log('Falha ao salvar no disco: ' + e, 'bad'));
    else { localStorage.setItem(slot === 'principal' ? 'soberania_save' : 'soberania_save_' + slot, txt); if (!quiet) log('Jogo salvo (' + slot + ').', 'good'); }
  } catch (e) { console.error(e); log('Falha ao salvar: ' + e.message, 'bad'); }
}
function loadGame(slot) {
  slot = slot || 'principal';
  if (NATIVE) { NATIVE.invoke('load_game', { slot }).then(loadFromString).catch(e => log('Nenhum jogo salvo nesse espaço (' + e + ').', 'bad')); return; }
  loadFromString(localStorage.getItem(slot === 'principal' ? 'soberania_save' : 'soberania_save_' + slot));
}
function loadFromString(s) {
  if (!s) { log('Nenhum jogo salvo.', 'bad'); return; }
  try {
    const d = migrateSave(sanitizeData(JSON.parse(s))); // save vem de arquivo/snapshot: nada de __proto__
    d.terrain = unpackTA(d.terrain, Uint8Array); d.road = unpackTA(d.road, Uint8Array); d.bgrid = unpackTA(d.bgrid, Int32Array);
    d.explored = unpackTA(d.explored, Uint8Array); d.visible = new Uint8Array(MAP_W * MAP_H);
    d.zone = unpackTA(d.zone, Uint8Array); d.dgrid = unpackTA(d.dgrid, Uint8Array); d.mines = unpackTA(d.mines, Uint8Array); if (d.poll) d.poll = unpackTA(d.poll, Uint8Array); if (d.landVal) d.landVal = unpackTA(d.landVal, Uint8Array); if (d.plaza) d.plaza = unpackTA(d.plaza, Uint8Array); if (d.roadWear) d.roadWear = unpackTA(d.roadWear, Uint8Array);
    G = d;
    if (d.rngS !== undefined) rng = mulberry32(d.rngS); // keep the sim stream (MP resync needs it)
    for (const k in RES) if (!(k in d.res)) d.res[k] = 0; // resources added by newer versions start at zero
    G.res = makeResProxy(d.res); G.trucks = G.trucks || []; G.links = G.links || []; G.lines = G.lines || []; G.buses = G.buses || [];
    for (const b of G.buildings || []) { b.store = b.store || {}; b.rsv = b.rsv || {}; b.inc = b.inc || {}; b.path = null; }
    G.sortedB = null; // lista ordenada de prédios é cache: recalculada na próxima hora
    if (d.uiState && typeof cam !== 'undefined') { cam.x = d.uiState.x; cam.y = d.uiState.y; cam.z = d.uiState.z || cam.z; if (typeof UI !== 'undefined' && d.uiState.cat) UI.cat = d.uiState.cat; }
    for (const u of G.units) u.raid = null;
    for (const r of G.raids) {
      const ids = r.units; r.units = [];
      for (const id of ids) { const u = G.units.find(x => x.id === id); if (u) { u.raid = r; r.units.push(u); } }
    }
    if (G.nets) for (const n of NETS) G.nets[n] = unpackTA(G.nets[n] || [], Uint8Array);
    rebuildBIDX(); rebuildUID(); G.roadVer = (G.roadVer || 1) + 1; syncRes();
    ensureNets(); G.netVer = (G.netVer || 1) + 1;
    if (G.rail) G.rail = unpackTA(G.rail, Uint8Array); ensureRail(); G.railVer = (G.railVer || 1) + 1;
    ensureStreets(); ensureZoning(); ensureAgents(); ensureWar(); ensureBudget(); ensureMetro();
    if (!G.height) { const m = genMap(G.seed, { amp: G.genAmp, dep: G.genDep }); G.height = m.height; G.decor = m.decor; }
    if (G.flatEdits) for (const fe of G.flatEdits) for (let yy = fe.y0; yy <= fe.y1; yy++) for (let xx = fe.x0; xx <= fe.x1; xx++) if (inb(xx, yy)) G.height[idx(xx, yy)] = fe.v;
    if (!G.region || G.needsRegionInit) { initRegion(); G.needsRegionInit = false; }
    if (!G.politics || G.needsPoliticsInit) { initPolitics(); G.needsPoliticsInit = false; }
    if (!G.research || G.needsResearchInit) { initResearch(true); G.needsResearchInit = false; }
    if (G.needsNetBootstrap) { bootstrapNets(); log('Save antigo: redes de energia, calor e água construídas automaticamente.', 'event'); }
    G.sel = []; G.selB = null; G.dirtyB = true; G.terrainDirty = true; G.pathDirty = true;
    G.aircraft = []; if (G.air) G.air.out = 0; G.groups = G.groups || {};
    computeVisibility();
    log('Jogo carregado.', 'good');
  } catch (e) { console.error(e); log('Falha ao carregar: ' + e.message, 'bad'); }
}

function zoomAt(sx, sy, f) {
  const [wx, wy] = s2w(sx, sy);
  cam.z = clamp(cam.z * f, 1.2, 96);
  cam.x = wx - sx / cam.z; cam.y = wy - sy / cam.z;
}
function centerOnPalace(z) {
  const p = G && G.buildings.find(b => b.type === 'prefeitura' && (b.owner || 0) === mySide());
  const [x, y] = p ? [bcx(p), bcy(p)] : CITY_C;
  if (z) cam.z = z; cam.x = x - cv.width / cam.z / 2; cam.y = y - cv.height / cam.z / 2;
}
// ---------- Entrada ----------
function unitAt(wx, wy, side) {
  let best = null, bd = 0.8;
  for (const u of G.units) {
    if (!u.alive || u.kind === 'drone') continue;
    if (side !== undefined && u.side !== side) continue;
    if (u.side !== mySide() && !seenByMe(u)) continue;
    const d = dist(u.x, u.y, wx, wy);
    const r = u.kind === 'veh' ? 0.8 : 0.6;
    if (d < r && d < bd) { bd = d; best = u; }
  }
  return best;
}

function lineTiles(x0, y0, x1, y1) {
  const out = []; const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  if (dx >= dy) { const s = Math.sign(x1 - x0) || 1; for (let x = x0; x !== x1 + s; x += s) out.push([x, y0]); }
  else { const s = Math.sign(y1 - y0) || 1; for (let y = y0; y !== y1 + s; y += s) out.push([x0, y]); }
  return out;
}

function setupInput() {
  const c = cv;
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('mouseleave', () => { mouse.onMap = false; });
  c.addEventListener('mousemove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.onMap = true;
    const [wx, wy] = s2w(e.clientX, e.clientY); mouse.wx = wx; mouse.wy = wy;
    UI.mouseTile = [Math.floor(wx), Math.floor(wy)];
    if (G.direct) { G.aimX = wx; G.aimY = wy; }
    cityMove(e, wx, wy);
    if (mouse.mid) { cam.x -= (e.clientX - mouse.lastX) / cam.z; cam.y -= (e.clientY - mouse.lastY) / cam.z; }
    mouse.lastX = e.clientX; mouse.lastY = e.clientY;
    if (UI.placing && mouse.down && mouse.btn === 0 && UI.lineStart && (UI.placing.startsWith('net:') || UI.placing === 'rail' || (B[UI.placing] && (B[UI.placing].road || B[UI.placing].wall || B[UI.placing].teeth)))) {
      UI.dragLine = lineTiles(UI.lineStart[0], UI.lineStart[1], UI.mouseTile[0], UI.mouseTile[1]);
    }
    if (UI.placing === 'clear' && mouse.down && mouse.btn === 0) clearRubble(UI.mouseTile[0], UI.mouseTile[1]);
    if (UI.boxStart) UI.boxEnd = [e.clientX, e.clientY];
    hoverTip(wx, wy, e);
  });
  c.addEventListener('mousedown', e => {
    mouse.down = true; mouse.btn = e.button; mouse.lastX = e.clientX; mouse.lastY = e.clientY;
    if (e.button === 1) { mouse.mid = true; e.preventDefault(); return; }
    const [wx, wy] = s2w(e.clientX, e.clientY);
    const tx = Math.floor(wx), ty = Math.floor(wy);
    if (G.direct) { if (e.button === 0) { mouse.fire = true; directFire(uById(G.direct)); } return; }
    if (cityDown(e, wx, wy)) return;
    if (e.button === 0) {
      if (UI.placing) {
        if (UI.placing === 'clear') { clearRubble(tx, ty); return; }
        if (UI.placing.startsWith('net:') || UI.placing === 'rail') { UI.lineStart = [tx, ty]; UI.dragLine = [[tx, ty]]; return; }
        if (UI.placing === 'railline') {
          const b = buildingAt(tx, ty);
          if (!b || !b.built || !(B[b.type].cargoStation || B[b.type].passenger)) { log('Clique numa Estação construída.', 'bad'); return; }
          if (UI.lineDraft.length >= 2 && b.id === UI.lineDraft[0]) { const err = createRailLine(UI.lineDraft); if (err) log(err, 'bad'); UI.lineDraft = null; UI.placing = null; renderBuildList(); return; }
          if (!UI.lineDraft.includes(b.id)) UI.lineDraft.push(b.id);
          return;
        }
        if (UI.placing === 'metrolinha') {
          const b = buildingAt(tx, ty);
          if (!b || !b.built || !B[b.type].passenger) { log('Clique numa Estação de Metrô ou de Passageiros construída.', 'bad'); return; }
          if (UI.lineDraft.length >= 2 && b.id === UI.lineDraft[0]) { const err = createMetroLine(UI.lineDraft); if (err) log(err, 'bad'); UI.lineDraft = null; UI.placing = null; renderBuildList(); return; }
          if (!UI.lineDraft.includes(b.id)) UI.lineDraft.push(b.id);
          return;
        }
        if (UI.placing === 'line') {
          const b = buildingAt(tx, ty);
          if (!b || b.type !== 'ponto' || !b.built) { log('Clique num Ponto de Ônibus construído.', 'bad'); return; }
          if (UI.lineDraft.length >= 2 && b.id === UI.lineDraft[0]) { const err = createLine(UI.lineDraft); if (err) log(err, 'bad'); UI.lineDraft = null; UI.placing = null; renderBuildList(); return; }
          if (!UI.lineDraft.includes(b.id)) UI.lineDraft.push(b.id);
          return;
        }
        if (UI.placing === 'link') {
          const b = buildingAt(tx, ty); if (!b || !b.built) { log('Clique num edifício construído.', 'bad'); return; }
          if (!UI.linkFrom) { UI.linkFrom = b.id; log(`Origem: ${B[b.type].name}. Agora clique no DESTINO.`, 'event'); return; }
          const a = bById(UI.linkFrom); UI.linkFrom = null;
          const err = a ? createLink(a, b) : 'Origem sumiu.'; if (err) log(err, 'bad');
          if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
          return;
        }
        if (UI.placing === 'demolish') { const b = buildingAt(tx, ty); if (b) demolish(b); else if (G.rail && G.rail[idx(tx, ty)]) removeRail(idx(tx, ty)); else { const s = segAt(wx, wy); if (s) removeSeg(s, true); else if (G.road[idx(tx, ty)]) setRoad(idx(tx, ty), 0); } return; }
        const d = B[UI.placing];
        if (d.road || d.wall || d.teeth) { UI.lineStart = [tx, ty]; UI.dragLine = [[tx, ty]]; return; }
        const ox = tx - Math.floor((d.w - 1) / 2), oy = ty - Math.floor((d.h - 1) / 2);
        tryPlace(UI.placing, ox, oy);
        if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
        return;
      }
      if (UI.plantTarget) { UI.plantTarget = false; const sq = (G.sel || []).map(uById).filter(u => u && u.alive && u.kind === 'inf')[0]; if (!sq) log('Selecione um esquadrão de infantaria para plantar a ogiva.', 'bad'); else { const err = plantNuke(sq, wx, wy); if (err) log(err, 'bad'); } return; }
      if (UI.nukeSilo) { const sb = bById(UI.nukeSilo.bid); UI.nukeSilo = null; const err = launchNukeSilo(wx, wy, null, sb); if (err) log(err, 'bad'); return; }
      if (UI.airTarget) { const wasNuke = UI.airTarget === 'nuke'; UI.airTarget = false; const err = wasNuke ? launchNukeAir(wx, wy) : playerAirStrike(wx, wy); if (err) log(err, 'bad'); else G.fx.push({ type: 'text', x: wx, y: wy, txt: wasNuke ? '☢ NUCLEAR' : '✈ ALVO', color: '#ff7a2f', t: 0, life: 2 }); return; }
      UI.boxStart = [e.clientX, e.clientY]; UI.boxEnd = null;
    } else if (e.button === 2) {
      if (UI.airTarget) { UI.airTarget = false; return; }
      if (UI.placing) { UI.placing = null; UI.dragLine = null; UI.st0 = null; renderBuildList(); return; }
      const sel = (G.sel || []).map(uById).filter(u => u && u.alive && u.side === mySide());
      if (!sel.length) return;
      const enemy = unitAt(wx, wy, 1);
      if (enemy) { orderAttack(sel, enemy); fxText(enemy.x, enemy.y - 0.8, 'ATACAR', '#ff7a2f'); return; }
      const patrol = e.altKey, queue = e.shiftKey && !patrol;
      orderMove(sel, wx, wy, e.ctrlKey, { queue, formation: UI.formation || 'bloco', patrol: patrol ? [wx, wy] : null });
      G.fx.push({ type: 'text', x: wx, y: wy, txt: patrol ? '⟲ patrulha' : queue ? '+ destino' : e.ctrlKey ? '⇢ avançar atacando' : '⇢', color: '#ffd27a', t: 0, life: 0.8 });
    }
  });
  window.addEventListener('mouseup', e => {
    mouse.down = false; mouse.mid = false; mouse.fire = false;
    if (cityUp(e)) return;
    if (UI.dragLine && UI.placing) {
      let n = 0;
      if (UI.placing === 'rail') { for (const [x, y] of UI.dragLine) if (placeRail(x, y)) n++; if (!n) log('Nenhum trilho construído: tile ocupado, inválido ou sem aço/concreto.', 'bad'); }
      else if (UI.placing.startsWith('net:')) { const nn = UI.placing.slice(4); for (const [x, y] of UI.dragLine) if (placeNet(nn, x, y)) n++; if (!n) log('Nada construído: tile ocupado, inválido ou sem recursos.', 'bad'); }
      else for (const [x, y] of UI.dragLine) if (tryPlace(UI.placing, x, y, true)) n++;
      UI.dragLine = null; UI.lineStart = null;
      return;
    }
    if (UI.boxStart && e.button === 0) {
      const [a, b] = UI.boxStart; const [c2, d2] = UI.boxEnd || UI.boxStart;
      if (Math.abs(c2 - a) < 5 && Math.abs(d2 - b) < 5) {
        const [wx, wy] = s2w(a, b);
        const u = unitAt(wx, wy);
        const now = performance.now(), dbl = u && UI.lastClickU === u.id && now - (UI.lastClickT || 0) < 350;
        UI.lastClickU = u ? u.id : null; UI.lastClickT = now;
        if (u && u.side === mySide() && dbl) { const [vx0, vy0] = s2w(0, 0), [vx1, vy1] = s2w(cv.width, cv.height), kind = unitKindKey(u); G.sel = G.units.filter(o => o.alive && o.side === mySide() && unitKindKey(o) === kind && o.x >= vx0 && o.x <= vx1 && o.y >= vy0 && o.y <= vy1).map(o => o.id); G.selB = null; }
        else if (u && u.side === mySide()) { G.sel = e.shiftKey ? Array.from(new Set([...(G.sel || []), u.id])) : [u.id]; G.selB = null; }
        else if (u) { G.sel = [u.id]; G.selB = null; }
        else { G.sel = []; G.selB = buildingAt(Math.floor(wx), Math.floor(wy)); }
      } else {
        const [x0, y0] = s2w(Math.min(a, c2), Math.min(b, d2)), [x1, y1] = s2w(Math.max(a, c2), Math.max(b, d2));
        const ids = G.units.filter(u => u.alive && u.side === mySide() && u.x >= x0 && u.x <= x1 && u.y >= y0 && u.y <= y1).map(u => u.id);
        G.sel = e.shiftKey ? Array.from(new Set([...(G.sel || []), ...ids])) : ids; G.selB = null;
      }
      UI.boxStart = UI.boxEnd = null;
      UI.sideT = 0; updateSide();
    }
  });
  c.addEventListener('wheel', e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key.toLowerCase();
    KEYS[k] = true;
    if (k === 'f1') { e.preventDefault(); openModal('help'); return; }
    if (k === 'home') { centerOnPalace(); return; }
    if (k === '+' || k === '=') { zoomAt(cv.width / 2, cv.height / 2, 1.25); return; }
    if (k === '-' || k === '_') { zoomAt(cv.width / 2, cv.height / 2, 1 / 1.25); return; }
    if (k === ' ') { G.paused = !G.paused; e.preventDefault(); }
    if (k === 'escape') { if (G.direct) exitDirect(); else if (UI.modal && UI.modal !== 'event') closeModal(); else { if (!UI.placing && UI.buildOpen) setBuildOpen(false); UI.placing = null; UI.lineDraft = null; UI.st0 = null; UI.area0 = null; G.sel = []; G.selB = null; renderBuildList(); } }
    const sel = (G.sel || []).map(uById).filter(u => u && u.side === mySide());
    // números: grupos de controle (Ctrl+N cria, N seleciona, N duas vezes centraliza); sem grupo, 1/2/3 = velocidade
    const dg = /^Digit[1-9]$/.test(e.code || '') ? e.code.slice(5) : (/^[1-9]$/.test(k) ? k : null);
    if (dg && !G.direct) {
      G.groups = G.groups || {};
      if (e.ctrlKey) { e.preventDefault(); if (sel.length) { G.groups[dg] = sel.map(u => u.id); log(`Grupo ${dg}: ${sel.length} unidade(s). Tecla ${dg} seleciona.`, 'event'); } return; }
      const grp = (G.groups[dg] || []).filter(id => UID.has(id));
      if (grp.length) {
        const now = performance.now();
        if (UI.lastGrp === dg && now - (UI.lastGrpT || 0) < 400) { const us = grp.map(uById); const gx = us.reduce((a, u) => a + u.x, 0) / us.length, gy = us.reduce((a, u) => a + u.y, 0) / us.length; cam.x = gx - cv.width / cam.z / 2; cam.y = gy - cv.height / cam.z / 2; }
        G.sel = e.shiftKey ? Array.from(new Set([...(G.sel || []), ...grp])) : grp; G.selB = null; UI.lastGrp = dg; UI.lastGrpT = now; UI.sideT = 0; updateSide(); return;
      }
      if (dg === '1') { G.speed = 1; G.paused = false; } if (dg === '2') { G.speed = 2; G.paused = false; } if (dg === '3') { G.speed = 4; G.paused = false; } if (dg === '4') { G.speed = 8; G.paused = false; } if (dg === '5') { G.speed = 16; G.paused = false; }
    }
    if (k === 'c') { if (G.direct) exitDirect(); else if (sel[0] && sel[0].kind === 'veh') { enterDirect(sel[0]); G.aimX = sel[0].x + Math.cos(sel[0].tAng) * 5; G.aimY = sel[0].y + Math.sin(sel[0].tAng) * 5; cam.z = Math.max(cam.z, 30); } }
    if (G.direct) {
      const u = uById(G.direct);
      if (k === 'q' && u) directCycleAmmo(u);
      if (k === 'f' && u) popSmoke(u);
      if (k === 'v' && u && ENGINES[u.bp.engine].silent) u.silent = !u.silent;
      return;
    }
    if (UI.modal && UI.modal !== 'event') return;
    if (k === 'f') for (const u of sel) if (u.kind === 'veh') popSmoke(u);
    if (k === 'v') for (const u of sel) if (u.kind === 'veh' && ENGINES[u.bp.engine].silent && u.battery > 3) u.silent = !u.silent;
    if (k === 'j') for (const u of sel) if (u.kind === 'veh' && u.bp.mods.jammer) u.jamOn = !u.jamOn;
    if (k === 'h') for (const u of sel) { u.order = null; u.path = null; u.target = null; u.queue = []; u.chasing = false; }
    if (k === 'q' && sel.length) { orderRetreat(sel); log('Recuar para o ponto de apoio mais próximo.', 'event'); }
    if (k === 'z' && sel.length) { const ST = ['defensiva', 'agressiva', 'segurar'], cur = ST.indexOf(sel[0].stance || 'defensiva'), nx = ST[(cur + 1) % 3]; setStance(sel, nx); log('Postura: ' + STANCE_NAME[nx] + '.', 'event'); }
    if (k === 'n' && sel.length) { const i = FORMATIONS.indexOf(UI.formation || 'bloco'); UI.formation = FORMATIONS[(i + 1) % FORMATIONS.length]; log('Formação: ' + UI.formation + '.', 'event'); }
    if (k === 'f11') { e.preventDefault(); if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen(); }
    if (k === 'r') { if (UI.placing && B[UI.placing]) UI.rot = (UI.rot + 1) % 4; else openModal('region'); }
    if (k === 'b') { UI.planMode = !UI.planMode; renderBuildList(); log(UI.planMode ? 'Modo planta LIGADO: obras ficam só no papel até "Construir plantas".' : 'Modo planta desligado.', 'event'); }
    if (k === 'x') { UI.curve = !UI.curve; UI.stCtrl = null; renderBuildList(); } if (k === 'k') openModal('politica'); if (k === 'u') openModal('pesquisa'); if (k === 'y') openModal('moradores'); if (k === 'l') openModal('seguranca'); if (k === 'e') openModal('economia'); if (k === 'g') openModal('gov'); if (k === 'o') openModal('shop'); if (k === 'm') openModal('mil'); if (k === 't') openModal('trade'); if (k === 'p') openModal('soc');
  });
  window.addEventListener('keyup', e => { KEYS[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; }); // Ctrl/Shift não ficam presos ao trocar de janela
}

function tryPlace(type, x, y, quiet, rot) {
  const d = B[type];
  const cp = canPlace(type, x, y, false, rot);
  if (!cp.ok) { if (!quiet) log(`Não é possível construir: ${cp.why}.`, 'bad'); return false; }
  const cost = d.road ? Object.assign({}, d.cost) : scaledCost(type, UI.contractor);
  if (!isPhysical(type, UI.contractor) && !canAfford(cost)) { if (!quiet) log('Materiais insuficientes: ' + Object.keys(cost).map(k => `${cost[k]} ${RES[k].short}`).join(', '), 'bad'); return false; }
  const b = placeBuilding(type, x, y, UI.contractor && !d.road, false, rot);
  if (b && b.id && typeof landValueAt === 'function') { const lv = landValueAt(bcx(b), bcy(b)); if (lv > 60) { const spec = Math.round((lv - 60) * 2 * b.w * b.h); G.res.money -= spec; if (!quiet) log(`Desapropriação especulativa: ${spec}₴ pelo lote valorizado (${Math.round(lv)}/100).`, 'event'); } }
  if (b && b.id && !quiet && (d.power || d.gen) && !G.buildings.some(s => s.built && B[s.type].substation && dist(bcx(s), bcy(s), bcx(b), bcy(b)) <= SUB_R))
    log(`${d.name} fica fora do raio de qualquer subestação: ligue-o com uma Linha de Transmissão (botão “Ligar” no painel quando concluído).`, 'event');
  if (b && b.need && !quiet) {
    if (accessTile(b) < 0) log(`Canteiro de ${d.name} sem acesso viário: use “Construir estrada” no painel para os caminhões chegarem.`, 'bad');
    else if (!G.buildings.some(c => c.built && c.type === 'escritorio' && dist(bcx(c), bcy(c), bcx(b), bcy(b)) <= B.escritorio.radius) && !(G.buildings.some(p => p.type === 'prefeitura' && dist(bcx(p), bcy(p), bcx(b), bcy(b)) <= 12))) log('Canteiro fora do raio de qualquer Escritório de Construção: a obra não vai avançar.', 'bad');
  }
  return !!b;
}

function tryPlaceAt(type, x, y, rot, quiet) { return tryPlace(type, x, y, quiet, rot); }
let tipEl = null;
function hoverTip(wx, wy, e) {
  if (!tipEl) tipEl = $('tip');
  if (UI.placing || G.direct || UI.boxStart) { tipEl.style.display = 'none'; return; }
  const tx = Math.floor(wx), ty = Math.floor(wy);
  if (!inb(tx, ty) || !G.explored[idx(tx, ty)]) { tipEl.style.display = 'none'; return; }
  let html = '';
  const u = unitAt(wx, wy);
  const ag = !u && G.agents ? agentAt(wx, wy) : null;
  if (ag) { tipEl.innerHTML = agentCard(ag); tipEl.style.display = 'block'; tipEl.style.left = (e.clientX + 14) + 'px'; tipEl.style.top = (e.clientY + 14) + 'px'; return; }
  if (u) html = `<b>${esc(u.name)}</b>${u.side === 1 ? ` <span class="bad">${FACTIONS[u.faction || 'bandos'].short}</span>` : ''}${u.kind === 'inf' ? ` · ${u.men} homens` : ` · ${u.st.total.toFixed(1)} t`}`;
  else {
    const b = buildingAt(tx, ty);
    if (b) html = `<b>${B[b.type].name}</b>${b.built ? ` · ${(b.eff * 100).toFixed(0)}%` : ` · obra ${(b.progress * 100).toFixed(0)}%`}`;
    else html = `${TERRAIN_NAME[G.terrain[idx(tx, ty)]]}${G.road[idx(tx, ty)] ? ' · estrada' : ''}`;
  }
  tipEl.innerHTML = html; tipEl.style.display = 'block'; tipEl.style.left = (e.clientX + 14) + 'px'; tipEl.style.top = (e.clientY + 14) + 'px';
}

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G) {
    const paused = G.paused || G.activeEvent || G.gameOver || UI.menuOpen;
    // câmera
    if (!G.direct && !(UI.modal && UI.modal !== 'event')) {
      const sp = 28 / cam.z * 22 * rdt * (KEYS['shift'] ? 2.2 : 1);
      if (KEYS['w'] || KEYS['arrowup']) cam.y -= sp; if (KEYS['s'] || KEYS['arrowdown']) cam.y += sp;
      if (KEYS['a'] || KEYS['arrowleft']) cam.x -= sp; if (KEYS['d'] || KEYS['arrowright']) cam.x += sp;
      if (mouse.onMap && !mouse.down && document.hasFocus()) { const E = 6; if (mouse.x <= E) cam.x -= sp; else if (mouse.x >= cv.width - E) cam.x += sp; if (mouse.y <= E) cam.y -= sp; else if (mouse.y >= cv.height - E) cam.y += sp; }
    }
    cam.x = clamp(cam.x, -10, MAP_W - cv.width / cam.z + 10); cam.y = clamp(cam.y, -10, MAP_H - cv.height / cam.z + 10);
    if (UI.modal === 'novo') { // living menu backdrop: slow drift over the capital while choosing a scenario
      cam.x += rdt * 2.2; cam.y += rdt * 0.7;
      if (cam.x > CITY_C[0] + 90) cam.x = CITY_C[0] - 90;
      cam.x = clamp(cam.x, -10, MAP_W - cv.width / cam.z + 10); cam.y = clamp(cam.y, -10, MAP_H - cv.height / cam.z + 10);
    }
    if (!paused && G.speed >= 8 && (G.activeEvent || G.raids.some(r => r.spawned && !r.done)) && G.time - (G._evPauseAt || -9) > 0.25) { G.paused = true; G._evPauseAt = G.time; log('Pausado em evento a 8x — retome quando quiser.', 'event'); }
    if (!paused) {
      if (G.mp && G.mp.active) { // lockstep: fixed 0.1 s steps, gated by peer progress
        G._mpAcc = (G._mpAcc || 0) + rdt;
        let guard = 0;
        while (G._mpAcc >= 0.1 && guard++ < 8 && mpCanStep()) { G._mpAcc -= 0.1; simTick(0.1); if (G.gameOver) break; runSystems('frame', 0.1); }
        if (guard >= 8) G._mpAcc = 0;
      } else {
        const eff = tacticalActive() ? 1 : G.speed; // batalha sempre em 1x (relógio já desacelerado)
        const gdt = rdt * eff;
        const n = Math.ceil(gdt / 0.05);
        for (let i = 0; i < n; i++) { simTick(gdt / n); if (G.gameOver) break; runSystems('frame', gdt / n); }
      }
      if (G.direct && mouse.fire) directFire(uById(G.direct));
    }
    render(paused ? 0 : rdt * (tacticalActive() ? 1 : G.speed));
    renderMini(rdt);
    updateUI(rdt);
    $('pauseTag').style.display = G.paused ? 'block' : 'none';
  }
  requestAnimationFrame(frame);
}

window.addEventListener('load', async () => {
  if (NATIVE) {
    try { const packs = await NATIVE.invoke('list_mods'); const n = applyRuntimeMods(packs); if (n) console.log('mods carregados:', n); }
    catch (e) { console.error('mods:', e); }
  }
  initRender($('game'), $('mini'));
  newGame();
  initUI();
  setupInput();
  if (typeof showMainMenu === 'function') showMainMenu(); else openModal('novo');
  requestAnimationFrame(frame);
});
