/* VN BHXH 2027 — Vietnam 2027 maternity benefit & unemployment benefit (BHTN) calculator */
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

  var SKEY = "bhxh_state_v1", PKEY = "bhxh_pro_key", TKEY = "bhxh_scenarios_v1", THKEY = "bhxh_theme";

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
  var activeTab = "mat";
  var NUM_KEYS = ["mWage", "mKids", "uWage", "uMonths"];
  var STR_KEYS = ["mOrder", "mDelivery", "mRef", "uRegion", "uYear"];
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
    if (LANG === "vi") return fmtInt(n) + " đ";
    if (LANG === "ko") return fmtInt(n) + "동";
    return "VND " + fmtInt(n);
  }
  function signedMoney(n) {
    if (!isFinite(n)) return "—";
    var r = Math.round(n);
    if (r === 0) return money(0);
    return (r < 0 ? "−" : "+") + money(Math.abs(r));
  }
  function monthsStr(n) { return fmtInt(n) + t("unit_months"); }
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

  /* ================= ① MATERNITY ================= */
  function matCalc(st) {
    var w = Math.max(0, Number(st.mWage) || 0);
    var order = st.mOrder || "first";
    var kids = clamp(Math.round(Number(st.mKids) || 1), 1, 3);
    var surgery = st.mDelivery === "surgery";
    var use2530 = st.mRef !== "2340";
    var ref = use2530 ? DATA.ref2027 : DATA.ref2026;
    var second7 = (order === "second") && use2530;             // from 01/7/2026
    var baseMonths = second7 ? 7 : 6;
    var months = baseMonths + (kids - 1);                       // +1 per child from the 2nd
    var onetime = 2 * ref * kids;
    var dsDays = kids >= 2 ? DATA.dsDays.multi : (surgery ? DATA.dsDays.surgery : DATA.dsDays.other);
    var dsPay = dsDays * ref * DATA.dsRate;
    var monthly = w;
    var leavePay = w * months;
    var total = leavePay + onetime + dsPay;
    // father's working days
    var md;
    if (kids >= 2) { md = (surgery ? 14 : 10) + 3 * (kids - 2); }
    else if (order === "second" && use2530) { md = 10; }
    else { md = surgery ? 7 : 5; }
    var malePay = w / DATA.maleDiv * md;
    return { wage: w, order: order, kids: kids, surgery: surgery, ref: ref, use2530: use2530,
      second7: second7, months: months, monthly: monthly, leavePay: leavePay, onetime: onetime,
      dsDays: dsDays, dsPay: dsPay, total: total, md: md, malePay: malePay };
  }

  /* ================= ② UNEMPLOYMENT ================= */
  function durFor(months) {
    var m = Math.round(months);
    if (m < 12) return 0;
    if (m <= 36) return 3;
    return Math.min(12, 3 + Math.floor((m - 36) / 12));
  }
  function unempCalc(st) {
    var w = Math.max(0, Number(st.uWage) || 0);
    var region = st.uRegion || "1";
    var year = st.uYear === "2026" ? "2026" : "2027";
    var mw = DATA.minwage[year][region];
    var cap = DATA.capMult * mw;
    var raw = DATA.bhtnRate * w;
    var monthly = Math.min(raw, cap);
    var totalMonths = Math.max(0, Math.round(Number(st.uMonths) || 0));
    var entitled = durFor(totalMonths);
    var used = entitled <= 0 ? 0 : (entitled >= 12 ? 144 : 36 + 12 * (entitled - 3));
    var left = Math.max(0, totalMonths - used);
    var total = monthly * entitled;
    return { wage: w, region: region, year: year, mw: mw, cap: cap, raw: raw, monthly: monthly,
      capped: raw > cap, months: entitled, left: left, total: total, totalMonths: totalMonths };
  }

  /* ================= render: tab 1 ================= */
  function renderMat() {
    var c = matCalc(state);
    var pillKey = c.order === "first" ? "r_pill_first" : (c.order === "second" ? "r_pill_second" : "r_pill_third");
    setTxt("r-pill", t(pillKey));
    setTxt("r-hero-lbl", t("r_hero_lbl"));
    setTxt("r-hero", money(c.total));
    setTxt("r-hero-sub", t("r_hero_sub"));
    setTxt("r-months", monthsStr(c.months));
    setTxt("r-monthly", money(c.monthly));
    setTxt("r-leave-total", money(c.leavePay));
    setTxt("r-onetime", money(c.onetime));
    setTxt("r-ds-days", fmtInt(c.dsDays));
    setTxt("r-ds-pay", money(c.dsPay));
    setTxt("r-total", money(c.total));
    setTxt("r-ref", money(c.ref));
    setTxt("r-male-days", fmtInt(c.md));
    setTxt("r-male-pay", money(c.malePay));

    var head = document.getElementById("mm-head");
    if (head) head.innerHTML = t("t1_month_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var body = document.getElementById("mm-body");
    if (body) {
      var html = "", cum = 0;
      for (var m = 1; m <= c.months; m++) {
        cum += c.monthly;
        html += "<tr><td>" + m + "</td><td class=\"num\">" + fmtInt(c.monthly) + "</td><td class=\"num\"><strong>" + fmtInt(cum) + "</strong></td></tr>";
      }
      body.innerHTML = html;
    }
    var qh = document.getElementById("mq-head");
    if (qh) qh.innerHTML = t("tq_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var qb = document.getElementById("mq-body");
    if (qb) {
      var q = "";
      (DATA.wageQuick || []).forEach(function (w) {
        var one = 2 * DATA.ref2027;
        var six = w * 6, sev = w * 7;
        q += "<tr><td class=\"num\"><strong>" + fmtInt(w) + "</strong></td><td class=\"num\">" + fmtInt(six) +
          "</td><td class=\"num\">" + fmtInt(sev) + "</td><td class=\"num\">" + fmtInt(one) +
          "</td><td class=\"num\"><strong>" + fmtInt(sev + one) + "</strong></td></tr>";
      });
      qb.innerHTML = q;
    }
  }

  /* ================= render: tab 2 ================= */
  function renderUnemp() {
    var u = unempCalc(state);
    setTxt("u-pill", t(u.capped ? "u_pill_capped" : "u_pill_normal"));
    setTxt("u-hero", money(u.total));
    setTxt("u-hero-sub", t("u_hero_sub"));
    setTxt("u-raw", money(u.raw));
    setTxt("u-cap", money(u.cap));
    setTxt("u-monthly", money(u.monthly));
    setTxt("u-months-out", monthsStr(u.months));
    setTxt("u-total", money(u.total));
    setTxt("u-left", monthsStr(u.left));
    var qh = document.getElementById("uq-head");
    if (qh) qh.innerHTML = t("uq_head").map(function (h, i) { return "<th" + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var qb = document.getElementById("uq-body");
    if (qb) {
      var q = "";
      (DATA.wageQuick || []).forEach(function (w) {
        var raw = DATA.bhtnRate * w, mon = Math.min(raw, u.cap);
        q += "<tr><td class=\"num\"><strong>" + fmtInt(w) + "</strong></td><td class=\"num\">" + fmtInt(raw) +
          "</td><td class=\"num\"><strong>" + fmtInt(mon) + "</strong></td></tr>";
      });
      qb.innerHTML = q;
    }
  }

  /* ================= render: tab 4 ================= */
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var p = String(iso).split("-");
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - todayUTC()) / 86400000);
  }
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
    renderMat();
    renderUnemp();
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
    return '<div class="p-head"><div><div class="p-brand">VN BHXH 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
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
    var c = matCalc(state), u = unempCalc(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "mat" || which === "all") {
      var b1 = '<div class="p-totals">' + pBox(t("r_hero_lbl"), money(c.total)) + pBox(t("r_months"), monthsStr(c.months)) +
        pBox(t("r_monthly"), money(c.monthly)) + pBox(t("r_onetime"), money(c.onetime)) + pBox(t("r_ds_pay"), money(c.dsPay)) +
        pBox(t("r_male_pay"), money(c.malePay)) + "</div>";
      var rows = [], cum = 0;
      for (var m = 1; m <= c.months; m++) { cum += c.monthly; rows.push([String(m), fmtInt(c.monthly), fmtInt(cum)]); }
      b1 += pTable(t("t1_month_head"), rows);
      b1 += "<h2>" + esc(t("t1_quick_h")) + "</h2>" + pTable(t("tq_head"), (DATA.wageQuick || []).map(function (w) {
        return [fmtInt(w), fmtInt(w * 6), fmtInt(w * 7), fmtInt(2 * DATA.ref2027), fmtInt(w * 7 + 2 * DATA.ref2027)];
      }));
      b1 += '<p class="p-note">' + esc(t("t1_footnote")) + "</p>";
      out += wrap(t("pr_title_mat"), b1);
    }
    if (which === "unemp" || which === "all") {
      var b2 = '<div class="p-totals">' + pBox(t("u_hero_lbl"), money(u.total)) + pBox(t("u_monthly"), money(u.monthly)) +
        pBox(t("u_months_out"), monthsStr(u.months)) + pBox(t("u_cap"), money(u.cap)) + pBox(t("u_left"), monthsStr(u.left)) + "</div>";
      b2 += pTable(t("t2_dur_head"), (DATA.durRows || []).map(function (r) { return [String(r[0]), String(r[1])]; }));
      b2 += "<h2>" + esc(t("t2_cap_h")) + "</h2>" + pTable(t("t2_cap_head"), ["1", "2", "3", "4"].map(function (rg) {
        return ["Vùng " + rg, fmtInt(DATA.minwage["2027"][rg]), fmtInt(DATA.minwage["2027"][rg] * 5), fmtInt(DATA.minwage["2026"][rg] * 5)];
      }));
      b2 += '<p class="p-note">' + esc(t("t2_footnote")) + "</p>";
      out += wrap(t("pr_title_unemp"), b2);
    }
    if (which === "compare" || which === "all") {
      var b3 = pTable(t("t3_cmp_head"), t("t3_cmp").map(function (r) { return [r[0], r[1], r[2], r[3]]; }));
      b3 += "<h2>" + esc(t("t3_cond_h")) + "</h2>" + pTable(t("t3_cond_head"), t("t3_cond").map(function (r) { return [r[0], r[1]]; }));
      b3 += "<h2>" + esc(t("t3_chg_h")) + "</h2>" + pTable(t("t3_chg_head"), t("t3_chg").map(function (r) { return [r[0], r[1], r[2]]; }));
      out += wrap(t("pr_title_compare"), b3);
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
    var c = matCalc(state), u = unempCalc(state);
    var summary = [
      ["VN BHXH 2027 — Vietnam maternity benefit & unemployment benefit (BHTN)"],
      ["Generated", new Date().toLocaleString("en-GB")], ["Language", LANG],
      ["Maternity — average salary (VND)", [c.wage, "n"]], ["Birth order", c.order], ["Children", [c.kids, "n"]],
      ["Delivery", c.surgery ? "surgery" : "normal"], ["Reference level", [c.ref, "n"]],
      [t("r_months"), [c.months, "n"]], [t("r_monthly"), [c.monthly, "n"]], [t("r_leave_total"), [c.leavePay, "n"]],
      [t("r_onetime"), [c.onetime, "n"]], [t("r_ds_pay"), [c.dsPay, "n"]], [t("r_total"), [c.total, "n"]],
      ["Father working days", [c.md, "n"]], ["Father pay", [c.malePay, "n"]],
      ["Unemployment — average BHTN salary (VND)", [u.wage, "n"]], ["Region", u.region], ["Year", u.year],
      ["Minimum wage", [u.mw, "n"]], [t("u_cap"), [u.cap, "n"]], [t("u_raw"), [u.raw, "n"]], [t("u_monthly"), [u.monthly, "n"]],
      ["BHTN months paid", [u.totalMonths, "n"]], [t("u_months_out"), [u.months, "n"]], [t("u_total"), [u.total, "n"]],
      [t("u_left"), [u.left, "n"]],
    ];
    var matRows = [t("t1_month_head")];
    var cum = 0;
    for (var m = 1; m <= c.months; m++) { cum += c.monthly; matRows.push([m, [c.monthly, "n"], [cum, "n"]]); }
    matRows.push([]); matRows.push([t("t1_quick_h")]); matRows.push(t("tq_head"));
    (DATA.wageQuick || []).forEach(function (w) {
      matRows.push([[w, "n"], [w * 6, "n"], [w * 7, "n"], [2 * DATA.ref2027, "n"], [w * 7 + 2 * DATA.ref2027, "n"]]);
    });
    var unRows = [t("t2_dur_head")];
    (DATA.durRows || []).forEach(function (r) { unRows.push([String(r[0]), [r[1], "n"]]); });
    unRows.push([]); unRows.push([t("t2_cap_h")]); unRows.push(t("t2_cap_head"));
    ["1", "2", "3", "4"].forEach(function (rg) {
      unRows.push(["Vùng " + rg, [DATA.minwage["2027"][rg], "n"], [DATA.minwage["2027"][rg] * 5, "n"], [DATA.minwage["2026"][rg] * 5, "n"]]);
    });
    unRows.push([]); unRows.push([t("t2_quick_h")]); unRows.push(t("uq_head"));
    (DATA.wageQuick || []).forEach(function (w) {
      var raw = DATA.bhtnRate * w, mon = Math.min(raw, u.cap);
      unRows.push([[w, "n"], [raw, "n"], [mon, "n"]]);
    });
    var cmpRows = [t("t3_cmp_head")];
    t("t3_cmp").forEach(function (r) { cmpRows.push([r[0], r[1], r[2], r[3]]); });
    cmpRows.push([]); cmpRows.push([t("t3_chg_head")]);
    t("t3_chg").forEach(function (r) { cmpRows.push([r[0], r[1], r[2]]); });
    var rateRows = [["Item", "Value"], ["Reference level 2027", [DATA.ref2027, "n"]], ["Reference level 2026 (to 30/6)", [DATA.ref2026, "n"]],
      ["One-off grant / child", [2 * DATA.ref2027, "n"]], ["Recovery per day", [DATA.ref2027 * DATA.dsRate, "n"]],
      ["BHTN rate", [DATA.bhtnRate, "n"]], ["BHTN cap multiplier", [DATA.capMult, "n"]], [],
      ["Region", "Min wage 2027", "Cap 2027", "Min wage 2026", "Cap 2026"]];
    ["1", "2", "3", "4"].forEach(function (rg) {
      rateRows.push(["Vùng " + rg, [DATA.minwage["2027"][rg], "n"], [DATA.minwage["2027"][rg] * 5, "n"], [DATA.minwage["2026"][rg], "n"], [DATA.minwage["2026"][rg] * 5, "n"]]);
    });
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Maternity", matRows) + sheet("Unemployment", unRows) + sheet("Compare", cmpRows) +
      sheet("Rates", rateRows) + sheet("Checklist", chk) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "VN_BHXH_2027_" + LANG + ".xls";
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
    var c = matCalc(state), u = unempCalc(state);
    var lines = [];
    lines.push("VN BHXH 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("r_hero_lbl") + ": " + money(c.total) + " (" + t("r_months") + " " + monthsStr(c.months) + " · " + t("r_monthly") + " " + money(c.monthly) + " · " + t("r_onetime") + " " + money(c.onetime) + " · " + t("r_ds_pay") + " " + money(c.dsPay) + ")");
    lines.push(t("u_hero_lbl") + ": " + money(u.total) + " (" + money(u.monthly) + " × " + monthsStr(u.months) + " · " + t("u_cap") + " " + money(u.cap) + " · " + t("u_left") + " " + monthsStr(u.left) + ")");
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
  var FIELDS = { "m-wage": "mWage", "u-wage": "uWage", "u-months": "uMonths" };
  var SELECTS = { "m-order": "mOrder", "m-kids": "mKids", "m-delivery": "mDelivery", "m-ref": "mRef", "u-region": "uRegion", "u-year": "uYear" };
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
        if (key === "uMonths") v = Math.max(0, Math.min(600, Math.round(v)));
        else v = Math.max(0, v);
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
        state[key] = (key === "mKids") ? Number(el.value) : el.value;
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
      var c = matCalc(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", fmtInt(state.mWage)).replace("{b}", money(c.total));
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
