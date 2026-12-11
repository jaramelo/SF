'use strict';
// =====================================================================
// BLOCO C — interface (0.66)
//  · desenho 2.5D de prédios girados (base em polígono, paredes extrudadas, telhado)
//  · encaixe e fantasma em ruas diagonais
//  · painel da batalha tática regional e câmera no campo
// Só desenho e entrada: não usa Math.random().
// =====================================================================

// ---------- prédios girados ----------
function rotPt(b, lx, ly) { const c = Math.cos(b.ang), s = Math.sin(b.ang); return [b.cx + lx * c - ly * s, b.cy + lx * s + ly * c]; }
function polyPath(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); }
function drawAngledBuilding(b, night) {
  const g = ctx, z = cam.z, k = z * HK, d = B[b.type];
  const [scx, scy] = w2s(b.cx, b.cy); const R = Math.max(b.W, b.H) * z;
  if (scx < -R - 60 || scy < -R - 120 || scx > cv.width + R + 60 || scy > cv.height + R + 60) return;
  const built = b.built, prog = built ? 1 : b.progress, lod = z < 9 ? 0 : z < 18 ? 1 : 2, winter = seasonIdx() === 3;
  const fake = Object.assign({}, b, { w: b.W, h: b.H, rot: 0, x: 0, y: 0 });
  const P = artOf(fake), W = b.W, H = b.H;
  const lit = night && !G.blackout && built && (G.power.ratio > 0.4 || d.gen) && (d.housing ? (b.residents || 0) > 0.5 : (b.staff || 0) > 0.2 || !d.workers);
  const toS = (lx, ly) => w2s(...rotPt(b, lx - W / 2, ly - H / 2));
  const base = [toS(0, 0), toS(W, 0), toS(W, H), toS(0, H)];
  // fundação / canteiro
  if (!built && prog < 0.2) { g.fillStyle = '#6e6c66'; polyPath(g, base); g.fill(); g.strokeStyle = PAL.safety; g.setLineDash([4, 3]); g.stroke(); g.setLineDash([]); return; }
  const order = P.slice().map(p => { const c = toS((p.x || 0) + (p.w || 0) / 2, (p.y || 0) + (p.d || 0) / 2); return { p, sy: c[1] }; }).sort((a, c) => (a.p.k === 'yard' ? -1 : 0) - (c.p.k === 'yard' ? -1 : 0) || a.sy - c.sy);
  // sombra (sol a noroeste)
  if (lod > 0) { g.fillStyle = 'rgba(0,0,0,0.25)'; const hh = (typeof artHgt === 'function' ? artHgt(fake) : 3) * k * prog; polyPath(g, base.map(([x, y]) => [x + hh * 0.35, y + hh * 0.2])); g.fill(); }
  for (const { p } of order) {
    if (!built && (p.k === 'tree' || p.k === 'veh' || p.k === 'flag' || p.k === 'ant')) continue;
    const hm = built ? 1 : clamp((prog - 0.2) / 0.8, 0.05, 1);
    if (p.k === 'yard') { g.fillStyle = winter ? mixHex(p.col, '#d6dadb', 0.6) : p.col; polyPath(g, [toS(p.x, p.y), toS(p.x + p.w, p.y), toS(p.x + p.w, p.y + p.d), toS(p.x, p.y + p.d)]); g.fill(); continue; }
    if (p.k === 'box' || p.k === 'bunker') { drawPrism(g, b, p, toS, k * hm, lod, { lit, winter, skeleton: !built && prog < 0.6 }); continue; }
    // peças pontuais (chaminés, tanques, árvores, pilhas, antenas): desenha no ponto girado
    const [sx, sy] = toS(p.x || 0, p.y || 0), q = Object.assign({}, p, { x: 0, y: 0 });
    try {
      if (p.k === 'cyl' || p.k === 'chim') drawCyl(fake, q, sx, sy, z, k * hm, lod, winter);
      else if (p.k === 'cool') drawCool(q, sx, sy, z, k * hm, fake);
      else if (p.k === 'dome') drawDome(q, sx, sy, z, k * hm, winter);
      else if (p.k === 'tree') { if (lod > 0) drawTree(q, sx, sy, z, winter, fake); }
      else if (p.k === 'pile') drawPile(q, sx, sy, z, winter);
      else if (lod > 0) drawProp(fake, q, sx, sy, z, k * hm, winter);
    } catch (e) { /* peça decorativa não suportada girada */ }
  }
  if (!built) { // barra de obra
    const [x0, y0] = w2s(b.x, b.y + b.h), w = b.w * z;
    g.fillStyle = '#111'; g.fillRect(x0, y0 + 2, w, 4); g.fillStyle = b.contractor ? '#b07a1f' : PAL.safety; g.fillRect(x0, y0 + 2, w * prog, 4);
    if (b.need) { g.fillStyle = '#111'; g.fillRect(x0, y0 + 7, w, 3); g.fillStyle = '#4f7a8c'; g.fillRect(x0, y0 + 7, w * siteMatFrac(b), 3); }
  }
  if (G.selB === b) { g.strokeStyle = '#ffd27a'; g.lineWidth = 2; polyPath(g, base); g.stroke(); g.lineWidth = 1; }
}
// caixa girada extrudada: paredes visíveis (voltadas para baixo na tela), telhado e janelas
function drawPrism(g, b, p, toS, k, lod, s) {
  const bs = [toS(p.x, p.y), toS(p.x + p.w, p.y), toS(p.x + p.w, p.y + p.d), toS(p.x, p.y + p.d)];
  const hh = ((p.h || 1) + (p.z0 || 0)) * k, z0 = (p.z0 || 0) * k;
  const lift = (pt, h) => [pt[0], pt[1] - h];
  const top = bs.map(q => lift(q, hh)), bot = bs.map(q => lift(q, z0));
  const wall = p.wall || PALA.concrete;
  if (s.skeleton) { g.strokeStyle = '#8a8680'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(...bot[i]); g.lineTo(...top[i]); g.stroke(); } polyPath(g, top); g.stroke(); return; }
  // centro na tela para saber o lado "de fora" de cada aresta
  const cx = (bs[0][0] + bs[2][0]) / 2, cy = (bs[0][1] + bs[2][1]) / 2;
  const faces = [];
  for (let i = 0; i < 4; i++) {
    const a = bot[i], c = bot[(i + 1) % 4], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
    const ex = c[0] - a[0], ey = c[1] - a[1]; let nx = ey, ny = -ex; if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
    if (ny > 0) faces.push({ i, a, c, ny, nx, my });
  }
  faces.sort((f1, f2) => f1.my - f2.my);
  for (const f of faces) {
    const L = Math.hypot(f.nx, f.ny) || 1, light = 0.55 + 0.25 * (f.nx / L > 0 ? 0.4 : 1) * (f.ny / L);
    g.fillStyle = shadeHex(wall, clamp(light, 0.45, 0.85));
    const t1 = top[f.i], t2 = top[(f.i + 1) % 4];
    polyPath(g, [f.a, f.c, t2, t1]); g.fill();
    // janelas em fileiras
    if (lod > 0 && hh > 6) {
      const floors = Math.max(1, Math.round((p.h || 1) / 1.1)), cols = Math.max(1, Math.round(Math.hypot(f.c[0] - f.a[0], f.c[1] - f.a[1]) / Math.max(5, cam.z * 0.45)));
      g.fillStyle = s.lit ? 'rgba(255,214,140,0.85)' : 'rgba(30,38,46,0.75)';
      for (let fl = 0; fl < floors; fl++) for (let cI = 0; cI < cols; cI++) {
        const u = (cI + 0.35) / cols, v = z0 + (hh - z0) * (fl + 0.35) / floors;
        const x = f.a[0] + (f.c[0] - f.a[0]) * u, y = f.a[1] + (f.c[1] - f.a[1]) * u - v;
        g.fillRect(x - 1, y - 1.5, Math.max(1.5, cam.z * 0.12), Math.max(1.5, cam.z * 0.14));
      }
    }
  }
  const roof = p.rcol || (p.roof === 'flat' ? PALA.roofFlat : PALA.tin);
  g.fillStyle = s.winter && b.built ? mixHex(roof, '#dfe4e6', 0.7) : roof; polyPath(g, top); g.fill();
  if (lod > 0) { g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1; polyPath(g, top); g.stroke(); }
}

// ---------- encaixe em ruas diagonais ----------
function angledSnapAt(type, wx, wy) {
  if (!G.streets || (typeof KEYS !== 'undefined' && KEYS['control'])) return null;
  if (typeof streetSnap === 'function' && streetSnap(type, wx, wy)) return null; // via reta: encaixe normal
  const d = B[type]; if (!d || d.deposit !== undefined) return null;
  const seg = segAt(wx, wy, d.h + 1.5); if (!seg || RTYPES()[seg.type].noAccess || !isDiagonal(seg, wx, wy)) return null;
  return angledSnapFor(type, seg, wx, wy);
}
(function hookAngledTools() {
  const cd = window.cityDown;
  window.cityDown = function (e, wx, wy) {
    const P = UI.placing;
    if (e.button === 0 && P && typeof isBuildingTool === 'function' && isBuildingTool(P)) {
      const s = angledSnapAt(P, wx, wy);
      if (s) {
        const cp = canPlaceAngled(P, s.cx, s.cy, s.ang, false);
        if (!cp.ok) log('Não é possível construir: ' + cp.why + '.', 'bad');
        else { const b = placeAngled(P, s.cx, s.cy, s.ang, UI.contractor, false); if (b) { if (typeof sfx === 'function') sfx('place'); if (UI.planMode) log('Plantas não aceitam ângulo: a obra foi iniciada direto.', 'event'); } }
        if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
        return true;
      }
    }
    return cd.apply(this, arguments);
  };
  const dg = window.drawCityGhost;
  window.drawCityGhost = function () {
    const P = UI.placing;
    if (P && mouse.wx !== undefined && typeof isBuildingTool === 'function' && isBuildingTool(P)) {
      const s = angledSnapAt(P, mouse.wx, mouse.wy);
      if (s) {
        const d = B[P], fake = { cx: s.cx, cy: s.cy, ang: s.ang }, toS = (lx, ly) => w2s(...rotPt(fake, lx - d.w / 2, ly - d.h / 2));
        const pts = [toS(0, 0), toS(d.w, 0), toS(d.w, d.h), toS(0, d.h)], ok = canPlaceAngled(P, s.cx, s.cy, s.ang, false);
        ctx.save(); ctx.fillStyle = ok.ok ? 'rgba(143,191,106,0.35)' : 'rgba(217,83,59,0.4)'; polyPath(ctx, pts); ctx.fill();
        ctx.strokeStyle = ok.ok ? '#8fbf6a' : '#d9533b'; ctx.stroke();
        ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(...pts[3]); ctx.lineTo(...pts[2]); ctx.stroke(); // fachada (+y local) voltada para a rua
        const [mx, my] = w2s(s.cx, s.cy); ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText((ok.ok ? '' : ok.why + '  ') + `testada: ${s.name} · ${Math.round(((s.ang * 180 / Math.PI) % 360 + 360) % 360)}° · [Ctrl] livre`, mx + d.w * cam.z / 2 + 6, my);
        ctx.restore(); return true;
      }
    }
    return dg.apply(this, arguments);
  };
  const db = window.drawBuilding;
  window.drawBuilding = function (b, night) { if (b.ang !== undefined) { try { drawAngledBuilding(b, night); } catch (e) { /* nada */ } return; } return db.apply(this, arguments); };
})();

// ---------- batalha tática regional ----------
let lastBattle = null;
function battleBarHTML() {
  const B0 = G.battle; if (!B0) return '';
  const r = battleRaid(), mine = G.units.filter(u => B0.pids.includes(u.id) && u.alive).length, foes = r ? r.units.filter(u => u.alive && !u.gone).length : 0;
  return `<b>⚔ BATALHA POR ${esc(B0.name.toUpperCase())}</b> <span>suas unidades: <b>${mine}</b> · inimigos: <b>${foes}</b></span>
    <button data-bt="go">Ir ao campo</button><button data-bt="city">Voltar à cidade</button><button data-bt="sel">Selecionar a força</button><button data-bt="retreat" class="danger">Recuar a força</button>`;
}
function battleCam(box) { cam.z = Math.max(cam.z, 14); cam.x = box.x0 + 4 - 4 - cv.width / cam.z * 0.15; cam.y = (box.y0 + box.y1) / 2 - cv.height / cam.z / 2; }
(function hookBattleUI() {
  const up = window.updateUI;
  let t = 0;
  window.updateUI = function (dt) {
    up.apply(this, arguments);
    if (!G) return;
    const el = $('battleBar'); if (!el) return;
    if (G.battle && lastBattle !== G.battle.rid) { lastBattle = G.battle.rid; battleCam(G.battle.box); G.sel = G.battle.pids.filter(id => UID.has(id)); G.selB = null; if (UI.modal) closeModal(); }
    if (!G.battle) lastBattle = null;
    t -= dt; if (t > 0) return; t = 0.5;
    el.style.display = G.battle ? 'flex' : 'none';
    if (G.battle) el.innerHTML = battleBarHTML();
  };
  const r0 = window.render;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try { if (G && G.battle) { const B0 = G.battle.box, g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx, [x0, y0] = w2s(B0.x0, B0.y0), [x1, y1] = w2s(B0.x1, B0.y1); g.save(); g.strokeStyle = 'rgba(224,100,77,0.6)'; g.setLineDash([10, 6]); g.lineWidth = 2; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.restore(); } } catch (e) { /* nada */ }
    return out;
  };
  // região: botão "tática" no modo de cerco e acesso à batalha em curso
  const rh = window.regionHTML;
  window.regionHTML = function () {
    let html = rh.apply(this, arguments);
    html = html.replace(/(<button data-emode="(\d+):cerco"[^>]*>Cerco<\/button>)/g, (m, all, id) => { const e = G.region.exped.find(x => x.id === +id); return all + `<button data-emode="${id}:tatica" class="${e && e.mode === 'tatica' ? 'on' : ''}" title="Você comanda a batalha em tempo real quando a força chegar">Batalha tática</button>`; });
    if (G.battle) html = html.replace('<h4>Facções</h4>', `<div class="fac"><b>⚔ Batalha em curso: ${esc(G.battle.name)}</b> <button data-bt="go">Ir ao campo de batalha</button></div><h4>Facções</h4>`);
    return html;
  };
  const br = window.bindRegion;
  window.bindRegion = function () { br.apply(this, arguments); $('modalBody').querySelectorAll('[data-bt="go"]').forEach(x => x.onclick = () => { closeModal(); battleCam(G.battle.box); }); };
})();
window.addEventListener('load', () => {
  const el = $('battleBar'); if (!el) return;
  el.onclick = e => {
    const k = e.target.dataset && e.target.dataset.bt; if (!k || !G.battle) return;
    if (k === 'go') battleCam(G.battle.box);
    if (k === 'city') { if (typeof centerOnPalace === 'function') centerOnPalace(); }
    if (k === 'sel') { G.sel = G.battle.pids.filter(id => UID.has(id)); G.selB = null; }
    if (k === 'retreat') { if (e.target.dataset.armed) retreatBattle(); else { e.target.dataset.armed = 1; e.target.textContent = 'Confirmar retirada?'; } }
  };
});
