'use strict';
// =====================================================================
// MARCADORES DE GUERRA (0.14, estilo Tropico): selo grande sobre cada
// esquadrão inimigo avistado (homens ou HP) e mira no alvo de ataque
// das tropas selecionadas. Só desenho: não consome rng da simulação.
// =====================================================================
if (typeof UI !== 'undefined') Object.assign(UI, { showMarkers: true });

function drawWarMarkers(g) {
  if (typeof UI !== 'undefined' && UI.showMarkers === false) return;
  if (typeof G === 'undefined' || !G || !G.units) return;
  const W = cv.width, H = cv.height, tNow = performance.now() / 1000;
  g.save();
  // alvo de ataque das unidades selecionadas: mira pulsante grande
  const targets = new Set();
  for (const id of (G.sel || [])) {
    const u = (typeof UID !== 'undefined' && UID.get) ? UID.get(id) : G.units.find(q => q.id === id);
    if (u && u.order && u.order.type === 'attack') targets.add(u.order.id);
    if (u && u.tgtB) targets.add('b' + u.tgtB);
  }
  for (const tid of targets) {
    let tx, ty;
    if (typeof tid === 'string') { const b = (typeof bById === 'function') ? bById(+tid.slice(1)) : null; if (!b) continue; tx = b.x + b.w / 2; ty = b.y + b.h / 2; }
    else { const u = (typeof UID !== 'undefined' && UID.get) ? UID.get(tid) : G.units.find(q => q.id === tid); if (!u || !u.alive) continue; tx = u.x; ty = u.y; }
    const [sx, sy] = w2s(tx, ty);
    if (sx < -30 || sy < -30 || sx > W + 30 || sy > H + 30) continue;
    const R = 16 + Math.sin(tNow * 5) * 3;
    g.strokeStyle = 'rgba(255,70,50,0.95)'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(sx, sy - 14, R, 0, 7); g.stroke();
    g.beginPath();
    g.moveTo(sx - R - 5, sy - 14); g.lineTo(sx - R + 5, sy - 14); g.moveTo(sx + R - 5, sy - 14); g.lineTo(sx + R + 5, sy - 14);
    g.moveTo(sx, sy - 14 - R - 5); g.lineTo(sx, sy - 14 - R + 5); g.moveTo(sx, sy - 14 + R - 5); g.lineTo(sx, sy - 14 + R + 5);
    g.stroke();
    g.fillStyle = '#ffd27a'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center';
    g.fillText('ALVO', sx, sy - 14 - R - 8);
  }
  // selos sobre esquadrões inimigos avistados (fog-safe: só seen0)
  for (const u of G.units) {
    if (!u.alive || u.side !== 1 || u.kind === 'drone' || !u.seen0) continue;
    const [sx, sy] = w2s(u.x, u.y);
    if (sx < -40 || sy < -40 || sx > W + 40 || sy > H + 40) continue;
    let label, col;
    if (u.kind === 'inf') { label = '☠ ' + u.men; col = u.morale < 30 ? '#ffb070' : '#ff8a7a'; }
    else { const pc = Math.max(0, Math.round(u.hp / u.maxHp * 100)); label = '♥ ' + pc + '%'; col = pc < 35 ? '#ff6a5a' : '#ffd27a'; }
    g.font = 'bold 11px sans-serif'; g.textAlign = 'center';
    const wdt = g.measureText(label).width + 10;
    g.fillStyle = 'rgba(18,8,8,0.78)';
    if (g.roundRect) { g.beginPath(); g.roundRect(sx - wdt / 2, sy - 26, wdt, 15, 4); g.fill(); } else g.fillRect(sx - wdt / 2, sy - 26, wdt, 15);
    g.strokeStyle = col; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = col; g.fillText(label, sx, sy - 15);
  }
  g.restore();
}

(function hookMarkers() {
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
      g.save();
      drawWarMarkers(g);
      g.restore();
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();

window.addEventListener('load', () => {
  const chk = $('chkMarkers');
  if (chk) chk.onchange = () => { UI.showMarkers = chk.checked; };
});
