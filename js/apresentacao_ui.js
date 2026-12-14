'use strict';
// =====================================================================
// APRESENTAÇÃO (0.21) — interface: modo foto (F2) e som ambiente por zona.
// Só desenho/evento; não consome rng da simulação.
// =====================================================================
// HUD: etiqueta do mundo (título de warlord + locais controlados), clicável para o mapa regional
(function hookWorldTag() {
  window.addEventListener('load', () => {
    const el = $('worldTag'), btn = $('btnWorld');
    if (btn) btn.onclick = () => { if (typeof openModal === 'function') openModal('region'); };
    if (!el) return;
    setInterval(() => {
      try {
        if (typeof G === 'undefined' || !G || !G.region) return;
        el.textContent = (G.region.warlordTitle || 'Warlord') + ' · ' + (typeof playerNodes === 'function' ? playerNodes().length : 0) + ' locais';
      } catch (e) { /* etiqueta nunca quebra */ }
    }, 1200);
  });
})();

(function hookPhotoMode() {
  let on = false, hint = null;
  function toggle() {
    on = !on;
    if (typeof document !== 'undefined' && document.body) document.body.classList.toggle('foto', on);
    if (!hint && typeof document !== 'undefined') {
      hint = document.createElement('div');
      hint.id = 'fotoHint';
      hint.style.cssText = 'position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:40;background:rgba(16,18,20,0.8);color:#cfd6dc;padding:4px 12px;font-size:12px;border:1px solid #4a5056';
      hint.textContent = 'Modo foto — F2 para sair';
      document.body.appendChild(hint);
    }
    if (hint) hint.style.display = on ? 'block' : 'none';
  }
  window.addEventListener('keydown', e => {
    if (e.key === 'F2') { e.preventDefault(); toggle(); }
  });
})();

// som ambiente curto do tipo de zona sob o mouse (mercado, indústria, quartel, porto, lavoura)
(function hookZoneAmbience() {
  let last = 0, lastKind = '';
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const now = performance.now();
      if (now - last < 900 || typeof mouse === 'undefined' || mouse.wx === undefined) return out;
      last = now;
      const b = typeof buildingAt === 'function' ? buildingAt(Math.floor(mouse.wx), Math.floor(mouse.wy)) : null;
      if (!b) { lastKind = ''; return out; }
      const d = B[b.type];
      const kind = d.barracks || d.tower ? 'mil' : B[b.type].shop ? 'com' : d.workers && !B[b.type].housing ? 'ind' : b.type === 'cais' || B[b.type].waterOk ? 'port' : d.farm ? 'agr' : 'hab';
      if (kind !== lastKind && typeof sfx === 'function') sfx('zoneAmb', kind);
      lastKind = kind;
    } catch (e) { /* ambiente nunca derruba o jogo */ }
    return out;
  };
})();
