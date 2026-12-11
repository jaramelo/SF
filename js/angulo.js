'use strict';
// =====================================================================
// PRÉDIOS EM ÂNGULO LIVRE (0.66, bloco C)
// Um prédio girado guarda o centro (cx, cy), as medidas sem girar (W, H) e
// o ângulo (ang, radianos). Ocupa só os tiles cujo centro cai dentro do
// retângulo girado (b.tiles); x/y/w/h passam a ser a caixa envolvente,
// usada só para desenho e buscas aproximadas.
// Junto de ruas diagonais o encaixe à testada usa o ângulo da rua; as zonas
// também crescem alinhadas a ruas diagonais. Simulação determinística.
// =====================================================================

// tiles (8 m… 16 m) e células finas cobertas por um retângulo girado
function rotFootprint(cx, cy, W, H, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), hw = W / 2, hh = H / 2;
  const ex = Math.abs(c) * hw + Math.abs(s) * hh, ey = Math.abs(s) * hw + Math.abs(c) * hh;
  const x0 = Math.floor(cx - ex), y0 = Math.floor(cy - ey), x1 = Math.ceil(cx + ex), y1 = Math.ceil(cy + ey);
  const inside = (px, py) => { const dx = px - cx, dy = py - cy, lx = dx * c + dy * s, ly = -dx * s + dy * c; return Math.abs(lx) <= hw && Math.abs(ly) <= hh; };
  const tiles = [], fine = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (inb(x, y) && inside(x + 0.5, y + 0.5)) tiles.push(idx(x, y));
  for (let fy = Math.floor(y0 * FINE); fy < y1 * FINE; fy++) for (let fx = Math.floor(x0 * FINE); fx < x1 * FINE; fx++) if (finb(fx, fy) && inside((fx + 0.5) / FINE, (fy + 0.5) / FINE)) fine.push(fidx(fx, fy));
  // prédio pequeno girado pode não cobrir o centro de nenhum tile: garante ao menos o do centro
  if (!tiles.length && inb(Math.floor(cx), Math.floor(cy))) tiles.push(idx(Math.floor(cx), Math.floor(cy)));
  if (!fine.length && finb(Math.floor(cx * FINE), Math.floor(cy * FINE))) fine.push(fidx(Math.floor(cx * FINE), Math.floor(cy * FINE)));
  return { tiles, fine, x0, y0, x1, y1 };
}
function canPlaceAngled(type, cx, cy, ang, ignoreExplored, selfId) {
  const d = B[type]; if (!d || d.road) return { ok: false, why: '?' };
  const F = rotFootprint(cx, cy, d.w, d.h, ang);
  if (!F.tiles.length) return { ok: false, why: 'Fora do mapa' };
  if (F.x0 < 0 || F.y0 < 0 || F.x1 > MAP_W || F.y1 > MAP_H) return { ok: false, why: 'Fora do mapa' };
  for (const k of F.tiles) {
    if (G.bgrid[k] && G.bgrid[k] !== selfId) return { ok: false, why: 'Ocupado' };
    if (G.road[k]) return { ok: false, why: 'Estrada no local' };
    if (G.rail && G.rail[k]) return { ok: false, why: 'Trilho no local' };
    const t = G.terrain[k]; if (t === T.WATER) return { ok: false, why: 'Rio' }; if (t === T.RUBBLE) return { ok: false, why: 'Escombros (limpe antes)' };
    if (!ignoreExplored && !G.explored[k]) return { ok: false, why: 'Área inexplorada' };
  }
  if (G.streets) for (const f of F.fine) { if (FG.bld[f] && FG.bld[f] !== selfId) return { ok: false, why: 'Ocupado' }; if (FG.road[f]) return { ok: false, why: 'Via no local' }; }
  if (d.deposit !== undefined) return { ok: false, why: 'Jazidas não aceitam ângulo' };
  if (!isUnlocked('buildings', type)) return { ok: false, why: 'Requer pesquisa: ' + lockTech('buildings', type).name };
  return { ok: true, F };
}
function placeAngled(type, cx, cy, ang, contractor, free) {
  const d = B[type], cp = canPlaceAngled(type, cx, cy, ang, free);
  if (!cp.ok) return null;
  let need = null;
  if (!free) {
    const c = scaledCost(type, contractor);
    if (isPhysical(type, contractor)) need = c;
    else { if (!canAfford(c)) return null; pay(c); }
  }
  const F = cp.F, bx = Math.max(0, F.x0), by = Math.max(0, F.y0);
  const b = {
    id: G.nextId++, type, x: bx, y: by, px: bx, py: by, rot: 0, w: Math.min(MAP_W, F.x1) - bx, h: Math.min(MAP_H, F.y1) - by,
    ang, cx, cy, W: d.w, H: d.h, tiles: F.tiles.slice(),
    hp: d.hp, maxHp: d.hp, built: false, progress: 0, contractor: !!contractor, staff: 0, engStaff: 0, eff: 0, lastEff: 0, priority: d.dispatch ? 3 : 2, condition: 100,
    deposit: 1, mode: d.modes ? Object.keys(d.modes)[0] : null, heated: true, cd: 0, commute: 1, store: {}, rsv: {}, inc: {}, need,
  };
  G.buildings.push(b); BIDX.set(b.id, b);
  for (const k of b.tiles) G.bgrid[k] = b.id;
  if (G.streets) for (const f of F.fine) FG.bld[f] = b.id;
  G.dirtyB = true; G.pathDirty = true;
  return b;
}
function footTilesOf(b) {
  if (b.tiles) return b.tiles;
  const out = []; for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (inb(b.x + i, b.y + j)) out.push(idx(b.x + i, b.y + j));
  return out;
}

// Encaixe numa rua de qualquer ângulo: fachada (+y local) virada para a via, lado comprido ao longo dela.
function angledSnapFor(type, seg, wx, wy, gap) {
  const T0 = RTYPES()[seg.type], r = T0.width / 2, q = nearestOnPolyline(seg.pts, wx, wy);
  const a = seg.pts[q[3] - 1], b = seg.pts[q[3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return null;
  const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
  let nx = -uy, ny = ux; if ((wx - q[1]) * nx + (wy - q[2]) * ny < 0) { nx = -nx; ny = -ny; } // normal para o lado do cursor
  const d = B[type], off = r + (gap === undefined ? 0.35 : gap) + d.h / 2;
  const ang = Math.atan2(nx, -ny); // +y local aponta para a rua
  return { cx: q[1] + nx * off, cy: q[2] + ny * off, ang, seg, name: T0.name, angled: true };
}
function isDiagonal(seg, x, y) {
  const q = nearestOnPolyline(seg.pts, x, y), a = seg.pts[q[3] - 1], b = seg.pts[q[3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return false;
  const ux = Math.abs((b[0] - a[0]) / L), uy = Math.abs((b[1] - a[1]) / L), ax = Math.cos(20 * Math.PI / 180);
  return ux < ax && uy < ax;
}

// ---------- zonas crescendo ao longo de ruas diagonais ----------
function findAngledSite(code, type) {
  const cells = ZCELLS && ZCELLS[code]; if (!cells || !cells.length || !G.streets) return null;
  const d = B[type];
  for (let t = 0; t < 24; t++) {
    const f = cells[(rng() * cells.length) | 0], x = (f % FW + 0.5) / FINE, y = (((f / FW) | 0) + 0.5) / FINE;
    const seg = segAt(x, y, 2.5); if (!seg || !isDiagonal(seg, x, y) || RTYPES()[seg.type].noAccess) continue;
    const s = angledSnapFor(type, seg, x, y, 0.4); if (!s) continue;
    const cp = canPlaceAngled(type, s.cx, s.cy, s.ang, false); if (!cp.ok) continue;
    if (cp.F.fine.filter(ff => G.zone[ff] === code).length < cp.F.fine.length * 0.85) continue; // a pegada girada pode raspar a borda da zona
    // quintal: margem livre em volta (retângulo um pouco maior não pode tocar outro prédio)
    const big = rotFootprint(s.cx, s.cy, d.w + 0.8, d.h + 0.6, s.ang);
    if (big.fine.some(ff => FG.bld[ff])) continue;
    return s;
  }
  return null;
}
(function hookAngled() {
  // stampFine/accessTile/remoção entendem o retângulo girado
  const sf = stampFine;
  stampFine = function (b, v) { if (b.ang === undefined) return sf(b, v); for (const f of rotFootprint(b.cx, b.cy, b.W, b.H, b.ang).fine) FG.bld[f] = v; };
  const at = accessTile;
  accessTile = function (b) {
    if (!b.tiles) return at(b);
    if (b._accV === G.roadVer && b._acc !== undefined) return b._acc;
    let acc = -1;
    for (const k of b.tiles) { const x = k % MAP_W, y = (k / MAP_W) | 0; for (let dy = -2; dy <= 2 && acc < 0; dy++) for (let dx = -2; dx <= 2 && acc < 0; dx++) { if (!inb(x + dx, y + dy)) continue; const n = idx(x + dx, y + dy), r = G.road[n]; if (r && r !== 4 && r !== 5 && !G.bgrid[n]) acc = n; } if (acc >= 0) break; }
    b._acc = acc; b._accV = G.roadVer; return acc;
  };
  // zonas: perto de rua diagonal, o lote nasce alinhado a ela
  const sz = spawnZoned;
  spawnZoned = function (code) {
    code = +code;
    const type = ladder(code)[0];
    if (type && affordable(type) && rng() < 0.6) {
      const s = findAngledSite(code, type);
      if (s) { const b = placeAngled(type, s.cx, s.cy, s.ang, false, false); if (b) { Object.assign(b, { zone: code, level: 0, var: (rng() * 4) | 0, selfBuild: true, up: 0, down: 0 }); if (typeof privateSale === 'function') privateSale(b); return b; } }
    }
    return sz(code);
  };
  // evolução e decadência de lotes girados: mesmo centro e ângulo
  const replaceAngled = (b, type, built) => {
    const keep = { zone: b.zone, var: b.var, selfBuild: true, up: 0, down: 0 }, cx = b.cx, cy = b.cy, ang = b.ang;
    removeBuilding(b, false);
    const nb = placeAngled(type, cx, cy, ang, false, !!built); if (!nb) return null;
    Object.assign(nb, keep); if (built) { nb.built = true; nb.progress = 1; nb.need = null; }
    return nb;
  };
  const uz = upgradeZoned;
  upgradeZoned = function (b) {
    if (b.ang === undefined) return uz(b);
    const L = ladder(b.zone), next = L[b.level + 1]; if (!next) return null;
    if (!affordable(next)) { G.zoneStall = 'materiais'; return null; }
    const cp = canPlaceAngled(next, b.cx, b.cy, b.ang, false, b.id);
    if (!cp.ok || !cp.F.fine.every(f => G.zone[f] === b.zone || FG.bld[f] === b.id)) { b.blocked = true; return null; }
    const lv = b.level, nb = replaceAngled(b, next, false); if (!nb) return null;
    nb.level = lv + 1; if (typeof privateSale === 'function') privateSale(nb); G.zoneUpgrades = (G.zoneUpgrades || 0) + 1; return nb;
  };
  const dz = decayZoned;
  decayZoned = function (b) {
    if (b.ang === undefined) return dz(b);
    const L = ladder(b.zone), prev = b.level > 0 ? L[b.level - 1] : null, name = B[b.type].name;
    if (prev) { const lv = b.level, nb = replaceAngled(b, prev, true); if (nb) { nb.level = lv - 1; log(`Decadência: ${name} degradado a ${B[prev].name}.`, 'bad'); return nb; } }
    const tiles = b.tiles.slice(); log(`Abandono: ${name} virou ruína (bairro sem condições).`, 'bad');
    removeBuilding(b, true); for (const k of tiles) G.terrain[k] = T.RUBBLE; return null;
  };
})();
