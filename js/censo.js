'use strict';
// =====================================================================
// CENSO (0.24): uma visão conciliada da população. Não substitui os
// sistemas existentes: deriva tudo deles e mostra a origem de cada
// número, apontando onde as contas não fecham. Tudo em pessoas.
// =====================================================================
function housingCapNow() { // G.cov só existe após a primeira hora; no início soma as moradias
  let cap = Math.round((G.cov && G.cov.housingCap) || 0);
  if (!cap) cap = G.buildings.reduce((a, b) => a + (b.built && B[b.type].housing ? B[b.type].housing * (typeof housingMult === 'function' ? housingMult() : 1) : 0), 0);
  return cap;
}
function censo() {
  const P = G.pop, D = G.demo || { c: 0.22, a: 0.62, i: 0.16 }, populacao = Math.round(totalPop()); // todos os moradores; idades em G.demo
  const W = typeof agentW === 'function' ? agentW() : 1, amostra = (G.agents || []).length;
  // pirâmide (frações de demoDay) ajustada para somar exatamente os moradores
  const pir = { criancas: Math.round(populacao * (D.c || 0)), adultos: Math.round(populacao * (D.a || 0)), idosos: Math.round(populacao * (D.i || 0)) };
  const somaPir = pir.criancas + pir.adultos + pir.idosos;
  if (somaPir !== populacao) pir.adultos += populacao - somaPir;
  const C = G.classes || {};
  const cls = { operario: Math.round(C.operario || 0), tecnico: Math.round(C.tecnico || 0), militar: Math.round(C.militar || 0), comerciante: Math.round(C.comerciante || 0), elite: Math.round(C.elite || 0) };
  const classeSoma = cls.operario + cls.tecnico + cls.militar + cls.comerciante + cls.elite;
  const cap = housingCapNow();
  const out = {
    populacao,
    piramide: pir,
    classes: cls, classeSoma,
    trabalho: { disponivel: Math.round((G.labor && G.labor.total) || 0), empregado: Math.round((G.labor && G.labor.used) || 0), ocioso: Math.round((G.labor && G.labor.idle) || 0) },
    moradia: { capacidade: cap, sem_teto: Math.max(0, populacao - cap) },
    contingente: { dependentes: Math.round(P.dependents || 0), desamparados: Math.round(P.unsupported || 0), veteranos: Math.round(P.veterans || 0), feridos: Math.round(P.wounded || 0), presos: Math.round(P.prisoners || 0) },
    amostra: { agentes: amostra, peso: W, cobertura: Math.round(amostra * W) },
    avisos: [],
  };
  if (pir.adultos > 10 && Math.abs(classeSoma - pir.adultos) > pir.adultos * 0.15) out.avisos.push(`classes somam ${classeSoma} de ${pir.adultos} adultos (é estimativa por emprego, não um recenseamento exato)`);
  if (amostra > 0 && Math.abs(amostra * W - populacao) > populacao * 0.25) out.avisos.push(`a amostra de moradores cobre ${Math.round(amostra * W)} de ${populacao} (${amostra} agentes × ${W.toFixed(1)} pessoas)`);
  if (out.trabalho.disponivel > pir.adultos + (P.prisoners || 0) + 1) out.avisos.push('força de trabalho maior que os adultos (verifique creches/prisioneiros)');
  return out;
}
