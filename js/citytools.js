'use strict';
// =====================================================================
// FERRAMENTAS DE CIDADE — desenho de vias (reta/curva), grade de quadras,
// zoneamento, plantas, demolição em área, rotação de prédios + desenho.
// =====================================================================

Object.assign(UI, { rot: 0, curve: false, tunnel: false, planMode: false, brush: 3, block: 1, gridType: 'rua', st0: null, stCtrl: null, area0: null, area1: null, painting: false });

function isBuildingTool(P) { const d = B[P]; return !!(d && !d.road && !d.wall && !d.teeth); }
function rotDims(type, rot) { const d = B[type]; return rot & 1 ? [d.h, d.w] : [d.w, d.h]; }
function freeOrigin(type, wx, wy, rot) { const [w, h] = rotDims(type, rot); return [Math.round((wx - w / 2) * 2) / 2, Math.round((wy - h / 2) * 2) / 2, w, h]; }
// Posição de colocação: com encaixe à testada (padrão) ou livre (Ctrl segurado).
// Retorna [ox, oy, w, h, rot, snap]; snap = {seg, name} quando encaixou numa via.
function buildingOrigin(type, wx, wy) {
  const s = !KEYS['control'] && streetSnap(type, wx, wy);
  if (s) return [s.ox, s.oy, s.w, s.h, s.rot, s];
  return [...freeOrigin(type, wx, wy, UI.rot), UI.rot, null];
}

// ---------- encaixe à testada da rua ----------
// Frente do prédio por rotação: 0 → +y, 1 → −x, 2 → −y, 3 → +x (mesma convenção do fantasma).
// O prédio é sempre retangular nos eixos, então só encaixa em vias até ~25° da horizontal/vertical.
const SNAP_AXIS = Math.cos(25 * Math.PI / 180), SNAP_GAP = 0.5;
function streetSnap(type, wx, wy) {
  const d = B[type]; if (!d || !G.streets || !G.streets.segs.length) return null;
  const depth = d.h; // a profundidade (perpendicular à rua) é sempre o lado h da planta
  let best = null;
  for (const s of G.streets.segs) {
    const T0 = RTYPES()[s.type]; if (s.tunnel || T0.noAccess) continue;
    const r = T0.width / 2, q = nearestOnPolyline(s.pts, wx, wy);
    if (q[0] > r + depth + 1 || (best && q[0] >= best.dist)) continue;
    const a = s.pts[q[3] - 1], b = s.pts[q[3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const horiz = Math.abs(ux) >= SNAP_AXIS, vert = Math.abs(uy) >= SNAP_AXIS; if (!horiz && !vert) continue;
    best = { dist: q[0], seg: s, r, qx: q[1], qy: q[2], ux, uy, horiz };
  }
  if (!best) return null;
  const { seg, r, qx, qy, ux, uy, horiz } = best;
  let rot, ox, oy, w, h, step;
  if (horiz) {
    const side = wy >= qy ? 1 : -1; rot = side > 0 ? 2 : 0; [w, h] = rotDims(type, rot);
    ox = Math.round((wx - w / 2) * 2) / 2;
    const yAt = x => qy + (x - qx) * uy / ux, y0 = yAt(ox), y1 = yAt(ox + w);
    if (side > 0) oy = Math.ceil((Math.max(y0, y1) + r) * 2) / 2; else oy = Math.floor((Math.min(y0, y1) - r - h) * 2) / 2;
    step = [0, side * SNAP_GAP];
  } else {
    const side = wx >= qx ? 1 : -1; rot = side > 0 ? 1 : 3; [w, h] = rotDims(type, rot);
    oy = Math.round((wy - h / 2) * 2) / 2;
    const xAt = y => qx + (y - qy) * ux / uy, x0 = xAt(oy), x1 = xAt(oy + h);
    if (side > 0) ox = Math.ceil((Math.max(x0, x1) + r) * 2) / 2; else ox = Math.floor((Math.min(x0, x1) - r - w) * 2) / 2;
    step = [side * SNAP_GAP, 0];
  }
  // alinha com o vizinho do mesmo lado: fecha a fachada se a folga for pequena
  [ox, oy] = abutNeighbor(ox, oy, w, h, horiz);
  // recua alguns passos se a calçada/esquina ainda bloquear
  for (let k = 0; k <= 4; k++) {
    const x = ox + step[0] * k, y = oy + step[1] * k;
    if (canPlace(type, x, y, false, rot).ok) { ox = x; oy = y; break; }
  }
  return { ox, oy, w, h, rot, seg, name: RTYPES()[seg.type].name };
}
function abutNeighbor(ox, oy, w, h, horiz) {
  let bx = ox, by = oy, bestGap = 1.25;
  for (const b of G.buildings) {
    const px = b.px !== undefined ? b.px : b.x, py = b.py !== undefined ? b.py : b.y;
    if (horiz) {
      if (Math.abs(py - oy) > 0.01 && Math.abs(py + b.h - oy - h) > 0.01) continue; // mesma linha de fachada
      const gR = px - (ox + w), gL = ox - (px + b.w);
      if (gR > -0.01 && gR < bestGap) { bestGap = gR; bx = px - w - SNAP_GAP; by = oy; }
      if (gL > -0.01 && gL < bestGap) { bestGap = gL; bx = px + b.w + SNAP_GAP; by = oy; }
    } else {
      if (Math.abs(px - ox) > 0.01 && Math.abs(px + b.w - ox - w) > 0.01) continue;
      const gD = py - (oy + h), gU = oy - (py + b.h);
      if (gD > -0.01 && gD < bestGap) { bestGap = gD; by = py - h - SNAP_GAP; bx = ox; }
      if (gU > -0.01 && gU < bestGap) { bestGap = gU; by = py + b.h + SNAP_GAP; bx = ox; }
    }
  }
  return [bx, by];
}

// snapPoint mora em streets.js (camada de simulação, testável headless)

function cityDown(e, wx, wy) {
  const P = UI.placing; if (!P) return false;
  if (e.button === 2) {
    if (P.startsWith('street:') && UI.st0) { UI.st0 = null; UI.stCtrl = null; return true; }
    UI.area0 = null; UI.painting = false; return false;
  }
  if (e.button !== 0) return false;
  if (P.startsWith('street:')) {
    const type = P.slice(7), p = snapPoint(wx, wy, UI.st0 && (UI.stCtrl || UI.st0));
    if (!UI.st0) { UI.st0 = [p[0], p[1]]; return true; }
    if (UI.curve && !UI.stCtrl) { UI.stCtrl = [p[0], p[1]]; return true; }
    const r = UI.planMode ? planStreet(UI.st0, [p[0], p[1]], UI.stCtrl, type, UI.tunnel) : addStreet(UI.st0, [p[0], p[1]], UI.stCtrl, type, { tunnel: UI.tunnel });
    if (!r.ok) { log('Via: ' + r.why + '.', 'bad'); return true; }
    UI.st0 = r.end || [p[0], p[1]]; UI.stCtrl = null;
    if (UI.planMode) renderBuildList();
    return true;
  }
  if (P === 'grid' || P === 'demolishArea') { const q = [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2]; UI.area0 = q; UI.area1 = q.slice(); return true; }
  if (P.startsWith('zone:')) { UI.painting = true; paintZone(wx, wy, +P.slice(5), UI.brush); return true; }
  if (P === 'mines') { UI.painting = true; if (!placeMine(Math.floor(wx), Math.floor(wy))) log('Mina: local inválido ou sem explosivos/aço.', 'bad'); return true; }
  if (P === 'fortify') { const b = buildingAt(Math.floor(wx), Math.floor(wy)); const e = b ? fortify(b) : 'Clique num prédio.'; if (e) log(e, 'bad'); return true; }
  if (P.startsWith('dist:')) { UI.painting = true; paintDistrict(wx, wy, +P.slice(5), UI.brush); return true; }
  if (isBuildingTool(P)) {
    const [ox, oy, , , rot] = buildingOrigin(P, wx, wy);
    if (UI.planMode) { const r = planBuilding(P, ox, oy, rot); if (!r.ok) log('Planta inválida: ' + r.why + '.', 'bad'); else renderBuildList(); }
    else tryPlace(P, ox, oy, false, rot);
    if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
    return true;
  }
  return false;
}
function cityMove(e, wx, wy) {
  if (UI.area0 && mouse.down) UI.area1 = [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2];
  if (UI.painting && mouse.down && UI.placing && UI.placing.startsWith('zone:')) paintZone(wx, wy, +UI.placing.slice(5), UI.brush);
  if (UI.painting && mouse.down && UI.placing === 'mines') placeMine(Math.floor(wx), Math.floor(wy));
  if (UI.painting && mouse.down && UI.placing && UI.placing.startsWith('dist:')) paintDistrict(wx, wy, +UI.placing.slice(5), UI.brush);
}
function cityUp(e) {
  if (UI.painting) { UI.painting = false; if (UI.placing && UI.placing.startsWith('dist:')) renderBuildList(); return true; }
  if (!UI.area0) return false;
  const [x0, y0] = UI.area0, [x1, y1] = UI.area1 || UI.area0; UI.area0 = UI.area1 = null;
  if (Math.abs(x1 - x0) < 1 && Math.abs(y1 - y0) < 1) return true;
  if (UI.placing === 'grid') {
    const [bw, bh] = DATA.roads.blockSizes[UI.block];
    const r = streetGrid(x0, y0, x1, y1, bw, bh, UI.gridType, { plan: UI.planMode, angle: UI.gridAngle || 0 });
    if (!r.ok) log('Grade de quadras: ' + r.why + '.', 'bad');
    else log(r.plan ? `Planta: ${r.n} vias da grade adicionadas.` : `Grade de quadras construída: ${r.n} vias.`, 'good');
    renderBuildList();
  } else if (UI.placing === 'demolishArea') {
    const r = demolishArea(x0, y0, x1, y1);
    log(`Demolição em área: ${r.nb} prédios, ${r.ns} trechos de via, ${r.np} plantas.`, r.nb + r.ns + r.np ? 'event' : 'bad');
  }
  return true;
}

// ---------- menu ----------
function planBarHTML() {
  const n = G.plans.b.length + G.plans.s.length;
  return `<label class="chk"><input type="checkbox" id="chkPlan" ${UI.planMode ? 'checked' : ''}> <b>Modo planta</b> (B): planejar sem gastar</label>
    ${n ? `<div class="bitem" id="btnCommit"><b>Construir plantas (${n})</b><small>${costStr(planCost()) || '—'}</small></div><div class="bitem" id="btnDiscard"><b>Descartar plantas</b></div>` : ''}`;
}
function streetListHTML() {
  const RT = RTYPES();
  return Object.keys(RT).map(t => `<div class="bitem ${UI.placing === 'street:' + t ? 'on' : ''}" data-st="${t}" title="${esc(RT[t].desc)}"><b><span style="display:inline-block;width:${8 + RT[t].width * 6}px;height:8px;background:${RT[t].color};border:1px solid ${RT[t].edge};vertical-align:middle"></span> ${RT[t].name}</b><small>${costStr(RT[t].cost)} por tile (${TILE_M} m) · ponte ×${DATA.roads.bridge.mult}</small><small class="dim">${esc(RT[t].desc)}</small></div>`).join('')
    + `<div class="toolrow"><label class="chk"><input type="checkbox" id="chkCurve" ${UI.curve ? 'checked' : ''}> Curva (X)</label><label class="chk"><input type="checkbox" id="chkTunnel" ${UI.tunnel ? 'checked' : ''}> Túnel ×${DATA.roads.tunnel.mult}</label></div>
    <div class="small dim">Clique no início e vá clicando para encadear; botão direito encerra. Ângulos de 15° (Shift = livre). Cruzamentos viram esquina automaticamente.</div>
    <div class="bitem ${UI.placing === 'grid' ? 'on' : ''}" data-tool2="grid"><b>Grade de quadras</b><small>Arraste um retângulo · quadra
      <select id="selBlock">${DATA.roads.blockSizes.map((s, i) => `<option value="${i}" ${UI.block === i ? 'selected' : ''}>${s[0] * TILE_M}×${s[1] * TILE_M} m</option>`).join('')}</select>
      <select id="selGridType">${Object.keys(RT).filter(t => t !== 'rodovia').map(t => `<option value="${t}" ${UI.gridType === t ? 'selected' : ''}>${RT[t].name}</option>`).join('')}</select>
      <select id="selGridAngle">${[['0', '0° (regular)'], ['15', '15°'], ['30', '30°'], ['45', '45°'], ['auto', 'seguir a rua próxima']].map(([v, n]) => `<option value="${v}" ${(UI.gridAngle || '0') === v ? 'selected' : ''}>${n}</option>`).join('')}</select></small></div>`
    + planBarHTML();
}
function zoneListHTML() {
  const Z = DATA.roads.zones, st = zoneStats();
  return `<div class="small dim">Pinte zonas ao longo das vias (até a profundidade indicada). Os prédios das zonas surgirão e evoluirão sozinhos (próxima etapa). Prédios estatais e indústria pesada continuam sendo construídos direto.</div>`
    + Object.keys(Z).map(c => `<div class="bitem ${UI.placing === 'zone:' + c ? 'on' : ''}" data-zone="${c}"><b><span style="display:inline-block;width:12px;height:12px;background:${Z[c].color};vertical-align:middle"></span> ${Z[c].name}</b><small>profundidade ${Z[c].depth * TILE_M} m · pintado: ${((st[c] || 0) * (TILE_M / FINE) ** 2 / 10000).toFixed(2)} ha</small></div>`).join('')
    + `<div class="bitem ${UI.placing === 'zone:0' ? 'on' : ''}" data-zone="0"><b>Remover zoneamento</b></div>
    <div class="toolrow">Pincel <input type="range" id="rngBrush" min="1" max="10" value="${UI.brush}"> ${UI.brush * TILE_M / FINE} m</div>`;
}
function bindCityList(list) {
  const q = s => list.querySelector(s);
  list.querySelectorAll('[data-st]').forEach(el => el.onclick = () => { UI.placing = UI.placing === 'street:' + el.dataset.st ? null : 'street:' + el.dataset.st; UI.st0 = UI.stCtrl = null; renderBuildList(); });
  list.querySelectorAll('[data-tool2]').forEach(el => el.onclick = ev => { if (ev.target.tagName === 'SELECT' || ev.target.tagName === 'OPTION') return; UI.placing = UI.placing === el.dataset.tool2 ? null : el.dataset.tool2; renderBuildList(); });
  list.querySelectorAll('[data-zone]').forEach(el => el.onclick = () => { UI.placing = UI.placing === 'zone:' + el.dataset.zone ? null : 'zone:' + el.dataset.zone; renderBuildList(); });
  if (q('#chkCurve')) q('#chkCurve').onchange = e => { UI.curve = e.target.checked; UI.stCtrl = null; };
  if (q('#chkTunnel')) q('#chkTunnel').onchange = e => { UI.tunnel = e.target.checked; };
  if (q('#selBlock')) q('#selBlock').onchange = e => { UI.block = +e.target.value; };
  if (q('#selGridType')) q('#selGridType').onchange = e => { UI.gridType = e.target.value; };
  if (q('#selGridAngle')) q('#selGridAngle').onchange = e => { UI.gridAngle = e.target.value; };
  if (q('#rngBrush')) q('#rngBrush').oninput = e => { UI.brush = +e.target.value; e.target.nextSibling.textContent = ' ' + UI.brush * TILE_M / FINE + ' m'; };
  if (q('#chkPlan')) q('#chkPlan').onchange = e => { UI.planMode = e.target.checked; renderBuildList(); };
  if (q('#btnCommit')) q('#btnCommit').onclick = () => { const r = commitPlans(); log(`Plantas executadas: ${r.ok} obras iniciadas${r.fail ? `, ${r.fail} falharam (${Array.from(new Set(r.why)).slice(0, 3).join('; ')})` : ''}.`, r.fail ? 'event' : 'good'); renderBuildList(); };
  if (q('#btnDiscard')) q('#btnDiscard').onclick = () => { G.plans.b = []; G.plans.s = []; renderBuildList(); };
}

// ---------- desenho: vias no cache de terreno ----------
function drawStreetsTerrain(c, winter) {
  const RT = RTYPES(), S = G.streets.segs;
  const path = s => { c.beginPath(); c.moveTo(s.pts[0][0] * TP, s.pts[0][1] * TP); for (let i = 1; i < s.pts.length; i++) c.lineTo(s.pts[i][0] * TP, s.pts[i][1] * TP); };
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const s of S) if (s.tunnel) { path(s); c.setLineDash([6, 6]); c.strokeStyle = 'rgba(15,15,17,0.75)'; c.lineWidth = RT[s.type].width * TP * 0.7; c.stroke(); c.setLineDash([]); }
  const vis = S.filter(s => !s.tunnel).sort((a, b) => RT[a.type].width - RT[b.type].width);
  for (const s of vis) if (s.bridge) { path(s); c.strokeStyle = '#2a2c2e'; c.lineWidth = (RT[s.type].width + 0.7) * TP; c.stroke(); path(s); c.strokeStyle = '#6d7174'; c.lineWidth = (RT[s.type].width + 0.45) * TP; c.stroke(); }
  for (const s of vis) { const t = RT[s.type]; path(s); c.strokeStyle = t.walk && !s.bridge ? (winter ? '#b8babb' : '#6f6b66') : t.edge; c.lineWidth = t.width * TP + (t.walk ? 5 : 2); c.stroke(); }
  for (const s of vis) { const t = RT[s.type]; path(s); c.strokeStyle = winter ? t.winter : t.color; c.lineWidth = t.width * TP; c.stroke(); }
  // meio-fio (linha clara na borda do asfalto)
  for (const s of vis) { const t = RT[s.type]; if (!t.walk || s.type === 'pedestre') continue; path(s); c.strokeStyle = winter ? 'rgba(240,240,240,0.5)' : 'rgba(170,168,160,0.55)'; c.lineWidth = t.width * TP + 1; c.stroke(); path(s); c.strokeStyle = winter ? t.winter : t.color; c.lineWidth = t.width * TP - 1; c.stroke(); }
  // pontes: pilares e guarda-corpo
  for (const s of vis) if (s.bridge) {
    const w2 = (RT[s.type].width / 2 + 0.25) * TP;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      for (const sg of [-1, 1]) { c.strokeStyle = 'rgba(210,210,200,0.8)'; c.lineWidth = 1; c.beginPath(); c.moveTo((a[0] + nx * sg * w2 / TP) * TP, (a[1] + ny * sg * w2 / TP) * TP); c.lineTo((b[0] + nx * sg * w2 / TP) * TP, (b[1] + ny * sg * w2 / TP) * TP); c.stroke(); }
      for (let d = 0.5; d < L; d += 1.5) { const px = a[0] + (b[0] - a[0]) * d / L, py = a[1] + (b[1] - a[1]) * d / L; if (G.terrain[idx(clamp(Math.floor(px), 0, MAP_W - 1), clamp(Math.floor(py), 0, MAP_H - 1))] !== T.WATER) continue; c.fillStyle = 'rgba(20,25,28,0.55)'; c.fillRect(px * TP + 2, py * TP + w2 * 0.6, 4, 6); }
    }
  }
  // desgaste: buracos, remendos e poças
  for (const s of vis) {
    const t = RT[s.type]; if (s.tunnel) continue;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0.3; d < L; d += 0.7) {
        const h = hash2(Math.floor((a[0] + d) * 13 + s.id), Math.floor((a[1] + d) * 7));
        if (h > (s.type === 'trilha' ? 0.55 : 0.88)) {
          const px = (a[0] + (b[0] - a[0]) * d / L) * TP + (h - 0.5) * t.width * TP * 0.6, py = (a[1] + (b[1] - a[1]) * d / L) * TP + (h * 7 % 1 - 0.5) * t.width * TP * 0.6;
          c.fillStyle = s.type === 'trilha' ? (G.rain || seasonIdx() === 0 ? 'rgba(70,90,100,0.45)' : 'rgba(60,45,30,0.4)') : (h > 0.95 ? 'rgba(15,15,15,0.55)' : 'rgba(80,80,78,0.45)');
          c.beginPath(); c.ellipse(px, py, 1.5 + h * 2.5, 1 + h * 1.5, h * 3, 0, 7); c.fill();
        }
      }
    }
  }
  if (!winter) for (const s of vis) {
    const t = RT[s.type];
    if (t.median) { path(s); c.strokeStyle = s.type === 'rodovia' ? 'rgba(225,225,215,0.55)' : '#465a37'; c.lineWidth = s.type === 'rodovia' ? 1.5 : 3; c.stroke(); }
    else if (t.lane) { path(s); c.setLineDash([5, 7]); c.strokeStyle = 'rgba(217,155,38,0.5)'; c.lineWidth = 1; c.stroke(); c.setLineDash([]); }
    if (s.type === 'rodovia') for (const sg of [-1, 1]) { // faixas de bordo
      c.save(); c.strokeStyle = 'rgba(225,225,215,0.4)'; c.lineWidth = 1; c.setLineDash([]);
      c.beginPath(); s.pts.forEach((p, i) => { const q = s.pts[Math.min(s.pts.length - 1, i + 1)], o = s.pts[Math.max(0, i - 1)], L = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, nx = -(q[1] - o[1]) / L, ny = (q[0] - o[0]) / L, off = (t.width / 2 - 0.15) * sg; if (i) c.lineTo((p[0] + nx * off) * TP, (p[1] + ny * off) * TP); else c.moveTo((p[0] + nx * off) * TP, (p[1] + ny * off) * TP); }); c.stroke(); c.restore();
    }
  }
  // faixas de pedestre nas esquinas (nós com 3+ ramos)
  const deg = new Map(); for (const s of S) { deg.set(s.a, (deg.get(s.a) || 0) + 1); deg.set(s.b, (deg.get(s.b) || 0) + 1); }
  for (const s of vis) {
    const t = RT[s.type]; if (!t.walk || s.type === 'pedestre') continue;
    for (const [nid, p0, p1] of [[s.a, s.pts[0], s.pts[1]], [s.b, s.pts[s.pts.length - 1], s.pts[s.pts.length - 2]]]) {
      if ((deg.get(nid) || 0) < 3) continue;
      const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (L < 1.6) continue;
      const ux = (p1[0] - p0[0]) / L, uy = (p1[1] - p0[1]) / L, nx = -uy, ny = ux, back = t.width * 0.5 + 0.55;
      const cx = p0[0] + ux * back, cy = p0[1] + uy * back;
      c.fillStyle = winter ? 'rgba(255,255,255,0.35)' : 'rgba(225,222,210,0.75)';
      for (let k = -t.width / 2 + 0.1; k < t.width / 2 - 0.05; k += 0.22) {
        const qx = (cx + nx * k) * TP, qy = (cy + ny * k) * TP;
        c.save(); c.translate(qx, qy); c.rotate(Math.atan2(uy, ux)); c.fillRect(-0.18 * TP, -0.05 * TP, 0.36 * TP, 0.1 * TP); c.restore();
      }
    }
  }
  // postes e árvores de calçada (posições guardadas para a iluminação noturna)
  STREET_LAMPS.length = 0;
  for (const s of vis) {
    const t = RT[s.type]; if (!t.walk && s.type !== 'rodovia') continue;
    let acc = 0.8;
    for (let i = 1; i < s.pts.length; i++) {
      const a = s.pts[i - 1], b = s.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
      const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
      for (let d = acc; d < L; d += 2.6) {
        const sg = (Math.floor(d / 2.6) + s.id) % 2 ? 1 : -1, off = (t.width / 2 + (s.type === 'rodovia' ? 0.25 : 0.85)) * sg; // postes/árvores no recuo do lote, não na via
        const px = a[0] + (b[0] - a[0]) * d / L + nx * off, py = a[1] + (b[1] - a[1]) * d / L + ny * off;
        const tx = Math.floor(px), ty = Math.floor(py); if (!inb(tx, ty) || G.bgrid[idx(tx, ty)] || G.terrain[idx(tx, ty)] === T.WATER) continue;
        STREET_LAMPS.push([px, py]);
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(px * TP + 1, py * TP, 3, 2); c.fillStyle = '#3a3c3e'; c.fillRect(px * TP - 1, py * TP - 1, 2, 2);
        if (t.median && s.type === 'avenida' && !winter) { const mx = a[0] + (b[0] - a[0]) * (d + 1.3) / L, my = a[1] + (b[1] - a[1]) * (d + 1.3) / L; c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.arc(mx * TP + 2, my * TP + 1, 3.5, 0, 7); c.fill(); c.fillStyle = seasonIdx() === 2 ? '#7a6a2a' : '#3d5a2a'; c.beginPath(); c.arc(mx * TP, my * TP, 3.5, 0, 7); c.fill(); }
      }
      acc = 0.8;
    }
  }
  c.restore();
}
const STREET_LAMPS = [];

// ---------- desenho: zonas, plantas, prévias ----------
let zoneCv = null, zoneKey = '';
function drawZones() {
  const tool = UI.placing && UI.placing.startsWith('zone:');
  if (!tool && G.overlay !== 'zone' && !G.zoneVer) return;
  if (!zoneCv) { zoneCv = document.createElement('canvas'); zoneCv.width = FW; zoneCv.height = FH; }
  const key = (G.zoneVer || 0) + ':' + G.roadVer + ':' + (tool ? 1 : 0) + ':' + G.buildings.length;
  if (key !== zoneKey) {
    zoneKey = key; if (tool) updateNear();
    const zc = zoneCv.getContext('2d'), img = zc.createImageData(FW, FH), D = img.data, Z = DATA.roads.zones, col = {};
    for (const c in Z) col[c] = hexRGB(Z[c].color);
    for (let f = 0; f < FW * FH; f++) {
      const z = G.zone[f];
      if (z && !FG.bld[f]) { const c = col[z]; D[f * 4] = c[0] * 255; D[f * 4 + 1] = c[1] * 255; D[f * 4 + 2] = c[2] * 255; D[f * 4 + 3] = 120; }
      else if (tool && !FG.road[f] && !FG.bld[f] && FG.near[f] <= 8) { D[f * 4] = 255; D[f * 4 + 1] = 255; D[f * 4 + 2] = 255; D[f * 4 + 3] = 22; }
    }
    zc.putImageData(img, 0, 0);
  }
  const [x, y] = w2s(0, 0);
  ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = tool || G.overlay === 'zone' ? 1 : 0.5;
  ctx.drawImage(zoneCv, x, y, MAP_W * cam.z, MAP_H * cam.z); ctx.restore();
}
function strokePts(pts) { ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = w2s(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); }
function drawPlans() {
  if (!G.plans || (!G.plans.s.length && !G.plans.b.length)) return;
  const z = cam.z; ctx.save(); ctx.lineCap = 'round';
  for (const s of G.plans.s) { strokePts(samplePolyline(s.p0, s.ctrl, s.p1)); ctx.strokeStyle = 'rgba(90,160,255,0.45)'; ctx.lineWidth = RTYPES()[s.type].width * z; ctx.stroke(); }
  ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
  for (const p of G.plans.b) { const [x, y] = w2s(p.px, p.py); ctx.fillStyle = 'rgba(90,160,255,0.18)'; ctx.fillRect(x, y, p.w * z, p.h * z); ctx.strokeStyle = 'rgba(120,180,255,0.9)'; ctx.strokeRect(x, y, p.w * z, p.h * z); if (z > 14) { ctx.fillStyle = '#cfe3ff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'left'; ctx.fillText(B[p.type].name, x + 3, y + 12); } }
  ctx.restore();
}
function drawCityGhost() {
  const P = UI.placing; if (!P || mouse.wx === undefined) return false;
  const z = cam.z, wx = mouse.wx, wy = mouse.wy;
  ctx.save();
  try {
    if (P.startsWith('street:')) {
      const type = P.slice(7), p = snapPoint(wx, wy, UI.st0 && (UI.stCtrl || UI.st0));
      const [mx, my] = w2s(p[0], p[1]);
      ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mx, my, 5, 0, 7); ctx.stroke();
      if (UI.st0) {
        const pts = UI.curve && !UI.stCtrl ? [UI.st0, [p[0], p[1]]] : samplePolyline(UI.st0, UI.stCtrl, [p[0], p[1]]);
        const chk = streetCheck(pts, type, UI.tunnel);
        ctx.lineCap = 'round'; strokePts(pts); ctx.strokeStyle = chk.ok ? (UI.planMode ? 'rgba(90,160,255,0.55)' : 'rgba(143,191,106,0.55)') : 'rgba(217,83,59,0.55)'; ctx.lineWidth = RTYPES()[type].width * z; if (UI.tunnel) ctx.setLineDash([8, 6]); ctx.stroke(); ctx.setLineDash([]);
        if (UI.stCtrl) { const [cx, cy] = w2s(UI.stCtrl[0], UI.stCtrl[1]); ctx.fillStyle = '#ffd27a'; ctx.fillRect(cx - 3, cy - 3, 6, 6); }
        ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(chk.ok ? `${Math.round(chk.len * TILE_M)} m · ${costStr(chk.cost)}${chk.water ? ' · ponte' : ''}${p[2] ? ' · ' + p[2] : ''}` : chk.why, mx + 10, my - 8);
      }
      return true;
    }
    if (P === 'grid' || P === 'demolishArea') {
      const a = UI.area0 || [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2], b = UI.area1 || a;
      const [x0, y0] = w2s(Math.min(a[0], b[0]), Math.min(a[1], b[1])), [x1, y1] = w2s(Math.max(a[0], b[0]), Math.max(a[1], b[1]));
      ctx.strokeStyle = P === 'grid' ? '#8fbf6a' : '#d9533b'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.setLineDash([]);
      if (P === 'grid' && UI.area0) {
        const [bw, bh] = DATA.roads.blockSizes[UI.block]; ctx.strokeStyle = 'rgba(143,191,106,0.6)'; ctx.lineWidth = RTYPES()[UI.gridType].width * z;
        const ax = Math.min(a[0], b[0]), bx2 = Math.max(a[0], b[0]), ay = Math.min(a[1], b[1]), by2 = Math.max(a[1], b[1]);
        let ang = 0; const a0 = UI.gridAngle || 0;
        if (a0 === 'auto') { const s = segAt((ax + bx2) / 2, (ay + by2) / 2, 8); if (s && s.pts.length > 1) { const p0 = s.pts[0], p1 = s.pts[s.pts.length - 1]; ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); } }
        else ang = (+a0 || 0) * Math.PI / 180;
        const cx = (ax + bx2) / 2, cy = (ay + by2) / 2, co = Math.cos(ang), si = Math.sin(ang);
        const rot = p => [cx + (p[0] - cx) * co - (p[1] - cy) * si, cy + (p[0] - cx) * si + (p[1] - cy) * co];
        for (let x = ax; x <= bx2 + 0.01; x += bw) { strokePts([rot([x, ay]), rot([x, by2])]); ctx.stroke(); }
        for (let y = ay; y <= by2 + 0.01; y += bh) { strokePts([rot([ax, y]), rot([bx2, y])]); ctx.stroke(); }
      }
      return true;
    }
    if (P.startsWith('zone:') || P.startsWith('dist:')) {
      const dd = P.startsWith('dist:') && G.districts.find(d => d.id === +P.slice(5));
      const [x, y] = w2s(wx, wy); ctx.strokeStyle = P === 'zone:0' || P === 'dist:0' ? '#d9533b' : dd ? dd.color : DATA.roads.zones[P.slice(5)].color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, UI.brush / FINE * z, 0, 7); ctx.stroke(); return true;
    }
    if (isBuildingTool(P)) {
      const d = B[P], [ox, oy, w, h, rot, snap] = buildingOrigin(P, wx, wy), cp = canPlace(P, ox, oy, false, rot);
      const [x, y] = w2s(ox, oy);
      ctx.fillStyle = cp.ok ? (UI.planMode ? 'rgba(90,160,255,0.3)' : 'rgba(143,191,106,0.35)') : 'rgba(217,83,59,0.4)'; ctx.fillRect(x, y, w * z, h * z);
      ctx.strokeStyle = cp.ok ? '#8fbf6a' : '#d9533b'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w * z, h * z);
      // frente (lado da porta) indicada pela rotação
      const fr = [[0, 1], [-1, 0], [0, -1], [1, 0]][rot];
      if (snap) { // destaca a fachada encostada na via
        const ex = fr[0] > 0 ? ox + w : ox, ey = fr[1] > 0 ? oy + h : oy, [ax, ay] = w2s(ex, ey), [bx2, by2] = w2s(fr[0] ? ex : ox + w, fr[1] ? ey : oy + h);
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2); ctx.stroke();
      } const [cx, cy] = w2s(ox + w / 2 + fr[0] * w / 2, oy + h / 2 + fr[1] * h / 2);
      ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
      const [mx, my] = w2s(ox + w / 2, oy + h / 2);
      if (d.heatRadius) { ctx.strokeStyle = 'rgba(255,122,47,0.7)'; ctx.beginPath(); ctx.arc(mx, my, d.heatRadius * z, 0, 7); ctx.stroke(); }
      if (d.supply) { ctx.strokeStyle = 'rgba(143,191,106,0.7)'; ctx.beginPath(); ctx.arc(mx, my, d.supply * z, 0, 7); ctx.stroke(); }
      if (d.tower) { ctx.strokeStyle = 'rgba(255,210,122,0.5)'; ctx.beginPath(); ctx.arc(mx, my, mToTiles(1200) * z, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
      ctx.fillText((cp.ok ? `${costStr(scaledCost(P, UI.contractor))} · ` : '') + (cp.ok ? (d.deposit !== undefined ? `Jazida: ${(cp.deposit * 100).toFixed(0)}%` : '') : cp.why) + (snap ? `  testada: ${snap.name} · [Ctrl] livre` : (w !== h ? '  [R] girar' : '')), mx + w * z / 2 + 6, my);
      return true;
    }
  } finally { ctx.restore(); }
  return false;
}
