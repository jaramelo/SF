'use strict';
// =====================================================================
// TRANSPORTE 2 (0.21) — interface: camada de gargalos logísticos.
// =====================================================================
function drawBottleneckLayer(g) {
  if (typeof TRAF === 'undefined' || !TRAF) return;
  const z = cam.z, x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y));
  const x1 = Math.min(MAP_W - 1, Math.ceil(cam.x + cv.width / z)), y1 = Math.min(MAP_H - 1, Math.ceil(cam.y + cv.height / z));
  let worst = null, worstV = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = idx(x, y); if (!G.road[k] || G.road[k] === 5) continue;
    const c = congestion(k), w = (G.roadWear && G.roadWear[k]) || 0;
    const delay = c + w / 200;
    const [sx, sy] = w2s(x, y);
    if (delay < 0.3) g.fillStyle = 'rgba(90,110,120,0.18)';
    else if (delay < 1) g.fillStyle = 'rgba(217,178,59,0.55)';
    else g.fillStyle = 'rgba(217,83,59,0.8)';
    g.fillRect(sx, sy, z + 0.5, z + 0.5);
    if (delay > worstV) { worstV = delay; worst = [x, y]; }
  }
  if (typeof legend === 'function') legend(g, `Gargalos logísticos · pior trecho ${worst ? worst[0] + ',' + worst[1] + ' (' + worstV.toFixed(1) + '× atraso)' : 'nenhum'} · vermelho = caminhão lento`);
}

(function hookBottleneck() {
  const r0 = window.render;
  if (r0) window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (G && G.overlay === 'gargalo') {
        const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
        g.save(); drawBottleneckLayer(g); g.restore();
      }
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
  window.addEventListener('load', () => {
    const ob = $('overlayBtns'); if (!ob) return;
    ob.insertAdjacentHTML('beforeend', `<button id="btnBottleneck" title="Gargalos logísticos: onde os caminhões mais atrasam (congestionamento + via gasta)"><i>🚧</i>Gargalos</button>`);
    $('btnBottleneck').onclick = () => { G.overlay = G.overlay === 'gargalo' ? null : 'gargalo'; };
    setInterval(() => { if (!G) return; $('btnBottleneck').classList.toggle('on', G.overlay === 'gargalo'); }, 300);
  });
})();
