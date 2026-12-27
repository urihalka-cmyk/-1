/* FreelanceTaxKR 2027 — app.js */
(function () {
  "use strict";
  var CFG = window.FT_CONFIG || {};
  var LANG = document.documentElement.getAttribute("data-lang") || "en";
  var I18N = window.FT_I18N || {};
  var D = I18N[LANG] || I18N.en || I18N.ko || {};
  var UI = D.ui || {};
  var R = D.rates || {};
  function t(k) { var v = UI[k]; return (v === undefined) ? k : v; }
  var ROWS = window.FTR_RATES || [];
  var MAP = {};
  ROWS.forEach(function (r) { MAP[r[0]] = r; });
  var COMMON = D.common || [];
  var COMMON_SET = {};
  COMMON.forEach(function (c) { COMMON_SET[c] = true; });

  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }
  function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function fmtN(n) { if (!isFinite(n)) return "0"; return Math.round(n).toLocaleString("en-US"); }
  function fmtWon(n) { return LANG === "ko" ? fmtN(n) + "원" : "₩" + fmtN(n); }
  function fmtPct(x, d) { return (x * 100).toFixed(d === undefined ? 1 : d) + "%"; }
  function signed(n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + fmtN(Math.abs(n)); }
  function parseNum(v) { if (typeof v === "number") return v; var s = String(v || "").replace(/[^0-9.\-]/g, ""); var n = parseFloat(s); return isFinite(n) ? n : 0; }

  /* ---------- state ---------- */
  var DEF = D.defaults || {};
  var state = {};
  function clone(o) { var c = {}; for (var k in o) { if (Object.prototype.hasOwnProperty.call(o, k)) c[k] = o[k]; } return c; }

  var IDS = {
    rev: "f-rev", code: "f-code", method: "f-method", major: "f-major", actual: "f-actual", other: "f-other",
    prior: "f-prior", wh: "f-wh", interim: "f-interim", deps: "f-deps", senior: "f-senior", disabled: "f-disabled",
    npc: "f-npc", yellow: "f-yellow", ps: "f-ps", irp: "f-irp"
  };
  var CHKS = { spouse: "f-spouse", single: "f-single", female: "f-female" };

  function readState() {
    var s = clone(state);
    for (var k in IDS) { var el = document.getElementById(IDS[k]); if (el) { s[k] = (k === "code" || k === "method" || k === "wh") ? el.value : parseNum(el.value); } }
    for (var c in CHKS) { var cb = document.getElementById(CHKS[c]); if (cb) s[c] = cb.checked ? 1 : 0; }
    var jg = document.getElementById("f-jgroup"); if (jg) s.jgroup = jg.value;
    var jp = document.getElementById("f-jprior"); if (jp) s.jprior = parseNum(jp.value);
    var jc = document.getElementById("f-jcur"); if (jc) s.jcur = parseNum(jc.value);
    return s;
  }
  function writeState(s) {
    for (var k in IDS) { var el = document.getElementById(IDS[k]); if (el) { el.value = (k === "code" || k === "method" || k === "wh") ? s[k] : fmtPlain(s[k]); } }
    for (var c in CHKS) { var cb = document.getElementById(CHKS[c]); if (cb) cb.checked = !!s[c]; }
    var jg = document.getElementById("f-jgroup"); if (jg) jg.value = s.jgroup || "human";
    var jp = document.getElementById("f-jprior"); if (jp) jp.value = fmtPlain(s.jprior);
    var jc = document.getElementById("f-jcur"); if (jc) jc.value = fmtPlain(s.jcur);
  }
  function fmtPlain(n) { n = Math.round(Number(n) || 0); return n ? n.toLocaleString("en-US") : "0"; }

  function loadSaved() {
    try { var raw = localStorage.getItem("ft_state_v1"); if (raw) { var o = JSON.parse(raw); for (var k in o) { if (o[k] !== undefined) state[k] = o[k]; } } } catch (e) {}
  }
  function persist() { try { localStorage.setItem("ft_state_v1", JSON.stringify(state)); } catch (e) {} }

  /* ---------- tax logic ---------- */
  function rowOf(code) { return MAP[code] || MAP["940926"]; }
  function groupOf(code) { var r = rowOf(code); return (R.groups && R.groups[r[6]]) ? R.groups[r[6]] : { simple: 24000000, book: 75000000, honest: 500000000 }; }
  function simpleExpense(rev, r) {
    if (r[4] !== null && r[4] !== undefined) {
      var th = R.humanBaseThreshold || 40000000;
      return Math.min(rev, th) * (r[3] / 100) + Math.max(0, rev - th) * (r[4] / 100);
    }
    return rev * (r[3] / 100);
  }
  function standardExpense(rev, r, major) { return Math.min(rev, (major || 0) + rev * (r[5] / 100)); }
  function yellowLimit(biz) {
    var lim = R.yellowLimits || [[40000000, 6000000], [60000000, 5000000], [100000000, 4000000], [null, 2000000]];
    for (var i = 0; i < lim.length; i++) { if (lim[i][0] === null || biz <= lim[i][0]) return lim[i][1]; }
    return 2000000;
  }
  function bracketOf(base) {
    var br = R.brackets || [];
    for (var i = 0; i < br.length; i++) { if (br[i].up === null || base <= br[i].up) return br[i]; }
    return br[br.length - 1];
  }
  function simpleEligible(st) { var g = groupOf(st.code); return (st.prior < g.simple) && (st.rev < g.book); }

  function compute(st) {
    var r = rowOf(st.code);
    var rev = Math.max(0, st.rev || 0);
    var exp;
    if (st.method === "actual") exp = Math.min(rev, st.actual || 0);
    else if (st.method === "standard") exp = standardExpense(rev, r, st.major || 0);
    else exp = Math.min(rev, simpleExpense(rev, r));
    var biz = Math.max(0, rev - exp);
    var other = Math.max(0, st.other || 0);
    var income = biz + other;
    var personal = (R.basicDeduction || 1500000) * (1 + (st.spouse ? 1 : 0) + (st.deps || 0))
      + (R.seniorExtra || 1000000) * (st.senior || 0) + (R.disabledExtra || 2000000) * (st.disabled || 0)
      + (st.single ? (R.singleParentExtra || 1000000) : 0) + (st.female ? (R.femaleHeadExtra || 500000) : 0);
    var npc = Math.min(st.npc || 0, income);
    var yLim = yellowLimit(biz);
    var yellow = Math.min(st.yellow || 0, yLim);
    var ded = Math.min(income, personal + npc + yellow);
    var base = Math.max(0, income - ded);
    var b = bracketOf(base);
    var calc = Math.max(0, Math.floor(base * b.rate - b.ded));
    var psCap = Math.min(st.ps || 0, R.pensionSavingLimit || 6000000);
    var pBase = psCap + Math.min(st.irp || 0, (R.pensionTotalLimit || 9000000) - psCap);
    var pRate = income <= (R.pensionRateCut || 45000000) ? (R.pensionRateLow || 0.15) : (R.pensionRateHigh || 0.12);
    var pCreditRaw = Math.round(pBase * pRate);
    var pCredit = Math.min(calc, pCreditRaw);
    var stdCredit = pCreditRaw > 0 ? 0 : Math.min(calc, R.standardTaxCredit || 70000);
    var credit = Math.min(calc, pCredit + stdCredit);
    var det = Math.max(0, calc - credit);
    var local = Math.round(det * 0.1);
    var total = det + local;
    var whRate = st.wh === "2.2" ? (R.wh2027 || 0.022) : (R.wh2026 || 0.033);
    var withheld = Math.round(rev * whRate);
    var prepaid = withheld + (st.interim || 0);
    var settle = total - prepaid;
    return {
      r: r, rev: rev, exp: exp, biz: biz, other: other, income: income, personal: personal, npc: npc,
      yellow: yellow, yLim: yLim, ded: ded, base: base, bracket: b, calc: calc, pBase: pBase, pRate: pRate,
      pCredit: pCredit, stdCredit: stdCredit, credit: credit, det: det, local: local, total: total,
      whRate: whRate, withheld: withheld, prepaid: prepaid, settle: settle,
      eff: rev > 0 ? total / rev : 0, month0: (rev - withheld) / 12, month1: (rev - total) / 12
    };
  }
  function settleText(s) { return s >= 0 ? t("res_due") + " " + fmtWon(s) : t("res_refund") + " " + fmtWon(-s); }
  function settleShort(s) { return s >= 0 ? "+" + fmtN(s) : "−" + fmtN(-s); }

  /* ---------- pro / license ---------- */
  var pro = false;
  try { pro = !!localStorage.getItem("ft_pro_key"); } catch (e) {}

  /* ---------- tabs ---------- */
  var activeTab = "tax";
  function setTab(name) {
    activeTab = name;
    $$(".out-tab").forEach(function (b) {
      var on = b.getAttribute("data-tab") === name;
      b.classList.toggle("active", on); b.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === name); });
  }

  /* ---------- render: tab 1 ---------- */
  function renderTax(s) {
    var g = compute(s);
    var tag = $("#res-tag"); var big = $("#res-settle");
    big.classList.remove("pos", "neg");
    if (g.settle > 0) { tag.textContent = t("res_due"); big.textContent = fmtWon(g.settle); big.classList.add("neg"); }
    else if (g.settle < 0) { tag.textContent = t("res_refund"); big.textContent = fmtWon(-g.settle); big.classList.add("pos"); }
    else { tag.textContent = t("res_lbl"); big.textContent = "0"; }
    function set(id, v) { var e = document.getElementById(id); if (e) e.textContent = v; }
    set("r-rev", fmtWon(g.rev));
    set("r-exp", "−" + fmtWon(g.exp) + " (" + fmtPct(g.rev > 0 ? g.exp / g.rev : 0, 1) + ")");
    set("r-biz", fmtWon(g.biz));
    set("r-other", fmtWon(g.other));
    set("r-income", fmtWon(g.income));
    set("r-ded", "−" + fmtWon(g.ded));
    set("r-base", fmtWon(g.base));
    var up = g.bracket.up === null ? "∞" : fmtN(g.bracket.up);
    set("r-brk", (g.bracket.rate * 100) + "% · ≤ " + up);
    set("r-calc", fmtWon(g.calc));
    set("r-credit", "−" + fmtWon(g.credit));
    set("r-det", fmtWon(g.det));
    set("r-local", fmtWon(g.local));
    set("r-total", fmtWon(g.total));
    set("r-prepaid", "−" + fmtWon(g.prepaid));
    set("r-settle", settleText(g.settle));
    set("r-eff", fmtPct(g.eff, 2));
    set("r-month0", fmtWon(g.month0));
    set("r-month1", fmtWon(g.month1));
    var adv = $("#tax-advice");
    var extra = "";
    if (s.method === "simple" && !simpleEligible(s)) extra = '<div class="warn-callout">' + esc(t("cmp_simple_blocked")) + "</div>";
    if (adv) {
      var msg = g.settle > 0 ? t("adv_due") : (g.settle < 0 ? t("adv_refund") : t("adv_zero"));
      adv.innerHTML = '<p class="calc-note" style="margin-top:10px">' + esc(msg) + "</p>" + extra;
    }
    var rc = document.getElementById("rate-cur-code");
    if (rc) renderRateCurrent(g);
  }

  /* ---------- render: tab 2 ---------- */
  var rateLimit = 60;
  function rateRowsForQuery(q) {
    var src = pro ? ROWS : ROWS.filter(function (r) { return COMMON_SET[r[0]]; });
    if (!q) return src;
    var k = q.toLowerCase();
    return src.filter(function (r) { return (r[0] + " " + r[1] + " " + r[2]).toLowerCase().indexOf(k) >= 0; });
  }
  function simpleCell(r) {
    if (r[4] !== null && r[4] !== undefined) return r[3].toFixed(1) + "% + " + r[4].toFixed(1) + "%";
    return r[3].toFixed(1) + "%";
  }
  function renderRateCurrent(g) {
    var r = g ? g.r : rowOf(state.code);
    var a = document.getElementById("rate-cur-code"); if (a) a.textContent = r[0];
    var b = document.getElementById("rate-cur-name"); if (b) b.textContent = r[2];
    var c = document.getElementById("rate-cur-simple"); if (c) c.textContent = simpleCell(r);
    var d = document.getElementById("rate-cur-std"); if (d) d.textContent = r[5].toFixed(1) + "%";
  }
  function renderRate() {
    var qi = document.getElementById("rate-q");
    var q = qi ? qi.value.trim() : "";
    var rows = rateRowsForQuery(q);
    var body = document.getElementById("rate-body");
    if (!body) return;
    var shown = rows.slice(0, pro ? rateLimit : rows.length);
    var html = "";
    shown.forEach(function (r) {
      html += "<tr><td><code>" + esc(r[0]) + "</code></td><td>" + esc(r[2]) + "</td><td class='num'>" + esc(simpleCell(r)) +
        "</td><td class='num'>" + r[5].toFixed(1) + "%</td><td><button type='button' class='btn btn-sm btn-ghost rate-btn' data-apply='" + esc(r[0]) + "'>" + esc(t("rate_apply")) + "</button></td></tr>";
    });
    if (!rows.length) html = '<tr><td colspan="5">' + esc(t("rate_no_result")) + "</td></tr>";
    body.innerHTML = html;
    var cnt = document.getElementById("rate-count");
    if (cnt) cnt.textContent = (pro ? rows.length : Math.min(rows.length, COMMON.length)) + " · " + t("rate_count") + (pro ? "" : " (free: " + COMMON.length + "/" + ROWS.length + ")");
    var more = document.getElementById("rate-more");
    if (more) {
      if (!pro) more.innerHTML = '<button type="button" class="btn btn-sm btn-ghost" data-open-pro>' + esc(t("rate_pro_more")) + "</button>";
      else if (rows.length > shown.length) more.innerHTML = '<button type="button" class="btn btn-sm btn-ghost" id="rate-more-btn">' + esc(t("rate_free_more")) + " (" + (rows.length - shown.length) + ")</button>";
      else more.innerHTML = "";
      var mb = document.getElementById("rate-more-btn");
      if (mb) mb.addEventListener("click", function () { rateLimit += 60; renderRate(); });
    }
    body.querySelectorAll("button[data-apply]").forEach(function (b) {
      b.addEventListener("click", function () {
        applyIndustry(b.getAttribute("data-apply"));
      });
    });
    var lock = document.getElementById("rate-lock-note"); if (lock) lock.style.display = pro ? "none" : "";
    renderRateCurrent();
  }
  function applyIndustry(code) {
    var r = MAP[code]; if (!r) return;
    state.code = code;
    var sel = document.getElementById("f-code");
    if (sel) {
      var exists = false;
      for (var i = 0; i < sel.options.length; i++) { if (sel.options[i].value === code) { exists = true; break; } }
      if (!exists) { var o = document.createElement("option"); o.value = code; o.textContent = code + " · " + r[2]; sel.appendChild(o); }
      sel.value = code;
    }
    setTab("tax"); renderAll(); persist();
    toast(t("m_rate_applied"));
  }

  /* ---------- render: tab 3 ---------- */
  function taxFor(st, method) { var c = clone(st); c.method = method; return compute(c); }
  function renderCmp(s) {
    var g = compute(s);
    var mS = taxFor(s, "simple"), mT = taxFor(s, "standard"), mA = taxFor(s, "actual");
    var eligS = simpleEligible(s);
    var rows = [
      { key: "simple", g: mS, ok: eligS },
      { key: "std", g: mT, ok: true },
      { key: "actual", g: mA, ok: (s.actual || 0) > 0 }
    ];
    var best = null;
    rows.forEach(function (x) { if (x.ok && (!best || x.g.total < best.g.total)) best = x; });
    if (!best) best = rows[1];
    var min = best.g.total;
    var names = { simple: t("m_simple"), std: t("m_std"), actual: t("m_actual") };
    var html = "";
    rows.forEach(function (x) {
      var nm = names[x.key] + (x.ok ? "" : " *");
      html += "<tr><td>" + esc(nm) + "</td><td class='num'>" + fmtWon(x.g.biz) + "</td><td class='num'>" + fmtWon(x.g.total) +
        "</td><td class='num'>" + (x.g.total - min > 0 ? "+" + fmtWon(x.g.total - min) : "0") + "</td></tr>";
    });
    document.getElementById("cmp-body").innerHTML = html;
    document.getElementById("cmp-best").textContent = t("cmp_best") + names[best.key] + (eligS ? "" : " · " + t("cmp_simple_blocked"));
    var rc = document.getElementById("res-cmp"); if (rc) rc.textContent = names[best.key];
    var rcS = document.getElementById("res-cmp-save");
    if (rcS) rcS.textContent = fmtWon(Math.max(0, mS.total - best.g.total));
    var rcT = document.getElementById("res-cmp-tax"); if (rcT) rcT.textContent = fmtWon(best.g.total);

    /* tax-saving levers */
    var base = g;
    var sv = [];
    var c1 = clone(s); c1.yellow = g.yLim; var t1 = compute(c1);
    sv.push([t("s_yellow"), fmtWon(Math.max(0, g.yLim - (s.yellow || 0))), fmtWon(g.yLim), fmtWon(Math.max(0, base.total - t1.total))]);
    var c2 = clone(s); c2.ps = Math.max(s.ps || 0, R.pensionSavingLimit || 6000000); var t2 = compute(c2);
    sv.push([t("s_pension"), fmtWon(Math.max(0, (R.pensionSavingLimit || 6000000) - (s.ps || 0))), fmtWon(Math.min(c2.ps, R.pensionSavingLimit || 6000000)), fmtWon(Math.max(0, base.total - t2.total))]);
    var c3 = clone(s); c3.irp = (s.irp || 0) + Math.max(0, (R.pensionTotalLimit || 9000000) - Math.min(s.ps || 0, R.pensionSavingLimit || 6000000) - (s.irp || 0)); var t3 = compute(c3);
    sv.push([t("s_irp"), fmtWon(Math.max(0, (R.pensionTotalLimit || 9000000) - Math.min(s.ps || 0, R.pensionSavingLimit || 6000000) - (s.irp || 0))), fmtWon(c3.irp), fmtWon(Math.max(0, base.total - t3.total))]);
    var c4 = clone(s); c4.npc = 0; var t4 = compute(c4);
    sv.push([t("s_ins"), fmtWon(s.npc || 0), fmtWon(g.npc), fmtWon(Math.max(0, t4.total - base.total))]);
    var sh = "";
    sv.forEach(function (x) { sh += "<tr><td>" + esc(x[0]) + "</td><td class='num'>" + esc(x[1]) + "</td><td class='num'>" + esc(x[2]) + "</td><td class='num'>" + esc(x[3]) + "</td></tr>"; });
    document.getElementById("save-body").innerHTML = sh;

    /* withholding 3.3% vs 2.2% */
    var w33 = Math.round(g.rev * (R.wh2026 || 0.033)), w22 = Math.round(g.rev * (R.wh2027 || 0.022));
    var st33 = g.total - (w33 + (s.interim || 0)), st22 = g.total - (w22 + (s.interim || 0));
    var wh = "";
    wh += "<tr><td>" + esc(t("wh_annual")) + "</td><td class='num'>" + fmtWon(w33) + "</td><td class='num'>" + fmtWon(w22) + "</td><td class='num'>−" + fmtWon(w33 - w22) + "</td></tr>";
    wh += "<tr><td>" + esc(t("wh_month")) + "</td><td class='num'>" + fmtWon(w33 / 12) + "</td><td class='num'>" + fmtWon(w22 / 12) + "</td><td class='num'>−" + fmtWon((w33 - w22) / 12) + "</td></tr>";
    wh += "<tr><td>" + esc(t("wh_settle")) + "</td><td class='num'>" + esc(settleText(st33)) + "</td><td class='num'>" + esc(settleText(st22)) + "</td><td class='num'>" + esc(signed(st22 - st33)) + "</td></tr>";
    document.getElementById("wh-body").innerHTML = wh;

    /* refund scan */
    var levels = [20000000, 30000000, 40000000, 50000000, 70000000, 100000000];
    var sc = "";
    levels.forEach(function (lv) {
      var c = clone(s); c.rev = lv; c.interim = 0;
      var gg = compute(c);
      sc += "<tr><td class='num'>" + fmtWon(lv) + "</td><td class='num'>" + fmtWon(gg.exp) + "</td><td class='num'>" + fmtWon(gg.total) + "</td><td class='num'>" + esc(settleText(gg.settle)) + "</td></tr>";
    });
    document.getElementById("scan-body").innerHTML = sc;
  }

  /* ---------- render: tab 4 ---------- */
  function renderSch() {
    var grp = (document.getElementById("f-jgroup") || {}).value || "human";
    var prior = parseNum((document.getElementById("f-jprior") || {}).value);
    var cur = parseNum((document.getElementById("f-jcur") || {}).value);
    var g = (R.groups && R.groups[grp]) || { simple: 36000000, book: 75000000, honest: 500000000 };
    function set(id, v) { var e = document.getElementById(id); if (e) e.textContent = v; }
    set("j-book", prior >= g.book ? t("j_book_yes") : t("j_book_no"));
    var simpleOk = (prior < g.simple) && (cur < g.book);
    set("j-simple", simpleOk ? t("j_simple_yes") : t("j_simple_no"));
    set("j-honest", cur >= g.honest ? t("j_honest_yes") : t("j_honest_no"));

    /* penalty */
    var ptax = parseNum((document.getElementById("f-pen-tax") || {}).value);
    var pdays = parseNum((document.getElementById("f-pen-days") || {}).value);
    var late = Math.round(ptax * (R.lateRate || 0.00022) * pdays);
    set("p-tax-row", fmtWon(ptax));
    set("p-late", fmtWon(late));
    set("p-total", fmtWon(ptax + late));
    set("pen-d30", fmtWon(Math.round(ptax * (R.lateRate || 0.00022) * 30)));
    set("pen-d60", fmtWon(Math.round(ptax * (R.lateRate || 0.00022) * 60)));
    set("pen-d90", fmtWon(Math.round(ptax * (R.lateRate || 0.00022) * 90)));
    set("res-pen", fmtWon(ptax + late));

    /* instalment */
    var stax = parseNum((document.getElementById("f-split-tax") || {}).value);
    var defer = 0;
    if (stax > 20000000) defer = Math.min(stax * 0.5, stax - 10000000);
    else if (stax > 10000000) defer = stax - 10000000;
    set("split-r1", fmtWon(stax - defer));
    set("split-r2", defer > 0 ? fmtWon(defer) : "—");
  }
  function fillSchedule() {
    var tb = document.getElementById("sched-body"); if (!tb) return;
    var rows = UI.sched_rows || [];
    tb.innerHTML = rows.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("");
  }
  function applyDday() {
    var now = new Date(); var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    (D.deadlines || []).forEach(function (d) {
      var el = document.getElementById("cd-" + d.id); if (!el) return;
      var parts = d.date.split("-"); var dt = new Date(+parts[0], +parts[1] - 1, +parts[2]);
      var days = Math.round((dt - today) / 86400000);
      el.textContent = days >= 0 ? "D-" + days : "D+" + (-days);
    });
  }

  /* ---------- render all ---------- */
  function renderAll() {
    state = readState();
    renderTax(state); renderCmp(state); renderRate(); renderSch();
    if (!penInit) { penInit = true; }
  }
  var penInit = false;

  /* ---------- toast ---------- */
  var toastTimer = null;
  function toast(msg) {
    var el = document.getElementById("toast"); if (!el) return;
    el.textContent = msg; el.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  /* ---------- modals ---------- */
  function openModal(id) { var m = document.getElementById(id); if (m) m.hidden = false; }
  function closeModals() { $$(".modal-backdrop").forEach(function (m) { m.hidden = true; }); }
  function openPro() { updateProUI(); openModal("pro-modal"); }
  function updateProUI() {
    var box = document.getElementById("pro-active-box"); if (box) box.hidden = !pro;
    var cta = document.getElementById("pro-cta-box"); if (cta) cta.style.display = pro ? "none" : "";
  }

  function verifyLicense() {
    var inp = document.getElementById("pro-license-input");
    var msg = document.getElementById("pro-license-msg");
    var key = (inp && inp.value || "").trim();
    if (!key) { msg.textContent = t("m_lic_empty"); return; }
    msg.textContent = "…";
    var body = new URLSearchParams();
    body.set("product_id", CFG.licenseProductId || "");
    body.set("license_key", key);
    body.set("increment_uses_count", "false");
    fetch(CFG.licenseEndpoint || "https://api.gumroad.com/v2/licenses/verify", { method: "POST", body: body })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.success) {
          pro = true; try { localStorage.setItem("ft_pro_key", key); } catch (e) {}
          msg.textContent = t("m_lic_ok"); toast(t("m_lic_ok")); updateProUI(); renderAll();
        } else { msg.textContent = t("m_lic_bad"); }
      })
      .catch(function () { msg.textContent = t("m_lic_net"); });
  }
  function deactivatePro() {
    pro = false; try { localStorage.removeItem("ft_pro_key"); } catch (e) {}
    toast(t("m_pro_off")); updateProUI(); renderAll();
  }

  /* ---------- scenarios ---------- */
  function getScenarios() { try { return JSON.parse(localStorage.getItem("ft_scenarios_v1") || "[]"); } catch (e) { return []; } }
  function setScenarios(a) { try { localStorage.setItem("ft_scenarios_v1", JSON.stringify(a)); } catch (e) {} }
  function renderScenarios() {
    if (!pro) return;
    var list = document.getElementById("tpl-list"); if (!list) return;
    var arr = getScenarios();
    var empty = document.getElementById("tpl-empty"); if (empty) empty.style.display = arr.length ? "none" : "";
    list.innerHTML = arr.map(function (s, i) {
      return '<li class="saved-item"><span>' + esc(s.name) + ' <small>' + esc(s.sub || "") + '</small></span><span class="saved-actions"><button type="button" class="btn btn-sm btn-ghost" data-load="' + i + '">' + esc(t("tpl_load")) + '</button><button type="button" class="btn btn-sm btn-ghost" data-del="' + i + '">' + esc(t("tpl_del")) + '</button></span></li>';
    }).join("");
    list.querySelectorAll("button[data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr2 = getScenarios(); var item = arr2[+b.getAttribute("data-load")]; if (!item) return;
        state = clone(item.st); writeState(state); renderAll(); persist(); closeModals(); toast(t("m_loaded"));
      });
    });
    list.querySelectorAll("button[data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr2 = getScenarios(); arr2.splice(+b.getAttribute("data-del"), 1); setScenarios(arr2); renderScenarios(); toast(t("m_deleted"));
      });
    });
  }
  function saveScenario() {
    if (!pro) { closeModals(); openPro(); return; }
    var nameEl = document.getElementById("tpl-name");
    var name = (nameEl && nameEl.value || "").trim();
    if (!name) { toast(t("m_saved_no")); return; }
    var arr = getScenarios();
    if (arr.length >= 40) { toast(t("m_max_saved")); return; }
    state = readState();
    var g = compute(state);
    arr.push({ name: name, sub: fmtWon(state.rev) + " · " + settleShort(g.settle), st: clone(state), ts: Date.now() });
    setScenarios(arr); if (nameEl) nameEl.value = ""; renderScenarios(); toast(t("m_saved"));
  }

  /* ---------- copy ---------- */
  function copySummary() {
    var s = readState(); var g = compute(s);
    var lines = [
      "FreelanceTaxKR — " + t("p_title"),
      t("r_rev") + ": " + fmtWon(g.rev),
      t("r_exp") + ": " + fmtWon(g.exp),
      t("r_biz") + ": " + fmtWon(g.biz),
      t("r_income") + ": " + fmtWon(g.income),
      t("r_ded") + ": " + fmtWon(g.ded),
      t("r_base") + ": " + fmtWon(g.base),
      t("r_calc") + ": " + fmtWon(g.calc),
      t("r_credit") + ": " + fmtWon(g.credit),
      t("r_total") + ": " + fmtWon(g.total),
      t("r_prepaid") + ": " + fmtWon(g.prepaid),
      t("r_settle") + ": " + settleText(g.settle),
      t("r_eff") + ": " + fmtPct(g.eff, 2),
      "https://urihalka-cmyk.github.io/-1/freelancetaxkr/"
    ];
    var txt = lines.join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast(t("m_copied")); }, function () { toast(t("m_copied")); });
    } else { toast(t("m_copied")); }
  }

  /* ---------- print ---------- */
  function pRow(label, val, tot) { return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>"; }
  function sheetHead(title) {
    return '<div class="p-head"><div><div class="p-brand">FreelanceTaxKR</div><div class="p-sub">' + esc(t("p_title")) + '</div></div><div class="p-meta"><div>' + esc(t("p_date")) + ": " + new Date().toLocaleDateString("en-GB") + '</div><div>₩ · KRW · ' + esc(LANG.toUpperCase()) + '</div></div></div><h1>' + esc(title) + "</h1>";
  }
  function printSection(which) {
    var s = readState(); var g = compute(s);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("p_wm")) + "</div>";
    var out = "";
    if (which === "tax" || which === "all") {
      var rows = [
        [t("r_rev"), fmtWon(g.rev)], [t("r_exp"), fmtWon(g.exp)], [t("r_biz"), fmtWon(g.biz)], [t("r_other"), fmtWon(g.other)],
        [t("r_income"), fmtWon(g.income)], [t("r_ded"), fmtWon(g.ded)], [t("r_base"), fmtWon(g.base)],
        [t("r_brk"), (g.bracket.rate * 100) + "%"], [t("r_calc"), fmtWon(g.calc)], [t("r_credit"), fmtWon(g.credit)],
        [t("r_det"), fmtWon(g.det)], [t("r_local"), fmtWon(g.local)], [t("r_total"), fmtWon(g.total)],
        [t("r_prepaid"), fmtWon(g.prepaid)], [t("r_settle"), settleText(g.settle)], [t("r_eff"), fmtPct(g.eff, 2)],
        [t("r_month0"), fmtWon(g.month0)], [t("r_month1"), fmtWon(g.month1)]
      ];
      var body = ""; rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 12 || i === 14); });
      out += '<div class="p-sheet">' + sheetHead(t("tab_tax")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_total")) + "</span><b>" + esc(fmtWon(g.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_prepaid")) + "</span><b>" + esc(fmtWon(g.prepaid)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_settle")) + "</span><b>" + esc(settleText(g.settle)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "rate" || which === "all") {
      var r = rowOf(s.code);
      var rows2 = [[t("rate_head")[0], r[0]], [t("rate_head")[1], r[2]], [t("rate_head")[2], simpleCell(r) + "%"], [t("rate_head")[3], r[5].toFixed(1) + "%"]];
      var b2 = ""; rows2.forEach(function (x) { b2 += pRow(x[0], x[1]); });
      out += '<div class="p-sheet">' + sheetHead(t("tab_rate")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("rate_head")[2]) + "</span><b>" + esc(simpleCell(r) + "%") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("rate_head")[3]) + "</span><b>" + esc(r[5].toFixed(1) + "%") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("rate_note")) + "</p>" + wm + "</div>";
    }
    if (which === "cmp" || which === "all") {
      var names = { simple: t("m_simple"), std: t("m_std"), actual: t("m_actual") };
      var mets = [["simple", simpleEligible(s)], ["std", true], ["actual", (s.actual || 0) > 0]];
      var b3 = "";
      mets.forEach(function (mt) { var c = clone(s); c.method = mt[0]; var gg = compute(c); b3 += pRow(names[mt[0]] + (mt[1] ? "" : " *"), fmtWon(gg.biz) + " → " + fmtWon(gg.total)); });
      var w33 = Math.round(g.rev * (R.wh2026 || 0.033)), w22 = Math.round(g.rev * (R.wh2027 || 0.022));
      b3 += pRow(t("wh_annual") + " (3.3% → 2.2%)", fmtWon(w33) + " → " + fmtWon(w22));
      b3 += pRow(t("wh_settle") + " (2.2%)", settleText(g.total - (w22 + (s.interim || 0))));
      out += '<div class="p-sheet">' + sheetHead(t("tab_cmp")) +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sch" || which === "all") {
      var rows4 = [];
      for (var i = 1; i <= 8; i++) { var el = document.getElementById("cd-d" + i); rows4.push([t("cd_d" + i), el ? el.textContent : ""]); }
      var ptax = parseNum((document.getElementById("f-pen-tax") || {}).value);
      var pdays = parseNum((document.getElementById("f-pen-days") || {}).value);
      rows4.push([t("f_pen_tax"), fmtWon(ptax)]);
      rows4.push([t("r_p_late") + " (" + pdays + ")", fmtWon(Math.round(ptax * (R.lateRate || 0.00022) * pdays))]);
      var b4 = ""; rows4.forEach(function (x) { b4 += pRow(x[0], x[1]); });
      out += '<div class="p-sheet">' + sheetHead(t("tab_sch")) +
        '<table class="p-table"><tbody>' + b4 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    var pa = document.getElementById("print-area"); if (pa) pa.innerHTML = out;
  }
  function doPrint(which) {
    if (which === "all" && !pro) { openPro(); return; }
    printSection(which);
    if (!pro && which !== "all") toast(t("m_print_free"));
    setTimeout(function () { window.print(); }, 80);
  }

  /* ---------- excel (.xls SpreadsheetML) ---------- */
  function xmlEsc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function cell(v, type) {
    if (type === "n" && isFinite(v)) return '<Cell><Data ss:Type="Number">' + v + "</Data></Cell>";
    return '<Cell><Data ss:Type="String">' + xmlEsc(v === undefined || v === null ? "" : v) + "</Data></Cell>";
  }
  function sheet(name, rows) {
    var out = '<Worksheet ss:Name="' + xmlEsc(name) + '"><Table>';
    rows.forEach(function (r) {
      out += "<Row>" + r.map(function (c) { if (Array.isArray(c)) return cell(c[0], c[1]); return cell(c); }).join("") + "</Row>";
    });
    return out + "</Table></Worksheet>";
  }
  function exportExcel() {
    if (!pro) { openPro(); toast(t("m_xls_free")); return; }
    var s = readState(); var g = compute(s);
    var summary = [
      ["FreelanceTaxKR — 2026 income tax report (2027 filing)"],
      [t("p_date"), new Date().toLocaleDateString("en-GB")],
      [t("f_ind"), g.r[0] + " " + g.r[2]],
      [t("r_rev"), [Math.round(g.rev), "n"]], [t("r_exp"), [Math.round(g.exp), "n"]], [t("r_biz"), [Math.round(g.biz), "n"]],
      [t("r_other"), [Math.round(g.other), "n"]], [t("r_income"), [Math.round(g.income), "n"]], [t("r_ded"), [Math.round(g.ded), "n"]],
      [t("r_base"), [Math.round(g.base), "n"]], [t("r_calc"), [Math.round(g.calc), "n"]], [t("r_credit"), [Math.round(g.credit), "n"]],
      [t("r_det"), [Math.round(g.det), "n"]], [t("r_local"), [Math.round(g.local), "n"]], [t("r_total"), [Math.round(g.total), "n"]],
      [t("r_prepaid"), [Math.round(g.prepaid), "n"]], [t("r_settle"), [Math.round(g.settle), "n"]], [t("r_eff"), [Math.round(g.eff * 10000) / 100, "n"]],
      [t("r_month0"), [Math.round(g.month0), "n"]], [t("r_month1"), [Math.round(g.month1), "n"]]
    ];
    var calcRows = [
      [t("r_rev"), [Math.round(g.rev), "n"]], [t("r_exp"), [Math.round(g.exp), "n"]], [t("r_biz"), [Math.round(g.biz), "n"]],
      [t("r_income"), [Math.round(g.income), "n"]], [t("r_ded"), [Math.round(g.ded), "n"]], [t("r_base"), [Math.round(g.base), "n"]],
      ["Rate", [g.bracket.rate, "n"]], ["Progressive deduction", [g.bracket.ded, "n"]], [t("r_calc"), [Math.round(g.calc), "n"]],
      ["Pension credit", [Math.round(g.pCredit), "n"]], ["Standard credit", [Math.round(g.stdCredit), "n"]],
      [t("r_det"), [Math.round(g.det), "n"]], [t("r_local"), [Math.round(g.local), "n"]], [t("r_total"), [Math.round(g.total), "n"]],
      [t("r_prepaid"), [Math.round(g.prepaid), "n"]], [t("r_settle"), [Math.round(g.settle), "n"]]
    ];
    var expRef = [[t("rate_head")[0], t("rate_head")[1], t("rate_head")[2], t("rate_head")[3]]];
    ROWS.forEach(function (r) { expRef.push([r[0], r[2], simpleCell(r), r[5]]); });
    var comp = [[t("cmp_head")[0], t("cmp_head")[1], t("cmp_head")[2]]];
    [["simple", t("m_simple")], ["standard", t("m_std")], ["actual", t("m_actual")]].forEach(function (m) {
      var c = clone(s); c.method = m[0]; var gg = compute(c); comp.push([m[1], [Math.round(gg.biz), "n"], [Math.round(gg.total), "n"]]);
    });
    var w33 = Math.round(g.rev * (R.wh2026 || 0.033)), w22 = Math.round(g.rev * (R.wh2027 || 0.022));
    var wh = [[t("wh_head")[0], t("wh_head")[1], t("wh_head")[2]],
      [t("wh_annual"), [w33, "n"], [w22, "n"]], [t("wh_month"), [Math.round(w33 / 12), "n"], [Math.round(w22 / 12), "n"]],
      [t("wh_settle"), [Math.round(g.total - w33 - (s.interim || 0)), "n"], [Math.round(g.total - w22 - (s.interim || 0)), "n"]]];
    var sched = [[t("sched_head")[0], t("sched_head")[1]]].concat((UI.sched_rows || []).map(function (r) { return [r[0], r[1]]; }));
    var inputs = [[t("r_rev"), [Math.round(s.rev), "n"]], ["Industry", s.code], ["Method", s.method], [t("f_major"), [Math.round(s.major || 0), "n"]],
      [t("f_actual"), [Math.round(s.actual || 0), "n"]], [t("f_other"), [Math.round(s.other || 0), "n"]], [t("f_prior"), [Math.round(s.prior || 0), "n"]],
      [t("f_spouse"), s.spouse ? 1 : 0], [t("f_deps"), [s.deps || 0, "n"]], [t("f_senior"), [s.senior || 0, "n"]], [t("f_disabled"), [s.disabled || 0, "n"]],
      [t("f_single"), s.single ? 1 : 0], [t("f_female"), s.female ? 1 : 0], [t("f_npc"), [Math.round(s.npc || 0), "n"]], [t("f_yellow"), [Math.round(s.yellow || 0), "n"]],
      [t("f_ps"), [Math.round(s.ps || 0), "n"]], [t("f_irp"), [Math.round(s.irp || 0), "n"]], [t("f_wh"), s.wh], [t("f_interim"), [Math.round(s.interim || 0), "n"]]];
    var xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Tax_Calc", calcRows) + sheet("Expense_Ref", expRef) + sheet("Compare_Methods", comp) +
      sheet("Withholding", wh) + sheet("Schedule_2027", sched) + sheet("Inputs", inputs) + "</Workbook>";
    var blob = new Blob([xml], { type: "application/vnd.ms-excel" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "FreelanceTaxKR_" + LANG + ".xls";
    document.body.appendChild(a); a.click(); setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(a.href); }, 500);
  }

  /* ---------- init ---------- */
  function buildPresetGrid() {
    var grid = document.getElementById("preset-grid"); if (!grid) return;
    var html = "";
    (D.presets || []).forEach(function (p) {
      var r = MAP[p.code]; if (!r) return;
      html += '<button type="button" class="preset-chip" data-preset="' + esc(p.code) + '"><span>' + esc(p.emoji) + " " + esc(r[2]) + '</span><small>' + esc(p.code) + "</small></button>";
    });
    grid.innerHTML = html;
    grid.querySelectorAll("button[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () { applyIndustry(b.getAttribute("data-preset")); });
    });
  }
  function buildCodeSelect() {
    var sel = document.getElementById("f-code"); if (!sel) return;
    var html = "";
    COMMON.forEach(function (c) { var r = MAP[c]; if (r) html += '<option value="' + esc(c) + '">' + esc(c + " · " + r[2]) + "</option>"; });
    sel.innerHTML = html;
  }

  function init() {
    /* defaults from data + saved */
    for (var k in DEF) { state[k] = DEF[k]; }
    state.jgroup = "human"; state.jprior = 30000000; state.jcur = 50000000;
    loadSaved();
    buildCodeSelect();
    buildPresetGrid();
    writeState(state);
    fillSchedule();
    applyDday();
    renderAll();
    /* prefill penalty/split from current result */
    var g = compute(state);
    var pt = document.getElementById("f-pen-tax"); if (pt && !pt.value) pt.value = fmtPlain(Math.max(0, g.settle));
    var pd = document.getElementById("f-pen-days"); if (pd && !pd.value) pd.value = "30";
    var stx = document.getElementById("f-split-tax"); if (stx && !stx.value) stx.value = fmtPlain(g.total);
    renderSch();

    /* tabs */
    $$(".out-tab").forEach(function (b) { b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); }); });

    /* input listeners */
    $$("#app input, #app select").forEach(function (el) {
      var ev = el.type === "checkbox" ? "change" : "input";
      el.addEventListener(ev, function () { state = readState(); renderTax(state); renderCmp(state); renderSch(); persist(); });
      if (el.tagName === "SELECT") el.addEventListener("change", function () { state = readState(); renderTax(state); renderCmp(state); renderSch(); persist(); });
    });
    var q = document.getElementById("rate-q");
    if (q) q.addEventListener("input", function () { renderRate(); });

    /* buttons */
    var b;
    if ((b = document.getElementById("btn-copy"))) b.addEventListener("click", copySummary);
    if ((b = document.getElementById("btn-print"))) b.addEventListener("click", function () { doPrint(activeTab); });
    if ((b = document.getElementById("btn-printall"))) b.addEventListener("click", function () { doPrint("all"); });
    if ((b = document.getElementById("btn-xls"))) b.addEventListener("click", exportExcel);
    if ((b = document.getElementById("btn-save"))) b.addEventListener("click", function () { openModal("tpl-modal"); renderScenarios(); });

    /* pro & templates */
    $$("[data-open-pro]").forEach(function (el) { el.addEventListener("click", function (e) { e.preventDefault(); openPro(); }); });
    $$("[data-open-templates]").forEach(function (el) { el.addEventListener("click", function () { if (!pro) { openPro(); } else { openModal("tpl-modal"); renderScenarios(); } }); });
    $$("[data-close-modal]").forEach(function (el) { el.addEventListener("click", closeModals); });
    $$(".modal-backdrop").forEach(function (m) { m.addEventListener("click", function (e) { if (e.target === m) closeModals(); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModals(); });
    if ((b = document.getElementById("pro-verify-btn"))) b.addEventListener("click", verifyLicense);
    if ((b = document.getElementById("pro-deactivate"))) b.addEventListener("click", deactivatePro);
    if ((b = document.getElementById("tpl-save"))) b.addEventListener("click", saveScenario);

    /* theme */
    var tt = document.getElementById("theme-toggle");
    if (tt) {
      tt.addEventListener("click", function () {
        var cur = document.documentElement.getAttribute("data-theme") === "dark" ? "" : "dark";
        if (cur) document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
        try { localStorage.setItem("ft_theme", cur); } catch (e) {}
        tt.setAttribute("aria-pressed", cur ? "true" : "false");
      });
    }
    updateProUI();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
