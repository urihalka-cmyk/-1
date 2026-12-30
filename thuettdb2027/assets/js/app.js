/* ThueTTDB 2027 — Vietnam special consumption tax 2026 -> 2027 calculator */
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

  var SKEY = "ttdb_state_v1", PKEY = "ttdb_pro_key", TKEY = "ttdb_scenarios_v1", THKEY = "ttdb_theme";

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
  var activeTab = "calc";
  var NUM_KEYS = ["cPrice", "cVol", "cVat", "cDuty", "cPer", "cBvmt", "bPrice", "bVol", "bPass"];
  var STR_KEYS = ["pKind", "cDir"];
  var NCHK = 12;

  /* ================= formatting ================= */
  function fmtInt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US");
    if (LANG === "vi") s = s.replace(/,/g, ".");
    return (neg ? "−" : "") + s;
  }
  function dong(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return fmtInt(n) + " đ";
  }
  function signed(n, unit) {
    if (!isFinite(n)) return "—";
    var r = Math.round(n);
    if (r === 0) return "0" + (unit || "");
    return (r < 0 ? "−" : "+") + fmtInt(Math.abs(r)) + (unit || "");
  }
  function pctStr(x, d) {
    if (!isFinite(x)) return "—";
    var dft = d === undefined ? 2 : d;
    var s = Math.abs(x).toFixed(dft);
    if (LANG === "vi") s = s.replace(".", ",");
    return (x < 0 ? "−" : "") + s + "%";
  }
  function signedPct(x, d) {
    if (!isFinite(x)) return "—";
    var r = Number(x.toFixed(3));
    if (r === 0) return "0%";
    return (r < 0 ? "−" : "+") + pctStr(Math.abs(x), d === undefined ? 2 : d);
  }
  function rateStr(r) {
    var v = Math.round(r * 10000) / 100;
    var s = String(v);
    if (LANG === "vi") s = s.replace(".", ",");
    return s + "%";
  }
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

  /* ================= product helpers ================= */
  function kindOf(id) {
    var list = DATA.kinds || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }
  function absFor(k, a) {
    if (!k.ref || !a) return 0;
    var per = Number(state.cPer);
    if (!isFinite(per) || per <= 0) per = k.per;
    return a * (per / k.ref);
  }
  function rateBadge(k) {
    var a26 = k.a26, a27 = k.a27;
    if (!a26 && !a27) return rateStr(k.r26) + " → " + rateStr(k.r27);
    var s26 = rateStr(k.r26), s27 = rateStr(k.r27);
    if (k.a26) s26 += " + " + fmtInt(k.a26);
    if (k.a27) s27 += " + " + fmtInt(k.a27);
    return s26 + " → " + s27;
  }

  /* ================= calculations ================= */
  // mode: "price" (X = price excl. VAT), "base" (X = excise tax base), "import" (X = CIF)
  function yearCalc(X, r, a, bv, dir, duty, vat) {
    var base, p, ttdb, vatAmt, tot;
    if (dir === "price") {
      base = Math.max(0, (X - bv - a)) / (1 + r);
      ttdb = base * r + a;
      p = base * (1 + r) + a + bv;
    } else if (dir === "base") {
      base = X;
      ttdb = base * r + a;
      p = base + ttdb + bv;
    } else {
      base = X * (1 + duty);
      ttdb = base * r + a;
      p = base + ttdb;
    }
    vatAmt = p * vat;
    tot = p + vatAmt;
    return { base: base, ttdb: ttdb, p: p, vat: vatAmt, tot: tot, r: r, a: a };
  }

  function calcCalc(st) {
    var k = kindOf(st.pKind);
    var dir = st.cDir;
    var X = Math.max(0, Number(st.cPrice) || 0);
    var vat = clamp(Number(st.cVat) || 0, 0, 30) / 100;
    var duty = clamp(Number(st.cDuty) || 0, 0, 100) / 100;
    var bv = dir === "price" ? Math.max(0, Number(st.cBvmt) || 0) : 0;
    var a26 = absFor(k, k.a26), a27 = absFor(k, k.a27);
    var y26 = yearCalc(X, k.r26, a26, bv, dir, duty, vat);
    var y27 = yearCalc(X, k.r27, a27, bv, dir, duty, vat);
    // price that keeps the 2026 excise tax base (retail / base / import)
    var pNew26 = y26.base * (1 + k.r27) + a27 + bv;      // price excl VAT (retail semantics of the same base)
    var pNew, delta, deltaPct, heroKey;
    if (dir === "price") {
      pNew = pNew26;
      delta = pNew - X;
      deltaPct = X > 0 ? (delta / X) * 100 : 0;
      heroKey = "hero_lbl_price";
    } else if (dir === "base") {
      pNew = y27.p;
      delta = y27.p - y26.p;
      deltaPct = y26.p > 0 ? (delta / y26.p) * 100 : 0;
      heroKey = "hero_lbl_base";
    } else {
      pNew = y27.p;
      delta = y27.p - y26.p;
      deltaPct = y26.p > 0 ? (delta / y26.p) * 100 : 0;
      heroKey = "hero_lbl_import";
    }
    var keepBase = y27.base;
    var keepDelta = y27.base - y26.base;
    var keepPct = y26.base > 0 ? (keepDelta / y26.base) * 100 : 0;
    var needVol = y27.base > 0 ? (y26.base / y27.base - 1) * 100 : 0;
    var newP = dir === "price" ? pNew : y27.p;
    var newTot = newP * (1 + vat);
    var vol = Math.max(0, Number(st.cVol) || 0);
    return {
      k: k, dir: dir, X: X, vat: vat, duty: duty, bv: bv, a26: a26, a27: a27,
      y26: y26, y27: y27, pNew: pNew, delta: delta, deltaPct: deltaPct, heroKey: heroKey,
      keepBase: keepBase, keepDelta: keepDelta, keepPct: keepPct, needVol: needVol,
      newP: newP, newTot: newTot, vol: vol, yVol26: y26.ttdb * vol, yVol27: y27.ttdb * vol,
      share26: y26.p > 0 ? (y26.ttdb / y26.p) * 100 : 0, share27: y27.p > 0 ? (y27.ttdb / y27.p) * 100 : 0,
    };
  }

  function calcShare(st) {
    var k = kindOf(st.pKind);
    var P = Math.max(0, Number(st.bPrice) || 0);
    var vol = Math.max(0, Number(st.bVol) || 0);
    var pass = clamp(Number(st.bPass) || 0, 0, 100) / 100;
    var vat = clamp(Number(st.cVat) || 10, 0, 30) / 100;
    var a26 = k.ref ? k.a26 * (Number(st.cPer) || k.per) / k.ref : 0;
    var a27 = k.ref ? k.a27 * (Number(st.cPer) || k.per) / k.ref : 0;
    var y26 = yearCalc(P, k.r26, a26, 0, "price", 0, vat);
    var y27same = yearCalc(P, k.r27, a27, 0, "price", 0, vat);
    var pFull = y26.base * (1 + k.r27) + a27;   // full pass-through price
    var needDelta = pFull - P;
    function atPass() {
      var Pn = P + pass * needDelta;
      var y = yearCalc(Pn, k.r27, a27, 0, "price", 0, vat);
      return { P: Pn, base: y.base, ttdb: y.ttdb, vat: y.vat, tot: y.ttdb + y.vat, pIncl: Pn * (1 + vat) };
    }
    var cur = atPass();
    var share26 = P > 0 ? (y26.ttdb / P) * 100 : 0;
    var share27 = cur.P > 0 ? (cur.ttdb / cur.P) * 100 : 0;
    var all26 = y26.p > 0 ? ((y26.ttdb + y26.vat) / (y26.p * (1 + vat))) * 100 : 0;
    var all27 = cur.P > 0 ? ((cur.ttdb + cur.vat) / (cur.P * (1 + vat))) * 100 : 0;
    function opt(f) {
      var Pn = P + f * needDelta;
      var y = yearCalc(Pn, k.r27, a27, 0, "price", 0, vat);
      return { P: Pn, base: y.base, drop: y.base - y26.base, dropPct: y26.base > 0 ? ((y.base - y26.base) / y26.base) * 100 : 0 };
    }
    return {
      k: k, P: P, vol: vol, pass: pass, vat: vat, y26: y26, y27same: y27same, cur: cur,
      needDelta: needDelta, pFull: pFull,
      share26: share26, share27: share27, all26: all26, all27: all27,
      yrev: P * vol, ytt26: y26.ttdb * vol, ytt27: cur.ttdb * vol,
      ytot26: (y26.ttdb + y26.vat) * vol, ytot27: (cur.ttdb + cur.vat) * vol,
      needVol: y27same.base > 0 ? (y26.base / y27same.base - 1) * 100 : 0,
      o0: opt(0), o50: opt(0.5), o100: opt(1), oc: opt(pass),
    };
  }

  /* ================= render: tab 1 ================= */
  function renderCalc() {
    var c = calcCalc(state);
    var k = c.k;
    setTxt("r-kind-pill", k.name);
    var heroLbl = t(c.heroKey);
    setTxt("r-hero-lbl", heroLbl);
    setTxt("r-hero", signed(c.delta, " đ") + " (" + signedPct(c.deltaPct, 2) + ")");
    setTxt("r-hero-sub", t("hero_sub"));

    setTxt("r-rate26", rateBadge26(k));
    setTxt("r-rate27", rateBadge27(k));
    setTxt("r-drate", rateDelta(k));

    setTxt("r-base26", dong(c.y26.base));
    setTxt("r-base27", dong(c.y27.base));
    setTxt("r-dbase", signed(c.y27.base - c.y26.base) + " (" + signedPct(c.y26.base > 0 ? ((c.y27.base - c.y26.base) / c.y26.base) * 100 : 0) + ")");

    setTxt("r-ttdb26", dong(c.y26.ttdb));
    setTxt("r-ttdb27", dong(c.y27.ttdb));
    setTxt("r-dttdb", signed(c.y27.ttdb - c.y26.ttdb) + " (" + signedPct(c.y26.ttdb > 0 ? ((c.y27.ttdb - c.y26.ttdb) / c.y26.ttdb) * 100 : 0) + ")");

    setTxt("r-share26", pctStr(c.share26, 1));
    setTxt("r-share27", pctStr(c.share27, 1));
    setTxt("r-dshare", signedPct(c.share27 - c.share26, 1).replace("%", " " + t("pp")));

    setTxt("r-p26", dong(c.y26.p));
    setTxt("r-p27", dong(c.y27.p));
    setTxt("r-dp", signed(c.y27.p - c.y26.p) + (c.y26.p > 0 ? " (" + signedPct(((c.y27.p - c.y26.p) / c.y26.p) * 100) + ")" : ""));

    setTxt("r-vat26", dong(c.y26.vat));
    setTxt("r-vat27", dong(c.y27.vat));
    setTxt("r-dvat", signed(c.y27.vat - c.y26.vat));

    setTxt("r-tot26", dong(c.y26.tot));
    setTxt("r-tot27", dong(c.y27.tot));
    setTxt("r-dtot", signed(c.y27.tot - c.y26.tot) + (c.y26.tot > 0 ? " (" + signedPct(((c.y27.tot - c.y26.tot) / c.y26.tot) * 100) + ")" : ""));

    setTxt("r-keepbase", dong(c.keepBase) + " (" + signed(c.keepDelta) + " · " + signedPct(c.keepPct) + ")");
    setTxt("r-needvol", signedPct(c.needVol));
    setTxt("r-newp", dong(c.newP) + (c.dir === "price" ? " (" + signed(c.delta) + " · " + signedPct(c.deltaPct) + ")" : ""));
    setTxt("r-newptot", dong(c.newTot));
    setTxt("r-y26", dong(c.yVol26));
    setTxt("r-y27", dong(c.yVol27));
    setTxt("r-yd", signed(c.yVol27 - c.yVol26) + (c.yVol26 > 0 ? " (" + signedPct(((c.yVol27 - c.yVol26) / c.yVol26) * 100) + ")" : ""));
    var yh = document.getElementById("lbl-year-h");
    if (yh) yh.textContent = tf("t1_year_h", fmtInt(c.vol));

    // labels per direction
    var lprice = document.getElementById("l-price");
    if (lprice) lprice.textContent = t(c.dir === "price" ? "lbl_price" : (c.dir === "base" ? "lbl_base" : "lbl_cif"));
    setTxt("lbl-rp", t(c.dir === "import" ? "r_p_import" : "r_p"));
    setTxt("lbl-rtot", t(c.dir === "import" ? "r_tot_import" : "r_tot"));
    var fd = document.getElementById("f-duty"); if (fd) fd.hidden = c.dir !== "import";
    var fp = document.getElementById("f-per"); if (fp) fp.hidden = !k.ref;
    var fb = document.getElementById("f-bvmt"); if (fb) fb.hidden = c.dir !== "price";

    renderQuick(c);
  }
  function rateBadge26(k) {
    if (!k.a26) return rateStr(k.r26);
    return rateStr(k.r26) + " + " + fmtInt(k.a26);
  }
  function rateBadge27(k) {
    if (!k.a27) return rateStr(k.r27);
    return rateStr(k.r27) + " + " + fmtInt(k.a27);
  }
  function rateDelta(k) {
    var d = Math.round((k.r27 - k.r26) * 1000) / 10;
    var parts = [];
    if (d !== 0) parts.push((d > 0 ? "+" : "−") + Math.abs(d) + " " + t("pp"));
    if (k.a27 !== k.a26) parts.push((k.a27 > k.a26 ? "+" : "−") + fmtInt(Math.abs(k.a27 - k.a26)) + " đ");
    return parts.length ? parts.join(" · ") : "0";
  }

  function renderQuick(c) {
    var head = document.getElementById("quick-head");
    var body = document.getElementById("quick-body");
    if (!head || !body) return;
    var hs = t("q_head");
    head.innerHTML = hs.map(function (h, i) { return '<th' + (i > 0 ? ' class="num"' : "") + ">" + esc(h) + "</th>"; }).join("");
    var k = c.k;
    var refP = c.dir === "price" ? c.X : c.y26.p;
    var html = "";
    (DATA.quickMult || []).forEach(function (m) {
      var P = Math.round(refP * m);
      var b26 = Math.max(0, (P - c.bv - c.a26)) / (1 + k.r26);
      var b27 = Math.max(0, (P - c.bv - c.a27)) / (1 + k.r27);
      var t26 = b26 * k.r26 + c.a26, t27 = b27 * k.r27 + c.a27;
      var pNew = b26 * (1 + k.r27) + c.a27 + c.bv;
      html += "<tr><td class=\"num\"><strong>" + fmtInt(P) + "</strong></td><td class=\"num\">" + fmtInt(t26) + "</td><td class=\"num\">" + fmtInt(t27) +
        "</td><td class=\"num\">" + signed(t27 - t26) + "</td><td class=\"num\">" + fmtInt(pNew) + " (" + (P > 0 ? signedPct(((pNew - P) / P) * 100) : "—") + ")</td></tr>";
    });
    body.innerHTML = html;
  }

  /* ================= render: tab 3 (share) ================= */
  function renderShare() {
    var s = calcShare(state);
    setTxt("s-hero", pctStr(s.share26, 1) + " → " + pctStr(s.share27, 1) + " (" + signedPct(s.share27 - s.share26, 1).replace("%", " " + t("pp")) + ")");
    setTxt("s-p26", dong(s.P));
    setTxt("s-p27", dong(s.cur.P));
    setTxt("s-dp", signed(s.cur.P - s.P) + (s.P > 0 ? " (" + signedPct(((s.cur.P - s.P) / s.P) * 100) + ")" : ""));
    setTxt("s-ttdb26", dong(s.y26.ttdb));
    setTxt("s-ttdb27", dong(s.cur.ttdb));
    setTxt("s-dttdb", signed(s.cur.ttdb - s.y26.ttdb));
    setTxt("s-vat26", dong(s.y26.vat));
    setTxt("s-vat27", dong(s.cur.vat));
    setTxt("s-dvat", signed(s.cur.vat - s.y26.vat));
    setTxt("s-tot26", dong(s.y26.ttdb + s.y26.vat));
    setTxt("s-tot27", dong(s.cur.ttdb + s.cur.vat));
    setTxt("s-dtot", signed((s.cur.ttdb + s.cur.vat) - (s.y26.ttdb + s.y26.vat)));
    setTxt("s-share26", pctStr(s.share26, 2));
    setTxt("s-share27", pctStr(s.share27, 2));
    setTxt("s-dshare", signedPct(s.share27 - s.share26, 2).replace("%", " " + t("pp")));
    setTxt("s-all26", pctStr(s.all26, 2));
    setTxt("s-all27", pctStr(s.all27, 2));
    setTxt("s-dall", signedPct(s.all27 - s.all26, 2).replace("%", " " + t("pp")));
    var sy = document.getElementById("lbl-share-year");
    if (sy) sy.textContent = tf("t3_year_h", fmtInt(s.vol));
    setTxt("s-yrev", dong(s.yrev));
    setTxt("s-ytt26", dong(s.ytt26)); setTxt("s-ytt27", dong(s.ytt27)); setTxt("s-yttd", signed(s.ytt27 - s.ytt26));
    setTxt("s-ytot26", dong(s.ytot26)); setTxt("s-ytot27", dong(s.ytot27)); setTxt("s-ytotd", signed(s.ytot27 - s.ytot26));
    setTxt("s-needvol", signedPct(s.needVol));
    function row(prefix, o) {
      setTxt(prefix + "p", dong(o.P));
      setTxt(prefix + "b", dong(o.base));
      setTxt(prefix + "d", signed(o.drop) + " (" + signedPct(o.dropPct) + ")");
    }
    row("o0", s.o0); row("o50", s.o50); row("o100", s.o100); row("op", s.oc);
    var lc = document.getElementById("lbl-opt-custom");
    if (lc) lc.textContent = tf("opt_custom", Math.round(s.pass * 100));
  }

  /* ================= render: tab 4 schedule & checklist ================= */
  function todayUTC() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function daysTo(iso) {
    var p = String(iso).split("-");
    return Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - todayUTC()) / 86400000);
  }
  function dmy(iso) { var p = String(iso).split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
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
    renderCalc();
    renderShare();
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
    return '<div class="p-head"><div><div class="p-brand">ThueTTDB 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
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
    var c = calcCalc(state), s = calcShare(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "calc" || which === "all") {
      var b = '<div class="p-totals">' + pBox(t(c.heroKey), signed(c.delta, " đ") + " (" + signedPct(c.deltaPct) + ")") +
        pBox(t("r_ttdb"), dong(c.y26.ttdb) + " → " + dong(c.y27.ttdb)) + pBox(t("r_newp"), dong(c.newP)) + "</div>";
      b += pTable([t("th_item"), t("th_26"), t("th_27"), t("th_diff")], [
        [t("r_rate"), rateBadge26(c.k), rateBadge27(c.k), rateDelta(c.k)],
        [t("r_base"), dong(c.y26.base), dong(c.y27.base), signed(c.y27.base - c.y26.base)],
        [t("r_ttdb"), dong(c.y26.ttdb), dong(c.y27.ttdb), signed(c.y27.ttdb - c.y26.ttdb)],
        [t("r_share"), pctStr(c.share26, 1), pctStr(c.share27, 1), signedPct(c.share27 - c.share26, 1)],
        [t("r_p"), dong(c.y26.p), dong(c.y27.p), signed(c.y27.p - c.y26.p)],
        [t("r_vat"), dong(c.y26.vat), dong(c.y27.vat), signed(c.y27.vat - c.y26.vat)],
        [t("r_tot"), dong(c.y26.tot), dong(c.y27.tot), signed(c.y27.tot - c.y26.tot)]
      ]);
      b += "<h2>" + esc(t("t1_keep_h")) + "</h2>" + pTable([t("th_item"), "đ"], [
        [t("r_keepbase"), dong(c.keepBase) + " (" + signed(c.keepDelta) + " · " + signedPct(c.keepPct) + ")"],
        [t("r_needvol"), signed(c.needVol)],
        [t("r_newp"), dong(c.newP)],
        [t("r_newptot"), dong(c.newTot)],
        [t("r_y26"), dong(c.yVol26)],
        [t("r_y27"), dong(c.yVol27)],
        [t("r_yd"), signed(c.yVol27 - c.yVol26)]
      ]);
      b += '<p class="p-note">' + esc(t("t1_footnote")) + "</p>";
      out += wrap(t("pr_title_calc"), b);
    }
    if (which === "rate" || which === "all") {
      var rows = (DATA.rateRows || []).map(function (r) { return [r.name].concat(r.cells).concat([r.note]); });
      var b2 = pTable(t("t2_road_head"), rows);
      b2 += '<p class="p-note">' + esc(t("t2_hint")) + "</p>";
      b2 += '<p class="p-note">' + esc(t("t2_ev_note")) + "</p>";
      out += wrap(t("pr_title_rate"), b2);
    }
    if (which === "share" || which === "all") {
      var b3 = pTable([t("th_item"), t("th_26"), t("th_27"), t("th_diff")], [
        [t("s_price"), dong(s.P), dong(s.cur.P), signed(s.cur.P - s.P)],
        [t("s_ttdb"), dong(s.y26.ttdb), dong(s.cur.ttdb), signed(s.cur.ttdb - s.y26.ttdb)],
        [t("s_vat"), dong(s.y26.vat), dong(s.cur.vat), signed(s.cur.vat - s.y26.vat)],
        [t("s_tot"), dong(s.y26.ttdb + s.y26.vat), dong(s.cur.ttdb + s.cur.vat), signed((s.cur.ttdb + s.cur.vat) - (s.y26.ttdb + s.y26.vat))],
        [t("s_share"), pctStr(s.share26, 2), pctStr(s.share27, 2), signedPct(s.share27 - s.share26, 2).replace("%", " " + t("pp"))],
        [t("s_all"), pctStr(s.all26, 2), pctStr(s.all27, 2), signedPct(s.all27 - s.all26, 2).replace("%", " " + t("pp"))]
      ]);
      b3 += "<h2>" + esc(tf("t3_year_h", fmtInt(s.vol))) + "</h2>" + pTable([t("th_item"), "2026", "2027", t("th_diff")], [
        [t("s_yrev"), dong(s.yrev), dong(s.cur.P * s.vol), signed((s.cur.P - s.P) * s.vol)],
        [t("s_ytt"), dong(s.ytt26), dong(s.ytt27), signed(s.ytt27 - s.ytt26)],
        [t("s_ytot"), dong(s.ytot26), dong(s.ytot27), signed(s.ytot27 - s.ytot26)]
      ]);
      b3 += "<h2>" + esc(t("t3_opt_h")) + "</h2>" + pTable(t("opt_head"), [
        [t("opt0"), dong(s.o0.P), dong(s.o0.base), signed(s.o0.drop) + " (" + signedPct(s.o0.dropPct) + ")"],
        [t("opt50"), dong(s.o50.P), dong(s.o50.base), signed(s.o50.drop) + " (" + signedPct(s.o50.dropPct) + ")"],
        [t("opt100"), dong(s.o100.P), dong(s.o100.base), signed(s.o100.drop) + " (" + signedPct(s.o100.dropPct) + ")"],
        [tf("opt_custom", Math.round(s.pass * 100)), dong(s.oc.P), dong(s.oc.base), signed(s.oc.drop) + " (" + signedPct(s.oc.dropPct) + ")"]
      ]);
      b3 += '<p class="p-note">' + esc(t("t3_need_h")) + ": " + esc(signed(s.needVol)) + " · " + esc(t("t3_note")) + "</p>";
      out += wrap(t("pr_title_share"), b3);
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
    var c = calcCalc(state), s = calcShare(state);
    var summary = [
      ["ThueTTDB 2027 — Vietnam special consumption tax 2026 -> 2027"],
      ["Generated", new Date().toLocaleString("en-GB")],
      ["Language", LANG],
      ["Product", c.k.name], ["Mode", c.dir], ["Rate 2026", rateBadge26(c.k)], ["Rate 2027", rateBadge27(c.k)],
      [t(c.heroKey), [c.delta, "n"]], ["Delta %", [c.deltaPct, "n"]],
      [t("r_base") + " 2026", [c.y26.base, "n"]], [t("r_base") + " 2027", [c.y27.base, "n"]],
      [t("r_ttdb") + " 2026", [c.y26.ttdb, "n"]], [t("r_ttdb") + " 2027", [c.y27.ttdb, "n"]],
      [t("r_p") + " 2026", [c.y26.p, "n"]], [t("r_p") + " 2027", [c.y27.p, "n"]],
      [t("r_newp"), [c.newP, "n"]], [t("r_newptot"), [c.newTot, "n"]],
      [t("r_y26"), [c.yVol26, "n"]], [t("r_y27"), [c.yVol27, "n"]], [t("r_yd"), [c.yVol27 - c.yVol26, "n"]],
      ["Share 2026 %", [c.share26, "n"]], ["Share 2027 %", [c.share27, "n"]], [t("r_needvol") + " %", [c.needVol, "n"]]
    ];
    var calc = [["Field", "2026", "2027", "Change"],
      [t("r_rate"), rateBadge26(c.k), rateBadge27(c.k), rateDelta(c.k)],
      [t("r_base"), [c.y26.base, "n"], [c.y27.base, "n"], [c.y27.base - c.y26.base, "n"]],
      [t("r_ttdb"), [c.y26.ttdb, "n"], [c.y27.ttdb, "n"], [c.y27.ttdb - c.y26.ttdb, "n"]],
      [t("r_p"), [c.y26.p, "n"], [c.y27.p, "n"], [c.y27.p - c.y26.p, "n"]],
      [t("r_vat"), [c.y26.vat, "n"], [c.y27.vat, "n"], [c.y27.vat - c.y26.vat, "n"]],
      [t("r_tot"), [c.y26.tot, "n"], [c.y27.tot, "n"], [c.y27.tot - c.y26.tot, "n"]],
      [t("r_share") + " %", [c.share26, "n"], [c.share27, "n"], [c.share27 - c.share26, "n"]],
      [], [t("t1_keep_h")], [t("r_keepbase"), [c.keepBase, "n"]], [t("r_needvol") + " %", [c.needVol, "n"]],
      [t("r_newp"), [c.newP, "n"]], [t("r_newptot"), [c.newTot, "n"]],
      [t("r_y26"), [c.yVol26, "n"]], [t("r_y27"), [c.yVol27, "n"]], [t("r_yd"), [c.yVol27 - c.yVol26, "n"]],
      [], [t("t1_quick_h")], t("q_head")
    ];
    var refP = c.dir === "price" ? c.X : c.y26.p;
    (DATA.quickMult || []).forEach(function (m) {
      var P = Math.round(refP * m);
      var b26 = Math.max(0, (P - c.bv - c.a26)) / (1 + c.k.r26), b27 = Math.max(0, (P - c.bv - c.a27)) / (1 + c.k.r27);
      var t26 = b26 * c.k.r26 + c.a26, t27 = b27 * c.k.r27 + c.a27;
      var pNew = b26 * (1 + c.k.r27) + c.a27 + c.bv;
      calc.push([[P, "n"], [t26, "n"], [t27, "n"], [t27 - t26, "n"], [pNew, "n"]]);
    });
    var rates = [t("t2_road_head")];
    (DATA.rateRows || []).forEach(function (r) { rates.push([r.name].concat(r.cells).concat([r.note])); });
    var share = [["Item", "2026", "2027", "Change"],
      [t("s_price"), [s.P, "n"], [s.cur.P, "n"], [s.cur.P - s.P, "n"]],
      [t("s_ttdb"), [s.y26.ttdb, "n"], [s.cur.ttdb, "n"], [s.cur.ttdb - s.y26.ttdb, "n"]],
      [t("s_vat"), [s.y26.vat, "n"], [s.cur.vat, "n"], [s.cur.vat - s.y26.vat, "n"]],
      [t("s_tot"), [s.y26.ttdb + s.y26.vat, "n"], [s.cur.ttdb + s.cur.vat, "n"], [(s.cur.ttdb + s.cur.vat) - (s.y26.ttdb + s.y26.vat), "n"]],
      [t("s_share") + " %", [s.share26, "n"], [s.share27, "n"], [s.share27 - s.share26, "n"]],
      [t("s_all") + " %", [s.all26, "n"], [s.all27, "n"], [s.all27 - s.all26, "n"]],
      [], [tf("t3_year_h", fmtInt(s.vol))], ["Item", "2026", "2027", "Change"],
      [t("s_yrev"), [s.yrev, "n"], [s.cur.P * s.vol, "n"], [(s.cur.P - s.P) * s.vol, "n"]],
      [t("s_ytt"), [s.ytt26, "n"], [s.ytt27, "n"], [s.ytt27 - s.ytt26, "n"]],
      [t("s_ytot"), [s.ytot26, "n"], [s.ytot27, "n"], [s.ytot27 - s.ytot26, "n"]],
      [], [t("t3_opt_h")], t("opt_head"),
      [t("opt0"), [s.o0.P, "n"], [s.o0.base, "n"], [s.o0.drop, "n"]],
      [t("opt50"), [s.o50.P, "n"], [s.o50.base, "n"], [s.o50.drop, "n"]],
      [t("opt100"), [s.o100.P, "n"], [s.o100.base, "n"], [s.o100.drop, "n"]],
      [tf("opt_custom", Math.round(s.pass * 100)), [s.oc.P, "n"], [s.oc.base, "n"], [s.oc.drop, "n"]],
      [], [t("t3_need_h") + " %", [s.needVol, "n"]]
    ];
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, String(state[k])]); });
    for (var i = 0; i < NCHK; i++) inputs.push(["check_" + (i + 1), state.checks[i] ? "YES" : "NO"]);
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Calc_2026_2027", calc) + sheet("Rates", rates) + sheet("Share", share) +
      sheet("Checklist", chk) + sheet("Inputs", inputs) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ThueTTDB_" + LANG + ".xls";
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
    var c = calcCalc(state), s = calcShare(state);
    var lines = [];
    lines.push("ThueTTDB 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(c.k.name + " · " + rateBadge26(c.k) + " → " + rateBadge27(c.k));
    lines.push(t(c.heroKey) + ": " + signed(c.delta, " đ") + " (" + signedPct(c.deltaPct) + ")");
    lines.push(t("r_base") + ": " + dong(c.y26.base) + " → " + dong(c.y27.base));
    lines.push(t("r_ttdb") + ": " + dong(c.y26.ttdb) + " → " + dong(c.y27.ttdb) + " (" + signed(c.y27.ttdb - c.y26.ttdb) + ")");
    lines.push(t("r_p") + ": " + dong(c.y26.p) + " → " + dong(c.y27.p));
    lines.push(t("r_newp") + ": " + dong(c.newP) + " · " + t("r_newptot") + ": " + dong(c.newTot));
    lines.push(t("r_y26") + ": " + dong(c.yVol26) + " · " + t("r_y27") + ": " + dong(c.yVol27) + " (" + signed(c.yVol27 - c.yVol26) + ")");
    lines.push(t("t3_hero_lbl") + ": " + pctStr(s.share26, 1) + " → " + pctStr(s.share27, 1));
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
  var FIELDS = { "c-price": "cPrice", "c-vol": "cVol", "c-vat": "cVat", "c-duty": "cDuty", "c-per": "cPer", "c-bvmt": "cBvmt",
    "b-price": "bPrice", "b-vol": "bVol", "b-pass": "bPass" };
  var SELECTS = { "p-kind": "pKind", "c-dir": "cDir" };
  function dispVal(k) {
    if (k === "cVat" || k === "cDuty" || k === "cPer" || k === "bPass") { var s = String(state[k]); return LANG === "vi" ? s.replace(".", ",") : s; }
    return fmtInt(state[k]);
  }
  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = dispVal(FIELDS[id]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = state[SELECTS[id]];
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
        if (key === "cPrice" || key === "cVol" || key === "bPrice" || key === "bVol" || key === "cBvmt") v = Math.max(0, v);
        if (key === "bPass") v = clamp(v, 0, 100);
        if (key === "cVat" || key === "cDuty") v = clamp(v, 0, 100);
        if (key === "cPer") v = Math.max(0, v);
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
      el.addEventListener("change", function () { state[SELECTS[id]] = el.value; saveState(); syncInputs(); renderAll(); });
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
      var c = calcCalc(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", fmtInt(state.cPrice)).replace("{b}", dong(c.y27.ttdb));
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
