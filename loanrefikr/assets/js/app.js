/* LoanRefiKR — Korea 2027 loan refinance, prepayment fee, DSR · LTV limit calculator */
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

  var SKEY = "lr_state_v1", PKEY = "lr_pro_key", TKEY = "lr_scenarios_v1", THKEY = "lr_theme";
  var MON = LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " mo");
  var DAYS = LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days");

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
  var activeTab = "refi";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  function fmtN(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }
  function fmtW(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    if (LANG === "ko") return (neg ? "− " : "") + s + "원";
    return (neg ? "− ₩" : "₩") + s;
  }
  function pct(n, d) { if (!isFinite(n)) return "—"; return (n * 100).toFixed(d === undefined ? 1 : d) + "%"; }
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
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ================= state ================= */
  var NUM_KEYS = ["rBal", "rOldRate", "rAge", "rTerm", "rFee", "rNewRate", "rNewTerm", "rExtra",
    "pPrincipal", "pRate", "pTerm", "pStep", "pGrace",
    "fBal", "fRate", "fAge", "fTerm",
    "lIncome", "lExisting", "lRate", "lTerm", "lPrice"];
  var STR_KEYS = ["presetId", "rOldMethod", "rNewMethod", "lRegion", "lType", "lSector", "lOwner", "lBangong"];
  var FIELDS = {
    "r-bal": "rBal", "r-oldrate": "rOldRate", "r-age": "rAge", "r-term": "rTerm", "r-fee": "rFee",
    "r-newrate": "rNewRate", "r-newterm": "rNewTerm", "r-extra": "rExtra",
    "p-principal": "pPrincipal", "p-rate": "pRate", "p-term": "pTerm", "p-step": "pStep", "p-grace": "pGrace",
    "f-bal": "fBal", "f-rate": "fRate", "f-age": "fAge", "f-term": "fTerm",
    "l-income": "lIncome", "l-existing": "lExisting", "l-rate": "lRate", "l-term": "lTerm", "l-price": "lPrice"
  };
  var SELECTS = {
    "r-oldmethod": "rOldMethod", "r-newmethod": "rNewMethod",
    "l-region": "lRegion", "l-type": "lType", "l-sector": "lSector", "l-owner": "lOwner", "l-bangong": "lBangong"
  };

  function freshState() {
    var d = D.defaults, st = {};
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
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number" && isFinite(s[k])) state[k] = s[k]; });
      STR_KEYS.forEach(function (k) { if (typeof s[k] === "string" && s[k] !== "") state[k] = s[k]; });
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS).forEach(function (k) { st[k] = state[k]; });
    return st;
  }

  /* ================= core math ================= */
  function annuityPmt(P, i, n) {
    if (n <= 0) return 0;
    if (i <= 0) return P / n;
    return P * i / (1 - Math.pow(1 + i, -n));
  }
  function stepPmt(P, i, n, g) {
    if (n <= 0) return 0;
    var gm = Math.pow(1 + g, 1 / 12) - 1;
    var q = (1 + i) / (1 + gm) - 1;
    if (Math.abs(q) < 1e-12) return P * (1 + i) / n;
    return P * q * (1 + gm) / (1 - Math.pow(1 + q, -n));
  }

  // returns {first, max, totalInt, total, rows:[{m,pay,int,prin,bal}]}
  function buildSchedule(method, P, i, n, grace, g) {
    grace = Math.max(0, Math.min(grace || 0, n - 1));
    var rows = [], bal = P, m, pay, int, prin;
    var nPost = n - grace;
    var aPmt = annuityPmt(P, i, nPost);
    var sPmt1 = stepPmt(P, i, nPost, g || 0);
    var gm = Math.pow(1 + (g || 0), 1 / 12) - 1;
    var eqPrin = P / nPost;
    for (m = 1; m <= n; m++) {
      int = bal * i;
      if (m <= grace) {
        pay = int; prin = 0;
      } else if (method === "equal") {
        prin = Math.min(bal, eqPrin); pay = prin + int;
      } else if (method === "bullet") {
        if (m === n) { prin = bal; pay = prin + int; } else { prin = 0; pay = int; }
      } else if (method === "step") {
        pay = sPmt1 * Math.pow(1 + gm, m - grace - 1);
        prin = pay - int;
        if (m === n) { pay = bal + int; prin = bal; }
      } else {
        pay = aPmt;
        if (m === n) { pay = bal + int; }
        prin = pay - int;
      }
      if (prin < 0 && method !== "step") prin = 0;
      if (prin > bal) prin = bal;
      bal = bal - prin;
      if (bal < 1e-6) bal = 0;
      rows.push({ m: m, pay: pay, int: int, prin: prin, bal: bal });
    }
    // max monthly payment (exclude grace interest-only rows if post-grace exists)
    var paysAfter = rows.filter(function (r) { return r.m > grace; }).map(function (r) { return r.pay; });
    var maxPay = paysAfter.length ? Math.max.apply(null, paysAfter) : 0;
    var total = rows.reduce(function (a, r) { return a + r.pay; }, 0);
    var totalInt = rows.reduce(function (a, r) { return a + r.int; }, 0);
    return { first: rows.length ? rows[0].pay : 0, firstAfter: rows.length > grace ? rows[grace].pay : 0, max: maxPay, total: total, totalInt: totalInt, rows: rows, grace: grace, n: n };
  }

  function deedTaxFor(amount) {
    var d = R.deed;
    for (var k = 0; k < d.length; k++) {
      if (d[k][0] === 0 || amount <= d[k][0]) return d[k][1];
    }
    return d[d.length - 1][1];
  }

  function calcRefi(st) {
    var bal = Math.max(0, st.rBal);
    var nOld = Math.max(1, Math.round(st.rTerm) - Math.max(0, Math.round(st.rAge)));
    var so = buildSchedule(st.rOldMethod, bal, Math.max(0, st.rOldRate) / 100 / 12, nOld, 0, 0);
    var sn = buildSchedule(st.rNewMethod, bal, Math.max(0, st.rNewRate) / 100 / 12, Math.max(1, Math.round(st.rNewTerm)), 0, 0);
    var msave = so.first - sn.first;
    var totsave = so.totalInt - sn.totalInt;
    var feeMonths = Math.min(Math.round(st.rTerm), 36);
    var elapsed = Math.min(Math.max(0, Math.round(st.rAge)), feeMonths);
    var remain = Math.max(0, feeMonths - elapsed);
    var ratio = feeMonths > 0 ? remain / feeMonths : 0;
    var fee = bal * Math.max(0, st.rFee) / 100 * ratio;
    var deed = deedTaxFor(bal);
    var extra = Math.max(0, st.rExtra);
    var cost = fee + deed + extra;
    var net = totsave - cost;
    var horizon = Math.min(nOld, Math.max(1, Math.round(st.rNewTerm)));
    var be = msave > 0 ? cost / msave : Infinity;
    var verdict, vcode;
    if (msave <= 0) { vcode = "none"; verdict = t("verdict_none"); }
    else if (be <= horizon) { vcode = "pos"; verdict = tf("verdict_pos", Math.ceil(be)); }
    else { vcode = "neg"; verdict = tf("verdict_neg"); }
    return { bal: bal, so: so, sn: sn, msave: msave, totsave: totsave, fee: fee, feeMonths: feeMonths, elapsed: elapsed, remain: remain, ratio: ratio, deed: deed, extra: extra, cost: cost, net: net, be: be, horizon: horizon, verdict: verdict, vcode: vcode, nOld: nOld };
  }

  function calcRepay(st) {
    var P = Math.max(0, st.pPrincipal), i = Math.max(0, st.pRate) / 100 / 12, n = Math.max(1, Math.round(st.pTerm));
    var g = clamp(st.pGrace, 0, n - 1), step = Math.max(0, st.pStep) / 100;
    return {
      P: P, n: n, grace: g,
      ann: buildSchedule("annuity", P, i, n, g, 0),
      eq: buildSchedule("equal", P, i, n, g, 0),
      bul: buildSchedule("bullet", P, i, n, g, 0),
      stp: buildSchedule("step", P, i, n, g, step),
    };
  }

  function calcFee(st) {
    var bal = Math.max(0, st.fBal), rate = Math.max(0, st.fRate);
    var period = Math.min(Math.max(1, Math.round(st.fTerm)), 36);
    var age = Math.max(0, Math.round(st.fAge));
    var elapsed = Math.min(age, period);
    var remain = Math.max(0, period - elapsed);
    var ratio = period > 0 ? remain / period : 0;
    var days = Math.round(remain / 12 * 365.25);
    var fee = bal * rate / 100 * ratio;
    return { bal: bal, rate: rate, period: period, age: age, elapsed: elapsed, remain: remain, ratio: ratio, days: days, fee: fee };
  }

  function stressTypeOf(id) {
    var arr = R.stressTypes;
    for (var k = 0; k < arr.length; k++) if (arr[k][0] === id) return arr[k];
    return arr[0];
  }
  function calcLimit(st) {
    var income = Math.max(0, st.lIncome), existing = Math.max(0, st.lExisting);
    var sector = st.lSector === "nonbank" ? "nonbank" : "bank";
    var dsrRatio = R.dsr[sector];
    var allow = income * dsrRatio;
    var room = Math.max(0, allow - existing);
    var tp = stressTypeOf(st.lType);
    var stress = st.lRegion === "local"
      ? R.stressLocalBase * R.stressLocalFactor * tp[2]
      : R.stressMetroBase * tp[1];
    var rate = Math.max(0, st.lRate);
    var exam = rate + stress;
    var n = Math.max(1, Math.round(st.lTerm));
    var i = exam / 100 / 12;
    var dsrLimit = 0;
    if (room > 0) {
      dsrLimit = i > 0 ? (room / 12) * (1 - Math.pow(1 + i, -n)) / i : (room / 12) * n;
    }
    var price = Math.max(0, st.lPrice);
    var ltvPct = (R.ltv[st.lRegion] && R.ltv[st.lRegion][st.lOwner] !== undefined) ? R.ltv[st.lRegion][st.lOwner] : 0;
    var bgRaw = R.bangongje[st.lBangong] || 0;
    var bg = Math.min(bgRaw, price * 0.5);
    var ltvLimit = Math.max(0, price * ltvPct - bg);
    var cap = null;
    if (st.lRegion !== "local") {
      for (var k = 0; k < R.priceCap.length; k++) {
        var lim = R.priceCap[k][0];
        if (lim === 0 || price <= lim) { cap = R.priceCap[k][1]; break; }
      }
    }
    var cands = [{ v: dsrLimit, k: "dsr" }, { v: ltvLimit, k: "ltv" }];
    if (cap !== null) cands.push({ v: cap, k: "cap" });
    var best = cands[0];
    cands.forEach(function (c) { if (c.v < best.v) best = c; });
    var finalV = best.v;
    var binding;
    if (finalV <= 0 && ltvPct <= 0) binding = "ltv";
    else if (finalV <= 0) binding = "none";
    else binding = best.k;
    return { income: income, existing: existing, sector: sector, dsrRatio: dsrRatio, allow: allow, room: room, stress: stress, rate: rate, exam: exam, n: n, dsrLimit: dsrLimit, price: price, ltvPct: ltvPct, bg: bg, ltvLimit: ltvLimit, cap: cap, finalV: finalV, binding: binding };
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
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-preset") === state.presetId);
    });
  }

  /* ================= render: tab ① refi ================= */
  function renderRefi() {
    var g = calcRefi(state);
    setTxt("res-refi", fmtW(g.msave));
    setTxt("r-oldpay", fmtW(g.so.first));
    setTxt("r-newpay", fmtW(g.sn.first));
    setTxt("r-msave", fmtW(g.msave));
    setTxt("r-oldint", fmtW(g.so.totalInt));
    setTxt("r-newint", fmtW(g.sn.totalInt));
    setTxt("r-totsave", fmtW(g.totsave));
    setTxt("r-feedetail", g.remain + " / " + g.feeMonths + " · " + pct(g.ratio, 1));
    setTxt("rr-fee", fmtW(g.fee));
    setTxt("r-deed", fmtW(g.deed));
    setTxt("rr-extra", fmtW(g.extra));
    setTxt("r-cost", fmtW(g.cost));
    setTxt("r-net", fmtW(g.net));
    setTxt("r-be", isFinite(g.be) ? (Math.ceil(g.be) + MON) : "—");
    setTxt("r-verdict", g.verdict);
    var adv = "";
    if (g.elapsed >= 36) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_r_age36")) + "</div>";
    if (g.vcode === "pos") adv += '<p class="calc-note">' + esc(tf("adv_r_pos", Math.ceil(g.be))) + "</p>";
    else if (g.vcode === "neg") adv += '<p class="calc-note">' + esc(tf("adv_r_neg", Math.ceil(g.be))) + "</p>";
    else adv += '<p class="calc-note">' + esc(t("adv_r_nosave")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_r_new3y")) + "</p>";
    var box = $("#refi-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ② repay ================= */
  function renderRepay() {
    var c = calcRepay(state);
    setTxt("res-repay", fmtW(c.ann.firstAfter ? (c.grace > 0 ? c.ann.firstAfter : c.ann.first) : c.ann.first));
    setTxt("r-p-ann-first", fmtW(c.ann.first));
    setTxt("r-p-ann-int", fmtW(c.ann.totalInt));
    setTxt("r-p-ann-total", fmtW(c.ann.total));
    setTxt("r-p-eq-first", fmtW(c.eq.first));
    setTxt("r-p-eq-int", fmtW(c.eq.totalInt));
    setTxt("r-p-eq-total", fmtW(c.eq.total));
    setTxt("r-p-bul-first", fmtW(c.bul.first));
    setTxt("r-p-bul-int", fmtW(c.bul.totalInt));
    setTxt("r-p-bul-total", fmtW(c.bul.total));
    setTxt("r-p-step-first", fmtW(c.stp.first));
    setTxt("r-p-step-int", fmtW(c.stp.totalInt));
    setTxt("r-p-step-total", fmtW(c.stp.total));

    var cmp = $("#cmp-body");
    if (cmp) {
      var list = [["m_annuity", c.ann], ["m_equal", c.eq], ["m_bullet", c.bul], ["m_step", c.stp]];
      var h = "";
      list.forEach(function (it) {
        var s = it[1];
        h += "<tr><td>" + esc(t(it[0])) + "</td><td class='num'>" + esc(fmtW(s.first)) + "</td><td class='num'>" + esc(fmtW(s.max)) +
          "</td><td class='num'>" + esc(fmtW(s.totalInt)) + "</td><td class='num'>" + esc(fmtW(s.total)) + "</td></tr>";
      });
      cmp.innerHTML = h;
    }
    var adv = "";
    adv += '<p class="calc-note">' + esc(t("adv_p_bullet")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_p_step")) + "</p>";
    if (c.grace > 0) adv += '<p class="calc-note">' + esc(t("adv_p_grace")) + "</p>";
    var ab = $("#repay-advice");
    if (ab) ab.innerHTML = adv;

    // yearly schedule (annuity)
    var tb = $("#sched2-body");
    if (tb) {
      var years = Math.ceil(c.n / 12), h2 = "";
      for (var y = 1; y <= years; y++) {
        var rowsY = c.ann.rows.slice((y - 1) * 12, y * 12);
        var iSum = 0, pSum = 0, payLast = 0;
        rowsY.forEach(function (r) { iSum += r.int; pSum += r.prin; payLast = r.pay; });
        var lastBal = rowsY.length ? rowsY[rowsY.length - 1].bal : 0;
        var locked = y > 5 && !pro;
        if (locked) {
          h2 += '<tr class="row-locked" data-lock="1" style="cursor:pointer;opacity:.55"><td>' + y + "</td><td class='num'>🔒 Pro</td><td class='num'>🔒</td><td class='num'>🔒</td><td class='num'>🔒</td></tr>";
        } else {
          h2 += "<tr><td>" + y + "</td><td class='num'>" + esc(fmtW(payLast)) + "</td><td class='num'>" + esc(fmtW(iSum)) +
            "</td><td class='num'>" + esc(fmtW(pSum)) + "</td><td class='num'>" + esc(fmtW(lastBal)) + "</td></tr>";
        }
      }
      tb.innerHTML = h2;
      $$("#sched2-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
    var ln = $("#sched-locked-note");
    if (ln) ln.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("sched_locked")) + "</p>";
  }

  /* ================= render: tab ③ fee ================= */
  function renderFee() {
    var f = calcFee(state);
    setTxt("res-fee", fmtW(f.fee));
    setTxt("r-f-bal", fmtW(f.bal));
    setTxt("r-f-rate", f.rate.toFixed(2) + "%");
    setTxt("r-f-period", f.period + MON);
    setTxt("r-f-elapsed", f.age + MON);
    setTxt("r-f-remain", f.remain + MON);
    setTxt("r-f-ratio", pct(f.ratio, 1));
    setTxt("r-f-days", f.days + DAYS);
    setTxt("r-f-fee", fmtW(f.fee));
    var adv = "";
    if (f.age >= 36) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_f_zero")) + "</div>";
    else adv += '<p class="calc-note">' + esc(tf("adv_f_active", (f.ratio * 100).toFixed(1))) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_f_partial")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_f_kakao")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_f_2027")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_f_formula")) + "</p>";
    var box = $("#fee-advice");
    if (box) box.innerHTML = adv;

    var bb = $("#bank-body");
    if (bb) {
      var h = "";
      R.banks.forEach(function (b) {
        var credit = pro
          ? "<td class='num'>" + b.cfix.toFixed(2) + "%</td><td class='num'>" + b.cvar.toFixed(2) + "%</td>"
          : "<td class='num lock-cell' style='cursor:pointer'>🔒</td><td class='num lock-cell' style='cursor:pointer'>🔒</td>";
        h += "<tr><td>" + esc(b.name) + "</td><td class='num'>" + b.fix.toFixed(2) + "%</td><td class='num'>" + b.var.toFixed(2) + "%</td>" + credit + "</tr>";
      });
      bb.innerHTML = h;
      if (!pro) $$("#bank-body .lock-cell").forEach(function (c) { c.addEventListener("click", openPro); });
    }
    var bl = $("#bank-locked-note");
    if (bl) bl.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("bank_locked")) + "</p>";

    var pb = $("#bank-pre-body");
    if (pb) {
      var h3 = "";
      var labs = ["pre_mortgage", "pre_other"];
      R.pre2025.forEach(function (p, idx) {
        var cols = pro
          ? "<td class='num'>" + p.var.toFixed(2) + "%</td><td class='num'>" + p.fix.toFixed(2) + "%</td>"
          : "<td class='num lock-cell' style='cursor:pointer'>🔒 Pro</td><td class='num lock-cell' style='cursor:pointer'>🔒 Pro</td>";
        h3 += "<tr><td>" + esc(t(labs[idx])) + "</td>" + cols + "</tr>";
      });
      pb.innerHTML = h3;
      if (!pro) $$("#bank-pre-body .lock-cell").forEach(function (c) { c.addEventListener("click", openPro); });
      var note = $("#bank-pre-note");
      if (note) note.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("bank_pre_locked")) + "</p>";
    }
  }

  /* ================= render: tab ④ limit ================= */
  function renderLimit() {
    var L = calcLimit(state);
    setTxt("r-l-dsrratio", (L.dsrRatio * 100).toFixed(0) + "%");
    setTxt("r-l-allow", fmtW(L.allow));
    setTxt("r-l-existing", "− " + fmtW(L.existing));
    setTxt("r-l-room", fmtW(L.room));
    setTxt("r-l-stress", L.stress.toFixed(2) + "%p");
    setTxt("r-l-exam", L.exam.toFixed(2) + "%");
    setTxt("r-l-dsrlimit", fmtW(L.dsrLimit));
    setTxt("r-l-ltvlimit", fmtW(L.ltvLimit));
    setTxt("r-l-cap", L.cap === null ? "—" : fmtW(L.cap));
    setTxt("r-l-final", fmtW(L.finalV));
    setTxt("r-l-binding", t("bind_" + L.binding));
    setTxt("res-limit", fmtW(L.finalV));
    var adv = "";
    if (L.ltvPct <= 0 && L.binding === "ltv") adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_l_extra0")) + "</div>";
    if (L.cap !== null && L.binding === "cap") adv += '<p class="calc-note">' + esc(t("adv_l_cap")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_l_stressnote")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_l_income")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_l_2027")) + "</p>";
    var box = $("#limit-advice");
    if (box) box.innerHTML = adv;

    D.events.forEach(function (ev) {
      setTxt("cd-" + ev[0].slice(3) + "-date", dmy(ev[1]) + " · " + dday(ev[1]));
    });
  }

  function renderAll() {
    renderRefi();
    renderRepay();
    renderFee();
    renderLimit();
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
    return '<div class="p-head"><div><div class="p-brand">LoanRefiKR</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₩ · KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcRefi(state), c = calcRepay(state), f = calcFee(state), L = calcLimit(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "refi" || which === "all") {
      var rows = [
        [t("f_r_bal"), fmtW(g.bal)], [t("f_r_oldrate"), state.rOldRate + "%"], [t("f_r_age"), state.rAge + MON],
        [t("f_r_term"), state.rTerm + MON], [t("f_r_oldmethod"), t("opt_m_" + state.rOldMethod)],
        [t("f_r_fee"), state.rFee + "%"], [t("f_r_newrate"), state.rNewRate + "%"], [t("f_r_newterm"), state.rNewTerm + MON],
        [t("f_r_newmethod"), t("opt_m_" + state.rNewMethod)], [t("f_r_extra"), fmtW(g.extra)],
        [t("r_r_oldpay"), fmtW(g.so.first)], [t("r_r_newpay"), fmtW(g.sn.first)], [t("r_r_msave"), fmtW(g.msave)],
        [t("r_r_oldint"), fmtW(g.so.totalInt)], [t("r_r_newint"), fmtW(g.sn.totalInt)], [t("r_r_totsave"), fmtW(g.totsave)],
        [t("r_r_feedetail"), g.remain + " / " + g.feeMonths + " · " + pct(g.ratio, 1)], [t("r_r_fee"), fmtW(g.fee)],
        [t("r_r_deed"), fmtW(g.deed)], [t("r_r_extra"), fmtW(g.extra)], [t("r_r_cost"), fmtW(g.cost)],
        [t("r_r_net"), fmtW(g.net)], [t("r_r_be"), isFinite(g.be) ? (Math.ceil(g.be) + MON) : "—"], [t("r_r_verdict"), g.verdict]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(r[0], r[1], i === 2 || i === 12 || i === 15 || i === 20 || i === 21 || i === 22 || i === 23); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_refi")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_refi_lbl")) + "</span><b>" + esc(fmtW(g.msave)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_r_cost")) + "</span><b>" + esc(fmtW(g.cost)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_r_net")) + "</span><b>" + esc(fmtW(g.net)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "repay" || which === "all") {
      var rows2 = [
        [t("f_p_principal"), fmtW(c.P)], [t("f_p_rate"), state.pRate + "%"], [t("f_p_term"), c.n + MON], [t("f_p_step"), state.pStep + "%"],
        [t("r_p_ann_first"), fmtW(c.ann.first)], [t("r_p_ann_int"), fmtW(c.ann.totalInt)], [t("r_p_ann_total"), fmtW(c.ann.total)],
        [t("r_p_eq_first"), fmtW(c.eq.first)], [t("r_p_eq_int"), fmtW(c.eq.totalInt)], [t("r_p_eq_total"), fmtW(c.eq.total)],
        [t("r_p_bul_first"), fmtW(c.bul.first)], [t("r_p_bul_int"), fmtW(c.bul.totalInt)], [t("r_p_bul_total"), fmtW(c.bul.total)],
        [t("r_p_step_first"), fmtW(c.stp.first)], [t("r_p_step_int"), fmtW(c.stp.totalInt)], [t("r_p_step_total"), fmtW(c.stp.total)]
      ];
      var body2 = "";
      rows2.forEach(function (r, i) { body2 += pRow(r[0], r[1], i === 2 || i === 6 || i === 9 || i === 12 || i === 15); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_repay")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_repay_lbl")) + "</span><b>" + esc(fmtW(c.ann.first)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_p_eq_int")) + "</span><b>" + esc(fmtW(c.eq.totalInt)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_p_bul_int")) + "</span><b>" + esc(fmtW(c.bul.totalInt)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "fee" || which === "all") {
      var rows3 = [
        [t("f_f_bal"), fmtW(f.bal)], [t("f_f_rate"), f.rate.toFixed(2) + "%"], [t("r_f_period"), f.period + MON],
        [t("r_f_elapsed"), f.age + MON], [t("r_f_remain"), f.remain + MON], [t("r_f_ratio"), pct(f.ratio, 1)],
        [t("r_f_days"), f.days + DAYS], [t("r_f_fee"), fmtW(f.fee)]
      ];
      var body3 = "";
      rows3.forEach(function (r, i) { body3 += pRow(r[0], r[1], i === 7); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_fee")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_fee_lbl")) + "</span><b>" + esc(fmtW(f.fee)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_f_ratio")) + "</span><b>" + esc(pct(f.ratio, 1)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("adv_f_formula")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "limit" || which === "all") {
      var rows4 = [
        [t("f_l_income"), fmtW(L.income)], [t("f_l_existing"), fmtW(L.existing)], [t("r_l_dsrratio"), (L.dsrRatio * 100).toFixed(0) + "%"],
        [t("r_l_allow"), fmtW(L.allow)], [t("r_l_room"), fmtW(L.room)], [t("r_l_stress"), L.stress.toFixed(2) + "%p"],
        [t("r_l_exam"), L.exam.toFixed(2) + "%"], [t("r_l_dsrlimit"), fmtW(L.dsrLimit)], [t("f_l_price"), fmtW(L.price)],
        [t("r_l_ltvlimit"), fmtW(L.ltvLimit)], [t("r_l_cap"), L.cap === null ? "—" : fmtW(L.cap)],
        [t("r_l_final"), fmtW(L.finalV)], [t("r_l_binding"), t("bind_" + L.binding)]
      ];
      var body4 = "";
      rows4.forEach(function (r, i) { body4 += pRow(r[0], r[1], i === 7 || i === 9 || i === 10 || i === 11); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_limit")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_limit_lbl")) + "</span><b>" + esc(fmtW(L.finalV)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_l_binding")) + "</span><b>" + esc(t("bind_" + L.binding)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body4 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("adv_l_stressnote")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var g = calcRefi(state), c = calcRepay(state), f = calcFee(state), L = calcLimit(state);
    var summary = [
      ["LoanRefiKR — Korea 2027 loan refinance, prepayment fee & DSR limit"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("f_r_bal"), [g.bal, "n"]], [t("f_r_oldrate"), [state.rOldRate, "n"]], [t("f_r_newrate"), [state.rNewRate, "n"]],
      [t("r_r_msave"), [Math.round(g.msave), "n"]], [t("r_r_totsave"), [Math.round(g.totsave), "n"]],
      [t("r_r_fee"), [Math.round(g.fee), "n"]], [t("r_r_deed"), [Math.round(g.deed), "n"]], [t("r_r_extra"), [Math.round(g.extra), "n"]],
      [t("r_r_cost"), [Math.round(g.cost), "n"]], [t("r_r_net"), [Math.round(g.net), "n"]],
      [t("r_r_be"), isFinite(g.be) ? [Math.ceil(g.be), "n"] : "—"], [t("r_r_verdict"), g.verdict],
      [t("res_repay_lbl"), [Math.round(c.ann.first), "n"]], [t("r_p_ann_int"), [Math.round(c.ann.totalInt), "n"]],
      [t("r_p_eq_int"), [Math.round(c.eq.totalInt), "n"]], [t("r_p_bul_int"), [Math.round(c.bul.totalInt), "n"]],
      [t("r_p_step_int"), [Math.round(c.stp.totalInt), "n"]],
      [t("res_fee_lbl"), [Math.round(f.fee), "n"]], [t("r_f_ratio"), [Math.round(f.ratio * 1000) / 10, "n"]],
      [t("res_limit_lbl"), [Math.round(L.finalV), "n"]], [t("r_l_dsrlimit"), [Math.round(L.dsrLimit), "n"]],
      [t("r_l_ltvlimit"), [Math.round(L.ltvLimit), "n"]], [t("r_l_cap"), L.cap === null ? "—" : [L.cap, "n"]],
      [t("r_l_binding"), t("bind_" + L.binding)]
    ];
    var refiRows = [
      ["LoanRefiKR — " + t("pr_refi")],
      [t("f_r_bal"), [g.bal, "n"]], [t("f_r_oldrate"), [state.rOldRate, "n"]], [t("f_r_age"), [state.rAge, "n"]],
      [t("f_r_term"), [state.rTerm, "n"]], [t("f_r_oldmethod"), state.rOldMethod], [t("f_r_fee"), [state.rFee, "n"]],
      [t("f_r_newrate"), [state.rNewRate, "n"]], [t("f_r_newterm"), [state.rNewTerm, "n"]], [t("f_r_newmethod"), state.rNewMethod],
      [t("f_r_extra"), [state.rExtra, "n"]],
      [t("r_r_oldpay"), [Math.round(g.so.first), "n"]], [t("r_r_newpay"), [Math.round(g.sn.first), "n"]],
      [t("r_r_msave"), [Math.round(g.msave), "n"]], [t("r_r_oldint"), [Math.round(g.so.totalInt), "n"]],
      [t("r_r_newint"), [Math.round(g.sn.totalInt), "n"]], [t("r_r_totsave"), [Math.round(g.totsave), "n"]],
      [t("r_r_fee"), [Math.round(g.fee), "n"]], [t("r_r_deed"), [Math.round(g.deed), "n"]], [t("r_r_extra"), [Math.round(g.extra), "n"]],
      [t("r_r_cost"), [Math.round(g.cost), "n"]], [t("r_r_net"), [Math.round(g.net), "n"]],
      [t("r_r_be"), isFinite(g.be) ? [Math.ceil(g.be), "n"] : "—"], [t("r_r_verdict"), g.verdict]
    ];
    var repRows = [
      ["LoanRefiKR — " + t("pr_repay")],
      [t("f_p_principal"), [c.P, "n"]], [t("f_p_rate"), [state.pRate, "n"]], [t("f_p_term"), [c.n, "n"]],
      [t("f_p_step"), [state.pStep, "n"]], [t("f_p_grace"), [c.grace, "n"]],
      [t("cmp_head")[0] || "Method", t("cmp_head")[1], t("cmp_head")[2], t("cmp_head")[3], t("cmp_head")[4]]
    ];
    [["m_annuity", c.ann], ["m_equal", c.eq], ["m_bullet", c.bul], ["m_step", c.stp]].forEach(function (it) {
      var s = it[1];
      repRows.push([t(it[0]), Math.round(s.first), Math.round(s.max), Math.round(s.totalInt), Math.round(s.total)]);
    });
    repRows.push([]);
    repRows.push([t("sched2_title")]);
    repRows.push(t("sched2_head"));
    c.ann.rows.forEach(function (r) {
      repRows.push([r.m, Math.round(r.pay), Math.round(r.int), Math.round(r.prin), Math.round(r.bal)]);
    });
    var feeRows = [
      ["LoanRefiKR — " + t("pr_fee")],
      [t("f_f_bal"), [f.bal, "n"]], [t("f_f_rate"), [f.rate, "n"]], [t("f_f_age"), [f.age, "n"]], [t("f_f_term"), [state.fTerm, "n"]],
      [t("r_f_period"), [f.period, "n"]], [t("r_f_elapsed"), [f.elapsed, "n"]], [t("r_f_remain"), [f.remain, "n"]],
      [t("r_f_ratio"), [Math.round(f.ratio * 1000) / 10, "n"]], [t("r_f_days"), [f.days, "n"]], [t("r_f_fee"), [Math.round(f.fee), "n"]],
      [],
      [t("bank_title")],
      t("bank_head")
    ];
    R.banks.forEach(function (b) {
      feeRows.push([b.name, b.fix, b.var, b.cfix, b.cvar]);
    });
    feeRows.push([]);
    feeRows.push([t("bank_pre_title")]);
    feeRows.push(t("bank_pre_head"));
    R.pre2025.forEach(function (p, idx) {
      feeRows.push([t(idx === 0 ? "pre_mortgage" : "pre_other"), p.var, p.fix]);
    });
    var limRows = [
      ["LoanRefiKR — " + t("pr_limit")],
      [t("f_l_income"), [L.income, "n"]], [t("f_l_existing"), [L.existing, "n"]], [t("f_l_region"), state.lRegion],
      [t("f_l_rate"), [state.lRate, "n"]], [t("f_l_term"), [L.n, "n"]], [t("f_l_type"), state.lType], [t("f_l_sector"), L.sector],
      [t("r_l_dsrratio"), [L.dsrRatio, "n"]], [t("r_l_allow"), [Math.round(L.allow), "n"]], [t("r_l_room"), [Math.round(L.room), "n"]],
      [t("r_l_stress"), [Math.round(L.stress * 100) / 100, "n"]], [t("r_l_exam"), [Math.round(L.exam * 100) / 100, "n"]],
      [t("r_l_dsrlimit"), [Math.round(L.dsrLimit), "n"]], [t("f_l_price"), [L.price, "n"]],
      [t("f_l_owner"), state.lOwner], [t("r_l_ltvlimit"), [Math.round(L.ltvLimit), "n"]],
      [t("r_l_cap"), L.cap === null ? "—" : [L.cap, "n"]], [t("r_l_final"), [Math.round(L.finalV), "n"]],
      [t("r_l_binding"), t("bind_" + L.binding)],
      [],
      [t("g_ltv_title")],
      t("ltv_head")
    ];
    t("ltv_rows").forEach(function (r) { limRows.push(r); });
    limRows.push([]);
    limRows.push([t("g_cap_title")]);
    limRows.push(t("cap_head"));
    t("cap_rows").forEach(function (r) { limRows.push(r); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Refinance_Calc", refiRows) + sheet("Repayment_Compare", repRows) +
      sheet("Prepayment_Fee", feeRows) + sheet("DSR_Limit", limRows) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "LoanRefiKR_" + LANG + ".xls";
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
    var g = calcRefi(state);
    var lines = [];
    lines.push("LoanRefiKR — refinance break-even (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("f_r_bal") + ": " + fmtW(g.bal) + " · " + t("f_r_oldrate") + ": " + state.rOldRate + "% → " + state.rNewRate + "%");
    lines.push(t("r_r_oldpay") + ": " + fmtW(g.so.first) + " → " + t("r_r_newpay") + ": " + fmtW(g.sn.first));
    lines.push(t("r_r_msave") + ": " + fmtW(g.msave));
    lines.push(t("r_r_totsave") + ": " + fmtW(g.totsave));
    lines.push(t("r_r_fee") + ": " + fmtW(g.fee) + " (" + g.remain + "/" + g.feeMonths + ")");
    lines.push(t("r_r_deed") + ": " + fmtW(g.deed) + " · " + t("r_r_extra") + ": " + fmtW(g.extra));
    lines.push(t("r_r_cost") + ": " + fmtW(g.cost));
    lines.push(t("r_r_net") + ": " + fmtW(g.net));
    lines.push(t("r_r_be") + ": " + (isFinite(g.be) ? (Math.ceil(g.be) + MON) : "—"));
    lines.push(t("r_r_verdict") + ": " + g.verdict);
    var L = calcLimit(state);
    lines.push(t("res_limit_lbl") + ": " + fmtW(L.finalV) + " (" + t("bind_" + L.binding) + ")");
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
        if (id === "r-age" || id === "f-age") v = clamp(Math.round(v), 0, 600);
        else if (id === "r-term" || id === "r-newterm" || id === "p-term" || id === "f-term" || id === "l-term") v = clamp(Math.round(v), 1, 600);
        else if (id === "p-grace") v = clamp(Math.round(v), 0, 120);
        else if (id === "p-step") v = clamp(v, 0, 20);
        else if (id === "r-oldrate" || id === "r-newrate" || id === "p-rate" || id === "l-rate") v = clamp(v, 0, 30);
        else if (id === "r-fee" || id === "f-rate") v = clamp(v, 0, 5);
        else if (id === "p-principal" || id === "r-bal" || id === "f-bal" || id === "l-income" || id === "l-existing" || id === "l-price" || id === "r-extra") v = Math.max(0, v);
        state[key] = v;
        state.presetId = "";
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
    var fb = document.getElementById("f-bank");
    if (fb) {
      fb.addEventListener("change", function () {
        if (fb.value !== "") {
          state.fRate = parseFloat(fb.value);
          saveState(); syncInputs(); renderAll();
        }
        fb.value = "";
      });
    }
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
      var g = calcRefi(state);
      var arr = getScenarios();
      arr.unshift({ name: name, meta: fmtW(g.msave) + " · " + t("r_r_be") + " " + (isFinite(g.be) ? (Math.ceil(g.be) + MON) : "—"), state: snapshotState(), at: Date.now() });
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
