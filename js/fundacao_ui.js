'use strict';
// =====================================================================
// FUNDAÇÃO (0.16) — interface: por-que-parou, rotas de carga, busca
// global, minimapa por camada, painel fixado, medidor FPS, loading.
// =====================================================================

// ---------- painel do prédio: motivos, rotas, requisição ----------
(function hookFundPanel() {
  const bp = window.buildingPanel;
  if (!bp) return;
  window.buildingPanel = function (b) {
    let h = bp.apply(this, arguments);
    try {
      const reasons = (typeof buildingBlockReason === 'function') ? buildingBlockReason(b) : [];
      if (reasons.length) h += `<div class="small ${reasons[0] === 'operando' ? 'dim' : 'warn'}">🔍 ${reasons.map(esc).join(' · ')}</div>`;
      h += `<div class="row"><button data-cargofrom="${b.id}">Rota fixa: definir origem</button>`;
      if (UI.cargoFrom && UI.cargoFrom !== b.id) h += `<button data-cargoto="${b.id}">Destino da rota</button>`;
      if (b.type === 'garagem') h += `<button data-reqbus="1">Requisitar ônibus p/ tropa</button>`;
      h += `</div>`;
      const mine = (G.cargoRoutes || []).filter(r => r.from === b.id);
      if (mine.length) h += `<div class="small dim">Rotas fixas:</div>` + mine.map(r => { const i = G.cargoRoutes.indexOf(r), db = bById(r.to); return `<div class="small">→ ${db ? esc(B[db.type].name) : '(demolido)'} · ${r.amount}/dia de ${RES[r.res].short} <button data-cargodel="${i}">remover</button></div>`; }).join('');
    } catch (e) { /* painel nunca quebra */ }
    return h;
  };
  document.addEventListener('click', e => {
    const t = e.target.closest ? e.target.closest('[data-cargofrom],[data-cargoto],[data-cargodel],[data-reqbus]') : null;
    if (!t) return;
    if (t.dataset.cargofrom) { UI.cargoFrom = +t.dataset.cargofrom; log('Rota fixa: agora abra o prédio de destino e clique em "Destino da rota".', 'event'); }
    else if (t.dataset.cargoto) {
      const src = bById(UI.cargoFrom), dst = bById(+t.dataset.cargoto);
      if (src && dst && src !== dst) {
        if (typeof ensureFund === 'function') ensureFund();
        const res = Object.keys(src.store || {}).find(k => (src.store[k] || 0) > 0) || 'concrete';
        G.cargoRoutes.push({ from: src.id, to: dst.id, res, amount: 10 });
        log(`Rota fixa criada: ${B[src.type].name} → ${B[dst.type].name} (${res}, 10/dia).`, 'good');
      }
      UI.cargoFrom = null; updateSide();
    } else if (t.dataset.cargodel !== undefined) { G.cargoRoutes.splice(+t.dataset.cargodel, 1); updateSide(); }
    else if (t.dataset.reqbus) {
      const line = (G.lines || []).find(l => !l.rail && (G.buses || []).some(bb => bb.line === l.id));
      const err = line ? requisitionBuses(line.id) : 'Nenhuma linha de ônibus ativa.';
      log(err || 'Ônibus requisitados.', err ? 'bad' : 'good');
      updateSide();
    }
  });
})();

// ---------- distritos: necessidades + calor por distrito ----------
(function hookFundDistricts() {
  const dh = window.districtListHTML;
  if (!dh) return;
  window.districtListHTML = function () {
    let h = dh.apply(this, arguments);
    try {
      const extra = (G.districts || []).map(d => {
        const nd = (G.districtNeeds || {})[d.id];
        if (!nd) return '';
        return `<div class="small dim">🎯 comida ${Math.round(nd.food * 100)}% · crime ${nd.crime} · lixo ${nd.trash} · escolas ${nd.school} · templos ${nd.temple} <button data-heatoff="${d.id}">${nd.heatOff ? 'religar calor' : 'desligar calor'}</button></div>`;
      }).join('');
      if (extra) h += `<h4>Necessidades por bairro</h4>${extra}`;
    } catch (e) { /* lista nunca quebra */ }
    return h;
  };
  const bd = window.bindDistrictList;
  if (bd) window.bindDistrictList = function (list) {
    const r = bd.apply(this, arguments);
    list.querySelectorAll('[data-heatoff]').forEach(x => x.onclick = () => {
      const id = +x.dataset.heatoff;
      G.heatOffDistricts = G.heatOffDistricts || {};
      G.heatOffDistricts[id] = !G.heatOffDistricts[id];
      for (const b of G.buildings) if (districtOf(b) === id) b.heatOff = G.heatOffDistricts[id];
      log(G.heatOffDistricts[id] ? 'Calor desligado no distrito (economia de combustível).' : 'Calor religado no distrito.', 'event');
      renderBuildList();
    });
    return r;
  };
})();

// ---------- minimapa por camada ----------
let fundMiniCache = null, fundMiniKey = '', fundMiniAt = 0;
(function hookFundMini() {
  const rm = window.renderMini;
  if (!rm) return;
  window.renderMini = function (dt) {
    const r = rm.apply(this, arguments);
    try {
      const ov = G.overlay;
      if (!['valor', 'poll', 'traffic'].includes(ov)) return r;
      const now = performance.now();
      if (now - fundMiniAt < 350) return r;
      fundMiniAt = now;
      const key = ov + ':' + Math.floor(G.time) + ':' + (G.roadVer || 0);
      if (key !== fundMiniKey) {
        fundMiniKey = key;
        if (!fundMiniCache) { fundMiniCache = document.createElement('canvas'); fundMiniCache.width = 125; fundMiniCache.height = 125; }
        const fc = fundMiniCache.getContext('2d');
        fc.clearRect(0, 0, 125, 125);
        for (let y = 0; y < 125; y++) for (let x = 0; x < 125; x++) {
          let col = null;
          if (ov === 'valor' && G.landVal) { const v = G.landVal[y * PW + x] / 100; col = `rgba(${Math.round(215 - 160 * v)},${Math.round(80 + 120 * v)},60,0.55)`; }
          else if (ov === 'poll' && G.poll) { const p = G.poll[y * PW + x]; if (p >= 6) col = `rgba(200,140,80,${Math.min(0.7, p / 160)})`; }
          else if (ov === 'traffic' && typeof congestion === 'function') { const k = idx(x * 4, y * 4); if (G.road[k]) { const c = congestion(k); col = c <= 0.01 ? 'rgba(90,110,120,0.35)' : c < 0.6 ? 'rgba(143,191,106,0.6)' : c < 1 ? 'rgba(217,178,59,0.75)' : 'rgba(217,83,59,0.85)'; } }
          if (col) { fc.fillStyle = col; fc.fillRect(x, y, 1, 1); }
        }
      }
      const c = miniCtx, w = miniCv.width, h = miniCv.height;
      c.save(); c.globalAlpha = 0.8; c.drawImage(fundMiniCache, 0, 0, w, h); c.restore();
    } catch (e) { /* minimapa nunca quebra */ }
    return r;
  };
})();

// ---------- busca global (Ctrl+K) ----------
(function hookFundSearch() {
  window.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); fundSearchToggle(); }
    if (e.key === 'Escape' && UI.searchOpen) fundSearchToggle(false);
  });
  function fundSearchToggle(force) {
    const box = $('searchBox'); if (!box) return;
    UI.searchOpen = force !== undefined ? force : !UI.searchOpen;
    box.style.display = UI.searchOpen ? 'block' : 'none';
    if (UI.searchOpen) { const inp = $('searchInput'); if (inp) { inp.value = ''; inp.focus(); fundSearchRender(''); } }
  }
  function flyTo(x, y) {
    if (typeof fbFlyTo === 'function') fbFlyTo(x, y, 24);
    else if (typeof cam !== 'undefined' && typeof cv !== 'undefined') { cam.x = clamp(x - cv.width / cam.z / 2, -10, MAP_W); cam.y = clamp(y - cv.height / cam.z / 2, -10, MAP_H); }
  }
  function fundSearchRender(q) {
    const res = $('searchRes'); if (!res) return;
    q = (q || '').toLowerCase();
    const out = [];
    const hit = s => !q || s.toLowerCase().includes(q);
    for (const t in B) if (hit(B[t].name)) {
      const ex = G.buildings.find(b => b.type === t);
      out.push({ label: '🏗 ' + B[t].name + (ex ? ' (no mapa)' : ''), run: () => { if (ex) flyTo(bcx(ex), bcy(ex)); else { UI.cat = B[t].cat; UI.placing = t; renderBuildList(); log(B[t].name + ': clique no mapa para colocar.', 'event'); } } });
      if (out.length >= 8) break;
    }
    if (out.length < 8) for (const f in FACTIONS) if (hit(FACTIONS[f].name) || hit(FACTIONS[f].short)) {
      out.push({ label: '◆ ' + FACTIONS[f].name, run: () => { openModal('region'); const nd = Object.keys(RN()).find(id => rNode(id).owner === f); if (nd) G.region.sel = nd; } });
      if (out.length >= 8) break;
    }
    if (out.length < 8) for (const d of G.districts || []) if (hit(d.name)) {
      out.push({ label: '◎ ' + d.name, run: () => { let sx = 0, sy = 0, n = 0; for (let k = 181; k < MAP_W * MAP_H; k += 181) if (G.dgrid[k] === d.id) { sx += k % MAP_W; sy += (k / MAP_W) | 0; n++; } if (n) flyTo(sx / n, sy / n); } });
      if (out.length >= 8) break;
    }
    if (out.length < 8 && DATA.research && DATA.research.techs) for (const t in DATA.research.techs) if (hit(DATA.research.techs[t].name)) {
      out.push({ label: '🔬 ' + DATA.research.techs[t].name, run: () => openModal('pesquisa') });
      if (out.length >= 8) break;
    }
    res.innerHTML = out.length ? out.map((o, i) => `<button data-sr="${i}" style="display:block;width:100%;text-align:left">${esc(o.label)}</button>`).join('') : '<div class="small dim">Nada encontrado.</div>';
    res.querySelectorAll('[data-sr]').forEach((el, i) => el.onclick = () => { fundSearchToggle(false); out[i].run(); });
  }
  window.addEventListener('load', () => {
    const box = document.createElement('div');
    box.id = 'searchBox';
    box.style.cssText = 'position:fixed;top:70px;left:50%;transform:translateX(-50%);z-index:18;background:rgba(20,23,27,0.97);border:1px solid var(--concrete);padding:10px;width:420px;max-width:92vw;display:none;box-shadow:0 10px 40px #000';
    box.innerHTML = '<input id="searchInput" placeholder="Buscar prédio, facção, distrito, pesquisa… (Ctrl+K)" style="width:100%;padding:6px"><div id="searchRes" style="margin-top:6px"></div>';
    document.body.appendChild(box);
    box.querySelector('#searchInput').oninput = e => fundSearchRender(e.target.value);
  });
})();

// ---------- painel fixado (lado a lado) ----------
let pinKind = null, pinAt = -10000; // vence na hora: primeiro quadro já renderiza o painel fixado
(function hookFundPin() {
  const PIN_OK = k => !['event', 'region', 'shop', 'editor', 'editor2', 'novo'].includes(k);
  window.addEventListener('load', () => {
    const pin = document.createElement('div');
    pin.id = 'pinPanel';
    pin.style.cssText = 'position:fixed;top:64px;right:8px;width:430px;max-width:44vw;max-height:calc(100vh - 150px);overflow:auto;z-index:13;background:rgba(20,23,27,0.96);border:1px solid var(--safety,#c9a13b);padding:8px 10px;display:none';
    pin.innerHTML = '<div class="row"><b>📌 Painel fixado</b><button id="pinClose">soltar</button></div><div id="pinBody"></div>';
    document.body.appendChild(pin);
    pin.querySelector('#pinClose').onclick = () => { pinKind = null; pin.style.display = 'none'; };
    const mb = $('modalBox');
    if (mb) {
      const btn = document.createElement('button');
      btn.id = 'btnPinModal'; btn.textContent = '📌 Fixar'; btn.title = 'Fixar este painel ao lado (o modal continua utilizável)';
      btn.style.cssText = 'position:absolute;top:4px;right:34px;z-index:2';
      btn.onclick = () => { if (UI.modal && PIN_OK(UI.modal)) { pinKind = UI.modal; pin.style.display = 'block'; log('Painel fixado ao lado.', 'event'); } };
      mb.appendChild(btn);
    }
  });
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const out = r0.apply(this, arguments);
    try {
      const now = performance.now();
      if (pinKind && now - pinAt > 600 && !(document.activeElement && document.activeElement.tagName === 'INPUT')) {
        pinAt = now;
        const mainBody = $('modalBody'), pinBody = $('pinBody');
        if (mainBody && pinBody) {
          mainBody.id = 'modalBodyMain'; pinBody.id = 'modalBody';
          const prev = UI.modal; UI.modal = pinKind;
          if (typeof renderModal === 'function') renderModal(true);
          UI.modal = prev;
          pinBody.id = 'pinBody'; mainBody.id = 'modalBody';
        }
      }
    } catch (e) { /* painel fixado nunca quebra o jogo */ }
    return out;
  };
})();

// ---------- medidor FPS + previsão + loading ----------
let fpsLast = 0, fpsEma = 16, renEma = 2, fpsAt = 0;
(function hookFundPerf() {
  const r0 = window.render;
  if (!r0) return;
  window.render = function () {
    const t0 = performance.now();
    const out = r0.apply(this, arguments);
    const now = performance.now();
    if (fpsLast) fpsEma = fpsEma * 0.9 + (now - fpsLast) * 0.1;
    fpsLast = now;
    renEma = renEma * 0.9 + (now - t0) * 0.1;
    try {
      const chk = $('chkFps');
      if (chk && chk.checked && now - fpsAt > 400) {
        fpsAt = now;
        const el = $('fpsMeter');
        if (el) el.textContent = `${Math.round(1000 / Math.max(1, fpsEma))} FPS · quadro ${fpsEma.toFixed(1)} ms · desenho ${renEma.toFixed(1)} ms`;
      }
    } catch (e) { /* medidor nunca quebra */ }
    return out;
  };
  window.addEventListener('load', () => {
    const m = document.createElement('div');
    m.id = 'fpsMeter';
    m.style.cssText = 'position:fixed;left:8px;bottom:44px;z-index:12;background:rgba(16,18,20,0.85);border:1px solid #4a5056;color:#cfd6dc;padding:3px 8px;font-size:11px;display:none';
    document.body.appendChild(m);
    const chk = $('chkFps');
    if (chk) chk.onchange = () => { m.style.display = chk.checked ? 'block' : 'none'; };
    const fc = document.createElement('div');
    fc.id = 'forecastDiv';
    fc.style.cssText = 'position:fixed;top:44px;right:10px;z-index:11;color:#cfd6dc;font-size:12px;text-shadow:1px 1px 2px #000';
    document.body.appendChild(fc);
    setInterval(() => { if (typeof G !== 'undefined' && G && !G.gameOver) fc.textContent = G.forecastTxt || ''; }, 1000);
    const lp = document.createElement('div');
    lp.id = 'loadProg';
    lp.style.cssText = 'position:fixed;inset:0;z-index:30;display:none;align-items:center;justify-content:center;background:rgba(6,8,10,0.72);color:#e8e2d0;font-size:18px;letter-spacing:2px';
    lp.textContent = 'CARREGANDO A CIDADE…';
    document.body.appendChild(lp);
  });
  if (typeof loadFromString === 'function') {
    const lf = loadFromString;
    loadFromString = function (s) {
      if (typeof G !== 'undefined' && G && G.mp && G.mp.active) return lf.apply(this, arguments);
      const el = $('loadProg');
      if (!el) return lf.apply(this, arguments);
      el.style.display = 'flex';
      return new Promise(res => setTimeout(() => { try { res(lf.apply(this, arguments)); } finally { el.style.display = 'none'; } }, 30));
    };
  }
})();
