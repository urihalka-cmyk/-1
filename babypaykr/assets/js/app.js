/* BabyPayKR 2027 — Korea 2027 parental leave pay, birth support & birth credit calculator */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.VC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.VC_CONFIG || {};
  var DATA = D.data;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, x) { return String(t(key)).replace("{x}", x === undefined ? "" : x); }

  var SKEY = "bpk_state_v1", PKEY = "bpk_pro_key", TKEY = "bpk_scenarios_v1", THKEY = "bpk_theme";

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
  var activeTab = "leave";
  var NUM_KEYS = ["lWage", "lMonths", "lShared", "bMonth", "cKids"];
  var STR_KEYS = ["lType", "lTo", "bYear", "bOrder", "bArea", "bCare", "cFirst", "cSecond"];
  var NCHK = 12;

  /* ================= formatting ================= */
  function fmtInt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    if (LANG === "vi") s = s.replace(/,/g, ".");
    return (neg ? "−" : "") + s;
  }
  function won(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    if (LANG === "ko") return fmtInt(n) + "원";
    return "₩" + fmtInt(n);
  }
  function signedWon(n) {
    if (!isFinite(n)) return "—";
    var r = Math.round(n);
    if (r === 0) return won(0);
    return (r < 0 ? "−" : "+") + won(Math.abs(r));
  }
  function manStr(v) { // v in 만원 -> display
    var s = (Math.round(v * 10) / 10).toLocaleString("en-US");
    if (LANG === "vi") s = s.replace(/,/g, ".");
    return s;
  }
  function manWon(v) { // v in 만원
    if (!isFinite(v)) return "—";
    if (LANG === "ko") return manStr(v) + "만 원";
    return "₩" + fmtInt(v * 10000);
  }
  function pctStr(x) { return (Math.round(x * 1000) / 10).toFixed(0) + "%"; }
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

  /* ================= ① PARENTAL LEAVE PAY ================= */
  function leaveCapsFor(type) {
    var L = DATA.leave;
    if (type === "single") return L.capSingle;
    if (type === "together") return L.capTogether;
    return L.capGeneral;
  }
  function leaveFor(wage, months, type, shared) {
    var L = DATA.leave;
    var caps = leaveCapsFor(type);
    var rows = [], total = 0, cum = 0;
    for (var m = 1; m <= months; m++) {
      var rate = m <= 6 ? 1 : L.cap7Rate;
      var cap;
      if (m <= 6) {
        if (type === "together" && m > shared) cap = L.capGeneral[m - 1];
        else cap = caps[m - 1];
      } else cap = L.cap7;
      var raw = wage * rate;
      var pay = raw;
      if (pay < L.floor) pay = L.floor;
      if (pay > cap) pay = cap;
      cum += pay;
      rows.push({ m: m, rate: rate, cap: cap, pay: pay, cum: cum });
    }
    total = cum;
    return { rows: rows, total: total, cap1: caps[0], cap46: caps[3], cap7: L.cap7,
      m13: rows.length ? rows[0].pay : 0, m46: rows.length >= 4 ? rows[3].pay : 0,
      m7: rows.length >= 7 ? rows[6].pay : 0, wage: wage, months: months };
  }
  function leaveCalc(st) {
    var L = DATA.leave;
    var wage = Math.max(0, Number(st.lWage) || 0);
    var months = clamp(Math.round(Number(st.lMonths) || 1), 1, L.maxMonths);
    var type = st.lType || "general";
    var shared = type === "together" ? clamp(Math.round(Number(st.lShared) || 6), 1, 6) : 0;
    var main = leaveFor(wage, months, type, shared);
    var gen = leaveFor(wage, months, "general", 0);
    var bonus = main.total - gen.total;
    // reduced working hours
    var hr = L.hr;
    var to = clamp(Number(st.lTo) || 30, 15, 35);
    var cut = hr.from - to;
    var first = Math.min(wage, hr.firstCap) * Math.min(10, Math.max(0, cut)) / hr.from;
    var rest = Math.min(wage * hr.restRate, hr.restCap) * Math.max(0, cut - 10) / hr.from;
    return { wage: wage, months: months, type: type, shared: shared, main: main, gen: gen, bonus: bonus,
      avg: months > 0 ? main.total / months : 0, hrPay: first + rest, hrTo: to, hrCut: cut };
  }

  /* ================= ② BIRTH & CHILD SUPPORT ================= */
  function birthCalc(st) {
    var B = DATA.birth;
    var year = st.bYear || "new", order = st.bOrder || "first", area = st.bArea || "basic", care = st.bCare || "home";
    var month = clamp(Math.round(Number(st.bMonth) || 1), 1, 6);
    var mia = B.mia[order] + (area === "prefer" ? B.miaPreferAdd : 0);          // 만원
    var base = B.mbBase[area];                                                 // 만원
    var mb01 = base + (care === "home" ? B.careAdd : 0);
    var mb212 = base;
    var mbTotal = mb01 * B.months01 + mb212 * B.months212;                     // 만원
    var grand = mia + mbTotal;                                                 // 만원
    var voucher = (base / 2) * (B.months01 + B.months212);                     // 만원
    var cash = mbTotal - voucher;
    // retro (2027 Jan–Jun births)
    var h1months = 7 - month;
    var oldBonus = order === "first" ? B.oldFirstBonus : B.oldSecondBonus;
    var parentPay = B.oldParent0 * h1months;
    var oldH1 = oldBonus + parentPay;
    var miaResid = mia - oldH1;
    var mbDiff = (base - B.oldAllowance) * h1months;
    // old scheme (born <= 2026-12-31): 2027 child allowance 12 months x 10만
    var old2027 = B.oldAllowance * 12;
    return { year: year, order: order, area: area, care: care, month: month, mia: mia, base: base,
      mb01: mb01, mb212: mb212, mbTotal: mbTotal, grand: grand, cash: cash, voucher: voucher,
      h1months: h1months, oldH1: oldH1, miaResid: miaResid, mbDiff: mbDiff, old2027: old2027 };
  }

  /* ================= ③ BIRTH CREDIT ================= */
  function creditCalc(st) {
    var C = DATA.credit;
    var kids = clamp(Math.round(Number(st.cKids) || 1), 1, 5);
    var first = st.cFirst === "old" ? "old" : "new";
    var second = st.cSecond === "old" ? "old" : "new";
    var key = first + "_" + second;
    var months = C.modes[key][kids];
    var ref = (first === "old") ? [0, 0, 12, 30, 48, 66][kids] : C.ref2026[kids];
    return { kids: kids, first: first, second: second, key: key, months: months, ref: ref,
      diff: months - ref, pen: months * C.pensionPerMonth };
  }

  /* ================= render: tab 1 ================= */
  function renderLeave() {
    var c = leaveCalc(state);
    var main = c.main;
    setTxt("r-leave-pill", t(c.type === "general" ? "l1_type_general" : (c.type === "single" ? "l1_type_single" : "l1_type_together")));
    setTxt("r-hero-lbl", t("r_hero_lbl"));
    setTxt("r-hero", won(main.total));
    setTxt("r-hero-sub", t("hero_sub"));
    setTxt("r-m13", won(main.m13));
    setTxt("r-m46", main.months >= 4 ? won(main.m46) : "—");
    setTxt("r-m7", main.months >= 7 ? won(main.m7) : "—");
    setTxt("r-repl", won(Math.round(c.avg)));
    setTxt("r-total", won(main.total));
    setTxt("r-bonus", c.type === "together" ? signedWon(c.bonus) : "—");
    setTxt("r-cap1", won(main.cap1));
    setTxt("r-cap46", won(main.cap46));
    setTxt("r-cap7", won(main.cap7));
    setTxt("r-floor", won(DATA.leave.floor));
    setTxt("r-hr", won(Math.round(c.hrPay)));
    var fs = document.getElementById("f-shared"); if (fs) fs.hidden = c.type !== "together";

    // monthly table
    var head = document.getElementById("lm-head");
    if (head) head.innerHTML = t("l1_th_month").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var body = document.getElementById("lm-body");
    if (body) {
      var html = "";
      main.rows.forEach(function (r) {
        html += "<tr><td>" + r.m + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " mo")) + "</td><td class=\"num\">" + pctStr(r.rate) +
          "</td><td class=\"num\">" + fmtInt(r.cap) + "</td><td class=\"num\"><strong>" + fmtInt(r.pay) + "</strong></td><td class=\"num\">" + fmtInt(r.cum) + "</td></tr>";
      });
      body.innerHTML = html;
    }
    // quick table
    var qh = document.getElementById("lq-head");
    if (qh) qh.innerHTML = t("lq_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var qb = document.getElementById("lq-body");
    if (qb) {
      var q = "";
      (DATA.wageQuick || []).forEach(function (w) {
        var l = leaveFor(w, 12, "general", 0);
        q += "<tr><td class=\"num\"><strong>" + fmtInt(w) + "</strong></td><td class=\"num\">" + fmtInt(l.rows[0].pay) + "</td><td class=\"num\">" + fmtInt(l.rows[3].pay) +
          "</td><td class=\"num\">" + fmtInt(l.rows[6].pay) + "</td><td class=\"num\"><strong>" + fmtInt(l.total) + "</strong></td></tr>";
      });
      qb.innerHTML = q;
    }
  }

  /* ================= render: tab 2 ================= */
  function renderBirth() {
    var b = birthCalc(state);
    var retroBox = document.getElementById("b-retro-box");
    var fb = document.getElementById("f-bmonth"); if (fb) fb.hidden = b.year !== "retro";
    if (b.year === "old") {
      setTxt("b-hero-lbl", t("t2_old_h").split("—")[0].trim());
      setTxt("b-hero", won(b.old2027 * 10000));
      setTxt("b-hero-sub", t("l2_year_old"));
      setTxt("b-mia", "—");
      setTxt("b-quarter", "—");
      setTxt("b-mb01", won(DATA.birth.oldAllowance * 10000) + (LANG === "ko" ? " (아동수당)" : ""));
      setTxt("b-mb212", won(DATA.birth.oldAllowance * 10000));
      setTxt("b-mbtotal", LANG === "ko" ? ("2027년 12개월 " + won(b.old2027 * 10000)) : won(b.old2027 * 10000));
      setTxt("b-split", "—");
      setTxt("b-total", won(b.old2027 * 10000));
      if (retroBox) retroBox.hidden = true;
    } else {
      setTxt("b-hero-lbl", t("b_hero_lbl"));
      setTxt("b-hero", won(b.grand * 10000));
      setTxt("b-hero-sub", t("b_hero_sub"));
      setTxt("b-mia", manWon(b.mia));
      setTxt("b-quarter", manWon(b.mia / 4) + " × 4");
      setTxt("b-mb01", manWon(b.mb01) + (LANG === "ko" ? " /월" : ""));
      setTxt("b-mb212", manWon(b.mb212) + (LANG === "ko" ? " /월" : ""));
      setTxt("b-mbtotal", manWon(b.mbTotal));
      setTxt("b-split", manWon(b.cash) + " / " + manWon(b.voucher));
      setTxt("b-total", manWon(b.grand));
      if (retroBox) {
        retroBox.hidden = b.year !== "retro";
        if (b.year === "retro") {
          setTxt("b-retro-old", manWon(b.oldH1));
          setTxt("b-retro-mia", manWon(b.miaResid));
          setTxt("b-retro-mb", manWon(b.mbDiff));
        }
      }
    }
    var hh = document.getElementById("bb-head");
    if (hh) hh.innerHTML = t("b_break_head").map(function (h, i) { return "<th" + (i > 1 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var bb = document.getElementById("bb-body");
    if (bb) {
      var html = "";
      if (b.year === "old") {
        html += "<tr><td>" + esc(t("l2_year_old")) + "</td><td>12</td><td class=\"num\">" + fmtInt(DATA.birth.oldAllowance * 10000) + "</td><td class=\"num\">" + fmtInt(b.old2027 * 10000) + "</td></tr>";
      } else {
        html += "<tr><td>" + esc(t("b_row_01")) + "</td><td>" + DATA.birth.months01 + "</td><td class=\"num\">" + fmtInt(b.mb01 * 10000) + "</td><td class=\"num\">" + fmtInt(b.mb01 * DATA.birth.months01 * 10000) + "</td></tr>";
        html += "<tr><td>" + esc(t("b_row_212")) + "</td><td>" + DATA.birth.months212 + "</td><td class=\"num\">" + fmtInt(b.mb212 * 10000) + "</td><td class=\"num\">" + fmtInt(b.mb212 * DATA.birth.months212 * 10000) + "</td></tr>";
        html += "<tr><td>" + esc(t("b_row_mia")) + "</td><td>1</td><td class=\"num\">" + fmtInt(b.mia * 10000) + "</td><td class=\"num\">" + fmtInt(b.mia * 10000) + "</td></tr>";
        html += "<tr><td><strong>" + esc(t("b_row_total")) + "</strong></td><td></td><td class=\"num\"></td><td class=\"num\"><strong>" + fmtInt(b.grand * 10000) + "</strong></td></tr>";
      }
      bb.innerHTML = html;
    }
  }

  /* ================= render: tab 3 ================= */
  function renderCredit() {
    var c = creditCalc(state);
    setTxt("c-hero", fmtInt(c.months) + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " months")));
    setTxt("c-hero-sub", t("c_hero_sub"));
    setTxt("c-2026", fmtInt(c.ref) + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " mo")));
    setTxt("c-diff", (c.diff > 0 ? "+" : "") + fmtInt(c.diff) + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " mo")));
    setTxt("c-pen", c.pen > 0 ? won(Math.round(c.pen)) + (LANG === "ko" ? " /월" : "/mo") : "—");
  }

  /* ================= render: tab 4 ================= */
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var p = String(iso).split("-");
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - todayUTC()) / 86400000);
  }
  function dmy(iso) { var p = String(iso).split("-"); return p[0] + "." + p[1] + "." + p[2]; }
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
    renderLeave();
    renderBirth();
    renderCredit();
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
    return '<div class="p-head"><div><div class="p-brand">BabyPayKR 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pTable(head, rows) {
    var h = "<table class=\"p-table\"><thead><tr>";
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
    var c = leaveCalc(state), b = birthCalc(state), cr = creditCalc(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "leave" || which === "all") {
      var m = c.main;
      var bb = '<div class="p-totals">' + pBox(t("r_hero_lbl"), won(m.total)) + pBox(t("r_repl"), won(Math.round(c.avg))) +
        pBox(t("r_bonus"), c.type === "together" ? signedWon(c.bonus) : "—") + pBox(t("r_hr_lbl"), won(Math.round(c.hrPay))) + "</div>";
      bb += pTable([t("l1_th_month")[0], t("l1_th_month")[1], t("l1_th_month")[2], t("l1_th_month")[3], t("l1_th_month")[4]],
        m.rows.map(function (r) { return [String(r.m), pctStr(r.rate), fmtInt(r.cap), fmtInt(r.pay), fmtInt(r.cum)]; }));
      bb += '<p class="p-note">' + esc(t("t1_footnote")) + "</p>";
      out += wrap(t("pr_title_leave"), bb);
    }
    if (which === "birth" || which === "all") {
      var b2 = '<div class="p-totals">' + pBox(t("b_hero_lbl"), manWon(b.grand)) + pBox(t("b_mia"), manWon(b.mia)) +
        pBox(t("b_mb01"), manWon(b.mb01)) + pBox(t("b_mb212"), manWon(b.mb212)) + "</div>";
      if (b.year === "old") {
        b2 += pTable(["", "2027"], [[t("l2_year_old"), won(b.old2027 * 10000)]]);
      } else {
        b2 += pTable([t("b_break_head")[0], t("b_break_head")[1], t("b_break_head")[2], t("b_break_head")[3]], [
          [t("b_row_01"), String(DATA.birth.months01), fmtInt(b.mb01 * 10000), fmtInt(b.mb01 * DATA.birth.months01 * 10000)],
          [t("b_row_212"), String(DATA.birth.months212), fmtInt(b.mb212 * 10000), fmtInt(b.mb212 * DATA.birth.months212 * 10000)],
          [t("b_row_mia"), "1", fmtInt(b.mia * 10000), fmtInt(b.mia * 10000)],
          [t("b_row_total"), "", "", fmtInt(b.grand * 10000)],
        ]);
        if (b.year === "retro") {
          b2 += "<h2>" + esc(t("b_retro_h")) + "</h2>" + pTable([t("t1_th_month")[0], t("l1_th_month")[3]], [
            [t("b_retro_old"), manWon(b.oldH1)], [t("b_retro_mia"), manWon(b.miaResid)], [t("b_retro_mb"), manWon(b.mbDiff)]]);
        }
      }
      b2 += '<p class="p-note">' + esc(t("t2_hint")) + "</p>";
      out += wrap(t("pr_title_birth"), b2);
    }
    if (which === "credit" || which === "all") {
      var b3 = '<div class="p-totals">' + pBox(t("c_hero_lbl"), fmtInt(cr.months) + " mo") + pBox(t("c_2026"), fmtInt(cr.ref) + " mo") +
        pBox(t("c_diff"), (cr.diff > 0 ? "+" : "") + cr.diff + " mo") + pBox(t("c_pen"), "KRW " + fmtInt(Math.round(cr.pen)) + "/mo") + "</div>";
      var rowsC = [];
      for (var n = 1; n <= 5; n++) rowsC.push([String(n), String(DATA.credit.modes.new_new[n]), String(DATA.credit.modes.old_new[n]), String(DATA.credit.modes.new_old[n]), String(DATA.credit.modes.old_old[n])]);
      b3 += pTable(t("t3_tbl_head"), rowsC);
      b3 += '<p class="p-note">' + esc(t("t3_footnote")) + "</p>";
      out += wrap(t("pr_title_credit"), b3);
    }
    if (which === "plan" || which === "all") {
      var b4 = pTable([t("t4_sched_h"), ""], (DATA.events || []).map(function (ev) { return [dmy(ev.iso), ev.t]; }));
      b4 += "<h2>" + esc(t("t4_chk_h")) + "</h2>" + pTable([t("t4_chk_h"), ""], t("t4_chk").map(function (x, i) { return [(state.checks[i] ? "☑ " : "☐ ") + (i + 1), x]; }));
      b4 += "<h2>" + esc(t("t4_rules_h")) + "</h2>" + pTable([t("t4_rules_h"), ""], t("t4_rules").map(function (r) { return [r.b, r.t]; }));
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
    var c = leaveCalc(state), b = birthCalc(state), cr = creditCalc(state);
    var summary = [
      ["BabyPayKR 2027 — Korea 2027 parental leave pay, birth support & birth credit"],
      ["Generated", new Date().toLocaleString("en-GB")], ["Language", LANG],
      ["Leave type", c.type], ["Ordinary wage (KRW)", [c.wage, "n"]], ["Months", [c.months, "n"]], ["Shared months", [c.shared, "n"]],
      [t("r_hero_lbl"), [c.main.total, "n"]], [t("r_repl"), [Math.round(c.avg), "n"]], [t("r_bonus"), [c.type === "together" ? c.bonus : 0, "n"]],
      [t("r_hr_lbl"), [Math.round(c.hrPay), "n"]],
      ["Birth year", b.year], ["Birth order", b.order], ["Area", b.area], ["Care", b.care],
      [t("b_hero_lbl") + " (KRW)", [b.grand * 10000, "n"]], [t("b_mia"), [b.mia * 10000, "n"]], [t("b_mb01"), [b.mb01 * 10000, "n"]],
      [t("b_mb212"), [b.mb212 * 10000, "n"]], [t("b_mbtotal"), [b.mbTotal * 10000, "n"]],
      [t("b_split"), manWon(b.cash) + " / " + manWon(b.voucher)],
      [t("c_hero_lbl"), [cr.months, "n"]], [t("c_2026"), [cr.ref, "n"]], [t("c_diff"), [cr.diff, "n"]], [t("c_pen"), [Math.round(cr.pen), "n"]],
    ];
    var leaveRows = [t("l1_th_month"),];
    c.main.rows.forEach(function (r) { leaveRows.push([r.m, [r.rate, "n"], [r.cap, "n"], [r.pay, "n"], [r.cum, "n"]]); });
    leaveRows.push([]); leaveRows.push([t("t1_quick_h")]); leaveRows.push(t("lq_head"));
    (DATA.wageQuick || []).forEach(function (w) {
      var l = leaveFor(w, 12, "general", 0);
      leaveRows.push([[w, "n"], [l.rows[0].pay, "n"], [l.rows[3].pay, "n"], [l.rows[6].pay, "n"], [l.total, "n"]]);
    });
    var birthRows = [[t("b_break_head")[0], t("b_break_head")[1], t("b_break_head")[2] + " (KRW)", t("b_break_head")[3] + " (KRW)"]];
    if (b.year === "old") {
      birthRows.push([t("l2_year_old"), 12, [DATA.birth.oldAllowance * 10000, "n"], [b.old2027 * 10000, "n"]]);
    } else {
      birthRows.push([t("b_row_01"), [DATA.birth.months01, "n"], [b.mb01 * 10000, "n"], [b.mb01 * DATA.birth.months01 * 10000, "n"]]);
      birthRows.push([t("b_row_212"), [DATA.birth.months212, "n"], [b.mb212 * 10000, "n"], [b.mb212 * DATA.birth.months212 * 10000, "n"]]);
      birthRows.push([t("b_row_mia"), 1, [b.mia * 10000, "n"], [b.mia * 10000, "n"]]);
      birthRows.push([t("b_row_total"), "", "", [b.grand * 10000, "n"]]);
      if (b.year === "retro") {
        birthRows.push([]);
        birthRows.push([t("b_retro_h")]);
        birthRows.push([t("b_retro_old"), [b.oldH1 * 10000, "n"]]);
        birthRows.push([t("b_retro_mia"), [b.miaResid * 10000, "n"]]);
        birthRows.push([t("b_retro_mb"), [b.mbDiff * 10000, "n"]]);
      }
    }
    var creditRows = [t("t3_tbl_head")];
    for (var n = 1; n <= 5; n++) creditRows.push([n, DATA.credit.modes.new_new[n], DATA.credit.modes.old_new[n], DATA.credit.modes.new_old[n], DATA.credit.modes.old_old[n]]);
    creditRows.push([]); creditRows.push([t("c_hero_lbl"), [cr.months, "n"]]); creditRows.push([t("c_2026"), [cr.ref, "n"]]);
    creditRows.push([t("c_diff"), [cr.diff, "n"]]); creditRows.push([t("c_pen"), [Math.round(cr.pen), "n"]]);
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, String(state[k])]); });
    for (var i = 0; i < NCHK; i++) inputs.push(["check_" + (i + 1), state.checks[i] ? "YES" : "NO"]);
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Leave_Pay", leaveRows) + sheet("Birth_Support", birthRows) + sheet("Credit", creditRows) +
      sheet("Checklist", chk) + sheet("Inputs", inputs) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "BabyPayKR_2027_" + LANG + ".xls";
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
    var c = leaveCalc(state), b = birthCalc(state), cr = creditCalc(state);
    var lines = [];
    lines.push("BabyPayKR 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("r_hero_lbl") + ": " + won(c.main.total) + " · " + t("r_repl") + " " + won(Math.round(c.avg)));
    if (c.type === "together") lines.push(t("r_bonus") + ": " + signedWon(c.bonus));
    lines.push(t("r_hr_lbl") + " (" + c.hrTo + "h): " + won(Math.round(c.hrPay)));
    lines.push(t("b_hero_lbl") + ": " + (b.year === "old" ? won(b.old2027 * 10000) : manWon(b.grand)) + " · " + t("b_mia") + " " + manWon(b.mia) + " · " + t("b_mb01") + " " + manWon(b.mb01));
    lines.push(t("c_hero_lbl") + ": " + cr.months + " mo (2026: " + cr.ref + " mo, diff " + (cr.diff > 0 ? "+" : "") + cr.diff + ") · " + t("c_pen") + " " + won(Math.round(cr.pen)));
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
  var FIELDS = { "l-wage": "lWage", "l-months": "lMonths", "l-shared": "lShared" };
  var SELECTS = { "l-type": "lType", "l-to": "lTo", "b-year": "bYear", "b-order": "bOrder", "b-area": "bArea", "b-care": "bCare", "b-month": "bMonth", "c-kids": "cKids", "c-first": "cFirst", "c-second": "cSecond" };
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
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var key = FIELDS[id];
      var handler = function () {
        var v = parseNum(el.value);
        if (key === "lWage") v = Math.max(0, v);
        if (key === "lMonths") v = clamp(Math.round(v), 1, DATA.leave.maxMonths);
        if (key === "lShared") v = clamp(Math.round(v), 1, 6);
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
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        var key = SELECTS[id];
        state[key] = (key === "bMonth" || key === "cKids") ? Number(el.value) : el.value;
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
      var c = leaveCalc(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", fmtInt(state.lWage)).replace("{b}", won(c.main.total));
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
