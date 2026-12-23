/* VietSellerCalc — Vietnam e-commerce seller profit calculator (Shopee · TikTok Shop · Lazada, 2026–2027) */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.VSC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.VSC_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, vars) {
    var s = t(key);
    for (var k in vars) { s = s.split("{" + k + "}").join(vars[k]); }
    return s;
  }

  var SKEY = "vsc_state_v1", PKEY = "vsc_pro_key", TKEY = "vsc_scenarios_v1";

  /* ---------------- theme toggle (all pages) ---------------- */
  var themeBtn = $("#theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = DOC.getAttribute("data-theme") === "dark" ? "light" : "dark";
      DOC.setAttribute("data-theme", cur);
      themeBtn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
      try { localStorage.setItem("vsc_theme", cur); } catch (e) {}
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
  var activeTab = "profit";

  /* ================= formatting helpers ================= */
  function loc() { return LANG === "vi" ? "vi-VN" : "en-US"; }
  function fmtV(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = Math.abs(v).toLocaleString(loc());
    if (v < 0) s = "-" + s;
    return LANG === "ko" ? s + "동" : s + " ₫";
  }
  function numFmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString(loc());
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
    var n = Number(String(v === undefined || v === null ? "" : v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) {
    if (v === 0 || v === "0") return "0";
    if (!v) return "";
    return String(v).replace(",", ".");
  }
  function roundUp1000(x) { return Math.ceil(x / 1000) * 1000; }

  /* ================= data lookups ================= */
  function platOf(id) { return D.platforms[id] || D.platforms.shopee; }
  function platName(id) { return platOf(id).name; }
  function catById(id) {
    for (var i = 0; i < D.categories.length; i++) if (D.categories[i].id === id) return D.categories[i];
    return D.categories[D.categories.length - 1];
  }
  function taxById(id) {
    for (var i = 0; i < D.taxes.length; i++) if (D.taxes[i].id === id) return D.taxes[i];
    return D.taxes[0];
  }
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return null;
  }

  /* ================= state ================= */
  var NUM_KEYS = ["commissionPct", "price", "discount", "cogs", "packaging", "shipping", "ret", "returnFee",
    "voucherPct", "voucherCap", "otherFee", "affiliate", "ads",
    "targetMargin", "fixedMonth", "targetProfit", "ordersDay", "workDays", "annualRev"];
  var STR_KEYS = ["platform", "category", "tax"];
  var FIELDS = {
    "f-commission": "commissionPct", "f-price": "price", "f-discount": "discount", "f-cogs": "cogs",
    "f-packaging": "packaging", "f-shipping": "shipping", "f-returns": "ret", "f-return-fee": "returnFee",
    "f-voucher-pct": "voucherPct", "f-voucher-cap": "voucherCap", "f-other-fee": "otherFee",
    "f-affiliate": "affiliate", "f-ads": "ads",
    "p-margin": "targetMargin", "m-fixed": "fixedMonth", "m-target": "targetProfit",
    "m-orders": "ordersDay", "m-days": "workDays", "x-rev": "annualRev"
  };

  function freshState(presetId) {
    var p = presetById(presetId || D.presets[0].id) || D.presets[0];
    var st = { presetId: p.id };
    NUM_KEYS.forEach(function (k) { st[k] = (p[k] !== undefined ? +p[k] : 0) || (k === "targetMargin" ? 20 : 0); });
    STR_KEYS.forEach(function (k) { st[k] = p[k]; });
    st.targetMargin = 20;
    st.fixedMonth = D.defaults.fixedMonth;
    st.targetProfit = D.defaults.targetProfit;
    st.ordersDay = D.defaults.ordersDay;
    st.workDays = D.defaults.workDays;
    st.annualRev = 1200000000;
    return st;
  }

  var state = freshState();

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.price) return false;
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
      STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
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
    NUM_KEYS.forEach(function (k) { if (p[k] !== undefined && k !== "targetMargin" && k !== "fixedMonth" && k !== "targetProfit" && k !== "ordersDay" && k !== "workDays" && k !== "annualRev") state[k] = +p[k] || 0; });
    STR_KEYS.forEach(function (k) { state[k] = p[k]; });
    state.presetId = p.id;
    saveState();
    syncInputs();
    renderAll();
    toast(t("toast_applied"));
  }

  /* ================= core math ================= */
  function calc(st, opts) {
    opts = opts || {};
    var platId = opts.platform || st.platform;
    var plat = platOf(platId);
    var commPct = (opts.commission !== undefined ? opts.commission : st.commissionPct) / 100;
    var tax = taxById(st.tax).rate;
    var P = +st.price || 0;
    var d = Math.min(0.95, Math.max(0, (+st.discount || 0) / 100));
    var R = P * (1 - d);
    var r = Math.min(0.95, Math.max(0, (+st.ret || 0) / 100));
    var txn = R * plat.txn;
    var comm = R * commPct;
    var infra = plat.orderFee;
    var voucher = Math.min(R * (+st.voucherPct || 0) / 100, +st.voucherCap || 0);
    var other = +st.otherFee || 0;
    var affiliate = R * (+st.affiliate || 0) / 100;
    var ads = R * (+st.ads || 0) / 100;
    var taxAmt = R * tax;
    var packEff = (+st.packaging || 0) / (1 - r);
    var shipEff = ((+st.shipping || 0) + r * (+st.returnFee || 0)) / (1 - r);
    var cogs = +st.cogs || 0;
    var varAmt = txn + comm + voucher + affiliate + ads + taxAmt;
    var fixedAmt = cogs + packEff + shipEff + infra + other;
    var costTotal = varAmt + fixedAmt;
    var profit = R - costTotal;
    var margin = R > 0 ? profit / R : 0;
    var preAd = profit + ads;
    var roas = preAd > 0 ? R / preAd : null;
    var maxAd = R > 0 ? preAd / R : 0;
    var varPct = plat.txn + commPct + (+st.voucherPct || 0) / 100 + (+st.affiliate || 0) / 100 + (+st.ads || 0) / 100 + tax;
    var beR = varPct < 1 ? fixedAmt / (1 - varPct) : Infinity;
    var bePrice = beR / (1 - d);
    return {
      R: R, txn: txn, comm: comm, infra: infra, voucher: voucher, other: other, affiliate: affiliate, ads: ads,
      taxAmt: taxAmt, packEff: packEff, shipEff: shipEff, cogs: cogs, varAmt: varAmt, fixedAmt: fixedAmt,
      costTotal: costTotal, profit: profit, margin: margin, preAd: preAd, roas: roas, maxAd: maxAd,
      varPct: varPct, varPctExAds: varPct - (+st.ads || 0) / 100, bePrice: bePrice,
      platId: platId, commPct: commPct, tax: tax
    };
  }

  function targetPriceFor(st, c, m) {
    var d = Math.min(0.95, Math.max(0, (+st.discount || 0) / 100));
    var denom = 1 - c.varPct - m;
    if (denom <= 0.0001) return null;
    return c.fixedAmt / denom / (1 - d);
  }

  /* ================= sync ================= */
  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.value = inFmt(state[FIELDS[id]]);
    });
    var ps = $("#f-platform");
    if (ps) ps.value = state.platform;
    var cs = $("#f-category");
    if (cs) cs.value = state.category;
    var ts = $("#f-tax");
    if (ts) ts.value = state.tax;
  }

  function fillSelects() {
    var ps = $("#f-platform");
    if (ps) {
      ps.innerHTML = Object.keys(D.platforms).map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(D.platforms[k].name) + "</option>";
      }).join("");
    }
    var cs = $("#f-category");
    if (cs) {
      cs.innerHTML = D.categories.map(function (c) {
        return '<option value="' + esc(c.id) + '">' + esc(c.name) + "</option>";
      }).join("");
    }
    var ts = $("#f-tax");
    if (ts) {
      ts.innerHTML = D.taxes.map(function (x) {
        return '<option value="' + esc(x.id) + '">' + esc(x.name) + "</option>";
      }).join("");
    }
  }

  function renderPresets() {
    var grid = $("#preset-grid");
    if (!grid) return;
    var html = "";
    D.presets.forEach(function (p) {
      var locked = !p.free && !pro;
      html += '<button type="button" class="preset-chip' + (p.id === state.presetId ? " active" : "") + '" data-preset="' + esc(p.id) + '">' +
        '<span class="pc-name">' + esc(p.emoji) + " " + esc(p.name) + "</span>" +
        '<span class="pc-meta">' + esc(p.platName || platName(p.platform)) + " · " + esc(numFmt(p.price)) + " ₫" + (locked ? ' · <b class="pill pill-pro">★ Pro</b>' : "") + "</span></button>";
    });
    grid.innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { applyPreset(btn.getAttribute("data-preset")); });
    });
  }

  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  function renderProfit() {
    var c = calc(state);
    var el = $("#res-profit");
    el.textContent = fmtV(c.profit);
    el.className = "res-big " + (c.profit >= 0 ? "pos" : "neg");
    setTxt("res-profit-lbl", c.profit >= 0 ? t("res_profit_lbl") : t("res_loss_lbl"));
    setTxt("t-net-rev", fmtV(c.R));
    setTxt("t-txn", "− " + fmtV(c.txn));
    setTxt("t-commission", "− " + fmtV(c.comm) + " (" + pct(c.commPct, 2) + ")");
    setTxt("t-infra", "− " + fmtV(c.infra));
    setTxt("t-voucher", "− " + fmtV(c.voucher));
    setTxt("t-other", "− " + fmtV(c.other));
    setTxt("t-affiliate", "− " + fmtV(c.affiliate) + " (" + pct((+state.affiliate || 0) / 100, 2) + ")");
    setTxt("t-ads", "− " + fmtV(c.ads) + " (" + pct((+state.ads || 0) / 100, 2) + ")");
    setTxt("t-tax", "− " + fmtV(c.taxAmt) + " (" + pct(c.tax, 2) + ")");
    setTxt("t-cogs", "− " + fmtV(c.cogs));
    setTxt("t-pack", "− " + fmtV(c.packEff));
    setTxt("t-ship", "− " + fmtV(c.shipEff));
    setTxt("t-total", "− " + fmtV(c.costTotal));
    setTxt("t-profit", fmtV(c.profit));
    setTxt("t-margin", pct(c.margin, 1));
    setTxt("t-be", c.bePrice && isFinite(c.bePrice) ? fmtV(roundUp1000(c.bePrice)) : "—");
    setTxt("t-roas", c.roas ? c.roas.toFixed(2) : "—");
    setTxt("t-maxad", pct(c.maxAd, 1));
    setTxt("t-pread", fmtV(c.preAd));

    var adv, cls = "";
    if (c.profit < 0) { adv = tf("adv_loss", { p: fmtV(Math.abs(c.profit)) }); cls = "warn-callout"; }
    else if (c.margin < 0.10) { adv = t("adv_thin"); cls = "warn-callout"; }
    else if (c.margin < 0.20) { adv = t("adv_ok"); }
    else { adv = t("adv_good"); cls = "good"; }
    var a = $("#res-advice");
    a.innerHTML = '<div class="callout ' + cls + '">' + esc(adv) + "</div>";
  }

  function renderPrice() {
    var c = calc(state);
    var m = Math.min(0.95, Math.max(0, (+state.targetMargin || 0) / 100));
    var tp = targetPriceFor(state, c, m);
    var tpEl = $("#p-target");
    tpEl.textContent = tp ? fmtV(roundUp1000(tp)) : "—";
    var beEl = $("#p-be");
    beEl.textContent = c.bePrice && isFinite(c.bePrice) ? fmtV(roundUp1000(c.bePrice)) : "—";
    setTxt("p-fixed", fmtV(c.fixedAmt));
    setTxt("p-var", pct(c.varPct, 2));
    setTxt("p-discount", pct((+state.discount || 0) / 100, 1));
    setTxt("p-profit", tp ? fmtV(m * tp) : "—");

    var margins = [10, 15, 20, 25, 30];
    var rows = "";
    margins.forEach(function (mm, i) {
      var val = targetPriceFor(state, c, mm / 100);
      var locked = !pro && i >= 3;
      if (locked) {
        rows += '<tr class="row-locked" data-open-pro><td><strong>' + mm + '%</strong></td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
      } else {
        var p = val ? roundUp1000(val) : null;
        var pr = p ? p * (1 - (+state.discount || 0) / 100) * (mm / 100) : 0;
        rows += "<tr><td><strong>" + mm + '%</strong></td><td class="num">' + (p ? esc(fmtV(p)) : "—") + '</td><td class="num">' + (p ? esc(fmtV(pr)) : "—") + "</td></tr>";
      }
    });
    $("#p-ladder-body").innerHTML = rows;
    $$("#p-ladder-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });

    var lockedEl = $("#p-locked");
    lockedEl.innerHTML = pro ? "" : '<div class="callout warn-callout">' + esc(t("pr_locked")) + "</div>";
    var warnEl = $("#p-warn");
    warnEl.innerHTML = (!tp) ? '<div class="callout warn-callout">' + esc(t("pr_warn_impossible")) + "</div>" : "";
  }

  function renderMonth() {
    var c = calc(state);
    var unit = c.profit;
    var fixed = +state.fixedMonth || 0;
    var target = +state.targetProfit || 0;
    var od = +state.ordersDay || 0;
    var wd = Math.max(1, +state.workDays || 30);
    var unitEl = $("#m-unit");
    unitEl.textContent = fmtV(unit);
    unitEl.className = "res-big " + (unit >= 0 ? "pos" : "neg");

    var beOrders = unit > 0 ? Math.ceil(fixed / unit) : null;
    var beDay = beOrders !== null ? Math.ceil(beOrders / wd) : null;
    var tgtOrders = unit > 0 ? Math.ceil((fixed + target) / unit) : null;
    var tgtDay = tgtOrders !== null ? Math.ceil(tgtOrders / wd) : null;
    setTxt("m-be-orders", beOrders !== null ? numFmt(beOrders) : "—");
    setTxt("m-be-day", beDay !== null ? numFmt(beDay) : "—");
    setTxt("m-rev", beOrders !== null ? fmtV(beOrders * c.R) : "—");
    var curMonth = od * wd * unit - fixed;
    setTxt("m-profit", fmtV(curMonth));
    var curOrders = od * wd;
    if (beOrders !== null && curOrders > 0) {
      setTxt("m-util", pct(curOrders / beOrders, 0));
      setTxt("m-safety", pct((curOrders - beOrders) / curOrders, 1));
    } else {
      setTxt("m-util", "—"); setTxt("m-safety", "—");
    }
    setTxt("m-target-orders", tgtOrders !== null ? numFmt(tgtOrders) : "—");
    setTxt("m-target-day", tgtDay !== null ? numFmt(tgtDay) : "—");

    var scen = [["m_sc1", 0.8], ["m_sc2", 1.0], ["m_sc3", 1.2]];
    var html = "";
    scen.forEach(function (s) {
      var orders = od * s[1] * wd;
      var pf = orders * unit - fixed;
      html += "<tr><td>" + esc(t(s[0])) + " · " + esc(numFmt(od * s[1])) + "/day</td><td class=\"num\">" + esc(fmtV(pf)) + "</td></tr>";
    });
    $("#m-scen-body").innerHTML = html;

    var w = $("#m-warn");
    w.innerHTML = unit <= 0 ? '<div class="callout warn-callout">' + esc(t("m_warn_neg")) + "</div>" : "";
  }

  function renderCompare() {
    var cat = catById(state.category);
    var pids = ["shopee", "tiktok", "lazada"];
    var results = [];
    pids.forEach(function (pid) {
      var comm = cat.comm[pid];
      results.push({ pid: pid, c: calc(state, { platform: pid, commission: comm }), comm: comm });
    });
    var bestIdx = -1, bestProfit = -Infinity;
    results.forEach(function (r, i) {
      if (r.pid === "lazada" && !pro) return;
      if (r.c.profit > bestProfit) { bestProfit = r.c.profit; bestIdx = i; }
    });
    var html = "";
    results.forEach(function (r, i) {
      var locked = (r.pid === "lazada" && !pro);
      var platCell = "<strong>" + esc(platName(r.pid)) + "</strong><br><small>" + esc(pct(r.comm / 100, 2)) + " " + (LANG === "ko" ? "커미션" : (LANG === "vi" ? "hoa hồng" : "commission")) + "</small>" + (i === bestIdx ? ' <span class="pill pill-free">★ ' + esc(t("cmp_best")) + "</span>" : "");
      if (locked) {
        html += '<tr class="row-locked" data-open-pro><td>' + platCell + '</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
      } else {
        var fees = r.c.txn + r.c.comm + r.c.infra + r.c.voucher + r.c.other + r.c.affiliate + r.c.ads;
        html += "<tr><td>" + platCell + '</td><td class="num">' + esc(fmtV(fees)) + '</td><td class="num">' + esc(fmtV(r.c.taxAmt)) + '</td><td class="num"><strong>' + esc(fmtV(r.c.profit)) + '</strong></td><td class="num">' + esc(pct(r.c.margin, 1)) + "</td></tr>";
      }
    });
    $("#cmp-body").innerHTML = html;
    $$("#cmp-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    $("#cmp-locked").innerHTML = pro ? "" : '<div class="callout warn-callout">' + esc(t("cmp_locked")) + "</div>";

    var rate = taxById(state.tax).rate;
    var rev = +state.annualRev || 0;
    setTxt("x-rate", pct(rate, 2));
    setTxt("x-tax", fmtV(rev * rate));
    var c500 = rev <= 500000000
      ? '<div class="callout ' + (rate === 0 ? "good" : "ok-callout") + '">' + esc(t("tax_500_ok")) + "</div>"
      : '<div class="callout">' + esc(t("tax_500_over")) + "</div>";
    var c10 = rev <= 10000000000
      ? '<div class="callout good">' + esc(t("tax_10_ok")) + "</div>"
      : '<div class="callout warn-callout">' + esc(t("tax_10_over")) + "</div>";
    $("#x-500").innerHTML = c500;
    $("#x-10").innerHTML = c10;
  }

  function renderAll() {
    renderPresets();
    renderProfit();
    renderPrice();
    renderMonth();
    renderCompare();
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
        STR_KEYS.forEach(function (k) { if (typeof m.state[k] === "string") state[k] = m.state[k]; });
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
    return '<div class="p-head"><div><div class="p-brand">VietSellerCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var c = calc(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    var productLine = esc(state.name || t("f_preset")) + " · " + esc(platName(state.platform)) + " · " + esc(catById(state.category).name);

    if (which === "profit" || which === "all") {
      var rows = [
        ["t-net-rev", fmtV(c.R)], ["t-txn", "− " + fmtV(c.txn)], ["t-commission", "− " + fmtV(c.comm) + " (" + pct(c.commPct, 2) + ")"],
        ["t-infra", "− " + fmtV(c.infra)], ["t-voucher", "− " + fmtV(c.voucher)], ["t-other", "− " + fmtV(c.other)],
        ["t-affiliate", "− " + fmtV(c.affiliate)], ["t-ads", "− " + fmtV(c.ads)], ["t-tax", "− " + fmtV(c.taxAmt) + " (" + pct(c.tax, 2) + ")"],
        ["t-cogs", "− " + fmtV(c.cogs)], ["t-pack", "− " + fmtV(c.packEff)], ["t-ship", "− " + fmtV(c.shipEff)],
        ["t-total", "− " + fmtV(c.costTotal)], ["t-profit", fmtV(c.profit)], ["t-margin", pct(c.margin, 1)],
        ["t-be", c.bePrice && isFinite(c.bePrice) ? fmtV(roundUp1000(c.bePrice)) : "—"], ["t-roas", c.roas ? c.roas.toFixed(2) : "—"],
        ["t-maxad", pct(c.maxAd, 1)], ["t-pread", fmtV(c.preAd)]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(t(r[0]), r[1], i === 12 || i === 13); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_profit") + " — " + productLine) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(c.profit >= 0 ? t("res_profit_lbl") : t("res_loss_lbl")) + "</span><b>" + esc(fmtV(c.profit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_margin")) + "</span><b>" + esc(pct(c.margin, 1)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_breakeven_roas")) + "</span><b>" + esc(c.roas ? c.roas.toFixed(2) : "—") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "price" || which === "all") {
      var m = Math.min(0.95, Math.max(0, (+state.targetMargin || 0) / 100));
      var tp = targetPriceFor(state, c, m);
      var rows2 = "";
      [10, 15, 20, 25, 30].forEach(function (mm) {
        var val = targetPriceFor(state, c, mm / 100);
        var p = val ? roundUp1000(val) : null;
        rows2 += pRow(mm + "%", (p ? fmtV(p) : "—") + " · " + (p ? fmtV(p * (1 - (+state.discount || 0) / 100) * (mm / 100)) : "—"), false);
      });
      out += '<div class="p-sheet">' + sheetHead(t("pr_price") + " — " + productLine) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("pr_target_lbl")) + "</span><b>" + esc(tp ? fmtV(roundUp1000(tp)) : "—") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("pr_be_lbl")) + "</span><b>" + esc(c.bePrice && isFinite(c.bePrice) ? fmtV(roundUp1000(c.bePrice)) : "—") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("pr_profit_lbl")) + "</span><b>" + esc(tp ? fmtV(m * tp) : "—") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + pRow(t("pr_fixed"), fmtV(c.fixedAmt), false) + pRow(t("pr_var"), pct(c.varPct, 2), false) +
        pRow(t("pr_discount"), pct((+state.discount || 0) / 100, 1), false) + "</tbody></table>" +
        '<h2>' + esc(t("pr_ladder_title")) + '</h2><table class="p-table"><thead><tr><th>' + esc(t("pr_ladder_col_margin")) + "</th><th class='num'>" + esc(t("pr_ladder_col_price")) + " · " + esc(t("pr_ladder_col_profit")) + "</th></tr></thead><tbody>" + rows2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("pr_round")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "month" || which === "all") {
      var unit = c.profit, fixed = +state.fixedMonth || 0, target = +state.targetProfit || 0, od = +state.ordersDay || 0, wd = Math.max(1, +state.workDays || 30);
      var beOrders = unit > 0 ? Math.ceil(fixed / unit) : null;
      var tgtOrders = unit > 0 ? Math.ceil((fixed + target) / unit) : null;
      out += '<div class="p-sheet">' + sheetHead(t("pr_month") + " — " + productLine) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("m_breakeven_orders")) + "</span><b>" + esc(beOrders !== null ? numFmt(beOrders) : "—") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("m_target_orders")) + "</span><b>" + esc(tgtOrders !== null ? numFmt(tgtOrders) : "—") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("m_profit_month")) + "</span><b>" + esc(fmtV(od * wd * unit - fixed)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' +
        pRow(t("m_profit_unit"), fmtV(unit), false) + pRow(t("f_fixed_month"), fmtV(fixed), false) + pRow(t("f_target_profit"), fmtV(target), false) +
        pRow(t("f_orders_day") + " / " + t("f_workdays"), numFmt(od) + " / " + numFmt(wd), false) +
        pRow(t("m_breakeven_day"), beOrders !== null ? numFmt(Math.ceil(beOrders / wd)) : "—", false) +
        pRow(t("m_revenue_needed"), beOrders !== null ? fmtV(beOrders * c.R) : "—", false) +
        pRow(t("m_target_day"), tgtOrders !== null ? numFmt(Math.ceil(tgtOrders / wd)) : "—", false) +
        "</tbody></table><p class='p-note'>" + esc(t("m_note")) + "</p>" + wm + "</div>";
    }
    if (which === "compare" || which === "all") {
      var cat = catById(state.category);
      var rows3 = "";
      ["shopee", "tiktok", "lazada"].forEach(function (pid) {
        var cc = calc(state, { platform: pid, commission: cat.comm[pid] });
        rows3 += "<tr><td>" + esc(platName(pid)) + " · " + esc(pct(cat.comm[pid] / 100, 2)) + "</td><td class='num'>" + esc(fmtV(cc.txn + cc.comm + cc.infra + cc.voucher + cc.other + cc.affiliate + cc.ads)) + "</td><td class='num'>" + esc(fmtV(cc.taxAmt)) + "</td><td class='num'>" + esc(fmtV(cc.profit)) + "</td><td class='num'>" + esc(pct(cc.margin, 1)) + "</td></tr>";
      });
      var rate = taxById(state.tax).rate, rev = +state.annualRev || 0;
      out += '<div class="p-sheet">' + sheetHead(t("pr_compare") + " — " + productLine) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("tax_rate_used")) + "</span><b>" + esc(pct(rate, 2)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("tax_annual")) + "</span><b>" + esc(fmtV(rev * rate)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>' + esc(t("cmp_col_platform")) + "</th><th class='num'>" + esc(t("cmp_col_fee")) + "</th><th class='num'>" + esc(t("cmp_col_tax")) + "</th><th class='num'>" + esc(t("cmp_col_profit")) + "</th><th class='num'>" + esc(t("cmp_col_margin")) + "</th></tr></thead><tbody>" + rows3 + "</tbody></table>" +
        "<p class='p-note'>" + esc(t("cmp_note")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var c = calc(state);
    var productLine = (state.name || t("f_preset")) + " · " + platName(state.platform) + " · " + catById(state.category).name;
    var summary = [
      ["VietSellerCalc — " + productLine],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_price"), [state.price, "n"]], [t("r_net_rev"), [c.R, "n"]],
      [t("r_cost_total"), [c.costTotal, "n"]], [t("r_profit"), [c.profit, "n"]], [t("r_margin"), [c.margin * 100, "n"]],
      [t("r_breakeven_price"), [isFinite(c.bePrice) ? roundUp1000(c.bePrice) : 0, "n"]], [t("r_breakeven_roas"), [c.roas || 0, "n"]],
      [t("r_max_ad"), [c.maxAd * 100, "n"]], [t("r_pre_ad"), [c.preAd, "n"]],
      [t("f_platform"), platName(state.platform)], [t("f_category"), catById(state.category).name],
      [t("f_tax"), taxById(state.tax).name]
    ];
    var profit = [
      ["VietSellerCalc — " + t("pr_profit")],
      [t("r_net_rev"), [c.R, "n"]], [t("r_txn"), [c.txn, "n"]], [t("r_commission"), [c.comm, "n"]],
      [t("r_infra"), [c.infra, "n"]], [t("r_voucher"), [c.voucher, "n"]], [t("r_other"), [c.other, "n"]],
      [t("r_affiliate"), [c.affiliate, "n"]], [t("r_ads"), [c.ads, "n"]], [t("r_tax"), [c.taxAmt, "n"]],
      [t("r_cogs"), [c.cogs, "n"]], [t("r_packaging_eff"), [c.packEff, "n"]], [t("r_shipping_eff"), [c.shipEff, "n"]],
      [t("r_cost_total"), [c.costTotal, "n"]], [t("r_profit"), [c.profit, "n"]], [t("r_margin"), [c.margin * 100, "n"]]
    ];
    var price = [
      ["VietSellerCalc — " + t("pr_price")],
      [t("f_target_margin"), [state.targetMargin, "n"]], [t("pr_fixed"), [c.fixedAmt, "n"]], [t("pr_var"), [c.varPct * 100, "n"]],
      [t("pr_discount"), [state.discount, "n"]],
      [t("pr_be_lbl"), [isFinite(c.bePrice) ? roundUp1000(c.bePrice) : "", "n"]]
    ];
    [10, 15, 20, 25, 30].forEach(function (mm) {
      var val = targetPriceFor(state, c, mm / 100);
      var p = val ? roundUp1000(val) : null;
      price.push([mm + "% " + t("pr_ladder_col_price"), [p || 0, "n"], [p ? p * (1 - (+state.discount || 0) / 100) * (mm / 100) : 0, "n"]]);
    });
    var unit = c.profit, fixed = +state.fixedMonth || 0, target = +state.targetProfit || 0, od = +state.ordersDay || 0, wd = Math.max(1, +state.workDays || 30);
    var beOrders = unit > 0 ? Math.ceil(fixed / unit) : null;
    var tgtOrders = unit > 0 ? Math.ceil((fixed + target) / unit) : null;
    var month = [
      ["VietSellerCalc — " + t("pr_month")],
      [t("m_profit_unit"), [unit, "n"]], [t("f_fixed_month"), [fixed, "n"]], [t("f_target_profit"), [target, "n"]],
      [t("f_orders_day"), [od, "n"]], [t("f_workdays"), [wd, "n"]],
      [t("m_breakeven_orders"), [beOrders || 0, "n"]], [t("m_breakeven_day"), [beOrders ? Math.ceil(beOrders / wd) : 0, "n"]],
      [t("m_revenue_needed"), [beOrders ? beOrders * c.R : 0, "n"]], [t("m_profit_month"), [od * wd * unit - fixed, "n"]],
      [t("m_target_orders"), [tgtOrders || 0, "n"]], [t("m_target_day"), [tgtOrders ? Math.ceil(tgtOrders / wd) : 0, "n"]],
      [], ["Scenario", t("m_profit_month")]
    ];
    [["m_sc1", 0.8], ["m_sc2", 1.0], ["m_sc3", 1.2]].forEach(function (s) {
      month.push([t(s[0]) + " · " + (od * s[1]) + "/day", [od * s[1] * wd * unit - fixed, "n"]]);
    });
    var cat = catById(state.category);
    var compare = [
      ["VietSellerCalc — " + t("pr_compare")],
      [t("cmp_col_platform"), t("cmp_col_fee"), t("cmp_col_tax"), t("cmp_col_profit"), t("cmp_col_margin")]
    ];
    ["shopee", "tiktok", "lazada"].forEach(function (pid) {
      var cc = calc(state, { platform: pid, commission: cat.comm[pid] });
      compare.push([platName(pid) + " (" + cat.comm[pid] + "%)", [cc.txn + cc.comm + cc.infra + cc.voucher + cc.other + cc.affiliate + cc.ads, "n"], [cc.taxAmt, "n"], [cc.profit, "n"], [cc.margin * 100, "n"]]);
    });
    compare.push([]);
    compare.push([t("tax_box_title")]);
    compare.push([t("f_annual_rev"), [state.annualRev, "n"]]);
    compare.push([t("tax_rate_used"), [taxById(state.tax).rate * 100, "n"]]);
    compare.push([t("tax_annual"), [(+state.annualRev || 0) * taxById(state.tax).rate, "n"]]);
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Order_Profit", profit) + sheet("Price_Target", price) +
      sheet("Monthly_Target", month) + sheet("Compare_Fees", compare) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "VietSellerCalc_" + state.platform + "_" + Math.round(state.price / 1000) + "k_" + LANG + ".xls";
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
    var c = calc(state);
    var lines = [];
    lines.push("VietSellerCalc — " + platName(state.platform) + " · " + catById(state.category).name + " (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("f_price") + ": " + fmtV(state.price) + (state.discount > 0 ? " (−" + state.discount + "%)" : ""));
    lines.push(t("r_net_rev") + ": " + fmtV(c.R));
    lines.push(t("r_txn") + " " + fmtV(c.txn) + " · " + t("r_commission") + " " + fmtV(c.comm) + " · " + t("r_infra") + " " + fmtV(c.infra));
    lines.push(t("r_affiliate") + " " + fmtV(c.affiliate) + " · " + t("r_ads") + " " + fmtV(c.ads) + " · " + t("r_tax") + " " + fmtV(c.taxAmt));
    lines.push(t("r_cost_total") + ": " + fmtV(c.costTotal));
    lines.push((c.profit >= 0 ? t("res_profit_lbl") : t("res_loss_lbl")) + ": " + fmtV(c.profit) + " (" + pct(c.margin, 1) + ")");
    lines.push(t("r_breakeven_price") + ": " + (isFinite(c.bePrice) ? fmtV(roundUp1000(c.bePrice)) : "—") + " · " + t("r_breakeven_roas") + ": " + (c.roas ? c.roas.toFixed(2) : "—"));
    if (activeTab === "price") {
      var m = Math.min(0.95, Math.max(0, (+state.targetMargin || 0) / 100));
      var tp = targetPriceFor(state, c, m);
      lines.push(t("pr_target_lbl") + ": " + (tp ? fmtV(roundUp1000(tp)) : "—") + " (" + state.targetMargin + "%)");
    } else if (activeTab === "month") {
      var unit = c.profit, fixed = +state.fixedMonth || 0;
      lines.push(t("m_breakeven_orders") + ": " + (unit > 0 ? numFmt(Math.ceil(fixed / unit)) : "—"));
    } else if (activeTab === "compare") {
      var cat = catById(state.category);
      ["shopee", "tiktok", "lazada"].forEach(function (pid) {
        var cc = calc(state, { platform: pid, commission: cat.comm[pid] });
        lines.push(platName(pid) + ": " + fmtV(cc.profit) + " (" + pct(cc.margin, 1) + ")");
      });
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
  function onFieldChange(id) {
    var k = FIELDS[id];
    var el = document.getElementById(id);
    if (!el || !k) return;
    state[k] = Math.max(0, parseNum(el.value));
    saveState();
    Object.keys(FIELDS).forEach(function (oid) {
      if (oid === id) return;
      if (FIELDS[oid] !== k) return;
      var oe = document.getElementById(oid);
      if (!oe || oe === document.activeElement) return;
      oe.value = inFmt(state[k]);
    });
    renderAll();
  }

  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", function () { onFieldChange(id); });
      el.addEventListener("change", function () { onFieldChange(id); });
    });
    var ps = $("#f-platform");
    if (ps) ps.addEventListener("change", function () {
      state.platform = ps.value;
      state.commissionPct = catById(state.category).comm[state.platform];
      saveState(); syncInputs(); renderAll();
    });
    var cs = $("#f-category");
    if (cs) cs.addEventListener("change", function () {
      state.category = cs.value;
      state.commissionPct = catById(state.category).comm[state.platform];
      saveState(); syncInputs(); renderAll();
    });
    var ts = $("#f-tax");
    if (ts) ts.addEventListener("change", function () {
      state.tax = ts.value;
      saveState(); renderAll();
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
      var st = { presetId: state.presetId };
      NUM_KEYS.concat(STR_KEYS).forEach(function (k) { st[k] = state[k]; });
      arr.unshift({
        name: name,
        meta: fmtV(state.price) + " · " + platName(state.platform) + " · " + new Date().toLocaleDateString("en-GB"),
        state: st
      });
      setScenarios(arr.slice(0, 40));
      $("#tpl-name").value = "";
      renderScenarios();
      toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  fillSelects();
  if (!loadState()) { saveState(); }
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
