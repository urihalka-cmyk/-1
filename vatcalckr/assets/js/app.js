/* VATCalcKR — Korea VAT final return calculator (2026 second period · due 25 Jan 2027) */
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

  var SKEY = "vc_state_v1", PKEY = "vc_pro_key", TKEY = "vc_scenarios_v1", THKEY = "vc_theme";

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
  var activeTab = "gen";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  function fmtW(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var neg = v < 0; v = Math.abs(v);
    var s = LANG === "ko" ? v.toLocaleString("en-US") + "원" : "₩" + v.toLocaleString("en-US");
    return (neg ? "− " : "") + s;
  }
  function numFmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }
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
  function inFmt(v) {
    if (v === 0 || v === "0") return "0";
    if (!v) return "";
    return String(v);
  }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /* ================= data lookups ================= */
  function industryById(id) {
    for (var i = 0; i < D.industries.length; i++) if (D.industries[i].id === id) return D.industries[i];
    return D.industries[0];
  }
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return D.presets[0];
  }

  /* ================= state ================= */
  var NUM_KEYS = ["gSalesInv", "gSalesCard", "gSalesZero", "gSalesExempt", "gPurchTax", "gPurchOther",
    "gEtaxCount", "gPrepaid", "gCardPrev", "sSupply", "sPurchase", "sCard", "sEtaxCount", "sPrepaid",
    "sCardPrev", "cPrevSales", "cCardSales", "cPrevCredit", "pTax", "pDays", "aLastTax"];
  var STR_KEYS = ["presetId", "sIndustry", "cType", "pType", "pVoluntary"];
  var BOOL_KEYS = ["gEligible", "gOver1B", "sEligible", "cEligible"];
  var FIELDS = {
    "g-salesinv": "gSalesInv", "g-salescard": "gSalesCard", "g-saleszero": "gSalesZero", "g-salesexempt": "gSalesExempt",
    "g-purchtax": "gPurchTax", "g-purchother": "gPurchOther", "g-etaxcount": "gEtaxCount", "g-prepaid": "gPrepaid",
    "g-cardprev": "gCardPrev", "s-supply": "sSupply", "s-purchase": "sPurchase", "s-card": "sCard",
    "s-etaxcount": "sEtaxCount", "s-prepaid": "sPrepaid", "s-cardprev": "sCardPrev",
    "c-prevsales": "cPrevSales", "c-cardsales": "cCardSales", "c-prevcredit": "cPrevCredit",
    "p-tax": "pTax", "p-days": "pDays", "a-lasttax": "aLastTax"
  };
  var SELECTS = { "s-industry": "sIndustry", "c-type": "cType", "p-type": "pType", "p-vol": "pVoluntary" };
  var CHECKS = { "g-eligible": "gEligible", "g-over1b": "gOver1B", "s-eligible": "sEligible", "c-eligible": "cEligible" };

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

  /* ================= core math ================= */
  function calcGeneral(st) {
    var vat = R.vat;
    var cardSupply = st.gSalesCard / (1 + vat);
    var taxableSupply = st.gSalesInv + cardSupply;
    var outputTax = taxableSupply * vat;
    var inputTax = st.gPurchTax + st.gPurchOther;
    var netTax = outputTax - inputTax;
    var allow = Math.max(0, netTax);
    var cardOk = st.gEligible && !st.gOver1B;
    var capRemain = Math.max(0, R.cardCap - st.gCardPrev);
    var cardGross = st.gSalesCard * R.cardRate;
    var cardCredit = cardOk ? Math.min(cardGross, capRemain, allow) : 0;
    var cardLimited = cardOk && cardCredit < cardGross;
    var etaxGross = st.gEtaxCount * R.etaxPer;
    var etaxCredit = Math.min(etaxGross, R.etaxCap, Math.max(0, allow - cardCredit));
    var etaxLimited = etaxCredit < etaxGross;
    var credits = cardCredit + etaxCredit;
    var afterCredit = netTax > 0 ? netTax - credits : netTax;
    var final = afterCredit - st.gPrepaid;
    var totalSupply = st.gSalesInv + cardSupply + st.gSalesZero + st.gSalesExempt;
    var effRate = totalSupply > 0 ? final / totalSupply : 0;
    return {
      cardSupply: cardSupply, taxableSupply: taxableSupply, outputTax: outputTax, inputTax: inputTax,
      netTax: netTax, cardOk: cardOk, capRemain: capRemain, cardGross: cardGross, cardCredit: cardCredit,
      cardLimited: cardLimited, etaxGross: etaxGross, etaxCredit: etaxCredit, etaxLimited: etaxLimited,
      credits: credits, afterCredit: afterCredit, final: final, totalSupply: totalSupply, effRate: effRate
    };
  }

  function calcSimplified(st) {
    var ind = industryById(st.sIndustry);
    var gross = st.sSupply * (ind.rate / 100) * R.vat;
    var purchCredit = st.sPurchase * R.simplifiedInput;
    var exempt = st.sSupply < R.simplifiedExempt;
    var capRemain = Math.max(0, R.cardCap - st.sCardPrev);
    var cardGross = st.sCard * R.cardRate;
    var cardCredit = st.sEligible ? Math.min(cardGross, capRemain, Math.max(0, gross)) : 0;
    var cardLimited = st.sEligible && cardCredit < cardGross;
    var etaxGross = st.sEtaxCount * R.etaxPer;
    var etaxCredit = Math.min(etaxGross, R.etaxCap, Math.max(0, gross - cardCredit));
    var etaxLimited = etaxCredit < etaxGross;
    var credits = purchCredit + cardCredit + etaxCredit;
    var afterCredit = Math.max(0, gross - credits);
    var final = exempt ? 0 : afterCredit - st.sPrepaid;
    return {
      industry: ind, gross: gross, purchCredit: purchCredit, exempt: exempt, capRemain: capRemain,
      cardGross: cardGross, cardCredit: cardCredit, cardLimited: cardLimited, etaxCredit: etaxCredit,
      etaxLimited: etaxLimited, credits: credits, afterCredit: afterCredit, final: final
    };
  }

  function calcCard(st) {
    var salesOk = st.cPrevSales <= R.cardSalesLimit;
    var eligible = st.cEligible && salesOk;
    var capRemain = Math.max(0, R.cardCap - st.cPrevCredit);
    var gross = st.cCardSales * R.cardRate;
    var credit = eligible ? Math.min(gross, capRemain) : 0;
    var capLost = eligible && gross > capRemain ? gross - capRemain : 0;
    var prefExtra = st.cCardSales * (R.cardRate - R.cardRateBase);
    var baseCredit = Math.min(st.cCardSales * R.cardRateBase, R.cardCapBase);
    return {
      eligible: eligible, salesOk: salesOk, capRemain: capRemain, gross: gross, credit: credit,
      capLost: capLost, prefExtra: prefExtra, baseCredit: baseCredit
    };
  }

  function calcPenalty(st) {
    var tax = st.pTax;
    var disc = R.voluntary[st.pVoluntary] || 0;
    var main = 0;
    if (st.pType === "nofile") main = tax * R.penaltyNoFile * (1 - disc);
    else if (st.pType === "under") main = tax * R.penaltyUnder * (1 - disc);
    var late = tax * R.penaltyLate * st.pDays;
    return { main: main, late: late, total: main + late };
  }

  function calcPrepaid(st) {
    var raw = st.aLastTax * R.prepaidRate;
    var billed = raw < R.prepaidMin ? 0 : Math.floor(raw);
    var jan = st.aLastTax - billed;
    return { raw: raw, billed: billed, jan: jan };
  }

  function calcCompare(st) {
    var ind = industryById(st.sIndustry);
    var cardSupply = st.gSalesCard / (1 + R.vat);
    var genSupply = st.gSalesInv + cardSupply;
    var inputRatio = genSupply > 0 ? (st.gPurchTax + st.gPurchOther) / (genSupply * R.vat) : 0;
    var cardRatio = genSupply > 0 ? (st.gSalesCard / genSupply) : 0;
    var purchRatio = st.sSupply > 0 ? st.sPurchase / st.sSupply : 0;
    var levels = [40000000, 60000000, 80000000, 94545454];
    var rows = [];
    levels.forEach(function (X) {
      var out = X * R.vat;
      var inp = out * inputRatio;
      var cardPay = X * cardRatio;
      var genCredit = (st.gEligible && !st.gOver1B) ? Math.min(cardPay * R.cardRate, R.cardCap) : 0;
      var gen = Math.max(0, out - inp - genCredit);
      var sup = X * (1 + R.vat);
      var simGross = sup * (ind.rate / 100) * R.vat;
      var simPurch = sup * purchRatio * R.simplifiedInput;
      var simCard = st.sEligible ? Math.min(cardPay * R.cardRate, R.cardCap, Math.max(0, simGross)) : 0;
      var sim = Math.max(0, simGross - simPurch - simCard);
      rows.push({ x: X, gen: gen, sim: sim, diff: sim - gen });
    });
    return rows;
  }

  function todayUTC() {
    var d = new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function daysTo(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return null;
    var ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Math.round((ms - todayUTC()) / 86400000);
  }
  function dday(iso) {
    var d = daysTo(iso);
    if (d === null) return "—";
    if (d > 0) return "D-" + d;
    if (d === 0) return "D-DAY";
    return "D+" + (-d);
  }

  /* ================= tables / presets ================= */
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

  function renderStaticTables() {
    var ib = $("#ind-body");
    if (ib) {
      ib.innerHTML = D.industries.map(function (i) {
        var eff = (i.rate / 10).toFixed(1) + "%";
        return "<tr><td><strong>" + esc(i.name) + '</strong></td><td class="num">' + i.rate + '%</td><td class="num">' + eff + "</td></tr>";
      }).join("");
    }
    var sb = $("#sched-body");
    if (sb) {
      sb.innerHTML = UI.sched_rows.map(function (r) {
        return "<tr><td><strong>" + esc(r[0]) + "</strong></td><td>" + esc(r[1]) + "</td></tr>";
      }).join("");
    }
    var ctb = $("#ct-body");
    if (ctb) {
      var levels = [20000000, 50000000, 100000000, 300000000, 500000000, 1000000000];
      ctb.innerHTML = levels.map(function (x) {
        var c13 = Math.min(x * R.cardRate, R.cardCap);
        var c1 = Math.min(x * R.cardRateBase, R.cardCapBase);
        return "<tr><td>" + esc(fmtW(x)) + '</td><td class="num">' + esc(fmtW(c13)) + '</td><td class="num">' + esc(fmtW(c1)) + "</td></tr>";
      }).join("");
    }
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
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.checked = !!state[CHECKS[id]];
    });
  }

  /* ================= renders ================= */
  function renderGeneral() {
    var g = calcGeneral(state);
    var el = $("#res-gen");
    el.textContent = fmtW(g.final);
    el.className = "res-big " + (g.final <= 0 ? "pos" : "neg");
    setTxt("g-salestax", fmtW(g.outputTax));
    setTxt("g-purch", fmtW(g.inputTax));
    setTxt("g-diff", fmtW(g.netTax));
    setTxt("g-cardcredit", "− " + fmtW(g.cardCredit));
    setTxt("g-etaxcredit", "− " + fmtW(g.etaxCredit));
    setTxt("g-credittotal", "− " + fmtW(g.credits));
    setTxt("g-aftercredit", fmtW(g.afterCredit));
    setTxt("g-prepaidrow", "− " + fmtW(state.gPrepaid));
    setTxt("g-final", fmtW(g.final));
    setTxt("g-cardsupply", fmtW(g.cardSupply));
    setTxt("g-effrate", pctFmt(g.effRate, 2));

    var msg = "";
    var cls = "good";
    if (g.inputTax > g.outputTax) { msg = tf("adv_gen_refund", fmtW(Math.abs(g.final))); cls = "ok-callout"; }
    else if (g.final < 0) { msg = tf("adv_gen_prepaid_over", fmtW(-g.final)); cls = "ok-callout"; }
    else { msg = tf("adv_gen_ok", fmtW(g.final)); cls = "good"; }
    if (!g.cardOk) msg += " " + t("adv_gen_card_zero");
    else if (g.cardLimited) msg += " " + tf("adv_gen_card_capped", fmtW(g.cardCredit));
    if (g.etaxLimited && g.etaxGross > 0) msg += " " + t("adv_gen_etax_limit");
    var adv = $("#gen-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + cls + '">' + esc(msg) + "</div>";

    var cb = $("#cmp-body");
    if (cb) {
      var body = "";
      if (!pro) {
        body = '<tr class="row-locked" data-open-pro><td>1 – 4</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
      } else {
        calcCompare(state).forEach(function (r) {
          body += "<tr><td>" + esc(fmtW(r.x)) + '</td><td class="num">' + esc(fmtW(r.gen)) + '</td><td class="num">' + esc(fmtW(r.sim)) +
            '</td><td class="num"><strong>' + esc(fmtW(r.diff)) + "</strong></td></tr>";
        });
      }
      cb.innerHTML = body;
      $$("#cmp-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
    var cl = $("#cmp-locked");
    if (cl) cl.innerHTML = pro ? "" : '<div class="callout warn-callout" style="margin-top:8px">' + esc(t("cmp_locked")) + "</div>";
  }

  function renderSimplified() {
    var s = calcSimplified(state);
    var el = $("#res-sim");
    el.textContent = fmtW(s.final);
    el.className = "res-big " + (s.final < 0 ? "pos" : "neg");
    setTxt("s-base", fmtW(state.sSupply));
    setTxt("s-rate", s.industry.rate + "%");
    setTxt("s-taxgross", fmtW(s.gross));
    setTxt("s-purchcredit", "− " + fmtW(s.purchCredit));
    setTxt("s-cardcredit", "− " + fmtW(s.cardCredit));
    setTxt("s-etaxcredit", "− " + fmtW(s.etaxCredit));
    setTxt("s-credittotal", "− " + fmtW(s.credits));
    setTxt("s-aftercredit", fmtW(s.afterCredit));
    setTxt("s-prepaidrow", "− " + fmtW(state.sPrepaid));
    setTxt("s-final", fmtW(s.final));
    setTxt("s-exempt", s.exempt ? "✓ " + t("r_s_exempt") : "—");

    var msg, cls = "good";
    if (s.exempt) { msg = t("adv_sim_exempt"); cls = "ok-callout"; }
    else if (s.final < 0) { msg = t("adv_sim_prepaid_over"); cls = "ok-callout"; }
    else { msg = tf("adv_sim_ok", fmtW(s.final)); }
    if (s.credits > s.gross && s.gross > 0) msg += " " + t("adv_sim_norefund");
    msg += " " + (state.sSupply >= R.etaxInvoiceLimit || s.exempt ? t("adv_sim_etax") : t("adv_sim_noetax"));
    if (s.etaxLimited && s.etaxCredit > 0) msg += " " + t("adv_sim_etaxlimit");
    var adv = $("#sim-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + cls + '">' + esc(msg) + "</div>";
  }

  function renderCard() {
    var c = calcCard(state);
    var el = $("#res-card");
    el.textContent = fmtW(c.credit);
    el.className = "res-big " + (c.credit > 0 ? "pos" : "neg");
    setTxt("c-rate", pctFmt(R.cardRate, 1));
    setTxt("c-cap", fmtW(R.cardCap));
    setTxt("c-gross", fmtW(c.gross));
    setTxt("c-remaincap", fmtW(c.capRemain));
    setTxt("c-credit", fmtW(c.credit));
    setTxt("c-caplost", fmtW(c.capLost));
    setTxt("c-prefextra", "+ " + fmtW(c.prefExtra));
    setTxt("c-basecredit", fmtW(c.baseCredit));
    setTxt("c-eligible-row", c.eligible ? "✓" : "✕");

    var msg, cls = "good";
    if (!state.cEligible) { msg = t("adv_card_ineligible_industry"); cls = "warn-callout"; }
    else if (!c.salesOk) { msg = t("adv_card_ineligible_sales"); cls = "warn-callout"; }
    else {
      msg = tf("adv_card_ok", fmtW(c.credit));
      if (c.capLost > 0) msg += " " + tf("adv_card_cap", fmtW(c.capLost));
    }
    var adv = $("#card-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + cls + '">' + esc(msg) + "</div>";
  }

  function renderDeadline() {
    setTxt("cd-final", dday(D.deadlines.final2026));
    setTxt("cd-p1", dday(D.deadlines.p1_2027));
    setTxt("cd-final1", dday(D.deadlines.final1_2027));
    setTxt("cd-until", dday(D.deadlines.creditUntil));
    var p = calcPenalty(state);
    setTxt("res-pen", fmtW(p.total));
    setTxt("p-main", fmtW(p.main));
    setTxt("p-late", fmtW(p.late));
    setTxt("p-total", fmtW(p.total));
    var key = state.pType === "nofile" ? "adv_pen_nofile" : (state.pType === "under" ? "adv_pen_under" : "adv_pen_late");
    var adv = $("#pen-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + (state.pType === "late" ? "good" : "warn-callout") + '">' + esc(t(key)) + "</div>";
    var pr = calcPrepaid(state);
    setTxt("a-prepaid", fmtW(pr.billed));
    setTxt("a-jan", fmtW(pr.jan));
  }

  function renderAll() {
    syncInputs();
    renderPresets();
    renderGeneral();
    renderSimplified();
    renderCard();
    renderDeadline();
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
    return '<div class="p-head"><div><div class="p-brand">VATCalcKR</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₩ · KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcGeneral(state), s = calcSimplified(state), c = calcCard(state), p = calcPenalty(state), pr = calcPrepaid(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "gen" || which === "all") {
      var rows = [
        [t("r_g_salestax"), fmtW(g.outputTax)], [t("r_g_purch"), fmtW(g.inputTax)], [t("r_g_diff"), fmtW(g.netTax)],
        [t("r_g_cardcredit"), "− " + fmtW(g.cardCredit)], [t("r_g_etaxcredit"), "− " + fmtW(g.etaxCredit)],
        [t("r_g_credittotal"), "− " + fmtW(g.credits)], [t("r_g_aftercredit"), fmtW(g.afterCredit)],
        [t("r_g_prepaid"), "− " + fmtW(state.gPrepaid)], [t("r_g_final"), fmtW(g.final)],
        [t("r_g_cardsupply"), fmtW(g.cardSupply)], [t("r_g_effectiverate"), pctFmt(g.effRate, 2)]
      ];
      var body = "";
      rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 2 || i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_gen")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_gen_lbl")) + "</span><b>" + esc(fmtW(g.final)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_g_diff")) + "</span><b>" + esc(fmtW(g.netTax)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_g_credittotal")) + "</span><b>" + esc(fmtW(g.credits)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sim" || which === "all") {
      var rows2 = [
        [t("r_s_base"), fmtW(state.sSupply)], [t("r_s_rate"), s.industry.rate + "%"], [t("r_s_taxgross"), fmtW(s.gross)],
        [t("r_s_purchcredit"), "− " + fmtW(s.purchCredit)], [t("r_s_cardcredit"), "− " + fmtW(s.cardCredit)],
        [t("r_s_etaxcredit"), "− " + fmtW(s.etaxCredit)], [t("r_s_credittotal"), "− " + fmtW(s.credits)],
        [t("r_s_aftercredit"), fmtW(s.afterCredit)], [t("r_s_prepaid"), "− " + fmtW(state.sPrepaid)],
        [t("r_s_final"), fmtW(s.final)], [t("r_s_exempt"), s.exempt ? "✓" : "—"]
      ];
      var b2 = "";
      rows2.forEach(function (x, i) { b2 += pRow(x[0], x[1], i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sim") + " — " + s.industry.name) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_sim_lbl")) + "</span><b>" + esc(fmtW(s.final)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_s_taxgross")) + "</span><b>" + esc(fmtW(s.gross)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_s_credittotal")) + "</span><b>" + esc(fmtW(s.credits)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "card" || which === "all") {
      var rows3 = [
        [t("r_c_rate"), pctFmt(R.cardRate, 1)], [t("r_c_cap"), fmtW(R.cardCap)], [t("r_c_gross"), fmtW(c.gross)],
        [t("r_c_remaincap"), fmtW(c.capRemain)], [t("r_c_credit"), fmtW(c.credit)], [t("r_c_caplost"), fmtW(c.capLost)],
        [t("r_c_prefextra"), "+ " + fmtW(c.prefExtra)], [t("r_c_basecredit"), fmtW(c.baseCredit)],
        [t("r_c_eligible"), c.eligible ? "✓" : "✕"]
      ];
      var b3 = "";
      rows3.forEach(function (x, i) { b3 += pRow(x[0], x[1], i === 4); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_card")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_card_lbl")) + "</span><b>" + esc(fmtW(c.credit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_c_cap")) + "</span><b>" + esc(fmtW(R.cardCap)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("ct_note")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "deadline" || which === "all") {
      var rows4 = [
        [t("cd_final"), dday(D.deadlines.final2026)], [t("cd_p1"), dday(D.deadlines.p1_2027)],
        [t("cd_final1"), dday(D.deadlines.final1_2027)], [t("cd_until"), dday(D.deadlines.creditUntil)],
        [t("r_p_main"), fmtW(p.main)], [t("r_p_late"), fmtW(p.late)], [t("r_p_total"), fmtW(p.total)],
        [t("r_a_prepaid"), fmtW(pr.billed)], [t("r_a_jan"), fmtW(pr.jan)]
      ];
      var b4 = "";
      rows4.forEach(function (x, i) { b4 += pRow(x[0], x[1], i === 6); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_deadline")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_pen_lbl")) + "</span><b>" + esc(fmtW(p.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("cd_final")) + "</span><b>" + esc(dday(D.deadlines.final2026)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b4 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var g = calcGeneral(state), s = calcSimplified(state), c = calcCard(state), p = calcPenalty(state), pr = calcPrepaid(state);
    var summary = [
      ["VATCalcKR — 2026 second-period VAT final return (due 25 Jan 2027)"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("res_gen_lbl"), [Math.round(g.final), "n"]],
      [t("r_g_salestax"), [Math.round(g.outputTax), "n"]],
      [t("r_g_purch"), [Math.round(g.inputTax), "n"]],
      [t("r_g_credittotal"), [Math.round(g.credits), "n"]],
      [t("r_g_prepaid"), [Math.round(state.gPrepaid), "n"]],
      [t("res_sim_lbl"), [Math.round(s.final), "n"]],
      [t("r_s_taxgross"), [Math.round(s.gross), "n"]],
      [t("res_card_lbl"), [Math.round(c.credit), "n"]],
      [t("res_pen_lbl"), [Math.round(p.total), "n"]],
      [t("cd_final"), dday(D.deadlines.final2026)]
    ];
    var gen = [
      ["VATCalcKR — " + t("pr_gen")],
      [t("f_g_salesinv"), [state.gSalesInv, "n"]], [t("f_g_salescard"), [state.gSalesCard, "n"]],
      [t("f_g_saleszero"), [state.gSalesZero, "n"]], [t("f_g_salesexempt"), [state.gSalesExempt, "n"]],
      [t("f_g_purchtax"), [state.gPurchTax, "n"]], [t("f_g_purchother"), [state.gPurchOther, "n"]],
      [t("f_g_etaxcount"), [state.gEtaxCount, "n"]], [t("f_g_prepaid"), [state.gPrepaid, "n"]],
      [t("f_g_cardprev"), [state.gCardPrev, "n"]], [t("f_g_eligible"), state.gEligible ? "Y" : "N"],
      [t("f_g_over1b"), state.gOver1B ? "Y" : "N"],
      [t("r_g_cardsupply"), [Math.round(g.cardSupply), "n"]], [t("r_g_salestax"), [Math.round(g.outputTax), "n"]],
      [t("r_g_purch"), [Math.round(g.inputTax), "n"]], [t("r_g_diff"), [Math.round(g.netTax), "n"]],
      [t("r_g_cardcredit"), [Math.round(g.cardCredit), "n"]], [t("r_g_etaxcredit"), [Math.round(g.etaxCredit), "n"]],
      [t("r_g_credittotal"), [Math.round(g.credits), "n"]], [t("r_g_aftercredit"), [Math.round(g.afterCredit), "n"]],
      [t("r_g_prepaid"), [Math.round(state.gPrepaid), "n"]], [t("r_g_final"), [Math.round(g.final), "n"]],
      [t("r_g_effectiverate"), [Math.round(g.effRate * 10000) / 100, "n"]]
    ];
    var sim = [
      ["VATCalcKR — " + t("pr_sim")],
      [t("f_s_industry"), s.industry.name + " (" + s.industry.rate + "%)"],
      [t("f_s_supply"), [state.sSupply, "n"]], [t("f_s_purchase"), [state.sPurchase, "n"]],
      [t("f_s_card"), [state.sCard, "n"]], [t("f_s_etaxcount"), [state.sEtaxCount, "n"]],
      [t("f_s_prepaid"), [state.sPrepaid, "n"]], [t("f_s_cardprev"), [state.sCardPrev, "n"]],
      [t("f_s_eligible"), state.sEligible ? "Y" : "N"],
      [t("r_s_rate"), [s.industry.rate, "n"]], [t("r_s_taxgross"), [Math.round(s.gross), "n"]],
      [t("r_s_purchcredit"), [Math.round(s.purchCredit), "n"]], [t("r_s_cardcredit"), [Math.round(s.cardCredit), "n"]],
      [t("r_s_etaxcredit"), [Math.round(s.etaxCredit), "n"]], [t("r_s_credittotal"), [Math.round(s.credits), "n"]],
      [t("r_s_aftercredit"), [Math.round(s.afterCredit), "n"]], [t("r_s_prepaid"), [Math.round(state.sPrepaid), "n"]],
      [t("r_s_final"), [Math.round(s.final), "n"]], [t("r_s_exempt"), s.exempt ? "Y" : "N"]
    ];
    var card = [
      ["VATCalcKR — " + t("pr_card")],
      [t("f_c_type"), state.cType === "simplified" ? t("opt_c_simplified") : t("opt_c_general")],
      [t("f_c_eligible"), state.cEligible ? "Y" : "N"], [t("f_c_prevsales"), [state.cPrevSales, "n"]],
      [t("f_c_cardsales"), [state.cCardSales, "n"]], [t("f_c_prevcredit"), [state.cPrevCredit, "n"]],
      [t("r_c_rate"), [R.cardRate * 100, "n"]], [t("r_c_cap"), [R.cardCap, "n"]],
      [t("r_c_gross"), [Math.round(c.gross), "n"]], [t("r_c_remaincap"), [Math.round(c.capRemain), "n"]],
      [t("r_c_credit"), [Math.round(c.credit), "n"]], [t("r_c_caplost"), [Math.round(c.capLost), "n"]],
      [t("r_c_prefextra"), [Math.round(c.prefExtra), "n"]], [t("r_c_basecredit"), [Math.round(c.baseCredit), "n"]],
      [t("r_c_eligible"), c.eligible ? "Y" : "N"]
    ];
    var dl = [
      ["VATCalcKR — " + t("pr_deadline")],
      [t("cd_final"), dday(D.deadlines.final2026)], [t("cd_p1"), dday(D.deadlines.p1_2027)],
      [t("cd_final1"), dday(D.deadlines.final1_2027)], [t("cd_until"), dday(D.deadlines.creditUntil)],
      [t("f_p_tax"), [state.pTax, "n"]], [t("f_p_type"), state.pType], [t("f_p_days"), [state.pDays, "n"]],
      [t("f_p_vol"), state.pVoluntary], [t("r_p_main"), [Math.round(p.main), "n"]],
      [t("r_p_late"), [Math.round(p.late), "n"]], [t("r_p_total"), [Math.round(p.total), "n"]],
      [t("f_a_lasttax"), [state.aLastTax, "n"]], [t("r_a_prepaid"), [Math.round(pr.billed), "n"]],
      [t("r_a_jan"), [Math.round(pr.jan), "n"]]
    ];
    UI.sched_rows.forEach(function (r) { dl.push([r[0], r[1]]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });
    BOOL_KEYS.forEach(function (k) { inputs.push([k, state[k] ? "Y" : "N"]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("VAT_General", gen) + sheet("VAT_Simplified", sim) +
      sheet("Card_Credit", card) + sheet("Penalty_Deadline", dl) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "VATCalcKR_" + LANG + ".xls";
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
    var g = calcGeneral(state), s = calcSimplified(state), c = calcCard(state), p = calcPenalty(state);
    var lines = [];
    lines.push("VATCalcKR — 2026 H2 VAT final return · due 25 Jan 2027 (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("res_gen_lbl") + ": " + fmtW(g.final) + " = " + fmtW(g.outputTax) + " − " + fmtW(g.inputTax) + " − " + fmtW(g.credits) + " − " + fmtW(state.gPrepaid));
    lines.push(t("res_sim_lbl") + ": " + fmtW(s.final) + " (" + s.industry.name + " " + s.industry.rate + "%)");
    lines.push(t("res_card_lbl") + ": " + fmtW(c.credit));
    lines.push(t("res_pen_lbl") + ": " + fmtW(p.total));
    lines.push(t("cd_final") + ": " + D.deadlines.final2026 + " (" + dday(D.deadlines.final2026) + ")");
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
      el.addEventListener("change", function () {
        state[SELECTS[id]] = el.value;
        saveState(); renderAll();
      });
    });
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[CHECKS[id]] = !!el.checked; saveState(); renderAll(); });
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
      var g = calcGeneral(state);
      arr.unshift({
        name: name,
        meta: fmtW(g.final) + " · " + new Date().toLocaleDateString("en-GB"),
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
  renderStaticTables();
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
