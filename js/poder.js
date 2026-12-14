'use strict';
// =====================================================================
// PODER (0.6): eleições disputadas, golpes e revoluções jogáveis,
// mais eventos com escolhas, personagens com histórias e conquista
// regional detalhada (cerco, ocupação, guerrilha, reforços).
// Simulação determinística: usa rng(). A interface fica em poder_ui.js.
// =====================================================================

// ---------- ELEIÇÕES ----------
const ELECTION_EVERY = 60, CAMPAIGN_DAYS = 10;
function electionPoll() {
  const PL = G.politics; let wp = 0, ws = 0;
  if (PL) for (const b in PL.blocs) { const s = PL.blocs[b]; wp += s.power; ws += s.power * s.approval; }
  const blocs = wp ? ws / wp : 50, E = G.election;
  return clamp(G.soc.approval * 0.6 + blocs * 0.4 + (G.soc.morale - 50) * 0.1 + (E ? E.bonus : 0), 0, 100);
}
// chamado pelo balanço diário (world.js) quando o regime é democrático
function electionTick() {
  const left = ELECTION_EVERY - (G.time - G.lastElection);
  if (left <= CAMPAIGN_DAYS && !G.election) {
    let opp = 'sindicatos', worst = 1e9;
    if (G.politics) for (const b in G.politics.blocs) { const s = G.politics.blocs[b], score = s.approval - s.power * 0.5; if (score < worst) { worst = score; opp = b; } }
    G.election = { day: G.lastElection + ELECTION_EVERY, bonus: 0, opp, oppName: pick(FIRST) + ' ' + pick(LAST), used: {}, fraud: 0, promises: [], debate: false };
    log(`CAMPANHA ELEITORAL: eleição em ${Math.round(left)} dias contra ${G.election.oppName} (${DATA.blocs[opp].name}). Pesquisa: ${electionPoll().toFixed(0)}%. Ações no Gabinete (K).`, 'event');
    if (typeof uiAlert === 'function') uiAlert('CAMPANHA ELEITORAL');
  }
  const E = G.election;
  if (E) {
    E.bonus *= 0.96; // efeito de campanha esmaece
    if (!E.debate && left <= 4 && !G.activeEvent) { E.debate = true; debateEvent(); }
    if (left <= 0) electionDay();
  }
  // promessas de campanha vencidas
  for (const p of (G.campaignPromises || []).slice()) {
    if (G.buildings.some(b => b.built && b.type === p.type && (b.builtAt || 0) >= p.t0)) { G.soc.approval += 6; log(`Promessa cumprida: ${B[p.type].name} inaugurado(a). (+6 aprovação)`, 'good'); G.campaignPromises.splice(G.campaignPromises.indexOf(p), 1); }
    else if (G.time > p.until) { G.soc.approval -= 15; log(`Promessa de campanha quebrada (${B[p.type].name}): −15 aprovação.`, 'bad'); G.campaignPromises.splice(G.campaignPromises.indexOf(p), 1); }
  }
}
function electionDay() {
  const E = G.election, poll = electionPoll(), result = clamp(poll + rnd(-4, 4) + E.fraud, 0, 100);
  G.lastElection = G.time; G.election = null;
  G.hist.elections = (G.hist.elections || 0) + 1;
  if (result >= 50) {
    G.soc.morale += 4; G.soc.approval += 3;
    log(`ELEIÇÕES: reeleito com ${result.toFixed(0)}% dos votos contra ${E.oppName}.${E.fraud ? ' (A fraude ajudou.)' : ''}`, 'good');
    return { won: true, result };
  }
  showEvent({
    title: 'Derrota nas Urnas',
    text: `A apuração dá ${result.toFixed(0)}% para você e ${(100 - result).toFixed(0)}% para ${E.oppName}, apoiado por ${DATA.blocs[E.opp].name}. O Conselho aguarda o seu pronunciamento.`,
    options: [
      { label: 'Reconhecer a derrota', desc: 'Fim do seu governo (fim de jogo honroso).', fx: () => gameOver(`Derrota eleitoral: ${result.toFixed(0)}% contra ${E.oppName}. Você entregou o Palácio de forma pacífica.`) },
      { label: 'Exigir recontagem (500₴)', desc: '30% de chance de reverter; se falhar, sai desmoralizado mas pode tentar o autogolpe.', fx: () => { G.res.money -= 500; if (rng() < 0.3 + (E.fraud ? 0.2 : 0)) { G.soc.approval -= 5; log('A recontagem reverteu o resultado. Reeleito por margem estreita.', 'event'); } else showEvent(autogolpeEvent(result, E)); } },
      { label: 'Ignorar o resultado (autogolpe)', desc: 'A democracia acaba: Junta Militar, radicalização e risco de revolução.', fx: () => selfCoup('eleição') },
    ],
  });
  return { won: false, result };
}
function autogolpeEvent(result, E) {
  return { title: 'A Recontagem Confirmou', text: `Mesmo recontados, os votos dão a vitória a ${E.oppName}.`, options: [
    { label: 'Entregar o poder', desc: 'Fim de jogo.', fx: () => gameOver(`Derrota eleitoral confirmada na recontagem (${result.toFixed(0)}%).`) },
    { label: 'Autogolpe', desc: 'Junta Militar; revolta popular provável.', fx: () => selfCoup('eleição') },
  ] };
}
function selfCoup(why) {
  const mil = G.politics && G.politics.blocs.militares;
  G.laws.regime = 'junta'; G.lawCd = G.lawCd || {}; G.lawCd.regime = G.time + 20;
  G.soc.radical = Math.min(100, G.soc.radical + 25); G.soc.approval -= 20; G.soc.loyalty -= 10;
  G.revolt = Math.min(100, (G.revolt || 0) + 35);
  if (G.politics) { G.politics.blocs.tecnocratas.approval -= 25; G.politics.blocs.sindicatos.approval -= 15; if (mil) mil.approval += 10; }
  log(`AUTOGOLPE (${why}): o Conselho foi dissolvido e a Junta governa por decreto. As ruas fervem.`, 'bad');
  if (mil && (mil.approval < 30 || mil.power < 20)) { log('Sem apoio firme dos quartéis, parte do Exército não reconhece o autogolpe!', 'bad'); startCoup('Oficiais legalistas se recusam a obedecer.'); }
}
function campaignAction(kind) {
  const E = G.election; if (!E) return 'Não há campanha em curso.';
  const n = E.used[kind] || 0;
  switch (kind) {
    case 'comicio': if (n >= 3) return 'Já fez três comícios.'; if (G.res.money < 300) return 'Comício custa 300₴.'; G.res.money -= 300; E.bonus += 3; break;
    case 'obras': {
      if (n >= 2) return 'Já prometeu demais.';
      const opts = ['escolaPrimaria', 'hospital', 'mercado', 'caldeira'].filter(t => B[t]);
      const t = opts[n % opts.length]; (G.campaignPromises = G.campaignPromises || []).push({ type: t, t0: G.time, until: G.time + 30 });
      E.bonus += 6; log(`Promessa de campanha: construir ${B[t].name} em até 30 dias.`, 'event'); break;
    }
    case 'imprensa': if (n >= 1) return 'A imprensa já está controlada.'; E.bonus += 4; if (G.politics) G.politics.blocs.tecnocratas.approval -= 10; if (rng() < 0.25) { E.bonus -= 6; log('Jornalistas denunciam a censura: −6 na pesquisa.', 'bad'); } break;
    case 'fraude': if (n >= 1) return 'A fraude já está montada.'; if (G.res.money < 800) return 'Montar a fraude custa 800₴.'; G.res.money -= 800; E.fraud = 10; if (rng() < 0.3) { E.fraud = 0; E.bonus -= 15; G.soc.radical += 15; G.revolt = (G.revolt || 0) + 15; log('ESCÂNDALO: a fraude eleitoral vazou! Protestos nas ruas.', 'bad'); } break;
    default: return 'Ação desconhecida.';
  }
  E.used[kind] = n + 1;
  return null;
}
function debateEvent() {
  const E = G.election;
  showEvent({ title: 'O Grande Debate', text: `Rádio estatal, horário nobre. ${E.oppName} ataca seu governo pelo custo de vida e pela segurança. Como responder?`, options: [
    { label: 'Prometer empregos e salários', desc: 'Agrada sindicatos; oligarcas desconfiam.', fx: () => { E.bonus += 5; G.politics.blocs.sindicatos.approval += 8; G.politics.blocs.oligarcas.approval -= 6; } },
    { label: 'Falar de ordem e defesa', desc: 'Agrada militares e igreja; afasta tecnocratas.', fx: () => { E.bonus += 4; G.politics.blocs.militares.approval += 8; G.politics.blocs.igreja.approval += 4; G.politics.blocs.tecnocratas.approval -= 5; } },
    { label: 'Atacar o adversário pessoalmente', desc: 'Arriscado: pode virar o jogo ou afundar a campanha.', fx: () => { if (rng() < 0.5) { E.bonus += 9; log('O ataque funcionou: o adversário gaguejou ao vivo.', 'good'); } else { E.bonus -= 7; log('O ataque pegou mal: o público se solidarizou com o adversário.', 'bad'); } } },
  ] });
}

// ---------- GOLPE E REVOLUÇÃO (combate no mapa) ----------
// Rebeldes marcham para o Palácio; se o cercarem sem tropas leais por perto por ~30 s, o governo cai.
function rebelRaid(faction, n, from, extra) {
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const raid = { faction, spawned: true, internal: true, units: [], value0: 0, lost: 0, objective: pref ? pref.id : null, rebels: true };
  for (let i = 0; i < n; i++) {
    const [x, y] = from(i);
    const u = (extra && extra.veh && i < extra.veh) ? spawnVehicle(ENEMY_BP.technical, 1, x, y, { faction, raid }) : spawnInf(i % 3 === 2 ? 'regulares' : 'milicia', 1, x, y, { faction, raid, fanatic: !!(extra && extra.fanatic) });
    raid.units.push(u); raid.value0 += unitValue(u);
  }
  G.raids.push(raid);
  return raid;
}
function startCoup(reason) {
  if (G.coup || G.gameOver) return;
  const PL = G.politics, mil = PL ? PL.blocs.militares : { power: 30 };
  const bar = G.buildings.filter(b => b.built && B[b.type].barracks);
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const base = bar.length ? bar[0] : pref; if (!base) return; // no palace and no barracks: nothing to seize
  const n = clamp(Math.round(3 + mil.power / 12), 3, 10);
  // parte dos blindados do jogador passa para o lado golpista
  const defect = []; for (const u of G.units) if (u.alive && u.side === 0 && u.kind === 'veh' && rng() < clamp(0.15 + mil.power / 200, 0, 0.5)) { u.side = 1; u.faction = 'golpistas'; u.order = null; u.path = null; defect.push(u); }
  const raid = rebelRaid('golpistas', n, i => [bcx(base) + rnd(-4, 4), base.y + base.h + 1 + rnd(0, 3)], { veh: Math.min(2, Math.floor(mil.power / 30)) });
  for (const u of defect) { u.raid = raid; raid.units.push(u); raid.value0 += unitValue(u); }
  G.coup = { kind: 'golpe', raid, hold: 0, t0: G.time };
  log(`GOLPE DE ESTADO! ${reason || ''} ${raid.units.length} unidades rebeldes${defect.length ? ` (${defect.length} blindados desertaram)` : ''} marcham para o Palácio. Defenda-o com tropas leais.`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('GOLPE DE ESTADO');
}
function startRevolution() {
  if (G.coup || G.gameOver) return;
  const homes = G.buildings.filter(b => b.built && !b.owner && (B[b.type].housing || b.type === 'favela'));
  if (!homes.length && !G.buildings.length) return;
  const n = clamp(Math.round(4 + totalPop() / 600), 4, 14);
  const raid = rebelRaid('revolucionarios', n, () => { const h = homes.length ? pick(homes) : G.buildings[0]; return [bcx(h) + rnd(-3, 3), h.y + h.h + rnd(0.5, 2)]; }, { fanatic: G.soc.radical > 70 });
  G.coup = { kind: 'revolucao', raid, hold: 0, t0: G.time };
  log(`REVOLUÇÃO! ${raid.units.length} grupos armados saem dos bairros rumo ao Palácio. Reprima ou negocie antes que cerquem o governo.`, 'bad');
  if (typeof uiAlert === 'function') uiAlert('REVOLUÇÃO');
}
// verificação contínua do cerco ao Palácio
function coupFrame(dt) {
  const C = G.coup; if (!C) return;
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); if (!pref) return;
  const px = bcx(pref), py = bcy(pref);
  const rebels = C.raid.units.filter(u => u.alive && !u.gone);
  if (!rebels.length) return endCoup(true);
  const near = rebels.filter(u => dist(u.x, u.y, px, py) < 5).length;
  const loyal = G.units.some(u => u.alive && u.side === 0 && dist(u.x, u.y, px, py) < 7);
  if (near && !loyal) { C.hold += dt; if (C.hold > 30) { endCoup(false); } }
  else C.hold = Math.max(0, C.hold - dt * 0.5);
}
function endCoup(crushed) {
  const C = G.coup; G.coup = null;
  if (!crushed) { gameOver(C.kind === 'golpe' ? 'Golpe consumado: os rebeldes cercaram o Palácio e o Alto Comando assumiu o poder.' : 'A Revolução tomou o Palácio. O povo em armas proclamou um novo governo.'); return; }
  for (const u of C.raid.units) if (u.alive) { u.alive = false; u.gone = true; }
  if (C.kind === 'golpe') {
    if (G.politics) { G.politics.coupRisk = 0; G.politics.blocs.militares.power = Math.max(5, G.politics.blocs.militares.power - 25); G.politics.blocs.militares.approval = 40; }
    G.soc.loyalty = Math.min(100, G.soc.loyalty + 15);
    log('O golpe fracassou. Os oficiais rebeldes foram presos; o Exército jura lealdade ao governo.', 'good');
  } else {
    G.revolt = 0; G.soc.radical = Math.max(0, G.soc.radical - 30); G.soc.morale = Math.max(0, G.soc.morale - 10); G.soc.approval -= 10;
    log('A revolução foi esmagada. A ordem voltou às ruas — a um custo que ninguém esquecerá.', 'event');
  }
}
// pressão revolucionária diária
function revoltDay() {
  const s = G.soc;
  const push = (s.radical - 45) * 0.06 + (45 - s.morale) * 0.05 + ((s.despair || 0) - 50) * 0.03 + ((G.lastFoodRatio === undefined ? 1 : G.lastFoodRatio) < 0.8 ? 3 : 0) + (G.laws.regime === 'democracia' ? -1 : 0.3);
  G.revolt = clamp((G.revolt || 0) * 0.97 + push, 0, 100);
  if (G.revolt > 80 && !G.coup && !G.activeEvent && (G.evCd.revolucao || 0) <= G.time) {
    G.evCd.revolucao = G.time + 25;
    showEvent({ title: 'O Povo nas Ruas', text: `Barricadas nos bairros operários. Comitês armados exigem uma nova Constituição. Pressão revolucionária: ${Math.round(G.revolt)}%.`, options: [
      { label: 'Reprimir', desc: 'Combate urbano contra os revoltosos.', fx: () => startRevolution() },
      { label: 'Convocar Assembleia Constituinte', desc: 'Você escolhe o novo regime; perde parte do poder, mas a pressão some.', fx: () => showEvent(constituentEvent()) },
      { label: 'Abdicar', desc: 'Fim de jogo.', fx: () => gameOver('Você abdicou diante da revolução.') },
    ] });
  }
}
function constituentEvent() {
  const opt = (reg, label, desc, fx) => ({ label, desc, fx: () => { G.laws.regime = reg; G.revolt = 0; G.soc.radical = Math.max(0, G.soc.radical - 35); G.soc.morale += 10; G.politics.coupRisk = 0; if (reg === 'democracia') G.lastElection = G.time; fx && fx(); log(`A Assembleia Constituinte proclamou: ${DATA.laws.regime.opts[reg].name}.`, 'event'); } });
  return { title: 'Assembleia Constituinte', text: 'Os delegados dos bairros, sindicatos, quartéis e templos votam o novo regime. Seu grupo consegue inclinar a votação.', options: [
    opt('democracia', 'República democrática', 'Eleições a cada 60 dias; sindicatos e tecnocratas satisfeitos.', () => { G.politics.blocs.sindicatos.approval += 15; G.politics.blocs.tecnocratas.approval += 15; G.politics.blocs.militares.approval -= 10; }),
    opt('comuna', 'Comuna de conselhos operários', 'Racionamento igualitário; oligarcas perdem tudo.', () => { G.politics.blocs.sindicatos.approval += 25; G.politics.blocs.oligarcas.approval -= 30; if (G.res.money > 0) G.res.money *= 0.7; }),
    opt('tecnocracia', 'Diretório técnico', 'Engenheiros no comando; operários desconfiados.', () => { G.politics.blocs.tecnocratas.approval += 25; G.soc.morale -= 5; }),
  ] };
}

// ---------- NOVOS EVENTOS ----------
const NEW_EVENTS = [
  { id: 'smog_protesto', cd: 30, check: () => (G.pollExpo || 0) > 0.25 && rng() < 0.3, make: () => {
    const worst = G.buildings.filter(b => b.built && typeof pollEmission === 'function' && pollEmission(b, B[b.type]) > 4).sort((a, b) => pollEmission(b, B[b.type]) - pollEmission(a, B[b.type]))[0];
    return { title: 'Mães Contra o Smog', text: `Centenas de mulheres marcham com os filhos tossindo até o Palácio. Exigem medidas contra ${worst ? B[worst.type].name : 'as chaminés'}.`, options: [
      { label: 'Instalar filtros (30 t aço, 800₴)', desc: 'A usina passa a poluir metade.', fx: () => { G.res.steel -= 30; G.res.money -= 800; if (worst) worst.filter = true; G.soc.morale += 5; G.soc.approval += 5; } },
      { label: 'Reduzir a produção pela metade', desc: 'Prioridade baixa no prédio mais sujo.', fx: () => { if (worst) worst.priority = 1; G.soc.approval += 3; } },
      { label: 'Dispersar a marcha', desc: 'Moral e aprovação despencam; a igreja condena.', fx: () => { G.soc.morale -= 8; G.soc.approval -= 10; G.soc.radical += 8; if (G.politics) G.politics.blocs.igreja.approval -= 10; } },
    ] };
  } },
  { id: 'desertor', cd: 45, check: () => G.time > 20 && rng() < 0.025 && ['krivoy', 'hanse'].some(f => G.factions[f] && G.factions[f].rel < 0), make: () => {
    const f = G.factions.krivoy.rel < 0 ? 'krivoy' : 'hanse', bp = f === 'krivoy' ? 'krivoyTank' : 'hanseWalker';
    return { title: 'Um General Desertor', text: `Um coronel de ${FACTIONS[f].short} cruzou a fronteira à noite com seu ${ENEMY_BP[bp].name} e pede asilo. Ele conhece os planos de ataque de sua antiga junta.`, options: [
      { label: 'Conceder asilo e incorporar o blindado', desc: `Ganha o veículo; ${FACTIONS[f].short} −20 relação.`, fx: () => { const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); const u = spawnVehicle(ENEMY_BP[bp], 0, pref.x + 4, pref.y + pref.h + 3); u.name = ENEMY_BP[bp].name + ' (desertor)'; G.factions[f].rel -= 20; G.cov.sigint = Math.max(G.cov.sigint || 0, 1); } },
      { label: 'Devolvê-lo à fronteira', desc: `${FACTIONS[f].short} +15 relação; os militares acham covardia.`, fx: () => { G.factions[f].rel += 15; if (G.politics) G.politics.blocs.militares.approval -= 6; } },
      { label: 'Interrogar e prender', desc: 'Revela a força deles; o tanque vira sucata (+20 t aço).', fx: () => { G.res.steel += 20; G.factions[f].rel -= 8; } },
    ] };
  } },
  { id: 'jornalista', cd: 40, check: () => G.time > 15 && rng() < 0.03, make: () => ({ title: 'Um Jornalista Estrangeiro', text: 'Um repórter do Porto Livre de Nova Hanse quer percorrer os bairros e as fábricas para uma reportagem sobre a "cidade de ferro".', options: [
    { label: 'Liberar o acesso', desc: G.soc.morale > 50 ? 'A cidade está apresentável: Hanse +10.' : 'Ele verá a miséria: aprovação −5, Hanse +5.', fx: () => { if (G.soc.morale > 50) G.factions.hanse.rel += 10; else { G.soc.approval -= 5; G.factions.hanse.rel += 5; } } },
    { label: 'Visita guiada e controlada', desc: 'Propaganda: moral +3, tecnocratas desconfiam.', fx: () => { G.soc.morale += 3; if (G.politics) G.politics.blocs.tecnocratas.approval -= 4; } },
    { label: 'Expulsá-lo', desc: 'Hanse −10.', fx: () => { G.factions.hanse.rel -= 10; } },
  ] }) },
  { id: 'sabotagem', cd: 35, check: () => G.time > 25 && rng() < 0.02 && G.buildings.some(b => b.built && B[b.type].gen && B[b.type].in), make: () => {
    const p = G.buildings.find(b => b.built && B[b.type].gen && B[b.type].in);
    return { title: 'Sabotagem na Usina', text: `Uma bomba caseira avariou a turbina de ${B[p.type].name}. Pistas apontam para agentes estrangeiros — ou para alguém de dentro.`, options: [
      { label: 'Caça às bruxas na fábrica', desc: 'Prende suspeitos: −moral, +lealdade.', fx: () => { p.condition = Math.max(10, p.condition - 30); G.soc.morale -= 6; G.soc.loyalty += 6; G.soc.radical -= 5; } },
      { label: 'Investigação discreta', desc: 'Reparo com 25 t de aço; +1 agente de contraespionagem.', fx: () => { p.condition = Math.max(10, p.condition - 30); G.res.steel -= 25; if (G.region) G.region.spies.agents++; } },
      { label: 'Culpar Rio Negro publicamente', desc: 'Une a cidade (+moral) e piora a relação com Rio Negro.', fx: () => { p.condition = Math.max(10, p.condition - 30); G.soc.morale += 4; G.factions.rionegro.rel -= 15; } },
    ] };
  } },
  { id: 'casamento', cd: 50, check: () => G.politics && G.politics.blocs.oligarcas.power > 30 && rng() < 0.03, make: () => ({ title: 'O Casamento do Século', text: 'A filha do maior industrial da cidade se casa. Ele o convida como padrinho — e espera um "presente" à altura: isenção fiscal por um ano.', options: [
    { label: 'Aceitar e conceder a isenção', desc: 'Oligarcas +20; −15% de impostos dessa classe por um tempo; corrupção +5.', fx: () => { G.politics.blocs.oligarcas.approval += 20; G.soc.corruption += 5; G.res.money -= 400; } },
    { label: 'Comparecer, mas sem favores', desc: 'Oligarcas −5.', fx: () => { G.politics.blocs.oligarcas.approval -= 5; } },
    { label: 'Recusar com desdém público', desc: 'Sindicatos +10, oligarcas −20, fuga de capital.', fx: () => { G.politics.blocs.sindicatos.approval += 10; G.politics.blocs.oligarcas.approval -= 20; G.res.money -= Math.min(Math.max(0, G.res.money) * 0.1, 600); } },
  ] }) },
  { id: 'veteranos', cd: 40, check: () => (G.hist.raidsRepelled || 0) >= 3 && rng() < 0.04, make: () => ({ title: 'Os Veteranos Marcham', text: 'Soldados mutilados nas defesas da cidade acampam diante do Palácio. Exigem pensões e próteses.', options: [
    { label: 'Pensão vitalícia (40₴/dia)', desc: 'Militares +15; custo permanente.', fx: () => { G.veteranPension = true; G.politics.blocs.militares.approval += 15; G.soc.morale += 3; } },
    { label: 'Medalhas e uma cerimônia', desc: 'Militares +4.', fx: () => { G.politics.blocs.militares.approval += 4; } },
    { label: 'Retirá-los à força', desc: 'Militares −20, moral −5.', fx: () => { G.politics.blocs.militares.approval -= 20; G.soc.morale -= 5; } },
  ] }) },
  { id: 'reconstrucao', cd: 30, check: () => (G.disasterLog || []).some(d => G.time - d.t < 3 && !d.aid) && rng() < 0.6, make: () => {
    const d = G.disasterLog.find(d => G.time - d.t < 3 && !d.aid); d.aid = true;
    return { title: 'Ajuda Humanitária', text: `Após ${d.kind === 'terremoto' ? 'o terremoto' : d.kind === 'enchente' ? 'a enchente' : 'o acidente'}, Nova Hanse oferece 60 t de concreto, 20 t de aço e remédios — em troca de direitos de pesca no lago e de uma base de observação.`, options: [
      { label: 'Aceitar a ajuda e a base', desc: 'Recursos agora; Hanse +15; militares −8 (soberania).', fx: () => { G.res.concrete += 60; G.res.steel += 20; G.res.medicine += 15; G.factions.hanse.rel += 15; G.politics.blocs.militares.approval -= 8; } },
      { label: 'Aceitar só a ajuda', desc: '50% de chance de eles desistirem.', fx: () => { if (rng() < 0.5) { G.res.concrete += 60; G.res.steel += 20; G.res.medicine += 15; } else log('Hanse retirou a oferta.', 'bad'); } },
      { label: 'Recusar: a Cidade-Estado se reconstrói sozinha', desc: 'Moral +5, militares +5.', fx: () => { G.soc.morale += 5; G.politics.blocs.militares.approval += 5; } },
    ] };
  } },
  { id: 'mercado_negro', cd: 35, check: () => G.soc.blackMarket > 35 && rng() < 0.08, make: () => ({ title: 'O Bazar da Estação', text: `O mercado negro tomou a praça da estação: vende ração desviada, remédios e munição. Movimenta ${Math.round(G.soc.blackMarket * 20)}₴ por semana.`, options: [
    { label: 'Operação policial', desc: 'Mercado negro −20; cartel −15 aprovação; risco de tiroteio.', fx: () => { G.soc.blackMarket -= 20; G.politics.blocs.cartel.approval -= 15; if (rng() < 0.3) internalCartelRaid(false); } },
    { label: 'Legalizar e cobrar taxa', desc: '+300₴ agora; corrupção +4.', fx: () => { G.res.money += 300; G.soc.corruption += 4; G.soc.blackMarket -= 5; } },
    { label: 'Tolerar', desc: 'Nada muda.', fx: () => { } },
  ] }) },
];
// nos testes antigos (testFast) os eventos novos ficam desligados, salvo G.allowDrama
const dramaOn = () => (!G.testFast || G.allowDrama) && !(G.rules && G.rules.politics === false);
for (const e of NEW_EVENTS) { const c = e.check; e.check = () => dramaOn() && c(); if (!EVENTS.some(x => x.id === e.id)) EVENTS.push(e); }
// o evento de conspiração na Junta passa a gerar um golpe jogável em vez de fim de jogo imediato
(function patchCoupEvent() {
  const ev = EVENTS.find(e => e.id === 'golpe'); if (!ev) return;
  ev.make = () => ({ title: 'Conspiração no Corpo de Oficiais', text: 'A Polícia Secreta intercepta conversas: coronéis insatisfeitos planejam derrubá-lo. A lealdade do oficialato está abaixo de 40%.', options: [
    { label: 'Expurgo dos generais', desc: '−corrupção, +lealdade, −moral; se falhar (20%), o golpe começa.', fx: () => { G.soc.corruption -= 10; G.soc.loyalty += 18; G.soc.morale -= 6; if (rng() < 0.2) startCoup('O expurgo falhou.'); } },
    { label: 'Concessões (1.500₴ e mansões)', desc: 'Compra tempo.', fx: () => { G.res.money -= 1500; G.soc.loyalty += 25; G.soc.corruption += 8; } },
    { label: 'Não fazer nada', desc: '45% de chance de golpe.', fx: () => { if (rng() < 0.45) startCoup('Os tanques do 2º Batalhão saíram dos quartéis.'); } },
  ] });
})();

// ---------- PERSONAGENS COM HISTÓRIAS ----------
// Até 6 moradores ganham um arco narrativo de 3 atos; o 2º ato é sempre uma escolha.
const ARCS = {
  heroina: { title: 'Heroína do Trabalho', pick: a => a.prof === 'op' && isAdult(a) && a.fem },
  dissidente: { title: 'O Dissidente', pick: a => isAdult(a) && a.griev > 45 },
  contrabandista: { title: 'O Contrabandista', pick: a => isAdult(a) && a.crim > 0.1 },
  engenheira: { title: 'A Engenheira Prodígio', pick: a => (a.prof === 'tec' || a.prof === 'eng') && isAdult(a) },
  padre: { title: 'O Pregador', pick: a => isAdult(a) && a.rel !== 'ate' && a.ideo === 'teo' },
  veterano: { title: 'O Veterano', pick: a => isAdult(a) && !a.fem && a.age > 35 },
};
function firstName(a) { return a.name.split(' ')[0]; }
// desfecho narrado de quem deixou a amostra de moradores (morte, emigração, mudança)
function farewell(n) {
  const nm = n.name.split(' ')[0], opts = [];
  if ((G.pollExpo || 0) > 0.25) opts.push(`${nm} morreu de pneumonia agravada pelo smog. O enterro reuniu a vizinhança.`);
  if (G.soc.morale < 40) opts.push(`${nm} desistiu da cidade e partiu com a família para Nova Hanse.`);
  if ((G.hungryHomeless || 0) > 50) opts.push(`${nm} perdeu a casa e foi visto pela última vez na fila de um refeitório.`);
  if (G.raids.some(r => r.spawned)) opts.push(`${nm} foi morto por uma bala perdida durante o ataque.`);
  opts.push(`${nm} mudou-se para uma aldeia do interior para cuidar dos pais.`, `${nm} morreu dormindo, aos ${40 + Math.floor(rng() * 40)} anos.`, `${nm} conseguiu um posto numa cidade vizinha e foi embora.`);
  return pick(opts);
}
function story(n, text) { n.log.push({ t: G.time, text }); }
function notablesDay() {
  if (!G.agents || !G.agents.length) return;
  G.notables = G.notables || [];
  // encerra histórias de quem saiu da amostra (morreu, emigrou, foi preso pelo sistema)
  for (const n of G.notables) if (!n.done && !AGIDX.has(n.aid)) { n.done = true; const t = farewell(n); story(n, t); log('Personagem — ' + t, 'event'); }
  const active = G.notables.filter(n => !n.done);
  if (active.length < 4 && G.time > 3 && rng() < 0.15) {
    const used = new Set(G.notables.map(n => n.arc));
    const arcs = Object.keys(ARCS).filter(k => !used.has(k));
    for (const k of arcs) {
      const cand = G.agents.filter(a => ARCS[k].pick(a) && !G.notables.some(n => n.aid === a.id));
      if (!cand.length) continue;
      const a = pick(cand);
      const n = { aid: a.id, name: a.name, arc: k, act: 0, next: G.time + rnd(2, 5), log: [], done: false };
      G.notables.push(n); actOne(n, a); break;
    }
  }
  if (G.activeEvent) return;
  for (const n of active) {
    if (G.time < n.next) continue;
    const a = AGIDX.get(n.aid); if (!a) continue;
    n.next = G.time + rnd(4, 9);
    if (n.act === 1) { actTwo(n, a); return; } // uma escolha por dia no máximo
    if (n.act === 2) { actThree(n, a); }
  }
}
function actOne(n, a) {
  n.act = 1; const nm = firstName(a);
  const t = {
    heroina: `${a.name}, operária, bateu o recorde de produção da fundição: 340% da cota no turno da noite.`,
    dissidente: `${a.name} foi visto colando panfletos contra o governo nos pontos de ônibus.`,
    contrabandista: `${a.name} começou a vender diesel desviado e penicilina nos fundos da estação.`,
    engenheira: `${a.name} redesenhou o sistema de refrigeração do alto-forno num caderno escolar.`,
    padre: `${a.name} reúne dezenas de fiéis num porão para sermões sobre "a cidade que esqueceu Deus".`,
    veterano: `${a.name}, veterano das defesas, voltou do front sem dormir e bebe todas as noites no bar da estação.`,
  }[n.arc];
  story(n, t); log('Personagem — ' + t, 'event');
  n.who = nm;
}
function actTwo(n, a) {
  n.act = 2; const nm = firstName(a), A = ARCS[n.arc];
  const choose = (k, txt, fx) => ({ label: txt, desc: '', fx: () => { n.choice = k; story(n, `Decisão do governo: ${txt.toLowerCase()}.`); fx(); } });
  const ev = { heroina: { text: `${a.name} virou assunto em todas as fábricas. O que fazer com ela?`, options: [
      choose('medalha', 'Medalha de Heroína do Trabalho', () => { G.soc.morale += 4; G.politics.blocs.sindicatos.approval += 5; }),
      choose('propaganda', 'Cartazes com o rosto dela em toda a cidade', () => { G.soc.morale += 6; G.soc.approval += 3; a.griev = Math.min(100, a.griev + 20); }),
      choose('ignorar', 'Ignorar: recorde é obrigação', () => { G.politics.blocs.sindicatos.approval -= 4; }) ] },
    dissidente: { text: `A Polícia Secreta quer saber o que fazer com ${a.name}.`, options: [
      choose('prender', 'Prender', () => { a.jail = G.time + 30; G.soc.radical -= 3; G.soc.approval -= G.laws.regime === 'democracia' ? 6 : 1; }),
      choose('conselho', 'Convidá-lo para o Conselho Consultivo', () => { a.griev = 10; G.soc.radical -= 6; G.politics.blocs.sindicatos.approval += 4; }),
      choose('ignorar', 'Deixar falar', () => { G.soc.radical += 4; }) ] },
    contrabandista: { text: `${a.name} ficou rico com o contrabando. Os fiscais pedem instruções.`, options: [
      choose('prender', 'Prender e confiscar', () => { G.res.money += 250; G.soc.blackMarket -= 5; G.politics.blocs.cartel.approval -= 6; }),
      choose('informante', 'Recrutar como informante', () => { if (G.region) G.region.spies.agents++; G.soc.corruption += 2; }),
      choose('propina', 'Aceitar uma "contribuição" mensal', () => { G.res.money += 400; G.soc.corruption += 6; }) ] },
    engenheira: { text: `${a.name} pede verba para testar seu projeto de refrigeração.`, options: [
      choose('financiar', 'Financiar (500₴)', () => { G.res.money -= 500; if (G.research) G.research.points = (G.research.points || 0) + 60; G.politics.blocs.tecnocratas.approval += 6; }),
      choose('hanse', 'Enviá-la para estudar em Nova Hanse', () => { G.factions.hanse.rel += 8; }),
      choose('negar', 'Negar: não há verba', () => { a.griev = Math.min(100, a.griev + 30); }) ] },
    padre: { text: `Os sermões de ${a.name} lotam porões em três bairros.`, options: [
      choose('templo', 'Ceder-lhe um templo oficial', () => { G.politics.blocs.igreja.approval += 10; G.soc.morale += 3; }),
      choose('proibir', 'Proibir os cultos clandestinos', () => { G.politics.blocs.igreja.approval -= 12; G.soc.radical += 5; }),
      choose('cooptar', 'Cooptá-lo para pregar obediência', () => { G.soc.loyalty += 4; G.politics.blocs.igreja.approval -= 3; }) ] },
    veterano: { text: `${a.name} brigou de novo e quase matou um policial.`, options: [
      choose('hospital', 'Internação e tratamento', () => { G.res.medicine -= 2; a.health = Math.min(100, a.health + 20); }),
      choose('frente', 'Mandá-lo de volta ao front', () => { G.politics.blocs.militares.approval += 2; }),
      choose('prender', 'Prender', () => { a.jail = G.time + 15; G.politics.blocs.militares.approval -= 4; }) ] },
  }[n.arc];
  showEvent({ title: A.title + ': ' + a.name, text: ev.text, options: ev.options });
}
function actThree(n, a) {
  n.act = 3; n.done = true; const nm = firstName(a);
  const T = {
    heroina: { medalha: `${nm} foi promovida a chefe de turno e indicada para o Ministério da Indústria.`, propaganda: `${nm} se cansou de ser cartaz: pediu demissão e foi viver no campo.`, ignorar: `${nm} entrou para o comitê sindical e lidera as negociações salariais.` },
    dissidente: { prender: `${nm} saiu da prisão mais radical e tem seguidores.`, conselho: `${nm} virou uma voz moderada respeitada no Conselho.`, ignorar: `Os panfletos de ${nm} viraram um jornal clandestino lido em toda a cidade.` },
    contrabandista: { prender: `${nm} cumpre pena na colônia penal.`, informante: `${nm} entregou uma rota inteira do cartel.`, propina: `${nm} agora controla metade do mercado negro.` },
    engenheira: { financiar: `O sistema de ${nm} funcionou: o alto-forno ficou mais seguro e eficiente.`, hanse: `${nm} voltou de Hanse com contatos e manuais técnicos.`, negar: `${nm} emigrou para Nova Hanse com seus cadernos.` },
    padre: { templo: `A congregação de ${nm} virou a maior da cidade.`, proibir: `${nm} foi preso; os fiéis rezam por ele em vigílias silenciosas.`, cooptar: `${nm} perdeu metade dos fiéis, que o chamam de "padre do Palácio".` },
    veterano: { hospital: `${nm} se recuperou e treina recrutas no quartel.`, frente: `${nm} morreu defendendo a muralha norte. Ganhou um nome numa placa.`, prender: `${nm} saiu da prisão e sumiu nos ermos.` },
  }[n.arc][n.choice || 'ignorar'] || `${nm} seguiu a vida.`;
  story(n, T); log('Personagem — ' + T, 'event');
  // consequências finais
  if (n.arc === 'heroina' && n.choice === 'medalha' && G.politics) { const c = makeChar('industria'); c.name = a.name; c.comp = 0.85; c.loyalty = 85; c.traits = ['competente', 'leal']; G.politics.candidates.industria.push(c); }
  if (n.arc === 'dissidente' && n.choice === 'prender') G.soc.radical += 6;
  if (n.arc === 'engenheira' && n.choice === 'negar') G.pop.engineers = Math.max(0, G.pop.engineers - 1);
  if (n.arc === 'contrabandista' && n.choice === 'propina') G.soc.blackMarket += 8;
}

// ---------- CONQUISTA REGIONAL: cerco, ocupação, guerrilha e reforços ----------
// cerco (bloqueio) mata de fome a guarnição com poucas perdas; assalto é rápido e sangrento
function cercoDay(e) {
  const n = rNode(e.target), R = RN()[e.target];
  if (n.siegeFood === undefined) n.siegeFood = Math.round(6 + R.fort * 4 - (G.region.fac[n.owner] && G.region.fac[n.owner].hungry ? 4 : 0));
  e.siegeDays++; n.siegeFood--;
  const atk = e.str * (e.supply || 1), def = defense(e.target);
  n.mil = Math.max(0, n.mil * (n.siegeFood > 0 ? 0.985 : 0.88)); n.stab = Math.max(0, n.stab - (n.siegeFood > 0 ? 0.02 : 0.08));
  let f = clamp(def / (atk + def) * 0.025, 0.003, 0.08);
  if (def > atk * 0.8 && rng() < 0.2) { f = clamp(def / (atk + def) * 0.15, 0.03, 0.3); rNews(`A guarnição de ${R.name} fez uma surtida contra o cerco!`, 'bad'); }
  applyExpLosses(e, f);
  if (n.mil < e.str * 0.15 || (n.siegeFood <= 0 && rng() < 0.3)) {
    const prev = n.owner, pris = Math.round(n.mil * 40);
    transferNode(e.target, 'player', e.str * 0.25); n.siegeFood = undefined;
    if (prev) for (const f2 of FAC_IDS) if (f2 !== prev) G.factions[f2].rel -= 3;
    G.pop.prisoners = (G.pop.prisoners || 0) + pris;
    rNews(`RENDIÇÃO: ${R.name} se rendeu após ${e.siegeDays} dias de cerco${pris ? ` (${pris} prisioneiros)` : ''}.`, 'good');
    G.soc.morale += 3;
    e.state = 'return'; e.eta = G.time + routeDist('capital', e.target) / EXP_SPEED; return;
  }
  if (e.str < e.str0 * 0.3 || e.siegeDays > 30) { rNews(`O cerco a ${R.name} foi levantado.`, 'bad'); n.siegeFood = undefined; e.state = 'return'; e.eta = G.time + routeDist('capital', e.target) / EXP_SPEED; }
}
function occState(id) { const R = G.region; R.occ = R.occ || {}; return R.occ[id] || (R.occ[id] = { unrest: 35, policy: 'branda' }); }
const HOSTILITY = { comuna: 25, krivoy: 15, rionegro: 10, hanse: 5, bandos: 0 };
function occupationDay() {
  if (!G.region) return;
  const R = G.region;
  for (const id of playerNodes()) {
    if (id === 'capital') continue;
    const n = R.nodes[id], O = occState(id), dura = O.policy === 'dura';
    const supp = n.garrison / Math.max(1, n.pop / 2000);
    O.unrest = clamp(O.unrest + 1.6 + (dura ? 1.2 : -0.8) + (n.stab < 0.5 ? 1 : 0) - supp * (dura ? 1.4 : 0.8), 0, 100);
    if (dura) { n.stab = Math.min(1, n.stab + 0.02); if (G.laws.regime === 'democracia') G.soc.approval -= 0.5; }
    // guerrilha
    if (O.unrest > 40 && rng() < (O.unrest - 40) / 150) {
      const k = rnd(0.05, 0.15); n.garrison *= 1 - k; n.sabotT = G.time + 2;
      rNews(`Guerrilha em ${RN()[id].name}: emboscada matou ${Math.round(k * 100)}% da guarnição e explodiu um depósito.`, 'bad');
    }
    // levante
    if (O.unrest >= 90 && n.garrison < n.pop / 3000) {
      const back = n.origOwner && G.region.fac[n.origOwner] && !G.region.fac[n.origOwner].collapsed ? n.origOwner : null;
      n.owner = back; n.mil = Math.max(2, n.pop / 2500); n.garrison = 0; n.stab = 0.3; delete R.occ[id];
      rNews(`LEVANTE: ${RN()[id].name} expulsou a guarnição e ${back ? 'voltou para ' + FACTIONS[back].short : 'declarou-se independente'}.`, 'bad');
      G.soc.morale -= 3;
    }
  }
}
function setOccupation(id, policy) { occState(id).policy = policy; rNews(`Política de ocupação em ${RN()[id].name}: ${policy === 'dura' ? 'mão de ferro' : 'conciliação'}.`); }
function setSiegeMode(eid, mode) { const e = G.region.exped.find(x => x.id === eid); if (e) { e.mode = mode; rNews(`Força para ${RN()[e.target].name}: ${mode === 'cerco' ? 'bloqueio e cerco (lento, poucas perdas)' : 'assalto direto (rápido, sangrento)'}.`); } }

(function hookPoder() {
  const sd = siegeDay;
  siegeDay = function (e) {
    const n = rNode(e.target);
    if (e.reinforce) { if (n.owner === 'player') { n.garrison += e.str * 0.9; occState(e.target).unrest = Math.max(0, occState(e.target).unrest - 10); rNews(`Reforços chegaram a ${RN()[e.target].name}: guarnição +${Math.round(e.str * 0.9)}.`, 'good'); } e.units = []; e.str = 0; e.silent = true; e.state = 'return'; e.eta = G.time; return; }
    if (e.mode === 'cerco' && n.owner !== 'player') return cercoDay(e);
    return sd(e);
  };
  const re = returnExpedition;
  returnExpedition = function (e) { if (e.silent) return; return re(e); };
  const se = sendExpedition;
  sendExpedition = function (unitIds, nodeId) {
    const n = rNode(nodeId);
    if (n.owner === 'player' && nodeId !== 'capital') {
      const units = unitIds.map(uById).filter(u => u && u.alive && u.side === 0);
      if (!units.length) return 'Selecione unidades no mapa da cidade para reforçar a guarnição.';
      for (const u of units) { u.alive = false; u.order = null; u.path = null; }
      G.units = G.units.filter(u => !units.includes(u)); rebuildUID(); G.sel = [];
      const str = units.reduce((a, u) => a + unitPower(u), 0), travel = Math.max(0.5, routeDist('capital', nodeId) / EXP_SPEED);
      G.region.exped.push({ id: (G.nextExp = (G.nextExp || 0) + 1), target: nodeId, units: units.map(u => { const c = Object.assign({}, u); delete c.raid; return c; }), str, str0: str, state: 'march', eta: G.time + travel, t0: G.time, siegeDays: 0, reinforce: true });
      rNews(`Reforços (${units.length} unidades) marcham para ${RN()[nodeId].name}.`);
      return null;
    }
    return se(unitIds, nodeId);
  };
  const tn = transferNode;
  transferNode = function (id, owner, garrison) { const r = tn(id, owner, garrison); if (owner === 'player' && id !== 'capital') { const prev = rNode(id).origOwner; G.region.occ = G.region.occ || {}; G.region.occ[id] = { unrest: 35 + (HOSTILITY[prev] || 0), policy: 'branda' }; } return r; };
  // golpe por conspiração acumulada vira golpe jogável (em vez de fim de jogo instantâneo)
  const go = gameOver;
  gameOver = function (reason) { if (typeof reason === 'string' && reason.startsWith('Golpe de Estado: o Alto Comando') && !G.coup) { startCoup('O Alto Comando perdeu a paciência.'); return; } return go(reason); };
})();
registerSystem({ name: 'poder_dia', phase: 'day', order: 16, fn: () => { if (G.veteranPension) G.res.money -= 40; if (!dramaOn()) return; revoltDay(); notablesDay(); } });
registerSystem({ name: 'ocupacao', phase: 'day', order: 21, fn: occupationDay });
registerSystem({ name: 'golpe', phase: 'frame', order: 25, fn: coupFrame });
