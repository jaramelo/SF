'use strict';
// =====================================================================
// ECONOMIA 2 (0.19): fases econômicas por pesquisa, falência definitiva,
// perecimento de comida, escambo por confiança, mercado global, travas de
// preço, subsídio setorial e gargalos encadeados. Reusa economy.js,
// regional.js e fundacao.js em vez de duplicá-los.
// =====================================================================
const ECO_PHASES = [
  { id: 'eco_sub', name: 'Extrativismo de subsistência', desc: 'Sobreviver: comida, lenha e minério bruto.' },
  { id: 'eco_serv', name: 'Serviços e troca', desc: 'Escambo com as facções liberado.' },
  { id: 'eco_ind', name: 'Indústria secundária', desc: 'Mercado global e travas de preço liberados.' },
  { id: 'eco_ter', name: 'Setor terciário', desc: 'Subsídios setoriais liberados; bônus geral de produção.' },
];
function ensureEco2() {
  if (!G.priceLocks) G.priceLocks = {};
  if (!G.subsidy) G.subsidy = { sector: null, amount: 0 };
  if (G.cascade === undefined) G.cascade = null;
}
function ecoPhase() {
  const R = (G.research && G.research.done) || {};
  return R.eco_ter ? 3 : R.eco_ind ? 2 : R.eco_serv ? 1 : 0;
}
function ecoPhaseMin(p, what) { const ph = ecoPhase(); return ph >= p ? null : `Requer a fase "${ECO_PHASES[p].name}" (pesquise ${DATA.research.techs[ECO_PHASES[p].id] ? DATA.research.techs[ECO_PHASES[p].id].name : p}) para ${what}.`; }

// ---------- bônus de fase + subsídio (hora, depois do orçamento) ----------
function ecoPhaseHour() {
  ensureEco2();
  const ph = ecoPhase();
  if (ph > 0 && G.buildings) {
    const kinds = ph === 1 ? ['com'] : ph === 2 ? ['ind'] : ['ind', 'com', 'agr'], mul = ph === 3 ? 1.04 : 1.03;
    for (const b of G.buildings) if (b.built && B[b.type].zoned && kinds.includes(B[b.type].zkind)) b.eff *= mul;
  }
  const s = G.subsidy;
  if (s && s.sector && s.amount > 0) for (const b of G.buildings) if (b.built && B[b.type].zoned && B[b.type].zkind && sectorOf(B[b.type]) === s.sector) b.eff *= 1.12;
  // gargalo encadeado: energia sobrecarregada ou água zerada trava a indústria a jusante
  G.cascade = (G.power && G.power.ratio < 0.8 && G.power.demand > 1) ? 'energia' : (G.res.water !== undefined && (G.res.water || 0) < 20) ? 'água' : null;
}

// ---------- dia: falência definitiva, perecimento, subsídio ----------
function ecoMadurezaDay() {
  ensureEco2();
  const E = ECO().enterprise;
  for (const b of G.buildings.slice()) {
    if (!b.built) continue; const d = B[b.type];
    if (!(d.zoned && d.zkind && d.zkind !== 'res')) continue;
    if ((b.cash || 0) < E.bankrupt) {
      b.insolDays = (b.insolDays || 0) + 1;
      if (b.insolDays > 6 && rng() < 0.15) { removeBuilding(b, true); log(`Falência definitiva: ${d.name} fechou as portas e o galpão virou ruína.`, 'bad'); }
    } else b.insolDays = 0;
  }
  // comida perece (é o único recurso que estraga); silos/armazéns conservam
  const keep = G.buildings.reduce((a, b) => a + (b.built && (b.type === 'silo' || B[b.type].storage) ? 1 : 0), 0);
  const rate = 0.0025 * (seasonIdx() === 2 ? 1.5 : 1) / (1 + keep * 0.1);
  if (G.res.food > 0) G.res.food *= 1 - rate;
  // subsídio setorial sai do caixa todo dia
  const s = G.subsidy;
  if (s && s.sector && s.amount > 0) {
    if (G.res.money >= s.amount) G.res.money -= s.amount;
    else { s.amount = 0; log('Subsídio cortado: o caixa não aguenta mais.', 'bad'); }
  }
}
function setSubsidy(sector, amount, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'subsidio', sector, amount }); return null; }
  const e = ecoPhaseMin(3, 'subsidiar setores'); if (e) return e;
  G.subsidy = { sector, amount: Math.max(0, Math.round(amount || 0)) };
  log(G.subsidy.sector ? `Subsídio de ${G.subsidy.amount}₴/dia ao setor ${({ ind: 'industrial', com: 'comercial', agr: 'agrícola' })[sector] || sector}.` : 'Subsídio setorial encerrado.', 'event');
  return null;
}

// ---------- escambo por confiança ----------
function barterQuote(fid, giveRes, giveQ, getRes) {
  if (!G.region || !G.region.fac[fid] || !RES[giveRes] || !RES[getRes] || giveQ <= 0) return null;
  const rel = G.factions[fid] ? G.factions[fid].rel : 0;
  const trust = clamp(0.8 + rel / 250, 0.6, 1.2);
  const pGive = RES[giveRes].price * (FACTIONS[fid].buys[giveRes] || 1);
  const pGet = RES[getRes].price * (FACTIONS[fid].sells[getRes] || 1.1);
  return { getQ: Math.floor(giveQ * pGive / Math.max(1, pGet) * trust * 10) / 10, trust };
}
function barterTrade(fid, giveRes, giveQ, getRes, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'barter', fid, giveRes, giveQ, getRes }); return null; }
  const e = ecoPhaseMin(1, 'escambar'); if (e) { log(e, 'bad'); return e; }
  const F = G.region && G.region.fac[fid]; if (!F) return 'Facção indisponível.';
  if (F.collapsed) return `${FACTIONS[fid].short} colapsou.`;
  const q = barterQuote(fid, giveRes, giveQ, getRes); if (!q || q.getQ <= 0) return 'Troca inviável.';
  if ((G.res[giveRes] || 0) < giveQ) return `Estoque insuficiente de ${RES[giveRes].short}.`;
  if ((F.stocks[getRes] || 0) < q.getQ) return `${FACTIONS[fid].short} está sem ${RES[getRes].short}.`;
  G.res[giveRes] -= giveQ;
  G.res[getRes] = (G.res[getRes] || 0) + q.getQ;
  regionTradeApply(fid, giveRes, false, giveQ);
  regionTradeApply(fid, getRes, true, q.getQ);
  G.factions[fid].rel = clamp(G.factions[fid].rel + 0.5, -100, 100);
  log(`Escambo com ${FACTIONS[fid].short}: ${giveQ} ${RES[giveRes].short} por ${q.getQ} ${RES[getRes].short} (confiança ${Math.round(q.trust * 100)}%).`, 'good');
  return null;
}

// ---------- mercado global (sem facção, com taxa) ----------
function globalSellQuote(res, q) {
  const fee = 0.7 * (1 - (G.soc.corruption || 0) / 400);
  return { fee, unit: (RES[res] ? RES[res].price : 0) * fee, total: (RES[res] ? RES[res].price : 0) * fee * q };
}
function globalSell(res, q, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'gsell', res, q }); return null; }
  const e = ecoPhaseMin(2, 'vender ao mercado global'); if (e) { log(e, 'bad'); return e; }
  if (!RES[res]) return 'Recurso desconhecido.';
  if (!(q > 0)) return 'Quantidade inválida.';
  if ((G.res[res] || 0) < q) return `Estoque insuficiente de ${RES[res].short}.`;
  const qt = globalSellQuote(res, q);
  G.res[res] -= q; G.res.money += qt.total;
  log(`Mercado global: vendidos ${q} ${RES[res].short} por ${Math.round(qt.total)}₴ (taxa ${Math.round((1 - qt.fee) * 100)}%).`, 'event');
  return null;
}

// ---------- travas de preço ----------
function setPriceLock(res, min, max, opt) {
  opt = opt || {};
  if (typeof G !== 'undefined' && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'plock', res, min, max }); return null; }
  const e = ecoPhaseMin(2, 'travar preços'); if (e) return e;
  G.priceLocks[res] = { min: +min || 0, max: +max || 0 };
  if (!G.priceLocks[res].min && !G.priceLocks[res].max) delete G.priceLocks[res];
  log(G.priceLocks[res] ? `Trava em ${RES[res].short}: vende só acima de ${G.priceLocks[res].min}₴, compra só abaixo de ${G.priceLocks[res].max}₴.` : `Trava removida de ${RES[res].short}.`, 'event');
  return null;
}

// ---------- integração: trava aplicada ao comércio normal ----------
(function hookTrade() {
  const dt0 = doTrade;
  doTrade = function (fid, res, buying) {
    const L = G && G.priceLocks && G.priceLocks[res];
    if (L) {
      const p = tradePrice(fid, res, buying);
      if (p != null && ((!buying && L.min > 0 && p < L.min) || (buying && L.max > 0 && p > L.max))) {
        log(`Trava de preço: ${buying ? 'compra' : 'venda'} de ${RES[res].short} a ${p.toFixed(1)}₴ bloqueada (${buying ? 'máx' : 'mín'} ${buying ? L.max : L.min}₴).`, 'bad');
        return;
      }
    }
    return dt0.apply(this, arguments);
  };
})();

registerSystem({ name: 'eco_fase', phase: 'hour', order: 12, fn: ecoPhaseHour });
registerSystem({ name: 'eco_madureza', phase: 'day', order: 13, fn: ecoMadurezaDay });
