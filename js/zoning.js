'use strict';
// =====================================================================
// CRESCIMENTO URBANO — prédios que nascem nas zonas, evoluem e decaem;
// distritos nomeados.
//   Demanda (sem-teto, comércio faltando, desemprego, fome) decide ONDE nasce.
//   Qualidade do bairro (satisfação dos moradores) + riqueza decidem se EVOLUI.
//   Abandono prolongado faz DECAIR (até virar ruína).
// Autoconstrução: os moradores erguem as obras com materiais do estoque da
// cidade (pagos na hora se leves; entregues por caminhão se pesados).
// =====================================================================

const VAR_TINT = ['#000000', '#a0522d', '#6b7f8a', '#c2b280'];
const ZONES = () => DATA.roads.zones, GROW = () => DATA.roads.growth;

function ensureZoning() {
  if (!G.districts) G.districts = [];
  if (!G.dgrid || G.dgrid.length !== MAP_W * MAP_H) G.dgrid = new Uint8Array(MAP_W * MAP_H);
  else if (!(G.dgrid instanceof Uint8Array)) G.dgrid = Uint8Array.from(G.dgrid);
  if (!G.zdem) G.zdem = { res: 0, com: 0, ind: 0, agr: 0 };
}
function ladder(code) { return (ZONES()[code] && ZONES()[code].ladder) || []; }

// ---------- demanda ----------
function zoneDemand() {
  const pop = totalPop(), cap = G.cov && G.cov.housingCap || 0;
  const homeless = Math.max(0, pop - cap), vacancy = Math.max(0, cap - pop);
  const attract = (G.satAvg || 50) > 55 ? ((G.satAvg || 50) - 55) * 3 : 0;
  let unserved = 0;
  for (const b of G.buildings) if (b.built && B[b.type].housing && (b.residents || 0) > 0 && !svcNear(b, s => B[s.type].shop, SHOP_R)) unserved += b.residents;
  const idle = G.labor ? G.labor.idle : 0;
  const hungry = G.lastFoodRatio !== undefined && G.lastFoodRatio < 0.95 ? 60 : 0;
  G.zdem = {
    res: clamp((homeless + (G.cov.favelaCap || 0) * 0.5) / 3 + attract + vacancy * 0.004, 0, 100), // shack dwellers and upgraders also demand housing
    com: clamp(unserved / 12, 0, 100),
    ind: clamp(idle / 4, 0, 100),
    agr: clamp(hungry + idle / 12, 0, 100),
  };
  return G.zdem;
}

// ---------- lotes ----------
let ZCELLS = null;
function indexZoneCells() {
  if (!ZCELLS) ZCELLS = {};
  for (const z in ZCELLS) ZCELLS[z].length = 0; // reusa os arrays (menos GC no pico diário)
  const Z = G.zone, FB = FG.bld, FR = FG.road;
  for (let f = 0; f < FW * FH; f++) { const z = Z[f]; if (z && !FB[f] && !FR[f]) (ZCELLS[z] || (ZCELLS[z] = [])).push(f); }
  return ZCELLS;
}
// distância local (células finas) da pegada até a via mais próxima — substitui o BFS global de FG.near na qualidade
function roadGapNear(b) {
  const x0 = b.x * FINE, y0 = b.y * FINE, x1 = (b.x + b.w) * FINE - 1, y1 = (b.y + b.h) * FINE - 1;
  for (let r = 1; r <= 12; r++) {
    for (let x = x0 - r; x <= x1 + r; x++) { if (finb(x, y0 - r) && FG.road[fidx(x, y0 - r)]) return r; if (finb(x, y1 + r) && FG.road[fidx(x, y1 + r)]) return r; }
    for (let y = y0 - r + 1; y <= y1 + r - 1; y++) { if (finb(x0 - r, y) && FG.road[fidx(x0 - r, y)]) return r; if (finb(x1 + r, y) && FG.road[fidx(x1 + r, y)]) return r; }
  }
  return 12;
}
function zoneFits(code, sfx, sfy, fw, fh, ignoreId) {
  code = +code;
  let ok = 0, tot = 0;
  for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
    const x = sfx + i, y = sfy + j; if (!finb(x, y)) return false;
    const f = fidx(x, y); tot++;
    if (G.zone[f] === code && !FG.road[f] && (!FG.bld[f] || FG.bld[f] === ignoreId)) ok++;
  }
  const cf = fidx(sfx + (fw >> 1), sfy + (fh >> 1));
  return G.zone[cf] === code && ok / tot >= 0.6; // mostly inside the zone is enough (painted strips are thin)
}
function yardFree(sfx, sfy, fw, fh, m, ignoreId) {
  for (let j = -m; j < fh + m; j++) for (let i = -m; i < fw + m; i++) {
    if (i >= 0 && j >= 0 && i < fw && j < fh) continue;
    const x = sfx + i, y = sfy + j; if (!finb(x, y)) continue;
    const v = FG.bld[fidx(x, y)]; if (v && v !== ignoreId) return false;
  }
  return true;
}
function nearMin(sfx, sfy, fw, fh) { let m = 255; for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) m = Math.min(m, FG.near[fidx(sfx + i, sfy + j)]); return m; }
function findSite(code, type) {
  const cells = ZCELLS && ZCELLS[code]; if (!cells || !cells.length) return null;
  updateNear();
  const d = B[type], yard = GROW().yard;
  for (let t = 0; t < 40; t++) {
    const f = cells[(rng() * cells.length) | 0], fx = f % FW, fy = (f / FW) | 0;
    const rots = d.w === d.h ? [0] : [0, 1];
    for (const rot of rots) {
      const w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h, fw = w * FINE, fh = h * FINE;
      const sfx = fx - ((rng() * fw) | 0), sfy = fy - ((rng() * fh) | 0);
      if (!zoneFits(code, sfx, sfy, fw, fh) || !yardFree(sfx, sfy, fw, fh, yard) || nearMin(sfx, sfy, fw, fh) > 3) continue;
      const px = sfx / FINE, py = sfy / FINE;
      if (!canPlace(type, px, py, false, rot).ok) continue;
      if (accessTile({ x: coarseOf(px), y: coarseOf(py), w, h }) < 0) continue;
      // testada: fachada virada para o lado mais próximo da via e encostada nela
      const ff = frontToRoad(sfx, sfy, fw, fh, rot);
      if (ff.near > 3 && rots.length > 1 && rot === 0) continue; // a via fica de lado: tenta a planta girada
      const p = slideToFront(code, type, sfx, sfy, fw, fh, ff.rot);
      return { px: p[0], py: p[1], rot: ff.rot };
    }
  }
  return null;
}
// Rotações possíveis para a orientação da planta (0/2 = frente ±y, 1/3 = frente ∓x) e a mais próxima da via.
const FRONT_DIR = [[0, 1], [-1, 0], [0, -1], [1, 0]];
function edgeNear(sfx, sfy, fw, fh, r) {
  const [dx, dy] = FRONT_DIR[r]; let m = 255;
  if (dy) { const y = dy > 0 ? sfy + fh : sfy - 1; for (let i = 0; i < fw; i++) if (finb(sfx + i, y)) m = Math.min(m, FG.near[fidx(sfx + i, y)]); }
  else { const x = dx > 0 ? sfx + fw : sfx - 1; for (let j = 0; j < fh; j++) if (finb(x, sfy + j)) m = Math.min(m, FG.near[fidx(x, sfy + j)]); }
  return m;
}
function frontToRoad(sfx, sfy, fw, fh, rot) {
  const a = rot & 1 ? 1 : 0, b = a + 2, na = edgeNear(sfx, sfy, fw, fh, a), nb = edgeNear(sfx, sfy, fw, fh, b);
  return na <= nb ? { rot: a, near: na } : { rot: b, near: nb };
}
// Avança o lote em direção à via (passos de 4 m) enquanto continuar dentro da zona e válido.
function slideToFront(code, type, sfx, sfy, fw, fh, rot) {
  const [dx, dy] = FRONT_DIR[rot], yard = GROW().yard;
  let x = sfx, y = sfy;
  for (let k = 0; k < 8; k++) {
    const nx = x + dx, ny = y + dy;
    if (edgeNear(x, y, fw, fh, rot) === 0) break; // já encostado na calçada
    if (!zoneFits(code, nx, ny, fw, fh) || !yardFree(nx, ny, fw, fh, yard) || !canPlace(type, nx / FINE, ny / FINE, false, rot).ok) break;
    x = nx; y = ny;
  }
  return [x / FINE, y / FINE];
}
function autoNet(b) { const d = B[b.type]; if (d.power) netConnect(b, 'power', false); if (d.heat || d.heatOut) netConnect(b, 'heat', false); if (d.housing || d.water) netConnect(b, 'water', false); } // zoned buildings connect themselves to nearby networks
function affordable(type) {
  if (!isPhysical(type, false) && !canAfford(scaledCost(type, false))) return false;
  if (G.buildings.some(b => !b.built && !b.zone)) { const c = scaledCost(type, false); for (const k in c) if ((G.res[k] || 0) < c[k] * 2) return false; } // 50/50 with the player's own works
  return true;
}
// Loteamento por segmento (0.11): candidato ao longo de uma via, com testada, recuo e prédio que cabe.
function findLotSite(code, type) {
  const d = B[type]; if (!G.streets || !G.streets.segs.length) return null;
  if (!ZCELLS) indexZoneCells();
  const yard = GROW().yard;
  for (let t = 0; t < 28; t++) {
    let s = null, a = null, b = null, tt = 0, sideHint = 0;
    if (t < 18 && ZCELLS && ZCELLS[code] && ZCELLS[code].length) {
      const f = ZCELLS[code][(rng() * ZCELLS[code].length) | 0];
      const fx = (f % FW) / FINE, fy = ((f / FW) | 0) / FINE;
      s = segAt(fx, fy, 3);
      if (!s || s.tunnel) continue;
      const q = nearestOnPolyline(s.pts, fx, fy);
      a = s.pts[q[3] - 1]; b = s.pts[q[3]]; tt = q[4];
      const ux0 = b[0] - a[0], uy0 = b[1] - a[1], L0 = Math.hypot(ux0, uy0) || 1;
      sideHint = ((fx - q[1]) * (-uy0 / L0) + (fy - q[2]) * (ux0 / L0)) >= 0 ? 1 : -1;
    } else {
      s = G.streets.segs[(rng() * G.streets.segs.length) | 0];
      if (s.tunnel || (RTYPES()[s.type] && RTYPES()[s.type].noAccess)) continue;
      const si = 1 + ((rng() * (s.pts.length - 1)) | 0);
      a = s.pts[si - 1]; b = s.pts[si]; tt = 0.15 + rng() * 0.7;
    }
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const horiz = Math.abs(ux) >= Math.abs(uy);
    if (Math.min(Math.abs(ux), Math.abs(uy)) > 0.35 && typeof placeAngled === 'function' && typeof canPlaceAngled === 'function') {
      const ang = Math.atan2(uy, ux);
      const side2 = sideHint || (rng() < 0.5 ? 1 : -1);
      const off2 = RTYPES()[s.type].width / 2 + 0.5 + d.h / 2;
      const cxp = a[0] + ux * L * tt + (-uy * side2) * off2, cyp = a[1] + uy * L * tt + (ux * side2) * off2;
      const cp = canPlaceAngled(type, cxp, cyp, ang, false);
      if (cp.ok) {
        const F = cp.F;
        let zoneOk = 0; for (const f of F.fine) if (G.zone[f] === code) zoneOk++;
        const ctrZ = inb(Math.floor(cxp), Math.floor(cyp)) ? G.zone[fidx(Math.floor(cxp * FINE), Math.floor(cyp * FINE))] : 0;
        if (zoneOk / Math.max(1, F.fine.length) >= 0.5 && ctrZ === code && !(typeof slopeBlocked === 'function' && slopeBlocked(F.x0, F.y0, F.x1 - F.x0, F.y1 - F.y0)) && accessTile({ x: F.x0, y: F.y0, w: F.x1 - F.x0, h: F.y1 - F.y0 }) >= 0) return { ang: true, cx: cxp, cy: cyp, rot: 0 };
      }
      continue;
    }
    const side = sideHint || (rng() < 0.5 ? 1 : -1);
    const rot = horiz ? (side > 0 ? 2 : 0) : (side > 0 ? 1 : 3);
    const w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h;
    const depth = horiz ? h : w;
    const off = RTYPES()[s.type].width / 2 + 0.5 + depth / 2;
    const cxp = a[0] + ux * L * tt + (-uy * side) * off, cyp = a[1] + uy * L * tt + (ux * side) * off;
    const px = Math.round((cxp - w / 2) * 2) / 2, py = Math.round((cyp - h / 2) * 2) / 2;
    const sfx = Math.round(px * FINE), sfy = Math.round(py * FINE), fw = w * FINE, fh = h * FINE;
    if (!zoneFits(code, sfx, sfy, fw, fh) || !yardFree(sfx, sfy, fw, fh, yard)) continue;
    if (typeof slopeBlocked === 'function' && slopeBlocked(coarseOf(px), coarseOf(py), w, h)) continue;
    if (!canPlace(type, px, py, false, rot).ok) continue;
    if (accessTile({ x: coarseOf(px), y: coarseOf(py), w, h }) < 0) continue;
    return { px, py, rot };
  }
  return null;
}
function spawnZoned(code) {
  code = +code;
  const type = ladder(code)[0]; if (!type) return null;
  if (!affordable(type)) { G.zoneStall = 'materiais'; return null; }
  const s = findLotSite(code, type) || findSite(code, type); if (!s) return null;
  const b = s.ang ? placeAngled(type, s.cx, s.cy, s.ang, false, false) : placeBuilding(type, s.px, s.py, false, false, s.rot);
  if (!b) return null;
  if (typeof netConnect === 'function') autoNet(b);
  Object.assign(b, { zone: code, level: 0, var: (rng() * 4) | 0, selfBuild: true, up: 0, down: 0 });
  // térreo comercial: bloco alto de frente para a rua ganha loja no andar de baixo (emprego + rua viva)
  if (B[b.type].housing && B[b.type].height >= 3 && accessTile(b) >= 0 && rng() < 0.5) b.groundShop = true;
  return b;
}

// ---------- evolução e decadência ----------
function wealth() {
  const pop = Math.max(1, totalPop());
  return clamp(0.25 + (G.pop.engineers + (G.pop.scientists || 0) * 2) / pop * 3 + ((G.soc.morale || 50) - 50) / 150 + ((RESRAW.goods || 0) > 20 ? 0.1 : 0), 0, 1);
}
function zoneQuality(b) {
  const d = B[b.type];
  let q;
  if (d.housing) q = b.sat !== undefined ? b.sat : 50;
  else { let s = 0, n = 0; for (const h of G.buildings) if (h.built && B[h.type].housing && h.sat !== undefined && dist(bcx(h), bcy(h), bcx(b), bcy(b)) < 12) { s += h.sat; n++; } q = n ? s / n : 45; }
  if (accessTile(b) < 0) q -= 30;
  if (typeof FG !== 'undefined' && FG.road) { const nm = roadGapNear(b); if (nm > FINE * 1.5) q -= Math.min(24, (nm / FINE - 1.5) * 9); } // recuo excessivo da via desvaloriza (não bloqueia)
  if (d.power && b.grid !== undefined && b.grid < 0) q -= 15;
  if (d.workers && b.staff !== undefined && b.staff < 0.5) q -= 10;
  return q;
}
function replaceZoned(b, type, anchor, built) {
  const keep = { zone: b.zone, var: b.var, selfBuild: true, up: 0, down: 0 };
  removeBuilding(b, false);
  const nb = placeBuilding(type, anchor[0], anchor[1], false, !!built, b.rot || 0);
  if (!nb) return null;
  Object.assign(nb, keep);
  if (built) { nb.built = true; nb.progress = 1; nb.need = null; }
  if (typeof netConnect === 'function' && nb.built) autoNet(nb);
  return nb;
}
function upgradeZoned(b) {
  const L = ladder(b.zone), next = L[b.level + 1]; if (!next) return null;
  if (!affordable(next)) { G.zoneStall = 'materiais'; return null; }
  const d2 = B[next], rot = b.rot || 0, w2 = rot & 1 ? d2.h : d2.w, h2 = rot & 1 ? d2.w : d2.h;
  const px = b.px !== undefined ? b.px : b.x, py = b.py !== undefined ? b.py : b.y;
  const anchors = [[px, py], [px - (w2 - b.w), py], [px, py - (h2 - b.h)], [px - (w2 - b.w), py - (h2 - b.h)]];
  // libera temporariamente o próprio terreno para testar a planta maior
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) G.bgrid[idx(b.x + i, b.y + j)] = 0;
  let pick = null;
  for (const a of anchors) {
    const sfx = Math.round(a[0] * FINE), sfy = Math.round(a[1] * FINE);
    if (!zoneFits(b.zone, sfx, sfy, w2 * FINE, h2 * FINE, b.id) || !yardFree(sfx, sfy, w2 * FINE, h2 * FINE, GROW().yard, b.id)) continue;
    stampFine(b, 0); const ok = canPlace(next, a[0], a[1], false, rot).ok; stampFine(b, b.id);
    if (ok) { pick = a; break; }
  }
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) G.bgrid[idx(b.x + i, b.y + j)] = b.id;
  if (!pick) {
    // fusão de lotes (0.17): vizinho zonado menor é incorporado para a planta maior caber
    const nb2 = G.buildings.find(o => o !== b && o.built && o.zone === b.zone && o.level <= b.level && Math.abs((o.px !== undefined ? o.px : o.x) - px) < b.w + w2 && Math.abs((o.py !== undefined ? o.py : o.y) - py) < b.h + h2);
    if (nb2) {
      const keepB = { zone: nb2.zone, var: nb2.var, level: nb2.level, residents: nb2.residents || 0, sat: nb2.sat, condition: nb2.condition };
      const resBefore = (b.residents || 0) + keepB.residents;
      removeBuilding(nb2, false);
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) G.bgrid[idx(b.x + i, b.y + j)] = 0;
      let placed = null;
      for (const a of anchors) { stampFine(b, 0); const ok = canPlace(next, a[0], a[1], false, rot).ok; stampFine(b, b.id); if (ok) { placed = a; break; } }
      for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) G.bgrid[idx(b.x + i, b.y + j)] = b.id;
      if (placed) {
        const lv2 = b.level;
        const merged = replaceZoned(b, next, placed, false);
        if (merged) { merged.level = lv2 + 1; merged.residents = Math.min(B[next].housing || 0, resBefore); G.zoneUpgrades = (G.zoneUpgrades || 0) + 1; log(`Lotes fundidos: ${d2.name} ocupa dois lotes no mesmo bairro.`, 'good'); return merged; }
      }
      const rb = placeBuilding(nb2.type, nb2.px !== undefined ? nb2.px : nb2.x, nb2.py !== undefined ? nb2.py : nb2.y, false, true, nb2.rot || 0);
      if (rb) Object.assign(rb, keepB, { built: true, progress: 1, need: null });
    }
    b.blocked = true; return null;
  }
  const lv = b.level, name = B[b.type].name;
  const nb = replaceZoned(b, next, pick, false);
  if (nb) { nb.level = lv + 1; G.zoneUpgrades = (G.zoneUpgrades || 0) + 1; if (nb.level >= 2) log(`Bairro em ascensão: ${name} dá lugar a ${d2.name}.`, 'good'); }
  return nb;
}
function decayZoned(b) {
  const L = ladder(b.zone), prev = b.level > 0 ? L[b.level - 1] : null, name = B[b.type].name;
  if (prev) {
    const d0 = B[prev], rot = b.rot || 0, w0 = rot & 1 ? d0.h : d0.w, h0 = rot & 1 ? d0.w : d0.h;
    if (w0 <= b.w && h0 <= b.h) { const lv = b.level; const nb = replaceZoned(b, prev, [b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y], true); if (nb) { nb.level = lv - 1; log(`Decadência: ${name} degradado a ${d0.name}.`, 'bad'); } return nb; }
  }
  log(`Abandono: ${name} virou ruína (bairro sem condições).`, 'bad');
  removeBuilding(b, true);
  for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) if (inb(b.x + i, b.y + j)) G.terrain[idx(b.x + i, b.y + j)] = T.RUBBLE;
  return null;
}

function zoningDay() {
  ensureZoning();
  const g = GROW(), dem = zoneDemand(), W = wealth();
  const prefB = G.buildings.find(x => x.type === 'prefeitura' && !x.owner);
  const pcx = prefB ? (prefB.px !== undefined ? prefB.px : prefB.x) + prefB.w / 2 : MAP_W / 2, pcy = prefB ? (prefB.py !== undefined ? prefB.py : prefB.y) + prefB.h / 2 : MAP_H / 2; // 0.10: densidade do centro
  G.zoneStall = null;
  // evolução / decadência dos prédios existentes
  let upgraded = 0;
  const upBudget = 1 + ((dem.res > 60 || dem.com > 60 || dem.ind > 60) ? 2 : 0); // demanda alta: densificar antes de expandir
  for (const b of G.buildings.slice()) {
    if (!b.zone || !b.built) continue;
    const q = zoneQuality(b); b.zq = q;
    if (q < 35) b.condition = Math.max(0, (b.condition === undefined ? 100 : b.condition) - 0.5); else if (q > 60) b.condition = Math.min(100, (b.condition === undefined ? 100 : b.condition) + 0.2); // neglect wears the building down
    b.emptyDays = (b.residents || 0) > 0 ? 0 : (b.emptyDays || 0) + 1;
    const lv = (G.landVal && typeof landValueAt === 'function') ? landValueAt((b.px !== undefined ? b.px : b.x) + b.w / 2, (b.py !== undefined ? b.py : b.y) + b.h / 2) : clamp(1 - dist((b.px !== undefined ? b.px : b.x) + b.w / 2, (b.py !== undefined ? b.py : b.y) + b.h / 2, pcx, pcy) / 130, 0, 1) * 100; // 0.11: valor da terra absorve o bônus de centro
    const thr = g.upSat + b.level * g.upSatPerLevel - W * 18 - lv * 0.18;
    if (q >= thr && !b.blocked) b.up = (b.up || 0) + 1; else b.up = Math.max(0, (b.up || 0) - 2);
    if (q < g.decaySat || b.condition < 30) b.down = (b.down || 0) + 1; else b.down = Math.max(0, (b.down || 0) - 2);
    const kind = ZONES()[b.zone].demand;
    if (upgraded < upBudget && b.up >= g.upDaysBase + b.level * g.upDaysPerLevel && ladder(b.zone)[b.level + 1] && dem[kind] > 20) { if (upgradeZoned(b)) upgraded++; else b.up = 0; continue; }
    if (b.down >= (b.level > 0 ? g.decayDays : g.abandonDays) || ((b.emptyDays || 0) >= 20 && b.condition < 40)) decayZoned(b);
  }
  // nascimento de novas obras
  indexZoneCells();
  const active = G.buildings.filter(b => b.zone && !b.built).length;
  let slots = g.maxSitesBase + Math.floor(totalPop() / g.sitesPerPop) - active;
  const codes = Object.keys(ZONES()).map(Number).filter(c => ladder(c).length && ZCELLS[c] && ZCELLS[c].length);
  let guard = 0;
  while (slots > 0 && codes.length && guard++ < 12) {
    const ws = codes.map(c => dem[ZONES()[c].demand] || 0), tot = ws.reduce((a, b) => a + b, 0);
    if (tot <= 0) break;
    let r = rng() * tot, code = codes[0]; for (let i = 0; i < codes.length; i++) { r -= ws[i]; if (r <= 0) { code = codes[i]; break; } }
    if (dem[ZONES()[code].demand] < 3) { codes.splice(codes.indexOf(code), 1); continue; } // demanda ~zero: nada nasce
    if (rng() > clamp(0.1 + dem[ZONES()[code].demand] / 60, 0, 1)) { codes.splice(codes.indexOf(code), 1); continue; } // low demand: slow birth rhythm
    const b = spawnZoned(code);
    if (b) slots--; else codes.splice(codes.indexOf(code), 1);
  }
}

// ---------- distritos ----------
function newDistrict() {
  ensureZoning();
  const id = (G.districts.reduce((m, d) => Math.max(m, d.id), 0) || 0) + 1;
  if (id > 250) return null;
  const d = { id, name: 'Distrito ' + id, color: DATA.roads.districtColors[(id - 1) % DATA.roads.districtColors.length] };
  G.districts.push(d); return d;
}
function paintDistrict(wx, wy, id, rFine) {
  const r = Math.max(1, rFine / FINE), cx = wx, cy = wy; let n = 0;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (!inb(x, y) || dist(x + 0.5, y + 0.5, cx, cy) > r) continue;
    const k = idx(x, y); if (G.dgrid[k] !== id) { G.dgrid[k] = id; n++; }
  }
  if (n) G.distVer = (G.distVer || 0) + 1;
  return n;
}
function districtOf(b) { return G.dgrid ? G.dgrid[idx(clamp(Math.floor(bcx(b)), 0, MAP_W - 1), clamp(Math.floor(bcy(b)), 0, MAP_H - 1))] : 0; }
function districtStats() {
  const S = {};
  for (const d of G.districts || []) S[d.id] = { pop: 0, homes: 0, sat: 0, jobs: 0, zoned: 0, tiles: 0, heat: 0 };
  if (!G.dgrid) return S;
  for (let k = 0; k < G.dgrid.length; k++) if (S[G.dgrid[k]]) S[G.dgrid[k]].tiles++;
  for (const b of G.buildings) {
    const s = S[districtOf(b)]; if (!s || !b.built) continue; const d = B[b.type];
    if (d.housing) { s.pop += b.residents || 0; s.homes++; s.sat += (b.sat || 0) * (b.residents || 0); s.heat += (b.heated ? 1 : (b.heatRatio || 0) * 0.6) * (b.residents || 0); }
    if (d.workers) s.jobs += d.workers;
    if (b.zone) s.zoned++;
  }
  for (const id in S) { S[id].sat = S[id].pop ? S[id].sat / S[id].pop : 0; S[id].heat = S[id].pop ? Math.round(S[id].heat / S[id].pop * 100) : 100; }
  return S;
}

// ---------- interface ----------
function demandHTML() {
  const D = G.zdem || zoneDemand();
  const bar = (k, label, col) => `<div title="${label}"><i style="height:${Math.max(2, D[k] * 0.4)}px;background:${col}"></i>${label.slice(0, 3)}</div>`;
  return `<div class="small"><b>Demanda</b>${G.zoneStall ? ' · <span class="bad">obras paradas: falta de materiais</span>' : ''}</div>
  <div class="dem">${bar('res', 'Residencial', '#4f9e3a')}${bar('com', 'Comercial', '#4a8fd0')}${bar('ind', 'Indústria leve', '#d0a73a')}${bar('agr', 'Agrícola', '#b0c060')}</div>
  <div class="small dim">Residencial: sem-teto e atração da cidade · Comercial: moradias sem loja · Indústria: desempregados · Agrícola: fome. Evoluem com satisfação alta e riqueza; decaem se o bairro piora.</div>`;
}
function districtListHTML() {
  const S = districtStats();
  return `<h4 style="margin:10px 0 4px">Distritos</h4>` + (G.districts || []).map(d => `<div class="bitem ${UI.placing === 'dist:' + d.id ? 'on' : ''}" data-dpaint="${d.id}">
    <b><span style="display:inline-block;width:12px;height:12px;background:${d.color};vertical-align:middle"></span> <input data-dname="${d.id}" value="${esc(d.name)}" style="width:130px;font-size:11px;background:#1d2125;color:#ddd;border:1px solid #444"></b>
    <small>${fmt(S[d.id].pop)} moradores · satisfação ${Math.round(S[d.id].sat)} · ${getTemp() < 5 ? 'calor ' + S[d.id].heat + '% · ' : ''}${S[d.id].jobs} vagas · ${S[d.id].zoned} prédios de zona</small></div>`).join('')
    + `<div class="bitem" id="btnNewDist"><b>+ Novo distrito</b><small>Depois clique nele e pinte no mapa</small></div>
    <div class="bitem ${UI.placing === 'dist:0' ? 'on' : ''}" data-dpaint="0"><b>Apagar distrito (pincel)</b></div>`;
}
function bindDistrictList(list) {
  list.querySelectorAll('[data-dpaint]').forEach(el => el.onclick = ev => { if (ev.target.tagName === 'INPUT') return; const p = 'dist:' + el.dataset.dpaint; UI.placing = UI.placing === p ? null : p; renderBuildList(); });
  list.querySelectorAll('[data-dname]').forEach(el => { el.onchange = () => { const d = G.districts.find(x => x.id === +el.dataset.dname); if (d) d.name = el.value.slice(0, 40); G.distVer = (G.distVer || 0) + 1; }; el.onkeydown = e => e.stopPropagation(); });
  const nb = list.querySelector('#btnNewDist'); if (nb) nb.onclick = () => { const d = newDistrict(); if (d) UI.placing = 'dist:' + d.id; renderBuildList(); };
}

// ---------- desenho ----------
let distCv = null, distKey = '';
function drawDistricts() {
  const show = UI.cat === 'zona' || (UI.placing && UI.placing.startsWith('dist:')) || G.overlay === 'district';
  if (!show || !G.districts || !G.districts.length) return;
  if (!distCv) { distCv = document.createElement('canvas'); distCv.width = MAP_W; distCv.height = MAP_H; }
  const key = (G.distVer || 0) + ':' + G.districts.length;
  if (key !== distKey) {
    distKey = key; const c = distCv.getContext('2d'), img = c.createImageData(MAP_W, MAP_H), D = img.data, col = {};
    for (const d of G.districts) col[d.id] = hexRGB(d.color);
    for (let k = 0; k < MAP_W * MAP_H; k++) { const id = G.dgrid[k]; if (!id || !col[id]) continue; const x = k % MAP_W, y = (k / MAP_W) | 0; const edge = (x > 0 && G.dgrid[k - 1] !== id) || (x < MAP_W - 1 && G.dgrid[k + 1] !== id) || (y > 0 && G.dgrid[k - MAP_W] !== id) || (y < MAP_H - 1 && G.dgrid[k + MAP_W] !== id); D[k * 4] = col[id][0] * 255; D[k * 4 + 1] = col[id][1] * 255; D[k * 4 + 2] = col[id][2] * 255; D[k * 4 + 3] = edge ? 170 : 45; }
    c.putImageData(img, 0, 0);
  }
  const [x, y] = w2s(0, 0); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(distCv, x, y, MAP_W * cam.z, MAP_H * cam.z);
  // rótulos no centróide
  const acc = {}; for (let k = 0; k < MAP_W * MAP_H; k += 1) { const id = G.dgrid[k]; if (!id) continue; const a = acc[id] || (acc[id] = [0, 0, 0]); a[0] += k % MAP_W; a[1] += (k / MAP_W) | 0; a[2]++; }
  ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  for (const d of G.districts) { const a = acc[d.id]; if (!a) continue; const [sx, sy] = w2s(a[0] / a[2] + 0.5, a[1] / a[2] + 0.5); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(d.name, sx + 1, sy + 1); ctx.fillStyle = d.color; ctx.fillText(d.name, sx, sy); }
  ctx.restore();
}
function drawZonedDetail(b, d, x, y, w, h, hp, night) {
  const z = cam.z, kind = d.zkind;
  ctx.save();
  if (kind === 'agr') {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x, y + h * i / 6); ctx.lineTo(x + w, y + h * i / 6); ctx.stroke(); }
    ctx.fillStyle = '#6e5a48'; ctx.fillRect(x + w * 0.72, y + h * 0.08, w * 0.22, h * 0.22);
  } else if (kind === 'ind') {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; const n = Math.max(2, b.w * 2); for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.moveTo(x + w * i / n, y + h); ctx.lineTo(x + w * (i + 0.7) / n, y + 2); ctx.lineTo(x + w * (i + 1) / n, y + h); ctx.stroke(); }
  } else {
    // cumeeira para casas baixas; laje com caixa d'água para prédios
    if (d.height <= 3.5) { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); if (w >= h) { ctx.moveTo(x + 1, y + h / 2); ctx.lineTo(x + w - 1, y + h / 2); } else { ctx.moveTo(x + w / 2, y + 1); ctx.lineTo(x + w / 2, y + h - 1); } ctx.stroke(); if (b.type === 'z_barraco') { ctx.fillStyle = 'rgba(140,70,40,0.5)'; ctx.fillRect(x + w * 0.1, y + h * 0.15, w * 0.35, h * 0.3); } }
    else { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x + w * 0.65, y + h * 0.1, w * 0.2, h * 0.15); }
    if (kind === 'com' || kind === 'mix') { const cols = ['#b5473a', '#3a6fb5', '#c9a13b']; ctx.fillStyle = cols[(b.var || 0) % 3]; ctx.fillRect(x, y + h - Math.max(2, z * 0.12), w, Math.max(2, z * 0.12)); }
    // janelas na fachada
    if (z >= 10 && hp > 3) {
      const floors = Math.max(1, Math.round(d.height / 1.4)), cols = Math.max(2, b.w * 3), fh = hp / floors;
      for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        const lit = night && !G.blackout && ((b.id * 7 + f * 13 + c * 3) % 5) < 3 && (b.residents || 0) > 0;
        ctx.fillStyle = lit ? 'rgba(255,196,110,0.85)' : 'rgba(40,52,62,0.7)';
        ctx.fillRect(x + (c + 0.3) * w / cols, y + h + f * fh + fh * 0.3, w / cols * 0.4, fh * 0.4);
      }
    }
  }
  ctx.restore();
}

registerSystem({ name: 'zonas', phase: 'day', order: 30, fn: zoningDay });
