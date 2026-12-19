'use strict';
// =====================================================================
// RELATO (0.29) — interface: modal "Relatar bug / feedback" (F8),
// alcançável da HUD, do menu inicial e da Ajuda. Copia, baixa ou abre
// uma issue do GitHub já preenchida; guarda os relatos localmente.
// =====================================================================
function relatoHTML() {
  const L = relatoLista();
  return `<h2>Relatar bug ou enviar feedback</h2>
  <div class="small dim">Sem servidor: nada é enviado sozinho. <b>Copiar</b> põe no seu clipboard (cole no Discord, Reddit, e-mail…), <b>Baixar</b> gera um arquivo, <b>Abrir issue</b> leva ao GitHub do projeto já preenchido (precisa concluir lá) e <b>Guardar</b> fica só neste navegador. O contexto técnico (versão, dia, seed, últimos eventos) vai junto se marcado.</div>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
    <select id="rlType">${Object.keys(RELATO_TIPOS).map(k => `<option value="${k}">${RELATO_TIPOS[k]}</option>`).join('')}</select>
    <input id="rlTitle" placeholder="Título curto (ex.: rua em curva) " style="flex:1;min-width:220px">
  </div>
  <textarea id="rlMsg" placeholder="O que aconteceu? O que você esperava? Passos para repetir..." style="width:100%;min-height:110px;margin-top:8px;background:#15181b;color:var(--text);border:1px solid var(--line);padding:6px"></textarea>
  <div class="row" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
    <input id="rlContact" placeholder="Contato (opcional: e-mail, Discord...)" style="flex:1;min-width:220px">
    <label class="chk" style="margin:0"><input type="checkbox" id="rlCtx" checked> Incluir contexto técnico</label>
  </div>
  <div class="row" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
    <button id="rlCopy">Copiar relatório</button>
    <button id="rlDownload">Baixar .txt</button>
    <button id="rlIssue" class="big">Abrir issue no GitHub</button>
    ${RELATO_EMAIL ? '<button id="rlMail">Enviar por e-mail</button>' : ''}
    <button id="rlSave">Guardar neste dispositivo</button>
  </div>
  <div id="rlMsgOut" class="small good" style="margin-top:6px"></div>
  ${L.length ? `<h4>Guardados (${L.length})</h4>` + L.slice(0, 6).map(x => `<div class="small dim">D${x.dia || '?'} · ${esc(x.tipo)} · ${esc((x.titulo || '').slice(0, 70))}</div>`).join('') : ''}`;
}
function bindRelato() {
  const body = $('modalBody'); if (!body) return;
  const val = id => (body.querySelector('#' + id) || {}).value || '';
  const chk = id => { const e = body.querySelector('#' + id); return !!(e && e.checked); };
  const out = t => { const el = body.querySelector('#rlMsgOut'); if (el) el.textContent = t; };
  const gerar = () => relatoTexto(val('rlType'), val('rlTitle'), val('rlMsg'), val('rlContact'), chk('rlCtx'));
  const guardar = () => relatoSalvar({ tipo: RELATO_TIPOS[val('rlType')] || 'Relato', titulo: val('rlTitle'), msg: val('rlMsg'), contato: val('rlContact'), dia: (typeof G !== 'undefined' && G) ? Math.floor(G.time) + 1 : 0, em: new Date().toISOString() });
  const cp = body.querySelector('#rlCopy');
  if (cp) cp.onclick = () => {
    const t = gerar();
    if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(t).then(() => out('Copiado.')).catch(() => out('Não deu para copiar — use Baixar .txt.'));
    else out('Use Baixar .txt.');
  };
  const dl = body.querySelector('#rlDownload');
  if (dl) dl.onclick = () => {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([gerar()], { type: 'text/plain' }));
      a.download = 'relato-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.txt';
      a.click(); URL.revokeObjectURL(a.href); out('Arquivo gerado.');
    } catch (e) { out('Falha ao gerar o arquivo: ' + e.message); }
  };
  const iss = body.querySelector('#rlIssue');
  if (iss) iss.onclick = () => {
    const url = relatoIssueUrl(val('rlType'), val('rlTitle'), gerar());
    guardar();
    try { window.open(url, '_blank', 'noopener'); out('Issue aberta em nova aba (se o navegador permitir).'); } catch (e) { out('Abra manualmente: ' + url.slice(0, 120)); }
  };
  const ml = body.querySelector('#rlMail');
  if (ml) ml.onclick = () => {
    const t = gerar();
    try { window.location.href = 'mailto:' + RELATO_EMAIL + '?subject=' + encodeURIComponent('[Relato] ' + (val('rlTitle') || 'Soberania de Ferro')) + '&body=' + encodeURIComponent(t.slice(0, 2000)); }
    catch (e) { out('Sem cliente de e-mail: use Copiar ou Baixar.'); }
  };
  const sv = body.querySelector('#rlSave');
  if (sv) sv.onclick = () => out(guardar() ? 'Relato guardado neste dispositivo (só neste navegador).' : 'Sem armazenamento disponível.');
}
(function hookRelato() {
  const rm = window.renderModal;
  if (rm) window.renderModal = function (full) {
    if (UI.modal === 'relato') { const body = $('modalBody'); if (body) body.innerHTML = relatoHTML(); bindRelato(); return; }
    return rm.apply(this, arguments);
  };
  window.addEventListener('load', () => {
    const sys = $('sys');
    if (sys) sys.insertAdjacentHTML('beforeend', `<button id="btnReport" class="ico" title="Relatar bug ou enviar feedback (F8)">🐞</button>`);
    const br = $('btnReport'); if (br) br.onclick = () => openModal('relato');
    const mm = document.querySelector('#mainMenu .mmBtns');
    if (mm) mm.insertAdjacentHTML('beforeend', `<button id="mmReport" class="big">Relatar bug / feedback</button>`);
    const mr = $('mmReport'); if (mr) mr.onclick = () => openModal('relato');
    window.addEventListener('keydown', e => { if (e.key === 'F8') { e.preventDefault(); openModal('relato'); } });
  });
})();
