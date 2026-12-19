'use strict';
// =====================================================================
// CLASSES SOCIAIS & DEPENDENTES (0.13): a classe vem do emprego;
// baixas de soldados deixam dependentes desamparados (auxílio em lei);
// desigualdade medida todo dia; deserção sem soldo; soldo em espécie.
// Simulação determinística (rng()); desenho em classes_ui.js.
// =====================================================================

function ensureClasses() {
  const P = G.pop;
  if (P.elite === undefined) P.elite = 0;
  if (P.dependents === undefined) P.dependents = 0;
  if (P.unsupported === undefined) P.unsupported = 0;
  if (G.laws.assistencia === undefined) G.laws.assistencia = 'nenhuma';
  if (G.laws.soldo === undefined) G.laws.soldo = 'dinheiro';
  if (!G.classes) G.classes = { operario: 0, tecnico: 0, militar: 0, comerciante: 0, elite: 0, dependentes: 0 };
  if (G.ineq === undefined) G.ineq = 0;
}

// baixa de soldado deixa dependentes sem provedor no mesmo lar
(function hookCasualties() {
  const sc = soldierCasualties;
  soldierCasualties = function (n, cause) {
    const r = sc.apply(this, arguments);
    if (typeof G !== 'undefined' && G && G.pop) G.pop.unsupported = (G.pop.unsupported || 0) + Math.round(n * 0.3);
    return r;
  };
})();

function classesDay() {
  ensureClasses();
  const P = G.pop, s = G.soc;

  // dependentes = crianças + idosos da pirâmide (G.demo): parte da população, não gente a mais
  const D = G.demo || { c: 0.22, a: 0.62, i: 0.16 };
  P.dependents = Math.round(totalPop() * (D.c + D.i));

  // desamparados: famílias de soldados mortos, já contadas nos commoners; crescem e saem dessa condição
  P.unsupported = Math.min(P.unsupported || 0, P.commoners);
  if (P.unsupported > 0) {
    const grown = Math.floor(P.unsupported * 0.04);
    if (grown > 0) P.unsupported -= grown;
    const law = G.laws.assistencia;
    if (law === 'ampla' || law === 'minima') {
      const per = law === 'ampla' ? 0.03 : 0.015;
      const fed = Math.min(P.unsupported, per > 0 ? Math.floor(G.res.food / per) : 0);
      if (fed > 0) {
        G.res.food -= fed * per;
        P.unsupported -= fed;
        if (fed >= 20) s.morale = clamp(s.morale + 0.4, 0, 100);
      }
    } else {
      const gone = Math.floor(P.unsupported * 0.05);
      const died = Math.floor(P.unsupported * 0.02);
      P.unsupported -= gone + died; removePop(gone); killPop(died);
      if (died >= 10) { log(`${died} dependentes sem provedor morreram sem auxílio.`, 'bad'); }
      else if (gone >= 30) log(`${gone} famílias desamparadas partiram para cidades rivais.`, 'bad');
    }
  }

  // soldo em espécie: consome comida/bens; se faltar, a tropa se ressente (deserção abaixo)
  G._soldoFalha = false;
  if (G.laws.soldo === 'especie' && G.laws.moeda !== 'vales') {
    const soldiers = soldierCount();
    const needF = soldiers * 0.02, needG = soldiers * 0.008;
    if (soldiers > 0 && G.res.food >= needF && G.res.goods >= needG) { G.res.food -= needF; G.res.goods -= needG; }
    else if (soldiers > 0) G._soldoFalha = true;
  }

  // classes pelo emprego
  let comerciante = 0;
  for (const b of G.buildings) if (b.built && B[b.type].shop) comerciante += b.staff || 0;
  for (const b of G.buildings) if (b.built && b.groundShop) comerciante += 2; // térreo comercial em bloco residencial emprega
  const militar = soldierCount();
  const tecnico = P.engineers + (P.scientists || 0);
  const operario = Math.max(0, Math.floor(P.commoners * D.a) - militar - comerciante);
  G.classes = { operario, tecnico, militar, comerciante: Math.round(comerciante), elite: P.elite || 0, dependentes: P.dependents };

  // desigualdade: concentração de renda (elite/técnicos) contra a base
  const pop = Math.max(1, totalPop());
  const incTop = (P.elite || 0) * 9 + tecnico * 2.2 + comerciante * 1.4;
  const incBase = operario * 1 + militar * 1.1 + (P.unsupported || 0) * 0.05 + 1;
  const topPopShare = ((P.elite || 0) + tecnico * 0.5) / pop;
  const topIncShare = incTop / (incTop + incBase);
  G.ineq = clamp(Math.round((topIncShare - topPopShare) * 160), 0, 100);
  if (G.ineq > 55) s.radical = clamp(s.radical + (G.ineq - 55) * 0.03, 0, 100);

  // deserção: sem dinheiro (ou sem ração do soldo em espécie), o soldado vai embora
  if (G.res.money < -300 || G._soldoFalha) {
    let deserted = 0;
    for (const u of G.units) {
      if (!u.alive || u.side !== 0 || u.kind !== 'inf' || u.merc || u.penal) continue;
      if (rng() < 0.3) {
        const d = Math.min(Math.max(0, u.men - 1), 1 + ((rng() * 3) | 0));
        if (d > 0) { u.men -= d; deserted += d; } // volta à vida civil: já mora nos commoners
      }
    }
    if (deserted >= 5) log(`Deserções: ${deserted} soldados sem soldo abandonaram as fileiras (alguns com o equipamento).`, 'bad');
  }
  // exército acima do teto com o Tesouro no vermelho: dispensa os excedentes em vez de falir
  const cap = soldierCap(), sc = soldierCount();
  if (sc > cap * 1.15 && G.res.money < 0) {
    let disp = 0;
    for (const u of G.units) {
      if (!u.alive || u.side !== 0 || u.kind !== 'inf' || u.merc || u.penal) continue;
      if (u.men > 1 && rng() < 0.5) { u.men--; disp++; }
      if (soldierCount() <= cap) break;
    }
    if (disp) log(`Desmobilização: ${disp} soldados dispensados (exército ${sc} acima do teto ${cap} e Tesouro no vermelho).`, 'event');
  }
}
registerSystem({ name: 'classes', phase: 'day', order: 58, fn: classesDay });
