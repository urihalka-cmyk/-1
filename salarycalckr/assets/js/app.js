/* SalaryCalcKR — Korea 2027 salary net pay · 4 insurances · minimum wage · employer cost */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.SC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.SC_CONFIG || {};
  var R = D.rates;
  var TT = window.SALARY_TAX_TABLE || { rows: [], tenMillion: [], tiers: [], child: [20830, 45830, 33330] };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tg(key, a, b) {
    var s = String(t(key));
    if (a && typeof a === "object") { Object.keys(a).forEach(function (k) { s = s.split("{" + k + "}").join(a[k]); }); return s; }
    return s.replace("{x}", a === undefined ? "" : a).replace("{y}", b === undefined ? "" : b);
  }

  var SKEY = "sc_state_v1", PKEY = "sc_pro_key", TKEY = "sc_scenarios_v1", THKEY = "sc_theme";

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
    return;
  }

  var pro = false;
  var activeTab = "net";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  function fmtW(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    return LANG === "ko" ? ((neg ? "− " : "") + s + "원") : ((neg ? "−₩" : "₩") + s);
  }
  function fmtWs(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = Math.abs(v).toLocaleString("en-US");
    if (LANG === "ko") return (v > 0 ? "+ " : v < 0 ? "− " : "") + s + "원";
    return (v > 0 ? "+ ₩" : v < 0 ? "− ₩" : "₩") + s;
  }
  function fmtNum(n) { return Math.round(n).toLocaleString("en-US"); }
  function pctFmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n * 100).toFixed(d === undefined ? 2 : d) + "%";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(/,/g, "").replace(/[^0-9.\-]/g, "");
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) { if (v === 0 || v === "0") return "0"; if (!v) return ""; return String(v); }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function floor10(x) { return Math.floor((x + 1e-6) / 10) * 10; }

  /* ================= data lookups ================= */
  function industryById(id) {
    for (var i = 0; i < R.industries.length; i++) if (R.industries[i].id === id) return R.industries[i];
    return R.industries[0];
  }
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return D.presets[0];
  }

  /* ================= state ================= */
  var NUM_KEYS = ["nSalary", "nMeal", "mHourly", "mHours", "mPay", "bSalary", "bMeal", "bCount"];
  var STR_KEYS = ["presetId", "nMode", "nFamily", "nChild", "nRatio", "nEmp", "bSize", "bInd"];
  var BOOL_KEYS = [];
  var FIELDS = { "n-salary": "nSalary", "n-meal": "nMeal", "m-hourly": "mHourly", "m-hours": "mHours", "m-pay": "mPay", "b-salary": "bSalary", "b-meal": "bMeal", "b-count": "bCount" };
  var SELECTS = { "n-mode": "nMode", "n-family": "nFamily", "n-child": "nChild", "n-ratio": "nRatio", "n-emp": "nEmp", "b-size": "bSize", "b-ind": "bInd" };

  function freshState() {
    var d = D.defaults;
    var st = {};
    NUM_KEYS.forEach(function (k) { st[k] = +d[k] || 0; });
    STR_KEYS.forEach(function (k) { st[k] = d[k]; });
    st.v = STATE_VER;
    return st;
  }
  var state = freshState();

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || s.v !== STATE_VER) return false;
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
      STR_KEYS.forEach(function (k) { if (typeof s[k] === "string" && s[k] !== "") state[k] = s[k]; });
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS, BOOL_KEYS).forEach(function (k) { st[k] = state[k]; });
    return st;
  }

  /* ================= core math ================= */
  /* Withholding table lookup: taxable monthly pay (KRW), dependants 1–11, children 8–20. */
  function taxFromTable(pay, family, child) {
    var fam = Math.min(11, Math.max(1, Math.round(family)));
    var p = Math.max(0, Math.floor(pay));
    var tax = 0;
    if (p < 770000) tax = 0;
    else if (p >= 10000000) {
      var base = TT.tenMillion[fam - 1];
      var tiers = TT.tiers;
      var tier = tiers[tiers.length - 1];
      for (var i = 0; i < tiers.length; i++) { if (p < tiers[i][0]) { tier = tiers[i]; break; } }
      var upto = Math.min(p, tier[0]);
      tax = Math.round(base + tier[3] + (upto - tier[2]) * tier[1] * tier[4]);
    } else {
      var k = Math.floor(p / 1000);
      var rows = TT.rows, lo = 0, hi = rows.length - 1;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        var r = rows[mid];
        if (k < r[0]) hi = mid - 1;
        else if (mid < rows.length - 1 && k >= rows[mid + 1][0]) lo = mid + 1;
        else { tax = r[1][fam - 1] || 0; break; }
      }
    }
    var ch = TT.child || [20830, 45830, 33330];
    var n = Math.max(0, Math.round(child || 0));
    if (n === 1) tax -= ch[0];
    else if (n === 2) tax -= ch[1];
    else if (n >= 3) tax -= ch[1] + (n - 2) * ch[2];
    return Math.max(0, tax);
  }

  function insCalc(taxable, year, empRate) {
    var base = 0;
    if (taxable > 0) base = Math.min(Math.max(Math.floor(taxable / 1000) * 1000, R.pensionFloor), R.pensionCap);
    var pension = floor10(base * R.pension[year]);
    var health = floor10(taxable * R.health[year]);
    var ltc = floor10(health * R.ltc[year]);
    var emp = floor10(taxable * empRate);
    return { base: base, pension: pension, health: health, ltc: ltc, emp: emp, total: pension + health + ltc + emp };
  }

  function calcNetAt(annual, meal, family, child, ratio, empMode, year) {
    var gross = Math.floor(annual / 12);
    var mealUse = Math.min(Math.max(0, meal), gross);
    var taxable = Math.max(0, gross - mealUse);
    var empRate = year === "2026" ? R.emp["2026"] : (empMode === "new" ? R.empProposed : R.emp["2027"]);
    var ic = insCalc(taxable, year, empRate);
    var tableTax = taxFromTable(taxable, family, child);
    var itax = floor10(tableTax * (ratio / 100));
    var ltax = floor10(itax * 0.1);
    var net = gross - ic.total - itax - ltax;
    return {
      annual: annual, gross: gross, meal: mealUse, taxable: taxable, base: ic.base,
      pension: ic.pension, health: ic.health, ltc: ic.ltc, emp: ic.emp, empRate: empRate, ins: ic.total,
      tableTax: tableTax, itax: itax, ltax: ltax, taxsum: itax + ltax, net: net,
      eff: gross > 0 ? (ic.total + itax + ltax) / gross : 0
    };
  }
  function calcNet(st, year) {
    var annual = st.nMode === "annual" ? st.nSalary : st.nSalary * 12;
    return calcNetAt(annual, st.nMeal, +st.nFamily, +st.nChild, +st.nRatio, st.nEmp, year);
  }

  function calcMin(st) {
    var h = Math.max(0, st.mHours);
    var wage = Math.max(0, st.mHourly);
    var holidayH = 0;
    if (h >= R.holidayMinHours) holidayH = h >= 40 ? 8 : Math.min(8, h / 40 * 8);
    var holidayWeek = holidayH * wage;
    var holidayMonth = holidayWeek * R.weeksPerMonth;
    var monthHours = Math.round((h + holidayH) * R.weeksPerMonth);
    var month = monthHours * wage;
    var year = month * 12;
    var month2026 = Math.round((h + holidayH) * R.weeksPerMonth) * R.minWage2026;
    var pay = Math.max(0, st.mPay);
    return {
      h: h, wage: wage, holidayH: holidayH, holidayWeek: holidayWeek, holidayMonth: holidayMonth,
      monthHours: monthHours, month: month, year: year, month2026: month2026,
      diffMonth: month - month2026, diffYear: (month - month2026) * 12,
      vs2027: wage - R.minWage2027, meets: pay >= month, gap: pay - month, pay: pay
    };
  }

  function calcBoss(st) {
    var salary = Math.max(0, st.bSalary);
    var meal = Math.min(Math.max(0, st.bMeal), salary);
    var taxable = Math.max(0, salary - meal);
    var base = 0;
    if (taxable > 0) base = Math.min(Math.max(Math.floor(taxable / 1000) * 1000, R.pensionFloor), R.pensionCap);
    var pension = floor10(base * R.pension["2027"]);
    var health = floor10(taxable * R.health["2027"]);
    var ltc = floor10(health * R.ltc["2027"]);
    var emp = floor10(taxable * R.emp["2027"]);
    var stabRate = ((R.management[st.bSize] !== undefined ? R.management[st.bSize] : 0.25) / 100);
    var stab = floor10(taxable * stabRate);
    var ind = industryById(st.bInd);
    var san = floor10(taxable * (ind.rate / 100));
    var ins = pension + health + ltc + emp + stab + san;
    var sev = Math.round(salary / 12);
    var total = ins + sev;
    var cost = salary + total;
    var count = Math.max(1, Math.round(st.bCount || 1));
    return {
      salary: salary, meal: meal, taxable: taxable, base: base, pension: pension, health: health, ltc: ltc,
      emp: emp, stab: stab, stabRate: stabRate, ind: ind, san: san, ins: ins, sev: sev, total: total,
      rate: salary > 0 ? total / salary : 0, cost: cost, count: count, costAnnual: cost * 12, costAll: cost * 12 * count
    };
  }

  /* dates */
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return null;
    return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - todayUTC()) / 86400000);
  }
  function dday(iso) {
    var d = daysTo(iso);
    if (d === null) return "—";
    if (d > 0) return "D-" + d;
    if (d === 0) return "D-DAY";
    return "D+" + (-d);
  }

  /* ================= presets ================= */
  function renderPresets() {
    var grid = $("#preset-grid");
    if (!grid) return;
    var html = "";
    D.presets.forEach(function (p) {
      var locked = !p.free && !pro;
      html += '<button type="button" class="preset-chip' + (p.id === state.presetId ? " active" : "") + '" data-preset="' + esc(p.id) + '">' +
        '<span class="pc-name">' + esc(p.emoji + " " + p.name) + "</span>" +
        '<span class="pc-meta">' + (locked ? '<b class="pill pill-pro">★ Pro</b>' : "✓") + "</span></button>";
    });
    grid.innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { applyPreset(btn.getAttribute("data-preset")); });
    });
  }
  function applyPreset(id) {
    var p = presetById(id);
    if (!p) return;
    if (!p.free && !pro) { openPro(); return; }
    state.presetId = id;
    Object.keys(p.set).forEach(function (k) { state[k] = p.set[k]; });
    saveState(); syncInputs(); renderAll();
  }

  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || document.activeElement === el) return;
      el.value = inFmt(state[FIELDS[id]]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.value = state[SELECTS[id]];
    });
  }

  /* ================= render: ① net pay ================= */
  function renderNet() {
    var g = calcNet(state, "2027");
    var g26 = calcNetAt(g.annual, state.nMeal, +state.nFamily, +state.nChild, +state.nRatio, "current", "2026");
    var el = $("#res-net");
    if (el) el.textContent = fmtW(g.net);
    setTxt("n-gross", fmtW(g.gross));
    setTxt("n-meal-row", fmtW(g.meal));
    setTxt("n-taxable", fmtW(g.taxable));
    setTxt("n-pbase", fmtW(g.base));
    setTxt("n-pension", fmtW(g.pension));
    setTxt("n-health", fmtW(g.health));
    setTxt("n-ltc", fmtW(g.ltc));
    setTxt("n-empins", fmtW(g.emp));
    setTxt("n-ins", fmtW(g.ins));
    setTxt("n-itax", fmtW(g.itax));
    setTxt("n-ltax", fmtW(g.ltax));
    setTxt("n-taxsum", fmtW(g.taxsum));
    setTxt("n-net", fmtW(g.net));
    setTxt("n-neta", fmtW(g.net * 12));
    setTxt("n-eff", pctFmt(g.eff, 2));

    setTxt("c-ins26", fmtW(g26.ins));
    setTxt("c-ins27", fmtW(g.ins));
    setTxt("c-insdiff", fmtWs(g.ins - g26.ins));
    setTxt("c-net26", fmtW(g26.net));
    setTxt("c-netdiff", fmtWs(g.net - g26.net));

    var msgs = [];
    if (g.itax === 0) msgs.push('<div class="callout ok-callout">' + esc(t("adv_net_zero")) + "</div>");
    if (state.nEmp === "new") msgs.push('<div class="callout warn-callout">' + esc(t("adv_emp_new")) + "</div>");
    else if (g.taxable > 0) msgs.push('<div class="callout warn-callout">' + esc(tg("adv_emp_cur", fmtW(floor10(g.taxable * 0.001)))) + "</div>");
    msgs.push('<p class="calc-note">' + esc(t("adv_net_note")) + "</p>");
    var adv = $("#net-advice");
    if (adv) adv.innerHTML = msgs.join("");

    var tb = $("#tbl-body");
    if (tb) {
      var levels = [30000000, 40000000, 50000000, 60000000];
      if (pro) levels = levels.concat([70000000, 80000000, 100000000, 200000000]);
      var html = "";
      levels.forEach(function (A) {
        var r27 = calcNetAt(A, 200000, 1, 0, 100, "current", "2027");
        var r26 = calcNetAt(A, 200000, 1, 0, 100, "current", "2026");
        html += "<tr><td>" + esc(fmtW(A)) + '</td><td class="num">' + esc(fmtW(r27.net)) + '</td><td class="num">' + esc(fmtW(r26.net)) +
          '</td><td class="num"><strong>' + esc(fmtWs(r27.net - r26.net)) + "</strong></td></tr>";
      });
      if (!pro) {
        html += '<tr class="row-locked" data-open-pro><td>' + esc(t("tbl_locked")) + '</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
      }
      tb.innerHTML = html;
      $$("#tbl-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
  }

  /* ================= render: ② minimum wage ================= */
  function renderMin() {
    var m = calcMin(state);
    setTxt("res-min", fmtW(m.month));
    setTxt("m-hourly-in", fmtW(m.wage));
    setTxt("m-hol-h", m.holidayH ? (m.holidayH.toFixed(2).replace(/\.00$/, "") + (LANG === "ko" ? "시간" : "h")) : "0");
    setTxt("m-hol-w", fmtW(m.holidayWeek));
    setTxt("m-hol-m", fmtW(m.holidayMonth));
    setTxt("m-month-h", m.monthHours + (LANG === "ko" ? "시간" : "h"));
    setTxt("m-month", fmtW(m.month));
    setTxt("m-year", fmtW(m.year));
    if (m.vs2027 === 0) setTxt("m-vs", "0");
    else setTxt("m-vs", fmtWs(m.vs2027) + " (" + (m.vs2027 > 0 ? "+" : "") + (R.minWage2027 > 0 ? (m.vs2027 / R.minWage2027 * 100).toFixed(1) : "0") + "%)");
    setTxt("m-2026", fmtW(m.month2026));
    setTxt("m-diff-m", fmtWs(m.diffMonth));
    setTxt("m-diff-y", fmtWs(m.diffYear));
    var stEl = document.getElementById("m-status");
    if (stEl) { stEl.textContent = m.meets ? t("st_m_ok") : t("st_m_below"); }
    setTxt("m-gap", fmtWs(m.gap));

    var msgs = [];
    if (m.holidayH === 0) msgs.push('<div class="callout warn-callout">' + esc(t("adv_min_noholiday")) + "</div>");
    if (m.pay > 0 && m.month > 0) {
      if (Math.abs(m.gap) < 1) msgs.push('<div class="callout good">' + esc(t("adv_min_equal")) + "</div>");
      else if (m.meets) msgs.push('<div class="callout good">' + esc(tg("adv_min_ok", fmtW(m.gap))) + "</div>");
      else msgs.push('<div class="callout warn-callout">' + esc(tg("adv_min_below", fmtW(-m.gap))) + "</div>");
    }
    if (m.vs2027 < 0) msgs.push('<div class="callout warn-callout">' + esc(tg("adv_min_low", fmtW(-m.vs2027))) + "</div>");
    else if (m.vs2027 > 0) msgs.push('<div class="callout ok-callout">' + esc(t("adv_min_high")) + "</div>");
    var adv = $("#min-advice");
    if (adv) adv.innerHTML = msgs.join("");

    var hb = $("#hist-body");
    if (hb) {
      var hh = "";
      R.minHistory.slice().reverse().forEach(function (row) {
        var cur = row.year === "2027" ? ' style="font-weight:700"' : "";
        hh += "<tr" + cur + "><td>" + esc(row.year) + '</td><td class="num">' + esc(Number(row.hourly).toLocaleString("en-US")) +
          '</td><td class="num">' + esc(Number(row.monthly).toLocaleString("en-US")) + '</td><td class="num">' + esc(row.pct + "%") + "</td></tr>";
      });
      hb.innerHTML = hh;
    }
  }

  /* ================= render: ③ employer cost ================= */
  function renderBoss() {
    var b = calcBoss(state);
    setTxt("res-boss", fmtW(b.cost));
    setTxt("b-salary-row", fmtW(b.salary));
    setTxt("b-meal-row", fmtW(b.meal));
    setTxt("b-taxable", fmtW(b.taxable));
    setTxt("b-pension", fmtW(b.pension));
    setTxt("b-health", fmtW(b.health));
    setTxt("b-ltc", fmtW(b.ltc));
    setTxt("b-emp", fmtW(b.emp));
    setTxt("b-stab", fmtW(b.stab) + " (" + (b.stabRate * 100).toFixed(2) + "%)");
    setTxt("b-san", fmtW(b.san) + " (" + b.ind.rate + "%)");
    setTxt("b-ins", fmtW(b.ins));
    setTxt("b-sev", fmtW(b.sev));
    setTxt("b-total", fmtW(b.total));
    setTxt("b-rate", pctFmt(b.rate, 2));
    setTxt("b-cost", fmtW(b.cost));
    setTxt("b-cost-y", fmtW(b.costAnnual));
    setTxt("b-cost-all", fmtW(b.costAll) + " × " + b.count);
    var adv = $("#boss-advice");
    if (adv) adv.innerHTML = '<div class="callout ok-callout">' + esc(t("adv_boss_support")) + "</div>";
  }

  /* ================= render: ④ 2027 changes ================= */
  function renderChg() {
    setTxt("cd-newyear", dday(R.deadlines.newyear));
    setTxt("cd-jul", dday(R.deadlines.jul));
    setTxt("cd-yearend", dday(R.deadlines.yearend));
    var ib = $("#ins-body");
    if (ib) {
      var html = "";
      [2236300, 2500000, 3000000, 4000000, 5000000, 6590000].forEach(function (p) {
        var a = insCalc(p, "2026", R.emp["2026"]);
        var c = insCalc(p, "2027", R.emp["2027"]);
        html += "<tr><td>" + esc(fmtW(p)) + '</td><td class="num">' + esc(fmtW(a.total)) + '</td><td class="num">' + esc(fmtW(c.total)) +
          '</td><td class="num"><strong>' + esc(fmtWs(c.total - a.total)) + "</strong></td></tr>";
      });
      ib.innerHTML = html;
    }
  }

  function renderAll() {
    syncInputs();
    renderPresets();
    renderNet();
    renderMin();
    renderBoss();
    renderChg();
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
  }
  function applyProState() { refreshProUI(); renderAll(); }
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
    $("#tpl-list").innerHTML = html;
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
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
    return '<div class="p-head"><div><div class="p-brand">SalaryCalcKR</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₩ · KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "net" || which === "all") {
      var g = calcNet(state, "2027");
      var g26 = calcNetAt(g.annual, state.nMeal, +state.nFamily, +state.nChild, +state.nRatio, "current", "2026");
      var rows = [
        [t("r_n_gross"), fmtW(g.gross)], [t("r_n_meal"), fmtW(g.meal)], [t("r_n_taxable"), fmtW(g.taxable)],
        [t("r_n_pensionbase"), fmtW(g.base)], [t("r_n_pension"), fmtW(g.pension)], [t("r_n_health"), fmtW(g.health)],
        [t("r_n_ltc"), fmtW(g.ltc)], [t("r_n_emp"), fmtW(g.emp)], [t("r_n_ins"), fmtW(g.ins)],
        [t("r_n_incometax"), fmtW(g.itax)], [t("r_n_local"), fmtW(g.ltax)], [t("r_n_taxsum"), fmtW(g.taxsum)],
        [t("r_n_net"), fmtW(g.net)], [t("r_n_netannual"), fmtW(g.net * 12)], [t("r_n_eff"), pctFmt(g.eff, 2)],
        [t("r_c_ins2026"), fmtW(g26.ins)], [t("r_c_ins2027"), fmtW(g.ins)], [t("r_c_insdiff"), fmtWs(g.ins - g26.ins)],
        [t("r_c_net2026"), fmtW(g26.net)], [t("r_c_netdiff"), fmtWs(g.net - g26.net)]
      ];
      var body = "";
      rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 8 || i === 11 || i === 12 || i === 19); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_net")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_net_lbl")) + "</span><b>" + esc(fmtW(g.net)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_n_ins")) + "</span><b>" + esc(fmtW(g.ins)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_n_taxsum")) + "</span><b>" + esc(fmtW(g.taxsum)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "min" || which === "all") {
      var m = calcMin(state);
      var rows2 = [
        [t("r_m_hourly"), fmtW(m.wage)], [t("r_m_holiday_hours"), String(m.holidayH)], [t("r_m_holiday_week"), fmtW(m.holidayWeek)],
        [t("r_m_holiday_month"), fmtW(m.holidayMonth)], [t("r_m_month_hours"), String(m.monthHours)], [t("r_m_month"), fmtW(m.month)],
        [t("r_m_year"), fmtW(m.year)], [t("r_m_vs2027"), fmtWs(m.vs2027)], [t("r_m_2026month"), fmtW(m.month2026)],
        [t("r_m_diffmonth"), fmtWs(m.diffMonth)], [t("r_m_difftotal"), fmtWs(m.diffYear)],
        [t("r_m_status"), m.meets ? t("st_m_ok") : t("st_m_below")], [t("r_m_gap"), fmtWs(m.gap)]
      ];
      var body2 = "";
      rows2.forEach(function (x, i) { body2 += pRow(x[0], x[1], i === 5 || i === 11 || i === 12); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_min")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_min_lbl")) + "</span><b>" + esc(fmtW(m.month)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_m_holiday_month")) + "</span><b>" + esc(fmtW(m.holidayMonth)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_m_status")) + "</span><b>" + esc(m.meets ? t("st_m_ok") : t("st_m_below")) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("min_sub")) + "</p>" + wm + "</div>";
    }
    if (which === "boss" || which === "all") {
      var b = calcBoss(state);
      var rows3 = [
        [t("r_b_salary"), fmtW(b.salary)], [t("r_b_meal"), fmtW(b.meal)], [t("r_b_taxable"), fmtW(b.taxable)],
        [t("r_b_pension"), fmtW(b.pension)], [t("r_b_health"), fmtW(b.health)], [t("r_b_ltc"), fmtW(b.ltc)],
        [t("r_b_emp"), fmtW(b.emp)], [t("r_b_stab"), fmtW(b.stab)], [t("r_b_san"), fmtW(b.san) + " (" + b.ind.rate + "%)"],
        [t("r_b_ins"), fmtW(b.ins)], [t("r_b_sev"), fmtW(b.sev)], [t("r_b_total"), fmtW(b.total)],
        [t("r_b_rate"), pctFmt(b.rate, 2)], [t("r_b_cost"), fmtW(b.cost)], [t("r_b_cost_annual"), fmtW(b.costAnnual)],
        [t("r_b_cost_all"), fmtW(b.costAll)]
      ];
      var body3 = "";
      rows3.forEach(function (x, i) { body3 += pRow(x[0], x[1], i === 9 || i === 11 || i === 13 || i === 15); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_boss")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_boss_lbl")) + "</span><b>" + esc(fmtW(b.cost)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_b_total")) + "</span><b>" + esc(fmtW(b.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_b_rate")) + "</span><b>" + esc(pctFmt(b.rate, 2)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "chg" || which === "all") {
      var body4 = "";
      UI.rate_rows.forEach(function (r) {
        body4 += "<tr><td>" + esc(r[0]) + "</td><td class='num'>" + esc(r[1]) + "</td><td class='num'>" + esc(r[2]) + "</td><td>" + esc(r[3]) + "</td></tr>";
      });
      var body5 = "";
      [2236300, 2500000, 3000000, 4000000, 5000000, 6590000].forEach(function (p) {
        var a = insCalc(p, "2026", R.emp["2026"]);
        var c = insCalc(p, "2027", R.emp["2027"]);
        body5 += "<tr><td>" + esc(fmtW(p)) + "</td><td class='num'>" + esc(fmtW(a.total)) + "</td><td class='num'>" + esc(fmtW(c.total)) + "</td><td class='num'>" + esc(fmtWs(c.total - a.total)) + "</td></tr>";
      });
      out += '<div class="p-sheet">' + sheetHead(t("pr_chg")) +
        '<h2>' + esc(t("rate_title")) + '</h2><table class="p-table"><thead><tr><th>' + UI.rate_head.map(esc).join("</th><th>") + "</th></tr></thead><tbody>" + body4 + "</tbody></table>" +
        '<h2>' + esc(t("ins_title")) + '</h2><table class="p-table"><thead><tr><th>' + UI.ins_head.map(esc).join("</th><th>") + "</th></tr></thead><tbody>" + body5 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("ins_note")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var g = calcNet(state, "2027");
    var g26 = calcNetAt(g.annual, state.nMeal, +state.nFamily, +state.nChild, +state.nRatio, "current", "2026");
    var m = calcMin(state);
    var b = calcBoss(state);
    var summary = [
      ["SalaryCalcKR — Korea salary 2027"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_n_mode"), state.nMode === "annual" ? t("opt_n_annual") : t("opt_n_monthly")],
      [t("r_n_gross"), [g.gross, "n"]],
      [t("r_n_meal"), [g.meal, "n"]],
      [t("r_n_taxable"), [g.taxable, "n"]],
      [t("r_n_pension"), [g.pension, "n"]],
      [t("r_n_health"), [g.health, "n"]],
      [t("r_n_ltc"), [g.ltc, "n"]],
      [t("r_n_emp"), [g.emp, "n"]],
      [t("r_n_ins"), [g.ins, "n"]],
      [t("r_n_incometax"), [g.itax, "n"]],
      [t("r_n_local"), [g.ltax, "n"]],
      [t("r_n_net"), [g.net, "n"]],
      [t("r_n_netannual"), [g.net * 12, "n"]],
      [t("r_n_eff"), [Math.round(g.eff * 10000) / 100, "n"]],
      [t("r_c_net2026"), [g26.net, "n"]],
      [t("r_c_netdiff"), [g.net - g26.net, "n"]],
      [],
      [t("res_min_lbl"), [m.month, "n"]],
      [t("r_m_holiday_month"), [Math.round(m.holidayMonth), "n"]],
      [t("r_m_status"), m.meets ? t("st_m_ok") : t("st_m_below")],
      [],
      [t("res_boss_lbl"), [b.cost, "n"]],
      [t("r_b_ins"), [b.ins, "n"]],
      [t("r_b_sev"), [b.sev, "n"]],
      [t("r_b_total"), [b.total, "n"]],
      [t("r_b_rate"), [Math.round(b.rate * 10000) / 100, "n"]],
      [t("r_b_cost_annual"), [b.costAnnual, "n"]]
    ];
    var net = [
      ["SalaryCalcKR — " + t("pr_net")],
      [t("f_n_salary"), [state.nSalary, "n"]],
      [t("f_n_meal"), [state.nMeal, "n"]],
      [t("f_n_family"), state.nFamily],
      [t("f_n_child"), state.nChild],
      [t("f_n_ratio"), state.nRatio + "%"],
      [t("f_n_emp"), state.nEmp === "new" ? t("opt_n_emp_new") : t("opt_n_emp_cur")],
      [],
      [t("r_n_gross"), [g.gross, "n"]],
      [t("r_n_meal"), [g.meal, "n"]],
      [t("r_n_taxable"), [g.taxable, "n"]],
      [t("r_n_pensionbase"), [g.base, "n"]],
      [t("r_n_pension"), [g.pension, "n"]],
      [t("r_n_health"), [g.health, "n"]],
      [t("r_n_ltc"), [g.ltc, "n"]],
      [t("r_n_emp"), [g.emp, "n"]],
      [t("r_n_ins"), [g.ins, "n"]],
      [t("r_n_incometax"), [g.itax, "n"]],
      [t("r_n_local"), [g.ltax, "n"]],
      [t("r_n_net"), [g.net, "n"]],
      [t("r_n_netannual"), [g.net * 12, "n"]],
      [t("r_n_eff"), [Math.round(g.eff * 10000) / 100, "n"]]
    ];
    var minRows = [
      ["SalaryCalcKR — " + t("pr_min")],
      [t("f_m_hourly"), [state.mHourly, "n"]],
      [t("f_m_hours"), [state.mHours, "n"]],
      [t("f_m_pay"), [state.mPay, "n"]],
      [],
      [t("r_m_holiday_hours"), [m.holidayH, "n"]],
      [t("r_m_holiday_week"), [Math.round(m.holidayWeek), "n"]],
      [t("r_m_holiday_month"), [Math.round(m.holidayMonth), "n"]],
      [t("r_m_month_hours"), [m.monthHours, "n"]],
      [t("r_m_month"), [m.month, "n"]],
      [t("r_m_year"), [m.year, "n"]],
      [t("r_m_vs2027"), [m.vs2027, "n"]],
      [t("r_m_2026month"), [m.month2026, "n"]],
      [t("r_m_diffmonth"), [m.diffMonth, "n"]],
      [t("r_m_status"), m.meets ? t("st_m_ok") : t("st_m_below")],
      [t("r_m_gap"), [m.gap, "n"]],
      [],
      [t("hist_title")]
    ];
    R.minHistory.forEach(function (r) { minRows.push([r.year, r.hourly, r.monthly, r.pct + "%"]); });
    var bossRows = [
      ["SalaryCalcKR — " + t("pr_boss")],
      [t("f_b_salary"), [state.bSalary, "n"]],
      [t("f_b_meal"), [state.bMeal, "n"]],
      [t("f_b_size"), t("opt_b_" + state.bSize)],
      [t("f_b_ind"), b.ind.name + " (" + b.ind.rate + "%)"],
      [t("f_b_count"), [b.count, "n"]],
      [],
      [t("r_b_salary"), [b.salary, "n"]],
      [t("r_b_meal"), [b.meal, "n"]],
      [t("r_b_taxable"), [b.taxable, "n"]],
      [t("r_b_pension"), [b.pension, "n"]],
      [t("r_b_health"), [b.health, "n"]],
      [t("r_b_ltc"), [b.ltc, "n"]],
      [t("r_b_emp"), [b.emp, "n"]],
      [t("r_b_stab"), [b.stab, "n"]],
      [t("r_b_san"), [b.san, "n"]],
      [t("r_b_ins"), [b.ins, "n"]],
      [t("r_b_sev"), [b.sev, "n"]],
      [t("r_b_total"), [b.total, "n"]],
      [t("r_b_rate"), [Math.round(b.rate * 10000) / 100, "n"]],
      [t("r_b_cost"), [b.cost, "n"]],
      [t("r_b_cost_annual"), [b.costAnnual, "n"]],
      [t("r_b_cost_all"), [b.costAll, "n"]]
    ];
    var cmp = [["SalaryCalcKR — 2026 vs 2027"], t("tbl_head")];
    [30000000, 40000000, 50000000, 60000000, 70000000, 80000000, 100000000, 200000000].forEach(function (A) {
      var r27 = calcNetAt(A, 200000, 1, 0, 100, "current", "2027");
      var r26 = calcNetAt(A, 200000, 1, 0, 100, "current", "2026");
      cmp.push([A, r27.net, r26.net, r27.net - r26.net]);
    });
    cmp.push([]);
    cmp.push([t("ins_title")]);
    cmp.push(t("ins_head"));
    [2236300, 2500000, 3000000, 4000000, 5000000, 6590000].forEach(function (p) {
      var a = insCalc(p, "2026", R.emp["2026"]);
      var c = insCalc(p, "2027", R.emp["2027"]);
      cmp.push([p, a.total, c.total, c.total - a.total]);
    });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Net_Pay_2027", net) + sheet("Min_Wage", minRows) +
      sheet("Employer_Cost", bossRows) + sheet("Compare_2026_2027", cmp) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "SalaryCalcKR_" + LANG + ".xls";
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
    var g = calcNet(state, "2027");
    var g26 = calcNetAt(g.annual, state.nMeal, +state.nFamily, +state.nChild, +state.nRatio, "current", "2026");
    var b = calcBoss(state);
    var lines = [];
    lines.push("SalaryCalcKR — Korea salary 2027 (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("r_n_gross") + ": " + fmtW(g.gross) + " · " + t("r_n_meal") + ": " + fmtW(g.meal) + " · " + t("r_n_taxable") + ": " + fmtW(g.taxable));
    lines.push(t("r_n_ins") + ": " + fmtW(g.ins) + " (" + t("r_n_pension") + " " + fmtW(g.pension) + ", " + t("r_n_health") + " " + fmtW(g.health) + ", " + t("r_n_ltc") + " " + fmtW(g.ltc) + ", " + t("r_n_emp") + " " + fmtW(g.emp) + ")");
    lines.push(t("r_n_incometax") + ": " + fmtW(g.itax) + " · " + t("r_n_local") + ": " + fmtW(g.ltax));
    lines.push(t("r_n_net") + ": " + fmtW(g.net) + " · " + t("r_n_netannual") + ": " + fmtW(g.net * 12) + " (" + t("r_n_eff") + " " + pctFmt(g.eff, 2) + ")");
    lines.push("2026: " + t("r_c_net2026") + " " + fmtW(g26.net) + " → " + fmtWs(g.net - g26.net));
    lines.push(t("res_min_lbl") + ": " + fmtW(calcMin(state).month) + " · " + t("res_boss_lbl") + ": " + fmtW(b.cost) + " (" + pctFmt(b.rate, 2) + ")");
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
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var handler = function () {
        state[FIELDS[id]] = Math.max(0, parseNum(el.value));
        saveState(); renderAll();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[SELECTS[id]] = el.value; saveState(); renderAll(); });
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
      var g = calcNet(state, "2027");
      arr.unshift({
        name: name,
        meta: fmtW(g.net) + " · " + new Date().toLocaleDateString("en-GB"),
        state: snapshotState()
      });
      setScenarios(arr.slice(0, 40));
      $("#tpl-name").value = "";
      renderScenarios();
      toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  if (!loadState()) { saveState(); }
  bindEvents();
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
