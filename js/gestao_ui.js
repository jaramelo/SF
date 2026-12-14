'use strict';
// =====================================================================
// GESTÃO (0.20) — interface: ferramenta de praça e desenho da área verde.
// =====================================================================
(function hookPlazaList() {
  const sl = window.streetListHTML;
  if (!sl) return;
  window.streetListHTML = function () {
    const on = t => UI.placing === t ? 'on' : '';
    return sl.apply(this, arguments) + `
      <div class="bitem ${on('praca')}" data-tool2="praca"><b>🌳 Praça</b><small>Pinte área verde (0,5 concreto/tile, manutenção diária): valoriza o entorno e a moradia</small></div>
      <div class="bitem ${on('praca0')}" data-tool2="praca0"><b>Remover praça</b><small>Apaga a área verde pintada (sem reembolso)</small></div>`;
  };
})();

(function hookPlazaTools() {
  const cd = window.cityDown, cm = window.cityMove, cu = window.cityUp;
  window.cityDown = function (e, wx, wy) {
    const P = UI.placing;
    if (e.button === 0 && (P === 'praca' || P === 'praca0')) { UI.painting = true; const n = paintPlaza(wx, wy, UI.brush, P === 'praca'); if (n === -1) log('Concreto insuficiente para a praça.', 'bad'); return true; }
    if (e.button === 2 && UI.painting) { UI.painting = false; return true; }
    return cd.apply(this, arguments);
  };
  window.cityMove = function (e, wx, wy) {
    if (UI.painting && mouse.down && (UI.placing === 'praca' || UI.placing === 'praca0')) { paintPlaza(wx, wy, UI.brush, UI.placing === 'praca'); return true; }
    return cm.apply(this, arguments);
  };
  window.cityUp = function (e) {
    if (UI.painting && (UI.placing === 'praca' || UI.placing === 'praca0')) { UI.painting = false; return true; }
    return cu.apply(this, arguments);
  };
})();

(function hookPlazaRender() {
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (!G.plaza) return out;
      const z = cam.z, x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y));
      const x1 = Math.min(MAP_W - 1, Math.ceil(cam.x + cv.width / z)), y1 = Math.min(MAP_H - 1, Math.ceil(cam.y + cv.height / z));
      ctx.save();
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const k = idx(x, y); if (!G.plaza[k] || G.bgrid[k]) continue;
        const [sx, sy] = w2s(x, y);
        ctx.fillStyle = 'rgba(88,128,60,0.55)'; ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
        if (z >= 8) { ctx.fillStyle = 'rgba(40,70,30,0.7)'; ctx.beginPath(); ctx.arc(sx + z * 0.5, sy + z * 0.5, Math.max(1, z * 0.16), 0, 7); ctx.fill(); }
      }
      ctx.restore();
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();
