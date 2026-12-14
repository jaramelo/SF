'use strict';
// =====================================================================
// GUERRA 2 (0.21): contrabateria automática, trincheiras de campo.
// (Espólio, recuo ordenado e interdição aérea ficam nos arquivos donos.)
// Determinístico (rng()); sem duplicar o combate existente.
// =====================================================================
(function hookFort() { // trincheira soma à proteção de fortificação/cobertura
  const f0 = fortMul;
  fortMul = function (u) {
    let m = f0.apply(this, arguments);
    if (u && u.kind === 'inf' && u.entrench) m *= Math.max(0.55, 1 - u.entrench * 0.12);
    return m;
  };
})();

function entrenchFrame(dt) {
  for (const u of G.units) {
    if (!u.alive || u.kind !== 'inf') continue;
    const stationary = !u.moving && (!u.path || u.pathI >= u.path.length);
    if (u.stance === 'defensiva' && stationary) u.entrench = Math.min(3, (u.entrench || 0) + dt * 0.15);
    else if (!stationary) u.entrench = Math.max(0, (u.entrench || 0) - dt * 0.3);
  }
}

let cbT = 0;
function counterbattery(dt) {
  cbT -= dt; if (cbT > 0) return; cbT = 1;
  for (const u of G.units) {
    if (!u.alive || u.side !== 0 || u.kind !== 'veh' || u.target) continue;
    const art = u.weapons.find(w => w.ammo > 0 && !w.dis && WEAPONS[w.id].indirect);
    if (!art) continue;
    const rng_ = weaponRange(WEAPONS[art.id]);
    for (const e of G.units) {
      if (!e.alive || e.side === u.side || !(e.revealT > 0)) continue;
      const d = dist(u.x, u.y, e.x, e.y);
      if (d > rng_ || d < mToTiles(800)) continue;
      const ammo = (WEAPONS[art.id].ammo && WEAPONS[art.id].ammo[art.sel]) || { kind: 'he', pen: 90, inf: 6, blast: 3.2, bld: 650 };
      G.shells.push({ x0: u.x, y0: u.y, tx: e.x + rnd(-1.5, 1.5), ty: e.y + rnd(-1.5, 1.5), t: 0, flight: 1.5 + d * 0.03, ammo, side: 0, sid: u.id });
      art.ammo--;
      fxText(u.x, u.y - 0.6, 'CONTRABATERIA', '#ffd27a');
      break;
    }
  }
}
registerSystem({ name: 'guerra_entrincheira', phase: 'frame', order: 21, fn: entrenchFrame });
registerSystem({ name: 'guerra_contrabateria', phase: 'frame', order: 22, fn: counterbattery });
