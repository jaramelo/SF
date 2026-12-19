'use strict';
// =====================================================================
// TUTORIAL GUIADO (0.14): loop completo curto — sobreviver (rua, energia,
// comida), manter a ordem (moradia, zona, defesa) e perpetuar (comércio,
// pesquisa). Painel com o passo atual, anel pulsante no alvo no mapa,
// dispensável e refazível pela Ajuda. Sem recompensa em recursos.
// =====================================================================
const TUT_STEPS = [
  { id: 'rua', text: 'Trace uma rua nova (aba Vias): a cidade cresce em lotes ao longo das vias.', done: () => G.streets && G.streets.segs.length > (G.tutBaseSegs || 0), at: () => palaceXY() },
  { id: 'energia', text: 'Ligue a energia: gerador ou termelétrica alimentando a rede (aba Redes).', done: () => G.buildings.some(b => b.built && B[b.type].gen && (b.eff || 0) > 0.15), at: () => firstB(b => b.built && B[b.type].gen) || palaceXY() },
  { id: 'mercado', text: 'Construa um Mercado: a comida chega às lojas do bairro (e o bairro vale mais).', done: () => G.buildings.some(b => b.built && b.type === 'mercado'), at: () => firstB(b => b.built && b.type === 'mercado') || palaceXY() },
  { id: 'comida', text: 'Garanta comida: fazenda/plantação e estoque cheio.', done: () => G.buildings.some(b => b.built && (b.type === 'fazenda' || b.type === 'plantacao')) || (G.res.food || 0) > 250, at: () => firstB(b => b.built && (b.type === 'fazenda' || b.type === 'plantacao' || b.type === 'silo')) || palaceXY() },
  { id: 'moradia', text: 'Construa moradia até quase todos terem teto (blocos, bairro técnico).', done: () => (G.cov.housingCap || 0) >= totalPop() * 0.9 && totalPop() > 0, at: () => palaceXY() },
  { id: 'zona', text: 'Pinte uma zona residencial ao longo de uma rua (aba Zona).', done: () => { let n = 0; for (let f = 0; f < G.zone.length; f += 97) if (G.zone[f]) n++; return n > 0; }, at: () => palaceXY() },
  { id: 'casazona', text: 'Deixe a zona virar casas: elas nascem sozinhas nos lotes com demanda e rede.', done: () => G.buildings.some(b => b.zone && b.built), at: () => firstB(b => b.zone && b.built) || palaceXY() },
  { id: 'defesa', text: 'Monte a defesa: quartel e um esquadrão pronto (aba Militar).', done: () => G.units.some(u => u.alive && u.side === 0 && u.kind === 'inf'), at: () => firstB(b => b.built && b.type === 'quartel') || palaceXY() },
  { id: 'comercio', text: 'Feche um acordo comercial com uma facção vizinha (aba Comércio).', done: () => G.buildings.some(b => b.built && b.type === 'mercado') && (G.lastBudget && G.lastBudget.trade > 0 || (G.dayStats && G.dayStats.trade > 0)), at: () => firstB(b => b.built && b.type === 'mercado') || palaceXY() },
  { id: 'pesquisa', text: 'Escolha uma pesquisa para começar (aba Pesquisa) — as fases econômicas destravam por ela.', done: () => !!(G.research && (G.research.current || Object.keys(G.research.done || {}).length)), at: () => palaceXY() },
];
function palaceXY() { const p = G.buildings.find(b => b.type === 'prefeitura'); return p ? [bcx(p), bcy(p)] : null; }
function firstB(pred) { const b = G.buildings.find(pred); return b ? [bcx(b), bcy(b)] : null; }
function tutActive() { return typeof G !== 'undefined' && G && !G.tutDone && !G.tutSkip && !G.gameOver && !(typeof UI !== 'undefined' && UI.menuOpen); }

let tutPanel = null, tutLastTxt = '', tutLastPoll = 0;
function tutEnsurePanel() {
  if (tutPanel || typeof document === 'undefined') return;
  tutPanel = document.createElement('div');
  tutPanel.id = 'tutPanel';
  tutPanel.style.cssText = 'position:fixed;top:calc(var(--hudH,52px) + var(--resH,26px) + 8px);left:50%;transform:translateX(-50%);z-index:14;background:rgba(20,23,27,0.93);border:1px solid var(--safety,#c9a13b);color:#e8e2d0;padding:8px 14px;max-width:560px;text-align:center;font-size:13px;box-shadow:0 4px 18px #000';
  tutPanel.innerHTML = '<div class="dim" style="font-size:11px;margin-bottom:4px">Loop da cidade: casas → trabalhadores → empregos → impostos → serviços → satisfação → mais moradores.</div><div id="tutTxt"></div><div style="height:5px;background:#2c3237;margin:7px 0 5px"><div id="tutBar" style="height:5px;width:0;background:linear-gradient(90deg,#c9a13b,#ffd27a);transition:width .25s"></div></div><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span id="tutCount" class="dim"></span><button id="tutSkip">Pular tutorial</button></div>';
  document.body.appendChild(tutPanel);
  tutPanel.querySelector('#tutSkip').onclick = () => { G.tutSkip = true; tutPanel.style.display = 'none'; };
}
function tutPoll() {
  if (typeof G === 'undefined' || !G) return;
  if (G.tutBaseSegs === undefined) G.tutBaseSegs = G.streets ? G.streets.segs.length : 0;
  if (G.tutStep === undefined) G.tutStep = 0;
  while (G.tutStep < TUT_STEPS.length) {
    let done = false;
    try { done = TUT_STEPS[G.tutStep].done(); } catch (e) { done = false; }
    if (!done) break;
    G.tutStep++;
  }
  if (G.tutStep >= TUT_STEPS.length && !G.tutDone) {
    G.tutDone = true;
    log('Tutorial concluído: sobreviver, manter a ordem e perpetuá-la. O resto é com você, senhor(a) da guerra.', 'good');
  }
  tutEnsurePanel();
  if (!tutPanel) return;
  if (!tutActive() || G.tutDone) { tutPanel.style.display = 'none'; return; }
  tutPanel.style.display = 'block';
  const st = TUT_STEPS[G.tutStep];
  const txt = `🎯 Passo ${G.tutStep + 1}/${TUT_STEPS.length}: ${st.text}`;
  if (txt !== tutLastTxt) { tutLastTxt = txt; const el = tutPanel.querySelector('#tutTxt'); if (el) el.textContent = txt; }
  const bar = tutPanel.querySelector('#tutBar'); if (bar) bar.style.width = Math.round(G.tutStep / TUT_STEPS.length * 100) + '%';
  const cnt = tutPanel.querySelector('#tutCount'); if (cnt) cnt.textContent = `passo ${G.tutStep + 1} de ${TUT_STEPS.length}`;
}

(function hookTutRender() {
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const now = performance.now();
      if (now - tutLastPoll > 500) { tutLastPoll = now; tutPoll(); }
      if (tutActive() && G.tutStep !== undefined && G.tutStep < TUT_STEPS.length) {
        const at = TUT_STEPS[G.tutStep].at && TUT_STEPS[G.tutStep].at();
        if (at) {
          const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
          const [sx, sy] = w2s(at[0], at[1]);
          const R = 18 + Math.sin(now / 300) * 5;
          g.save();
          g.strokeStyle = 'rgba(255,210,122,0.95)'; g.lineWidth = 2.5;
          g.beginPath(); g.arc(sx, sy, R, 0, 7); g.stroke();
          g.beginPath(); g.arc(sx, sy, R + 7, 0, 7); g.stroke();
          g.restore();
        }
      }
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();

// refazer pela Ajuda
(function hookTutHelp() {
  const prev = window.renderModal;
  if (!prev) return;
  window.renderModal = function (full) {
    const r = prev.apply(this, arguments);
    if (UI.modal === 'help') {
      const body = $('modalBody');
      if (body && !body.querySelector('#tutReplay')) {
        body.insertAdjacentHTML('beforeend', '<div class="row"><button id="tutReplay">Refazer tutorial guiado</button></div>');
        body.querySelector('#tutReplay').onclick = () => {
          G.tutDone = false; G.tutSkip = false; G.tutStep = 0;
          G.tutBaseSegs = G.streets ? G.streets.segs.length : 0; tutLastTxt = '';
          closeModal();
          log('Tutorial reiniciado.', 'event');
        };
      }
    }
    return r;
  };
})();
