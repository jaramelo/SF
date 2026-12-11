'use strict';
// =====================================================================
// BATALHA TÁTICA REGIONAL (0.66, bloco C)
// Quando a Força Expedicionária chega ao alvo, o jogador pode comandar a
// batalha em tempo real. O campo fica num canto livre do mapa de 8 km
// (longe da cidade): as mesmas unidades da expedição desembarcam a oeste,
// e a guarnição inimiga — composta pela facção dona do local — se entrincheira
// a leste. O resultado volta para o mapa regional (anexação ou retirada).
// Simulação determinística (rng()); a interface fica em bloco_c_ui.js.
// =====================================================================

const BF_W = 90, BF_H = 60;
// canto do mapa mais distante da cidade e com menos água
function battlefieldBox() {
  const U = urbanBox(), ucx = (U.x0 + U.x1) / 2, ucy = (U.y0 + U.y1) / 2;
  let best = null, bs = -1e9;
  for (const [x0, y0] of [[25, 25], [MAP_W - 25 - BF_W, 25], [25, MAP_H - 25 - BF_H], [MAP_W - 25 - BF_W, MAP_H - 25 - BF_H]]) {
    let water = 0; for (let y = y0; y < y0 + BF_H; y += 3) for (let x = x0; x < x0 + BF_W; x += 3) { const t = G.terrain[idx(x, y)]; if (t === T.WATER) water++; if (G.bgrid[idx(x, y)]) water += 3; }
    const score = dist(x0 + BF_W / 2, y0 + BF_H / 2, ucx, ucy) - water * 4;
    if (score > bs) { bs = score; best = { x0, y0, x1: x0 + BF_W, y1: y0 + BF_H }; }
  }
  return best;
}
function landPoint(box, fx, fy, spread) {
  for (let t = 0; t < 80; t++) {
    const x = clamp(box.x0 + BF_W * fx + rnd(-spread, spread), box.x0 + 1, box.x1 - 1), y = clamp(box.y0 + BF_H * fy + rnd(-spread, spread), box.y0 + 1, box.y1 - 1);
    const k = idx(Math.floor(x), Math.floor(y)); if (G.terrain[k] !== T.WATER && !G.bgrid[k]) return [x, y];
  }
  return [box.x0 + BF_W * fx, box.y0 + BF_H * fy];
}
// composição da guarnição a partir da força militar do local
function garrisonComposition(id) {
  const n = rNode(id), fid = n.owner && FACTIONS[n.owner] && !FACTIONS[n.owner].raider ? n.owner : 'bandos';
  const s = clamp(n.mil / 3 * (RN()[id].fort || 1), 0.8, 7); // muralhas e bunkers do local reforçam a guarnição
  return { fid, comp: raidComposition(fid, s).filter(c => c.kind !== 'air') };
}
function startRegionalBattle(e) {
  if (G.battle) return 'Já há uma batalha em andamento.';
  const id = e.target, n = rNode(id), box = battlefieldBox();
  for (let y = box.y0 - 6; y < box.y1 + 6; y++) for (let x = box.x0 - 6; x < box.x1 + 6; x++) if (inb(x, y)) G.explored[idx(x, y)] = 1;
  // a força desembarca a oeste
  const pids = [];
  e.units.forEach((u, i) => {
    const [x, y] = landPoint(box, 0.08, 0.5, 9);
    u.x = x; u.y = y; u.alive = true; u.gone = false; u.order = null; u.path = null; u.target = null; u.tgtB = null; u.raid = null; u.ang = 0; u.tAng = 0; delete u._dead;
    G.units.push(u); pids.push(u.id);
  });
  // a guarnição se entrincheira a leste (cobertura como num prédio)
  const { fid, comp } = garrisonComposition(id);
  const raid = { faction: fid, spawned: true, internal: true, defend: true, units: [], value0: 0, lost: 0, objective: null, bid: (G.nextBattle = (G.nextBattle || 0) + 1) };
  for (const c of comp) for (let i = 0; i < c.n; i++) {
    const [x, y] = landPoint(box, 0.72 + rnd(0, 0.18), 0.5, 22);
    const u = c.kind === 'veh' ? spawnVehicle(ENEMY_BP[c.key], 1, x, y, { faction: fid, raid }) : spawnInf(c.key, 1, x, y, Object.assign({ faction: fid, raid, dug: true }, c.extra || {}));
    if (u.kind === 'veh') { u.ang = Math.PI; u.tAng = Math.PI; }
    u.post = [x, y]; raid.units.push(u); raid.value0 += unitValue(u);
  }
  G.raids.push(raid); rebuildUID();
  G.battle = { eid: e.id, node: id, box, pids, rid: raid.bid, t0: G.time, name: RN()[id].name };
  e.state = 'battle';
  rNews(`BATALHA: sua Força Expedicionária (${pids.length} unidades) enfrenta a guarnição de ${RN()[id].name} (${raid.units.length} unidades de ${FACTIONS[fid].short}).`, 'event');
  if (typeof uiAlert === 'function') uiAlert('BATALHA: ' + RN()[id].name);
  return null;
}
function battleRaid() { return G.battle ? G.raids.find(r => r.bid === G.battle.rid) : null; }
function battleFrame() {
  const B0 = G.battle; if (!B0) return;
  const r = battleRaid(), mine = G.units.filter(u => B0.pids.includes(u.id) && u.alive && !u.gone);
  const foes = r ? r.units.filter(u => u.alive && !u.gone) : [];
  if (!foes.length) return endRegionalBattle(true);
  if (!mine.length || B0.retreat) return endRegionalBattle(false);
}
function endRegionalBattle(won) {
  const B0 = G.battle; G.battle = null;
  const e = G.region.exped.find(x => x.id === B0.eid), n = rNode(B0.node), r = G.raids.find(x => x.bid === B0.rid);
  const surv = G.units.filter(u => B0.pids.includes(u.id) && u.alive && !u.gone);
  // sobreviventes saem do mapa e voltam a ser a Força Expedicionária
  for (const u of surv) { u.alive = false; u.order = null; u.path = null; }
  const lostFrac = r && r.value0 ? clamp(r.lost / r.value0, 0, 1) : 1;
  if (r) { for (const u of r.units) if (u.alive) { u.alive = false; u.gone = true; } r.done = true; r.units = []; }
  G.units = G.units.filter(u => u.alive); rebuildUID();
  if (G.sel) G.sel = G.sel.filter(id => UID.has(id));
  if (e) {
    e.units = surv.map(u => { const c = Object.assign({}, u); delete c.raid; return c; });
    e.str = e.units.reduce((a, u) => a + unitPower(u), 0);
    e.state = 'return'; e.eta = G.time + routeDist('capital', e.target) / EXP_SPEED; e.battleDone = true;
  }
  if (won) {
    const prev = n.owner;
    transferNode(B0.node, 'player', Math.max(1, (e ? e.str : 1) * 0.25));
    if (prev) for (const f of FAC_IDS) if (f !== prev && G.factions[f]) G.factions[f].rel -= 4;
    rNews(`VITÓRIA EM ${B0.name.toUpperCase()}: a guarnição foi destruída e o local foi anexado. ${surv.length} unidades voltam para casa.`, 'good');
    G.soc.morale += 5; G.soc.loyalty += 4;
  } else {
    n.mil = Math.max(0, n.mil * (1 - lostFrac * 0.9));
    rNews(`Retirada em ${B0.name}: ${surv.length} unidades recuam. A guarnição perdeu ${Math.round(lostFrac * 100)}% da força.`, 'bad');
    G.soc.morale -= 3;
  }
  return won;
}
function retreatBattle() { if (G.battle) G.battle.retreat = true; }

(function hookBattle() {
  // defensores seguram a posição: atiram no que está ao alcance e contra-atacam até ~400 m
  const te = thinkEnemy;
  thinkEnemy = function (u, best) {
    const r = u.raid;
    if (r && r.defend) {
      if (r.retreat && !u.fanatic) { u.alive = false; u.gone = true; r.lost += unitValue(u); G.pop.prisoners = (G.pop.prisoners || 0) + (u.kind === 'inf' ? u.men : 2); return; } // rendição
      if (best) {
        const d = dist(u.x, u.y, best.x, best.y);
        if (d <= unitMaxRange(u)) { u.engaging = true; u.path = null; return; }
        if (d < 25 && (!u.path || u.pathI >= u.path.length || (u.repathT = (u.repathT || 0) - 0.4) <= 0)) { u.path = findPath(u, best.x, best.y, 6000); u.pathI = 0; u.repathT = 4; }
        u.engaging = false; return;
      }
      u.engaging = false;
      if (u.post && dist(u.x, u.y, u.post[0], u.post[1]) > 3 && (!u.path || u.pathI >= u.path.length)) { u.path = findPath(u, u.post[0], u.post[1], 6000); u.pathI = 0; }
      return;
    }
    return te(u, best);
  };
  // trincheira: infantaria entrincheirada conta como em cobertura
  const ic = inCover;
  inCover = function (u) { return !!u.dug && !u.moving || ic(u); };
  // a expedição que chega pergunta como lutar (no jogo; nos testes vale o assalto automático)
  const sd = siegeDay;
  siegeDay = function (e) {
    const n = rNode(e.target);
    if (e.mode === 'tatica' && !e.battleDone && !e.reinforce && n.owner !== 'player') {
      if (G.battle) return; // espera a batalha atual
      if (!e.asked && !G.activeEvent) {
        e.asked = true;
        showEvent({ title: `A Força chegou a ${RN()[e.target].name}`, text: `Seus ${e.units.length} veículos e esquadras avistam a guarnição de ${ownerName(n.owner)} (força estimada ${Math.round(n.mil)}). Como travar a luta?`, options: [
          { label: 'Comandar a batalha (tática)', desc: 'A câmera vai ao campo de batalha; você comanda as unidades em tempo real.', fx: () => { const err = startRegionalBattle(e); if (err) log(err, 'bad'); } },
          { label: 'Assalto automático', desc: 'Resolvido por cálculo, dia a dia (rápido e sangrento).', fx: () => { e.mode = 'assalto'; } },
          { label: 'Cerco', desc: 'Bloqueio: a guarnição passa fome e se rende (lento, poucas perdas).', fx: () => { e.mode = 'cerco'; } },
        ] });
      }
      return;
    }
    return sd(e);
  };
  const se = sendExpedition;
  sendExpedition = function (unitIds, nodeId) {
    const n0 = G.region.exped.length, err = se(unitIds, nodeId);
    if (!err && G.region.exped.length > n0) { const e = G.region.exped[G.region.exped.length - 1]; if (!e.reinforce && !G.testFast) e.mode = 'tatica'; }
    return err;
  };
})();
registerSystem({ name: 'batalha', phase: 'frame', order: 26, fn: battleFrame });
