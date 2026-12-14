'use strict';
// =====================================================================
// POPS DETALHADO (0.18): migração interna pelo valor do bairro,
// reabilitação de veteranos, fome localizada, rivalidade de templos e
// lazer por classe. Complementa demoDay (pirâmide, profundidade.js) e
// classes.js (classes pelo emprego) sem duplicá-los.
// =====================================================================
function ensurePops() {
  if (!G.districtScore) G.districtScore = {};
  if (!G.districtPop) G.districtPop = {};
  if (!G.districtPopD) G.districtPopD = {};
  if (G.pop.elders === undefined) G.pop.elders = 0;
}

// migração interna: quem pode escolher moradia prefere o bairro de melhor qualidade
(function hookHousingQuality() {
  const hq0 = housingQuality;
  housingQuality = function (b) {
    let q = hq0.apply(this, arguments);
    ensurePops();
    if (!G.dgrid) return q;
    const id = districtOf(b), sc = id ? G.districtScore[id] : null;
    if (sc !== null && sc !== undefined) q += (sc - 50) * 0.6; // bairro melhor atrai moradores; ruim os perde
    return q;
  };
})();

function popsDayDetail() {
  ensurePops();
  const P = G.pop;
  // idosos vêm da pirâmide agregada (demoDay)
  P.elders = Math.round(((G.demo ? G.demo.i : 0) || 0) * totalPop());
  // reabilitação: clínicas devolvem veteranos ao trabalho aos poucos
  if (G.cov && G.cov.clinics > 0 && P.veterans > 0) {
    const n = Math.min(P.veterans, Math.max(1, Math.floor(P.veterans * 0.02 + G.cov.clinics * 0.1)));
    P.veterans -= n; P.commoners += n;
    if (rng() < 0.2) log(`${n} veterano(s) reabilitado(s) voltaram ao trabalho.`, 'good');
  }
  // templos rivais no mesmo distrito corroem a coesão
  let rival = 0; for (const id in G.districtNeeds || {}) if ((G.districtNeeds[id].faiths || 0) >= 2) rival++;
  if (rival) G.soc.cohesion = clamp(G.soc.cohesion - 0.03 * rival, 0, 100);
  // lazer por classe: operários precisam do lazer popular; elite já é cobrada em districtNeedsDay
  const hasWorkerLeisure = G.buildings.some(b => b.built && ['bar', 'estadio', 'cinema', 'clube', 'parque', 'cantina'].includes(b.type));
  if (!hasWorkerLeisure && totalPop() > 300) G.soc.morale = clamp(G.soc.morale - 0.2, 0, 100);
  // fome localizada + migração por distrito
  const DS = typeof districtStats === 'function' ? districtStats() : {};
  const fr = G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio;
  for (const id in DS) {
    const st = DS[id] || {}, prev = G.districtPop[id] !== undefined ? G.districtPop[id] : (st.pop || 0);
    G.districtPopD[id] = (st.pop || 0) - prev;
    G.districtPop[id] = st.pop || 0;
    const nd = (G.districtNeeds || {})[id]; if (!nd) continue;
    nd.starving = nd.food < 0.4 && fr < 0.9; // sem loja E armazém curto: fome no bairro
    if (nd.starving) {
      const n = Math.floor((st.pop || 0) * 0.0008);
      if (n > 0) { G.pop.commoners = Math.max(0, G.pop.commoners - n); G.dayStats.deaths += n; G.hist.deaths7 += n; }
      nd.starveDays = (nd.starveDays || 0) + 1;
      if (nd.starveDays === 3) log(`FOME LOCALIZADA no ${(G.districts.find(d => d.id === +id) || {}).name || 'distrito'}: sem loja e com o armazém curto, moradores definham.`, 'bad');
    } else nd.starveDays = 0;
    if (G.districtPopD[id] < -(st.pop || 0) * 0.05 && (G._migLogCd || 0) < G.time) {
      G._migLogCd = G.time + 10;
      log(`Moradores deixam o ${(G.districts.find(d => d.id === +id) || {}).name || 'distrito'} em busca de bairros melhores (${Math.round(G.districtPopD[id])}).`, 'event');
    }
  }
  // marca os prédios famintos (o desgaste fica no popsHour) e propaga o calor desligado do distrito a prédios novos
  for (const b of G.buildings) {
    if (!b.built) continue;
    if (G.dgrid && G.heatOffDistricts) { const h = G.heatOffDistricts[districtOf(b)]; if (h !== undefined) b.heatOff = !!h; }
    if (!B[b.type].housing) continue;
    const nd = G.dgrid ? (G.districtNeeds || {})[districtOf(b)] : null;
    b.starved = !!(nd && nd.starving);
  }
}
// cada hora, o bairro faminto perde satisfação contínua (a suavização do needsHour puxaria de volta)
function popsHour() {
  for (const b of G.buildings) if (b.built && b.starved) b.sat = Math.max(0, (b.sat === undefined ? 50 : b.sat) - 3);
}
registerSystem({ name: 'pops_detalhe', phase: 'day', order: 67, fn: popsDayDetail });
registerSystem({ name: 'pops_fome', phase: 'hour', order: 16, fn: popsHour });
