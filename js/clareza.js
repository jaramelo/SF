'use strict';
// =====================================================================
// CLAREZA (0.65, bloco B): os quatro termômetros explicados, histórico de
// dicas, vários espaços de salvamento + salvamento automático e
// desbloqueio gradual da interface. Só interface: não usa rng().
// =====================================================================

// ---------- moral, satisfação, aprovação e lealdade explicadas ----------
function avgNeeds() {
  const acc = {}, n = {}; let w = 0;
  for (const b of G.buildings) { if (!b.built || !B[b.type].housing || !(b.residents > 0) || !b.needs) continue; w += b.residents; for (const k in NEED_W) { acc[k] = (acc[k] || 0) + (b.needs[k] || 0) * b.residents; } }
  for (const k in NEED_W) n[k] = w ? acc[k] / w : 0;
  return n;
}
function indicatorsHTML() {
  const s = G.soc, fr = G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio, nd = avgNeeds();
  const f = (v, good, bad) => v >= good ? 'good' : v <= bad ? 'bad' : 'warn';
  const row = (label, val, cls) => `<div class="kv"><span>${label}</span><b class="${cls || ''}">${val}</b></div>`;
  const card = (icon, name, val, what, ups, effects) => `<div class="fac"><h3><span class="emo">${icon}</span> ${name} <b class="${f(val, 60, 35)}">${Math.round(val)}</b></h3>${bar(val)}<div class="small" style="margin:6px 0">${what}</div><h4>O que pesa agora</h4>${ups}<h4>O que ela muda</h4><div class="small">${effects}</div></div>`;
  return `<p class="small dim">Os quatro termômetros medem coisas diferentes: a <b>satisfação</b> é a vida em casa, a <b>moral</b> é o humor geral, a <b>aprovação</b> é o apoio ao governo e a <b>lealdade</b> é a fidelidade do aparato de Estado.</p><div class="cols">
    ${card('🙂', 'Satisfação', G.satAvg || 0, 'Média das moradias: quanto cada lar tem do que precisa perto de casa. É a única medida por bairro (camada Satisfação).',
      Object.keys(NEED_W).map(k => row(NEED_NAME[k] + ` <span class="dim">(peso ${NEED_W[k]})</span>`, Math.round((nd[k] || 0) * 100) + '%', f((nd[k] || 0) * 100, 75, 40))).join('') + row('Poluição nas moradias', Math.round((G.pollExpo || 0) * 100) + '%', (G.pollExpo || 0) > 0.2 ? 'bad' : ''),
      'Puxa a moral para cima ou para baixo; bairros infelizes alimentam o mercado negro e a radicalização; famílias preferem morar onde ela é alta.')}
    ${card('💪', 'Moral', s.morale, 'Humor geral do povo, dia a dia. Reage rápido a fome, frio, mortes, vitórias e decisões duras.',
      row('Comida distribuída', Math.round(fr * 100) + '%', f(fr * 100, 99, 80)) + row('Moradias aquecidas', Math.round((G.heatCov || 0) * 100) + '%', f((G.heatCov || 0) * 100, 90, 60)) + row('Saúde pública', Math.round(s.health), f(s.health, 60, 40)) + row('Desespero', Math.round(s.despair || 0), (s.despair || 0) > 55 ? 'bad' : '') + row('Satisfação média', Math.round(G.satAvg || 0), f(G.satAvg || 0, 60, 35)) + row('Sem-teto passando fome', Math.round(G.hungryHomeless || 0), (G.hungryHomeless || 0) > 0 ? 'bad' : ''),
      'Produtividade das fábricas (moral baixa = produção menor), greves, protestos, pressão revolucionária e emigração.')}
    ${card('🗳', 'Aprovação', s.approval, 'Apoio político ao governo. Segue a moral devagar e pune leis autoritárias, dívidas e escândalos.',
      row('Moral (base)', Math.round(s.morale), f(s.morale, 60, 35)) + row('Tesouro', Math.round(G.res.money) + ' ₴', G.res.money < 0 ? 'bad' : '') + row('Regime', esc(DATA.laws.regime.opts[G.laws.regime].name)) + row('Promessas pendentes', (G.campaignPromises || []).length),
      G.laws.regime === 'democracia' ? 'Decide as eleições (abaixo de 50% você perde) e a força do Conselho.' : 'Fora da democracia, pesa nos blocos de poder e na disposição do povo de aceitar sacrifícios.')}
    ${card('🎖', 'Lealdade', s.loyalty, 'Fidelidade do aparato de Estado — oficiais, polícia e burocracia — ao governante.',
      row('Conspiração entre oficiais', (G.politics && G.politics.coupRisk) || 0, (G.politics && G.politics.coupRisk) ? 'bad' : '') + row('Militares: poder · aprovação', G.politics ? `${Math.round(G.politics.blocs.militares.power)} · ${Math.round(G.politics.blocs.militares.approval)}` : '—') + row('Corrupção', Math.round(s.corruption) + '%', s.corruption > 45 ? 'bad' : '') + row('Dívida', G.res.money < 0 ? Math.round(-G.res.money) + ' ₴' : 'nenhuma', G.res.money < 0 ? 'bad' : ''),
      'Abaixo de 40% abre espaço para golpes; salários atrasados e expurgos mal feitos a derrubam.')}
  </div>`;
}
function tipsHTML() {
  const L = G.tipLog || [];
  return L.length ? `<p class="small dim">Dicas já mostradas nesta partida (as mais recentes primeiro). Uma dica volta a aparecer se o problema continuar depois de alguns dias.</p>` + L.map((t, i) => `<div class="fac alrow"><b><span class="emo">${t.icon}</span> ${esc(t.title)}</b> <span class="dim small">D${Math.floor(t.t) + 1}${t.again ? ' · repetida' : ''}</span><div class="small">${esc(t.tip)}</div></div>`).join('') : '<p class="dim">Nenhuma dica ainda.</p>';
}

// ---------- espaços de salvamento ----------
const SLOTS = [['principal', 'Principal'], ['slot1', 'Espaço 1'], ['slot2', 'Espaço 2'], ['slot3', 'Espaço 3'], ['slot4', 'Espaço 4'], ['slot5', 'Espaço 5'], ['auto0', 'Automático A'], ['auto1', 'Automático B']];
function savesHTML() {
  const M = saveMeta(), fmtD = t => t ? new Date(t).toLocaleString('pt-BR') : '';
  return `<h2>Salvar e carregar</h2><p class="small dim">O jogo salva sozinho a cada ${G.rules && G.rules.autoSaveDays ? G.rules.autoSaveDays + ' dias' : 'intervalo configurado no Novo Jogo'}, alternando entre os dois espaços automáticos A/B.</p>
    <table class="prot saves"><tr><th></th><th>Espaço</th><th>Partida</th><th>Salvo em</th><th></th></tr>${SLOTS.map(([k, n]) => { const m = M[k]; const auto = k.startsWith('auto');
      return `<tr><td>${m && m.thumb ? `<img src="${m.thumb}" alt="" style="width:72px;height:54px;object-fit:cover;border:1px solid #444">` : ''}</td><td>${n}</td><td>${m ? `${m.mode === 'zero' ? 'Cidade do zero' : m.mode === 'vila' ? 'Povoado' : m.mode === 'porto' ? 'Portuária' : m.mode === 'deserto' ? 'Deserto' : m.mode === 'pvp' ? 'PvP' : 'Campanha'} · dia ${m.day} · ${m.pop.toLocaleString('pt-BR')} hab. · ${esc((DATA.laws.regime.opts[m.regime] || {}).name || m.regime)}${m.diff && m.diff !== 'normal' ? ' · ' + (DIFFICULTY[m.diff] || {}).name : ''}` : '<span class="dim">vazio</span>'}</td><td class="small">${fmtD(m && m.at)}</td><td>${auto ? '' : `<button data-save="${k}">Salvar aqui</button>`}${m ? `<button data-load="${k}">Carregar</button>` : ''}</td></tr>`; }).join('')}</table>
    <h4>Galeria de cidades (arquivo)</h4><div class="row"><button id="expSave">Exportar cidade atual (.json)</button> <label class="chk" style="display:inline-block">Importar: <input type="file" id="impSave" accept=".json"></label></div><div class="small dim">Compartilhe o arquivo da sua cidade — outro jogador abre pelo navegador ou pelo exe (mesma versão de save).</div>`;
}
function bindSaves(body) {
  body.querySelectorAll('[data-save]').forEach(b => b.onclick = () => { const k = b.dataset.save, M = saveMeta(); if (M[k] && !b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Sobrescrever?'; return; } saveGame(k); setTimeout(() => renderModal(true), 50); });
  body.querySelectorAll('[data-load]').forEach(b => b.onclick = () => { loadGame(b.dataset.load); closeModal(); });
  const exp = body.querySelector('#expSave');
  if (exp) exp.onclick = () => {
    saveGame('principal', true);
    setTimeout(() => {
      try {
        const raw = (typeof NATIVE !== 'undefined' && NATIVE) ? null : localStorage.getItem('soberania_save');
        if (!raw) { log('Exportação: no exe, copie saves/principal.json da pasta do jogo.', 'warn'); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' })); a.download = 'cidade-dia' + (Math.floor(G.time) + 1) + '.json'; a.click(); URL.revokeObjectURL(a.href);
      } catch (e) { log('Falha ao exportar: ' + e.message, 'bad'); }
    }, 80);
  };
  const imp = body.querySelector('#impSave');
  if (imp) imp.onchange = () => { const f = imp.files && imp.files[0]; if (!f) return; f.text().then(t => { loadFromString(t); closeModal(); }).catch(e => log('Falha ao importar cidade: ' + e.message, 'bad')); };
}
let autoDay = null;
function autosaveTick() {
  if (!G || G.gameOver || G.testFast) return;
  const step = (G.rules && G.rules.autoSaveDays !== undefined) ? +G.rules.autoSaveDays : 10;
  if (!step || step < 1) return; // 0 = autosave off
  const d = Math.floor(G.time / step);
  if (autoDay === null) { autoDay = d; return; }
  if (d !== autoDay && G.time > 1) { autoDay = d; const k = 'auto' + (d % 2); saveGame(k, true); log(`Salvamento automático (${k === 'auto0' ? 'A' : 'B'}).`, 'event'); }
}

// ---------- desbloqueio gradual da interface ----------
// Menus, camadas e abas aparecem conforme a cidade precisa deles. "Interface completa" mostra tudo.
const hasB = pred => G.buildings.some(b => b.built && pred(B[b.type], b));
const UNLOCK = [
  { sel: '#btnSeg', name: 'Serviços (L)', when: () => G.time > 2 || totalPop() > 500 },
  { sel: '#btnGov', name: 'Governo (G)', when: () => G.time > 2 },
  { sel: '#btnSoc', name: 'Sociologia (P)', when: () => G.time > 4 || totalPop() > 900 },
  { sel: '#btnPol', name: 'Gabinete (K)', when: () => G.time > 5 || (G.politics && G.politics.demands.length) || !!G.election },
  { sel: '#btnTrade', name: 'Comércio (T)', when: () => G.time > 3 || hasB(d => d.border) },
  { sel: '#btnRes', name: 'Pesquisa (U)', when: () => G.time > 8 || hasB(d => d.research || d.institute) },
  { sel: '#btnShop', name: 'Oficina (O)', when: () => G.time > 8 || hasB(d => d.workshop) },
  { sel: '#btnMil', name: 'Militar (M)', when: () => G.time > 6 || hasB(d => d.barracks) || G.raids.length > 0 || G.units.some(u => u.side === 0) },
  { sel: '#btnRegion', name: 'Região (R)', when: () => G.time > 10 || (G.hist.raidsRepelled || 0) > 0 },
  { sel: '#btnSupply', name: 'camada Suprimento', when: () => G.units.some(u => u.side === 0) || hasB(d => d.supply || d.sigint) },
  { sel: '#btnSat', name: 'camada Satisfação', when: () => totalPop() > 300 && G.time > 1 },
  { sel: '#btnHeat', name: 'camada Calor', when: () => G.time > 1 || seasonIdx() >= 2 },
  { sel: '#btnBus', name: 'camada Ônibus', when: () => hasB((d, b) => b.type === 'garagem' || b.type === 'ponto' || d.passenger) },
  { sel: '#btnPoll', name: 'camada Poluição', when: () => (G.pollExpo || 0) > 0.03 || hasB(d => typeof pollEmission === 'function' && d.out && d.workers) },
  { sel: '#btnTraffic', name: 'camada Trânsito', when: () => G.trafficStat && G.trafficStat.trips > 20 },
  { sel: '#cats [data-cat="mil"]', name: 'obras Militares', when: () => G.time > 6 || hasB(d => d.barracks) || G.raids.length > 0 },
  { sel: '#cats [data-cat="def"]', name: 'obras de Defesa', when: () => G.time > 6 || G.raids.length > 0 || hasB(d => d.tower || d.wall) },
  { sel: '#cats [data-cat="quim"]', name: 'obras de Química', when: () => G.time > 8 || hasB(d => d.out && d.workers) },
];
let showAll = false;
try { showAll = localStorage.getItem('sdf_ui_all') === '1'; } catch (e) { /* ignora */ }
function unlockTick() {
  if (!G) return;
  G.uiUnlocked = G.uiUnlocked || {};
  const fresh = [];
  for (const u of UNLOCK) {
    let on = showAll || !!G.uiUnlocked[u.sel];
    if (!on) { let ok = false; try { ok = !!u.when(); } catch (e) { ok = true; } if (ok) { G.uiUnlocked[u.sel] = true; on = true; if (G.time > 0.2) fresh.push(u.name); } }
    document.querySelectorAll(u.sel).forEach(el => { el.style.display = on ? '' : 'none'; });
  }
  // esconde o título de um grupo do trilho se todos os botões dele estiverem ocultos
  document.querySelectorAll('#rail .rg').forEach(h => { let n = h.nextElementSibling, any = false; while (n && !n.classList.contains('rg')) { if (n.style.display !== 'none') any = true; n = n.nextElementSibling; } h.style.display = any ? '' : 'none'; });
  if (fresh.length) log('Novo na interface: ' + fresh.join(', ') + '.', 'event');
}

// ---------- integração ----------
(function hookClareza() {
  const rm = window.renderModal;
  window.renderModal = function (full) {
    if (UI.modal === 'saves') { const body = $('modalBody'); body.innerHTML = savesHTML(); bindSaves(body); return; }
    return rm.apply(this, arguments);
  };
  const up = window.updateUI;
  let t = 0;
  window.updateUI = function (dt) { up.apply(this, arguments); t -= dt; if (t <= 0) { t = 1; try { unlockTick(); autosaveTick(); } catch (e) { /* interface nunca derruba o jogo */ } } };
})();
window.addEventListener('load', () => {
  const s = $('btnSave'), l = $('btnLoad');
  if (s) { s.onclick = () => openModal('saves'); s.title = 'Salvar em vários espaços'; }
  if (l) { l.onclick = () => openModal('saves'); l.title = 'Carregar um jogo salvo'; }
  const pop = $('soundPop');
  if (pop) {
    pop.insertAdjacentHTML('beforeend', `<h4 style="margin-top:8px">Interface</h4><label class="chk"><input type="checkbox" id="chkUiAll" ${showAll ? 'checked' : ''}> Mostrar todos os menus desde o início</label>`);
    $('chkUiAll').onchange = e => { showAll = e.target.checked; try { localStorage.setItem('sdf_ui_all', showAll ? '1' : '0'); } catch (er) { /* ignora */ } unlockTick(); };
  }
});
