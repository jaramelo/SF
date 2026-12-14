'use strict';
// =====================================================================
// PESQUISA — árvore de tecnologias, bloqueios e engenharia reversa
// Dados: data/research.json. Estado: G.research.
// =====================================================================

const TECHS = () => DATA.research.techs;
const UNLOCK_KINDS = ['buildings', 'chassis', 'engines', 'weapons', 'modules', 'sensors', 'armorTypes', 'infantry', 'features'];
let LOCKMAP = null; // kind → id → techId
function lockMap() {
  if (LOCKMAP) return LOCKMAP;
  LOCKMAP = {}; for (const k of UNLOCK_KINDS) LOCKMAP[k] = {};
  for (const [tid, t] of Object.entries(TECHS())) for (const k in (t.unlocks || {})) for (const id of t.unlocks[k]) LOCKMAP[k][id] = tid;
  return LOCKMAP;
}
function initResearch(allDone) {
  G.research = { done: {}, current: null, progress: {}, captured: {}, points: 0 };
  if (allDone) for (const t in TECHS()) G.research.done[t] = true;
}
function isUnlocked(kind, id) {
  if (!G || !G.research) return true;
  const t = lockMap()[kind] && lockMap()[kind][id];
  return !t || !!G.research.done[t];
}
function lockTech(kind, id) { const t = lockMap()[kind] && lockMap()[kind][id]; return t && !G.research.done[t] ? TECHS()[t] : null; }
function techAvailable(tid) { const t = TECHS()[tid]; return !G.research.done[tid] && t.req.every(r => G.research.done[r]); }
function techCaptured(tid) { const u = TECHS()[tid].unlocks || {}; for (const k in u) for (const id of u[k]) if (G.research.captured[k + ':' + id]) return true; return false; }
function techCost(tid) { return Math.round(TECHS()[tid].cost * (techCaptured(tid) ? 0.6 : 1)); }

function researchRate() {
  let r = 0;
  for (const b of G.buildings) if (b.built && B[b.type].institute) r += b.eff * (2 + G.pop.engineers * 0.02 + (G.pop.scientists || 0) * 0.6);
  return r;
}
function researchDay() {
  if (!G.research) return;
  const R = G.research;
  R.points = researchRate();
  const cur = R.current;
  if (!cur || R.done[cur]) return;
  R.progress[cur] = (R.progress[cur] || 0) + R.points;
  if (R.progress[cur] >= techCost(cur)) {
    R.done[cur] = true; R.current = null;
    log(`PESQUISA CONCLUÍDA: ${TECHS()[cur].name}. ${TECHS()[cur].desc}`, 'good');
    if (typeof uiAlert === 'function') uiAlert('Pesquisa: ' + TECHS()[cur].name);
    if (typeof renderBuildList === 'function' && typeof document !== 'undefined') renderBuildList();
  }
}

// bônus de produção das tecnologias
function techProdMult(type) {
  if (!G.research) return 1;
  let m = 1;
  for (const t in G.research.done) { const e = TECHS()[t] && TECHS()[t].effects; if (!e) continue; if (e.prodAll && B[type] && B[type].workers && B[type].out) m += e.prodAll; if (e.prod && e.prod[type]) m += e.prod[type]; }
  return m;
}

// peças bloqueadas num projeto (só vale para o jogador)
function lockedParts(bp) {
  const out = [];
  const chk = (k, id, label) => { if (id && !isUnlocked(k, id)) out.push(`${label} requer pesquisa: ${lockTech(k, id).name}`); };
  chk('chassis', bp.chassis, 'Chassi'); chk('engines', bp.engine, 'Motor'); chk('armorTypes', bp.armorType, 'Blindagem'); chk('sensors', bp.sensor, 'Sensor');
  for (const s in bp.weapons) chk('weapons', bp.weapons[s], WEAPONS[bp.weapons[s]] ? WEAPONS[bp.weapons[s]].name : 'Arma');
  for (const m in bp.mods) if (bp.mods[m]) chk('modules', m, MODULES[m].name);
  return out;
}

// engenharia reversa: chamado quando um veículo inimigo é destruído
function captureParts(u) {
  if (!G.research || !u.bp) return;
  const bp = u.bp, parts = [['chassis', bp.chassis], ['engines', bp.engine], ['armorTypes', bp.armorType], ['sensors', bp.sensor]];
  for (const s in bp.weapons) parts.push(['weapons', bp.weapons[s]]);
  for (const m in bp.mods) if (bp.mods[m]) parts.push(['modules', m]);
  const fresh = [];
  for (const [k, id] of parts) { const key = k + ':' + id; if (!G.research.captured[key] && lockMap()[k][id] && !isUnlocked(k, id)) { G.research.captured[key] = true; fresh.push(lockTech(k, id).name); } }
  if (fresh.length) log(`Engenharia reversa: peças capturadas de ${u.name}. Pesquisa mais barata em: ${Array.from(new Set(fresh)).join(', ')}.`, 'good');
}

// ---------- Interface ----------
function researchHTML() {
  const R = (G.mp && G.mp.active && G.mp.side === 1 && G.p1) ? G.p1.research : G.research, D = DATA.research;
  const allT = Object.keys(TECHS()).length, allD = Object.keys(R.done || {}).length;
  let h = `<h2>Instituto de Pesquisa e Reengenharia</h2><div class="small">Pontos por dia: <b>${R.points.toFixed(1)}</b> (Institutos × engenheiros e cientistas) · Concluídas: <b>${allD}/${allT}</b> · Pesquisando: <b>${R.current ? TECHS()[R.current].name + ` (${Math.round(R.progress[R.current] || 0)}/${techCost(R.current)})` : '— nada —'}</b>${researchRate() <= 0 ? ' · <span class="bad">Construa um Instituto de Pesquisa</span>' : ''}</div>${R.current ? `<div class="rprog" style="height:6px;background:#2c3237;margin:6px 0 8px"><i style="display:block;height:6px;width:${Math.round((R.progress[R.current] || 0) / Math.max(1, techCost(R.current)) * 100)}%;background:linear-gradient(90deg,#c9a13b,#ffd27a)"></i></div>` : ''}<div class="research">`;
  for (const br in D.branches) {
    const techsBr = Object.entries(TECHS()).filter(([, t]) => t.branch === br);
    const doneBr = techsBr.filter(([id]) => R.done[id]).length;
    h += `<div class="rbranch"><h4>${({ metal: '⛏️', armas: '🎯', eletro: '⚡', quimica: '🧪', civil: '🏗️', economia: '💰' })[br] || ''} ${D.branches[br]} <span class="dim small">${doneBr}/${techsBr.length}</span></h4><div class="rprog"><i style="width:${Math.round(doneBr / Math.max(1, techsBr.length) * 100)}%"></i></div>`;
    for (const [tid, t] of techsBr) {
      const done = R.done[tid], av = techAvailable(tid), cur = R.current === tid;
      const unl = Object.entries(t.unlocks || {}).map(([k, ids]) => ids.map(id => (k === 'buildings' ? B[id] && B[id].name : k === 'chassis' ? CHASSIS[id] && CHASSIS[id].name.split('"')[1] || id : k === 'weapons' ? WEAPONS[id] && WEAPONS[id].name.split(' ').slice(0, 3).join(' ') : k === 'engines' ? ENGINES[id] && ENGINES[id].name : k === 'sensors' ? SENSORS[id] && SENSORS[id].name : k === 'modules' ? MODULES[id] && MODULES[id].name : k === 'infantry' ? INF[id] && INF[id].name : k === 'armorTypes' ? ARMOR_TYPES[id] && ARMOR_TYPES[id].name : id)).join(', ')).filter(Boolean).join(', ');
      h += `<div class="tech ${done ? 'done' : cur ? 'cur' : av ? 'av' : 'lock'}"><span class="tstate">${done ? 'concluída' : cur ? 'em curso' : av ? 'disponível' : 'bloqueada'}</span><b>${done ? '✔ ' : av ? '' : '🔒 '}${t.name}</b> <span class="dim">${done ? '' : techCost(tid) + ' pts' + (techCaptured(tid) ? ' (−40% engenharia reversa)' : '')}</span>
        <div class="small">${t.desc}</div>${unl ? `<div class="small dim">Libera: ${unl}</div>` : ''}${t.req.length ? `<div class="small dim">Requer: ${t.req.map(r => TECHS()[r].name).join(', ')}</div>` : ''}
        ${!done && R.progress[tid] ? bar(R.progress[tid], techCost(tid)) : ''}${av && !cur ? `<button data-tech="${tid}">Pesquisar</button>` : ''}</div>`;
    }
    h += '</div>';
  }
  return h + '</div>';
}
function bindResearch() {
  document.getElementById('modalBody').querySelectorAll('[data-tech]').forEach(x => x.onclick = () => { if (G.mp && G.mp.active && !G.mp.replaying) { if (typeof mpRecord === 'function') mpRecord({ k: 'research', tech: x.dataset.tech }); return; } (G.mp && G.mp.side === 1 && G.p1 ? G.p1.research : G.research).current = x.dataset.tech; renderModal(); });
}

registerSystem({ name: 'pesquisa', phase: 'day', order: 25, fn: researchDay });

function lk(kind, id) { return isUnlocked(kind, id) ? '' : '🔒 '; }
