'use strict';
// =====================================================================
// FERRAMENTAS DE CIDADE 2 (0.10) — interface: promover via e traço livre.
// Não usa Math.random(): só desenho sobre o estado da simulação.
// =====================================================================
Object.assign(UI, { upType: 'avenida', freePts: null });

(function hookF2Lists() {
  const sl = window.streetListHTML;
  if (!sl) return;
  window.streetListHTML = function () {
    const on = t => UI.placing === t ? 'on' : '';
    const RT = RTYPES();
    return sl.apply(this, arguments) + `
      <div class="bitem ${on('upgradeVia')}" data-tool2="upgradeVia"><b>⬆ Promover via</b><small>Clique numa via para convertê-la ao tipo abaixo (paga só a diferença de custo) · tipo
        <select id="selUpType">${Object.keys(RT).filter(t => t !== 'pedestre').map(t => `<option value="${t}" ${UI.upType === t ? 'selected' : ''}>${RT[t].name}</option>`).join('')}</select></small></div>
      <div class="bitem ${on('freehand')}" data-tool2="freehand"><b>✎ Traço livre</b><small>Segure e arraste desenhando a rua à mão, no tipo selecionado acima na lista de vias · botão direito cancela</small></div>`;
  };
  const bc = window.bindCityList;
  if (bc) window.bindCityList = function (list) {
    const r = bc.apply(this, arguments);
    const q = list.querySelector('#selUpType');
    if (q) q.onchange = e => { UI.upType = e.target.value; };
    return r;
  };
})();

(function hookF2Tools() {
  const cd = window.cityDown, cm = window.cityMove, cu = window.cityUp;
  window.cityDown = function (e, wx, wy) {
    const P = UI.placing;
    if (UI.freePts && P !== 'freehand') UI.freePts = null; // trocar de ferramenta no meio do traço não constrói rua fantasma
    if (e.button === 2 && P === 'freehand') { UI.freePts = null; return true; } // botão direito cancela o traço livre
    if (e.button === 0 && P === 'upgradeVia') {
      const s = segAt(wx, wy, 0.6);
      if (!s) { log('Promover via: clique sobre uma via existente.', 'bad'); return true; }
      const r = upgradeStreet(s.id, UI.upType || 'avenida');
      if (r.mp) { /* comando sincronizado */ }
      else log(r.ok ? `Via promovida a ${RTYPES()[UI.upType].name}${Object.keys(r.cost || {}).length ? ' (' + costStr(r.cost) + ')' : ' (sem custo)'}.` : 'Promover via: ' + r.why + '.', r.ok ? 'good' : 'bad');
      if (r.ok && typeof sfx === 'function') sfx('road');
      if (!e.shiftKey) { UI.placing = null; renderBuildList(); }
      return true;
    }
    if (e.button === 0 && P === 'freehand') {
      UI.freePts = [[Math.round(wx * 2) / 2, Math.round(wy * 2) / 2]];
      return true;
    }
    if (e.button === 2 && P === 'freehand') { UI.freePts = null; return true; }
    return cd.apply(this, arguments);
  };
  window.cityMove = function (e, wx, wy) {
    if (UI.placing === 'freehand' && UI.freePts && mouse.down) {
      const q = [Math.round(wx * 2) / 2, Math.round(wy * 2) / 2], l = UI.freePts[UI.freePts.length - 1];
      if (Math.hypot(q[0] - l[0], q[1] - l[1]) >= 0.5) UI.freePts.push(q);
      return true;
    }
    return cm.apply(this, arguments);
  };
  window.cityUp = function (e) {
    if (e && e.button === 2) { UI.freePts = null; return cu.apply(this, arguments); } // soltar o direito nunca constrói
    if (UI.placing === 'freehand' && UI.freePts) {
      const pts = UI.freePts; UI.freePts = null;
      const type = UI.freeType || 'rua';
      if (UI.planMode) {
        const P = simplifyFreehand(pts); let n = 0;
        for (let i = 1; i < P.length; i++) { const r = planStreet(P[i - 1], P[i], null, type, false); if (r && r.ok) n++; }
        log(`Traço livre em planta: ${n} trechos.`, n ? 'good' : 'bad');
      } else {
        const r = buildFreehand(pts, type, {});
        log(r.mp ? 'Traço livre enviado (multijogador).' : r.ok ? `Rua de traço livre construída: ${Math.round(r.len * TILE_M)} m (${r.segs} trechos).` : 'Traço livre: ' + r.why + '.', r.ok ? 'good' : 'bad');
        if (r.ok && typeof sfx === 'function') sfx('road');
      }
      renderBuildList();
      return true;
    }
    return cu.apply(this, arguments);
  };
})();

// o tipo do traço livre segue o último tipo de via clicado na lista
(function hookF2Type() {
  const bc = window.bindCityList;
  if (!bc) return;
  window.bindCityList = function (list) {
    const r = bc.apply(this, arguments);
    list.querySelectorAll('[data-st]').forEach(el => el.addEventListener('click', () => { UI.freeType = el.dataset.st; UI.upType = el.dataset.st; }));
    return r;
  };
})();

// ---------- desenho das prévias ----------
(function hookF2Ghost() {
  const r0 = window.render;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const P = UI.placing;
      if (P === 'upgradeVia' && mouse.wx !== undefined) {
        const s = segAt(mouse.wx, mouse.wy, 0.6);
        if (s) {
          ctx.save(); ctx.lineCap = 'round';
          ctx.beginPath(); s.pts.forEach((p, i) => { const [x, y] = w2s(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
          const chk = streetUpgradeCost(s, UI.upType || 'avenida');
          ctx.strokeStyle = chk.ok ? 'rgba(255,210,122,0.75)' : 'rgba(217,83,59,0.6)';
          ctx.lineWidth = RTYPES()[UI.upType || 'avenida'].width * cam.z; ctx.stroke();
          const [mx, my] = w2s(mouse.wx, mouse.wy);
          ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
          ctx.fillText(chk.ok ? `${RTYPES()[s.type].name} → ${RTYPES()[UI.upType].name} · ${costStr(chk.cost) || 'sem custo'}` : chk.why, mx + 10, my - 8);
          ctx.restore();
        }
      } else if (P === 'freehand' && UI.freePts && UI.freePts.length > 1) {
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); UI.freePts.forEach((p, i) => { const [x, y] = w2s(p[0], p[1]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        const chk = freehandCost(UI.freePts, UI.freeType || 'rua', false);
        ctx.strokeStyle = chk.ok ? 'rgba(143,191,106,0.6)' : 'rgba(217,83,59,0.6)';
        ctx.lineWidth = RTYPES()[UI.freeType || 'rua'].width * cam.z; ctx.stroke();
        const last = UI.freePts[UI.freePts.length - 1], [mx, my] = w2s(last[0], last[1]);
        ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'left';
        ctx.fillText(chk.ok ? `${Math.round(chk.len * TILE_M)} m · ${costStr(chk.cost)}` : chk.why, mx + 10, my - 8);
        ctx.restore();
      }
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();
