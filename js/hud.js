'use strict';
// =====================================================================
// HUD (0.24): modo compacto (F3) e barra de recursos curta. Menos painéis
// ao mesmo tempo; tudo reversível e lembrado entre sessões.
// =====================================================================
// Densidade em 3 níveis (pesquisa de HUD: divulgação progressiva e faixas de prioridade):
// 0 completa · 1 compacta (esconde referência: log, minimapa, camadas) · 2 mínima (só o essencial)
Object.assign(UI, { hudLevel: 0, hudCompact: false, resShort: false });
function applyHud() {
  UI.hudCompact = UI.hudLevel >= 1;
  try {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('hud-compact', UI.hudLevel >= 1);
      document.body.classList.toggle('hud-min', UI.hudLevel >= 2);
      const r = document.getElementById('res');
      if (r && r.classList) r.classList.toggle('short', !!UI.resShort);
    }
  } catch (e) { /* HUD nunca derruba o jogo */ }
  try { localStorage.setItem('sdf_hud', JSON.stringify({ l: UI.hudLevel, r: !!UI.resShort })); } catch (e) { /* sem armazenamento */ }
}
function toggleHud(key) {
  if (key === 'res') UI.resShort = !UI.resShort; else UI.hudLevel = (UI.hudLevel + 1) % 3;
  applyHud();
  const chk = typeof document !== 'undefined' ? document.getElementById('chkHud') : null;
  if (chk) chk.checked = UI.hudLevel >= 1;
}
// grupos recolhíveis do trilho e das camadas (lembrados entre sessões)
function hudCollapseState() { try { return JSON.parse(localStorage.getItem('sdf_collapse') || '{}'); } catch (e) { return {}; } }
function hudCollapseSave(st) { try { localStorage.setItem('sdf_collapse', JSON.stringify(st)); } catch (e) { /* sem armazenamento */ } }
function hudSetupCollapse() {
  const st = hudCollapseState();
  const rail = document.getElementById('rail');
  if (rail) {
    const kids = Array.from(rail.children);
    kids.forEach((el, i) => {
      if (!el.classList || !el.classList.contains('rg')) return;
      const key = 'rg:' + (el.textContent || '').trim();
      const group = []; for (let j = i + 1; j < kids.length && !(kids[j].classList && kids[j].classList.contains('rg')); j++) group.push(kids[j]);
      const caret = document.createElement('span'); caret.style.cssText = 'font-size:10px;margin-left:2px;opacity:.9'; el.appendChild(caret);
      const apply = col => { group.forEach(x => x.style.display = col ? 'none' : ''); caret.textContent = col ? '▸' : '▾'; };
      apply(!!st[key]); el.title = 'Clique para recolher/expandir este grupo';
      el.onclick = () => { st[key] = !st[key]; apply(st[key]); hudCollapseSave(st); };
    });
  }
  const ovl = document.querySelector('#overlayBtns .ovl');
  if (ovl) {
    const btns = Array.from(document.querySelectorAll('#overlayBtns button'));
    const apply = col => { btns.forEach(x => x.style.display = col ? 'none' : ''); ovl.textContent = col ? 'Camadas ▸' : 'Camadas ▾'; };
    apply(!!st['ovl']); ovl.onclick = () => { st['ovl'] = !st['ovl']; apply(st['ovl']); hudCollapseSave(st); };
  }
}
// clicar num recurso abre o comércio já focado nele (descobribilidade de comprar no exterior)
function hudSetupResourceLinks() {
  const res = document.getElementById('res'); if (!res) return;
  res.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('.rs'); if (!el || !el.dataset.res) return;
    UI.tradeRes = el.dataset.res;
    if (typeof openModal === 'function') openModal('trade');
  });
}

(function hudBoot() {
  let salvo = false;
  try { const s = JSON.parse(localStorage.getItem('sdf_hud') || '{}'); if (s.l !== undefined) { UI.hudLevel = s.l; salvo = true; } UI.resShort = !!s.r; } catch (e) { /* sem armazenamento */ }
  if (!salvo && typeof window !== 'undefined' && window.innerWidth && window.innerWidth <= 1100) UI.resShort = true; // tela estreita: barra curta por padrão
  window.addEventListener('load', () => {
    applyHud();
    const rb = document.getElementById('resbar');
    if (rb) rb.insertAdjacentHTML('beforeend', '<button id="resMore" title="Mostrar/ocultar todos os recursos">⋯</button>');
    const rm = document.getElementById('resMore'); if (rm) rm.onclick = () => toggleHud('res');
    const chk = document.getElementById('chkHud');
    if (chk) { chk.checked = UI.hudCompact; chk.onchange = () => { UI.hudCompact = chk.checked; applyHud(); }; }
    hudSetupCollapse();
    hudSetupResourceLinks();
  });
  window.addEventListener('keydown', e => { if (e.key === 'F3') { e.preventDefault(); toggleHud(); } });
})();
