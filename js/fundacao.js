'use strict';
// =====================================================================
// FUNDAÇÃO DE SISTEMAS (0.16): os 10 trilhos sobre os quais os updates
// seguintes rodam — pops/coortes, ledger econômico, necessidades por
// bairro, ordens/rotas, território, diplomacia, serviços por área,
// eventos, e ganchos de persistência/performance. Sem duplicar o que
// já existe: consome classes.js, zoning.js, needs.js, regional.js.
// =====================================================================

function ensureFund() {
  const P = G.pop;
  if (P.youth === undefined) P.youth = 0;
  if (!G.ledger) G.ledger = [];
  if (!G.priceShock) G.priceShock = {};
  if (!G.cargoRoutes) G.cargoRoutes = [];
  if (!G.districtNeeds) G.districtNeeds = {};
  if (G.diploRep === undefined) G.diploRep = 50;
  if (G.laws.assistencia === undefined) G.laws.assistencia = 'nenhuma';
  if (G.laws.soldo === undefined) G.laws.soldo = 'dinheiro';
}

// ---------- ritmo de eventos/desastres: intervalo de 15–50 dias + 0,5%/dia sempre possível ----------
function eventPacingOk() {
  if (typeof G === 'undefined' || !G) return true;
  if (G._lastBigEvent === undefined) G._lastBigEvent = -99;
  if (rng() < 0.005) return true; // 0,5% ao dia: algo sempre pode acontecer
  const gap = G.time - G._lastBigEvent;
  if (gap < 15) return false;
  if (gap >= 50) return true;
  return rng() < (gap - 15) / 35 * 0.6; // rampa entre 15 e 50 dias
}
function eventPacingMark() { if (typeof G !== 'undefined' && G) G._lastBigEvent = G.time; }

// ---------- S1: coortes etárias (jovens maturam; adultos viram dependentes) ----------
function popsDay() {
  ensureFund();
  const P = G.pop;
  const matured = Math.floor((P.youth || 0) * 0.01);
  if (matured > 0) { P.youth -= matured; P.commoners += matured; }
  const retired = Math.floor(P.commoners * 0.0012);
  if (retired > 0) P.commoners -= retired; // aposentado vira dependente (conta no agregado de classes.js)
  G._lightMode = totalPop() > 80000;
}

// ---------- S2: ledger diário + inflação do caixa + choques de preço ----------
function priceShockMult(res) {
  const s = G.priceShock && G.priceShock[res];
  return s && G.time < s.until ? s.mult : 1;
}
function shockPrices(resArr, mult, days) {
  G.priceShock = G.priceShock || {};
  for (const k of resArr) if (RES[k]) G.priceShock[k] = { until: G.time + (days || 10), mult };
}
function ledgerDay() {
  ensureFund();
  const lb = G.lastBudget || {};
  let tribOut = 0;
  if (G.region) for (const f in G.region.diplo) if (G.region.diplo[f].tribRate > 0 && G.region.diplo[f].nap > G.time) tribOut += G.region.diplo[f].tribRate;
  G.ledger.push({ d: Math.floor(G.time), tax: Math.round(lb.tax || 0), upkeep: Math.round(lb.upkeep || 0), services: Math.round(lb.services || 0), pensions: Math.round(lb.pensions || 0), trade: Math.round(lb.trade || 0), narco: Math.round(lb.narco || 0), tribIn: Math.round(G._tribInDay || 0), tribOut, net: Math.round(G._netUpkeepDay || 0) });
  G._tribInDay = 0;
  if (G.ledger.length > 60) G.ledger.shift();
  const s = G.soc;
  if (G.res.money > 0 && s.inflation > 15) G.res.money -= Math.floor(G.res.money * (s.inflation / 100) * 0.0015); // caixa parado desvaloriza
}
// choque de preço quando território muda de mãos ou guerra é declarada (ganchos)
(function hookShocks() {
  if (typeof transferNode === 'function') {
    const tn = transferNode;
    transferNode = function (id, owner, garrison) {
      const r = tn.apply(this, arguments);
      const n = rNode(id);
      if (n && n.owner !== undefined) { const prod = RN()[id].prod || {}; shockPrices(Object.keys(prod), 1.3, 10); }
      if (typeof G !== 'undefined' && G && G.region) { /* refugiados de guerra (S8) abaixo, via wrapper próprio */ }
      return r;
    };
  }
  if (typeof declareWar === 'function') {
    const dw = declareWar;
    declareWar = function (fid) {
      const r = dw.apply(this, arguments);
      if (typeof G !== 'undefined' && G && G.region) {
        shockPrices(['ammo', 'steel', 'diesel'], 1.25, 10);
        if (G.diploRep === undefined) G.diploRep = 50;
      }
      return r;
    };
  }
  if (typeof regionPriceMult === 'function') {
    const rp = regionPriceMult;
    regionPriceMult = function (fid, res, buying) { return rp.apply(this, arguments) * (typeof priceShockMult === 'function' ? priceShockMult(res) : 1); };
  }
})();

// ---------- S3+S7: necessidades e serviços por bairro/distrito ----------
function districtNeedsDay() {
  ensureFund();
  if (typeof districtStats !== 'function' || !G.districts || !G.districts.length) return;
  const DS = districtStats();
  const byDist = {};
  for (const b of G.buildings) {
    if (!b.built) continue;
    const id = districtOf(b); if (!id) continue;
    const x = byDist[id] || (byDist[id] = { shop: 0, school: 0, health: 0, police: 0, temple: 0, leisure: 0, industry: 0, faiths: {} });
    const d = B[b.type];
    if (d.shop) x.shop++;
    if (d.school) x.school++;
    if (d.health) x.health++;
    if (d.police) x.police++;
    if (d.leisure) x.leisure++;
    if (b.type === 'templo' || b.type === 'mesquita' || b.type === 'igrejaCat') { x.temple++; x.faiths[b.type] = (x.faiths[b.type] || 0) + 1; }
    if (d.workers && !d.housing && !d.shop && !d.school && !d.health && !d.leisure) x.industry++;
  }
  let badDistricts = 0;
  for (const id in DS) {
    const st = DS[id], x = byDist[id] || { shop: 0, school: 0, health: 0, police: 0, temple: 0, leisure: 0, industry: 0, faiths: {} };
    const food = x.shop > 0 ? 1 : Math.max(0.15, st.jobs > 0 ? 0.5 : 0.25);
    const unemp = st.pop > 0 ? clamp(1 - st.jobs / Math.max(1, st.pop * 0.4), 0, 1) : 0;
    const crime = clamp(unemp * 55 + (G.ineq || 0) * 0.3 - x.police * 18, 0, 100);
    G.districtScore = G.districtScore || {};
    G.districtScore[id] = clamp((st.sat || 50) * 0.7 + (100 - crime) * 0.3, 0, 100); // alimenta a migração interna (pops.js)
    const prev = G.districtNeeds[id] || { trash: 0 };
    let trash = prev.trash || 0;
    if (st.pop > 150) trash += x.health > 0 ? -4 : 3; else trash = Math.max(0, trash - 1);
    trash = clamp(trash, 0, 100);
    const faiths = Object.keys(x.faiths || {}).length;
    G.districtNeeds[id] = { food, crime: Math.round(crime), trash: Math.round(trash), school: x.school, temple: x.temple, faiths, leisure: x.leisure, industry: x.industry, heatOff: !!G.heatOffDistricts?.[id] };
    if (food < 0.4 || trash > 70) badDistricts++;
    if (faiths >= 2 && rng() < 0.02) log(`Tensão religiosa no ${G.districts.find(dd => dd.id === +id)?.name || 'distrito'}: templos rivais disputam fiéis.`, 'warn');
    // crime alto já alimenta as incursões de gangue via gangPressure() em scheduleRaids()
    // escola do bairro forma técnico local (além da educationDay global)
    if (x.school > 0 && G.pop.commoners > 200 && rng() < 0.3) { G.pop.commoners--; G.pop.engineers++; }
  }
  if (badDistricts > 0) G.soc.morale = clamp(G.soc.morale - 0.2 * badDistricts, 0, 100);
  // lazer da elite: sem clube/parque, a elite radicaliza (classes satisfeitas não conspiram)
  if ((G.pop.elite || 0) > 20 && !G.buildings.some(b => b.built && (b.type === 'clube' || b.type === 'parque'))) G.soc.radical = clamp((G.soc.radical || 0) + 0.3, 0, 100);
}

// ---------- S4: rotas fixas de carga + requisição civil ----------
function cargoDay() {
  ensureFund();
  if (!G.cargoRoutes.length) return;
  for (let i = G.cargoRoutes.length - 1; i >= 0; i--) {
    const r = G.cargoRoutes[i];
    const src = bById(r.from), dst = bById(r.to);
    if (!src || !dst) { G.cargoRoutes.splice(i, 1); continue; }
    const have = src.store[r.res] || 0;
    const dstCap = (typeof isStorage === 'function' && isStorage(dst) && B[dst.type].storage) ? B[dst.type].storage.cap : Infinity;
    const space = Math.max(0, dstCap - storeUsed(dst));
    const amt = Math.min(r.amount || 10, have, space, 12); // nunca estoura o armazém de destino
    if (amt > 0 && G.res.diesel >= amt * 0.1) { src.store[r.res] -= amt; dst.store[r.res] = (dst.store[r.res] || 0) + amt; G.res.diesel -= amt * 0.1; }
  }
}
function requisitionBuses(lineId, x, y) {
  if (!G.lines) return 'Sem linhas de ônibus.';
  const line = G.lines.find(l => l.id === lineId);
  if (!line || line.rail) return 'Linha inválida para requisição.';
  const buses = (G.buses || []).filter(b => b.line === lineId);
  if (!buses.length) return 'Nenhum ônibus ativo nesta linha.';
  // cada ônibus leva 8 homens: só o que cabe no teto militar e na mão de obra disponível
  const room = Math.max(0, Math.min(buses.length * 8, soldierCap() - soldierCount(), laborPool()));
  const squads = Math.floor(room / 8);
  if (squads <= 0) return 'Sem recrutas disponíveis: o teto militar ou a mão de obra acabou.';
  let removed = 0;
  G.buses = G.buses.filter(b => !(b.line === lineId && removed < squads && ++removed));
  const stop = line.stops && line.stops[0];
  const bx = stop && typeof stop.x === 'number' ? stop.x : (x || 250), by = stop && typeof stop.y === 'number' ? stop.y : (y || 250);
  for (let i = 0; i < squads; i++) spawnInf('regulares', 0, bx + (i % 3), by + ((i / 3) | 0));
  log(`Requisição civil: ${squads} ônibus viraram transporte de tropa — ${squads * 8} soldados embarcados.`, 'event');
  return null;
}

// ---------- S5/S6: vácuo pós-colapso, traição, intimidação ----------
function fundDiploDay() {
  ensureFund();
  const R = G.region; if (!R) return;
  // vácuo: bandos ocupam nós órfãos vizinhos
  for (const id in R.nodes) {
    const n = R.nodes[id];
    if (n.owner === null && id !== 'capital' && neighbors(id).some(([v]) => R.nodes[v].owner === 'bandos') && rng() < 0.04) {
      transferNode(id, 'bandos', Math.max(5, n.mil * 0.4));
      rNews(`Bandos ocuparam ${RN()[id].name} no vácuo do colapso.`, 'bad');
    }
  }
  // traição: facção beligerante/saqueadora rompe trégua quando a relação azeda
  for (const f of FAC_IDS) {
    const D = R.diplo[f], F = R.fac[f];
    if (F.collapsed || D.war || D.vassal) continue;
    const doc = doctrineOf(f);
    if ((doc === 'beligerante' || doc === 'saqueadora') && (D.nap > G.time || D.trade) && G.factions[f].rel < -20 && rng() < 0.02) {
      D.nap = -1; D.trade = false; D.war = true; G.factions[f].rel = -70;
      for (const o of FAC_IDS) if (o !== f) G.factions[o].rel += 5;
      rNews(`${FACTIONS[f].name} RASGOU o acordo e atacará quando puder. As outras facções repudiam a traição.`, 'bad');
    }
  }
}
function factionWealth(F) { let w = 0; for (const k in F.stocks) if (RES[k]) w += (F.stocks[k] || 0) * RES[k].price; return w; }
function deductStocks(F, amount) {
  let remaining = amount;
  const keys = Object.keys(F.stocks).filter(k => RES[k] && F.stocks[k] > 0).sort((a, b) => F.stocks[b] * RES[b].price - F.stocks[a] * RES[a].price);
  for (const k of keys) { if (remaining <= 0) break; const take = Math.min(F.stocks[k], remaining / Math.max(1, RES[k].price)); F.stocks[k] -= take; remaining -= take * RES[k].price; }
  return amount - remaining;
}
function intimidateFaction(fid) {
  const D = G.region.diplo[fid], F = G.region.fac[fid];
  if (!D || !F || F.collapsed) return 'Facção indisponível.';
  if (D.vassal) return 'Já é seu vassalo.';
  if ((D.intimCd || 0) > G.time) return 'Ameaça recente demais: aguarde.';
  const fMil = (F.mil0 || 1) * (G.factions[fid].strength || 1);
  if (playerPower() < fMil * 2.2) return `${FACTIONS[fid].short} não teme suas ameaças ainda.`;
  const gain = Math.min(800, factionWealth(F) * 0.15);
  const got = deductStocks(F, gain);
  G.res.money += got;
  G.factions[fid].rel -= 10;
  D.intimCd = G.time + 30;
  rNews(`Intimidação: ${FACTIONS[fid].short} pagou ${Math.round(got)}₴ de tributo para manter a paz.`, 'good');
  return null;
}

// ---------- S8: escândalo nomeado + refugiados + previsão ----------
function fundEventsDay() {
  ensureFund();
  const s = G.soc;
  // escândalo: ministro nomeado desviar dinheiro quando a corrupção sobe
  if (s.corruption > 55 && (G._scandalCd || 0) < G.time && G.politics && G.politics.cabinet && rng() < 0.03) {
    const posts = Object.keys(G.politics.cabinet).filter(p => G.politics.cabinet[p]);
    if (posts.length) {
      const post = posts[(rng() * posts.length) | 0], c = G.politics.cabinet[post];
      G._scandalCd = G.time + 45;
      const q = Math.min(1500, Math.floor((G.res.money || 0) * 0.2) + 200);
      showEvent({
        title: 'Escândalo nacional', text: `${c.name || 'Um ministro'} foi pego desviando ${q}₴ em contratos. A imprensa quer a cabeça; o partido, silêncio.`,
        options: [
          { label: 'Demitir e punir', desc: `Recupera ${q}₴ e corta 8 de corrupção. O bloco dele se ressente.`, fx: () => { if (typeof dismiss === 'function') dismiss(post, true); G.res.money += q; s.corruption = clamp(s.corruption - 8, 0, 100); } },
          { label: 'Abafar o caso', desc: 'Corrupção +4, aprovação −5 quando vazar.', fx: () => { s.corruption = clamp(s.corruption + 4, 0, 100); s.approval = clamp((s.approval || 50) - 5, 0, 100); } },
        ],
      });
    }
  }
  // previsão de desastre: próxima estação perigosa visível
  const dw = (typeof daysToWinter === 'function') ? daysToWinter() : -1;
  const si = seasonIdx();
  if (si === 0) G.forecastTxt = dw > 0 ? `🌨 Inverno em ${Math.ceil(dw)} dias` : '🌨 Inverno agora — geada';
  else if (si === 1) G.forecastTxt = '🌧 Primavera: risco de enchente no degelo';
  else if (si === 2) G.forecastTxt = '☀ Verão seco: cuidado com a água';
  else G.forecastTxt = '🍂 Outono: preparando o inverno';
}
// refugiados de guerra: transferência de nó com dono anterior gera fluxo
(function hookRefugees() {
  if (typeof transferNode !== 'function') return;
  const tn = transferNode;
  transferNode = function (id, owner, garrison) {
    const prev = rNode(id) && rNode(id).owner;
    const r = tn.apply(this, arguments);
    if (prev && prev !== owner && prev !== 'player' && owner !== prev && typeof G !== 'undefined' && G && G.region && rng() < 0.35) {
      const n = 15 + ((rng() * 60) | 0);
      if (typeof addImmigrants === 'function') addImmigrants(n);
      else G.pop.commoners += n;
      rNews(`${n} refugiados de ${RN()[id].name} chegaram à sua cidade.`, 'event');
    }
    return r;
  };
})();

// ---------- gargalo visível (S2/S9): por que este prédio parou ----------
function buildingBlockReason(b) {
  if (!b) return [];
  const d = B[b.type];
  if (!b.built) return ['em construção'];
  const r = [];
  if (b.fire) r.push('em chamas');
  if (b.broken) r.push('quebrado — precisa de peças');
  if (d.power && b.grid !== undefined && b.grid < 0) r.push('sem energia (fora da rede)');
  if (accessTile(b) < 0) r.push('sem acesso viário para caminhões');
  if (d.workers && (b.staff || 0) < d.workers * 0.3) r.push('sem pessoal suficiente');
  if (d.heat && getTemp() < 5 && !b.heated && !b.heatOff) r.push('sem aquecimento');
  if (b.need) { const miss = Object.keys(b.need).filter(k => (b.store[k] || 0) < b.need[k]); if (miss.length) r.push('aguardando materiais: ' + miss.map(k => RES[k].short).join(', ')); }
  const missIn = []; for (const k in (d.in || {})) if ((b.store[k] || 0) < 0.01 && (G.res[k] || 0) < 1) missIn.push(RES[k].short);
  if (missIn.length) r.push('sem insumo: ' + missIn.join(', '));
  if (G.cascade && d.out) r.push('cadeia travada: falta ' + G.cascade);
  if (!r.length) r.push((b.eff || 0) > 0.1 ? 'operando' : 'parado por baixa eficiência (insumo ou pessoal)');
  return r;
}

// ---------- S3+: manutenção de rede por distância (cache por netVer) ----------
const NETDIST = {};
function netDistField(net) {
  const ent = NETDIST[net] || (NETDIST[net] = { ver: -1, dist: null, ref: null });
  if (ent.ver === G.netVer && ent.dist && ent.ref === G.nets[net]) return ent.dist; // cache por rede, não só por versão (não vaza entre partidas)
  const dist = new Int32Array(MAP_W * MAP_H).fill(9999);
  const arr = G.nets[net], q = [];
  const isSrc = b => b.built && (net === 'power' ? (B[b.type].gen || B[b.type].substation) : net === 'water' ? B[b.type].water : B[b.type].heatOut);
  for (const b of G.buildings) if (isSrc(b)) for (let j = b.y; j < b.y + b.h; j++) for (let i = b.x; i < b.x + b.w; i++) { if (!inb(i, j)) continue; const k = idx(i, j); if (dist[k] > 0) { dist[k] = 0; q.push(k); } } // fonte semeia mesmo fora da rede; propagação só por tiles de rede
  let qi = 0;
  while (qi < q.length) {
    const k = q[qi++], d = dist[k] + 1, x = k % MAP_W, y = (k / MAP_W) | 0;
    if (x > 0 && arr[k - 1] && dist[k - 1] > d) { dist[k - 1] = d; q.push(k - 1); }
    if (x < MAP_W - 1 && arr[k + 1] && dist[k + 1] > d) { dist[k + 1] = d; q.push(k + 1); }
    if (y > 0 && arr[k - MAP_W] && dist[k - MAP_W] > d) { dist[k - MAP_W] = d; q.push(k - MAP_W); }
    if (y < MAP_H - 1 && arr[k + MAP_W] && dist[k + MAP_W] > d) { dist[k + MAP_W] = d; q.push(k + MAP_W); }
  }
  ent.dist = dist; ent.ver = G.netVer; ent.ref = G.nets[net];
  return dist;
}
function netUpkeepDay() {
  ensureFund();
  let cost = 0;
  for (const net of NETS) {
    const dist = netDistField(net), arr = G.nets[net];
    // custo suave: base por tile + penalidade de distância limitada (rede longa incomoda, não falencia)
    for (let k = 0; k < arr.length; k++) { if (!arr[k]) continue; const d = dist[k]; cost += 0.0004 + (d > 40 && d < 9000 ? Math.min(0.0016, (d - 40) * 0.00004) : 0); }
  }
  cost = Math.round(cost * 10) / 10;
  G._netUpkeepDay = cost;
  if (cost > 0) G.res.money -= cost;
}

// ---------- S5+: deslizamento em encosta na chuva ----------
function nearRetaining(b) {
  for (const o of G.buildings) if (o.type === 'muroArrimo' && o.built && dist(bcx(o), bcy(o), bcx(b), bcy(b)) < 5) return true;
  return false;
}
function slideDay() {
  if (!G.rain && !(G.floods && G.floods.length)) return;
  for (const b of G.buildings) {
    if (!b.built || B[b.type].wall) continue;
    const sd = slopeDiff(Math.max(0, b.x - 2), Math.max(0, b.y - 2), Math.min(b.w, 6) + 4, Math.min(b.h, 6) + 4); // encosta ao redor do prédio também desliza
    if (sd < 18 || nearRetaining(b)) continue;
    if (rng() < (sd - 18) * 0.004) {
      damageBuilding(b, b.maxHp * 0.25, 2);
      b.condition = Math.max(5, (b.condition || 100) - 25);
      if (B[b.type].housing && (b.residents || 0) > 0 && typeof killPop === 'function') killPop(1 + ((rng() * 3) | 0));
      if (typeof fxText === 'function') fxText(bcx(b), bcy(b) - 1, 'DESLIZAMENTO', '#ff9a5a');
      if ((G._slideCd || 0) < G.time) { log(`Deslizamento de encosta atingiu ${B[b.type].name}: danos e vítimas. Um Muro de Contenção protege o entorno.`, 'bad'); G._slideCd = G.time + 5; }
      break;
    }
  }
}

// ---------- S3/S5+: crescimento espontâneo e caducidade de zona ----------
function spontDay() {
  if ((G.cov.housingCap || 0) >= totalPop() * 1.05) return;
  if (rng() > 0.3) return;
  const code = Object.keys(ZONES()).map(Number).find(c => ZONES()[c].demand === 'res');
  const type = code !== undefined && ladder(code)[0];
  if (!type || !G.streets || !G.streets.segs.length) return;
  const d = B[type];
  for (let t = 0; t < 16; t++) {
    const s = G.streets.segs[(rng() * G.streets.segs.length) | 0];
    if (!s || s.tunnel || (RTYPES()[s.type] && RTYPES()[s.type].noAccess)) continue;
    const a = s.pts[(rng() * (s.pts.length - 1)) | 0], bpt = s.pts[s.pts.indexOf(a) + 1];
    if (!bpt) continue;
    const L = Math.hypot(bpt[0] - a[0], bpt[1] - a[1]); if (L < 2) continue;
    const ux = (bpt[0] - a[0]) / L, uy = (bpt[1] - a[1]) / L;
    if (Math.abs(ux) < 0.7 && Math.abs(uy) < 0.7) continue; // só vias quase em eixo
    const horiz = Math.abs(ux) >= Math.abs(uy);
    const side = rng() < 0.5 ? 1 : -1;
    const rot = horiz ? (side > 0 ? 2 : 0) : (side > 0 ? 1 : 3);
    const w = rot & 1 ? d.h : d.w, h = rot & 1 ? d.w : d.h;
    const off = RTYPES()[s.type].width / 2 + 0.5 + (horiz ? h : w) / 2;
    const tt2 = rng();
    const cxp = a[0] + ux * L * tt2 + (-uy * side) * off, cyp = a[1] + uy * L * tt2 + (ux * side) * off;
    if (typeof landValueAt === 'function' && landValueAt(cxp, cyp) < 45) continue;
    const px = Math.round((cxp - w / 2) * 2) / 2, py = Math.round((cyp - h / 2) * 2) / 2;
    if (typeof slopeBlocked === 'function' && slopeBlocked(coarseOf(px), coarseOf(py), w, h)) continue;
    if (!canPlace(type, px, py, false, rot).ok) continue;
    if (accessTile({ x: coarseOf(px), y: coarseOf(py), w, h }) < 0) continue;
    const nb = placeBuilding(type, px, py, false, false, rot);
    if (nb) { if (typeof autoNet === 'function') autoNet(nb); Object.assign(nb, { zone: code, level: 0, var: (rng() * 4) | 0, selfBuild: true, up: 0, down: 0 }); return; }
  }
}
function zoneExpiryDay() {
  if (Math.floor(G.time) % 7 !== 0) return;
  let erased = 0;
  for (let f = 0; f < FW * FH && erased < 2000; f += 37) {
    if (!G.zone[f]) continue;
    const fx = f % FW, fy = (f / FW) | 0, x = fx >> 1, y = fy >> 1;
    if (!inb(x, y)) continue;
    const k = idx(x, y);
    let hasNet = G.nets.power[k] || G.nets.water[k] || G.nets.heat[k];
    if (!hasNet) outer2: for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) { if (inb(i, j) && (G.nets.power[idx(i, j)] || G.nets.water[idx(i, j)] || G.nets.heat[idx(i, j)])) { hasNet = true; break outer2; } }
    if (hasNet) continue; // zona colada na rede não caduca
    let used = false;
    outer1: for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) { if (!inb(i, j)) continue; const bid = G.bgrid[idx(i, j)]; if (bid) { const bb = BIDX.get(bid); if (bb && bb.zone) { used = true; break outer1; } } }
    if (used) continue;
    G.zone[f] = 0; erased++;
  }
  if (erased) G.zoneVer = (G.zoneVer || 0) + 1;
}
function poorSpot(x, y) {
  if (typeof landValueAt === 'function' && landValueAt(x, y) < 32) return true;
  if (typeof slopeDiff === 'function' && slopeDiff(x, y, 3, 3) > 14) return true;
  for (let j = y - 1; j <= y + 1; j++) for (let i = x - 1; i <= x + 1; i++) if (inb(i, j) && G.terrain[idx(i, j)] === T.WATER) return true;
  return false;
}

registerSystem({ name: 'fund_redes', phase: 'day', order: 56, fn: netUpkeepDay });
registerSystem({ name: 'fund_desliza', phase: 'day', order: 64, fn: slideDay });
registerSystem({ name: 'fund_espont', phase: 'day', order: 65, fn: spontDay });
registerSystem({ name: 'fund_caduca', phase: 'day', order: 66, fn: zoneExpiryDay });
registerSystem({ name: 'fund_pops', phase: 'day', order: 57, fn: popsDay });
registerSystem({ name: 'fund_ledger', phase: 'day', order: 59, fn: ledgerDay });
registerSystem({ name: 'fund_bairros', phase: 'day', order: 60, fn: districtNeedsDay });
registerSystem({ name: 'fund_carga', phase: 'day', order: 61, fn: cargoDay });
registerSystem({ name: 'fund_diplo', phase: 'day', order: 62, fn: fundDiploDay });
registerSystem({ name: 'fund_eventos', phase: 'day', order: 63, fn: fundEventsDay });
