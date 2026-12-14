'use strict';
// =====================================================================
// MAPA REGIONAL — economias das facções, guerras entre elas, diplomacia,
// espionagem e conquista por Forças Expedicionárias reais.
// Dados estáticos: data/regional.json (posições, produção, rotas).
// Estado dinâmico: G.region.
// =====================================================================

const RN = () => DATA.regional.nodes;
const FAC_IDS = ['krivoy', 'rionegro', 'hanse', 'comuna', 'bandos'];
const FAC_SYMBOL = { krivoy: '▲', rionegro: '●', hanse: '■', comuna: '◆', bandos: '✖' };
const COUNTER_INTEL = { hanse: 0.4, krivoy: 0.3, rionegro: 0.2, comuna: 0.15, bandos: 0.05, null: 0 };
const SPY_MISSIONS = {
  recon:    { name: 'Reconhecimento', days: 2, base: 0.85, desc: 'Revela guarnição, produção e estoques da facção dona por 30 dias.' },
  sabotage: { name: 'Sabotagem', days: 4, base: 0.55, desc: 'Produção do local −60% por 10 dias; queima diesel e munição da facção.' },
  incite:   { name: 'Incitar revolta', days: 6, base: 0.45, desc: 'Derruba a estabilidade; locais instáveis se rebelam e ficam independentes.' },
  steal:    { name: 'Roubo de tecnologia', days: 5, base: 0.4, desc: 'Traz eletrônicos e ligas especiais dos estoques da facção.' },
  infiltrate: { name: 'Infiltrar agente permanente', days: 8, base: 0.5, desc: 'O agente fica disfarçado no local (120 dias): intel contínua do dono; pode ser descoberto.' },
};
const EXP_SPEED = 130; // px de mapa regional por dia

// ---------- Inicialização ----------
function initRegion() {
  const nodes = {};
  for (const [id, n] of Object.entries(RN())) nodes[id] = { owner: n.owner, pop: n.pop, mil: n.mil, garrison: 0, stab: 1, sabotT: -1, reconUntil: -1 };
  if (G.genOpts && G.genOpts.owners === 'sorteadas') { // full-seed generator: neutral nodes dealt to factions by seeded shuffle
    const neu = Object.keys(nodes).filter(id => !nodes[id].owner && id !== 'capital');
    for (let i = neu.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; [neu[i], neu[j]] = [neu[j], neu[i]]; }
    const fs4 = ['krivoy', 'rionegro', 'hanse', 'comuna'];
    neu.forEach((id, i) => { nodes[id].owner = fs4[i % 4]; });
  }
  const fac = {};
  for (const f of FAC_IDS) {
    let mil = 0; for (const id in nodes) if (nodes[id].owner === f) mil += nodes[id].mil;
    fac[f] = { stocks: { food: 300, steel: 200, ammo: 120, diesel: 150, electronics: 10, ligas: 5, medicine: 20, explosives: 20, rha: 30, goods: 40, concrete: 80, plastico: 20, vidro: 20, papel: 20, racao: 30, borracha: 15, solvente: 15, defensivo: 15, farmaco: 8, couro: 15, ceramica: 15, briquete: 20, tecido: 15, oleo: 12, conserva: 12, papelao: 12, isolante: 12, agua: 30, sal: 10, ferramentas: 10, bateria: 8, fibra: 8, c4: 6, uranio: 10 }, mil0: Math.max(1, mil), collapsed: false, hungry: false };
  }
  const diplo = {}; for (const f of FAC_IDS) diplo[f] = { nap: -1, trade: false, alliance: false, embargo: false, war: false };
  G.region = { nodes, fac, diplo, spies: { agents: 0, missions: [] }, exped: [], news: [], sel: null, wonHegemony: false, warlordTitle: 'Warlord' };
}
function rNode(id) { return G.region.nodes[id]; }
function developNode(id, opt) { // investir no local conquistado (sincronizado no PvP)
  opt = opt || {};
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && !opt.replay) { mpRecord({ k: 'nodeDev', id }); return null; }
  const n = rNode(id); if (!n) return 'Nó não encontrado.';
  if ((n.dev || 0) >= 4) return 'Nó já no nível máximo de desenvolvimento.';
  if (G.res.money < 400 || G.res.steel < 20) return 'Investimento: 400₴ + 20 de aço por nível (máx. 4).';
  G.res.money -= 400; G.res.steel -= 20; n.dev = (n.dev || 0) + 1;
  rNews(`${RN()[id].name} desenvolvido (nível ${n.dev}): produção +25%.`, 'good');
  return null;
}
function rNews(msg, type) { G.region.news.unshift({ t: G.time, msg }); if (G.region.news.length > 60) G.region.news.length = 60; log('[Região] ' + msg, type || 'event'); }
function neighbors(id) { const out = []; for (const [a, b, t] of DATA.regional.edges) { if (a === id) out.push([b, t]); else if (b === id) out.push([a, t]); } return out; }
function ownerName(o) { return o === 'player' ? 'Você' : o ? FACTIONS[o].short : 'Independente'; }
function playerNodes() { return Object.keys(G.region.nodes).filter(id => G.region.nodes[id].owner === 'player'); }

// rota mais curta (Dijkstra simples) em px; entroncamento do jogador acelera
function routeDist(from, to) {
  const ids = Object.keys(RN()); const d = {}; const done = new Set();
  for (const i of ids) d[i] = Infinity; d[from] = 0;
  while (done.size < ids.length) {
    let u = null; for (const i of ids) if (!done.has(i) && (u === null || d[i] < d[u])) u = i;
    if (u === null || d[u] === Infinity) break; done.add(u);
    for (const [v, t] of neighbors(u)) { const a = RN()[u], b = RN()[v]; const w = Math.hypot(a.x - b.x, a.y - b.y) * (t === 'ferrovia' ? 0.6 : t === 'rio' ? 0.8 : 1); if (d[u] + w < d[v]) d[v] = d[u] + w; }
  }
  const fast = rNode('entronc') && rNode('entronc').owner === 'player' ? 0.7 : 1;
  return d[to] * fast;
}

// ---------- Simulação diária ----------
function regionDay() {
  if (!G.region) return;
  const R = G.region;
  // economia das facções
  for (const f of FAC_IDS) {
    const F = R.fac[f]; if (F.collapsed) continue;
    let pop = 0, mil = 0;
    for (const id in R.nodes) {
      const n = R.nodes[id]; if (n.owner !== f) continue;
      pop += n.pop; mil += n.mil;
      const prod = RN()[id].prod || {};
      const k0 = n.stab * (G.time < n.sabotT ? 0.4 : 1) * (1 + 0.25 * (n.dev || 0));
      for (const k in prod) F.stocks[k] = Math.min(5000, (F.stocks[k] || 0) + prod[k] * k0);
      n.stab = Math.min(1, n.stab + 0.02);
      if (neighbors(id).some(([v]) => R.nodes[v].owner && R.nodes[v].owner !== f)) n.stab = Math.max(0.15, n.stab - 0.008); // fronteira disputada corrói a estabilidade
    }
    if (f === 'bandos') F.stocks.food = (F.stocks.food || 0) + 15; // vivem de saque
    const cons = pop * 0.0012;
    F.stocks.food = (F.stocks.food || 0) - cons;
    F.stocks.ammo = (F.stocks.ammo || 0) - mil * 0.05;
    F.stocks.diesel = (F.stocks.diesel || 0) - mil * 0.06;
    F.hungry = F.stocks.food < cons * 3;
    const lack = ['food', 'ammo', 'diesel'].filter(k => F.stocks[k] < 0);
    for (const k of lack) F.stocks[k] = 0;
    for (const id in R.nodes) {
      const n = R.nodes[id]; if (n.owner !== f) continue;
      if (lack.includes('food')) { n.pop *= 0.99; n.mil *= 0.97; n.stab = Math.max(0, n.stab - 0.05); }
      if (lack.includes('ammo') || lack.includes('diesel')) n.mil *= 0.985;
      if (!lack.length && F.stocks.food > cons * 5) n.mil = Math.min(Math.max(n.pop / 600, 3), n.mil + n.pop / 10000 * 0.4 + 0.1);
    }
    let milNow = 0; for (const id in R.nodes) if (R.nodes[id].owner === f) milNow += R.nodes[id].mil;
    G.factions[f].strength = clamp(milNow / F.mil0, 0.25, 2.5);
  }
  interFactionTrade();
  // produção dos locais anexados pelo jogador
  for (const id of playerNodes()) {
    if (id === 'capital') continue;
    const n = R.nodes[id]; const prod = RN()[id].prod || {};
    const k0 = 0.6 * n.stab * (G.time < n.sabotT ? 0.4 : 1) * (1 + 0.25 * (n.dev || 0));
    for (const k in prod) { const q = prod[k] * k0; if (q > 0.05) deliverRegional(id, k, q); }
    n.stab = Math.min(1, n.stab + 0.03);
    if (neighbors(id).some(([v]) => R.nodes[v].owner && R.nodes[v].owner !== 'player')) n.stab = Math.max(0.15, n.stab - 0.045); // fronteira disputada
    const up = n.garrison * 0.02; if (G.res.ammo >= up) G.res.ammo -= up; else n.garrison *= 0.97;
  }
  vassalDay();
  // agentes infiltrados: intel contínua, com risco de descoberta
  for (const id in R.nodes) {
    const n = R.nodes[id];
    if (!n.infiltUntil || G.time >= n.infiltUntil) continue;
    n.reconUntil = Math.max(n.reconUntil || -1, G.time + 5);
    if (rng() < 0.005) {
      n.infiltUntil = -1;
      if (n.infiltBy && n.infiltBy !== 'player' && G.factions[n.infiltBy]) G.factions[n.infiltBy].rel -= 15;
      rNews(`O agente infiltrado em ${RN()[id].name} foi descoberto e capturado.`, 'bad');
    }
  }
  aiAggression();
  spyDay();
  expedDay();
  // título de warlord (lore conforme o território)
  { const mn2 = playerNodes().length; const wt = mn2 >= 10 ? 'Imperador Regional' : mn2 >= 7 ? 'Senhor Regional' : mn2 >= 4 ? 'Senhor da Guerra' : mn2 >= 2 ? 'Chefe de Guerra' : 'Warlord';
    if (R.warlordTitle !== wt) { const had = R.warlordTitle && R.warlordTitle !== 'Warlord'; R.warlordTitle = wt; if (had || mn2 >= 2) rNews(`Seu título agora é ${wt} (${mn2} locais sob seu controle).`, 'good'); } }
  // hegemonia
  const total = Object.keys(R.nodes).length, mine = playerNodes().length;
  if (!R.wonHegemony && mine / total >= 0.6) {
    R.wonHegemony = true;
    showEvent({ title: 'Hegemonia Regional', text: `Sua Cidade-Estado controla ${mine} de ${total} locais da região. As juntas, cartéis e comunas negociam nos seus termos. O jogo continua em sandbox.`, options: [{ label: 'Continuar', fx: () => { } }] });
  }
}

// Escambo entre facções: quem tem falta de comida/munição/diesel troca seu maior excedente
// com quem tem sobra. Embargos do jogador não afetam o comércio entre IAs, mas guerras
// recentes (tomada de território) cortam a rota por 10 dias.
const ESSENTIALS = ['food', 'ammo', 'diesel'];
function routeOpen(aOwner, bOwner) { // gargalo: nós do jogador bloqueiam a rota entre facções
  const R = G.region;
  const seen = new Set(), q = [];
  for (const id in R.nodes) if (R.nodes[id].owner === aOwner) { seen.add(id); q.push(id); }
  while (q.length) {
    const id = q.pop();
    if (R.nodes[id].owner === bOwner) return true;
    for (const [v] of neighbors(id)) { if (!seen.has(v) && R.nodes[v].owner !== 'player') { seen.add(v); q.push(v); } }
  }
  return false;
}
function interFactionTrade() {
  const R = G.region, live = FAC_IDS.filter(f => !R.fac[f].collapsed);
  R.feud = R.feud || {};
  for (const buyer of live) {
    const Fb = R.fac[buyer];
    let pop = 0, mil = 0; for (const id in R.nodes) if (R.nodes[id].owner === buyer) { pop += R.nodes[id].pop; mil += R.nodes[id].mil; }
    const need = { food: pop * 0.0012 * 8, ammo: mil * 0.05 * 8, diesel: mil * 0.06 * 8 };
    for (const k of ESSENTIALS) {
      const deficit = need[k] - (Fb.stocks[k] || 0); if (deficit <= 1) continue;
      const seller = live.filter(s => s !== buyer && (R.feud[buyer + s] || -99) < G.time && (R.fac[s].stocks[k] || 0) > 400 && routeOpen(buyer, s)).sort((a, b) => R.fac[b].stocks[k] - R.fac[a].stocks[k])[0];
      if (!seller) continue;
      const Fs = R.fac[seller];
      const q = Math.min(deficit, Fs.stocks[k] * 0.25);
      // paga com o maior estoque que o vendedor não tem em excesso
      const payK = Object.keys(Fb.stocks).filter(x => !ESSENTIALS.includes(x)).sort((a, b) => Fb.stocks[b] - Fb.stocks[a])[0];
      if (!payK || Fb.stocks[payK] < 5) continue;
      const val = q * RES[k].price, payQ = Math.min(Fb.stocks[payK], val / Math.max(1, RES[payK].price));
      const qq = q * (payQ * RES[payK].price) / Math.max(1, val);
      Fs.stocks[k] -= qq; Fb.stocks[k] = (Fb.stocks[k] || 0) + qq;
      Fb.stocks[payK] -= payQ; Fs.stocks[payK] = (Fs.stocks[payK] || 0) + payQ;
    }
  }
}

// entregas regionais: caravana até a alfândega mais próxima da direção do local
function deliverRegional(id, k, q) {
  const n = RN()[id], c = RN().capital;
  const dx = n.x - c.x, dy = n.y - c.y;
  const edge = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
  const posts = G.buildings.filter(b => b.built && B[b.type].border);
  if (!posts.length) { G.res[k] += q * 0.7; return; } // contrabando interno sem alfândega
  const [ex, ey] = edgePos(edge);
  const post = posts.sort((a, b) => dist(bcx(a), bcy(a), ex, ey) - dist(bcx(b), bcy(b), ex, ey))[0];
  const travel = 0.3 + routeDist('capital', id) / 600;
  G.caravans.push({ fid: rNode(id).origOwner || 'bandos', k, q, post: post.id, x0: ex, y0: ey, t0: G.time, arrive: G.time + travel, own: true });
}

function doctrineOf(f) { return (FACTIONS[f] && FACTIONS[f].doctrine) || ''; }
function aiAggression() {
  const R = G.region;
  for (const f of FAC_IDS) {
    const F = R.fac[f]; if (F.collapsed) continue;
    const dm = { beligerante: 1.7, saqueadora: 1.5, mercantil: 0.55, fluvial: 0.7, 'ideológica': 1.1 }[doctrineOf(f)] || 1;
    if (rng() > ((F.hungry ? 0.07 : 0.03) + (playerNodes().length / Math.max(1, Object.keys(R.nodes).length)) * 0.04) * dm) continue; // pressure grows with your hegemony
    const own = Object.keys(R.nodes).filter(id => R.nodes[id].owner === f);
    const cands = [];
    for (const id of own) for (const [v] of neighbors(id)) {
      const n = R.nodes[v]; if (n.owner === f || v === 'capital') continue;
      if (n.owner === 'player') { const d = R.diplo[f]; if (d.vassal || d.nap > G.time || d.alliance || G.factions[f].rel > -30) continue; }
      if (n.owner && n.owner !== 'player' && R.fac[n.owner] && G.region.diplo && false) continue;
      cands.push(v);
    }
    if (!cands.length) continue;
    let force = 0; for (const id of own) force += R.nodes[id].mil * 0.35;
    const tgt = cands.sort((a, b) => defense(a) - defense(b))[0];
    const def = defense(tgt);
    if (force < def * 1.2) continue;
    const n = R.nodes[tgt], prev = n.owner;
    const win = rng() < force / (force + def) + 0.1;
    for (const id of own) R.nodes[id].mil *= win ? 0.9 : 0.8;
    if (!win) { if (prev === 'player') rNews(`${FACTIONS[f].short} atacou ${RN()[tgt].name} e foi repelida pela sua guarnição.`, 'good'); continue; }
    transferNode(tgt, f, force * 0.3);
    if (prev && prev !== 'player') { R.feud = R.feud || {}; R.feud[f + prev] = R.feud[prev + f] = G.time + 10; }
    rNews(`${FACTIONS[f].short} tomou ${RN()[tgt].name} de ${ownerName(prev)}.`, prev === 'player' ? 'bad' : 'event');
  }
}
function defense(id) { const n = rNode(id); return (n.owner === 'player' ? n.garrison : n.mil) * RN()[id].fort * (0.6 + 0.4 * n.stab) + 1; }
function transferNode(id, owner, garrison) {
  const n = rNode(id), prev = n.owner;
  if (!n.origOwner) n.origOwner = prev;
  if (prev && prev !== 'player' && owner === 'player' && G.region.diplo[prev] && G.region.diplo[prev].vassal) {
    G.region.diplo[prev].vassal = false;
    rNews(`${FACTIONS[prev].short} rompeu a vassalagem ao perder ${RN()[id].name} para você.`, 'bad');
  }
  n.owner = owner; n.stab = 0.4;
  if (owner === 'player') { n.garrison = garrison; n.mil = 0; } else { n.mil = garrison; n.garrison = 0; }
  // perda da capital → colapso da facção
  if (prev && prev !== 'player' && RN()[id].type === 'capital') {
    const F = G.region.fac[prev]; F.collapsed = true; G.factions[prev].strength = 0;
    for (const k in G.region.nodes) if (G.region.nodes[k].owner === prev) { G.region.nodes[k].owner = null; G.region.nodes[k].stab = 0.3; }
    rNews(`${FACTIONS[prev].name} COLAPSOU: a capital caiu. Seus territórios ficam independentes.`, 'event');
  }
}
function regionBlocksRaid(f) {
  if (!G.region) return false;
  const d = G.region.diplo[f], F = G.region.fac[f];
  return (F && F.collapsed) || (d && (d.vassal || d.nap > G.time || d.alliance));
}

// ---------- Comércio regional ----------
const TRADE_KEYS = { food: 'food', steel: 'steel', ammo: 'ammo', diesel: 'diesel', electronics: 'electronics', ligas: 'ligas', medicine: 'medicine', explosives: 'explosives', rha: 'rha', narcotics: 'narcotics', fertilizer: 'fertilizer', coal: 'coal', nafta: 'nafta', goods: 'goods', concrete: 'concrete', plastico: 'plastico', vidro: 'vidro', papel: 'papel', racao: 'racao', borracha: 'borracha', solvente: 'solvente', defensivo: 'defensivo', farmaco: 'farmaco', couro: 'couro', ceramica: 'ceramica', briquete: 'briquete', tecido: 'tecido', oleo: 'oleo', conserva: 'conserva', papelao: 'papelao', isolante: 'isolante', agua: 'agua', sal: 'sal', ferramentas: 'ferramentas', bateria: 'bateria', fibra: 'fibra', c4: 'c4', uranio: 'uranio' };
function regionPriceMult(fid, res, buying) {
  if (!G.region || !G.region.fac[fid]) return 1;
  const s = G.region.fac[fid].stocks[res] || 0;
  let m = buying ? clamp(1.4 - s / 500, 0.75, 1.8) : clamp(1.3 - s / 400, 0.6, 1.5);
  if (G.region.diplo[fid].trade) m *= buying ? 0.85 : 1.15;
  if (res === 'food' && !buying && G.region.fac[fid].hungry) m *= 1.4;
  if (doctrineOf(fid) === 'mercantil') m *= buying ? 0.9 : 1.05; // herdeira comercial: compra barato, vende caro
  if (doctrineOf(fid) === 'beligerante') m *= buying ? 1.1 : 0.95;
  return m;
}
function regionTradeBlock(fid, res, buying, q) {
  if (!G.region || !G.region.fac[fid]) return null;
  if (G.region.fac[fid].collapsed) return `${FACTIONS[fid].short} colapsou: não há com quem negociar.`;
  if (G.region.diplo[fid].embargo) return `Embargo em vigor contra ${FACTIONS[fid].short}.`;
  if (G.region.diplo[fid].war) return `Em guerra com ${FACTIONS[fid].short}.`;
  if (buying && TRADE_KEYS[res] && (G.region.fac[fid].stocks[res] || 0) < q) return `${FACTIONS[fid].short} está sem estoque de ${RES[res].name}.`;
  return null;
}
function regionTradeApply(fid, res, buying, q) {
  if (!G.region || !G.region.fac[fid] || !TRADE_KEYS[res]) return;
  const st = G.region.fac[fid].stocks; st[res] = Math.max(0, (st[res] || 0) + (buying ? -q : q));
}

// ---------- Diplomacia ----------
function playerPower() { let v = 0; for (const u of G.units) if (u.alive && u.side === 0) v += unitValue(u); for (const e of G.region.exped) v += e.str; return v; }
function proposeTreaty(fid, type, terms) {
  terms = terms || {};
  if (typeof G !== 'undefined' && G && G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function' && (type === 'vassal' || type === 'intimidar')) { mpRecord({ k: 'treaty', fid, type, terms }); return; }
  if (type === 'intimidar' && typeof intimidateFaction === 'function') { const e = intimidateFaction(fid); if (e) log(e, 'bad'); return; }
  const D = G.region.diplo[fid], F = G.region.fac[fid], rel = G.factions[fid].rel;
  if (F.collapsed) return log('Facção colapsada.', 'bad');
  if (D.war && type !== 'peace') return log('Em guerra: proponha paz primeiro.', 'bad');
  let score = rel + Math.min(25, playerPower() / 20) + (F.hungry ? 15 : 0) - (FACTIONS[fid] && fid === 'bandos' ? 30 : 0) + (((G.diploRep === undefined ? 50 : G.diploRep) - 50) * 0.3);
  const need = { nap: 5, trade: 0, alliance: 45, peace: -10, vassal: 55 }[type];
  if (type === 'alliance' && G.laws.substancias === 'exportacao' && fid === 'comuna') score -= 50;
  if (score < need) { G.factions[fid].rel -= 3; return log(`${FACTIONS[fid].short} recusou (${Math.round(score)} de ${need} necessários).`, 'bad'); }
  if (type === 'nap') { D.nap = G.time + (terms.days || 30); if (terms.trib > 0) D.tribRate = terms.trib; G.factions[fid].rel += 5; rNews(`Pacto de não agressão com ${FACTIONS[fid].short} por ${terms.days || 30} dias${terms.trib ? ` (tributo de ${terms.trib}₴/dia)` : ''}.`, 'good'); }
  if (type === 'trade') { D.trade = true; G.factions[fid].rel += 8; rNews(`Acordo comercial com ${FACTIONS[fid].short}: preços 15% melhores.`, 'good'); }
  if (type === 'alliance') { D.alliance = true; D.trade = true; G.factions[fid].rel += 15; rNews(`ALIANÇA firmada com ${FACTIONS[fid].short}.`, 'good'); }
  if (type === 'peace') { D.war = false; D.nap = G.time + (terms.days || 15); if (terms.trib > 0) D.tribRate = terms.trib; G.factions[fid].rel += 10; rNews(`Paz assinada com ${FACTIONS[fid].short}${terms.trib ? ` (tributo de ${terms.trib}₴/dia)` : ''}.`, 'good'); }
  if (type === 'vassal') {
    if (fid === 'bandos') return log('Bandos de saque não se submetem — só se destroem.', 'bad');
    const fMil = (F.mil0 || 1) * (G.factions[fid].strength || 1);
    if (playerPower() < fMil * 1.5) return log(`${FACTIONS[fid].short} recusa a submissão: você não tem força para impô-la.`, 'bad');
    D.vassal = true; D.vassalTrib = terms.trib > 0 ? terms.trib : 60; D.war = false; D.trade = true; D.nap = G.time + 9999;
    G.factions[fid].rel += 5;
    rNews(`${FACTIONS[fid].name} reconhece sua soberania e paga tributo de ${D.vassalTrib}₴/dia.`, 'good');
  }
}
// tributo dos vassalos + revolta quando o senhor enfraquece
function vassalDay() {
  const R = G.region;
  for (const f of FAC_IDS) {
    const D = R.diplo[f]; if (!D.vassal) continue;
    const F = R.fac[f];
    if (F.collapsed) { D.vassal = false; continue; }
    const fMil = (F.mil0 || 1) * (G.factions[f].strength || 1);
    if ((playerPower() < fMil * 0.7 || G.factions[f].rel < -40) && rng() < 0.1) {
      D.vassal = false; D.war = true; D.nap = -1; D.trade = false; G.factions[f].rel = Math.min(G.factions[f].rel, -50);
      rNews(`${FACTIONS[f].name} ROMPEU a vassalagem e declarou guerra!`, 'bad');
      continue;
    }
    let remaining = D.vassalTrib || 60;
    const keys = Object.keys(F.stocks).filter(k => RES[k] && F.stocks[k] > 0).sort((a, b) => F.stocks[b] * RES[b].price - F.stocks[a] * RES[a].price);
    for (const k of keys) {
      if (remaining <= 0) break;
      const take = Math.min(F.stocks[k], remaining / Math.max(1, RES[k].price));
      F.stocks[k] -= take; remaining -= take * RES[k].price;
    }
    const paid = (D.vassalTrib || 60) - remaining;
    if (paid > 0) { G.res.money += paid; G._tribInDay = (G._tribInDay || 0) + paid; }
  }
}
function toggleEmbargo(fid) { const D = G.region.diplo[fid]; D.embargo = !D.embargo; if (D.embargo) { D.trade = false; G.factions[fid].rel -= 25; rNews(`Embargo comercial decretado contra ${FACTIONS[fid].short}.`); } else rNews(`Embargo contra ${FACTIONS[fid].short} suspenso.`); }
function declareWar(fid) {
  const D = G.region.diplo[fid]; if (D.war) return;
  const broke = D.nap > G.time || D.alliance || D.vassal;
  D.war = true; D.nap = -1; D.alliance = false; D.trade = false; D.vassal = false; D.tribRate = 0; G.factions[fid].rel = Math.min(G.factions[fid].rel, -60);
  if (broke) { for (const f of FAC_IDS) if (f !== fid) G.factions[f].rel -= 15; G.diploRep = clamp((G.diploRep === undefined ? 50 : G.diploRep) - 15, 0, 100); rNews(`Você rompeu um tratado para declarar guerra a ${FACTIONS[fid].short}. Ninguém mais confia na sua palavra.`, 'bad'); }
  else rNews(`GUERRA declarada contra ${FACTIONS[fid].name}.`, 'bad');
}

// ---------- Espionagem ----------
function recruitAgent() {
  if (G.res.money < 300 || G.pop.commoners < 50) return log('Recrutar agente: 300₴.', 'bad');
  G.res.money -= 300; G.pop.commoners--; G.region.spies.agents++; log('Agente de inteligência recrutado e treinado.', 'good');
}
function startMission(type, nodeId) {
  const S = G.region.spies; if (S.agents < 1) return log('Nenhum agente disponível.', 'bad');
  S.agents--; S.missions.push({ type, node: nodeId, done: G.time + SPY_MISSIONS[type].days });
  log(`Agente enviado: ${SPY_MISSIONS[type].name} em ${RN()[nodeId].name}.`);
}
function spyDay() {
  const S = G.region.spies;
  for (let i = S.missions.length - 1; i >= 0; i--) {
    const m = S.missions[i]; if (G.time < m.done) continue;
    S.missions.splice(i, 1);
    const n = rNode(m.node), owner = n.owner, M = SPY_MISSIONS[m.type];
    const chance = M.base * (1 - (COUNTER_INTEL[owner] || 0));
    if (rng() > chance) {
      if (owner && owner !== 'player') G.factions[owner].rel -= 20;
      rNews(`Agente capturado durante ${M.name} em ${RN()[m.node].name}.${owner ? ' ' + FACTIONS[owner].short + ' protesta (−20 relação).' : ''}`, 'bad');
      continue;
    }
    if (m.type === 'infiltrate') { n.infiltUntil = G.time + 120; n.infiltBy = owner; rNews(`Agente infiltrado em ${RN()[m.node].name} por 120 dias: relatórios contínuos.`, 'good'); continue; }
    S.agents++;
    const F = owner && G.region.fac[owner];
    if (m.type === 'recon') { n.reconUntil = G.time + 30; rNews(`Reconhecimento de ${RN()[m.node].name}: guarnição ${Math.round(n.mil)}, estabilidade ${Math.round(n.stab * 100)}%.`, 'good'); }
    if (m.type === 'sabotage') { n.sabotT = G.time + 10; if (F) { F.stocks.diesel *= 0.8; F.stocks.ammo *= 0.8; } rNews(`Sabotagem em ${RN()[m.node].name}: produção paralisada por 10 dias.`, 'good'); }
    if (m.type === 'incite') {
      n.stab = Math.max(0, n.stab - 0.5);
      if (n.stab < 0.25 && owner && owner !== 'player' && RN()[m.node].type !== 'capital') { n.owner = null; n.mil *= 0.5; rNews(`${RN()[m.node].name} se rebelou contra ${FACTIONS[owner].short} e declarou independência.`, 'good'); }
      else rNews(`Agitação em ${RN()[m.node].name}: estabilidade em ${Math.round(n.stab * 100)}%.`, 'good');
    }
    if (m.type === 'steal') { const e = Math.min(3, F ? F.stocks.electronics || 0 : 1) || 1, l = Math.min(2, F ? F.stocks.ligas || 0 : 0); if (F) { F.stocks.electronics -= e; F.stocks.ligas -= l; } G.res.electronics += e; G.res.ligas += l; rNews(`Roubo de tecnologia: +${e.toFixed(1)} eletrônicos, +${l.toFixed(1)} ligas.`, 'good'); }
  }
}

// ---------- Forças Expedicionárias ----------
function unitPower(u) { const base = unitValue(u) * (1 + 0.15 * (u.vet || 0)); return u.kind === 'inf' ? base * (u.men / u.maxMen) : base * (u.hp / u.maxHp) * (u.crew > 0 ? 1 : 0); }
function sendExpedition(unitIds, nodeId) {
  const n = rNode(nodeId);
  if (n.owner === 'player') return 'Este local já é seu (use para reforçar a guarnição no futuro).';
  const units = unitIds.map(u => uById(u && u.id !== undefined ? u.id : u)).filter(u => u && u.alive && u.side === 0);
  if (!units.length) return 'Selecione unidades no mapa da cidade antes de abrir o mapa regional.';
  if (n.owner && n.owner !== 'player' && !G.region.diplo[n.owner].war) declareWar(n.owner);
  for (const u of units) { u.alive = false; u.order = null; u.path = null; }
  G.units = G.units.filter(u => !units.includes(u)); rebuildUID();
  G.sel = [];
  const str = units.reduce((a, u) => a + unitPower(u), 0);
  const travel = Math.max(0.5, routeDist('capital', nodeId) / EXP_SPEED);
  const e = { id: (G.nextExp = (G.nextExp || 0) + 1), target: nodeId, units: units.map(u => { const c = Object.assign({}, u); delete c.raid; return c; }), str, str0: str, state: 'march', eta: G.time + travel, t0: G.time, legT0: G.time, legEta: G.time + travel, siegeDays: 0 };
  G.region.exped.push(e);
  rNews(`Força Expedicionária (${units.length} unidades, força ${Math.round(str)}) marcha para ${RN()[nodeId].name}. Chegada em ${travel.toFixed(1)} dias.`);
  return null;
}
function expedDay() {
  for (let i = G.region.exped.length - 1; i >= 0; i--) {
    const e = G.region.exped[i];
    // suprimentos diários
    let need = { diesel: 0, ammo: 0, food: 0 };
    for (const u of e.units) { if (u.kind === 'veh') { need.diesel += 0.3; need.ammo += 0.15; } else { need.food += 0.012 * u.men; need.ammo += 0.04; } }
    let ok = 1; for (const k in need) { if (G.res[k] >= need[k]) G.res[k] -= need[k]; else { G.res[k] = 0; ok -= 0.25; } }
    e.supply = ok;
    if (e.state === 'march' && G.time >= e.eta) { e.state = 'siege'; rNews(`Força Expedicionária chegou a ${RN()[e.target].name} e iniciou o cerco.`); }
    else if (e.state === 'siege') siegeDay(e);
    else if (e.state === 'return' && G.time >= e.eta) { returnExpedition(e); G.region.exped.splice(i, 1); }
  }
}
function siegeDay(e) {
  const n = rNode(e.target);
  if (n.owner === 'player') { e.state = 'return'; e.legT0 = G.time; e.eta = e.legEta = G.time + routeDist('capital', e.target) / EXP_SPEED; return; }
  e.siegeDays++;
  const atk = e.str * (e.supply || 1), def = defense(e.target);
  const share = atk / (atk + def);
  n.mil = Math.max(0, n.mil - atk * 0.08 * rnd(0.6, 1.4));
  n.stab = Math.max(0, n.stab - 0.05);
  if (RN()[e.target].type === 'capital') { n.stab = Math.max(0, n.stab - 0.03); n.pop *= 0.99; } // cerco de capital: a fome derruba antes do assalto
  const lossF = clamp(def / (atk + def) * 0.12 * rnd(0.5, 1.5), 0.01, 0.3);
  applyExpLosses(e, lossF);
  if (n.mil <= 1 || share > 0.92) {
    const prevOwner = n.owner;
    // espólio: o vencedor saqueia parte dos estoques da facção derrotada
    if (prevOwner && prevOwner !== 'player' && G.region.fac[prevOwner]) {
      const F = G.region.fac[prevOwner]; let got = 0;
      for (const k of ['food', 'ammo', 'diesel', 'steel', 'electronics', 'medicine', 'goods', 'rha', 'explosives']) {
        if (!RES[k] || !(F.stocks[k] > 0)) continue;
        const take = F.stocks[k] * 0.06; F.stocks[k] -= take; G.res[k] = (G.res[k] || 0) + take; got += take;
      }
      if (got > 0.5) rNews(`Espólio de guerra: ${Math.round(got)} unidades de suprimentos saqueadas de ${FACTIONS[prevOwner].short}.`, 'good');
    }
    transferNode(e.target, 'player', e.str * 0.25);
    if (prevOwner) for (const f of FAC_IDS) if (f !== prevOwner) G.factions[f].rel -= 5;
    rNews(`VITÓRIA: ${RN()[e.target].name} foi anexada! Guarnição deixada no local; produção chegará por caravana.`, 'good');
    G.soc.morale += 4; G.soc.loyalty += 5;
    e.state = 'return'; e.legT0 = G.time; e.eta = e.legEta = G.time + routeDist('capital', e.target) / EXP_SPEED; return;
  }
  if (e.str < e.str0 * 0.3 || e.siegeDays > 15) {
    rNews(`Cerco a ${RN()[e.target].name} fracassou. A força recua.`, 'bad');
    G.soc.morale -= 3;
    e.state = 'return'; e.legT0 = G.time; e.eta = e.legEta = G.time + routeDist('capital', e.target) / EXP_SPEED;
  }
}
function applyExpLosses(e, f) {
  for (const u of e.units) {
    if (!u.alive && u._dead) continue;
    if (u.kind === 'inf') { const k = Math.min(u.men, Math.round(u.men * f * rnd(0.5, 2))); u.men -= k; if (k && !u.merc && !u.penal) soldierCasualties(k); if (u.men <= 0) u._dead = true; }
    else { u.hp -= u.maxHp * f * rnd(0.5, 2); if (rng() < f) u.comp.mob = Math.min(u.comp.mob, 0.5); if (u.hp <= 0) { u._dead = true; soldierCasualties(Math.ceil(u.crew * 0.5)); } }
  }
  e.units = e.units.filter(u => !u._dead);
  e.str = e.units.reduce((a, u) => a + unitPower(u), 0);
}
function returnExpedition(e) {
  const n = RN()[e.target], c = RN().capital;
  const dx = n.x - c.x, dy = n.y - c.y;
  const edge = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  for (const u of e.units) {
    const [x, y] = edgePoint(edge, MAP_W / 2);
    u.x = x; u.y = y; u.alive = true; u.path = null; u.order = null; u.target = null; u.tgtB = null; delete u._dead;
    G.units.push(u);
    if (pref) { u.order = { type: 'move', x: pref.x + rnd(-4, 6), y: pref.y + 5 + rnd(0, 4) }; u.path = findPath(u, u.order.x, u.order.y, 30000); u.pathI = 0; }
  }
  rebuildUID();
  rNews(`Força Expedicionária retornou com ${e.units.length} unidades.`);
}

// ---------- Interface do mapa regional ----------
function regionHTML() {
  const R = G.region, sel = R.sel;
  const live = FAC_IDS.filter(f => !R.fac[f].collapsed);
  let side = `<div class="kv"><span>Mundo</span><b>${Object.keys(R.nodes).length} locais · ${live.length} facções vivas</b></div>
    <div class="kv"><span>Seu título</span><b>${esc(R.warlordTitle || 'Warlord')} · ${playerNodes().length} locais</b></div>
    <div class="kv"><span>Vassalos</span><b>${FAC_IDS.filter(f => R.diplo[f].vassal).map(f => FACTIONS[f].short).join(', ') || 'nenhum'}</b></div>
    <div class="kv"><span>Guerras</span><b>${FAC_IDS.filter(f => R.diplo[f].war).map(f => FACTIONS[f].short).join(', ') || 'nenhuma'}</b></div><hr>`;
  if (sel) {
    const s = RN()[sel], n = R.nodes[sel];
    const known = n.owner === 'player' || G.time < n.reconUntil;
    side += `<h3>${s.name}</h3><div class="small dim">${s.type}${s.bonus ? ' · ' + s.bonus : ''}</div>
      <div class="kv"><span>Dono</span><b>${ownerName(n.owner)}</b></div>
      <div class="kv"><span>População</span><b>${Math.round(n.pop).toLocaleString('pt-BR')}</b></div>
      <div class="kv"><span>Produção/dia</span><b>${Object.keys(s.prod || {}).map(k => s.prod[k] + ' ' + RES[k].short).join(', ') || '—'}</b></div>
      <div class="kv"><span>Guarnição</span><b>${known ? Math.round(n.owner === 'player' ? n.garrison : n.mil) : '? (envie reconhecimento)'}</b></div>
      <div class="kv"><span>Estabilidade</span><b>${known ? Math.round(n.stab * 100) + '%' : '?'}</b></div>
      <div class="kv"><span>Distância</span><b>${(routeDist('capital', sel) / EXP_SPEED).toFixed(1)} dias de marcha</b></div>${n.owner === 'player' ? `<div class="kv"><span>Renda estimada/dia</span><b>${Object.keys(s.prod || {}).map(k => (s.prod[k] * 0.6 * n.stab * (1 + 0.25 * (n.dev || 0))).toFixed(1) + ' ' + RES[k].short).join(', ') || '—'}</b></div><div class="kv"><span>Desenvolvimento</span><b>Nível ${n.dev || 0}/4</b></div>${(n.dev || 0) < 4 ? `<button data-nodedev="${sel}">Investir no local (400₴ + 20 aço)</button>` : ''}` : ''}`;
    if (sel !== 'capital' && n.owner !== 'player') {
      const selU = (G.sel || []).map(uById).filter(u => u && u.side === 0);
      side += `<h4>Ação militar</h4><button data-rexp="${sel}" class="big">Enviar ${selU.length} unidade(s) selecionada(s) (força ${Math.round(selU.reduce((a, u) => a + unitPower(u), 0))})</button>
        <div class="small dim">Selecione unidades no mapa da cidade, depois abra esta tela. ${n.owner ? 'Atacar declara guerra a ' + FACTIONS[n.owner].short + '.' : ''}</div>`;
      side += `<h4>Espionagem (${R.spies.agents} agentes livres)</h4>` + Object.keys(SPY_MISSIONS).map(k => `<button data-rspy="${k}" title="${esc(SPY_MISSIONS[k].desc)}">${SPY_MISSIONS[k].name} · ${SPY_MISSIONS[k].days}d · ${Math.round(SPY_MISSIONS[k].base * (1 - (COUNTER_INTEL[n.owner] || 0)) * 100)}%</button>`).join('');
    }
  }
  if (G.mode === 'pvp') { const PD = G.pvpDiplo || {}; side += `<h4>Rival (jogador 2)</h4><div class="small">Trégua até o dia ${Math.ceil(PD.napUntil || 0)} · comércio ${PD.trade ? 'ativo (−10% preços)' : '—'} · tributo ${PD.tribRate ? PD.tribRate + '₴/dia do mais fraco' : '—'}</div><div class="row"><button data-pdiplo="nap">Trégua 30 dias</button><button data-pdiplo="trade">Acordo comercial</button><button data-pdiplo="trib">Tributo 50₴/dia</button></div>`; }
  side += `<h4>Facções</h4><div class="small dim">Termos: trégua de <input id="dipDays" type="number" value="30" style="width:55px"> dias · tributo de <input id="dipTrib" type="number" value="0" style="width:65px"> ₴/dia ao propor paz/não-agressão.</div>` + FAC_IDS.map(f => {
    const D = R.diplo[f], F = R.fac[f];
    if (F.collapsed) return `<div class="fac"><b style="color:${FACTIONS[f].color}">${FAC_SYMBOL[f] || ''} ${FACTIONS[f].short}</b> — <span class="dim">colapsou</span></div>`;
    const st = [D.war ? '<span class="bad">GUERRA</span>' : '', D.vassal ? `<span class="good">VASSALO · tributo ${D.vassalTrib || 60}₴/dia</span>` : '', D.alliance ? 'aliança' : '', D.trade ? 'acordo comercial' : '', !D.vassal && D.nap > G.time ? `não agressão (${Math.ceil(D.nap - G.time)}d)` : '', D.embargo ? 'embargo' : '', F.hungry ? '<span class="warn">com fome</span>' : ''].filter(Boolean).join(' · ');
    return `<div class="fac"><canvas class="leaderCv" data-f="${f}" width="56" height="70" style="float:left;margin-right:8px;border:1px solid #111"></canvas><b style="color:${FACTIONS[f].color}">${FAC_SYMBOL[f] || ''} ${FACTIONS[f].short}</b> rel ${Math.round(G.factions[f].rel)} · força ${Math.round(G.factions[f].strength * 100)}%<div class="small">${st || '—'}</div>
      <div>${D.war ? `<button data-rdip="${f}:peace">Propor paz</button>` : D.vassal ? `<span class="small dim">submetida — tributo diário automático</span>` : `<button data-rdip="${f}:nap">Não agressão</button><button data-rdip="${f}:trade">Acordo comercial</button><button data-rdip="${f}:alliance">Aliança</button><button data-rdip="${f}:vassal">Exigir vassalagem</button><button data-rdip="${f}:intimidar">Intimidar (cobrar tributo)</button><button data-rwar="${f}">Declarar guerra</button>`}<button data-remb="${f}">${D.embargo ? 'Suspender embargo' : 'Embargo'}</button></div>
      <div class="small dim">${FACTIONS[f].heir ? esc(FACTIONS[f].heir) + ' · doutrina ' + esc(FACTIONS[f].doctrine || '') : ''}</div></div>`;
  }).join('');
  side += `<h4>Inteligência</h4><button data-ragent="1">Recrutar agente (300₴)</button><div class="small dim">${R.spies.missions.map(m => `${SPY_MISSIONS[m.type].name} → ${RN()[m.node].name} (${Math.max(0, m.done - G.time).toFixed(1)}d)`).join('<br>') || 'Nenhuma missão em curso.'}</div>`;
  if (R.exped.length) side += `<h4>Forças Expedicionárias</h4>` + R.exped.map(e => `<div class="small">→ ${RN()[e.target].name}: ${e.state === 'march' ? 'marchando' : e.state === 'battle' ? 'em batalha no mapa da cidade' : e.state === 'siege' ? `cerco dia ${e.siegeDays}` : 'retornando'} · ${e.units.length} unid. · força ${Math.round(e.str)}/${Math.round(e.str0)} · suprimento ${Math.round((e.supply || 1) * 100)}%</div>`).join('');
  side += `<h4>Notícias</h4><div class="small">${R.news.slice(0, 8).map(x => `<div>D${Math.floor(x.t) + 1} ${esc(x.msg)}</div>`).join('')}</div>`;
  return `<h2>${esc(R.warlordTitle || 'Warlord')} — Mapa Regional · ${playerNodes().length}/${Object.keys(R.nodes).length} locais sob seu controle</h2><div class="region"><canvas id="regionCv" width="1000" height="760"></canvas><div class="rside">${side}</div></div>`;
}
function drawRegion() {
  const c = document.getElementById('regionCv'); if (!c) return;
  const g = c.getContext('2d'), R = G.region;
  g.fillStyle = '#1a1f1b'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(120,140,120,0.08)'; for (let x = 0; x < c.width; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, c.height); g.stroke(); } for (let y = 0; y < c.height; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  for (const [id, s] of Object.entries(RN())) {
    const o = R.nodes[id].owner; if (!o) continue;
    const col = o === 'player' ? '#d99b26' : FACTIONS[o].color;
    g.globalAlpha = 0.09; g.fillStyle = col; g.beginPath(); g.arc(s.x, s.y, 95, 0, 7); g.fill();
    g.globalAlpha = 0.38; g.strokeStyle = col; g.lineWidth = 1.5; g.stroke();
    g.globalAlpha = 1;
  }
  for (const [a, b, t] of DATA.regional.edges) {
    const A = RN()[a], Bn = RN()[b];
    g.strokeStyle = t === 'ferrovia' ? '#9aa0a4' : t === 'rio' ? '#4f7aa0' : '#6b5a44'; g.lineWidth = t === 'ferrovia' ? 2 : 3;
    if (t === 'ferrovia') g.setLineDash([6, 4]); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(Bn.x, Bn.y); g.stroke(); g.setLineDash([]);
    const fr = (G.time * 0.04 + ((a.length * 7 + b.length * 13) % 10) / 10) % 1; // ambient caravan dot travelling the route
    const ownA = R.nodes[a] && R.nodes[a].owner;
    g.fillStyle = ownA === 'player' ? '#d99b26' : ownA && FACTIONS[ownA] ? FACTIONS[ownA].color : '#d8c690';
    g.beginPath(); g.arc(A.x + (Bn.x - A.x) * fr, A.y + (Bn.y - A.y) * fr, 3, 0, 7); g.fill();
  }
  // caravanas reais com dono da carga e recurso transportado
  for (const cv of (G.caravans || [])) {
    if (G.time < cv.t0 || G.time > cv.arrive + 1) continue;
    const f = clamp((G.time - cv.t0) / Math.max(0.01, cv.arrive - cv.t0), 0, 1);
    const C = RN().capital, edge = (FACTIONS[cv.fid] && FACTIONS[cv.fid].edge) || 'W';
    const A = edgePos(edge === '?' ? 'W' : edge);
    const x = A[0] + (C.x - A[0]) * f, y = A[1] + (C.y - A[1]) * f;
    g.fillStyle = cv.fid && FACTIONS[cv.fid] ? FACTIONS[cv.fid].color : '#d8c690';
    g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.strokeStyle = '#111'; g.stroke();
    g.fillStyle = '#e8e8e0'; g.font = '9px sans-serif'; g.textAlign = 'left';
    g.fillText((RES[cv.k] ? RES[cv.k].short : cv.k) + ' ' + Math.round(cv.q), x + 5, y - 3);
  }
  for (const [id, s] of Object.entries(RN())) {
    const n = R.nodes[id], col = n.owner === 'player' ? '#d99b26' : n.owner ? FACTIONS[n.owner].color : '#8a8a80';
    const r = 8 + Math.sqrt(Math.max(n.pop, 1000)) / 12 + (s.type === 'capital' ? 6 : 0);
    if (R.sel === id) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, r + 5, 0, 7); g.stroke(); }
    g.fillStyle = col; g.beginPath(); if (s.type === 'capital') g.rect(s.x - r, s.y - r, r * 2, r * 2); else g.arc(s.x, s.y, r, 0, 7); g.fill();
    g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke();
    if (G.time < n.sabotT) { g.fillStyle = '#ff7a2f'; g.fillText('🔥', s.x + r, s.y - r); }
    g.fillStyle = '#e8e8e0'; g.font = '12px sans-serif'; g.textAlign = 'center'; g.fillText(s.name, s.x, s.y + r + 14);
    g.fillStyle = '#9aa0a4'; g.font = '10px sans-serif'; g.fillText(ownerName(n.owner), s.x, s.y + r + 26);
  }
  for (const e of R.exped) {
    const A = RN().capital, T = RN()[e.target];
    const lt0 = e.legT0 !== undefined ? e.legT0 : e.t0, leta = e.legEta !== undefined ? e.legEta : e.eta;
    let f = e.state === 'siege' ? 1 : clamp((G.time - lt0) / Math.max(0.01, leta - lt0), 0, 1);
    if (e.state === 'return') f = 1 - f;
    const x = A.x + (T.x - A.x) * f, y = A.y + (T.y - A.y) * f;
    g.fillStyle = '#d99b26'; g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 8, y + 6); g.lineTo(x - 8, y + 6); g.fill(); g.strokeStyle = '#111'; g.stroke();
    g.fillStyle = '#ffd27a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'left';
    g.fillText(`${e.units.length}u ⚔${Math.round(e.str)}`, x + 10, y - 6);
  }
  // bússola e "terras além": o mundo continua para os quatro lados
  g.textAlign = 'center'; g.font = 'bold 13px sans-serif'; g.fillStyle = 'rgba(232,232,224,0.75)';
  g.fillText('N', c.width / 2, 16); g.fillText('S', c.width / 2, c.height - 20); g.fillText('W', 12, c.height / 2); g.fillText('E', c.width - 12, c.height / 2);
  g.font = '10px sans-serif'; g.fillStyle = 'rgba(232,232,224,0.45)';
  g.fillText('terras além', c.width / 2, 30); g.fillText('terras além', c.width / 2, c.height - 34); g.fillText('terras além', 40, c.height / 2 + 12); g.fillText('terras além', c.width - 40, c.height / 2 + 12);
  // legenda das facções + você
  {
    const items = FAC_IDS.map(f => [FACTIONS[f].short, FACTIONS[f].color]).concat([['Você', '#d99b26']]);
    g.font = '11px sans-serif'; g.textAlign = 'left';
    let lx = 14, ly = c.height - 12;
    for (const [nm, col] of items) {
      const wdt = 22 + g.measureText(nm).width;
      if (lx + wdt > c.width - 14) { lx = 14; ly -= 14; }
      g.fillStyle = col; g.fillRect(lx, ly - 8, 9, 9);
      g.fillStyle = '#cfd6dc'; g.fillText(nm, lx + 12, ly);
      lx += wdt;
    }
  }
  document.querySelectorAll('.leaderCv').forEach(cv => { // procedural leader portrait: faction colour bust, seeded variation
    const f = cv.dataset.f, g = cv.getContext('2d'), seed = f.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const rnd = n => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    g.fillStyle = FACTIONS[f].color; g.globalAlpha = 0.35; g.fillRect(0, 0, 56, 70); g.globalAlpha = 1;
    g.fillStyle = '#111'; g.fillRect(0, 58, 56, 12);
    g.fillStyle = '#c8a88a'; g.beginPath(); g.arc(28, 26 + rnd(1) * 4, 11 + rnd(2) * 3, 0, 7); g.fill();
    g.fillStyle = ['#2b2b2b', '#5a3a22', '#7a7268', '#3a3f4a'][Math.floor(rnd(3) * 4)]; g.fillRect(16, 14 + rnd(4) * 4, 24, 5 + rnd(5) * 4); // hair/cap band
    g.fillStyle = '#23272c'; g.beginPath(); g.moveTo(10, 70); g.lineTo(18 + rnd(6) * 4, 42); g.lineTo(38 - rnd(6) * 4, 42); g.lineTo(46, 70); g.closePath(); g.fill();
    g.fillStyle = FACTIONS[f].color; g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.fillText(FAC_SYMBOL[f] || '?', 28, 66);
  });
  c.onclick = ev => {
    const rc = c.getBoundingClientRect(), mx = (ev.clientX - rc.left) * c.width / rc.width, my = (ev.clientY - rc.top) * c.height / rc.height;
    let best = null, bd = 40; for (const [id, s] of Object.entries(RN())) { const d = Math.hypot(s.x - mx, s.y - my); if (d < bd) { bd = d; best = id; } }
    if (best) { G.region.sel = best; renderModal(true); }
  };
}
function bindRegion() {
  const b = document.getElementById('modalBody');
  b.querySelectorAll('[data-rexp]').forEach(x => x.onclick = () => { const err = sendExpedition(G.sel || [], x.dataset.rexp); if (err) log(err, 'bad'); renderModal(true); });
  b.querySelectorAll('[data-rspy]').forEach(x => x.onclick = () => { startMission(x.dataset.rspy, G.region.sel); renderModal(true); });
  b.querySelectorAll('[data-rdip]').forEach(x => x.onclick = () => { const [f, t] = x.dataset.rdip.split(':'); const terms = { days: +(document.getElementById('dipDays') || {}).value || 30, trib: +(document.getElementById('dipTrib') || {}).value || 0 }; proposeTreaty(f, t, terms); renderModal(true); });
  b.querySelectorAll('[data-pdiplo]').forEach(x => x.onclick = () => { if (typeof proposePvpTreaty === 'function') proposePvpTreaty(x.dataset.pdiplo); renderModal(true); });
  b.querySelectorAll('[data-rwar]').forEach(x => x.onclick = () => { declareWar(x.dataset.rwar); renderModal(true); });
  b.querySelectorAll('[data-remb]').forEach(x => x.onclick = () => { toggleEmbargo(x.dataset.remb); renderModal(true); });
  b.querySelectorAll('[data-ragent]').forEach(x => x.onclick = () => { recruitAgent(); renderModal(true); });
  b.querySelectorAll('[data-nodedev]').forEach(x => x.onclick = () => { const e = developNode(x.dataset.nodedev); if (e) log(e, 'bad'); renderModal(true); });
  drawRegion();
}

registerSystem({ name: 'regiao', phase: 'day', order: 20, fn: regionDay });
