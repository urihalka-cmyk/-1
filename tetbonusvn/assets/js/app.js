/* TetBonusVN — Vietnam Tet bonus 2027 & 13th month salary (PIT · insurance · HR allocation) */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.VC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.VC_CONFIG || {};
  var R = D.rates;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, x) { return String(t(key)).replace("{x}", x); }
  function tg(key, a, b) {
    var s = String(t(key));
    return s.replace("{x}", a === undefined ? "" : a).replace("{y}", b === undefined ? "" : b);
  }

  var SKEY = "tb_state_v1", PKEY = "tb_pro_key", TKEY = "tb_scenarios_v1", THKEY = "tb_theme";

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
  var activeTab = "bonus";
  var STATE_VER = 1;
  var EMP_FREE = 5, EMP_MAX = 10;

  /* ================= formatting ================= */
  function fmtV(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US") + " ₫";
    return (neg ? "− " : "") + s;
  }
  function fmtN(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }
  function pctFmt(n, d) { if (!isFinite(n)) return "—"; return (n * 100).toFixed(d === undefined ? 2 : d) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v || "").replace(/[^0-9.\-]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) { if (v === 0 || v === "0") return "0"; if (!v) return ""; return String(v); }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? (m[3] + "/" + m[2] + "/" + m[1]) : "—"; }

  /* ================= state ================= */
  var NUM_KEYS = ["sal", "months", "tetM", "extra", "inkind", "other", "deps", "med", "charity", "hBudget", "pTax", "pDays"];
  var STR_KEYS = ["presetId", "res", "payYear", "hMethod"];
  var BOOL_KEYS = [];
  var FIELDS = {
    "b-sal": "sal", "b-months": "months", "b-tetm": "tetM", "b-extra": "extra", "b-inkind": "inkind",
    "b-other": "other", "b-deps": "deps", "t-med": "med", "t-charity": "charity", "h-budget": "hBudget",
    "p-tax": "pTax", "p-days": "pDays"
  };
  for (var ei = 1; ei <= EMP_MAX; ei++) {
    NUM_KEYS.push("e" + ei + "Sal", "e" + ei + "Mon", "e" + ei + "Perf");
    FIELDS["e" + ei + "-sal"] = "e" + ei + "Sal";
    FIELDS["e" + ei + "-mon"] = "e" + ei + "Mon";
    FIELDS["e" + ei + "-perf"] = "e" + ei + "Perf";
  }
  var SELECTS = { "b-year": "payYear", "t-res": "res", "h-method": "hMethod" };
  var CHECKS = {};

  function freshState() {
    var d = D.defaults;
    var st = {};
    NUM_KEYS.forEach(function (k) { st[k] = +d[k] || 0; });
    STR_KEYS.forEach(function (k) { st[k] = d[k]; });
    BOOL_KEYS.forEach(function (k) { st[k] = !!d[k]; });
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
      BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS, BOOL_KEYS).forEach(function (k) { st[k] = state[k]; });
    return st;
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ================= core math ================= */
  function insBase(sal) { return Math.min(Math.max(0, sal), R.insCap); }
  function insEmp(sal) { return insBase(sal) * R.insEmployee; }

  function taxMonthly(T) {
    if (!(T > 0)) return 0;
    var br = R.brackets;
    for (var i = 0; i < br.length; i++) {
      var upper = br[i][0] * 1, rate = br[i][1], quick = br[i][2];
      if (!upper || T <= upper) return Math.max(0, T * rate - quick);
    }
    return 0;
  }
  function taxAnnual(A) {
    if (!(A > 0)) return 0;
    var br = R.brackets;
    for (var i = 0; i < br.length; i++) {
      var upper = br[i][0] * 12, rate = br[i][1], quick = br[i][2] * 12;
      if (!upper || A <= upper) return Math.max(0, A * rate - quick);
    }
    return 0;
  }

  function bonusOf(st) {
    var sal = Math.max(0, st.sal);
    var months = clamp(st.months, 0, 12);
    var m13 = sal * months / 12;
    var tet = sal * Math.max(0, st.tetM);
    var bonusTotal = m13 + tet + Math.max(0, st.extra) + Math.max(0, st.inkind);
    return { sal: sal, m13: m13, tet: tet, extra: Math.max(0, st.extra), inkind: Math.max(0, st.inkind), total: bonusTotal };
  }

  function calcBonus(st) {
    var b = bonusOf(st);
    var ins = insEmp(b.sal);
    var depDed = R.personal + R.dependent * Math.max(0, st.deps);
    var other = Math.max(0, st.other);
    var nonres = st.res === "nonres";
    var taxable, taxWith, taxNormal, income = b.sal + b.total + other;
    if (nonres) {
      taxable = null;
      taxWith = income * R.nonresRate;
      taxNormal = (b.sal + other) * R.nonresRate;
    } else {
      taxable = Math.max(0, income - ins - depDed);
      taxWith = taxMonthly(taxable);
      taxNormal = taxMonthly(Math.max(0, b.sal + other - ins - depDed));
    }
    var taxInc = Math.max(0, taxWith - taxNormal);
    var rate = b.total > 0 ? taxInc / b.total : 0;
    return {
      b: b, ins: ins, depDed: depDed, other: other, nonres: nonres, income: income,
      taxable: taxable, taxWith: taxWith, taxNormal: taxNormal, taxInc: taxInc, rate: rate,
      netBonus: b.total - taxInc, netMonth: b.sal + b.total - ins - taxWith,
    };
  }

  function calcTax(st) {
    var g = calcBonus(st);
    var annualInc = g.b.sal * 12 + g.b.total + g.other;
    var annualIns = g.ins * 12;
    var med = clamp(st.med, 0, R.medLimit);
    var charity = Math.max(0, st.charity);
    var annualDedFam = R.personal * 12 + R.dependent * 12 * Math.max(0, st.deps);
    var annualDed = annualDedFam + annualIns + med + charity;
    var annualTaxable = Math.max(0, annualInc - annualDed);
    var annualTax, withheld, diff;
    if (g.nonres) {
      annualTax = annualInc * R.nonresRate;
      withheld = annualTax;
      diff = 0;
    } else {
      annualTax = taxAnnual(annualTaxable);
      withheld = g.taxNormal * 11 + g.taxWith;
      diff = annualTax - withheld;
      if (Math.abs(diff) <= R.taxForgiven) diff = 0;
    }
    return {
      g: g, annualInc: annualInc, annualIns: annualIns, annualDedFam: annualDedFam, med: med,
      charity: charity, annualDed: annualDed, annualTaxable: annualTaxable, annualTax: annualTax,
      withheld: withheld, diff: diff,
    };
  }

  function ladderRow(monthly) {
    var st = { sal: monthly, deps: state.deps, res: state.res, other: 0 };
    var ins = insEmp(monthly), depDed = R.personal + R.dependent * Math.max(0, st.deps);
    var taxWith, taxNormal;
    if (state.res === "nonres") {
      taxWith = (monthly * 2) * R.nonresRate;
      taxNormal = monthly * R.nonresRate;
    } else {
      taxWith = taxMonthly(Math.max(0, monthly * 2 - ins - depDed));
      taxNormal = taxMonthly(Math.max(0, monthly - ins - depDed));
    }
    var inc = Math.max(0, taxWith - taxNormal);
    return { sal: monthly, bonus: monthly, inc: inc, rate: monthly > 0 ? inc / monthly : 0, net: monthly - inc };
  }

  function empData(st) {
    var rows = [];
    for (var i = 1; i <= EMP_MAX; i++) {
      var locked = i > EMP_FREE && !pro;
      var sal = Math.max(0, +st["e" + i + "Sal"] || 0);
      var mon = clamp(+st["e" + i + "Mon"] || 0, 0, 12);
      var perf = clamp(+st["e" + i + "Perf"] || 0, 0, 300);
      var m13 = sal * mon / 12;
      var w = 0;
      if (!locked && sal > 0) {
        if (st.hMethod === "salary") w = sal * perf / 100;
        else if (st.hMethod === "equal") w = perf / 100;
        else w = sal * (mon / 12) * perf / 100;
      }
      rows.push({ i: i, locked: locked, sal: sal, mon: mon, perf: perf, m13: m13, w: Math.max(0, w), alloc: 0 });
    }
    var totalW = rows.reduce(function (a, r) { return a + r.w; }, 0);
    var budget = Math.max(0, st.hBudget);
    rows.forEach(function (r) {
      if (r.w > 0 && totalW > 0) r.alloc = budget * r.w / totalW;
      r.total = r.m13 + r.alloc;
    });
    var active = rows.filter(function (r) { return !r.locked && r.sal > 0; });
    var sum13 = active.reduce(function (a, r) { return a + r.m13; }, 0);
    var sumBonus = active.reduce(function (a, r) { return a + r.alloc; }, 0);
    var sumTotal = sum13 + sumBonus;
    return {
      rows: rows, count: active.length, budget: budget, used: sumBonus, left: budget - sumBonus,
      sum13: sum13, sumBonus: sumBonus, total: sumTotal, avg: active.length ? sumTotal / active.length : 0,
    };
  }

  function calcPenalty(st) {
    var tax = Math.max(0, st.pTax), days = Math.max(0, Math.round(st.pDays));
    var late = tax * R.lateRate * days;
    return { tax: tax, days: days, late: late, total: tax + late };
  }

  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return null;
    return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - todayUTC()) / 86400000);
  }
  function dday(iso) {
    var d = daysTo(iso);
    if (d === null) return "";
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
    var p = null;
    D.presets.forEach(function (x) { if (x.id === id) p = x; });
    if (!p) return;
    if (!p.free && !pro) { openPro(); return; }
    Object.keys(p.set).forEach(function (k) { state[k] = p.set[k]; });
    state.presetId = id;
    saveState(); syncInputs(); renderAll();
  }

  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el && document.activeElement !== el) el.value = inFmt(state[FIELDS[id]]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[SELECTS[id]];
    });
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.checked = !!state[CHECKS[id]];
    });
    for (var i = EMP_FREE + 1; i <= EMP_MAX; i++) {
      ["sal", "mon", "perf"].forEach(function (f) {
        var el = document.getElementById("e" + i + "-" + f);
        if (el) el.disabled = !pro;
      });
    }
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-preset") === state.presetId);
    });
  }

  /* ================= render: tab ① bonus ================= */
  function renderBonus() {
    var g = calcBonus(state);
    var b = g.b;
    setTxt("res-bonus", fmtV(g.netBonus));
    setTxt("b-13", fmtV(b.m13));
    setTxt("b-tet", fmtV(b.tet));
    setTxt("b-extra-row", fmtV(b.extra));
    setTxt("b-inkind-row", fmtV(b.inkind));
    setTxt("b-total", fmtV(b.total));
    setTxt("b-ins", g.nonres ? "—" : "0 ₫");
    setTxt("b-taxbase", g.nonres ? t("opt_res_nonres") : fmtV(g.taxable));
    setTxt("b-taxmonth", fmtV(g.taxWith));
    setTxt("b-taxnormal", fmtV(g.taxNormal));
    setTxt("b-taxinc", fmtV(g.taxInc));
    setTxt("b-rate", b.total > 0 ? pctFmt(g.rate, 1) : "—");
    setTxt("b-netbonus", fmtV(g.netBonus));
    setTxt("b-netmonth", fmtV(g.netMonth));
    var adv = "";
    if (g.nonres) {
      adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_b_nonres")) + "</div>";
    } else {
      if (b.total > 0 && g.taxInc === 0) adv += '<p class="calc-note">' + esc(t("adv_b_zero")) + "</p>";
      if (b.sal > R.insCap) adv += '<p class="calc-note">' + esc(t("adv_b_cap")) + "</p>";
    }
    adv += '<p class="calc-note">' + esc(t("adv_b_ins")) + "</p>";
    adv += '<p class="calc-note">' + esc(state.payYear === "2026" ? t("adv_b_year2026") : t("adv_b_year2027")) + "</p>";
    var box = $("#bonus-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ② tax ================= */
  function renderTax() {
    var x = calcTax(state);
    var g = x.g;
    setTxt("res-tax", fmtV(g.taxWith));
    setTxt("t-income", fmtV(g.income));
    setTxt("t-ins", g.nonres ? "—" : fmtV(g.ins));
    setTxt("t-ded", g.nonres ? "—" : fmtV(g.depDed));
    setTxt("t-taxable", g.nonres ? "—" : fmtV(g.taxable));
    setTxt("t-tax", fmtV(g.taxWith));
    setTxt("t-taxnormal", fmtV(g.taxNormal));
    setTxt("t-taxbonus", fmtV(g.taxInc));
    setTxt("t-rate", g.b.total > 0 ? pctFmt(g.rate, 1) : "—");
    setTxt("t-annual-inc", fmtV(x.annualInc));
    setTxt("t-annual-ded", g.nonres ? "—" : fmtV(x.annualDed));
    setTxt("t-annual-taxable", g.nonres ? "—" : fmtV(x.annualTaxable));
    setTxt("t-annual-tax", fmtV(x.annualTax));
    setTxt("t-withheld", fmtV(x.withheld));
    setTxt("t-diff", g.nonres ? "—" : (Math.abs(x.diff) < 1 ? fmtV(0) : (x.diff < 0 ? "− " + fmtV(-x.diff) : fmtV(x.diff))));
    var adv = "";
    if (g.nonres) {
      adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_t_nonres")) + "</div>";
    } else {
      adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_t_res")) + "</div>";
      if (x.diff < -0.5) adv += '<p class="calc-note">' + esc(tg("adv_t_refund", fmtV(-x.diff))) + "</p>";
      else if (x.diff > 0.5) adv += '<p class="calc-note">' + esc(tg("adv_t_extra", fmtV(x.diff))) + "</p>";
      else adv += '<p class="calc-note">' + esc(t("adv_t_none")) + "</p>";
      if (x.med > 0 || x.charity > 0) adv += '<p class="calc-note">' + esc(t("adv_t_med")) + "</p>";
    }
    adv += '<p class="calc-note">' + esc(state.payYear === "2026" ? t("adv_t_year2026") : t("adv_t_year2027")) + "</p>";
    var box = $("#tax-advice");
    if (box) box.innerHTML = adv;

    var lb = $("#ladder-body");
    if (lb) {
      var h = "";
      D.ladder.forEach(function (monthly, i) {
        var r = ladderRow(monthly);
        var locked = i >= D.ladderFree && !pro;
        if (locked) {
          h += '<tr class="row-locked" data-lock="1" style="cursor:pointer;opacity:.55"><td>' + esc(fmtN(monthly)) + " ₫</td><td class='num'>🔒 Pro</td><td class='num'>🔒</td><td class='num'>🔒</td><td class='num'>🔒</td></tr>";
        } else {
          h += "<tr><td>" + esc(fmtN(monthly)) + " ₫</td><td class='num'>" + esc(fmtN(r.bonus)) + "</td><td class='num'>" + esc(fmtN(r.inc)) +
            "</td><td class='num'>" + esc(pctFmt(r.rate, 1)) + "</td><td class='num'>" + esc(fmtN(r.net)) + "</td></tr>";
        }
      });
      lb.innerHTML = h;
      $$("#ladder-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
    var lk = $("#tax-locked");
    if (lk) lk.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("ladder_locked")) + "</p>";
  }

  /* ================= render: tab ③ HR ================= */
  function renderHR() {
    var m = empData(state);
    m.rows.forEach(function (r) {
      var m13el = document.getElementById("e" + r.i + "-m13");
      var bEl = document.getElementById("e" + r.i + "-bonus");
      var tEl = document.getElementById("e" + r.i + "-total");
      var sEl = document.getElementById("e" + r.i + "-share");
      if (!m13el) return;
      if (r.locked) {
        m13el.textContent = "🔒"; bEl.textContent = "🔒"; tEl.textContent = "🔒"; sEl.textContent = "🔒";
        return;
      }
      if (r.sal <= 0) {
        m13el.textContent = "—"; bEl.textContent = "—"; tEl.textContent = "—"; sEl.textContent = "—";
        return;
      }
      m13el.textContent = fmtN(r.m13);
      bEl.textContent = fmtN(r.alloc);
      tEl.textContent = fmtN(r.total);
      sEl.textContent = m.sumBonus > 0 ? pctFmt(r.alloc / m.sumBonus, 1) : "—";
    });
    setTxt("hr-sum-13", fmtN(m.sum13));
    setTxt("hr-sum-bonus", fmtN(m.sumBonus));
    setTxt("hr-sum-total", fmtN(m.total));
    setTxt("hr-sum-share", "100%");
    setTxt("res-hr", fmtV(m.total));
    setTxt("h-r-budget", fmtV(m.budget));
    setTxt("h-r-used", fmtV(m.used));
    setTxt("h-r-left", fmtV(m.left));
    setTxt("h-r-count", String(m.count));
    setTxt("h-r-13", fmtV(m.sum13));
    setTxt("h-r-bonus", fmtV(m.sumBonus));
    setTxt("h-r-total", fmtV(m.total));
    setTxt("h-r-avg", m.count ? fmtV(m.avg) : "—");
    var note = $("#hr-locked-note");
    if (note) note.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("hr_locked")) + "</p>";
    $$("#hr-body tr.row-locked").forEach(function (tr) {
      if (tr._bound) return;
      tr._bound = true;
      tr.style.cursor = "pointer";
      tr.addEventListener("click", function (e) {
        if (!pro) { openPro(); }
      });
    });
  }

  /* ================= render: tab ④ schedule ================= */
  function renderSchedule() {
    var T2 = D.tet;
    setTxt("cd-d1", dmy(T2.notice) + " · " + dday(T2.notice));
    setTxt("cd-d2", dmy(T2.q4_2026) + " · " + dday(T2.q4_2026));
    setTxt("cd-d3", dmy(T2.start) + " · " + dday(T2.start));
    setTxt("cd-d4", dmy(T2.mung1) + " · " + dday(T2.mung1));
    setTxt("cd-d5", dmy(T2.qt_org) + " · " + dday(T2.qt_org));
    setTxt("cd-d6", dmy(T2.qt_ind) + " · " + dday(T2.qt_ind));
    var sb = $("#sched-body");
    if (sb) {
      var h = "";
      t("sched_rows").forEach(function (r) { h += "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; });
      sb.innerHTML = h;
    }
    var p = calcPenalty(state);
    setTxt("res-pen", fmtV(p.late));
    setTxt("p-tax-row", fmtV(p.tax));
    setTxt("p-late", fmtV(p.late));
    setTxt("p-total", fmtV(p.total));
    setTxt("pen-d30", fmtV(p.tax * R.lateRate * 30));
    setTxt("pen-d60", fmtV(p.tax * R.lateRate * 60));
    setTxt("pen-d90", fmtV(p.tax * R.lateRate * 90));
    var pa = $("#pen-advice");
    if (pa) pa.innerHTML = '<p class="calc-note">' + esc(tg("pen_adv", p.days, fmtV(p.late))) + "</p>";
  }

  function renderAll() {
    renderBonus();
    renderTax();
    renderHR();
    renderSchedule();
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
  function applyProState() { refreshProUI(); syncInputs(); renderPresets(); renderAll(); }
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
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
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
    return '<div class="p-head"><div><div class="p-brand">TetBonusVN</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcBonus(state), x = calcTax(state), m = empData(state), p = calcPenalty(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "bonus" || which === "all") {
      var b = g.b;
      var rows = [
        [t("f_b_sal"), fmtV(b.sal)], [t("f_b_months"), String(state.months)],
        [t("f_b_tetm"), String(state.tetM)], [t("f_b_extra"), fmtV(b.extra)],
        [t("f_b_inkind"), fmtV(b.inkind)], [t("f_b_other"), fmtV(g.other)],
        [t("f_b_deps"), String(state.deps)], [t("f_b_year"), state.payYear === "2026" ? t("opt_y2026") : t("opt_y2027")],
        [t("r_b_13"), fmtV(b.m13)], [t("r_b_tet"), fmtV(b.tet)], [t("r_b_extra"), fmtV(b.extra)],
        [t("r_b_inkind"), fmtV(b.inkind)], [t("r_b_total"), fmtV(b.total)], [t("r_b_ins"), g.nonres ? "—" : "0 ₫"],
        [t("r_b_taxbase"), g.nonres ? "—" : fmtV(g.taxable)], [t("r_b_taxmonth"), fmtV(g.taxWith)],
        [t("r_b_taxnormal"), fmtV(g.taxNormal)], [t("r_b_taxinc"), fmtV(g.taxInc)],
        [t("r_b_rate"), b.total > 0 ? pctFmt(g.rate, 1) : "—"], [t("r_b_netbonus"), fmtV(g.netBonus)],
        [t("r_b_netmonth"), fmtV(g.netMonth)]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(r[0], r[1], i === 4 || i === 12 || i === 17 || i === 19); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_bonus")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_bonus_lbl")) + "</span><b>" + esc(fmtV(g.netBonus)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_b_total")) + "</span><b>" + esc(fmtV(b.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_b_taxinc")) + "</span><b>" + esc(fmtV(g.taxInc)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "tax" || which === "all") {
      var rows2 = [
        [t("f_t_res"), g.nonres ? t("opt_res_nonres") : t("opt_res_res")],
        [t("r_t_income"), fmtV(g.income)], [t("r_t_ins"), g.nonres ? "—" : fmtV(g.ins)],
        [t("r_t_ded"), g.nonres ? "—" : fmtV(g.depDed)], [t("r_t_taxable"), g.nonres ? "—" : fmtV(g.taxable)],
        [t("r_t_tax"), fmtV(g.taxWith)], [t("r_t_taxnormal"), fmtV(g.taxNormal)],
        [t("r_t_taxbonus"), fmtV(g.taxInc)], [t("r_t_rate"), g.b.total > 0 ? pctFmt(g.rate, 1) : "—"],
        [t("r_t_annual_inc"), fmtV(x.annualInc)], [t("r_t_annual_ded"), g.nonres ? "—" : fmtV(x.annualDed)],
        [t("r_t_annual_taxable"), g.nonres ? "—" : fmtV(x.annualTaxable)], [t("r_t_annual_tax"), fmtV(x.annualTax)],
        [t("r_t_withheld"), fmtV(x.withheld)],
        [t("r_t_diff"), g.nonres ? "—" : (Math.abs(x.diff) < 1 ? fmtV(0) : (x.diff < 0 ? "− " + fmtV(-x.diff) : fmtV(x.diff)))]
      ];
      var body2 = "";
      rows2.forEach(function (r, i) { body2 += pRow(r[0], r[1], i === 4 || i === 7 || i === 12 || i === 14); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_tax")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_tax_lbl")) + "</span><b>" + esc(fmtV(g.taxWith)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_taxbonus")) + "</span><b>" + esc(fmtV(g.taxInc)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_diff")) + "</span><b>" + esc(g.nonres ? "—" : (x.diff < 0 ? "− " + fmtV(-x.diff) : fmtV(x.diff))) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("adv_t_res")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "hr" || which === "all") {
      var r3 = "";
      m.rows.forEach(function (r) {
        if (r.locked || r.sal <= 0) return;
        r3 += "<tr><td>" + r.i + "</td><td class='num'>" + esc(fmtN(r.sal)) + "</td><td class='num'>" + esc(String(r.mon)) +
          "</td><td class='num'>" + esc(String(r.perf)) + "%</td><td class='num'>" + esc(fmtN(r.m13)) + "</td><td class='num'>" +
          esc(fmtN(r.alloc)) + "</td><td class='num'>" + esc(fmtN(r.total)) + "</td><td class='num'>" +
          esc(m.sumBonus > 0 ? pctFmt(r.alloc / m.sumBonus, 1) : "—") + "</td></tr>";
      });
      out += '<div class="p-sheet">' + sheetHead(t("pr_hr")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_hr_lbl")) + "</span><b>" + esc(fmtV(m.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_h_budget")) + "</span><b>" + esc(fmtV(m.budget)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_h_count")) + "</span><b>" + esc(String(m.count)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>#</th><th>' + esc(t("hr_table_head")[1]) + "</th><th>" + esc(t("hr_table_head")[2]) + "</th><th>" + esc(t("hr_table_head")[3]) +
        "</th><th>" + esc(t("hr_table_head")[4]) + "</th><th>" + esc(t("hr_table_head")[5]) + "</th><th>" + esc(t("hr_table_head")[6]) + "</th><th>" + esc(t("hr_table_head")[7]) + "</th></tr></thead><tbody>" + r3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("adv_h_note")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sch" || which === "all") {
      var T2 = D.tet;
      var rows4 = [
        [t("cd_d1"), dday(T2.notice)], [t("cd_d2"), dday(T2.q4_2026)], [t("cd_d3"), dday(T2.start)],
        [t("cd_d4"), dday(T2.mung1)], [t("cd_d5"), dday(T2.qt_org)], [t("cd_d6"), dday(T2.qt_ind)],
        [t("r_p_tax"), fmtV(p.tax)], [t("r_p_late"), fmtV(p.late)], [t("r_p_total"), fmtV(p.total)]
      ];
      var body4 = "";
      rows4.forEach(function (r, i) { body4 += pRow(r[0], r[1], i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sch")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_pen_lbl")) + "</span><b>" + esc(fmtV(p.late)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("cd_d4")) + "</span><b>" + esc(dday(T2.mung1)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body4 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("pen_sub")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var g = calcBonus(state), x = calcTax(state), m = empData(state), p = calcPenalty(state);
    var b = g.b;
    var summary = [
      ["TetBonusVN — Vietnam Tet bonus 2027 & 13th month salary"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_b_sal"), [b.sal, "n"]],
      [t("f_b_months"), [state.months, "n"]],
      [t("f_b_tetm"), [state.tetM, "n"]],
      [t("f_b_extra"), [b.extra, "n"]],
      [t("f_b_inkind"), [b.inkind, "n"]],
      [t("f_b_other"), [g.other, "n"]],
      [t("f_b_deps"), [state.deps, "n"]],
      [t("f_b_year"), state.payYear === "2026" ? "Dec 2026 / tax year 2026" : "Jan-Feb 2027 / tax year 2027"],
      [t("r_b_13"), [Math.round(b.m13), "n"]],
      [t("r_b_tet"), [Math.round(b.tet), "n"]],
      [t("r_b_total"), [Math.round(b.total), "n"]],
      [t("r_b_ins"), 0],
      [t("r_b_taxbase"), [Math.round(g.taxable || 0), "n"]],
      [t("r_b_taxmonth"), [Math.round(g.taxWith), "n"]],
      [t("r_b_taxnormal"), [Math.round(g.taxNormal), "n"]],
      [t("r_b_taxinc"), [Math.round(g.taxInc), "n"]],
      [t("r_b_rate"), [Math.round(g.rate * 10000) / 100, "n"]],
      [t("r_b_netbonus"), [Math.round(g.netBonus), "n"]],
      [t("r_b_netmonth"), [Math.round(g.netMonth), "n"]],
      [t("r_t_annual_tax"), [Math.round(x.annualTax), "n"]],
      [t("r_t_withheld"), [Math.round(x.withheld), "n"]],
      [t("r_t_diff"), [Math.round(x.diff), "n"]],
      [t("res_hr_lbl"), [Math.round(m.total), "n"]],
      [t("res_pen_lbl"), [Math.round(p.late), "n"]]
    ];
    var bonusRows = [
      ["TetBonusVN — " + t("pr_bonus")],
      [t("f_b_sal"), [b.sal, "n"]], [t("f_b_months"), [state.months, "n"]], [t("f_b_tetm"), [state.tetM, "n"]],
      [t("f_b_extra"), [b.extra, "n"]], [t("f_b_inkind"), [b.inkind, "n"]], [t("f_b_other"), [g.other, "n"]],
      [t("r_b_13"), [Math.round(b.m13), "n"]], [t("r_b_tet"), [Math.round(b.tet), "n"]],
      [t("r_b_total"), [Math.round(b.total), "n"]], [t("r_b_ins"), 0],
      [t("r_b_taxbase"), [Math.round(g.taxable || 0), "n"]], [t("r_b_taxmonth"), [Math.round(g.taxWith), "n"]],
      [t("r_b_taxnormal"), [Math.round(g.taxNormal), "n"]], [t("r_b_taxinc"), [Math.round(g.taxInc), "n"]],
      [t("r_b_rate"), [Math.round(g.rate * 10000) / 100, "n"]], [t("r_b_netbonus"), [Math.round(g.netBonus), "n"]],
      [t("r_b_netmonth"), [Math.round(g.netMonth), "n"]]
    ];
    var taxRows = [
      ["TetBonusVN — " + t("pr_tax")],
      [t("f_t_res"), g.nonres ? "non-resident" : "resident"],
      [t("r_t_income"), [Math.round(g.income), "n"]], [t("r_t_ins"), [Math.round(g.ins), "n"]],
      [t("r_t_ded"), [Math.round(g.depDed), "n"]], [t("r_t_taxable"), [Math.round(g.taxable || 0), "n"]],
      [t("r_t_tax"), [Math.round(g.taxWith), "n"]], [t("r_t_taxnormal"), [Math.round(g.taxNormal), "n"]],
      [t("r_t_taxbonus"), [Math.round(g.taxInc), "n"]], [t("r_t_rate"), [Math.round(g.rate * 10000) / 100, "n"]],
      [t("f_t_med"), [x.med, "n"]], [t("f_t_charity"), [x.charity, "n"]],
      [t("r_t_annual_inc"), [Math.round(x.annualInc), "n"]], [t("r_t_annual_ded"), [Math.round(x.annualDed), "n"]],
      [t("r_t_annual_taxable"), [Math.round(x.annualTaxable), "n"]], [t("r_t_annual_tax"), [Math.round(x.annualTax), "n"]],
      [t("r_t_withheld"), [Math.round(x.withheld), "n"]], [t("r_t_diff"), [Math.round(x.diff), "n"]],
      [],
      [t("ladder_head")[0], t("ladder_head")[1], t("ladder_head")[2], t("ladder_head")[3], t("ladder_head")[4]]
    ];
    D.ladder.forEach(function (monthly) {
      var r = ladderRow(monthly);
      taxRows.push([monthly, r.bonus, Math.round(r.inc), Math.round(r.rate * 10000) / 100, Math.round(r.net)]);
    });
    var hrRows = [
      ["TetBonusVN — " + t("pr_hr")],
      [t("f_h_budget"), [m.budget, "n"]], [t("f_h_method"), state.hMethod],
      t("hr_table_head")
    ];
    m.rows.forEach(function (r) {
      if (r.locked || r.sal <= 0) return;
      hrRows.push([r.i, r.sal, r.mon, r.perf, Math.round(r.m13), Math.round(r.alloc), Math.round(r.total), m.sumBonus > 0 ? Math.round(r.alloc / m.sumBonus * 1000) / 10 : 0]);
    });
    hrRows.push([t("hr_total"), "", "", "", Math.round(m.sum13), Math.round(m.sumBonus), Math.round(m.total), 100]);
    var schRows = [
      ["TetBonusVN — " + t("pr_sch")],
      [t("cd_d1"), D.tet.notice, dday(D.tet.notice)],
      [t("cd_d2"), D.tet.q4_2026, dday(D.tet.q4_2026)],
      [t("cd_d3"), D.tet.start, dday(D.tet.start)],
      [t("cd_d4"), D.tet.mung1, dday(D.tet.mung1)],
      [t("cd_d5"), D.tet.qt_org, dday(D.tet.qt_org)],
      [t("cd_d6"), D.tet.qt_ind, dday(D.tet.qt_ind)],
      [t("f_p_tax"), [state.pTax, "n"]], [t("f_p_days"), [state.pDays, "n"]],
      [t("r_p_late"), [Math.round(p.late), "n"]], [t("r_p_total"), [Math.round(p.total), "n"]],
      [],
      [t("sched_head")[0], t("sched_head")[1]]
    ];
    t("sched_rows").forEach(function (r) { schRows.push(r); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Bonus_Calc", bonusRows) + sheet("PIT_Bonus", taxRows) +
      sheet("HR_Allocation", hrRows) + sheet("Schedule_2027", schRows) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "TetBonusVN_" + LANG + ".xls";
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
    var g = calcBonus(state), b = g.b;
    var lines = [];
    lines.push("TetBonusVN — Tet bonus " + state.payYear + " (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("f_b_sal") + ": " + fmtV(b.sal) + " · " + t("f_b_months") + ": " + state.months + " · " + t("f_b_tetm") + ": " + state.tetM);
    lines.push(t("r_b_13") + ": " + fmtV(b.m13));
    lines.push(t("r_b_tet") + ": " + fmtV(b.tet));
    lines.push(t("r_b_total") + ": " + fmtV(b.total));
    lines.push(t("r_b_taxinc") + ": " + fmtV(g.taxInc) + " (" + pctFmt(g.rate, 1) + ")");
    lines.push(t("r_b_netbonus") + ": " + fmtV(g.netBonus));
    lines.push(t("r_b_netmonth") + ": " + fmtV(g.netMonth));
    lines.push(t("cd_d4") + ": " + D.tet.mung1 + " (" + dday(D.tet.mung1) + ")");
    return lines.join("\n");
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var key = FIELDS[id];
      var handler = function () {
        var v = parseNum(el.value);
        if (id === "b-months") v = clamp(Math.round(v), 0, 12);
        else if (id === "b-deps") v = clamp(Math.round(v), 0, 10);
        else if (id === "b-tetm") v = clamp(v, 0, 24);
        else if (id === "t-med") v = clamp(v, 0, R.medLimit);
        else if (id === "p-days") v = Math.max(0, Math.round(v));
        else if (/^e\d+-(mon)$/.test(id)) v = clamp(Math.round(v), 0, 12);
        else if (/^e\d+-(perf)$/.test(id)) v = clamp(v, 0, 300);
        else if (/^e\d+-(sal)$/.test(id)) v = Math.max(0, v);
        state[key] = v;
        saveState(); renderAll();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", function () { handler(); el.value = inFmt(state[key]); });
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[SELECTS[id]] = el.value; saveState(); renderAll(); });
    });
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[CHECKS[id]] = !!el.checked; saveState(); renderAll(); });
    });
    $$(".out-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeTab = btn.getAttribute("data-tab");
        $$(".out-tab").forEach(function (b) { b.classList.toggle("active", b === btn); b.setAttribute("aria-selected", b === btn ? "true" : "false"); });
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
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
      var m = $("#tpl-modal"); if (!m) return;
      m.hidden = false; renderScenarios();
      var n = $("#tpl-name"); if (n) { n.value = ""; n.focus(); }
    });
    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#tpl-modal"); if (m) { m.hidden = false; renderScenarios(); } });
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
      var g = calcBonus(state);
      var arr = getScenarios();
      arr.unshift({ name: name, meta: fmtV(g.netBonus) + " · " + fmtN(g.b.total) + " ₫", state: snapshotState(), at: Date.now() });
      setScenarios(arr.slice(0, 40));
      renderScenarios(); toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  function boot() {
    try { pro = !!localStorage.getItem(PKEY); } catch (e) { pro = false; }
    loadState();
    renderPresets();
    renderScenarios();
    syncInputs();
    renderAll();
    refreshProUI();
    bindEvents();
  }
  boot();
})();
