/* VATSwitchVN 2027 — Vietnam VAT 8% -> 10% from 1 Jan 2027: price switch, catalog, impact, invoices */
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

  var SKEY = "vsw_state_v1", PKEY = "vsw_pro_key", TKEY = "vsw_scenarios_v1", THKEY = "vsw_theme";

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
  var activeTab = "conv";
  var NUM_KEYS = ["cNet", "cGross", "cPartial", "iRev", "iBuyPct", "hRev"];
  var STR_KEYS = ["cEdit", "hSector", "kCat"];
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
  function pctStr(x, d) {
    if (!isFinite(x)) return "—";
    var dft = d === undefined ? 2 : d;
    var s = Math.abs(x).toFixed(dft);
    if (LANG === "vi") s = s.replace(".", ",");
    return (x < 0 ? "−" : "") + s + "%";
  }
  function rateStr(r) {
    var v = Math.round(r * 100) / 100;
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

  /* ================= calculations ================= */
  function calcConv(st) {
    var net = Math.max(0, Number(st.cNet) || 0);
    var vat8 = net * 0.08, gross8 = net * 1.08, vat10 = net * 0.10, gross10 = net * 1.10;
    var up = gross10 - gross8, upPct = gross8 ? (up / gross8) * 100 : 0;
    var keepNet = gross8 / 1.10, keepVat = gross8 - keepNet;
    var loss = net - keepNet, lossPct = net ? (loss / net) * 100 : 0;
    var pp = Number(st.cPartial) || 0;
    var pGross = gross8 * (1 + pp / 100), pNet = pGross / 1.10, pVat = pGross - pNet;
    var pDiff = pNet - net, pDiffPct = net ? (pDiff / net) * 100 : 0;
    return { net: net, vat8: vat8, gross8: gross8, vat10: vat10, gross10: gross10, up: up, upPct: upPct,
      keepNet: keepNet, keepVat: keepVat, loss: loss, lossPct: lossPct,
      pGross: pGross, pNet: pNet, pVat: pVat, pDiff: pDiff, pDiffPct: pDiffPct, pp: pp };
  }
  function calcImpact(st) {
    var rev = Math.max(0, Number(st.iRev) || 0);
    var bp = clamp(Number(st.iBuyPct) || 0, 0, 100);
    var buy = rev * bp / 100;
    var out26 = rev * 0.08, out27 = rev * 0.10;
    var in26 = buy * 0.08, in27 = buy * 0.10;
    var pay26 = out26 - in26, pay27 = out27 - in27;
    var g26 = rev * 1.08, g27 = rev * 1.10;
    var keepNet = g26 / 1.10;
    return { rev: rev, bp: bp, buy: buy, out26: out26, out27: out27, in26: in26, in27: in27,
      pay26: pay26, pay27: pay27, g26: g26, g27: g27, keepNet: keepNet, keepLoss: keepNet - rev,
      keepLossPct: rev ? (keepNet - rev) / rev * 100 : 0 };
  }
  function calcHH(st) {
    var rev = Math.max(0, Number(st.hRev) || 0);
    var sec = DATA.hhRates[st.hSector] || DATA.hhRates.dist;
    var full = sec.full, r26 = full * 0.8, r27 = full;
    var exempt = rev <= DATA.hhThreshold;
    var t26 = exempt ? 0 : rev * r26 / 100, t27 = exempt ? 0 : rev * r27 / 100;
    return { rev: rev, full: full, r26: r26, r27: r27, exempt: exempt, t26: t26, t27: t27, d: t27 - t26 };
  }

  /* ================= render: ① conv ================= */
  function renderConv() {
    var c = calcConv(state);
    setTxt("r-gross10", dong(c.gross10));
    setTxt("r-net", dong(c.net));
    setTxt("r-vat8", dong(c.vat8));
    setTxt("r-gross8", dong(c.gross8));
    setTxt("r-vat10", dong(c.vat10));
    setTxt("r-up", "+" + dong(c.up));
    setTxt("r-uppct", "+" + pctStr(c.upPct, 2));
    setTxt("r-keepnet", dong(c.keepNet));
    setTxt("r-keepvat", dong(c.keepVat));
    setTxt("r-loss", "−" + dong(c.loss));
    setTxt("r-losspct", "−" + pctStr(c.lossPct, 2));
    setTxt("r-pgross", dong(c.pGross));
    setTxt("r-pnet", dong(c.pNet));
    setTxt("r-pdiff", (c.pDiff < 0 ? "−" : "+") + dong(Math.abs(c.pDiff)));
    setTxt("r-pdiffpct", (c.pDiff < 0 ? "−" : "+") + pctStr(Math.abs(c.pDiffPct), 2));
    /* option table */
    setTxt("r-a-gross", dong(c.gross10));
    setTxt("r-a-net", dong(c.net));
    setTxt("r-a-vat", dong(c.vat10));
    setTxt("r-a-diff", "0 đ");
    setTxt("r-b-gross", dong(c.gross8));
    setTxt("r-b-net", dong(c.keepNet));
    setTxt("r-b-vat", dong(c.keepVat));
    setTxt("r-b-diff", "−" + dong(c.loss) + " (−" + pctStr(c.lossPct, 2) + ")");
    setTxt("r-c-gross", dong(c.pGross));
    setTxt("r-c-net", dong(c.pNet));
    setTxt("r-c-vat", dong(c.pVat));
    setTxt("r-c-diff", (c.pDiff < 0 ? "−" : "+") + dong(Math.abs(c.pDiff)) + " (" + (c.pDiff < 0 ? "−" : "+") + pctStr(Math.abs(c.pDiffPct), 2) + ")");
    /* invoice lines */
    setTxt("r-inv26-rate", "8%");
    setTxt("r-inv26-vat", dong(c.vat8));
    setTxt("r-inv26-total", dong(c.gross8));
    setTxt("r-inv27-rate", "10%");
    setTxt("r-inv27-vat", dong(c.vat10));
    setTxt("r-inv27-total", dong(c.gross10));
  }

  /* ================= render: ② catalog ================= */
  var CAT = {
    std10: ["8%", "10%", "new-up", "cat_msg_std10"],
    excluded: ["10%", "10%", "new-same", "cat_msg_excluded"],
    rate5: ["5%", "5%", "new-same", "cat_msg_rate5"],
    rate0: ["0%", "0%", "new-same", "cat_msg_rate0"],
    exempt: ["—", "—", "new-same", "cat_msg_exempt"]
  };
  function renderCatalog() {
    var c = CAT[state.kCat] || CAT.std10;
    var a = $("#r-cat-26"), b = $("#r-cat-27");
    if (a) { a.textContent = c[0]; a.className = "rate-badge old"; }
    if (b) { b.textContent = c[1]; b.className = "rate-badge " + c[2]; }
    setTxt("r-cat-msg", t(c[3]));
  }

  /* ================= render: ③ impact ================= */
  function renderImpact() {
    var im = calcImpact(state);
    setTxt("r-i-out26", dong(im.out26)); setTxt("r-i-out27", dong(im.out27)); setTxt("r-i-dout", "+" + dong(im.out27 - im.out26));
    setTxt("r-i-in26", dong(im.in26)); setTxt("r-i-in27", dong(im.in27)); setTxt("r-i-din", "+" + dong(im.in27 - im.in26));
    setTxt("r-i-pay26", dong(im.pay26)); setTxt("r-i-pay27", dong(im.pay27));
    setTxt("r-i-dpay", (im.pay27 - im.pay26 >= 0 ? "+" : "−") + dong(Math.abs(im.pay27 - im.pay26)));
    setTxt("r-i-gross26", dong(im.g26)); setTxt("r-i-gross27", dong(im.g27)); setTxt("r-i-dgross", "+" + dong(im.g27 - im.g26));
    setTxt("r-i-keepnet", dong(im.keepNet) + " (" + (im.keepLoss < 0 ? "−" : "+") + dong(Math.abs(im.keepLoss)) + " · " + pctStr(im.keepLossPct, 2) + ")");
    setTxt("r-i-loss", "−" + dong(Math.abs(im.keepLoss)) + " · " + pctStr(im.keepLossPct, 2));
    var pn = $("#r-i-paynote");
    if (pn) pn.hidden = !(im.pay26 < 0 || im.pay27 < 0);

    var hh = calcHH(state);
    if (hh.exempt) {
      setTxt("r-h-rate26", "—"); setTxt("r-h-rate27", "—"); setTxt("r-h-drate", "0");
      setTxt("r-h-t26", dong(0)); setTxt("r-h-t27", dong(0)); setTxt("r-h-d", dong(0));
      setTxt("r-h-note", t("t3_b_exempt"));
    } else {
      setTxt("r-h-rate26", rateStr(hh.r26)); setTxt("r-h-rate27", rateStr(hh.r27));
      setTxt("r-h-drate", rateStr(hh.r26) + " → " + rateStr(hh.r27));
      setTxt("r-h-t26", dong(hh.t26)); setTxt("r-h-t27", dong(hh.t27)); setTxt("r-h-d", "+" + dong(hh.d));
      setTxt("r-h-note", "");
    }
  }

  /* ================= render: ④ schedule & checklist ================= */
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
    renderConv();
    renderCatalog();
    renderImpact();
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
    return '<div class="p-head"><div><div class="p-brand">VATSwitchVN 2027</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pTable(head, rows) {
    var h = "<table class=\"p-table\"><thead><tr>";
    head.forEach(function (x, i) { h += '<th' + (i > 0 ? ' class="num"' : "") + ">" + esc(x) + "</th>"; });
    h += "</tr></thead><tbody>";
    rows.forEach(function (r) {
      h += "<tr>" + r.map(function (c, i) { return "<td" + (i > 0 ? ' class="num"' : "") + ">" + esc(c) + "</td>"; }).join("") + "</tr>";
    });
    return h + "</tbody></table>";
  }
  function pBox(label, val) { return '<div class="p-box"><span>' + esc(label) + "</span><b>" + esc(val) + "</b></div>"; }
  function pWm() { return pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>"; }

  function printSection(which) {
    var c = calcConv(state), im = calcImpact(state), hh = calcHH(state);
    var out = "";
    function wrap(title, body) { return '<div class="p-sheet">' + sheetHead(title) + body + pWm() + '<div class="p-foot">' + esc(t("pr_footer")) + "</div></div>"; }

    if (which === "conv" || which === "all") {
      var b = '<div class="p-totals">' + pBox(t("t1_res_label"), dong(c.gross10)) + pBox(t("r_up"), "+" + dong(c.up)) + pBox(t("r_keepnet"), dong(c.keepNet)) + "</div>";
      b += pTable([t("t1_res_h"), "đ"], [
        [t("r_net"), dong(c.net)], [t("r_vat8"), dong(c.vat8)], [t("r_gross8"), dong(c.gross8)], [t("r_vat10"), dong(c.vat10)],
        [t("r_gross10"), dong(c.gross10)], [t("r_up"), "+" + dong(c.up)], [t("r_uppct"), "+" + pctStr(c.upPct, 2)],
        [t("r_keepnet"), dong(c.keepNet)], [t("r_keepvat"), dong(c.keepVat)], [t("r_loss"), "−" + dong(c.loss)], [t("r_losspct"), "−" + pctStr(c.lossPct, 2)]
      ]);
      b += "<h2>" + esc(t("t1_opt_h")) + "</h2>" + pTable(t("opt_head"), [
        [t("opt_a"), dong(c.gross10), dong(c.net), dong(c.vat10), "0 đ"],
        [t("opt_b"), dong(c.gross8), dong(c.keepNet), dong(c.keepVat), "−" + dong(c.loss) + " (−" + pctStr(c.lossPct, 2) + ")"],
        [t("opt_c") + " (" + pctStr(c.pp, 1) + ")", dong(c.pGross), dong(c.pNet), dong(c.pVat), (c.pDiff < 0 ? "−" : "+") + dong(Math.abs(c.pDiff)) + " (" + (c.pDiff < 0 ? "−" : "+") + pctStr(Math.abs(c.pDiffPct), 2) + ")"]
      ]);
      b += '<p class="p-note">' + esc(t("t1_footnote")) + "</p>";
      out += wrap(which === "all" ? t("pr_title_conv") : t("pr_title_conv"), b);
    }
    if (which === "catalog" || which === "all") {
      var ct = CAT[state.kCat] || CAT.std10;
      var b2 = '<div class="p-totals">' + pBox(t("t2_2026"), ct[0]) + pBox(t("t2_2027"), ct[1]) + "</div>";
      b2 += '<p class="p-note">' + esc(t(ct[3])) + "</p>";
      b2 += "<h2>" + esc(t("t2_excl_h")) + "</h2>" + pTable(["#", t("t2_cat_lbl"), "2026", "2027"],
        (DATA_EXCLUDED() || []).map(function (x, i) { return [String(i + 1), x, "10%", "10%"]; }));
      b2 += "<h2>" + esc(t("t2_rate5_h")) + "</h2>" + pTable(["#", t("t2_cat_lbl"), "2026", "2027"],
        (DATA_RATE5() || []).map(function (x, i) { return [String(i + 1), x, "5%", "5%"]; }));
      out += wrap(t("pr_title_catalog"), b2);
    }
    if (which === "impact" || which === "all") {
      var b3 = "<h2>" + esc(t("t3_a_res_h")) + "</h2>" + pTable(["", t("t3_col_26"), t("t3_col_27"), t("t3_col_diff")], [
        [t("i_out"), dong(im.out26), dong(im.out27), "+" + dong(im.out27 - im.out26)],
        [t("i_in"), dong(im.in26), dong(im.in27), "+" + dong(im.in27 - im.in26)],
        [t("i_pay"), dong(im.pay26), dong(im.pay27), (im.pay27 - im.pay26 >= 0 ? "+" : "−") + dong(Math.abs(im.pay27 - im.pay26))],
        [t("i_gross"), dong(im.g26), dong(im.g27), "+" + dong(im.g27 - im.g26)],
        [t("i_keepnet"), dong(im.keepNet), "", ""]
      ]);
      b3 += "<h2>" + esc(t("t3_b_res_h")) + "</h2>" + pTable(["", t("t3_col_26"), t("t3_col_27"), t("t3_col_diff")], [
        [t("h_rate"), hh.exempt ? "—" : rateStr(hh.r26), hh.exempt ? "—" : rateStr(hh.r27), ""],
        [t("h_tax"), dong(hh.t26), dong(hh.t27), "+" + dong(hh.d)]
      ]);
      b3 += '<p class="p-note">' + esc(hh.exempt ? t("t3_b_exempt") : t("t3_hnote")) + "</p>";
      b3 += '<p class="p-note">' + esc(t("t3_a_note")) + "</p>";
      out += wrap(t("pr_title_impact"), b3);
    }
    if (which === "plan" || which === "all") {
      var b4 = pTable([t("t4_sched_h"), ""], (DATA.events || []).map(function (ev) { return [dmy(ev.iso), ev.t]; }));
      b4 += "<h2>" + esc(t("t4_chk_h")) + "</h2>" + pTable([t("t4_chk_h"), ""], t("t4_chk").map(function (x, i) { return [(state.checks[i] ? "☑ " : "☐ ") + (i + 1), x]; }));
      b4 += "<h2>" + esc(t("t4_rules_h")) + "</h2>" + pTable([t("t4_rules_h"), ""], t("t4_rules").map(function (r) { return [r.b, r.t]; }));
      out += wrap(t("pr_title_plan"), b4);
    }
    return out;
  }
  function DATA_EXCLUDED() { return (D.excluded || []); }
  function DATA_RATE5() { return (D.rate5 || []); }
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
    var c = calcConv(state), im = calcImpact(state), hh = calcHH(state);
    var summary = [
      ["VATSwitchVN 2027 — Vietnam VAT 8% -> 10% from 1 Jan 2027"],
      ["Generated", new Date().toLocaleString("en-GB")],
      ["Language", LANG],
      [t("r_net"), [c.net, "n"]], [t("r_vat8"), [c.vat8, "n"]], [t("r_gross8"), [c.gross8, "n"]],
      [t("r_vat10"), [c.vat10, "n"]], [t("r_gross10"), [c.gross10, "n"]], [t("r_up"), [c.up, "n"]], [t("r_uppct"), [c.upPct, "n"]],
      [t("r_keepnet"), [c.keepNet, "n"]], [t("r_loss"), [c.loss, "n"]], [t("r_losspct"), [c.lossPct, "n"]],
      [t("i_pay") + " 2026", [im.pay26, "n"]], [t("i_pay") + " 2027", [im.pay27, "n"]], [t("t3_col_diff"), [im.pay27 - im.pay26, "n"]],
      [t("h_rate") + " 2026", hh.exempt ? "—" : rateStr(hh.r26)], [t("h_rate") + " 2027", hh.exempt ? "—" : rateStr(hh.r27)],
      [t("h_tax") + " 2026", [hh.t26, "n"]], [t("h_tax") + " 2027", [hh.t27, "n"]]
    ];
    var ps = [
      ["Field", "Value", "Unit"],
      [t("r_net"), [c.net, "n"], "VND"], [t("r_vat8"), [c.vat8, "n"], "VND"], [t("r_gross8"), [c.gross8, "n"], "VND"],
      [t("r_vat10"), [c.vat10, "n"], "VND"], [t("r_gross10"), [c.gross10, "n"], "VND"], [t("r_up"), [c.up, "n"], "VND"],
      [t("r_uppct"), [c.upPct, "n"], "%"], [t("r_keepnet"), [c.keepNet, "n"], "VND"], [t("r_keepvat"), [c.keepVat, "n"], "VND"],
      [t("r_loss"), [c.loss, "n"], "VND"], [t("r_losspct"), [c.lossPct, "n"], "%"],
      [], [t("t1_opt_h")],
      [t("opt_head")[0], t("opt_head")[1], t("opt_head")[2], t("opt_head")[3]],
      [t("opt_a"), [c.gross10, "n"], [c.net, "n"], [c.vat10, "n"]],
      [t("opt_b"), [c.gross8, "n"], [c.keepNet, "n"], [c.keepVat, "n"]],
      [t("opt_c"), [c.pGross, "n"], [c.pNet, "n"], [c.pVat, "n"]],
      [], [t("t1_quick_h")], t("q_head")
    ];
    [30000, 50000, 100000, 200000, 500000, 1000000].forEach(function (n) {
      ps.push([[n, "n"], [n * 1.08, "n"], [n * 1.10, "n"], [n * 0.02, "n"], [n / 1.10, "n"]]);
    });
    var cat = [["Category", value()], [t("t2_2026"), (CAT[state.kCat] || CAT.std10)[0]], [t("t2_2027"), (CAT[state.kCat] || CAT.std10)[1]], [], [t("t2_excl_h")], ["#", t("t2_cat_lbl")]];
    function value() { return t("cat_" + (state.kCat || "std10")); }
    (D.excluded || []).forEach(function (x, i) { cat.push([i + 1, x]); });
    cat.push([], [t("t2_rate5_h")], ["#", t("t2_cat_lbl")]);
    (D.rate5 || []).forEach(function (x, i) { cat.push([i + 1, x]); });
    var imp = [
      ["Item", "2026 (8%)", "2027 (10%)", "Change"],
      [t("i_out"), [im.out26, "n"], [im.out27, "n"], [im.out27 - im.out26, "n"]],
      [t("i_in"), [im.in26, "n"], [im.in27, "n"], [im.in27 - im.in26, "n"]],
      [t("i_pay"), [im.pay26, "n"], [im.pay27, "n"], [im.pay27 - im.pay26, "n"]],
      [t("i_gross"), [im.g26, "n"], [im.g27, "n"], [im.g27 - im.g26, "n"]],
      [t("i_keepnet"), [im.keepNet, "n"], "", ""],
      [], [t("t3_b_res_h")], ["Item", "2026", "2027", "Change"],
      [t("h_rate"), hh.exempt ? "—" : hh.r26, hh.exempt ? "—" : hh.r27, ""],
      [t("h_tax"), [hh.t26, "n"], [hh.t27, "n"], [hh.d, "n"]],
      [], [t("t3_rev_lbl"), [im.rev, "n"]], [t("t3_buypct_lbl"), [im.bp, "n"]], [t("t3_hrev_lbl"), [hh.rev, "n"]], [t("t3_sector_lbl"), (DATA.hhRates[state.hSector] || DATA.hhRates.dist).name[LANG]]
    ];
    var chk = [["#", t("t4_chk_h"), "Done"]];
    t("t4_chk").forEach(function (x, i) { chk.push([i + 1, x, state.checks[i] ? "YES" : "NO"]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, String(state[k])]); });
    for (var i = 0; i < NCHK; i++) inputs.push(["check_" + (i + 1), state.checks[i] ? "YES" : "NO"]);
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Price_Switch", ps) + sheet("Catalog", cat) + sheet("Impact", imp) +
      sheet("Checklist", chk) + sheet("Inputs", inputs) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "VATSwitchVN_" + LANG + ".xls";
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
    var c = calcConv(state), im = calcImpact(state), hh = calcHH(state);
    var lines = [];
    lines.push("VATSwitchVN 2027 — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("r_net") + ": " + dong(c.net) + " · " + t("r_vat8") + ": " + dong(c.vat8) + " · " + t("r_gross8") + ": " + dong(c.gross8));
    lines.push(t("r_vat10") + ": " + dong(c.vat10) + " · " + t("r_gross10") + ": " + dong(c.gross10) + " · " + t("r_up") + ": +" + dong(c.up) + " (+" + pctStr(c.upPct, 2) + ")");
    lines.push(t("r_keepnet") + ": " + dong(c.keepNet) + " · " + t("r_loss") + ": −" + dong(c.loss) + " (−" + pctStr(c.lossPct, 2) + ")");
    lines.push(t("i_pay") + ": " + dong(im.pay26) + " → " + dong(im.pay27) + " (+" + dong(im.pay27 - im.pay26) + ")");
    lines.push(t("h_rate") + ": " + (hh.exempt ? "—" : rateStr(hh.r26) + " → " + rateStr(hh.r27)) + " · " + t("h_tax") + ": " + dong(hh.t26) + " → " + dong(hh.t27));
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
  var FIELDS = { "c-net": "cNet", "c-gross": "cGross", "c-partial": "cPartial", "i-rev": "iRev", "i-buypct": "iBuyPct", "h-rev": "hRev" };
  var SELECTS = { "ct-cat": "kCat", "h-sector": "hSector" };
  function dispVal(k) {
    if (k === "cPartial" || k === "iBuyPct") { var s = String(state[k]); return LANG === "vi" ? s.replace(".", ",") : s; }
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
  function applyPreset(id) {
    var p = null;
    (DATA.presets || []).forEach(function (x) { if (x.id === id) p = x; });
    if (!p) return;
    state.cNet = p.net; state.cGross = p.net * 1.08; state.cEdit = "net";
    saveState(); syncInputs(); renderAll();
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var key = FIELDS[id];
      var handler = function () {
        var v = parseNum(el.value);
        if (key === "cNet" || key === "cGross" || key === "iRev" || key === "hRev") v = Math.max(0, v);
        if (key === "iBuyPct") v = clamp(v, 0, 100);
        state[key] = v;
        if (key === "cNet") { state.cGross = v * 1.08; state.cEdit = "net"; var g = $("#c-gross"); if (g) g.value = fmtInt(state.cGross); }
        else if (key === "cGross") { state.cNet = v / 1.08; state.cEdit = "gross"; var n = $("#c-net"); if (n) n.value = fmtInt(state.cNet); }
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
      el.addEventListener("change", function () { state[SELECTS[id]] = el.value; saveState(); renderAll(); });
    });
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.addEventListener("click", function () { applyPreset(b.getAttribute("data-preset")); });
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
      var c = calcConv(state), im = calcImpact(state);
      var arr = getScenarios();
      var meta = String(t("tpl_meta")).replace("{a}", dong(c.net)).replace("{b}", dong(im.pay27));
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
