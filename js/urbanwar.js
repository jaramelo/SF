'use strict';
// =====================================================================
// GUERRA URBANA — Fase H
//   Prédios fortificados (cobertura melhor para quem luta ao lado), campos
//   minados, casamatas, abrigos antiaéreos com sirenes, blecaute noturno,
//   ondas de refugiados vindas das guerras regionais, danos visíveis.
// =====================================================================

function ensureWar() {
  if (!G.mines || G.mines.length !== MAP_W * MAP_H) G.mines = G.mines && G.mines.length === MAP_W * MAP_H ? Uint8Array.from(G.mines) : new Uint8Array(MAP_W * MAP_H);
  if (!(G.mines instanceof Uint8Array)) G.mines = Uint8Array.from(G.mines);
  if (!G.refugeePolicy) G.refugeePolicy = 'acolher';
}

// ---------- fortificação ----------
function fortify(b) {
  if (!b || !b.built || b.fortified) return 'Já fortificado ou inválido.';
  const d = B[b.type]; if (d.road || d.teeth) return 'Não dá para fortificar isto.';
  const c = {}; for (const k in ECO().fortify.cost) c[k] = ECO().fortify.cost[k] * Math.max(1, b.w * b.h / 2);
  if (!canAfford(c)) return 'Materiais insuficientes: ' + Object.keys(c).map(k => `${c[k]} ${RES[k].short}`).join(', ');
  pay(c); b.fortified = true; b.maxHp = Math.round(b.maxHp * ECO().fortify.hpMult); b.hp = Math.min(b.maxHp, b.hp * ECO().fortify.hpMult);
  log(`${d.name} fortificado: sacos de areia, seteiras e janelas emparedadas.`, 'good');
  return null;
}
function fortMul(u) {
  const x = Math.floor(u.x), y = Math.floor(u.y);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!inb(x + dx, y + dy)) continue; const id = G.bgrid[idx(x + dx, y + dy)]; if (id) { const b = BIDX.get(id); if (b && b.fortified) return ECO().fortify.cover; } }
  return 1;
}

// ---------- minas ----------
function placeMine(x, y) {
  ensureWar();
  if (!inb(x, y)) return false; const k = idx(x, y);
  if (G.mines[k] || G.bgrid[k] || G.terrain[k] === T.WATER) return false;
  const c = ECO().mine.cost; if (!canAfford(c)) return false;
  pay(c); G.mines[k] = 1; G.mineCount = (G.mineCount || 0) + 1; return true;
}
function minesFrame() {
  if (!G.mines) return;
  for (const u of G.units) {
    if (!u.alive || u.side !== 1 || u.kind === 'drone') continue;
    const k = idx(clamp(Math.floor(u.x), 0, MAP_W - 1), clamp(Math.floor(u.y), 0, MAP_H - 1));
    if (!G.mines[k]) continue;
    G.mines[k] = 0; G.mineCount = Math.max(0, (G.mineCount || 1) - 1); G.minesHit = (G.minesHit || 0) + 1;
    spawnExplosion(u.x, u.y, ECO().mine.ammo.blast, ECO().mine.ammo, 0);
    if (u.kind === 'veh' && u.st) { u.immob = true; u.speedMul = 0; }
    fxText(u.x, u.y - 0.8, 'MINA!', '#ffb070');
  }
}

// ---------- alerta, sirenes, abrigos, blecaute ----------
function enemyNear() {
  const p = G.buildings.find(b => b.type === 'prefeitura' && !b.owner); if (!p) return false;
  return G.units.some(u => u.alive && u.side === 1 && u.kind !== 'drone' && dist(u.x, u.y, bcx(p), bcy(p)) < 35) || G.shells.some(s => s.side === 1);
}
function alertFrame() {
  const a = enemyNear();
  if (a && !G.alert) { G.alert = true; G.alertSince = G.time; const n = G.buildings.filter(b => b.built && B[b.type].bunker).length; log(n ? '🔊 SIRENES! Moradores correm para os abrigos antiaéreos.' : '🔊 Ataque à cidade! Sem abrigos antiaéreos, as famílias se escondem nos porões.', 'bad'); }
  else if (!a && G.alert && G.time - G.alertSince > 0.05) { G.alert = false; log('Fim do alerta. Moradores saem dos abrigos.', 'event'); }
}
function bunkerAt(b) { return b && svcReach(b, 'civil', s => !!B[s.type].bunker) ? 1 : 0; }

// ---------- refugiados ----------
function refugeeDay() {
  ensureWar();
  const R = ECO().refugees;
  let wars = 0, collapsed = 0;
  if (G.region && G.region.diplo) for (const f in G.region.diplo) if (G.region.diplo[f].war) wars++;
  for (const f in (G.factions || {})) if (G.factions[f].collapsed) collapsed++;
  const p = R.base + R.perWar * wars + R.perCollapse * collapsed;
  if (rng() >= p) return;
  const n = Math.round(R.min + rng() * (R.max - R.min));
  const pol = G.refugeePolicy, b = G.politics && G.politics.blocs;
  if (pol === 'fechar') {
    log(`Fronteira fechada: ${n} refugiados da guerra voltam para a estepe. Muitos não sobreviverão.`, 'bad');
    if (b && b.igreja) b.igreja.approval = Math.max(0, b.igreja.approval - 5);
    G.soc.cohesion = clamp((G.soc.cohesion || 50) + 1, 0, 100);
    return;
  }
  const acc = pol === 'triagem' ? Math.round(n * 0.3) : n;
  const eng = Math.round(acc * (pol === 'triagem' ? 0.25 : 0.05));
  G.pop.commoners += acc - eng; G.pop.engineers += eng;
  if (G.agents) { const k = Math.max(1, Math.round(acc / agentW())); for (let i = 0; i < k; i++) { const a = makeAgent({ orig: 'ref', ageG: rng() < 0.3 ? 'c' : 'a' }); a.griev = 45; a.health = 40 + rng() * 30; G.agents.push(a); AGIDX.set(a.id, a); } }
  if (b && b.igreja) b.igreja.approval = Math.min(100, b.igreja.approval + (pol === 'acolher' ? 3 : -2));
  log(pol === 'triagem' ? `Triagem na fronteira: ${acc} de ${n} refugiados aceitos (${eng} especialistas). O resto é mandado embora.` : `Chegam ${acc} refugiados fugindo da guerra (${eng} especialistas). Precisam de casa, comida e trabalho.`, 'event');
  G.refugeesTotal = (G.refugeesTotal || 0) + acc;
}

function warFrame() { ensureWar(); minesFrame(); alertFrame(); }
function warDay() {
  refugeeDay();
  if (G.blackout) G.soc.morale = clamp(G.soc.morale - 0.2, 0, 100);
}

// ---------- interface ----------
function warHTML() {
  ensureWar();
  const fort = G.buildings.filter(b => b.fortified).length, bunk = G.buildings.filter(b => b.built && B[b.type].bunker).length;
  const cov = coverageShareBunker();
  return `<div class="cols"><div><h4>Guerra urbana</h4>
    <div class="kv"><span>Alerta</span><b class="${G.alert ? 'bad' : ''}">${G.alert ? 'ATAQUE EM CURSO — sirenes' : 'normal'}</b></div>
    <label class="chk"><input type="checkbox" id="chkBlackout" ${G.blackout ? 'checked' : ''}> Blecaute noturno: luzes apagadas (artilharia inimiga erra mais à noite), −15% na produção noturna, −moral</label>
    <div class="kv"><span>Prédios fortificados</span><b>${fort}</b> <span class="small dim">(Ferramentas → Fortificar)</span></div>
    <div class="kv"><span>Minas plantadas</span><b>${G.mineCount || 0}</b> · inimigos atingidos <b>${G.minesHit || 0}</b></div>
    <div class="kv"><span>Abrigos antiaéreos</span><b>${bunk}</b> · moradias cobertas <b class="${cov < 0.5 ? 'bad' : ''}">${Math.round(cov * 100)}%</b></div>
  </div><div><h4>Refugiados</h4>
    <select id="selRefugee">${[['acolher', 'Acolher todos'], ['triagem', 'Triagem: só especialistas e jovens aptos'], ['fechar', 'Fechar a fronteira']].map(([k, n]) => `<option value="${k}" ${G.refugeePolicy === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
    <div class="small dim">Ondas chegam mais quando há guerras na região. Acolher traz mão de obra e pressão por moradia; fechar irrita a Igreja.</div>
    <div class="kv"><span>Refugiados recebidos</span><b>${fmt(G.refugeesTotal || 0)}</b></div>
  </div></div>`;
}
function coverageShareBunker() { let t = 0, c = 0; for (const b of G.buildings) { if (!b.built || !B[b.type].housing || b.type === 'prefeitura') continue; t += b.residents || 0; if (bunkerAt(b)) c += b.residents || 0; } return t ? c / t : 0; }
function bindWar() {
  const m = document.getElementById('modalBody');
  const c = m.querySelector('#chkBlackout'); if (c) c.onchange = e => { G.blackout = e.target.checked; log(G.blackout ? 'Blecaute decretado: janelas pintadas, postes desligados.' : 'Blecaute suspenso.', 'event'); };
  const s = m.querySelector('#selRefugee'); if (s) s.onchange = e => { G.refugeePolicy = e.target.value; };
}
function drawWar() {
  const z = cam.z;
  for (const b of G.buildings) {
    if (!b.built) continue;
    const [x, y] = w2s(b.px !== undefined ? b.px : b.x, b.py !== undefined ? b.py : b.y), w = b.w * z, h = b.h * z;
    if (x > cv.width + 20 || y > cv.height + 20 || x + w < -20 || y + h < -20) continue;
    if (b.hp < b.maxHp * 0.6) { // danos persistentes: buracos e fuligem
      const n = Math.ceil((1 - b.hp / b.maxHp) * 6);
      for (let i = 0; i < n; i++) { const hx = ((b.id * 31 + i * 17) % 100) / 100, hy = ((b.id * 47 + i * 29) % 100) / 100; ctx.fillStyle = i % 2 ? 'rgba(20,18,16,0.75)' : 'rgba(40,30,25,0.6)'; ctx.beginPath(); ctx.arc(x + hx * w, y + hy * h - B[b.type].height * z * 0.15, z * (0.12 + (i % 3) * 0.06), 0, 7); ctx.fill(); }
    }
    if (b.fortified) { ctx.strokeStyle = '#a08860'; ctx.lineWidth = Math.max(2, z * 0.12); ctx.setLineDash([z * 0.25, z * 0.12]); ctx.strokeRect(x - z * 0.15, y - z * 0.15, w + z * 0.3, h + z * 0.3); ctx.setLineDash([]); ctx.lineWidth = 1; }
  }
  if (G.mines && z >= 10) { // só o jogador vê as próprias minas
    const x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W, x0 + Math.ceil(cv.width / z) + 1), y1 = Math.min(MAP_H, y0 + Math.ceil(cv.height / z) + 1);
    ctx.fillStyle = 'rgba(200,60,40,0.7)';
    for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) if (G.mines[idx(tx, ty)]) { const [sx, sy] = w2s(tx + 0.5, ty + 0.5); ctx.fillRect(sx - 2, sy - 2, 4, 4); ctx.fillRect(sx - z * 0.25 - 1, sy + z * 0.2, 3, 3); ctx.fillRect(sx + z * 0.2, sy - z * 0.25, 3, 3); }
  }
}

registerSystem({ name: 'guerra_urbana', phase: 'frame', order: 50, fn: warFrame });
registerSystem({ name: 'refugiados', phase: 'day', order: 40, fn: warDay });
