'use strict';
// =====================================================================
// CIDADE (0.75) — interface dos itens de cidade: quebras e reforço no painel
// do prédio, alertas de neve e de máquina parada, semáforos no mapa de
// trânsito, neve nas ruas, modelos de microrrayon e planta editável
// (Alt+clique remove uma peça da planta). Só interface.
// =====================================================================
(function hookCidade2UI() {
  // alerta por prédio
  if (typeof ALERTS !== 'undefined') ALERTS.push({ id: 'broken', icon: '🔧', title: 'Máquina quebrada', sev: 2, tip: 'Máquinas sem manutenção quebram. O conserto leva 2 dias e usa aço (e eletrônicos, se houver). Mantenha aço no estoque para a manutenção diária não deixar a condição cair abaixo de 40%.', test: b => b.built && !!b.broken });
  // alertas globais: neve e cruzamentos
  if (typeof globalAlerts === 'function') {
    const ga = globalAlerts;
    globalAlerts = function () {
      const out = ga.apply(this, arguments);
      const sn = snowAvgUrban();
      if (sn > 0.45) { const plows = G.buildings.filter(b => b.built && B[b.type].plow).length; out.push({ id: 'g_snow', icon: '❄', title: `Neve nas ruas (${Math.round(sn * 100)}%)`, sev: sn > 0.9 ? 2 : 1, tip: plows ? 'As garagens de limpa-neve não dão conta. Construa mais (Infraestrutura) ou garanta operários e diesel para elas.' : 'A neve acumula nas ruas e deixa entregas, ônibus e operários lentos. Construa uma Garagem de Limpa-Neve (Infraestrutura): cada uma limpa ~700 m em volta.', cat: 'infra' }); }
      const T = G.trafficStat; if (T && T.signals > 6 && T.xDelay > 0.12) out.push({ id: 'g_xing', icon: '🚦', title: `Cruzamentos atrasam o trânsito`, sev: 0, tip: `Há ${T.signals} cruzamentos com semáforo. Cada um faz os carros esperarem. Rotatórias (Ferramentas de vias) aliviam; viadutos e túneis evitam o cruzamento.`, overlay: 'traffic' });
      return out;
    };
  }
  // painel do prédio: quebra, reforço estrutural e reforço em área (Defesa Civil)
  const bp = buildingPanel;
  buildingPanel = function (b) {
    let h = bp.apply(this, arguments); if (!b.built || B[b.type].road) return h;
    let x = '';
    if (b.broken) x += `<div class="small" style="padding:5px 8px;margin:6px 0;border-left:3px solid #d4553f;background:rgba(90,25,18,0.5)">🔧 <b>Quebrado</b> — conserto ${b.broken.days || 0}/2 dias. Precisa de ${repairSteel(b).toFixed(1)} t de aço${(G.res.electronics || 0) >= repairSteel(b) * 0.25 ? ' e ' + (repairSteel(b) * 0.25).toFixed(1) + ' t de eletrônicos' : ' (ou o dobro sem eletrônicos)'}.</div>`;
    else if (B[b.type].workers && (B[b.type].out || B[b.type].gen || B[b.type].modes) && b.condition < 40) x += `<div class="small bad">Condição ${Math.round(b.condition)}%: risco de quebra a cada dia.</div>`;
    if (b.reinforced) x += `<div class="small" style="color:#9fd3ff">🛡 Estrutura reforçada contra terremotos.</div>`;
    else { const c = reinforceCost(b); x += `<button data-reinf="1" title="Reduz muito os danos de terremoto e impede o desabamento">🛡 Reforço estrutural (${c.concrete} concreto, ${c.steel} aço, ${c.money} ₴)</button>`; }
    if (B[b.type].civilDefense) x += `<button data-reinfarea="1" title="Reforça moradias e prédios no raio de ~1,5 km, das mais cheias para as vazias, até acabar o material">🛡 Reforçar prédios no raio</button>`;
    if (B[b.type].plow) { const S = G.snowSt; const v = S ? S[snowCell(bcx(b), bcy(b))] : 0; x += `<div class="kv"><span>Neve na área</span><b>${Math.round((v || 0) * 100)}%</b></div>`; }
    return h + x;
  };
  const bs = bindSide;
  bindSide = function () {
    const r = bs.apply(this, arguments), el = $('side');
    el.querySelectorAll('[data-reinf]').forEach(x => x.onclick = () => { const res = reinforceBuilding(G.selB); log(res.ok ? `${B[G.selB.type].name}: reforço estrutural concluído.` : 'Reforço: ' + res.why + '.', res.ok ? 'good' : 'bad'); updateSide(); });
    el.querySelectorAll('[data-reinfarea]').forEach(x => x.onclick = () => { const b = G.selB, res = reinforceArea(bcx(b), bcy(b), 95); log(res.n ? `Defesa Civil reforçou ${res.n} prédios${res.left ? ` (faltou material para ${res.left})` : ''}.` : 'Nenhum prédio reforçado: falta material ou todos já estão reforçados.', res.n ? 'good' : 'bad'); updateSide(); });
    return r;
  };
  // Alt+clique numa planta remove aquela peça (prévia editável)
  const cd = window.cityDown;
  window.cityDown = function (e, wx, wy) {
    if (e.button === 0 && e.altKey && G.plans && (G.plans.b.length || G.plans.s.length)) {
      const r = removePlanAt(wx, wy);
      if (r) { log(`Removido da planta: ${r.kind === 'b' ? B[r.p.type].name : 'trecho de via'}.`); if (typeof renderBuildList === 'function') renderBuildList(); return true; }
    }
    return cd.apply(this, arguments);
  };
  // desenho: semáforos/rotatórias no mapa de trânsito e neve nas ruas
  const r0 = window.render;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      if (!G) return out;
      const g = (typeof hudCtx !== 'undefined' && hudCtx && GLR) ? hudCtx : ctx, z = cam.z;
      if (G.overlay === 'traffic' && z > 3) {
        const X = xingMap(), x0 = Math.max(0, Math.floor(cam.x)), y0 = Math.max(0, Math.floor(cam.y)), x1 = Math.min(MAP_W, x0 + Math.ceil(cv.width / z) + 1), y1 = Math.min(MAP_H, y0 + Math.ceil(cv.height / z) + 1);
        for (const n of G.streets.nodes) {
          if (n.x < x0 || n.y < y0 || n.x > x1 || n.y > y1) continue; const v = X[idx(Math.floor(n.x), Math.floor(n.y))]; if (!v) continue;
          const [sx, sy] = w2s(n.x, n.y); g.fillStyle = v === 1 ? '#ffb347' : '#8fd0ff'; g.strokeStyle = '#0a0c10'; g.lineWidth = 1.5;
          g.beginPath(); g.arc(sx, sy, Math.max(3, z * 0.25), 0, 7); g.fill(); g.stroke();
        }
      }
      // neve: manto branco nas células da cidade (some onde o limpa-neve passou)
      const S = G.snowSt;
      if (S && seasonIdx() === 3 && G.overlay !== 'traffic') {
        const cx0 = Math.max(0, Math.floor(cam.x / SNC)), cy0 = Math.max(0, Math.floor(cam.y / SNC)), cx1 = Math.min(SNW - 1, Math.ceil((cam.x + cv.width / z) / SNC)), cy1 = Math.min(SNH - 1, Math.ceil((cam.y + cv.height / z) / SNC));
        g.save(); g.globalCompositeOperation = 'screen';
        for (let j = cy0; j <= cy1; j++) for (let i = cx0; i <= cx1; i++) { const v = S[j * SNW + i]; if (v < 0.1) continue; const [sx, sy] = w2s(i * SNC, j * SNC); g.fillStyle = `rgba(150,160,170,${Math.min(0.22, v * 0.16)})`; g.fillRect(sx, sy, SNC * z + 1, SNC * z + 1); }
        g.restore();
      }
    } catch (e) { /* desenho nunca derruba o jogo */ }
    return out;
  };
})();
// escolha do modelo de microrrayon enquanto a ferramenta está ativa
window.addEventListener('load', () => {
  const box = document.createElement('div'); box.id = 'microPanel';
  box.innerHTML = '<b>Modelo do microrrayon</b>' + Object.keys(MICRO_MODELS).map(k => `<button data-mm="${k}" title="${esc(MICRO_MODELS[k].desc)}">${esc(MICRO_MODELS[k].name)}</button>`).join('') + '<div class="small dim" id="mmDesc"></div><div class="small dim">Depois de arrastar: Alt+clique numa peça da planta para tirá-la.</div>';
  document.body.appendChild(box);
  const sync = () => {
    const on = typeof UI !== 'undefined' && G && UI.placing === 'microrrayon';
    box.style.display = on ? 'block' : 'none'; if (!on) return;
    const m = G.microModel || 'padrao'; box.querySelectorAll('[data-mm]').forEach(b => b.classList.toggle('on', b.dataset.mm === m));
    box.querySelector('#mmDesc').textContent = MICRO_MODELS[m].desc;
  };
  box.addEventListener('click', e => { const b = e.target.closest('[data-mm]'); if (b) { G.microModel = b.dataset.mm; sync(); } });
  setInterval(sync, 250);
});
