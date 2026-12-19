'use strict';
// =====================================================================
// MENU INICIAL (0.12): tela de título sobre o cenário vivo (pausado),
// Continuar pelo save mais recente, Novo jogo/Carregar/Ajuda pelos
// modais existentes, e retorno ao menu durante a partida (salva antes
// se o jogador confirmar). Sem DOM em testes headless: tudo via $().
// =====================================================================
if (typeof UI !== 'undefined') Object.assign(UI, { menuOpen: false });

function latestSaveSlot() {
  if (typeof saveMeta !== 'function') return null;
  const M = saveMeta();
  let best = null, bestAt = -1;
  for (const k of ['principal', 'auto0', 'auto1', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5']) {
    const m = M[k];
    if (m && m.at > bestAt) { bestAt = m.at; best = k; }
  }
  return best;
}
function showMainMenu() {
  if (typeof UI !== 'undefined') UI.menuOpen = true;
  if (typeof G !== 'undefined' && G) G.paused = true;
  const el = $('mainMenu'); if (!el) return;
  el.classList.add('show');
  if (typeof document !== 'undefined' && document.body) document.body.classList.add('menu-open');
  const ver = $('mmVer'); if (ver && typeof GAME_VERSION !== 'undefined') ver.textContent = 'v' + GAME_VERSION;
  const slot = latestSaveSlot();
  const btn = $('mmContinue'), info = $('mmInfo');
  if (btn) btn.disabled = !slot;
  if (info) {
    if (slot) {
      const m = saveMeta()[slot];
      info.textContent = `Save mais recente: ${m.mode === 'zero' ? 'Cidade do zero' : m.mode === 'vila' ? 'Povoado' : m.mode === 'porto' ? 'Portuária' : m.mode === 'deserto' ? 'Deserto' : m.mode === 'pvp' ? 'PvP' : 'Campanha'} · dia ${m.day} · ${Math.round(m.pop).toLocaleString('pt-BR')} hab.`;
      if (btn) btn.textContent = 'Continuar';
    } else info.textContent = 'Nenhum save encontrado — comece um Novo jogo.';
  }
}
function hideMainMenu() {
  if (typeof UI === 'undefined' || !UI.menuOpen) return;
  UI.menuOpen = false;
  const el = $('mainMenu'); if (el) el.classList.remove('show');
  if (typeof document !== 'undefined' && document.body) document.body.classList.remove('menu-open');
  if (typeof G !== 'undefined' && G && !G.gameOver) G.paused = false;
}
function returnToMenu(saveFirst) {
  if (saveFirst && typeof saveGame === 'function') saveGame('principal', true);
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active) {
    if (G.mp.ws) { try { G.mp.ws.close(); } catch (e) { /* já fechado */ } }
    G.mp.active = false;
    if (typeof log === 'function') log('Sessão multiplayer encerrada ao voltar ao menu.', 'event');
  }
  if (typeof closeModal === 'function') closeModal();
  showMainMenu();
}
function askReturnMenu() {
  if (typeof openModal === 'function') openModal('menuConfirm');
}

// ---------- retorno durante a partida: confirmação ----------
(function hookMenuConfirm() {
  const prev = window.renderModal;
  if (!prev) return;
  window.renderModal = function (full) {
    if (UI.modal === 'menuConfirm') {
      const body = $('modalBody');
      const mp = typeof G !== 'undefined' && G && G.mp && G.mp.active;
      body.innerHTML = `<h2>Voltar ao menu inicial</h2>
        <p class="small">${mp ? 'Você está numa partida multiplayer: voltar ao menu encerra a sessão para os dois jogadores.' : 'O que fazer com a partida atual?'}</p>
        <div class="row"><button id="mmSaveExit" class="big">Salvar e voltar ao menu</button>
        <button id="mmExitNoSave">Voltar sem salvar</button>
        <button id="mmStay">Continuar jogando</button></div>
        <div class="small dim">Salvar grava no espaço Principal (o botão Salvar do topo faz o mesmo a qualquer hora).</div>`;
      $('mmSaveExit').onclick = () => returnToMenu(true);
      $('mmExitNoSave').onclick = () => returnToMenu(false);
      $('mmStay').onclick = () => closeModal();
      return;
    }
    return prev.apply(this, arguments);
  };
})();

// ---------- começar/carregar fecha o menu ----------
(function hookMenuStart() {
  if (typeof newGame === 'function') {
    const ng = newGame;
    newGame = function () { const r = ng.apply(this, arguments); hideMainMenu(); return r; };
  }
  if (typeof loadFromString === 'function') {
    const lf = loadFromString;
    loadFromString = function () { const r = lf.apply(this, arguments); hideMainMenu(); return r; };
  }
})();

// ---------- botões ----------
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('load', () => {
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
  on('btnMenu', () => askReturnMenu());
  on('mmContinue', () => { const s = latestSaveSlot(); if (s && typeof loadGame === 'function') loadGame(s); });
  on('mmNew', () => openModal('novo'));
  on('mmLoad', () => openModal('saves'));
  on('mmHelp', () => openModal('help'));
});
