'use strict';
// =====================================================================
// POLÍTICA INTERNA — blocos de poder, exigências, gabinete e intrigas
// Dados: data/blocs.json. Estado: G.politics.
// =====================================================================

const BLOCS = () => DATA.blocs;
const POSTS = {
  economia: { name: 'Ministro da Economia', desc: 'impostos e corrupção' },
  defesa: { name: 'Ministro da Defesa', desc: 'treino e custo militar' },
  interior: { name: 'Ministro do Interior', desc: 'mercado negro e radicalização' },
  industria: { name: 'Ministro da Indústria', desc: 'produção fabril' },
};
const TRAITS = {
  competente: { name: 'Competente', comp: 0.15 },
  corrupto: { name: 'Corrupto', corrupt: 8 },
  ambicioso: { name: 'Ambicioso', plot: 1 },
  leal: { name: 'Leal', loyal: 20 },
  ideologo: { name: 'Ideólogo', bloc: 10 },
  alcoolatra: { name: 'Alcoólatra', comp: -0.12 },
  tecnico: { name: 'Técnico de carreira', comp: 0.08 },
  populista: { name: 'Populista', morale: 3 },
};
const FIRST = ['Viktor', 'Ana', 'Dmitri', 'Lúcia', 'Oleg', 'Marta', 'Ruslan', 'Helena', 'Tomas', 'Irina', 'Joaquim', 'Vera', 'Bogdan', 'Clara', 'Emil', 'Rosa', 'Ivan', 'Sônia', 'Pavel', 'Teresa', 'Anton', 'Nádia', 'Gustavo', 'Lena'];
const LAST = ['Kovač', 'Moreira', 'Petrenko', 'Szabó', 'Ferraz', 'Volkov', 'Duarte', 'Novak', 'Brandão', 'Horvat', 'Lisboa', 'Marek', 'Teixeira', 'Orlov', 'Batista', 'Zelenko', 'Carvalho', 'Dragan', 'Siqueira', 'Wójcik'];
const POST_BLOCS = { economia: ['oligarcas', 'tecnocratas', 'sindicatos'], defesa: ['militares'], interior: ['militares', 'igreja', 'sindicatos'], industria: ['tecnocratas', 'sindicatos', 'oligarcas'] };

function makeChar(post) {
  const pool = Object.keys(TRAITS);
  const tr = [pick(pool)]; if (rng() < 0.5) { const t2 = pick(pool); if (t2 !== tr[0]) tr.push(t2); }
  const c = { id: (G.politics.nextChar = (G.politics.nextChar || 0) + 1), name: pick(FIRST) + ' ' + pick(LAST), age: rndi(32, 68), bloc: pick(POST_BLOCS[post]), comp: rnd(0.4, 0.9), loyalty: rnd(40, 80), traits: tr };
  for (const t of tr) { c.comp += TRAITS[t].comp || 0; c.loyalty += TRAITS[t].loyal || 0; }
  c.comp = clamp(c.comp, 0.1, 1); c.loyalty = clamp(c.loyalty, 0, 100);
  return c;
}
function initPolitics() {
  G.politics = { blocs: {}, cabinet: {}, candidates: {}, demands: [], nextChar: 0, plotT: 0 };
  for (const b in BLOCS()) G.politics.blocs[b] = { power: 20, approval: 55 };
  for (const p in POSTS) { G.politics.cabinet[p] = makeChar(p); G.politics.candidates[p] = [makeChar(p), makeChar(p), makeChar(p)]; }
}

// ---------- Efeitos do gabinete (aplicados em lawMods) ----------
function cabinetMods(m) {
  if (!G || !G.politics) return m;
  const C = G.politics.cabinet;
  const k = p => C[p] ? C[p].comp - 0.6 : 0; // −0.5 … +0.4
  m.tax *= 1 + k('economia') * 0.3; m.corrupt -= k('economia') * 15;
  m.train *= 1 + k('defesa') * 0.4; m.milCost *= 1 - k('defesa') * 0.2;
  m.bm -= k('interior') * 15; m.radical -= k('interior') * 10;
  m.prod *= 1 + k('industria') * 0.2;
  for (const p in C) { const c = C[p]; if (!c) continue; for (const t of c.traits) { m.corrupt += TRAITS[t].corrupt || 0; m.morale += TRAITS[t].morale || 0; } }
  return m;
}

// ---------- Blocos: poder e aprovação ----------
function blocPower(id) {
  const P = G.pop, pop = Math.max(1, totalPop());
  let veh = 0; for (const u of G.units) if (u.alive && u.side === 0 && u.kind === 'veh') veh++;
  switch (id) {
    case 'sindicatos': return clamp(G.labor.used / pop * 100, 5, 80);
    case 'militares': return clamp(soldierCount() / pop * 400 + veh * 3 + (G.laws.regime === 'junta' ? 25 : 0), 5, 90);
    case 'igreja': return clamp(G.buildings.filter(b => b.built && b.type === 'templo').length * 12 + G.soc.despair * 0.3, 5, 70);
    case 'oligarcas': return clamp(G.res.money / 200 + (G.laws.regime === 'corporativo' ? 30 : 0) + G.soc.corruption * 0.3, 5, 85);
    case 'tecnocratas': return clamp((P.engineers + (P.scientists || 0) * 3) / pop * 1500, 5, 70);
    case 'cartel': return clamp(G.hist.narcoShare * 150 + (G.evFlags.captured ? 40 : 0) + G.soc.blackMarket * 0.2, 0, 90);
  }
  return 10;
}
function blocTarget(id) {
  const likes = BLOCS()[id].likes || {};
  let a = 50;
  for (const ax in likes) a += likes[ax][G.laws[ax]] || 0;
  a += (G.soc.morale - 50) * 0.2;
  if (id === 'sindicatos') a += (G.lastFoodRatio === undefined ? 0 : (G.lastFoodRatio - 1) * 40) - (G.laws.jornada !== 'j8' ? 5 : 0);
  if (id === 'militares') a += (G.res.money < 0 ? -25 : 0) + (G.res.ammo < 20 ? -10 : 0) + G.hist.raidsRepelled * 0.5;
  if (id === 'oligarcas') a -= G.soc.inflation * 0.5;
  for (const p in G.politics.cabinet) { const c = G.politics.cabinet[p]; if (c && c.bloc === id) a += 6 + (c.traits.includes('ideologo') ? 6 : 0); }
  return clamp(a, 0, 100);
}

// ---------- Exigências ----------
function checkDemand(expr) {
  if (expr.startsWith('law:')) { const [ax, v] = expr.slice(4).split('='); return G.laws[ax] === v; }
  if (expr.startsWith('res:')) { const [k, v] = expr.slice(4).split('>='); return G.res[k] >= +v; }
  if (expr.startsWith('build:')) return G.buildings.some(b => b.built && b.type === expr.slice(6));
  if (expr === 'pensions') return G.pensions;
  if (expr === 'ration>=1.3') return G.ration >= 1.3;
  if (expr === 'money>=1000') return G.res.money >= 1000;
  if (expr === 'vehicles>=4') return G.units.filter(u => u.alive && u.side === 0 && u.kind === 'veh').length >= 4;
  if (expr === 'temples') return G.buildings.filter(b => b.built && b.type === 'templo').length >= Math.ceil(totalPop() / 1500);
  if (expr === 'nonarco') return !G.buildings.some(b => b.type === 'farmaceutico' && b.mode === 'ilicito') && G.laws.substancias !== 'exportacao';
  if (expr === 'tradeDeal') return G.region && Object.values(G.region.diplo).some(d => d.trade);
  if (expr === 'inflation<10') return G.soc.inflation < 10;
  if (expr === 'engHousing') return G.cov.engHousingCap >= G.pop.engineers;
  return false;
}
function failDemand(bid, d) {
  const bl = BLOCS()[bid].name;
  G.politics.blocs[bid].approval -= 20;
  switch (d.fail) {
    case 'strike': G.strikeDays = Math.max(G.strikeDays || 0, 4); log(`${bl}: exigência ignorada — GREVE GERAL por 4 dias.`, 'bad'); break;
    case 'coup': G.soc.loyalty -= 25; G.politics.coupRisk = (G.politics.coupRisk || 0) + 1; log(`${bl}: exigência ignorada — oficiais conspiram (lealdade −25).`, 'bad'); break;
    case 'sermon': G.soc.morale -= 8; G.soc.radical += 10; log(`${bl}: sermões contra o governo em todos os templos (moral −8).`, 'bad'); break;
    case 'flight': { const q = Math.min(Math.max(0, G.res.money) * 0.25, 1500); G.res.money -= q; log(`${bl}: fuga de capital — ${Math.round(q)}₴ deixaram a cidade.`, 'bad'); break; }
    case 'brain': { const n = Math.ceil(G.pop.engineers * 0.1); G.pop.engineers -= n; log(`${bl}: ${n} engenheiros emigraram em protesto.`, 'bad'); break; }
    case 'violence': internalCartelRaid(false); break;
  }
}

function politicsDay() {
  if (!G.politics) return;
  const PL = G.politics;
  for (const b in PL.blocs) {
    const s = PL.blocs[b];
    s.power += (blocPower(b) - s.power) * 0.1;
    s.approval += (blocTarget(b) - s.approval) * 0.08;
    s.approval = clamp(s.approval, 0, 100);
  }
  // exigências vencidas
  for (let i = PL.demands.length - 1; i >= 0; i--) {
    const d = PL.demands[i];
    if (checkDemand(d.check)) { PL.blocs[d.bloc].approval = Math.min(100, PL.blocs[d.bloc].approval + 15); log(`${BLOCS()[d.bloc].name}: exigência atendida (+15 aprovação).`, 'good'); PL.demands.splice(i, 1); continue; }
    if (G.time >= d.until) { failDemand(d.bloc, d); PL.demands.splice(i, 1); }
  }
  // novas exigências de blocos fortes e insatisfeitos
  if (PL.demands.length < 3) for (const b in PL.blocs) {
    const s = PL.blocs[b];
    if (s.power < 25 || s.approval > 45 || PL.demands.some(d => d.bloc === b) || rng() > 0.25) continue;
    const opts = BLOCS()[b].demands.filter(d => !checkDemand(d.check)); if (!opts.length) continue;
    const d = pick(opts);
    PL.demands.push({ bloc: b, id: d.id, text: d.text, check: d.check, fail: d.fail, until: G.time + 8 });
    log(`EXIGÊNCIA — ${BLOCS()[b].name}: “${d.text}” (prazo 8 dias)`, 'event');
    if (typeof uiAlert === 'function') uiAlert('Exigência: ' + BLOCS()[b].name);
    break;
  }
  // lealdade do gabinete e intrigas
  for (const p in PL.cabinet) {
    const c = PL.cabinet[p]; if (!c) continue;
    const ba = PL.blocs[c.bloc] ? PL.blocs[c.bloc].approval : 50;
    c.loyalty = clamp(c.loyalty + (ba - 50) * 0.02 + (c.traits.includes('leal') ? 0.2 : 0) - (c.traits.includes('ambicioso') ? 0.3 : 0), 0, 100);
  }
  if (G.time >= PL.plotT && !G.activeEvent) { PL.plotT = G.time + 6; intrigue(); }
  // golpe militar por conspiração acumulada
  const mil = PL.blocs.militares;
  if ((PL.coupRisk || 0) >= 2 && mil.power > 40 && mil.approval < 25 && rng() < 0.15) gameOver(`Golpe de Estado: o Alto Comando (poder ${Math.round(mil.power)}, aprovação ${Math.round(mil.approval)}) tomou o Palácio.`);
}

function intrigue() {
  const PL = G.politics;
  const corrupt = Object.entries(PL.cabinet).find(([p, c]) => c && c.traits.includes('corrupto') && rng() < 0.35);
  if (corrupt) {
    const [p, c] = corrupt; const q = Math.round(200 + rng() * 600);
    showEvent({ title: 'Desvio de Verbas no Ministério', text: `A auditoria descobriu que ${c.name}, ${POSTS[p].name}, desviou ${q}₴ para contas no Porto Livre. Ele é próximo de ${BLOCS()[c.bloc].name}.`, options: [
      { label: 'Demitir e prender', desc: `${BLOCS()[c.bloc].name} −15 aprovação; corrupção −5.`, fx: () => { dismiss(p, true); G.soc.corruption -= 5; } },
      { label: 'Abafar o caso', desc: 'Corrupção +6; ele fica te devendo (lealdade +15).', fx: () => { G.soc.corruption += 6; c.loyalty = Math.min(100, c.loyalty + 15); } },
      { label: 'Exigir devolução', desc: `Recupera ${q}₴ se ele aceitar (50%).`, fx: () => { if (rng() < 0.5) { G.res.money += q; log('O ministro devolveu o dinheiro.', 'good'); } else { log('O ministro fugiu com o dinheiro.', 'bad'); PL.cabinet[p] = makeChar(p); } } },
    ] });
    return;
  }
  const amb = Object.entries(PL.cabinet).find(([p, c]) => c && c.traits.includes('ambicioso') && c.loyalty < 35);
  if (amb) {
    const [p, c] = amb;
    showEvent({ title: 'Um Ministro Ambicioso', text: `Informantes relatam que ${c.name} (${POSTS[p].name}) se reúne à noite com líderes de ${BLOCS()[c.bloc].name}. A lealdade dele está em ${Math.round(c.loyalty)}.`, options: [
      { label: 'Afastá-lo discretamente', desc: 'Troca o ministro; o bloco dele se irrita.', fx: () => dismiss(p, false) },
      { label: 'Comprar sua lealdade (500₴)', desc: 'Lealdade +30.', fx: () => { G.res.money -= 500; c.loyalty = Math.min(100, c.loyalty + 30); } },
      { label: 'Ignorar', desc: 'Risco de conspiração.', fx: () => { G.politics.coupRisk = (G.politics.coupRisk || 0) + 1; } },
    ] });
  }
}

function dismiss(post, arrest) {
  const PL = G.politics, c = PL.cabinet[post]; if (!c) return;
  if (PL.blocs[c.bloc]) PL.blocs[c.bloc].approval -= arrest ? 15 : 10;
  log(`${c.name} deixou o cargo de ${POSTS[post].name}${arrest ? ' (preso)' : ''}.`, 'event');
  PL.cabinet[post] = null;
}
function appoint(post, candId) {
  const PL = G.politics; const i = PL.candidates[post].findIndex(c => c.id === candId); if (i < 0) return;
  if (PL.cabinet[post]) dismiss(post, false);
  const c = PL.candidates[post].splice(i, 1)[0];
  PL.cabinet[post] = c; PL.candidates[post].push(makeChar(post));
  if (PL.blocs[c.bloc]) PL.blocs[c.bloc].approval = Math.min(100, PL.blocs[c.bloc].approval + 8);
  log(`${c.name} nomeado ${POSTS[post].name} (${BLOCS()[c.bloc].name}).`, 'good');
}

// ---------- Interface ----------
function charCard(c, post) {
  if (!c) return '<div class="dim">— vago (sem efeito do ministério) —</div>';
  return `<div><canvas class="portCv" data-seed="${esc(c.name)}" data-col="${BLOCS()[c.bloc].color}" width="56" height="70" style="float:left;margin-right:8px;border:1px solid #111"></canvas><b>${esc(c.name)}</b> <span class="dim">${c.age} anos · ${esc(BLOCS()[c.bloc].name)}</span></div>
    <div class="small">Competência ${Math.round(c.comp * 100)} · Lealdade ${Math.round(c.loyalty)} · ${c.traits.map(t => TRAITS[t].name).join(', ')}</div><div style="clear:both"></div>`;
}
function politicsHTML() {
  const PL = G.politics;
  let h = `<h2>Gabinete e Blocos de Poder</h2><div class="cols"><div><h4>Blocos de poder</h4>`;
  for (const b in PL.blocs) {
    const s = PL.blocs[b], B0 = BLOCS()[b];
    h += `<div class="ind"><span style="color:${B0.color}">■</span> ${B0.name} <b>poder ${Math.round(s.power)} · aprovação ${Math.round(s.approval)}</b>${bar(s.approval)}</div>`;
  }
  h += `<h4>Exigências em aberto</h4>` + (PL.demands.length ? PL.demands.map(d => `<div class="kv"><span style="color:${BLOCS()[d.bloc].color}">${BLOCS()[d.bloc].name}</span><b>“${esc(d.text)}” · ${Math.max(0, d.until - G.time).toFixed(1)} d ${checkDemand(d.check) ? '<span class="good">✔</span>' : ''}</b></div>`).join('') : '<div class="small dim">Nenhuma.</div>');
  h += `<div class="small dim">Blocos fortes e insatisfeitos fazem exigências. Ignoradas: greve, conspiração, sermões, fuga de capital ou emigração.</div></div><div><h4>Ministérios</h4>`;
  for (const p in POSTS) {
    h += `<div class="fac"><b>${POSTS[p].name}</b> <span class="dim">(${POSTS[p].desc})</span>${charCard(PL.cabinet[p], p)}
      <div class="small dim">Candidatos:</div>${PL.candidates[p].map(c => `<div class="kv"><span>${esc(c.name)} · ${esc(BLOCS()[c.bloc].name)}<br><span class="dim">comp. ${Math.round(c.comp * 100)} · leal. ${Math.round(c.loyalty)} · ${c.traits.map(t => TRAITS[t].name).join(', ')}</span></span><b><button data-appoint="${p}:${c.id}">Nomear</button></b></div>`).join('')}
      ${PL.cabinet[p] ? `<button data-dismiss="${p}">Demitir</button>` : ''}</div>`;
  }
  return h + '</div></div>';
}
function bindPolitics() {
  const b = document.getElementById('modalBody');
  b.querySelectorAll('.portCv').forEach(cv => { // procedural minister portrait, seeded by name
    const g = cv.getContext('2d'), seed = cv.dataset.seed.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const rnd = n => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    g.fillStyle = cv.dataset.col; g.globalAlpha = 0.35; g.fillRect(0, 0, 56, 70); g.globalAlpha = 1;
    g.fillStyle = '#c8a88a'; g.beginPath(); g.arc(28, 26 + rnd(1) * 4, 11 + rnd(2) * 3, 0, 7); g.fill();
    g.fillStyle = ['#2b2b2b', '#5a3a22', '#7a7268', '#3a3f4a'][Math.floor(rnd(3) * 4)]; g.fillRect(16, 14 + rnd(4) * 4, 24, 5 + rnd(5) * 4);
    g.fillStyle = '#23272c'; g.beginPath(); g.moveTo(10, 70); g.lineTo(18 + rnd(6) * 4, 42); g.lineTo(38 - rnd(6) * 4, 42); g.lineTo(46, 70); g.closePath(); g.fill();
  });
  b.querySelectorAll('[data-appoint]').forEach(x => x.onclick = () => { const [p, id] = x.dataset.appoint.split(':'); appoint(p, +id); renderModal(); });
  b.querySelectorAll('[data-dismiss]').forEach(x => x.onclick = () => { dismiss(x.dataset.dismiss, false); renderModal(); });
}

registerSystem({ name: 'politica', phase: 'day', order: 15, fn: politicsDay });
