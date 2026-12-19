'use strict';
// =====================================================================
// CENSO (0.24) — interface: painel conciliado no topo do modal Moradores.
// Cada número vem com a origem; avisos aparecem quando as contas não fecham.
// =====================================================================
function censoHTML() {
  if (typeof censo !== 'function' || typeof G === 'undefined' || !G) return '';
  const c = censo();
  const n = typeof fP === 'function' ? fP : v => Math.round(v).toLocaleString('pt-BR'); // convenção única de formato (porque_ui.js)
  const row = (l, v, fonte) => `<div class="kv"><span title="${esc(fonte)}">${l}</span><b>${n(v)}</b></div>`;
  const pct = v => c.piramide.adultos > 0 ? Math.round(v / c.piramide.adultos * 100) + '%' : '—';
  return `<h2>Censo</h2><div class="small dim">População em pessoas, arredondada. Passe o mouse no nome para ver de onde vem cada número.</div><div class="cols">
    <div><h4>População</h4>
      ${row('Moradores', c.populacao, 'operários + engenheiros + cientistas + elite (totalPop), todas as idades')}
      <h4>Força de trabalho</h4>
      ${row('Disponível', c.trabalho.disponivel, 'laborPool: adultos × taxa legal, + creche/prisão, − soldados, feridos e veteranos')}
      ${row('Empregada', c.trabalho.empregado, 'quem foi alocado a vagas')}
      ${row('Ociosa', c.trabalho.ocioso, 'disponível sem vaga')}
      <h4>Moradia</h4>
      ${row('Capacidade', c.moradia.capacidade, 'soma das vagas habitacionais')}
      ${row('Sem teto', c.moradia.sem_teto, 'moradores − capacidade')}
    </div>
    <div><h4>Classes (por emprego)</h4>
      ${row('Operários', c.classes.operario, 'trabalhadores de produção')}
      ${row('Técnicos e cientistas', c.classes.tecnico, 'profissionais qualificados')}
      ${row('Militares sob armas', c.classes.militar, 'soldados ativos')}
      ${row('Comerciantes', c.classes.comerciante, 'lojas e térreos comerciais')}
      ${row('Elite / oligarcas', c.classes.elite, 'donos de mansões e capital')}
      <div class="kv"><span>Soma das classes</span><b>${n(c.classeSoma)} (${pct(c.classeSoma)} dos adultos)</b></div>
    </div>
    <div><h4>Pirâmide estimada</h4>
      ${row('Crianças', c.piramide.criancas, 'fração etária (G.demo) × moradores')}
      ${row('Adultos', c.piramide.adultos, 'fração etária × moradores')}
      ${row('Idosos', c.piramide.idosos, 'fração etária × moradores')}
      <h4>Contingente</h4>
      ${row('Dependentes', c.contingente.dependentes, 'crianças + idosos (já incluídos nos moradores)')}
      ${row('Desamparados', c.contingente.desamparados, 'famílias de soldados mortos sem provedor (já incluídas)')}
      ${row('Veteranos', c.contingente.veteranos, 'mutilados em serviço')}
      ${row('Feridos', c.contingente.feridos, 'em recuperação')}
      ${row('Presos', c.contingente.presos, 'cumprindo pena')}
      <h4>Amostra de moradores</h4>
      ${row('Agentes acompanhados', c.amostra.agentes, 'amostra nomeada com histórias')}
      ${row('Cobertura', c.amostra.cobertura, c.amostra.agentes + ' × ' + c.amostra.peso.toFixed(1) + ' pessoas por agente')}
    </div></div>
    ${c.avisos.length ? `<div class="small warn">Conciliação pendente: ${c.avisos.map(esc).join(' · ')}</div>` : '<div class="small good">✔ Números conciliados.</div>'}`;
}

(function hookCenso() {
  if (typeof moradoresHTML !== 'function') return;
  const m0 = moradoresHTML;
  moradoresHTML = function () {
    const base = m0.apply(this, arguments);
    try { return censoHTML() + base; } catch (e) { return base; }
  };
})();
