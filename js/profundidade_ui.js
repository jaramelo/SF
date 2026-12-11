'use strict';
// =====================================================================
// PROFUNDIDADE (0.7) — interface: líderes das facções, pirâmide etária,
// tripulação novata/veterana e explicação das leis novas. Só interface.
// =====================================================================
function leaderLine(f) {
  if (typeof leader !== 'function' || !FACTIONS[f] || FACTIONS[f].raider && f !== 'bandos') return '';
  const L = leader(f);
  return `<div class="small">${L.title} <b>${esc(L.name)}</b> · ${L.traits.map(t => LEADER_TRAITS[t]).join(', ')}</div>`;
}
(function hookProfUI() {
  // líderes nas fichas das facções (Comércio e Mapa Regional)
  const th = window.tradeHTML;
  window.tradeHTML = function () {
    let h = th.apply(this, arguments);
    for (const f of Object.keys(FACTIONS)) h = h.replace(`<h4 style="color:${FACTIONS[f].color}">${FACTIONS[f].name}</h4>`, m => m + leaderLine(f));
    return h;
  };
  const rh = window.regionHTML;
  window.regionHTML = function () {
    let h = rh.apply(this, arguments);
    for (const f of FAC_IDS) h = h.replace(new RegExp(`(<b style="color:${FACTIONS[f].color}">${FACTIONS[f].short}</b> rel [^<]*)`), m => m + leaderLine(f));
    return h;
  };
  // pirâmide etária e lazer em Moradores
  const mh = window.moradoresHTML;
  window.moradoresHTML = function () {
    const base = mh.apply(this, arguments), D = G.demo; if (!D) return base;
    const pop = totalPop(), row = (n, v, col) => `<div class="kv"><span>${n}</span><b>${Math.round(v * pop).toLocaleString('pt-BR')} <span class="dim">(${Math.round(v * 100)}%)</span></b></div><div class="sbar"><i style="width:${v * 100}%;background:${col}"></i></div>`;
    const leis = (G.agents || []).filter(a => a.leis).length, tot = (G.agents || []).length || 1;
    return base + `<h4>Pirâmide etária</h4><div class="cols"><div>${row('Crianças (0–14)', D.c, '#7fb0e0')}${row('Adultos (15–59)', D.a, '#8fbf6a')}${row('Idosos (60+)', D.i, '#d9b23b')}</div>
      <div class="small">Nascimentos acumulados: <b>${G.hist.births || 0}</b>. Natalidade sobe com saúde, moral, moradia e jornada de 8 h. Só adultos trabalham; idosos sem pensão pesam na moral; crianças precisam de vagas na escola.<br>Moradores com um lugar de lazer ou culto perto de casa: <b>${Math.round(leis / tot * 100)}%</b> (sextas e sábados à noite, domingos à tarde).</div></div>`;
  };
})();
// tripulação nos cartões do painel de comando
(function hookCrewUI() {
  if (typeof unitCard !== 'function') return;
  const uc = window.unitCard;
  window.unitCard = function (u) { const h = uc.apply(this, arguments); return u.kind === 'veh' && u.novice ? h.replace('</b>', '</b><span class="ug" style="background:#8a9399" title="Tripulação novata: −25% de pontaria. Treine perto da Escola de Blindados ou ganhe 2 abates.">N</span>') : h; };
})();
