'use strict';
// =====================================================================
// PROFUNDIDADE (0.7) — guerra, crime e pesquisa
//  · tripulações: novatas atiram pior; Escola de Blindados e combate formam veteranos
//  · polícia de choque sai dos distritos policiais contra gangues e revoltas
//  · caravanas podem ser emboscadas na estrada
//  · crime alimenta as gangues; postos de fronteira contêm contrabando
//  · efeitos das tecnologias novas (filtros, medicina, antissísmica, logística, propaganda, contraespionagem)
// Simulação determinística (rng()).
// =====================================================================

// ---------- tripulações ----------
function tankSchoolActive() { return G.buildings.some(b => b.built && B[b.type].tankSchool && (b.eff > 0.2 || (b.staff || 0) > 0.3)); }
function crewDay() {
  const schools = G.buildings.filter(b => b.built && B[b.type].tankSchool && ((b.staff || 0) > 0.3 || b.eff > 0.2));
  for (const u of G.units) {
    if (!u.alive || u.side !== 0 || u.kind !== 'veh' || !u.novice) continue;
    if ((u.kills || 0) >= 2) { u.novice = false; u.vet = Math.max(u.vet || 0, 1); log(`${u.name}: a tripulação aprendeu no fogo (${u.kills} abates) e agora é veterana.`, 'good'); continue; }
    if (schools.some(s => dist(bcx(s), bcy(s), u.x, u.y) < 30)) { u.trainDays = (u.trainDays || 0) + 1; if (u.trainDays >= 3) { u.novice = false; u.vet = Math.max(u.vet || 0, 1); log(`${u.name}: tripulação formada na Escola de Blindados.`, 'good'); } }
  }
}
(function hookCrews() {
  const sv = spawnVehicle;
  spawnVehicle = function (bp, side, x, y, opts) {
    const u = sv.apply(this, arguments);
    if (side === 0 && !(opts && opts.novice !== undefined)) { const ok = tankSchoolActive(); u.novice = !ok; if (ok) u.vet = Math.max(u.vet || 0, 1); }
    return u;
  };
  const hc = hitChance;
  hitChance = function (s, w, wd, t, d) { const p = hc.apply(this, arguments); return s && s.kind === 'veh' && s.novice ? p * 0.75 : p; };
})();

// ---------- polícia contra gangues e revoltas ----------
const POLICE_R = 80; // ~1,3 km: só delegacias perto do tumulto respondem
function policeStations() { return G.buildings.filter(b => b.built && B[b.type].police && ((b.staff || 0) > 0.2 || !B[b.type].workers)); }
function dispatchPolice(r) {
  const st = policeStations(); if (!st.length) return 0;
  let cx = 0, cy = 0; for (const u of r.units) { cx += u.x; cy += u.y; } cx /= Math.max(1, r.units.length); cy /= Math.max(1, r.units.length);
  let n = 0;
  for (const s of st) {
    if (dist(bcx(s), bcy(s), cx, cy) > POLICE_R || G.units.some(u => u.alive && u.police && u.station === s.id)) continue; // longe demais ou já está na rua
    for (let i = 0, k = (s.staff || 0) > 0.6 || !B[s.type].workers ? 2 : 1; i < k; i++) {
      const u = spawnInf('policia', 0, bcx(s) + rnd(-1, 1), s.y + s.h + 0.6, { police: true, station: s.id, merc: true });
      orderMove([u], cx + rnd(-2, 2), cy + rnd(-2, 2), true); n++;
    }
  }
  if (n) log(`Polícia de choque: ${n} esquadrões saem dos distritos contra ${FACTIONS[r.faction].short}.`, 'event');
  return n;
}
function policeFrame() {
  const active = G.raids.some(r => r.spawned && !r.done && FACTIONS[r.faction] && FACTIONS[r.faction].inside && r.units.some(u => u.alive));
  for (const u of G.units) {
    if (!u.alive || !u.police) continue;
    if (active) continue;
    const s = bById(u.station);
    if (!s || dist(u.x, u.y, bcx(s), bcy(s)) < 3) { u.alive = false; u.gone = true; continue; } // voltou ao distrito
    if (!u.order || u.order.type !== 'move') orderMove([u], bcx(s), s.y + s.h + 0.6, false);
  }
}
(function hookPolice() {
  const sr = spawnRaid;
  spawnRaid = function (r) { const out = sr.apply(this, arguments); if (FACTIONS[r.faction] && FACTIONS[r.faction].inside && r.faction !== 'golpistas') dispatchPolice(r); return out; };
})();

// ---------- caravanas: emboscadas na estrada ----------
(function hookCaravans() {
  const ch = caravansHour;
  caravansHour = function () {
    if (G.caravans && G.caravans.length) for (let i = G.caravans.length - 1; i >= 0; i--) {
      const c = G.caravans[i]; if (G.time < c.arrive || c.rolled) continue; c.rolled = true;
      const bandos = (G.factions.bandos && G.factions.bandos.rel < -30 ? 0.04 : 0) + (G.factions.tribos && G.factions.tribos.rel < -30 ? 0.03 : 0);
      const post = bById(c.post), guard = post && G.buildings.some(b => b.built && B[b.type].tower && dist(bcx(b), bcy(b), bcx(post), bcy(post)) < 15) ? 0.04 : 0;
      if (rng() < clamp(0.05 + bandos - guard, 0.01, 0.15)) { G.caravans.splice(i, 1); log(`Caravana de ${FACTIONS[c.fid].short} emboscada na estrada: ${c.q} de ${RES[c.k].name} perdidos. Torres perto da alfândega protegem a chegada.`, 'bad'); }
    }
    return ch.apply(this, arguments);
  };
})();

// ---------- crime e fronteira ----------
function borderDay() {
  const posts = G.buildings.filter(b => b.built && B[b.type].border).length;
  if (posts) { G.soc.blackMarket = Math.max(0, G.soc.blackMarket - 0.15 * posts); G.soc.addiction = Math.max(0, (G.soc.addiction || 0) - 0.03 * posts); }
  else G.soc.blackMarket = Math.min(100, G.soc.blackMarket + 0.1); // fronteira aberta: contrabando livre
  if (posts && typeof tech === 'function' && tech('contraespionagem') && rng() < 0.03) log('Contraespionagem: um agente estrangeiro foi preso no posto de fronteira.', 'good');
}
// peso das gangues nas incursões: crime e falta de polícia
function gangPressure() {
  const crime = (G.crime && G.crime.total) || 0, pol = policeStations().length;
  return clamp(crime * 0.04 - pol * 0.35, -1.5, 2.5);
}

// ---------- efeitos das tecnologias ----------
(function hookTech() {
  const pe = pollEmission;
  pollEmission = function (b, d) { return pe.apply(this, arguments) * (tech('filtros') ? 0.6 : 1); };
  // medicina: mortes por doença (smog e fome) caem pela metade
  const kp = killPop;
  killPop = function (n) { return kp(G._disease && tech('medicina2') ? Math.floor(n / 2) : n); };
  const pd = pollutionDay; pollutionDay = function () { G._disease = true; try { return pd.apply(this, arguments); } finally { G._disease = false; } };
  const hd = hungerDay; hungerDay = function () { G._disease = true; try { return hd.apply(this, arguments); } finally { G._disease = false; } };
  // engenharia antissísmica + Defesa Civil
  const eq = earthquake;
  earthquake = function (mag, ex, ey) {
    let M = mag || 5 + rng() * 2.2; if (tech('antissismica')) M -= 0.4;
    const r = eq(M, ex, ey);
    const cd = G.buildings.some(b => b.built && B[b.type].civilDefense && (b.staff || 0) > 0.2);
    if (cd && r && r.dead > 1) { const saved = Math.floor(r.dead / 2); G.pop.commoners += saved; G.dayStats.deaths -= saved; G.hist.deaths7 -= saved; /* resgatados: desfaz parte das mortes do terremoto */ r.dead -= saved; log(`Defesa Civil: ${saved} pessoas resgatadas com vida dos escombros.`, 'good'); }
    return r;
  };
  // logística científica: veículos civis 15% mais rápidos
  const ct = civTps; civTps = function (kmh) { return ct(kmh) * (tech('logistica') ? 1.15 : 1); };
  // propaganda: menos pressão revolucionária
  const rv = revoltDay; revoltDay = function () { const r = rv.apply(this, arguments); if (tech('propaganda')) G.revolt = Math.max(0, (G.revolt || 0) - 1); return r; };
  // contraespionagem: sabotagens bem mais raras
  const sab = EVENTS.find(e => e.id === 'sabotagem'); if (sab) { const c0 = sab.check; sab.check = () => c0() && (!tech('contraespionagem') || rng() < 0.4); }
})();
// pesquisa depende de verdade dos cientistas e da universidade
(function hookResearch() {
  researchRate = function () {
    let r = 0; const uni = G.buildings.some(b => b.built && B[b.type].university && b.eff > 0.2);
    for (const b of G.buildings) if (b.built && B[b.type].institute) r += b.eff * (1.5 + G.pop.engineers * 0.015 + (G.pop.scientists || 0) * 0.8) * (uni ? 1.3 : 1);
    return r;
  };
})();
function radioDay() { if (G.buildings.some(b => b.built && B[b.type].radio && (b.powerRatio === undefined || b.powerRatio > 0.5))) G.soc.morale = Math.min(100, G.soc.morale + 0.2); }

registerSystem({ name: 'profundidade2_dia', phase: 'day', order: 18, fn: () => { crewDay(); borderDay(); radioDay(); } });
registerSystem({ name: 'policia', phase: 'frame', order: 27, fn: policeFrame });
