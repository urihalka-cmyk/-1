/* JeonseWolseKR 2027 — Korea 2027 jeonse / wolse conversion, HUG guarantee, rent tax credit, broker fee */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.JWK_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.JWK_CONFIG || {};
  var DATA = D.data;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, x) { return String(t(key)).replace("{x}", x === undefined ? "" : x); }
  function tf2(key, x, y) { return String(tf(key, x)).replace("{y}", y === undefined ? "" : y); }
  function tf3(key, x, y, z) { return String(tf2(key, x, y)).replace("{z}", z === undefined ? "" : z); }

  var SKEY = "jwk_state_v1", PKEY = "jwk_pro_key", TKEY = "jwk_scenarios_v1", THKEY = "jwk_theme";

  /* ---------------- theme toggle (all pages) ---------------- */
  var themeBtn = $("#theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = DOC.getAttribute("data-theme") === "dark" ? "light" : "dark";
      DOC.setAttribute("data-theme", cur);
      themeBtn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
      try { localStorage.setItem(THKEY, cur); } catch (e) {}
    });
  }

  if (!document.getElementById("app")) {
    $$("[data-open-pro]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#pro-modal"); if (m) m.hidden = false; });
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
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () { openPro(); });
    });
    var lb0 = $("#rate-lock"); if (lb0) lb0.style.display = "none";
    return;
  }

  var pro = false;
  var activeTab = "conv";
  var FIELDS = {
    "c-dep": "cDep", "c-amt": "cAmt", "c-mon": "cMon", "c-custom": "cCustom", "c-hdep": "cHdep", "c-hmon": "cHmon",
    "g-dep": "gDep", "g-mon": "gMon", "g-value": "gValue", "g-senior": "gSenior", "g-years": "gYears",
    "g-loan": "gLoan", "g-age": "gAge", "g-income": "gIncome", "g-net": "gNet",
    "k-rent": "kRent", "k-months": "kMonths", "k-salary": "kSalary", "k-other": "kOther", "k-age": "kAge",
    "b-dep": "bDep", "b-mon": "bMon"
  };
  var SELECTS = {
    "c-rate": "cRate", "c-region": "cRegion", "g-type": "gType", "g-region": "gRegion", "g-house": "gHouse",
    "g-fam": "gFam", "k-year": "kYear", "k-owner": "kOwner", "k-fit": "kFit", "b-vat": "bVat"
  };
  var NUM_KEYS = ["cDep", "cAmt", "cMon", "cCustom", "cHdep", "cHmon", "gDep", "gMon", "gValue", "gSenior", "gYears",
    "gLoan", "gAge", "gIncome", "gNet", "kRent", "kMonths", "kSalary", "kOther", "kAge", "bDep", "bMon"];
  var STR_KEYS = ["cRate", "cRegion", "gType", "gRegion", "gHouse", "gFam", "kYear", "kOwner", "kFit", "bVat"];
  var DEC_KEYS = { cCustom: 1, gYears: 1 };
  var NCHK = 12;

  /* ================= formatting ================= */
  function fmtInt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    if (LANG === "vi") s = s.replace(/,/g, ".");
    return (neg ? "−" : "") + s;
  }
  function won(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var u = LANG === "ko" ? "원" : (LANG === "vi" ? " won" : " KRW");
    return fmtInt(n) + u;
  }
  function wonv(n) { if (n === null || n === undefined || !isFinite(n)) return "—"; return fmtInt(n) + " ₫"; }
  function pctStr(x, d) {
    if (!isFinite(x)) return "—";
    var dft = d === undefined ? 2 : d;
    var s = Math.abs(x).toFixed(dft);
    if (LANG === "vi") s = s.replace(".", ",");
    return (x < 0 ? "−" : "") + s + "%";
  }
  function rateStr(r) { var v = Math.round(r * 1000) / 1000; var s = String(v); if (LANG === "vi") s = s.replace(".", ","); return s + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    if (typeof v === "number") return v;
    var s = String(v == null ? "" : v).trim().replace(/\s/g, "").replace(/[^\d.,-]/g, "");
    if (!s) return 0;
    if (s.indexOf(",") >= 0 && s.indexOf(".") >= 0) { s = s.replace(/\./g, "").replace(",", "."); }
    else if (s.indexOf(",") >= 0) {
      var pc = s.split(",");
      if (pc.length === 2 && pc[1].length !== 3) s = pc[0] + "." + pc[1]; else s = s.replace(/,/g, "");
    } else if (s.indexOf(".") >= 0) {
      var pd = s.split(".");
      if (pd.length > 2 || (pd.length === 2 && pd[1].length === 3)) s = s.replace(/\./g, "");
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ================= state ================= */
  var state = {};
  function freshState() {
    var s = {};
    NUM_KEYS.forEach(function (k) { s[k] = DATA.defaults[k]; });
    STR_KEYS.forEach(function (k) { s[k] = DATA.defaults[k]; });
    s.checks = [];
    for (var i = 0; i < NCHK; i++) s.checks.push(false);
    return s;
  }
  function loadState() {
    state = freshState();
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || "null");
      if (s) {
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number" && isFinite(s[k])) state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        if (Array.isArray(s.checks)) { for (var i = 0; i < NCHK; i++) state.checks[i] = !!s.checks[i]; }
      }
    } catch (e) {}
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var o = { checks: state.checks.slice() };
    NUM_KEYS.forEach(function (k) { o[k] = state[k]; });
    STR_KEYS.forEach(function (k) { o[k] = state[k]; });
    return o;
  }

  /* ================= calculations ================= */
  var LEG = DATA.legalRate;          // 5.25
  var H26 = DATA.hug26, H27 = DATA.hug27;
  var RC = DATA.rentCredit;
  var BM = DATA.buttimok;

  function calcConv(st) {
    var cDep = Math.max(0, Number(st.cDep) || 0), cAmt = Math.max(0, Number(st.cAmt) || 0), cMon = Math.max(0, Number(st.cMon) || 0);
    var mode = st.cRate || "legal";
    var rate = mode === "legal" ? LEG : (mode === "hug27" ? H27 : (mode === "hug26" ? H26 : clamp(Number(st.cCustom) || 0, 0, 50)));
    var capAnnual = cAmt * LEG / 100, capMonth = capAnnual / 12;
    var modeAnnual = cAmt * rate / 100, modeMonth = modeAnnual / 12;
    var tenMonth = cAmt * 0.10 / 12;
    var remain = Math.max(0, cDep - cAmt);
    var actual = cAmt > 0 ? (cMon * 12 / cAmt) * 100 : 0;
    var overMonth = Math.max(0, cMon - capMonth), overYear = overMonth * 12;
    var verdict = cAmt > 0 ? (actual <= LEG + 1e-9 ? "ok" : "over") : "none";

    var hdep = Math.max(0, Number(st.cHdep) || 0), hmon = Math.max(0, Number(st.cHmon) || 0);
    var conv26 = hdep + hmon * 12 / (H26 / 100), conv27 = hdep + hmon * 12 / (H27 / 100);
    var hcap = (DATA.hugCap[st.cRegion] || DATA.hugCap.cap);
    return { cDep: cDep, cAmt: cAmt, cMon: cMon, rate: rate, capAnnual: capAnnual, capMonth: capMonth,
      modeAnnual: modeAnnual, modeMonth: modeMonth, tenMonth: tenMonth, remain: remain, actual: actual,
      overMonth: overMonth, overYear: overYear, verdict: verdict,
      hdep: hdep, hmon: hmon, conv26: conv26, conv27: conv27, hcap: hcap,
      h26ok: conv26 <= hcap, h27ok: conv27 <= hcap };
  }

  function calcGar(st) {
    var gDep = Math.max(0, Number(st.gDep) || 0), gMon = Math.max(0, Number(st.gMon) || 0);
    var gValue = Math.max(0, Number(st.gValue) || 0), gSenior = Math.max(0, Number(st.gSenior) || 0);
    var years = clamp(Number(st.gYears) || 0, 0, 30), gLoan = Math.max(0, Number(st.gLoan) || 0);
    var region = st.gRegion || "cap", type = st.gType || "apt", house = st.gHouse || "none";
    var conv = gDep + gMon * 12 / (H27 / 100);
    var cap = DATA.hugCap[region] || DATA.hugCap.cap;
    var capOk = conv <= cap, capDiff = Math.abs(cap - conv);
    var limit = gValue * DATA.hugLtv - gSenior;
    var need = gDep;
    var rule90Ok = need <= limit + 1e-6, diff90 = Math.abs(limit - need);
    var senCap = gValue * DATA.hugSenior;
    var senOk = gSenior <= senCap + 1e-6, diff60 = Math.abs(senCap - gSenior);
    var debt = gValue > 0 ? ((gSenior + gDep) / (gValue * DATA.hugLtv)) * 100 : 0;
    var band = debt <= 70 ? 0 : (debt <= 80 ? 1 : 2);
    var bandKey = gDep <= 100000000 ? "b1" : (gDep <= 200000000 ? "b2" : (gDep <= 500000000 ? "b3" : "b4"));
    var table = DATA.hugRateTable[type] || DATA.hugRateTable.apt;
    var rate = table[bandKey][band];
    var prem = gDep * rate / 100 * years;
    var dedOk = gDep > 0 && gDep <= 300000000;
    var ded = dedOk ? prem * 0.12 : 0;

    var lr = (DATA.loanRatio[house] || DATA.loanRatio.none)[region] || [80, 80];
    var r26 = lr[0], r27 = lr[1];
    var guar26 = gLoan * r26 / 100, guar27 = gLoan * r27 / 100;

    /* Buttimok */
    var age = Math.max(0, Number(st.gAge) || 0), income = Math.max(0, Number(st.gIncome) || 0), net = Math.max(0, Number(st.gNet) || 0);
    var fam = st.gFam || "single";
    var typeKey, limitAmt, depCap, rates, incomeLimit, ratio;
    var youth2027 = age >= 19 && age <= 39;
    if (fam === "newlywed") {
      typeKey = "bm_type_newlywed"; incomeLimit = BM.income_newlywed;
      limitAmt = BM.general_limit_newlywed[region]; ratio = BM.newlywed_ratio;
      depCap = BM.newlywed_cap_dep[region]; rates = BM.general_rates;
    } else if (youth2027) {
      typeKey = "bm_type_youth"; incomeLimit = fam === "multi" ? BM.income_multi : BM.income_general;
      limitAmt = age < 25 ? BM.youth_limit_under25 : BM.youth_limit; ratio = BM.youth_ratio;
      depCap = BM.youth_cap_dep_2027; rates = BM.youth_rates;
    } else {
      typeKey = "bm_type_general"; incomeLimit = fam === "multi" ? BM.income_multi : BM.income_general;
      limitAmt = BM.general_limit[region]; ratio = BM.general_ratio;
      depCap = BM.general_cap_dep_2027[region]; rates = BM.general_rates;
    }
    var bmCap = Math.min(limitAmt, gDep * ratio);
    var bmRate = rates[rates.length - 1][1];
    for (var i = 0; i < rates.length; i++) { if (income <= rates[i][0]) { bmRate = rates[i][1]; break; } }
    if (region === "other") bmRate = Math.max(1.0, bmRate - BM.local_discount);
    var bmInt = bmCap * bmRate / 100;
    var nwLimit = BM.networth_2027;
    var bmStatus = "ok", bmArg = null;
    if (house !== "none") { bmStatus = "house"; }
    else if (age < 19) { bmStatus = "age"; }
    else if (income > incomeLimit) { bmStatus = "income"; bmArg = incomeLimit; }
    else if (net > nwLimit) { bmStatus = "net"; bmArg = nwLimit; }
    else if (gDep > depCap) { bmStatus = "dep"; bmArg = depCap; }

    return { gDep: gDep, gMon: gMon, gValue: gValue, gSenior: gSenior, years: years, gLoan: gLoan, region: region, type: type, house: house,
      conv: conv, cap: cap, capOk: capOk, capDiff: capDiff, limit: limit, need: need, rule90Ok: rule90Ok, diff90: diff90,
      senCap: senCap, senOk: senOk, diff60: diff60, debt: debt, band: band, bandKey: bandKey, rate: rate, prem: prem,
      dedOk: dedOk, ded: ded, r26: r26, r27: r27, guar26: guar26, guar27: guar27,
      bmType: typeKey, bmCap: bmCap, bmDepCap: depCap, bmRate: bmRate, bmInt: bmInt, bmNw: nwLimit,
      bmStatus: bmStatus, bmArg: bmArg, bmIncomeLimit: incomeLimit, bmAge: age, bmWait: youth2027 && age > 34 };
  }

  function calcCredit(st) {
    var rent = Math.max(0, Number(st.kRent) || 0), months = clamp(Number(st.kMonths) || 0, 0, 12);
    var salary = Math.max(0, Number(st.kSalary) || 0), other = Math.max(0, Number(st.kOther) || 0);
    var age = Math.max(0, Number(st.kAge) || 0);
    var year = String(st.kYear) === "2026" ? 2026 : 2027;
    var annual = rent * months;
    var limit = year === 2027 ? RC.limit_2027 : RC.limit_2026;
    var base = Math.min(annual, limit);
    var base26 = Math.min(annual, RC.limit_2026);
    var basic = salary <= RC.salary_cap && other <= RC.other_cap && st.kOwner === "none" && st.kFit === "yes";
    var high = salary <= RC.salary_high && other <= RC.other_high;
    var youth = 15 <= age && age <= 34;
    var rate = high ? 17 : 15;
    if (year === 2027 && youth) rate = 17;
    var rate26 = high ? 17 : 15;
    var credit = basic ? base * rate / 100 : 0;
    var credit26 = basic ? base26 * rate26 / 100 : 0;
    var msg = "ok";
    if (salary > RC.salary_cap) msg = "salary";
    else if (other > RC.other_cap) msg = "other";
    else if (st.kOwner !== "none") msg = "owner";
    else if (st.kFit !== "yes") msg = "fit";
    return { rent: rent, months: months, salary: salary, other: other, age: age, year: year, annual: annual,
      limit: limit, base: base, rate: rate, credit: credit, credit26: credit26, diff: credit - credit26,
      msg: msg, youth: youth && year === 2027 };
  }

  function calcBroker(st) {
    var dep = Math.max(0, Number(st.bDep) || 0), mon = Math.max(0, Number(st.bMon) || 0);
    var deal = dep + mon * 100, basis = "100";
    if (mon > 0 && deal < 50000000) { deal = dep + mon * 70; basis = "70"; }
    var tbl = DATA.brokerTable;
    var idx = tbl.length - 1;
    for (var i = 0; i < tbl.length; i++) { var hi = tbl[i][0]; if (!hi || hi === 0 || deal < hi) { idx = i; break; } }
    var row = tbl[idx], rate = row[1], cap = row[2] || 0;
    var fee = deal * rate / 100;
    if (cap > 0 && fee > cap) fee = cap;
    var vatOn = st.bVat === "yes";
    var vatFee = vatOn ? fee : fee * 1.1;
    var label;
    if (idx === tbl.length - 1) label = t("bt_15_over");
    else if (idx === 0) label = t("bt_under_50");
    else label = fmtInt(tbl[idx - 1][0]) + " ~ " + fmtInt(row[0]) + " " + t("bt_less");
    return { dep: dep, mon: mon, deal: deal, basis: basis, idx: idx, rate: rate, cap: cap, fee: fee,
      both: fee * 2, vatFee: vatFee, vatOn: vatOn, label: label };
  }

  /* ================= render: ① conv ================= */
  function renderConv() {
    var c = calcConv(state);
    setTxt("r-cap-monthly", won(c.capMonth));
    setTxt("r-rate", rateStr(LEG) + " (" + pctStr(DATA.baseRate, 2) + " + 2%p)");
    setTxt("r-cap-annual", won(c.capAnnual));
    setTxt("r-remain", won(c.remain));
    setTxt("r-actual-rate", c.cAmt > 0 ? pctStr(c.actual, 2) : "—");
    setTxt("r-over-month", c.overMonth > 0 ? won(c.overMonth) : "0원");
    setTxt("r-over-year", c.overYear > 0 ? won(c.overYear) : "0원");
    setTxt("r-mode-monthly", won(c.modeMonth) + " (" + rateStr(c.rate) + ")");
    setTxt("r-ten-monthly", won(c.tenMonth));
    var v = $("#r-verdict");
    if (v) {
      if (c.verdict === "ok") { v.textContent = tf2("verdict_ok", pctStr(c.actual, 2), rateStr(LEG)); }
      else if (c.verdict === "over") { v.textContent = tf2("verdict_over", won(c.overMonth), won(c.overYear)); }
      else { v.textContent = "—"; }
    }
    setTxt("r-hug26", won(c.conv26));
    setTxt("r-hug27", won(c.conv27));
    setTxt("r-hug-cap", won(c.hcap));
    setTxt("r-hug26-v", c.h26ok ? tf("hug_pass", won(c.hcap - c.conv26)) : tf("hug_fail", won(c.conv26 - c.hcap)));
    setTxt("r-hug27-v", c.h27ok ? tf("hug_pass", won(c.hcap - c.conv27)) : tf("hug_fail", won(c.conv27 - c.hcap)));
  }

  /* ================= render: ② guarantee ================= */
  function renderGar() {
    var g = calcGar(state);
    setTxt("r-g-conv", won(g.conv));
    setTxt("r-g-capv", g.capOk ? tf("msg_cap_pass", won(g.capDiff)) : tf("msg_cap_fail", won(g.capDiff)));
    setTxt("r-g-cap", won(g.cap));
    setTxt("r-g-limit", won(g.limit));
    setTxt("r-g-90", g.rule90Ok ? tf("msg_90_pass", won(g.diff90)) : tf("msg_90_fail", won(g.diff90)));
    setTxt("r-g-60", g.senOk ? tf("msg_60_pass", won(g.diff60)) : tf("msg_60_fail", won(g.diff60)));
    setTxt("r-g-debt", pctStr(g.debt, 1));
    var bands = [t("debt_low"), t("debt_mid"), t("debt_high")];
    setTxt("r-g-band", bands[g.band]);
    setTxt("r-g-rate", rateStr(g.rate) + " / " + t("rate_th_" + g.bandKey));
    setTxt("r-g-prem", won(g.prem));
    setTxt("r-g-ded", g.dedOk ? tf("ded_ok", won(g.ded)) : t("ded_no"));

    setTxt("r-g-ratio", g.r26 + "% → " + g.r27 + "%");
    setTxt("r-g-guar26", won(g.guar26));
    setTxt("r-g-guar27", won(g.guar27));
    setTxt("r-g-guard", (g.guar27 - g.guar26 >= 0 ? "+" : "−") + won(Math.abs(g.guar27 - g.guar26)));
    var lk = g.house === "none" ? "msg_loan_none" : (g.house === "one_live" ? "msg_loan_one_live" : (g.house === "one_nonlive" ? "msg_loan_one_nonlive" : "msg_loan_multi"));
    setTxt("r-g-loanv", t(lk));

    setTxt("r-t-type", t(g.bmType));
    setTxt("r-t-cap", won(g.bmCap));
    setTxt("r-t-depcap", won(g.bmDepCap));
    setTxt("r-t-rate", pctStr(g.bmRate, 1));
    setTxt("r-t-int", won(g.bmInt));
    setTxt("r-t-nw", won(g.bmNw));
    var tv;
    if (g.bmStatus === "ok") {
      tv = tf3("bm_ok", won(g.bmCap), pctStr(g.bmRate, 1), won(g.bmInt));
      if (g.bmWait) tv += " · " + t("bm_wait");
    } else if (g.bmStatus === "income") tv = tf("bm_fail_income", won(g.bmArg));
    else if (g.bmStatus === "net") tv = tf("bm_fail_net", won(g.bmArg));
    else if (g.bmStatus === "dep") tv = tf("bm_fail_dep", won(g.bmArg));
    else if (g.bmStatus === "house") tv = t("bm_fail_house");
    else tv = t("bm_fail_age");
    setTxt("r-t-v", tv);
  }

  function fillRateTable() {
    var tb = document.getElementById("rate-tbody");
    if (!tb) return;
    var keys = ["b1", "b2", "b3", "b4"];
    var html = "";
    keys.forEach(function (k) {
      var a = DATA.hugRateTable.apt[k], o = DATA.hugRateTable.other[k];
      html += "<tr><td>" + esc(t("rate_th_" + k)) + "</td>";
      a.forEach(function (v) { html += '<td class="num">' + pctStr(v, 3) + "</td>"; });
      o.forEach(function (v) { html += '<td class="num">' + pctStr(v, 3) + "</td>"; });
      html += "</tr>";
    });
    tb.innerHTML = html;
  }

  /* ================= render: ③ credit & broker ================= */
  function renderCredit() {
    var c = calcCredit(state);
    setTxt("r-k-credit", won(c.credit));
    setTxt("r-k-annual", won(c.annual));
    setTxt("r-k-limit", won(c.limit));
    setTxt("r-k-base", won(c.base));
    setTxt("r-k-rate", c.rate + "%");
    setTxt("r-k-credit26", won(c.credit26));
    setTxt("r-k-diff", (c.diff >= 0 ? "+" : "−") + won(Math.abs(c.diff)));
    setTxt("r-k-month", won(c.credit / 12));
    var msg;
    if (c.msg === "salary") msg = t("k_msg_fail_salary");
    else if (c.msg === "other") msg = t("k_msg_fail_other");
    else if (c.msg === "owner") msg = t("k_msg_fail_owner");
    else if (c.msg === "fit") msg = t("k_msg_fail_fit");
    else if (c.youth && c.rate === 17) msg = tf2("k_msg_ok_youth", won(c.credit), won(c.base));
    else msg = tf3("k_msg_ok", won(c.credit), won(c.base), String(c.rate));
    if (c.year === 2026) msg += " · " + t("k_note_2026");
    setTxt("r-k-msg", msg);

    var b = calcBroker(state);
    setTxt("r-b-fee", won(b.fee));
    setTxt("r-b-deal", won(b.deal));
    setTxt("r-b-basis", b.basis === "70" ? t("b_basis_70") : t("b_basis_100"));
    setTxt("r-b-rate", pctStr(b.rate, 1));
    setTxt("r-b-cap", b.cap ? won(b.cap) : t("b_cap_none"));
    setTxt("r-b-both", won(b.both));
    setTxt("r-b-vat", won(b.vatFee));
    setTxt("r-b-msg", tf2("b_msg", b.label, pctStr(b.rate, 1)));
  }

  /* ================= render: ④ schedule & checklist ================= */
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var p = String(iso).split("-");
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - todayUTC()) / 86400000);
  }
  function dmy(iso) { var p = String(iso).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function renderSched() {
    var box = $("#sched-list");
    if (!box) return;
    var html = '<table class="breakdown guide-table"><tbody>';
    (DATA.events || []).forEach(function (ev) {
      var dd = daysTo(ev.iso);
      var pill = dd > 0 ? tf("t4_dleft", dd) : (dd === 0 ? t("t4_dtoday") : tf("t4_dpast", -dd));
      html += '<tr><td style="white-space:nowrap"><strong>' + esc(dmy(ev.iso)) + '</strong><br><span class="pill pill-light" style="margin-top:4px;display:inline-block">' + esc(pill) + '</span></td><td>' + esc(ev.t) + '</td></tr>';
    });
    html += "</tbody></table>";
    box.innerHTML = html;
  }
  function updateChkProgress() {
    var n = 0;
    for (var i = 0; i < NCHK; i++) if (state.checks[i]) n++;
    setTxt("chk-progress", tf("t4_chk_progress", n));
  }
  function renderChk() {
    var box = $("#chk-list");
    if (!box) return;
    var items = t("t4_chk");
    var html = "";
    for (var i = 0; i < items.length; i++) {
      html += '<label class="chk-item' + (state.checks[i] ? " done" : "") + '"><input type="checkbox" data-chk="' + i + '"' + (state.checks[i] ? " checked" : "") + '><span>' + (i + 1) + ". " + esc(items[i]) + "</span></label>";
    }
    box.innerHTML = html;
    $$("#chk-list input[data-chk]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var i = +cb.getAttribute("data-chk");
        state.checks[i] = cb.checked;
        saveState();
        if (cb.parentNode) cb.parentNode.classList.toggle("done", cb.checked);
        updateChkProgress();
      });
    });
    updateChkProgress();
  }

  function setLocked(wrapId, lockId, locked) {
    var w = document.getElementById(wrapId), l = document.getElementById(lockId);
    if (w) w.classList.toggle("locked", !!locked);
    if (l) l.style.display = locked ? "flex" : "none";
  }
  function applyLocks() {
    setLocked("sens-wrap", "sens-lock", !pro);
    setLocked("rate-wrap", "rate-lock", !pro);
    setLocked("cases-wrap", "cases-lock", !pro);
    setLocked("tpl-wrap", "tpl-lock", !pro);
  }

  function renderAll() {
    renderConv();
    renderGar();
    renderCredit();
    renderSched();
    renderChk();
  }

  /* ================= templates & scenarios (Pro) ================= */
  function renderTpl() {
    var sel = $("#tpl-select"), ta = $("#tpl-text");
    if (!sel || !ta) return;
    var tpls = D.tpl || [];
    if (!sel.options.length) {
      tpls.forEach(function (x, i) {
        var o = document.createElement("option");
        o.value = String(i); o.textContent = x.name; sel.appendChild(o);
      });
    }
    var idx = +sel.value || 0;
    ta.textContent = tpls[idx] ? tpls[idx].body : "";
  }
  function renderScen() {
    var box = $("#scen-list");
    if (!box) return;
    var list = D.scen || [];
    var html = "";
    list.forEach(function (s, i) {
      var show = pro || i < 3;
      html += '<div class="scen-item' + (show ? "" : " locked") + '"><strong>' + (i + 1) + ". " + esc(s.q) + "</strong><span>" + (show ? esc(s.a) : "🔒 Pro") + "</span></div>";
    });
    box.innerHTML = html;
    var lr = $("#scen-lock-row");
    if (lr) lr.style.display = pro ? "none" : "";
  }

  /* ================= Pro license ================= */
  function openPro() {
    var m = $("#pro-modal");
    if (!m) return;
    m.hidden = false;
    refreshProUI();
  }
  function refreshProUI() {
    var ab = $("#pro-active-box"), lb = $("#pro-license-box"), cb = $("#pro-cta-box");
    if (ab) ab.hidden = !pro;
    if (lb) lb.hidden = pro;
    if (cb) cb.hidden = pro;
    applyLocks();
  }
  function applyProState() { refreshProUI(); renderTpl(); renderScen(); renderAll(); }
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
    if (!on) { var lm = $("#pro-license-msg"); if (lm) lm.textContent = ""; }
    applyProState();
  }

  /* ================= saved scenarios ================= */
  function getScenarios() { try { return JSON.parse(localStorage.getItem(TKEY) || "[]"); } catch (e) { return []; } }
  function setScenarios(arr) { try { localStorage.setItem(TKEY, JSON.stringify(arr)); } catch (e) {} }
  function renderScenarios() {
    var arr = getScenarios(), html = "";
    arr.forEach(function (m, i) {
      html += '<li class="saved-item"><div><strong>' + esc(m.name) + "</strong><span>" + esc(m.meta || "") + "</span></div>" +
        '<div class="saved-actions"><button type="button" class="btn btn-ghost btn-sm" data-load="' + i + '">' + esc(t("tpl_load")) + "</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-del="' + i + '">' + esc(t("tpl_delete")) + "</button></div></li>";
    });
    var list = $("#tpl-list");
    if (!list) return;
    list.innerHTML = html;
    var em = $("#tpl-empty");
    if (em) em.hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number" && isFinite(s[k])) state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        if (Array.isArray(s.checks)) { for (var i = 0; i < NCHK; i++) state.checks[i] = !!s.checks[i]; }
        saveState(); syncInputs(); renderAll();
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
    return '<div class="p-head"><div><div class="p-brand">JeonseWolseKR 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₩ · KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pTable(head, rows) {
    var h = "<table class=\"p-table\"><thead><tr>";
    head.forEach(function (x, i) { h += "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(x) + "</th>"; });
    h += "</tr></thead><tbody>";
    rows.forEach(function (r) {
      h += "<tr>" + r.map(function (c, i) { return "<td" + (i > 0 ? ' class="num"' : "") + ">" + esc(c) + "</td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  function pBox(label, val) { return '<div class="p-box"><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>"; }
  function pWm() { return pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>"; }

  function printSection(which) {
    var c = calcConv(state), g = calcGar(state), k = calcCredit(state), b = calcBroker(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "conv" || which === "all") {
      var b1 = '<div class="p-totals">' + pBox(t("t1_res_label"), won(c.capMonth)) + pBox(t("r_cap_annual"), won(c.capAnnual)) + pBox(t("r_remain"), won(c.remain)) + "</div>";
      b1 += pTable([t("t1_res_h"), "₩"], [
        [t("r_rate"), rateStr(LEG)], [t("t1_res_label"), won(c.capMonth)], [t("r_cap_annual"), won(c.capAnnual)],
        [t("r_remain"), won(c.remain)], [t("r_actual_rate"), pctStr(c.actual, 2)], [t("r_over_month"), won(c.overMonth)],
        [t("r_over_year"), won(c.overYear)], [t("r_mode_monthly"), won(c.modeMonth)], [t("r_ten_monthly"), won(c.tenMonth)]
      ]);
      b1 += "<h2>" + esc(t("t1_hug_res_h")) + "</h2>" + pTable([t("t1_hug_res_h"), "₩"], [
        [t("r_hug26"), won(c.conv26) + (c.h26ok ? " ✓" : " ✗")], [t("r_hug27"), won(c.conv27) + (c.h27ok ? " ✓" : " ✗")], [t("r_hug_cap"), won(c.hcap)]
      ]);
      b1 += '<p class="p-note">' + esc(t("t1_res_note")) + "</p>";
      out += wrap(t("pr_title_conv"), b1);
    }
    if (which === "gar" || which === "all") {
      var b2 = '<div class="p-totals">' + pBox(t("t2_res_label"), won(g.conv)) + pBox(t("r_g_limit"), won(g.limit)) + pBox(t("r_g_prem"), won(g.prem)) + "</div>";
      b2 += pTable([t("t2_res_h"), "₩"], [
        [t("r_g_cap"), g.capOk ? tf("msg_cap_pass", won(g.capDiff)) : tf("msg_cap_fail", won(g.capDiff))],
        [t("r_g_limit"), won(g.limit)],
        [t("r_g_90"), g.rule90Ok ? tf("msg_90_pass", won(g.diff90)) : tf("msg_90_fail", won(g.diff90))],
        [t("r_g_60"), g.senOk ? tf("msg_60_pass", won(g.diff60)) : tf("msg_60_fail", won(g.diff60))],
        [t("r_g_debt"), pctStr(g.debt, 1)], [t("r_g_band"), [t("debt_low"), t("debt_mid"), t("debt_high")][g.band]],
        [t("r_g_rate"), rateStr(g.rate)], [t("r_g_prem"), won(g.prem)],
        [t("r_g_ded"), g.dedOk ? tf("ded_ok", won(g.ded)) : t("ded_no")]
      ]);
      b2 += "<h2>" + esc(t("t2_loan_h")) + "</h2>" + pTable([t("t2_loan_h"), ""], [
        [t("r_g_ratio"), g.r26 + "% → " + g.r27 + "%"], [t("r_g_guar26"), won(g.guar26)], [t("r_g_guar27"), won(g.guar27)],
        [t("r_g_guard"), won(g.guar27 - g.guar26)],
        [t("r_t_type"), t(g.bmType)], [t("r_t_cap"), won(g.bmCap)], [t("r_t_depcap"), won(g.bmDepCap)],
        [t("r_t_rate"), pctStr(g.bmRate, 1)], [t("r_t_int"), won(g.bmInt)], [t("r_t_nw"), won(g.bmNw)]
      ]);
      b2 += '<p class="p-note">' + esc(t("t2_res_note")) + "</p>";
      out += wrap(t("pr_title_gar"), b2);
    }
    if (which === "credit" || which === "all") {
      var b3 = '<div class="p-totals">' + pBox(t("k_res_label"), won(k.credit)) + pBox(t("r_k_diff"), won(k.diff)) + pBox(t("b_res_label"), won(b.fee)) + "</div>";
      b3 += pTable([t("t3_k_res_h"), "₩"], [
        [t("r_k_annual"), won(k.annual)], [t("r_k_limit"), won(k.limit)], [t("r_k_base"), won(k.base)], [t("r_k_rate"), k.rate + "%"],
        [t("r_k_credit26"), won(k.credit26)], [t("r_k_diff"), won(k.diff)], [t("r_k_month"), won(k.credit / 12)]
      ]);
      b3 += "<h2>" + esc(t("t3_b_res_h")) + "</h2>" + pTable([t("t3_b_res_h"), "₩"], [
        [t("r_b_deal"), won(b.deal)], [t("r_b_basis"), b.basis === "70" ? t("b_basis_70") : t("b_basis_100")],
        [t("r_b_rate"), pctStr(b.rate, 1)], [t("r_b_cap"), b.cap ? won(b.cap) : "—"], [t("r_b_fee"), won(b.fee)],
        [t("r_b_both"), won(b.both)], [t("r_b_vat"), won(b.vatFee)]
      ]);
      b3 += '<p class="p-note">' + esc(t("t3_k_note")) + "</p>";
      out += wrap(t("pr_title_credit"), b3);
    }
    if (which === "plan" || which === "all") {
      var b4 = pTable([t("t4_sched_h"), ""], (DATA.events || []).map(function (ev) { return [dmy(ev.iso), ev.t]; }));
      b4 += "<h2>" + esc(t("t4_chk_h")) + "</h2>" + pTable([t("t4_chk_h"), ""], t("t4_chk").map(function (x, i) { return [(state.checks[i] ? "☑ " : "☐ ") + (i + 1), x]; }));
      b4 += "<h2>" + esc(t("t4_rules_h")) + "</h2>" + pTable([t("t4_rules_h"), ""], t("t4_rules").map(function (r) { return [r.b, r.t]; }));
      out += wrap(t("pr_title_plan"), b4);
    }
    return out;
  }
  function doPrint(which) {
    var pa = $("#print-area");
    if (!pa) return;
    pa.innerHTML = printSection(which);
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
    var c = calcConv(state), g = calcGar(state), k = calcCredit(state), b = calcBroker(state);
    var summary = [
      ["JeonseWolseKR 2027 — Korea jeonse / wolse / guarantee / rent credit calculator"],
      ["Generated", new Date().toLocaleString("en-GB")], ["Language", LANG],
      [t("t1_res_label"), [c.capMonth, "n"]], [t("r_cap_annual"), [c.capAnnual, "n"]], [t("r_remain"), [c.remain, "n"]],
      [t("r_actual_rate"), [c.actual, "n"]], [t("r_over_month"), [c.overMonth, "n"]], [t("r_over_year"), [c.overYear, "n"]],
      [t("r_hug26"), [c.conv26, "n"]], [t("r_hug27"), [c.conv27, "n"]], [t("r_hug_cap"), [c.hcap, "n"]],
      [t("t2_res_label"), [g.conv, "n"]], [t("r_g_limit"), [g.limit, "n"]], [t("r_g_debt"), [g.debt, "n"]],
      [t("r_g_rate"), [g.rate, "n"]], [t("r_g_prem"), [g.prem, "n"]], [t("r_g_ded"), [g.ded, "n"]],
      [t("r_g_ratio"), g.r26 + "% -> " + g.r27 + "%"], [t("r_g_guar26"), [g.guar26, "n"]], [t("r_g_guar27"), [g.guar27, "n"]],
      [t("r_t_type"), t(g.bmType)], [t("r_t_cap"), [g.bmCap, "n"]], [t("r_t_rate"), [g.bmRate, "n"]], [t("r_t_int"), [g.bmInt, "n"]],
      [t("k_res_label"), [k.credit, "n"]], [t("r_k_rate"), [k.rate, "n"]], [t("r_k_credit26"), [k.credit26, "n"]],
      [t("b_res_label"), [b.fee, "n"]], [t("r_b_deal"), [b.deal, "n"]], [t("r_b_both"), [b.both, "n"]]
    ];
    var conv = [
      ["Field", "Value", "Unit"],
      [t("t1_dep_lbl"), [c.cDep, "n"], "KRW"], [t("t1_amt_lbl"), [c.cAmt, "n"], "KRW"], [t("t1_mon_lbl"), [c.cMon, "n"], "KRW/月"],
      ["Legal cap", [LEG, "n"], "%"], [t("t1_res_label"), [c.capMonth, "n"], "KRW"], [t("r_cap_annual"), [c.capAnnual, "n"], "KRW"],
      [t("r_remain"), [c.remain, "n"], "KRW"], [t("r_actual_rate"), [c.actual, "n"], "%"], [t("r_over_month"), [c.overMonth, "n"], "KRW"],
      [t("r_over_year"), [c.overYear, "n"], "KRW"], [t("r_mode_monthly"), [c.modeMonth, "n"], "KRW"], [t("r_ten_monthly"), [c.tenMonth, "n"], "KRW"],
      [], [t("t1_hug_h")], [t("t1_hdep_lbl"), [c.hdep, "n"], "KRW"], [t("t1_hmon_lbl"), [c.hmon, "n"], "KRW"],
      [t("r_hug26"), [c.conv26, "n"], "KRW"], [t("r_hug27"), [c.conv27, "n"], "KRW"], [t("r_hug_cap"), [c.hcap, "n"], "KRW"],
      [], [t("t1_quick_h")], t("q_head")
    ];
    DATA.quickConv.forEach(function (n) {
      conv.push([[n, "n"], [n * LEG / 100 / 12, "n"], [n * 0.10 / 12, "n"]]);
    });
    var gar = [
      ["Field", "Value", "Unit"],
      [t("g_dep_lbl"), [g.gDep, "n"], "KRW"], [t("g_mon_lbl"), [g.gMon, "n"], "KRW"], [t("g_val_lbl"), [g.gValue, "n"], "KRW"],
      [t("g_senior_lbl"), [g.gSenior, "n"], "KRW"], [t("g_years_lbl"), [g.years, "n"], "yr"], [t("g_loan_lbl"), [g.gLoan, "n"], "KRW"],
      [t("t2_res_label"), [g.conv, "n"], "KRW"], [t("r_g_cap"), [g.cap, "n"], "KRW"], [t("r_g_limit"), [g.limit, "n"], "KRW"],
      [t("r_g_debt"), [g.debt, "n"], "%"], [t("r_g_rate"), [g.rate, "n"], "%"], [t("r_g_prem"), [g.prem, "n"], "KRW"], [t("r_g_ded"), [g.ded, "n"], "KRW"],
      [t("r_g_ratio"), g.r26 + "% -> " + g.r27 + "%"], [t("r_g_guar26"), [g.guar26, "n"], "KRW"], [t("r_g_guar27"), [g.guar27, "n"], "KRW"],
      [], [t("t2_bm_h")], [t("r_t_type"), t(g.bmType)], [t("r_t_cap"), [g.bmCap, "n"], "KRW"], [t("r_t_depcap"), [g.bmDepCap, "n"], "KRW"],
      [t("r_t_rate"), [g.bmRate, "n"], "%"], [t("r_t_int"), [g.bmInt, "n"], "KRW"], [t("r_t_nw"), [g.bmNw, "n"], "KRW"]
    ];
    var cb = [
      ["Field", "Value", "Unit"],
      [t("k_rent_lbl"), [k.rent, "n"], "KRW"], [t("k_months_lbl"), [k.months, "n"], "mo"], [t("k_salary_lbl"), [k.salary, "n"], "KRW"],
      [t("k_other_lbl"), [k.other, "n"], "KRW"], [t("k_age_lbl"), [k.age, "n"], "yr"], [t("k_year_lbl"), k.year],
      [t("r_k_annual"), [k.annual, "n"], "KRW"], [t("r_k_limit"), [k.limit, "n"], "KRW"], [t("r_k_base"), [k.base, "n"], "KRW"],
      [t("r_k_rate"), [k.rate, "n"], "%"], [t("k_res_label"), [k.credit, "n"], "KRW"], [t("r_k_credit26"), [k.credit26, "n"], "KRW"],
      [], [t("t3_b_h")], [t("b_dep_lbl"), [b.dep, "n"], "KRW"], [t("b_mon_lbl"), [b.mon, "n"], "KRW"],
      [t("r_b_deal"), [b.deal, "n"], "KRW"], [t("r_b_rate"), [b.rate, "n"], "%"], [t("r_b_cap"), [b.cap, "n"], "KRW"],
      [t("b_res_label"), [b.fee, "n"], "KRW"], [t("r_b_both"), [b.both, "n"], "KRW"], [t("r_b_vat"), [b.vatFee, "n"], "KRW"]
    ];
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (key) { inputs.push([key, [state[key], "n"]]); });
    STR_KEYS.forEach(function (key) { inputs.push([key, String(state[key])]); });
    for (var i = 0; i < NCHK; i++) inputs.push(["check_" + (i + 1), state.checks[i] ? "YES" : "NO"]);
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Conversion", conv) + sheet("Guarantee", gar) + sheet("Credit_Broker", cb) +
      sheet("Checklist", chk) + sheet("Inputs", inputs) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "JeonseWolseKR_" + LANG + ".xls";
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
    var c = calcConv(state), g = calcGar(state), k = calcCredit(state), b = calcBroker(state);
    var lines = [];
    lines.push("JeonseWolseKR 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("t1_res_label") + ": " + won(c.capMonth) + " · " + t("r_actual_rate") + ": " + pctStr(c.actual, 2) + " · " + t("r_over_month") + ": " + won(c.overMonth));
    lines.push(t("r_hug26") + ": " + won(c.conv26) + " → " + t("r_hug27") + ": " + won(c.conv27) + " (" + t("r_hug_cap") + " " + won(c.hcap) + ")");
    lines.push(t("t2_res_h") + ": " + won(g.conv) + " · " + t("r_g_limit") + ": " + won(g.limit) + " · " + t("r_g_rate") + ": " + rateStr(g.rate) + " → " + t("r_g_prem") + ": " + won(g.prem));
    lines.push(t("r_g_ratio") + ": " + g.r26 + "% → " + g.r27 + "% · " + t("r_g_guar26") + ": " + won(g.guar26) + " → " + won(g.guar27));
    lines.push(t("t3_k_res_h") + ": " + won(k.credit) + " (" + k.rate + "% · " + t("r_k_credit26") + " " + won(k.credit26) + ")");
    lines.push(t("t3_b_res_h") + ": " + won(b.fee) + " (" + t("r_b_deal") + " " + won(b.deal) + " × " + pctStr(b.rate, 1) + ")");
    return lines.join("\n");
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  /* ================= sync inputs ================= */
  function dispVal(k) {
    if (DEC_KEYS[k]) return String(Math.round(state[k] * 1000) / 1000);
    return fmtInt(state[k]);
  }
  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = dispVal(FIELDS[id]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[SELECTS[id]];
    });
  }
  function applyPreset(id) {
    var p = null;
    (DATA.presets || []).forEach(function (x) { if (x.id === id) p = x; });
    if (!p) return;
    if (p.pro && !pro) { openPro(); return; }
    Object.keys(p.set).forEach(function (k) { state[k] = p.set[k]; });
    saveState(); syncInputs(); renderAll();
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var key = FIELDS[id];
      var handler = function () {
        var v = parseNum(el.value);
        if (DEC_KEYS[key]) v = clamp(v, 0, 50);
        else v = Math.max(0, v);
        if (key === "gYears") v = clamp(v, 0, 30);
        if (key === "kMonths") v = clamp(v, 0, 12);
        state[key] = v;
        saveState();
        renderAll();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", function () {
        handler();
        el.value = dispVal(key);
      });
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[SELECTS[id]] = el.value; saveState(); renderAll(); });
    });
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.addEventListener("click", function () { applyPreset(b.getAttribute("data-preset")); });
    });
    $$(".out-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        activeTab = b.getAttribute("data-tab");
        $$(".out-tab").forEach(function (x) { x.classList.toggle("active", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
    });
    var tplSel = $("#tpl-select");
    if (tplSel) tplSel.addEventListener("change", renderTpl);
    var tplCopy = $("#btn-tpl-copy");
    if (tplCopy) tplCopy.addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      var ta = $("#tpl-text");
      var txt = ta ? ta.textContent : "";
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied_tpl")); }, function () { fallbackCopy(txt); toast(t("toast_copied_tpl")); });
      else { fallbackCopy(txt); toast(t("toast_copied_tpl")); }
    });
    $("#btn-copy").addEventListener("click", function () {
      var txt = summaryText();
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied")); }, function () { fallbackCopy(txt); toast(t("toast_copied")); });
      else { fallbackCopy(txt); toast(t("toast_copied")); }
    });
    $("#btn-print").addEventListener("click", function () { doPrint(activeTab); });
    $("#btn-printall").addEventListener("click", function () { if (!pro) { openPro(); return; } doPrint("all"); });
    $("#btn-xls").addEventListener("click", function () { exportExcel(); });
    $("#btn-save").addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      var m = $("#tpl-modal"); if (!m) return;
      m.hidden = false; renderScenarios();
      var n = $("#tpl-name"); if (n) { n.value = ""; n.focus(); }
    });
    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () { if (!pro) { openPro(); return; } var m = $("#tpl-modal"); if (m) { m.hidden = false; renderScenarios(); } });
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
      var inp = $("#pro-license-input"), msg = $("#pro-license-msg");
      var key = (inp.value || "").trim();
      if (!key) { msg.textContent = t("pro_invalid"); return; }
      msg.textContent = t("pro_verifying");
      verifyLicense(key).then(function (r) {
        msg.textContent = r.msg;
        if (r.ok) setPro(true, key);
      });
    });
    $("#pro-deactivate").addEventListener("click", function () { setPro(false, ""); toast(t("toast_pro_off")); });
    $("#tpl-save").addEventListener("click", function () {
      var name = ($("#tpl-name").value || "").trim();
      if (!name) return;
      var c = calcConv(state), k = calcCredit(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", won(c.capMonth)).replace("{b}", won(k.credit));
      arr.unshift({ name: name, meta: meta, state: snapshotState(), at: Date.now() });
      setScenarios(arr.slice(0, 40));
      renderScenarios(); toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  function boot() {
    try { pro = !!localStorage.getItem(PKEY); } catch (e) { pro = false; }
    loadState();
    fillRateTable();
    syncInputs();
    renderAll();
    renderTpl();
    renderScen();
    renderScenarios();
    refreshProUI();
    bindEvents();
  }
  boot();
})();
