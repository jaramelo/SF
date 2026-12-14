'use strict';
// =====================================================================
// POR QUÊ (0.25) — interface: cada indicador do topo ganha as causas
// (o que puxou o número), e uma convenção única de formato/paleta para
// os painéis novos: pessoas inteiras, toneladas, dinheiro com ₴, %.
// =====================================================================
const SEM = { bom: '#8fbf6a', ruim: '#d9533b', atencao: '#d9b23b', info: '#9fd3ff', dinheiro: '#ffd27a', gente: '#cfd6dc', elite: '#e0c060' };
function fP(n) { return Math.round(n || 0).toLocaleString('pt-BR'); }            // pessoas
function fT(n, d) { return (n || 0).toFixed(d === undefined ? 1 : d) + ' t'; }     // toneladas
function fM(n) { return Math.round(n || 0).toLocaleString('pt-BR') + '₴'; }       // dinheiro
function fPc(n) { return Math.round((n || 0) * 100) + '%'; }                      // fração 0..1

const WHY = {
  'Tesouro': () => { const lb = G.lastBudget || {}; const gasto = (lb.upkeep || 0) + (lb.services || 0) + (lb.pensions || 0); return `Ontem: impostos ${fM(lb.tax)} · gastos ${fM(gasto)}${G.loanBal > 0 ? ' · dívida ' + fM(G.loanBal) : ''}.`; },
  'População': () => `Sem-teto ${fP(Math.max(0, totalPop() - (typeof housingCapNow === 'function' ? housingCapNow() : ((G.cov && G.cov.housingCap) || 0))))} · moral ${Math.round(G.soc.morale)} · ociosos ${fP((G.labor && G.labor.idle) || 0)}.`,
  'Empregos': () => `Ociosos ${fP((G.labor && G.labor.idle) || 0)} · de ônibus ${fP((G.labor && G.labor.bus) || 0)} · inalcançáveis ${fP((G.labor && G.labor.unreach) || 0)}.`,
  'Energia MW': () => { const pw = G.power || {}; return `Redes ${pw.grids || 0}${pw.unconnected ? ' · ' + pw.unconnected + ' prédios fora da rede' : ''} · ${Math.round((pw.ratio || 0) * 100)}% atendido.`; },
  'Aquecimento': () => { const mor = G.buildings.filter(b => b.built && B[b.type].housing); const sem = mor.filter(b => b.heatOff ? false : !b.heated).length; return `${sem} de ${mor.length} moradias sem calor${(G.heatOffDistricts && Object.keys(G.heatOffDistricts).some(k => G.heatOffDistricts[k])) ? ' (algum distrito com calor desligado)' : ''}.`; },
  'Comida': () => `Ração ${G.ration || 1}× · distribuição do dia ${Math.round((G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio) * 100)}% · moradores famintos ${fP(G.hungryHomeless || 0)}.`,
  'Satisfação': () => {
    let sum = {}, n = 0;
    for (const b of G.buildings) if (b.built && B[b.type].housing && b.needs) { for (const k in b.needs) sum[k] = (sum[k] || 0) + b.needs[k]; n++; }
    const py = G.demo || {};
    const base = `Moral ${Math.round(G.soc.morale)} · saúde ${Math.round(G.soc.health)}`;
    if (!n) return base + '.';
    const pior = Object.entries(sum).map(([k, v]) => [k, v / n]).sort((a, b) => a[1] - b[1]).slice(0, 2);
    return base + ` · pior: ${pior.map(([k, v]) => (typeof NEED_NAME !== 'undefined' && NEED_NAME[k] ? NEED_NAME[k] : k) + ' ' + Math.round(v * 100) + '%').join(', ')}.`;
  },
};

let whyAt = 0;
(function hookWhy() {
  if (typeof updateUI !== 'function') return;
  const u0 = updateUI;
  updateUI = function (dt) {
    const r = u0.apply(this, arguments);
    try {
      const now = performance.now(); if (now - whyAt < 1000) return r; whyAt = now;
      document.querySelectorAll('#stats .pill').forEach(el => {
        const lab = el.querySelector('small'); if (!lab) return;
        const key = Object.keys(WHY).find(k => lab.textContent.indexOf(k) === 0);
        if (!key) return;
        const extra = WHY[key]();
        if (extra && el.title.indexOf(extra) < 0) el.title = el.title + '\n' + extra;
      });
    } catch (e) { /* dica nunca quebra */ }
    return r;
  };
})();
