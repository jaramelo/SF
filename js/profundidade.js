'use strict';
// =====================================================================
// PROFUNDIDADE (0.7) — leis, guerra e sociedade (ver FUROS.md, itens da 0.7)
//  · leis novas: política religiosa e segurança do trabalho
//  · custos ocultos da ditadura e do trabalho forçado
//  · líderes das facções com personalidade (guerra e diplomacia)
//  · moradia por qualidade, despejo nas obras, capacidade dos serviços,
//    pirâmide etária, lazer dos moradores
//  · mais derrotas (fome, êxodo, queda do Palácio)
// Simulação determinística (rng()).
// =====================================================================
const tech = id => !!(G.research && G.research.done && G.research.done[id]);

// ---------- leis novas ----------
(function hookLaws() {
  const lm = lawMods;
  lawMods = function () {
    const m = lm.apply(this, arguments), L = G.laws;
    if (L.seguranca === 'minima') m.prod *= 1.05; else if (L.seguranca === 'rigorosa') { m.prod *= 0.94; m.morale += 2; }
    if (L.religiao === 'tolerancia') m.morale += 2; else if (L.religiao === 'oficial') { m.morale += 3; m.radical += 6; } else if (L.religiao === 'ateismo') { m.morale -= 4; m.radical += 8; }
    // pirâmide etária: só adultos trabalham (a lei de mobilização total já põe jovens na fábrica)
    if (G.demo) m.labor *= clamp(G.demo.a / 0.62, 0.6, 1.3);
    return m;
  };
})();
function relConflictMult() { const r = G.laws.religiao; return r === 'tolerancia' ? 0.5 : r === 'oficial' ? 1.5 : r === 'ateismo' ? 1.3 : 1; }
function accidentMult() { const s = G.laws.seguranca; return s === 'minima' ? 2 : s === 'rigorosa' ? 0.3 : 1; }
function lawsDay() {
  const PL = G.politics; if (!PL) return;
  const r = G.laws.religiao;
  if (r === 'oficial') PL.blocs.igreja.approval = Math.min(100, PL.blocs.igreja.approval + 0.6);
  if (r === 'ateismo') { PL.blocs.igreja.approval = Math.max(0, PL.blocs.igreja.approval - 1.2); PL.blocs.tecnocratas.approval = Math.min(100, PL.blocs.tecnocratas.approval + 0.4); }
  if (r === 'tolerancia') { G.res.money -= 6; PL.blocs.igreja.approval = Math.min(100, PL.blocs.igreja.approval + 0.2); }
  if (G.laws.seguranca === 'rigorosa') PL.blocs.sindicatos.approval = Math.min(100, PL.blocs.sindicatos.approval + 0.3);
  // trabalho forçado de prisioneiros: custo moral e diplomático
  if (G.laws.penal === 'trabalho' && (G.pop.prisoners || 0) > 20) {
    if (G.factions.hanse) G.factions.hanse.rel -= 0.08; if (G.factions.comuna) G.factions.comuna.rel -= 0.05;
    if (G.laws.regime === 'democracia') G.soc.approval -= 0.25;
    if ((G.evCd.forcado || 0) <= G.time) { G.evCd.forcado = G.time + 25; log(`Campos de trabalho: ${G.pop.prisoners} prisioneiros nas obras e minas. Nova Hanse e a Comuna denunciam a prática.`, 'event'); }
  }
  // custos ocultos da ditadura: medo, fuga de cérebros, sabotagem silenciosa, corrupção que cresce
  const A = authIndex();
  if (A >= 1) {
    G.soc.corruption = Math.min(100, G.soc.corruption + 0.04 * A);
    if (rng() < 0.06 * A && G.pop.engineers > 5) { const n = 1 + Math.floor(rng() * 3); G.pop.engineers -= n; if (rng() < 0.4) log(`Fuga de cérebros: ${n} engenheiros cruzaram a fronteira à noite. O medo fala mais alto.`, 'bad'); }
    if (rng() < 0.04 * A * (tech('contraespionagem') ? 0.4 : 1)) {
      const fac = G.buildings.filter(b => b.built && B[b.type].out && B[b.type].workers);
      if (fac.length) { const b = pick(fac); b.condition = Math.max(5, (b.condition || 100) - 15); log(`Sabotagem silenciosa em ${B[b.type].name}: peças "perdidas", máquinas mal reguladas. Ninguém viu nada.`, 'bad'); }
    }
  }
}
function authIndex() { const L = G.laws; return (L.regime === 'junta' || L.regime === 'corporativo' ? 1 : 0) + (L.penal === 'sumario' ? 1 : 0) + (L.jornada === 'total' ? 0.5 : 0) + (L.fiscal === 'confisco' ? 1 : 0) + (L.religiao === 'ateismo' ? 0.5 : 0) + (G.secretPolice || (G.laws.policia === 'secreta') ? 0.5 : 0); }

// ---------- líderes das facções ----------
const LEADER_TRAITS = { belicoso: 'Belicoso', mercador: 'Mercador', paranoico: 'Paranoico', pragmatico: 'Pragmático', ganancioso: 'Ganancioso', fanatico: 'Fanático' };
const LEADER_TITLE = { krivoy: 'General', rionegro: 'Patrão', hanse: 'Burgomestre', comuna: 'Profeta', bandos: 'Chefe', tribos: 'Khan', gangues: 'Chefão', pmc: 'Diretor' };
function makeLeader(f) { const tr = Object.keys(LEADER_TRAITS); const t1 = pick(tr); let t2 = pick(tr); if (t2 === t1) t2 = null; return { name: pick(FIRST) + ' ' + pick(LAST), title: LEADER_TITLE[f] || 'Líder', traits: [t1, t2].filter(Boolean), since: G.time }; }
function leader(f) { G.leaders = G.leaders || {}; return G.leaders[f] || (G.leaders[f] = makeLeader(f)); }
function hasTrait(f, t) { return leader(f).traits.includes(t); }
function leadersDay() {
  for (const f of FAC_IDS) {
    if (!G.factions[f] || (G.region && G.region.fac[f] && G.region.fac[f].collapsed)) continue;
    const Lf = leader(f);
    if (hasTrait(f, 'belicoso')) G.factions[f].rel -= 0.15;
    if (hasTrait(f, 'pragmatico')) G.factions[f].rel += (0 - G.factions[f].rel) * 0.01;
    // política interna: golpes e sucessões nas facções vizinhas
    if (G.time - Lf.since > 40 && rng() < 0.012) {
      const old = Lf.name, nl = G.leaders[f] = makeLeader(f);
      G.factions[f].rel += rng() < 0.5 ? 10 : -10;
      if (G.region) rNews(`${FACTIONS[f].short}: ${old} foi deposto. Assume ${nl.title} ${nl.name} (${nl.traits.map(t => LEADER_TRAITS[t]).join(', ')}).`, 'event');
    }
    // exigência de tributo de líderes gananciosos e fortes
    if (hasTrait(f, 'ganancioso') && G.factions[f].strength > 1 && rng() < 0.01 && !G.activeEvent && (G.evCd['trib' + f] || 0) <= G.time) {
      G.evCd['trib' + f] = G.time + 40; const q = 600 + Math.round(G.time * 10);
      showEvent({ title: `${Lf.title} ${Lf.name} exige tributo`, text: `${FACTIONS[f].name} manda um emissário: ${q}₴ ou "as estradas ficarão perigosas".`, options: [
        { label: `Pagar ${q}₴`, desc: 'Trégua de 30 dias com essa facção.', fx: () => { G.res.money -= q; G.factions[f].tribute = G.time + 30; G.factions[f].rel += 10; } },
        { label: 'Recusar', desc: 'Relação −20; ataque provável.', fx: () => { G.factions[f].rel -= 20; G.forceRaid = f; G.nextRaidDay = Math.min(G.nextRaidDay, G.time + 3); } },
      ] });
    }
  }
}
(function hookLeaders() {
  // mercadores vendem mais barato e pagam melhor
  if (typeof tradePrice === 'function') { const tp = tradePrice; tradePrice = function (fid, res, buying) { const p = tp.apply(this, arguments); if (p == null || !G.leaders || !G.leaders[fid]) return p; return hasTrait(fid, 'mercador') ? p * (buying ? 0.9 : 1.1) : hasTrait(fid, 'ganancioso') ? p * (buying ? 1.1 : 0.9) : p; }; }
  // pragmáticos aceitam tratados com mais facilidade; paranoicos e fanáticos com menos
  if (typeof proposeTreaty === 'function') { const pt = proposeTreaty; proposeTreaty = function (fid, type) { const d = hasTrait(fid, 'pragmatico') ? 15 : hasTrait(fid, 'paranoico') || hasTrait(fid, 'fanatico') ? -15 : 0; G.factions[fid].rel += d; const r = pt.apply(this, arguments); G.factions[fid].rel -= d; return r; }; }
})();

// ---------- moradia por qualidade ----------
// Quem pode escolhe: os moradores ocupam primeiro as moradias melhores (satisfação, conservação);
// favelas e barracos ficam com quem sobra. Na fila estatal a escolha pesa menos.
function housingQuality(b) { return (b.sat === undefined ? 50 : b.sat) * 0.7 + (b.condition === undefined ? 100 : b.condition) * 0.3 - (b.type === 'favela' ? 40 : 0); }
function housingFill(pop) {
  const homes = G.buildings.filter(b => b.built && B[b.type].housing), cap = homes.reduce((a, b) => a + B[b.type].housing * housingMult(), 0);
  const fill = Math.min(1, pop / Math.max(1, cap)), out = new Map();
  if (!homes.length) return out;
  const fila = G.laws.moradia === 'fila';
  let left = pop;
  for (const b of homes.slice().sort((a, c) => housingQuality(c) - housingQuality(a))) { const c = B[b.type].housing * housingMult(); const q = Math.min(c, left); left -= q; out.set(b.id, fila ? (q / c) * 0.5 + fill * 0.5 : q / c); }
  return out;
}
// ---------- capacidade dos serviços ----------
const SVC_CAP = { health: 3000, school: 900, school2: 1200, leisure: 2500 };
function svcCapFactor(s, kind) {
  if (!s) return 1;
  const cap = B[s.type].capacity || (kind === 'health' && B[s.type].hlevel === 1 ? 1200 : SVC_CAP[kind] || 2000);
  const load = s._loadPrev || 0; s._loadNext = (s._loadNext || 0);
  return load > cap ? Math.max(0.35, cap / load) : 1;
}
function svcLoadRotate() { for (const b of G.buildings) if (b._loadNext !== undefined) { b._loadPrev = b._loadNext; b._loadNext = 0; } }

// ---------- pirâmide etária ----------
function yearDays() { return SEASON_DAYS * 4; }
function demoDay() {
  const D = G.demo || (G.demo = { c: 0.22, a: 0.62, i: 0.16 }), pop = Math.max(1, totalPop()), Y = yearDays();
  const homes = G.cov && G.cov.housingCap ? clamp(G.cov.housingCap / pop, 0.3, 1.2) : 1;
  const vacancy = G.cov && G.cov.housingCap ? clamp((G.cov.housingCap - pop) / Math.max(1, pop), 0, 0.6) : 0; // espaço por família: casa vaga puxa natalidade
  const birthsPerYear = 0.018 * clamp(G.soc.health / 60, 0.4, 1.3) * clamp(G.soc.morale / 50, 0.4, 1.4) * homes * (0.7 + vacancy * 1.1) * (G.laws.jornada === 'j8' ? 1.1 : 0.9) * ((G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio) < 0.9 ? 0.3 : 1);
  const births = pop * D.a * birthsPerYear * 2 / Y; // ~por adulto
  const deaths = pop * D.i * 0.06 / Y * (G.soc.health < 40 ? 1.6 : 1);
  G.demoAcc = (G.demoAcc || 0) + births; const nb = Math.floor(G.demoAcc); G.demoAcc -= nb;
  G.deathAcc = (G.deathAcc || 0) + deaths; const nd = Math.floor(G.deathAcc); G.deathAcc -= nd;
  if (nb) G.pop.commoners += nb;
  const p2 = Math.max(1, totalPop());
  let c = D.c * pop + nb, a = D.a * pop, i = Math.max(0, D.i * pop - nd);
  const grow = c / (15 * Y), age = a / (45 * Y); c -= grow; a += grow - age; i += age;
  const tot = Math.max(1, c + a + i); D.c = c / tot; D.a = a / tot; D.i = i / tot;
  if (nd) killPop(nd);
  G.hist.births = (G.hist.births || 0) + nb;
  // idosos sem pensão pesam na moral
  if (D.i > 0.18 && !G.pensions) G.soc.morale = Math.max(0, G.soc.morale - 0.15);
}

// ---------- mais derrotas ----------
function defeatsDay() {
  const pop = totalPop(); G.hist.peakPop = Math.max(G.hist.peakPop || 0, pop);
  if (G.time > 10 && pop < Math.max(60, G.hist.peakPop * 0.1)) return gameOver(`Êxodo: a cidade se esvaziou (${Math.round(pop)} moradores de um pico de ${Math.round(G.hist.peakPop)}). Os últimos partiram levando o que podiam carregar.`);
  if ((G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio) < 0.3) { G.famineDays = (G.famineDays || 0) + 1; if (G.famineDays === 5) log('FOME GENERALIZADA: em 12 dias de fome a cidade entra em colapso.', 'bad'); if (G.famineDays >= 12) return gameOver('Colapso pela fome: depois de doze dias sem comida, o povo saqueou os armazéns e o Estado deixou de existir.'); }
  else G.famineDays = 0;
  if (G.mode !== 'pvp' && !G.buildings.some(b => b.type === 'prefeitura' && !b.owner)) return gameOver('O Palácio caiu: sem sede de governo, a Cidade-Estado se desfez.');
}

// ---------- lazer dos moradores ----------
// cada morador adota um lugar de lazer ou culto perto de casa (templos fecham sob ateísmo de Estado)
function assignLeisure() {
  for (const a of G.agents) {
    a.leis = 0; const h = bById(a.home); if (!h) continue;
    const s = svcNear(h, s => (B[s.type].leisure || (B[s.type].faith && G.laws.religiao !== 'ateismo')) && (!B[s.type].workers || (s.staff || 0) > 0.2), 45);
    if (s) a.leis = s.id;
  }
}
function leisureDay() { if (!G.agents) return; for (const a of G.agents) if (a.leis) a.griev = Math.max(0, a.griev - 0.6); }

// ---------- integração ----------
(function hookSociety() {
  const as = assignServices; assignServices = function () { const r = as.apply(this, arguments); assignLeisure(); return r; };
  // despejo durante a reforma de um prédio de zona
  const rz = replaceZoned;
  replaceZoned = function (b, type, anchor, built) {
    const res = b.residents || 0, nb = rz.apply(this, arguments);
    if (nb && !built && res > 5 && B[b.type].housing) { if (rng() < 0.3) log(`Reforma: ${Math.round(res)} moradores despejados enquanto ${B[type].name} é construído.`, 'event'); }
    return nb;
  };
})();
registerSystem({ name: 'profundidade_dia', phase: 'day', order: 17, fn: () => { if (!G.laws.religiao) G.laws.religiao = 'laico'; if (!G.laws.seguranca) G.laws.seguranca = 'normas'; lawsDay(); demoDay(); leadersDay(); leisureDay(); if (!G.testFast || G.allowDefeats) defeatsDay(); } });
registerSystem({ name: 'servicos_carga', phase: 'hour', order: 14, fn: svcLoadRotate });
