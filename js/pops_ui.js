'use strict';
// =====================================================================
// POPS (0.18) — interface: painel demográfico detalhado no modal Moradores.
// =====================================================================
function popsHTML() {
  if (typeof ensurePops === 'function') ensurePops();
  const P = G.pop, D = G.demo || { c: 0.22, a: 0.62, i: 0.16 }, pop = Math.max(1, totalPop());
  const abs = f => Math.round((f || 0) * pop).toLocaleString('pt-BR');
  const row = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`;
  let h = `<h4>Demografia detalhada</h4>
    ${row('Crianças e jovens', abs(D.c) + ` (${Math.round((D.c || 0) * 100)}%)`)}
    ${row('Adultos na força de trabalho', abs(D.a) + ` (${Math.round((D.a || 0) * 100)}%)`)}
    ${row('Idosos', abs(D.i) + ` (${Math.round((D.i || 0) * 100)}%)`)}
    ${row('Dependentes desamparados', Math.round(P.unsupported || 0).toLocaleString('pt-BR'))}
    ${row('Veteranos fora do trabalho', Math.round(P.veterans || 0).toLocaleString('pt-BR') + (G.cov && G.cov.clinics ? ' <span class="good">(em reabilitação)</span>' : ''))}
    ${row('Feridos', Math.round(P.wounded || 0).toLocaleString('pt-BR'))}`;
  const ids = Object.keys(G.districtPop || {});
  if (ids.length) h += `<h4>Migração interna por distrito</h4>` + ids.map(id => {
    const d = (G.districts || []).find(q => q.id === +id) || {}, delta = Math.round(G.districtPopD[id] || 0);
    return row(d.name || ('Distrito ' + id), Math.round(G.districtPop[id] || 0).toLocaleString('pt-BR') + (delta > 0 ? ` <span class="good">+${delta}</span>` : delta < 0 ? ` <span class="bad">${delta}</span>` : ''));
  }).join('');
  const hungry = Object.entries(G.districtNeeds || {}).filter(([, nd]) => nd.starving);
  if (hungry.length) h += `<h4>Fome localizada</h4><div class="small bad">${hungry.map(([id]) => ((G.districts || []).find(q => q.id === +id) || {}).name || id).join(', ')}</div>`;
  const rival = Object.entries(G.districtNeeds || {}).filter(([, nd]) => (nd.faiths || 0) >= 2);
  if (rival.length) h += `<div class="small warn">${rival.length} distrito(s) com templos rivais: coesão em queda.</div>`;
  return h;
}

(function hookPopsPanel() {
  if (typeof moradoresHTML !== 'function') return;
  const m0 = moradoresHTML;
  moradoresHTML = function () {
    const base = m0.apply(this, arguments);
    try { return base + popsHTML(); } catch (e) { return base; }
  };
})();
