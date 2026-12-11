// ===================== ENGINE v2 (pure functions, testable) =====================
const BASE_ACCOUNTS = [
  { k: 'wise', label: 'Savings', cat: 'cash', inst: 'Savings' },
  { k: 'amp', label: 'High-interest savings', cat: 'cash', inst: 'Savings 2' },
  { k: 'westpac', label: 'Everyday account', cat: 'cash', inst: 'Everyday account' },
  { k: 'n26', label: 'Second bank', cat: 'cash', inst: 'Second bank' },
  { k: 'emergency', label: 'Emergency fund', cat: 'cash', inst: 'Reserve' },
  { k: 'etf', label: 'ETF portfolio', cat: 'etf', inst: 'Broker' },
  { k: 'super', label: 'Superannuation', cat: 'super', inst: 'Super fund' },
  { k: 'house', label: 'Property', cat: 'property', inst: 'Real estate' },
  { k: 'ob', label: 'Private investment', cat: 'private', inst: 'Private company' },
  { k: 'gold', label: 'Gold', cat: 'gold', inst: 'Physical' },
  { k: 'tommy', label: 'Money owed to me (1)', cat: 'receivable', inst: 'Loan' },
  { k: 'friend', label: 'Money owed to me (2)', cat: 'receivable', inst: 'Loan' },
];
const CATS = {
  cash: 'Cash & savings', etf: 'ETFs', super: 'Superannuation', property: 'Real estate',
  private: 'Private equity', gold: 'Gold & precious metals', receivable: 'Money owed to me', other: 'Other assets',
};
const CAT_ORDER = ['cash', 'etf', 'super', 'property', 'private', 'gold', 'receivable', 'other'];
const PLAN_FIELDS = [
  { k: 'mining', label: 'Main job income', kind: 'in' },
  { k: 'music', label: 'Side income', kind: 'in' },
  { k: 'rent', label: 'Rental income', kind: 'in' },
  { k: 'otherIncome', label: 'Other income', kind: 'in' },
  { k: 'expenses', label: 'Expenses', kind: 'out' },
  { k: 'wiseSave', label: 'Saved to savings', kind: 'alloc' },
  { k: 'etfInvest', label: 'Invested in ETFs', kind: 'alloc' },
  { k: 'superContrib', label: 'Super contributions', kind: 'super' },
  { k: 'miningDays', label: 'Days worked', kind: 'days' },
];

function ymOf(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function addM(ym, n) { let [y, m] = ym.split('-').map(Number); let t = y * 12 + (m - 1) + n; return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0'); }
function diffM(a, b) { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); }
const g = (annualPct) => Math.pow(1 + annualPct / 100, 1 / 12);
const uid = () => Math.random().toString(36).slice(2, 9);

function accounts(S) { const L = (S && S.labels) || {}; return BASE_ACCOUNTS.map(a => L[a.k] ? Object.assign({}, a, { label: L[a.k] }) : a).concat((S.custom || []).map(c => ({ k: 'c_' + c.id, label: c.name, cat: c.cat, inst: c.inst || 'Manual', custom: true }))); }
function etfValue(S) { return (S.etf.holdings || []).reduce((a, h) => a + (+h.value || 0), 0); }
function debtTotal(S) { return (S.liabilities || []).reduce((a, l) => a + (+l.balance || 0), 0); }
function balancesNow(S) {
  const b = Object.assign({}, S.balances, { etf: etfValue(S) });
  (S.custom || []).forEach(c => b['c_' + c.id] = +c.value || 0);
  b.debt = debtTotal(S);
  return b;
}
function summary(b, S) {
  const r = {}; CAT_ORDER.forEach(c => r[c] = 0);
  accounts(S).forEach(a => r[a.cat] = (r[a.cat] || 0) + (+b[a.k] || 0));
  r.gross = CAT_ORDER.reduce((a, c) => a + r[c], 0);
  r.debt = +b.debt || 0;
  r.total = r.gross - r.debt;
  r.liquid = r.cash;
  r.invested = r.etf + r.super + r.private + r.gold;
  r.accessible = r.cash + r.etf + r.gold;
  r.totalExRecv = r.total - r.receivable;
  return r;
}
function ageAt(S, ym) { const [y, m] = ym.split('-').map(Number); return (y + (m - 1) / 12) - (S.settings.birthYear + 0.5); }
function propertyMonthlyCosts(S) { const p = S.property; return ((+p.maintenanceAnnual || 0) + (+p.taxesAnnual || 0) + (+p.otherAnnual || 0)) / 12; }
function budgetTotal(S) { return (S.budget.cats || []).reduce((a, c) => a + (+c.monthly || 0), 0); }

function planDefault(S, ym, field) {
  const P = S.plan, now = S._now || ymOf(new Date());
  const yearsAhead = Math.max(0, Math.floor(diffM(now, ym) / 12));
  const idx = P.indexPlan ? Math.pow(1 + S.settings.inflation / 100, yearsAhead) : 1;
  switch (field) {
    case 'mining': return P.miningAnnual / 12 * idx;
    case 'music': return P.musicAnnual / 12 * idx;
    case 'rent': return S.property.rentMonthly * (1 - (S.property.vacancyPct || 0) / 100);
    case 'otherIncome': return 0;
    case 'expenses': return budgetTotal(S) * idx;
    case 'wiseSave': return S.wise.monthlySave;
    case 'etfInvest': return P.etfInvestMonthly;
    case 'superContrib': return (S.superP.employerAnnual + S.superP.personalCCAnnual + S.superP.nccAnnual) / 12;
    case 'miningDays': return P.miningDaysMonthly || 0;
  }
  return 0;
}
function planFor(S, ym, field) {
  const o = S.months[ym] && S.months[ym].plan;
  if (o && o[field] !== undefined && o[field] !== null && o[field] !== '') return +o[field];
  return planDefault(S, ym, field);
}
function isOverridden(S, ym, field) { const o = S.months[ym] && S.months[ym].plan; return !!(o && o[field] !== undefined && o[field] !== null && o[field] !== ''); }
function actualOf(S, ym, field) {
  const a = S.months[ym] && S.months[ym].actual; if (!a) return null;
  if (field === 'expenses' && a.expCats) { const v = Object.values(a.expCats).filter(x => x !== null && x !== '' && x !== undefined); if (v.length) return v.reduce((s, x) => s + +x, 0); }
  const v = a[field]; return (v === undefined || v === null || v === '') ? null : +v;
}
const CAT_RATE = { cash: 'cashRate', etf: 'etfReturn', property: 'propertyGrowth', private: 'obGrowth', gold: 'goldGrowth', super: 'superReturn' };

/** Monthly simulation from current actual balances. Transfers are zero-sum; returns applied monthly. */
function simulate(S, opts = {}) {
  const sc = Object.assign({}, S.scenarios[opts.scenario || S.settings.scenario || 'central'], opts.over || {});
  const months = opts.months || 240;
  const mf = opts.miningFactor === undefined ? 1 : opts.miningFactor;
  const start = opts.start || S._now || ymOf(new Date());
  const b = balancesNow(S);
  const SP = S.superP, W = S.wise;
  const liabs = (S.liabilities || []).map(l => ({ bal: +l.balance || 0, r: (+l.ratePct || 0) / 100 / 12, pay: +l.payment || 0 }));
  const customs = (S.custom || []).map(c => ({ k: 'c_' + c.id, rate: c.growthPct !== undefined && c.growthPct !== null && c.growthPct !== '' ? +c.growthPct : (sc[CAT_RATE[c.cat]] || 0) }));
  const extraEtf = opts.extraEtfMonthly || 0;
  const rows = [];
  const pushRow = (ym, i, ev) => {
    b.debt = liabs.reduce((a, l) => a + l.bal, 0);
    const s = summary(b, S);
    rows.push(Object.assign({ ym, i, real: s.total / Math.pow(1 + S.settings.inflation / 100, i / 12) }, Object.assign({}, b), s, ev));
  };
  pushRow(start, 0, { transfers: [], income: 0, expenses: 0, deficit: 0 });
  const pendingMoves = (S.moves || []).filter(m => !m.done);
  const oneOffs = (opts.oneOffs || []);
  for (let i = 1; i <= months; i++) {
    const ym = addM(start, i);
    const ev = { transfers: [], moves: [] };
    b.etf *= g(sc.etfReturn); b.ob *= g(sc.obGrowth); b.house *= g(sc.propertyGrowth);
    b.gold *= g(sc.goldGrowth); b.wise *= g(sc.cashRate); b.amp *= g(sc.cashRate); b.n26 = b.n26 || 0; b.emergency = (b.emergency || 0) * g(sc.cashRate);
    customs.forEach(c => b[c.k] *= g(c.rate));
    const age = ageAt(S, ym);
    b.super = b.super * g(sc.superReturn) - b.super * (SP.feesPct / 100 / 12) - (SP.fixedFeesAnnual || 0) / 12;
    const stopMining = opts.stopMiningAt && ym >= opts.stopMiningAt;
    const mining = stopMining ? 0 : planFor(S, ym, 'mining') * sc.incomeFactor * mf;
    const music = planFor(S, ym, 'music') * sc.incomeFactor;
    const rent = planFor(S, ym, 'rent'), other = planFor(S, ym, 'otherIncome');
    const pcost = propertyMonthlyCosts(S);
    const expenses = planFor(S, ym, 'expenses') * sc.expenseFactor + (opts.extraExpenseMonthly || 0);
    const personal = SP.personalFromCashflow ? (SP.personalCCAnnual + SP.nccAnnual) / 12 : 0;
    // debt service
    let debtPay = 0; liabs.forEach(l => { if (l.bal <= 0) return; l.bal *= 1 + l.r; const p = Math.min(l.pay, l.bal); l.bal -= p; debtPay += p; });
    let cash = mining + music + rent + other - pcost - expenses - debtPay - (age < SP.stopAge ? personal : 0);
    if (age < SP.stopAge && !stopMining) {
      const o = S.months[ym] && S.months[ym].plan && S.months[ym].plan.superContrib;
      let employer, cc = SP.personalCCAnnual / 12, ncc = SP.nccAnnual / 12;
      if (o !== undefined && o !== null && o !== '') employer = Math.max(0, +o - cc - ncc); else employer = SP.employerAnnual / 12 * sc.incomeFactor * mf;
      b.super += (employer + cc) * (1 - SP.contribTaxPct / 100) + ncc; ev.superIn = employer + cc + ncc;
    } else ev.superIn = 0;
    const etfInv = Math.min(planFor(S, ym, 'etfInvest') + extraEtf, Math.max(cash, 0));
    const wiseS = Math.min(planFor(S, ym, 'wiseSave'), Math.max(cash - etfInv, 0));
    b.etf += etfInv; b.wise += wiseS; b.westpac += cash - etfInv - wiseS;
    ev.etfInv = etfInv; ev.wiseSave = wiseS; ev.cash = cash;
    pendingMoves.filter(m => m.date === ym).forEach(m => {
      const amt = m.all ? b[m.from] : Math.min(+m.amount, b[m.from]);
      b[m.from] -= amt; b[m.to] += amt; ev.moves.push({ label: m.label, amount: amt });
    });
    oneOffs.filter(o => o.date === ym).forEach(o => { b.westpac -= +o.amount; ev.moves.push({ label: o.label, amount: -o.amount }); });
    if (W.enabled) {
      let guard = 0;
      while (b.wise - W.reserve >= W.threshold && guard++ < 20) {
        const amt = Math.min(W.transferAmount, b.wise - W.reserve); if (amt <= 0) break;
        b.wise -= amt; b.etf += amt; ev.transfers.push(amt);
      }
    }
    if (b.westpac < 0) {
      let need = -b.westpac;
      const fromW = Math.min(need, Math.max(0, b.wise - W.reserve)); b.wise -= fromW; need -= fromW;
      const fromA = Math.min(need, Math.max(0, b.amp)); b.amp -= fromA; need -= fromA;
      const fromN = Math.min(need, Math.max(0, b.n26 || 0)); b.n26 -= fromN; need -= fromN;
      b.westpac = -need;
    }
    ev.deficit = b.westpac < 0 ? -b.westpac : 0;
    ev.income = mining + music + rent + other; ev.expenses = expenses + pcost + debtPay;
    pushRow(ym, i, ev);
  }
  return rows;
}

function superProject({ start, startAge, toAge, annualContrib, ret, taxPct, feePct, stopAge, fixedFees = 0 }) {
  let bal = start; const pts = [{ age: Math.round(startAge * 10) / 10, bal }];
  const n = Math.round((toAge - startAge) * 12);
  for (let i = 1; i <= n; i++) {
    const age = startAge + i / 12;
    bal = bal * g(ret) - bal * feePct / 100 / 12 - fixedFees / 12;
    if (age <= stopAge) bal += annualContrib / 12 * (1 - taxPct / 100);
    if (i % 12 === 0) pts.push({ age: Math.round(age), bal });
  }
  return pts;
}

function obRealizable(S) {
  const O = S.ob, val = S.balances.ob;
  const afterDil = val * (1 - O.dilutionPct / 100);
  const sold = afterDil * (O.salePct / 100);
  const gross = sold * (1 - O.liquidityDiscountPct / 100);
  const gain = Math.max(0, gross - O.costBase * (O.salePct / 100));
  const tax = gain * O.cgtRatePct / 100;
  return { afterDil, sold, gross, tax, net: gross - tax, gain };
}
function obLatest(S) { const v = (S.ob.valuations || []).slice().sort((a, b) => a.date < b.date ? -1 : 1); return v.length ? v[v.length - 1] : { value: S.balances.ob, date: '' }; }

function fiSim(S, sit, years = 25) {
  const F = S.fi, now = S._now || ymOf(new Date());
  const b = balancesNow(S);
  let cap = b.etf + b.gold + b.wise + b.amp + b.westpac + (b.n26 || 0) + (F.includeReceivables ? b.tommy + b.friend : 0) - (F.includeDebt ? b.debt : 0);
  if (F.includeOB) cap += obRealizable(S).net;
  const rReal = (1 + F.returnPct / 100) / (1 + S.settings.inflation / 100) - 1;
  const rentNet = (S.property.rentMonthly * (1 - S.property.vacancyPct / 100)) * 12 - propertyMonthlyCosts(S) * 12;
  const passive = rentNet + sit.music;
  const target = Math.max(0, sit.spending - passive) / (F.withdrawalPct / 100) / (1 - F.taxPct / 100);
  const pts = [{ i: 0, cap }]; let fiMonth = cap >= target ? 0 : null, ruinMonth = null;
  const ageNow = ageAt(S, now);
  for (let i = 1; i <= years * 12; i++) {
    const net = (S.plan.miningAnnual * sit.miningFactor + sit.music + rentNet) / 12 - sit.spending / 12;
    cap = cap * Math.pow(1 + rReal, 1 / 12) + (net >= 0 ? net : net / (1 - F.taxPct / 100));
    if (fiMonth === null && cap >= target) fiMonth = i;
    if (ruinMonth === null && cap <= 0) ruinMonth = i;
    if (i % 12 === 0) pts.push({ i, cap: Math.max(cap, 0) });
  }
  const yearsToSuper = Math.max(0, S.superP.preservationAge - ageNow);
  return { target, passive, pts, fiMonth, ruinMonth, yearsToSuper, bridgeOk: ruinMonth === null || ruinMonth / 12 >= yearsToSuper };
}
// Compound interest calculator
function compound({ start, monthly, ratePct, years, inflPct = 0 }) {
  let v = start, inv = start; const pts = [{ y: 0, v, inv, real: v }];
  for (let i = 1; i <= years * 12; i++) { v = v * g(ratePct) + monthly; inv += monthly; if (i % 12 === 0) pts.push({ y: i / 12, v, inv, real: v / Math.pow(1 + inflPct / 100, i / 12) }); }
  return pts;
}
// Loan amortisation (months to payoff, total interest)
function loanPayoff({ balance, ratePct, payment }) {
  let b = balance, i = 0, int = 0; const r = ratePct / 100 / 12;
  while (b > 0.01 && i < 600) { const x = b * r; int += x; b = b + x - payment; i++; if (payment <= x) return { months: null, interest: null }; }
  return { months: i, interest: int };
}

// ===================== DEFAULT STATE (empty — your data comes from sync or a backup) =====================
const DEF_STATE = {"v":2,"updatedAt":0,"settings":{"birthYear":1990,"inflation":2.5,"theme":"dark","scenario":"central","minSavingsRatePct":20,"wiseAlertPct":90,"hide":false},"balances":{"ob":0,"super":0,"house":0,"etf":0,"tommy":0,"gold":0,"wise":0,"amp":0,"westpac":0,"n26":0,"emergency":0,"friend":0},"balancesUpdated":"","plan":{"miningAnnual":0,"musicAnnual":0,"expensesAnnual":0,"etfInvestMonthly":0,"miningDaysMonthly":0,"incomeType":"net","indexPlan":true},"property":{"value":0,"rentMonthly":0,"vacancyPct":0,"maintenanceAnnual":0,"taxesAnnual":0,"otherAnnual":0,"growthNote":""},"superP":{"employerAnnual":0,"personalCCAnnual":0,"nccAnnual":0,"personalFromCashflow":true,"contribTaxPct":15,"feesPct":0.5,"fixedFeesAnnual":0,"stopAge":60,"preservationAge":60,"ccCap":32500,"nccCap":130000,"sgRatePct":12,"capIndexPct":2.5,"rulesVerified":"2026-11-23","rulesSource":"ATO — Key superannuation rates and thresholds, 2026–27 financial year","s47":{"balance":0,"age":47,"annualContrib":0,"ret":6.5},"log":[]},"ob":{"valuations":[],"liquidityDiscountPct":30,"dilutionPct":0,"salePct":100,"costBase":0,"cgtRatePct":15},"etf":{"holdings":[{"id":"h1","name":"ETF 1","category":"World","value":0,"targetPct":100}],"tx":[]},"wise":{"monthlySave":0,"threshold":100000,"enabled":false,"transferAmount":100000,"reserve":0,"realTransfers":[]},"scenarios":{"prudent":{"etfReturn":4,"superReturn":5,"obGrowth":0,"propertyGrowth":0,"goldGrowth":0,"cashRate":1,"incomeFactor":0.85,"expenseFactor":1.15},"central":{"etfReturn":7,"superReturn":6.5,"obGrowth":5,"propertyGrowth":2,"goldGrowth":3,"cashRate":2,"incomeFactor":1,"expenseFactor":1},"optimiste":{"etfReturn":9,"superReturn":7.5,"obGrowth":15,"propertyGrowth":4,"goldGrowth":5,"cashRate":3,"incomeFactor":1.15,"expenseFactor":1}},"custom":[],"pay":{"hub":"westpac","salary":0,"bufferMonths":3,"saveFixed":0,"sweep":true,"sweepTo":"wise"},"tx":[],"rules":[],"fx":{},"weekly":{"key":"","done":{},"log":[],"last":null},"security":{"enabled":false,"pinHash":null,"salt":null,"pinLen":4,"autoLockMin":5,"touchId":false},"liabilities":[],"history":{},"costBasis":{"gold":0,"house":0},"targetAlloc":{"cash":10,"etf":35,"super":20,"property":10,"private":20,"gold":5,"receivable":0,"other":0},"budget":{"cats":[{"k":"housing","label":"Housing & utilities","icon":"🏠","monthly":0},{"k":"food","label":"Food & groceries","icon":"🥗","monthly":0},{"k":"transport","label":"Transport","icon":"🚗","monthly":0},{"k":"travel","label":"Travel & flights","icon":"✈️","monthly":0},{"k":"music","label":"Hobbies & gear","icon":"🎯","monthly":0},{"k":"leisure","label":"Going out & leisure","icon":"🍹","monthly":0},{"k":"health","label":"Health & fitness","icon":"💪","monthly":0},{"k":"subs","label":"Subscriptions","icon":"📱","monthly":0},{"k":"other","label":"Other","icon":"📦","monthly":0}]},"targets":{},"goals":[],"moves":[],"months":{},"qgoals":[],"annual":{"2026":{"items":{"mining":{"initial":0,"revised":0,"manual":null},"music":{"initial":0,"revised":0,"manual":null},"rent":{"initial":0,"revised":0,"manual":null},"expenses":{"initial":0,"revised":0,"manual":null},"savings":{"initial":0,"revised":0,"manual":null},"superContrib":{"initial":0,"revised":0,"manual":null},"etfInvest":{"initial":0,"revised":0,"manual":null},"wise":{"initial":0,"revised":0,"manual":null},"netWorth":{"initial":0,"revised":0,"manual":null},"liquid":{"initial":0,"revised":0,"manual":null},"miningDays":{"initial":0,"revised":0,"manual":null}},"history":[]},"2027":{"items":{"mining":{"initial":0,"revised":0,"manual":null},"music":{"initial":0,"revised":0,"manual":null},"rent":{"initial":0,"revised":0,"manual":null},"expenses":{"initial":0,"revised":0,"manual":null},"savings":{"initial":0,"revised":0,"manual":null},"superContrib":{"initial":0,"revised":0,"manual":null},"etfInvest":{"initial":0,"revised":0,"manual":null},"wise":{"initial":0,"revised":0,"manual":null},"netWorth":{"initial":0,"revised":0,"manual":null},"liquid":{"initial":0,"revised":0,"manual":null},"miningDays":{"initial":0,"revised":0,"manual":null}},"history":[]}},"fi":{"withdrawalPct":4,"returnPct":6,"taxPct":10,"includeReceivables":true,"includeOB":false,"sits":{"A":{"name":"A. Keep working full time","miningFactor":1,"music":0,"spending":0},"B":{"name":"B. Work 50%","miningFactor":0.5,"music":0,"spending":0},"C":{"name":"C. Stop working","miningFactor":0,"music":0,"spending":0},"D":{"name":"D. Live off investments","miningFactor":0,"music":0,"spending":0}}},"notes":[],"log":[],"labels":{"wise":"Savings account","amp":"High-interest savings","westpac":"Everyday account","n26":"Second bank account","emergency":"Emergency fund","etf":"ETF portfolio","super":"Superannuation","house":"Property","ob":"Private investment","gold":"Gold","tommy":"Money owed to me (1)","friend":"Money owed to me (2)"}};
function defaultState() { return JSON.parse(JSON.stringify(DEF_STATE)); }

// ===================== CORE =====================
const LS_KEY = 'wfshare_state', LS_UI = 'wfshare_ui';
const NOW = ymOf(new Date());
const TODAY = new Date().toISOString().slice(0, 10);
const CUR_YEAR = +NOW.slice(0, 4);
const MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SVG = p => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS = {
  overview: SVG('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  portfolio: SVG('<path d="M3 7h18v13H3z"/><path d="M8 7V4h8v3"/><path d="M3 12h18"/>'),
  analysis: SVG('<path d="M21 12a9 9 0 1 1-9-9v9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'),
  budget: SVG('<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M7 15h4"/>'),
  invest: SVG('<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  tools: SVG('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>'),
  settings: SVG('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  finger: SVG('<path d="M12 11v3a7 7 0 0 1-1 3.5"/><path d="M8.5 9.5A4 4 0 0 1 16 11v2a11 11 0 0 1-.8 4"/><path d="M5.5 13a7 7 0 0 1 .3-4.2A7 7 0 0 1 19 11v1.5"/><path d="M4 9a9 9 0 0 1 15.5-3"/><path d="M8 14.5a10 10 0 0 1-1.2 4"/>'),
  lock: SVG('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  eye: SVG('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: SVG('<path d="M17.9 17.9A10.1 10.1 0 0 1 12 20C5 20 1 12 1 12a18 18 0 0 1 5.1-5.9M9.9 4.2A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18 18 0 0 1-2.2 3.2M1 1l22 22"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/>'),
  sun: SVG('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  moon: SVG('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
};
const SECTIONS = [['overview', 'Overview'], ['portfolio', 'Portfolio'], ['analysis', 'Analysis'], ['budget', 'Budget'], ['invest', 'Invest'], ['tools', 'Tools']].map(([k, l]) => [k, l, ICONS[k]]);
const CAT_ICON = { cash: '💵', etf: '📈', super: '🏦', property: '🏡', private: '🏢', gold: '🪙', receivable: '🤝', other: '📦' };
const NF0 = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 0 });
const NF2 = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HID = () => S && S.settings && S.settings.hide;
const fmt = v => (v === null || v === undefined || isNaN(v)) ? '—' : HID() ? '$•••••' : (v < 0 ? '−$' : '$') + NF0.format(Math.abs(Math.round(v)));
const fmt2 = v => (v === null || v === undefined || isNaN(v)) ? '—' : HID() ? '$•••••' : (v < 0 ? '−$' : '$') + NF2.format(Math.abs(v));
const fmtS = v => (v === null || v === undefined || isNaN(v)) ? '—' : HID() ? '•••' : (v > 0 ? '+' : v < 0 ? '−' : '') + '$' + NF0.format(Math.abs(Math.round(v)));
const fmtK = v => { if (HID()) return '•••'; const a = Math.abs(v); return (v < 0 ? '−' : '') + '$' + (a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'k' : Math.round(a)); };
const pct = (v, d = 0) => (v === null || v === undefined || !isFinite(v)) ? '—' : (v * 100).toFixed(d) + '%';
const pctS = (v, d = 1) => (v === null || v === undefined || !isFinite(v)) ? '—' : (v > 0 ? '+' : '') + (v * 100).toFixed(d) + '%';
const ymL = ym => { if (!ym) return '—'; const [y, m] = ym.split('-'); return MN[+m - 1] + ' ' + y; };
const dL = d => { const x = new Date(d + 'T00:00:00'); return x.getDate() + ' ' + MN[x.getMonth()] + ' ' + x.getFullYear(); };
const esc = s => String(s === null || s === undefined ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const accLabel = k => (accounts(S).find(a => a.k === k) || { label: k }).label;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sgn = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';

function deepMerge(base, over) {
  if (Array.isArray(over)) return over;
  if (over && typeof over === 'object' && base && typeof base === 'object' && !Array.isArray(base)) { const r = Object.assign({}, base); Object.keys(over).forEach(k => r[k] = deepMerge(base[k], over[k])); return r; }
  return over === undefined ? base : over;
}
function migrate(obj) {
  obj = obj || {};
  const fromV1 = obj.v === 1;
  const s = deepMerge(defaultState(), obj); s._now = NOW; s.v = 2;
  if (!obj.targets && Array.isArray(obj.goals)) obj.goals.forEach(g => { s.targets[g.account] = { target: g.target, date: g.date }; });
  accounts(s).forEach(a => { if (!s.targets[a.k]) s.targets[a.k] = { target: null, date: '' }; });
  if (fromV1 && obj.plan && obj.plan.expensesAnnual && !obj.budget) { // rescale default budget split to the v1 expense plan
    const tot = s.budget.cats.reduce((a, c) => a + c.monthly, 0), want = obj.plan.expensesAnnual / 12;
    s.budget.cats.forEach(c => c.monthly = Math.round(c.monthly / tot * want));
  }
  if (!Object.keys(s.history || {}).length) {
    s.history = {};
    Object.keys(s.months || {}).sort().forEach(ym => { const a = s.months[ym].actual; if (a && a.netWorth !== undefined && a.netWorth !== null && a.netWorth !== '') s.history[ym + '-28'] = +a.netWorth; });
    s.history[s.balancesUpdated || TODAY] = Math.round(summary(balancesNow(s), s).total * 100) / 100;
  }
  return s;
}
function loadLocal() { try { const t = localStorage.getItem(LS_KEY); if (t) return migrate(JSON.parse(t)); } catch (e) { } return migrate({}); }
let S = loadLocal();
let UI = { sel: NOW, year: CUR_YEAR, qYear: CUR_YEAR + (+NOW.slice(5) >= 11 ? 1 : 0), aYear: CUR_YEAR, exportYear: CUR_YEAR, period: '1Y', nwMode: 'actual', open: {}, pTab: 'all' };
try { Object.assign(UI, JSON.parse(localStorage.getItem(LS_UI) || '{}')); } catch (e) { }
const saveUI = () => { try { localStorage.setItem(LS_UI, JSON.stringify(UI)); } catch (e) { } };
const serialize = () => JSON.stringify(S, (k, v) => k === '_now' ? undefined : v);

// ---------- persistence (private cloud per user + local copy) ----------
let cloud = { ref: null, timer: null, chain: Promise.resolve(), deb: null, readonly: false };
function setStatus(kind, txt) { document.querySelectorAll('.sync').forEach(el => { el.innerHTML = `<span class="dot ${kind}"></span><span>${txt}</span>`; }); cloud.lastStatus = [kind, txt]; }
function saveLocal() { try { localStorage.setItem(LS_KEY, serialize()); return true; } catch (e) { return false; } }
function recordHistory() { const t = summary(balancesNow(S), S).total; S.history[TODAY] = Math.round(t * 100) / 100; }
function commit(msg) {
  S.updatedAt = Date.now(); simCache.clear(); recordHistory();
  if (msg) logChange(msg);
  const okLocal = saveLocal();
  if (cloud.ref && !cloud.readonly) { setStatus('warn', 'Saving…'); clearTimeout(cloud.deb); cloud.deb = setTimeout(pushCloud, 900); }
  else setStatus(okLocal ? 'warn' : 'bad', okLocal ? 'Saved on this device' : 'Not saved — export a backup');
}
function pushCloud() {
  if (!cloud.ref) return;
  const payload = serialize(), at = S.updatedAt;
  if (payload.length > 240000) { setStatus('bad', 'Too large for cloud — export a backup'); return; }
  cloud.chain = cloud.chain.then(() => cloud.ref.set({ payload, updatedAt: at }))
    .then(() => setStatus('ok', 'Synced ' + new Date().toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' })))
    .catch(e => { if (e && e.code === 'invalid_argument') { cloud.readonly = true; setStatus('warn', 'Read-only — saved locally'); } else setStatus('warn', 'Cloud unavailable — saved locally'); });
}
async function initCloud() {
  if (!window.claude || !window.claude.use) { setStatus('warn', 'Local mode'); return; }
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) { setStatus('warn', 'Local mode'); return; }
    const id = await user.id(); if (!id) { setStatus('warn', 'Sign in to sync'); return; }
    cloud.ref = db.doc('data/users/' + id + '/state');
    setStatus('warn', 'Connecting…');
    cloud.timer = setTimeout(() => setStatus('warn', 'Cloud unreachable — saved locally'), 10000);
    cloud.ref.onSnapshot(snap => {
      if (!snap.metadata.fromCache) clearTimeout(cloud.timer);
      if (snap.exists) {
        const d = snap.data();
        if (d.updatedAt > (S.updatedAt || 0)) { try { S = migrate(JSON.parse(d.payload)); saveLocal(); simCache.clear(); render(true); } catch (e) { } }
        else if (d.updatedAt < S.updatedAt && !snap.metadata.hasPendingWrites && !snap.metadata.fromCache) pushCloud();
      } else if (S.updatedAt > 0 && !snap.metadata.fromCache) pushCloud();
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) setStatus('ok', 'Synced · private cloud');
    }, () => { clearTimeout(cloud.timer); cloud.ref = null; setStatus('warn', 'Cloud unavailable — saved locally'); });
  } catch (e) { setStatus('warn', 'Local mode'); }
}
let DL = null; (async () => { try { if (window.claude && claude.use) DL = await claude.use('downloads'); } catch (e) { } })();
function logChange(text) { S.log.unshift({ ts: new Date().toISOString().slice(0, 16).replace('T', ' '), text }); if (S.log.length > 400) S.log.length = 400; }

function getPath(o, p) { return p.split('.').reduce((a, k) => a == null ? undefined : a[k], o); }
function setPath(o, p, v) { const ks = p.split('.'); let a = o; for (let i = 0; i < ks.length - 1; i++) { if (a[ks[i]] == null || typeof a[ks[i]] !== 'object') a[ks[i]] = {}; a = a[ks[i]]; } a[ks[ks.length - 1]] = v; }

const simCache = new Map();
function sim(opts = {}) { const k = JSON.stringify(opts); if (!simCache.has(k)) simCache.set(k, simulate(S, Object.assign({ months: 240 }, opts))); return simCache.get(k); }
const curSc = () => S.settings.scenario || 'central';
const SCN = ['prudent', 'central', 'optimiste'];
const scLabel = k => ({ prudent: 'Conservative', central: 'Central', optimiste: 'Optimistic' })[k] || k;
const B = () => balancesNow(S), SUM = () => summary(balancesNow(S), S);
const accVal = k => k === 'etf' ? etfValue(S) : k.startsWith('c_') ? +((S.custom.find(c => 'c_' + c.id === k) || {}).value || 0) : (+S.balances[k] || 0);

// ---------- month helpers ----------
const monthsOfYear = y => Array.from({ length: 12 }, (_, i) => y + '-' + String(i + 1).padStart(2, '0'));
const M = ym => S.months[ym] || {};
const act = (ym, f) => actualOf(S, ym, f);
const INC = ['mining', 'music', 'rent', 'otherIncome'];
function incAct(ym) { const v = INC.map(f => act(ym, f)); return v.every(x => x === null) ? null : v.reduce((a, x) => a + (x || 0), 0); }
function incPlan(ym) { return INC.reduce((a, f) => a + planFor(S, ym, f), 0); }
function savAct(ym) { const i = incAct(ym), e = act(ym, 'expenses'); return (i === null && e === null) ? null : (i || 0) - (e || 0); }
function savPlan(ym) { return incPlan(ym) - planFor(S, ym, 'expenses') - propertyMonthlyCosts(S); }
function hasData(ym) { const m = S.months[ym]; if (!m) return false; return !!(m.comment || (m.actual && Object.entries(m.actual).some(([k, v]) => k === 'expCats' ? Object.values(v || {}).some(x => x !== null && x !== '') : v !== null && v !== '' && v !== undefined))); }
function sumAct(yms, f) { let n = 0, s = 0; yms.forEach(ym => { const v = f === 'savings' ? savAct(ym) : f === 'income' ? incAct(ym) : act(ym, f); if (v !== null) { n++; s += v; } }); return n ? s : null; }
function sumPlan(yms, f) { return yms.reduce((a, ym) => a + (f === 'savings' ? savPlan(ym) : f === 'income' ? incPlan(ym) : planFor(S, ym, f)), 0); }
function lastActualMonth() { for (let i = 0; i < 24; i++) { const ym = addM(NOW, -i); if (incAct(ym) !== null || act(ym, 'expenses') !== null) return ym; } return null; }

// ---------- history & performance ----------
function historyPoints() { return Object.entries(S.history || {}).map(([d, v]) => ({ d, v: +v })).sort((a, b) => a.d < b.d ? -1 : 1); }
function nwAt(daysAgo) {
  const target = new Date(Date.now() - daysAgo * 864e5).toISOString().slice(0, 10), pts = historyPoints();
  let best = null; pts.forEach(p => { if (p.d <= target) best = p; });
  return best;
}
function netWorthChange(days) {
  const now = SUM().total, pts = historyPoints(); if (!pts.length) return null;
  const ref = nwAt(days) || (pts[0].d < TODAY ? pts[0] : null);
  if (!ref) return null; return { abs: now - ref.v, rel: ref.v ? (now - ref.v) / Math.abs(ref.v) : null, since: ref.d };
}
function ytdChange() {
  const now = SUM().total, pts = historyPoints().filter(p => p.d >= CUR_YEAR + '-01-01');
  const prev = historyPoints().filter(p => p.d < CUR_YEAR + '-01-01').pop();
  const ref = prev || pts[0]; if (!ref) return null;
  return { abs: now - ref.v, rel: ref.v ? (now - ref.v) / Math.abs(ref.v) : null, since: ref.d };
}
const TX_TYPES = [['initial', 'Initial capital'], ['monthly', 'Monthly contribution'], ['exceptional', 'One-off contribution'], ['wise', 'Transfer from Savings'], ['receivable', 'Loan repaid / gold sale'], ['divReinv', 'Dividend reinvested'], ['divCash', 'Dividend paid out'], ['fee', 'Fees'], ['tax', 'Tax'], ['sale', 'Sale']];
const EXTERNAL = ['initial', 'monthly', 'exceptional', 'wise', 'receivable'];
function etfStats() {
  const tx = S.etf.tx, sum = t => tx.filter(x => x.type === t).reduce((a, x) => a + (+x.amount || 0), 0);
  const by = {}; TX_TYPES.forEach(([k]) => by[k] = sum(k));
  const cost = EXTERNAL.reduce((a, k) => a + by[k], 0) - by.sale;
  const value = etfValue(S), gain = value - cost;
  const first = tx.map(x => x.date).sort()[0] || NOW, yrs = Math.max(diffM(first, NOW) / 12, 0);
  const ann = yrs >= 1 && cost > 0 ? Math.pow(value / cost, 1 / yrs) - 1 : null;
  const divs12 = tx.filter(x => (x.type === 'divReinv' || x.type === 'divCash') && x.date >= addM(NOW, -11)).reduce((a, x) => a + +x.amount, 0);
  return { by, cost, value, gain, cum: cost ? gain / cost : null, ann, divs12 };
}
function perfRows() {
  const st = etfStats(), rows = [];
  rows.push({ k: 'etf', label: 'ETF portfolio', cat: 'etf', value: st.value, cost: st.cost });
  rows.push({ k: 'ob', label: 'Private investment', cat: 'private', value: S.balances.ob, cost: +S.ob.costBase || 0 });
  rows.push({ k: 'house', label: 'Property', cat: 'property', value: S.balances.house, cost: +S.costBasis.house || 0 });
  rows.push({ k: 'gold', label: 'Gold', cat: 'gold', value: S.balances.gold, cost: +S.costBasis.gold || 0 });
  (S.custom || []).filter(c => c.cost).forEach(c => rows.push({ k: 'c_' + c.id, label: c.name, cat: c.cat, value: +c.value, cost: +c.cost, custom: c.id }));
  rows.forEach(r => { r.gain = r.value - r.cost; r.rel = r.cost ? r.gain / r.cost : null; });
  return rows;
}
function passiveIncome() {
  const rentNet = S.property.rentMonthly * (1 - S.property.vacancyPct / 100) - propertyMonthlyCosts(S);
  const divs = etfStats().divs12 / 12;
  const cash = SUM().cash, interest = cash * (S.scenarios.central.cashRate / 100) / 12;
  return { rentNet, divs, interest, total: rentNet + divs + interest };
}

// ---------- goals ----------
const ANNUAL_KEYS = [
  ['mining', 'Annual main income', 'min'], ['music', 'Annual side income', 'min'], ['rent', 'Rental income', 'min'],
  ['expenses', 'Maximum expenses', 'max'], ['savings', 'Total savings', 'min'], ['superContrib', 'Super contributions', 'min'],
  ['etfInvest', 'ETF investments', 'min'], ['wise', 'Savings balance (year end)', 'min'], ['netWorth', 'Total net worth', 'min'],
  ['liquid', 'Liquid net worth', 'min'], ['miningDays', 'Days worked', 'min']];
function lastSnap(yms, key) { for (let i = yms.length - 1; i >= 0; i--) { const m = S.months[yms[i]]; if (m && m.actual && m.actual.snap) { const sn = m.actual.snap; if (key === 'netWorth') return m.actual.netWorth != null ? +m.actual.netWorth : summary(sn, S).total; if (key === 'liquid') return summary(sn, S).cash; return sn[key]; } } return null; }
function annualAuto(year, key) {
  const yms = monthsOfYear(year);
  if (['wise', 'netWorth', 'liquid'].includes(key)) { if (+year === CUR_YEAR) { const s = SUM(); return key === 'wise' ? S.balances.wise : key === 'liquid' ? s.cash : s.total; } return lastSnap(yms, key); }
  return sumAct(yms, key);
}
function annualActual(year, key) { const it = S.annual[year] && S.annual[year].items[key]; if (it && it.manual !== null && it.manual !== '' && it.manual !== undefined) return +it.manual; return annualAuto(year, key); }
const QSTAT = { todo: 'To do', progress: 'In progress', done: 'Achieved', over: 'Exceeded', fail: 'Missed' };
function qStatus(g) {
  if (g.status && g.status !== 'auto') return g.status;
  const a = +g.achieved || 0, t = +g.target || 0, past = g.deadline && g.deadline < TODAY;
  if (g.dir === 'max') { if (a > t) return 'fail'; if (past) return 'done'; return a > 0 ? 'progress' : 'todo'; }
  if (t > 0 && a >= t * 1.1) return 'over'; if (a >= t && t > 0) return 'done'; if (past) return 'fail'; return a > 0 ? 'progress' : 'todo';
}
const statChip = s => `<span class="chip ${({ done: 'ok', over: 'ok', fail: 'bad', progress: 'ac', todo: '' })[s]}">${QSTAT[s]}</span>`;
const qProgress = g => { const t = +g.target || 0; return t ? (+g.achieved || 0) / t : 0; };
const qMonths = (y, q) => [1, 2, 3].map(i => y + '-' + String((q - 1) * 3 + i).padStart(2, '0'));
function targetList() {
  const rows = sim({ scenario: curSc() });
  return accounts(S).map(a => ({ a, t: S.targets[a.k] || {} })).filter(x => +x.t.target > 0).map(x => {
    const cur = accVal(x.a.k), tg = +x.t.target, r = x.t.date && x.t.date > NOW ? rows.find(z => z.ym === x.t.date) : null;
    const proj = r ? r[x.a.k] : null, p = cur / tg;
    const st = p >= 1 ? ['ok', 'Reached'] : p >= .8 ? ['ok', 'Almost there'] : x.t.date && x.t.date < NOW ? ['bad', 'Overdue'] : proj !== null && proj >= tg ? ['ac', 'On track'] : proj !== null ? ['warn', 'Behind plan'] : ['', 'In progress'];
    return Object.assign(x, { cur, tg, p, proj, st });
  }).sort((u, v) => v.p - u.p);
}

// ---------- alerts ----------
function computeAlerts() {
  const out = [], prev = addM(NOW, -1);
  [prev, NOW].forEach(ym => {
    const e = act(ym, 'expenses'); if (e !== null) { const p = planFor(S, ym, 'expenses'); if (e > p) out.push(['bad', `${ymL(ym)} spending is over budget: ${fmt(e)} vs ${fmt(p)} (+${fmt(e - p)}).`]); }
    const i = incAct(ym), s = savAct(ym);
    if (i && s !== null && s / i < S.settings.minSavingsRatePct / 100) out.push(['warn', `${ymL(ym)} savings rate is ${pct(s / i)} (alert below ${S.settings.minSavingsRatePct}%).`]);
    const ac = (M(ym).actual || {}).expCats || {};
    S.budget.cats.forEach(c => { const v = ac[c.k]; if (v !== undefined && v !== null && v !== '' && +v > c.monthly * 1.1 && ym === NOW) out.push(['warn', `${c.label} is ${pct(+v / c.monthly)} of its budget this month.`]); });
  });
  const W = S.wise, trig = W.threshold + W.reserve;
  if (W.enabled && S.balances.wise >= trig * S.settings.wiseAlertPct / 100) out.push(['info', `Savings is at ${fmt(S.balances.wise)} — ${pct(S.balances.wise / trig)} of the ${fmt(trig)} transfer threshold.`]);
  const nxt = sim({ scenario: curSc() }).find(r => r.transfers.length);
  if (nxt && diffM(NOW, nxt.ym) <= 3) out.push(['info', `Savings → ETF transfer expected in ${ymL(nxt.ym)} (simulated).`]);
  (S.moves || []).filter(m => !m.done && m.date < NOW).forEach(m => out.push(['warn', `Overdue: "${m.label}" was expected in ${ymL(m.date)}.`]));
  const [y, mo] = NOW.split('-').map(Number), q = Math.floor((mo - 1) / 3) + 1;
  const qS = new Date(y, (q - 1) * 3, 1), qE = new Date(y, q * 3, 0), el = clamp((Date.now() - qS) / (qE - qS), 0, 1);
  S.qgoals.filter(g => g.year === y && g.q === q).forEach(g => { const st = qStatus(g), p = qProgress(g); if (g.dir !== 'max' && (st === 'todo' || st === 'progress') && p < el - 0.2) out.push(['warn', `Quarterly goal at risk: "${g.title}" at ${pct(p)} with ${pct(el)} of the quarter gone.`]); });
  const def = sim({ scenario: curSc() }).slice(1, 13).find(r => r.deficit > 0);
  if (def) out.push(['bad', `Projected cash shortfall in ${ymL(def.ym)} — adjust spending or planned savings.`]);
  const cc = S.superP.employerAnnual + S.superP.personalCCAnnual;
  if (cc > S.superP.ccCap) out.push(['bad', `Planned concessional super contributions exceed the ${fmt(S.superP.ccCap)} cap.`]);
  else if (cc > S.superP.ccCap * 0.95) out.push(['warn', `Concessional super contributions (${fmt(cc)}) are close to the ${fmt(S.superP.ccCap)} cap.`]);
  const s = SUM(), top = accounts(S).map(a => [a, accVal(a.k)]).sort((u, v) => v[1] - u[1])[0];
  if (top && s.gross && top[1] / s.gross > 0.4) out.push(['info', `${top[0].label} is ${pct(top[1] / s.gross)} of your assets — high concentration.`]);
  return out;
}

// ---------- charts ----------
let charts = [];
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const PAL = () => ['--c1', '--c2', '--c3', '--c4', '--c5', '--c6', '--c7', '--c8'].map(css);
const CAT_COLOR = () => { const P = PAL(); return { cash: P[0], etf: P[1], super: P[2], property: P[3], private: P[4], gold: P[6], receivable: P[5], other: P[7] }; };
function mk(id, type, data, extra = {}) {
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  const mu = css('--mu'), line = css('--line');
  const opt = {
    responsive: true, maintainAspectRatio: false, animation: { duration: 350 }, interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: extra.legend !== false, labels: { color: mu, boxWidth: 10, boxHeight: 10, usePointStyle: true, font: { size: 11 } } },
      tooltip: { backgroundColor: css('--card2'), borderColor: line, borderWidth: 1, titleColor: css('--tx'), bodyColor: css('--tx'), padding: 10, cornerRadius: 10, callbacks: { label: c => `${c.dataset.label}: ${extra.pctAxis ? pct(c.parsed.y ?? c.parsed.x, 0) : fmt(c.parsed.y ?? c.parsed.x)}` } } },
    scales: type === 'doughnut' ? {} : {
      x: { ticks: { color: mu, maxRotation: 0, autoSkip: true, maxTicksLimit: 8, font: { size: 10 } }, grid: { display: false }, border: { display: false }, stacked: !!extra.stacked },
      y: { ticks: { color: mu, callback: v => extra.pctAxis ? Math.round(v * 100) + '%' : fmtK(v), font: { size: 10 }, maxTicksLimit: 6 }, grid: { color: line + '66' }, border: { display: false }, stacked: !!extra.stacked }
    }
  };
  if (type === 'doughnut') { opt.plugins.tooltip.callbacks.label = c => `${c.label}: ${fmt(c.parsed)}`; opt.cutout = '74%'; opt.plugins.legend.display = false; delete opt.interaction; }
  if (extra.horizontal) { opt.indexAxis = 'y'; opt.scales.x.ticks.callback = v => Math.round(v * 100) + '%'; opt.scales.x.grid = { color: line + '66' }; opt.scales.y.grid = { display: false }; opt.scales.y.ticks.callback = function (v) { const l = this.getLabelForValue(v); return l.length > 26 ? l.slice(0, 25) + '…' : l; }; opt.plugins.tooltip.callbacks.label = c => pct(c.parsed.x); }
  if (extra.opt) extra.opt(opt);
  const ch = new Chart(el, { type, data, options: opt, plugins: extra.plugins || [] }); charts.push(ch); return ch;
}
const ds = (label, data, color, o = {}) => Object.assign({ label, data, borderColor: color, backgroundColor: o.fill && !o.backgroundColor ? fillGrad(color) : color, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: .3, spanGaps: true }, o);
const fillGrad = (color) => (ctx) => { const c = ctx.chart, a = c.chartArea; if (!a) return color + '22'; const gr = c.ctx.createLinearGradient(0, a.top, 0, a.bottom); gr.addColorStop(0, color + '55'); gr.addColorStop(1, color + '00'); return gr; };
const yearLabels = rows => rows.map(r => r.ym.endsWith('-01') || r.i === 0 ? r.ym.slice(0, 4) : ymL(r.ym));

// ---------- UI helpers ----------
const num = (p, v, cls = '', extra = '') => `<input type="number" step="any" inputmode="decimal" data-p="${p}" data-t="num" value="${v === null || v === undefined ? '' : Math.round(v * 100) / 100}" class="${cls}" ${extra}>`;
const txt = (p, v, cls = '', extra = '') => `<input type="text" data-p="${p}" value="${esc(v)}" class="${cls}" ${extra}>`;
const chk = (p, v) => `<input type="checkbox" data-p="${p}" data-t="bool" ${v ? 'checked' : ''}>`;
const sel = (p, v, opts, extra = '') => `<select data-p="${p}" ${extra}>${opts.map(([k, l]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const bar = (p, color, h = 6) => `<div class="bar" style="height:${h}px"><i style="width:${clamp(p * 100, 0, 100)}%;background:${color || (p >= 1 ? 'var(--pos)' : 'var(--grad)')}"></i></div>`;
const card = (title, body, right = '', cls = '') => `<section class="card ${cls}">${title ? `<div class="hd"><h2>${title}</h2><div class="r">${right}</div></div>` : ''}${body}</section>`;
const kpi = (l, v, s = '', cls = '') => `<div class="kpi ${cls}"><div class="l">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;
const delta = (abs, rel, label = '') => abs === null || abs === undefined ? '<span class="mu">—</span>' : `<span class="delta ${sgn(abs)}">${abs > 0 ? '▲' : abs < 0 ? '▼' : '•'} ${fmtS(abs)}${rel !== null && rel !== undefined ? ' (' + pctS(rel) + ')' : ''}</span>${label ? ` <span class="mu">${label}</span>` : ''}`;
const tabs = (base, list, cur) => `<div class="tabs">${list.map(([k, l]) => `<a href="#${base}${k === list[0][0] ? '' : '-' + k}" class="${cur === k ? 'on' : ''}">${l}</a>`).join('')}</div>`;
const seg = (key, list, cur) => `<div class="seg">${list.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-a="setUI" data-k="${key}" data-x="${k}">${l}</button>`).join('')}</div>`;
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2600); }
function modal(html) { document.getElementById('modalRoot').innerHTML = `<div class="modal" data-a="closeModalBg"><div class="box">${html}</div></div>`; }
function closeModal() { document.getElementById('modalRoot').innerHTML = ''; }
const yearOpts = (from = 2026, to = 2046) => Array.from({ length: to - from + 1 }, (_, i) => [from + i, from + i]);
const catOpts = () => CAT_ORDER.map(c => [c, CATS[c]]);

// ===================== OVERVIEW & PORTFOLIO =====================
const V = {};
const PERIODS = [['1M', '1M', 1], ['3M', '3M', 3], ['6M', '6M', 6], ['1Y', '1Y', 12], ['3Y', '3Y', 36], ['5Y', '5Y', 60], ['ALL', 'All', 240]];

V.overview = () => {
  const b = B(), s = SUM();
  const mch = netWorthChange(30), ytd = ytdChange(), pf = perfRows(), pi = passiveIncome();
  const invGain = pf.reduce((a, r) => a + r.gain, 0), invCost = pf.reduce((a, r) => a + r.cost, 0);
  const lm = lastActualMonth();
  const lmI = lm && incAct(lm) ? lm : null; const sr = lmI ? savAct(lmI) / incAct(lmI) : (incPlan(NOW) ? savPlan(NOW) / incPlan(NOW) : null);
  const alerts = computeAlerts(), tl = targetList();
  const catRows = CAT_ORDER.filter(c => s[c] > 0).map(c => [c, s[c]]);
  const html = `
  <div class="hero card">
    <div class="hero-l">
      <div class="l">Net worth</div>
      <div class="big">${fmt(s.total)}</div>
      <div class="row" style="gap:14px">${delta(mch && mch.abs, mch && mch.rel, mch ? 'since ' + dL(mch.since) : '')}${ytd ? `<span class="mu sm">YTD ${pctS(ytd.rel)}</span>` : ''}</div>
    </div>
    <div class="hero-r">
      <div class="row" style="justify-content:flex-end;gap:8px">${seg('nwMode', [['actual', 'Actual'], ['proj', 'Projected']], UI.nwMode)}${seg('period', PERIODS.map(p => [p[0], p[1]]), UI.period)}</div>
    </div>
    <div class="chart xl" style="grid-column:1/-1"><canvas id="cNW"></canvas></div>
    ${UI.nwMode === 'actual' && historyPoints().length < 3 ? '<div class="note" style="grid-column:1/-1">Your history builds up automatically each time you update a balance (and from monthly snapshots in Budget). Switch to <b>Projected</b> to see the future.</div>' : ''}
  </div>
  <div style="margin-top:16px">${weeklyCard()}</div>
  <div class="kgrid">
    ${kpi('Gross assets', fmt(s.gross))}
    ${kpi('Liabilities', fmt(s.debt), (S.liabilities || []).length ? S.liabilities.length + ' loan(s)' : 'No debt')}
    ${kpi('Liquid assets', fmt(s.liquid), 'Cash & savings')}
    ${kpi('Invested assets', fmt(s.invested), 'ETFs, super, Private inv., gold')}
    ${kpi('Monthly change', mch ? `<span class="${sgn(mch.abs)}">${fmtS(mch.abs)}</span>` : '—', mch ? pctS(mch.rel) + ' · since ' + dL(mch.since) : 'Needs a month of history')}
    ${kpi('Year-to-date', ytd ? `<span class="${sgn(ytd.abs)}">${fmtS(ytd.abs)}</span>` : '—', ytd ? pctS(ytd.rel) + ' · since ' + dL(ytd.since) : '—')}
    ${kpi('Investment performance', `<span class="${sgn(invGain)}">${fmtS(invGain)}</span>`, invCost ? pctS(invGain / invCost) + ' on ' + fmt(invCost) + ' invested' : 'Add cost bases in Analysis')}
    ${kpi('Passive income', fmt(pi.total) + '<span class="unit">/mo</span>', `Rent ${fmt(pi.rentNet)} · dividends ${fmt(pi.divs)} · interest ${fmt(pi.interest)}`)}
    ${kpi('Savings rate', pct(sr), lmI ? 'Actual, ' + ymL(lmI) : 'Planned, ' + ymL(NOW))}
    ${kpi('Accessible capital', fmt(s.accessible), 'Cash + ETFs + gold')}
  </div>
  <div class="grid g2">
    ${card('Asset allocation', `<div class="alloc"><div class="chart donut"><canvas id="cAlloc"></canvas><div class="dc"><div class="mu sm">Gross assets</div><div class="b" style="font-size:20px">${fmt(s.gross)}</div></div></div>
      <div class="legend">${catRows.map(([c, v]) => `<button class="lg" data-a="toggleSlice" data-x="${c}"><span class="sw" style="background:${CAT_COLOR()[c]}"></span><span>${CATS[c]}</span><span class="sp"></span><span class="b">${fmt(v)}</span><span class="mu sm" style="width:42px;text-align:right;flex:none">${pct(v / s.gross, 1)}</span></button>`).join('')}</div></div>`, '<a class="link" href="#portfolio">Portfolio →</a>')}
    ${card('Goals', tl.length ? goalMini(tl) : '<div class="mu">No account goals yet.</div>', '<a class="link" href="#tools">All goals →</a>')}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Top assets', `<div class="list">${accounts(S).map(a => [a, accVal(a.k)]).filter(x => x[1]).sort((u, v) => v[1] - u[1]).slice(0, 6).map(([a, v]) => `<div class="li"><span class="ic">${CAT_ICON[a.cat]}</span><div><div class="b">${esc(a.label)}</div><div class="sm mu">${CATS[a.cat]}</div></div><span class="sp"></span><div style="text-align:right"><div class="b">${fmt(v)}</div><div class="sm mu">${pct(v / s.gross, 1)}</div></div></div>`).join('')}</div>`)}
    ${card('Insights & alerts', alerts.length ? alerts.map(([k, t]) => `<div class="alert ${k}">${t}</div>`).join('') : '<div class="alert ok">Nothing to flag.</div>')}
  </div>`;
  const after = () => {
    nwChart('cNW');
    const C = CAT_COLOR();
    window._alloc = mk('cAlloc', 'doughnut', { labels: catRows.map(([c]) => CATS[c]), datasets: [{ data: catRows.map(([, v]) => v), backgroundColor: catRows.map(([c]) => C[c]), borderColor: css('--card'), borderWidth: 3, hoverOffset: 6 }] });
    window._allocKeys = catRows.map(([c]) => c);
  };
  return { html, after };
};
function goalMini(tl) {
  const totT = tl.reduce((a, x) => a + x.tg, 0), totC = tl.reduce((a, x) => a + Math.min(x.cur, x.tg), 0), ov = totC / totT;
  return `<div class="row" style="gap:16px;margin-bottom:12px"><div class="ring" style="--p:${ov * 360}deg"><div><b>${pct(ov)}</b><span>overall</span></div></div><div><div class="b">${fmt(totC)} of ${fmt(totT)}</div><div class="sm mu">${tl.filter(x => x.p >= 1).length} of ${tl.length} reached</div></div></div>
  ${tl.slice(0, 5).map(x => `<div class="gl"><div class="row"><span>${esc(x.a.label)}</span><span class="chip ${x.st[0]}">${x.st[1]}</span><span class="sp"></span><span class="b">${pct(x.p)}</span></div>${bar(x.p)}<div class="sm mu">${fmt(x.cur)} / ${fmt(x.tg)}${x.t.date ? ' · by ' + ymL(x.t.date) : ''}</div></div>`).join('')}`;
}
function nwChart(id) {
  const P = PAL(), months = (PERIODS.find(p => p[0] === UI.period) || PERIODS[3])[2];
  if (UI.nwMode === 'proj') {
    const n = Math.max(months, 1), rows = sim({ scenario: 'central' }).slice(0, n + 1), rp = sim({ scenario: 'prudent' }).slice(0, n + 1), ro = sim({ scenario: 'optimiste' }).slice(0, n + 1);
    mk(id, 'line', { labels: rows.map(r => ymL(r.ym)), datasets: [
      ds('Central', rows.map(r => r.total), P[0], { fill: true, backgroundColor: fillGrad(P[0]) }),
      ds('Conservative', rp.map(r => r.total), P[2], { borderDash: [5, 4], borderWidth: 1.5 }),
      ds('Optimistic', ro.map(r => r.total), P[1], { borderDash: [5, 4], borderWidth: 1.5 }),
    ] });
  } else {
    const from = new Date(); from.setMonth(from.getMonth() - months); const f = from.toISOString().slice(0, 10);
    let pts = historyPoints().filter(p => UI.period === 'ALL' || p.d >= f);
    if (!pts.length || pts[pts.length - 1].d !== TODAY) pts.push({ d: TODAY, v: SUM().total });
    mk(id, 'line', { labels: pts.map(p => dL(p.d)), datasets: [ds('Net worth', pts.map(p => p.v), P[0], { fill: true, backgroundColor: fillGrad(P[0]), pointRadius: pts.length < 20 ? 3 : 0 })] }, { legend: false });
  }
}

// ---------- PORTFOLIO ----------
V.portfolio = (tab) => {
  tab = tab || 'all';
  const T = tabs('portfolio', [['all', 'All assets'], ['property', 'Real estate'], ['private', 'Private equity'], ['debts', 'Liabilities']], tab);
  const s = SUM();
  const head = `<div class="ph"><div><div class="l">Gross assets</div><div class="big2">${fmt(s.gross)}</div><div class="sm mu">Net worth ${fmt(s.total)} · liabilities ${fmt(s.debt)}</div></div><div class="r"><button class="pri" data-a="addAsset">+ Add asset</button><button data-a="addDebt">+ Add liability</button></div></div>`;
  let body = '', after = () => { };
  if (tab === 'all') {
    body = CAT_ORDER.filter(c => accounts(S).some(a => a.cat === c)).map(c => {
      const list = accounts(S).filter(a => a.cat === c), tot = s[c], open = UI.open[c] !== false;
      return `<section class="card grp"><button class="gh" data-a="toggleGrp" data-x="${c}"><span class="ic">${CAT_ICON[c]}</span><span class="b">${CATS[c]}</span><span class="mu sm">${list.length}</span><span class="sp"></span><span class="b">${fmt(tot)}</span><span class="mu sm" style="width:52px;text-align:right">${pct(s.gross ? tot / s.gross : 0, 1)}</span><span class="mu">${open ? '▾' : '▸'}</span></button>
      ${open ? `<div class="rows">${list.map(a => assetRow(a)).join('')}</div>` : ''}</section>`;
    }).join('') + card('Planned movements', movesBlock(), '<button data-a="addMove">+ Movement</button>');
    body += `<div class="row" style="margin-top:8px"><span class="sm mu">Balances last updated</span><input type="date" data-p="balancesUpdated" value="${esc(S.balancesUpdated)}"></div>`;
  } else if (tab === 'property') {
    const p = S.property, rent = p.rentMonthly * 12, eff = rent * (1 - p.vacancyPct / 100), costs = (+p.maintenanceAnnual || 0) + (+p.taxesAnnual || 0) + (+p.otherAnnual || 0), val = S.balances.house, netInc = eff - costs;
    const allM = Object.keys(S.months).sort();
    body = `<div class="kgrid k4">${kpi('Estimated value', fmt(val), 'Bought for ' + fmt(S.costBasis.house))}${kpi('Gross yield', pct(rent / val, 1), fmt(rent) + ' / yr')}${kpi('Net yield', pct(netInc / val, 1), fmt(netInc) + ' / yr after costs')}${kpi('Rent received (logged)', fmt(sumAct(allM, 'rent')), 'Invested in ETFs: ' + fmt(sumAct(allM, 'etfInvest')))}</div>
    <div class="grid g2">${card('Property details', `<div class="form">
      <label>Estimated value${num('balances.house', val)}</label><label>Purchase price (cost base)${num('costBasis.house', S.costBasis.house)}</label>
      <label>Monthly rent${num('property.rentMonthly', p.rentMonthly)}</label><label>Vacancy (%)${num('property.vacancyPct', p.vacancyPct)}</label>
      <label>Maintenance / yr${num('property.maintenanceAnnual', p.maintenanceAnnual)}</label><label>Taxes & charges / yr${num('property.taxesAnnual', p.taxesAnnual)}</label><label>Other costs / yr${num('property.otherAnnual', p.otherAnnual)}</label></div>
      <div class="note">Value growth follows your scenario assumption (central ${S.scenarios.central.propertyGrowth}%/yr). Costs are deducted from cash flow in projections.</div>`)}
      ${card('Rent this year', '<div class="chart"><canvas id="cRent"></canvas></div>')}</div>`;
    after = () => { const P = PAL(), yms = monthsOfYear(CUR_YEAR); mk('cRent', 'bar', { labels: MN, datasets: [ds('Planned', yms.map(x => planFor(S, x, 'rent')), P[1] + '55', { borderRadius: 4 }), ds('Received', yms.map(x => act(x, 'rent')), P[0], { borderRadius: 4 })] }); };
  } else if (tab === 'private') {
    const O = S.ob, r = obRealizable(S), rates = [-10, 0, 5, 10, 15, 20], val = S.balances.ob;
    body = `<div class="kgrid k4">${kpi('Paper value', fmt(val), 'Latest valuation ' + ymL(obLatest(S).date))}${kpi('After dilution', fmt(r.afterDil))}${kpi('Gross sale proceeds', fmt(r.gross), `${O.salePct}% sold, ${O.liquidityDiscountPct}% discount`)}${kpi('Net cash after tax', fmt(r.net), 'Tax ≈ ' + fmt(r.tax))}</div>
    <div class="grid g2">${card('Sale assumptions', `<div class="form"><label>Current value${num('balances.ob', val)}</label><label>Dilution (%)${num('ob.dilutionPct', O.dilutionPct)}</label><label>Liquidity discount (%)${num('ob.liquidityDiscountPct', O.liquidityDiscountPct)}</label><label>Share sold (%)${num('ob.salePct', O.salePct)}</label><label>Cost base${num('ob.costBase', O.costBase)}</label><label>Effective tax on gain (%)${num('ob.cgtRatePct', O.cgtRatePct)}</label></div><div class="note">Paper value ≠ cash. CGT depends on your residency, holding period and marginal rate — check the rate with an accountant.</div>`)}
      ${card('Valuation history', `<div class="tw"><table><tr><th>Month</th><th class="n">Value</th><th>Note</th><th></th></tr>${O.valuations.map((v, i) => `<tr><td><input type="month" data-p="ob.valuations.${i}.date" value="${v.date}"></td><td class="n">${num(`ob.valuations.${i}.value`, v.value)}</td><td>${txt(`ob.valuations.${i}.note`, v.note)}</td><td><button class="ghost" data-a="delVal" data-x="${i}">✕</button></td></tr>`).join('')}</table></div>
        <div class="row" style="margin-top:10px"><input type="month" id="valDate" value="${NOW}"><input type="number" id="valAmt" placeholder="Value"><input type="text" id="valNote" placeholder="Source"><button class="pri" data-a="addVal">Add</button></div>`)}</div>
    ${card('Growth scenarios (20 years)', `<div class="chart"><canvas id="cOB"></canvas></div><div class="tw"><table><tr><th>Growth</th>${[5, 10, 15, 20].map(y => `<th class="n">${y} yrs</th>`).join('')}</tr>${rates.map(rt => `<tr><td>${rt}%/yr</td>${[5, 10, 15, 20].map(y => `<td class="n">${fmt(val * Math.pow(1 + rt / 100, y))}</td>`).join('')}</tr>`).join('')}</table></div>`)}`;
    after = () => { const yrs = Array.from({ length: 21 }, (_, i) => i); mk('cOB', 'line', { labels: yrs.map(y => (CUR_YEAR + y) + ''), datasets: rates.map((rt, i) => ds(rt + '%', yrs.map(y => val * Math.pow(1 + rt / 100, y)), PAL()[i])) }); };
  } else {
    const L = S.liabilities || [];
    body = L.length ? `<div class="grid g2">${L.map((l, i) => { const po = loanPayoff({ balance: +l.balance, ratePct: +l.ratePct, payment: +l.payment }); return card(`<input type="text" data-p="liabilities.${i}.name" value="${esc(l.name)}" class="tin">`, `<div class="form"><label>Balance owed${num(`liabilities.${i}.balance`, l.balance)}</label><label>Interest rate (%)${num(`liabilities.${i}.ratePct`, l.ratePct)}</label><label>Monthly repayment${num(`liabilities.${i}.payment`, l.payment)}</label><label>Type${sel(`liabilities.${i}.kind`, l.kind || 'loan', [['loan', 'Personal loan'], ['mortgage', 'Mortgage'], ['card', 'Credit card'], ['other', 'Other']])}</label></div>
      <div class="note">${po.months === null ? '<span class="neg">Repayment doesn\'t cover the interest — the debt grows.</span>' : `Paid off in <b>${po.months} months</b> (${ymL(addM(NOW, po.months))}) · total interest ${fmt(po.interest)}.`}</div>`, `<button class="ghost" data-a="delDebt" data-x="${i}">✕</button>`); }).join('')}</div>`
      : card('', '<div class="empty"><div style="font-size:30px">✨</div><div class="b">No liabilities</div><div class="mu sm">You\'re debt-free. Add a loan, mortgage or card balance if that changes — repayments come out of your cash flow in projections.</div><button class="pri" data-a="addDebt">+ Add liability</button></div>');
  }
  return { html: `<h1>Portfolio</h1>${T}${head}${body}`, after };
};
function assetRow(a) {
  const v = accVal(a.k), s = SUM(), tg = S.targets[a.k] && +S.targets[a.k].target;
  let input;
  if (a.k === 'etf') input = num('_etfTotal', v, 'amt');
  else if (a.custom) { const i = S.custom.findIndex(c => 'c_' + c.id === a.k); input = num(`custom.${i}.value`, v, 'amt'); }
  else input = num('balances.' + a.k, S.balances[a.k], 'amt');
  const extra = a.k === 'etf' ? '<a class="link sm" href="#invest">Manage ETFs →</a>' : a.k === 'house' ? '<a class="link sm" href="#portfolio-property">Details →</a>' : a.k === 'ob' ? '<a class="link sm" href="#portfolio-private">Details →</a>' : a.k === 'super' ? '<a class="link sm" href="#invest-super">Details →</a>' : '';
  return `<div class="arow"><div class="an"><div class="b">${esc(a.label)}${a.custom ? '' : ` <button class="ghost sm" title="Rename" data-a="renameAcc" data-x="${a.k}">✎</button>`}</div><div class="sm mu">${esc(a.inst)}${tg ? ` · goal ${fmt(tg)} (${pct(v / tg)})` : ''} ${extra}</div></div><div class="ar">${input}<span class="mu sm" style="width:46px;text-align:right">${pct(s.gross ? v / s.gross : 0, 1)}</span>${a.custom ? `<button class="ghost" data-a="delAsset" data-x="${a.k.slice(2)}">✕</button>` : '<span style="width:26px"></span>'}</div></div>`;
}
function movesBlock() {
  const opts = accounts(S).map(a => [a.k, a.label]);
  return `<div class="tw"><table><tr><th>Label</th><th>From</th><th>To</th><th class="n">Amount</th><th>Expected</th><th>All</th><th>Status</th><th></th></tr>
  ${S.moves.map((m, i) => `<tr><td>${txt(`moves.${i}.label`, m.label, 'w')}</td><td>${sel(`moves.${i}.from`, m.from, opts)}</td><td>${sel(`moves.${i}.to`, m.to, opts)}</td><td class="n">${num(`moves.${i}.amount`, m.amount, 'sm')}</td><td><input type="month" data-p="moves.${i}.date" value="${m.date}"></td><td>${chk(`moves.${i}.all`, m.all)}</td>
  <td>${m.done ? `<span class="chip ok">Done</span>` : (m.date < NOW ? '<span class="chip bad">Overdue</span>' : '<span class="chip">Planned</span>')}</td>
  <td class="n">${m.done ? '' : `<button data-a="doMove" data-x="${i}">Mark done</button>`}<button class="ghost" data-a="delMove" data-x="${i}">✕</button></td></tr>`).join('')}</table></div>
  <div class="note">Movements are transfers between your accounts — never income. "Mark done" moves the money and leaves net worth unchanged.</div>`;
}

// ===================== ANALYSIS & BUDGET =====================
V.analysis = () => {
  const s = SUM(), pf = perfRows(), C = CAT_COLOR();
  const tg = pf.reduce((a, r) => a + r.gain, 0), tc = pf.reduce((a, r) => a + r.cost, 0);
  const cats = CAT_ORDER.filter(c => s[c] > 0 || (S.targetAlloc[c] || 0) > 0);
  const tSum = CAT_ORDER.reduce((a, c) => a + (+S.targetAlloc[c] || 0), 0);
  const ladder = [['Immediate', 'Cash & savings', s.cash, C.cash], ['Days', 'ETFs, gold', s.etf + s.gold + s.other, C.etf], ['Months', 'Loans owed, property sale', s.receivable + s.property, C.property], ['Locked', `Super (age ${S.superP.preservationAge})`, s.super, C.super], ['Illiquid', 'Private equity', s.private, C.private]];
  const top = accounts(S).map(a => [a, accVal(a.k)]).sort((u, v) => v[1] - u[1]);
  const top1 = top[0] ? top[0][1] / s.gross : 0, top3 = top.slice(0, 3).reduce((a, x) => a + x[1], 0) / s.gross;
  const hhi = CAT_ORDER.reduce((a, c) => a + Math.pow(s[c] / s.gross, 2), 0), divScore = Math.round((1 - hhi) / (1 - 1 / CAT_ORDER.length) * 100);
  const last12 = Array.from({ length: 12 }, (_, i) => addM(NOW, i - 11));
  const html = `<h1>Analysis</h1><div class="sub">Performance, diversification, liquidity and cash-flow trends across everything you own.</div>
  <div class="kgrid k4">${kpi('Total unrealised gain', `<span class="${sgn(tg)}">${fmtS(tg)}</span>`, tc ? pctS(tg / tc) + ' on cost' : '—')}${kpi('Diversification score', divScore + '<span class="unit">/100</span>', divScore >= 80 && top1 < .35 ? 'Well spread' : top1 >= .4 ? 'Concentrated in one asset' : 'Moderate')}${kpi('Largest position', pct(top1), top[0] ? esc(top[0][0].label) : '—')}${kpi('Top 3 positions', pct(top3), 'of gross assets')}</div>
  <div class="grid g2">
    ${card('Performance by asset', `<div class="tw"><table><tr><th>Asset</th><th class="n">Value</th><th class="n">Cost base</th><th class="n">Gain</th><th class="n">Return</th></tr>
      ${pf.map(r => `<tr><td><span class="sw" style="background:${C[r.cat]}"></span>${esc(r.label)}</td><td class="n">${fmt(r.value)}</td><td class="n">${r.k === 'etf' ? fmt(r.cost) : r.k === 'ob' ? num('ob.costBase', r.cost, 'sm') : r.custom ? num(`custom.${S.custom.findIndex(c => c.id === r.custom)}.cost`, r.cost, 'sm') : num('costBasis.' + r.k, r.cost, 'sm')}</td><td class="n ${sgn(r.gain)}">${fmtS(r.gain)}</td><td class="n ${sgn(r.gain)}">${r.rel === null ? '—' : pctS(r.rel)}</td></tr>`).join('')}
      <tr><td class="b">Total</td><td class="n b">${fmt(pf.reduce((a, r) => a + r.value, 0))}</td><td class="n b">${fmt(tc)}</td><td class="n b ${sgn(tg)}">${fmtS(tg)}</td><td class="n b ${sgn(tg)}">${tc ? pctS(tg / tc) : '—'}</td></tr></table></div>
      <div class="note">Enter what you originally paid (cost base) to see real gains. ETF cost base comes from the contributions you log in Invest.</div>`)}
    ${card('Allocation vs target', `${cats.map(c => { const a = s[c] / s.gross, t = (+S.targetAlloc[c] || 0) / 100, d = a - t; return `<div class="gl"><div class="row"><span class="sw" style="background:${C[c]}"></span><span>${CATS[c]}</span><span class="sp"></span><span class="b">${pct(a, 1)}</span><span class="mu sm">target</span>${num('targetAlloc.' + c, S.targetAlloc[c], 'xs')}<span class="mu sm">%</span><span class="chip ${Math.abs(d) <= 0.05 ? 'ok' : 'warn'}" style="width:62px;text-align:center">${d > 0 ? '+' : ''}${(d * 100).toFixed(0)} pts</span></div>
      <div class="dual"><i style="width:${clamp(a * 100, 0, 100)}%;background:${C[c]}"></i><b style="left:${clamp(t * 100, 0, 100)}%"></b></div></div>`; }).join('')}
      <div class="note">Targets add up to <b class="${tSum === 100 ? 'pos' : 'neg'}">${tSum}%</b>. The tick shows your target; the bar your actual share.</div>`)}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Liquidity ladder', `<div class="stack">${ladder.filter(l => l[2] > 0).map(l => `<i style="flex:${l[2]};background:${l[3]}" title="${l[0]}"></i>`).join('')}</div>
      <div class="list" style="margin-top:12px">${ladder.map(l => `<div class="li"><span class="sw" style="background:${l[3]}"></span><div><div class="b">${l[0]}</div><div class="sm mu">${l[1]}</div></div><span class="sp"></span><div style="text-align:right"><div class="b">${fmt(l[2])}</div><div class="sm mu">${pct(l[2] / s.gross, 1)}</div></div></div>`).join('')}</div>
      <div class="note">Only ${pct((s.cash + s.etf + s.gold) / s.gross)} of your assets can be turned into cash within days. ${s.cash < budgetTotal(S) * 3 ? `<span class="neg">Cash covers ${(s.cash / budgetTotal(S)).toFixed(1)} months of spending — a 3–6 month buffer is a common rule of thumb.</span>` : `Cash covers ${(s.cash / budgetTotal(S)).toFixed(1)} months of spending.`}</div>`)}
    ${card('Cash flow — last 12 months', '<div class="chart"><canvas id="cCF"></canvas></div><div class="note">Uses your actual figures where logged, otherwise the plan (lighter bars).</div>')}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Net worth: nominal vs inflation-adjusted', '<div class="chart"><canvas id="cReal"></canvas></div>')}
    ${card('Projected composition (central)', '<div class="chart"><canvas id="cComp"></canvas></div>')}
  </div>`;
  const after = () => {
    const P = PAL();
    const inc = last12.map(ym => incAct(ym) ?? incPlan(ym)), exp = last12.map(ym => act(ym, 'expenses') ?? planFor(S, ym, 'expenses'));
    const isA = last12.map(ym => incAct(ym) !== null);
    mk('cCF', 'bar', { labels: last12.map(ymL), datasets: [
      Object.assign(ds('Savings rate', last12.map((_, i) => inc[i] ? (inc[i] - exp[i]) / inc[i] : null), P[3], { yAxisID: 'y2', borderWidth: 2, pointRadius: 3 }), { type: 'line' }),
      ds('Income', inc, P[0], { backgroundColor: isA.map(a => a ? P[0] : P[0] + '55'), borderRadius: 4 }),
      ds('Expenses', exp, P[4], { backgroundColor: isA.map(a => a ? P[4] : P[4] + '55'), borderRadius: 4 })] },
      { opt: o => { o.scales.y2 = { position: 'right', grid: { display: false }, ticks: { color: css('--mu'), callback: v => Math.round(v * 100) + '%', font: { size: 10 } } }; const cb = o.plugins.tooltip.callbacks.label; o.plugins.tooltip.callbacks.label = c => c.dataset.yAxisID === 'y2' ? 'Savings rate: ' + pct(c.parsed.y) : cb(c); } });
    const rows = sim({ scenario: curSc() });
    mk('cReal', 'line', { labels: yearLabels(rows), datasets: [ds('Nominal', rows.map(r => r.total), P[0], { fill: true, backgroundColor: fillGrad(P[0]) }), ds("Today's dollars", rows.map(r => r.real), P[3])] });
    const yrs = rows.filter(r => r.i % 12 === 0); const C2 = CAT_COLOR();
    mk('cComp', 'bar', { labels: yrs.map(r => r.ym.slice(0, 4)), datasets: CAT_ORDER.filter(c => yrs.some(r => r[c] > 0)).map(c => ds(CATS[c], yrs.map(r => r[c]), C2[c], { borderWidth: 0 })) }, { stacked: true });
  };
  return { html, after };
};

// ---------- BUDGET ----------
V.budget = () => {
  if (UI.bPer && UI.bPer !== 'month' && PER[UI.bPer]) return V.budget_period();
  const ym = UI.sel, y = +ym.slice(0, 4), m = M(ym), yms = monthsOfYear(y), a = m.actual || {}, ec = a.expCats || {};
  const inc = incAct(ym), ip = incPlan(ym), exA = act(ym, 'expenses'), exP = planFor(S, ym, 'expenses'), sv = savAct(ym), sp = savPlan(ym);
  const incRow = (k, label) => { const p = planFor(S, ym, k), v = act(ym, k); return `<div class="brow"><div><div class="b">${label}</div><div class="sm mu">planned ${num(`months.${ym}.plan.${k}`, Math.round(p), 'plan' + (isOverridden(S, ym, k) ? ' ovr' : ''))}${isOverridden(S, ym, k) ? `<button class="ghost" title="Back to default" data-a="resetPlan" data-x="${k}">↺</button>` : ''}</div></div><span class="sp"></span>${num(`months.${ym}.actual.${k}`, v, 'amt', 'placeholder="actual"')}<span class="sm ${v === null ? 'mu' : sgn(v - p)}" style="width:70px;text-align:right">${v === null ? '' : fmtS(v - p)}</span></div>`; };
  const catRow = c => { const v = ec[c.k], has = v !== undefined && v !== null && v !== '', p = has ? +v / c.monthly : 0; return `<div class="brow"><span class="ic">${c.icon || '•'}</span><div style="flex:1;min-width:0"><div class="row"><span class="b">${esc(c.label)}</span><span class="sp"></span><span class="sm mu">${has ? fmt(+v) + ' of ' : ''}${fmt(c.monthly)}</span></div>${bar(p, p > 1 ? 'var(--neg)' : p > .85 ? 'var(--warn)' : 'var(--ac)', 5)}</div>${num(`months.${ym}.actual.expCats.${c.k}`, has ? +v : null, 'amt', 'placeholder="spent"')}</div>`; };
  const CL = [['inc', 'Updated my income'], ['exp', 'Logged my spending'], ['rent', 'Invested the rental income'], ['wise', 'Updated Savings'], ['super', 'Logged super contributions'], ['goals', 'Checked my goals'], ['adj', 'Adjusted forecasts if needed']];
  const cl = m.checklist || {}, clDone = CL.filter(([k]) => cl[k]).length;
  const html = `<h1>Budget</h1><div class="sub">Log what really came in and went out. Planned income comes from your plan — change it for one month (e.g. no salary) right here.</div>
  ${tabs('budget', BUDGET_TABS, 'month')}
  <div class="mnav"><button data-a="mStep" data-x="-1">‹</button><div class="b" style="min-width:110px;text-align:center">${ymL(ym)}</div><button data-a="mStep" data-x="1">›</button><span class="sp"></span>${perSeg('bPer', 'month')}${sel('_ui.year', y, yearOpts(), 'data-ui="year"')}<button data-a="gotoNow">This month</button></div>
  <div class="months">${yms.map((x, i) => `<button class="${x === ym ? 'on' : ''} ${hasData(x) ? 'has' : ''}" data-a="selMonth" data-x="${x}">${MN[i]}</button>`).join('')}</div>
  ${a.fromTx ? `<div class="alert info">Spending${INC.some(k => a[k] !== undefined && a[k] !== null) ? ' and income' : ''} for ${ymL(ym)} come from ${a.fromTx.n} imported transactions (${a.fromTx.acc.map(impLabel).join(', ')})${a.fromTx.review ? ` — <a class="link" href="#budget-tx">${a.fromTx.review} to review</a>` : ''}. Edit them in Transactions; typing here will be overwritten by the next import.</div>` : ''}
  <div class="kgrid k4">${kpi('Income', inc === null ? fmt(ip) : fmt(inc), inc === null ? 'planned' : 'plan ' + fmt(ip))}${kpi('Spending', exA === null ? fmt(exP) : fmt(exA), exA === null ? 'budget' : `<span class="${exA > exP ? 'neg' : 'pos'}">${exA > exP ? fmt(exA - exP) + ' over' : fmt(exP - exA) + ' under'}</span> budget`)}${kpi('Cash flow', `<span class="${sgn(inc === null ? sp : sv)}">${fmtS(inc === null ? sp : sv)}</span>`, inc === null ? 'planned' : 'plan ' + fmtS(sp))}${kpi('Savings rate', inc ? pct(sv / inc) : pct(ip ? sp / ip : null), inc ? 'plan ' + pct(ip ? sp / ip : null) : 'planned')}</div>
  <div class="grid g2">
    <div class="qcol">
      ${card('Income', incRow('mining', 'Main salary') + incRow('music', 'Side income') + incRow('rent', 'Rental income') + incRow('otherIncome', 'Other') + `<div class="row" style="margin-top:8px"><span class="sm mu">Entered as</span>${sel(`months.${ym}.incomeType`, m.incomeType || S.plan.incomeType, [['net', 'net'], ['brut', 'gross']])}</div>`)}
      ${card('Saving & investing', [['wiseSave', 'Saved to savings'], ['etfInvest', 'Invested in ETFs'], ['superContrib', 'Super contributions'], ['miningDays', 'Days worked']].map(([k, l]) => incRow(k, l)).join('') + `<div class="row" style="margin-top:10px"><button class="pri" data-a="snapMonth">📸 Save balances for ${ymL(ym)}</button>${a.snap ? `<span class="chip ok">Snapshot ${fmt(summary(a.snap, S).total)}</span>` : ''}</div><div class="note">A Savings → ETF transfer is not income — log it in Invest › Savings → ETF.</div>`)}
    </div>
    ${card('Spending by category', S.budget.cats.map(catRow).join('') + `<div class="row" style="margin-top:10px"><span class="b">Total</span><span class="sp"></span><span class="b">${exA === null ? '—' : fmt(exA)}</span><span class="mu">/ ${fmt(exP)}</span></div><div class="chart sm" style="margin-top:12px"><canvas id="cCat"></canvas></div>`, '<a class="link" href="#budget-plan">Edit budget →</a>')}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Notes for ' + ymL(ym), `<textarea data-p="months.${ym}.comment" placeholder="e.g. June — holiday in France, no mining salary, higher spending.">${esc(m.comment || '')}</textarea>`)}
    ${card(`Monthly review <span class="chip ${clDone === CL.length ? 'ok' : ''}">${clDone}/${CL.length}</span>`, `<div class="check">${CL.map(([k, l]) => `<label>${chk(`months.${ym}.checklist.${k}`, cl[k])}${l}</label>`).join('')}</div>`)}
  </div>
  <div style="margin-top:16px">${card(y + ' at a glance', '<div class="chart"><canvas id="cYear"></canvas></div>' + yearTable(y))}</div>`;
  const after = () => {
    const P = PAL();
    const cv = S.budget.cats.map(c => +(ec[c.k] || 0));
    if (cv.some(v => v)) mk('cCat', 'doughnut', { labels: S.budget.cats.map(c => c.label), datasets: [{ data: cv, backgroundColor: S.budget.cats.map((_, i) => P[i % 8]), borderColor: css('--card'), borderWidth: 2 }] }, { opt: o => { o.plugins.legend = { display: true, position: 'right', labels: { color: css('--mu'), boxWidth: 10, font: { size: 10 } } }; o.cutout = '65%'; } });
    else document.getElementById('cCat').parentElement.innerHTML = '<div class="empty sm mu">Enter spending per category to see the breakdown.</div>';
    mk('cYear', 'bar', { labels: MN, datasets: [
      ds('Income', yms.map(x => incAct(x) ?? incPlan(x)), P[0], { backgroundColor: yms.map(x => incAct(x) === null ? P[0] + '44' : P[0]), borderRadius: 4 }),
      ds('Spending', yms.map(x => act(x, 'expenses') ?? planFor(S, x, 'expenses')), P[4], { backgroundColor: yms.map(x => act(x, 'expenses') === null ? P[4] + '44' : P[4]), borderRadius: 4 })] });
  };
  return { html, after };
};
V.budget_plan = () => {
  const tot = budgetTotal(S);
  const html = `<h1>Budget plan</h1><div class="sub">Your monthly budget per category. The total (${fmt(tot)}/month, ${fmt(tot * 12)}/year) is your planned spending everywhere in the app.</div>
  ${tabs('budget', BUDGET_TABS, 'plan')}
  <div class="grid g2">${card('Categories', `${S.budget.cats.map((c, i) => `<div class="brow"><input type="text" data-p="budget.cats.${i}.icon" value="${esc(c.icon || '')}" class="xs" style="width:44px;text-align:center"><input type="text" data-p="budget.cats.${i}.label" value="${esc(c.label)}" style="flex:1;min-width:120px"><input type="text" data-p="budget.cats.${i}.group" value="${esc(catGroup(c))}" list="grpList" title="Group in the cash-flow graph" style="width:130px">${num(`budget.cats.${i}.monthly`, c.monthly, 'amt')}<span class="mu sm" style="width:46px;text-align:right">${pct(c.monthly / tot)}</span><button class="ghost" data-a="delCat" data-x="${i}">✕</button></div>`).join('')}
    <datalist id="grpList">${['Housing', 'Daily life', 'Lifestyle', 'Hobbies', 'Subscriptions', 'Other'].map(g => `<option value="${g}">`).join('')}</datalist><div class="row" style="margin-top:10px"><button data-a="addCat">+ Category</button><span class="sp"></span><span class="b">${fmt(tot)} / month</span></div>
    <div class="note">The second box is the group each category belongs to in the Cash flow graph.</div>`)}
  ${card('Default income plan', `<div class="form"><label>Main job income (AUD/yr)${num('plan.miningAnnual', S.plan.miningAnnual)}</label><label>Side income (AUD/yr)${num('plan.musicAnnual', S.plan.musicAnnual)}</label><label>Saved to savings (AUD/month)${num('wise.monthlySave', S.wise.monthlySave)}</label><label>Invested in ETFs (AUD/month)${num('plan.etfInvestMonthly', S.plan.etfInvestMonthly)}</label><label>Days worked / month${num('plan.miningDaysMonthly', S.plan.miningDaysMonthly)}</label><label>Index to inflation<span>${chk('plan.indexPlan', S.plan.indexPlan)}</span></label></div>
    <div class="note">Spread evenly over 12 months. For a month without salary, change its planned income in the Budget month view.</div>`)}</div>`;
  return { html, after: () => { } };
};
function yearTable(y) {
  const yms = monthsOfYear(y);
  return `<div class="tw" style="margin-top:12px"><table><tr><th>Month</th><th class="n">Income</th><th class="n">Spending</th><th class="n">Cash flow</th><th class="n">Rate</th><th>Notes</th></tr>
  ${yms.map(x => { const i = incAct(x), e = act(x, 'expenses'), s = savAct(x); return `<tr class="click ${x === UI.sel ? 'sel' : ''}" data-a="selMonth" data-x="${x}"><td>${ymL(x)}</td><td class="n">${i === null ? `<span class="mu">${fmt(incPlan(x))}</span>` : fmt(i)}</td><td class="n">${e === null ? `<span class="mu">${fmt(planFor(S, x, 'expenses'))}</span>` : fmt(e)}</td><td class="n ${s === null ? 'mu' : sgn(s)}">${s === null ? fmtS(savPlan(x)) : fmtS(s)}</td><td class="n">${i ? pct(s / i) : '—'}</td><td class="sm mu">${esc((M(x).comment || '').slice(0, 50))}</td></tr>`; }).join('')}
  </table></div><div class="note">Grey figures are planned; white are actual.</div>`;
}

// ---------- QUARTER VIEW ----------
const qOf = ym => Math.floor((+ym.slice(5) - 1) / 3) + 1;
const PER = { month: [1, '1 month'], quarter: [3, '3 months'], half: [6, '6 months'], year: [12, 'Year'] };
const perSeg = (key, cur) => seg(key, Object.entries(PER).map(([k, [, l]]) => [k, l]), cur);
function periodInfo(per, ym) {
  const n = PER[per][0], y = +ym.slice(0, 4), m = +ym.slice(5), i = Math.floor((m - 1) / n), start = y + '-' + String(i * n + 1).padStart(2, '0');
  const yms = Array.from({ length: n }, (_, j) => addM(start, j));
  const name = per === 'month' ? ymL(ym) : per === 'quarter' ? `Q${i + 1} ${y}` : per === 'half' ? `H${i + 1} ${y}` : String(y);
  const chips = per === 'month' ? null : Array.from({ length: 12 / n }, (_, j) => { const st = y + '-' + String(j * n + 1).padStart(2, '0'); return [st, per === 'quarter' ? `Q${j + 1} · ${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][j]}` : per === 'half' ? `H${j + 1} · ${j ? 'Jul–Dec' : 'Jan–Jun'}` : String(y), j === i]; });
  return { n, yms, name, chips, q: per === 'quarter' ? i + 1 : null, y };
}
V.budget_period = () => {
  const P = periodInfo(UI.bPer, UI.sel), y = P.y, q = P.q, yms = P.yms, N = P.n;
  const nA = yms.filter(ym => incAct(ym) !== null || act(ym, 'expenses') !== null).length;
  const mix = (ym, k) => { const a = k === 'income' ? incAct(ym) : act(ym, k); return a === null ? (k === 'income' ? incPlan(ym) : planFor(S, ym, k)) : a; };
  const inc = yms.reduce((a, ym) => a + mix(ym, 'income'), 0), exp = yms.reduce((a, ym) => a + mix(ym, 'expenses'), 0);
  const ip = sumPlan(yms, 'income'), ep = sumPlan(yms, 'expenses'), cf = inc - exp, cfp = ip - ep;
  const srcRow = (k, l) => { const a = sumAct(yms, k), p = sumPlan(yms, k); return `<div class="brow"><div style="flex:1"><div class="b">${l}</div><div class="sm mu">planned ${fmt(p)}</div></div><div style="text-align:right"><div class="b">${a === null ? '—' : fmt(a)}</div><div class="sm ${a === null ? 'mu' : sgn(a - p)}">${a === null ? 'not logged' : fmtS(a - p)}</div></div></div>`; };
  const catRow = c => { let a = 0, n = 0; yms.forEach(ym => { const v = (((M(ym).actual || {}).expCats) || {})[c.k]; if (v !== undefined && v !== null && v !== '') { a += +v; n++; } }); const b = c.monthly * N, p = n ? a / b : 0; return `<div class="brow"><span class="ic">${c.icon || '•'}</span><div style="flex:1;min-width:0"><div class="row"><span class="b">${esc(c.label)}</span><span class="sp"></span><span class="sm">${n ? fmt(a) : '—'} <span class="mu">/ ${fmt(b)}</span></span></div>${bar(p, p > 1 ? 'var(--neg)' : p > .85 ? 'var(--warn)' : 'var(--ac)', 5)}</div></div>`; };
  const qs = [...new Set(yms.map(qOf))]; const goals = S.qgoals.filter(g => g.year === y && qs.includes(g.q));
  const html = `<h1>Budget</h1><div class="sub">${PER[UI.bPer][1]} view — totals of ${N} months. Months with nothing logged count at their planned figures. Click a month to fill it in.</div>
  ${tabs('budget', BUDGET_TABS, 'month')}
  <div class="mnav"><button data-a="mStep" data-x="-${N}">‹</button><div class="b" style="min-width:110px;text-align:center">${P.name}</div><button data-a="mStep" data-x="${N}">›</button><span class="sp"></span>${perSeg('bPer', UI.bPer)}${sel('_ui.year', y, yearOpts(), 'data-ui="year"')}<button data-a="gotoNow">Now</button></div>
  ${P.chips && P.chips.length > 1 ? `<div class="months">${P.chips.map(([st, l, on]) => `<button class="${on ? 'on' : ''} ${addM(st, 0) && Array.from({ length: N }, (_, j) => addM(st, j)).some(hasData) ? 'has' : ''}" data-a="selMonth" data-x="${st}">${l}</button>`).join('')}</div>` : '<div style="height:14px"></div>'}
  <div class="kgrid k4">${kpi('Income', fmt(inc), 'plan ' + fmt(ip))}${kpi('Spending', fmt(exp), `<span class="${exp > ep ? 'neg' : 'pos'}">${exp > ep ? fmt(exp - ep) + ' over' : fmt(ep - exp) + ' under'}</span> budget`)}${kpi('Cash flow', `<span class="${sgn(cf)}">${fmtS(cf)}</span>`, 'plan ' + fmtS(cfp))}${kpi('Savings rate', inc ? pct(cf / inc) : '—', nA + ' of ' + N + ' months logged')}</div>
  <div class="grid g2">
    <div class="qcol">
      ${card('Months in ' + P.name, `<div class="tw"><table><tr><th>Month</th><th class="n">Income</th><th class="n">Spending</th><th class="n">Cash flow</th><th class="n">Rate</th></tr>${yms.map(x => { const i = incAct(x), e = act(x, 'expenses'), s = savAct(x); return `<tr class="click" data-a="openMonth" data-x="${x}"><td>${ymL(x)} ${hasData(x) ? '<span class="chip ok">logged</span>' : ''}</td><td class="n">${i === null ? `<span class="mu">${fmt(incPlan(x))}</span>` : fmt(i)}</td><td class="n">${e === null ? `<span class="mu">${fmt(planFor(S, x, 'expenses'))}</span>` : fmt(e)}</td><td class="n ${s === null ? 'mu' : sgn(s)}">${s === null ? fmtS(savPlan(x)) : fmtS(s)}</td><td class="n">${i ? pct(s / i) : '—'}</td></tr>`; }).join('')}<tr><td class="b">Total</td><td class="n b">${fmt(inc)}</td><td class="n b">${fmt(exp)}</td><td class="n b ${sgn(cf)}">${fmtS(cf)}</td><td class="n b">${inc ? pct(cf / inc) : '—'}</td></tr></table></div><div class="note">Grey figures are planned; white are actual.</div>`)}
      ${card('Income by source', srcRow('mining', 'Main salary') + srcRow('music', 'Side income') + srcRow('rent', 'Rental income') + srcRow('otherIncome', 'Other'))}
      ${card('Saving & investing', srcRow('wiseSave', 'Saved to savings') + srcRow('etfInvest', 'Invested in ETFs') + srcRow('superContrib', 'Super contributions') + srcRow('miningDays', 'Days worked').replace(/\$/g, ''))}
    </div>
    <div class="qcol">
      ${card(`Spending by category (${N}-month budget)`, S.budget.cats.map(catRow).join(''), '<a class="link" href="#budget-plan">Edit budget →</a>')}
      ${card('Quarterly goals', goals.length ? goals.map(g => `<div class="gl"><div class="row"><span class="b">${qs.length > 1 ? 'Q' + g.q + ' · ' : ''}${esc(g.title)}</span>${statChip(qStatus(g))}<span class="sp"></span><span class="b">${pct(qProgress(g))}</span></div>${bar(qProgress(g), g.dir === 'max' ? (qProgress(g) > 1 ? 'var(--neg)' : 'var(--warn)') : null)}<div class="sm mu">${g.achieved} / ${g.target} ${esc(g.unit)}</div></div>`).join('') : '<div class="mu sm">No quarterly goals in this period.</div>', '<a class="link" href="#tools-quarterly">Manage →</a>')}
      ${card('', `<div class="row"><span class="b">See this period as a cash-flow graph</span><span class="sp"></span><button data-a="flowPeriod">Open →</button></div>`)}
    </div>
  </div>`;
  return { html, after: () => { } };
};

// ===================== REUSED FROM v1 (adapted) =====================
function retTable() {
  return `<div class="tw"><table><tr><th>Return</th>${[5, 10, 15, 20].map(y => `<th class="n">${y} years</th>`).join('')}</tr>${[4, 5, 7, 9, 10].map(r => { const rows = sim({ scenario: 'central', over: { etfReturn: r } }); return `<tr><td>${r}%</td>${[60, 120, 180, 240].map(i => `<td class="n">${fmt(rows[i].etf)}</td>`).join('')}</tr>`; }).join('')}</table></div>`;
}
function cmpChart(id) {
  const P = PAL(), rows = sim({ scenario: curSc() });
  mk(id, 'line', { labels: yearLabels(rows), datasets: [ds('ETF', rows.map(r => r.etf), P[0]), ds('Super', rows.map(r => r.super), P[1]), ds('Private inv.', rows.map(r => r.ob), P[3]), ds('Savings', rows.map(r => r.wise), P[2])] });
}


V.invest_wise = () => {
  const W = S.wise, rows = sim({ scenario: curSc() });
  const trs = []; rows.forEach(r => r.transfers.forEach(a => trs.push({ ym: r.ym, a, i: r.i })));
  const cnt = y => trs.filter(t => t.i <= y * 12).length;
  const next = trs[0];
  const html = `<h1>Savings → ETF Strategy</h1><div class="sub">Every time Savings reaches the threshold (+ reserve), the chosen amount moves to your ETFs. A transfer is <b>never</b> income: total net worth doesn't change.</div>
  <div class="grid g4">${kpi('Current Savings balance', fmt(S.balances.wise), `${pct(S.balances.wise / (W.threshold + W.reserve))} of threshold`)}${kpi('Next transfer (simulated)', next ? ymL(next.ym) : '—', next ? fmt(next.a) + ' · ' + scLabel(curSc()) + ' scenario' : 'None within 20 years')}
   ${kpi('Transfers in 5 / 10 years', cnt(5) + ' / ' + cnt(10))}${kpi('Transfers in 15 / 20 years', cnt(15) + ' / ' + cnt(20), fmt(trs.reduce((a, t) => a + t.a, 0)) + ' moved over 20 years')}</div>
  <div class="grid g2" style="margin-top:14px">
   ${card('Rules', `<div class="form">
     <label>Automatic transfers<span>${chk('wise.enabled', W.enabled)} enabled</span></label>
     <label>Planned monthly Savings (AUD)${num('wise.monthlySave', W.monthlySave)}</label>
     <label>Trigger threshold (AUD)${num('wise.threshold', W.threshold)}</label>
     <label>Amount transferred (AUD)${num('wise.transferAmount', W.transferAmount)}</label>
     <label>Minimum reserve kept (AUD)${num('wise.reserve', W.reserve)}</label></div>
     <div class="row" style="margin-top:10px"><span class="sm mu">Quick threshold:</span>${[50000, 75000, 100000, 150000].map(v => `<button class="${W.threshold === v ? 'on' : ''}" data-a="setThr" data-x="${v}">${fmtK(v)}</button>`).join('')}<button data-a="amtEqThr">Amount = 100% of threshold</button></div>
     <div class="note">Triggers when Savings − reserve ≥ threshold. Savings adjust to reality: in a month with no salary the simulation only saves what's actually available. You can set Savings for a specific month in the Budget.</div>`)}
   ${card('Log an actual transfer', `<div class="form"><label>Month<input type="month" id="wtDate" value="${NOW}"></label><label>Amount (AUD)<input type="number" id="wtAmt" value="${W.transferAmount}"></label><label>To ETF<select id="wtHold">${S.etf.holdings.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('')}</select></label><label>Note<input type="text" id="wtNote"></label></div>
     <button class="pri" style="margin-top:10px" data-a="addWT">Log it (Savings − / ETF +)</button>
     <h3>Actual transfers</h3>${W.realTransfers.length ? `<table><tr><th>Month</th><th class="n">Amount</th><th>Note</th></tr>${W.realTransfers.map(t => `<tr><td>${ymL(t.date)} <span class="chip ok">Actual</span></td><td class="n">${fmt(t.amount)}</td><td class="sm mu">${esc(t.note || '')}</td></tr>`).join('')}</table>` : '<div class="mu sm">No actual transfers logged yet.</div>'}`)}
  </div>
  <div style="margin-top:14px">${card('Savings balance and transfers to ETFs (simulation, 20 years)', '<div class="chart lg"><canvas id="cW"></canvas></div>')}</div>
  <div style="margin-top:14px">${card('Simulated transfers', trs.length ? `<div class="tw"><table><tr><th>Month</th><th class="n">Amount</th><th class="n">In</th><th></th></tr>${trs.map(t => `<tr><td>${ymL(t.ym)}</td><td class="n">${fmt(t.a)}</td><td class="n mu">${(t.i / 12).toFixed(1)} years</td><td><span class="chip ac">Simulated</span></td></tr>`).join('')}</table></div>` : '<div class="mu">No simulated transfers.</div>')}</div>`;
  const after = () => {
    const P = PAL();
    mk('cW', 'bar', { labels: rows.map(r => ymL(r.ym)), datasets: [
      Object.assign(ds('Savings balance', rows.map(r => r.wise), P[2], { fill: true }), { type: 'line' }),
      Object.assign(ds('Threshold + reserve', rows.map(() => W.threshold + W.reserve), P[4], { borderDash: [4, 4], borderWidth: 1 }), { type: 'line' }),
      ds('Transfer → ETF', rows.map(r => r.transfers.reduce((a, x) => a + x, 0) || null), P[0], { backgroundColor: P[0], barThickness: 6 }),
    ] });
  };
  return { html, after };
};

const CHECK = [[12, '1 year'], [36, '3 years'], [60, '5 years'], [120, '10 years'], [180, '15 years'], [240, '20 years']];

V.tools_projections = () => {
  const sc = curSc(), rows = sim({ scenario: sc });
  const all = Object.fromEntries(SCN.map(s => [s, sim({ scenario: s })]));
  const html = `<h1>Projections</h1><div class="sub"><b>Monthly</b> calculation starting from your actual balances (${esc(S.balancesUpdated)}) + future assumptions (monthly plan, scenarios). Nothing is guaranteed. Past months you've logged are never recalculated.</div>
  <div class="grid g2">
    ${card('Scenario assumptions', `<div class="tw"><table><tr><th>Parameter</th>${SCN.map(s => `<th class="n">${scLabel(s)}</th>`).join('')}</tr>${SC_PARAMS.map(([k, l]) => `<tr><td class="sm">${l}</td>${SCN.map(s => `<td class="n">${num(`scenarios.${s}.${k}`, S.scenarios[s][k], 'xs')}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="form" style="margin-top:10px"><label>Inflation (%/yr)${num('settings.inflation', S.settings.inflation)}</label><label>Scenario shown everywhere${sel('settings.scenario', sc, SCN.map(s => [s, scLabel(s)]))}</label></div>`)}
    ${card('Total net worth by horizon', `<div class="tw"><table><tr><th>Horizon</th>${SCN.map(s => `<th class="n">${scLabel(s)}</th>`).join('')}<th class="n">Central, today's $</th></tr>${CHECK.map(([i, l]) => `<tr><td>${l} <span class="mu sm">${ymL(all.central[i].ym)}</span></td>${SCN.map(s => `<td class="n ${s === 'central' ? 'b' : ''}">${fmt(all[s][i].total)}</td>`).join('')}<td class="n mu">${fmt(all.central[i].real)}</td></tr>`).join('')}</table></div>
      <div class="note">Conservative: lower returns, income −15%, expenses +15%. Optimistic: income +15%, better returns. Everything is editable on the left.</div>`)}
  </div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Scenarios compared', '<div class="chart"><canvas id="cScn"></canvas></div>')}
    ${card('Nominal vs inflation-adjusted (' + scLabel(sc) + ')', '<div class="chart"><canvas id="cReal"></canvas></div>')}
  </div>
  <div style="margin-top:14px">${card('Breakdown by account — ' + scLabel(sc) + ' scenario', `<div class="tw"><table><tr><th>Horizon</th><th class="n">ETF</th><th class="n">Super</th><th class="n">Private inv.</th><th class="n">Property</th><th class="n">${esc(accLabel('wise'))}</th><th class="n">${esc(accLabel('amp'))}</th><th class="n">${esc(accLabel('westpac'))}</th><th class="n">${esc(accLabel('n26'))}</th><th class="n">Gold</th><th class="n">Receivables</th><th class="n">Total</th><th class="n">Accessible</th></tr>
    ${[[0, 'Today']].concat(CHECK).map(([i, l]) => { const r = rows[i]; return `<tr><td>${l}</td>${['etf', 'super', 'ob', 'house', 'wise', 'amp', 'westpac', 'n26', 'gold'].map(k => `<td class="n">${fmt(r[k])}</td>`).join('')}<td class="n">${fmt(r.receivable)}</td><td class="n b">${fmt(r.total)}</td><td class="n">${fmt(r.accessible)}</td></tr>`; }).join('')}</table></div>
    <div class="note">Accessible = cash + ETFs + gold (excludes locked super, illiquid Private inv., the property and receivables). Your everyday account receives any unallocated cash flow; a shortfall is covered by your other cash accounts.</div>`)}</div>
  <div style="margin-top:14px">${card('ETF / Super / Private inv. / Savings compared — ' + scLabel(sc), '<div class="chart"><canvas id="cCmp2"></canvas></div>')}</div>`;
  const after = () => {
    const P = PAL(), lab = yearLabels(rows);
    mk('cScn', 'line', { labels: lab, datasets: SCN.map((s, i) => ds(scLabel(s), all[s].map(r => r.total), [P[2], P[0], P[1]][i], { borderWidth: s === 'central' ? 3 : 1.8 })) });
    mk('cReal', 'line', { labels: lab, datasets: [ds('Nominal', rows.map(r => r.total), P[0], { fill: true }), ds("Today's dollars", rows.map(r => r.real), P[3])] });
    cmpChart('cCmp2');
  };
  return { html, after };
};


// ---------- RETIREMENT (SUPER) ----------
function capProjection(n) { const SP = S.superP; const out = []; for (let i = 0; i < n; i++) { const raw = SP.ccCap * Math.pow(1 + SP.capIndexPct / 100, i); out.push({ fy: (2026 + i) + '–' + String(27 + i).padStart(2, '0'), cc: Math.floor(raw / 2500) * 2500 }); out[i].ncc = out[i].cc * 4; } return out; }
V.invest_super = () => {
  const SP = S.superP, ageNow = ageAt(S, NOW), bal = S.balances.super;
  const contrib = SP.employerAnnual + SP.personalCCAnnual + SP.nccAnnual, cc = SP.employerAnnual + SP.personalCCAnnual;
  const ret = S.scenarios[curSc()].superReturn;
  const base = { start: bal, startAge: ageNow, toAge: 67, annualContrib: SP.employerAnnual + SP.personalCCAnnual + SP.nccAnnual / (1 - SP.contribTaxPct / 100), ret, taxPct: SP.contribTaxPct, feePct: SP.feesPct, fixedFees: SP.fixedFeesAnnual };
  const proj = (stop, r = ret) => superProject(Object.assign({}, base, { stopAge: stop, ret: r }));
  const stops = [[SP.stopAge, `My choice: stop at ${SP.stopAge}`], [60, 'Until 60'], [65, 'Until 65'], [Math.ceil(ageNow), 'Stop now']].filter((x, i, a) => a.findIndex(y => y[0] === x[0]) === i);
  const at = (pts, a) => { const x = pts.find(p => p.age >= a); return x ? x.bal : null; };
  const s47 = SP.s47;
  const p47 = (c) => superProject({ start: s47.balance, startAge: s47.age, toAge: 65, annualContrib: c ? s47.annualContrib : 0, ret: s47.ret, taxPct: SP.contribTaxPct, feePct: SP.feesPct, stopAge: 65, fixedFees: SP.fixedFeesAnnual });
  const a = p47(true), b = p47(false);
  const logTot = {}; (SP.log || []).forEach(l => { const fy = fyOf(l.date); logTot[fy] = logTot[fy] || {}; logTot[fy][l.type] = (logTot[fy][l.type] || 0) + (+l.amount || 0); });
  const LT = [['employer', 'Employer'], ['personalCC', 'Personal concessional'], ['ncc', 'Non-concessional'], ['tax', 'Contributions tax'], ['fee', 'Fees'], ['return', 'Investment return']];
  const html = `<h1>Retirement — Superannuation</h1><div class="sub">Estimated current age: <b>${ageNow.toFixed(1)}</b> (birth year ${S.settings.birthYear} — <a href="#settings" style="color:var(--ac)">please check</a>). Super becomes accessible from age ${SP.preservationAge} (a retirement condition of release is required).</div>
  <div class="grid g4">${kpi('Current balance', fmt(bal))}${kpi('Planned contributions / year', fmt(contrib), `Concessional ${fmt(cc)} · NCC ${fmt(SP.nccAnnual)}`)}${kpi('Projected at 60', fmt(at(proj(SP.stopAge), 60)), `${ret}% return, ${SP.feesPct}% fees`)}${kpi('Projected at 65', fmt(at(proj(SP.stopAge), 65)))}</div>
  <div class="grid g2" style="margin-top:14px">
    ${card('My settings', `<div class="form">
      <label>Current balance (AUD)${num('balances.super', bal)}</label>
      <label>Employer contributions (AUD/yr)${num('superP.employerAnnual', SP.employerAnnual)}</label>
      <label>Personal concessional / salary sacrifice (AUD/yr)${num('superP.personalCCAnnual', SP.personalCCAnnual)}</label>
      <label>Non-concessional (AUD/yr)${num('superP.nccAnnual', SP.nccAnnual)}</label>
      <label>Personal contributions come out of my cash flow<span>${chk('superP.personalFromCashflow', SP.personalFromCashflow)} yes</span></label>
      <label>Tax on concessional contributions (%)${num('superP.contribTaxPct', SP.contribTaxPct)}</label>
      <label>Fees (% of balance / yr)${num('superP.feesPct', SP.feesPct)}</label>
      <label>Fixed fees (AUD/yr)${num('superP.fixedFeesAnnual', SP.fixedFeesAnnual)}</label>
      <label>Age contributions stop${num('superP.stopAge', SP.stopAge)}</label>
      <label>Preservation age${num('superP.preservationAge', SP.preservationAge)}</label></div>
      <div class="note">If part of your contributions comes from you (salary sacrifice or a personal top-up), move it to the right box: it will then come out of your cash flow (box ticked) and won't be counted twice. Employer contributions follow your mining work (zero if you stop).</div>`)}
    ${card('Australian rules (editable)', `<div class="form">
      <label>Concessional cap (AUD/yr)${num('superP.ccCap', SP.ccCap)}</label><label>Non-concessional cap (AUD/yr)${num('superP.nccCap', SP.nccCap)}</label>
      <label>Super Guarantee (%)${num('superP.sgRatePct', SP.sgRatePct)}</label><label>Estimated cap indexation (%/yr)${num('superP.capIndexPct', SP.capIndexPct)}</label>
      <label>Verified on<input type="date" data-p="superP.rulesVerified" value="${esc(SP.rulesVerified)}"></label><label>Source${txt('superP.rulesSource', SP.rulesSource)}</label></div>
      <h3>Concessional cap used — ${fyOf(NOW)}</h3><div class="row"><div class="sp">${bar(cc / SP.ccCap, cc > SP.ccCap ? 'var(--bad)' : cc > SP.ccCap * .95 ? 'var(--warn)' : null)}</div><span class="b">${pct(cc / SP.ccCap)}</span></div>
      <div class="sm mu" style="margin-top:4px">${fmt(cc)} planned out of ${fmt(SP.ccCap)}${cc > SP.ccCap * .95 ? ' — very close to the cap: excess contributions are taxed at your marginal rate.' : ''}</div>
      <h3>Projected caps (indexed in $2,500 steps, assumption)</h3><table><tr><th>Financial year</th><th class="n">Concessional</th><th class="n">Non-concessional</th></tr>${capProjection(5).map(c => `<tr><td>${c.fy}</td><td class="n">${fmt(c.cc)}</td><td class="n">${fmt(c.ncc)}</td></tr>`).join('')}</table>
      <div class="note">2026–27 financial year (verified ${esc(SP.rulesVerified)}): concessional cap $32,500, non-concessional cap $130,000 (4 × concessional), SG 12%, 15% tax on concessional contributions. Later years are estimates. Carry-forward of unused caps is not modelled.</div>`)}
  </div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Projection by the age contributions stop', `<div class="chart"><canvas id="cSup"></canvas></div><div class="tw"><table><tr><th>Option</th><th class="n">Age 47</th><th class="n">Age 55</th><th class="n">Age 60</th><th class="n">Age 65</th></tr>${stops.map(([s, l]) => { const p = proj(s); return `<tr><td>${l}</td>${[47, 55, 60, 65].map(a2 => `<td class="n">${a2 < ageNow ? '—' : fmt(at(p, a2))}</td>`).join('')}</tr>`; }).join('')}</table></div>`)}
    ${card('Scenario: $650,000 at age 47', `<div class="form"><label>Balance at starting age${num('superP.s47.balance', s47.balance)}</label><label>Age${num('superP.s47.age', s47.age)}</label><label>Contributions (AUD/yr)${num('superP.s47.annualContrib', s47.annualContrib)}</label><label>Return (%/yr)${num('superP.s47.ret', s47.ret)}</label></div>
      <table style="margin-top:10px"><tr><th></th><th class="n">Age 60</th><th class="n">Age 65</th></tr><tr><td>With contributions</td><td class="n b">${fmt(at(a, 60))}</td><td class="n b">${fmt(at(a, 65))}</td></tr><tr><td>Without contributions</td><td class="n">${fmt(at(b, 60))}</td><td class="n">${fmt(at(b, 65))}</td></tr><tr><td class="mu">Difference</td><td class="n pos">${fmt(at(a, 60) - at(b, 60))}</td><td class="n pos">${fmt(at(a, 65) - at(b, 65))}</td></tr></table>
      <h3>Variable return (with contributions, at 60)</h3><table><tr>${[4, 5, 6, 7, 8].map(r => `<th class="n">${r}%</th>`).join('')}</tr><tr>${[4, 5, 6, 7, 8].map(r => `<td class="n">${fmt(at(superProject({ start: s47.balance, startAge: s47.age, toAge: 60, annualContrib: s47.annualContrib, ret: r, taxPct: SP.contribTaxPct, feePct: SP.feesPct, stopAge: 65 }), 60))}</td>`).join('')}</tr></table>`)}
  </div>
  <div style="margin-top:14px">${card('Super log (contributions, tax, fees, returns)', `<div class="row"><input type="month" id="slDate" value="${NOW}"><select id="slType">${LT.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input type="number" id="slAmt" placeholder="Amount AUD"><button class="pri" data-a="addSL">Add</button></div>
    <div class="tw" style="margin-top:10px"><table><tr><th>Financial year</th>${LT.map(([, l]) => `<th class="n">${l}</th>`).join('')}<th class="n">Concessional vs cap</th></tr>${Object.keys(logTot).sort().map(fy => { const t = logTot[fy], c = (t.employer || 0) + (t.personalCC || 0); return `<tr><td>${fy}</td>${LT.map(([k]) => `<td class="n">${fmt(t[k] || 0)}</td>`).join('')}<td class="n ${c > SP.ccCap ? 'neg' : ''}">${pct(c / SP.ccCap)}</td></tr>`; }).join('') || `<tr><td colspan="8" class="mu">No entries yet. Add your statement figures (employer, personal, tax, fees, returns) to track each financial year.</td></tr>`}</table></div>
    ${(SP.log || []).length ? `<details style="margin-top:8px"><summary class="sm mu">Show all ${SP.log.length} entries</summary><table>${SP.log.map((l, i) => `<tr><td>${ymL(l.date)}</td><td>${(LT.find(x => x[0] === l.type) || [0, l.type])[1]}</td><td class="n">${fmt2(l.amount)}</td><td><button class="ghost" data-a="delSL" data-x="${i}">✕</button></td></tr>`).join('')}</table></details>` : ''}`)}</div>`;
  const after = () => {
    const P = PAL(); const ps = stops.map(([s]) => proj(s));
    mk('cSup', 'line', { labels: ps[0].map(p => 'Age ' + Math.round(p.age)), datasets: stops.map(([, l], i) => ds(l, ps[i].map(p => p.bal), P[i])) });
  };
  return { html, after };
};
function fyOf(ym) { const [y, m] = ym.split('-').map(Number); const s = m >= 7 ? y : y - 1; return s + '–' + String((s + 1) % 100).padStart(2, '0'); }


// ---------- FINANCIAL FREEDOM ----------
V.tools_freedom = () => {
  const F = S.fi, ageNow = ageAt(S, NOW), b = balancesNow(S), s = summary(b, S);
  const res = Object.entries(F.sits).map(([k, sit]) => [k, sit, fiSim(S, sit, 25)]);
  const capNow = res[0][2].pts[0].cap;
  const yToSuper = Math.max(0, S.superP.preservationAge - ageNow);
  const html = `<h1>Financial Freedom</h1><div class="sub">All figures in <b>today's dollars</b> (real return = return − inflation). Total net worth ≠ capital to live on: only <b>accessible</b> capital can fund your life before age ${S.superP.preservationAge}.</div>
  <div class="grid g4">${kpi('Total net worth', fmt(s.total))}${kpi('Accessible capital to live on', fmt(capNow), `ETFs + gold + cash${F.includeReceivables ? ' + receivables' : ''}${F.includeOB ? ' + realisable Private inv.' : ''}`)}${kpi('Locked (super)', fmt(s.super), `Accessible in ~${yToSuper.toFixed(1)} years`)}${kpi('Illiquid (Private inv. + property)', fmt(s.private + s.property), 'Not counted by default')}</div>
  <div class="grid g2" style="margin-top:14px">
    ${card('Assumptions', `<div class="form"><label>Annual withdrawal rate (%)${num('fi.withdrawalPct', F.withdrawalPct)}</label><label>Nominal return on capital (%/yr)${num('fi.returnPct', F.returnPct)}</label><label>Inflation (%/yr)${num('settings.inflation', S.settings.inflation)}</label><label>Estimated tax on withdrawals (%)${num('fi.taxPct', F.taxPct)}</label>
      <label>Count receivables<span>${chk('fi.includeReceivables', F.includeReceivables)} (expected, not received yet)</span></label><label>Count Private inv. (realisable value)<span>${chk('fi.includeOB', F.includeOB)}</span></label></div>
      <div class="note">Net rental income included: ${fmt(S.property.rentMonthly * 12 * (1 - S.property.vacancyPct / 100) - propertyMonthlyCosts(S) * 12)} / year. Reference mining income: ${fmt(S.plan.miningAnnual)} / year (Settings).</div>`)}
    ${card('Situations compared', `<div class="tw"><table><tr><th>Situation</th><th class="n">Mining share</th><th class="n">Music / yr</th><th class="n">Spending / yr</th></tr>${Object.entries(F.sits).map(([k, x]) => `<tr><td>${txt(`fi.sits.${k}.name`, x.name, 'w')}</td><td class="n">${num(`fi.sits.${k}.miningFactor`, x.miningFactor, 'xs')}</td><td class="n">${num(`fi.sits.${k}.music`, x.music, 'sm')}</td><td class="n">${num(`fi.sits.${k}.spending`, x.spending, 'sm')}</td></tr>`).join('')}</table></div><div class="note">Mining share: 1 = 100%, 0.5 = half, 0 = stop (starting now).</div>`)}
  </div>
  <div style="margin-top:14px">${card('Results', `<div class="tw"><table><tr><th>Situation</th><th class="n">Passive income</th><th class="n">FI target capital</th><th class="n">FI reached</th><th class="n">Capital in 5 yrs</th><th class="n">in 10 yrs</th><th class="n">in 20 yrs</th><th>Bridge to super</th></tr>
    ${res.map(([k, sit, r]) => `<tr><td class="b">${esc(sit.name)}</td><td class="n">${fmt(r.passive)}</td><td class="n">${fmt(r.target)}</td><td class="n">${r.fiMonth === null ? '<span class="neg">no (25 yrs)</span>' : r.fiMonth === 0 ? '<span class="pos">already</span>' : `${ymL(addM(NOW, r.fiMonth))}<div class="sm mu">at age ${(ageNow + r.fiMonth / 12).toFixed(0)}</div>`}</td>${[5, 10, 20].map(y => `<td class="n">${fmt(r.pts[y].cap)}</td>`).join('')}
    <td>${r.ruinMonth === null ? '<span class="chip ok">Capital preserved</span>' : r.bridgeOk ? `<span class="chip ok">Lasts ${(r.ruinMonth / 12).toFixed(1)} yrs ≥ ${yToSuper.toFixed(0)} yrs</span>` : `<span class="chip bad">Runs out in ${(r.ruinMonth / 12).toFixed(1)} yrs</span><div class="sm mu">at age ${(ageNow + r.ruinMonth / 12).toFixed(0)}, super at ${S.superP.preservationAge}</div>`}</td></tr>`).join('')}</table></div>
    <div class="note">FI target = (spending − net rent − music) ÷ withdrawal rate, grossed up for estimated tax. "Bridge": how many years your accessible capital can fund your lifestyle before you can access super (${yToSuper.toFixed(0)} years). Private investments, property and super are not sold in this calculation.</div>`)}</div>
  <div style="margin-top:14px">${card('Financial freedom projection (accessible capital, today\'s $)', '<div class="chart lg"><canvas id="cFI"></canvas></div>')}</div>`;
  const after = () => {
    const P = PAL(); const lab = res[0][2].pts.map(p => (CUR_YEAR + p.i / 12) + '');
    const dsets = res.map(([k, sit, r], i) => ds(sit.name, r.pts.map(p => p.cap), P[i], { borderWidth: 2.5 }));
    res.forEach(([k, sit, r], i) => dsets.push(ds('Target ' + k, r.pts.map(() => r.target), P[i], { borderDash: [4, 4], borderWidth: 1 })));
    mk('cFI', 'line', { labels: lab, datasets: dsets });
  };
  return { html, after };
};


// ---------- QUARTERLY ----------
V.tools_quarterly = () => {
  const y = UI.qYear;
  const qcard = q => {
    const gs = S.qgoals.map((g, i) => [g, i]).filter(([g]) => g.year === y && g.q === q);
    const yms = qMonths(y, q);
    const info = `Actual this quarter: savings ${fmt(sumAct(yms, 'savings'))} · ETF ${fmt(sumAct(yms, 'etfInvest'))} · expenses ${fmt(sumAct(yms, 'expenses'))} · days ${sumAct(yms, 'miningDays') ?? '—'}`;
    return card(`Q${q} ${y} <span class="mu sm">· ${['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Oct–Dec'][q - 1]}</span>`,
      `<div class="qcol">${gs.map(([g, i]) => { const st = qStatus(g), p = qProgress(g); return `<div class="goal">
        <div class="gt">${txt(`qgoals.${i}.title`, g.title)}<button class="ghost" title="Postpone to next quarter" data-a="postponeQ" data-x="${i}">⇥</button><button class="ghost" data-a="delQ" data-x="${i}">✕</button></div>
        <div class="row sm"><span class="mu">${g.dir === 'max' ? 'Cap' : 'Target'}</span>${num(`qgoals.${i}.target`, g.target, 'sm')}<span class="mu">Achieved</span>${num(`qgoals.${i}.achieved`, g.achieved, 'sm')}${sel(`qgoals.${i}.unit`, g.unit, [['AUD', 'AUD'], ['days', 'days'], ['%', '%'], ['', 'other']])}</div>
        <div class="row sm">${sel(`qgoals.${i}.dir`, g.dir, [['min', 'Reach at least'], ['max', 'Stay under']])}<input type="date" data-p="qgoals.${i}.deadline" value="${g.deadline}">${sel(`qgoals.${i}.status`, g.status || 'auto', [['auto', 'Auto status'], ...Object.entries(QSTAT)])}</div>
        <div class="row"><div class="sp">${bar(p, g.dir === 'max' ? (p > 1 ? 'var(--bad)' : 'var(--warn)') : null)}</div><span class="b sm">${pct(p)}</span>${statChip(st)}</div>
        ${txt(`qgoals.${i}.comment`, g.comment, 'w', 'placeholder="Comment"')}</div>`; }).join('') || '<div class="mu sm">No goals yet.</div>'}
        <div class="note">${info}</div></div>`, `<button data-a="addQ" data-x="${q}">+ Goal</button>`);
  };
  const html = `<h1>Quarterly Goals</h1><div class="sub">Create, edit, postpone (⇥) or delete goals. Status is calculated automatically (you can override it).</div>
  <div class="row" style="margin-bottom:12px">${sel('_ui.qYear', y, yearOpts(), 'data-ui="qYear"')}</div>
  <div class="grid g2">${[1, 2, 3, 4].map(qcard).join('')}</div>
  <div style="margin-top:14px">${card(y + ' goal progress', '<div class="chart"><canvas id="cQ"></canvas></div>')}</div>`;
  const after = () => {
    const gs = S.qgoals.filter(g => g.year === y);
    if (!gs.length) return;
    const P = PAL();
    mk('cQ', 'bar', { labels: gs.map(g => `Q${g.q} · ${g.title}`), datasets: [{ label: 'Progress', data: gs.map(g => Math.min(qProgress(g), 1.5)), backgroundColor: gs.map(g => { const s = qStatus(g); return s === 'fail' ? P[4] : (s === 'done' || s === 'over') ? P[5] : P[0]; }), borderRadius: 6 }] }, { horizontal: true });
  };
  return { html, after };
};


// ---------- ANNUAL ----------
V.tools_annual = () => {
  const years = Object.keys(S.annual).map(Number).sort();
  if (!S.annual[UI.aYear]) UI.aYear = years[years.length - 1];
  const y = UI.aYear, A = S.annual[y];
  const rows = ANNUAL_KEYS.map(([k, l, dir]) => {
    const it = A.items[k] || { initial: 0, revised: 0, manual: null };
    const real = annualActual(y, k), auto = annualAuto(y, k);
    const isDays = k === 'miningDays';
    const f = v => isDays ? (v === null ? '—' : Math.round(v)) : fmt(v);
    const d = real === null ? null : real - it.revised;
    const p = it.revised ? (real || 0) / it.revised : null;
    return `<tr><td>${l}${dir === 'max' ? ' <span class="chip">cap</span>' : ''}</td><td class="n">${num(`annual.${y}.items.${k}.initial`, it.initial, 'sm')}</td><td class="n">${num(`annual.${y}.items.${k}.revised`, it.revised, 'sm')}</td>
      <td class="n">${f(auto)}<div class="sm mu">auto</div></td><td class="n">${num(`annual.${y}.items.${k}.manual`, it.manual, 'xs', 'placeholder="—" title="Manual value (overrides auto)"')}</td>
      <td class="n ${d === null ? '' : (dir === 'max' ? -d : d) >= 0 ? 'pos' : 'neg'}">${d === null ? '—' : (d > 0 ? '+' : '') + f(d)}</td>
      <td style="min-width:120px"><div class="row"><div class="sp">${bar(p || 0, dir === 'max' && p > 1 ? 'var(--bad)' : null)}</div><span class="sm">${pct(p)}</span></div></td></tr>`;
  }).join('');
  const html = `<h1>Annual Goals</h1><div class="sub">The initial goal stays as your reference; every revision is logged. Actuals are calculated from the Budget (or entered manually).</div>
  <div class="row" style="margin-bottom:12px">${sel('_ui.aYear', y, years.map(x => [x, x]), 'data-ui="aYear"')}<button data-a="newYear">+ Create ${years[years.length - 1] + 1}</button></div>
  ${card(y + ' scorecard', `<div class="tw"><table><tr><th>Goal</th><th class="n">Initial</th><th class="n">Revised</th><th class="n">Actual</th><th class="n">Manual</th><th class="n">Variance</th><th>Progress</th></tr>${rows}</table></div>
   <div class="note">Auto actuals: sum of the months you've entered; Savings / net worth / liquid = current balances for the current year, otherwise the last balance snapshot of that year.</div>`)}
  <div class="grid g2" style="margin-top:14px">
    ${card(y + ' progress', '<div class="chart"><canvas id="cA"></canvas></div>')}
    ${card('Revision history', A.history.length ? `<div class="tw"><table><tr><th>Date</th><th>Goal</th><th class="n">Before</th><th class="n">After</th></tr>${A.history.slice().reverse().map(h => `<tr><td class="sm">${esc(h.ts)}</td><td>${esc((ANNUAL_KEYS.find(a => a[0] === h.key) || [0, h.key])[1])}</td><td class="n mu">${fmt(h.from)}</td><td class="n">${fmt(h.to)}</td></tr>`).join('')}</table></div>` : '<div class="mu sm">No revisions yet.</div>')}
  </div>`;
  const after = () => {
    const P = PAL();
    mk('cA', 'bar', { labels: ANNUAL_KEYS.map(a => a[1]), datasets: [{ label: 'Progress', data: ANNUAL_KEYS.map(([k]) => { const it = A.items[k]; const r = annualActual(y, k); return it && it.revised ? Math.min((r || 0) / it.revised, 1.5) : 0; }), backgroundColor: ANNUAL_KEYS.map(([k, , dir]) => { const it = A.items[k]; const p = it && it.revised ? (annualActual(y, k) || 0) / it.revised : 0; return dir === 'max' ? (p > 1 ? P[4] : P[2]) : p >= 1 ? P[5] : P[0]; }), borderRadius: 6 }] }, { horizontal: true });
  };
  return { html, after };
};

// ===================== INVEST (ETF) · TOOLS (goals, calculators) · SETTINGS =====================
const SC_PARAMS = [['etfReturn', 'ETF return (%/yr)'], ['superReturn', 'Super return (%/yr, before fees)'], ['obGrowth', 'Private investment growth (%/yr)'], ['propertyGrowth', 'Property growth (%/yr)'], ['goldGrowth', 'Gold growth (%/yr)'], ['cashRate', 'Cash interest (%/yr)'], ['incomeFactor', 'Income multiplier (1 = plan)'], ['expenseFactor', 'Spending multiplier (1 = plan)']];
V.invest_etf = () => {
  const st = etfStats(), tot = st.value, H = S.etf.holdings, tSum = H.reduce((a, h) => a + (+h.targetPct || 0), 0);
  const amt = UI.planAmt === undefined ? S.plan.etfInvestMonthly : UI.planAmt;
  // contribution planner: split new money to move closest to target weights (no selling)
  const after = tot + amt, need = H.map(h => Math.max(0, after * (+h.targetPct || 0) / (tSum || 1) - (+h.value || 0))), nSum = need.reduce((a, x) => a + x, 0);
  const split = H.map((h, i) => nSum > 0 ? need[i] / nSum * Math.min(amt, nSum) + (amt > nSum ? (amt - nSum) * (+h.targetPct || 0) / (tSum || 1) : 0) : amt * (+h.targetPct || 0) / (tSum || 1));
  const html = `<h1>ETF portfolio</h1>
  <div class="kgrid k4">${kpi('Current value', fmt(st.value))}${kpi('Invested (cost base)', fmt(st.cost), 'Contributions + transfers')}${kpi('Gain / loss', `<span class="${sgn(st.gain)}">${fmtS(st.gain)}</span>`, st.cum === null ? 'No contributions logged yet' : pctS(st.cum) + ' total return')}${kpi('Annualised', pct(st.ann, 1), st.ann === null ? 'After 12 months of history' : 'CAGR on cost base')}</div>
  <div class="grid g2">
    ${card('Holdings', `<div class="tw"><table><tr><th>ETF</th><th>Region</th><th class="n">Value</th><th class="n">Target</th><th class="n">Actual</th><th></th></tr>
      ${H.map((h, i) => `<tr><td>${txt(`etf.holdings.${i}.name`, h.name)}</td><td>${txt(`etf.holdings.${i}.category`, h.category, 'sm')}</td><td class="n">${num(`etf.holdings.${i}.value`, h.value, 'amt')}</td><td class="n">${num(`etf.holdings.${i}.targetPct`, h.targetPct, 'xs')}%</td><td class="n mu">${tot ? pct(h.value / tot, 1) : '—'}</td><td><button class="ghost" data-a="delHolding" data-x="${i}">✕</button></td></tr>`).join('')}
      </table></div><div class="row" style="margin-top:8px"><button data-a="addHolding">+ ETF</button><span class="sp"></span><span class="sm ${tSum === 100 ? 'mu' : 'neg'}">Targets total ${tSum}%</span></div>`)}
    ${card('Next contribution planner', `<div class="row"><span class="mu sm">I'm investing</span><input type="number" id="planAmt" value="${amt}" class="amt" data-ui-num="planAmt"><button data-a="planAmtGo">Split it</button></div>
      <div class="list" style="margin-top:10px">${H.map((h, i) => `<div class="li"><div><div class="b">${esc(h.name)}</div><div class="sm mu">${pct((+h.targetPct || 0) / (tSum || 1))} target · now ${tot ? pct(h.value / tot) : '0%'}</div></div><span class="sp"></span><div class="b pos">+${fmt(split[i])}</div></div>`).join('')}</div>
      <div class="note">New money goes first to the ETFs furthest below target — no selling needed to rebalance.</div>`)}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Log a transaction', `<div class="form"><label>Month<input type="month" id="txDate" value="${NOW}"></label><label>Type<select id="txType">${TX_TYPES.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label>ETF<select id="txHold">${H.map(h => `<option value="${h.id}">${esc(h.name)}</option>`).join('')}</select></label><label>Amount<input type="number" step="any" id="txAmt"></label><label>Note<input type="text" id="txNote"></label><label>Update value<span><input type="checkbox" id="txApply" checked> yes</span></label></div><button class="pri" style="margin-top:10px" data-a="addTx">Log transaction</button>
      <div class="tw" style="margin-top:12px;max-height:280px;overflow:auto"><table>${S.etf.tx.length ? S.etf.tx.map((t, i) => [t, i]).sort((a, b) => a[0].date < b[0].date ? 1 : -1).map(([t, i]) => `<tr><td>${ymL(t.date)}</td><td>${(TX_TYPES.find(x => x[0] === t.type) || [0, t.type])[1]}</td><td class="sm mu">${esc((H.find(h => h.id === t.holding) || {}).name || '')}</td><td class="n">${fmt2(t.amount)}</td><td><button class="ghost" data-a="delTx" data-x="${i}">✕</button></td></tr>`).join('') : '<tr><td class="mu">No transactions yet — your first contribution will appear here.</td></tr>'}</table></div>`)}
    ${card('What different returns would mean (20 years)', '<div class="chart"><canvas id="cRet"></canvas></div>' + retTable())}
  </div>`;
  return { html, after: () => { const P = PAL(), base = sim({ scenario: 'central' }); mk('cRet', 'line', { labels: yearLabels(base), datasets: [4, 5, 7, 9, 10].map((r, i) => ds(r + '%', sim({ scenario: 'central', over: { etfReturn: r } }).map(x => x.etf), P[i], { borderWidth: r === 7 ? 3 : 1.6 })) }); } };
};

V.tools_goals = () => {
  const tl = targetList();
  const totT = tl.reduce((a, x) => a + x.tg, 0), totC = tl.reduce((a, x) => a + Math.min(x.cur, x.tg), 0), ov = totT ? totC / totT : 0;
  const close = tl.filter(x => x.p < 1)[0];
  const html = `<h1>Account goals</h1>
  <div class="grid g2">
    ${card('How much I plan to have', `<div class="tw"><table><tr><th>Account</th><th class="n">Now</th><th class="n">Goal</th><th>By</th></tr>${accounts(S).map(a => { const t = S.targets[a.k] || {}; return `<tr><td>${CAT_ICON[a.cat]} ${esc(a.label)}</td><td class="n mu">${fmt(accVal(a.k))}</td><td class="n">${num(`targets.${a.k}.target`, t.target, 'sm', 'placeholder="—"')}</td><td><input type="month" data-p="targets.${a.k}.date" value="${esc(t.date || '')}"></td></tr>`; }).join('')}</table></div><div class="note">Leave a goal empty to hide that account from progress.</div>`)}
    ${card('Progress', tl.length ? `<div class="row" style="gap:18px;margin-bottom:14px"><div class="ring lg" style="--p:${ov * 360}deg"><div><b>${pct(ov)}</b><span>overall</span></div></div><div><div class="b" style="font-size:17px">${fmt(totC)} of ${fmt(totT)}</div><div class="sm mu">${tl.filter(x => x.p >= 1).length} of ${tl.length} reached · ${fmt(totT - totC)} to go</div>${close ? `<div class="sm" style="margin-top:4px">Closest next: <b>${esc(close.a.label)}</b> at ${pct(close.p)}</div>` : ''}</div></div>
      ${tl.map(x => `<div class="gl"><div class="row"><span class="b">${esc(x.a.label)}</span><span class="chip ${x.st[0]}">${x.st[1]}</span><span class="sp"></span><span class="b">${pct(x.p)}</span></div>${bar(x.p, null, 8)}<div class="sm mu">${fmt(x.cur)} / ${fmt(x.tg)} · ${x.p >= 1 ? 'reached' : fmt(x.tg - x.cur) + ' to go'}${x.t.date ? ' · by ' + ymL(x.t.date) : ''}${x.proj !== null && x.p < 1 ? ` · projected <b class="${x.proj >= x.tg ? 'pos' : 'neg'}">${fmt(x.proj)}</b>` : ''}</div></div>`).join('')}` : '<div class="mu">Set a goal on the left.</div>')}
  </div>`;
  return { html, after: () => { } };
};

V.tools_calc = () => {
  const c = UI.calc || (UI.calc = { start: Math.round(etfValue(S)), monthly: S.plan.etfInvestMonthly, rate: 7, years: 20 });
  const w = UI.whatif || (UI.whatif = { stopAt: '', purchase: 0, purchaseAt: addM(NOW, 12), extraEtf: 0, extraSpend: 0 });
  const pts = compound({ start: +c.start, monthly: +c.monthly, ratePct: +c.rate, years: +c.years, inflPct: S.settings.inflation });
  const last = pts[pts.length - 1];
  const base = sim({ scenario: curSc() }), alt = sim({ scenario: curSc(), stopMiningAt: w.stopAt || undefined, oneOffs: +w.purchase ? [{ date: w.purchaseAt, amount: +w.purchase, label: 'Purchase' }] : [], extraEtfMonthly: +w.extraEtf, extraExpenseMonthly: +w.extraSpend });
  const L = S.liabilities[0];
  const html = `<h1>Calculators</h1>
  <div class="grid g2">
    ${card('Compound interest', `<div class="form"><label>Starting amount<input type="number" value="${c.start}" data-calc="start"></label><label>Monthly contribution<input type="number" value="${c.monthly}" data-calc="monthly"></label><label>Return (%/yr)<input type="number" value="${c.rate}" step="0.5" data-calc="rate"></label><label>Years<input type="number" value="${c.years}" data-calc="years"></label></div>
      <div class="kgrid k3" style="margin-top:12px">${kpi('Final value', fmt(last.v))}${kpi('You put in', fmt(last.inv))}${kpi('Growth', `<span class="pos">${fmtS(last.v - last.inv)}</span>`, "In today's $: " + fmt(last.real))}</div><div class="chart sm"><canvas id="cComp"></canvas></div>`)}
    ${card('What-if simulator', `<div class="form"><label>Stop working from<input type="month" value="${w.stopAt}" data-wi="stopAt"></label><label>Big purchase (AUD)<input type="number" value="${w.purchase}" data-wi="purchase"></label><label>…in month<input type="month" value="${w.purchaseAt}" data-wi="purchaseAt"></label><label>Extra ETF / month<input type="number" value="${w.extraEtf}" data-wi="extraEtf"></label><label>Extra spending / month<input type="number" value="${w.extraSpend}" data-wi="extraSpend"></label></div>
      <div class="tw" style="margin-top:12px"><table><tr><th></th>${[[60, '5 yrs'], [120, '10 yrs'], [240, '20 yrs']].map(([, l]) => `<th class="n">${l}</th>`).join('')}</tr><tr><td>Current plan</td>${[60, 120, 240].map(i => `<td class="n">${fmt(base[i].total)}</td>`).join('')}</tr><tr><td class="b">What-if</td>${[60, 120, 240].map(i => `<td class="n b">${fmt(alt[i].total)}</td>`).join('')}</tr><tr><td class="mu">Difference</td>${[60, 120, 240].map(i => `<td class="n ${sgn(alt[i].total - base[i].total)}">${fmtS(alt[i].total - base[i].total)}</td>`).join('')}</tr></table></div>
      <div class="chart sm"><canvas id="cWI"></canvas></div><div class="row"><button class="ghost" data-a="resetWI">Reset</button></div>`)}
  </div>
  <div class="grid g2" style="margin-top:16px">
    ${card('FIRE number', (() => { const sp = S.fi.sits.D.spending, wr = S.fi.withdrawalPct; return `<div class="sm mu">To fund <b>${fmt(sp)}</b>/yr (situation D) at a <b>${wr}%</b> withdrawal rate you need</div><div class="big2" style="margin:6px 0">${fmt(sp / (wr / 100))}</div><div class="sm mu">${fmt(Math.max(0, sp - passiveIncome().rentNet * 12) / (wr / 100))} once your net rental income is counted. Full analysis in Financial freedom.</div>`; })())}
    ${card('Loan payoff', L ? (() => { const r = loanPayoff({ balance: +L.balance, ratePct: +L.ratePct, payment: +L.payment }); return `<div class="b">${esc(L.name)}</div><div class="sm mu">${fmt(L.balance)} at ${L.ratePct}% · ${fmt(L.payment)}/month</div><div class="big2" style="margin:6px 0">${r.months === null ? 'Never' : r.months + ' months'}</div><div class="sm mu">${r.months === null ? 'Repayment is below the interest.' : 'Total interest ' + fmt(r.interest)}</div>`; })() : '<div class="mu">No liabilities. Add one in Portfolio › Liabilities to see its payoff date.</div>')}
  </div>`;
  const after = () => {
    const P = PAL();
    mk('cComp', 'bar', { labels: pts.map(p => 'Yr ' + p.y), datasets: [ds('Contributions', pts.map(p => p.inv), P[1], { borderRadius: 3 }), ds('Growth', pts.map(p => p.v - p.inv), P[0], { borderRadius: 3 })] }, { stacked: true });
    mk('cWI', 'line', { labels: yearLabels(base), datasets: [ds('Current plan', base.map(r => r.total), P[1], { borderWidth: 1.6 }), ds('What-if', alt.map(r => r.total), P[0], { fill: true, backgroundColor: fillGrad(P[0]) })] });
  };
  return { html, after };
};

V.settings = () => {
  const st = S.settings, size = serialize().length;
  const html = `<h1>Settings</h1>
  <div class="grid g2">
    ${card('Preferences', `<div class="form"><label>Theme${sel('settings.theme', st.theme, [['dark', 'Dark'], ['light', 'Light']])}</label><label>Hide amounts by default<span>${chk('settings.hide', st.hide)} privacy mode</span></label><label>Birth year${num('settings.birthYear', st.birthYear)}</label><label>Inflation (%/yr)${num('settings.inflation', st.inflation)}</label><label>Default scenario${sel('settings.scenario', st.scenario, SCN.map(s => [s, scLabel(s)]))}</label><label>Savings-rate alert below (%)${num('settings.minSavingsRatePct', st.minSavingsRatePct)}</label></div>
      <div class="note">Birth year (${st.birthYear}) is an estimate — it drives your super access age. Please correct it.</div>`)}
    ${card('Your data', `<div class="alert ${cloud.ref ? 'ok' : 'warn'}">${cloud.ref ? '☁️ Saved automatically to your private cloud space for this app — available on your computer and iPhone when signed in. A copy is also kept in this browser.' : '💾 Saved in this browser only right now. It can be wiped and does not sync between devices — export backups regularly.'}</div>
      <div class="row" style="margin-top:10px"><button class="pri" data-a="expJSON">Backup (JSON)</button><button data-a="expCSV">Budget (CSV)</button><button data-a="expPDF">PDF report</button></div>
      <div class="row" style="margin-top:8px"><label class="btn">⬆ Import backup (v1 or v2)<input type="file" accept=".json,application/json" id="impFile" style="display:none"></label><button class="ghost" data-a="reset">Reset all data</button></div>
      <div class="note"><b>Backups:</b> export a JSON regularly; importing one restores everything — accounts, monthly entries, goals, ETF lines and notes all carry over. Data size ${(size / 1024).toFixed(0)} KB (cloud limit ~240 KB).</div>`)}
  </div>
  <div class="grid g2" style="margin-top:16px">${securityCard()}<div></div></div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Scenario assumptions', `<div class="tw"><table><tr><th></th>${SCN.map(s => `<th class="n">${scLabel(s)}</th>`).join('')}</tr>${SC_PARAMS.map(([k, l]) => `<tr><td class="sm">${l}</td>${SCN.map(s => `<td class="n">${num(`scenarios.${s}.${k}`, S.scenarios[s][k], 'xs')}</td>`).join('')}</tr>`).join('')}</table></div>`)}
    ${card('Change history', S.log.length ? `<div class="tw" style="max-height:360px;overflow:auto"><table>${S.log.slice(0, 120).map(l => `<tr><td class="sm mu" style="white-space:nowrap">${esc(l.ts)}</td><td class="sm">${esc(l.text)}</td></tr>`).join('')}</table></div>` : '<div class="mu sm">No changes yet.</div>')}
  </div>
  ${card('How the numbers work', `<ul class="sm mu" style="margin:0;padding-left:18px;line-height:1.7"><li>Transfers between your accounts (Savings → ETF, repaid loans, gold sale) never count as income — net worth is unchanged.</li><li>Projections are monthly, start from your actual balances and keep actual, planned and simulated figures separate. Returns can be negative.</li><li>Net worth history is recorded automatically each day you change a balance.</li><li>No full tax model — only editable estimates. Nothing is guaranteed and this isn't personal financial advice.</li></ul>`)}`;
  return { html, after: () => { } };
};

// ===================== CASH-FLOW SANKEY =====================
const DEFAULT_GROUP = { housing: 'Housing', food: 'Daily life', transport: 'Daily life', health: 'Daily life', travel: 'Lifestyle', leisure: 'Lifestyle', music: 'Hobbies', subs: 'Subscriptions', other: 'Other' };
const catGroup = c => (c.group && String(c.group).trim()) || DEFAULT_GROUP[c.k] || 'Other';
const FLOW_COLORS = ['#b7c3ff', '#ffd3b8', '#f4b6c8', '#cdb6f4', '#b6e3d4', '#f7e1a8', '#a8d8f0', '#f2c1e8', '#c9e6a8', '#e8c9a8'];

// Build nodes/links for a month (or a whole year) using actual figures where available
function buildFlow() {
  const per = UI.flowPer || 'month', mode = UI.flowMode || 'auto';
  const yms = periodInfo(PER[per] ? per : 'month', UI.sel).yms;
  const val = (ym, k) => { const a = act(ym, k); return mode === 'plan' || a === null ? planFor(S, ym, k) : a; };
  const catVal = (ym, c) => { const ec = ((M(ym).actual || {}).expCats || {}); const a = ec[c.k]; return mode !== 'plan' && a !== undefined && a !== null && a !== '' ? +a : c.monthly; };
  const anyActual = yms.some(ym => incAct(ym) !== null || act(ym, 'expenses') !== null);
  const sum = f => yms.reduce((s, ym) => s + f(ym), 0);
  const income = [['mining', 'Main salary'], ['music', 'Side income'], ['rent', 'Rental income'], ['otherIncome', 'Other income']].map(([k, l]) => ({ id: 'in_' + k, label: l, v: sum(ym => val(ym, k)) })).filter(x => x.v > 0.5);
  const totIn = income.reduce((a, x) => a + x.v, 0);
  // outflows by group
  const groups = {}; const add = (g, id, label, v) => { if (v <= 0.5) return; (groups[g] = groups[g] || []).push({ id, label, v }); };
  add('Saving & investing', 'o_etf', 'ETFs', sum(ym => val(ym, 'etfInvest')));
  add('Saving & investing', 'o_wise', 'Savings', sum(ym => val(ym, 'wiseSave')));
  // if actual spending was entered as a single total (no categories), show it as one block
  S.budget.cats.forEach(c => add(catGroup(c), 'o_' + c.k, c.label, sum(ym => catVal(ym, c))));
  const pc = propertyMonthlyCosts(S) * yms.length; if (pc > 0) add('Housing', 'o_villa', 'Property costs', pc);
  (S.liabilities || []).forEach(l => add('Debt repayments', 'o_d' + l.id, l.name, Math.min(+l.payment || 0, +l.balance || 0) * yms.length));
  let totOut = Object.values(groups).flat().reduce((a, x) => a + x.v, 0);
  if (totIn > totOut + 0.5) add('Saving & investing', 'o_left', 'Left over (everyday account)', totIn - totOut);
  if (totOut > totIn + 0.5) income.push({ id: 'in_short', label: 'From savings', v: totOut - totIn, short: true });
  totOut = Object.values(groups).flat().reduce((a, x) => a + x.v, 0);
  const gl = Object.entries(groups).map(([g, items]) => ({ id: 'g_' + g, label: g, v: items.reduce((a, x) => a + x.v, 0), items: items.sort((a, b) => b.v - a.v) }));
  const order = ['Saving & investing', 'Housing', 'Daily life', 'Lifestyle', 'Hobbies', 'Subscriptions', 'Debt repayments'];
  gl.sort((a, b) => { const ia = order.indexOf(a.label), ib = order.indexOf(b.label); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.v - a.v; });
  return { income, gl, total: Math.max(totIn, totOut), totIn, totOut, anyActual, per, yms };
}

function sankeySVG(F) {
  const W = 1100, colX = [10, 330, 650, 1000], NW = 12, PAD = 14, TOP = 16;
  const leaves = F.gl.reduce((a, g) => a + g.items.length, 0);
  const H = Math.max(460, leaves * 34 + 40);
  const cols = [F.income, [{ id: 'budget', label: 'Budget', v: F.total }], F.gl, F.gl.flatMap(g => g.items.map(it => Object.assign(it, { g: g.id })))];
  const k = Math.min(...cols.map(c => (H - TOP * 2 - PAD * Math.max(0, c.length - 1)) / (c.reduce((a, n) => a + n.v, 0) || 1)));
  const pos = {};
  cols.forEach((c, ci) => {
    const tot = c.reduce((a, n) => a + n.v * k, 0) + PAD * Math.max(0, c.length - 1);
    let y = ci === 3 ? TOP : (H - tot) / 2;
    c.forEach(n => { const h = Math.max(2, n.v * k); pos[n.id] = { x: colX[ci], y, h, out: y, in: y, ci }; y += h + PAD; });
  });
  const gColor = {}; F.gl.forEach((g, i) => gColor[g.id] = FLOW_COLORS[(i + 2) % FLOW_COLORS.length]);
  const color = id => id.startsWith('in_') ? (id === 'in_short' ? '#ff9a9a' : FLOW_COLORS[0]) : id === 'budget' ? FLOW_COLORS[1] : gColor[id] || gColor[(cols[3].find(n => n.id === id) || {}).g] || '#ccc';
  const links = [];
  F.income.forEach(n => links.push([n.id, 'budget', n.v]));
  F.gl.forEach(g => { links.push(['budget', g.id, g.v]); g.items.forEach(it => links.push([g.id, it.id, it.v])); });
  const ribbon = ([s, t, v]) => {
    const a = pos[s], b = pos[t], h = v * k, x0 = a.x + NW, x1 = b.x, xm = (x0 + x1) / 2;
    const y0 = a.out, y1 = b.in; a.out += h; b.in += h;
    return `<path d="M${x0},${y0}C${xm},${y0} ${xm},${y1} ${x1},${y1}L${x1},${y1 + h}C${xm},${y1 + h} ${xm},${y0 + h} ${x0},${y0 + h}Z" fill="${color(t === 'budget' ? s : t)}" fill-opacity=".78"><title>${esc(lab(s))} → ${esc(lab(t))}: ${fmt(v)}</title></path>`;
  };
  const all = cols.flat(), lab = id => (all.find(n => n.id === id) || {}).label || id;
  const pill = (x, y, text, anchor) => { const w = text.length * 6.6 + 16; const rx = anchor === 'end' ? x - w : x; return `<g><rect x="${rx}" y="${y - 11}" width="${w}" height="22" rx="6" fill="#ffffff" fill-opacity=".92"/><text x="${rx + 8}" y="${y + 4}" font-size="12" font-weight="600" fill="#15171c" font-family="Inter,system-ui,sans-serif">${esc(text)}</text></g>`; };
  let out = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px;display:block;margin:auto">`;
  out += links.map(ribbon).join('');
  out += all.map(n => { const p = pos[n.id]; return `<rect x="${p.x}" y="${p.y}" width="${NW}" height="${p.h}" rx="4" fill="${color(n.id)}"><title>${esc(n.label)}: ${fmt(n.v)}</title></rect>`; }).join('');
  out += all.map(n => { const p = pos[n.id], t = `${n.label}: ${fmt(n.v)}`, cy = p.y + p.h / 2; return p.ci === 0 ? pill(p.x + NW + 8, cy, t, 'start') : pill(p.x - 8, cy, t, 'end'); }).join('');
  return out + '</svg>';
}

V.budget_flow = () => {
  const F = buildFlow(), per = PER[F.per] ? F.per : 'month', PI = periodInfo(per, UI.sel), mode = UI.flowMode || 'auto';
  const sav = (F.gl.find(g => g.label === 'Saving & investing') || { v: 0 }).v;
  window._flowSVG = sankeySVG(F);
  const html = `<h1>Budget</h1>${tabs('budget', BUDGET_TABS, 'flow')}
  <div class="mnav"><button data-a="mStep" data-x="-${PI.n}">‹</button><div class="b" style="min-width:110px;text-align:center">${PI.name}</div><button data-a="mStep" data-x="${PI.n}">›</button><span class="sp"></span>
    ${perSeg('flowPer', per)}${seg('flowMode', [['auto', 'Actual where logged'], ['plan', 'Planned']], mode)}</div>
  <div class="kgrid k4" style="margin-top:16px">${kpi('Money in', fmt(F.totIn))}${kpi('Spent', fmt(F.totOut - sav))}${kpi('Saved & invested', `<span class="pos">${fmt(sav)}</span>`, F.totIn ? pct(sav / F.totIn) + ' of income' : '')}${kpi('Source', mode === 'plan' ? 'Plan' : F.anyActual ? 'Actual + plan' : 'Plan', mode === 'plan' ? 'Budget figures' : F.anyActual ? 'Planned where nothing is logged' : 'Nothing logged yet for this period')}</div>
  ${card('Where my money goes', `<div class="tw flow">${window._flowSVG}</div>`, `<button data-a="expFlow">⬇ Export graph</button>`)}
  <div class="note">Hover a ribbon to see the exact amount. Group your categories (Housing, Daily life, Lifestyle…) in the Budget plan tab. "Left over" is cash flow not yet allocated — it stays in Everyday account.</div>`;
  return { html, after: () => { } };
};

// ===================== PAY-YOURSELF SALARY · TRANSACTION IMPORT =====================
const BUDGET_TABS = [['month', 'Tracker'], ['smooth', 'Pay yourself'], ['tx', 'Transactions'], ['flow', 'Cash flow'], ['plan', 'Budget plan']];
const INCOME_CATS = [['i:mining', 'Income · mining'], ['i:music', 'Income · music'], ['i:rent', 'Income · rent'], ['i:otherIncome', 'Income · other']];
const SPECIAL_CATS = [['_tr', 'Transfer (not counted)'], ['_ig', 'Ignore']];
const IMPORT_ACCOUNTS = [['bankwest', 'Credit card', 'card'], ['westpac', 'Everyday account', 'bank'], ['wise', 'Savings account', 'bank'], ['n26', 'Second bank account', 'bank'], ['amp', 'High-interest savings', 'bank'], ['other', 'Other account', 'bank']];
const impLabel = k => (IMPORT_ACCOUNTS.find(a => a[0] === k) || [k, k])[1];
const catLabel = k => { const c = S.budget.cats.find(c => c.k === k); if (c) return c.label; const x = INCOME_CATS.concat(SPECIAL_CATS).find(x => x[0] === k); return x ? x[1] : 'Needs review'; };
const STARTER_RULES = {
  _tr: ['transfer', 'tfr ', 'osko', 'payment - thank you', 'payment thank you', 'payment received', 'payment by authority', 'credit card payment', 'card payment', 'wise australia', 'to wise', 'from wise', 'internal transfer', 'card repayment', 'own account', 'pay anyone', 'converted', 'top up', 'topped up'],
  'i:mining': ['salary', 'payroll', 'wages'],
  food: ['woolworths', 'coles', 'aldi', 'iga ', 'foodland', 'spudshed', 'pepito', 'grand lucky', 'bintang supermarket', 'circle k', 'indomaret', 'alfamart', 'frestive'],
  transport: ['bp ', 'shell', 'caltex', 'ampol', 'puma energy', 'uber trip', 'uber *trip', 'grab', 'gojek', 'bluebird', 'transperth', 'parking', 'pertamina', 'wilson parking'],
  travel: ['qantas', 'jetstar', 'virgin aus', 'airasia', 'garuda', 'batik air', 'lion air', 'booking.com', 'airbnb', 'agoda', 'expedia', 'hotel', 'webjet', 'traveloka', 'trip.com', 'scoot'],
  music: ['beatport', 'juno', 'pioneer', 'rekordbox', 'traxsource', 'bandcamp', 'splice', 'ableton', 'native instruments', 'soundcloud', 'djcity', 'serato', 'plugin'],
  leisure: [' bar', 'club', 'restaurant', 'cafe', 'coffee', 'mcdonald', 'kfc', 'hungry jack', 'uber eats', 'menulog', 'deliveroo', 'doordash', 'dan murphy', 'bws', 'liquor', 'cinema', 'ticketek', 'eventbrite', 'beach club', 'warung'],
  health: ['chemist', 'pharmacy', 'priceline', 'gym', 'fitness', 'physio', 'medical', 'dental', 'doctor', 'bupa', 'medibank', 'hcf', 'nib health', 'apotek'],
  subs: ['netflix', 'spotify', 'apple.com', 'itunes', 'google', 'youtube', 'disney', 'amazon prime', 'chatgpt', 'openai', 'telstra', 'optus', 'vodafone', 'telkomsel', 'icloud', 'microsoft', 'adobe', 'canva', 'dropbox', 'claude', 'anthropic'],
  housing: ['rent ', 'real estate', 'synergy', 'alinta', 'water corp', 'pln ', 'strata', 'bunnings', 'kmart', 'ikea'],
};
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ');
const merchantKey = d => norm(d).replace(/[0-9#*_\/\\.,:;-]+/g, ' ').replace(/\b(pty|ltd|au|aus|card|purchase|eftpos|visa|debit|credit|value date|xx+)\b/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(w => w.length > 1).slice(0, 2).join(' ');
function autoCat(t, acctType) {
  const d = ' ' + norm(t.t) + ' ';
  for (const r of S.rules || []) if (r.m && d.includes(r.m)) return r.c;
  // money moving to/from one of your other accounts is a transfer (e.g. paying the credit card card from Everyday account)
  if (IMPORT_ACCOUNTS.some(([k]) => k !== t.ac && k !== 'other' && new RegExp('\\b' + k + '\\b').test(d))) return '_tr';
  for (const [c, ks] of Object.entries(STARTER_RULES)) if (ks.some(k => d.includes(k))) { if (c.startsWith('i:') && t.a < 0) continue; if (S.budget.cats.some(x => x.k === c) || c.startsWith('_') || c.startsWith('i:')) return c; }
  if (t.a < 0) return '';              // expense we couldn't recognise → review
  return acctType === 'card' ? 'other' : ''; // card credit = refund; bank credit = income or transfer → review
}

// ---------- CSV parsing ----------
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; } else cur += ch;
  }
  row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows.map(r => r.map(x => x.trim()));
}
function parseDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = s.match(/^(\d{1,2})[\/\-. ](\d{1,2})[\/\-. ](\d{2,4})/))) { let y = m[3].length === 2 ? '20' + m[3] : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/))) { const i = MN.findIndex(x => x.toLowerCase() === m[2].toLowerCase()); if (i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}
const parseAmt = s => { s = String(s || '').trim(); if (!s) return null; const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bDR\b/i.test(s); const v = parseFloat(s.replace(/[^0-9.]/g, '')); return isNaN(v) ? null : neg ? -v : v; };
function detectColumns(rows) {
  const h = rows[0].map(x => x.toLowerCase()), hasHeader = h.some(x => /date|amount|debit|credit|description|narrative|narration/.test(x)) && !parseDate(rows[0][0]);
  const find = re => h.findIndex(x => re.test(x));
  if (hasHeader) {
    let desc = find(/^(narrative|narration|description|details|transaction details|merchant|payee)$/); if (desc < 0) desc = find(/narrat|descr|detail|merchant|payee|reference/);
    return { header: true, date: find(/date/), desc, amount: find(/^amount$|^amount \(|transaction amount/), debit: find(/debit/), credit: find(/credit/), cur: find(/^currency$/) };
  }
  const r = rows.find(r => parseDate(r[0])) || rows[0];
  const numCols = r.map((x, i) => [i, parseAmt(x)]).filter(([i, v]) => i > 0 && v !== null && /[0-9]/.test(r[i]) && !parseDate(r[i]));
  const txtCols = r.map((x, i) => [i, x.length]).filter(([i]) => i > 0 && !numCols.some(n => n[0] === i)).sort((a, b) => b[1] - a[1]);
  return { header: false, date: 0, desc: txtCols.length ? txtCols[0][0] : 2, amount: numCols.length ? numCols[0][0] : 1, debit: -1, credit: -1, cur: -1 };
}
function rowsToTx(rows, map, account) {
  const out = [];
  rows.slice(map.header ? 1 : 0).forEach(r => {
    const d = parseDate(r[map.date]); if (!d) return;
    let a = map.amount >= 0 ? parseAmt(r[map.amount]) : null;
    if (a === null && (map.debit >= 0 || map.credit >= 0)) { const de = parseAmt(r[map.debit]), cr = parseAmt(r[map.credit]); a = (cr ? Math.abs(cr) : 0) - (de ? Math.abs(de) : 0); }
    if (a === null || a === 0) return;
    const cur = map.cur >= 0 ? (r[map.cur] || 'AUD').toUpperCase() : 'AUD';
    out.push({ d, a, cur, t: (r[map.desc] || '').slice(0, 70), ac: account });
  });
  return out;
}

// ---------- store + aggregate ----------
const TX_KEEP_MONTHS = 4;
const txKey = t => [t.d, t.ac, Math.round(t.a * 100), norm(t.t).slice(0, 24)].join('|');
function recomputeFromTx() {
  const byM = {};
  (S.tx || []).forEach(t => { const ym = t.d.slice(0, 7); (byM[ym] = byM[ym] || []).push(t); });
  Object.entries(byM).forEach(([ym, list]) => {
    S.months[ym] = S.months[ym] || {}; const a = S.months[ym].actual = S.months[ym].actual || {};
    const cats = {}; S.budget.cats.forEach(c => cats[c.k] = 0); const inc = {};
    let review = 0;
    list.forEach(t => {
      const c = t.c || (t.a < 0 ? 'other' : '');
      if (!t.c) review++;
      if (c === '_tr' || c === '_ig' || !c) return;
      if (c.startsWith('i:')) { const f = c.slice(2); inc[f] = (inc[f] || 0) + t.a; return; }
      if (cats[c] === undefined) cats[c] = 0; cats[c] += -t.a;
    });
    a.expCats = Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, Math.round(v * 100) / 100]));
    INCOME_CATS.forEach(([k]) => { const f = k.slice(2); if (inc[f] !== undefined) a[f] = Math.round(inc[f] * 100) / 100; });
    a.fromTx = { n: list.length, review, acc: [...new Set(list.map(t => t.ac))] };
  });
}
function pruneTx() { const keep = addM(NOW, -(TX_KEEP_MONTHS - 1)); S.tx = (S.tx || []).filter(t => t.d.slice(0, 7) >= keep); }

// ---------- PAY YOURSELF ----------
function hubForecast(n = 18) {
  const P = S.pay, hub0 = +S.balances[P.hub] || 0, target = P.salary * P.bufferMonths;
  let hub = hub0; const pts = [];
  for (let i = 0; i < n; i++) {
    const ym = addM(NOW, i), inc = INC.reduce((a, k) => a + planFor(S, ym, k), 0);
    hub += inc - P.salary - (P.saveFixed || 0);
    let sweep = 0; if (P.sweep && hub > target) { sweep = hub - target; hub = target; }
    pts.push({ ym, inc, hub, sweep });
  }
  return { pts, target, hub0 };
}
V.budget_smooth = () => {
  const P = S.pay, F = hubForecast(18), months = F.hub0 / P.salary;
  const next12 = Array.from({ length: 12 }, (_, i) => addM(NOW, i));
  const avgInc = next12.reduce((a, ym) => a + incPlan(ym), 0) / 12;
  const sustainable = avgInc - (P.saveFixed || 0) - propertyMonthlyCosts(S);
  const low = F.pts.find(p => p.hub < P.salary);
  const last12 = Array.from({ length: 12 }, (_, i) => addM(NOW, i - 11)), nA = last12.filter(ym => incAct(ym) !== null).length;
  const rInc = sumAct(last12, 'income'), rExp = sumAct(last12, 'expenses');
  const roster = Array.from({ length: 12 }, (_, i) => addM(NOW, i));
  const cash = accounts(S).filter(a => a.cat === 'cash').map(a => [a.k, a.label]);
  const html = `<h1>Budget</h1>${tabs('budget', BUDGET_TABS, 'smooth')}
  <div class="sub">Lumpy income, steady life: every paycheck lands in your <b>hub</b> account; on the 1st of each month the hub pays you a fixed <b>salary</b>. Keep a buffer of a few months' salary in the hub and sweep anything above it into savings. A 2-month break then feels like any other month.</div>
  <div class="kgrid k4">${kpi('Hub balance (' + esc(accLabel(P.hub)) + ')', fmt(F.hub0), `Covers <b>${months.toFixed(1)}</b> months of salary`)}${kpi('Your monthly salary', fmt(P.salary), 'Paid from the hub on the 1st')}${kpi('Buffer target', fmt(F.target), P.bufferMonths + ' months of salary')}${kpi('Sustainable salary', fmt(sustainable), 'Avg planned income, next 12 months' + (P.saveFixed ? ', after fixed saving' : ''))}</div>
  ${low ? `<div class="alert bad">Your hub drops below one month of salary in <b>${ymL(low.ym)}</b> (${fmt(low.hub)}). Lower the salary, build the buffer first, or plan another swing.</div>` : `<div class="alert ok">Your hub never drops below one month of salary over the next 18 months with this roster.</div>`}
  <div class="grid g2" style="margin-top:4px">
    ${card('Settings', `<div class="form"><label>Hub account (where pay lands)${sel('pay.hub', P.hub, cash)}</label><label>Monthly salary to yourself${num('pay.salary', P.salary)}</label><label>Buffer (months of salary)${num('pay.bufferMonths', P.bufferMonths)}</label><label>Fixed monthly saving (ETF/Savings)${num('pay.saveFixed', P.saveFixed)}</label><label>Sweep surplus above buffer<span>${chk('pay.sweep', P.sweep)} to ${esc(accLabel(P.sweepTo))}</span></label><label>Surplus goes to${sel('pay.sweepTo', P.sweepTo, cash.concat([['etf', 'ETF portfolio']]))}</label></div>
      <div class="row" style="margin-top:10px"><button data-a="salaryEqBudget">Salary = my budget (${fmt(budgetTotal(S))})</button><button data-a="salaryEqSust">Salary = sustainable (${fmt(sustainable)})</button></div>`)}
    ${card('Work roster — next 12 months', `<div class="row" style="margin-bottom:10px"><span class="sm mu">Pattern: work</span><input type="number" id="rWork" value="1" class="xs"><span class="sm mu">month(s), off</span><input type="number" id="rOff" value="2" class="xs"><span class="sm mu">· pay per swing</span><input type="number" id="rPay" value="" placeholder="pay" class="sm"><span class="sm mu">from</span><input type="month" id="rFrom" value="${NOW}"><button class="pri" data-a="rosterApply">Apply</button></div>
      <div class="roster">${roster.map(ym => { const v = planFor(S, ym, 'mining'), o = isOverridden(S, ym, 'mining'); return `<div class="rm ${v > 0 ? 'on' : ''}"><div class="sm mu">${ymL(ym)}</div>${num(`months.${ym}.plan.mining`, Math.round(v), 'xs plan' + (o ? ' ovr' : ''))}<button class="ghost sm" data-a="rosterToggle" data-x="${ym}">${v > 0 ? 'Working' : 'Off'}</button></div>`; }).join('')}</div>
      <div class="note">These are your <b>planned</b> mining pays — they drive the forecast, the projections and the budget. Enter the actual pay in the Tracker when it lands.</div>`)}
  </div>
  <div style="margin-top:16px">${card('Hub forecast — 18 months', '<div class="chart lg"><canvas id="cHub"></canvas></div><div class="note">Bars: pay landing in the hub. Line: hub balance after paying your salary' + (P.sweep ? ' and sweeping anything above the buffer to ' + esc(accLabel(P.sweepTo)) : '') + '. Dashed: buffer target.</div>')}</div>
  <div class="grid g2" style="margin-top:16px">
    ${card('Judge yourself on 12 months, not one', `<div class="kgrid k3">${kpi('Avg income / month', rInc === null ? '—' : fmt(rInc / Math.max(nA, 1)), nA + ' of 12 months logged')}${kpi('Avg spending / month', rExp === null ? '—' : fmt(rExp / Math.max(last12.filter(ym => act(ym, 'expenses') !== null).length, 1)))}${kpi('12-month savings rate', rInc ? pct((rInc - (rExp || 0)) / rInc) : '—')}</div><div class="note">With your pattern any single month looks either amazing or terrible. These rolling averages are your real numbers.</div>`)}
    ${card('How to run it each month', `<ol class="sm" style="margin:0;padding-left:18px;line-height:1.9"><li>Pay lands in <b>${esc(accLabel(P.hub))}</b> — leave it there.</li><li>On the 1st, transfer <b>${fmt(P.salary)}</b> to your spending account (or set an automatic transfer).</li><li>Spend only from your salary. Big trips? Budget them inside it, or save for them separately.</li><li>If the hub is above <b>${fmt(F.target)}</b>, move the extra to ${esc(accLabel(P.sweepTo))}.</li><li>Update balances and import your statements in <a class="link" href="#budget-tx">Transactions</a>.</li></ol>`)}
  </div>`;
  const after = () => {
    const C = PAL();
    mk('cHub', 'bar', { labels: F.pts.map(p => ymL(p.ym)), datasets: [
      Object.assign(ds('Hub balance', F.pts.map(p => p.hub), C[0], { fill: true, borderWidth: 2.5, pointRadius: 3 }), { type: 'line', order: 0 }),
      Object.assign(ds('Buffer target', F.pts.map(() => F.target), C[2], { borderDash: [5, 4], borderWidth: 1.5 }), { type: 'line', order: 0 }),
      ds('Pay in', F.pts.map(p => p.inc), C[1] + '88', { borderRadius: 4, order: 1 }),
      ds('Swept to savings', F.pts.map(p => p.sweep || null), C[5], { borderRadius: 4, order: 1 })] });
  };
  return { html, after };
};

// ---------- TRANSACTIONS ----------
V.budget_tx = () => {
  const pend = window._pend;
  const months = [...new Set((S.tx || []).map(t => t.d.slice(0, 7)))].sort().reverse();
  const fm = UI.txMonth && months.includes(UI.txMonth) ? UI.txMonth : (months[0] || NOW);
  const list = (S.tx || []).map((t, i) => [t, i]).filter(([t]) => t.d.startsWith(fm) && (!UI.txAcc || t.ac === UI.txAcc) && (!UI.txReview || !t.c)).sort((a, b) => a[0].d < b[0].d ? 1 : -1);
  const monthTx = (S.tx || []).filter(t => t.d.startsWith(fm));
  const counted = t => t.c !== '_tr' && t.c !== '_ig' && !INCOME_CATS.some(x => x[0] === t.c) && t.a < 0;
  const byAcc = {}; monthTx.filter(counted).forEach(t => byAcc[t.ac] = (byAcc[t.ac] || 0) - t.a);
  const review = (S.tx || []).filter(t => !t.c).length;
  const catOptsAll = [['', '— needs review —']].concat(S.budget.cats.map(c => [c.k, (c.icon || '') + ' ' + c.label]), INCOME_CATS, SPECIAL_CATS);
  const fxNeed = pend ? [...new Set(pend.tx.map(t => t.cur).filter(c => c !== 'AUD'))] : [];
  const html = `<h1>Budget</h1>${tabs('budget', BUDGET_TABS, 'tx')}
  <div class="sub">Download a CSV statement from each bank (credit card, bank accounts…) and drop it here. Every transaction is sorted into a category, transfers between your own accounts are left out, and the Tracker fills itself in.</div>
  <div class="grid g2">
    ${card('1 · Import a statement', `<div class="form"><label>Which account is this file from?${sel('_ui.impAcc', UI.impAcc || 'bankwest', IMPORT_ACCOUNTS.map(a => [a[0], a[1]]), 'data-ui="impAcc"')}</label><label>CSV file<label class="btn" style="text-align:center">Choose file…<input type="file" accept=".csv,text/csv" id="txFile" style="display:none"></label></label></div>
      ${pend ? `<div class="note" style="margin-top:12px"><b>${esc(pend.name)}</b> → ${esc(impLabel(pend.ac))}: ${pend.tx.length} rows, ${pend.tx[0] ? dL(pend.tx.map(t => t.d).sort()[0]) + ' – ' + dL(pend.tx.map(t => t.d).sort().pop()) : ''}. ${pend.dup} already imported${pend.old ? `, ${pend.old} older than ${TX_KEEP_MONTHS} months (skipped)` : ''}.</div>
        <div class="form" style="margin-top:10px"><label>Date column${sel('_map.date', pend.map.date, pend.cols)}</label><label>Description column${sel('_map.desc', pend.map.desc, pend.cols)}</label><label>Amount column${sel('_map.amount', pend.map.amount, [[-1, '(use debit/credit)']].concat(pend.cols))}</label><label>Debit column${sel('_map.debit', pend.map.debit, [[-1, '—']].concat(pend.cols))}</label><label>Credit column${sel('_map.credit', pend.map.credit, [[-1, '—']].concat(pend.cols))}</label></div>
        ${fxNeed.length ? `<div class="alert warn" style="margin-top:10px">Some rows are in ${fxNeed.join(', ')}. Enter today's rate (AUD for 1 unit):${fxNeed.map(c => ` ${c} <input type="number" step="any" data-p="fx.${c}" data-t="num" value="${S.fx[c] || ''}" class="sm">`).join('')}</div>` : ''}
        <div class="tw" style="margin-top:10px;max-height:200px;overflow:auto"><table>${pend.tx.slice(0, 6).map(t => `<tr><td class="sm">${dL(t.d)}</td><td class="sm">${esc(t.t)}</td><td class="n ${sgn(t.a)}">${t.cur !== 'AUD' ? t.cur + ' ' : ''}${fmt2(t.a)}</td></tr>`).join('')}</table></div>
        <div class="row" style="margin-top:10px"><button class="pri" data-a="txCommit" ${fxNeed.some(c => !S.fx[c]) ? 'disabled' : ''}>Add ${pend.tx.length - pend.dup - pend.old} transactions</button><button data-a="txCancel">Cancel</button></div>`
      : `<div class="note" style="margin-top:12px"><b>Where to get the files:</b> in your banking app or website, look for Export / Download statement › CSV. Works on iPhone too: save the file to Files, then choose it here.</div>`}`)}
    ${card('2 · Where your money went — ' + ymL(fm), `<div class="row" style="margin-bottom:8px">${months.length ? sel('_ui.txMonth', fm, months.map(m => [m, ymL(m)]), 'data-ui="txMonth"') : ''}${review ? `<span class="chip warn">${review} need review</span>` : '<span class="chip ok">All categorised</span>'}</div>
      ${Object.keys(byAcc).length ? `<div class="list">${Object.entries(byAcc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="li"><span class="ic">${(IMPORT_ACCOUNTS.find(a => a[0] === k) || [])[2] === 'card' ? '💳' : '🏦'}</span><div class="b">${esc(impLabel(k))}</div><span class="sp"></span><div class="b">${fmt(v)}</div></div>`).join('')}<div class="li"><span class="ic">Σ</span><div class="b">Total spending</div><span class="sp"></span><div class="b">${fmt(Object.values(byAcc).reduce((a, x) => a + x, 0))}</div></div></div>
      <div class="note">Spending is counted where it happens (on the card, in Savings…). Paying off your credit card from your bank account is a transfer, so it's never counted twice. Totals feed ${ymL(fm)} in the Tracker automatically.</div>` : '<div class="empty mu sm">No transactions yet. Import a statement to see your spending by account and category.</div>'}`)}
  </div>
  <div style="margin-top:16px">${card('3 · Check the categories', `<div class="row" style="margin-bottom:10px">${sel('_ui.txAcc', UI.txAcc || '', [['', 'All accounts']].concat(IMPORT_ACCOUNTS.map(a => [a[0], a[1]])), 'data-ui="txAcc"')}<label class="sm"><input type="checkbox" data-a="txReviewToggle" ${UI.txReview ? 'checked' : ''}> Needs review only</label><span class="sp"></span><span class="sm mu">Change a category and the app remembers that merchant for next time.</span></div>
    <div class="tw" style="max-height:520px;overflow:auto"><table><tr><th>Date</th><th>Account</th><th>Description</th><th class="n">Amount</th><th>Category</th><th></th></tr>
    ${list.length ? list.map(([t, i]) => `<tr><td class="sm" style="white-space:nowrap">${dL(t.d)}</td><td><span class="chip">${esc(impLabel(t.ac))}</span></td><td class="sm">${esc(t.t)}</td><td class="n ${sgn(t.a)}">${fmt2(t.a)}</td><td>${`<select data-txcat="${i}" class="${t.c ? '' : 'needs'}">${catOptsAll.map(([k, l]) => `<option value="${k}" ${k === (t.c || '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`}</td><td><button class="ghost" data-a="txDel" data-x="${i}">✕</button></td></tr>`).join('') : '<tr><td colspan="6" class="mu">Nothing to show.</td></tr>'}</table></div>
    <div class="note">Detail is kept for the last ${TX_KEEP_MONTHS} months; older months stay in the Tracker as category totals. Uncategorised spending counts as "Other" until you review it.</div>`)}</div>
  <div style="margin-top:16px">${card('Your rules', (S.rules || []).length ? `<div class="tw"><table><tr><th>If the description contains</th><th>Category</th><th></th></tr>${S.rules.map((r, i) => `<tr><td>${txt(`rules.${i}.m`, r.m)}</td><td>${esc(catLabel(r.c))}</td><td><button class="ghost" data-a="ruleDel" data-x="${i}">✕</button></td></tr>`).join('')}</table></div>` : '<div class="mu sm">No custom rules yet — they appear as you correct categories. Built-in rules already know common merchants (Woolworths, Coles, Qantas, Jetstar, Grab, Gojek, Netflix, Spotify, Beatport…).</div>')}</div>`;
  return { html, after: () => { } };
};

// ===================== PRIVACY LOCK (PIN + Touch ID on the Mac app) =====================
let UNLOCKED = false, lastActive = Date.now(), DESK = null, pinBuf = '';
const SEC = () => S.security || (S.security = { enabled: false, pinHash: null, salt: null, autoLockMin: 5, touchId: false });
function isLocked() { return SEC().enabled && !!SEC().pinHash && !UNLOCKED; }
async function hashPin(pin, salt) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
function lockNow() { if (!SEC().enabled || !SEC().pinHash) return; UNLOCKED = false; pinBuf = ''; closeModal(); render(); setTimeout(autoTouchId, 300); }
function unlock() { UNLOCKED = true; lastActive = Date.now(); pinBuf = ''; render(); }

// Touch ID: macOS LocalAuthentication through osascript (JavaScript for Automation). Needs the app's "full-access" permission.
const TOUCH_JXA = `ObjC.import('LocalAuthentication');ObjC.import('Foundation');var c=$.LAContext.alloc.init;var r='pending';var e=Ref();
if(!c.canEvaluatePolicyError(1,e)){r='nobio'}else{c.evaluatePolicyLocalizedReasonReply(1,'unlock Wealth & Freedom',function(ok,err){r=ok?'ok':'fail'});
var t=0;while(r==='pending'&&t<900){$.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(0.1));t++}}r`;
function touchAvailable() { return !!(DESK && DESK.childProcess && !DESK._pending); }
function touchId() {
  return new Promise(res => {
    if (!touchAvailable()) return res('unavailable');
    let out = ''; const p = DESK.childProcess.spawn('osascript', ['-l', 'JavaScript', '-e', TOUCH_JXA]);
    const to = setTimeout(() => { p.kill().catch(() => { }); res('timeout'); }, 95000);
    p.stdout.on('data', d => out += d);
    p.on('error', e => { clearTimeout(to); res('error:' + (e && e.message || e)); });
    p.on('exit', () => { clearTimeout(to); res(out.trim() || 'fail'); });
  });
}
let touchBusy = false;
async function tryTouchId(manual) {
  if (touchBusy || !isLocked()) return; touchBusy = true; setLockMsg('Touch the fingerprint sensor…');
  const r = await touchId(); touchBusy = false;
  if (r === 'ok') return unlock();
  setLockMsg(r === 'nobio' ? 'Touch ID isn\'t set up on this Mac — use your PIN.' : r === 'fail' ? 'Not recognised — try again or use your PIN.' : manual ? 'Touch ID isn\'t available here (' + r.slice(0, 60) + ') — use your PIN.' : 'Enter your PIN');
}
function autoTouchId() { if (isLocked() && SEC().touchId && touchAvailable() && document.visibilityState === 'visible') tryTouchId(false); }
function setLockMsg(t) { const el = document.getElementById('lockMsg'); if (el) el.textContent = t; }

function lockScreen() {
  return `<div class="lock"><div class="lockbox"><img src="brand/icon-180.png" alt="" class="lockicon"><h2 style="font-size:20px;margin:14px 0 4px">Wealth & Freedom</h2><div class="mu sm" id="lockMsg">${SEC().touchId && touchAvailable() ? 'Use Touch ID or your PIN' : 'Enter your PIN'}</div>
    <div class="dots">${[0, 1, 2, 3, 4, 5].slice(0, Math.max(4, SEC().pinLen || 4)).map(i => `<i class="${i < pinBuf.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="pinKey" data-x="${n}">${n}</button>`).join('')}<button data-a="pinKey" data-x="del" class="ghostk">⌫</button><button data-a="pinKey" data-x="0">0</button>${SEC().touchId && touchAvailable() ? `<button data-a="touchUnlock" class="ghostk" title="Touch ID">${ICONS.finger}</button>` : '<span></span>'}</div>
    <button class="ghost sm" style="margin-top:14px" data-a="forgotPin">Forgot PIN?</button></div></div>`;
}
async function pinKey(k) {
  if (k === 'del') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 8) pinBuf += k;
  const len = SEC().pinLen || 4;
  if (pinBuf.length >= len) {
    const ok = (await hashPin(pinBuf, SEC().salt)) === SEC().pinHash;
    if (ok) return unlock();
    pinBuf = ''; render(); setLockMsg('Wrong PIN'); const b = document.querySelector('.lockbox'); if (b) { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); }
    return;
  }
  render();
}
document.addEventListener('keydown', e => { if (!isLocked() || (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))) return; if (/^[0-9]$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('del'); });
['mousemove', 'keydown', 'click', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
setInterval(() => { if (SEC().enabled && UNLOCKED && SEC().autoLockMin > 0 && Date.now() - lastActive > SEC().autoLockMin * 60000) lockNow(); }, 15000);
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else { if (SEC().enabled && UNLOCKED && hiddenAt && SEC().autoLockMin > 0 && Date.now() - hiddenAt > SEC().autoLockMin * 60000) lockNow(); else if (isLocked()) setTimeout(autoTouchId, 300); }
});

function securityCard() {
  const s = SEC();
  return card('Privacy lock', `<div class="sm mu" style="margin-bottom:12px">Ask for Face ID, Touch ID or a PIN before showing any amount. Locks again after a few minutes away.</div>
    ${s.pinHash ? `<div class="form"><label>Lock the app<span>${chk('security.enabled', s.enabled)} ${s.enabled ? 'on' : 'off'}</span></label><label>Auto-lock after (minutes, 0 = never)${num('security.autoLockMin', s.autoLockMin)}</label>
      <label>Face ID / Touch ID<span>${chk('security.touchId', s.touchId) + ' use Face ID / Touch ID'}</span></label></div>
      <div class="row" style="margin-top:12px"><button data-a="setupPin">Change PIN</button><button data-a="testTouch">Set up Face ID / Touch ID</button><button data-a="lockBtn">Lock now</button></div>`
    : `<button class="pri" data-a="setupPin">Set a PIN to turn on the lock</button>`}
    <div class="note">This is a privacy screen: it stops someone glancing at or opening the app. Face ID / Touch ID uses a passkey kept on this device — set it up once on each device.</div>`);
}
const PIN_ACTIONS = {
  pinKey: k => pinKey(k),
  touchUnlock: () => tryTouchId(true),
  lockBtn: () => lockNow(),
  setupPin: () => modal(`<h2>${SEC().pinHash ? 'Change' : 'Choose'} your PIN</h2><p class="mu sm">4 to 6 digits. You'll type it to open the app (or use Touch ID on the Mac).</p><div class="form" style="margin-top:10px"><label>New PIN<input type="password" inputmode="numeric" id="pin1" maxlength="6" autocomplete="off"></label><label>Repeat PIN<input type="password" inputmode="numeric" id="pin2" maxlength="6" autocomplete="off"></label></div><div class="row" style="margin-top:14px"><button class="pri" data-a="savePin">Save PIN</button><button data-a="closeModal">Cancel</button></div>`),
  savePin: async () => {
    const a = document.getElementById('pin1').value, b = document.getElementById('pin2').value;
    if (!/^[0-9]{4,6}$/.test(a)) return toast('Use 4 to 6 digits'); if (a !== b) return toast('The two PINs differ');
    const s = SEC(); s.salt = uid() + uid(); s.pinHash = await hashPin(a, s.salt); s.pinLen = a.length; s.enabled = true; UNLOCKED = true;
    closeModal(); commit('Privacy lock PIN set'); render(true); toast('Lock is on — PIN saved');
  },
  testTouch: async () => {
    if (!DESK) return toast('Open the installed Mac app to use Touch ID');
    try { const st = await DESK.permissions.request(['full-access']); if (st['full-access'] !== 'granted') return toast('Touch ID needs the app permission — allow it in the dialog'); } catch (e) { return toast('Could not ask for the permission: ' + e.message); }
    if (DESK._pending) DESK = DESK._pending;
    const r = await touchId(); toast(r === 'ok' ? 'Touch ID works ✓' : r === 'nobio' ? 'Touch ID is not set up on this Mac' : 'Touch ID failed: ' + r.slice(0, 80));
    if (r === 'ok' && !SEC().touchId) { SEC().touchId = true; commit('Touch ID turned on'); render(true); }
  },
  forgotPin: () => modal(`<h2>Forgot your PIN?</h2><p class="mu sm">You can remove the lock and choose a new PIN. Your financial data is not affected.</p><div class="row" style="margin-top:14px"><button class="pri danger" data-a="resetPin">Remove lock</button><button data-a="closeModal">Cancel</button></div>`),
  resetPin: () => { const s = SEC(); s.enabled = false; s.pinHash = null; UNLOCKED = true; closeModal(); commit('Privacy lock removed (forgotten PIN)'); render(); toast('Lock removed — set a new PIN in Settings'); },
};

// ===================== ROUTER, EVENTS, ACTIONS =====================
const SUBTABS = {
  invest: [['etf', 'ETFs'], ['wise', 'Savings → ETF'], ['super', 'Superannuation']],
  tools: [['goals', 'Goals'], ['quarterly', 'Quarterly'], ['annual', 'Annual'], ['projections', 'Projections'], ['freedom', 'Financial freedom'], ['calc', 'Calculators']],
};
const TITLES = { overview: 'Overview', portfolio: 'Portfolio', analysis: 'Analysis', budget: 'Budget', invest: 'Invest', tools: 'Tools', settings: 'Settings' };
function route() {
  const h = (location.hash || '').slice(1) || 'overview'; const [sec, tab] = h.split('-');
  return TITLES[sec] ? [sec, tab || null] : ['overview', null];
}
function shell() {
  const [sec] = route(), s = SUM();
  document.getElementById('side').innerHTML = `<div class="brand"><img class="logo" src="brand/icon-64.png" alt=""> Wealth <b>&</b> Freedom</div>
    <div class="snw"><div class="mu sm">Net worth</div><div class="b">${fmt(s.total)}</div></div>
    <nav>${SECTIONS.map(([k, l, ic]) => `<a href="#${k}" class="${sec === k ? 'on' : ''}"><span class="ni">${ic}</span><span>${l}</span></a>`).join('')}</nav>
    <div class="sbot"><a href="#settings" class="${sec === 'settings' ? 'on' : ''}"><span class="ni">${ICONS.settings}</span><span>Settings</span></a><div class="sync sm"></div></div>`;
  document.getElementById('top').innerHTML = `<div class="tt">${TITLES[sec]}</div><span class="sp"></span><span class="chip ac hide-m">${scLabel(curSc())} scenario</span>
    <button class="icon" title="${S.settings.hide ? 'Show' : 'Hide'} amounts" data-a="toggleHide">${S.settings.hide ? ICONS.eyeOff : ICONS.eye}</button>
    ${SEC().enabled && SEC().pinHash ? `<button class="icon" title="Lock now" data-a="lockBtn">${ICONS.lock}</button>` : ''}<button class="icon" title="Theme" data-a="toggleTheme">${S.settings.theme === 'light' ? ICONS.moon : ICONS.sun}</button><a class="icon show-m" href="#settings">${ICONS.settings}</a><button class="install" id="installBtn" hidden></button>`; if (window._inst) window._inst();
  document.getElementById('bnav').innerHTML = SECTIONS.map(([k, l, ic]) => `<a href="#${k}" class="${sec === k ? 'on' : ''}"><span class="ni">${ic}</span><span>${l}</span></a>`).join('');
  if (cloud.lastStatus) setStatus(...cloud.lastStatus);
}
function render(keepScroll) {
  const y = window.scrollY;
  document.body.classList.toggle('light', S.settings.theme === 'light');
  document.body.classList.toggle('hidden', !!S.settings.hide);
  if (isLocked()) {
    document.body.classList.add('locked'); charts.forEach(c => c.destroy()); charts = [];
    ['side', 'top', 'bnav'].forEach(id => document.getElementById(id).innerHTML = '');
    document.getElementById('view').innerHTML = lockScreen(); return;
  }
  document.body.classList.remove('locked');
  const [sec, tab] = route();
  shell();
  charts.forEach(c => c.destroy()); charts = [];
  let v;
  try {
    if (SUBTABS[sec]) {
      const t = tab || SUBTABS[sec][0][0], fn = V[sec + '_' + t] || V[sec + '_' + SUBTABS[sec][0][0]];
      v = fn(); v.html = `<h1>${TITLES[sec]}</h1>${tabs(sec, SUBTABS[sec], t)}` + v.html.replace(/^\s*<h1>.*?<\/h1>/, '');
    } else if (sec === 'budget' && tab === 'plan') v = V.budget_plan();
    else if (sec === 'budget' && tab === 'flow') v = V.budget_flow();
    else if (sec === 'budget' && tab === 'smooth') v = V.budget_smooth();
    else if (sec === 'budget' && tab === 'tx') v = V.budget_tx();
    else if (sec === 'portfolio') v = V.portfolio(tab);
    else v = V[sec]();
  } catch (e) { console.error(e); v = { html: `<div class="alert bad">Display error: ${esc(e.message)}</div>`, after: () => { } }; }
  document.getElementById('view').innerHTML = v.html;
  try { v.after(); } catch (e) { console.error(e); }
  if (keepScroll) window.scrollTo(0, y);
}
window.addEventListener('hashchange', () => { render(false); window.scrollTo(0, 0); });

const FRIENDLY = p => p.replace(/^balances\.(\w+)$/, (m, k) => accLabel(k) + ' balance').replace(/^targets\.(\w+)\.(\w+)$/, (m, k, f) => accLabel(k) + ' goal · ' + f).replace(/^qgoals\.(\d+)\.(\w+)$/, (m, i, f) => `Quarterly goal "${(S.qgoals[i] || {}).title || i}" · ${f}`).replace(/^custom\.(\d+)\.(\w+)$/, (m, i, f) => `${(S.custom[i] || {}).name || 'Asset'} · ${f}`);
function setEtfTotal(v) { const H = S.etf.holdings, cur = etfValue(S); v = Math.max(0, +v || 0); if (cur > 0) H.forEach(h => h.value = Math.round((+h.value || 0) / cur * v * 100) / 100); else H[0].value = v; }
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'impFile') return importFile(el.files[0]);
  if (el.id === 'txFile') return loadStatement(el.files[0]);
  if (el.dataset.p && el.dataset.p.startsWith('_map.') && window._pend) { const P = window._pend; P.map[el.dataset.p.slice(5)] = +el.value; buildPending(); render(true); return; }
  if (el.dataset.txcat !== undefined) { setTxCat(+el.dataset.txcat, el.value); return; }
  if (el.dataset.calc) { UI.calc[el.dataset.calc] = +el.value; saveUI(); render(true); return; }
  if (el.dataset.wi) { UI.whatif[el.dataset.wi] = el.type === 'month' ? el.value : +el.value; saveUI(); render(true); return; }
  if (el.dataset.ui) { UI[el.dataset.ui] = isNaN(+el.value) ? el.value : +el.value; saveUI(); render(true); return; }
  if (el.dataset.uiNum) { UI[el.dataset.uiNum] = +el.value || 0; saveUI(); render(true); return; }
  const p = el.dataset.p; if (!p) return;
  let v = el.dataset.t === 'num' ? (el.value === '' ? null : +el.value) : el.dataset.t === 'bool' ? el.checked : el.value;
  if (p === '_etfTotal') { const old = etfValue(S); setEtfTotal(v); commit(`ETF balance: ${fmt2(old)} → ${fmt2(etfValue(S))}`); render(true); return; }
  const old = getPath(S, p);
  const mAnn = p.match(/^annual\.(\d+)\.items\.(\w+)\.revised$/);
  if (mAnn && old !== v) S.annual[mAnn[1]].history.push({ ts: new Date().toISOString().slice(0, 16).replace('T', ' '), key: mAnn[2], from: old, to: v });
  setPath(S, p, v);
  if (p.startsWith('weekly.done.')) weeklyCheck();
  if (/^ob\.valuations/.test(p)) { const l = obLatest(S); if (l && l.value) S.balances.ob = +l.value; }
  const logIt = /^(balances|targets|qgoals|annual|wise|moves|scenarios|plan|superP|settings|custom|liabilities|budget|costBasis|targetAlloc)\./.test(p) || /\.plan\./.test(p);
  commit(logIt && !/settings\.(hide|theme)/.test(p) ? `${FRIENDLY(p)}: ${old ?? '—'} → ${v ?? '—'}` : null);
  render(true);
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]'); if (!el) return;
  if (el.dataset.a === 'closeModalBg' && e.target !== el) return;
  const fn = A[el.dataset.a]; if (fn) { e.preventDefault(); fn(el.dataset.x, el); }
});

const A = {
  closeModalBg: closeModal, closeModal,
  setUI: (x, el) => { UI[el.dataset.k] = x; saveUI(); render(true); },
  toggleHide: () => { S.settings.hide = !S.settings.hide; commit(); render(true); },
  toggleTheme: () => { S.settings.theme = S.settings.theme === 'light' ? 'dark' : 'light'; commit(); render(true); },
  toggleSlice: c => { const ch = window._alloc; if (!ch) return; const i = window._allocKeys.indexOf(c); if (i < 0) return; ch.toggleDataVisibility(i); ch.update(); document.querySelectorAll('.lg')[i].classList.toggle('off'); },
  toggleGrp: c => { UI.open[c] = UI.open[c] === false; saveUI(); render(true); },
  gotoNow: () => { UI.sel = NOW; UI.year = CUR_YEAR; saveUI(); render(true); },
  selMonth: x => { UI.sel = x; UI.year = +x.slice(0, 4); saveUI(); render(true); },
  mStep: x => { UI.sel = addM(UI.sel, +x); UI.year = +UI.sel.slice(0, 4); saveUI(); render(true); },
  resetPlan: f => { const m = S.months[UI.sel]; if (m && m.plan) delete m.plan[f]; commit(`Planned ${f} for ${UI.sel} reset`); render(true); },
  snapMonth: () => { const ym = UI.sel; S.months[ym] = S.months[ym] || {}; const a = S.months[ym].actual = S.months[ym].actual || {}; a.snap = balancesNow(S); a.snapDate = TODAY; a.netWorth = Math.round(summary(a.snap, S).total * 100) / 100; commit(`Balance snapshot saved for ${ym}`); render(true); toast('Balances saved for ' + ymL(ym)); },
  addAsset: () => modal(`<h2>Add an asset</h2><div class="form" style="margin-top:12px"><label>Name<input type="text" id="naName" placeholder="e.g. Crypto, car,  bank"></label><label>Category<select id="naCat">${catOpts().map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label><label>Institution<input type="text" id="naInst" placeholder="optional"></label><label>Current value (AUD)<input type="number" id="naVal"></label><label>Cost base (optional)<input type="number" id="naCost"></label><label>Growth %/yr (blank = scenario)<input type="number" id="naG"></label></div><div class="row" style="margin-top:14px"><button class="pri" data-a="addAssetOk">Add asset</button><button data-a="closeModal">Cancel</button></div>`),
  addAssetOk: () => { const n = document.getElementById('naName').value.trim(); if (!n) return toast('Give it a name'); const id = uid(), g = document.getElementById('naG').value; S.custom.push({ id, name: n, cat: document.getElementById('naCat').value, inst: document.getElementById('naInst').value, value: +document.getElementById('naVal').value || 0, cost: +document.getElementById('naCost').value || 0, growthPct: g === '' ? null : +g }); S.targets['c_' + id] = { target: null, date: '' }; closeModal(); commit(`Asset added: ${n}`); render(true); },
  delAsset: id => { const i = S.custom.findIndex(c => c.id === id); if (i < 0) return; modal(`<h2>Delete ${esc(S.custom[i].name)}?</h2><p class="mu">Its value (${fmt(S.custom[i].value)}) will be removed from your net worth.</p><div class="row"><button class="pri danger" data-a="delAssetOk" data-x="${id}">Delete</button><button data-a="closeModal">Cancel</button></div>`); },
  delAssetOk: id => { const i = S.custom.findIndex(c => c.id === id); const n = S.custom[i].name; S.custom.splice(i, 1); delete S.targets['c_' + id]; closeModal(); commit(`Asset deleted: ${n}`); render(true); },
  renameAcc: k => modal(`<h2>Rename account</h2><div class="form" style="margin-top:10px"><label>Name<input type="text" id="accName" value="${esc(accLabel(k))}"></label></div><div class="row" style="margin-top:14px"><button class="pri" data-a="renameOk" data-x="${k}">Save</button><button data-a="closeModal">Cancel</button></div>`),
  renameOk: k => { const v = document.getElementById('accName').value.trim(); if (!v) return toast('Give it a name'); S.labels = S.labels || {}; S.labels[k] = v; closeModal(); commit(`Account renamed: ${v}`); render(true); },
  addDebt: () => { S.liabilities.push({ id: uid(), name: 'New loan', kind: 'loan', balance: 0, ratePct: 0, payment: 0 }); commit('Liability added'); location.hash = '#portfolio-debts'; render(true); },
  delDebt: i => { const l = S.liabilities.splice(+i, 1)[0]; commit(`Liability deleted: ${l.name}`); render(true); },
  addMove: () => { S.moves.push({ id: uid(), label: 'New movement', from: 'wise', to: 'etf', amount: 0, date: addM(NOW, 1), all: false, done: false }); commit('Movement added'); render(true); },
  delMove: i => { S.moves.splice(+i, 1); commit('Movement deleted'); render(true); },
  doMove: i => { const m = S.moves[+i], src = accVal(m.from), amt = m.all ? src : Math.min(+m.amount, src); modal(`<h2>${esc(m.label)}</h2><p>${fmt2(amt)} leaves <b>${accLabel(m.from)}</b> and goes into <b>${accLabel(m.to)}</b>. Net worth unchanged.</p><div class="form"><label>Amount actually moved<input type="number" id="mvAmt" value="${Math.round(amt * 100) / 100}"></label></div><div class="row" style="margin-top:12px"><button class="pri" data-a="doMoveOk" data-x="${i}">Confirm</button><button data-a="closeModal">Cancel</button></div>`); },
  doMoveOk: i => {
    const m = S.moves[+i], amt = +document.getElementById('mvAmt').value || 0;
    const adj = (k, d) => { if (k === 'etf') S.etf.holdings[0].value += d; else if (k.startsWith('c_')) { const c = S.custom.find(x => 'c_' + x.id === k); if (c) c.value += d; } else S.balances[k] = (+S.balances[k] || 0) + d; };
    adj(m.from, -amt); adj(m.to, amt);
    if (m.to === 'etf') S.etf.tx.push({ id: uid(), date: NOW, type: 'receivable', amount: amt, holding: S.etf.holdings[0].id, note: m.label });
    if (!m.from.startsWith('c_') && m.from !== 'etf' && Math.abs(S.balances[m.from]) < 0.01) S.balances[m.from] = 0;
    m.done = true; m.doneDate = TODAY; m.amount = amt; closeModal(); commit(`Movement done: ${m.label} (${fmt2(amt)})`); render(true);
  },
  addVal: () => { const v = +document.getElementById('valAmt').value; if (!v) return toast('Value missing'); S.ob.valuations.push({ id: uid(), date: document.getElementById('valDate').value || NOW, value: v, note: document.getElementById('valNote').value }); S.balances.ob = +obLatest(S).value; commit(`Private inv. valuation: ${fmt(v)}`); render(true); },
  delVal: i => { S.ob.valuations.splice(+i, 1); if (S.ob.valuations.length) S.balances.ob = +obLatest(S).value; commit('Private inv. valuation deleted'); render(true); },
  addCat: () => { S.budget.cats.push({ k: uid(), label: 'New category', icon: '•', monthly: 0 }); commit('Budget category added'); render(true); },
  delCat: i => { const c = S.budget.cats.splice(+i, 1)[0]; commit(`Budget category deleted: ${c.label}`); render(true); },
  addHolding: () => { S.etf.holdings.push({ id: uid(), name: 'New ETF', category: '', value: 0, targetPct: 0 }); commit('ETF line added'); render(true); },
  delHolding: i => { if (S.etf.holdings.length <= 1) return toast('Keep at least one line'); if (S.etf.holdings[+i].value) return toast('Set its value to 0 first'); S.etf.holdings.splice(+i, 1); commit('ETF line deleted'); render(true); },
  planAmtGo: () => { UI.planAmt = +document.getElementById('planAmt').value || 0; saveUI(); render(true); },
  addTx: () => {
    const amt = +document.getElementById('txAmt').value; if (!amt) return toast('Amount missing');
    const t = { id: uid(), date: document.getElementById('txDate').value || NOW, type: document.getElementById('txType').value, amount: amt, holding: document.getElementById('txHold').value, note: document.getElementById('txNote').value };
    S.etf.tx.push(t);
    if (document.getElementById('txApply').checked) { const h = S.etf.holdings.find(x => x.id === t.holding); const sign = t.type === 'divCash' ? 0 : ['fee', 'tax', 'sale'].includes(t.type) ? -1 : 1; if (h) h.value = (+h.value || 0) + sign * amt; }
    commit(`ETF transaction: ${t.type} ${fmt2(amt)}`); render(true); toast('Transaction logged');
  },
  delTx: i => { S.etf.tx.splice(+i, 1); commit('ETF transaction deleted'); render(true); },
  setThr: v => { S.wise.threshold = +v; commit(`Savings threshold: ${fmt(+v)}`); render(true); },
  amtEqThr: () => { S.wise.transferAmount = S.wise.threshold; commit('Transfer amount = threshold'); render(true); },
  addWT: () => {
    const amt = +document.getElementById('wtAmt').value; if (!amt) return toast('Amount missing'); if (amt > S.balances.wise + 0.01) return toast('More than your Savings balance');
    const date = document.getElementById('wtDate').value || NOW, hid = document.getElementById('wtHold').value, note = document.getElementById('wtNote').value;
    S.balances.wise -= amt; const h = S.etf.holdings.find(x => x.id === hid) || S.etf.holdings[0]; h.value = (+h.value || 0) + amt;
    S.etf.tx.push({ id: uid(), date, type: 'wise', amount: amt, holding: h.id, note: note || 'Savings → ETF transfer' }); S.wise.realTransfers.unshift({ date, amount: amt, note });
    commit(`Actual Savings → ETF transfer: ${fmt2(amt)}`); render(true); toast('Transfer logged');
  },
  addSL: () => { const amt = +document.getElementById('slAmt').value; if (!amt) return toast('Amount missing'); S.superP.log.unshift({ date: document.getElementById('slDate').value || NOW, type: document.getElementById('slType').value, amount: amt }); commit('Super entry added'); render(true); },
  delSL: i => { S.superP.log.splice(+i, 1); commit(); render(true); },
  addQ: q => { S.qgoals.push({ id: uid(), year: UI.qYear, q: +q, title: 'New goal', target: 1000, achieved: 0, deadline: qEndDate(UI.qYear, +q), unit: 'AUD', dir: 'min', status: 'auto', comment: '' }); commit(`Q${q} ${UI.qYear} goal created`); render(true); },
  delQ: i => { const g = S.qgoals.splice(+i, 1)[0]; commit(`Quarterly goal "${g.title}" deleted`); render(true); },
  postponeQ: i => { const g = S.qgoals[+i], from = `Q${g.q} ${g.year}`; if (g.q === 4) { g.q = 1; g.year++; } else g.q++; g.deadline = qEndDate(g.year, g.q); g.comment = (g.comment ? g.comment + ' · ' : '') + 'postponed from ' + from; commit(`Goal "${g.title}" postponed to Q${g.q} ${g.year}`); render(true); },
  newYear: () => { const ys = Object.keys(S.annual).map(Number).sort(), last = ys[ys.length - 1], ny = last + 1, items = {}; Object.entries(S.annual[last].items).forEach(([k, it]) => items[k] = { initial: it.revised, revised: it.revised, manual: null }); S.annual[ny] = { items, history: [] }; UI.aYear = ny; saveUI(); commit(`Year ${ny} created`); render(true); },
  expFlow: () => { const svg = (window._flowSVG || '').replace(/(<svg[^>]*>)/, '$1<rect width="100%" height="100%" fill="#0f1115"/>'); saveFile(`cash-flow-${periodInfo(PER[UI.flowPer] ? UI.flowPer : 'month', UI.sel).name.replace(/ /g, '-')}.svg`, svg, 'text'); },
  openMonth: x => { UI.sel = x; UI.year = +x.slice(0, 4); UI.bPer = 'month'; saveUI(); render(true); },
  flowPeriod: () => { UI.flowPer = UI.bPer; saveUI(); location.hash = '#budget-flow'; },
  txCommit: () => {
    const P = window._pend; if (!P) return; const type = (IMPORT_ACCOUNTS.find(a => a[0] === P.ac) || [])[2];
    const add = P.fresh.map(t => { const x = Object.assign({}, t); if (x.cur !== 'AUD') { x.t = `${x.t} (${x.cur} ${x.a})`; x.a = Math.round(x.a * (S.fx[x.cur] || 0) * 100) / 100; } delete x.cur; x.c = autoCat(x, type); return x; });
    S.tx = (S.tx || []).concat(add); pruneTx(); recomputeFromTx(); window._pend = null;
    const rv = add.filter(t => !t.c).length; commit(`Imported ${add.length} transactions from ${impLabel(P.ac)}`); UI.txMonth = add.length ? add.map(t => t.d).sort().pop().slice(0, 7) : UI.txMonth; saveUI(); render(true);
    toast(`${add.length} transactions added${rv ? ' · ' + rv + ' to review' : ''}`);
  },
  txCancel: () => { window._pend = null; render(true); },
  txDel: i => { S.tx.splice(+i, 1); recomputeFromTx(); commit('Transaction deleted'); render(true); },
  ruleDel: i => { S.rules.splice(+i, 1); commit('Rule deleted'); render(true); },
  txReviewToggle: () => { UI.txReview = !UI.txReview; saveUI(); render(true); },
  rosterToggle: ym => { const v = planFor(S, ym, 'mining'); S.months[ym] = S.months[ym] || {}; S.months[ym].plan = S.months[ym].plan || {}; S.months[ym].plan.mining = v > 0 ? 0 : (+document.getElementById('rPay').value || 0); commit(`Roster ${ym}: ${v > 0 ? 'off' : 'working'}`); render(true); },
  rosterApply: () => { const w = Math.max(1, +document.getElementById('rWork').value || 1), o = Math.max(0, +document.getElementById('rOff').value || 0), pay = +document.getElementById('rPay').value || 0, from = document.getElementById('rFrom').value || NOW; for (let i = 0; i < 24; i++) { const ym = addM(from, i); S.months[ym] = S.months[ym] || {}; S.months[ym].plan = S.months[ym].plan || {}; S.months[ym].plan.mining = (i % (w + o)) < w ? pay : 0; } commit(`Roster applied: ${w} on / ${o} off, ${fmt(pay)} per swing, from ${from}`); render(true); toast('Roster applied to the next 24 months'); },
  salaryEqBudget: () => { S.pay.salary = Math.round(budgetTotal(S)); commit('Salary set to budget'); render(true); },
  salaryEqSust: () => { const avg = Array.from({ length: 12 }, (_, i) => incPlan(addM(NOW, i))).reduce((a, x) => a + x, 0) / 12; S.pay.salary = Math.max(0, Math.round(avg - (S.pay.saveFixed || 0) - propertyMonthlyCosts(S))); commit('Salary set to sustainable level'); render(true); },
  resetWI: () => { UI.whatif = null; saveUI(); render(true); },
  expJSON: () => saveFile(`wealth-v2-backup-${TODAY}.json`, JSON.stringify(JSON.parse(serialize()), null, 1), 'text'),
  expCSV: () => saveFile(`budget-${TODAY}.csv`, monthlyCSV(), 'text'),
  expPDF: () => pdfReport(),
  reset: () => modal(`<h2>Reset everything?</h2><p class="mu">All entries will be replaced by your November 2026 reference data. Export a backup first if you want to keep them.</p><div class="row"><button class="pri danger" data-a="resetOk">Reset</button><button data-a="closeModal">Cancel</button></div>`),
  resetOk: () => { S = migrate({}); closeModal(); commit('Full reset'); render(); },
  importOk: () => { if (window._imp) { S = migrate(window._imp); window._imp = null; closeModal(); commit('Backup imported'); render(); toast('Backup imported'); } },
  copyOut: () => { const t = document.getElementById('outTxt'); try { navigator.clipboard.writeText(t.value).then(() => toast('Copied'), () => { t.select(); }); } catch (e) { t.select(); } },
};
function loadStatement(f) {
  if (!f) return; const r = new FileReader();
  r.onload = () => { try { const rows = parseCSV(String(r.result)); if (rows.length < 2) throw 0; const map = detectColumns(rows); const w = rows.reduce((a, x) => Math.max(a, x.length), 0); window._pend = { name: f.name, ac: UI.impAcc || 'bankwest', rows, map, cols: Array.from({ length: w }, (_, i) => [i, map.header ? (rows[0][i] || 'Column ' + (i + 1)) : 'Column ' + (i + 1) + ': ' + (rows[0][i] || '').slice(0, 18)]) }; buildPending(); render(true); } catch (e) { toast('Could not read that file — is it a CSV?'); } };
  r.readAsText(f);
}
function buildPending() {
  const P = window._pend; const all = rowsToTx(P.rows, P.map, P.ac), keys = new Set((S.tx || []).map(txKey)), keep = addM(NOW, -(TX_KEEP_MONTHS - 1));
  P.tx = all; P.dup = 0; P.old = 0; P.fresh = [];
  all.forEach(t => { if (t.d.slice(0, 7) < keep) P.old++; else if (keys.has(txKey(t))) P.dup++; else P.fresh.push(t); });
}
function setTxCat(i, c) {
  const t = S.tx[i]; if (!t) return; t.c = c; let n = 0; const key = merchantKey(t.t);
  if (c && key.length >= 3) {
    S.rules = (S.rules || []).filter(r => r.m !== key); S.rules.unshift({ m: key, c });
    S.tx.forEach((x, j) => { if (j !== i && merchantKey(x.t) === key && x.c !== c && !(c.startsWith('i:') && x.a < 0)) { x.c = c; n++; } });
  }
  recomputeFromTx(); commit(`Category: ${t.t.slice(0, 30)} → ${catLabel(c)}`); render(true);
  toast(key.length >= 3 && c ? `Remembered "${key}" → ${catLabel(c)}${n ? ' · applied to ' + n + ' more' : ''}` : 'Updated');
}
Object.assign(A, PIN_ACTIONS);
function qEndDate(y, q) { return new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10); }
function importFile(f) {
  if (!f) return; const r = new FileReader();
  r.onload = () => { try { const o = JSON.parse(r.result); if (!o.balances || !o.months) throw 0; window._imp = o; modal(`<h2>Import this backup?</h2><p class="mu">${o.v === 1 ? 'Version 1 backup — it will be upgraded to v2.' : 'Version 2 backup.'} Last saved ${o.updatedAt ? new Date(o.updatedAt).toLocaleString('en-AU') : 'unknown'}. It replaces your current v2 data.</p><div class="row"><button class="pri" data-a="importOk">Import</button><button data-a="closeModal">Cancel</button></div>`); } catch (e) { toast('Not a valid backup file'); } };
  r.readAsText(f);
}
async function saveFile(name, data, kind) {
  if (DL) { try { await DL.save({ filename: name, data }); toast('File saved'); return; } catch (e) { if (e && e.code === 'declined') return; } }
  if (kind === 'text') modal(`<h2>${esc(name)}</h2><p class="sm mu">Direct download isn't available here — copy the content into a file.</p><textarea id="outTxt" style="min-height:240px" class="mono">${esc(data)}</textarea><div class="row" style="margin-top:10px"><button class="pri" data-a="copyOut">Copy</button><button data-a="closeModal">Close</button></div>`);
  else toast('PDF export needs the app opened on claude.ai');
}
function monthlyCSV() {
  let yms = Object.keys(S.months).sort(); if (!yms.length) yms = monthsOfYear(CUR_YEAR);
  const head = ['month']; PLAN_FIELDS.forEach(f => head.push(f.k + '_planned', f.k + '_actual')); S.budget.cats.forEach(c => head.push('spent_' + c.label)); head.push('net_worth', 'notes');
  const q = v => { const s = String(v ?? ''); return /[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return [head.map(q).join(',')].concat(yms.map(ym => { const r = [ym]; PLAN_FIELDS.forEach(f => { const a = act(ym, f.k); r.push(planFor(S, ym, f.k).toFixed(2), a === null ? '' : a.toFixed(2)); }); const ec = (M(ym).actual || {}).expCats || {}; S.budget.cats.forEach(c => r.push(ec[c.k] ?? '')); r.push(act(ym, 'netWorth') ?? '', q(M(ym).comment || '')); return r.join(','); })).join('\n');
}
function pdfReport() {
  if (!window.jspdf) return toast('PDF module not loaded');
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' }); let y = 18; const L = 14, W = 182;
  const t = s => String(s).replace(/[  ]/g, ' ').replace(/→/g, '->').replace(/[–—−]/g, '-').replace(/[^\x00-\xFF]/g, '');
  const was = S.settings.hide; S.settings.hide = false; const m = v => t(fmt(v));
  const need = h => { if (y + h > 282) { doc.addPage(); y = 18; } };
  const h1 = s => { doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(t(s), L, y); y += 8; };
  const h2 = s => { need(12); y += 4; doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(20, 140, 110); doc.text(t(s), L, y); doc.setTextColor(0); y += 6; };
  const p = s => { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const ls = doc.splitTextToSize(t(s), W); need(ls.length * 4.3); doc.text(ls, L, y); y += ls.length * 4.3 + 1; };
  const table = (head, rows, ws) => { doc.setFontSize(8.6); const row = (c, b) => { need(5.5); doc.setFont('helvetica', b ? 'bold' : 'normal'); let x = L; c.forEach((v, i) => { const s = t(v); if (i === 0) doc.text(doc.splitTextToSize(s, ws[i] - 1)[0], x, y); else doc.text(s, x + ws[i] - 1, y, { align: 'right' }); x += ws[i]; }); y += 5; }; row(head, true); doc.setDrawColor(210); doc.line(L, y - 3.6, L + W, y - 3.6); rows.forEach(r => row(r)); y += 2; };
  const s = SUM(), b = B();
  h1('Wealth & Freedom - report'); p(`Generated ${new Date().toLocaleDateString('en-AU')} · balances as of ${S.balancesUpdated} · AUD · projections are not guaranteed.`);
  h2('Summary'); table(['Item', 'Amount'], [['Net worth', m(s.total)], ['Gross assets', m(s.gross)], ['Liabilities', m(s.debt)], ['Liquid assets', m(s.liquid)], ['Invested assets', m(s.invested)], ['Accessible capital', m(s.accessible)]], [130, 52]);
  h2('Allocation'); table(['Category', 'Value', 'Share'], CAT_ORDER.filter(c => s[c]).map(c => [CATS[c], m(s[c]), pct(s[c] / s.gross, 1)]), [100, 50, 32]);
  h2('Accounts'); table(['Account', 'Category', 'Value'], accounts(S).map(a => [a.label, CATS[a.cat], m(accVal(a.k))]), [80, 60, 42]);
  const tl = targetList(); if (tl.length) { h2('Goals'); table(['Account', 'Goal', 'Now', 'Progress', 'By'], tl.map(x => [x.a.label, m(x.tg), m(x.cur), pct(x.p), x.t.date || '-']), [62, 32, 32, 28, 28]); }
  h2('Projections'); const all = Object.fromEntries(SCN.map(k => [k, sim({ scenario: k })])); table(['Horizon', 'Conservative', 'Central', 'Optimistic'], [[60, '5 years'], [120, '10 years'], [240, '20 years']].map(([i, l]) => [l, m(all.prudent[i].total), m(all.central[i].total), m(all.optimiste[i].total)]), [62, 40, 40, 40]);
  h2('Insights'); computeAlerts().forEach(([, a]) => p('- ' + a));
  S.settings.hide = was;
  saveFile(`wealth-report-${TODAY}.pdf`, doc.output('blob'), 'pdf');
}

// ---------- weekly check-in ----------
function isoWeek(d = new Date()) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + '-W' + String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0'); }
const WEEK_STEPS = [['balances', 'Update account balances', '#portfolio'], ['import', 'Import bank statements', '#budget-tx'], ['review', 'Review new transactions', '#budget-tx'], ['salary', 'Pay yourself / check the hub', '#budget-smooth'], ['invest', 'Invest & savings check', '#invest-wise'], ['goals', 'Look at your goals', '#tools']];
function weeklyState() { const W = S.weekly, k = isoWeek(); if (W.key !== k) { W.key = k; W.done = {}; } return W; }
function weeklyCheck() { const W = weeklyState(); if (WEEK_STEPS.every(([k]) => W.done[k]) && !W.log.includes(W.key)) { W.log.push(W.key); W.log = W.log.slice(-80); W.last = TODAY; setTimeout(() => toast('Weekly check-in done 🎉'), 50); } }
function weeklyStreak() { const W = S.weekly; let n = 0, d = new Date(); if (!W.log.includes(isoWeek(d))) d.setDate(d.getDate() - 7); while (W.log.includes(isoWeek(d))) { n++; d.setDate(d.getDate() - 7); } return n; }
function weeklyCard() {
  const W = weeklyState(), n = WEEK_STEPS.filter(([k]) => W.done[k]).length, rv = (S.tx || []).filter(t => !t.c).length, st = weeklyStreak();
  return card('Weekly check-in <span class="chip ac">' + W.key.replace('-W', ' · week ') + '</span>', `<div class="wk"><div class="ring" style="--p:${n / WEEK_STEPS.length * 360}deg"><div><b>${n}/${WEEK_STEPS.length}</b><span>this week</span></div></div>
    <div><div class="steps">${WEEK_STEPS.map(([k, l, h]) => `<label class="st ${W.done[k] ? 'done' : ''}">${chk('weekly.done.' + k, W.done[k])}<span>${l}${k === 'review' && rv ? ` <span class="chip warn">${rv}</span>` : ''}</span><a class="link sm" href="${h}">Go →</a></label>`).join('')}</div>
    <div class="sm mu" style="margin-top:8px">${st ? `🔥 ${st}-week streak` : 'Tick all six to start a streak'}${W.last ? ' · last full check-in ' + dL(W.last) : ''} · about 10 minutes, once a week.</div></div></div>`);
}

// ---------- desktop app & install ----------
function iconData() { return fetch('brand/icon-512.png').then(r => r.blob()).then(b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); })); }
(function desktopSetup() {
  if (!window.claude || !claude.use) return;
  claude.use('desktop').then(desktop => {
    if (!desktop) return;
    if (desktop.app && desktop.window) {
      document.documentElement.classList.add('desk');
      if (desktop.permissions) desktop.permissions.state('full-access').then(st => { if (st === 'granted' && desktop.childProcess) { DESK = desktop; if (isLocked()) { render(); autoTouchId(); } } else DESK = { permissions: desktop.permissions, _pending: desktop }; }).catch(() => { });
      iconData().then(u => desktop.app.dock.setIcon(u)).catch(console.error);
      desktop.window.setOptions({ titleBarStyle: 'hiddenInset', dragHeight: 64, trafficLightPosition: { x: 18, y: 18 }, backgroundColor: S.settings.theme === 'light' ? '#f6f5ff' : '#0b0a1a', width: 1360, height: 900, minWidth: 760, minHeight: 560 }).catch(console.error);
      return;
    }
    if (!desktop.install) return;
    window._inst = () => desktop.install.state().then(offer, () => { });
    const offer = state => {
      const btn = document.getElementById('installBtn'); if (!btn) return;
      if (state === 'opened' || state === 'cancelled') return;
      const open = state === 'installed' && desktop.install.open;
      if (open || state === 'available') { btn.hidden = false; btn.textContent = open ? 'Open Mac app' : 'Install as Mac app'; btn.onclick = () => desktop.install[open ? 'open' : 'request']().then(offer, console.error); }
      else btn.hidden = true;
    };
    window._inst();
  }, () => { });
})();


// ===================== STANDALONE APP (GitHub Pages): private GitHub sync · Face ID / Touch ID passkey · downloads =====================
const GH_KEY = 'wfshare_gh', PK_KEY = 'wfshare_passkey';
const ghCfg = () => { try { return JSON.parse(localStorage.getItem(GH_KEY) || 'null'); } catch (e) { return null; } };
const b64enc = s => btoa(unescape(encodeURIComponent(s)));
const b64dec = s => decodeURIComponent(escape(atob(s.replace(/\n/g, ''))));
let ghSha = null, ghBusy = false;
// ---------- end-to-end encryption: AES-256-GCM, key from your passphrase (PBKDF2-SHA256, 600k rounds) ----------
const ITER = 600000; let CK = null; // non-extractable CryptoKey, kept in this device's IndexedDB
const u8 = b => new Uint8Array(b), toB64 = b => { let s = ''; u8(b).forEach(x => s += String.fromCharCode(x)); return btoa(s); }, fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function idb() { return new Promise((ok, no) => { const r = indexedDB.open('wfshare', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function keyStore(v) { const db = await idb(); return new Promise((ok, no) => { const t = db.transaction('k', v === undefined ? 'readonly' : 'readwrite'), st = t.objectStore('k'); const r = v === undefined ? st.get('key') : v === null ? st.delete('key') : st.put(v, 'key'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function deriveKey(pass, salt) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
async function loadKey() { if (CK) return CK; try { const v = await keyStore(); if (v && v.key) { CK = v; return CK; } } catch (e) { } return null; }
async function encryptState(txt) { const k = await loadKey(); if (!k) throw new Error('locked-key'); const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, new TextEncoder().encode(txt)); return JSON.stringify({ app: 'wealth-freedom', v: 1, enc: 'AES-256-GCM', kdf: { alg: 'PBKDF2-SHA256', iter: ITER, salt: k.salt }, iv: toB64(iv), data: toB64(ct) }); }
async function decryptState(txt) { const f = JSON.parse(txt); if (!f.enc) throw new Error('not-encrypted'); const k = await loadKey(); if (!k || k.salt !== f.kdf.salt) throw new Error('locked-key'); const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(f.iv) }, k.key, fromB64(f.data)); return new TextDecoder().decode(pt); }
async function unlockWithPass(pass, saltB64) { const salt = saltB64 ? fromB64(saltB64) : crypto.getRandomValues(new Uint8Array(16)); const key = await deriveKey(pass, salt); CK = { key, salt: toB64(salt) }; try { await keyStore(CK); } catch (e) { } return CK; }
async function ghReq(method, body) {
  const c = ghCfg(); if (!c || !c.token) throw new Error('no-config');
  const r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${c.path || 'wealth-state.json'}`, {
    method, cache: 'no-store', headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 404 && method === 'GET') return null;
  if (!r.ok) { const t = await r.text(); const e = new Error(r.status + ' ' + t.slice(0, 120)); e.status = r.status; throw e; }
  return r.json();
}
async function ghPull(silent) {
  if (!ghCfg()) return;
  try {
    const j = await ghReq('GET');
    if (!j) { ghSha = null; if (!(await loadKey())) { passPrompt(null); return; } if (S.updatedAt) await ghPush(); else setStatus('ok', 'Sync ready'); return; }
    ghSha = j.sha; let remote;
    try { remote = JSON.parse(await decryptState(b64dec(j.content))); }
    catch (e) { if (e.message === 'locked-key') { passPrompt(JSON.parse(b64dec(j.content)).kdf.salt); setStatus('warn', 'Enter your passphrase to sync'); return; } toast('Could not decrypt your data — wrong passphrase?'); setStatus('bad', 'Wrong passphrase'); passPrompt(JSON.parse(b64dec(j.content)).kdf.salt, true); return; }
    const first = !localStorage.getItem(LS_KEY + '_synced');
    // a device joining for the first time always takes the synced data (never overwrites it); the lock settings stay per device
    if (first || (remote.updatedAt || 0) > (S.updatedAt || 0)) { const sec = S.security; S = migrate(remote); if (sec && sec.pinHash) S.security = sec; localStorage.setItem(LS_KEY + '_synced', '1'); saveLocal(); simCache.clear(); render(true); if (first) toast('Your data is here ✓'); }
    else if ((remote.updatedAt || 0) < (S.updatedAt || 0)) await ghPush();
    setStatus('ok', 'Synced · ' + new Date().toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) { if (!silent) toast('Sync failed: ' + e.message.slice(0, 80)); setStatus('warn', e.status === 401 ? 'Sync: token refused' : 'Offline — saved on this device'); }
}
async function ghPush() {
  if (!ghCfg() || ghBusy) return; ghBusy = true;
  try {
    setStatus('warn', 'Syncing…');
    if (!(await loadKey())) { setStatus('warn', 'Set your passphrase to sync'); return; }
    const body = { message: 'update', content: b64enc(await encryptState(serialize())) }; if (ghSha) body.sha = ghSha;
    const j = await ghReq('PUT', body); ghSha = j.content.sha; localStorage.setItem(LS_KEY + '_synced', '1');
    setStatus('ok', 'Synced · ' + new Date().toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    if (e.status === 409 || e.status === 422) { ghBusy = false; ghSha = null; return ghPull(true); } // someone else wrote first: compare dates
    setStatus('warn', 'Offline — saved on this device');
  } finally { ghBusy = false; }
}
// plug into the app's save pipeline
cloud.ref = null;
commit = function (msg) {
  S.updatedAt = Date.now(); simCache.clear(); recordHistory(); if (msg) logChange(msg);
  const ok = saveLocal();
  if (ghCfg()) { setStatus('warn', 'Saving…'); clearTimeout(cloud.deb); cloud.deb = setTimeout(ghPush, 1200); }
  else setStatus(ok ? 'warn' : 'bad', ok ? 'Saved on this device' : 'Not saved — export a backup');
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ghPull(true); });
setInterval(() => { if (document.visibilityState === 'visible') ghPull(true); }, 120000);

// downloads: ordinary browser download
saveFile = async function (name, data) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: name.endsWith('.json') ? 'application/json' : name.endsWith('.csv') ? 'text/csv' : name.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream' });
  if (navigator.canShare && /iPhone|iPad/.test(navigator.userAgent)) { const f = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); toast('Downloaded ' + name);
};

// ---------- Face ID / Touch ID via a passkey on this device ----------
const pkId = () => { try { return localStorage.getItem(PK_KEY); } catch (e) { return null; } };
const bufToB64 = b => btoa(String.fromCharCode(...new Uint8Array(b))), b64ToBuf = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
touchAvailable = function () { return !!(window.PublicKeyCredential && pkId()); };
async function pkRegister() {
  if (!window.PublicKeyCredential) throw new Error('This browser has no Face ID / Touch ID support');
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Wealth & Freedom' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'wealth-freedom', displayName: 'Wealth & Freedom' },
    challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
  localStorage.setItem(PK_KEY, bufToB64(cred.rawId));
}
touchId = async function () {
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: b64ToBuf(pkId()), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    return 'ok';
  } catch (e) { return e.name === 'NotAllowedError' ? 'fail' : 'error:' + e.name; }
};
const BIO = () => /iPhone|iPad/.test(navigator.userAgent) ? 'Face ID' : 'Touch ID';
A.testTouch = async () => {
  try { if (!pkId()) await pkRegister(); const r = await touchId(); if (r === 'ok') { SEC().touchId = true; commit(BIO() + ' turned on'); render(true); toast(BIO() + ' works ✓'); } else toast(BIO() + ' failed: ' + r); }
  catch (e) { toast(BIO() + ' setup failed: ' + (e.message || e.name)); }
};
// auto-prompt only after a tap (Safari needs a user gesture): the lock screen shows a big button
autoTouchId = function () { };

function passPrompt(salt, wrong) {
  if (document.getElementById('passIn')) return;
  modal(`<h2>${salt ? 'Enter your passphrase' : 'Choose an encryption passphrase'}</h2><p class="mu sm">${salt ? 'Your synced data is encrypted. Type the passphrase you chose to unlock it on this device (asked once per device).' : 'Your data is encrypted on this device before it is sent to GitHub. Nobody — not GitHub, not Claude — can read it without this passphrase. <b>Write it down somewhere safe: if you lose it, the synced copy cannot be recovered</b> (the copy on your devices stays readable).'}</p>
    ${wrong ? '<div class="alert bad">That passphrase didn\'t open your data.</div>' : ''}<div class="form" style="margin-top:10px"><label>Passphrase<input type="password" id="passIn" autocomplete="new-password" placeholder="at least 10 characters"></label>${salt ? '' : '<label>Repeat<input type="password" id="passIn2" autocomplete="new-password"></label>'}</div>
    <div class="row" style="margin-top:14px"><button class="pri" data-a="passOk" data-x="${salt || ''}">${salt ? 'Unlock' : 'Encrypt & sync'}</button><button data-a="closeModal">Later</button></div>`);
}
A.passOk = async salt => {
  const p = document.getElementById('passIn').value, p2 = document.getElementById('passIn2');
  if (p.length < 10) return toast('Use at least 10 characters'); if (p2 && p2.value !== p) return toast('The two passphrases differ');
  toast('Securing… (a few seconds)'); await unlockWithPass(p, salt || null); closeModal(); await ghPull(false);
};
A.forgetKey = async () => { CK = null; try { await keyStore(null); } catch (e) { } toast('Passphrase forgotten on this device'); render(true); };

// ---------- settings card: sync ----------
function syncCard() {
  const c = ghCfg() || {};
  return card('Sync between iPhone and Mac', `<div class="sm mu" style="margin-bottom:10px">Your data is encrypted on this device, then saved in your <b>private</b> GitHub repository, so the iPhone and the Mac show the same numbers. The token and passphrase stay on your devices only.</div>
    <div class="form"><label>GitHub user<input type="text" id="ghOwner" value="${esc(c.owner || '')}" placeholder="your GitHub username"></label><label>Private data repository<input type="text" id="ghRepo" value="${esc(c.repo || '')}" placeholder="e.g. my-money-data"></label><label>Access token<input type="password" id="ghTok" value="${c.token ? '••••••••' : ''}" placeholder="github_pat_…" autocomplete="off"></label></div>
    <div class="row" style="margin-top:12px"><button class="pri" data-a="ghSave">${c.token ? 'Save & sync now' : 'Connect'}</button>${c.token ? '<button data-a="ghForget">Disconnect this device</button>' : ''}</div>
    <div class="alert ok" style="margin-top:10px">🔐 End-to-end encrypted (AES-256). GitHub only ever stores unreadable data.${c.token ? ' <button class="ghost sm" data-a="forgetKey">Forget passphrase on this device</button>' : ''}</div>
    <div class="note">Create the token on github.com › Settings › Developer settings › Fine-grained tokens: repository access <b>only your private data repository</b>, permission <b>Contents: Read and write</b>, nothing else. Set an expiry (e.g. 1 year). Paste it here on each device; it is never synced.</div>`);
}
A.ghSave = async () => {
  const old = ghCfg() || {}, t = document.getElementById('ghTok').value.trim();
  const cfg = { owner: document.getElementById('ghOwner').value.trim(), repo: document.getElementById('ghRepo').value.trim(), token: t && !t.startsWith('•') ? t : old.token, path: 'vault.json' };
  if (!cfg.owner || !cfg.repo || !cfg.token) return toast('Fill in user, repository and token');
  localStorage.setItem(GH_KEY, JSON.stringify(cfg)); ghSha = null;
  try { await ghReq('GET'); toast('Connected ✓'); await ghPull(false); render(true); } catch (e) { toast(e.status === 401 ? 'Token refused' : e.status === 404 ? 'Repository not found — check the name and the token access' : 'Error: ' + e.message.slice(0, 80)); }
};
A.goStart = () => { closeModal(); location.hash = '#portfolio'; };
A.goSettings = () => { closeModal(); location.hash = '#settings'; };
A.ghForget = () => { localStorage.removeItem(GH_KEY); setStatus('warn', 'Saved on this device'); render(true); };
const _settingsV = V.settings;
V.settings = () => { const v = _settingsV(); v.html = v.html.replace('<div class="grid g2" style="margin-top:16px">', `<div class="grid g2" style="margin-top:16px">${syncCard()}`); return v; };

// lock screen: big biometric button (Safari needs a tap before Face ID / Touch ID)
const _lockScreen = lockScreen;
lockScreen = function () { return _lockScreen().replace('<div class="dots">', touchAvailable() && SEC().touchId ? `<button class="pri" style="margin:16px auto 4px;display:flex;gap:8px;align-items:center" data-a="touchUnlock">${ICONS.finger} Unlock with ${BIO()}</button><div class="dots">` : '<div class="dots">'); };

// first run: no data yet
function welcome() {
  if (S.updatedAt || ghCfg() || localStorage.getItem('wfshare_welcomed')) return;
  localStorage.setItem('wfshare_welcomed', '1');
  modal(`<div style="text-align:center"><img src="brand/icon-180.png" style="width:72px;height:72px;border-radius:18px"><h2 style="margin:12px 0 6px">Welcome to Wealth & Freedom</h2><p class="mu sm">Your own private money app:</p></div>
    <div class="list" style="margin-top:8px"><div class="li"><span class="ic">🔄</span><div><div class="b">Your data stays on this device</div><div class="sm mu">Nothing is sent anywhere. Optional: Settings › Sync to use it on two devices (needs your own private GitHub repository).</div></div></div>
    <div class="li"><span class="ic">⬆️</span><div><div class="b">Or just start</div><div class="sm mu">Portfolio: enter your balances (✎ renames an account). Budget › Budget plan: set your monthly budget. Settings: turn on the lock.</div></div></div></div>
    <div class="row" style="margin-top:14px;justify-content:center"><button class="pri" data-a="goStart">Start →</button></div>`);
}


// ===================== HARDENED SECURITY (standalone app) =====================
// 1) Lock is mandatory: nothing is shown until a PIN exists and is entered (Face ID / Touch ID as the fast way in).
// 2) Data on this device is stored encrypted (AES-256-GCM) with a random device key that never leaves the device.
// 3) Re-locks whenever the app goes to the background for 30 s, and after inactivity.
const SEC_MIRROR = LS_KEY + '_sec', ENC_KEY = LS_KEY + '_enc';
let DK = null, READY = false;
async function deviceKey() {
  if (DK) return DK;
  const db = await idb();
  const get = () => new Promise((ok, no) => { const r = db.transaction('k').objectStore('k').get('device'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  DK = await get();
  if (!DK) { DK = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await new Promise((ok, no) => { const r = db.transaction('k', 'readwrite').objectStore('k').put(DK, 'device'); r.onsuccess = ok; r.onerror = () => no(r.error); }); }
  return DK;
}
async function encLocal(txt) { const k = await deviceKey(), iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(txt)); return JSON.stringify({ iv: toB64(iv), d: toB64(ct) }); }
async function decLocal(blob) { const f = JSON.parse(blob), k = await deviceKey(); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(f.iv) }, k, fromB64(f.d))); }
let saveChain = Promise.resolve();
saveLocal = function () {
  try { localStorage.setItem(SEC_MIRROR, JSON.stringify(S.security || {})); } catch (e) { }
  if (!READY) return true; // never overwrite the encrypted copy before it has been read
  const txt = serialize();
  saveChain = saveChain.then(() => encLocal(txt)).then(b => { localStorage.setItem(ENC_KEY, b); localStorage.removeItem(LS_KEY); }).catch(e => console.error(e));
  return true;
};
async function loadEncrypted() {
  try {
    const mirror = localStorage.getItem(SEC_MIRROR); if (mirror) S.security = Object.assign({}, S.security, JSON.parse(mirror));
    const blob = localStorage.getItem(ENC_KEY);
    let plain = null; try { plain = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { }
    if (blob) { const sec = S.security, enc = JSON.parse(await decLocal(blob)); const pick = plain && (plain.updatedAt || 0) > (enc.updatedAt || 0) ? plain : enc; S = migrate(pick); if (sec && sec.pinHash && !(S.security && S.security.pinHash)) S.security = sec; }
    // else: an older unencrypted copy (already loaded) is encrypted just below, then the plain copy is removed
  } catch (e) { console.error('local decrypt failed', e); }
  READY = true; saveLocal(); simCache.clear(); render(true);
}
// the lock is always on once a PIN exists
isLocked = function () { return !!(SEC().pinHash) ? !UNLOCKED : !UNLOCKED; };
const needsSetup = () => !SEC().pinHash;
const _lockScreen2 = lockScreen;
lockScreen = function () {
  if (!needsSetup()) { SEC().enabled = true; return _lockScreen2(); }
  const conf = setupFirst !== null;
  return `<div class="lock"><div class="lockbox"><img src="brand/icon-180.png" alt="" class="lockicon"><h2 style="font-size:20px;margin:14px 0 4px">${conf ? 'Confirm your PIN' : 'Secure your app'}</h2>
    <div class="mu sm" id="lockMsg">${conf ? 'Type the same 6 digits again' : `Choose a 6-digit PIN. You'll unlock with ${BIO()} — the PIN is the backup.`}</div>
    <div class="dots">${[0, 1, 2, 3, 4, 5].map(i => `<i class="${i < pinBuf.length ? 'on' : ''}"></i>`).join('')}</div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-a="pinKey" data-x="${n}">${n}</button>`).join('')}<button data-a="pinKey" data-x="del" class="ghostk">⌫</button><button data-a="pinKey" data-x="0">0</button>${conf ? '<button data-a="setupRestart" class="ghostk" title="Start again">↺</button>' : '<span></span>'}</div>
    <div class="sm mu" style="margin-top:14px">Nothing is shown until this is done.</div></div></div>`;
};
let setupFirst = null;
const _pinKey = pinKey;
pinKey = async function (k) {
  if (!needsSetup()) return _pinKey(k);
  if (k === 'del') pinBuf = pinBuf.slice(0, -1); else if (pinBuf.length < 6) pinBuf += k;
  if (pinBuf.length < 6) return render();
  if (setupFirst === null) { setupFirst = pinBuf; pinBuf = ''; return render(); }
  if (pinBuf !== setupFirst) { setupFirst = null; pinBuf = ''; render(); setLockMsg('The two PINs were different — choose again'); const b = document.querySelector('.lockbox'); if (b) { b.classList.add('shake'); setTimeout(() => b.classList.remove('shake'), 400); } return; }
  const a = pinBuf; pinBuf = ''; setupFirst = null; return A.setupSave(a);
};
A.setupRestart = () => { setupFirst = null; pinBuf = ''; render(); };
A.setupSave = async (a) => {
  const s = SEC(); s.salt = uid() + uid(); s.pinHash = await hashPin(a, s.salt); s.pinLen = 6; s.enabled = true; s.autoLockMin = s.autoLockMin || 2;
  UNLOCKED = true; commit('PIN set'); render();
  modal(`<div style="text-align:center"><div style="font-size:40px">🔐</div><h2 style="margin:8px 0">Turn on ${BIO()}?</h2><p class="mu sm">One tap to unlock instead of typing your PIN. Your face or fingerprint never leaves this device.</p></div><div class="row" style="justify-content:center;margin-top:14px"><button class="pri" data-a="bioNow">Turn on ${BIO()}</button><button data-a="closeModal">Not now</button></div>`);
};
A.bioNow = async () => { closeModal(); await A.testTouch(); };
// biometric unlock straight from the lock screen (one tap; Safari needs the tap)
A.touchUnlock = async () => { const r = await touchId(); if (r === 'ok') unlock(); else setLockMsg(r === 'fail' ? 'Not recognised — try again or use your PIN' : BIO() + ' unavailable — use your PIN'); };
// forgot PIN: prove it's you with the sync passphrase, otherwise erase this device's copy
A.forgotPin = () => modal(`<h2>Forgot your PIN?</h2><p class="mu sm">${CK || ghCfg() ? 'Enter your encryption passphrase to choose a new PIN.' : 'Without sync there is no other proof it\'s you: you can erase the data on this device and start again (import a backup afterwards).'}</p>
  ${CK || ghCfg() ? '<div class="form" style="margin-top:10px"><label>Passphrase<input type="password" id="fpPass" autocomplete="off"></label></div><div class="row" style="margin-top:14px"><button class="pri" data-a="forgotOk">Verify</button><button data-a="closeModal">Cancel</button></div>' : '<div class="row" style="margin-top:14px"><button class="pri danger" data-a="eraseDevice">Erase this device</button><button data-a="closeModal">Cancel</button></div>'}`);
A.forgotOk = async () => {
  try {
    const j = await ghReq('GET'); if (!j) throw new Error('nothing'); const f = JSON.parse(b64dec(j.content));
    const k = await deriveKey(document.getElementById('fpPass').value, fromB64(f.kdf.salt));
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(f.iv) }, k, fromB64(f.data));
    SEC().pinHash = null; UNLOCKED = false; closeModal(); saveLocal(); render(); toast('Verified — choose a new PIN');
  } catch (e) { toast('That passphrase is not correct'); }
};
A.eraseDevice = async () => { localStorage.clear(); try { indexedDB.deleteDatabase(DB_NAME()); } catch (e) { } location.reload(); };
const DB_NAME = () => (LS_KEY.startsWith('wfshare') ? 'wfshare' : 'wfapp');
// settings card without an "off" switch
securityCard = function () {
  const s = SEC();
  return card('Security', `<div class="list">
    <div class="li"><span class="ic">🔒</span><div><div class="b">App lock — always on</div><div class="sm mu">PIN + ${BIO()}. Locks after ${s.autoLockMin || 2} min idle and whenever the app goes to the background.</div></div></div>
    <div class="li"><span class="ic">🧬</span><div><div class="b">${BIO()} on this device</div><div class="sm mu">${pkId() ? 'Set up ✓' : 'Not set up yet'}</div></div><span class="sp"></span><button data-a="testTouch">${pkId() ? 'Test' : 'Set up'}</button></div>
    <div class="li"><span class="ic">🗝️</span><div><div class="b">Encrypted on this device</div><div class="sm mu">Stored with AES-256 and a key that never leaves this device.</div></div></div>
    <div class="li"><span class="ic">☁️</span><div><div class="b">Encrypted sync</div><div class="sm mu">${ghCfg() ? 'Your private repository only ever receives encrypted data.' : 'Off — data stays on this device.'}</div></div></div></div>
    <div class="form" style="margin-top:12px"><label>Auto-lock after (minutes idle)${num('security.autoLockMin', s.autoLockMin || 2)}</label></div>
    <div class="row" style="margin-top:10px"><button data-a="setupPin">Change PIN</button><button data-a="lockBtn">Lock now</button></div>`);
};
A.savePin = async () => { const a = document.getElementById('pin1').value, b = document.getElementById('pin2').value; if (!/^[0-9]{6}$/.test(a)) return toast('Use exactly 6 digits'); if (a !== b) return toast('The two PINs differ'); const s = SEC(); s.salt = uid() + uid(); s.pinHash = await hashPin(a, s.salt); s.pinLen = 6; closeModal(); commit('PIN changed'); render(true); toast('PIN changed'); };
// lock when the app goes to the background for 30 s
let bgAt = 0;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') bgAt = Date.now(); else if (bgAt && Date.now() - bgAt > 30000 && UNLOCKED && SEC().pinHash) lockNow(); });
window.addEventListener('pageshow', e => { if (e.persisted && SEC().pinHash) lockNow(); });
lockNow = function () { if (!SEC().pinHash) return; UNLOCKED = false; pinBuf = ''; closeModal(); render(); };

// ---------- init ----------
S.security = Object.assign({}, S.security, JSON.parse(localStorage.getItem(SEC_MIRROR) || '{}'));
render();
setStatus('', ghCfg() ? 'Connecting…' : 'On this device');
loadEncrypted().then(() => ghPull(true)).then(() => { if (!isLocked()) welcome(); });
