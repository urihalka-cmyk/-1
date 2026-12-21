/* ==========================================================================
   2027 Reset Planner — app.js
   Countdown · Goals → 12-week · Tết 2027 budget · Weekly habits · 2026 review
   Pro license (Gumroad) · saved plans · print/PDF · Excel (.xls) export
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.RST_CONFIG || {};
  var I18N = window.RST_I18N || {};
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
  var PRO_STORE = "rst_pro_v1";
  var DRAFT_STORE = "rst_draft_v1";
  var TPL_STORE = "rst_plans_v1";
  var SITE_HOST = String(CONFIG.siteUrl || "").replace(/^https?:\/\//, "").replace(/\/$/, "");

  var NEW_YEAR = 0, TET_START = 0, TET_DAY = 0;
  (function initDates() {
    function utc(s) { var p = String(s || "").split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
    NEW_YEAR = utc(CONFIG.newYear || "2027-01-01");
    TET_START = utc(CONFIG.tetHolidayStart || "2027-02-04");
    TET_DAY = utc(CONFIG.tetDay || "2027-02-06");
  })();

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escXml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "").replace(/\s/g, ""));
    return isFinite(n) ? n : 0;
  }
  function fmtNum(v, minDec, maxDec) {
    if (!isFinite(v)) return "—";
    if (minDec == null) minDec = 0;
    if (maxDec == null) maxDec = Math.max(minDec, 0);
    try { return v.toLocaleString(LOCALE, { minimumFractionDigits: minDec, maximumFractionDigits: maxDec }); }
    catch (e) { return String(Math.round(v * 100) / 100); }
  }
  function fmtV(v) { return fmtNum(Math.round(v), 0, 0); }
  function nowDate() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function todayUTC() {
    var d = new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? "" : String(v); }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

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
      try { localStorage.setItem("rst_theme", next); } catch (e) {}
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
    read: function () { try { return JSON.parse(localStorage.getItem(PRO_STORE) || "{}") || {}; } catch (e) { return {}; } },
    write: function (o) { try { localStorage.setItem(PRO_STORE, JSON.stringify(o || {})); } catch (e) {} },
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
    var box = $("#pro-active-box"), cta = $("#pro-cta-box"), lic = $("#pro-license-box");
    if (box) box.hidden = !active;
    if (cta) cta.hidden = active;
    if (lic) lic.hidden = active;
    $$("[data-pro-hide]").forEach(function (el) { el.hidden = active; });
    var keyInput = $("#pro-license-input");
    var st = Pro.read();
    if (keyInput && st.key && !active && !keyInput.value) keyInput.value = st.key;
    document.documentElement.setAttribute("data-pro", active ? "active" : "free");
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
    }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); });
  }
  function purchaseIsValid(d) {
    if (!d || d.success !== true || !d.purchase) return false;
    var p = d.purchase;
    return !(p.refunded || p.chargebacked || p.disputed);
  }
  function onProActivated() {
    updateProUI();
    toast(T.auth_ok || "Pro activated");
    var fn = pendingProAction;
    pendingProAction = null;
    if (fn) setTimeout(fn, 60);
  }
  function initLicenseUI() {
    var btn = $("#pro-verify-btn");
    var input = $("#pro-license-input");
    on(btn, "click", function () {
      var key = (input && input.value ? input.value : "").trim();
      if (!key) { setLicenseMsg(T.auth_empty || "Please enter your license key.", "warn"); return; }
      btn.disabled = true;
      setLicenseMsg(T.auth_wait || "Checking your license key…", "muted");
      verifyLicense(key).then(function (r) {
        btn.disabled = false;
        var d = r.data || {};
        if (purchaseIsValid(d)) {
          Pro.write({ key: key, active: true, verifiedAt: nowISO(), email: (d.purchase && d.purchase.email) || "" });
          setLicenseMsg(T.auth_ok || "License verified.", "ok");
          onProActivated();
        } else if (d.success === false) {
          setLicenseMsg(T.lic_invalid || "That license key is not valid.", "err");
        } else {
          Pro.write({ key: key, pending: true });
          setLicenseMsg(T.lic_network || "Could not reach Gumroad right now.", "warn");
        }
      }).catch(function () {
        btn.disabled = false;
        Pro.write({ key: key, pending: true });
        setLicenseMsg(T.lic_network || "Could not reach Gumroad right now.", "warn");
      });
    });
    on(input, "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (btn) btn.click(); } });
    on($("#pro-deactivate"), "click", function () {
      Pro.write({});
      setLicenseMsg("", "muted");
      updateProUI();
      toast(T.lic_deactivated || "Pro deactivated on this device.");
    });
    var st = Pro.read();
    if (st.key && !st.active) {
      verifyLicense(st.key).then(function (r) {
        if (purchaseIsValid(r.data)) {
          Pro.write({ key: st.key, active: true, verifiedAt: nowISO(), email: (r.data.purchase && r.data.purchase.email) || "" });
          updateProUI();
          toast(T.auth_ok || "License verified.");
        }
      }).catch(function () {});
    }
  }
  updateProUI();
  initLicenseUI();

  /* ====================================================================== PLANNER (index page only) */
  var app = $("#app");
  if (PAGE !== "index" || !app) return;

  var TET_IDS = ["tet-gifts", "tet-lixi", "tet-travel", "tet-food", "tet-clothes", "tet-decor", "tet-charity", "tet-other"];
  var activeTab = "countdown";

  function readState() {
    var s = { word: val("cd-word"), goals: [], tet: {}, habits: [], review: {} };
    for (var i = 1; i <= 3; i++) {
      s.goals.push({
        name: val("g" + i + "-name"), area: val("g" + i + "-area"),
        target: val("g" + i + "-target"), current: val("g" + i + "-current"),
        deadline: val("g" + i + "-deadline"),
        m1: val("g" + i + "-m1"), m2: val("g" + i + "-m2"), m3: val("g" + i + "-m3")
      });
    }
    TET_IDS.forEach(function (id) { s.tet[id] = val(id); });
    s.tet["tet-saved"] = val("tet-saved");
    for (var h = 1; h <= 5; h++) {
      var days = [];
      for (var d = 0; d < 7; d++) {
        var cb = document.querySelector('input[data-habit="' + h + '"][data-day="' + d + '"]');
        days.push(cb && cb.checked ? 1 : 0);
      }
      s.habits.push({ name: val("h" + h + "-name"), cue: val("h" + h + "-cue"), days: days });
    }
    ["q1", "q2", "q3", "q4", "q5", "q6"].forEach(function (q) { s.review[q] = val("rev-" + q); });
    return s;
  }

  function writeState(s) {
    if (!s || typeof s !== "object") return;
    setVal("cd-word", s.word || "");
    (s.goals || []).slice(0, 3).forEach(function (g, idx) {
      var i = idx + 1;
      setVal("g" + i + "-name", g.name); setVal("g" + i + "-area", g.area);
      setVal("g" + i + "-target", g.target); setVal("g" + i + "-current", g.current);
      if (g.deadline) setVal("g" + i + "-deadline", g.deadline);
      setVal("g" + i + "-m1", g.m1); setVal("g" + i + "-m2", g.m2); setVal("g" + i + "-m3", g.m3);
    });
    TET_IDS.forEach(function (id) { if (s.tet && s.tet[id] != null) setVal(id, s.tet[id]); });
    if (s.tet && s.tet["tet-saved"] != null) setVal("tet-saved", s.tet["tet-saved"]);
    (s.habits || []).slice(0, 5).forEach(function (hb, idx) {
      var h = idx + 1;
      setVal("h" + h + "-name", hb.name); setVal("h" + h + "-cue", hb.cue);
      (hb.days || []).slice(0, 7).forEach(function (v, d) {
        var cb = document.querySelector('input[data-habit="' + h + '"][data-day="' + d + '"]');
        if (cb) cb.checked = !!v;
      });
    });
    if (s.review) ["q1", "q2", "q3", "q4", "q5", "q6"].forEach(function (q) { setVal("rev-" + q, s.review[q] || ""); });
  }

  function saveDraft() { try { localStorage.setItem(DRAFT_STORE, JSON.stringify(readState())); } catch (e) {} }

  /* ------------------------------------------------------------------ calculations */
  function daysUntil(utcMs) {
    return Math.max(0, Math.round((utcMs - todayUTC()) / 86400000));
  }
  function weeksUntil(utcMs) {
    return Math.max(0, Math.ceil((utcMs - todayUTC()) / (86400000 * 7)));
  }
  function yearProgress() {
    var d = new Date();
    var y = d.getFullYear();
    var start = Date.UTC(y, 0, 1), end = Date.UTC(y + 1, 0, 1);
    var doy = Math.floor((todayUTC() - start) / 86400000) + 1;
    var total = Math.round((end - start) / 86400000);
    return { year: y, day: doy, total: total, pct: Math.round(doy / total * 100) };
  }

  function compute(s) {
    var c = {};
    c.daysNewYear = daysUntil(NEW_YEAR);
    c.daysTet = daysUntil(TET_DAY);
    c.weeksTet = weeksUntil(TET_START);
    c.yp = yearProgress();
    c.goals = s.goals.map(function (g) {
      var target = toNum(g.target), cur = toNum(g.current);
      var pct = target > 0 ? Math.round(cur / target * 100) : 0;
      var dleft = "";
      if (g.deadline) { var p = g.deadline.split("-"); dleft = daysUntil(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
      return { name: g.name, area: g.area, target: target, current: cur, pct: pct, deadline: g.deadline, dleft: dleft, m1: g.m1, m2: g.m2, m3: g.m3, hasAny: !!(g.name || target || cur) };
    });
    var withTarget = c.goals.filter(function (g) { return g.target > 0; });
    c.goalAvg = withTarget.length ? Math.round(withTarget.reduce(function (a, g) { return a + Math.min(g.pct, 100); }, 0) / withTarget.length) : 0;
    c.tetTotal = TET_IDS.reduce(function (a, id) { return a + toNum(s.tet[id]); }, 0);
    c.tetSaved = toNum(s.tet["tet-saved"]);
    c.tetRemain = Math.max(0, c.tetTotal - c.tetSaved);
    c.weeksLeft = Math.max(1, c.weeksTet);
    c.tetWeekly = c.tetRemain > 0 ? c.tetRemain / c.weeksLeft : 0;
    c.habits = s.habits.map(function (hb) {
      var done = hb.days.reduce(function (a, v) { return a + (v ? 1 : 0); }, 0);
      return { name: hb.name, cue: hb.cue, days: hb.days, done: done };
    });
    c.habitTotal = c.habits.reduce(function (a, hb) { return a + hb.done; }, 0);
    c.habitOnTrack = c.habits.filter(function (hb) { return hb.done >= 5; }).length;
    return c;
  }

  /* ------------------------------------------------------------------ render */
  function render() {
    var s = readState();
    var c = compute(s);

    setText("cd-days-newyear", String(c.daysNewYear));
    setText("cd-days-newyear-2", String(c.daysNewYear) + " d");
    setText("cd-days-tet", String(c.daysTet));
    setText("cd-days-tet-2", String(c.daysTet) + " d");
    setText("cd-weeks-tet", String(c.weeksTet));
    setText("cd-weeks-tet-2", String(c.weeksTet) + " w");
    setText("cd-yearpct", c.yp.pct + "%");
    setText("cd-yearpct-2", c.yp.pct + "%");
    setText("cd-yearsub", c.yp.year + " · " + c.yp.day + " / " + c.yp.total);

    c.goals.forEach(function (g, idx) {
      var i = idx + 1;
      setText("g" + i + "-pct", g.pct + "%");
      var bar = document.getElementById("g" + i + "-bar");
      if (bar) bar.style.width = Math.max(0, Math.min(100, g.pct)) + "%";
      var dl = document.getElementById("g" + i + "-days");
      if (dl) dl.textContent = g.deadline ? ("· " + g.dleft + " " + (T.g_daysleft || "days left")) : "";
    });
    setText("g-avg", c.goalAvg + "%");

    setText("tet-total", fmtV(c.tetTotal));
    setText("tet-remain", fmtV(c.tetRemain));
    setText("tet-weeks", String(c.weeksTet));
    setText("tet-days", String(c.daysTet));
    setText("tet-weekly", fmtV(Math.ceil(c.tetWeekly / 1000) * 1000));

    c.habits.forEach(function (hb, idx) { setText("h" + (idx + 1) + "-done", String(hb.done)); });
    setText("h-total", String(c.habitTotal));
    setText("h-ontrack", String(c.habitOnTrack));

    saveDraft();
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

  ["input", "change"].forEach(function (ev) {
    app.addEventListener(ev, function (e) {
      if (e.target && e.target.id === "tpl-name") return;
      render();
    });
  });

  /* ------------------------------------------------------------------ draft restore */
  (function restore() {
    try {
      var raw = localStorage.getItem(DRAFT_STORE);
      if (raw) writeState(JSON.parse(raw));
    } catch (e) {}
    render();
  })();

  /* ------------------------------------------------------------------ summary text (copy) */
  function summaryText() {
    var s = readState(), c = compute(s);
    var L = [];
    L.push("2027 New Year Reset OS — " + nowDate());
    L.push("Word of the year 2027: " + (s.word || "—"));
    L.push("Days to 2027-01-01: " + c.daysNewYear + " · Days to Tết 2027-02-06: " + c.daysTet + " · Weeks to Tết holiday: " + c.weeksTet);
    L.push("2026 progress: " + c.yp.pct + "% (" + c.yp.year + " day " + c.yp.day + "/" + c.yp.total + ")");
    L.push("");
    L.push("GOALS (Q1, 12-week sprint):");
    c.goals.forEach(function (g, i) {
      if (!g.hasAny) return;
      L.push(" " + (i + 1) + ". " + (g.name || "—") + " [" + g.area + "] " + fmtNum(g.current) + " / " + fmtNum(g.target) + " = " + g.pct + "%" + (g.deadline ? " · due " + g.deadline + " (" + g.dleft + " d)" : ""));
      if (g.m1 || g.m2 || g.m3) L.push("    M1(4w): " + (g.m1 || "—") + " | M2(8w): " + (g.m2 || "—") + " | M3(12w): " + (g.m3 || "—"));
    });
    L.push("Average progress: " + c.goalAvg + "%");
    L.push("");
    L.push("TẾT 2027 BUDGET (VND):");
    TET_IDS.forEach(function (id) { L.push(" " + id.replace("tet-", "") + ": " + fmtV(toNum(s.tet[id]))); });
    L.push(" Total: " + fmtV(c.tetTotal) + " · Saved: " + fmtV(c.tetSaved) + " · Still to save: " + fmtV(c.tetRemain) + " · Weeks: " + c.weeksLeft + " · Per week: " + fmtV(Math.ceil(c.tetWeekly / 1000) * 1000));
    L.push("");
    L.push("HABITS (this week): " + c.habitTotal + " ticks · on track (>=5 days): " + c.habitOnTrack);
    c.habits.forEach(function (hb) { if (hb.name) L.push(" " + hb.name + ": " + hb.done + "/7 (" + hb.days.map(function (v) { return v ? "✓" : "·"; }).join("") + ")"); });
    L.push("");
    L.push("2026 REVIEW:");
    ["q1", "q2", "q3", "q4", "q5", "q6"].forEach(function (q) { if (s.review[q]) L.push(" " + q.toUpperCase() + ": " + s.review[q]); });
    return L.join("\n");
  }
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) {}
  }
  on($("#btn-copy"), "click", function () {
    var text = summaryText();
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
    ".doc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;border-bottom:2px solid #14202e;padding-bottom:8px;margin-bottom:12px}",
    ".doc-brand{font-weight:800;font-size:14px}.doc-brand small{display:block;font-weight:500;font-size:9.5px;color:#5a6a80}",
    ".doc-title-wrap{text-align:right}.doc-title{font-size:17px;font-weight:800;letter-spacing:.04em;line-height:1.2}.doc-no{font-size:10px;color:#44546a;font-weight:600}",
    ".doc-sec{font-size:13px;margin:14px 0 6px;padding-bottom:3px;border-bottom:1px solid #b8c4d4}",
    "table.doc-table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:9px}",
    "table.doc-table th,table.doc-table td{border:1px solid #a9b6c7;padding:4px 6px;vertical-align:top}",
    "table.doc-table th{background:#e8eef8;font-weight:700;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#26364b}",
    "table.doc-table td.num,table.doc-table th.num{text-align:right;white-space:nowrap}",
    "table.doc-table tr.total-row td{font-weight:800;background:#f1f5fb}",
    ".kv{display:grid;grid-template-columns:220px 1fr;gap:4px 10px;margin-bottom:8px}",
    ".kv b{color:#26364b}",
    ".doc-foot{margin-top:14px;padding-top:5px;border-top:1px solid #cdd8e6;font-size:9px;color:#6b7a90;display:flex;justify-content:space-between;gap:10px}",
    ".wm{color:#b45309;font-weight:700}"
  ].join("\n");

  function sheetSection(key, s, c) {
    if (key === "countdown") {
      return '<h2 class="doc-sec">' + esc(T.sheet_countdown) + "</h2>" +
        '<div class="kv">' +
        "<b>" + esc(T.cd_word_label) + "</b><span>" + esc(s.word || "—") + "</span>" +
        "<b>" + esc(T.cd_days_newyear) + "</b><span>" + c.daysNewYear + " (" + esc(T.cd_days_newyear_sub) + ")</span>" +
        "<b>" + esc(T.cd_days_tet) + "</b><span>" + c.daysTet + " (" + esc(T.cd_days_tet_sub) + ")</span>" +
        "<b>" + esc(T.cd_weeks_tet) + "</b><span>" + c.weeksTet + " (" + esc(T.cd_weeks_tet_sub) + ")</span>" +
        "<b>" + esc(T.cd_year_progress) + "</b><span>" + c.yp.pct + "% · " + c.yp.year + " " + c.yp.day + " / " + c.yp.total + "</span>" +
        "</div>";
    }
    if (key === "goals") {
      var body = c.goals.filter(function (g) { return g.hasAny; }).map(function (g, i) {
        return "<tr><td>" + (i + 1) + ". " + esc(g.name || "—") + (g.area ? " <small>[" + esc(g.area) + "]</small>" : "") + "</td>" +
          '<td class="num">' + fmtNum(g.target) + '</td><td class="num">' + fmtNum(g.current) + '</td><td class="num">' + g.pct + '%</td>' +
          "<td>" + esc(g.deadline || "—") + (g.deadline ? " (" + g.dleft + " " + esc(T.g_daysleft || "d") + ")" : "") + "</td></tr>" +
          ((g.m1 || g.m2 || g.m3) ? '<tr><td colspan="5">M1(4w): ' + esc(g.m1 || "—") + " · M2(8w): " + esc(g.m2 || "—") + " · M3(12w): " + esc(g.m3 || "—") + "</td></tr>" : "");
      }).join("");
      if (!body) body = '<tr><td colspan="5">—</td></tr>';
      return '<h2 class="doc-sec">' + esc(T.sheet_goals) + "</h2>" +
        '<table class="doc-table"><thead><tr><th>' + esc(T.g_goal) + "</th><th class=\"num\">" + esc(T.g_target) + "</th><th class=\"num\">" + esc(T.g_current) + "</th><th class=\"num\">" + esc(T.g_progress) + "</th><th>" + esc(T.g_deadline) + "</th></tr></thead><tbody>" + body +
        '<tr class="total-row"><td colspan="3">' + esc(T.g_avg) + '</td><td class="num">' + c.goalAvg + "%</td><td></td></tr></tbody></table>";
    }
    if (key === "tet") {
      var rows = TET_IDS.map(function (id) {
        var lab = { "tet-gifts": T.tet_gifts, "tet-lixi": T.tet_lixi, "tet-travel": T.tet_travel, "tet-food": T.tet_food, "tet-clothes": T.tet_clothes, "tet-decor": T.tet_decor, "tet-charity": T.tet_charity, "tet-other": T.tet_other }[id];
        return "<tr><td>" + esc(lab) + '</td><td class="num">' + fmtV(toNum(s.tet[id])) + "</td></tr>";
      }).join("");
      return '<h2 class="doc-sec">' + esc(T.sheet_tet) + "</h2>" +
        '<table class="doc-table"><tbody>' + rows +
        '<tr class="total-row"><td>' + esc(T.tet_total) + '</td><td class="num">' + fmtV(c.tetTotal) + "</td></tr>" +
        "<tr><td>" + esc(T.tet_saved) + '</td><td class="num">' + fmtV(c.tetSaved) + "</td></tr>" +
        "<tr><td>" + esc(T.tet_remain) + '</td><td class="num">' + fmtV(c.tetRemain) + "</td></tr>" +
        "<tr><td>" + esc(T.tet_weeks) + '</td><td class="num">' + c.weeksTet + "</td></tr>" +
        "<tr><td>" + esc(T.tet_days) + '</td><td class="num">' + c.daysTet + "</td></tr>" +
        '<tr class="total-row"><td>' + esc(T.tet_weekly) + '</td><td class="num">' + fmtV(Math.ceil(c.tetWeekly / 1000) * 1000) + "</td></tr>" +
        "</tbody></table>";
    }
    if (key === "habits") {
      var body2 = c.habits.map(function (hb, i) {
        if (!hb.name) return "";
        return "<tr><td>" + (i + 1) + ". " + esc(hb.name) + (hb.cue ? " <small>(" + esc(hb.cue) + ")</small>" : "") + "</td>" +
          hb.days.map(function (v) { return '<td class="num">' + (v ? "✓" : "·") + "</td>"; }).join("") +
          '<td class="num"><b>' + hb.done + "</b>/7</td></tr>";
      }).join("");
      if (!body2) body2 = '<tr><td colspan="10">—</td></tr>';
      return '<h2 class="doc-sec">' + esc(T.sheet_habits) + "</h2>" +
        '<table class="doc-table"><thead><tr><th>' + esc(T.h_habit) + "</th><th class=\"num\">Mon</th><th class=\"num\">Tue</th><th class=\"num\">Wed</th><th class=\"num\">Thu</th><th class=\"num\">Fri</th><th class=\"num\">Sat</th><th class=\"num\">Sun</th><th class=\"num\">" + esc(T.h_done) + "</th></tr></thead><tbody>" + body2 +
        '<tr class="total-row"><td colspan="8">' + esc(T.h_total) + '</td><td class="num">' + c.habitTotal + "</td></tr></tbody></table>";
    }
    if (key === "review") {
      var qs = [T.rev_q1, T.rev_q2, T.rev_q3, T.rev_q4, T.rev_q5, T.rev_q6];
      var body3 = ["q1", "q2", "q3", "q4", "q5", "q6"].map(function (q, i) {
        return "<tr><td><b>" + esc(qs[i]) + "</b></td><td>" + esc(s.review[q] || "—") + "</td></tr>";
      }).join("");
      return '<h2 class="doc-sec">' + esc(T.sheet_review) + "</h2>" +
        '<table class="doc-table"><tbody>' + body3 + "</tbody></table>";
    }
    return "";
  }

  function sheetHTML(keys) {
    var s = readState(), c = compute(s);
    var secs = keys.map(function (k) { return sheetSection(k, s, c); }).join("");
    var wm = Pro.isActive() ? "" : '<div class="doc-foot"><span class="wm">' + esc(T.watermark || "") + "</span><span>" + esc(SITE_HOST) + " · " + esc(nowDate()) + "</span></div>";
    return '<div class="doc">' +
      '<div class="doc-head"><div class="doc-brand">2027 New Year Reset OS<small>' + esc(T.watermark ? T.watermark.split("—")[0].trim() : "") + "</small></div>" +
      '<div class="doc-title-wrap"><div class="doc-title">2027 RESET SHEET</div><div class="doc-no">' + esc(nowDate()) + " · " + esc(SITE_HOST) + "</div></div></div>" +
      secs + wm + "</div>";
  }

  function printDocs(which) {
    var keys = which === "all" ? ["countdown", "goals", "tet", "habits", "review"] : [activeTab];
    var win = window.open("", "_blank");
    if (!win) { toast("Please allow pop-ups"); return; }
    var title = "2027_Reset_Sheet_" + nowDate();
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
    var tt = isNum ? "Number" : "String";
    var data = isNum ? String(v) : escXml(v == null ? "" : v);
    return "<Cell" + (style ? ' ss:StyleID="' + style + '"' : "") + "><Data ss:Type=\"" + tt + "\">" + data + "</Data></Cell>";
  }
  function xmlRow(cells) { return "<Row>" + cells.join("") + "</Row>"; }
  function xmlSheet(name, rows) { return '<Worksheet ss:Name="' + escXml(name) + '"><Table>' + rows.join("") + "</Table></Worksheet>"; }
  function buildXls() {
    var s = readState(), c = compute(s);
    var s1 = [];
    s1.push(xmlRow([xmlCell("2027 Reset Sheet", "title")]));
    s1.push(xmlRow([xmlCell(T.cd_word_label, "b"), xmlCell(s.word || "")]));
    s1.push(xmlRow([xmlCell(T.cd_days_newyear, "b"), xmlCell(c.daysNewYear, "num", "Number")]));
    s1.push(xmlRow([xmlCell(T.cd_days_tet, "b"), xmlCell(c.daysTet, "num", "Number")]));
    s1.push(xmlRow([xmlCell(T.cd_weeks_tet, "b"), xmlCell(c.weeksTet, "num", "Number")]));
    s1.push(xmlRow([xmlCell(T.cd_year_progress, "b"), xmlCell(c.yp.pct + "%", "b")]));
    s1.push(xmlRow([]));
    s1.push(xmlRow([xmlCell(T.g_avg, "b"), xmlCell(c.goalAvg + "%", "b")]));
    s1.push(xmlRow([xmlCell(T.tet_total, "b"), xmlCell(c.tetTotal, "money", "Number")]));
    s1.push(xmlRow([xmlCell(T.tet_saved, "b"), xmlCell(c.tetSaved, "money", "Number")]));
    s1.push(xmlRow([xmlCell(T.tet_remain, "b"), xmlCell(c.tetRemain, "money", "Number")]));
    s1.push(xmlRow([xmlCell(T.tet_weekly, "b"), xmlCell(Math.ceil(c.tetWeekly / 1000) * 1000, "money", "Number")]));
    s1.push(xmlRow([xmlCell(T.h_total, "b"), xmlCell(c.habitTotal, "num", "Number")]));
    s1.push(xmlRow([xmlCell(T.h_ontrack, "b"), xmlCell(c.habitOnTrack, "num", "Number")]));
    s1.push(xmlRow([xmlCell(SITE_HOST + " · " + nowDate())]));

    var s2 = [xmlRow([xmlCell(T.g_goal, "h"), xmlCell(T.g_area, "h"), xmlCell(T.g_target, "h"), xmlCell(T.g_current, "h"), xmlCell(T.g_progress, "h"), xmlCell(T.g_deadline, "h"), xmlCell("Days left", "h"), xmlCell(T.g_m1, "h"), xmlCell(T.g_m2, "h"), xmlCell(T.g_m3, "h")])];
    c.goals.forEach(function (g) {
      s2.push(xmlRow([xmlCell(g.name), xmlCell(g.area), xmlCell(g.target, "num", "Number"), xmlCell(g.current, "num", "Number"), xmlCell(g.pct + "%", "b"), xmlCell(g.deadline), xmlCell(g.dleft, "num", "Number"), xmlCell(g.m1), xmlCell(g.m2), xmlCell(g.m3)]));
    });

    var s3 = [xmlRow([xmlCell(T.tet_total, "h"), xmlCell("VND", "h")])];
    TET_IDS.forEach(function (id) {
      var lab = { "tet-gifts": T.tet_gifts, "tet-lixi": T.tet_lixi, "tet-travel": T.tet_travel, "tet-food": T.tet_food, "tet-clothes": T.tet_clothes, "tet-decor": T.tet_decor, "tet-charity": T.tet_charity, "tet-other": T.tet_other }[id];
      s3.push(xmlRow([xmlCell(lab, "b"), xmlCell(toNum(s.tet[id]), "money", "Number")]));
    });
    s3.push(xmlRow([xmlCell(T.tet_total, "b"), xmlCell(c.tetTotal, "money", "Number")]));
    s3.push(xmlRow([xmlCell(T.tet_saved, "b"), xmlCell(c.tetSaved, "money", "Number")]));
    s3.push(xmlRow([xmlCell(T.tet_remain, "b"), xmlCell(c.tetRemain, "money", "Number")]));
    s3.push(xmlRow([xmlCell(T.tet_weeks, "b"), xmlCell(c.weeksTet, "num", "Number")]));
    s3.push(xmlRow([xmlCell(T.tet_weekly, "b"), xmlCell(Math.ceil(c.tetWeekly / 1000) * 1000, "money", "Number")]));

    var s4 = [xmlRow([xmlCell(T.h_habit, "h"), xmlCell("Cue", "h"), xmlCell("Mon", "h"), xmlCell("Tue", "h"), xmlCell("Wed", "h"), xmlCell("Thu", "h"), xmlCell("Fri", "h"), xmlCell("Sat", "h"), xmlCell("Sun", "h"), xmlCell(T.h_done, "h")])];
    c.habits.forEach(function (hb) {
      s4.push(xmlRow([xmlCell(hb.name), xmlCell(hb.cue)].concat(hb.days.map(function (v) { return xmlCell(v ? "✓" : "", "c"); })).concat([xmlCell(hb.done, "num", "Number")])));
    });

    var qs = [T.rev_q1, T.rev_q2, T.rev_q3, T.rev_q4, T.rev_q5, T.rev_q6];
    var s5 = [xmlRow([xmlCell("2026 review", "h"), xmlCell("Answer", "h")])];
    ["q1", "q2", "q3", "q4", "q5", "q6"].forEach(function (q, i) { s5.push(xmlRow([xmlCell(qs[i], "b"), xmlCell(s.review[q] || "")])); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Styles>' +
      '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Arial" ss:Size="10"/></Style>' +
      '<Style ss:ID="title"><Font ss:FontName="Arial" ss:Size="14" ss:Bold="1" ss:Color="#16408F"/></Style>' +
      '<Style ss:ID="h"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#16408F" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="b"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1"/></Style>' +
      '<Style ss:ID="num"><NumberFormat ss:Format="#,##0"/></Style>' +
      '<Style ss:ID="c"><Alignment ss:Horizontal="Center"/></Style>' +
      '<Style ss:ID="money"><NumberFormat ss:Format="#,##0"/></Style>' +
      '</Styles>' +
      xmlSheet(T.xl_summary || "Summary", s1) +
      xmlSheet(T.xl_goals || "Goals", s2) +
      xmlSheet(T.xl_tet || "Tet_Budget", s3) +
      xmlSheet(T.xl_habits || "Habits", s4) +
      xmlSheet("Review_2026", s5) +
      "</Workbook>";
    return xml;
  }
  function downloadFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 800);
    } catch (e) { toast("Download failed"); }
  }
  on($("#btn-xls"), "click", function () {
    requirePro(function () {
      downloadFile("2027_Reset_Sheet_" + nowDate() + ".xls", buildXls(), "application/vnd.ms-excel");
      toast(T.toast_saved || "Saved");
    });
  });

  /* ------------------------------------------------------------------ saved plans (Pro) */
  function readPlans() { try { return JSON.parse(localStorage.getItem(TPL_STORE) || "[]") || []; } catch (e) { return []; } }
  function writePlans(a) { try { localStorage.setItem(TPL_STORE, JSON.stringify(a || [])); } catch (e) {} }
  function renderTemplates() {
    var ul = $("#tpl-list"), empty = $("#tpl-empty");
    if (!ul) return;
    var a = readPlans();
    ul.innerHTML = a.map(function (p) {
      return '<li class="saved-item"><div class="saved-main"><strong>' + esc(p.name) + "</strong><small>" + esc(p.savedAt || "") + '</small></div><span class="saved-actions"><button type="button" class="btn btn-sm" data-tpl-load="' + esc(p.id) + '">' + esc(T.tpl_load || "Load") + '</button><button type="button" class="btn btn-sm btn-ghost" data-tpl-del="' + esc(p.id) + '">' + esc(T.tpl_delete || "Delete") + "</button></span></li>";
    }).join("");
    if (empty) empty.hidden = a.length > 0;
  }
  on($("#btn-save"), "click", function () { requirePro(function () { renderTemplates(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); }); });
  on($("#tpl-save"), "click", function () {
    requirePro(function () {
      var n = $("#tpl-name");
      var name = (n && n.value ? n.value : "").trim() || ("Plan " + nowDate());
      var a = readPlans();
      a.unshift({ id: "p" + Date.now().toString(36), name: name, savedAt: nowDate() + " " + new Date().toTimeString().slice(0, 5), data: readState() });
      writePlans(a); renderTemplates();
      if (n) n.value = "";
      toast(T.toast_saved || "Saved");
    });
  });
  on($("#tpl-list"), "click", function (e) {
    var b = e.target.closest ? e.target : null;
    if (!b) return;
    var loadBtn = b.closest("[data-tpl-load]");
    var delBtn = b.closest("[data-tpl-del]");
    if (loadBtn) {
      var id = loadBtn.getAttribute("data-tpl-load");
      var p = readPlans().filter(function (x) { return x.id === id; })[0];
      if (p) { writeState(p.data); render(); closeModals(); toast(T.toast_loaded || "Loaded"); }
    }
    if (delBtn) {
      var id2 = delBtn.getAttribute("data-tpl-del");
      writePlans(readPlans().filter(function (x) { return x.id !== id2; }));
      renderTemplates();
    }
  });
})();
