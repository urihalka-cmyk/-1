/* RentTaxVN — Vietnam rental income tax calculator 2026–2027 (1B threshold · VAT 5% · PIT 5% · 30% cut · 01/BĐS) */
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

  var SKEY = "rt_state_v1", PKEY = "rt_pro_key", TKEY = "rt_scenarios_v1", THKEY = "rt_theme";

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
  var NUM_KEYS = ["tRent", "tMonths", "tOther", "c1", "c2", "c3", "c4", "hRev", "pTax", "pDays"];
  var STR_KEYS = ["presetId", "tYear", "tType", "hMode"];
  var BOOL_KEYS = ["hTenant"];
  var FIELDS = { "t-rent": "tRent", "t-months": "tMonths", "t-other": "tOther", "c1": "c1", "c2": "c2", "c3": "c3", "c4": "c4", "h-rev": "hRev", "p-tax": "pTax", "p-days": "pDays" };
  var SELECTS = { "t-year": "tYear", "t-type": "tType", "h-mode": "hMode" };
  var CHECKS = { "h-tenant": "hTenant" };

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
  function isLodge(st) { return st.tType === "lodge"; }

  function calcAt(rev, year, type) {
    var lodge = type === "lodge";
    var threshold = R.threshold;
    var taxable = rev > threshold;
    var vatRate = lodge ? R.vatLodge : R.vatRent;
    var pitRate = lodge ? R.pitLodge : R.pitRent;
    var vat = taxable ? rev * vatRate : 0;
    var pitBase = taxable ? Math.max(0, rev - threshold) : 0;
    var pitRaw = pitBase * pitRate;
    var redEligible = (year === "2026" || year === "2027") && rev > 0 && rev <= R.redLimit;
    var redAmt = redEligible ? pitRaw * R.redRate : 0;
    var pit = pitRaw - redAmt;
    var total = vat + pit;
    // 2025 rule: threshold 500M, no 30% cut
    var oldThreshold = R.oldThreshold;
    var oldTaxable = rev > oldThreshold;
    var oldVat = oldTaxable ? rev * 0.05 : 0;
    var oldPit = oldTaxable ? (rev - oldThreshold) * 0.05 : 0;
    var oldTotal = oldVat + oldPit;
    return {
      rev: rev, year: year, lodge: lodge, taxable: taxable, vatRate: vatRate, pitRate: pitRate,
      vat: vat, pitBase: pitBase, pitRaw: pitRaw, redEligible: redEligible, redAmt: redAmt, pit: pit,
      total: total, effRate: rev > 0 ? total / rev : 0, afterMonth: (rev - total) / 12,
      oldVat: oldVat, oldPit: oldPit, oldTotal: oldTotal, save: oldTotal - total,
    };
  }
  function calcTax(st) { return calcAt(st.tRent * st.tMonths + st.tOther, st.tYear, st.tType); }

  function ladderRow(monthly) {
    var rev = monthly * 12;
    var taxable = rev > R.threshold;
    var vat = taxable ? rev * R.vatRent : 0;
    var pitRaw = taxable ? (rev - R.threshold) * R.pitRent : 0;
    var pit = pitRaw * (1 - R.redRate);
    return { rev: rev, vat: vat, pit: pit, total: vat + pit, eff: rev > 0 ? (vat + pit) / rev : 0 };
  }
  function vsRow(monthly) {
    var rev = monthly * 12;
    var oldT = rev > R.oldThreshold ? rev * 0.05 + (rev - R.oldThreshold) * 0.05 : 0;
    var nw = calcAt(rev, "2026", "rent");
    return { rev: rev, oldT: oldT, newT: nw.total, save: oldT - nw.total };
  }
  function calcMulti(st) {
    var revs = [st.c1, st.c2, st.c3, st.c4].map(function (x) { return Math.max(0, x); });
    var totalRev = revs.reduce(function (a, b) { return a + b; }, 0);
    var order = revs.map(function (r, i) { return i; }).filter(function (i) { return revs[i] > 0; });
    order.sort(function (a, b) { return revs[b] - revs[a]; });
    var remaining = R.threshold;
    var alloc = revs.map(function () { return 0; });
    order.forEach(function (i) {
      var take = Math.min(remaining, revs[i]);
      alloc[i] = take; remaining -= take;
    });
    var taxable = totalRev > R.threshold;
    var redOn = totalRev > 0 && totalRev <= R.redLimit;
    var rows = revs.map(function (r, i) {
      var ded = alloc[i];
      var base = Math.max(0, r - ded);
      var vat = taxable ? r * R.vatRent : 0;
      var pit = taxable ? base * R.pitRent * (redOn ? (1 - R.redRate) : 1) : 0;
      return { rev: r, ded: ded, base: taxable ? base : 0, vat: vat, pit: pit };
    });
    var totalVat = taxable ? totalRev * R.vatRent : 0;
    var totalPit = taxable ? Math.max(0, totalRev - R.threshold) * R.pitRent * (redOn ? (1 - R.redRate) : 1) : 0;
    return { rows: rows, totalRev: totalRev, dedUsed: R.threshold - remaining, totalVat: totalVat, totalPit: totalPit, total: totalVat + totalPit, taxable: taxable };
  }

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
      if (el) el.value = inFmt(state[FIELDS[id]]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[SELECTS[id]];
    });
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.checked = !!state[CHECKS[id]];
    });
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-preset") === state.presetId);
    });
  }

  /* ================= render: tab ① tax ================= */
  function renderTax() {
    var g = calcTax(state);
    setTxt("res-total", fmtV(g.total));
    setTxt("t-rev-row", fmtV(g.rev));
    setTxt("t-status", g.taxable ? t("thr_above") : t("thr_below"));
    setTxt("t-vatrate", g.taxable ? pctFmt(g.vatRate, 1) : "0%");
    setTxt("t-vat", fmtV(g.vat));
    setTxt("t-pitbase", fmtV(g.pitBase));
    setTxt("t-pitb", fmtV(g.pitRaw));
    setTxt("t-redrate", (g.redEligible && g.pitRaw > 0) ? "− " + fmtV(g.redAmt) + " (30%)" : "—");
    setTxt("t-pita", fmtV(g.pit));
    setTxt("t-total", fmtV(g.total));
    setTxt("t-eff", pctFmt(g.effRate, 2));
    setTxt("t-aftertax", fmtV(g.afterMonth));
    if (g.lodge) {
      setTxt("t-old", "—");
      setTxt("t-save", "—");
    } else {
      setTxt("t-old", fmtV(g.oldTotal));
      setTxt("t-save", (g.save >= 0 ? "" : "− ") + fmtV(Math.abs(g.save)));
    }
    // 2025 vs 2026–2027 rows (in tab ① summary)
    if (!g.lodge) {
      setTxt("pitb-raw", fmtV(g.oldPit));
      setTxt("pitb-net", fmtV(g.oldVat));
      setTxt("pita-raw", fmtV(g.pit));
      setTxt("pita-net", fmtV(g.vat));
      setTxt("pit-diff", fmtV(g.save));
    } else {
      setTxt("pitb-raw", "—"); setTxt("pitb-net", "—");
      setTxt("pita-raw", fmtV(g.pit)); setTxt("pita-net", fmtV(g.vat));
      setTxt("pit-diff", "—");
    }
    var adv = "";
    if (!g.taxable) {
      adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_below")) + "</div>";
      if (g.rev === 0) adv += '<p class="calc-note">' + esc(t("cmp_be_none")) + "</p>";
    } else {
      if (g.rev > R.redLimit) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_forced_income")) + "</div>";
      else adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_choose")) + "</div>";
      if (g.pitRaw === 0) adv += '<p class="calc-note">' + esc(t("adv_zero_pit")) + "</p>";
    }
    if (g.lodge) adv += '<p class="calc-note">' + esc(t("adv_forced_2026")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_stable")) + "</p>";
    if (g.rev > 0 && g.total > 0) adv += '<p class="calc-note">' + esc(tg("adv_eff", pctFmt(g.effRate, 2), fmtN(g.total / 12) + " ₫")) + "</p>";
    var box = $("#tax-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ② multi + ladder ================= */
  function renderCompare() {
    var m = calcMulti(state);
    var head = t("alloc_head");
    var html = "";
    m.rows.forEach(function (r, i) {
      if (r.rev <= 0 && r.ded <= 0) return;
      html += "<tr><td>#" + (i + 1) + "</td><td class='num'>" + esc(fmtN(r.rev)) + "</td><td class='num'>" + esc(fmtN(r.ded)) +
        "</td><td class='num'>" + esc(fmtN(r.base)) + "</td><td class='num'>" + esc(fmtN(r.vat)) +
        "</td><td class='num'>" + esc(fmtN(r.pit)) + "</td></tr>";
    });
    if (!html) {
      html = "<tr><td>—</td><td class='num'>0</td><td class='num'>0</td><td class='num'>0</td><td class='num'>0</td><td class='num'>0</td></tr>";
    } else {
      html += "<tr><td><strong>" + esc(t("alloc_total")) + "</strong></td><td class='num'><strong>" + esc(fmtN(m.totalRev)) +
        "</strong></td><td class='num'><strong>" + esc(fmtN(m.dedUsed)) + "</strong></td><td class='num'><strong>" +
        esc(fmtN(Math.max(0, m.totalRev - m.dedUsed))) + "</strong></td><td class='num'><strong>" + esc(fmtN(m.totalVat)) +
        "</strong></td><td class='num'><strong>" + esc(fmtN(m.totalPit)) + "</strong></td></tr>";
    }
    var ab = $("#alloc-body");
    if (ab) ab.innerHTML = html;
    setTxt("res-cmp", fmtV(m.total));
    setTxt("mc-rev", fmtV(m.totalRev));
    setTxt("mc-ded", fmtV(m.dedUsed));
    setTxt("mc-vat", fmtV(m.totalVat));
    setTxt("mc-pit", fmtV(m.totalPit));
    setTxt("mc-total", fmtV(m.total));
    var be = $("#cmp-be");
    if (be) {
      be.textContent = m.totalRev > R.threshold
        ? tg("cmp_be_over", fmtV(m.totalRev))
        : (m.totalRev > R.oldThreshold ? t("cmp_be_note") : t("cmp_be_none"));
    }
    // ladder
    var lb = $("#ladder-body");
    if (lb) {
      var h = "";
      D.ladder.forEach(function (monthly, i) {
        var r = ladderRow(monthly);
        var locked = i >= D.ladderFree && !pro;
        if (locked) {
          h += '<tr class="row-locked" data-lock="1" style="cursor:pointer;opacity:.55"><td>' + esc(fmtN(monthly)) + " ₫</td><td class='num'>🔒 Pro</td><td class='num'>🔒</td><td class='num'>🔒</td></tr>";
        } else {
          h += "<tr><td>" + esc(fmtN(monthly)) + " ₫</td><td class='num'>" + esc(fmtN(r.rev)) + "</td><td class='num'>" + esc(fmtN(r.vat)) +
            "</td><td class='num'>" + esc(fmtN(r.total)) + " <small>(" + esc(pctFmt(r.eff, 1)) + ")</small></td></tr>";
        }
      });
      lb.innerHTML = h;
    }
    // vs 2025
    var vb = $("#vs-body");
    if (vb) {
      var h2 = "";
      D.vs.forEach(function (monthly, i) {
        var r = vsRow(monthly);
        var locked = i >= D.vsFree && !pro;
        if (locked) {
          h2 += '<tr class="row-locked" data-lock="1" style="cursor:pointer;opacity:.55"><td>' + esc(fmtN(monthly)) + " ₫</td><td class='num'>🔒 Pro</td><td class='num'>🔒</td><td class='num'>🔒</td></tr>";
        } else {
          h2 += "<tr><td>" + esc(fmtN(monthly)) + " ₫</td><td class='num'>" + esc(fmtN(r.oldT)) + "</td><td class='num'>" + esc(fmtN(r.newT)) +
            "</td><td class='num'>" + esc(fmtN(r.save)) + "</td></tr>";
        }
      });
      vb.innerHTML = h2;
    }
    var lk = $("#cmp-locked");
    if (lk) lk.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("cmp_locked")) + "</p>";
    $$("#ladder-body .row-locked, #vs-body .row-locked").forEach(function (r) {
      r.addEventListener("click", openPro);
    });
  }

  /* ================= render: tab ③ threshold & filing ================= */
  function renderThreshold() {
    var rev = state.hRev, below = rev <= R.threshold;
    var mid = !below && rev <= R.redLimit;
    var high = rev > R.redLimit;
    var gname = below ? "≤ 1 tỷ" : (mid ? "1 – 10 tỷ" : "> 10 tỷ");
    setTxt("res-hgroup", gname);
    var tenant = state.hTenant || state.hMode === "tenant";
    var lodge = state.tType === "lodge";
    if (below) {
      setTxt("h-vat", t("h_val_below_vat"));
      setTxt("h-pit", t("h_val_below_pit"));
      setTxt("h-filing", t("h_val_below_filing"));
      setTxt("h-invoice", t("h_val_below_invoice"));
      setTxt("h-ereg", t("h_ereg_none"));
      setTxt("h-forms", t("h_val_below_forms"));
      setTxt("h-deadline", t("h_deadline_below"));
    } else if (tenant) {
      setTxt("h-vat", t("h_val_m_vat"));
      setTxt("h-pit", lodge ? t("m_inc") : t("lbl_must_inc"));
      setTxt("h-filing", t("h_val_m_filing"));
      setTxt("h-invoice", t("h_val_m_invoice"));
      setTxt("h-ereg", t("h_ereg_none"));
      setTxt("h-forms", t("h_val_m_forms"));
      setTxt("h-deadline", t("h_deadline_m"));
    } else {
      setTxt("h-vat", t("h_val_q_vat"));
      setTxt("h-pit", lodge ? t("m_inc") : t("lbl_must_inc"));
      setTxt("h-filing", state.hMode === "once" ? t("opt_m_once") : t("h_val_q_filing"));
      setTxt("h-invoice", t("h_val_q_invoice"));
      setTxt("h-ereg", t("h_ereg_none"));
      setTxt("h-forms", t("h_val_q_forms"));
      setTxt("h-deadline", tf("h_deadline_q", dmy(D.deadlines.d2026)));
    }
    var adv = "";
    if (below) adv = '<div class="warn-callout" style="margin-top:10px">' + esc(t("thr_adv_below")) + "</div>";
    else if (high) adv = '<div class="warn-callout" style="margin-top:10px">' + esc(t("thr_adv_m")) + "</div>";
    else adv = '<div class="warn-callout" style="margin-top:10px">' + esc(t("thr_adv_q")) + "</div>";
    var box = $("#thr-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ④ schedule & penalty ================= */
  function renderSchedule() {
    var D2 = D.deadlines;
    setTxt("cd-d1", dmy(D2.d2026) + " · " + dday(D2.d2026));
    setTxt("cd-d2", dmy(D2.h1_2027) + " · " + dday(D2.h1_2027));
    setTxt("cd-d3", dmy(D2.d2027) + " · " + dday(D2.d2027));
    setTxt("cd-d4", dmy(D2.law2027) + " · " + dday(D2.law2027));
    setTxt("cd-d5", dmy(D2.qt_salary) + " · " + dday(D2.qt_salary));
    setTxt("cd-d6", dmy(D2.tet2027) + " · " + dday(D2.tet2027));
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
  function applyProState() { refreshProUI(); renderPresets(); renderAll(); }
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
    return '<div class="p-head"><div><div class="p-brand">RentTaxVN</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcTax(state), p = calcPenalty(state), m = calcMulti(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "tax" || which === "all") {
      var rows = [
        [t("f_t_year"), state.tYear], [t("f_t_type"), g.lodge ? t("opt_type_lodge") : t("opt_type_rent")],
        [t("r_t_rev"), fmtV(g.rev)], [t("r_t_status"), g.taxable ? t("thr_above") : t("thr_below")],
        [t("r_t_vatrate"), pctFmt(g.vatRate, 1)], [t("r_t_vat"), fmtV(g.vat)],
        [t("r_t_pitbase"), fmtV(g.pitBase)], [t("r_t_pitb"), fmtV(g.pitRaw)],
        [t("r_t_redrate"), g.redEligible ? fmtV(g.redAmt) : "—"], [t("r_t_pita"), fmtV(g.pit)],
        [t("r_t_total"), fmtV(g.total)], [t("r_t_effrate"), pctFmt(g.effRate, 2)],
        [t("r_t_aftertax"), fmtV(g.afterMonth)], [t("r_t_old"), g.lodge ? "—" : fmtV(g.oldTotal)],
        [t("r_t_save"), g.lodge ? "—" : fmtV(g.save)]
      ];
      var body = "";
      rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 10 || i === 14); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_tax")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_tax_lbl")) + "</span><b>" + esc(fmtV(g.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_vat")) + "</span><b>" + esc(fmtV(g.vat)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_t_pita")) + "</span><b>" + esc(fmtV(g.pit)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "cmp" || which === "all") {
      var rows2 = [];
      D.ladder.forEach(function (monthly) {
        var r = ladderRow(monthly);
        rows2.push([fmtN(monthly), fmtN(r.rev), fmtN(r.vat), fmtN(r.total) + " (" + pctFmt(r.eff, 1) + ")"]);
      });
      var b2 = "";
      rows2.forEach(function (x) { b2 += "<tr><td>" + esc(x[0]) + "</td><td class='num'>" + esc(x[1]) + "</td><td class='num'>" + esc(x[2]) + "</td><td class='num'>" + esc(x[3]) + "</td></tr>"; });
      var r2 = "";
      m.rows.forEach(function (r, i) {
        if (r.rev <= 0) return;
        r2 += "<tr><td>#" + (i + 1) + "</td><td class='num'>" + esc(fmtN(r.rev)) + "</td><td class='num'>" + esc(fmtN(r.ded)) + "</td><td class='num'>" + esc(fmtN(r.vat)) + "</td><td class='num'>" + esc(fmtN(r.pit)) + "</td></tr>";
      });
      out += '<div class="p-sheet">' + sheetHead(t("pr_cmp")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("cmp_now_title")) + "</span><b>" + esc(fmtV(m.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_mc_vat")) + "</span><b>" + esc(fmtN(m.totalVat)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_mc_pit")) + "</span><b>" + esc(fmtN(m.totalPit)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr><th>#</th><th>' + esc(t("alloc_head")[1]) + "</th><th>" + esc(t("alloc_head")[2]) + "</th><th>" + esc(t("alloc_head")[4]) + "</th><th>" + esc(t("alloc_head")[5]) + "</th></tr></thead><tbody>" + r2 + "</tbody></table>" +
        '<table class="p-table"><thead><tr><th>' + esc(t("ladder_head")[0]) + "</th><th>" + esc(t("ladder_head")[1]) + "</th><th>" + esc(t("ladder_head")[2]) + "</th><th>" + esc(t("ladder_head")[3]) + "</th></tr></thead><tbody>" + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("vs_rule")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "thr" || which === "all") {
      var rev = state.hRev, below = rev <= R.threshold;
      var gname = below ? "≤ 1 tỷ" : (rev <= R.redLimit ? "1 – 10 tỷ" : "> 10 tỷ");
      var rows3 = [
        [t("f_h_rev"), fmtV(rev)], [t("res_h_group_lbl"), gname],
        [t("h_lbl_vat"), document.getElementById("h-vat") ? document.getElementById("h-vat").textContent : ""],
        [t("h_lbl_pit"), document.getElementById("h-pit") ? document.getElementById("h-pit").textContent : ""],
        [t("h_lbl_filing"), document.getElementById("h-filing") ? document.getElementById("h-filing").textContent : ""],
        [t("h_lbl_invoice"), document.getElementById("h-invoice") ? document.getElementById("h-invoice").textContent : ""],
        [t("h_lbl_forms"), document.getElementById("h-forms") ? document.getElementById("h-forms").textContent : ""],
        [t("h_lbl_deadline"), document.getElementById("h-deadline") ? document.getElementById("h-deadline").textContent : ""]
      ];
      var b3 = "";
      rows3.forEach(function (x) { b3 += pRow(x[0], x[1]); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_thr")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_h_group_lbl")) + "</span><b>" + esc(gname) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("h_lbl_deadline")) + "</span><b>" + esc(below ? dmy(D.deadlines.d2026) : dmy(D.deadlines.d2026)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sch" || which === "all") {
      var D2 = D.deadlines;
      var rows4 = [
        [t("cd_d1"), dday(D2.d2026)], [t("cd_d2"), dday(D2.h1_2027)], [t("cd_d3"), dday(D2.d2027)],
        [t("cd_d4"), dday(D2.law2027)], [t("cd_d5"), dday(D2.qt_salary)], [t("cd_d6"), dday(D2.tet2027)],
        [t("r_p_tax"), fmtV(p.tax)], [t("r_p_late"), fmtV(p.late)], [t("r_p_total"), fmtV(p.total)]
      ];
      var b4 = "";
      rows4.forEach(function (x, i) { b4 += pRow(x[0], x[1], i === 8); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sch")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_pen_lbl")) + "</span><b>" + esc(fmtV(p.late)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("cd_d1")) + "</span><b>" + esc(dday(D2.d2026)) + "</b></div></div>" +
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
    var g = calcTax(state), p = calcPenalty(state), m = calcMulti(state);
    var summary = [
      ["RentTaxVN — Vietnam rental tax 2026–2027"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_t_year"), state.tYear],
      [t("f_t_type"), g.lodge ? t("opt_type_lodge") : t("opt_type_rent")],
      [t("r_t_rev"), [Math.round(g.rev), "n"]],
      [t("r_t_status"), g.taxable ? t("thr_above") : t("thr_below")],
      [t("r_t_vat"), [Math.round(g.vat), "n"]],
      [t("r_t_pitb"), [Math.round(g.pitRaw), "n"]],
      [t("r_t_redrate"), [Math.round(g.redAmt), "n"]],
      [t("r_t_pita"), [Math.round(g.pit), "n"]],
      [t("r_t_total"), [Math.round(g.total), "n"]],
      [t("r_t_effrate"), [Math.round(g.effRate * 10000) / 100, "n"]],
      [t("r_t_aftertax"), [Math.round(g.afterMonth), "n"]],
      [t("r_t_old"), [Math.round(g.oldTotal), "n"]],
      [t("r_t_save"), [Math.round(g.save), "n"]],
      [t("r_mc_rev"), [Math.round(m.totalRev), "n"]],
      [t("r_mc_ded"), [Math.round(m.dedUsed), "n"]],
      [t("r_mc_total"), [Math.round(m.total), "n"]],
      [t("res_pen_lbl"), [Math.round(p.late), "n"]]
    ];
    var tax = [
      ["RentTaxVN — " + t("pr_tax")],
      [t("f_t_year"), state.tYear],
      [t("f_t_type"), state.tType],
      [t("f_t_rent"), [state.tRent, "n"]],
      [t("f_t_months"), [state.tMonths, "n"]],
      [t("f_t_other"), [state.tOther, "n"]],
      [t("r_t_rev"), [Math.round(g.rev), "n"]],
      [t("r_t_threshold"), [R.threshold, "n"]],
      [t("r_t_vatrate"), [Math.round(g.vatRate * 10000) / 100, "n"]],
      [t("r_t_vat"), [Math.round(g.vat), "n"]],
      [t("r_t_pitbase"), [Math.round(g.pitBase), "n"]],
      [t("r_t_pitb"), [Math.round(g.pitRaw), "n"]],
      [t("r_t_redrate"), [Math.round(g.redAmt), "n"]],
      [t("r_t_pita"), [Math.round(g.pit), "n"]],
      [t("r_t_total"), [Math.round(g.total), "n"]],
      [t("r_t_effrate"), [Math.round(g.effRate * 10000) / 100, "n"]],
      [t("r_t_aftertax"), [Math.round(g.afterMonth), "n"]],
      [t("r_t_old"), [Math.round(g.oldTotal), "n"]],
      [t("r_t_save"), [Math.round(g.save), "n"]]
    ];
    var multi = [
      ["RentTaxVN — " + t("pr_cmp")],
      [t("alloc_head")[0], t("alloc_head")[1], t("alloc_head")[2], t("alloc_head")[3], t("alloc_head")[4], t("alloc_head")[5]]
    ];
    m.rows.forEach(function (r, i) {
      multi.push(["#" + (i + 1), Math.round(r.rev), Math.round(r.ded), Math.round(r.base), Math.round(r.vat), Math.round(r.pit)]);
    });
    multi.push([t("alloc_total"), Math.round(m.totalRev), Math.round(m.dedUsed), Math.round(Math.max(0, m.totalRev - m.dedUsed)), Math.round(m.totalVat), Math.round(m.totalPit)]);
    multi.push([]);
    multi.push([t("ladder_head")[0], t("ladder_head")[1], t("ladder_head")[2], t("ladder_head")[3]]);
    D.ladder.forEach(function (monthly) {
      var r = ladderRow(monthly);
      multi.push([monthly, Math.round(r.rev), Math.round(r.vat), Math.round(r.total)]);
    });
    multi.push([]);
    multi.push([t("vs_head")[0], t("vs_head")[1], t("vs_head")[2], t("vs_head")[3]]);
    D.vs.forEach(function (monthly) {
      var r = vsRow(monthly);
      multi.push([monthly, Math.round(r.oldT), Math.round(r.newT), Math.round(r.save)]);
    });
    var thr = [
      ["RentTaxVN — " + t("pr_thr")],
      [t("f_h_rev"), [state.hRev, "n"]],
      [t("f_h_tenant"), state.hTenant ? "Y" : "N"],
      [t("f_h_mode"), state.hMode],
      [t("res_h_group_lbl"), state.hRev <= R.threshold ? "≤ 1 tỷ" : (state.hRev <= R.redLimit ? "1 – 10 tỷ" : "> 10 tỷ")],
      [t("h_lbl_vat"), document.getElementById("h-vat") ? document.getElementById("h-vat").textContent : ""],
      [t("h_lbl_pit"), document.getElementById("h-pit") ? document.getElementById("h-pit").textContent : ""],
      [t("h_lbl_filing"), document.getElementById("h-filing") ? document.getElementById("h-filing").textContent : ""],
      [t("h_lbl_invoice"), document.getElementById("h-invoice") ? document.getElementById("h-invoice").textContent : ""],
      [t("h_lbl_forms"), document.getElementById("h-forms") ? document.getElementById("h-forms").textContent : ""],
      [t("h_lbl_deadline"), document.getElementById("h-deadline") ? document.getElementById("h-deadline").textContent : ""],
      [],
      [t("grp_title")]
    ];
    UI.grp_rows.forEach(function (r) { thr.push(r); });
    thr.push([]);
    UI.thr_notes.forEach(function (n) { thr.push([n]); });
    var sch = [
      ["RentTaxVN — " + t("pr_sch")],
      [t("cd_d1"), dday(D.deadlines.d2026)], [t("cd_d2"), dday(D.deadlines.h1_2027)],
      [t("cd_d3"), dday(D.deadlines.d2027)], [t("cd_d4"), dday(D.deadlines.law2027)],
      [t("cd_d5"), dday(D.deadlines.qt_salary)], [t("cd_d6"), dday(D.deadlines.tet2027)],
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
      sheet("Summary", summary) + sheet("Rental_Tax", tax) + sheet("Multi_Contract", multi) +
      sheet("Threshold_ESign", thr) + sheet("Schedule_Penalty", sch) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "RentTaxVN_" + LANG + ".xls";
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
    lines.push("RentTaxVN — Vietnam rental tax " + state.tYear + " (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("r_t_rev") + ": " + fmtV(g.rev) + " · " + (g.lodge ? t("opt_type_lodge") : t("opt_type_rent")));
    lines.push(t("r_t_status") + ": " + (g.taxable ? t("thr_above") : t("thr_below")));
    lines.push(t("r_t_vat") + ": " + fmtV(g.vat));
    lines.push(t("r_t_pitb") + ": " + fmtV(g.pitRaw) + " → " + t("r_t_pita") + ": " + fmtV(g.pit));
    lines.push(t("r_t_total") + ": " + fmtV(g.total) + " (" + pctFmt(g.effRate, 2) + ")");
    lines.push(t("r_t_aftertax") + ": " + fmtV(g.afterMonth));
    lines.push(t("cd_d1") + ": " + D.deadlines.d2026 + " (" + dday(D.deadlines.d2026) + ")");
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
        if (id === "t-months") v = Math.max(0, Math.min(12, Math.round(v)));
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
      var g = calcTax(state);
      var arr = getScenarios();
      arr.unshift({ name: name, meta: fmtV(g.total) + " · " + fmtN(g.rev) + " ₫", state: snapshotState(), at: Date.now() });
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
