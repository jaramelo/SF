'use strict';
// =====================================================================
// MORADORES — agentes amostrados (1 agente ≈ N pessoas)
// A população continua agregada em G.pop; G.agents é uma amostra
// representativa que mora, trabalha, estuda, compra, se vicia, comete
// crimes, protesta e briga — e esses comportamentos alimentam de volta a
// sociedade (G.soc), a polícia, a política e o desenho da cidade.
// =====================================================================

const SOC = () => DATA.society;
const AGIDX = new Map();
function housingMult() { return G && G.laws && G.laws.moradia === 'kommunalka' ? 1.5 : 1; }
function agentW() { return Math.max(1, totalPop()) / Math.max(1, (G.agents || []).length); }
function pickW(obj) { let r = rng(), last = null; for (const k in obj) { last = k; r -= obj[k]; if (r <= 0) return k; } return last; }
function pickA(a) { return a[(rng() * a.length) | 0]; }
function isAdult(a) { return a.ageG === 'a'; }
function workerProf(a) { return a.prof === 'op' || a.prof === 'tec' || a.prof === 'eng' || a.prof === 'sci'; }

function blocOf(a) {
  const ok = k => DATA.blocs[k] ? k : 'sindicatos';
  if (a.cls === 2) return ok('oligarcas');
  if (a.vice === 2 && a.crim > 0.3) return ok('cartel');
  if (a.ideo === 'teo') return ok('igreja');
  if (a.prof === 'eng' || a.prof === 'sci') return ok('tecnocratas');
  if (a.ideo === 'nac') return ok('militares');
  return 'sindicatos';
}
function makeAgent(opt) {
  const S = SOC(); opt = opt || {};
  const orig = opt.orig || pickW(S.origMix), fem = rng() < 0.5, N = S.names[orig];
  let sur = pickA(N.s); if (fem && /(ov|ev|in)$/.test(sur)) sur += 'a'; else if (fem && /ski$/.test(sur)) sur = sur.slice(0, -1) + 'a';
  const r = rng(), ageG = opt.ageG || (r < 0.22 ? 'c' : r < 0.86 ? 'a' : 'i');
  const age = ageG === 'c' ? 1 + ((rng() * 15) | 0) : ageG === 'a' ? 16 + ((rng() * 44) | 0) : 60 + ((rng() * 25) | 0);
  const prof = opt.prof || (ageG === 'c' ? 'est' : ageG === 'i' ? 'apo' : (rng() < 0.12 ? 'tec' : 'op'));
  const rel = pickW(S.relByOrigin[orig]);
  const ideo = rel !== 'ate' && rng() < 0.18 ? 'teo' : pickW(S.ideoMix);
  const a = {
    id: G.nextAgent++, name: pickA(fem ? N.f : N.m) + ' ' + sur, fem, orig, ageG, age, prof,
    cls: prof === 'eng' || prof === 'sci' || rng() < 0.1 ? 1 : 0, rel, ideo,
    health: 60 + rng() * 35, vice: 0, griev: 30, crim: 0.05, home: 0, job: 0, par: 0, wait: 0, since: G.time,
    x: 0, y: 0, dest: 0, path: null, pi: 0, leave: 5.5 + rng() * 2.5, back: 16 + rng() * 2.5, shopper: rng() < 0.4, prot: 0, shop: 0, school: 0,
  };
  a.bloc = blocOf(a);
  return a;
}
function ensureAgents() {
  if (!G.agents) { G.agents = []; G.nextAgent = 1; }
  if (!G.laws.moradia) G.laws.moradia = 'fila';
  if (G.maintHousing === undefined) G.maintHousing = true;
  for (const a of G.agents) { a.path = null; }
  AGIDX.clear(); for (const a of G.agents) AGIDX.set(a.id, a);
  if (!G.agents.length) { syncAgents(); assignHomes(); assignJobs(); assignServices(); for (const a of G.agents) placeAt(a, a.home || a.job); }
}

// ---------- tamanho e composição da amostra ----------
function syncAgents() {
  const S = SOC(), pop = Math.max(1, totalPop());
  const N = clamp(Math.round(pop / S.sampleDiv), S.minAgents, G._lightMode ? Math.min(S.maxAgents, 700) : S.maxAgents);
  while (G.agents.length > N) { // saem primeiro idosos (mortes) e quem está sem casa (emigração)
    let i = G.agents.findIndex(a => a.ageG === 'i' && rng() < 0.5); if (i < 0) i = G.agents.findIndex(a => !a.home); if (i < 0) i = (rng() * G.agents.length) | 0;
    AGIDX.delete(G.agents[i].id); G.agents.splice(i, 1);
  }
  while (G.agents.length < N) {
    const adults = G.agents.filter(isAdult);
    const kids = G.agents.length - adults.length - G.agents.filter(a => a.ageG === 'i').length;
    const born = adults.length > 10 && kids < G.agents.length * 0.22 && rng() < 0.5;
    const a = makeAgent(born ? { ageG: 'c', orig: pickA(adults).orig } : {});
    if (a.ageG === 'c' && adults.length) { const p = pickA(adults); a.par = p.id; a.orig = p.orig; a.rel = p.rel; }
    G.agents.push(a); AGIDX.set(a.id, a);
  }
  // envelhecimento simbólico (1 ano a cada 60 dias)
  if (Math.floor(G.time) % 60 === 0) for (const a of G.agents) { a.age++; if (a.ageG === 'c' && a.age >= 16) { a.ageG = 'a'; a.prof = 'op'; } else if (a.ageG === 'a' && a.age >= 60) { a.ageG = 'i'; a.prof = 'apo'; a.job = 0; } }
  // profissões espelham o agregado (engenheiros e cientistas)
  const adults = G.agents.filter(isAdult), n = adults.length || 1;
  const want = { eng: Math.round(n * G.pop.engineers / pop), sci: Math.round(n * (G.pop.scientists || 0) / pop) };
  for (const p of ['eng', 'sci']) {
    let have = adults.filter(a => a.prof === p);
    while (have.length > want[p]) { const a = have.pop(); a.prof = 'op'; a.job = 0; }
    const pool = adults.filter(a => a.prof === 'op' || a.prof === 'tec');
    while (have.length < want[p] && pool.length) { const a = pool.splice((rng() * pool.length) | 0, 1)[0]; a.prof = p; a.cls = Math.max(a.cls, 1); a.job = 0; have.push(a); }
  }
  // nomenklatura: ~3% dos adultos
  const nom = adults.filter(a => a.cls === 2), wantNom = Math.max(1, Math.round(n * 0.03));
  for (let i = nom.length; i < wantNom; i++) { const c = adults.filter(a => a.cls < 2); if (!c.length) break; const a = pickA(c); a.cls = 2; a.bloc = blocOf(a); }
}

// ---------- moradia: fila estatal ----------
function housingPriority(a) {
  const law = G.laws.moradia, w = a.wait / 30;
  if (law === 'merito') return (a.prof === 'sci' ? 4 : a.prof === 'eng' ? 3 : a.prof === 'tec' ? 2 : 1) + w;
  if (law === 'partido') return a.cls * 3 + (PL_approval(a.bloc) / 50) + w;
  if (law === 'mercado') return a.cls * 4 + rng() * 0.5;
  return a.wait + rng() * 0.1; // fila por tempo de espera (também kommunalka)
}
function PL_approval(bloc) { return G.politics && G.politics.blocs && G.politics.blocs[bloc] ? G.politics.blocs[bloc].approval : 50; }
function assignHomes() {
  const W = agentW(), mult = housingMult();
  const homes = G.buildings.filter(b => b.built && B[b.type].housing);
  const slots = new Map(); let carry = 0;
  for (const b of homes) { const v = B[b.type].housing * mult / W + carry; const s = Math.floor(v); carry = v - s; slots.set(b.id, { b, free: s }); }
  // 1) quem já mora fica (se o prédio ainda existe e há vaga)
  const queue = [];
  for (const a of G.agents) {
    if (a.ageG === 'c') continue;
    if (a.jail > G.time) { a.home = 0; continue; }
    const s = a.home && slots.get(a.home);
    if (s && s.free > 0) { s.free--; a.wait = 0; } else { a.home = 0; queue.push(a); }
  }
  // 2) fila: prioridade pela lei de moradia
  queue.sort((x, y) => housingPriority(y) - housingPriority(x));
  const open = Array.from(slots.values()).filter(s => s.free > 0);
  for (const a of queue) {
    if (!open.length) { a.wait++; continue; }
    const job = a.job && bById(a.job);
    let best = 0, bd = 1e9;
    for (let t = 0; t < Math.min(16, open.length); t++) { const i = job ? t : (rng() * open.length) | 0; const s = open[i]; if (!s) continue; const d = job ? dist(bcx(s.b), bcy(s.b), bcx(job), bcy(job)) : t; if (d < bd) { bd = d; best = i; } }
    const s = open[best]; a.home = s.b.id; a.wait = 0; a.since = G.time;
    if (--s.free <= 0) open.splice(best, 1);
  }
  // 3) crianças com os pais
  for (const a of G.agents) if (a.ageG === 'c') { const p = AGIDX.get(a.par); a.home = p ? p.home : (a.home && slots.get(a.home) ? a.home : 0); }
}

// ---------- empregos ----------
function assignJobs(only) { // only(a): optional cohort filter for the expensive nearest search (smoothed over 3 days)
  const W = agentW(), op = new Map(), en = new Map();
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || b.priority === 0) continue;
    if (d.workers) op.set(b.id, { b, free: Math.round(d.workers * (b.staff || 0) / W) });
    if (d.eng) en.set(b.id, { b, free: Math.round(d.eng * (b.engStaff || 0) / W) });
  }
  const look = [];
  for (const a of G.agents) {
    if (!isAdult(a) || !workerProf(a) || a.jail > G.time) { a.job = 0; continue; }
    const pool = (a.prof === 'eng' || a.prof === 'sci') ? [en, op] : [op];
    let kept = false;
    for (const P of pool) { const s = a.job && P.get(a.job); if (s && s.free > 0) { s.free--; kept = true; break; } }
    if (!kept) { a.job = 0; look.push(a); }
  }
  const pref = G.buildings.find(b => b.type === 'prefeitura' && !b.owner);
  for (const a of look) {
    if (only && !only(a)) continue;
    const h = bById(a.home) || pref; if (!h) continue;
    const pool = (a.prof === 'eng' || a.prof === 'sci') ? [en, op] : [op];
    for (const P of pool) {
      let best = null, bd = 1e9;
      for (const s of P.values()) { if (s.free <= 0) continue; const d = dist(bcx(s.b), bcy(s.b), bcx(h), bcy(h)); if (d < bd) { bd = d; best = s; } }
      if (best) { best.free--; a.job = best.b.id; break; }
    }
  }
}
function assignServices(only) { // only(a): optional cohort filter (smoothed over 3 days)
  const near = new Map(); // moradores da mesma casa têm a mesma loja/escola mais próxima: uma busca por moradia
  for (const a of G.agents) {
    if (only && !only(a)) continue;
    const h = bById(a.home);
    a.shop = 0; a.school = 0; if (!h) continue;
    let n = near.get(h.id);
    if (!n) { const s = svcNear(h, s => B[s.type].shop || B[s.type].leisure, SHOP_R * 1.5), e = svcNear(h, s => B[s.type].school, SCHOOL_R); n = [s ? s.id : 0, e ? e.id : 0]; near.set(h.id, n); }
    a.shop = n[0]; if (a.ageG === 'c') a.school = n[1];
  }
}

// ---------- rotina (a cada quadro) ----------
function squat() { return G.buildings.find(b => b.type === 'prefeitura' && !b.owner); }
function desired(a, h) {
  const sq = squat();
  if (a.jail > G.time) { const p = G.buildings.find(b => b.built && B[b.type].prison); return p ? p.id : 0; }
  if (G.alert && a.home) { const h = bById(a.home), s = h && svcReach(h, 'civil', x => !!B[x.type].bunker); if (s) return s.id; }
  if (a.prot > G.time) return sq ? sq.id : 0;
  if (a.ageG === 'c') return a.school && h >= 7.5 && h < 13 ? a.school : (a.home || (sq && sq.id) || 0);
  if (a.job && h >= a.leave && h < a.back && Math.floor(G.time) % 7 !== 6) return a.job; // domingo é folga
  if (a.shop && a.shopper && h >= a.back && h < a.back + 1.5) return a.shop;
  if (!a.job && a.shop && h >= 10 && h < 12) return a.shop;
  // lazer: noites de sexta e sábado e tardes de domingo em parques, bares, cinemas e templos
  if (a.leis && a.ageG !== 'c') { const dw = Math.floor(G.time) % 7; if (((dw === 4 || dw === 5) && h >= a.back + 1 && h < 22) || (dw === 6 && h >= 14 && h < 19)) return a.leis; }
  return a.home || (sq && sq.id) || 0;
}
function placeAt(a, id) {
  const b = bById(id); a.dest = id; a.path = null;
  if (b) { a.x = bcx(b) + ((a.id * 37) % 10 / 10 - 0.5) * 0.6; a.y = bcy(b) + ((a.id * 53) % 10 / 10 - 0.5) * 0.6; } // sem rng: a rotina visual não altera a simulação
}
function startTrip(a, to) {
  const from = bById(a.dest), tb = bById(to);
  if (!tb) { a.dest = to; return; }
  const ka = from ? accessTile(from) : -1, kb = accessTile(tb);
  const p = ka >= 0 && kb >= 0 ? roadPath(ka, kb) : null;
  if (!p || p.length < 2) { placeAt(a, to); return; }
  a.path = p; a.pi = 0; a.dest = to;
  a.x = p[0] % MAP_W + 0.5; a.y = ((p[0] / MAP_W) | 0) + 0.5;
}
function agentsFrame(dt) {
  if (!G.agents) ensureAgents();
  const hrs = realSecToHours(dt), h = hourOfDay(), step = SOC().walkTilesPerHour * hrs;
  let trips = 0;
  for (const a of G.agents) {
    const want = desired(a, h);
    if (want !== a.dest && !a.path && trips < 14) { startTrip(a, want); trips++; } // lighter pathfinding bursts: spread A* over frames
    if (!a.path) continue;
    let budget = step;
    while (budget > 0 && a.path) {
      const k = a.path[a.pi + 1];
      if (k === undefined) { placeAt(a, a.dest); break; }
      const tx = k % MAP_W + 0.5 + ((a.id % 5) - 2) * 0.07, ty = ((k / MAP_W) | 0) + 0.5 + ((a.id % 3) - 1) * 0.07;
      const d = Math.hypot(tx - a.x, ty - a.y);
      if (d <= budget) { a.x = tx; a.y = ty; a.pi++; budget -= d; }
      else { a.x += (tx - a.x) / d * budget; a.y += (ty - a.y) / d * budget; budget = 0; }
    }
  }
}

// ---------- dinâmica social (diária) ----------
function diversity(counts, n) { let s = 0; for (const k in counts) s += (counts[k] / n) ** 2; return n ? 1 - s : 0; }
function groupOf(a) { const b = bById(a.home) || squat(); return b ? districtOf(b) : 0; }
function groupName(g) { const d = (G.districts || []).find(x => x.id === g); return d ? d.name : 'na cidade'; }
function socialDay() {
  if (!G.agents) ensureAgents();
  const S = SOC();
  syncAgents(); assignHomes();
  const cohort = a => (a.id % 3) === (Math.floor(G.time) % 3); // spread the daily peak over 3 days, keeping yesterday's assignments for the rest
  assignJobs(cohort); assignServices(cohort);
  const W = agentW(), crowd = housingMult() > 1 ? 10 : 0, groups = {}, sfx = secretFx();
  let addicts = 0;
  for (const a of G.agents) {
    const home = bById(a.home), sat = home ? (home.sat !== undefined ? home.sat : 50) : 15;
    const unemp = isAdult(a) && workerProf(a) && !a.job;
    a.health = clamp(a.health + ((home ? sat : a.sheltered ? 40 : 20) - 50) / 60 - (a.vice === 2 ? 0.5 : a.vice ? 0.15 : 0) - (home && home.condition < 40 ? 0.2 : 0), 5, 100);
    if (!a.vice && a.ageG !== 'c') {
      const p = (G.soc.addiction / 100) * 0.03 * (unemp ? 2 : 1) * (home ? 1 : 2.5) * (a.cls === 0 ? 1.3 : 0.6) * (G.laws.substancias === 'exportacao' ? 1.5 : 1);
      if (rng() < p) a.vice = rng() < 0.55 ? 1 : 2;
    } else if (a.vice && rng() < 0.012 * (a.job ? 1.6 : 0.5) * (G.cov && G.cov.clinics ? 1.5 : 1)) a.vice = 0;
    if (a.vice === 2) addicts++;
    const target = 100 - sat + (unemp ? 20 : 0) + (home ? 0 : a.sheltered ? 10 : 25) + crowd + (100 - PL_approval(a.bloc)) / 4 - (a.cls === 2 ? 25 : 0) - faithBonus(a, home) + sfx.griev - (a.fed ? 5 : 0) + classTaxGriev(a);
    a.griev = clamp(a.griev + (clamp(target, 0, 100) - a.griev) * 0.1, 0, 100);
    a.crim = a.jail > G.time ? 0 : a.ageG === 'a' ? clamp(0.02 + (a.cls === 0 ? 0.05 : 0) + (unemp ? 0.12 : 0) + (home ? 0 : a.sheltered ? 0.06 : 0.15) + (a.vice === 2 ? 0.25 : a.vice ? 0.06 : 0) + G.soc.blackMarket / 500 + (a.gang ? 0.15 : 0) - policeCovAt(home || squat()) * 0.12 * (SVC().deterrence[G.laws.penal] || 1), 0, 0.9) : 0.01;
    a.bloc = blocOf(a);
    const g = groupOf(a), G0 = groups[g] || (groups[g] = { n: 0, adults: 0, griev: 0, crim: 0, rel: {}, ideo: {}, list: [] });
    G0.n++; G0.list.push(a); G0.rel[a.rel] = (G0.rel[a.rel] || 0) + 1; G0.ideo[a.ideo] = (G0.ideo[a.ideo] || 0) + 1; G0.crim += a.crim;
    if (isAdult(a)) { G0.adults++; G0.griev += a.griev; }
  }
  // drogas: a amostra puxa o índice agregado
  G.soc.addiction = clamp(G.soc.addiction + ((addicts / Math.max(1, G.agents.length)) * 150 - G.soc.addiction) * 0.15, 0, 100);
  // crime
  const C = { day: Math.floor(G.time), total: 0, theft: 0, assault: 0, vandal: 0, by: {} };
  for (const g in groups) {
    const exp = groups[g].crim * W * S.crimeRate * 10, n = Math.floor(exp + rng());
    C.by[g] = n; C.total += n;
    for (let i = 0; i < n; i++) { const r = rng(); if (r < 0.6) C.theft++; else if (r < 0.85) C.assault++; else C.vandal++; }
  }
  if (C.theft) { G.res.goods = Math.max(0, (G.res.goods || 0) - C.theft * 0.05); G.res.money -= C.theft * 0.8; }
  if (C.assault) { const hs = G.buildings.filter(b => b.built && B[b.type].housing), n = Math.floor(C.assault / 3); if (n && hs.length) addIncident(pickA(hs), n, 'agressão'); }
  if (C.vandal) { const v = G.buildings.filter(b => b.built && b.hp > 0); for (let i = 0; i < C.vandal && v.length; i++) { const b = pickA(v); b.hp = Math.max(b.maxHp * 0.3, b.hp - b.maxHp * 0.03); } }
  G.soc.blackMarket = clamp(G.soc.blackMarket + C.total * 0.01, 0, 100);
  G.soc.morale = clamp(G.soc.morale - C.total * 0.01, 0, 100);
  G.crime = C; (G.crimeHist = G.crimeHist || []).push(C.total); if (G.crimeHist.length > 30) G.crimeHist.shift();
  if (C.total >= 8 && Math.floor(G.time) % 3 === 0) log(`Polícia: ontem ${C.theft} furtos, ${C.assault} agressões e ${C.vandal} atos de vandalismo.`, 'event');
  // protestos, motins e brigas
  const sq = squat(); G.groupStats = {};
  for (const g in groups) {
    const X = groups[g], gr = X.adults ? X.griev / X.adults : 0;
    const temples = G.buildings.filter(b => b.built && B[b.type].faith && districtOf(b) === +g).length;
    const tension = (diversity(X.rel, X.n) + diversity(X.ideo, X.n) * 0.7) * clamp((gr - 55) / 45, 0, 1) * (temples ? 0.6 : 1); // only real grievance turns diversity into brawls
    G.groupStats[g] = { n: X.n, people: Math.round(X.n * W), griev: gr, crime: C.by[g] || 0, tension };
    if (X.adults >= 8 && gr > S.protestGrievance + secretFx().protest && G.time >= (G.protestCd || 0) && sq) {
      const who = X.list.filter(a => isAdult(a) && a.griev > 60);
      for (const a of who) a.prot = G.time + 0.25;
      G.protestCd = G.time + 4; G.soc.morale -= 1.5; G.soc.radical = (G.soc.radical || 0) + 1;
      if (gr > S.riotGrievance) {
        const near = G.buildings.filter(b => b.built && b.type !== 'prefeitura' && dist(bcx(b), bcy(b), bcx(sq), bcy(sq)) < 20);
        for (let i = 0; i < 2 && near.length; i++) { const b = pickA(near); b.hp = Math.max(1, b.hp - b.maxHp * 0.35); G.smokes.push({ x: bcx(b), y: bcy(b), r: 1.5, t: 0, life: 40 }); igniteBuilding(b, 'motim'); }
        G.soc.radical += 4;
        log(`MOTIM: cerca de ${Math.round(who.length * W)} pessoas ${groupName(+g)} quebram vitrines e incendeiam prédios perto do Palácio!`, 'bad');
      } else log(`Protesto: cerca de ${Math.round(who.length * W)} moradores ${groupName(+g)} marcham ao Palácio (revolta média ${Math.round(gr)}).`, 'bad');
    }
    if (tension > S.brawlTension && G.time >= ((G.brawlCd || (G.brawlCd = {}))[g] || 0) && rng() < (tension - 0.2) * 0.5 * (typeof relConflictMult === 'function' ? relConflictMult() : 1)) {
      const byRel = Object.entries(X.rel).filter(e => e[0] !== 'ate').sort((a, b) => b[1] - a[1]);
      const byIdeo = Object.entries(X.ideo).filter(e => e[0] !== 'apo').sort((a, b) => b[1] - a[1]);
      const relFight = byRel.length >= 2 && diversity(X.rel, X.n) >= diversity(X.ideo, X.n);
      const pair = relFight ? byRel : byIdeo; if (pair.length < 2) continue;
      if (relFight && G.buildings.some(b => b.built && B[b.type].faith === pair[0][0]) && G.buildings.some(b => b.built && B[b.type].faith === pair[1][0])) continue; // both faiths have temples: no fight
      G.brawlCd[g] = G.time + 7;
      const names = relFight ? SOC().religions : SOC().ideologies;
      const hurt = 1 + ((rng() * 6) | 0); const hb = X.list.map(a => bById(a.home)).filter(Boolean); addIncident(hb.length ? pickA(hb) : sq, hurt, 'briga');
      for (const a of X.list) if (a.rel === pair[0][0] || a.rel === pair[1][0] || a.ideo === pair[0][0] || a.ideo === pair[1][0]) a.health -= 1.5;
      log(`${relFight ? 'Conflito religioso' : 'Briga política'} ${groupName(+g)}: ${names[pair[0][0]]}s contra ${names[pair[1][0]]}s. ${hurt} feridos.`, 'bad');
    }
  }
  // manutenção e degradação das moradias
  let cost = 0;
  for (const b of G.buildings.slice()) {
    const d = B[b.type]; if (!b.built || !d.housing || b.type === 'prefeitura') continue;
    const shack = b.type === 'favela' || b.type === 'z_barraco';
    b.condition = (b.condition === undefined ? 100 : b.condition) - (shack ? S.shackDecay : S.housingDecay) * (housingMult() > 1 ? 1.5 : 1);
    if (G.maintHousing !== false && G.res.money > 0 && !shack) { const c = d.housing * S.maintCostPerHousing; cost += c; b.condition += 0.35; }
    b.condition = clamp(b.condition, 0, 100);
    if (b.condition < 8 && rng() < 0.08) { log(`Desabamento: ${d.name} ruiu por falta de manutenção. Famílias na rua.`, 'bad'); removeBuilding(b, true); }
  }
  if (cost) G.res.money -= cost;
  G.maintCost = cost;
}

// ---------- consulta e interface ----------
function agentAt(wx, wy) {
  let best = null, bd = 0.35;
  for (const a of G.agents || []) { if (!agentVisible(a)) continue; const d = Math.hypot(a.x - wx, a.y - wy); if (d < bd) { bd = d; best = a; } }
  return best;
}
function agentVisible(a) { return !!a.path || (!a.home && !(a.jail > G.time)) || a.prot > G.time; }
function agentCard(a) {
  const S = SOC(), h = bById(a.home), j = bById(a.job);
  const prof = a.ageG === 'a' && workerProf(a) && !a.job ? S.professions[a.prof] + ' (desempregado)' : S.professions[a.prof];
  return `<b>${esc(a.name)}</b>, ${a.age} anos · ${prof}<br><span class="dim">${S.origins[a.orig]} · ${S.religions[a.rel]} · ${S.ideologies[a.ideo]} · classe ${S.classes[a.cls].toLowerCase()}</span><br>
    Casa: ${h ? B[h.type].name : '<span class="bad">sem-teto' + (a.wait ? ` (fila há ${a.wait} d)` : '') + '</span>'} · Trabalho: ${j ? B[j.type].name : '—'}<br>
    Saúde ${Math.round(a.health)} · Revolta ${Math.round(a.griev)}${a.vice ? ' · <span class="bad">' + S.vices[a.vice] + '</span>' : ''} · Bloco: ${DATA.blocs[a.bloc] ? DATA.blocs[a.bloc].name : a.bloc}`;
}
const LENS = {
  classe: a => ['#9aa0a4', '#7fb0d9', '#e0c060'][a.cls],
  origem: a => ({ nat: '#8fbf6a', ref: '#d99b26', mig: '#6d97c9' })[a.orig],
  religiao: a => ({ ort: '#e0c060', mus: '#4fae7a', cat: '#b08ed1', ate: '#9aa0a4' })[a.rel],
  ideologia: a => ({ com: '#d9533b', nac: '#6d97c9', lib: '#e0c060', teo: '#b08ed1', apo: '#9aa0a4' })[a.ideo],
  vicio: a => ['#8fbf6a', '#e0a040', '#d9533b'][a.vice],
  revolta: a => `rgb(${Math.round(120 + a.griev * 1.3)},${Math.round(200 - a.griev * 1.6)},90)`,
};
function drawAgents() {
  if (!G.agents || cam.z < 8) return;
  const lens = LENS[UI.agentLens || 'classe'], z = cam.z, r = Math.max(2.5, z * 0.15);
  for (const a of G.agents) {
    if (!agentVisible(a)) continue;
    const k = idx(clamp(Math.floor(a.x), 0, MAP_W - 1), clamp(Math.floor(a.y), 0, MAP_H - 1)); if (!G.visible[k] && !G.explored[k]) continue;
    const [x, y] = w2s(a.x, a.y); if (x < -5 || y < -5 || x > cv.width + 5 || y > cv.height + 5) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - r / 2 - 1, y - r / 2 - 1, r + 2, r + 2);
    ctx.fillStyle = a.prot > G.time ? '#ff5a3c' : lens(a); ctx.fillRect(x - r / 2, y - r / 2, r, r);
  }
}
function bars(obj, labels, colors) {
  const tot = Object.values(obj).reduce((a, b) => a + b, 0) || 1;
  return `<div class="sbar">${Object.keys(obj).map((k, i) => `<i style="width:${obj[k] / tot * 100}%;background:${colors[i % colors.length]}" title="${labels[k] || k}: ${Math.round(obj[k] / tot * 100)}%"></i>`).join('')}</div>
    <div class="small dim">${Object.keys(obj).map(k => `${labels[k] || k} ${Math.round(obj[k] / tot * 100)}%`).join(' · ')}</div>`;
}
function moradoresHTML() {
  if (!G.agents) ensureAgents();
  const S = SOC(), A = G.agents, W = agentW(), cnt = f => { const o = {}; for (const a of A) { const k = f(a); if (k !== null) o[k] = (o[k] || 0) + 1; } return o; };
  const homeless = A.filter(a => !a.home && !(a.jail > G.time)), queueDays = homeless.length ? homeless.reduce((s, a) => s + a.wait, 0) / homeless.length : 0;
  const crowded = G.buildings.filter(b => b.built && B[b.type].housing && b.residents > B[b.type].housing * 1.01).length;
  const adults = A.filter(a => isAdult(a) && workerProf(a)), unemp = adults.filter(a => !a.job).length;
  const law = LAWS.moradia, C = G.crime || { total: 0, theft: 0, assault: 0, vandal: 0 };
  const COL = ['#8fbf6a', '#6d97c9', '#d99b26', '#b08ed1', '#d9533b', '#9aa0a4', '#4fae7a'];
  let h = `<h2>Moradores</h2><div class="small dim">${A.length} moradores acompanhados, cada um representando ≈${W.toFixed(1)} pessoas (${fmt(totalPop())} no total).</div><div class="cols"><div>
    <h4>Moradia</h4>
    <div class="kv"><span>Sem-teto</span><b class="${homeless.length ? 'bad' : ''}">≈${fmt(Math.round(homeless.filter(a => a.ageG !== 'c').length * W))}</b></div>
    <div class="kv"><span>Espera média na fila</span><b>${queueDays.toFixed(0)} dias</b></div>
    <div class="kv"><span>Prédios superlotados</span><b>${crowded}</b></div>
    <div class="kv"><span>Distribuição (lei)</span><b>${law.opts[G.laws.moradia].name}</b></div>
    <div class="small dim">${esc(law.opts[G.laws.moradia].desc)} Mude em Governo (G).</div>
    <label class="chk"><input type="checkbox" id="chkMaint" ${G.maintHousing !== false ? 'checked' : ''}> Manutenção habitacional (${(G.maintCost || 0).toFixed(1)} ₴/dia) — sem ela os prédios degradam e podem desabar</label>
    <h4>Trabalho e ordem</h4>
    <div class="kv"><span>Desemprego</span><b>${adults.length ? Math.round(unemp / adults.length * 100) : 0}%</b></div>
    <div class="kv"><span>Crimes ontem</span><b>${C.total} (${C.theft} furtos, ${C.assault} agressões, ${C.vandal} vandalismo)</b></div>
    <div class="kv"><span>Viciados em drogas</span><b>${Math.round(A.filter(a => a.vice === 2).length / A.length * 100)}%</b> · álcool ${Math.round(A.filter(a => a.vice === 1).length / A.length * 100)}%</div>
    <div class="kv"><span>Revolta média</span><b>${Math.round(A.filter(isAdult).reduce((s, a) => s + a.griev, 0) / Math.max(1, A.filter(isAdult).length))}</b></div>
    <h4>Bairros</h4>${Object.entries(G.groupStats || {}).map(([g, s]) => `<div class="kv"><span>${esc(groupName(+g))}</span><b>${fmt(s.people)} pessoas · revolta ${Math.round(s.griev)} · ${s.crime} crimes · tensão ${(s.tension * 100).toFixed(0)}%</b></div>`).join('') || '<div class="dim small">Sem dados ainda (atualiza a cada dia).</div>'}
  </div><div>
    <h4>Composição</h4>
    <div class="small">Idade</div>${bars(cnt(a => a.ageG), { c: 'Crianças', a: 'Adultos', i: 'Idosos' }, COL)}
    <div class="small">Profissão</div>${bars(cnt(a => isAdult(a) && workerProf(a) && !a.job ? 'des' : a.prof), Object.assign({ des: 'Desempregado' }, S.professions), COL)}
    <div class="small">Classe</div>${bars(cnt(a => a.cls), { 0: 'Pobre', 1: 'Média', 2: 'Nomenklatura' }, ['#9aa0a4', '#7fb0d9', '#e0c060'])}
    <div class="small">Origem</div>${bars(cnt(a => a.orig), S.origins, ['#8fbf6a', '#d99b26', '#6d97c9'])}
    <div class="small">Religião</div>${bars(cnt(a => a.rel), S.religions, ['#e0c060', '#4fae7a', '#b08ed1', '#9aa0a4'])}
    <div class="small">Ideologia</div>${bars(cnt(a => a.ideo), S.ideologies, ['#d9533b', '#6d97c9', '#e0c060', '#b08ed1', '#9aa0a4'])}
    <div class="small">Lealdade (bloco)</div>${bars(cnt(a => a.bloc), Object.fromEntries(Object.keys(DATA.blocs).map(k => [k, DATA.blocs[k].name])), Object.keys(DATA.blocs).map(k => DATA.blocs[k].color))}
    <h4>Cor dos moradores no mapa</h4><select id="selLens">${Object.keys(LENS).map(k => `<option ${UI.agentLens === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
  </div><div><h4>Histórias</h4>`;
  const stories = A.filter(isAdult).slice().sort((x, y) => (y.griev + y.vice * 20 + (y.home ? 0 : 30)) - (x.griev + x.vice * 20 + (x.home ? 0 : 30))).slice(0, 5)
    .concat(A.filter(a => a.cls === 2).slice(0, 2), A.filter(a => a.prof === 'eng' || a.prof === 'sci').slice(0, 2), A.filter(a => a.ageG === 'c').slice(0, 1));
  h += stories.map(a => `<div class="fac small">${agentCard(a)}</div>`).join('') + '</div></div>';
  return h;
}
function bindMoradores() {
  const m = document.getElementById('modalBody');
  const c = m.querySelector('#chkMaint'); if (c) c.onchange = e => { G.maintHousing = e.target.checked; };
  const s = m.querySelector('#selLens'); if (s) s.onchange = e => { UI.agentLens = e.target.value; };
}

registerSystem({ name: 'moradores', phase: 'frame', order: 40, fn: agentsFrame });
registerSystem({ name: 'moradores_dia', phase: 'day', order: 35, fn: socialDay });
