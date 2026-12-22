/* YearEndTaxCalc — Korea year-end tax refund calculator (2026 income), 2027 preview, Pro license */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.YET_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.YET_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, vars) {
    var s = t(key);
    for (var k in vars) { s = s.split("{" + k + "}").join(vars[k]); }
    return s;
  }

  var SKEY = "yet_state_v1", PKEY = "yet_pro_key", TKEY = "yet_scenarios_v1";

  /* ---------------- theme toggle (all pages) ---------------- */
  var themeBtn = $("#theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = DOC.getAttribute("data-theme") === "dark" ? "light" : "dark";
      DOC.setAttribute("data-theme", cur);
      themeBtn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
      try { localStorage.setItem("yet_theme", cur); } catch (e) {}
    });
  }

  if (!document.getElementById("app")) {
    $$("[data-open-pro]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#pro-modal"); if (m) m.hidden = false; });
    });
    $$("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", function () { var m = b.closest(".modal-backdrop"); if (m) m.hidden = true; });
    });
    return;
  }

  var pro = false;
  var activeTab = "refund";

  /* ================= formatting helpers ================= */
  function fmtW(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = Math.abs(v).toLocaleString("en-US");
    if (v < 0) s = "-" + s;
    return LANG === "ko" ? s + "원" : (LANG === "vi" ? s + " ₩" : "₩" + s);
  }
  function negW(n) { var v = Math.round(n); return v > 0 ? "-" + fmtW(v) : fmtW(0); }
  function fmtSigned(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = Math.abs(v).toLocaleString("en-US");
    if (v > 0) return "+" + s;
    if (v < 0) return "-" + s;
    return "0";
  }
  function pct(r, d) {
    if (r === null || r === undefined || !isFinite(r)) return "—";
    var v = (r * 100).toFixed(d === undefined ? 2 : d);
    v = v.replace(/\.?0+$/, "");
    return v + "%";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function parseNum(v) {
    var n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) { return v ? Math.round(v).toLocaleString("en-US") : ""; }

  /* ================= state ================= */
  var NUM_KEYS = ["gross", "withheld", "dependents", "seniors", "disabled", "children", "birth", "np", "health", "emp",
    "credit", "debit", "market", "transit", "culture", "pensionFund", "irp", "insPrem", "medSelf", "medFam",
    "eduSelf", "eduChild", "donation", "rent"];
  var BOOL_KEYS = ["youth", "spouse"];

  function profileById(id) {
    for (var i = 0; i < D.profiles.length; i++) if (D.profiles[i].id === id) return D.profiles[i];
    return D.profiles[0];
  }
  function freshState(profileId) {
    var p = profileById(profileId || D.profiles[0].id);
    var st = { profileId: p.id };
    NUM_KEYS.forEach(function (k) { st[k] = +p[k] || 0; });
    BOOL_KEYS.forEach(function (k) { st[k] = !!p[k]; });
    return st;
  }

  var state = freshState();

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.gross) return false;
      var base = freshState(s.profileId || D.profiles[0].id);
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
      BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
      state.profileId = s.profileId || base.profileId;
      return true;
    } catch (e) { return false; }
  }
  function saveState() {
    try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {}
  }

  function applyProfile(id) {
    var p = profileById(id);
    NUM_KEYS.forEach(function (k) { state[k] = +p[k] || 0; });
    BOOL_KEYS.forEach(function (k) { state[k] = !!p[k]; });
    state.profileId = p.id;
    saveState();
    syncInputs();
    renderAll();
  }

  /* ================= core tax engine ================= */
  var R = D.rates;

  function earnedDeduction(g) {
    if (g <= 0) return 0;
    if (g <= 5000000) return g * 0.7;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.4;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return Math.min(20000000, 14750000 + (g - 100000000) * 0.02);
  }

  var BRACKETS = [
    [14000000, 0.06, 0], [50000000, 0.15, 1260000], [88000000, 0.24, 5760000],
    [150000000, 0.35, 15440000], [300000000, 0.38, 19940000], [500000000, 0.40, 25940000],
    [1000000000, 0.42, 35940000], [Infinity, 0.45, 65940000]
  ];
  function bracket(taxable) {
    for (var i = 0; i < BRACKETS.length; i++) {
      if (taxable <= BRACKETS[i][0]) return { rate: BRACKETS[i][1], ded: BRACKETS[i][2] };
    }
    return { rate: 0.45, ded: 65940000 };
  }
  function workCreditLimit(g) {
    if (g <= 33000000) return 740000;
    if (g <= 70000000) return Math.max(660000, 740000 - (g - 33000000) * 0.008);
    if (g <= 120000000) return Math.max(500000, 660000 - (g - 70000000) * 0.5);
    return Math.max(200000, 500000 - (g - 120000000) * 0.5);
  }
  function childCredit(n) {
    n = Math.max(0, Math.floor(n || 0));
    if (n <= 0) return 0;
    if (n === 1) return 250000;
    return 550000 + (n - 2) * 400000;
  }
  function birthCredit(n) {
    n = Math.max(0, Math.floor(n || 0));
    if (n <= 0) return 0;
    if (n === 1) return 300000;
    if (n === 2) return 800000;
    return 1500000;
  }

  function cardCalc(gross, c, children, year) {
    var y27 = year === "2027";
    var thr = gross * 0.25;
    var total = c.credit + c.debit + c.market + c.transit + c.culture;
    var rem = thr;
    function take(a) { var u = Math.min(rem, a); rem -= u; return a - u; }
    var high = gross > 70000000;
    var ce = take(c.credit), de = take(c.debit), cuE = take(c.culture), me, te;
    var raw, extraSrc;
    var childN = Math.min(2, Math.max(0, Math.floor(children || 0)));
    var basicCap = (high ? 2500000 : 3000000) + childN * (high ? 250000 : 500000);
    var extraCap = y27 ? (high ? 1000000 : 2000000) : (high ? 2000000 : 3000000);
    if (!y27) {
      te = take(c.transit); me = take(c.market);
      raw = ce * 0.15 + de * 0.30 + me * 0.40 + te * 0.40 + (high ? 0 : cuE * 0.30);
      extraSrc = me * 0.40 + te * 0.40 + (high ? 0 : cuE * 0.30);
    } else {
      te = take(c.transit); me = take(c.market);
      raw = ce * 0.15 + de * 0.30 + me * 0.40 + te * 0.15 + cuE * 0.30;
      extraSrc = me * 0.40 + cuE * 0.30;
    }
    var base = Math.min(raw, basicCap);
    var overBasic = Math.max(0, raw - basicCap);
    var extra = Math.min(overBasic, extraSrc, extraCap);
    return {
      thr: thr, total: total, excess: Math.max(0, total - thr), raw: raw, high: high, childN: childN,
      basicCap: basicCap, extraCap: extraCap, base: base, extra: extra, extraSrc: extraSrc,
      deduction: base + extra, ce: ce, de: de, me: me, te: te, cuE: cuE, y27: y27
    };
  }

  function pensionSplit(pf, irp) {
    var pfPart = Math.min(Math.max(0, pf), 6000000);
    var irpPart = Math.min(Math.max(0, irp), Math.max(0, 9000000 - pfPart));
    return { pfPart: pfPart, irpPart: irpPart, eligible: pfPart + irpPart };
  }

  function calcYear(year) {
    var y27 = year === "2027";
    var g = state.gross;
    var earned = earnedDeduction(g);
    var earnedIncome = Math.max(0, g - earned);
    var basicCount = 1 + (state.spouse ? 1 : 0) + state.dependents;
    var personal = basicCount * 1500000 + state.seniors * 1000000 + state.disabled * 2000000;
    var np = Math.min(state.np, earnedIncome);
    var healthEmp = state.health + state.emp;
    var card = cardCalc(g, state, state.children, year);

    /* pension account credit */
    var ps = pensionSplit(state.pensionFund, state.irp);
    var lowRate = g <= 55000000 ? 0.15 : 0.12;
    var penCredit;
    if (!y27) {
      penCredit = ps.eligible * lowRate;
    } else {
      penCredit = ps.pfPart * lowRate + ps.irpPart * (state.youth ? 0.15 : lowRate);
    }
    /* special tax credits */
    var insCredit = Math.min(state.insPrem, 1000000) * 0.12;
    var thresh = g * 0.03;
    var medFamEligible = Math.min(7000000, Math.max(0, state.medFam - Math.max(0, thresh - state.medSelf)));
    var medEligible = state.medSelf + medFamEligible;
    var medCredit = medEligible * 0.15;
    var eduCredit = (state.eduSelf + state.eduChild) * 0.15;
    var donCredit = Math.min(state.donation, 10000000) * 0.15 + Math.max(0, state.donation - 10000000) * 0.30;
    var specialCredit = insCredit + medCredit + eduCredit + donCredit;

    /* rent credit */
    var rentCap = y27 ? 14000000 : 10000000;
    var rentEligible = g <= 80000000 ? Math.min(state.rent, rentCap) : 0;
    var rentRate = y27 ? (state.youth ? 0.17 : (g <= 55000000 ? 0.17 : 0.15)) : (g <= 55000000 ? 0.17 : 0.15);
    var rentCredit = rentEligible * rentRate;

    /* birth credit: abolished from 2027 tax year */
    var birthC = y27 ? 0 : birthCredit(state.birth);
    var childC = childCredit(state.children);

    function compute(withSpecial) {
      var incDed = personal + np + (withSpecial ? healthEmp : 0) + card.deduction;
      if (incDed > earnedIncome) incDed = earnedIncome;
      var taxable = Math.max(0, earnedIncome - incDed);
      var br = bracket(taxable);
      var calcTax = Math.max(0, taxable * br.rate - br.ded);
      var work = Math.min(Math.max(0, Math.min(calcTax, 1300000) * 0.55 + Math.max(0, calcTax - 1300000) * 0.30), workCreditLimit(g));
      var creditSum = withSpecial ? (work + childC + birthC + penCredit + specialCredit + rentCredit) : (work + childC + birthC + penCredit + 130000);
      var finalTax = Math.max(0, calcTax - creditSum);
      return {
        withSpecial: withSpecial, incDed: incDed, taxable: taxable, rate: br.rate, brDed: br.ded,
        calcTax: calcTax, work: work, child: childC, birth: birthC, pen: penCredit,
        special: withSpecial ? specialCredit : 0, rent: withSpecial ? rentCredit : 0,
        standard: withSpecial ? 0 : 130000, creditSum: creditSum, finalTax: finalTax
      };
    }
    var A = compute(true), B = compute(false);
    var best = A.finalTax <= B.finalTax ? A : B;
    var res = {
      year: year, gross: g, earned: earned, earnedIncome: earnedIncome, basicCount: basicCount,
      personal: personal, np: np, healthEmp: healthEmp, card: card, pension: ps, penCredit: penCredit,
      insCredit: insCredit, medEligible: medEligible, medCredit: medCredit, eduCredit: eduCredit, donCredit: donCredit,
      specialCredit: specialCredit, rentEligible: rentEligible, rentRate: rentRate, rentCredit: rentCredit,
      rentBlocked: g > 80000000, lowRate: lowRate, best: best, alt: best === A ? B : A
    };
    return res;
  }

  function estimateWithholding(g, basicCount, children, birthN) {
    if (g <= 0) return 0;
    var earned = earnedDeduction(g);
    var ei = Math.max(0, g - earned);
    var npEst = Math.min(g, 76440000) * R.np;
    var hiEst = g * (R.health + R.emp);
    var incDed = Math.min(ei, basicCount * 1500000 + npEst + hiEst);
    var taxable = Math.max(0, ei - incDed);
    var br = bracket(taxable);
    var calcTax = Math.max(0, taxable * br.rate - br.ded);
    var work = Math.min(Math.max(0, Math.min(calcTax, 1300000) * 0.55 + Math.max(0, calcTax - 1300000) * 0.30), workCreditLimit(g));
    var tax = Math.max(0, calcTax - work - childCredit(children) - birthCredit(birthN) - 130000);
    return tax;
  }

  function calcWithheld() {
    if (state.withheld > 0) return { value: state.withheld, estimated: false };
    var bc = 1 + (state.spouse ? 1 : 0) + state.dependents;
    return { value: estimateWithholding(state.gross, bc, state.children, state.birth), estimated: true };
  }

  function marginalRate(taxable) {
    var br = bracket(taxable);
    return br.rate;
  }

  /* ================= rendering ================= */
  var FIELDS = {
    "r-gross": "gross", "r-withheld": "withheld", "r-youth": "youth", "r-spouse": "spouse",
    "r-dependents": "dependents", "r-seniors": "seniors", "r-disabled": "disabled", "r-children": "children", "r-birth": "birth",
    "r-np": "np", "r-health": "health", "r-emp": "emp",
    "r-credit": "credit", "r-debit": "debit", "r-market": "market", "r-transit": "transit", "r-culture": "culture",
    "r-pf": "pensionFund", "r-irp": "irp", "r-insprem": "insPrem", "r-medself": "medSelf", "r-medfam": "medFam",
    "r-eduself": "eduSelf", "r-educhild": "eduChild", "r-donation": "donation", "r-rent": "rent",
    "c-gross": "gross", "c-children": "children", "c-credit": "credit", "c-debit": "debit", "c-market": "market",
    "c-transit": "transit", "c-culture": "culture",
    "s-rent": "rent", "s-pf": "pensionFund", "s-irp": "irp",
    "n-youth": "youth"
  };
  var CHECKS = { "r-youth": 1, "r-spouse": 1, "n-youth": 1 };

  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var k = FIELDS[id];
      if (CHECKS[id]) el.checked = !!state[k];
      else el.value = inFmt(state[k]);
    });
  }

  function renderPresets() {
    var grid = $("#preset-grid");
    if (!grid) return;
    var html = "";
    D.profiles.forEach(function (p) {
      html += '<button type="button" class="preset-chip' + (p.id === state.profileId ? " active" : "") + '" data-profile="' + esc(p.id) + '">' +
        '<span class="pc-name">' + esc(p.emoji) + " " + esc(p.name) + "</span>" +
        '<span class="pc-meta">' + esc(fmtW(p.gross)) + "</span></button>";
    });
    grid.innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { applyProfile(btn.getAttribute("data-profile")); });
    });
  }

  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  function renderRefund() {
    var A26 = calcYear("2026");
    var b = A26.best;
    var wh = calcWithheld();
    var diff = wh.value - b.finalTax;             // income tax refund (+) or due (-)
    var diffLocal = diff * 1.1;

    var heroEl = $("#res-refund");
    heroEl.textContent = fmtW(Math.abs(diffLocal)) + (diffLocal >= 0 ? "" : " ↑");
    heroEl.className = "res-big " + (diffLocal >= 0 ? "pos" : "neg");
    setTxt("res-refund-lbl", diffLocal >= 0 ? t("res_refund_lbl") : t("res_due_lbl"));

    setTxt("t-earned", fmtW(A26.earned));
    setTxt("t-earned-income", fmtW(A26.earnedIncome));
    setTxt("t-personal", fmtW(A26.personal));
    setTxt("t-pension-ins", fmtW(A26.np));
    setTxt("t-special-income", fmtW(b.withSpecial ? A26.healthEmp : 0));
    setTxt("t-card", fmtW(A26.card.deduction));
    setTxt("t-income-total", fmtW(b.incDed));
    setTxt("t-taxable", fmtW(b.taxable));
    setTxt("t-calc-tax", fmtW(b.calcTax));
    setTxt("t-work-credit", negW(b.work));
    setTxt("t-child-credit", negW(b.child));
    setTxt("t-birth-credit", negW(b.birth));
    setTxt("t-pension-credit", negW(b.pen));
    setTxt("t-special-credit", negW(b.special));
    setTxt("t-rent-credit", negW(b.rent));
    setTxt("t-standard", negW(b.standard));
    setTxt("t-credit-total", negW(b.creditSum));
    setTxt("t-final-tax", fmtW(b.finalTax));
    setTxt("t-withheld", fmtW(wh.value) + (wh.estimated ? " *" : ""));
    setTxt("t-diff", fmtSigned(Math.round(diff)));
    setTxt("t-local", fmtSigned(Math.round(diffLocal)));

    var notes = "";
    if (wh.estimated) notes += '<div class="callout ok-callout">' + esc(t("r_est_note")) + "</div>";
    if (!b.withSpecial) notes += '<div class="callout">' + esc(t("r_std_note")) + "</div>";
    if (A26.rentBlocked && state.rent > 0) notes += '<div class="callout warn-callout">' + esc(t("r_rent_blocked")) + "</div>";
    if (b.finalTax <= 0 && b.calcTax > 0) notes += '<div class="callout">' + esc(t("r_zero_tax")) + "</div>";
    $("#res-notes").innerHTML = notes;

    var mr = marginalRate(b.taxable);
    $("#res-marginal").textContent = tf("r_marginal", { rate: String(Math.round(mr * 100)), rate2: String(Math.round(mr * 1100) / 10), save: Math.round(mr * 1.1 * 10000).toLocaleString("en-US") });
  }

  function renderCard() {
    var A26 = calcYear("2026");
    var cd = A26.card;
    var mr = marginalRate(A26.best.taxable);
    setTxt("k-threshold", fmtW(cd.thr));
    setTxt("k-total", fmtW(cd.total));
    setTxt("k-excess", fmtW(cd.excess));
    setTxt("k-raw", fmtW(cd.raw));
    setTxt("k-basic-cap", fmtW(cd.basicCap));
    setTxt("k-basic-used", fmtW(cd.base));
    setTxt("k-extra-cap", fmtW(cd.extraCap));
    setTxt("k-extra-used", fmtW(cd.extra));
    setTxt("k-deduction", fmtW(cd.deduction));
    setTxt("k-deduction2", fmtW(cd.deduction));
    setTxt("k-saving", fmtW(cd.deduction * mr * 1.1));

    /* bars */
    var cells = [
      [t("f_cc_credit") + " · 15%", cd.ce, cd.ce * 0.15],
      [t("f_cc_debit") + " · 30%", cd.de, cd.de * 0.30],
      [t("f_cc_market") + " · 40%", cd.me, cd.me * 0.40],
      [t("f_cc_transit") + " · 40%", cd.te, cd.te * 0.40],
      [t("f_cc_culture") + " · " + (cd.high ? "0%" : "30%"), cd.cuE, cd.high ? 0 : cd.cuE * 0.30]
    ];
    var maxV = 1;
    cells.forEach(function (c) { if (c[2] > maxV) maxV = c[2]; });
    var bars = "";
    cells.forEach(function (c) {
      bars += '<div class="bar-row"><div class="bar-top"><span>' + esc(c[0]) + '</span><span class="bar-val">' +
        esc(fmtW(c[2])) + ' <small>(' + esc(fmtW(c[1])) + ")</small></span></div>" +
        '<div class="bar-track"><div class="bar-fill" style="width:' + Math.round((c[2] / maxV) * 100) + '%"></div></div></div>';
    });
    $("#k-bars").innerHTML = bars;

    /* advice */
    var adv;
    var num0 = function (v) { return Math.round(v).toLocaleString("en-US"); };
    if (cd.total <= cd.thr) adv = tf("c2_advice_empty", { need: num0(cd.thr - cd.total) });
    else if (cd.extra >= cd.extraCap || cd.raw >= cd.basicCap + cd.extraCap) adv = t("c2_advice_full");
    else adv = tf("c2_advice_base", { used: num0(cd.base), cap: num0(cd.basicCap) });
    var advEl = $("#k-advice");
    advEl.textContent = adv;
    advEl.className = "callout " + (cd.total <= cd.thr ? "warn-callout" : (cd.raw >= cd.basicCap + cd.extraCap ? "good" : ""));

    /* simulation */
    var rows = t("c2_sim_rows");
    var sims = [
      { debit: 1000000 }, { market: 1000000 }, { credit: 1000000 }, { debit: 2000000 }
    ];
    var simHtml = "";
    sims.forEach(function (s, i) {
      var cc = { credit: state.credit + (s.credit || 0), debit: state.debit + (s.debit || 0), market: state.market + (s.market || 0), transit: state.transit, culture: state.culture };
      var r2 = cardCalc(state.gross, cc, state.children, "2026");
      var inc = r2.deduction - cd.deduction;
      var incTxt = (inc > 0 ? "+ " : (inc < 0 ? "− " : "± ")) + Math.abs(Math.round(inc)).toLocaleString("en-US");
      simHtml += "<tr><td>" + esc(rows[i] || "") + '</td><td class="num">' + esc(fmtW(r2.deduction) + " (" + incTxt + ")") + '</td><td class="num">' + esc(fmtW(inc * mr * 1.1)) + "</td></tr>";
    });
    $("#k-sim-body").innerHTML = simHtml;
  }

  function renderSave() {
    var A26 = calcYear("2026");
    var A27 = calcYear("2027");
    setTxt("s-rent-limit", fmtW(A26.rentEligible));
    setTxt("s-rent-rate", A26.rentEligible > 0 ? pct(A26.rentRate, 0) : "—");
    setTxt("s-rent-credit", fmtW(A26.rentCredit));
    setTxt("s-rent-2027", fmtW(A27.rentCredit));
    var rn = "";
    if (A26.rentBlocked) rn = '<div class="callout warn-callout">' + esc(t("r_rent_blocked")) + "</div>";
    $("#s-rent-note").innerHTML = rn;

    setTxt("s-pen-limit", fmtW(A26.pension.eligible));
    setTxt("s-pen-rate", pct(A26.lowRate, 0) + (state.youth ? " / 15%" : ""));
    setTxt("s-pen-credit", fmtW(A26.penCredit));
    setTxt("s-pen-remain", fmtW(Math.max(0, 9000000 - A26.pension.eligible)));
    setTxt("s-pen-2027", fmtW(A27.penCredit));

    var room = Math.max(0, 9000000 - A26.pension.eligible);
    var extraEl = $("#s-pen-extra");
    if (room <= 0) extraEl.textContent = t("pen_full");
    else extraEl.textContent = tf("pen_extra", { amt: Math.round(Math.min(room, 1000000)).toLocaleString("en-US"), save: Math.round(Math.min(room, 1000000) * A26.lowRate).toLocaleString("en-US") });

    setTxt("s-total", fmtW(A26.rentCredit + A26.penCredit));
  }

  function renderNext() {
    var A26 = calcYear("2026");
    var A27 = calcYear("2027");
    var diff = A27.best.finalTax - A26.best.finalTax;
    var el = $("#n-diff");
    el.textContent = fmtSigned(Math.round(diff));
    el.className = "res-big " + (diff <= 0 ? "pos" : "neg");
    setTxt("n-2026", fmtW(A26.best.finalTax));
    setTxt("n-2027", fmtW(A27.best.finalTax));

    var applied = [];
    if (state.rent > 0 && state.gross <= 80000000) {
      applied.push(t("rent_title") + ": " + pct(A26.rentRate, 0) + " → " + pct(A27.rentRate, 0) + " · " + fmtW(A26.rentCredit) + " → " + fmtW(A27.rentCredit));
    }
    applied.push(t("pen_title") + ": " + fmtW(A26.penCredit) + " → " + fmtW(A27.penCredit));
    if (state.birth > 0) applied.push(t("r_birth_credit") + ": " + fmtW(A26.best.birth) + " → " + fmtW(0));
    applied.push(t("r_card") + ": " + fmtW(A26.best.taxable >= 0 ? A26.card.deduction : 0) + " → " + fmtW(A27.card.deduction));
    $("#n-applied").innerHTML = applied.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("");
  }

  function renderAll() {
    renderPresets();
    renderRefund();
    renderCard();
    renderSave();
    renderNext();
  }

  /* ================= Pro license ================= */
  function openPro() {
    var m = $("#pro-modal");
    if (!m) return;
    m.hidden = false;
    refreshProUI();
  }
  function refreshProUI() {
    $("#pro-active-box").hidden = !pro;
    $("#pro-license-box").hidden = pro;
    $("#pro-cta-box").hidden = pro;
  }
  function applyProState() {
    refreshProUI();
  }
  function verifyLicense(key) {
    if (!key) return Promise.resolve({ ok: false, msg: t("pro_invalid") });
    if (!CFG.licenseProductId) return Promise.resolve({ ok: false, msg: t("pro_invalid") });
    var body = new URLSearchParams();
    body.set("product_id", CFG.licenseProductId);
    body.set("license_key", key);
    body.set("increment_uses_count", "false");
    return fetch(CFG.licenseEndpoint, { method: "POST", body: body })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.success) return { ok: true, msg: t("pro_active_ok") };
        return { ok: false, msg: t("pro_invalid") };
      })
      .catch(function () { return { ok: false, msg: t("pro_net_err") }; });
  }
  function setPro(on, key) {
    pro = !!on;
    try { if (on) localStorage.setItem(PKEY, key); else localStorage.removeItem(PKEY); } catch (e) {}
    applyProState();
  }

  /* ================= saved scenarios ================= */
  function getScenarios() {
    try { return JSON.parse(localStorage.getItem(TKEY) || "[]"); } catch (e) { return []; }
  }
  function setScenarios(arr) { try { localStorage.setItem(TKEY, JSON.stringify(arr)); } catch (e) {} }
  function renderScenarios() {
    var arr = getScenarios(), html = "";
    arr.forEach(function (m, i) {
      html += '<li class="saved-item"><div><strong>' + esc(m.name) + "</strong><span>" + esc(m.meta || "") + "</span></div>" +
        '<div class="saved-actions"><button type="button" class="btn btn-ghost btn-sm" data-load="' + i + '">' + esc(t("tpl_load")) + "</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-del="' + i + '">' + esc(t("tpl_delete")) + "</button></div></li>";
    });
    $("#tpl-list").innerHTML = html;
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        NUM_KEYS.forEach(function (k) { if (typeof m.state[k] === "number") state[k] = m.state[k]; });
        BOOL_KEYS.forEach(function (k) { if (typeof m.state[k] === "boolean") state[k] = m.state[k]; });
        state.profileId = m.state.profileId || state.profileId;
        saveState();
        syncInputs();
        renderAll();
        $("#tpl-modal").hidden = true;
        toast(t("toast_loaded"));
      });
    });
    $$("#tpl-list [data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr2 = getScenarios(); arr2.splice(+b.getAttribute("data-del"), 1); setScenarios(arr2);
        renderScenarios(); toast(t("toast_deleted"));
      });
    });
  }

  /* ================= print ================= */
  function sheetHead(title) {
    return '<div class="p-head"><div><div class="p-brand">YearEndTaxCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>2026 · KRW</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function printSection(which) {
    var A26 = calcYear("2026");
    var A27 = calcYear("2027");
    var b = A26.best;
    var wh = calcWithheld();
    var diff = wh.value - b.finalTax;
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";

    function stepsRows() {
      var rows = [
        [t("r_earned"), A26.earned], [t("r_earned_income"), A26.earnedIncome], [t("r_personal"), A26.personal],
        [t("r_pension_ins"), A26.np], [t("r_special_income"), b.withSpecial ? A26.healthEmp : 0], [t("r_card"), A26.card.deduction],
        [t("r_income_total"), b.incDed], [t("r_taxable"), b.taxable], [t("r_calc_tax"), b.calcTax],
        [t("r_work_credit"), -b.work], [t("r_child_credit"), -b.child], [t("r_birth_credit"), -b.birth],
        [t("r_pension_credit"), -b.pen], [t("r_special_credit"), -b.special], [t("r_rent_credit"), -b.rent],
        [t("r_standard"), -b.standard], [t("r_credit_total"), -b.creditSum], [t("r_final_tax"), b.finalTax],
        [t("r_withheld"), wh.value], [t("r_diff"), Math.round(diff)], [t("r_local"), Math.round(diff * 1.1)]
      ];
      return rows.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td class='num'>" + esc(Math.round(r[1]).toLocaleString("en-US")) + "</td></tr>"; }).join("");
    }

    if (which === "refund" || which === "all") {
      out += '<div class="p-sheet">' + sheetHead(t("pr_title")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(diff >= 0 ? t("res_refund_lbl") : t("res_due_lbl")) + "</span><b>" + esc(fmtW(Math.round(Math.abs(diff) * 1.1))) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_final_tax")) + "</span><b>" + esc(fmtW(b.finalTax)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>' + esc(t("pr_step")) + "</th><th class='num'>" + esc(t("pr_amount")) + "</th></tr></thead><tbody>" + stepsRows() + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + (wh.estimated ? " " + esc(t("r_est_note")) : "") + "</p>" + wm + "</div>";
    }
    if (which === "card" || which === "all") {
      var cd = A26.card;
      var mr = marginalRate(b.taxable);
      out += '<div class="p-sheet">' + sheetHead(t("pr_card")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("c2_deduction")) + "</span><b>" + esc(fmtW(cd.deduction)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("c2_saving")) + "</span><b>" + esc(fmtW(cd.deduction * mr * 1.1)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' +
        "<tr><td>" + esc(t("c2_threshold")) + "</td><td class='num'>" + esc(fmtW(cd.thr)) + "</td></tr>" +
        "<tr><td>" + esc(t("c2_total")) + "</td><td class='num'>" + esc(fmtW(cd.total)) + "</td></tr>" +
        "<tr><td>" + esc(t("c2_excess")) + "</td><td class='num'>" + esc(fmtW(cd.excess)) + "</td></tr>" +
        "<tr><td>" + esc(t("f_cc_credit")) + " " + esc(fmtW(state.credit)) + " → " + esc(fmtW(cd.ce * 0.15)) + "</td><td class='num'></td></tr>" +
        "<tr><td>" + esc(t("f_cc_debit")) + " " + esc(fmtW(state.debit)) + " → " + esc(fmtW(cd.de * 0.30)) + "</td><td class='num'></td></tr>" +
        "<tr><td>" + esc(t("f_cc_market")) + " " + esc(fmtW(state.market)) + " → " + esc(fmtW(cd.me * 0.40)) + "</td><td class='num'></td></tr>" +
        "<tr><td>" + esc(t("f_cc_transit")) + " " + esc(fmtW(state.transit)) + " → " + esc(fmtW(cd.te * 0.40)) + "</td><td class='num'></td></tr>" +
        "<tr><td>" + esc(t("f_cc_culture")) + " " + esc(fmtW(state.culture)) + " → " + esc(fmtW(cd.high ? 0 : cd.cuE * 0.30)) + "</td><td class='num'></td></tr>" +
        "<tr><td>" + esc(t("c2_raw")) + "</td><td class='num'>" + esc(fmtW(cd.raw)) + "</td></tr>" +
        "<tr><td>" + esc(t("c2_basic_cap")) + " / " + esc(t("c2_basic_used")) + "</td><td class='num'>" + esc(fmtW(cd.basicCap)) + " / " + esc(fmtW(cd.base)) + "</td></tr>" +
        "<tr><td>" + esc(t("c2_extra_cap")) + " / " + esc(t("c2_extra_used")) + "</td><td class='num'>" + esc(fmtW(cd.extraCap)) + " / " + esc(fmtW(cd.extra)) + "</td></tr>" +
        '<tr class="p-tot"><td>' + esc(t("c2_deduction")) + "</td><td class='num'>" + esc(fmtW(cd.deduction)) + "</td></tr>" +
        "</tbody></table><p class='p-note'>" + esc(t("c2_note")) + "</p>" + wm + "</div>";
    }
    if (which === "save" || which === "all") {
      out += '<div class="p-sheet">' + sheetHead(t("pr_save")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("save_total")) + "</span><b>" + esc(fmtW(A26.rentCredit + A26.penCredit)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' +
        "<tr><td>" + esc(t("f_rent")) + "</td><td class='num'>" + esc(fmtW(state.rent)) + "</td></tr>" +
        "<tr><td>" + esc(t("rent_limit")) + " (" + esc(pct(A26.rentRate, 0)) + ")</td><td class='num'>" + esc(fmtW(A26.rentEligible)) + "</td></tr>" +
        "<tr><td>" + esc(t("rent_credit")) + "</td><td class='num'>" + esc(fmtW(A26.rentCredit)) + "</td></tr>" +
        "<tr><td>" + esc(t("rent_y2027")) + "</td><td class='num'>" + esc(fmtW(A27.rentCredit)) + "</td></tr>" +
        "<tr><td>" + esc(t("f_pension_fund")) + " / " + esc(t("f_irp")) + "</td><td class='num'>" + esc(fmtW(state.pensionFund) + " / " + fmtW(state.irp)) + "</td></tr>" +
        "<tr><td>" + esc(t("pen_limit")) + " (" + esc(pct(A26.lowRate, 0)) + ")</td><td class='num'>" + esc(fmtW(A26.pension.eligible)) + "</td></tr>" +
        "<tr><td>" + esc(t("pen_credit")) + "</td><td class='num'>" + esc(fmtW(A26.penCredit)) + "</td></tr>" +
        "<tr><td>" + esc(t("pen_y2027")) + "</td><td class='num'>" + esc(fmtW(A27.penCredit)) + "</td></tr>" +
        "</tbody></table><p class='p-note'>" + esc(t("pen_note")) + "</p>" + wm + "</div>";
    }
    if (which === "next" || which === "all") {
      var rows = (UI.changes || []);
      var ch = "";
      rows.forEach(function (c) { ch += "<tr><td>" + esc(c.title) + "</td><td>" + esc(c.note) + "</td></tr>"; });
      out += '<div class="p-sheet">' + sheetHead(t("pr_next")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("pr_2026")) + "</span><b>" + esc(fmtW(A26.best.finalTax)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("pr_2027")) + "</span><b>" + esc(fmtW(A27.best.finalTax)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("pr_change")) + "</span><b>" + esc(fmtSigned(Math.round(A27.best.finalTax - A26.best.finalTax))) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>' + esc(t("next_changes_title")) + "</th><th></th></tr></thead><tbody>" + ch + "</tbody></table>" +
        "<p class='p-note'>" + esc(t("next_note")) + "</p>" + wm + "</div>";
    }
    $("#print-area").innerHTML = out;
  }
  function doPrint(which) {
    printSection(which);
    setTimeout(function () { window.print(); }, 80);
  }

  /* ================= excel export ================= */
  function xmlEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function cell(v, type) {
    if (type === "n" && isFinite(v)) return '<Cell><Data ss:Type="Number">' + v + "</Data></Cell>";
    return '<Cell><Data ss:Type="String">' + xmlEsc(v === undefined || v === null ? "" : v) + "</Data></Cell>";
  }
  function sheet(name, rows) {
    var out = '<Worksheet ss:Name="' + xmlEsc(name) + '"><Table>';
    rows.forEach(function (r) {
      out += "<Row>" + r.map(function (c) {
        if (Array.isArray(c)) return cell(c[0], c[1]);
        return cell(c);
      }).join("") + "</Row>";
    });
    return out + "</Table></Worksheet>";
  }
  function exportExcel() {
    if (!pro) { openPro(); return; }
    var A26 = calcYear("2026"), A27 = calcYear("2027");
    var b = A26.best, wh = calcWithheld();
    var diff = wh.value - b.finalTax;
    var summary = [
      ["YearEndTaxCalc — " + t("pr_title")],
      ["Tax year", "2026 (settled Jan–Feb 2027)"],
      [t("f_gross"), [state.gross, "n"]],
      [t("f_withheld"), [wh.value, "n"]],
      [t("res_refund_lbl"), [Math.round(diff * 1.1), "n"]],
      [],
      [t("r_earned"), [A26.earned, "n"]], [t("r_earned_income"), [A26.earnedIncome, "n"]],
      [t("r_personal"), [A26.personal, "n"]], [t("r_pension_ins"), [A26.np, "n"]],
      [t("r_special_income"), [b.withSpecial ? A26.healthEmp : 0, "n"]], [t("r_card"), [A26.card.deduction, "n"]],
      [t("r_income_total"), [b.incDed, "n"]], [t("r_taxable"), [b.taxable, "n"]], [t("r_calc_tax"), [b.calcTax, "n"]],
      [t("r_work_credit"), [b.work, "n"]], [t("r_child_credit"), [b.child, "n"]], [t("r_birth_credit"), [b.birth, "n"]],
      [t("r_pension_credit"), [b.pen, "n"]], [t("r_special_credit"), [b.special, "n"]], [t("r_rent_credit"), [b.rent, "n"]],
      [t("r_standard"), [b.standard, "n"]], [t("r_credit_total"), [b.creditSum, "n"]], [t("r_final_tax"), [b.finalTax, "n"]],
      [t("r_withheld"), [wh.value, "n"]], [t("r_diff"), [Math.round(diff), "n"]], [t("r_local"), [Math.round(diff * 1.1), "n"]]
    ];
    var cd = A26.card;
    var card = [
      ["YearEndTaxCalc — " + t("pr_card")],
      [t("f_gross"), [state.gross, "n"]], [t("f_children"), [state.children, "n"]],
      [t("f_cc_credit"), [state.credit, "n"]], [t("f_cc_debit"), [state.debit, "n"]], [t("f_cc_market"), [state.market, "n"]],
      [t("f_cc_transit"), [state.transit, "n"]], [t("f_cc_culture"), [state.culture, "n"]],
      [], [t("c2_threshold"), [cd.thr, "n"]], [t("c2_total"), [cd.total, "n"]], [t("c2_excess"), [cd.excess, "n"]],
      [t("c2_raw"), [cd.raw, "n"]], [t("c2_basic_cap"), [cd.basicCap, "n"]], [t("c2_basic_used"), [cd.base, "n"]],
      [t("c2_extra_cap"), [cd.extraCap, "n"]], [t("c2_extra_used"), [cd.extra, "n"]], [t("c2_deduction"), [cd.deduction, "n"]]
    ];
    var credits = [
      ["YearEndTaxCalc — " + t("sec_credit")],
      [t("f_np"), [state.np, "n"]], [t("f_health"), [state.health, "n"]], [t("f_emp"), [state.emp, "n"]],
      [t("f_pension_fund"), [state.pensionFund, "n"]], [t("f_irp"), [state.irp, "n"]],
      [t("pen_limit"), [A26.pension.eligible, "n"]], [t("pen_rate"), [A26.lowRate * 100, "n"]], [t("pen_credit"), [A26.penCredit, "n"]],
      [t("f_ins_prem"), [state.insPrem, "n"]], [t("r_special_credit") + " (insurance)", [A26.insCredit, "n"]],
      [t("f_med_self"), [state.medSelf, "n"]], [t("f_med_fam"), [state.medFam, "n"]], [t("r_special_credit") + " (medical)", [A26.medCredit, "n"]],
      [t("f_edu_self"), [state.eduSelf, "n"]], [t("f_edu_child"), [state.eduChild, "n"]], [t("r_special_credit") + " (education)", [A26.eduCredit, "n"]],
      [t("f_donation"), [state.donation, "n"]], [t("r_special_credit") + " (donation)", [A26.donCredit, "n"]],
      [t("f_rent"), [state.rent, "n"]], [t("rent_limit"), [A26.rentEligible, "n"]], [t("rent_rate"), [A26.rentRate * 100, "n"]], [t("rent_credit"), [A26.rentCredit, "n"]],
      [], [t("save_total"), [A26.rentCredit + A26.penCredit, "n"]]
    ];
    var compare = [
      ["YearEndTaxCalc — " + t("next_title")],
      [t("next_2026"), [A26.best.finalTax, "n"]], [t("next_2027"), [A27.best.finalTax, "n"]],
      [t("next_diff"), [Math.round(A27.best.finalTax - A26.best.finalTax), "n"]],
      [t("r_card") + " 2026", [A26.card.deduction, "n"]], [t("r_card") + " 2027", [A27.card.deduction, "n"]],
      [t("pen_credit") + " 2026", [A26.penCredit, "n"]], [t("pen_credit") + " 2027", [A27.penCredit, "n"]],
      [t("rent_credit") + " 2026", [A26.rentCredit, "n"]], [t("rent_credit") + " 2027", [A27.rentCredit, "n"]],
      [t("r_birth_credit") + " 2026", [A26.best.birth, "n"]], [t("r_birth_credit") + " 2027", [A27.best.birth, "n"]],
      [], [t("next_changes_title")]
    ];
    (UI.changes || []).forEach(function (c) { compare.push([c.title, c.note]); });
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Card_Deduction", card) + sheet("Credits", credits) + sheet("Compare_2027", compare) +
      sheet("Inputs", [["Input", "Value"]].concat(NUM_KEYS.concat(BOOL_KEYS).map(function (k) { return [k, typeof state[k] === "boolean" ? (state[k] ? "yes" : "no") : [state[k], "n"]]; }))) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "YearEndTaxCalc_2026_" + Math.round(state.gross / 10000) + "man_" + LANG + ".xls";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ================= toast / copy ================= */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }
  function summaryText() {
    var A26 = calcYear("2026"), A27 = calcYear("2027");
    var b = A26.best, wh = calcWithheld();
    var diff = wh.value - b.finalTax;
    var lines = [];
    lines.push("YearEndTaxCalc — 2026 (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("f_gross") + ": " + fmtW(state.gross));
    lines.push(t("r_taxable") + ": " + fmtW(b.taxable) + " · " + t("r_calc_tax") + ": " + fmtW(b.calcTax));
    lines.push(t("r_credit_total") + ": " + fmtW(b.creditSum) + " · " + t("r_final_tax") + ": " + fmtW(b.finalTax));
    lines.push(t("r_withheld") + ": " + fmtW(wh.value) + (wh.estimated ? " *" : ""));
    lines.push((diff >= 0 ? t("res_refund_lbl") : t("res_due_lbl")) + ": " + fmtW(Math.round(Math.abs(diff) * 1.1)));
    if (activeTab === "card") {
      var cd = A26.card;
      lines.push(t("c2_deduction") + ": " + fmtW(cd.deduction) + " (" + t("c2_threshold") + " " + fmtW(cd.thr) + " · " + t("c2_basic_cap") + " " + fmtW(cd.basicCap) + ")");
    } else if (activeTab === "save") {
      lines.push(t("rent_credit") + ": " + fmtW(A26.rentCredit) + " · " + t("pen_credit") + ": " + fmtW(A26.penCredit));
    } else if (activeTab === "next") {
      lines.push(t("next_2026") + ": " + fmtW(A26.best.finalTax) + " → " + t("next_2027") + ": " + fmtW(A27.best.finalTax));
    }
    return lines.join("\n");
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(t("toast_copied")); } catch (e) {}
    ta.remove();
  }

  /* ================= events ================= */
  function autoInsurance() {
    var g = state.gross;
    state.np = Math.round(Math.min(g, 76440000) * R.np / 10) * 10;
    state.health = Math.round(g * R.health / 10) * 10;
    state.emp = Math.round(g * R.emp / 10) * 10;
    saveState();
    syncInputs();
    renderAll();
    toast(t("toast_autofilled"));
  }

  function onFieldChange(id) {
    var k = FIELDS[id];
    var el = document.getElementById(id);
    if (!el || !k) return;
    if (CHECKS[id]) state[k] = !!el.checked;
    else state[k] = Math.max(0, parseNum(el.value));
    saveState();
    /* keep duplicated fields in sync without touching the one being typed in */
    Object.keys(FIELDS).forEach(function (oid) {
      if (oid === id) return;
      if (FIELDS[oid] !== k) return;
      var oe = document.getElementById(oid);
      if (!oe || oe === document.activeElement) return;
      if (CHECKS[oid]) oe.checked = !!state[k];
      else oe.value = inFmt(state[k]);
    });
    renderAll();
  }

  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (CHECKS[id]) el.addEventListener("change", function () { onFieldChange(id); });
      else el.addEventListener("input", function () { onFieldChange(id); });
    });

    $$(".out-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".out-tab").forEach(function (x) { x.classList.remove("active"); x.setAttribute("aria-selected", "false"); });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        activeTab = btn.getAttribute("data-tab");
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
    });

    var auto = $("#btn-auto-ins");
    if (auto) auto.addEventListener("click", autoInsurance);

    $("#btn-copy").addEventListener("click", function () {
      var txt = summaryText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied")); }, function () { fallbackCopy(txt); });
      } else fallbackCopy(txt);
    });
    $("#btn-print").addEventListener("click", function () { doPrint(activeTab); });
    $("#btn-printall").addEventListener("click", function () { if (!pro) { openPro(); return; } doPrint("all"); });
    $("#btn-xls").addEventListener("click", function () { exportExcel(); });
    $("#btn-save").addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      renderScenarios();
      $("#tpl-modal").hidden = false;
    });

    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!pro) { openPro(); return; }
        renderScenarios();
        $("#tpl-modal").hidden = false;
      });
    });
    $$("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", function () { var m = b.closest(".modal-backdrop"); if (m) m.hidden = true; });
    });
    $$(".modal-backdrop").forEach(function (m) {
      m.addEventListener("click", function (e) { if (e.target === m) m.hidden = true; });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") $$(".modal-backdrop").forEach(function (m) { m.hidden = true; });
    });
    $("#pro-verify-btn").addEventListener("click", function () {
      var key = ($("#pro-license-input").value || "").trim();
      var msg = $("#pro-license-msg");
      msg.textContent = t("pro_verifying");
      verifyLicense(key).then(function (r) {
        msg.textContent = r.msg;
        if (r.ok) { setPro(true, key); $("#pro-license-input").value = ""; toast(t("pro_active_ok")); }
      });
    });
    $("#pro-deactivate").addEventListener("click", function () { setPro(false, ""); toast(t("toast_pro_off")); });
    $("#tpl-save").addEventListener("click", function () {
      var name = ($("#tpl-name").value || "").trim();
      if (!name) { $("#tpl-name").focus(); return; }
      var arr = getScenarios();
      var st = { profileId: state.profileId };
      NUM_KEYS.concat(BOOL_KEYS).forEach(function (k) { st[k] = state[k]; });
      arr.unshift({
        name: name,
        meta: fmtW(state.gross) + " · " + new Date().toLocaleDateString("en-GB"),
        state: st
      });
      setScenarios(arr.slice(0, 40));
      $("#tpl-name").value = "";
      renderScenarios();
      toast(t("toast_saved"));
    });
    var nYouth = $("#n-youth");
    if (nYouth) { /* already bound via FIELDS */ }
  }

  /* ================= boot ================= */
  if (!loadState()) { saveState(); }
  bindEvents();
  syncInputs();
  renderAll();
  try {
    var savedKey = localStorage.getItem(PKEY);
    if (savedKey) {
      pro = true;
      verifyLicense(savedKey).then(function (r) {
        if (!r.ok) { pro = false; try { localStorage.removeItem(PKEY); } catch (e) {} }
        applyProState();
      });
    }
  } catch (e) {}
})();
