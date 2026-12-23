/* SeveranceCalc — Korea severance, retirement income tax, job-seeker benefit & 2027 minimum wage */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.SRC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.SRC_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, vars) {
    var s = t(key);
    for (var k in vars) { s = s.split("{" + k + "}").join(vars[k]); }
    return s;
  }

  var SKEY = "src_state_v1", PKEY = "src_pro_key", TKEY = "src_scenarios_v1", THKEY = "src_theme";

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
  var activeTab = "sev";

  /* ================= formatting helpers ================= */
  function loc() { return LANG === "ko" ? "ko-KR" : (LANG === "vi" ? "vi-VN" : "en-US"); }
  function fmtW(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = Math.abs(v).toLocaleString("en-US");
    if (v < 0) s = "-" + s;
    return LANG === "ko" ? s + "원" : "₩" + s;
  }
  function numFmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }
  function decFmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var s = n.toFixed(d === undefined ? 2 : d);
    if (LANG === "vi") s = s.replace(".", ",");
    return s;
  }
  function pct(r, d) {
    if (r === null || r === undefined || !isFinite(r)) return "—";
    var v = (r * 100).toFixed(d === undefined ? 2 : d);
    v = v.replace(/\.?0+$/, "");
    if (LANG === "vi") v = v.replace(".", ",");
    return v + "%";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, "");
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) {
    if (v === 0 || v === "0") return "0";
    if (!v) return "";
    return String(v).replace(/,/g, "");
  }
  function round2(x) { return Math.round(x * 100) / 100; }

  /* ================= date helpers (UTC) ================= */
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return isFinite(d) ? d : null;
  }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }
  function addMonthsUTC(ms, m) {
    var d = new Date(ms);
    var y = d.getUTCFullYear(), mo = d.getUTCMonth() - m, day = d.getUTCDate();
    y += Math.floor(mo / 12); mo = ((mo % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return Date.UTC(y, mo, Math.min(day, last));
  }
  function isoAddDays(s, n) {
    var ms = parseDate(s); if (ms === null) return s;
    var d = new Date(ms + n * 86400000);
    return d.toISOString().slice(0, 10);
  }

  /* ================= data lookups ================= */
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return null;
  }

  /* ================= state ================= */
  var NUM_KEYS = ["salary", "bonus", "annual", "week", "amount", "years", "hours", "age", "insured", "myWage", "myWeek"];
  var DATE_KEYS = ["hire", "leave", "udate"];
  var BOOL_KEYS = ["xlink", "disabled", "capamend"];
  var FIELDS = {
    "f-salary": "salary", "f-bonus": "bonus", "f-annual": "annual", "f-week": "week",
    "x-amount": "amount", "x-years": "years",
    "u-hours": "hours", "u-age": "age", "u-insured": "insured",
    "w-wage": "myWage", "w-week": "myWeek"
  };
  var DATEFIELDS = { "f-hire": "hire", "f-leave": "leave", "u-date": "udate" };
  var CHECKFIELDS = { "x-link": "xlink", "u-disabled": "disabled", "u-capamend": "capamend" };

  function freshState(presetId) {
    var p = presetById(presetId || D.presets[0].id) || D.presets[0];
    var st = { presetId: p.id };
    st.hire = p.hire; st.leave = p.leave; st.udate = p.leave;
    st.salary = +p.salary || 0; st.bonus = +p.bonus || 0; st.annual = +p.annual || 0; st.week = +p.week || 40;
    st.amount = 0; st.years = 0;
    st.xlink = true; st.disabled = false; st.capamend = false;
    st.hours = D.defaults.hours; st.age = D.defaults.age; st.insured = D.defaults.insuredYears;
    st.myWage = D.defaults.myWage; st.myWeek = D.defaults.myWeek;
    return st;
  }

  var state = freshState();

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.hire || !s.leave) return false;
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
      DATE_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
      BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
      state.presetId = s.presetId || state.presetId;
      return true;
    } catch (e) { return false; }
  }
  function saveState() {
    try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {}
  }

  function applyPreset(id) {
    var p = presetById(id);
    if (!p) return;
    if (!p.free && !pro) { openPro(); return; }
    state.hire = p.hire; state.leave = p.leave; state.udate = p.leave;
    state.salary = +p.salary || 0; state.bonus = +p.bonus || 0; state.annual = +p.annual || 0; state.week = +p.week || 40;
    state.presetId = p.id;
    saveState();
    syncInputs();
    renderAll();
  }

  /* ================= core math ================= */
  function svcDeduction(y) {
    var d = D.serviceDed;
    if (y <= d[0].to) return d[0].per * y;
    if (y <= d[1].to) return d[1].base + d[1].per * (y - d[0].to);
    if (y <= d[2].to) return d[2].base + d[2].per * (y - d[1].to);
    return d[3].base + d[3].per * (y - d[2].to);
  }
  function convDeduction(conv) {
    var d = D.convDed;
    var prev = [0, d[0].limit, d[1].limit, d[2].limit, d[3].limit];
    for (var i = 0; i < d.length; i++) {
      if (d[i].limit === 0 || conv <= d[i].limit) {
        var v = d[i].base + d[i].rate * (conv - prev[i]);
        return Math.max(0, Math.min(conv, v));
      }
    }
    return 0;
  }
  function bracketFor(base) {
    var bs = D.taxBrackets;
    for (var i = 0; i < bs.length; i++) {
      if (bs[i].limit === 0 || base <= bs[i].limit) return bs[i];
    }
    return bs[bs.length - 1];
  }

  function calcSev(st) {
    var h = parseDate(st.hire), l = parseDate(st.leave);
    var out = { valid: false, days: 0, years: 0, mdays: 0, A: 0, B: 0, C: 0, tot: 0, avg: 0, sev: 0, eligible: false, reason: "", taxYears: 1, perDay: 0, start: "" };
    if (h === null || l === null || l <= h) return out;
    out.valid = true;
    out.days = daysBetween(h, l);
    out.years = out.days / 365;
    var start = addMonthsUTC(l, 3);
    out.start = new Date(start).toISOString().slice(0, 10);
    out.mdays = daysBetween(start, l);
    out.A = (+st.salary || 0) * 3;
    out.B = (+st.bonus || 0) * 3 / 12;
    out.C = (+st.annual || 0) * 3 / 12;
    out.tot = out.A + out.B + out.C;
    out.avg = out.mdays > 0 ? round2(out.tot / out.mdays) : 0;
    out.taxYears = Math.max(1, Math.ceil(out.days / 365));
    if (out.days < 365) { out.reason = "short"; out.eligible = false; }
    else if ((+st.week || 0) < 15) { out.reason = "week15"; out.eligible = false; }
    else { out.eligible = true; out.reason = ""; }
    out.sev = out.eligible ? Math.floor(out.avg * 30 * out.days / 365) : 0;
    out.perDay = out.eligible ? out.avg * 30 / 365 : 0;
    return out;
  }

  function calcTax(amount, years) {
    var out = { amount: amount, years: years, svcDed: 0, conv: 0, convDed: 0, base: 0, rate: 0, ded: 0, calc: 0, out: 0, local: 0, total: 0, net: amount, eff: 0, outW: 0, localW: 0, totalW: 0 };
    if (!(amount > 0) || !(years > 0)) { out.net = amount; return out; }
    out.svcDed = svcDeduction(years);
    var afterSvc = Math.max(0, amount - out.svcDed);
    out.conv = afterSvc / years * 12;
    out.convDed = convDeduction(out.conv);
    out.base = Math.max(0, out.conv - out.convDed);
    var b = bracketFor(out.base);
    out.rate = b.rate; out.ded = b.ded;
    out.calc = out.base > 0 ? Math.max(0, out.base * b.rate - b.ded) : 0;
    out.out = out.calc / 12 * years;
    out.local = out.out * 0.1;
    out.outW = Math.floor(out.out);
    out.localW = Math.floor(out.local);
    out.totalW = out.outW + out.localW;
    out.total = out.out + out.local;
    out.net = amount - out.totalW;
    out.eff = amount > 0 ? out.total / amount : 0;
    return out;
  }

  function unempRules(year, capamend) {
    var r = D.unemp[year] || D.unemp["2026"];
    return r;
  }
  function daysFor(insuredYears, age, disabled) {
    var dt = D.daysTable;
    var arr = (age >= 50 || disabled) ? dt.over50 : dt.under50;
    var i = 0;
    if (insuredYears >= 10) i = 4;
    else if (insuredYears >= 5) i = 3;
    else if (insuredYears >= 3) i = 2;
    else if (insuredYears >= 1) i = 1;
    return arr[i];
  }
  function dailyBenefit(year, avg, hours, capamend) {
    var r = D.unemp[year] || D.unemp["2026"];
    var h = Math.min(12, Math.max(1, hours || 8));
    var floor = r.floor8 * h / 8;
    var capBase = (year === "2027" && capamend) ? r.cap8Amend : r.cap8;
    var cap = capBase * h / 8;
    var p60 = avg * 0.6;
    var daily = Math.max(floor, Math.min(p60, cap));
    return { year: year, minWage: r.minWage, h: h, floor: floor, cap: cap, capBase: capBase, p60: p60, daily: daily };
  }
  function calcUnemp(st) {
    var sev = calcSev(st);
    var ms = parseDate(st.udate) || parseDate(st.leave);
    var year = "2026";
    if (ms !== null) { var y = new Date(ms).getUTCFullYear(); if (y >= 2027) year = "2027"; }
    var hours = Math.min(12, Math.max(1, +st.hours || 8));
    var age = +st.age || 0;
    var insured = +st.insured || 0;
    var base = sev.valid ? sev.avg : 0;
    var db = dailyBenefit(year, base, hours, !!st.capamend);
    var days = daysFor(insured, age, !!st.disabled);
    return {
      year: year, ms: ms, hours: hours, age: age, insured: insured, disabled: !!st.disabled, capamend: !!st.capamend,
      base: base, minWage: db.minWage, floor: db.floor, cap: db.cap, capBase: db.capBase, p60: db.p60, daily: db.daily,
      days: days, total: db.daily * days, month: db.daily * 30, eligibleBase: base > 0
    };
  }

  function monthlyHoursFor(week) {
    var w = Math.min(40, Math.max(0, week || 0));
    if (w >= 40) return 209;
    var juwi = w >= 15 ? w / 5 : 0;
    return Math.round((w + juwi) * 4.345238 * 100) / 100;
  }
  function calcMW(st) {
    var wage = +st.myWage || 0;
    var week = Math.min(40, Math.max(0, +st.myWeek || 0));
    var mh = monthlyHoursFor(week);
    var hourly = mh > 0 ? wage / mh : 0;
    var minHourly = 10700;
    var minMonthly = minHourly * mh;
    var gap = Math.max(0, minMonthly - wage);
    var holiday = (week >= 15 ? (week / 40) * 8 * hourly * 4.345238 : 0);
    return {
      wage: wage, week: week, mh: mh, hourly: hourly, minHourly: minHourly, minMonthly: minMonthly, gap: gap,
      ok: hourly >= minHourly - 0.5, annual: wage * 12, daily: hourly * 8, holiday: holiday,
      riseHour: 380, riseMonth: 380 * mh
    };
  }

  function linkedAmount(st) {
    if (st.xlink) { var s = calcSev(st); return { amount: s.sev, years: s.taxYears }; }
    return { amount: +st.amount || 0, years: Math.max(1, +st.years || 1) };
  }

  /* ================= sync / selects ================= */
  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (id === "x-amount" || id === "x-years") {
        var la = linkedAmount(state);
        el.value = inFmt(id === "x-amount" ? la.amount : la.years);
        el.readOnly = !!state.xlink;
        el.style.opacity = state.xlink ? "0.75" : "1";
        return;
      }
      if (document.activeElement === el) return;
      el.value = inFmt(state[FIELDS[id]]);
    });
    Object.keys(DATEFIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[DATEFIELDS[id]] || "";
    });
    Object.keys(CHECKFIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.checked = !!state[CHECKFIELDS[id]];
    });
  }

  function renderPresets() {
    var grid = $("#preset-grid");
    if (!grid) return;
    var html = "";
    D.presets.forEach(function (p) {
      var locked = !p.free && !pro;
      html += '<button type="button" class="preset-chip' + (p.id === state.presetId ? " active" : "") + '" data-preset="' + esc(p.id) + '">' +
        '<span class="pc-name">' + esc(p.emoji) + " " + esc(p.name) + "</span>" +
        '<span class="pc-meta">' + esc(p.hire) + " → " + esc(p.leave) + (locked ? ' · <b class="pill pill-pro">★ Pro</b>' : "") + "</span></button>";
    });
    grid.innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { applyPreset(btn.getAttribute("data-preset")); });
    });
  }

  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /* ================= renders ================= */
  function renderSev() {
    var s = calcSev(state);
    var el = $("#res-sev");
    el.textContent = s.eligible ? fmtW(s.sev) : fmtW(0);
    el.className = "res-big " + (s.eligible ? "pos" : "neg");
    setTxt("res-sev-lbl", t("res_sev_lbl"));
    setTxt("t-days", s.valid ? numFmt(s.days) + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")) : "—");
    setTxt("t-years", s.valid ? decFmt(s.years, 2) + (LANG === "ko" ? "년" : (LANG === "vi" ? " năm" : " yrs")) : "—");
    setTxt("t-mdays", s.valid ? numFmt(s.mdays) + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")) : "—");
    setTxt("t-wage3", s.valid ? fmtW(s.A) : "—");
    setTxt("t-bonus-add", s.valid ? "+ " + fmtW(s.B) : "—");
    setTxt("t-annual-add", s.valid ? "+ " + fmtW(s.C) : "—");
    setTxt("t-total3", s.valid ? fmtW(s.tot) : "—");
    setTxt("t-avg", s.valid ? (LANG === "ko" ? s.avg.toLocaleString("en-US", { maximumFractionDigits: 2 }) + "원" : "₩" + s.avg.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })) : "—");
    setTxt("t-sev", s.valid ? fmtW(s.sev) : "—");
    var tax = calcTax(s.sev, s.taxYears);
    setTxt("t-tax-est", s.sev > 0 ? "− " + fmtW(tax.totalW) : "—");
    setTxt("t-net", s.sev > 0 ? fmtW(s.sev - tax.totalW) : "—");
    setTxt("t-perday", s.eligible ? "+ " + fmtW(Math.floor(s.perDay)) : "—");

    var a = $("#res-sev-advice"), cls = "good", msg = "";
    if (!s.valid) { msg = ""; }
    else if (s.reason === "short") { msg = t("adv_no_sev"); cls = "warn-callout"; }
    else if (s.reason === "week15") { msg = t("adv_week15"); cls = "warn-callout"; }
    else { msg = t("adv_sev_ok"); }
    a.innerHTML = msg ? '<div class="callout ' + cls + '">' + esc(msg) + "</div>" : "";
  }

  function renderTaxBracketTable() {
    var el = $("#x-rate-table");
    if (!el) return;
    var rows = "";
    D.taxBrackets.forEach(function (b) {
      var lim = b.limit === 0 ? (LANG === "ko" ? "10억원 초과" : (LANG === "vi" ? "Trên 1 tỷ ₩" : "Over ₩1B")) : (LANG === "ko" ? numFmt(b.limit) + "원 이하" : "≤ ₩" + numFmt(b.limit));
      rows += "<tr><td>" + esc(lim) + '</td><td class="num">' + Math.round(b.rate * 100) + '%</td><td class="num">' + numFmt(b.ded) + "</td></tr>";
    });
    el.innerHTML = '<h4 class="mini-h">' + esc(LANG === "ko" ? "기본세율 (2026·2027 귀속)" : (LANG === "vi" ? "Thuế suất cơ bản (2026·2027)" : "Basic rate table (2026 · 2027)")) + "</h4>" +
      '<div class="breakdown-wrap"><table class="breakdown guide-table"><thead><tr><th>' + esc(LANG === "ko" ? "과세표준" : (LANG === "vi" ? "Thu nhập tính thuế" : "Tax base")) +
      '</th><th style="text-align:right">' + esc(LANG === "ko" ? "세율" : (LANG === "vi" ? "Thuế suất" : "Rate")) +
      '</th><th style="text-align:right">' + esc(LANG === "ko" ? "누진공제" : (LANG === "vi" ? "Khấu trừ" : "Deduction")) + "</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
  }

  function renderTax() {
    var la = linkedAmount(state);
    var x = calcTax(la.amount, la.years);
    setTxt("res-tax", fmtW(x.totalW));
    setTxt("t-amount", fmtW(x.amount));
    setTxt("t-svc-ded", "− " + fmtW(x.svcDed));
    setTxt("t-conv", fmtW(x.conv));
    setTxt("t-conv-ded", "− " + fmtW(x.convDed));
    setTxt("t-base", fmtW(x.base));
    setTxt("t-rate", x.base > 0 ? Math.round(x.rate * 100) + "% (" + decFmt(x.years, 0) + (LANG === "ko" ? "년" : (LANG === "vi" ? " năm" : " yrs")) + ")" : "—");
    setTxt("t-calc", fmtW(x.calc));
    setTxt("t-out", fmtW(x.outW));
    setTxt("t-local", fmtW(x.localW));
    setTxt("t-total", fmtW(x.totalW));
    setTxt("t-net2", fmtW(x.net));
    setTxt("t-eff", x.amount > 0 ? pct(x.eff, 2) : "—");
    var n = $("#x-note");
    n.innerHTML = (x.amount > 0 && x.base <= 0) ? '<div class="callout good">' + esc(t("tax_low_note")) + "</div>" : "";
  }

  function renderUnemp() {
    var u = calcUnemp(state);
    setTxt("res-daily", fmtW(u.daily));
    setTxt("u-year", u.year + (LANG === "ko" ? "년 이직 기준" : (LANG === "vi" ? " (nghỉ việc năm " + u.year + ")" : " rules (leaving in " + u.year + ")")));
    setTxt("u-minwage", fmtW(u.minWage));
    setTxt("u-floor", fmtW(u.floor));
    setTxt("u-base", fmtW(u.base));
    setTxt("u-pct60", fmtW(u.p60));
    setTxt("u-cap", fmtW(u.cap));
    setTxt("u-daily", fmtW(u.daily));
    setTxt("u-days", numFmt(u.days) + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")));
    setTxt("u-total", fmtW(u.total));
    setTxt("u-month", fmtW(u.month));
    setTxt("u-wait", "7 " + (LANG === "ko" ? "일 (무급)" : (LANG === "vi" ? "ngày (không trả)" : "days (unpaid)")));

    var note = "";
    if (u.year === "2027") {
      note = u.capamend ? t("u_note_2027_amended") : t("u_note_2027");
    } else {
      note = t("u_note_2026");
    }
    var noteHtml = '<div class="callout ok-callout">' + esc(note) + "</div>";
    if (!u.eligibleBase) noteHtml = '<div class="callout warn-callout">' + esc(LANG === "ko" ? "①탭에서 입사일·퇴직일·급여를 먼저 입력하세요." : (LANG === "vi" ? "Hãy nhập ngày vào, ngày nghỉ và lương ở thẻ ① trước." : "Enter hire date, leaving date and salary in tab ① first.")) + "</div>" + noteHtml;
    $("#u-note").innerHTML = noteHtml;
    $("#u-elig").innerHTML = '<div class="callout">' + esc(t("u_elig")) + "</div>";

    // Pro comparison: leaving 2026-12-31 vs 2027-01-04
    var body = $("#u-cmp-body");
    var d26 = parseDate("2026-12-31"), d27 = parseDate("2027-01-04");
    function rowFor(label, ms, year) {
      var db = dailyBenefit(year, u.base, u.hours, year === "2027" ? !!u.capamend : false);
      return { label: label, daily: db.daily, total: db.daily * u.days };
    }
    var r1 = rowFor("2026-12-31", d26, "2026");
    var r2 = rowFor("2027-01-04", d27, "2027");
    var diff = r2.total - r1.total;
    var html = "";
    if (!pro) {
      html = '<tr class="row-locked" data-open-pro><td>2026-12-31 vs 2027-01-04</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>' +
        '<tr class="row-locked" data-open-pro><td>&nbsp;</td><td class="num">—</td><td class="num">—</td><td class="num">—</td></tr>';
    } else {
      html = "<tr><td>" + esc(r1.label) + '</td><td class="num">' + esc(fmtW(r1.daily)) + '</td><td class="num">' + esc(fmtW(r1.total)) + '</td><td class="num">—</td></tr>' +
        "<tr><td>" + esc(r2.label) + '</td><td class="num">' + esc(fmtW(r2.daily)) + '</td><td class="num">' + esc(fmtW(r2.total)) + '</td><td class="num"><strong>' + (diff >= 0 ? "+" : "") + esc(fmtW(diff)) + "</strong></td></tr>";
    }
    body.innerHTML = html;
    $$("#u-cmp-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    $("#u-cmp-locked").innerHTML = pro ? "" : '<div class="callout warn-callout">' + esc(t("u_cmp_locked")) + "</div>";
  }

  function renderMW() {
    var m = calcMW(state);
    var el = $("#res-mw");
    el.textContent = LANG === "ko" ? numFmt(m.hourly) + "원" : "₩" + numFmt(m.hourly);
    el.className = "res-big " + (m.ok ? "pos" : "neg");
    var el2 = $("#res-mw-min");
    el2.textContent = "₩10,700";
    el2.className = "res-big";
    setTxt("w-hours", decFmt(m.mh, 2) + (LANG === "ko" ? "시간" : (LANG === "vi" ? " giờ" : " h")));
    setTxt("w-converted", LANG === "ko" ? numFmt(m.hourly) + "원" : "₩" + numFmt(m.hourly));
    setTxt("w-min-h", fmtW(m.minHourly));
    setTxt("w-min-m", fmtW(m.minMonthly));
    setTxt("w-gap", m.gap > 0 ? fmtW(m.gap) : fmtW(0));
    setTxt("w-annual", fmtW(m.annual));
    setTxt("w-daily", fmtW(m.daily));
    setTxt("w-holiday", m.week >= 15 ? fmtW(m.holiday) : "—");
    setTxt("w-rise", "+" + fmtW(m.riseHour) + " / +" + fmtW(m.riseMonth));
    var adv = m.ok ? t("w_ok") : t("w_bad");
    var extra = (m.week < 15) ? "<br>" + esc(t("w_holiday_none")) : "";
    $("#w-advice").innerHTML = '<div class="callout ' + (m.ok ? "good" : "warn-callout") + '">' + esc(adv) + extra + "</div>";

    var hist = "";
    D.minWage.forEach(function (w) {
      var hi = w.year === 2027 ? ' style="font-weight:800"' : "";
      hist += "<tr" + hi + "><td>" + w.year + '</td><td class="num">' + numFmt(w.hourly) + '</td><td class="num">' + numFmt(w.daily) + '</td><td class="num">' + numFmt(w.monthly) + '</td><td class="num">+' + w.pct + "%</td></tr>";
    });
    $("#mw-hist-body").innerHTML = hist;
  }

  function renderAll() {
    syncInputs();
    renderPresets();
    renderSev();
    renderTax();
    renderUnemp();
    renderMW();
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
  function applyProState() {
    refreshProUI();
    renderAll();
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
  function snapshotState() {
    var st = { presetId: state.presetId };
    NUM_KEYS.concat(DATE_KEYS, BOOL_KEYS).forEach(function (k) { st[k] = state[k]; });
    return st;
  }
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
        DATE_KEYS.forEach(function (k) { if (typeof m.state[k] === "string") state[k] = m.state[k]; });
        BOOL_KEYS.forEach(function (k) { if (typeof m.state[k] === "boolean") state[k] = m.state[k]; });
        state.presetId = m.state.presetId || state.presetId;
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
    return '<div class="p-head"><div><div class="p-brand">SeveranceCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₩ · KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function workerLine() {
    return state.hire + " → " + state.leave + " · " + fmtW(state.salary);
  }
  function printSection(which) {
    var s = calcSev(state);
    var la = linkedAmount(state);
    var x = calcTax(la.amount, la.years);
    var u = calcUnemp(state);
    var m = calcMW(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    var wl = esc(workerLine());

    if (which === "sev" || which === "all") {
      var rows = [
        [t("r_days"), numFmt(s.days)], [t("r_years"), decFmt(s.years, 2)], [t("r_mdays"), numFmt(s.mdays)],
        [t("r_wage3"), fmtW(s.A)], [t("r_bonus_add"), fmtW(s.B)], [t("r_annual_add"), fmtW(s.C)],
        [t("r_total3"), fmtW(s.tot)], [t("r_avg"), "₩" + s.avg.toLocaleString("en-US", { maximumFractionDigits: 2 })],
        [t("r_sev"), fmtW(s.sev)], [t("r_tax_est"), "− " + fmtW(x.totalW)], [t("r_net"), fmtW(s.sev - x.totalW)],
        [t("r_perday"), "+ " + fmtW(Math.floor(s.perDay))]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(r[0], r[1], i === 8 || i === 10); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sev") + " — " + wl) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_sev_lbl")) + "</span><b>" + esc(fmtW(s.sev)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("t_total")) + " (②)</span><b>" + esc(fmtW(x.totalW)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_net")) + "</span><b>" + esc(fmtW(s.sev - x.totalW)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "tax" || which === "all") {
      var r2 = [
        [t("t_amount"), fmtW(x.amount)], [t("t_svc_ded"), "− " + fmtW(x.svcDed)], [t("t_conv"), fmtW(x.conv)],
        [t("t_conv_ded"), "− " + fmtW(x.convDed)], [t("t_base"), fmtW(x.base)],
        [t("t_rate"), x.base > 0 ? Math.round(x.rate * 100) + "%" : "—"], [t("t_calc"), fmtW(x.calc)],
        [t("t_out"), fmtW(x.outW)], [t("t_local"), fmtW(x.localW)], [t("t_total"), fmtW(x.totalW)],
        [t("t_net"), fmtW(x.net)], [t("t_eff"), x.amount > 0 ? pct(x.eff, 2) : "—"]
      ];
      var b2 = "";
      r2.forEach(function (r, i) { b2 += pRow(r[0], r[1], i === 9 || i === 10); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_tax") + " — " + wl + " · " + decFmt(x.years, 0) + "y") +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_tax_lbl")) + "</span><b>" + esc(fmtW(x.totalW)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("t_net")) + "</span><b>" + esc(fmtW(x.net)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("t_eff")) + "</span><b>" + esc(x.amount > 0 ? pct(x.eff, 2) : "—") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("tax_note_irp")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "unemp" || which === "all") {
      var r3 = [
        [t("u_year"), u.year], [t("u_minwage"), fmtW(u.minWage)], [t("u_floor"), fmtW(u.floor)],
        [t("u_base"), fmtW(u.base)], [t("u_pct60"), fmtW(u.p60)], [t("u_cap"), fmtW(u.cap)],
        [t("u_daily"), fmtW(u.daily)], [t("u_days"), numFmt(u.days)], [t("u_total"), fmtW(u.total)],
        [t("u_month"), fmtW(u.month)], [t("u_wait"), "7"]
      ];
      var b3 = "";
      r3.forEach(function (r, i) { b3 += pRow(r[0], r[1], i === 6 || i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_unemp") + " — " + wl + " · " + u.year) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_daily_lbl")) + "</span><b>" + esc(fmtW(u.daily)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("u_days")) + "</span><b>" + esc(numFmt(u.days)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("u_total")) + "</span><b>" + esc(fmtW(u.total)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(u.year === "2027" ? (u.capamend ? t("u_note_2027_amended") : t("u_note_2027")) : t("u_note_2026")) + " " + esc(t("u_elig")) + "</p>" + wm + "</div>";
    }
    if (which === "mw" || which === "all") {
      var r4 = [
        [t("w_monthly_hours"), decFmt(m.mh, 2)], [t("w_converted"), fmtW(m.hourly)], [t("w_min_hourly"), fmtW(m.minHourly)],
        [t("w_min_monthly"), fmtW(m.minMonthly)], [t("w_gap"), fmtW(m.gap)], [t("w_annual"), fmtW(m.annual)],
        [t("w_daily"), fmtW(m.daily)], [t("w_holiday"), fmtW(m.holiday)], [t("w_rise"), "+" + fmtW(m.riseHour) + " / +" + fmtW(m.riseMonth)]
      ];
      var b4 = "";
      r4.forEach(function (r, i) { b4 += pRow(r[0], r[1], i === 4); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_mw") + " — " + esc(fmtW(m.wage)) + " · " + m.week + "h") +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("w_converted")) + "</span><b>" + esc(fmtW(m.hourly)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("w_min_hourly")) + "</span><b>₩10,700</b></div>" +
        '<div class="p-box"><span>' + esc(t("w_gap")) + "</span><b>" + esc(fmtW(m.gap)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b4 + "</tbody></table>" +
        '<p class="p-note">' + esc(m.ok ? t("w_ok") : t("w_bad")) + " " + esc(t("w_note_holiday")) + "</p>" + wm + "</div>";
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
    var s = calcSev(state);
    var la = linkedAmount(state);
    var x = calcTax(la.amount, la.years);
    var u = calcUnemp(state);
    var m = calcMW(state);
    var wl = state.hire + " → " + state.leave + " · " + fmtW(state.salary);

    var summary = [
      ["SeveranceCalc — " + wl],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_hire"), state.hire], [t("f_leave"), state.leave],
      [t("r_days"), [s.days, "n"]], [t("r_years"), [s.years, "n"]], [t("r_avg"), [s.avg, "n"]],
      [t("r_sev"), [s.sev, "n"]], [t("t_total"), [x.totalW, "n"]], [t("r_net"), [s.sev - x.totalW, "n"]],
      [t("res_daily_lbl"), [u.daily, "n"]], [t("u_days"), [u.days, "n"]], [t("u_total"), [u.total, "n"]],
      [t("w_converted"), [m.hourly, "n"]], [t("w_gap"), [m.gap, "n"]]
    ];
    var sev = [
      ["SeveranceCalc — " + t("pr_sev")],
      [t("f_hire"), state.hire], [t("f_leave"), state.leave], [t("f_week"), [state.week, "n"]],
      [t("r_days"), [s.days, "n"]], [t("r_years"), [s.years, "n"]], [t("r_mdays"), [s.mdays, "n"]],
      [t("f_salary"), [state.salary, "n"]], [t("f_bonus"), [state.bonus, "n"]], [t("f_annual"), [state.annual, "n"]],
      [t("r_wage3"), [s.A, "n"]], [t("r_bonus_add"), [s.B, "n"]], [t("r_annual_add"), [s.C, "n"]],
      [t("r_total3"), [s.tot, "n"]], [t("r_avg"), [s.avg, "n"]], [t("r_sev"), [s.sev, "n"]],
      [t("r_tax_est"), [x.totalW, "n"]], [t("r_net"), [s.sev - x.totalW, "n"]], [t("r_perday"), [s.perDay, "n"]],
      ["eligible", s.eligible ? "YES" : s.reason]
    ];
    var tax = [
      ["SeveranceCalc — " + t("pr_tax")],
      [t("t_amount"), [x.amount, "n"]], [t("f_years"), [x.years, "n"]],
      [t("t_svc_ded"), [x.svcDed, "n"]], [t("t_conv"), [x.conv, "n"]], [t("t_conv_ded"), [x.convDed, "n"]],
      [t("t_base"), [x.base, "n"]], [t("t_rate"), [x.rate * 100, "n"]], [t("t_calc"), [x.calc, "n"]],
      [t("t_out"), [x.outW, "n"]], [t("t_local"), [x.localW, "n"]], [t("t_total"), [x.totalW, "n"]],
      [t("t_net"), [x.net, "n"]], [t("t_eff"), [x.eff * 100, "n"]]
    ];
    var unemp = [
      ["SeveranceCalc — " + t("pr_unemp")],
      [t("f_udate"), state.udate], [t("u_year"), u.year], [t("f_hours"), [u.hours, "n"]],
      [t("f_age"), [u.age, "n"]], [t("f_insured"), [u.insured, "n"]], [t("f_disabled"), u.disabled ? "Y" : "N"],
      [t("f_capamend"), u.capamend ? "Y" : "N"],
      [t("u_minwage"), [u.minWage, "n"]], [t("u_floor"), [u.floor, "n"]], [t("u_base"), [u.base, "n"]],
      [t("u_pct60"), [u.p60, "n"]], [t("u_cap"), [u.cap, "n"]], [t("u_daily"), [u.daily, "n"]],
      [t("u_days"), [u.days, "n"]], [t("u_total"), [u.total, "n"]], [t("u_month"), [u.month, "n"]]
    ];
    [[ "2026-12-31", "2026"], ["2027-01-04", "2027"]].forEach(function (p) {
      var db = dailyBenefit(p[1], u.base, u.hours, p[1] === "2027" ? !!u.capamend : false);
      unemp.push([p[0], [db.daily, "n"], [db.daily * u.days, "n"]]);
    });
    var mw = [
      ["SeveranceCalc — " + t("pr_mw")],
      [t("f_mywage"), [m.wage, "n"]], [t("f_myweek"), [m.week, "n"]], [t("w_monthly_hours"), [m.mh, "n"]],
      [t("w_converted"), [m.hourly, "n"]], [t("w_min_hourly"), [m.minHourly, "n"]], [t("w_min_monthly"), [m.minMonthly, "n"]],
      [t("w_gap"), [m.gap, "n"]], [t("w_annual"), [m.annual, "n"]], [t("w_daily"), [m.daily, "n"]],
      [t("w_holiday"), [m.holiday, "n"]], [t("w_rise"), [m.riseMonth, "n"]], ["compliant", m.ok ? "YES" : "NO"]
    ];
    D.minWage.forEach(function (w) { mw.push([w.year, [w.hourly, "n"], [w.daily, "n"], [w.monthly, "n"]]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    DATE_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });
    BOOL_KEYS.forEach(function (k) { inputs.push([k, state[k] ? "Y" : "N"]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Severance", sev) + sheet("Retirement_Tax", tax) +
      sheet("Unemployment", unemp) + sheet("MinWage_2027", mw) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "SeveranceCalc_" + (state.leave || "").replace(/-/g, "") + "_" + LANG + ".xls";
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
    var s = calcSev(state), la = linkedAmount(state), x = calcTax(la.amount, la.years), u = calcUnemp(state), m = calcMW(state);
    var lines = [];
    lines.push("SeveranceCalc — " + state.hire + " → " + state.leave + " (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("r_days") + ": " + numFmt(s.days) + " · " + t("r_years") + ": " + decFmt(s.years, 2) + " · " + t("r_avg") + ": ₩" + s.avg.toLocaleString("en-US", { maximumFractionDigits: 2 }));
    lines.push(t("r_sev") + ": " + fmtW(s.sev) + (s.eligible ? "" : " (" + (s.reason === "short" ? t("adv_no_sev") : t("adv_week15")) + ")"));
    lines.push(t("t_total") + ": " + fmtW(x.totalW) + " · " + t("t_net") + ": " + fmtW(x.net));
    lines.push(t("res_daily_lbl") + ": " + fmtW(u.daily) + " × " + u.days + " = " + fmtW(u.total) + " (" + u.year + ")");
    lines.push(t("w_converted") + ": " + fmtW(m.hourly) + " · " + t("w_gap") + ": " + fmtW(m.gap) + " · " + (m.ok ? "OK" : "BELOW MIN"));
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
  function onFieldChange(id) {
    var k = FIELDS[id];
    var el = document.getElementById(id);
    if (!el || !k) return;
    state[k] = Math.max(0, parseNum(el.value));
    saveState();
    renderAll();
  }
  function onDateChange(id) {
    var k = DATEFIELDS[id];
    var el = document.getElementById(id);
    if (!el || !k) return;
    state[k] = el.value;
    if (k === "leave" && state.udate === (state.prevLeave || "")) state.udate = el.value;
    saveState();
    renderAll();
  }
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", function () { onFieldChange(id); });
      el.addEventListener("change", function () { onFieldChange(id); });
    });
    Object.keys(DATEFIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { onDateChange(id); });
    });
    Object.keys(CHECKFIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        var k = CHECKFIELDS[id];
        if (k === "xlink") {
          if (el.checked) {
            state.xlink = true;
            var la = linkedAmount(state);
            state.amount = la.amount; state.years = la.years;
          } else {
            var la2 = linkedAmount(state);
            state.amount = la2.amount; state.years = la2.years;
            state.xlink = false;
          }
        } else {
          state[k] = !!el.checked;
        }
        saveState();
        renderAll();
      });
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
      arr.unshift({
        name: name,
        meta: fmtW(state.salary) + " · " + state.leave + " · " + new Date().toLocaleDateString("en-GB"),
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
  renderTaxBracketTable();
  syncInputs();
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
