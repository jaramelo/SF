'use strict';
// =====================================================================
// METRÓPOLE — interface (0.5)
//  · ferramentas: rotatória, rua paralela, microrrayon, redes ao longo das ruas
//  · camadas: poluição e trânsito; enchentes no mapa
//  · carros particulares visíveis (só desenho: o trânsito é simulado em metropole.js)
// Não usa Math.random(): carros e partículas usam Math.random.
// =====================================================================

// ---------- listas da barra de obras ----------
(function hookLists() {
  const sl = window.streetListHTML;
  window.streetListHTML = function () {
    const on = t => UI.placing === t ? 'on' : '';
    return sl.apply(this, arguments) + `
      <div class="bitem ${on('rotatoria')}" data-tool2="rotatoria"><b>⭕ Rotatória</b><small>Clique num cruzamento: anel de mão única que substitui a esquina · tipo da via: ${RTYPES()[UI.rbType || 'rua'].name}</small></div>
      <div class="bitem ${on('paralela')}" data-tool2="paralela"><b>═ Rua paralela</b><small>Clique numa via e depois do lado desejado: cópia à distância escolhida (passo de 8 m)</small></div>
      <div class="bitem ${on('microrrayon')}" data-tool2="microrrayon"><b>🏢 Microrrayon</b><small>Arraste uma superquadra (≥ 220 × 190 m): rua no perímetro, blocos Khrushchyovka virados para a rua, caminhos de pedestres, escola, mercado e caldeira — tudo em planta para conferir o custo</small></div>`;
  };
  const rb = window.renderBuildList;
  window.renderBuildList = function () {
    rb.apply(this, arguments);
    if (UI.cat !== 'redes') return;
    const list = $('buildList'), an = G.autoNets || {}, sel = NETS.filter(n => an[n]);
    const est = sel.length ? netsAlongCost(sel) : null;
    list.insertAdjacentHTML('beforeend', `<div class="fac" style="grid-column:1/-1"><b>Redes ao longo das ruas</b>
      <div class="small dim">Marque as redes que devem ser lançadas automaticamente sempre que você traçar uma via (o custo por tile é cobrado normalmente).</div>
      <div class="toolrow">${NETS.map(n => `<label class="chk"><input type="checkbox" data-autonet="${n}" ${an[n] ? 'checked' : ''}> <span style="color:${NETWORKS[n].color}">${NETWORKS[n].name}</span></label>`).join('')}</div>
      ${sel.length ? `<button id="btnNetsRetro">Lançar nas ruas existentes (${est.tiles} tiles · ${costStr(est.cost) || 'grátis'})</button>` : ''}</div>`);
    list.querySelectorAll('[data-autonet]').forEach(c => c.onchange = () => { G.autoNets = G.autoNets || {}; G.autoNets[c.dataset.autonet] = c.checked; renderBuildList(); });
    const b = $('btnNetsRetro'); if (b) b.onclick = () => { const r = netsOnAllStreets(NETS.filter(n => G.autoNets[n]), false); log('Redes lançadas nas ruas: ' + Object.keys(r).map(n => `${NETWORKS[n].name} ${r[n]} tiles`).join(', ') + '.', 'good'); renderBuildList(); };
  };
})();

// ---------- ferramentas no mapa ----------
(function hookTools() {
  const cd = window.cityDown, cm = window.cityMove, cu = window.cityUp;
  window.cityDown = function (e, wx, wy) {
    const P = UI.placing;
    if (e.button === 0 && P === 'rotatoria') {
      const r = buildRoundabout(wx, wy, UI.rbType || 'rua', { plan: false });
      log(r.ok ? `Rotatória construída (raio ${Math.round(r.R * TILE_M)} m).` : 'Rotatória: ' + r.why + '.', r.ok ? 'good' : 'bad');
      if (r.ok && typeof sfx === 'function') sfx('road');
      if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
      return true;
    }
    if (e.button === 0 && P === 'paralela') {
      if (!UI.parSeg) { const s = segAt(wx, wy, 0.6); if (s) { UI.parSeg = s.id; log('Agora clique do lado onde a paralela deve passar (a distância segue o mouse).', 'event'); } else log('Clique sobre uma via existente.', 'bad'); return true; }
      const s = G.streets.segs.find(q => q.id === UI.parSeg); UI.parSeg = null;
      if (!s) return true;
      const g = parallelGeom(s, wx, wy), r = buildParallel(s, g.side, g.gap, {});
      log(r.ok ? `Rua paralela traçada a ${Math.round(g.gap * TILE_M)} m.` : 'Paralela: ' + r.why + '.', r.ok ? 'good' : 'bad');
      if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
      return true;
    }
    if (e.button === 0 && P === 'microrrayon') { const q = [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2]; UI.area0 = q; UI.area1 = q.slice(); return true; }
    if (e.button === 2 && UI.parSeg) { UI.parSeg = null; return true; }
    return cd.apply(this, arguments);
  };
  window.cityUp = function (e) {
    if (UI.placing === 'microrrayon' && UI.area0) {
      const [x0, y0] = UI.area0, [x1, y1] = UI.area1 || UI.area0; UI.area0 = UI.area1 = null;
      if (Math.abs(x1 - x0) < 1 && Math.abs(y1 - y0) < 1) return true;
      const r = planMicrorrayon(x0, y0, x1, y1);
      if (!r.ok) log('Microrrayon: ' + r.why + '.', 'bad');
      else { log(`Microrrayon em planta: ${r.blocks} blocos (~${r.homes} moradores), ${r.streets} vias${r.extras.length ? ', ' + r.extras.join(', ') : ''}. Confira o custo e clique em "Construir plantas".`, 'good'); UI.placing = null; setBuildOpen(true, 'log'); }
      return true;
    }
    return cu.apply(this, arguments);
  };
})();
function parallelGeom(s, wx, wy) {
  const r = nearestOnPolyline(s.pts, wx, wy), a = s.pts[r[3] - 1], b = s.pts[r[3]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, side = (wx - r[1]) * nx + (wy - r[2]) * ny >= 0 ? 1 : -1;
  return { side: -side, gap: clamp(Math.round(r[0] * 2) / 2, 2, 30), nx, ny, px: r[1], py: r[2] };
}

// ---------- carros particulares (visual) ----------
const CARS = [];
const CAR_COL = ['#c9c2b0', '#7a2e2a', '#3d5a6c', '#d8d0a8', '#4b5d3a', '#8a8a8a', '#2e3b55', '#a47a3a'];
function updateCars(dt) {
  if (CARS._g !== G) { CARS.length = 0; CARS._g = G; } // partida nova: carros da cidade anterior não vazam
  const paths = G._tPaths || [];
  const target = paths.length ? Math.min(G._lightMode ? 180 : 700, Math.round((G.trafficStat ? G.trafficStat.trips : 0) * 0.3)) : 0;
  while (CARS.length < target && paths.length) {
    let tw = 0; for (const p of paths) tw += p.w; let r = Math.random() * tw, p = paths[0]; for (const q of paths) { r -= q.w; if (r <= 0) { p = q; break; } }
    CARS.push({ path: p.path, i: Math.floor(Math.random() * (p.path.length - 1)), f: Math.random(), col: CAR_COL[Math.floor(Math.random() * CAR_COL.length)] });
  }
  if (CARS.length > target) CARS.splice(0, CARS.length - target);
  const base = kmhToTps(45);
  for (let n = CARS.length - 1; n >= 0; n--) {
    const c = CARS[n], k = c.path[c.i], cg = congestion(k);
    c.f += base * dt / (cg > 1 ? cg * cg : 1);
    while (c.f >= 1) { c.f -= 1; c.i++; if (c.i >= c.path.length - 1) { CARS.splice(n, 1); break; } }
  }
}
function drawCars(g) {
  const z = cam.z; if (z < 6 || !CARS.length) return;
  const W = cv.width, H = cv.height, night = isNight(), L = 0.34 * z, Wd = 0.17 * z;
  for (const c of CARS) {
    const a = c.path[c.i], b = c.path[c.i + 1]; if (b === undefined) continue;
    const ax = a % MAP_W + 0.5, ay = ((a / MAP_W) | 0) + 0.5, bx = b % MAP_W + 0.5, by = ((b / MAP_W) | 0) + 0.5;
    const dx = bx - ax, dy = by - ay, x = ax + dx * c.f - dy * 0.2, y = ay + dy * c.f + dx * 0.2; // mão direita
    const [sx, sy] = w2s(x, y); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
    g.save(); g.translate(sx, sy); g.rotate(Math.atan2(dy, dx));
    g.fillStyle = c.col; g.fillRect(-L / 2, -Wd / 2, L, Wd); g.fillStyle = 'rgba(20,24,28,0.7)'; g.fillRect(-L * 0.1, -Wd / 2 + 1, L * 0.3, Wd - 2);
    if (night) { g.fillStyle = 'rgba(255,240,190,0.9)'; g.fillRect(L / 2 - 1.5, -Wd / 2, 1.5, 1.5); g.fillRect(L / 2 - 1.5, Wd / 2 - 1.5, 1.5, 1.5); g.fillStyle = 'rgba(255,60,40,0.9)'; g.fillRect(-L / 2, -Wd / 2, 1.2, 1.2); g.fillRect(-L / 2, Wd / 2 - 1.2, 1.2, 1.2); }
    g.restore();
  }
}

// ---------- camadas e enchentes ----------
function drawPollution(g) {
  if (!G.poll) return;
  const z = cam.z, W = cv.width, H = cv.height, x0 = Math.max(0, Math.floor(cam.x / PC)), y0 = Math.max(0, Math.floor(cam.y / PC)), x1 = Math.min(PW - 1, Math.ceil((cam.x + W / z) / PC)), y1 = Math.min(PH - 1, Math.ceil((cam.y + H / z) / PC));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = G.poll[y * PW + x]; if (v < 6) continue;
    const t = Math.min(1, v / 160), [sx, sy] = w2s(x * PC, y * PC);
    g.fillStyle = `rgba(${Math.round(120 + 100 * t)},${Math.round(110 - 60 * t)},${Math.round(60 - 30 * t)},${0.12 + 0.45 * t})`; g.fillRect(sx, sy, PC * z + 1, PC * z + 1);
  }
  legend(g, `Poluição · exposição média dos moradores: ${Math.round((G.pollExpo || 0) * 100)}%`);
}
function drawTrafficLayer(g) {
  if (!TRAF) return;
  const z = cam.z, x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W - 1, Math.ceil(cam.x + cv.width / z)), y1 = Math.min(MAP_H - 1, Math.ceil(cam.y + cv.height / z));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (!G.road[k] || G.road[k] === 5) continue;
    const c = congestion(k); const [sx, sy] = w2s(x, y);
    g.fillStyle = c <= 0.01 ? 'rgba(90,110,120,0.25)' : c < 0.6 ? 'rgba(143,191,106,0.6)' : c < 1 ? 'rgba(217,178,59,0.7)' : 'rgba(217,83,59,0.8)';
    g.fillRect(sx, sy, z + 0.5, z + 0.5);
  }
  const st = G.trafficStat || {};
  legend(g, `Trânsito · ${st.trips || 0} carros/h · ${Math.round((st.carRate || 0) * 100)}% dos operários de carro · ${st.jammed || 0} tiles congestionados`);
}
function legend(g, txt) { g.font = '13px sans-serif'; g.textAlign = 'center'; const w = g.measureText(txt).width + 20, x = cv.width / 2, y = 128; g.fillStyle = 'rgba(14,16,19,0.85)'; g.fillRect(x - w / 2, y - 15, w, 22); g.fillStyle = '#ffd27a'; g.fillText(txt, x, y); g.textAlign = 'left'; }
function drawFloods(g) {
  if (!G.floods || !G.floods.length) return;
  const z = cam.z, t = performance.now() / 600;
  for (const f of G.floods) { const x = f.k % MAP_W, y = (f.k / MAP_W) | 0, [sx, sy] = w2s(x, y); if (sx < -z || sy < -z || sx > cv.width || sy > cv.height) continue; g.fillStyle = `rgba(70,110,150,${0.45 + 0.1 * Math.sin(t + x * 0.7 + y)})`; g.fillRect(sx, sy, z + 0.5, z + 0.5); }
}
function drawToolGhost(g) {
  const P = UI.placing; if (!P || mouse.wx === undefined) return;
  const z = cam.z;
  if (P === 'microrrayon') {
    const a = UI.area0 || [mouse.wx, mouse.wy], b = UI.area1 || a, [x0, y0] = w2s(Math.min(a[0], b[0]), Math.min(a[1], b[1])), [x1, y1] = w2s(Math.max(a[0], b[0]), Math.max(a[1], b[1]));
    const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), ok = w >= 14 && h >= 12 && w <= 60 && h <= 60;
    g.strokeStyle = UI.area0 ? (ok ? '#8fbf6a' : '#d9533b') : '#ffd27a'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
    if (UI.area0) { g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.textAlign = 'left'; g.fillText(`${Math.round(w * TILE_M)} × ${Math.round(h * TILE_M)} m${ok ? '' : ' (mín. 220 × 190 m, máx. ~1 km)'}`, x1 + 8, y0 + 12); }
  } else if (P === 'rotatoria') {
    const n = snapNode(mouse.wx, mouse.wy, 2.5), cx = n ? n.x : mouse.wx, cy = n ? n.y : mouse.wy, R = RTYPES()[UI.rbType || 'rua'].width * 1.6 + 1.2, [sx, sy] = w2s(cx, cy);
    g.strokeStyle = n ? '#8fbf6a' : '#ffd27a'; g.lineWidth = RTYPES()[UI.rbType || 'rua'].width * z; g.globalAlpha = 0.5; g.beginPath(); g.arc(sx, sy, R * z, 0, 7); g.stroke(); g.globalAlpha = 1;
  } else if (P === 'paralela' && UI.parSeg) {
    const s = G.streets.segs.find(q => q.id === UI.parSeg); if (!s) return;
    const gm = parallelGeom(s, mouse.wx, mouse.wy);
    g.strokeStyle = 'rgba(143,191,106,0.6)'; g.lineWidth = RTYPES()[s.type].width * z; g.beginPath();
    s.pts.forEach((p, i) => { const a = s.pts[Math.max(0, i - 1)], b = s.pts[Math.min(s.pts.length - 1, i + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const [sx, sy] = w2s(p[0] - (b[1] - a[1]) / L * gm.side * gm.gap, p[1] + (b[0] - a[0]) / L * gm.side * gm.gap); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke(); const [mx, my] = w2s(mouse.wx, mouse.wy); g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${Math.round(gm.gap * TILE_M)} m`, mx + 10, my - 8);
  }
}

// ---------- integração ----------
(function hookCityUI() {
  const r0 = window.render;
  let last = performance.now();
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
      g.save();
      if (G && !G.paused) updateCars(dt * ((typeof tacticalActive === 'function' && tacticalActive()) ? 1 : (G.speed || 1)));
      drawFloods(g);
      if (G.overlay === 'poll') drawPollution(g);
      if (G.overlay === 'traffic') drawTrafficLayer(g);
      drawCars(g);
      drawToolGhost(g);
      g.restore();
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
  // alertas globais de poluição, trânsito e enchente no painel
  if (typeof globalAlerts === 'function') {
    const ga = window.globalAlerts;
    window.globalAlerts = function () {
      const out = ga.apply(this, arguments);
      if ((G.pollExpo || 0) > 0.2) out.push({ id: 'g_smog', icon: '🏭', title: `Smog: ${Math.round(G.pollExpo * 100)}% de exposição`, sev: G.pollExpo > 0.35 ? 2 : 1, tip: 'A fumaça das indústrias e dos carros chega às moradias: cai a satisfação e a saúde, e há mortes por doença respiratória. Afaste os bairros das chaminés (o vento leva a fumaça), instale filtros ou construa parques entre a indústria e as moradias — parques e florestas absorvem a fumaça.', overlay: 'poll' });
      const st = G.trafficStat; if (st && st.jammed > 15) out.push({ id: 'g_traffic', icon: '🚗', title: `${st.jammed} tiles congestionados`, sev: 1, tip: 'Engarrafamentos atrasam operários e caminhões. Alargue as vias (avenida), crie rotas alternativas, rotatórias, ou linhas de ônibus/trem.', overlay: 'traffic' });
      if (G.floods && G.floods.length) out.push({ id: 'g_flood', icon: '🌊', title: 'Enchente em curso', sev: 2, tip: 'O rio transbordou. Construa Diques de Contenção (Infraestrutura) ao longo da margem perto dos bairros.', cat: 'infra' });
      return out;
    };
  }
  if (typeof advisors === 'function') {
    const ad = window.advisors;
    window.advisors = function () {
      const A = ad.apply(this, arguments), eco = A[0].list, soc = A[1].list;
      const st = G.trafficStat; if (st && st.jammed > 15) eco.push([1, `Trânsito: ${st.jammed} tiles congestionados atrasam operários e caminhões. Alargue as vias principais ou crie transporte coletivo.`]);
      if ((G.pollExpo || 0) > 0.15) soc.push([G.pollExpo > 0.3 ? 2 : 1, `A população respira ${Math.round(G.pollExpo * 100)}% de poluição. Veja a camada Poluição.`]);
      for (const a of A) { a.list = a.list.filter(x => x[0] > 0 || a.list.length === 1).sort((x, y) => y[0] - x[0]).slice(0, 5); if (!a.list.length) a.list = [[0, 'Tudo em ordem.']]; }
      return A;
    };
  }
})();
window.addEventListener('load', () => {
  const ob = $('overlayBtns'); if (!ob) return;
  ob.insertAdjacentHTML('beforeend', `<button id="btnPoll" title="Poluição do ar (indústria e carros); o vento leva a fumaça"><i>🏭</i>Poluição</button><button id="btnTraffic" title="Carros particulares e engarrafamentos"><i>🚗</i>Trânsito</button>`);
  $('btnPoll').onclick = () => { G.overlay = G.overlay === 'poll' ? null : 'poll'; };
  $('btnTraffic').onclick = () => { G.overlay = G.overlay === 'traffic' ? null : 'traffic'; };
  setInterval(() => { if (!G) return; $('btnPoll').classList.toggle('on', G.overlay === 'poll'); $('btnTraffic').classList.toggle('on', G.overlay === 'traffic'); }, 300);
});
