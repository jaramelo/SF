'use strict';
// =====================================================================
// CLASSES SOCIAIS (0.13) — interface: bloco no painel de Sociologia.
// =====================================================================
(function hookClassesSoc() {
  const sh = window.socHTML;
  if (!sh) return;
  window.socHTML = function () {
    const base = sh.apply(this, arguments);
    if (typeof G === 'undefined' || !G || !G.classes) return base;
    const C = G.classes, P = G.pop;
    const row = (label, v, col) => `<div class="kv"><span>${label}</span><b style="color:${col}">${Math.round(v).toLocaleString('pt-BR')}</b></div>`;
    const ineq = G.ineq || 0;
    const extra = `<h4>Classes sociais</h4>
      ${row('Operários', C.operario, '#cfd6dc')}
      ${row('Militares sob armas', C.militar, '#ffb070')}
      ${row('Técnicos e cientistas', C.tecnico, '#9fd3ff')}
      ${row('Comerciantes empregados', C.comerciante, '#ffe08a')}
      ${row('Elite / oligarcas', C.elite, '#ffd27a')}
      ${row('Dependentes (não trabalham)', C.dependentes, '#a6e3a1')}
      ${row('Dependentes desamparados', P.unsupported || 0, (P.unsupported || 0) > 0 ? '#ff9a8a' : '#a6e3a1')}
      <div class="kv"><span>Desigualdade</span><b>${ineq}/100</b></div>
      <div class="dem"><div title="Desigualdade"><i style="height:${Math.max(2, ineq * 0.4)}px;background:${ineq > 55 ? '#e0644d' : '#8fbf6a'}"></i>Desigual.</div></div>
      <div class="small dim">A classe vem do emprego: criar vagas militares cria a classe militar; oligarcas chegam com capital onde há mansões. Baixa de soldado deixa dependentes desamparados — a lei de Assistência os alimenta (comida sai do estoque).</div>`;
    return base + extra;
  };
})();
