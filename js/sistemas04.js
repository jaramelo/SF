'use strict';
// =====================================================================
// UPDATE 0.4 SYSTEMS: epidemics, ruins expeditions, optional managers,
// river boats, permanent air wing, utility helicopters, civilian drones
// and the guided first-days tutorial. Simulation uses rng(); visuals
// use Math.random-free deterministic motion derived from G.time.
// =====================================================================

function s04on() { return typeof G !== 'undefined' && !!G && !G.testFast; }

// ---------- epidemics: crowding, pollution and water drive outbreaks ----------
function epidemicRisk() {
  const pop = totalPop(); if (pop < 800) return 0;
  const cov = G.cov || {};
  const crowd = cov.housingCap ? clamp(pop / Math.max(1, cov.housingCap) - 1, 0, 1.5) : 0.5;
  const water = cov.waterCap ? clamp(cov.waterCap / pop, 0, 1) : 0.4;
  const backlog = clamp(((G.burial && G.burial.backlog) || 0) / 200, 0, 0.5); // unburied dead feed outbreaks (crematoriums clear it)
  return clamp(crowd * 0.5 + (G.pollExpo || 0) * 0.4 + (1 - water) * 0.5 + backlog, 0, 1.2);
}
function epidemicDay() {
  if (!s04on() || (G.rules && G.rules.disasters === false)) return;
  if (G.epidemic) {
    const e = G.epidemic; e.days--;
    const san = clamp(((G.cov.waterCap || 0) / Math.max(1, totalPop())) * 0.5 + ((G.cov.healthCap || 0) / Math.max(1, totalPop())) * 0.5, 0, 1); // sanitation cuts lethality
    const deaths = Math.max(0, Math.round(totalPop() * 0.002 * e.sev * (1.3 - san * 0.8)));
    if (deaths) G.pop.commoners = Math.max(0, G.pop.commoners - deaths);
    G.soc.health = clamp(G.soc.health - 2 * e.sev, 0, 100);
    G.soc.morale = clamp(G.soc.morale - 1.5 * e.sev, 0, 100);
    const vax = G.buildings.some(b => b.built && b.type === 'vacinas');
    if (vax && (G.res.medicine || 0) > 4) { G.res.medicine -= 4; e.days = Math.min(e.days, 2); } // vaccine plant ends outbreaks fast
    if (rng() < 0.15) log(`Epidemia: ${deaths} mortes hoje; hospitais no limite.`, 'bad');
    if (e.days < 0) { G.epidemic = null; log('A epidemia arrefeceu. Os bairros voltam ao normal.', 'good'); }
    return;
  }
  if (G.time < 15 || ((G.burial && G.burial.backlog) || 0) < 40 || rng() > epidemicRisk() * 0.012) return; // outbreaks only take hold where the dead pile up unburied
  const sev = rng() < 0.3 ? 2 : 1;
  showEvent({
    title: 'Surto epidêmico nos bairros densos',
    text: `Febre e diarreia se espalham onde falta água tratada e moradia sobra na conta. Densidade, poluição e saneamento decidiram o tamanho do surto (gravidade ${sev}).`,
    options: [
      { label: 'Quarentena dos bairros', desc: 'Produção −70% por 3 dias; contém o surto.', fx: () => { G.strikeDays = 3; G.epidemic = { days: 5, sev }; G.soc.health = clamp(G.soc.health + 5, 0, 100); } },
      { label: 'Campanha de vacinação', desc: 'Custa 12 t de remédios; encurta o surto. Fábrica de Vacinas acelera a cura.', fx: () => { if (canAfford({ medicine: 12 })) { pay({ medicine: 12 }); G.epidemic = { days: 2, sev }; } else { G.epidemic = { days: 7, sev: sev + 1 }; log('Faltaram remédios para a campanha completa.', 'bad'); } } },
      { label: 'Ignorar e tocar a produção', desc: 'Nada para; o surto dura mais e mata mais.', fx: () => { G.epidemic = { days: 9, sev: sev + 1 }; } },
    ],
  });
}

// ---------- optional managers: off by default ----------
function managersDay() {
  if (!s04on() || !G.managers) return;
  const M = G.managers;
  if (M.services && typeof ensureBudget === 'function') {
    const B0 = ensureBudget(), cov = G.cov || {}, pop = totalPop();
    const adj = (k, target) => { const cur = B0.dept[k] || 100; B0.dept[k] = clamp(cur + clamp(target - cur, -5, 5), 40, 150); };
    adj('saude', cov.healthCap >= pop * 0.9 ? 100 : cov.healthCap >= pop * 0.5 ? 120 : 140);
    adj('educacao', cov.schools >= pop / 1200 ? 100 : 125);
    adj('seguranca', (G.crime && G.crime.total > 30) ? 130 : 100);
  }
  if (M.industry && G.time >= (G.mgrIndAt || 0) && (G.res.money || 0) > 2500) {
    for (const k of ['steel', 'diesel', 'food', 'concrete']) {
      if ((G.res[k] || 0) >= 25) continue;
      const fid = Object.keys(FACTIONS).find(f => FACTIONS[f].sells && FACTIONS[f].sells[k] && G.factions[f] && G.factions[f].rel >= -30);
      if (fid) { doTrade(fid, k, true); G.mgrIndAt = G.time + 10; log(`Gerente industrial comprou ${RES[k].short} de ${FACTIONS[fid].short}.`, 'event'); break; }
    }
  }
  if (M.budget && G.time >= (G.mgrBudAt || 0) && typeof ensureBudget === 'function') {
    const B0 = ensureBudget(), base = ECO().baseRate;
    if ((G.res.money || 0) < 0) { for (const k in B0.classTax) B0.classTax[k] = Math.min(base + 10, B0.classTax[k] + 1); G.mgrBudAt = G.time + 10; log('Gerente de orçamento: impostos sobem no déficit.', 'event'); }
    else if ((G.res.money || 0) > 6000) { for (const k in B0.classTax) B0.classTax[k] = Math.max(base - 3, B0.classTax[k] - 1); G.mgrBudAt = G.time + 10; log('Gerente de orçamento: impostos caem no superávit.', 'event'); }
  }
}

// ---------- ruins expeditions: loot, lost tech or an ambush ----------
function ruinsDay() {
  if (!s04on() || G.time < 18 || G.time < (G.ruinCd || 0) || rng() > 0.05) return;
  G.ruinCd = G.time + 20;
  showEvent({
    title: 'Ruínas antigas a explorar',
    text: 'Batedores marcaram um quarteirão de prédios mortos com sinais de estoque e máquinas enterradas. Enviar uma equipe custa diesel e munição — e ruína boa também atrai emboscada.',
    options: [
      { label: 'Expedição completa (8 t diesel + 4 t munição)', desc: 'Loot de aço/eletrônicos, tecnologia perdida — ou o preço do perigo.', fx: () => {
        if (!canAfford({ diesel: 8, ammo: 4 })) { log('Sem diesel/munição para a expedição.', 'bad'); return; }
        pay({ diesel: 8, ammo: 4 });
        const r = rng();
        if (r < 0.4) { addRes('steel', 30); addRes('electronics', 8); addRes('ammo', 20); log('Expedição às ruínas: 30 t de aço, eletrônicos e munição recuperados.', 'good'); }
        else if (r < 0.7 && G.research) { const cur = G.research.current; if (cur) G.research.progress[cur] = (G.research.progress[cur] || 0) + 80; log('Expedição: manuais e peças pré-colapso adiantaram a pesquisa.', 'good'); }
        else { G.soc.morale = clamp(G.soc.morale - 4, 0, 100); G.pop.wounded = (G.pop.wounded || 0) + 3; log('Emboscada nas ruínas: a equipe voltou ferida, de mãos vazias.', 'bad'); }
      } },
      { label: 'Só mapear (seguro)', desc: 'Pouca comida e mapa das ruínas para depois.', fx: () => { addRes('food', 10); log('Mapeamento das ruínas concluído.', 'info'); } },
      { label: 'Ignorar por enquanto', desc: 'As ruínas esperam.', fx: () => {} },
    ],
  });
}

// ---------- guided tutorial: one short lesson on key days ----------
const TUT04 = [
  [0, 'trace uma avenida e pinte zona residencial (construção → Vias/Zonas); casas nascem sozinhas onde há rua e demanda.'],
  [1, 'ligue energia: geradores bastam no começo; prédios longe da subestação precisam de Linha de Transmissão.'],
  [2, 'complete as redes: tubulação de calor (caldeira) e adutora de água (ETA) — casa sem rede não tem satisfação no inverno.'],
  [3, 'comida primeiro: fazendas e silo antes do inverno; os números de fome aparecem no painel de moradores (Y).'],
  [6, 'pesquisa (U) libera prédios e blindados; o Instituto precisa de cientistas empregados.'],
  [10, 'comércio (T) e Mapa Regional (R): facções vendem o que falta — preço sobe quando seu estoque acaba.'],
  [16, 'segurança e serviços (L): cobertura é tempo de viagem pela rua, não raio no mapa.'],
];
function tutorialDay() {
  if (!s04on()) return;
  const step = G.tutStep || 0;
  if (step < TUT04.length && Math.floor(G.time) >= TUT04[step][0]) {
    G.tutStep = step + 1;
    log('📘 Tutorial: ' + TUT04[step][1], 'info');
  }
}

// ---------- river life: fishing, freight and passengers from built wharves ----------
function boatsDay() {
  if (!s04on()) return;
  if (G.floods && G.floods.length) { if (rng() < 0.15) log('Cheia no rio: navegação fluvial suspensa até a água baixar.', 'event'); return; } // cheia fecha o rio
  const caisB = G.buildings.filter(b => b.built && b.type === 'cais');
  const cais = caisB.length;
  if (!cais) return;
  addRes('food', 1.5 * cais); // fishing boats land fish at the wharf silos
  G.res.money += 12 * cais; // freight and passenger tolls on the river
  if (cais >= 2) { // barge shuttle: move food/diesel from the fuller wharf store to the emptier one
    const [A, B] = caisB;
    for (const k of ['food', 'diesel', 'steel', 'concrete']) {
      const qa = A.store[k] || 0, qb = B.store[k] || 0, diff = qa - qb;
      if (Math.abs(diff) < 4) continue;
      const src = diff > 0 ? A : B, dst = diff > 0 ? B : A;
      const q = Math.min(Math.abs(diff) / 2, (k === 'steel' || k === 'concrete') ? 12 : 8, B[dst.type].storage.cap - storeUsed(dst));
      if (q <= 0.01) continue;
      takeLocal(src, k, q); dst.store[k] = (dst.store[k] || 0) + q; RESRAW[k] = (RESRAW[k] || 0) + q;
    }
    if (rng() < 0.08) log('Barcaças entre os cais moveram comida e diesel pelo rio.', 'info');
  }
  if (rng() < 0.1) log(`Barcaças do cais: pesca e frete fluvial renderam comida e ${12 * cais}₴ hoje.`, 'good');
}
function riverX04(y) { return 362 + 34 * Math.sin(y / 62) + 11 * Math.sin(y / 21 + 1.3); }
function drawBoats04(g) {
  if (!G || !G.buildings.some(b => b.built && b.type === 'cais')) return;
  const z = cam.z; if (z < 2.5) return;
  const kinds = ['pesca', 'carga', 'passageiros', 'pesca', 'carga'];
  g.save();
  for (let i = 0; i < kinds.length; i++) {
    let bx, by;
    if (kinds[i] === 'pesca') { const a = G.time * 1.2 + i * 2.1; bx = 392 + Math.cos(a) * 16; by = 118 + Math.sin(a) * 8; }
    else { by = 70 + ((G.time * 4 + i * 90) % 350); bx = riverX04(by) + (i % 2 ? 1.8 : -1.8); }
    const [sx, sy] = w2s(bx, by);
    const L = Math.max(7, z * 0.55), W = Math.max(3, z * 0.22);
    g.save(); g.translate(sx, sy); g.rotate(kinds[i] === 'pesca' ? Math.cos(G.time * 1.2 + i * 2.1) : 0.15);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(-L / 2 + 1, -W / 2 + 2, L, W);
    g.fillStyle = kinds[i] === 'pesca' ? '#6a5a3a' : kinds[i] === 'carga' ? '#4a5a62' : '#7a6a4a';
    g.fillRect(-L / 2, -W / 2, L, W);
    g.fillStyle = '#d8d2c2'; g.fillRect(-L * 0.25, -W * 0.3, L * 0.3, W * 0.6);
    g.restore();
  }
  g.restore();
}

// ---------- permanent air wing, utility helis, civilian drones ----------
function airWingDay() { // per-base patrols: only aerodromes with patrol on strike on their own
  if (!s04on() || (G.rules && G.rules.raids === false)) return;
  if (typeof airStatus !== 'function' || typeof playerAirStrike !== 'function') return;
  const st = airStatus(); if (!st.fields.length || st.free <= 0 || !st.ready) return;
  for (const f of st.fields) { // base stock top-up from city reserves
    f.airFuel = Math.min(12, (f.airFuel || 0) + ((G.res.diesel || 0) > 5 ? 1 : 0));
    f.airAmmo = Math.min(8, (f.airAmmo || 0) + ((G.res.explosives || 0) > 2 ? 0.5 : 0));
  }
  const base = st.fields.find(f => f.patrol && G.time >= (f.patrolAt || 0));
  if (!base) return;
  const foes = G.units.filter(u => u.alive && u.side === 1);
  if (!foes.length) return;
  const x = foes.reduce((a, u) => a + u.x, 0) / foes.length, y = foes.reduce((a, u) => a + u.y, 0) / foes.length;
  // interdição aérea: com coluna inimiga em marcha, o Su-25 ataca a ponta da coluna em vez do centro médio
  const raid = G.raids.find(r => r.spawned && !r.done && r.units.some(u => u.alive));
  let ix = x, iy = y, inter = false;
  if (raid) { const lead = raid.units.filter(u => u.alive).reduce((a, u) => dist(u.x, u.y, CITY_C[0], CITY_C[1]) < dist(a.x, a.y, CITY_C[0], CITY_C[1]) ? u : a); ix = lead.x; iy = lead.y; inter = true; }
  if (!playerAirStrike(ix, iy)) { base.patrolAt = G.time + 4; base.airFuel = Math.max(0, (base.airFuel || 0) - 1.5); base.airAmmo = Math.max(0, (base.airAmmo || 0) - 1.2); log(inter ? `Interdição aérea: Su-25 ataca a coluna inimiga em marcha.` : `Patrulha de ${B[base.type].name}: Su-25 sobre o invasor.`, 'event'); }
}
function heliDroneDay() {
  if (!s04on()) return;
  if (G.buildings.some(b => b.built && b.type === 'heliporto')) {
    if ((G.res.diesel || 0) >= 1) G.res.diesel -= 1;
    if ((G.res.medicine || 0) >= 2 && (G.hist.deaths7 || 0) > 10) { G.res.medicine -= 2; G.soc.health = clamp(G.soc.health + 2, 0, 100); if (rng() < 0.2) log('Heliporto: evacuação médica salvou vidas hoje.', 'good'); }
  }
  if (G.buildings.some(b => b.built && b.type === 'centroDrones') && (G.res.electronics || 0) >= 0.2) {
    G.res.electronics -= 0.2; addRes('goods', 0.9);
    if (rng() < 0.1) log('Centro de drones: entregas leves aliviaram os caminhões.', 'good');
  }
}

// ---------- JSON events (data/events.json, moddable): simple authored pool ----------
function applyEvFx(fx) {
  if (!fx) return;
  for (const k in fx.res || {}) {
    const d = fx.res[k];
    if (k === 'money') G.res.money = Math.max(0, (G.res.money || 0) + d);
    else if (d < 0) G.res[k] = Math.max(0, (G.res[k] || 0) + d);
    else addRes(k, d);
  }
  if (fx.morale) G.soc.morale = clamp(G.soc.morale + fx.morale, 0, 100);
  if (fx.health) G.soc.health = clamp(G.soc.health + fx.health, 0, 100);
  if (fx.pop) G.pop.commoners = Math.max(0, G.pop.commoners + fx.pop);
}
function eventsJsonDay() {
  if (!s04on() || G.activeEvent || !DATA.events) return;
  const pop = totalPop();
  const ids = Object.keys(DATA.events).filter(id => { const e = DATA.events[id]; return G.time >= (e.minDay || 0) && pop >= (e.minPop || 0) && G.time >= ((G.evCd || {})[id] || 0); });
  if (!ids.length || rng() > 0.035) return;
  const id = ids[(rng() * ids.length) | 0], e = DATA.events[id];
  G.evCd = G.evCd || {}; G.evCd[id] = G.time + (e.cd || 40);
  showEvent({ title: e.title, text: e.text, options: (e.options || []).map(o => ({ label: o.label, desc: o.desc, fx: () => applyEvFx(o.fx) })) });
}

// ---------- automatic imports: the state buys critical/starved inputs abroad ----------
function autoImportDay() {
  if (!s04on()) return;
  const crit = new Set(['food', 'diesel', 'medicine']);
  // bens de consumo: lojas vazias e estoque zerado = casas infelizes; importa enquanto der
  if ((G.res.goods || 0) < 5 && G.buildings.some(b => b.built && B[b.type].shop && (b.store.goods || 0) < 1)) crit.add('goods');
  for (const b of G.buildings) if (b.built && b.starved && b.lack) crit.add(b.lack);
  G.autoImpCd = G.autoImpCd || {};
  for (const k of crit) {
    if (!RES[k] || (G.res[k] || 0) > (k === 'medicine' ? 6 : 5)) continue;
    if ((G.res.money || 0) < 100) continue; // sem caixa: importação automática para (não falir em silêncio)
    if (G.time < (G.autoImpCd[k] || 0)) continue;
    const fid = Object.keys(FACTIONS).find(f => FACTIONS[f].sells && FACTIONS[f].sells[k] && G.factions[f] && G.factions[f].rel >= -30 && !(G.region && G.region.diplo[f] && (G.region.diplo[f].embargo || G.region.diplo[f].war)));
    if (!fid) continue;
    const before = G.res[k] || 0;
    doTrade(fid, k, true);
    G.autoImpCd[k] = G.time + 1;
    if ((G.res[k] || 0) > before) log(`Importação automática: ${RES[k].name} comprado de ${FACTIONS[fid].short}.`, 'event');
  }
}

registerSystem({ name: 'importacao04', phase: 'day', order: 63, fn: autoImportDay });
registerSystem({ name: 'eventos_json04', phase: 'day', order: 64, fn: eventsJsonDay });
registerSystem({ name: 'epidemia04', phase: 'day', order: 65, fn: epidemicDay });
registerSystem({ name: 'gerentes04', phase: 'day', order: 66, fn: managersDay });
registerSystem({ name: 'ruinas04', phase: 'day', order: 67, fn: ruinsDay });
registerSystem({ name: 'tutorial04', phase: 'day', order: 68, fn: tutorialDay });
registerSystem({ name: 'barcos04', phase: 'day', order: 69, fn: boatsDay });
registerSystem({ name: 'heli_drone04', phase: 'day', order: 70, fn: heliDroneDay });
registerSystem({ name: 'asa04', phase: 'day', order: 71, fn: airWingDay });

// ---------- river troop transport (armed barges between wharves) ----------
function boatTransfer(fromB) {
  const cais = G.buildings.filter(b => b.built && b.type === 'cais');
  if (cais.length < 2) { log('Transporte fluvial: precisa de pelo menos 2 cais construídos.', 'bad'); return; }
  const dst = cais.filter(c => c !== fromB).sort((a, b) => dist(bcx(b), bcy(b), bcx(fromB), bcy(fromB)) - dist(bcx(a), bcy(a), bcx(fromB), bcy(fromB)))[0];
  const u = G.units.filter(x => x.alive && x.side === 0 && x.kind === 'inf' && !x.path).sort((a, b) => dist(a.x, a.y, bcx(fromB), bcy(fromB)) - dist(b.x, b.y, bcx(fromB), bcy(fromB)))[0];
  if (!u || dist(u.x, u.y, bcx(fromB), bcy(fromB)) > 6) { log('Nenhum esquadrão de infantaria parado junto a este cais.', 'bad'); return; }
  G.boatTransits = G.boatTransits || [];
  G.boatTransits.push({ type: u.type, men: u.men, name: u.name, arrive: G.time + 2, x: bcx(dst), y: bcy(dst) });
  u.alive = false; u.gone = true; G.units = G.units.filter(x => x !== u); rebuildUID();
  log(`Barcaça armada: ${u.name} embarcando rumo a ${B[dst.type].name}.`, 'event');
}
function boatTransitDay() {
  if (!G.boatTransits || !G.boatTransits.length) return;
  for (let i = G.boatTransits.length - 1; i >= 0; i--) {
    const t = G.boatTransits[i]; if (G.time < t.arrive) continue;
    G.boatTransits.splice(i, 1);
    if (!s04on() || rng() < 0.15) { log(`Embosca no rio: a barcaça de ${t.name} foi atingida a caminho — sobreviventes desembarcaram feridos.`, 'bad'); const u = spawnInf(t.type, 0, t.x, t.y); if (u) u.men = Math.max(1, Math.floor(t.men / 2)); continue; }
    const u = spawnInf(t.type, 0, t.x, t.y); if (u) { u.men = t.men; log(`${t.name} desembarcou no destino fluvial.`, 'good'); }
  }
}
registerSystem({ name: 'barco_transito', phase: 'day', order: 72, fn: boatTransitDay });

// ---------- drought: summer dry spells burn stored water ----------
function droughtDay() {
  if (!s04on() || (G.rules && G.rules.disasters === false)) return;
  if (!(G.droughtDays > 0) && seasonIdx() === 1 && rng() < 0.02) { G.droughtDays = 8; log('SECA: o calor rachou a terra — poços rendem menos e reservatórios evaporam.', 'bad'); }
  if (G.droughtDays > 0) {
    G.droughtDays--;
    const take = Math.min(3, G.res.agua || 0);
    if (take > 0) G.res.agua -= take;
  }
}
registerSystem({ name: 'seca04', phase: 'day', order: 62, fn: droughtDay });

// ---------- loans: credit with daily interest ----------
function borrowMoney(amt) {
  G.loanBal = (G.loanBal || 0) + amt; G.res.money += amt;
  log(`Empréstimo de ${amt}₴ tomado (juros de 0,8%/dia sobre ${Math.round(G.loanBal)}₴).`, 'warn');
}
function repayLoan() {
  const payAmt = Math.min(Math.max(0, G.res.money), G.loanBal || 0);
  if (payAmt <= 0) { log('Sem caixa para pagar o empréstimo.', 'bad'); return; }
  G.res.money -= payAmt; G.loanBal -= payAmt;
  log(`Pagamento de ${Math.round(payAmt)}₴ ao credor. Saldo devedor: ${Math.round(G.loanBal)}₴.`, 'good');
}
function loanDay() {
  if (!G.loanBal || G.loanBal <= 0) return;
  const interest = G.loanBal * 0.008;
  G.res.money -= interest; G.loanBal += interest * 0.5; // half the interest is charged now, half capitalizes
  if (Math.floor(G.time) % 10 === 0) log(`Juros do empréstimo: −${Math.round(interest)}₴ hoje; dívida de ${Math.round(G.loanBal)}₴.`, 'warn');
}
registerSystem({ name: 'emprestimo04', phase: 'day', order: 61, fn: loanDay });

// ---------- PMC mercenary contracts ----------
function hirePMC() {
  if (!canAfford({ money: 800, ammo: 20 })) { log('Contrato PMC: faltam 800₴ e 20 t de munição.', 'bad'); return; }
  pay({ money: 800, ammo: 20 });
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  const ids = [];
  for (let i = 0; i < 2; i++) { const u = spawnInf('merc', 0, bcx(pref) + i * 3 - 2, bcy(pref) + 4); if (u) ids.push(u.id); }
  G.pmc = { until: G.time + 180, ids };
  log('PMC contratada: 2 esquadrões mercenários por 180 dias. Ao fim do contrato, vão embora — ou renegociam.', 'event');
}
function pmcDay() {
  if (!G.pmc) return;
  if (G.time >= G.pmc.until) {
    for (const u of G.units) if (G.pmc.ids.includes(u.id) && u.alive) { u.alive = false; u.gone = true; }
    G.units = G.units.filter(u => u.alive); rebuildUID();
    log('Contrato PMC expirado: os mercenários partiram com o pagamento. O quartel ficou vazio.', 'warn');
    G.pmc = null;
  }
}
// ---------- PvP lite economy for player 2 (own treasury/population/morale) ----------
function pvpDay() {
  if (!G.p1 || G.mode !== 'pvp') return;
  const P1 = G.p1, pop = totalPop1();
  const stores = G.buildings.filter(b => b.built && b.owner === 1 && B[b.type].storage);
  const stock1 = k => stores.reduce((a, b) => a + (b.store[k] || 0), 0);
  const take1 = (k, q) => { let left = q; for (const b of stores) { if (left <= 0) break; const t = Math.min(left, b.store[k] || 0); b.store[k] -= t; left -= t; } return q - left; };
  const homes1 = G.buildings.filter(b => b.built && b.owner === 1 && B[b.type].housing);
  const cap1 = homes1.reduce((a, b) => a + B[b.type].housing, 0);
  const needF = pop * 0.0012;
  const gotF = take1('food', needF);
  const fr = needF > 0 ? gotF / needF : 1;
  if (fr < 0.75) { const d = Math.floor(pop * (0.75 - fr) * 0.03); P1.pop.commoners = Math.max(0, P1.pop.commoners - d); if (d) log(`Cidade rival: ${d} mortos de fome.`, 'bad'); }
  const workers1 = G.buildings.filter(b => b.built && b.owner === 1 && B[b.type].workers).reduce((a, b) => a + B[b.type].workers * (b.eff || 0), 0);
  const fiscal1 = { progressivo: 1.25, flat: 1, confisco: 0.8 }[(P1.laws && P1.laws.fiscal) || 'flat'] || 1;
  const jornada1 = { j8: 1, j12: 1.15, total: 1.3 }[(P1.laws && P1.laws.jornada) || 'j8'] || 1;
  const tax = workers1 * 0.06 * (1 + P1.soc.morale / 150) * fiscal1 * jornada1 * (((P1.budget && P1.budget.classTax && P1.budget.classTax[0]) || 15) / 15);
  const upkeep = G.buildings.filter(b => b.built && b.owner === 1).length * 0.05 + G.units.filter(u => u.alive && u.side === 1).length * 0.1;
  P1.res.money += tax - upkeep;
  const unemp1 = Math.max(0, Math.floor(pop * 0.62) - Math.round(workers1));
  const jobsVac1 = G.buildings.filter(b => b.built && b.owner === 1 && B[b.type].workers).reduce((a, b) => a + Math.round(B[b.type].workers * (1 - (b.staff || 0))), 0);
  if (fr >= 0.9 && pop < cap1) P1.pop.commoners += Math.floor(pop * 0.0012 + rng() * 2);
  else if (P1.soc.morale < 35 && P1.pop.commoners > 20) P1.pop.commoners -= Math.max(1, Math.floor(pop * 0.002));
  let mt = 56 + (fr >= 0.99 ? 3 : -45 * (1 - fr)) - Math.max(0, pop - cap1) / Math.max(1, pop) * 22 - (pop > 0 && unemp1 / Math.max(1, pop) > 0.25 ? 5 : 0);
  P1.soc.morale = clamp(P1.soc.morale + (clamp(mt, 0, 100) - P1.soc.morale) * 0.3, 0, 100);
  P1.res.food = Math.round(stock1('food'));
  P1.res.diesel = Math.round(stock1('diesel'));
  // player-2 research: own institutes feed own tech tree
  if (P1.research) {
    const inst1 = G.buildings.filter(b => b.built && b.owner === 1 && B[b.type].institute).length;
    P1.research.points = inst1 * 6 + P1.pop.engineers * 0.05;
    const cur = P1.research.current;
    if (cur && TECHS()[cur]) {
      P1.research.progress[cur] = (P1.research.progress[cur] || 0) + P1.research.points;
      if (P1.research.progress[cur] >= (typeof techCost === 'function' ? techCost(cur) : 100)) { P1.research.done[cur] = true; P1.research.current = null; log(`Cidade rival pesquisou: ${TECHS()[cur].name}.`, 'event'); }
    }
  }
  // inter-player tribute: the weaker side pays the stronger daily
  if (G.pvpDiplo && G.pvpDiplo.tribRate > 0) {
    const pow0 = G.units.filter(u => u.alive && u.side === 0).reduce((a, u) => a + (typeof unitValue === 'function' ? unitValue(u) : 1), 0);
    const pow1 = G.units.filter(u => u.alive && u.side === 1).reduce((a, u) => a + (typeof unitValue === 'function' ? unitValue(u) : 1), 0);
    const rate = G.pvpDiplo.tribRate;
    if (pow0 < pow1 && G.res.money >= rate) { G.res.money -= rate; P1.res.money += rate; }
    else if (pow1 <= pow0 && P1.res.money >= rate) { P1.res.money -= rate; G.res.money += rate; }
  }
}
function p1Trade(fid, res, buying) { // player-2 trade against the shared world stock, own treasury
  const P1 = G.p1; if (!P1) return;
  const price = tradePrice(fid, res, buying); if (price == null) return;
  const q = tradeAmount(res), total = price * q;
  const rb = regionTradeBlock(fid, res, buying, q); if (rb) { log(rb, 'bad'); return; }
  if (buying) {
    if (P1.res.money < total) { log('Cidade rival sem moeda para importar.', 'bad'); return; }
    P1.res.money -= total;
    const dst = G.buildings.find(b => b.built && b.owner === 1 && B[b.type].storage && storageAccepts(b, res)) || G.buildings.find(b => b.built && B[b.type].storage && storageAccepts(b, res));
    if (dst) { const put = Math.min(q, B[dst.type].storage.cap - storeUsed(dst)); dst.store[res] = (dst.store[res] || 0) + put; RESRAW[res] = (RESRAW[res] || 0) + put; }
  } else {
    if ((G.res[res] || 0) < q) { log('Estoque insuficiente para vender.', 'bad'); return; }
    G.res[res] -= q; P1.res.money += total;
  }
  regionTradeApply(fid, res, buying, q);
}
function proposePvpTreaty(kind) {
  if (G.mp && G.mp.active && !G.mp.replaying) { mpRecord({ k: 'pdiplo', kind }); return; }
  applyPvpDiplo(kind);
}
function applyPvpDiplo(kind) {
  G.pvpDiplo = G.pvpDiplo || { napUntil: 0, trade: false, tribRate: 0 };
  if (kind === 'nap') { G.pvpDiplo.napUntil = G.time + 30; log('Trégua PvP: 30 dias sem ataques diretos entre as cidades.', 'event'); }
  else if (kind === 'trade') { G.pvpDiplo.trade = true; log('Acordo comercial entre rivais: preços 10% melhores para os dois.', 'event'); }
  else if (kind === 'trib') { G.pvpDiplo.tribRate = 50; log('Tributo entre rivais: o lado mais fraco paga 50₴/dia ao mais forte.', 'event'); }
}
function totalPop1() { return G.p1 ? (G.p1.pop.commoners + G.p1.pop.engineers + (G.p1.pop.scientists || 0)) : 0; }
registerSystem({ name: 'pvp04', phase: 'day', order: 58, fn: pvpDay });
registerSystem({ name: 'pmc04', phase: 'day', order: 69, fn: pmcDay });
function diplomacyDay() { // treaty tribute: player pays the faction daily while the pact holds
  if (!G.region) return;
  for (const f in G.region.diplo) {
    const D = G.region.diplo[f];
    if (D.tribRate > 0 && D.nap > G.time) {
      G.res.money -= D.tribRate;
      if (Math.floor(G.time) % 10 === 0) log(`Tributo a ${FACTIONS[f].short}: −${D.tribRate}₴.`, 'warn');
    } else if (D.tribRate > 0 && D.nap <= G.time) D.tribRate = 0;
  }
}
registerSystem({ name: 'diplomacia04', phase: 'day', order: 60, fn: diplomacyDay });
function falloutDay() {
  if (G.empTiles && G.empTiles.length) { let ch = false; for (let i = G.empTiles.length - 1; i >= 0; i--) if (G.time >= G.empTiles[i].until) { G.nets.power[G.empTiles[i].i] = 1; G.empTiles.splice(i, 1); ch = true; } if (ch) { G.netVer++; log('A rede elétrica queimada pelo EMP foi restaurada (7 dias).', 'event'); } }
  if (!G.fallout || !G.fallout.length) return;
  for (let i = G.fallout.length - 1; i >= 0; i--) {
    const f = G.fallout[i];
    if (G.time > f.until) { G.fallout.splice(i, 1); continue; }
    f.x = clamp(f.x + f.wx, -f.r, MAP_W + f.r); f.y = clamp(f.y + f.wy, -f.r, MAP_H + f.r); // pluma deriva com o vento, presa ao mapa
    for (const u of G.units) if (u.alive && u.kind === 'inf' && dist(u.x, u.y, f.x, f.y) < f.r) { const bb = inBuilding(u); if (!(bb && B[bb.type].bunker)) infCasualties(u, Math.max(1, Math.round(u.men * 0.02)), null); }
    for (const b of G.buildings) if (b.built && dist(bcx(b), bcy(b), f.x, f.y) < f.r && B[b.type].housing) b.sat = Math.max(0, (b.sat || 50) - 5);
  }
}
registerSystem({ name: 'fallout04', phase: 'day', order: 74, fn: falloutDay });
function nukeAiDay() { // one-time retaliation ~30 days after your first detonation
  if (!G.nukeFirstUseAt || G.nukeRetaliated || G.time < G.nukeFirstUseAt + 30 || rng() > 0.02) return;
  const targets = G.buildings.filter(b => b.built && !(b.owner === 1) && B[b.type].housing);
  if (!targets.length) return;
  const t = targets[(rng() * targets.length) | 0];
  G.nukeRetaliated = true;
  log('Um silo rival lançou uma ogiva de TEATRO contra a sua cidade!', 'bad');
  nukeDetonate(bcx(t), bcy(t), 'bombaTeatro', 1);
}
registerSystem({ name: 'nukeai04', phase: 'day', order: 75, fn: nukeAiDay });

// ---------- urban espionage: named infiltrators, sabotage, counter-intelligence ----------
function hireCitySpy() {
  if (!canAfford({ money: 300 })) { log('Espião urbano: faltam 300₴.', 'bad'); return; }
  pay({ money: 300 });
  G.citySpies = G.citySpies || [];
  const names = ['Raposa', 'Toupeira', 'Coruja', 'Fantasma', 'Andorinha', 'Viperino'];
  const sp = { name: names[(G.citySpies.length + ((rng() * names.length) | 0)) % names.length], until: G.time + 180 };
  G.citySpies.push(sp);
  log(`Agente urbano "${sp.name}" infiltrado por 180 dias (sabotagem e vazamentos).`, 'event');
}
function toggleCounterIntel() {
  G.counterIntel = !G.counterIntel;
  log(`Contra-inteligência urbana ${G.counterIntel ? 'ativada (8₴/dia, agentes inimigos caem mais rápido)' : 'desativada'}.`, 'event');
}
function spyUrbanDay() {
  if (!G.citySpies || !G.citySpies.length) { if (G.counterIntel) G.res.money -= 8; return; }
  if (G.counterIntel) G.res.money -= 8;
  for (let i = G.citySpies.length - 1; i >= 0; i--) {
    const sp = G.citySpies[i];
    G.res.money -= 3; // handler payments leak from the treasury
    const catchP = (G.counterIntel ? 0.03 : 0.012);
    if (rng() < catchP) { G.citySpies.splice(i, 1); G.soc.morale = clamp(G.soc.morale - 2, 0, 100); log(`Contra-inteligência pegou o agente "${sp.name}" — escândalo abafado.`, 'warn'); continue; }
    if (rng() < 0.02) { // sabotage a random built workplace for 5 days
      const cands = G.buildings.filter(b => b.built && B[b.type].workers && !(b.sabotUntil > G.time));
      if (cands.length) { const b = cands[(rng() * cands.length) | 0]; b.sabotUntil = G.time + 5; b.sabotPrio = b.priority; b.priority = 0; log(`Sabotagem: ${B[b.type].name} parou por 5 dias (investigue a equipe).`, 'bad'); }
    }
    if (G.time >= sp.until) { G.citySpies.splice(i, 1); log(`Agente "${sp.name}" expirou e sumiu com o pagamento final.`, 'warn'); }
  }
  for (const b of G.buildings) if (b.sabotUntil && G.time >= b.sabotUntil) { b.priority = b.sabotPrio || 1; delete b.sabotUntil; }
}
registerSystem({ name: 'espionagem04', phase: 'day', order: 73, fn: spyUrbanDay });

// boat visuals hook (same pattern as cidade_ui)
if (typeof window !== 'undefined' && typeof window.render === 'function') {
  const r04 = window.render;
  window.render = function () {
    const out = r04.apply(this, arguments);
    try {
      const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
      g.save(); drawBoats04(g); g.restore();
    } catch (e) { /* visuals never break the game */ }
    return out;
  };
}
