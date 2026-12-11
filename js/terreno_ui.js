'use strict';
// =====================================================================
// TERRENO & VALOR (0.11) — interface: camada de valor da terra e
// ferramenta de terraplenagem. Só desenho/fluxo; regra em terreno.js.
// =====================================================================
(function hookLandLists() {
  const sl = window.streetListHTML;
  if (!sl) return;
  window.streetListHTML = function () {
    const on = t => UI.placing === t ? 'on' : '';
    return sl.apply(this, arguments) + `
      <div class="bitem ${on('flatten')}" data-tool2="flatten"><b>⛰ Terraplenagem</b><small>Arraste uma área para aplaná-la (paga concreto pela movimentação de terra): libera encosta para construir</small></div>`;
  };
})();

(function hookLandTools() {
  const cd = window.cityDown, cu = window.cityUp;
  window.cityDown = function (e, wx, wy) {
    if (e.button === 0 && UI.placing === 'flatten') { const q = [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2]; UI.area0 = q; UI.area1 = q.slice(); return true; }
    if (e.button === 2 && UI.placing === 'flatten') { UI.area0 = null; return true; }
    return cd.apply(this, arguments);
  };
  window.cityUp = function (e) {
    if (UI.placing === 'flatten' && UI.area0) {
      const [x0, y0] = UI.area0, [x1, y1] = UI.area1 || UI.area0; UI.area0 = UI.area1 = null;
      if (Math.abs(x1 - x0) < 1 && Math.abs(y1 - y0) < 1) return true;
      const r = flattenArea(x0, y0, x1, y1, {});
      log(r.mp ? 'Terraplenagem enviada (multijogador).' : r.ok ? `Área terraplenada: ${r.tiles} tiles (${costStr(r.cost)}).` : 'Terraplenagem: ' + r.why + '.', r.ok ? 'good' : 'bad');
      if (r.ok && typeof sfx === 'function') sfx('road');
      renderBuildList();
      return true;
    }
    return cu.apply(this, arguments);
  };
})();

function drawLandVal(g) {
  if (!G.landVal || typeof PW === 'undefined') return;
  const z = cam.z, W = cv.width, H = cv.height;
  const x0 = Math.max(0, Math.floor(cam.x / PC)), y0 = Math.max(0, Math.floor(cam.y / PC));
  const x1 = Math.min(PW - 1, Math.ceil((cam.x + W / z) / PC)), y1 = Math.min(PH - 1, Math.ceil((cam.y + H / z) / PC));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const v = G.landVal[y * PW + x] / 100;
    const [sx, sy] = w2s(x * PC, y * PC);
    g.fillStyle = `rgba(${Math.round(215 - 160 * v)},${Math.round(80 + 120 * v)},${Math.round(60)},0.4)`;
    g.fillRect(sx - 1, sy - 1, PC * z + 1.5, PC * z + 1.5);
  }
  if (typeof legend === 'function') legend(g, 'Valor da terra · sobe perto do centro, de parques e da água; cai com poluição e indústria');
}

(function hookLandRender() {
  const r0 = window.render;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
      g.save();
      if (G && G.overlay === 'valor') drawLandVal(g);
      if (UI.placing === 'flatten' && UI.area0) {
        const [x0, y0] = w2s(Math.min(UI.area0[0], (UI.area1 || UI.area0)[0]), Math.min(UI.area0[1], (UI.area1 || UI.area0)[1]));
        const [x1, y1] = w2s(Math.max(UI.area0[0], (UI.area1 || UI.area0)[0]), Math.max(UI.area0[1], (UI.area1 || UI.area0)[1]));
        g.strokeStyle = '#ffd27a'; g.lineWidth = 1.5; g.setLineDash([6, 4]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
        const fc = flattenCost(Math.min(UI.area0[0], (UI.area1 || UI.area0)[0]), Math.min(UI.area0[1], (UI.area1 || UI.area0)[1]), Math.max(UI.area0[0], (UI.area1 || UI.area0)[0]), Math.max(UI.area0[1], (UI.area1 || UI.area0)[1]));
        g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.textAlign = 'left';
        g.fillText(fc.ok ? `terraplenar ${fc.tiles} tiles · ${costStr(fc.cost)}` : fc.why, x1 + 8, y0 + 12);
      }
      g.restore();
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();

window.addEventListener('load', () => {
  const ob = $('overlayBtns'); if (!ob) return;
  ob.insertAdjacentHTML('beforeend', `<button id="btnLandVal" title="Valor da terra: centro, parques e água valorizam; poluição e indústria desvalorizam"><i>🏔</i>Valor da terra</button>`);
  $('btnLandVal').onclick = () => { G.overlay = G.overlay === 'valor' ? null : 'valor'; };
  setInterval(() => { if (!G) return; $('btnLandVal').classList.toggle('on', G.overlay === 'valor'); }, 300);
});
