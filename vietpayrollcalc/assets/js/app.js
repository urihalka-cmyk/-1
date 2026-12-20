/* ==========================================================================
   VietPayrollCalc — app.js
   Tết bonus & 13th month · Overtime & night · Annual leave · 2026 PIT
   Pro license (Gumroad) · saved scenarios · print/PDF · Excel (.xls) export
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.VPC_CONFIG || {};
  var I18N = window.VPC_I18N || {};
  var LANG = (document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
  if (!I18N[LANG]) LANG = "en";
  var T = I18N[LANG] || {};
  var LOCALE = { en: "en-US", ko: "ko-KR", vi: "vi-VN" }[LANG] || "en-US";
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  var PAGE = document.documentElement.getAttribute("data-page") || "index";
  var GUM = {
    productUrl: CONFIG.proProductUrl || "",
    checkoutUrl: CONFIG.proCheckoutUrl || CONFIG.proProductUrl || "",
    licenseProductId: CONFIG.licenseProductId || "",
    licenseEndpoint: CONFIG.licenseEndpoint || "https://api.gumroad.com/v2/licenses/verify"
  };
  var PRO_STORE = "vpc_pro_v1";
  var DRAFT_STORE = "vpc_draft_v1";
  var TPL_STORE = "vpc_scenarios_v1";
  var SITE_HOST = String(CONFIG.siteUrl || "").replace(/^https?:\/\//, "");

  var PIT_DEDUCTION_SELF = 15500000;
  var PIT_DEDUCTION_DEP = 6200000;
  var EMP_INS_RATE = 0.105;
  var PIT_BRACKETS = [
    { cap: 10000000, rate: 0.05 },
    { cap: 30000000, rate: 0.10 },
    { cap: 60000000, rate: 0.20 },
    { cap: 100000000, rate: 0.30 },
    { cap: Infinity, rate: 0.35 }
  ];

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escXml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "").replace(/\s/g, ""));
    return isFinite(n) ? n : 0;
  }
  function fmtNum(v, minDec, maxDec) {
    if (!isFinite(v)) return "—";
    if (minDec == null) minDec = 0;
    if (maxDec == null) maxDec = Math.max(minDec, 2);
    try {
      return v.toLocaleString(LOCALE, { minimumFractionDigits: minDec, maximumFractionDigits: maxDec });
    } catch (e) { return String(Math.round(v * 100) / 100); }
  }
  function fmtV(v) { return fmtNum(Math.round(v), 0, 0); }
  function fmtDays(v) { return (Math.abs(v - Math.round(v)) < 1e-9) ? fmtNum(v, 0, 0) : fmtNum(v, 2, 2); }
  function fmtPct(v) { return fmtNum(v * 100, 2, 2) + "%"; }
  function nowDate() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }

  /* ------------------------------------------------------------------ toast */
  var toastTimer = null;
  function toast(msg) {
    var box = $("#toast");
    if (!box) return;
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove("show"); }, 2800);
  }

  /* ------------------------------------------------------------------ theme */
  (function initTheme() {
    var btn = $("#theme-toggle");
    function sync() {
      if (!btn) return;
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      btn.textContent = dark ? "☀️" : "🌙";
      btn.setAttribute("aria-pressed", dark ? "true" : "false");
    }
    on(btn, "click", function () {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      var next = dark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("vpc_theme", next); } catch (e) {}
      sync();
    });
    sync();
  })();

  /* ------------------------------------------------------------------ modals */
  function openModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModals() {
    $$(".modal-backdrop").forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = "";
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    var opener = t.closest ? t.closest("[data-open-pro]") : null;
    if (opener) { e.preventDefault(); openModal("pro-modal"); return; }
    var tpl = t.closest ? t.closest("[data-open-templates]") : null;
    if (tpl) {
      e.preventDefault();
      if (document.getElementById("tpl-modal")) { renderTemplates(); openModal("tpl-modal"); }
      else location.href = ROOT + "index.html#calculator";
      return;
    }
    if (t.closest && t.closest("[data-close-modal]")) { closeModals(); return; }
    if (t.classList && t.classList.contains("modal-backdrop")) closeModals();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModals(); });

  /* ------------------------------------------------------------------ Pro state */
  var Pro = {
    read: function () {
      try { return JSON.parse(localStorage.getItem(PRO_STORE) || "{}") || {}; } catch (e) { return {}; }
    },
    write: function (o) {
      try { localStorage.setItem(PRO_STORE, JSON.stringify(o || {})); } catch (e) {}
    },
    isActive: function () { return !!this.read().active; }
  };
  var pendingProAction = null;
  function requirePro(fn) {
    if (Pro.isActive()) { fn(); return true; }
    pendingProAction = fn;
    openModal("pro-modal");
    return false;
  }
  function updateProUI() {
    var active = Pro.isActive();
    var box = $("#pro-active-box");
    var cta = $("#pro-cta-box");
    var lic = $("#pro-license-box");
    if (box) box.hidden = !active;
    if (cta) cta.hidden = active;
    if (lic) lic.hidden = active;
    $$("[data-pro-hide]").forEach(function (el) { el.hidden = active; });
    var keyInput = $("#pro-license-input");
    var st = Pro.read();
    if (keyInput && st.key && !active && !keyInput.value) keyInput.value = st.key;
    var pill = $("#pro-state-pill");
    if (pill) pill.hidden = !active;
    document.documentElement.setAttribute("data-pro", active ? "active" : "free");
    if (typeof window.__vpcRefreshPro === "function") window.__vpcRefreshPro(active);
  }
  function setLicenseMsg(msg, kind) {
    var el = $("#pro-license-msg");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "license-msg " + (kind || "muted");
  }
  function verifyLicense(key) {
    var body = new URLSearchParams();
    body.set("product_id", GUM.licenseProductId);
    body.set("license_key", key);
    body.set("increment_uses_count", "false");
    return fetch(GUM.licenseEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString()
    }).then(function (res) {
      return res.json().then(function (data) { return { ok: res.ok, data: data }; });
    });
  }
  function purchaseIsValid(d) {
    if (!d || d.success !== true || !d.purchase) return false;
    var p = d.purchase;
    return !(p.refunded || p.chargebacked || p.disputed);
  }
  function onProActivated() {
    updateProUI();
    toast(T.toast_pro_active || "Pro activated");
    var fn = pendingProAction;
    pendingProAction = null;
    if (fn) setTimeout(fn, 60);
  }
  function initLicenseUI() {
    var btn = $("#pro-verify-btn");
    var input = $("#pro-license-input");
    on(btn, "click", function () {
      var key = (input && input.value ? input.value : "").trim();
      if (!key) { setLicenseMsg(T.license_empty || "Please enter your license key.", "warn"); return; }
      btn.disabled = true;
      setLicenseMsg(T.license_checking || "Checking your license key…", "muted");
      verifyLicense(key).then(function (r) {
        btn.disabled = false;
        var d = r.data || {};
        if (purchaseIsValid(d)) {
          Pro.write({ key: key, active: true, verifiedAt: nowISO(), email: (d.purchase && d.purchase.email) || "" });
          setLicenseMsg(T.license_ok || "License verified.", "ok");
          onProActivated();
        } else if (d.success === false) {
          setLicenseMsg(T.license_invalid || "That license key is not valid.", "err");
        } else {
          Pro.write({ key: key, pending: true });
          setLicenseMsg(T.license_pending || "Could not reach Gumroad right now.", "warn");
        }
      }).catch(function () {
        btn.disabled = false;
        Pro.write({ key: key, pending: true });
        setLicenseMsg(T.license_pending || "Could not reach Gumroad right now.", "warn");
      });
    });
    on(input, "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (btn) btn.click(); } });
    on($("#pro-deactivate"), "click", function () {
      Pro.write({});
      setLicenseMsg("", "muted");
      updateProUI();
      toast(T.license_deactivated || "Pro deactivated on this device.");
    });
    var st = Pro.read();
    if (st.key && !st.active) {
      verifyLicense(st.key).then(function (r) {
        if (purchaseIsValid(r.data)) {
          Pro.write({ key: st.key, active: true, verifiedAt: nowISO(), email: (r.data.purchase && r.data.purchase.email) || "" });
          updateProUI();
          toast(T.license_ok || "License verified.");
        }
      }).catch(function () {});
    }
  }
  updateProUI();
  initLicenseUI();

  /* ====================================================================== APP (index page only) */
  if (PAGE !== "index" || !$("#paper")) return;

  /* ------------------------------------------------------------------ data */
  function sampleData() {
    return {
      tet: { salary: "12000000", months: "12", bonusMonths: "0" },
      ot: { salary: "12000000", workdays: "26", wdDay: "0", wdNight: "0", wdNightOnly: "0", weDay: "0", weNight: "0", holDay: "8", holNight: "0" },
      leave: { type: "12", years: "0", months: "12" },
      pit: { resident: "yes", gross: "20000000", bonus: "20000000", deps: "1", other: "0", ins: true, cap: "50600000" }
    };
  }
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_STORE) || "null");
      if (d && d.tet && d.ot && d.leave && d.pit) return d;
    } catch (e) {}
    return null;
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_STORE, JSON.stringify(state)); } catch (e) {}
  }

  function normalize(st) {
    var s = sampleData();
    if (!st) return s;
    Object.keys(s).forEach(function (k) {
      if (!st[k]) { st[k] = s[k]; return; }
      Object.keys(s[k]).forEach(function (f) { if (st[k][f] == null) st[k][f] = s[k][f]; });
    });
    return st;
  }
  var state = normalize(loadDraft());
  var activeTab = "tet";

  /* ------------------------------------------------------------------ field mapping */
  function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? "" : String(v); }
  function syncForm() {
    setVal("tet-salary", state.tet.salary); setVal("tet-months", state.tet.months); setVal("tet-bonus-months", state.tet.bonusMonths);
    setVal("ot-salary", state.ot.salary); setVal("ot-workdays", state.ot.workdays);
    setVal("ot-wd-day", state.ot.wdDay); setVal("ot-wd-night", state.ot.wdNight); setVal("ot-wd-nightonly", state.ot.wdNightOnly);
    setVal("ot-we-day", state.ot.weDay); setVal("ot-we-night", state.ot.weNight);
    setVal("ot-hol-day", state.ot.holDay); setVal("ot-hol-night", state.ot.holNight);
    setVal("lv-type", state.leave.type); setVal("lv-years", state.leave.years); setVal("lv-months", state.leave.months);
    setVal("pit-gross", state.pit.gross); setVal("pit-bonus", state.pit.bonus); setVal("pit-deps", state.pit.deps);
    setVal("pit-other", state.pit.other); setVal("pit-cap", state.pit.cap);
    var ins = $("#pit-ins"); if (ins) ins.checked = !!state.pit.ins;
    var radios = $$('input[name="pit-resident"]');
    radios.forEach(function (r) { r.checked = (r.value === (state.pit.resident || "yes")); });
    updateCapVisibility();
  }
  function updateCapVisibility() {
    var wrap = $("#pit-cap-wrap");
    var ins = $("#pit-ins");
    if (wrap) wrap.style.display = (ins && ins.checked) ? "" : "none";
  }
  function readForm() {
    function v(id) { var el = document.getElementById(id); return el ? el.value : ""; }
    state.tet.salary = v("tet-salary"); state.tet.months = v("tet-months"); state.tet.bonusMonths = v("tet-bonus-months");
    state.ot.salary = v("ot-salary"); state.ot.workdays = v("ot-workdays");
    state.ot.wdDay = v("ot-wd-day"); state.ot.wdNight = v("ot-wd-night"); state.ot.wdNightOnly = v("ot-wd-nightonly");
    state.ot.weDay = v("ot-we-day"); state.ot.weNight = v("ot-we-night");
    state.ot.holDay = v("ot-hol-day"); state.ot.holNight = v("ot-hol-night");
    state.leave.type = v("lv-type"); state.leave.years = v("lv-years"); state.leave.months = v("lv-months");
    state.pit.gross = v("pit-gross"); state.pit.bonus = v("pit-bonus"); state.pit.deps = v("pit-deps");
    state.pit.other = v("pit-other"); state.pit.cap = v("pit-cap");
    var ins = $("#pit-ins"); state.pit.ins = !!(ins && ins.checked);
    var checked = $$('input[name="pit-resident"]').filter(function (r) { return r.checked; })[0];
    state.pit.resident = checked ? checked.value : "yes";
  }

  /* ------------------------------------------------------------------ calculations */
  function calcTet(s) {
    var salary = Math.max(0, toNum(s.salary));
    var months = clamp(toNum(s.months), 0, 12);
    var bonusMonths = Math.max(0, toNum(s.bonusMonths));
    var thirteenth = Math.round(salary * months / 12);
    var bonus = Math.round(salary * bonusMonths);
    return { salary: salary, months: months, bonusMonths: bonusMonths, thirteenth: thirteenth, bonus: bonus, total: thirteenth + bonus };
  }
  function calcOt(s) {
    var salary = Math.max(0, toNum(s.salary));
    var wd = toNum(s.workdays) || 26;
    var hourly = salary / (wd * 8);
    var rows = [
      { key: "wd_day", h: Math.max(0, toNum(s.wdDay)), rate: 1.5 },
      { key: "wd_night", h: Math.max(0, toNum(s.wdNight)), rate: 2.0 },
      { key: "wd_nightonly", h: Math.max(0, toNum(s.wdNightOnly)), rate: 0.3 },
      { key: "we_day", h: Math.max(0, toNum(s.weDay)), rate: 2.0 },
      { key: "we_night", h: Math.max(0, toNum(s.weNight)), rate: 2.7 },
      { key: "hol_day", h: Math.max(0, toNum(s.holDay)), rate: 3.0 },
      { key: "hol_night", h: Math.max(0, toNum(s.holNight)), rate: 3.9 }
    ];
    var total = 0;
    rows.forEach(function (r) { r.amount = r.h * hourly * r.rate; total += r.amount; });
    return { salary: salary, wd: wd, hourly: hourly, rows: rows, total: total };
  }
  function leaveBase(type) {
    var b = toNum(type);
    return (b === 14 || b === 16) ? b : 12;
  }
  function calcLeave(s) {
    var base = leaveBase(s.type);
    var years = Math.max(0, Math.floor(toNum(s.years)));
    var months = clamp(toNum(s.months), 0, 12);
    var seniority = Math.floor(years / 5);
    var full = base + seniority;
    var days = full / 12 * months;
    return { base: base, years: years, months: months, seniority: seniority, full: full, days: days };
  }
  function calcPit(s) {
    var gross = Math.max(0, toNum(s.gross));
    var bonus = Math.max(0, toNum(s.bonus));
    var deps = Math.max(0, Math.floor(toNum(s.deps)));
    var other = Math.max(0, toNum(s.other));
    var resident = (s.resident !== "no");
    var cap = Math.max(0, toNum(s.cap)) || 50600000;
    var ins = 0;
    if (resident && s.ins) ins = Math.min(gross, cap) * EMP_INS_RATE;
    var income = gross + bonus;
    var taxable = 0, tax = 0, rows = [];
    if (resident) {
      taxable = Math.max(0, income - ins - PIT_DEDUCTION_SELF - deps * PIT_DEDUCTION_DEP - other);
      var lower = 0;
      PIT_BRACKETS.forEach(function (b) {
        var upper = (b.cap === Infinity) ? taxable : Math.min(taxable, b.cap);
        var portion = Math.max(0, upper - lower);
        var t = portion * b.rate;
        rows.push({ portion: portion, rate: b.rate, tax: t });
        tax += t;
        lower = b.cap;
      });
    } else {
      taxable = 0;
      tax = income * 0.20;
      rows = PIT_BRACKETS.map(function (b) { return { portion: 0, rate: b.rate, tax: 0 }; });
    }
    tax = Math.round(tax);
    var net = income - ins - tax;
    var eff = income > 0 ? tax / income : 0;
    return { gross: gross, bonus: bonus, deps: deps, other: other, resident: resident, cap: cap, ins: ins, income: income, taxable: taxable, tax: tax, net: net, eff: eff, rows: rows };
  }

  /* ------------------------------------------------------------------ render results */
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function renderTet() {
    var c = calcTet(state.tet);
    setText("res-tet-total", fmtV(c.total));
    setText("res-tet-13th", fmtV(c.thirteenth));
    setText("res-tet-13th-2", fmtV(c.thirteenth));
    setText("res-tet-bonus", fmtV(c.bonus));
    setText("res-tet-salary", fmtV(c.salary));
  }
  function renderOt() {
    var c = calcOt(state.ot);
    setText("res-ot-total", fmtV(c.total));
    setText("res-ot-hourly", fmtV(c.hourly));
    c.rows.forEach(function (r) {
      var tr = $('#ot-rows tr[data-ot="' + r.key + '"]');
      if (!tr) return;
      var h = tr.querySelector("[data-h]"); var a = tr.querySelector("[data-a]");
      if (h) h.textContent = fmtNum(r.h, 0, 1);
      if (a) a.textContent = fmtV(r.amount);
      tr.classList.toggle("is-zero", r.h <= 0);
    });
  }
  function renderLeave() {
    var c = calcLeave(state.leave);
    setText("res-lv-days", fmtDays(c.days));
    setText("res-lv-days2", fmtDays(c.days));
    setText("res-lv-full", String(c.full));
    setText("res-lv-full2", String(c.full));
    setText("res-lv-sen", "+" + c.seniority + " · " + T.lb_seniority);
    setText("res-lv-base", String(c.base));
    setText("res-lv-years", String(c.years));
  }
  function renderPit() {
    var c = calcPit(state.pit);
    setText("res-pit-net", fmtV(c.net));
    setText("res-pit-tax", fmtV(c.tax));
    setText("res-pit-eff", fmtPct(c.eff));
    setText("res-pit-eff2", fmtPct(c.eff));
    setText("res-pit-gross", fmtV(c.gross));
    setText("res-pit-bonus", fmtV(c.bonus));
    setText("res-pit-ins", c.resident ? fmtV(c.ins) : "—");
    setText("res-pit-taxable", c.resident ? fmtV(c.taxable) : "—");
    var trs = $$("#pit-rows tr");
    c.rows.forEach(function (r, i) {
      var tr = trs[i]; if (!tr) return;
      var p = tr.querySelector("[data-p]"); var t = tr.querySelector("[data-t]");
      if (p) p.textContent = fmtV(r.portion);
      if (t) t.textContent = fmtV(r.tax);
      tr.classList.toggle("is-zero", r.portion <= 0);
    });
  }
  function renderAll() {
    renderTet(); renderOt(); renderLeave(); renderPit(); renderPaper();
  }

  /* ------------------------------------------------------------------ sheet HTML (paper + print) */
  function sheetSection(key) {
    var t = T;
    if (key === "tet") {
      var c = calcTet(state.tet);
      return '<h2 class="doc-sec">' + esc(t.sheet_section_tet) + "</h2>" +
        '<table class="doc-table"><tbody>' +
        "<tr><td>" + esc(t.lb_monthly_salary) + "</td><td class=\"num\">" + fmtV(c.salary) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_months_worked) + "</td><td class=\"num\">" + fmtNum(c.months, 0, 1) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_13th) + "</td><td class=\"num\">" + fmtV(c.thirteenth) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_extra_bonus) + "</td><td class=\"num\">" + fmtV(c.bonus) + "</td></tr>" +
        '<tr class="total-row"><td>' + esc(t.lb_total_year_end) + '</td><td class="num">' + fmtV(c.total) + "</td></tr>" +
        "</tbody></table>";
    }
    if (key === "ot") {
      var o = calcOt(state.ot);
      var labels = {
        wd_day: t.ot_row_weekday + " · OT day", wd_night: t.ot_row_weekday + " · OT night", wd_nightonly: t.ot_row_weekday + " · night only",
        we_day: t.ot_row_weekend + " · OT day", we_night: t.ot_row_weekend + " · OT night",
        hol_day: t.ot_row_holiday + " · OT day", hol_night: t.ot_row_holiday + " · OT night"
      };
      var body = o.rows.filter(function (r) { return r.h > 0; }).map(function (r) {
        return "<tr><td>" + esc(labels[r.key]) + "</td><td class=\"num\">" + fmtNum(r.h, 0, 1) + "</td><td class=\"num\">" + fmtNum(r.rate * 100, 0, 0) + "%</td><td class=\"num\">" + fmtV(r.amount) + "</td></tr>";
      }).join("");
      if (!body) body = "<tr><td colspan=\"4\">—</td></tr>";
      return '<h2 class="doc-sec">' + esc(t.sheet_section_ot) + "</h2>" +
        '<table class="doc-table"><tbody><tr><td>' + esc(t.lb_monthly_salary) + '</td><td class="num">' + fmtV(o.salary) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_hourly) + '</td><td class="num">' + fmtV(o.hourly) + "</td></tr></tbody></table>" +
        '<table class="doc-table"><thead><tr><th>' + esc(t.sheet_item) + '</th><th class="num">' + esc(t.sheet_hours) + '</th><th class="num">' + esc(t.sheet_rate) + '</th><th class="num">' + esc(t.sheet_amount) + "</th></tr></thead><tbody>" + body +
        '<tr class="total-row"><td colspan="3">' + esc(t.ot_total) + '</td><td class="num">' + fmtV(o.total) + "</td></tr></tbody></table>";
    }
    if (key === "leave") {
      var l = calcLeave(state.leave);
      var typeLabel = l.base === 16 ? t.leave_special : (l.base === 14 ? t.leave_heavy : t.leave_normal);
      return '<h2 class="doc-sec">' + esc(t.sheet_section_leave) + "</h2>" +
        '<table class="doc-table"><tbody>' +
        "<tr><td>" + esc(t.lb_leave_type) + "</td><td>" + esc(typeLabel) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_years) + '</td><td class="num">' + l.years + "</td></tr>" +
        "<tr><td>" + esc(t.lb_leave_full) + '</td><td class="num">' + l.full + "</td></tr>" +
        "<tr><td>" + esc(t.lb_months_worked) + '</td><td class="num">' + fmtNum(l.months, 0, 1) + "</td></tr>" +
        '<tr class="total-row"><td>' + esc(t.lb_leave_year) + '</td><td class="num">' + fmtDays(l.days) + "</td></tr>" +
        "</tbody></table>";
    }
    if (key === "pit") {
      var p = calcPit(state.pit);
      return '<h2 class="doc-sec">' + esc(t.sheet_section_pit) + "</h2>" +
        '<table class="doc-table"><tbody>' +
        "<tr><td>" + esc(t.lb_gross) + '</td><td class="num">' + fmtV(p.gross) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_bonus_month) + '</td><td class="num">' + fmtV(p.bonus) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_dependents) + '</td><td class="num">' + p.deps + "</td></tr>" +
        "<tr><td>" + esc(t.lb_insurance) + '</td><td class="num">' + (p.resident ? fmtV(p.ins) : "—") + "</td></tr>" +
        "<tr><td>" + esc(t.lb_taxable) + '</td><td class="num">' + (p.resident ? fmtV(p.taxable) : "—") + "</td></tr>" +
        "<tr><td>" + esc(t.lb_pit) + '</td><td class="num">' + fmtV(p.tax) + "</td></tr>" +
        '<tr class="total-row"><td>' + esc(t.lb_net) + '</td><td class="num">' + fmtV(p.net) + "</td></tr>" +
        "<tr><td>" + esc(t.lb_eff) + '</td><td class="num">' + fmtPct(p.eff) + "</td></tr>" +
        "</tbody></table>" +
        '<table class="doc-table"><thead><tr><th>' + esc(t.pit_bracket_col) + '</th><th class="num">' + esc(t.pit_portion_col) + '</th><th class="num">' + esc(t.pit_rate_col) + '</th><th class="num">' + esc(t.pit_tax_col) + "</th></tr></thead><tbody>" +
        p.rows.map(function (r, i) {
          return "<tr><td>" + esc(t.pit_bracket_rows[i]) + '</td><td class="num">' + fmtV(r.portion) + '</td><td class="num">' + Math.round(r.rate * 100) + '%</td><td class="num">' + fmtV(r.tax) + "</td></tr>";
        }).join("") +
        "</tbody></table>";
    }
    return "";
  }
  function sheetHTML(keys) {
    var secs = keys.map(sheetSection).join("");
    var today = nowDate();
    return '<div class="doc">' +
      '<div class="doc-head"><div class="doc-brand">VietPayrollCalc<small>' + esc(T.sheet_sub) + "</small></div>" +
      '<div class="doc-title-wrap"><div class="doc-title">' + esc(T.sheet_title) + '</div><div class="doc-no">' + esc(T.sheet_date) + ": " + esc(today) + " · " + esc(SITE_HOST) + "</div></div></div>" +
      secs +
      '<div class="doc-foot"><span>' + esc(T.sheet_footer) + "</span><span>" + esc(T.sheet_disclaimer) + "</span></div></div>";
  }
  function renderPaper() {
    var paper = $("#paper");
    if (!paper) return;
    paper.innerHTML = sheetHTML(["tet", "ot", "leave", "pit"]);
    paper.classList.toggle("free-preview", !Pro.isActive());
  }

  /* ------------------------------------------------------------------ tabs */
  function setTab(key) {
    activeTab = key;
    $$(".out-tab").forEach(function (b) {
      var on_ = b.getAttribute("data-tab") === key;
      b.classList.toggle("active", on_);
      b.setAttribute("aria-selected", on_ ? "true" : "false");
    });
    $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === key); });
  }
  $$(".out-tab").forEach(function (b) {
    b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); });
  });

  /* ------------------------------------------------------------------ events */
  function onFormChange() {
    readForm();
    updateCapVisibility();
    saveDraft();
    renderAll();
  }
  ["input", "change"].forEach(function (ev) {
    var app = $("#app");
    if (app) app.addEventListener(ev, function (e) {
      if (e.target && e.target.id === "tpl-name") return;
      onFormChange();
    });
  });

  /* ------------------------------------------------------------------ copy */
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) {}
  }
  on($("#btn-copy"), "click", function () {
    var el = $("#paper");
    var text = el ? (el.innerText || el.textContent || "") : "";
    function done() { toast(T.toast_copied || "Copied"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  });

  /* ------------------------------------------------------------------ print / PDF */
  var DOC_CSS = [
    "@page{size:A4;margin:12mm}",
    "*{box-sizing:border-box}",
    "body{margin:0;color:#14202e;font-family:'Inter','Noto Sans KR','Be Vietnam Pro','Segoe UI',Arial,sans-serif;font-size:11.5px;line-height:1.5;background:#fff}",
    ".pgbrk{page-break-before:always}",
    ".doc{font-size:11.5px;line-height:1.45}",
    ".doc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;border-bottom:2px solid #14202e;padding-bottom:8px;margin-bottom:12px}",
    ".doc-brand{font-weight:800;font-size:14px}.doc-brand small{display:block;font-weight:500;font-size:9.5px;color:#5a6a80}",
    ".doc-title-wrap{text-align:right}.doc-title{font-size:17px;font-weight:800;letter-spacing:.06em;line-height:1.2}.doc-no{font-size:10px;color:#44546a;font-weight:600}",
    ".doc-sec{font-size:13px;margin:14px 0 6px;padding-bottom:3px;border-bottom:1px solid #b8c4d4}",
    "table.doc-table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:9px}",
    "table.doc-table th,table.doc-table td{border:1px solid #a9b6c7;padding:4px 6px;vertical-align:top}",
    "table.doc-table th{background:#e8eef8;font-weight:700;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#26364b}",
    "table.doc-table td.num,table.doc-table th.num{text-align:right;white-space:nowrap}",
    "table.doc-table tr.total-row td{font-weight:800;background:#f1f5fb}",
    ".doc-foot{margin-top:14px;padding-top:5px;border-top:1px solid #cdd8e6;font-size:9px;color:#6b7a90;display:flex;justify-content:space-between;gap:10px}"
  ].join("\n");

  function printDocs(which) {
    var keys = which === "all" ? ["tet", "ot", "leave", "pit"] : [activeTab];
    var win = window.open("", "_blank");
    if (!win) { toast(T.toast_popup_blocked || "Please allow pop-ups."); return; }
    var title = "VietPayrollCalc_Payroll_Summary_" + nowDate();
    var html = "<!doctype html><html lang=\"" + LANG + "\"><head><meta charset=\"utf-8\"><title>" + esc(title) + "</title><style>" + DOC_CSS + "</style></head><body>" + sheetHTML(keys) +
      "<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},300);};<\/script></body></html>";
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  on($("#btn-print"), "click", function () { requirePro(function () { printDocs("current"); }); });
  on($("#btn-print-all"), "click", function () { requirePro(function () { printDocs("all"); }); });

  /* ------------------------------------------------------------------ Excel (.xls) export (SpreadsheetML 2003) */
  function xmlCell(v, style, type) {
    var isNum = type === "Number" || (type == null && typeof v === "number" && isFinite(v));
    var t = isNum ? "Number" : "String";
    var data = isNum ? String(v) : escXml(v == null ? "" : v);
    return "<Cell" + (style ? ' ss:StyleID="' + style + '"' : "") + "><Data ss:Type=\"" + t + "\">" + data + "</Data></Cell>";
  }
  function xmlRow(cells) { return "<Row>" + cells.join("") + "</Row>"; }
  function xmlSheet(name, rows) { return '<Worksheet ss:Name="' + escXml(name) + '"><Table>' + rows.join("") + "</Table></Worksheet>"; }
  function buildXls() {
    var t = T;
    var tet = calcTet(state.tet), ot = calcOt(state.ot), lv = calcLeave(state.leave), pit = calcPit(state.pit);
    var s1 = [];
    s1.push(xmlRow([xmlCell(t.sheet_section_tet, "title")]));
    s1.push(xmlRow([xmlCell(t.lb_monthly_salary, "b"), xmlCell(tet.salary, "money", "Number")]));
    s1.push(xmlRow([xmlCell(t.lb_months_worked, "b"), xmlCell(tet.months, "num", "Number")]));
    s1.push(xmlRow([xmlCell(t.lb_13th, "b"), xmlCell(tet.thirteenth, "money", "Number")]));
    s1.push(xmlRow([xmlCell(t.lb_extra_bonus, "b"), xmlCell(tet.bonus, "money", "Number")]));
    s1.push(xmlRow([xmlCell(t.lb_total_year_end, "b"), xmlCell(tet.total, "money", "Number")]));
    s1.push(xmlRow([xmlCell(T.sheet_footer)]));

    var s2 = [];
    var labels = {
      wd_day: t.ot_row_weekday + " · OT day", wd_night: t.ot_row_weekday + " · OT night", wd_nightonly: t.ot_row_weekday + " · night only",
      we_day: t.ot_row_weekend + " · OT day", we_night: t.ot_row_weekend + " · OT night",
      hol_day: t.ot_row_holiday + " · OT day", hol_night: t.ot_row_holiday + " · OT night"
    };
    s2.push(xmlRow([xmlCell(t.sheet_section_ot, "title")]));
    s2.push(xmlRow([xmlCell(t.lb_monthly_salary, "b"), xmlCell(ot.salary, "money", "Number"), xmlCell(t.lb_workdays, "b"), xmlCell(ot.wd, "num", "Number"), xmlCell(t.lb_hourly, "b"), xmlCell(Math.round(ot.hourly * 100) / 100, "num", "Number")]));
    s2.push(xmlRow([xmlCell(t.sheet_item, "hdr"), xmlCell(t.sheet_hours, "hdr"), xmlCell(t.sheet_rate, "hdr"), xmlCell(t.sheet_amount, "hdr")]));
    ot.rows.forEach(function (r) {
      s2.push(xmlRow([xmlCell(labels[r.key]), xmlCell(r.h, "num", "Number"), xmlCell(r.rate, "pct", "Number"), xmlCell(Math.round(r.amount), "money", "Number")]));
    });
    s2.push(xmlRow([xmlCell(t.ot_total, "b"), xmlCell(""), xmlCell(""), xmlCell(Math.round(ot.total), "money", "Number")]));
    s2.push(xmlRow([xmlCell(T.sheet_footer)]));

    var s3 = [];
    var typeLabel = lv.base === 16 ? t.leave_special : (lv.base === 14 ? t.leave_heavy : t.leave_normal);
    s3.push(xmlRow([xmlCell(t.sheet_section_leave, "title")]));
    s3.push(xmlRow([xmlCell(t.lb_leave_type, "b"), xmlCell(typeLabel)]));
    s3.push(xmlRow([xmlCell(t.lb_years, "b"), xmlCell(lv.years, "num", "Number")]));
    s3.push(xmlRow([xmlCell(t.lb_seniority, "b"), xmlCell(lv.seniority, "num", "Number")]));
    s3.push(xmlRow([xmlCell(t.lb_leave_full, "b"), xmlCell(lv.full, "num", "Number")]));
    s3.push(xmlRow([xmlCell(t.lb_months_worked, "b"), xmlCell(lv.months, "num", "Number")]));
    s3.push(xmlRow([xmlCell(t.lb_leave_year, "b"), xmlCell(Math.round(lv.days * 100) / 100, "num", "Number")]));
    s3.push(xmlRow([xmlCell(T.sheet_footer)]));

    var s4 = [];
    s4.push(xmlRow([xmlCell(t.sheet_section_pit, "title")]));
    s4.push(xmlRow([xmlCell(t.lb_gross, "b"), xmlCell(pit.gross, "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_bonus_month, "b"), xmlCell(pit.bonus, "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_dependents, "b"), xmlCell(pit.deps, "num", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_insurance, "b"), xmlCell(Math.round(pit.ins), "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_taxable, "b"), xmlCell(Math.round(pit.taxable), "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_pit, "b"), xmlCell(pit.tax, "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_net, "b"), xmlCell(Math.round(pit.net), "money", "Number")]));
    s4.push(xmlRow([xmlCell(t.lb_eff, "b"), xmlCell(Math.round(pit.eff * 10000) / 100, "num", "Number")]));
    s4.push(xmlRow([xmlCell(t.pit_bracket_col, "hdr"), xmlCell(t.pit_portion_col, "hdr"), xmlCell(t.pit_rate_col, "hdr"), xmlCell(t.pit_tax_col, "hdr")]));
    pit.rows.forEach(function (r, i) {
      s4.push(xmlRow([xmlCell(t.pit_bracket_rows[i]), xmlCell(Math.round(r.portion), "money", "Number"), xmlCell(r.rate, "pct", "Number"), xmlCell(Math.round(r.tax), "money", "Number")]));
    });
    s4.push(xmlRow([xmlCell(t.sheet_disclaimer)]));
    s4.push(xmlRow([xmlCell(T.sheet_footer)]));

    return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      "<Styles>" +
      '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Calibri" ss:Size="11"/></Style>' +
      '<Style ss:ID="title"><Font ss:Bold="1" ss:Size="14" ss:Color="#1D4ED8"/></Style>' +
      '<Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="b"><Font ss:Bold="1"/></Style>' +
      '<Style ss:ID="num"><NumberFormat ss:Format="#,##0.##"/></Style>' +
      '<Style ss:ID="money"><NumberFormat ss:Format="#,##0"/></Style>' +
      '<Style ss:ID="pct"><NumberFormat ss:Format="0%"/></Style>' +
      "</Styles>" +
      xmlSheet("Tết Bonus", s1) + xmlSheet("Overtime", s2) + xmlSheet("Annual Leave", s3) + xmlSheet("PIT 2026", s4) +
      "</Workbook>";
  }
  function downloadFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = filename; a.style.display = "none";
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 800);
    } catch (e) { toast("Download failed"); }
  }
  on($("#btn-xls"), "click", function () {
    requirePro(function () {
      var name = "VietPayrollCalc_" + nowDate() + ".xls";
      downloadFile(name, buildXls(), "application/vnd.ms-excel;charset=utf-8");
      toast(T.toast_exported || "Excel file downloaded");
    });
  });

  /* ------------------------------------------------------------------ saved scenarios */
  function readTemplates() {
    try { var a = JSON.parse(localStorage.getItem(TPL_STORE) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeTemplates(a) {
    try { localStorage.setItem(TPL_STORE, JSON.stringify(a.slice(0, 50))); } catch (e) {}
  }
  function renderTemplates() {
    var ul = $("#tpl-list"); var empty = $("#tpl-empty");
    var a = readTemplates();
    if (!ul) return;
    if (empty) empty.hidden = a.length > 0;
    ul.innerHTML = a.map(function (tpl) {
      var d = tpl.savedAt ? String(tpl.savedAt).slice(0, 10) : "";
      var salary = tpl.data && tpl.data.tet ? fmtV(toNum(tpl.data.tet.salary)) : "";
      return '<li class="saved-item" data-tpl-id="' + esc(tpl.id) + '"><div class="saved-main"><strong>' + esc(tpl.name) + "</strong><small>" + esc(d) + " · VND " + esc(salary) + "</small></div>" +
        '<div class="btn-group"><button type="button" class="btn btn-sm btn-primary" data-tpl-load="' + esc(tpl.id) + '">' + esc(T.tpl_load) + '</button><button type="button" class="btn btn-sm btn-ghost" data-tpl-del="' + esc(tpl.id) + '">' + esc(T.tpl_delete) + "</button></div></li>";
    }).join("");
  }
  on($("#btn-save"), "click", function () {
    requirePro(function () { renderTemplates(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); });
  });
  on($("#tpl-save"), "click", function () {
    requirePro(function () {
      var nameEl = $("#tpl-name");
      var a = readTemplates();
      var name = (nameEl && nameEl.value ? nameEl.value : "").trim() || (T.tpl_title + " " + (a.length + 1));
      a.unshift({ id: String(Date.now()) + Math.floor(Math.random() * 1e4), name: name, savedAt: nowISO(), data: JSON.parse(JSON.stringify(state)) });
      writeTemplates(a);
      if (nameEl) nameEl.value = "";
      renderTemplates();
      toast(T.toast_saved || "Scenario saved");
    });
  });
  on($("#tpl-list"), "click", function (e) {
    var load = e.target.closest ? e.target.closest("[data-tpl-load]") : null;
    var del = e.target.closest ? e.target.closest("[data-tpl-del]") : null;
    if (load) {
      requirePro(function () {
        var id = load.getAttribute("data-tpl-load");
        var tpl = readTemplates().filter(function (x) { return x.id === id; })[0];
        if (!tpl) return;
        state = normalize(JSON.parse(JSON.stringify(tpl.data)));
        syncForm(); saveDraft(); renderAll(); closeModals();
        toast(T.toast_loaded || "Scenario loaded");
      });
    } else if (del) {
      var did = del.getAttribute("data-tpl-del");
      writeTemplates(readTemplates().filter(function (x) { return x.id !== did; }));
      renderTemplates();
      toast(T.toast_deleted || "Scenario deleted");
    }
  });

  /* ------------------------------------------------------------------ reset */
  on($("#btn-reset"), "click", function () {
    state = sampleData();
    syncForm(); saveDraft(); renderAll();
    toast(T.toast_reset || "Reset");
  });

  /* ------------------------------------------------------------------ pro refresh hook */
  window.__vpcRefreshPro = function () {
    renderPaper();
  };

  /* ------------------------------------------------------------------ boot */
  syncForm();
  setTab("tet");
  renderAll();
  saveDraft();
})();
