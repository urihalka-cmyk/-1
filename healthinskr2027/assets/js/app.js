/* HealthInsKR 2027 — Korea 2027 health insurance, dependent eligibility, regional premium & voluntary continuation calculator */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "ko";
  var ALL = window.HIK_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.HIK_CONFIG || {};
  var DATA = D.data;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, x) { return String(t(key)).replace("{x}", x === undefined ? "" : x); }
  function tf2(key, map) {
    var s = String(t(key));
    Object.keys(map).forEach(function (k) { s = s.split("{" + k + "}").join(map[k]); });
    return s;
  }

  var SKEY = "hik_state_v1", PKEY = "hik_pro_key", TKEY = "hik_scenarios_v1", THKEY = "hik_theme";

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

  /* ---------------- guide page: modal buttons only ---------------- */
  if (!document.getElementById("app")) {
    $$("[data-open-pro]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#pro-modal"); if (m) m.hidden = false; });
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
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#tpl-modal"); if (m) m.hidden = false; });
    });
    return;
  }

  var pro = false;
  var activeTab = "dep";
  var NUM_KEYS = ["dAge", "dSpouseIncome", "dIncome", "dBizIncome", "dProperty", "rBiz", "rFin", "rOther", "rRent", "rEarned", "rPension", "rProperty", "rDeposit", "rMonthlyRent", "rDebt", "vWage", "vExtra", "vRegIncome", "vRegProperty", "vRegDeposit", "vRegRent"];
  var STR_KEYS = ["dRelation", "dMarried", "dBizReg", "dRental", "dDisability", "rReduction", "vExtraType", "vEligible", "vDue"];
  var NCHK = 12;

  /* ================= formatting ================= */
  function fmtInt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    if (LANG === "vi") s = s.replace(/,/g, ".");
    return (neg ? "−" : "") + s;
  }
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    if (LANG === "ko") return fmtInt(n) + "원";
    if (LANG === "vi") return fmtInt(n) + " won";
    return "KRW " + fmtInt(n);
  }
  function signedMoney(n) {
    if (!isFinite(n)) return "—";
    var r = Math.round(n);
    if (r === 0) return money(0);
    return (r < 0 ? "−" : "+") + money(Math.abs(r));
  }
  function unitsStr(n, unitKey) { return fmtInt(n) + t(unitKey || "unit_months"); }
  function round0(x) { return Math.floor(x + 0.5); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    if (typeof v === "number") return v;
    var s = String(v == null ? "" : v).trim().replace(/\s/g, "").replace(/[^\d.,-]/g, "");
    if (!s) return 0;
    if (s.indexOf(",") >= 0 && s.indexOf(".") >= 0) { s = s.replace(/\./g, "").replace(",", "."); }
    else if (s.indexOf(",") >= 0) {
      var pc = s.split(",");
      if (pc.length === 2 && pc[1].length !== 3) s = pc[0] + "." + pc[1]; else s = s.replace(/,/g, "");
    } else if (s.indexOf(".") >= 0) {
      var pd = s.split(".");
      if (pd.length > 2 || (pd.length === 2 && pd[1].length === 3)) s = s.replace(/\./g, "");
    }
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ================= state ================= */
  var state = {};
  function freshState() {
    var s = {};
    NUM_KEYS.forEach(function (k) { s[k] = DATA.defaults[k]; });
    STR_KEYS.forEach(function (k) { s[k] = DATA.defaults[k]; });
    s.checks = [];
    for (var i = 0; i < NCHK; i++) s.checks.push(false);
    return s;
  }
  function loadState() {
    state = freshState();
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || "null");
      if (s) {
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number" && isFinite(s[k])) state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        if (Array.isArray(s.checks)) { for (var i = 0; i < NCHK; i++) state.checks[i] = !!s.checks[i]; }
      }
    } catch (e) {}
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var o = { checks: state.checks.slice() };
    NUM_KEYS.forEach(function (k) { o[k] = state[k]; });
    STR_KEYS.forEach(function (k) { o[k] = state[k]; });
    return o;
  }

  /* ================= ① dependent ================= */
  function depCalc(st) {
    var income = Math.max(0, Number(st.dIncome) || 0);
    var biz = Math.max(0, Number(st.dBizIncome) || 0);
    var prop = Math.max(0, Number(st.dProperty) || 0);
    var rel = st.dRelation || "parent";
    var age = Math.max(0, Math.round(Number(st.dAge) || 0));
    var married = st.dMarried === "yes";
    var spouseIncome = Math.max(0, Number(st.dSpouseIncome) || 0);
    var bizReg = st.dBizReg === "yes";
    var rental = st.dRental === "yes";
    var disability = st.dDisability === "yes";
    var totalIncome = income + biz;
    var reasons = [];
    if (totalIncome > DATA.depIncomeLimit) reasons.push("income");
    if (biz > 0) {
      if (bizReg && !disability) reasons.push("biz_reg");
      else if ((!bizReg || disability) && biz > DATA.depBizLimit) reasons.push("biz_income");
    }
    if (rental) reasons.push("rental");
    if (rel === "sibling") {
      if (prop > DATA.depSiblingProp) reasons.push("sibling_property");
      if (!(age < 30 || age >= 65 || disability)) reasons.push("sibling_age");
    } else {
      if (prop > DATA.depPropMid) reasons.push("property_high");
      else if (prop > DATA.depPropFull && totalIncome > DATA.depPropMidIncome) reasons.push("property_mid");
    }
    if (married && spouseIncome > DATA.depIncomeLimit) reasons.push("spouse_income");
    var ok = reasons.length === 0;
    return {
      ok: ok, reasons: reasons, totalIncome: totalIncome, prop: prop, income: income, biz: biz,
      rel: rel, age: age, married: married, spouseIncome: spouseIncome, bizReg: bizReg,
      rental: rental, disability: disability
    };
  }

  /* ================= ② regional ================= */
  function gradeFor(post) {
    if (post <= 0) return { grade: 0, points: 0 };
    var man = post / 10000;
    for (var i = 0; i < DATA.grades.length; i++) {
      var ub = DATA.grades[i][0];
      if (ub === null || man <= ub + 1e-9) return { grade: i + 1, points: DATA.grades[i][1] };
    }
    return { grade: 60, points: DATA.grades[DATA.grades.length - 1][1] };
  }
  function reductionFor(kind, gross, propTotal) {
    if (!kind || kind === "none") return { rate: 0, grade: null };
    if (kind === "age65" || kind === "single" || kind === "female55") {
      if (gross <= DATA.seniorIncomeLimit) {
        if (propTotal <= DATA.seniorPropT1) return { rate: 0.30, grade: "1" };
        if (propTotal <= DATA.seniorPropT2) return { rate: 0.20, grade: "2" };
        if (propTotal <= DATA.seniorPropT3) return { rate: 0.10, grade: "3" };
      }
      return { rate: 0, grade: null };
    }
    if (kind === "age70" || kind === "dis_severe") {
      if (gross <= DATA.seniorIncomeLimit && propTotal <= DATA.seniorPropT3) return { rate: 0.30, grade: "1" };
      return { rate: 0, grade: null };
    }
    if (kind === "dis_mild" || kind === "veteran") {
      if (gross <= DATA.seniorIncomeLimit && propTotal <= DATA.seniorPropT3) return { rate: 0.20, grade: "2" };
      return { rate: 0, grade: null };
    }
    return { rate: 0, grade: null };
  }
  function regionalCore(o) {
    var biz = Math.max(0, Number(o.biz) || 0), fin = Math.max(0, Number(o.fin) || 0), other = Math.max(0, Number(o.other) || 0);
    var rent = Math.max(0, Number(o.rent) || 0), earned = Math.max(0, Number(o.earned) || 0), pension = Math.max(0, Number(o.pension) || 0);
    var finRef = fin > DATA.finExempt ? fin : 0;
    var reflected = biz + finRef + other + rent + earned * 0.5 + pension * 0.5;
    var incomeMonth = reflected / 12;
    var incomePrem = incomeMonth * DATA.rate;
    var deposit = Math.max(0, Number(o.deposit) || 0), monthlyRent = Math.max(0, Number(o.monthlyRent) || 0);
    var rentEval = (deposit + monthlyRent * DATA.rentMult) * DATA.rentEval;
    var propTotal = Math.max(0, Number(o.property) || 0) + rentEval;
    var debt = Math.min(Math.max(0, Number(o.debt) || 0), DATA.debtCap);
    var post = Math.max(0, propTotal - DATA.propDeduction - debt);
    var g = gradeFor(post);
    var propPrem = g.points * DATA.pointValue;
    var raw = incomePrem + propPrem;
    var before = Math.min(DATA.cap, Math.max(DATA.floor, raw));
    var gross = biz + fin + other + rent + earned + pension;
    var red = reductionFor(o.reduction || "none", gross, propTotal);
    var health = round0(Math.max(2000, before * (1 - red.rate)));
    var ltc = round0(health * DATA.ltcRatio);
    var total = health + ltc;
    var before26 = Math.min(DATA.cap2026, Math.max(DATA.floor, raw));
    var health26 = round0(Math.max(2000, before26 * (1 - red.rate)));
    var ltc26 = round0(health26 * DATA.ltcRatio2026);
    var total26 = health26 + ltc26;
    return {
      reflected: reflected, incomeMonth: incomeMonth, incomePrem: incomePrem, rentEval: rentEval,
      propTotal: propTotal, post: post, grade: g.grade, points: g.points, propPrem: propPrem,
      raw: raw, before: before, reduction: red.rate, redGrade: red.grade, health: health, ltc: ltc,
      total: total, total26: total26, diff: total - total26, capped: raw > DATA.cap, floored: raw < DATA.floor,
      gross: gross, debt: debt, cap: DATA.cap
    };
  }
  function regCalc(st) {
    return regionalCore({
      biz: st.rBiz, fin: st.rFin, other: st.rOther, rent: st.rRent, earned: st.rEarned, pension: st.rPension,
      property: st.rProperty, deposit: st.rDeposit, monthlyRent: st.rMonthlyRent, debt: st.rDebt, reduction: st.rReduction
    });
  }

  /* ================= ③ voluntary ================= */
  function volCalc(st) {
    var wage = Math.max(0, Number(st.vWage) || 0);
    var extra = Math.max(0, Number(st.vExtra) || 0);
    var typ = st.vExtraType || "business";
    var evalRate = (typ === "earned" || typ === "pension") ? 0.5 : 1.0;
    var wagePremRaw = wage * DATA.rate;
    var wagePrem = Math.min(DATA.cap, wagePremRaw * 0.5);
    var excess = Math.max(0, extra - DATA.extraThreshold);
    var extraReflected = excess / 12 * evalRate;
    var extraPrem = Math.min(DATA.cap, extraReflected * DATA.rate);
    var health = round0(Math.min(DATA.cap, wagePrem + extraPrem));
    var ltc = round0(health * DATA.ltcRatio);
    return {
      wage: wage, wagePremRaw: wagePremRaw, wagePrem: wagePrem, extraReflected: extraReflected,
      extraPrem: extraPrem, health: health, ltc: ltc, total: health + ltc
    };
  }
  function regFromVol(st) {
    return regionalCore({
      biz: st.vRegIncome, property: st.vRegProperty, deposit: st.vRegDeposit,
      monthlyRent: st.vRegMonthlyRent, reduction: "none"
    });
  }
  function addMonthsIso(iso, months) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
    var p = iso.split("-");
    var y = +p[0], m = +p[1] - 1, d = +p[2];
    var targetM = m + months;
    var targetY = y + Math.floor(targetM / 12);
    targetM = ((targetM % 12) + 12) % 12;
    var last = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
    var dd = Math.min(d, last);
    return targetY + "-" + String(targetM + 1).padStart(2, "0") + "-" + String(dd).padStart(2, "0");
  }
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function isoUTC(iso) { var p = String(iso).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function daysFromToday(iso) { return Math.round((isoUTC(iso) - todayUTC()) / 86400000); }

  /* ================= render: tab 1 ================= */
  var REL_KEY = { spouse: "d1_rel_spouse", parent: "d1_rel_parent", child: "d1_rel_child", sibling: "d1_rel_sibling" };
  function renderDep() {
    var c = depCalc(state);
    setTxt("d-pill", c.ok ? "PASS" : "FAIL");
    setTxt("d-hero-lbl", t("d_hero_lbl"));
    setTxt("d-hero", c.ok ? t("d_pill_ok") : t("d_pill_fail"));
    setTxt("d-hero-sub", t("d_hero_sub"));
    setTxt("d-r-relation", t(REL_KEY[c.rel] || "d1_rel_parent").split(" (")[0]);
    var incomeOk = c.totalIncome <= DATA.depIncomeLimit;
    setTxt("d-r-income", fmtInt(c.totalIncome) + " · " + t(incomeOk ? "d_r_ok" : "d_r_fail"));
    var bizOk = c.biz <= 0 ? true : ((c.bizReg && !c.disability) ? false : c.biz <= DATA.depBizLimit);
    setTxt("d-r-biz", fmtInt(c.biz) + " · " + t(bizOk ? "d_r_ok" : "d_r_fail"));
    setTxt("d-r-rental", (c.rental ? t("d1_rental_yes").split(" (")[0] : t("d1_rental_no")) + " · " + t(c.rental ? "d_r_fail" : "d_r_ok"));
    var propOk = c.rel === "sibling" ? c.prop <= DATA.depSiblingProp : !(c.prop > DATA.depPropMid || (c.prop > DATA.depPropFull && c.totalIncome > DATA.depPropMidIncome));
    setTxt("d-r-property", fmtInt(c.prop) + " · " + t(propOk ? "d_r_ok" : "d_r_fail"));
    var marriedOk = !c.married || c.spouseIncome <= DATA.depIncomeLimit;
    setTxt("d-r-married", c.married ? (fmtInt(c.spouseIncome) + " · " + t(marriedOk ? "d_r_ok" : "d_r_fail")) : t("d_r_pass"));
    var box = $("#d-reasons");
    if (box) {
      if (c.ok) box.innerHTML = '<p class="calc-note"><strong>' + esc(t("d_reason_ok")) + "</strong></p>";
      else {
        var h = '<ul class="reset-steps">';
        c.reasons.forEach(function (r) { h += "<li><strong>" + esc(t("d_reason_" + r)) + "</strong></li>"; });
        box.innerHTML = h + "</ul>";
      }
    }
    var fn = $("#d-fail-note");
    if (fn) fn.textContent = c.ok ? "" : t("d_fail_note");
  }

  /* ================= render: tab 2 ================= */
  function rangeLabel(i) {
    var g = DATA.grades[i];
    var ub = g[0];
    var unit = LANG === "ko" ? "만 원" : (LANG === "vi" ? "triệu won" : "KRW 10k");
    if (ub === null) return "> " + fmtInt(778124) + " " + unit;
    if (i === 0) return "≤ " + fmtInt(450) + " " + unit;
    return fmtInt(DATA.grades[i - 1][0]) + "–" + fmtInt(ub) + " " + unit;
  }
  function renderReg() {
    var r = regCalc(state);
    setTxt("r-pill", t(r.capped ? "r_pill_cap" : (r.floored ? "r_pill_floor" : "r_pill_normal")));
    setTxt("r-hero-lbl", t("r_hero_lbl"));
    setTxt("r-hero", money(r.total));
    setTxt("r-hero-sub", t("r_hero_sub"));
    setTxt("r-reflected", money(Math.round(r.reflected)));
    setTxt("r-income-month", money(Math.round(r.incomeMonth)));
    setTxt("r-income-prem", money(Math.round(r.incomePrem)));
    setTxt("r-rent-eval", money(Math.round(r.rentEval)));
    setTxt("r-prop-total", money(Math.round(r.propTotal)));
    setTxt("r-post", money(Math.round(r.post)));
    setTxt("r-grade", r.grade > 0 ? (String(r.grade) + " / 60") : "0 (—)");
    setTxt("r-points", fmtInt(r.points));
    setTxt("r-prop-prem", money(r.propPrem));
    setTxt("r-health-raw", money(Math.round(r.before)));
    setTxt("r-reduction-val", r.reduction > 0 ? (Math.round(r.reduction * 100) + "% (" + fmtInt(r.before * r.reduction) + (LANG === "ko" ? "원)" : " won)")) : "0%");
    setTxt("r-health", money(r.health));
    setTxt("r-ltc", money(r.ltc));
    setTxt("r-total", money(r.total));
    setTxt("r-2026-total", money(r.total26));
    setTxt("r-diff", signedMoney(r.diff));
    setTxt("r-cap", t("r_cap_val"));

    var gh = $("#rg-head");
    if (gh) gh.innerHTML = t("t2_grade_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var gb = $("#rg-body");
    if (gb) {
      var cur = r.grade;
      var start = cur <= 2 ? 0 : cur - 3;
      var end = Math.min(DATA.grades.length, start + 5);
      if (end - start < 5) start = Math.max(0, end - 5);
      var html = "";
      for (var i = start; i < end; i++) {
        var pts = DATA.grades[i][1];
        var hi = (i + 1) === cur;
        html += "<tr" + (hi ? ' class="row-chg"' : "") + "><td>" + (hi ? "<strong>" : "") + (i + 1) + (hi ? "</strong>" : "") +
          "</td><td>" + esc(rangeLabel(i)) + "</td><td class=\"num\">" + fmtInt(pts) + "</td><td class=\"num\">" + (hi ? "<strong>" : "") + money(pts * DATA.pointValue) + (hi ? "</strong>" : "") + "</td></tr>";
      }
      gb.innerHTML = html;
    }
    var qh = $("#rq-head");
    if (qh) qh.innerHTML = t("rq_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var qb = $("#rq-body");
    if (qb) {
      var q = "";
      (DATA.regQuick || []).forEach(function (inc) {
        var c = regionalCore({ biz: inc });
        q += "<tr><td class=\"num\"><strong>" + fmtInt(inc) + "</strong></td><td class=\"num\">" + fmtInt(c.incomeMonth) +
          "</td><td class=\"num\">" + fmtInt(c.incomePrem) + "</td><td class=\"num\">" + fmtInt(c.health) +
          "</td><td class=\"num\">" + fmtInt(c.ltc) + "</td><td class=\"num\"><strong>" + fmtInt(c.total) + "</strong></td></tr>";
      });
      qb.innerHTML = q;
    }
  }

  /* ================= render: tab 3 ================= */
  function renderVol() {
    var v = volCalc(state), reg = regFromVol(state);
    var eligible = state.vEligible === "yes";
    var diffMonth = reg.total - v.total;             // positive = voluntary cheaper
    var vol36 = v.total * DATA.volMonths, reg36 = reg.total * DATA.volMonths;
    var diff36 = reg36 - vol36;
    var pillKey = !eligible ? "v_pill_no" : (diffMonth >= 0 ? "v_pill_vol" : "v_pill_reg");
    setTxt("v-pill", t(pillKey));
    setTxt("v-hero-lbl", t("v_hero_lbl"));
    setTxt("v-hero", eligible ? signedMoney(diffMonth) : "—");
    setTxt("v-hero-sub", t("v_hero_sub"));
    setTxt("v-wage-raw", money(Math.round(v.wagePremRaw)));
    setTxt("v-wage-health", money(Math.round(v.wagePrem)));
    setTxt("v-extra-reflected", money(Math.round(v.extraReflected)));
    setTxt("v-extra-health", money(Math.round(v.extraPrem)));
    setTxt("v-vol-health", money(v.health));
    setTxt("v-vol-ltc", money(v.ltc));
    setTxt("v-vol-total", money(v.total));
    setTxt("v-reg-total", money(reg.total));
    setTxt("v-vol-36", money(vol36));
    setTxt("v-reg-36", money(reg36));
    setTxt("v-diff-36", signedMoney(diff36));
    var verdict = "";
    if (!eligible) verdict = t("v_verdict_no");
    else if (diffMonth >= 0) verdict = tf2("v_verdict_vol", { m: fmtInt(diffMonth), t: fmtInt(diff36) });
    else verdict = tf2("v_verdict_reg", { m: fmtInt(-diffMonth), t: fmtInt(-diff36) });
    setTxt("v-verdict", verdict);

    var deadline = addMonthsIso(state.vDue, 2);
    setTxt("v-deadline", deadline || "—");
    var daysEl = $("#v-days-left");
    if (daysEl) {
      if (!deadline) daysEl.textContent = "";
      else {
        var dd = daysFromToday(deadline);
        daysEl.textContent = dd >= 0 ? tf("v3_days_left", dd) : tf("t4_dpast", -dd);
      }
    }

    var ph = $("#v-period-head");
    if (ph) ph.innerHTML = t("t3_table_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var pb = $("#v-period-body");
    if (pb) {
      var html = "";
      [1, 12, 24, DATA.volMonths].forEach(function (m) {
        var va = v.total * m, ra = reg.total * m;
        html += "<tr><td>" + m + t("unit_months") + "</td><td class=\"num\">" + fmtInt(va) + "</td><td class=\"num\">" + fmtInt(ra) +
          "</td><td class=\"num\">" + signedMoney(ra - va) + "</td></tr>";
      });
      pb.innerHTML = html;
    }
    var qh = $("#vq-head");
    if (qh) qh.innerHTML = t("vq_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var qb = $("#vq-body");
    if (qb) {
      var q = "";
      (DATA.wageQuick || []).forEach(function (w) {
        var c = volCalc({ vWage: w, vExtra: 0, vExtraType: "business" });
        q += "<tr><td class=\"num\"><strong>" + fmtInt(w) + "</strong></td><td class=\"num\">" + fmtInt(c.wagePremRaw) +
          "</td><td class=\"num\">" + fmtInt(c.wagePrem) + "</td><td class=\"num\">" + fmtInt(c.ltc) +
          "</td><td class=\"num\"><strong>" + fmtInt(c.total) + "</strong></td></tr>";
      });
      qb.innerHTML = q;
    }
  }

  /* ================= render: tab 4 ================= */
  function daysTo(iso) { return daysFromToday(iso); }
  function dmy(iso) { var p = String(iso).split("-"); return p[2] + "." + p[1] + "." + p[0]; }
  function renderSched() {
    var box = $("#sched-list");
    if (!box) return;
    var html = '<table class="breakdown guide-table"><tbody>';
    (DATA.events || []).forEach(function (ev) {
      var dd = daysTo(ev.iso);
      var pill = dd > 0 ? tf("t4_dleft", dd) : (dd === 0 ? t("t4_dtoday") : tf("t4_dpast", -dd));
      html += '<tr><td style="white-space:nowrap"><strong>' + esc(dmy(ev.iso)) + '</strong><br><span class="pill pill-light" style="margin-top:4px;display:inline-block">' + esc(pill) + '</span></td><td>' + esc(ev.t) + '</td></tr>';
    });
    html += "</tbody></table>";
    box.innerHTML = html;
  }
  function updateChkProgress() {
    var n = 0;
    for (var i = 0; i < NCHK; i++) if (state.checks[i]) n++;
    setTxt("chk-progress", tf("t4_chk_progress", n));
  }
  function renderChk() {
    var box = $("#chk-list");
    if (!box) return;
    var items = t("t4_chk");
    var html = "";
    for (var i = 0; i < items.length; i++) {
      html += '<label class="chk-item' + (state.checks[i] ? " done" : "") + '"><input type="checkbox" data-chk="' + i + '"' + (state.checks[i] ? " checked" : "") + '><span>' + (i + 1) + ". " + esc(items[i]) + "</span></label>";
    }
    box.innerHTML = html;
    $$("#chk-list input[data-chk]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var i = +cb.getAttribute("data-chk");
        state.checks[i] = cb.checked;
        saveState();
        if (cb.parentNode) cb.parentNode.classList.toggle("done", cb.checked);
        updateChkProgress();
      });
    });
    updateChkProgress();
  }

  function renderAll() {
    renderDep();
    renderReg();
    renderVol();
    renderSched();
    renderChk();
  }

  /* ================= templates & scenarios (Pro) ================= */
  function renderTpl() {
    var sel = $("#tpl-select"), ta = $("#tpl-text"), wrap = $("#tpl-wrap"), lock = $("#tpl-lock");
    if (!sel || !ta) return;
    var tpls = D.tpl || [];
    if (!sel.options.length) {
      tpls.forEach(function (x, i) {
        var o = document.createElement("option");
        o.value = String(i); o.textContent = x.name; sel.appendChild(o);
      });
    }
    var idx = +sel.value || 0;
    ta.textContent = tpls[idx] ? tpls[idx].body : "";
    if (wrap) wrap.classList.toggle("locked", !pro);
    if (lock) lock.style.display = pro ? "none" : "flex";
  }
  function renderScen() {
    var box = $("#scen-list");
    if (!box) return;
    var list = D.scen || [];
    var html = "";
    list.forEach(function (s, i) {
      var show = pro || i < 3;
      html += '<div class="scen-item' + (show ? "" : " locked") + '"><strong>' + (i + 1) + ". " + esc(s.q) + "</strong><span>" + (show ? esc(s.a) : "🔒 Pro") + "</span></div>";
    });
    box.innerHTML = html;
    var lr = $("#scen-lock-row");
    if (lr) lr.style.display = pro ? "none" : "";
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
  function applyProState() { refreshProUI(); renderTpl(); renderScen(); renderAll(); }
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
    var em = $("#tpl-empty");
    if (em) em.hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number" && isFinite(s[k])) state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        if (Array.isArray(s.checks)) { for (var i = 0; i < NCHK; i++) state.checks[i] = !!s.checks[i]; }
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
    return '<div class="p-head"><div><div class="p-brand">HealthInsKR 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pTable(head, rows) {
    var h = '<table class="p-table"><thead><tr>';
    head.forEach(function (x, i) { h += "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(x) + "</th>"; });
    h += "</tr></thead><tbody>";
    rows.forEach(function (r) {
      h += "<tr>" + r.map(function (c, i) { return "<td" + (i > 0 ? ' class="num"' : "") + ">" + esc(c) + "</td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  function pBox(label, val) { return '<div class="p-box"><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>"; }
  function pWm() { return pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>"; }

  function printSection(which) {
    var dep = depCalc(state), r = regCalc(state), v = volCalc(state), reg = regFromVol(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "dep" || which === "all") {
      var b1 = '<div class="p-totals">' + pBox(t("d_hero_lbl"), dep.ok ? t("d_pill_ok") : t("d_pill_fail")) +
        pBox(t("d_r_income"), money(dep.totalIncome)) + pBox(t("d_r_property"), money(dep.prop)) + "</div>";
      b1 += pTable([t("d1_relation_lbl"), t("t1_res_h")], [[t(REL_KEY[dep.rel] || "d1_rel_parent"), dep.ok ? t("d_pill_ok") : t("d_pill_fail")]]);
      if (!dep.ok) {
        b1 += "<h2>" + esc(t("t1_res_h")) + "</h2>" + pTable(["#", t("t1_res_h")], dep.reasons.map(function (x, i) { return [String(i + 1), t("d_reason_" + x)]; }));
      } else {
        b1 += '<p class="p-note">' + esc(t("d_reason_ok")) + "</p>";
      }
      b1 += "<h2>" + esc(t("t1_rules_h")) + "</h2>" + pTable(["#", t("t1_rules_h")], t("t1_rules").map(function (x, i) { return [String(i + 1), x]; }));
      b1 += '<p class="p-note">' + esc(t("t1_footnote")) + "</p>";
      out += wrap(t("pr_title_dep"), b1);
    }
    if (which === "reg" || which === "all") {
      var b2 = '<div class="p-totals">' + pBox(t("r_hero_lbl"), money(r.total)) + pBox(t("r_health"), money(r.health)) +
        pBox(t("r_ltc"), money(r.ltc)) + pBox(t("r_income_prem"), money(Math.round(r.incomePrem))) + pBox(t("r_prop_prem"), money(r.propPrem)) + "</div>";
      b2 += pTable(["항목", "금액"], [
        [t("r_reflected_income"), money(Math.round(r.reflected))], [t("r_income_month"), money(Math.round(r.incomeMonth))],
        [t("r_income_prem"), money(Math.round(r.incomePrem))], [t("r_rent_eval"), money(Math.round(r.rentEval))],
        [t("r_prop_total"), money(Math.round(r.propTotal))], [t("r_post"), money(Math.round(r.post))],
        [t("r_grade"), (r.grade > 0 ? String(r.grade) : "0") + " · " + fmtInt(r.points) + " pts"], [t("r_prop_prem"), money(r.propPrem)],
        [t("r_health_raw"), money(Math.round(r.before))], [t("r_reduction"), Math.round(r.reduction * 100) + "%"],
        [t("r_health"), money(r.health)], [t("r_ltc"), money(r.ltc)], [t("r_total"), money(r.total)],
        [t("r_2026_total"), money(r.total26)], [t("r_diff"), signedMoney(r.diff)], [t("r_cap"), t("r_cap_val")],
      ]);
      b2 += "<h2>" + esc(t("t2_quick_h")) + "</h2>" + pTable(t("rq_head"), (DATA.regQuick || []).map(function (inc) {
        var c = regionalCore({ biz: inc }); return [fmtInt(inc), fmtInt(c.incomeMonth), fmtInt(c.incomePrem), fmtInt(c.health), fmtInt(c.ltc), fmtInt(c.total)];
      }));
      b2 += '<p class="p-note">' + esc(t("t2_footnote")) + "</p>";
      out += wrap(t("pr_title_reg"), b2);
    }
    if (which === "vol" || which === "all") {
      var b3 = '<div class="p-totals">' + pBox(t("v_vol_total"), money(v.total)) + pBox(t("v_reg_total"), money(reg.total)) +
        pBox(t("v_diff_36"), signedMoney((reg.total - v.total) * DATA.volMonths)) + "</div>";
      b3 += pTable(["항목", "금액"], [
        [t("v_wage_health_raw"), money(Math.round(v.wagePremRaw))], [t("v_wage_health"), money(Math.round(v.wagePrem))],
        [t("v_extra_reflected"), money(Math.round(v.extraReflected))], [t("v_extra_health"), money(Math.round(v.extraPrem))],
        [t("v_vol_health"), money(v.health)], [t("v_vol_ltc"), money(v.ltc)], [t("v_vol_total"), money(v.total)],
        [t("v_reg_total"), money(reg.total)], [t("v_vol_36"), money(v.total * DATA.volMonths)],
        [t("v_reg_36"), money(reg.total * DATA.volMonths)], [t("v_diff_36"), signedMoney((reg.total - v.total) * DATA.volMonths)],
        [t("v3_deadline_lbl"), addMonthsIso(state.vDue, 2) || "—"],
      ]);
      b3 += "<h2>" + esc(t("t3_quick_h")) + "</h2>" + pTable(t("vq_head"), (DATA.wageQuick || []).map(function (w) {
        var c = volCalc({ vWage: w, vExtra: 0, vExtraType: "business" }); return [fmtInt(w), fmtInt(c.wagePremRaw), fmtInt(c.wagePrem), fmtInt(c.ltc), fmtInt(c.total)];
      }));
      b3 += '<p class="p-note">' + esc(t("t3_footnote")) + "</p>";
      out += wrap(t("pr_title_vol"), b3);
    }
    if (which === "plan" || which === "all") {
      var b4 = pTable(t("t4_cmp_head"), t("t4_cmp").map(function (x) { return [x[0], x[1], x[2], x[3]]; }));
      b4 += "<h2>" + esc(t("t4_chg_h")) + "</h2>" + pTable(t("t4_chg_head"), t("t4_chg").map(function (x) { return [x[0], x[1], x[2]]; }));
      b4 += "<h2>" + esc(t("t4_sched_h")) + "</h2>" + pTable([t("t4_sched_h"), ""], (DATA.events || []).map(function (ev) { return [dmy(ev.iso), ev.t]; }));
      b4 += "<h2>" + esc(t("t4_chk_h")) + "</h2>" + pTable([t("t4_chk_h"), ""], t("t4_chk").map(function (x, i) { return [(state.checks[i] ? "☑ " : "☐ ") + (i + 1), x]; }));
      b4 += "<h2>" + esc(t("t4_rules_h")) + "</h2>" + pTable([t("t4_rules_h"), ""], t("t4_rules").map(function (x) { return [x.b, x.t]; }));
      out += wrap(t("pr_title_plan"), b4);
    }
    return out;
  }
  function doPrint(which) {
    var pa = $("#print-area");
    if (!pa) return;
    pa.innerHTML = printSection(which);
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
    var dep = depCalc(state), r = regCalc(state), v = volCalc(state), reg = regFromVol(state);
    var meta = [["HealthInsKR 2027 — Korea health insurance, dependent & regional premium calculator"], ["Generated", new Date().toLocaleString("en-GB")], ["Language", LANG], []];
    var summary = meta.concat([
      ["Dependent eligibility", dep.ok ? "PASS" : "FAIL"], ["Dependent total income", [dep.totalIncome, "n"]], ["Dependent property tax base", [dep.prop, "n"]],
      ["Regional — assessed annual income", [Math.round(r.reflected), "n"]], ["Regional — monthly income", [Math.round(r.incomeMonth), "n"]],
      ["Regional — income premium", [Math.round(r.incomePrem), "n"]], ["Regional — property grade", r.grade], ["Regional — points", [r.points, "n"]],
      ["Regional — property premium", [r.propPrem, "n"]], ["Regional — health premium", [r.health, "n"]], ["Regional — long-term care", [r.ltc, "n"]],
      ["Regional — monthly total 2027", [r.total, "n"]], ["Regional — monthly total 2026", [r.total26, "n"]], ["Regional — difference", [r.diff, "n"]],
      ["Voluntary — monthly total", [v.total, "n"]], ["Regional (from vol tab) — monthly total", [reg.total, "n"]],
      ["Voluntary — 36-month total", [v.total * DATA.volMonths, "n"]], ["Regional — 36-month total", [reg.total * DATA.volMonths, "n"]],
      ["Difference 36 months (regional - voluntary)", [(reg.total - v.total) * DATA.volMonths, "n"]],
      ["Voluntary application deadline", addMonthsIso(state.vDue, 2) || ""]
    ]);
    var depRows = [["Item", "Value"], ["Relation", dep.rel], ["Age", [dep.age, "n"]], ["Married", dep.married ? "yes" : "no"],
      ["Total income", [dep.totalIncome, "n"]], ["Business registered", dep.bizReg ? "yes" : "no"], ["Business income", [dep.biz, "n"]],
      ["Rental income", dep.rental ? "yes" : "no"], ["Property tax base", [dep.prop, "n"]], ["Disability/veteran", dep.disability ? "yes" : "no"],
      ["Result", dep.ok ? "PASS" : "FAIL"], ["Reasons", dep.reasons.map(function (x) { return t("d_reason_" + x); }).join(" | ")]];
    var regRows = [["Item", "Amount / value"], ["Business income", [Math.max(0, state.rBiz), "n"]], ["Financial income", [Math.max(0, state.rFin), "n"]],
      ["Other income", [Math.max(0, state.rOther), "n"]], ["Rental income", [Math.max(0, state.rRent), "n"]], ["Earned income", [Math.max(0, state.rEarned), "n"]],
      ["Public pension", [Math.max(0, state.rPension), "n"]], ["Assessed annual income", [Math.round(r.reflected), "n"]], ["Monthly income", [Math.round(r.incomeMonth), "n"]],
      ["Income premium", [Math.round(r.incomePrem), "n"]], ["Property tax base", [Math.max(0, state.rProperty), "n"]], ["Deposit", [Math.max(0, state.rDeposit), "n"]],
      ["Monthly rent", [Math.max(0, state.rMonthlyRent), "n"]], ["Rental assessed value", [Math.round(r.rentEval), "n"]], ["Total property", [Math.round(r.propTotal), "n"]],
      ["After deductions", [Math.round(r.post), "n"]], ["Grade", r.grade], ["Points", [r.points, "n"]], ["Property premium", [r.propPrem, "n"]],
      ["Health premium before reduction", [Math.round(r.before), "n"]], ["Reduction rate", r.reduction], ["Health premium", [r.health, "n"]],
      ["Long-term care", [r.ltc, "n"]], ["Monthly total 2027", [r.total, "n"]], ["Monthly total 2026", [r.total26, "n"]], ["Difference", [r.diff, "n"]],
      [], [t("t2_quick_h")], t("rq_head")];
    (DATA.regQuick || []).forEach(function (inc) {
      var c = regionalCore({ biz: inc });
      regRows.push([[inc, "n"], [Math.round(c.incomeMonth), "n"], [Math.round(c.incomePrem), "n"], [c.health, "n"], [c.ltc, "n"], [c.total, "n"]]);
    });
    var volRows = [["Item", "Value"], ["Average monthly pay (12 months)", [v.wage, "n"]], ["Payroll premium raw (7.19%)", [Math.round(v.wagePremRaw), "n"]],
      ["After 50% reduction", [Math.round(v.wagePrem), "n"]], ["Non-pay annual income", [Math.max(0, state.vExtra), "n"]], ["Non-pay type", state.vExtraType],
      ["Excess over 20M", [Math.max(0, state.vExtra - DATA.extraThreshold), "n"]], ["Non-pay monthly assessed", [Math.round(v.extraReflected), "n"]],
      ["Non-pay premium", [Math.round(v.extraPrem), "n"]], ["Voluntary health premium", [v.health, "n"]], ["Voluntary long-term care", [v.ltc, "n"]],
      ["Voluntary monthly total", [v.total, "n"]], ["Regional from vol inputs monthly total", [reg.total, "n"]],
      ["Voluntary 36-month", [v.total * DATA.volMonths, "n"]], ["Regional 36-month", [reg.total * DATA.volMonths, "n"]],
      ["Difference 36-month", [(reg.total - v.total) * DATA.volMonths, "n"]], ["Eligible", state.vEligible], ["First regional bill due", state.vDue],
      ["Voluntary application deadline", addMonthsIso(state.vDue, 2) || ""], [], [t("t3_quick_h")], t("vq_head")];
    (DATA.wageQuick || []).forEach(function (w) {
      var c = volCalc({ vWage: w, vExtra: 0, vExtraType: "business" });
      volRows.push([[w, "n"], [Math.round(c.wagePremRaw), "n"], [Math.round(c.wagePrem), "n"], [c.ltc, "n"], [c.total, "n"]]);
    });
    var rateRows = [["Item", "2026", "2027"], ["Health insurance rate", DATA.rate, DATA.rate], ["Long-term care rate (on income)", DATA.ltcRatio2026, DATA.ltcRatio],
      ["Long-term care ratio (vs health)", DATA.ltcRatio2026 / DATA.rate, DATA.ltcRatio], ["Property point value", DATA.pointValue, DATA.pointValue],
      ["Regional monthly cap", DATA.cap2026, DATA.cap], ["Regional monthly floor", DATA.floor, DATA.floor],
      ["Property basic deduction", DATA.propDeduction, DATA.propDeduction], ["Housing loan deduction cap", DATA.debtCap, DATA.debtCap],
      ["Dependent income limit", DATA.depIncomeLimit, DATA.depIncomeLimit], ["Dependent property full limit", DATA.depPropFull, DATA.depPropFull],
      ["Dependent property mid limit", DATA.depPropMid, DATA.depPropMid], ["Dependent mid income limit", DATA.depPropMidIncome, DATA.depPropMidIncome],
      ["Sibling property limit", DATA.depSiblingProp, DATA.depSiblingProp], [], ["Grade", "Property upper bound (KRW 10k)", "Points", "Monthly property premium"]];
    DATA.grades.forEach(function (g, i) { rateRows.push([i + 1, g[0] === null ? "above 778124" : [g[0], "n"], [g[1], "n"], [g[1] * DATA.pointValue, "n"]]); });
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Dependent", depRows) + sheet("Regional", regRows) + sheet("Voluntary", volRows) +
      sheet("Rates", rateRows) + sheet("Checklist", chk) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "HealthInsKR_2027_" + LANG + ".xls";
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
    var dep = depCalc(state), r = regCalc(state), v = volCalc(state), reg = regFromVol(state);
    var lines = [];
    lines.push("HealthInsKR 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("t1_res_h") + ": " + (dep.ok ? t("d_pill_ok") : t("d_pill_fail")) + " (" + t("d_r_income") + " " + money(dep.totalIncome) + " · " + t("d_r_property") + " " + money(dep.prop) + ")");
    lines.push(t("r_hero_lbl") + ": " + money(r.total) + " (" + t("r_health") + " " + money(r.health) + " · " + t("r_ltc") + " " + money(r.ltc) + " · " + t("r_2026_total") + " " + money(r.total26) + " · " + t("r_diff") + " " + signedMoney(r.diff) + ")");
    lines.push(t("v_vol_total") + ": " + money(v.total) + " · " + t("v_reg_total") + ": " + money(reg.total) + " · " + t("v_diff_36") + " " + signedMoney((reg.total - v.total) * DATA.volMonths));
    return lines.join("\n");
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
  }

  /* ================= sync inputs ================= */
  var FIELDS = {
    "d-age": "dAge", "d-spouse-income": "dSpouseIncome", "d-income": "dIncome", "d-biz-income": "dBizIncome", "d-property": "dProperty",
    "r-biz": "rBiz", "r-fin": "rFin", "r-other": "rOther", "r-rent": "rRent", "r-earned": "rEarned", "r-pension": "rPension",
    "r-property": "rProperty", "r-deposit": "rDeposit", "r-monthly-rent": "rMonthlyRent", "r-debt": "rDebt",
    "v-wage": "vWage", "v-extra": "vExtra", "v-reg-income": "vRegIncome", "v-reg-property": "vRegProperty", "v-reg-deposit": "vRegDeposit", "v-reg-rent": "vRegRent"
  };
  var SELECTS = {
    "d-relation": "dRelation", "d-married": "dMarried", "d-biz-reg": "dBizReg", "d-rental": "dRental", "d-disability": "dDisability",
    "r-reduction": "rReduction", "v-extra-type": "vExtraType", "v-eligible": "vEligible"
  };
  function dispVal(k) { return fmtInt(state[k]); }
  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = dispVal(FIELDS[id]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = String(state[SELECTS[id]]);
    });
    var due = document.getElementById("v-due");
    if (due) due.value = String(state.vDue || "");
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var key = FIELDS[id];
      var handler = function () {
        var v = parseNum(el.value);
        if (key === "dAge") v = Math.max(0, Math.min(130, Math.round(v)));
        else v = Math.max(0, v);
        if (key === "rDebt") v = Math.min(v, DATA.debtCap);
        state[key] = v;
        saveState();
        renderAll();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", function () {
        handler();
        el.value = dispVal(key);
      });
    });
    var dueEl = document.getElementById("v-due");
    if (dueEl) {
      dueEl.addEventListener("change", function () {
        state.vDue = dueEl.value || "";
        saveState();
        renderAll();
      });
    }
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        var key = SELECTS[id];
        state[key] = el.value;
        saveState(); syncInputs(); renderAll();
      });
    });
    $$(".out-tab").forEach(function (b) {
      b.addEventListener("click", function () {
        activeTab = b.getAttribute("data-tab");
        $$(".out-tab").forEach(function (x) { x.classList.toggle("active", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
    });
    var tplSel = $("#tpl-select");
    if (tplSel) tplSel.addEventListener("change", renderTpl);
    var tplCopy = $("#btn-tpl-copy");
    if (tplCopy) tplCopy.addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      var ta = $("#tpl-text");
      var txt = ta ? ta.textContent : "";
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied_tpl")); }, function () { fallbackCopy(txt); toast(t("toast_copied_tpl")); });
      else { fallbackCopy(txt); toast(t("toast_copied_tpl")); }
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
      if (!pro) { openPro(); return; }
      var m = $("#tpl-modal"); if (!m) return;
      m.hidden = false; renderScenarios();
      var n = $("#tpl-name"); if (n) { n.value = ""; n.focus(); }
    });
    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () { if (!pro) { openPro(); return; } var m = $("#tpl-modal"); if (m) { m.hidden = false; renderScenarios(); } });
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
      var r = regCalc(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", fmtInt(state.rBiz)).replace("{b}", money(r.total));
      arr.unshift({ name: name, meta: meta, state: snapshotState(), at: Date.now() });
      setScenarios(arr.slice(0, 40));
      renderScenarios(); toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  function boot() {
    try { pro = !!localStorage.getItem(PKEY); } catch (e) { pro = false; }
    loadState();
    syncInputs();
    renderAll();
    renderTpl();
    renderScen();
    renderScenarios();
    refreshProUI();
    bindEvents();
  }
  boot();
})();
