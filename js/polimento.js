'use strict';
// =====================================================================
// POLIMENTO (0.65) — furos de lógica fechados (ver FUROS.md)
//  · carregadores: material e munição levados a pé de armazéns próximos (obras e ninhos de tiro)
//  · falência real: juros, salários atrasados, credores e calote
//  · regime só muda por crise (eleição, golpe, revolução, autogolpe, constituinte)
//  · construção privada nas zonas compra material do Estado
//  · sem-teto sem refeitório passam fome
// Simulação determinística (rng()); entra nos testes depois de poder.js.
// =====================================================================

// ---------- carregadores ----------
// Até ~500 m de um armazém, depósito ou do Palácio que TENHA o material, operários ociosos levam material
// nas costas, em carroças e carros pequenos. Caminhões continuam mais rápidos e alcançam longe.
const PORTER_R = 30;
function porterSource(b) { return isStorage(b); } // Palácio, armazéns e depósitos: só leva o que está fisicamente ali
function ammoCap(d) { return d.aaBattery ? 3 : d.tower ? 2 : 0; }
function porterHour() {
  const src = G.buildings.filter(porterSource); if (!src.length) return;
  let cap = 2 + Math.max(0, (G.labor && G.labor.idle) || 0) * 0.01; // t/h de toda a cidade
  const near = (b, k) => { let best = null, bd = PORTER_R; for (const s of src) { if ((s.store[k] || 0) < 0.01) continue; const d = dist(bcx(s), bcy(s), bcx(b), bcy(b)); if (d < bd) { bd = d; best = s; } } return best; };
  const jobs = [];
  for (const b of G.buildings) {
    const d = B[b.type];
    if (!b.built && b.need) jobs.push(b);
    else if (b.built && ammoCap(d) && (b.store.ammo || 0) < ammoCap(d) * 0.8) jobs.push(b);
  }
  for (const b of jobs) {
    if (cap <= 0.01) break;
    const per = Math.min(0.8, cap);
    if (b.built) { const s = near(b, 'ammo'); const q = s ? takeLocal(s, 'ammo', Math.min(per, ammoCap(B[b.type]) - (b.store.ammo || 0))) : 0; if (q > 0) { b.store.ammo = (b.store.ammo || 0) + q; cap -= q; b.porterT = G.time; } continue; }
    let left = per;
    for (const k in b.need) {
      const def = b.need[k] - (b.store[k] || 0) - Math.max(0, (b.inc && b.inc[k]) || 0); if (def <= 0.001 || left <= 0) continue;
      const s = near(b, k); if (!s) continue;
      const q = takeLocal(s, k, Math.min(def, left)); if (q > 0) { b.store[k] = (b.store[k] || 0) + q; left -= q; cap -= q; b.porterT = G.time; }
    }
  }
}

// ---------- falência ----------
function debtDay() {
  const s = G.soc, m = G.res.money;
  if (G.loan && G.time >= G.loan.due) loanDue();
  if (m >= 0) { G.debtDays = 0; return; }
  const debt = -m;
  G.res.money -= debt * 0.004; // juros de 0,4% ao dia: aperta, mas dá tempo de reagir
  if (debt > 300) {
    s.morale = Math.max(0, s.morale - 1); s.loyalty = Math.max(0, s.loyalty - 1);
    if (G.politics) G.politics.blocs.sindicatos.approval -= 1.5;
    if (rng() < 0.08 && !(G.strikeDays > 0)) { G.strikeDays = 2; log('Salários atrasados: os operários cruzaram os braços por 2 dias.', 'bad'); }
  }
  const limit = Math.max(4000, totalPop() * 2);
  if (debt > limit) {
    G.debtDays = (G.debtDays || 0) + 1;
    if (G.debtDays === 1 || G.debtDays % 3 === 0) log(`CALOTE IMINENTE: dívida de ${Math.round(debt)}₴ acima do limite de ${Math.round(limit)}₴. Em ${10 - G.debtDays} dias o Estado quebra.`, 'bad');
    if (G.debtDays >= 10) gameOver(`Falência do Estado: dívida de ${Math.round(debt)}₴. Os credores tomaram a alfândega e o Palácio fechou as portas.`);
  } else G.debtDays = 0;
  if (debt > 1500 && !G.activeEvent && !G.loan && (G.evCd.credores || 0) <= G.time) { G.evCd.credores = G.time + 20; showEvent(creditorEvent(debt)); }
}
function creditorEvent(debt) {
  const amt = Math.round(Math.min(8000, Math.max(2000, debt * 1.1)) / 100) * 100;
  return { title: 'Os Credores Batem à Porta', text: `A dívida pública chegou a ${Math.round(debt)}₴ e os funcionários estão sem salário. Banqueiros de Nova Hanse oferecem um empréstimo de ${amt}₴, a pagar ${Math.round(amt * 1.15)}₴ em 30 dias.`, options: [
    { label: `Aceitar o empréstimo (+${amt}₴)`, desc: 'Se não pagar em 30 dias: Hanse −30, moral −10 e a dívida volta com multa.', fx: () => { G.res.money += amt; G.loan = { amount: Math.round(amt * 1.15), due: G.time + 30 }; } },
    { label: 'Vender bens do Estado', desc: 'Liquidação de estoques: metade do aço e do concreto vira dinheiro.', fx: () => { const v = Math.round((G.res.steel || 0) * 0.5 * (RES.steel.price || 15) + (G.res.concrete || 0) * 0.5 * (RES.concrete.price || 5)); G.res.steel *= 0.5; G.res.concrete *= 0.5; G.res.money += v; log(`Liquidação: +${v}₴.`, 'event'); } },
    { label: 'Recusar e cortar gastos', desc: 'Moral −6; sindicatos −10.', fx: () => { G.soc.morale -= 6; if (G.politics) G.politics.blocs.sindicatos.approval -= 10; } },
  ] };
}
function loanDue() {
  const L = G.loan; G.loan = null;
  if (G.res.money >= L.amount) { G.res.money -= L.amount; log(`Empréstimo quitado (${L.amount}₴).`, 'good'); return; }
  G.res.money -= L.amount * 1.1; if (G.factions.hanse) G.factions.hanse.rel -= 30; G.soc.morale -= 10;
  log('CALOTE: o empréstimo venceu sem pagamento. Hanse rompe relações comerciais e a dívida cresce com multa.', 'bad');
}

// ---------- regime: só por crise ----------
(function lockRegime() {
  const sl = setLaw;
  setLaw = function (axis, val) {
    if (axis === 'regime' && !G._regimeOk) { log('O regime não muda por decreto. Só muda numa crise: eleição perdida, golpe, revolução, autogolpe ou Assembleia Constituinte.', 'bad'); return; }
    return sl(axis, val);
  };
})();

// ---------- construção privada compra material do Estado ----------
// As obras que surgem sozinhas nas zonas são de particulares: o material sai dos armazéns,
// mas o Estado recebe o preço de mercado por ele.
// O dinheiro sai do caixa das empresas das zonas (rateio); sem caixa, o material sai de graça (subsídio implícito).
function privateSale(b) {
  if (!b || !b.need) return;
  let v = 0; for (const k in b.need) v += b.need[k] * ((RES[k] && RES[k].price) || 5);
  const firms = G.buildings.filter(f => f !== b && (f.cash || 0) > 0), pool = firms.reduce((a, f) => a + f.cash, 0);
  const paid = Math.min(v * 0.9, pool); if (paid <= 0) return;
  for (const f of firms) f.cash *= 1 - paid / pool;
  G.res.money += paid; G.privateSales = (G.privateSales || 0) + paid;
}
(function hookZones() {
  const sz = spawnZoned; spawnZoned = function (code) { const b = sz(code); privateSale(b); return b; };
  const rz = replaceZoned; replaceZoned = function (b, type, anchor, built) { const nb = rz(b, type, anchor, built); if (!built) privateSale(nb); return nb; };
})();

// ---------- fome dos sem-teto ----------
function hungerDay() {
  const n = G.hungryHomeless || 0; if (n < 1) return;
  const dead = killPop(Math.floor(n * 0.004 + rng())), gone = Math.min(G.pop.commoners, Math.floor(n * 0.012 + rng()));
  G.pop.commoners -= gone; G.soc.morale = Math.max(0, G.soc.morale - 0.5); G.soc.health = Math.max(0, G.soc.health - 0.4);
  if ((dead || gone) && rng() < 0.35) log(`${Math.round(n)} sem-teto sem refeitório: ${dead} morreram de fome e ${gone} foram embora. Construa um Refeitório Popular ou moradia.`, 'bad');
}

// ---------- dificuldade e regras da partida ----------
const DIFFICULTY = {
  facil: { name: 'Fácil', raid: 0.6, res: 1.5, desc: 'Ataques mais fracos e 50% mais recursos iniciais.' },
  normal: { name: 'Normal', raid: 1, res: 1, desc: 'Exigente, mas justo.' },
  dificil: { name: 'Difícil', raid: 1.4, res: 0.75, desc: 'Ataques 40% mais fortes e menos recursos.' },
};
function rules() { return G.rules || { diff: 'normal', disasters: true, raids: true, politics: true, autoSaveDays: 10 }; }
function applyRules(r) {
  G.rules = Object.assign({ diff: 'normal', disasters: true, raids: true, politics: true, autoSaveDays: 10 }, r || {});
  const D = DIFFICULTY[G.rules.diff] || DIFFICULTY.normal;
  if (D.res !== 1) for (const k in RES) if (G.res[k] > 0) G.res[k] *= D.res;
}
(function hookRules() {
  const sr = scheduleRaids;
  scheduleRaids = function () { if (G.rules && !G.rules.raids) return; return sr.apply(this, arguments); };
  const rc = raidComposition;
  raidComposition = function (fid, s) { const D = DIFFICULTY[rules().diff] || DIFFICULTY.normal; return rc(fid, s * D.raid); };
  const sc = startCoup;
  startCoup = function (reason) { if (G.rules && !G.rules.politics) { if (G.politics) G.politics.coupRisk = 0; log('A conspiração se dissolveu antes de virar golpe (regra: política sem golpes).', 'event'); return; } return sc(reason); };
})();

registerSystem({ name: 'carregadores', phase: 'hour', order: 12, fn: porterHour });
registerSystem({ name: 'fome_semteto', phase: 'day', order: 45, fn: hungerDay });
