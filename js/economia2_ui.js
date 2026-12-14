'use strict';
// =====================================================================
// ECONOMIA 2 (0.19) — interface: fase econômica, escambo, mercado global,
// travas de preço e subsídio no modal Orçamento.
// =====================================================================
(function hookEco2() {
  const eh = window.economiaHTML;
  if (eh) window.economiaHTML = function () {
    const base = eh.apply(this, arguments);
    try {
      const ph = ecoPhase(), res = Object.keys(RES).sort((a, b) => RES[a].name.localeCompare(RES[b].name));
      const opt = (arr, sel) => arr.map(k => `<option value="${k}" ${sel === k ? 'selected' : ''}>${RES[k].short}</option>`).join('');
      const facs = FAC_IDS.filter(f => G.region && G.region.fac[f] && !G.region.fac[f].collapsed);
      const locks = Object.entries(G.priceLocks || {});
      return base + `<h4>Fases econômicas</h4>
        <div class="kv"><span>Fase atual</span><b>${ph + 1}/4 · ${ECO_PHASES[ph].name}</b></div>
        <div class="small dim">${ECO_PHASES[ph].desc} ${ph < 3 ? 'Próxima: ' + ECO_PHASES[ph + 1].name + ' (pesquise na aba Pesquisa).' : ''}</div>
        <h4>Escambo (fase 2+)</h4>
        <div class="row small">Com <select id="btFac">${facs.map(f => `<option value="${f}">${FACTIONS[f].short}</option>`).join('')}</select>
          dar <select id="btGive">${opt(res, 'steel')}</select> × <input id="btQ" type="number" value="10" style="width:70px">
          receber <select id="btGet">${opt(res, 'food')}</select> <button id="btDo">Trocar</button></div>
        <div id="btMsg" class="small dim"></div>
        <h4>Mercado global (fase 3+)</h4>
        <div class="row small"><select id="gsRes">${opt(res, 'goods')}</select> × <input id="gsQ" type="number" value="10" style="width:70px"> <button id="gsDo">Vender</button> <span class="dim">taxa ~30%</span></div>
        <h4>Travas de preço (fase 3+)</h4>
        <div class="row small"><select id="plRes">${opt(res, 'food')}</select> mín <input id="plMin" type="number" value="0" style="width:60px"> máx <input id="plMax" type="number" value="0" style="width:60px"> <button id="plDo">Aplicar / remover</button></div>
        <div class="small">${locks.map(([k, L]) => `${RES[k].short}: ${L.min ? 'vende ≥' + L.min : ''} ${L.max ? 'compra ≤' + L.max : ''}`).join(' · ') || 'Nenhuma trava ativa.'}</div>
        <h4>Subsídio setorial (fase 4+)</h4>
        <div class="row small"><select id="sbSec"><option value="ind">Indústria</option><option value="com">Comércio</option><option value="agr">Agricultura</option></select> <input id="sbAmt" type="number" value="${(G.subsidy || {}).amount || 50}" style="width:70px"> ₴/dia <button id="sbDo">${G.subsidy && G.subsidy.sector ? 'Remover subsídio' : 'Subsidiar'}</button></div>
        <div class="small dim">Subsídio atual: ${G.subsidy && G.subsidy.sector ? G.subsidy.amount + '₴/dia em ' + G.subsidy.sector : 'nenhum'}.</div>`;
    } catch (e) { return base; }
  };
  const be = window.bindEconomia;
  if (be) window.bindEconomia = function () {
    const r = be.apply(this, arguments);
    const m = document.getElementById('modalBody'); if (!m) return r;
    const val = id => (m.querySelector('#' + id) || {}).value;
    const msg = t => { const el = m.querySelector('#btMsg'); if (el) el.textContent = t; };
    const bt = m.querySelector('#btDo'); if (bt) bt.onclick = () => { const e = barterTrade(val('btFac'), val('btGive'), +val('btQ') || 0, val('btGet')); msg(e || 'Troca feita.'); };
    const gs = m.querySelector('#gsDo'); if (gs) gs.onclick = () => { const e = globalSell(val('gsRes'), +val('gsQ') || 0); msg(e || 'Vendido ao mercado global.'); };
    const pl = m.querySelector('#plDo'); if (pl) pl.onclick = () => { const e = setPriceLock(val('plRes'), +val('plMin') || 0, +val('plMax') || 0); msg(e || 'Trava atualizada.'); };
    const sb = m.querySelector('#sbDo'); if (sb) sb.onclick = () => { const cur = G.subsidy && G.subsidy.sector; const e = setSubsidy(cur ? null : val('sbSec'), +val('sbAmt') || 0); msg(e || 'Subsídio atualizado.'); };
    return r;
  };
})();
