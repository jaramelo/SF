'use strict';
// =====================================================================
// HUD (0.24): modo compacto (F3) e barra de recursos curta. Menos painéis
// ao mesmo tempo; tudo reversível e lembrado entre sessões.
// =====================================================================
Object.assign(UI, { hudCompact: false, resShort: false });
function applyHud() {
  try {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('hud-compact', !!UI.hudCompact);
      const r = document.getElementById('res');
      if (r && r.classList) r.classList.toggle('short', !!UI.resShort);
    }
  } catch (e) { /* HUD nunca derruba o jogo */ }
  try { localStorage.setItem('sdf_hud', JSON.stringify({ c: !!UI.hudCompact, r: !!UI.resShort })); } catch (e) { /* sem armazenamento */ }
}
function toggleHud(key) {
  if (key === 'res') UI.resShort = !UI.resShort; else UI.hudCompact = !UI.hudCompact;
  applyHud();
  const chk = typeof document !== 'undefined' ? document.getElementById('chkHud') : null;
  if (chk) chk.checked = UI.hudCompact;
}
(function hudBoot() {
  try { const s = JSON.parse(localStorage.getItem('sdf_hud') || '{}'); UI.hudCompact = !!s.c; UI.resShort = !!s.r; } catch (e) { /* sem armazenamento */ }
  window.addEventListener('load', () => {
    applyHud();
    const rb = document.getElementById('resbar');
    if (rb) rb.insertAdjacentHTML('beforeend', '<button id="resMore" title="Mostrar/ocultar todos os recursos">⋯</button>');
    const rm = document.getElementById('resMore'); if (rm) rm.onclick = () => toggleHud('res');
    const chk = document.getElementById('chkHud');
    if (chk) { chk.checked = UI.hudCompact; chk.onchange = () => { UI.hudCompact = chk.checked; applyHud(); }; }
  });
  window.addEventListener('keydown', e => { if (e.key === 'F3') { e.preventDefault(); toggleHud(); } });
})();
