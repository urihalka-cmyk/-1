/* HKDCalc — Vietnam household business tax calculator 2027 (VAT · PIT · 1B threshold · e-invoice) */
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
    if (a && typeof a === "object") { Object.keys(a).forEach(function (k) { s = s.split("{" + k + "}").join(a[k]); }); return s; }
    return s.replace("{x}", a === undefined ? "" : a).replace("{y}", b === undefined ? "" : b);
  }

  var SKEY = "hk_state_v1", PKEY = "hk_pro_key", TKEY = "hk_scenarios_v1", THKEY = "hk_theme";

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
  var activeTab = "tax";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  function fmtV(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US") + " ₫";
    return (neg ? "− " : "") + s;
  }
  function fmtVs(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var s = v.toLocaleString("en-US");
    return (v > 0 ? "+ " : v < 0 ? "− " : "") + s;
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
  function inFmt(v) { if (v === 0 || v === "0") return "0"; if (!v) return ""; return String(v); }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? (m[3] + "/" + m[2] + "/" + m[1]) : "—"; }

  /* ================= data lookups ================= */
  function industryById(id) {
    for (var i = 0; i < D.industries.length; i++) if (D.industries[i].id === id) return D.industries[i];
    return D.industries[0];
  }
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return D.presets[0];
  }
  function incomeRate(rev) {
    for (var i = 0; i < R.incomeRates.length; i++) {
      var b = R.incomeRates[i];
      if (b.max === null || rev <= b.max) return b.rate;
    }
    return R.incomeRates[R.incomeRates.length - 1].rate;
  }

  /* ================= state ================= */
  var NUM_KEYS = ["tRev", "tExp", "hRev", "pTax", "pDays"];
  var STR_KEYS = ["presetId", "tYear", "tIndustry", "hCross"];
  var BOOL_KEYS = ["hNew"];
  var FIELDS = { "t-rev": "tRev", "t-exp": "tExp", "h-rev": "hRev", "p-tax": "pTax", "p-days": "pDays" };
  var SELECTS = { "t-year": "tYear", "t-industry": "tIndustry", "h-cross": "hCross" };
  var CHECKS = { "h-new": "hNew" };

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
  function calcAt(rev, exp, ind, year) {
    var taxable = rev > R.threshold;
    var vat = taxable ? rev * (ind.vat / 100) : 0;
    var red = rev <= R.redLimit ? R.redRate : 0;
    var pitBRaw = taxable ? Math.max(0, rev - R.threshold) * (ind.pit / 100) : 0;
    var pitBNet = pitBRaw * (1 - red);
    var rateA = incomeRate(rev);
    var pitARaw = taxable ? Math.max(0, rev - exp) * (rateA / 100) : 0;
    var pitANet = pitARaw * (1 - red);
    var choiceLimit = year === "2026" ? R.choice2026 : R.choice2027;
    var canChoose = taxable && rev <= choiceLimit;
    var mustIncome = taxable && rev > choiceLimit;
    var chosen, pit;
    if (!taxable) { chosen = "none"; pit = 0; }
    else if (mustIncome) { chosen = "inc"; pit = pitANet; }
    else if (pitBNet <= pitANet) { chosen = "rev"; pit = pitBNet; }
    else { chosen = "inc"; pit = pitANet; }
    var total = vat + pit;
    return {
      rev: rev, exp: exp, ind: ind, year: year, taxable: taxable, vatRate: ind.vat / 100, pitRate: ind.pit / 100,
      vat: vat, red: red, rateA: rateA, pitBRaw: pitBRaw, pitBNet: pitBNet, pitARaw: pitARaw, pitANet: pitANet,
      canChoose: canChoose, mustIncome: mustIncome, chosen: chosen, pit: pit, total: total,
      effRate: rev > 0 ? total / rev : 0, quarter: total / 4, afterTax: rev - exp - total,
      saving: Math.abs(pitBNet - pitANet)
    };
  }
  function calcTax(st) { return calcAt(st.tRev, st.tExp, industryById(st.tIndustry), st.tYear); }
  function methodName(k) { return k === "rev" ? t("m_rev") : k === "inc" ? t("m_inc") : t("m_none"); }

  function calcPenalty(st) {
    var tax = st.pTax, days = Math.max(0, Math.round(st.pDays));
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
    if (d === null) return "—";
    if (d > 0) return "D-" + d;
    if (d === 0) return "D-DAY";
    return "D+" + (-d);
  }

  /* quarter end + 30 days → registration deadline (ISO) */
  var Q_END = { q1: [3, 31], q2: [6, 30], q3: [9, 30], q4: [12, 31] };
  function quarterEndPlus30(q) {
    var e = Q_END[q]; if (!e) return null;
    var d = new Date(Date.UTC(2027, e[0] - 1, e[1] + 30));
    return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2);
  }
  var Q_LABEL = { q1: "Q1", q2: "Q2", q3: "Q3", q4: "Q4" };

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

  function renderStaticTables() {
    var sb = $("#sched-body");
    if (sb) {
      sb.innerHTML = UI.sched_rows.map(function (r) {
        return "<tr><td><strong>" + esc(r[0]) + "</strong></td><td>" + esc(r[1]) + "</td></tr>";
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

  /* ================= render: ① tax ================= */
  function renderTax() {
    var g = calcTax(state);
    var el = $("#res-total");
    el.textContent = fmtV(g.total);
    el.className = "res-big " + (g.total > 0 ? "neg" : "pos");
    setTxt("t-rev-row", fmtV(g.rev));
    setTxt("t-thr", g.taxable ? t("thr_above") : t("thr_below"));
    setTxt("t-vatrate", g.ind.vat + "%");
    setTxt("t-vat", fmtV(g.vat));
    setTxt("t-pitb", fmtV(g.pitBRaw));
    setTxt("t-pitbr", fmtV(g.pitBNet));
    setTxt("t-pita", fmtV(g.pitARaw));
    setTxt("t-pitar", fmtV(g.pitANet));
    setTxt("t-applied", methodName(g.chosen) + " · " + fmtV(g.pit));
    setTxt("t-total", fmtV(g.total));
    setTxt("t-eff", pctFmt(g.effRate, 2));
    setTxt("t-quarter", fmtV(g.quarter));
    setTxt("t-aftertax", fmtV(g.afterTax));
    setTxt("pitb-raw", fmtV(g.pitBRaw));
    setTxt("pitb-net", fmtV(g.pitBNet));
    setTxt("pita-raw", fmtV(g.pitARaw));
    setTxt("pita-net", fmtV(g.pitANet));
    setTxt("pit-diff", fmtVs(g.pitANet - g.pitBNet));

    var msg = "", cls = "good";
    if (!g.taxable) { msg = t("adv_below"); cls = "ok-callout"; }
    else if (g.mustIncome) {
      msg = tg("adv_forced_income", { r: g.rateA });
      if (g.year === "2026" && g.rev > R.choice2026 && g.rev <= R.choice2027) msg = tg("adv_forced_2026", { r: g.rateA });
      cls = "warn-callout";
    } else {
      var cheap = g.chosen === "rev" ? t("m_rev") : t("m_inc");
      msg = tg("adv_choose", { m: cheap, x: fmtV(g.saving) });
      if (g.pitBNet <= g.pitARaw * (1 - g.red) && g.chosen === "inc" && g.pitBNet === g.pitANet) msg = t("adv_zero_pit");
      cls = "good";
    }
    if (g.chosen === "inc" && g.taxable) msg += " " + t("adv_stable");
    if (g.taxable && g.total > 0) msg += " " + tg("adv_eff", { x: pctFmt(g.effRate, 2), y: fmtV(g.quarter) });
    var adv = $("#tax-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + cls + '">' + esc(msg) + "</div>";
  }

  /* ================= render: ② compare ================= */
  function ladderRow(X, expRatio, ind, year, choiceLimit) {
    var exp = X * expRatio;
    var red = X <= R.redLimit ? R.redRate : 0;
    var B = X > R.threshold ? Math.max(0, X - R.threshold) * (ind.pit / 100) * (1 - red) : 0;
    var A = X > R.threshold ? Math.max(0, X - exp) * (incomeRate(X) / 100) * (1 - red) : 0;
    var allowed = X <= choiceLimit;
    var cheaper;
    if (X <= R.threshold) cheaper = t("m_none");
    else if (!allowed) cheaper = t("lbl_must_inc");
    else if (B < A) cheaper = t("m_rev");
    else if (A < B) cheaper = t("m_inc");
    else cheaper = "=";
    return { x: X, B: allowed ? B : null, A: A, cheaper: cheaper, chosen: !allowed ? A : (B <= A ? B : A) };
  }
  function renderCompare() {
    var g = calcTax(state);
    var ind = g.ind;
    var expRatio = g.rev > 0 ? Math.min(0.95, Math.max(0, g.exp / g.rev)) : 0;
    var choiceLimit = state.tYear === "2026" ? R.choice2026 : R.choice2027;

    setTxt("cmp-now-b", fmtV(g.pitBNet));
    setTxt("cmp-now-a", fmtV(g.pitANet));
    setTxt("cmp-now-diff", fmtVs(g.pitANet - g.pitBNet));
    setTxt("cmp-now-better", g.taxable ? methodName(g.chosen) : t("m_none"));
    setTxt("cmp-now-b2", fmtV(g.pitBNet));
    setTxt("cmp-now-a2", fmtV(g.pitANet));
    setTxt("cmp-now-method", methodName(g.chosen));
    setTxt("cmp-save", g.taxable ? fmtV(g.saving) : "—");
    var hero = $("#res-cmp");
    if (hero) hero.textContent = g.taxable ? fmtV(g.saving) : "—";

    /* break-even */
    var beEl = $("#cmp-be");
    if (beEl) {
      if (!g.taxable) { beEl.textContent = "—"; }
      else {
        var ra = g.rateA / 100, rb = ind.pit / 100, cp = g.exp;
        if (ra <= rb) { beEl.textContent = t("cmp_be_none"); }
        else {
          var be = (cp * ra - R.threshold * rb) / (ra - rb);
          if (be <= R.threshold) beEl.textContent = t("cmp_be_none");
          else if (be > R.choice2027) beEl.textContent = t("cmp_be_over");
          else beEl.textContent = fmtV(be);
        }
      }
    }

    /* ladder */
    var lb = $("#ladder-body");
    if (lb) {
      var levels = [1200000000, 1500000000, 2000000000, 3000000000, 5000000000, 10000000000];
      var html = "";
      levels.forEach(function (X) {
        var r = ladderRow(X, expRatio, ind, state.tYear, choiceLimit);
        html += "<tr><td>" + esc(fmtV(r.x)) + '</td><td class="num">' + esc(r.B === null ? "—" : fmtV(r.B)) +
          '</td><td class="num">' + esc(fmtV(r.A)) + '</td><td class="num"><strong>' + esc(r.cheaper) + "</strong></td></tr>";
      });
      if (pro) {
        [12000000000, 20000000000, 50000000000].forEach(function (X) {
          var r = ladderRow(X, expRatio, ind, state.tYear, choiceLimit);
          html += "<tr><td>" + esc(fmtV(r.x)) + '</td><td class="num">' + esc(r.B === null ? "—" : fmtV(r.B)) +
            '</td><td class="num">' + esc(fmtV(r.A)) + '</td><td class="num"><strong>' + esc(r.cheaper) + "</strong></td></tr>";
        });
      } else {
        html += '<tr class="row-locked" data-open-pro><td>12 · 20 · 50 billion</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
      }
      lb.innerHTML = html;
      $$("#ladder-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
    var cl = $("#cmp-locked");
    if (cl) cl.innerHTML = pro ? "" : '<div class="callout warn-callout" style="margin-top:8px">' + esc(t("cmp_locked")) + "</div>";

    /* 2026 vs 2027 */
    var vbody = $("#vs-body");
    if (vbody) {
      if (!pro) {
        vbody.innerHTML = '<tr class="row-locked" data-open-pro><td>2 · 4 · 6 · 8 · 10 billion</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
        $$("#vs-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
      } else {
        var vh = "";
        [2000000000, 4000000000, 6000000000, 8000000000, 10000000000].forEach(function (X) {
          var r26 = ladderRow(X, expRatio, ind, "2026", R.choice2026);
          var r27 = ladderRow(X, expRatio, ind, "2027", R.choice2027);
          vh += "<tr><td>" + esc(fmtV(X)) + '</td><td class="num">' + esc(fmtV(r26.chosen)) + '</td><td class="num">' + esc(fmtV(r27.chosen)) +
            '</td><td class="num"><strong>' + esc(fmtVs(r26.chosen - r27.chosen)) + "</strong></td></tr>";
        });
        vbody.innerHTML = vh;
      }
    }
  }

  /* ================= render: ③ threshold ================= */
  function renderThreshold() {
    var rev = state.hRev;
    var below = rev <= R.threshold;
    var monthly = rev > R.monthlyLimit;
    var grouped = below ? "≤ 1B" : (monthly ? "> 50B" : "1–50B");
    setTxt("res-hgroup", grouped);

    if (below) {
      setTxt("h-vat", t("h_val_below_vat"));
      setTxt("h-pit", t("h_val_below_pit"));
      setTxt("h-filing", t("h_val_below_filing"));
      setTxt("h-invoice", t("h_val_below_invoice"));
      setTxt("h-ereg", t("h_ereg_none"));
      setTxt("h-forms", t("h_val_below_forms"));
      setTxt("h-deadline", t("h_deadline_below"));
    } else if (monthly) {
      setTxt("h-vat", t("h_val_m_vat"));
      setTxt("h-pit", t("m_inc"));
      setTxt("h-filing", t("h_val_m_filing"));
      setTxt("h-invoice", t("h_val_m_invoice"));
      setTxt("h-forms", t("h_val_m_forms"));
      setTxt("h-deadline", t("h_deadline_m"));
    } else {
      setTxt("h-vat", t("h_val_q_vat"));
      setTxt("h-pit", t("m_rev") + " / " + t("m_inc"));
      setTxt("h-filing", t("h_val_q_filing"));
      setTxt("h-invoice", t("h_val_q_invoice"));
      setTxt("h-forms", t("h_val_q_forms"));
      setTxt("h-deadline", tg("h_deadline_q", { x: dmy(D.deadlines.q4_2026) + " · " + dday(D.deadlines.q4_2026) }));
    }
    if (below) {
      setTxt("h-ereg", t("h_ereg_none"));
    } else {
      setTxt("h-ereg", tg("h_ereg_30", { d: dmy(quarterEndPlus30(state.hCross)) }));
    }

    var adv = $("#thr-advice");
    var msg, cls = "good";
    if (below) { msg = t("thr_adv_below"); cls = "ok-callout"; }
    else if (monthly) { msg = t("thr_adv_m"); cls = "warn-callout"; }
    else { msg = t("thr_adv_q"); cls = "good"; }
    if (adv) adv.innerHTML = '<div class="callout ' + cls + '">' + esc(msg) + "</div>";

    var cr = $("#thr-cross");
    if (cr) {
      if (!below && state.hCross !== "none") {
        var dd = dmy(quarterEndPlus30(state.hCross));
        cr.innerHTML = '<div class="callout warn-callout" style="margin-top:8px">' +
          esc(tg("h_cross_msg", { q: Q_LABEL[state.hCross], d: dd })) + "</div>";
      } else cr.innerHTML = "";
    }
  }

  /* ================= render: ④ schedule ================= */
  function renderSchedule() {
    setTxt("cd-q4", dday(D.deadlines.q4_2026));
    setTxt("cd-qt", dday(D.deadlines.qt_2026));
    setTxt("cd-q1", dday(D.deadlines.q1_2027));
    setTxt("cd-q2", dday(D.deadlines.q2_2027));
    setTxt("cd-q3", dday(D.deadlines.q3_2027));
    setTxt("cd-q4n", dday(D.deadlines.q4_2027));
    var p = calcPenalty(state);
    setTxt("res-pen", fmtV(p.late));
    setTxt("p-tax-row", fmtV(p.tax));
    setTxt("p-late", fmtV(p.late));
    setTxt("p-total", fmtV(p.total));
    setTxt("pen-d30", fmtV(p.tax * R.lateRate * 30));
    setTxt("pen-d60", fmtV(p.tax * R.lateRate * 60));
    setTxt("pen-d90", fmtV(p.tax * R.lateRate * 90));
    var adv = $("#pen-advice");
    if (adv) adv.innerHTML = '<div class="callout ' + (p.days > 0 ? "warn-callout" : "good") + '">' +
      esc(tg("pen_adv", { x: p.days + " " + (LANG === "vi" ? "ngày" : LANG === "ko" ? "일" : "days"), y: fmtV(p.late) })) + "</div>";
  }

  function renderAll() {
    syncInputs();
    renderPresets();
    renderTax();
    renderCompare();
    renderThreshold();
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
    return '<div class="p-head"><div><div class="p-brand">HKDCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcTax(state), p = calcPenalty(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "tax" || which === "all") {
      var rows = [
        [t("r_t_rev"), fmtV(g.rev)], [t("r_t_threshold"), g.taxable ? t("thr_above") : t("thr_below")],
        [t("r_t_vatrate"), g.ind.vat + "%"], [t("r_t_vat"), fmtV(g.vat)],
        [t("r_t_pitb"), fmtV(g.pitBRaw)], [t("r_t_pitbr"), fmtV(g.pitBNet)],
        [t("r_t_pita"), fmtV(g.pitARaw)], [t("r_t_pitar"), fmtV(g.pitANet)],
        [t("r_t_applied"), methodName(g.chosen) + " · " + fmtV(g.pit)],
        [t("r_t_total"), fmtV(g.total)], [t("r_t_effrate"), pctFmt(g.effRate, 2)],
        [t("r_t_quarter"), fmtV(g.quarter)], [t("r_t_aftertax"), fmtV(g.afterTax)]
      ];
      var body = "";
      rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 8 || i === 9); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_tax")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_tax_lbl")) + "</span><b>" + esc(fmtV(g.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_vat")) + "</span><b>" + esc(fmtV(g.vat)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_applied")) + "</span><b>" + esc(fmtV(g.pit)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "cmp" || which === "all") {
      var expRatio = g.rev > 0 ? Math.min(0.95, Math.max(0, g.exp / g.rev)) : 0;
      var limit = state.tYear === "2026" ? R.choice2026 : R.choice2027;
      var rows2 = [];
      [1200000000, 1500000000, 2000000000, 3000000000, 5000000000, 10000000000].forEach(function (X) {
        var r = ladderRow(X, expRatio, g.ind, state.tYear, limit);
        rows2.push([fmtV(X), r.B === null ? "—" : fmtV(r.B), fmtV(r.A), r.cheaper]);
      });
      var b2 = "";
      rows2.forEach(function (x) { b2 += "<tr><td>" + esc(x[0]) + "</td><td class='num'>" + esc(x[1]) + "</td><td class='num'>" + esc(x[2]) + "</td><td class='num'>" + esc(x[3]) + "</td></tr>"; });
      out += '<div class="p-sheet">' + sheetHead(t("pr_cmp")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("cmp_now_title")) + "</span><b>" + esc(methodName(g.chosen)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_applied")) + "</span><b>" + esc(fmtV(g.pit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_total")) + "</span><b>" + esc(fmtV(g.total)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>' + esc(t("ladder_head")[0]) + "</th><th>" + esc(t("ladder_head")[1]) + "</th><th>" + esc(t("ladder_head")[2]) + "</th><th>" + esc(t("ladder_head")[3]) + "</th></tr></thead><tbody>" + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("cmp_lead")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "thr" || which === "all") {
      var rev = state.hRev, below = rev <= R.threshold, monthly = rev > R.monthlyLimit;
      var gname = below ? "≤ 1B" : (monthly ? "> 50B" : "1–50B");
      var rows3 = [
        [t("f_h_rev"), fmtV(rev)], [t("res_h_group_lbl"), gname],
        [t("h_lbl_vat"), below ? t("h_val_below_vat") : (monthly ? t("h_val_m_vat") : t("h_val_q_vat"))],
        [t("h_lbl_pit"), below ? t("h_val_below_pit") : (monthly ? t("m_inc") : t("m_rev") + " / " + t("m_inc"))],
        [t("h_lbl_filing"), below ? t("h_val_below_filing") : (monthly ? t("h_val_m_filing") : t("h_val_q_filing"))],
        [t("h_lbl_invoice"), below ? t("h_val_below_invoice") : t("h_val_q_invoice")],
        [t("h_lbl_ereg"), below ? t("h_ereg_none") : tg("h_ereg_30", { d: dmy(quarterEndPlus30(state.hCross)) })],
        [t("h_lbl_forms"), below ? t("h_val_below_forms") : t("h_val_q_forms")]
      ];
      var b3 = "";
      rows3.forEach(function (x) { b3 += pRow(x[0], x[1]); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_thr")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_h_group_lbl")) + "</span><b>" + esc(gname) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("h_lbl_deadline")) + "</span><b>" + esc(below ? dmy("2028-01-31") : dmy(D.deadlines.q4_2026)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sch" || which === "all") {
      var rows4 = [
        [t("cd_q4"), dday(D.deadlines.q4_2026)], [t("cd_qt"), dday(D.deadlines.qt_2026)],
        [t("cd_q1"), dday(D.deadlines.q1_2027)], [t("cd_q2"), dday(D.deadlines.q2_2027)],
        [t("cd_q3"), dday(D.deadlines.q3_2027)], [t("cd_q4n"), dday(D.deadlines.q4_2027)],
        [t("r_p_tax"), fmtV(p.tax)], [t("r_p_late"), fmtV(p.late)], [t("r_p_total"), fmtV(p.total)]
      ];
      var b4 = "";
      rows4.forEach(function (x, i) { b4 += pRow(x[0], x[1], i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sch")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_pen_lbl")) + "</span><b>" + esc(fmtV(p.late)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("cd_q4")) + "</span><b>" + esc(dday(D.deadlines.q4_2026)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b4 + "</tbody></table>" +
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
    var g = calcTax(state), p = calcPenalty(state);
    var expRatio = g.rev > 0 ? Math.min(0.95, Math.max(0, g.exp / g.rev)) : 0;
    var limit = state.tYear === "2026" ? R.choice2026 : R.choice2027;
    var summary = [
      ["HKDCalc — Vietnam household business tax 2027"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_t_year"), state.tYear],
      [t("r_t_rev"), [state.tRev, "n"]],
      [t("r_t_threshold"), g.taxable ? t("thr_above") : t("thr_below")],
      [t("r_t_vat"), [Math.round(g.vat), "n"]],
      [t("r_t_pitb"), [Math.round(g.pitBRaw), "n"]],
      [t("r_t_pitbr"), [Math.round(g.pitBNet), "n"]],
      [t("r_t_pita"), [Math.round(g.pitARaw), "n"]],
      [t("r_t_pitar"), [Math.round(g.pitANet), "n"]],
      [t("r_t_applied"), methodName(g.chosen)],
      [t("r_t_total"), [Math.round(g.total), "n"]],
      [t("r_t_effrate"), [Math.round(g.effRate * 10000) / 100, "n"]],
      [t("r_t_quarter"), [Math.round(g.quarter), "n"]],
      [t("r_t_aftertax"), [Math.round(g.afterTax), "n"]],
      [t("res_h_group_lbl"), state.hRev <= R.threshold ? "≤ 1B" : (state.hRev > R.monthlyLimit ? "> 50B" : "1–50B")],
      [t("res_pen_lbl"), [Math.round(p.late), "n"]]
    ];
    var tax = [
      ["HKDCalc — " + t("pr_tax")],
      [t("f_t_year"), state.tYear],
      [t("f_t_rev"), [state.tRev, "n"]],
      [t("f_t_exp"), [state.tExp, "n"]],
      [t("f_t_ind"), g.ind.name + " (VAT " + g.ind.vat + "% / PIT " + g.ind.pit + "%)"],
      [t("r_t_vatrate"), [g.ind.vat, "n"]],
      [t("r_t_vat"), [Math.round(g.vat), "n"]],
      [t("r_t_pitb"), [Math.round(g.pitBRaw), "n"]],
      [t("r_t_pitbr"), [Math.round(g.pitBNet), "n"]],
      [t("r_t_pita"), [Math.round(g.pitARaw), "n"]],
      [t("r_t_pitar"), [Math.round(g.pitANet), "n"]],
      [t("r_t_applied"), methodName(g.chosen) + " " + Math.round(g.pit)],
      [t("r_t_total"), [Math.round(g.total), "n"]],
      [t("r_t_effrate"), [Math.round(g.effRate * 10000) / 100, "n"]],
      [t("r_t_quarter"), [Math.round(g.quarter), "n"]],
      [t("r_t_aftertax"), [Math.round(g.afterTax), "n"]],
      [t("r_pit_diff"), [Math.round(g.pitANet - g.pitBNet), "n"]]
    ];
    var cmp = [
      ["HKDCalc — " + t("pr_cmp")],
      [t("ladder_head")[0], t("ladder_head")[1], t("ladder_head")[2], t("ladder_head")[3]]
    ];
    [1200000000, 1500000000, 2000000000, 3000000000, 5000000000, 10000000000, 12000000000, 20000000000, 50000000000].forEach(function (X) {
      var r = ladderRow(X, expRatio, g.ind, state.tYear, limit);
      cmp.push([X, r.B === null ? "—" : Math.round(r.B), Math.round(r.A), r.cheaper]);
    });
    cmp.push([]);
    cmp.push([t("vs_head")[0], t("vs_head")[1], t("vs_head")[2], t("vs_head")[3]]);
    [2000000000, 4000000000, 6000000000, 8000000000, 10000000000].forEach(function (X) {
      var a = ladderRow(X, expRatio, g.ind, "2026", R.choice2026).chosen;
      var b = ladderRow(X, expRatio, g.ind, "2027", R.choice2027).chosen;
      cmp.push([X, Math.round(a), Math.round(b), Math.round(a - b)]);
    });
    var thr = [
      ["HKDCalc — " + t("pr_thr")],
      [t("f_h_rev"), [state.hRev, "n"]],
      [t("f_h_new"), state.hNew ? "Y" : "N"],
      [t("f_h_cross"), state.hCross],
      [t("res_h_group_lbl"), state.hRev <= R.threshold ? "≤ 1B" : (state.hRev > R.monthlyLimit ? "> 50B" : "1–50B")],
      [t("h_lbl_ereg"), state.hRev <= R.threshold ? t("h_ereg_none") : dmy(quarterEndPlus30(state.hCross))],
      [t("h_lbl_deadline"), state.hRev <= R.threshold ? "31/01/2028" : dmy(D.deadlines.q4_2026)],
      [],
      [t("grp_title")]
    ];
    UI.grp_rows.forEach(function (r) { thr.push(r); });
    thr.push([]);
    UI.thr_notes.forEach(function (n) { thr.push([n]); });
    var sch = [
      ["HKDCalc — " + t("pr_sch")],
      [t("cd_q4"), dday(D.deadlines.q4_2026)], [t("cd_qt"), dday(D.deadlines.qt_2026)],
      [t("cd_q1"), dday(D.deadlines.q1_2027)], [t("cd_q2"), dday(D.deadlines.q2_2027)],
      [t("cd_q3"), dday(D.deadlines.q3_2027)], [t("cd_q4n"), dday(D.deadlines.q4_2027)],
      [t("f_p_tax"), [state.pTax, "n"]], [t("f_p_days"), [state.pDays, "n"]],
      [t("r_p_late"), [Math.round(p.late), "n"]], [t("r_p_total"), [Math.round(p.total), "n"]],
      [t("pen_30"), Math.round(p.tax * R.lateRate * 30)],
      [t("pen_60"), Math.round(p.tax * R.lateRate * 60)],
      [t("pen_90"), Math.round(p.tax * R.lateRate * 90)],
      []
    ];
    UI.sched_rows.forEach(function (r) { sch.push(r); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });
    BOOL_KEYS.forEach(function (k) { inputs.push([k, state[k] ? "Y" : "N"]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Tax_2027", tax) + sheet("Method_Compare", cmp) +
      sheet("Threshold_ESign", thr) + sheet("Schedule_Penalty", sch) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "HKDCalc_" + LANG + ".xls";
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
    var g = calcTax(state);
    var lines = [];
    lines.push("HKDCalc — Vietnam household business tax " + state.tYear + " (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("r_t_rev") + ": " + fmtV(g.rev) + " · " + g.ind.name);
    lines.push(t("r_t_threshold") + ": " + (g.taxable ? t("thr_above") : t("thr_below")));
    lines.push(t("r_t_vat") + ": " + fmtV(g.vat));
    lines.push(t("r_t_pitb") + ": " + fmtV(g.pitBRaw) + " → " + fmtV(g.pitBNet) + " | " + t("r_t_pita") + ": " + fmtV(g.pitARaw) + " → " + fmtV(g.pitANet));
    lines.push(t("r_t_applied") + ": " + methodName(g.chosen) + " · " + fmtV(g.pit));
    lines.push(t("r_t_total") + ": " + fmtV(g.total) + " (" + pctFmt(g.effRate, 2) + ")");
    lines.push(t("cd_q4") + ": " + D.deadlines.q4_2026 + " (" + dday(D.deadlines.q4_2026) + ")");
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
      var g = calcTax(state);
      arr.unshift({
        name: name,
        meta: fmtV(g.total) + " · " + new Date().toLocaleDateString("en-GB"),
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
