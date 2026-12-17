'use strict';
// =====================================================================
// PAINEL DO ESTADO (0.3 "Clareza")
//  · central de alertas clicáveis + ícones sobre os prédios no mapa
//  · dicas contextuais (aparecem na 1ª vez que um problema surge)
//  · histórico diário (G.stats) e gráficos
//  · fluxo de produção por recurso
//  · conselheiros (economia, sociedade, defesa)
// Módulo de interface: não usa Math.random() e não altera a simulação
// (só lê o estado e grava G.stats / G.tipsSeen, que vão no save).
// =====================================================================

// ---------- histórico ----------
const STAT_KEYS = ['pop', 'money', 'food', 'powGen', 'powDem', 'heat', 'morale', 'sat', 'jobs', 'idle'];
function statSample() {
  if (!G) return;
  const S = G.stats || (G.stats = { day: [], res: {} });
  for (const k of STAT_KEYS) S[k] = S[k] || [];
  const day = Math.floor(G.time);
  if (S.day.length && S.day[S.day.length - 1] === day) return;
  S.day.push(day);
  const pw = G.power || { gen: 0, demand: 0 };
  const v = { pop: totalPop(), money: G.res.money || 0, food: G.res.food || 0, powGen: pw.gen || 0, powDem: pw.demand || 0, heat: (G.heatCov || 0) * 100, morale: G.soc.morale, sat: G.satAvg || 0, jobs: G.labor.used || 0, idle: G.labor.idle || 0 };
  for (const k of STAT_KEYS) S[k].push(+(+v[k]).toFixed(2));
  for (const k of RES_BAR) (S.res[k] || (S.res[k] = [])).push(+(G.res[k] || 0).toFixed(2));
  // limita a ~2 anos de jogo
  const MAX = 200; if (S.day.length > MAX) { S.day.splice(0, S.day.length - MAX); for (const k of STAT_KEYS) S[k].splice(0, S[k].length - MAX); for (const k in S.res) S.res[k].splice(0, S.res[k].length - MAX); }
}
registerSystem({ name: 'estatisticas', phase: 'day', order: 200, fn: statSample });

// ---------- alertas ----------
// Cada tipo: ícone, título, dica (o que fazer) e como detectar.
const ALERTS = [
  { id: 'fire', icon: '🔥', title: 'Incêndio', sev: 3, tip: 'Um prédio está pegando fogo. Bombeiros (Segurança) a poucos minutos pela malha viária apagam antes que se espalhe.', test: b => b.fire > 0 },
  { id: 'noAccess', icon: '🚧', title: 'Sem acesso viário', sev: 2, tip: 'O prédio não encosta em nenhuma rua. Caminhões não entregam nem retiram nada. Trace uma rua até a fachada (Vias).', test: b => b.built && b.noAccess },
  { id: 'noPower', icon: '🔌', title: 'Fora da rede elétrica', sev: 2, tip: 'O prédio não está ligado a nenhuma rede. Coloque-o no raio de uma Subestação ou puxe uma Linha de Transmissão (Redes).', test: (b, d) => b.built && d.power && !d.gen && b.grid < 0 },
  { id: 'lowPower', icon: '⚡', title: 'Energia insuficiente', sev: 2, tip: 'A rede deste prédio gera menos do que consome. Construa geração (Energia) ou ligue as redes separadas entre si.', test: (b, d) => b.built && d.power && !d.gen && b.grid >= 0 && b.powerRatio !== undefined && b.powerRatio < 0.9 },
  { id: 'noWorkers', icon: '👷', title: 'Sem trabalhadores', sev: 1, tip: 'Faltam operários aqui. Construa moradia por perto, crie uma linha de ônibus ou reduza a prioridade de outros prédios.', test: (b, d) => b.built && d.workers && b.priority > 0 && b.staff !== undefined && b.staff < 0.35 && !d.housing },
  { id: 'starved', icon: '📦', title: 'Falta de insumo', sev: 1, tip: 'A produção parou por falta de matéria-prima. Verifique o estoque do insumo e se o Escritório de Distribuição tem caminhões livres.', test: (b, d) => b.built && b.starved && d.in },
  { id: 'full', icon: '🏚', title: 'Saída lotada', sev: 1, tip: 'O estoque de produtos do prédio encheu e a produção travou. Construa armazéns/silos/tanques e caminhões para escoar.', test: b => b.built && b.full },
  { id: 'cold', icon: '🥶', title: 'Moradia sem aquecimento', sev: 2, tip: 'No frio, moradias sem calor adoecem e matam. Ligue-as à rede de calor (Redes) com uma caldeira ou termelétrica (Energia).', test: (b, d) => b.built && d.housing && d.heat && !b.heated && COLD },
  { id: 'noCrew', icon: '🏗', title: 'Obra sem equipe', sev: 1, tip: 'A obra está fora do raio de um Escritório de Construção. Construa um escritório perto (Infraestrutura).', test: b => !b.built && b.noCrew },
  { id: 'waitMat', icon: '🧱', title: 'Obra sem material', sev: 0, tip: 'A obra espera materiais. Confira o estoque (concreto, aço) e se há caminhões e acesso viário até o canteiro.', test: b => !b.built && b.waitMat },
  { id: 'unreach', icon: '🚶', title: 'Trabalhadores não chegam', sev: 1, tip: 'Nenhuma moradia fica a uma distância de caminhada e nenhuma linha de ônibus passa aqui. Construa casas perto ou uma linha (Ferramentas).', test: b => b.built && b.unreach },
];
let COLD = false;
const ALERT_BY = Object.fromEntries(ALERTS.map(a => [a.id, a]));
// alertas globais (sem prédio específico)
function globalAlerts() {
  const out = [];
  const foodDays = (G.res.food || 0) / Math.max(0.01, totalPop() * 0.0012 * G.ration);
  if (foodDays < 8) out.push({ id: 'g_food', icon: '🍞', title: `Comida para ${foodDays.toFixed(0)} dias`, sev: foodDays < 3 ? 3 : 2, tip: 'O estoque de comida está acabando. Construa fazendas/estufas (Agro), compre de facções (Comércio) ou reduza a ração (Governo).', open: 'trade' });
  if ((G.res.money || 0) < 0) out.push({ id: 'g_money', icon: '💰', title: 'Tesouro negativo', sev: 2, tip: 'O Estado está devendo. Aumente impostos, corte custeio ou venda excedentes (Orçamento / Comércio).', open: 'economia' });
  const fav = G.buildings.filter(b => b.type === 'favela').length;
  if (fav > 0 && totalPop() > 0) out.push({ id: 'g_favela', icon: '⛺', title: `${fav} favela${fav > 1 ? 's' : ''}`, sev: 1, tip: 'Há gente sem moradia. Construa blocos habitacionais ou pinte zonas residenciais junto às ruas.', cat: 'hab' });
  if (G.soc.morale < 30) out.push({ id: 'g_morale', icon: '😠', title: 'Moral baixa', sev: 2, tip: 'Com moral baixa a produção cai e surgem protestos. Melhore comida, calor, serviços e leis (Sociologia / Governo).', open: 'soc' });
  const carvao = G.res.coal || 0;
  if (carvao < 30 && G.buildings.some(b => b.built && (B[b.type].heatOut || (B[b.type].in && B[b.type].in.coal)))) out.push({ id: 'g_coal', icon: '⛏', title: `Carvão baixo (${Math.round(carvao)} t): calor em risco`, sev: carvao < 10 ? 3 : 2, tip: 'Sem carvão a caldeira e a termelétrica param e o inverno mata. Abra uma Mina de Carvão numa jazida (Indústria) ou compre briquete/carvão de quem vende (Comércio).', cat: 'ind' });
  const vazias = G.buildings.filter(b => b.built && B[b.type].shop && (b.store.goods || 0) < 0.5).length;
  if (vazias) out.push({ id: 'g_goods', icon: '📦', title: `${vazias} loja(s) sem bens de consumo`, sev: 1, tip: 'Sem bens as casas perdem satisfação. Produza em oficinas/fábricas, importe de Nova Hanse (Comércio) ou reduza o consumo.', open: 'trade' });
  if (G.labor.total > 50 && G.labor.idle / G.labor.total > 0.45) out.push({ id: 'g_unemp', icon: '🪑', title: `${Math.round(G.labor.idle / G.labor.total * 100)}% ociosos`, sev: 0, tip: 'Muita gente sem trabalho. Construa indústrias e serviços ou ligue os bairros às fábricas por ônibus.', cat: 'ind' });
  return out;
}
let ALERT_CACHE = { list: [], t: -1 };
function scanAlerts() {
  const groups = {}; COLD = getTemp() < 5;
  for (const b of G.buildings) {
    b._alert = null;
    const d = B[b.type]; if (d.road || d.wall || d.teeth) continue;
    for (const a of ALERTS) {
      let hit = false; try { hit = a.test(b, d); } catch (e) { hit = false; }
      if (hit) { (groups[a.id] || (groups[a.id] = [])).push(b); b._alert = a.id; break; }
    }
  }
  const list = ALERTS.filter(a => groups[a.id]).map(a => Object.assign({}, a, { items: groups[a.id] }));
  for (const g of globalAlerts()) list.push(Object.assign({ items: [] }, g));
  const nw = list.find(a => a.id === 'noWorkers'), idle = (G.labor && G.labor.idle) || 0;
  if (nw && idle > 10) nw.tip = `Há ${Math.round(idle)} operários desocupados na cidade, mas eles moram longe demais daqui (mais de ~1,2 km a pé, sem ônibus nem carro). Construa moradia perto desta fábrica, uma linha de ônibus que ligue os bairros a ela, ou ruas boas para quem tem carro.`;
  list.sort((a, b) => b.sev - a.sev || b.items.length - a.items.length);
  ALERT_CACHE = { list, t: G.time };
  return list;
}

// ---------- dicas contextuais (uma vez por partida e por tipo) ----------
const TIP_Q = [];
function checkTips(list) {
  G.tipsSeen = G.tipsSeen || {};
  if (G.time < 0.05) return; // não dispara no instante em que a partida começa
  for (const a of list) {
    const seen = G.tipsSeen[a.id];
    const t0 = typeof seen === 'number' ? seen : seen ? -99 : null, n = (G.tipCount || (G.tipCount = {}))[a.id] || 0;
    if (t0 !== null && (G.time - t0 < 6 || n >= 3)) continue;
    G.tipsSeen[a.id] = G.time; G.tipCount[a.id] = n + 1;
    (G.tipLog || (G.tipLog = [])).unshift({ t: G.time, id: a.id, icon: a.icon, title: a.title, tip: a.tip, again: n > 0 });
    if (G.tipLog.length > 40) G.tipLog.length = 40;
    TIP_Q.push(a);
  }
  if (TIP_Q.length && !$('tipCard').classList.contains('show')) showTip(TIP_Q.shift());
}
function showTip(a) {
  const el = $('tipCard');
  el.innerHTML = `<div class="tch"><span class="emo">${a.icon}</span> DICA — ${esc(a.title)}</div><div class="tcb">${esc(a.tip)}</div><div class="tcf">${a.items && a.items.length ? '<button data-tc="go">Mostrar no mapa</button>' : a.open ? '<button data-tc="open">Abrir painel</button>' : a.cat ? '<button data-tc="cat">Abrir obras</button>' : ''}<button data-tc="ok">Entendi</button></div>`;
  el.classList.add('show'); el._a = a; el._t = 25;
  if (typeof sfx === 'function') sfx('event');
}
function bindTipCard() {
  const el = $('tipCard');
  el.onclick = e => {
    const k = e.target.dataset.tc; if (!k) return; const a = el._a;
    if (k === 'go') focusAlert(a.id); if (k === 'open') openModal(a.open); if (k === 'cat') setBuildOpen(true, a.cat);
    el.classList.remove('show'); if (TIP_Q.length) setTimeout(() => showTip(TIP_Q.shift()), 400);
  };
}

// ---------- barra de alertas (coluna ao lado do trilho) ----------
const FOCUS_I = {};
function focusAlert(id) {
  const a = ALERT_CACHE.list.find(x => x.id === id); if (!a) return;
  if (!a.items.length) { if (a.overlay) G.overlay = a.overlay; else if (a.open) openModal(a.open); else if (a.cat) setBuildOpen(true, a.cat); return; }
  const i = (FOCUS_I[id] = ((FOCUS_I[id] || 0) + 1) % a.items.length), b = a.items[i];
  cam.x = bcx(b) - cv.width / cam.z / 2; cam.y = bcy(b) - cv.height / cam.z / 2;
  if (cam.z < 10) { const cx = bcx(b), cy = bcy(b); cam.z = 18; cam.x = cx - cv.width / cam.z / 2; cam.y = cy - cv.height / cam.z / 2; }
  G.sel = []; G.selB = b; UI.sideT = 0; if (typeof updateSide === 'function') updateSide();
}
function renderAlertBar(list) {
  const el = $('alertBar'); if (!el) return;
  const top = list.slice(0, 8);
  el.innerHTML = top.map(a => `<div class="ach s${a.sev}" data-al="${a.id}" title="${esc(a.title)} — ${esc(a.tip)}${a.items.length ? '\nClique: ir até o próximo (' + a.items.length + ')' : ''}"><i>${a.icon}</i><span>${a.items.length ? `<b>${a.items.length}</b> ` : ''}${esc(a.title)}</span></div>`).join('') + (list.length > 8 ? `<div class="ach more" data-al="__all">+${list.length - 8} alertas…</div>` : '');
}

// ---------- ícones sobre os prédios no mapa ----------
function drawAlertIcons() {
  if (!G || G.direct || cam.z < 5) return;
  const c = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx;
  const W = cv.width, H = cv.height, z = cam.z, pulse = 0.75 + 0.25 * Math.sin(performance.now() / 300);
  c.save(); c.font = `${Math.round(clamp(z * 0.7, 11, 18))}px "Segoe UI Emoji", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  let n = 0;
  for (const b of G.buildings) {
    if (!b._alert || n > 400) continue; const a = ALERT_BY[b._alert]; if (!a) continue;
    const [x, y] = w2s(b.x + b.w / 2, b.y); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const r = clamp(z * 0.55, 8, 14), yy = y - r - 4;
    c.globalAlpha = a.sev >= 2 ? pulse : 0.9;
    c.fillStyle = a.sev >= 3 ? '#8a2c1e' : a.sev === 2 ? '#6a3a1a' : '#3a3f45'; c.strokeStyle = a.sev >= 2 ? '#e0644d' : '#d9b23b'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(x, yy, r, 0, 7); c.fill(); c.stroke();
    c.globalAlpha = 1; c.fillText(a.icon, x, yy + 1); n++;
  }
  c.restore();
}

// ---------- fluxo de produção ----------
function productionFlow() {
  const F = {};
  const add = (k, side, type, q) => { if (!RES[k] || q <= 0) return; const r = F[k] || (F[k] = { prod: 0, cons: 0, src: {}, use: {} }); r[side] += q; const m = side === 'prod' ? r.src : r.use; m[type] = (m[type] || 0) + q; };
  for (const b of G.buildings) {
    if (!b.built) continue; const d = B[b.type];
    const out = d.modes ? d.modes[b.mode] && d.modes[b.mode].out : d.out, eff = d.gen ? (b.eff || 0) : (b.lastEff !== undefined ? b.lastEff : b.eff || 0);
    if (out) for (const k in out) add(k, 'prod', b.type, out[k] * eff * (typeof techProdMult === 'function' ? techProdMult(b.type) : 1));
    if (d.in) for (const k in d.in) add(k, 'cons', b.type, d.in[k] * eff);
  }
  add('food', 'cons', '__pop', totalPop() * 0.0012 * G.ration);
  return F;
}
function realDelta(k) { const S = G.stats; if (!S || !S.res[k] || S.res[k].length < 2) return null; const a = S.res[k]; return a[a.length - 1] - a[a.length - 2]; }
function flowHTML() {
  const F = productionFlow();
  const nm = t => t === '__pop' ? 'População' : (B[t] ? B[t].name : t);
  const top = m => Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 3).map(t => `${esc(nm(t))} <span class="dim">${m[t].toFixed(1)}</span>`).join(' · ') || '<span class="dim">—</span>';
  const rows = RES_BAR.map(k => {
    const r = F[k] || { prod: 0, cons: 0, src: {}, use: {} }, net = r.prod - r.cons, st = G.res[k] || 0, rd = realDelta(k);
    const days = net < -0.01 ? st / -net : Infinity;
    const cls = days < 5 ? 'bad' : days < 15 ? 'warn' : net > 0.01 ? 'good' : '';
    return `<tr><td>${esc(RES[k].name)}</td><td>${fmt(st, st < 10 ? 1 : 0)}</td><td class="good">+${r.prod.toFixed(1)}</td><td class="bad">−${r.cons.toFixed(1)}</td><td class="${cls}">${net >= 0 ? '+' : ''}${net.toFixed(1)}${isFinite(days) ? ` <span class="small">(${days.toFixed(0)} d)</span>` : ''}</td><td>${rd === null ? '<span class="dim">—</span>' : (rd >= 0 ? '+' : '') + rd.toFixed(1)}</td><td class="small">${top(r.src)}</td><td class="small">${top(r.use)}</td></tr>`;
  }).join('');
  return `<p class="small dim">Toneladas por dia na eficiência atual (≈). "Variação real" é a diferença do estoque entre os dois últimos dias e inclui caminhões, comércio, construção, aquecimento e perdas. Entre parênteses: em quantos dias o estoque acaba no ritmo atual.</p>
  <table class="prot flow"><tr><th>Recurso</th><th>Estoque</th><th>Produção/d</th><th>Consumo/d</th><th>Saldo/d</th><th>Variação real</th><th>Principais fontes</th><th>Principais consumidores</th></tr>${rows}</table>`;
}

// ---------- conselheiros ----------
function daysToWinter() { const t = G.time % (SEASON_DAYS * 4); return seasonIdx() === 3 ? 0 : SEASON_DAYS * 3 - t; }
function advisors() {
  const F = productionFlow(), pw = G.power || { gen: 0, demand: 0, ratio: 1 }, s = G.soc;
  const foodDays = (G.res.food || 0) / Math.max(0.01, totalPop() * 0.0012 * G.ration);
  const eco = [], soc = [], def = [];
  // economia e indústria
  if ((G.res.money || 0) < 0) eco.push([3, 'O tesouro está negativo. Suba impostos ou corte custeio no Orçamento (E).']);
  if (pw.demand > 0 && pw.gen < pw.demand * 0.98) eco.push([2, `A cidade consome ${pw.demand.toFixed(0)} MW e gera ${pw.gen.toFixed(0)} MW. Construa geração (aba Energia).`]);
  if (pw.unconnected) eco.push([2, `${pw.unconnected} prédios estão fora da rede elétrica.`]);
  for (const k of RES_BAR) { const r = F[k]; if (!r) continue; const net = r.prod - r.cons, st = G.res[k] || 0; if (net < -0.05 && st / -net < 10 && k !== 'food') eco.push([2, `${RES[k].name} acaba em ~${(st / -net).toFixed(0)} dias no ritmo atual.`]); }
  if (G.labor.total > 50 && G.labor.idle / G.labor.total > 0.4) eco.push([1, `${Math.round(G.labor.idle / G.labor.total * 100)}% dos trabalhadores estão ociosos: há mão de obra para novas indústrias.`]);
  const full = G.buildings.filter(b => b.built && b.full).length; if (full) eco.push([1, `${full} prédios com saída lotada: faltam armazéns ou caminhões.`]);
  if (!eco.length) eco.push([0, 'Economia estável. Bom momento para investir em indústria pesada ou pesquisa.']);
  // sociedade
  if (foodDays < 10) soc.push([foodDays < 4 ? 3 : 2, `Comida para ${foodDays.toFixed(0)} dias. Amplie fazendas ou importe.`]);
  const dw = daysToWinter(); if (dw > 0 && dw < 25 && G.heatCov < 0.95) soc.push([dw < 10 ? 3 : 2, `O inverno chega em ${dw.toFixed(0)} dias e só ${(G.heatCov * 100).toFixed(0)}% das moradias têm aquecimento.`]);
  else if (dw === 0 && G.heatCov < 0.9) soc.push([3, `É inverno e ${(100 - G.heatCov * 100).toFixed(0)}% das moradias estão sem aquecimento.`]);
  const fav = G.buildings.filter(b => b.type === 'favela').length; if (fav) soc.push([1, `${fav} favelas: falta moradia. Construa blocos ou pinte zonas residenciais.`]);
  if (s.morale < 40) soc.push([2, `Moral em ${s.morale.toFixed(0)}. Comida, calor, serviços e leis brandas ajudam.`]);
  if ((G.satAvg || 50) < 40) soc.push([1, `Satisfação média em ${(G.satAvg || 0).toFixed(0)}. Veja a camada Satisfação para achar bairros sem serviços.`]);
  if (s.corruption > 45) soc.push([1, `Corrupção em ${s.corruption.toFixed(0)}%: obras ficam mais caras. Polícia e leis penais reduzem.`]);
  if (s.loyalty < 40) soc.push([2, `Lealdade em ${s.loyalty.toFixed(0)}: risco de conspiração. Atenda os blocos de poder (Gabinete, K).`]);
  if (!soc.length) soc.push([0, 'A população está tranquila.']);
  // defesa
  const warned = G.raids.filter(r => r.warned && !r.spawned), live = G.raids.filter(r => r.spawned && !r.done);
  if (live.length) def.push([3, `Combate em andamento: ${live.map(r => FACTIONS[r.faction].short).join(', ')}. Selecione tropas e clique com o botão direito no inimigo.`]);
  for (const r of warned) def.push([2, `SIGINT: ${FACTIONS[r.faction].short} ataca em ~${Math.max(0, r.day - G.time).toFixed(1)} dias pelo ${r.edge}.`]);
  const sold = soldierCount(), cap = soldierCap();
  if (sold < 20) def.push([2, `Só ${sold} soldados. Recrute no menu Militar (M) ou construa quartéis.`]); else if (cap && sold < cap * 0.5) def.push([1, `Quartéis com vagas: ${sold}/${cap} soldados.`]);
  if ((G.res.ammo || 0) < 30) def.push([1, `Munição baixa (${(G.res.ammo || 0).toFixed(0)} t). Produza na fábrica de munição ou compre.`]);
  if (!G.units.some(u => u.kind === 'veh' && u.side === 0)) def.push([0, 'Nenhum blindado em serviço. Projete um na Oficina (O).']);
  if (!def.length) def.push([0, 'Sem ameaças detectadas.']);
  const sort = a => a.sort((x, y) => y[0] - x[0]).slice(0, 5);
  return [{ id: 'eco', icon: '🏭', name: 'Ministro da Economia', list: sort(eco) }, { id: 'soc', icon: '👥', name: 'Comissário Social', list: sort(soc) }, { id: 'def', icon: '🎖', name: 'Chefe do Estado-Maior', list: sort(def) }];
}
function advisorsHTML() {
  return `<div class="cols3">${advisors().map(a => { const worst = a.list[0][0]; return `<div class="fac adv s${worst}"><h3><span class="emo">${a.icon}</span> ${a.name}</h3><div class="small dim">${worst >= 3 ? 'Situação crítica' : worst === 2 ? 'Requer atenção' : worst === 1 ? 'Pontos a melhorar' : 'Tudo em ordem'}</div><ul>${a.list.map(([s, t]) => `<li class="${s >= 3 ? 'bad' : s === 2 ? 'warn' : ''}">${esc(t)}</li>`).join('')}</ul></div>`; }).join('')}</div>`;
}

// ---------- gráficos ----------
const CHARTS = [
  { id: 'pop', title: 'População', series: [['pop', '#d4d8db']] },
  { id: 'money', title: 'Tesouro (₴)', series: [['money', '#D99B26']] },
  { id: 'food', title: 'Comida (t)', series: [['food', '#8fbf6a']] },
  { id: 'power', title: 'Energia (MW): geração × consumo', series: [['powGen', '#8fbf6a'], ['powDem', '#e0644d']] },
  { id: 'mood', title: 'Moral × Satisfação', series: [['morale', '#ffd27a'], ['sat', '#7fb0e0']], max: 100 },
  { id: 'heat', title: 'Moradias aquecidas (%)', series: [['heat', '#FF7A2F']], max: 100 },
  { id: 'jobs', title: 'Empregados × ociosos', series: [['jobs', '#8fbf6a'], ['idle', '#8a9399']] },
];
function chartsHTML() {
  const S = G.stats, n = S ? S.day.length : 0;
  return `<div class="toolrow">Período: ${[['20', '20 dias'], ['80', '1 ano'], ['all', 'Tudo']].map(([v, l]) => `<button data-range="${v}" class="${(UI.chartRange || '80') === v ? 'on' : ''}">${l}</button>`).join('')}<span class="dim small">${n} dias registrados (1 amostra por dia de jogo)</span></div>
  ${n < 2 ? '<p class="dim">O histórico começa a aparecer depois do primeiro dia completo de jogo.</p>' : ''}
  <div class="charts">${CHARTS.map(c => `<div class="chart"><div class="ct">${c.title}</div><canvas data-chart="${c.id}" width="400" height="150"></canvas></div>`).join('')}</div>`;
}
function drawCharts(root) {
  const S = G.stats; if (!S || S.day.length < 1) return;
  const range = UI.chartRange || '80', n = S.day.length, from = range === 'all' ? 0 : Math.max(0, n - +range);
  for (const cvs of root.querySelectorAll('canvas[data-chart]')) {
    const c = CHARTS.find(x => x.id === cvs.dataset.chart), g = cvs.getContext('2d'), W = cvs.width, H = cvs.height, L = 44, R = 8, T = 8, Bt = 18;
    g.clearRect(0, 0, W, H);
    let lo = Infinity, hi = -Infinity;
    for (const [k] of c.series) for (let i = from; i < n; i++) { const v = S[k][i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (c.max) { lo = 0; hi = c.max; } else { lo = Math.min(0, lo); if (hi <= lo) hi = lo + 1; hi *= 1.08; }
    g.strokeStyle = '#2c3237'; g.fillStyle = '#8a9399'; g.font = '10px sans-serif'; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = T + (H - T - Bt) * i / 4, v = hi - (hi - lo) * i / 4; g.beginPath(); g.moveTo(L, y); g.lineTo(W - R, y); g.stroke(); g.textAlign = 'right'; g.fillText(fmt(v), L - 4, y + 3); }
    g.textAlign = 'left'; g.fillText('D' + (S.day[from] + 1), L, H - 4); g.textAlign = 'right'; g.fillText('D' + (S.day[n - 1] + 1), W - R, H - 4);
    const X = i => L + (W - L - R) * (n - 1 > from ? (i - from) / (n - 1 - from) : 0.5), Y = v => T + (H - T - Bt) * (1 - (v - lo) / (hi - lo));
    for (const [k, col] of c.series) {
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath();
      for (let i = from; i < n; i++) { const x = X(i), y = Y(S[k][i]); if (i === from) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      const last = S[k][n - 1]; g.fillStyle = col; g.beginPath(); g.arc(X(n - 1), Y(last), 3, 0, 7); g.fill();
    }
  }
}

// ---------- modal "Painel do Estado" ----------
function painelHTML() {
  const tab = UI.painelTab || 'alertas';
  const tabs = [['alertas', '⚠ Alertas'], ['indicadores', '🧭 Indicadores'], ['conselho', '🎖 Conselheiros'], ['graficos', '📈 Gráficos'], ['fluxo', '🏭 Produção'], ['dicas', '💡 Dicas']];
  let body = '';
  if (tab === 'alertas') {
    const list = scanAlerts();
    body = list.length ? list.map(a => `<div class="fac alrow s${a.sev}"><b><span class="emo">${a.icon}</span> ${esc(a.title)}${a.items.length ? ` — ${a.items.length} prédio${a.items.length > 1 ? 's' : ''}` : ''}</b><div class="small">${esc(a.tip)}</div>${a.items.length ? `<div class="small">${a.items.slice(0, 12).map((b, i) => `<a class="blink" data-goto="${b.id}">${esc(B[b.type].name)}</a>`).join(' · ')}${a.items.length > 12 ? ' …' : ''}</div>` : ''}</div>`).join('') : '<p class="good">Nenhum problema detectado. 👍</p>';
  } else if (tab === 'conselho') body = advisorsHTML();
  else if (tab === 'indicadores' && typeof indicatorsHTML === 'function') body = indicatorsHTML();
  else if (tab === 'dicas' && typeof tipsHTML === 'function') body = tipsHTML();
  else if (tab === 'graficos') body = chartsHTML();
  else body = flowHTML();
  return `<h2>Painel do Estado</h2><div class="toolrow">${tabs.map(([k, l]) => `<button data-ptab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="painelBody">${body}</div>`;
}
function bindPainel(body) {
  body.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => { UI.painelTab = b.dataset.ptab; renderModal(true); });
  body.querySelectorAll('[data-range]').forEach(b => b.onclick = () => { UI.chartRange = b.dataset.range; renderModal(true); });
  body.querySelectorAll('[data-goto]').forEach(a => a.onclick = () => { const b = bById(+a.dataset.goto); if (!b) return; closeModal(); cam.z = Math.max(cam.z, 18); cam.x = bcx(b) - cv.width / cam.z / 2; cam.y = bcy(b) - cv.height / cam.z / 2; G.sel = []; G.selB = b; updateSide(); });
  drawCharts(body);
}

// ---------- integração ----------
(function hookPainel() {
  const rm = window.renderModal;
  window.renderModal = function (full) {
    if (UI.modal === 'painel') { const body = $('modalBody'); if (full || UI.painelTab !== 'graficos') { body.innerHTML = painelHTML(); bindPainel(body); } return; }
    return rm.apply(this, arguments);
  };
  const r0 = window.render;
  window.render = function () { const r = r0.apply(this, arguments); try { drawAlertIcons(); } catch (e) { /* ícones nunca derrubam o render */ } return r; };
  const up = window.updateUI;
  let aT = 0, mT = 0;
  window.updateUI = function (dt) {
    up.apply(this, arguments);
    if (!G) return;
    aT -= dt; if (aT <= 0) { aT = 1; const list = scanAlerts(); renderAlertBar(list); checkTips(list); if (!G.stats || !G.stats.day.length) statSample(); }
    const tc = $('tipCard'); if (tc && tc.classList.contains('show')) { tc._t -= dt; if (tc._t <= 0) { tc.classList.remove('show'); if (TIP_Q.length) showTip(TIP_Q.shift()); } }
    mT -= dt; if (UI.modal === 'painel' && mT <= 0) { mT = 2; if (UI.painelTab !== 'graficos') renderModal(); }
  };
})();
window.addEventListener('load', () => {
  const bar = $('alertBar'); if (bar) bar.onclick = e => { const c = e.target.closest('[data-al]'); if (!c) return; if (c.dataset.al === '__all') { UI.painelTab = 'alertas'; openModal('painel'); } else focusAlert(c.dataset.al); };
  const bp = $('btnPainel'); if (bp) bp.onclick = () => openModal('painel');
  bindTipCard();
  window.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; if (e.key.toLowerCase() === 'i' && G && !G.direct) { if (UI.modal === 'painel') closeModal(); else openModal('painel'); } });
});
