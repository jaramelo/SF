'use strict';
// =====================================================================
// ECONOMIA URBANA — Fase H
//   Impostos por classe (amostra de moradores) e por setor (só empresas
//   privadas das zonas), orçamento por departamento e por distrito,
//   empresas com caixa, lucro, falência e expansão.
// =====================================================================

const ECO = () => DATA.economy;
// compradores de lotes falidos (leilão): dá dono de verdade à empresa
const FIRM_BUYERS = ['Oligarca de Nova Hanse', 'Cartel da Rota Sul', 'Banco de Krivoy', 'Companhia do Rio Negro', 'Consórcio Técnico', 'Cooperativa Operária'];
function ensureBudget() {
  if (!G.budget) G.budget = { classTax: Object.assign({}, ECO().classTax), sectorTax: Object.assign({}, ECO().sectorTax), dept: {}, district: {} };
  for (const k in ECO().depts) if (G.budget.dept[k] === undefined) G.budget.dept[k] = 100;
  return G.budget;
}

// ---------- departamentos ----------
const DEPT_CACHE = {};
function deptOf(type) {
  if (DEPT_CACHE[type] !== undefined) return DEPT_CACHE[type];
  const d = B[type]; let out = null;
  if (d && !d.zoned) for (const [k, D] of Object.entries(ECO().depts)) { if (D.flags.some(f => d[f]) && !(D.not || []).some(f => d[f])) { out = k; break; } }
  return (DEPT_CACHE[type] = out);
}
function districtMult(b) {
  const id = typeof districtOf === 'function' ? districtOf(b) : 0;
  if (!id || !G.budget) return 1; // fora de distrito: verba integral do departamento
  const v = G.budget.district[id];
  return v === undefined || v === null ? 1 : v / 100;
}
function deptMult(b) { const B0 = ensureBudget(), dp = deptOf(b.type); if (!dp) return 1; return (B0.dept[dp] / 100) * districtMult(b); }
function deptCostDay() {
  const B0 = ensureBudget(), D = ECO().depts, by = {};
  // o custo fixo de um serviço não pode estrangular uma cidade pequena: escala com o tamanho
  const escala = clamp(0.55 + totalPop() / 2500, 0.55, 1.15);
  for (const b of G.buildings) {
    if (!b.built) continue; const dp = deptOf(b.type); if (!dp) continue;
    const c = D[dp].cost * Math.max(1, b.w * b.h / 4) * (B0.dept[dp] / 100) * districtMult(b) * escala;
    by[dp] = (by[dp] || 0) + c;
  }
  // só a malha urbana é conservada pelo Estado: rodovias herdadas cruzando 8 km de campo não entram na conta
  let tiles = 0; const U = typeof urbanBox === 'function' ? urbanBox() : { x0: 0, y0: 0, x1: MAP_W, y1: MAP_H }, M = 30;
  for (let y = Math.max(0, U.y0 - M); y < Math.min(MAP_H, U.y1 + M); y++) for (let x = Math.max(0, U.x0 - M); x < Math.min(MAP_W, U.x1 + M); x++) if (G.road[idx(x, y)] > 1) tiles++;
  by.infra = tiles * D.infra.costPerTile * B0.dept.infra / 100 * 10;
  if (G.laws.fiscal === 'progressivo') by.social = (by.social || 0) + totalPop() * 0.015;
  G.deptSpend = by;
  return Object.values(by).reduce((a, b) => a + b, 0);
}
// pós-processamento horário: eficiência dos serviços segue o orçamento; impostos altos desanimam empresas
function budgetHour() {
  const B0 = ensureBudget(), night = isNight();
  for (const b of G.buildings) {
    if (!b.built || !b.eff) continue; const d = B[b.type];
    const dp = deptOf(b.type);
    if (dp && dp !== 'infra') b.eff *= clamp(deptMult(b), 0, 1.25);
    if (d.zoned && d.zkind && d.zkind !== 'res') { const r = B0.sectorTax[sectorOf(d)] || 0; b.eff *= clamp(1 - (r - 12) / 120, 0.6, 1.1); }
    if (G.blackout && night && d.out && !d.gen) b.eff *= 0.85;
  }
  // vias públicas mal financiadas: estradas de terra pioram (penalidade de velocidade já vem do tipo); aqui só a moral
}
function sectorOf(d) { return d.zkind === 'ind' ? 'ind' : d.zkind === 'agr' ? 'agr' : 'com'; }

// ---------- impostos ----------
function classTaxFactor() {
  const B0 = ensureBudget(), base = ECO().baseRate;
  if (!G.agents || !G.agents.length) return 1;
  const w = { 0: 0, 1: 0, 2: 0 }; let n = 0;
  for (const a of G.agents) if (a.job) { w[a.cls]++; n++; }
  if (!n) return 1;
  return (w[0] * B0.classTax[0] + w[1] * B0.classTax[1] + w[2] * B0.classTax[2]) / n / base;
}
function classTaxGriev(a) { const B0 = G.budget; return B0 ? (B0.classTax[a.cls] - ECO().baseRate) * 0.6 : 0; }

// ---------- empresas privadas (prédios de zona comerciais/industriais/agrícolas) ----------
// Perfis de dono: cada empresa tem personalidade econômica própria (estável por id).
const FIRM_TYPES = [
  { id: 'oligarca', nome: 'Oligarca', eff: 1.06, tax: 1, inv: 0.5 },
  { id: 'cooperativa', nome: 'Cooperativa', eff: 0.97, tax: 1, coop: true },
  { id: 'cartel', nome: 'Cartel', eff: 1.02, tax: 0.85 },
  { id: 'banco', nome: 'Banco', eff: 0.99, tax: 1, socorro: true },
];
function firmType(b) {
  if (!b.firmType) { const t = FIRM_TYPES[(b.id * 7) % FIRM_TYPES.length]; b.firmType = t.id; if (!b.firmOwner) b.firmOwner = t.nome + ' de ' + FIRM_BUYERS[(b.id * 3) % FIRM_BUYERS.length]; }
  return FIRM_TYPES.find(t => t.id === b.firmType) || FIRM_TYPES[0];
}
function enterpriseDay() {
  const E = ECO().enterprise, B0 = ensureBudget();
  let taxes = 0, n = 0, bank = 0, jobs = 0, profitSum = 0, coop = 0;
  const byType = {};
  for (const b of G.buildings) {
    const d = B[b.type]; if (!b.built || !d.zoned || !d.zkind || d.zkind === 'res') continue;
    n++;
    const ft = firmType(b);
    byType[ft.id] = (byType[ft.id] || 0) + 1;
    jobs += (d.workers || 0) * (b.staff || 0);
    // receita: loja pelo total servido no dia (servedDay/24 ≈ média horária de antes, sem depender da hora em que o dia vira) + fração da produção vendida
    const cond = 0.75 + 0.25 * clamp((b.condition === undefined ? 100 : b.condition) / 100, 0, 1);
    let rev = 0;
    if (d.shop) rev += ((b.servedDay || 0) / 24) * E.shopRevenue;
    if (d.out) for (const k in d.out) rev += d.out[k] * (b.eff || 0) * ((RES[k] && RES[k].price) || 1) * E.outShare;
    rev *= cond * ft.eff * (1 + 0.05 * (b.modern || 0));
    b.servedDay = 0;
    const wages = (d.workers || 0) * (b.staff || 0) * E.wage;
    const profit = rev - wages, rate = (B0.sectorTax[sectorOf(d)] || 0) / 100, tax = Math.max(0, profit) * rate * ft.tax;
    taxes += tax; profitSum += profit - tax;
    b.cash = (b.cash || 0) + profit - tax; b.profit = profit - tax;
    if (!isFinite(b.cash)) b.cash = 0;
    if (ft.coop) coop++;
    if (b.cash > 4000) { b.cash = 4000; b.condition = Math.min(100, (b.condition || 100) + 4); } // excedente reinvestido no lote
    if (b.cash < E.bankrupt) {
      if (ft.socorro && b.cash > -200 && rng() < 0.5) b.cash += 15; // banco socorre a própria empresa às vezes
      b.cash = Math.max(b.cash, -500); // dívida limitada: o restante é prejuízo do credor
      b.down = (b.down || 0) + 2; bank++; // bankruptcy: decay accelerates; sustained insolvency ends in auction
      if (b.down >= 6 && G.time >= (b.auctionAt || 0)) {
        b.auctionAt = G.time + 30; b.down = 0; b.up = Math.max(0, (b.up || 0) - 2);
        let val = 0; for (const k in (d.cost || {})) val += d.cost[k] * ((RES[k] && RES[k].price) || 1);
        const gain = Math.max(0, Math.round(val * 0.4 + Math.max(0, b.cash || 0)));
        if (!b.firmSoldOnce) { G.res.money += gain; b.firmSoldOnce = true; b.auctionGain = (b.auctionGain || 0) + gain; } // só a 1ª venda rende ao Estado; as seguintes são entre donos
        b.cash = 30; b.condition = Math.max(20, (b.condition || 100) - 15);
        const old = b.firmOwner;
        const nt = FIRM_TYPES[(rng() * FIRM_TYPES.length) | 0];
        b.firmType = nt.id; b.firmOwner = nt.nome + ' de ' + FIRM_BUYERS[(rng() * FIRM_BUYERS.length) | 0];
        b.firmSales = (b.firmSales || 0) + 1;
        log(`Falência de ${d.name}: ativos leiloados por ${gain}₴; ${b.firmOwner} assumiu o lote de ${old}.`, 'warn');
      }
    }
    else if (b.cash > 40 && b.profit > 0) { // lucro: moderniza (contador próprio, não o do zoneamento)
      b.eup = (b.eup || 0) + 1;
      if (b.eup >= 10) { b.eup = 0; b.modern = Math.min(3, (b.modern || 0) + 1); b.condition = Math.min(100, (b.condition || 100) + 8); }
    }
  }
  if (coop) G.soc.morale = clamp(G.soc.morale + Math.min(0.5, coop * 0.02), 0, 100); // cooperativas sustentam a moral
  G.res.money += taxes;
  G.privateSector = { firms: n, jobs: Math.round(jobs), taxes, profit: profitSum, bankrupt: bank, byType };
  G.enterprise = { n, taxes, bankrupt: bank };
}

function economyDay() {
  ensureBudget();
  enterpriseDay();
  // reações políticas aos impostos por classe
  const B0 = G.budget, b = G.politics && G.politics.blocs, base = ECO().baseRate;
  if (b) {
    if (b.sindicatos) b.sindicatos.approval = clamp(b.sindicatos.approval - (B0.classTax[0] - base) * 0.08, 0, 100);
    if (b.oligarcas) b.oligarcas.approval = clamp(b.oligarcas.approval - (B0.classTax[2] - base) * 0.1 - (B0.sectorTax.com - 12) * 0.05, 0, 100);
    if (b.tecnocratas) b.tecnocratas.approval = clamp(b.tecnocratas.approval - (B0.classTax[1] - base) * 0.06 + ((B0.dept.educacao - 100) + (B0.dept.saude - 100)) * 0.005, 0, 100);
    if (b.igreja) b.igreja.approval = clamp(b.igreja.approval + (B0.dept.social - 100) * 0.008, 0, 100);
  }
  if (B0.classTax[2] > 30 && rng() < 0.1) { const lost = Math.round(Math.max(0, G.res.money) * 0.05); G.res.money -= lost; if (lost) log(`Fuga de capitais: a nomenklatura transfere ${lost}₴ para contas em Nova Hanse.`, 'bad'); }
  if (B0.classTax[0] > 22 && rng() < 0.08) { const n = Math.round(totalPop() * 0.005); G.pop.commoners = Math.max(0, G.pop.commoners - n); log(`Impostos sufocantes: ${n} operários emigram com as famílias.`, 'bad'); }
  const under = Object.keys(B0.dept).filter(k => B0.dept[k] < 60);
  if (under.length && Math.floor(G.time) % 7 === 0) G.soc.morale = clamp(G.soc.morale - under.length * 0.5, 0, 100);
}

// ---------- interface ----------
function slider(id, val, min, max, step) { return `<input type="range" data-bud="${id}" min="${min}" max="${max}" step="${step || 1}" value="${val}"> <b>${val}</b>`; }
function economiaHTML() {
  const B0 = (G.mp && G.mp.active && G.mp.side === 1 && G.p1) ? G.p1.budget : ensureBudget(), lb = G.lastBudget || {}, D = ECO().depts, sp = G.deptSpend || {}, E = G.enterprise || { n: 0, taxes: 0, bankrupt: 0 };
  const cls = ['Pobres', 'Classe média', 'Nomenklatura'];
  let h = `<h2>Orçamento da Cidade-Estado</h2><div class="cols"><div>
    <h4>Receitas (ontem)</h4>
    <div class="kv"><span>Impostos sobre trabalho</span><b>${(lb.tax || 0).toFixed(0)}₴</b></div>
    <div class="kv"><span>Impostos de empresas privadas</span><b>${E.taxes.toFixed(1)}₴</b></div>
    <div class="kv"><span>Comércio exterior</span><b>${(lb.trade || 0).toFixed(0)}₴</b></div>
    <div class="kv"><span>Narcóticos</span><b>${(lb.narco || 0).toFixed(0)}₴</b></div>
    <h4>Despesas (ontem)</h4>
    <div class="kv"><span>Soldo militar</span><b>${(lb.upkeep || 0).toFixed(0)}₴</b></div>
    <div class="kv"><span>Pensões</span><b>${(lb.pensions || 0).toFixed(0)}₴</b></div>
    ${Object.keys(D).map(k => `<div class="kv"><span>${D[k].name}</span><b>${(sp[k] || 0).toFixed(1)}₴</b></div>`).join('')}
    <div class="kv"><span>Manutenção habitacional</span><b>${(G.maintCost || 0).toFixed(1)}₴</b></div>
    <h4>Empresas privadas</h4>
    <div class="kv"><span>Em atividade</span><b>${E.n}</b> · falindo <b class="${E.bankrupt ? 'bad' : ''}">${E.bankrupt}</b></div>
    ${G.privateSector ? `<div class="kv"><span>Empregos privados</span><b>${Math.round(G.privateSector.jobs || 0)}</b></div>
    <div class="kv"><span>Lucro privado/dia</span><b class="${(G.privateSector.profit || 0) < 0 ? 'bad' : ''}">${(G.privateSector.profit || 0).toFixed(1)}₴</b></div>
    <div class="kv"><span>Imposto pago</span><b>${(G.privateSector.taxes || 0).toFixed(1)}₴</b></div>
    <div class="kv"><span>Perfis de dono</span><b>${Object.entries(G.privateSector.byType || {}).map(([t, c]) => c + '× ' + (FIRM_TYPES.find(x => x.id === t) ? FIRM_TYPES.find(x => x.id === t).nome : t)).join(' · ') || '—'}</b></div>` : ''}
    ${G.buildings.filter(b => b.built && B[b.type].zoned && B[b.type].zkind && B[b.type].zkind !== 'res').sort((a, b) => (b.cash || 0) - (a.cash || 0)).slice(0, 6).map(b => `<div class="kv small"><span>${B[b.type].name} #${b.id}${b.firmOwner ? ' · ' + esc(b.firmOwner) : ''}</span><b class="${(b.cash || 0) < 0 ? 'bad' : ''}">caixa ${(b.cash || 0).toFixed(0)} · lucro ${(b.profit || 0).toFixed(1)}/d</b></div>`).join('')}
  </div><div>
    <h4>Imposto de renda por classe (%)</h4>
    ${[0, 1, 2].map(c => `<div class="kv"><span>${cls[c]}</span><span>${slider('c' + c, B0.classTax[c], 0, 45)}</span></div>`).join('')}
    <div class="small dim">Acima de ${ECO().baseRate}%: mais receita, mais revolta da classe (sindicatos, tecnocratas, oligarcas). Pobres acima de 22%: emigração. Nomenklatura acima de 30%: fuga de capitais.</div>
    <h4>Imposto sobre empresas privadas (%)</h4>
    ${['ind', 'com', 'agr'].map(s => `<div class="kv"><span>${{ ind: 'Indústria leve', com: 'Comércio', agr: 'Agricultura' }[s]}</span><span>${slider('s' + s, B0.sectorTax[s], 0, 40)}</span></div>`).join('')}
    <div class="small dim">Empresas estatais não pagam. Impostos altos reduzem a produção privada e quebram negócios; baixos fazem bairros prosperarem.</div>
  </div><div>
    <h4>Verba dos departamentos (%)</h4>
    ${Object.keys(D).map(k => `<div class="kv"><span>${D[k].name}</span><span>${slider('d' + k, B0.dept[k], 0, 150, 10)}</span></div>`).join('')}
    <div class="small dim">A eficiência dos prédios de cada departamento acompanha a verba (até 125%). Abaixo de 60%: protestos de servidores (−moral).</div>
    <h4>Verba por distrito (%)</h4>
    ${(G.districts || []).map(d => `<div class="kv"><span style="color:${d.color}">${esc(d.name)}</span><span>${slider('x' + d.id, B0.district[d.id] === undefined ? 100 : B0.district[d.id], 0, 150, 10)}</span></div>`).join('') || '<div class="small dim">Crie distritos em Zoneamento para orçamentos locais.</div>'}
    <h4>Crédito</h4>
    <div class="kv"><span>Dívida atual</span><b class="${G.loanBal > 0 ? 'bad' : ''}">${Math.round(G.loanBal || 0)}₴</b></div>
    <div class="row"><button data-loan="1000">Tomar 1.000₴</button><button data-loan="5000">Tomar 5.000₴</button><button data-loanpay="1">Pagar dívida</button></div>
    <div class="small dim">Juros de 0,8%/dia: metade sai do caixa, metade capitaliza. Atraso vira dívida negativa e pode falir o Estado.</div>
  </div></div>`;
  return h;
}
function bindEconomia() {
  const m = document.getElementById('modalBody');
  m.querySelectorAll('[data-loan]').forEach(el => el.onclick = () => { if (typeof borrowMoney === 'function') borrowMoney(+el.dataset.loan); renderModal(); });
  m.querySelectorAll('[data-loanpay]').forEach(el => el.onclick = () => { if (typeof repayLoan === 'function') repayLoan(); renderModal(); });
  m.querySelectorAll('[data-bud]').forEach(el => {
    el.oninput = () => {
      const id = el.dataset.bud, v = +el.value;
      if (G.mp && G.mp.active && !G.mp.replaying && typeof mpRecord === 'function') { mpRecord({ k: 'budget', id, v }); el.nextElementSibling.textContent = v; return; }
      const B0 = (G.mp && G.mp.side === 1 && G.p1) ? G.p1.budget : ensureBudget();
      if (id[0] === 'c') B0.classTax[id.slice(1)] = v; else if (id[0] === 's') B0.sectorTax[id.slice(1)] = v; else if (id[0] === 'd') B0.dept[id.slice(1)] = v; else if (id[0] === 'x') B0.district[id.slice(1)] = v;
      el.nextElementSibling.textContent = v;
    };
  });
}

registerSystem({ name: 'orcamento', phase: 'hour', order: 11, fn: budgetHour });
registerSystem({ name: 'empresas', phase: 'day', order: 12, fn: economyDay });
