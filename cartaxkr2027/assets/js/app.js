/* CarTaxKR 2027 — Korea car tax, January prepay 5%, acquisition tax & local bonds */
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
  function tg(key, a, b) {
    var s = String(t(key));
    return s.replace("{x}", a === undefined ? "" : a).replace("{y}", b === undefined ? "" : b);
  }

  var SKEY = "ctk_state_v1", PKEY = "ctk_pro_key", TKEY = "ctk_scenarios_v1", THKEY = "ctk_theme";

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
    return;
  }

  var pro = false;
  var activeTab = "calc";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  var SEP = LANG === "vi" ? "." : ",";
  var DEC = (LANG === "en") ? "." : ",";
  function fmtN(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = String(v).replace(/\B(?=(\d{3})+(?!\d))/g, SEP);
    return (neg ? "−" : "") + s;
  }
  function money(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    if (LANG === "en") return "₩" + fmtN(n);
    if (LANG === "ko") return fmtN(n) + "원";
    return fmtN(n) + " won";
  }
  function pctv(x, d) {
    if (!isFinite(x)) return "—";
    return (x * 100).toFixed(d === undefined ? 1 : d).replace(".", DEC) + "%";
  }
  function rateLabel(rate) {
    if (LANG === "en") return "₩" + fmtN(rate) + " / cc";
    if (LANG === "ko") return "cc당 " + fmtN(rate) + "원";
    return fmtN(rate) + " won/cc";
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v || "").replace(/[^0-9.\-]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) { if (v === 0 || v === "0") return "0"; if (v === "" || v === null || v === undefined) return ""; return String(v); }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? (m[3] + "/" + m[2] + "/" + m[1]) : "—"; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function floor10(n) { return Math.floor(n / DATA.floorWon) * DATA.floorWon; }

  function regionById(id) {
    var arr = DATA.regions;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return arr[0];
  }
  function ccRate(cc, use) {
    var br = use === "comm" ? DATA.commBrackets : DATA.privBrackets;
    for (var i = 0; i < br.length; i++) {
      if (br[i][0] === null || cc <= br[i][0]) return br[i][1];
    }
    return br[br.length - 1][1];
  }

  /* ================= state ================= */
  var NUM_KEYS = ["vCc", "vAge", "aPrice", "aDisc"];
  var STR_KEYS = ["presetId", "vUse", "vFuel", "aClass", "aRegion", "aBand"];
  var FIELDS = { "c-cc": "vCc", "c-age": "vAge", "a-price": "aPrice", "a-disc": "aDisc" };
  var SELECTS = { "c-use": "vUse", "c-fuel": "vFuel", "a-class": "aClass", "a-region": "aRegion", "a-band": "aBand" };

  function freshState() {
    var d = D.defaults, st = {};
    NUM_KEYS.forEach(function (k) { st[k] = +d[k] || 0; });
    STR_KEYS.forEach(function (k) { st[k] = d[k] === undefined ? "" : d[k]; });
    st.aEvPass = d.aEvPass ? 1 : 0;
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
      STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
      state.aEvPass = s.aEvPass ? 1 : 0;
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS).forEach(function (k) { st[k] = state[k]; });
    st.aEvPass = state.aEvPass ? 1 : 0;
    return st;
  }

  /* ================= core math ================= */
  function calcCar(st) {
    var use = st.vUse || "priv";
    var fuel = st.vFuel || "ice";
    var cc = Math.max(0, Math.round(st.vCc || 0));
    var age = Math.max(1, Math.round(st.vAge || 1));
    var rate = 0, baseA = 0, a = 0, edu = 0, factor = 1, isEv = fuel === "ev";
    if (isEv) {
      rate = 0;
      baseA = use === "comm" ? DATA.evFlat.comm : DATA.evFlat.priv;
      a = baseA; factor = 1;
    } else {
      rate = ccRate(cc, use);
      baseA = cc * rate;
      if (use === "priv" && age >= DATA.ageStart) {
        var n = Math.min(age, DATA.ageMaxN);
        factor = 1 - DATA.ageStep * (n - 2);
      } else factor = 1;
      a = Math.round(baseA * factor);
    }
    edu = use === "priv" ? Math.round(a * DATA.eduRate) : 0;
    var total = a + edu;
    var h1 = Math.round(total / 2), h2 = total - h1;
    return {
      use: use, fuel: fuel, isEv: isEv, cc: cc, age: age, rate: rate, baseA: baseA, factor: factor,
      relief: 1 - factor, a: a, edu: edu, total: total, h1: h1, h2: h2
    };
  }

  function prepayDisc(a, when) {
    if (when === "jan") return floor10(a * (DATA.prepayDays.jan[0] / DATA.prepayDays.jan[1]) * DATA.prepayRate);
    if (when === "mar") return floor10(a * (DATA.prepayDays.mar[0] / DATA.prepayDays.mar[1]) * DATA.prepayRate);
    if (when === "jun") return floor10((a / 2) * DATA.prepayRate);
    if (when === "sep") return floor10((a / 2) * (DATA.prepayDays.sep[0] / DATA.prepayDays.sep[1]) * DATA.prepayRate);
    return 0;
  }

  function calcPrepay(car) {
    var a = car.a, priv = car.use === "priv";
    var total0 = a + (priv ? Math.round(a * DATA.eduRate) : 0);
    var small = a <= DATA.smallTax;
    var times = ["jan", "mar", "jun", "sep"];
    var rows = [];
    times.forEach(function (w) {
      if (small && (w === "jun" || w === "sep")) { rows.push({ w: w, blocked: true }); return; }
      var disc = prepayDisc(a, w);
      var payA = a - disc;
      var eduP = priv ? Math.round(payA * DATA.eduRate) : 0;
      var totalPay = payA + eduP;
      rows.push({ w: w, disc: disc, payA: payA, totalPay: totalPay, saved: total0 - totalPay, eff: a > 0 ? disc / a : 0, blocked: false });
    });
    var jan = rows[0];
    var best = jan;
    rows.forEach(function (r) { if (!r.blocked && r.saved > best.saved) best = r; });
    return { a: a, total0: total0, small: small, rows: rows, best: best, jan: jan };
  }

  function calcAcq(st) {
    var price = Math.max(0, st.aPrice || 0);
    var base = Math.floor(price / 1.1);
    var cls = st.aClass || "normal";
    var rate = DATA.acqRate[cls] || 0.07;
    var tax = Math.round(base * rate);
    var relief = 0;
    if (cls === "light") relief = Math.min(tax, DATA.lightCap);
    else if (cls === "ev") relief = st.aEvPass ? Math.min(tax, DATA.evCap2027) : 0;
    var pay = tax - relief;
    var reg = regionById(st.aRegion || "seoul");
    var brate = reg.rates[st.aBand || "b1600_2000"] || 0;
    var bond = Math.round(base * brate);
    var discPct = Math.max(0, st.aDisc || 0);
    var discAmt = Math.round(bond * discPct / 100);
    var total = pay + discAmt;
    return {
      price: price, base: base, cls: cls, rate: rate, tax: tax, relief: relief, pay: pay,
      reg: reg, brate: brate, bond: bond, discPct: discPct, discAmt: discAmt, total: total,
      pctOfPrice: price > 0 ? total / price : 0
    };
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
    if (p.set.aEvPass !== undefined) state.aEvPass = p.set.aEvPass ? 1 : 0;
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
    var ev = document.getElementById("a-evpass");
    if (ev) ev.checked = !!state.aEvPass;
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-preset") === state.presetId);
    });
  }

  /* ================= render: tab ① car tax ================= */
  function renderCalc() {
    var c = calcCar(state);
    setTxt("res-calc-lbl", t("res_calc_lbl"));
    setTxt("res-calc", money(c.total));
    setTxt("r-calc-rate", c.isEv ? "—" : rateLabel(c.rate));
    setTxt("r-calc-cc", c.isEv ? "—" : (fmtN(c.cc) + " cc"));
    setTxt("r-calc-a", money(c.baseA));
    setTxt("r-calc-age", (c.use === "priv" && !c.isEv) ? pctv(c.relief, 0) : ("0%".replace("0%", pctv(0, 0))));
    setTxt("r-calc-after", money(c.a));
    setTxt("r-calc-edu", money(c.edu));
    setTxt("r-calc-year", money(c.total));
    setTxt("r-calc-h1", money(c.h1));
    setTxt("r-calc-h2", money(c.h2));

    var adv = "";
    if (c.isEv) adv += '<p class="calc-note">' + esc(t("adv_calc_ev")) + "</p>";
    if (c.use === "comm") adv += '<p class="calc-note">' + esc(t("adv_calc_comm")) + "</p>";
    if (!c.isEv) {
      if (!c.cc) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("f_cc")) + "</div>";
      adv += '<p class="calc-note">' + esc(t("adv_calc_rate_note")) + "</p>";
      if (c.use === "priv") adv += '<p class="calc-note">' + esc(t("adv_calc_age_note")) + "</p>";
    }
    adv += '<p class="calc-note">' + esc(t("adv_calc_local")) + "</p>";
    var box = $("#calc-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ② prepay ================= */
  function renderPrepay() {
    var car = calcCar(state);
    var p = calcPrepay(car);
    var tb = $("#prep-body");
    if (tb) {
      var h = "";
      ["jan", "mar", "jun", "sep"].forEach(function (w, i) {
        var r = p.rows[i];
        h += "<tr><td><strong>" + esc(t("p_" + w)) + "</strong></td><td>" + esc(t("pw_" + w)) + "</td><td>" + esc(t("pd_" + w)) + "</td>";
        if (r.blocked) {
          h += "<td class='num'>—</td><td class='num'>—</td><td class='num'>—</td></tr>";
        } else {
          h += "<td class='num'>−" + esc(money(r.disc)) + "</td><td class='num'><strong>" + esc(money(r.totalPay)) + "</strong></td><td class='num'>" + esc(money(r.saved)) + "</td></tr>";
        }
      });
      h += "<tr><td>" + esc(t("p_none")) + "</td><td>" + esc(t("pw_none")) + "</td><td>" + esc(t("pd_none")) + "</td><td class='num'>—</td><td class='num'>" + esc(money(p.total0)) + "</td><td class='num'>—</td></tr>";
      tb.innerHTML = h;
    }
    setTxt("res-prep", p.jan ? money(p.jan.saved) : "—");
    setTxt("r-prep-best", t("p_jan") + " · " + t("pw_jan"));
    setTxt("r-prep-total0", money(p.total0));
    setTxt("r-prep-eff", p.a > 0 ? pctv(p.jan.eff, 2) : "—");
    setTxt("r-prep-janpay", p.jan ? money(p.jan.totalPay) : "—");
    setTxt("r-prep-save", p.jan ? money(p.jan.saved) : "—");

    var notes = "";
    if (p.small) notes += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_prep_10k")) + "</div>";
    notes += '<p class="calc-note">' + esc(t("adv_prep_seoul")) + "</p>";
    notes += '<p class="calc-note">' + esc(t("adv_prep_sell")) + "</p>";
    notes += '<p class="calc-note">' + esc(t("adv_prep_note")) + "</p>";
    var nb = $("#prep-notes");
    if (nb) nb.innerHTML = notes;

    var adv = "";
    if (p.a === 0) adv += '<p class="calc-note">' + esc(t("h_cc")) + "</p>";
    if (p.small) adv += '<p class="calc-note">' + esc(t("adv_prep_10k")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("prep_table_note")) + "</p>";
    var ab = $("#prep-advice");
    if (ab) ab.innerHTML = adv;
  }

  /* ================= render: tab ③ acquisition ================= */
  function renderAcq() {
    var a = calcAcq(state);
    setTxt("res-acq", money(a.total));
    setTxt("r-a-base", money(a.base));
    setTxt("r-a-rate", pctv(a.rate, 0));
    setTxt("r-a-tax", money(a.tax));
    setTxt("r-a-red", a.relief > 0 ? "−" + money(a.relief) : money(0));
    setTxt("r-a-pay", money(a.pay));
    setTxt("r-a-bondrate", pctv(a.brate, 0));
    setTxt("r-a-bond", money(a.bond));
    setTxt("r-a-disc", "−" + money(a.discAmt) + " (" + pctv(a.discPct / 100, 1) + ")");
    setTxt("r-a-total", money(a.total));
    setTxt("r-a-pct", pctv(a.pctOfPrice, 2));

    var adv = "";
    if (a.cls === "ev") adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_acq_ev")) + "</div>";
    else if (a.cls === "hybrid") adv += '<p class="calc-note">' + esc(t("adv_acq_hybrid")) + "</p>";
    else if (a.cls === "light") adv += '<p class="calc-note">' + esc(t("adv_acq_light")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_acq_region")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_acq_bond")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_acq_price_note")) + "</p>";
    var box = $("#acq-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ④ schedule ================= */
  function renderSched() {
    var d = daysTo("2027-01-16");
    setTxt("res-sched", d === null ? "—" : (d > 0 ? "D-" + d : (d === 0 ? "D-DAY" : "D+" + (-d))));
    DATA.events.forEach(function (ev) {
      var key = ev[0], iso = ev[1];
      setTxt("cd-" + key + "-date", dmy(iso) + " · " + dday(iso));
    });
    setTxt("r-s-jan", "16/01/2027 – 01/02/2027 · " + dday("2027-01-16"));
    setTxt("r-s-days", "334 / 275 / 184 / 92");
    setTxt("r-s-rate", "5% · 30%");
    setTxt("r-s-small", "≤ " + money(100000) + " → Jan · Mar");
    setTxt("r-s-next", "2027-01-16 · " + dday("2027-01-16"));
    var box = $("#sched-advice");
    if (box) box.innerHTML = '<p class="calc-note">' + esc(t("adv_s")) + "</p>";
  }

  function renderAll() {
    renderCalc();
    renderPrepay();
    renderAcq();
    renderSched();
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
        if (s.aEvPass !== undefined) state.aEvPass = s.aEvPass ? 1 : 0;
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
    return '<div class="p-head"><div><div class="p-brand">CarTaxKR 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>KRW · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var c = calcCar(state), p = calcPrepay(c), a = calcAcq(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "calc" || which === "all") {
      var rows = [
        [t("f_use"), t("opt_" + (c.use === "comm" ? "comm" : "priv")).replace(/ \(.*\)$/, "")],
        [t("f_fuel"), c.isEv ? t("opt_ev") : t("opt_ice")],
        [t("f_cc"), c.isEv ? "—" : fmtN(c.cc) + " cc"],
        [t("f_age"), String(c.age)],
        [t("r_calc_rate"), c.isEv ? "—" : rateLabel(c.rate)],
        [t("r_calc_a"), money(c.baseA)],
        [t("r_calc_age"), pctv(c.use === "priv" ? c.relief : 0, 0)],
        [t("r_calc_after"), money(c.a)],
        [t("r_calc_edu"), money(c.edu)],
        [t("r_calc_year"), money(c.total)],
        [t("r_calc_h1"), money(c.h1)],
        [t("r_calc_h2"), money(c.h2)]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(r[0], r[1], i === 8 || i === 9); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_calc")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_calc_a")) + "</span><b>" + esc(money(c.baseA)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_calc_year")) + "</span><b>" + esc(money(c.total)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_calc_age")) + "</span><b>" + esc(pctv(c.use === "priv" ? c.relief : 0, 0)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "prepay" || which === "all") {
      var rows2 = [
        [t("r_prep_total0"), money(p.total0)],
        [t("r_prep_best"), t("p_jan") + " · " + t("pw_jan")],
        [t("r_prep_eff"), p.a > 0 ? pctv(p.jan.eff, 2) : "—"],
        [t("r_prep_janpay"), money(p.jan.totalPay)],
        [t("r_prep_save"), money(p.jan.saved)]
      ];
      p.rows.forEach(function (r) {
        rows2.push([t("p_" + r.w) + " · " + t("pw_" + r.w), r.blocked ? "—" : ("−" + money(r.disc) + " → " + money(r.totalPay))]);
      });
      var body2 = "";
      rows2.forEach(function (r, i) { body2 += pRow(r[0], r[1], i === 3 || i === 4); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_prepay")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_prep_janpay")) + "</span><b>" + esc(money(p.jan.totalPay)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_prep_save")) + "</span><b>" + esc(money(p.jan.saved)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_prep_eff")) + "</span><b>" + esc(p.a > 0 ? pctv(p.jan.eff, 2) : "—") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("prep_table_note")) + "</p>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "acq" || which === "all") {
      var rows3 = [
        [t("f_a_price"), money(a.price)],
        [t("f_a_class"), t("opt_ac_" + a.cls)],
        [t("f_a_region"), t("rg_" + a.reg.id)],
        [t("f_a_band"), t("bd_" + (state.aBand || "b1600_2000"))],
        [t("r_a_base"), money(a.base)],
        [t("r_a_rate"), pctv(a.rate, 0)],
        [t("r_a_tax"), money(a.tax)],
        [t("r_a_red"), a.relief > 0 ? ("−" + money(a.relief)) : money(0)],
        [t("r_a_pay"), money(a.pay)],
        [t("r_a_bondrate"), pctv(a.brate, 0)],
        [t("r_a_bond"), money(a.bond)],
        [t("r_a_disc"), "−" + money(a.discAmt) + " (" + pctv(a.discPct / 100, 1) + ")"],
        [t("r_a_total"), money(a.total)],
        [t("r_a_pct"), pctv(a.pctOfPrice, 2)]
      ];
      var body3 = "";
      rows3.forEach(function (r, i) { body3 += pRow(r[0], r[1], i === 8 || i === 12); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_acq")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_a_pay")) + "</span><b>" + esc(money(a.pay)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_a_disc")) + "</span><b>" + esc(money(a.discAmt)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_a_total")) + "</span><b>" + esc(money(a.total)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sched" || which === "all") {
      var body4 = "";
      DATA.events.forEach(function (ev) { body4 += pRow(dmy(ev[1]) + " · " + dday(ev[1]), t(ev[0]), false); });
      var ch = "";
      t("chkdl_items").forEach(function (s, i) { ch += "<tr><td>" + (i + 1) + "</td><td>" + esc(s) + "</td></tr>"; });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sched")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_s_jan")) + "</span><b>" + esc("16/01/2027 – 01/02/2027") + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_s_days")) + "</span><b>334 / 275 / 184 / 92</b></div></div>" +
        '<table class="p-table"><tbody>' + body4 + "</tbody></table>" +
        '<h2>' + esc(t("chkdl_title")) + '</h2><table class="p-table"><tbody>' + ch + "</tbody></table>" +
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
    var c = calcCar(state), p = calcPrepay(c), a = calcAcq(state);
    var summary = [
      ["CarTaxKR 2027 — Korea car tax, prepay & acquisition"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      ["== Tab 1: car tax 2027 =="],
      [t("f_use"), t("opt_" + (c.use === "comm" ? "comm" : "priv"))], [t("f_fuel"), c.isEv ? t("opt_ev") : t("opt_ice")],
      [t("f_cc"), [c.cc, "n"]], [t("f_age"), [c.age, "n"]], [t("r_calc_rate"), [c.rate, "n"]],
      [t("r_calc_a"), [Math.round(c.baseA), "n"]], [t("r_calc_age"), [Math.round(c.relief * 1000) / 10, "n"]],
      [t("r_calc_after"), [c.a, "n"]], [t("r_calc_edu"), [c.edu, "n"]], [t("r_calc_year"), [c.total, "n"]],
      [t("r_calc_h1"), [c.h1, "n"]], [t("r_calc_h2"), [c.h2, "n"]],
      ["== Tab 2: prepay =="],
      [t("r_prep_total0"), [p.total0, "n"]], [t("r_prep_eff"), [Math.round(p.jan.eff * 10000) / 100, "n"]],
      [t("r_prep_janpay"), [p.jan.totalPay, "n"]], [t("r_prep_save"), [p.jan.saved, "n"]],
      ["== Tab 3: acquisition =="],
      [t("f_a_price"), [a.price, "n"]], [t("r_a_base"), [a.base, "n"]], [t("r_a_rate"), [Math.round(a.rate * 1000) / 10, "n"]],
      [t("r_a_tax"), [a.tax, "n"]], [t("r_a_red"), [a.relief, "n"]], [t("r_a_pay"), [a.pay, "n"]],
      [t("r_a_bondrate"), [Math.round(a.brate * 1000) / 10, "n"]], [t("r_a_bond"), [a.bond, "n"]],
      [t("r_a_disc"), [a.discAmt, "n"]], [t("r_a_total"), [a.total, "n"]]
    ];
    var crows = [
      ["CarTaxKR — " + t("pr_calc")],
      [t("f_use"), t("opt_" + (c.use === "comm" ? "comm" : "priv"))],
      [t("f_fuel"), c.isEv ? t("opt_ev") : t("opt_ice")],
      [t("f_cc"), [c.cc, "n"]], [t("f_age"), [c.age, "n"]],
      [t("r_calc_rate"), [c.rate, "n"]], [t("r_calc_cc"), [c.cc, "n"]],
      [t("r_calc_a"), [Math.round(c.baseA), "n"]], [t("r_calc_age"), [Math.round(c.relief * 1000) / 10, "n"]],
      [t("r_calc_after"), [c.a, "n"]], [t("r_calc_edu"), [c.edu, "n"]], [t("r_calc_year"), [c.total, "n"]],
      [t("r_calc_h1"), [c.h1, "n"]], [t("r_calc_h2"), [c.h2, "n"]],
      [],
      ["2027 private rate table (won/cc)"],
      ["band", "rate", "car tax", "education 30%", "annual"],
      ["<=1000cc", 80, [998 * 80, "n"], [Math.round(998 * 80 * 0.3), "n"], [998 * 80 + Math.round(998 * 80 * 0.3), "n"]],
      ["<=1600cc", 140, [1598 * 140, "n"], [Math.round(1598 * 140 * 0.3), "n"], [1598 * 140 + Math.round(1598 * 140 * 0.3), "n"]],
      [">1600cc", 200, [1998 * 200, "n"], [Math.round(1998 * 200 * 0.3), "n"], [1998 * 200 + Math.round(1998 * 200 * 0.3), "n"]],
      ["EV flat", 0, [100000, "n"], [30000, "n"], [130000, "n"]]
    ];
    var prows = [
      ["CarTaxKR — " + t("pr_prepay")],
      [t("r_prep_total0"), [p.total0, "n"]],
      ["timing", "window", "discount", "payable", "saved", "effective"]
    ];
    p.rows.forEach(function (r) {
      if (r.blocked) prows.push([t("p_" + r.w), t("pw_" + r.w), "—", "—", "—", "—"]);
      else prows.push([t("p_" + r.w), t("pw_" + r.w), [r.disc, "n"], [r.totalPay, "n"], [r.saved, "n"], Math.round(r.eff * 10000) / 100]);
    });
    prows.push([t("p_none"), t("pw_none"), 0, [p.total0, "n"], 0, 0]);

    var arows = [
      ["CarTaxKR — " + t("pr_acq")],
      [t("f_a_price"), [a.price, "n"]], [t("f_a_class"), t("opt_ac_" + a.cls)], [t("f_a_region"), t("rg_" + a.reg.id)],
      [t("f_a_band"), t("bd_" + (state.aBand || "b1600_2000"))],
      [t("r_a_base"), [a.base, "n"]], [t("r_a_rate"), [Math.round(a.rate * 1000) / 10, "n"]],
      [t("r_a_tax"), [a.tax, "n"]], [t("r_a_red"), [a.relief, "n"]], [t("r_a_pay"), [a.pay, "n"]],
      [t("r_a_bondrate"), [Math.round(a.brate * 1000) / 10, "n"]], [t("r_a_bond"), [a.bond, "n"]],
      [t("r_a_disc"), [a.discAmt, "n"]], [t("r_a_total"), [a.total, "n"]],
      [t("r_a_pct"), [Math.round(a.pctOfPrice * 10000) / 100, "n"]],
      [],
      ["2027 new-car bond purchase rates (tax base %)"],
      ["region", "<=1600cc", "1600-2000cc", ">2000cc"]
    ];
    DATA.regions.forEach(function (rg) {
      arows.push([t("rg_" + rg.id), rg.rates.lt1000, rg.rates.b1600_2000, rg.rates.gt2000]);
    });
    arows.push([]);
    arows.push(["2027 acquisition tax relief"]);
    arows.push(["class", "rate", "relief"]);
    arows.push(["normal", 7, 0]);
    arows.push(["light <1000cc", 4, [DATA.lightCap, "n"]]);
    arows.push(["ev / hydrogen", 7, [DATA.evCap2027, "n"]]);
    arows.push(["hybrid", 7, 0]);

    var srows = [["CarTaxKR — 2027 calendar"]];
    DATA.events.forEach(function (ev) { srows.push([ev[1], dday(ev[1]), t(ev[0])]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, String(state[k])]); });
    inputs.push(["aEvPass", String(state.aEvPass ? 1 : 0)]);

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Car_Tax", crows) + sheet("Prepay", prows) +
      sheet("Acquisition", arows) + sheet("Schedule", srows) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var ael = document.createElement("a");
    ael.href = URL.createObjectURL(blob);
    ael.download = "CarTaxKR_" + LANG + ".xls";
    document.body.appendChild(ael); ael.click(); setTimeout(function () { URL.revokeObjectURL(ael.href); ael.remove(); }, 500);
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
    var c = calcCar(state), p = calcPrepay(c), a = calcAcq(state);
    var lines = [];
    lines.push("CarTaxKR 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("f_cc") + ": " + (c.isEv ? "EV" : fmtN(c.cc) + " cc") + " · " + t("f_age") + ": " + c.age + " · " + t("r_calc_year") + ": " + money(c.total));
    lines.push(t("r_calc_age") + ": " + pctv(c.use === "priv" ? c.relief : 0, 0) + " · " + t("r_calc_edu") + ": " + money(c.edu));
    lines.push(t("r_prep_janpay") + ": " + money(p.jan.totalPay) + " · " + t("r_prep_save") + ": " + money(p.jan.saved) + " (" + pctv(p.jan.eff, 2) + ")");
    lines.push(t("r_a_pay") + ": " + money(a.pay) + " · " + t("r_a_bond") + ": " + money(a.bond) + " · " + t("r_a_total") + ": " + money(a.total));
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
        if (id === "c-cc") v = clamp(Math.round(v), 0, 10000);
        else if (id === "c-age") v = clamp(Math.round(v), 1, 30);
        else if (id === "a-price") v = Math.max(0, v);
        else if (id === "a-disc") v = clamp(v, 0, 30);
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
      el.addEventListener("change", function () {
        state[SELECTS[id]] = el.value; state.presetId = "";
        saveState(); renderAll();
      });
    });
    var ev = document.getElementById("a-evpass");
    if (ev) ev.addEventListener("change", function () { state.aEvPass = ev.checked ? 1 : 0; saveState(); renderAll(); });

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
      var c = calcCar(state), p = calcPrepay(c), a = calcAcq(state);
      var arr = getScenarios();
      arr.unshift({ name: name, meta: money(c.total) + " · " + t("r_prep_save") + " " + money(p.jan.saved) + " · " + money(a.total), state: snapshotState(), at: Date.now() });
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
