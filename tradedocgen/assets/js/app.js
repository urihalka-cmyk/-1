/* ==========================================================================
   TradeDocGen — app.js
   Commercial Invoice · Packing List · Certificate of Origin check
   Pro license (Gumroad) · templates · print/PDF · Excel (.xls) export
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.TDG_CONFIG || {};
  var I18N = window.TDG_I18N || {};
  var LANG = (document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
  if (!I18N[LANG]) LANG = "en";
  var T = I18N[LANG] || {};
  var LOCALE = { en: "en-US", ko: "ko-KR", vi: "vi-VN" }[LANG] || "en-US";
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  var PAGE = document.documentElement.getAttribute("data-page") || "index";
  var GUM = {
    productUrl: CONFIG.proProductUrl || "",
    checkoutUrl: CONFIG.proCheckoutUrl || CONFIG.proProductUrl || "",
    licenseProductId: CONFIG.licenseProductId || "",
    licenseEndpoint: CONFIG.licenseEndpoint || "https://api.gumroad.com/v2/licenses/verify"
  };
  var FREE_MAX = CONFIG.freeMaxItems || 3;
  var PRO_STORE = "tdg_pro_v1";
  var DRAFT_STORE = "tdg_draft_v1";
  var TPL_STORE = "tdg_templates_v1";
  var SITE_HOST = String(CONFIG.siteUrl || "").replace(/^https?:\/\//, "");

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escXml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function toNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var n = parseFloat(String(v == null ? "" : v).replace(/,/g, "").replace(/\s/g, ""));
    return isFinite(n) ? n : 0;
  }
  function fmtNum(v, minDec, maxDec) {
    if (!isFinite(v)) return "—";
    if (minDec == null) minDec = 0;
    if (maxDec == null) maxDec = Math.max(minDec, 2);
    try {
      return v.toLocaleString(LOCALE, { minimumFractionDigits: minDec, maximumFractionDigits: maxDec });
    } catch (e) {
      return String(Math.round(v * 100) / 100);
    }
  }
  function fmtMoney(v, cur) {
    cur = cur || "USD";
    var dec = (cur === "VND" || cur === "KRW") ? 0 : 2;
    return cur + "\u00A0" + fmtNum(v, dec, dec);
  }
  function fmtKg(v) { return fmtNum(v, 0, 2); }
  function fmtCbm(v) { return fmtNum(v, 3, 3); }
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) return String(iso || "—");
    return m[3] + "/" + m[2] + "/" + m[1];
  }
  function nowDate() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  /* ------------------------------------------------------------------ toast */
  var toastTimer = null;
  function toast(msg) {
    var box = $("#toast");
    if (!box) return;
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove("show"); }, 2800);
  }

  /* ------------------------------------------------------------------ theme */
  (function initTheme() {
    var btn = $("#theme-toggle");
    function sync() {
      if (!btn) return;
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      btn.textContent = dark ? "☀️" : "🌙";
      btn.setAttribute("aria-pressed", dark ? "true" : "false");
    }
    on(btn, "click", function () {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      var next = dark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("tdg_theme", next); } catch (e) {}
      sync();
    });
    sync();
  })();

  /* ------------------------------------------------------------------ modals */
  function openModal(id) {
    var m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    document.body.style.overflow = "hidden";
  }
  function closeModals() {
    $$(".modal-backdrop").forEach(function (m) { m.hidden = true; });
    document.body.style.overflow = "";
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    var opener = t.closest ? t.closest("[data-open-pro]") : null;
    if (opener) { e.preventDefault(); openModal("pro-modal"); return; }
    var tpl = t.closest ? t.closest("[data-open-templates]") : null;
    if (tpl) {
      e.preventDefault();
      if (document.getElementById("tpl-modal")) { renderTemplates(); openModal("tpl-modal"); }
      else location.href = ROOT + "index.html#generator";
      return;
    }
    if (t.closest && t.closest("[data-close-modal]")) { closeModals(); return; }
    if (t.classList && t.classList.contains("modal-backdrop")) closeModals();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModals(); });

  /* ------------------------------------------------------------------ Pro state */
  var Pro = {
    read: function () {
      try { return JSON.parse(localStorage.getItem(PRO_STORE) || "{}") || {}; } catch (e) { return {}; }
    },
    write: function (o) {
      try { localStorage.setItem(PRO_STORE, JSON.stringify(o || {})); } catch (e) {}
    },
    isActive: function () { return !!this.read().active; }
  };
  var pendingProAction = null;
  function requirePro(fn) {
    if (Pro.isActive()) { fn(); return true; }
    pendingProAction = fn;
    openModal("pro-modal");
    return false;
  }
  function updateProUI() {
    var active = Pro.isActive();
    var box = $("#pro-active-box");
    var cta = $("#pro-cta-box");
    var lic = $("#pro-license-box");
    if (box) box.hidden = !active;
    if (cta) cta.hidden = active;
    if (lic) lic.hidden = active;
    $$("[data-pro-hide]").forEach(function (el) { el.hidden = active; });
    var keyInput = $("#pro-license-input");
    var st = Pro.read();
    if (keyInput && st.key && !active && !keyInput.value) keyInput.value = st.key;
    var pill = $("#pro-state-pill");
    if (pill) pill.hidden = !active;
    document.documentElement.setAttribute("data-pro", active ? "active" : "free");
    if (typeof window.__tdgRefreshPro === "function") window.__tdgRefreshPro(active);
  }
  function setLicenseMsg(msg, kind) {
    var el = $("#pro-license-msg");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "license-msg " + (kind || "muted");
  }
  function verifyLicense(key) {
    var body = new URLSearchParams();
    body.set("product_id", GUM.licenseProductId);
    body.set("license_key", key);
    body.set("increment_uses_count", "false");
    return fetch(GUM.licenseEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString()
    }).then(function (res) {
      return res.json().then(function (data) { return { ok: res.ok, data: data }; });
    });
  }
  function purchaseIsValid(d) {
    if (!d || d.success !== true || !d.purchase) return false;
    var p = d.purchase;
    if (p.refunded || p.chargebacked || p.disputed) return false;
    return true;
  }
  function onProActivated() {
    updateProUI();
    toast(T.toast_pro_active || "Pro activated");
    var fn = pendingProAction;
    pendingProAction = null;
    if (fn) setTimeout(fn, 60);
  }
  function initLicenseUI() {
    var btn = $("#pro-verify-btn");
    var input = $("#pro-license-input");
    on(btn, "click", function () {
      var key = (input && input.value ? input.value : "").trim();
      if (!key) { setLicenseMsg(T.license_empty || "Please enter your license key.", "warn"); return; }
      btn.disabled = true;
      setLicenseMsg(T.license_checking || "Checking your license key…", "muted");
      verifyLicense(key).then(function (r) {
        btn.disabled = false;
        var d = r.data || {};
        if (purchaseIsValid(d)) {
          Pro.write({ key: key, active: true, verifiedAt: new Date().toISOString(), email: (d.purchase && d.purchase.email) || "" });
          setLicenseMsg(T.license_ok || "License verified — Pro is active on this device.", "ok");
          onProActivated();
        } else if (d.success === false) {
          setLicenseMsg(T.license_invalid || "That license key is not valid.", "err");
        } else {
          Pro.write({ key: key, pending: true });
          setLicenseMsg(T.license_pending || "Could not reach Gumroad right now. Your key is saved — try again later.", "warn");
        }
      }).catch(function () {
        btn.disabled = false;
        Pro.write({ key: key, pending: true });
        setLicenseMsg(T.license_pending || "Could not reach Gumroad right now. Your key is saved — try again later.", "warn");
      });
    });
    on(input, "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (btn) btn.click(); } });
    on($("#pro-deactivate"), "click", function () {
      Pro.write({});
      setLicenseMsg("", "muted");
      updateProUI();
      toast(T.license_deactivated || "Pro deactivated on this device.");
    });
    var st = Pro.read();
    if (st.key && !st.active) {
      verifyLicense(st.key).then(function (r) {
        if (purchaseIsValid(r.data)) {
          Pro.write({ key: st.key, active: true, verifiedAt: new Date().toISOString(), email: (r.data.purchase && r.data.purchase.email) || "" });
          updateProUI();
          toast(T.license_ok || "License verified — Pro is active.");
        }
      }).catch(function () {});
    }
  }
  updateProUI();
  initLicenseUI();

  /* ====================================================================== APP (index page only) */
  if (PAGE !== "index" || !$("#paper")) return;

  /* ------------------------------------------------------------------ data */
  function sampleData() {
    return {
      invoice: {
        no: "TDG-2026-001",
        date: nowDate(),
        currency: "USD",
        incoterm: "CIF",
        payment: "T/T 30 days after B/L date",
        origin: "Viet Nam",
        portLoad: "Hai Phong, Vietnam",
        portDischarge: "Busan, Korea",
        vessel: "SITC YOKOHAMA V.2612S",
        marks: "HSG / BUSAN / C/NO. 1-UP / MADE IN VIETNAM",
        notes: "Goods of Vietnamese origin. Export packing included. Bank charges outside Vietnam are for the buyer's account.",
        freight: "1800",
        insurance: "300"
      },
      seller: { name: "VIET NAM ABC EXPORT JSC", addr: "18 Nguyen Van Linh, Hai Chau, Da Nang, Vietnam", tax: "0312345678", contact: "+84 236 3888 999 · sales@abc-export.vn" },
      buyer: { name: "HANSU TRADING CO., LTD", addr: "45 Teheran-ro, Gangnam-gu, Seoul, Korea", tax: "123-45-67890", contact: "+82 2 555 0123 · trade@hansu.co.kr" },
      items: [
        { desc: "Roasted cashew nuts W320 (vacuum pack 500g × 20/carton)", hs: "2008.19.00", qty: "200", unit: "CTN", price: "210", pkgs: "200", nw: "4000", gw: "4400", l: "40", w: "30", h: "25" },
        { desc: "Robusta green coffee beans Grade 2, 60 kg / jute bag", hs: "0901.11.00", qty: "100", unit: "BAG", price: "165", pkgs: "100", nw: "6000", gw: "6100", l: "110", w: "70", h: "20" },
        { desc: "Handmade rattan basket set (3 pcs), export carton", hs: "4602.19.90", qty: "150", unit: "CTN", price: "88", pkgs: "150", nw: "1350", gw: "1650", l: "60", w: "45", h: "40" }
      ],
      origin: { agreement: "evfta", value: "70000", vnm: "26000", ceiling: "40", cth: false }
    };
  }
  function newItem() {
    return { desc: "", hs: "", qty: "1", unit: "PCS", price: "", pkgs: "1", nw: "", gw: "", l: "", w: "", h: "" };
  }
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT_STORE) || "null");
      if (d && d.invoice && d.seller && d.buyer && Array.isArray(d.items)) {
        if (!d.origin) d.origin = sampleData().origin;
        return d;
      }
    } catch (e) {}
    return null;
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_STORE, JSON.stringify(state)); } catch (e) {}
  }

  var state = loadDraft() || sampleData();
  var activeTab = "invoice";

  /* ------------------------------------------------------------------ form mapping */
  var FIELD_MAP = {
    "inv-no": ["invoice", "no"], "inv-date": ["invoice", "date"], "inv-currency": ["invoice", "currency"],
    "inv-incoterm": ["invoice", "incoterm"], "inv-payment": ["invoice", "payment"], "inv-origin": ["invoice", "origin"],
    "inv-port-load": ["invoice", "portLoad"], "inv-port-discharge": ["invoice", "portDischarge"], "inv-vessel": ["invoice", "vessel"],
    "inv-marks": ["invoice", "marks"], "inv-notes": ["invoice", "notes"], "inv-freight": ["invoice", "freight"], "inv-insurance": ["invoice", "insurance"],
    "seller-name": ["seller", "name"], "seller-addr": ["seller", "addr"], "seller-tax": ["seller", "tax"], "seller-contact": ["seller", "contact"],
    "buyer-name": ["buyer", "name"], "buyer-addr": ["buyer", "addr"], "buyer-tax": ["buyer", "tax"], "buyer-contact": ["buyer", "contact"],
    "org-agreement": ["origin", "agreement"], "org-value": ["origin", "value"], "org-vnm": ["origin", "vnm"], "org-ceiling": ["origin", "ceiling"]
  };

  function syncForm() {
    Object.keys(FIELD_MAP).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var m = FIELD_MAP[id];
      var v = state[m[0]] && state[m[0]][m[1]] != null ? state[m[0]][m[1]] : "";
      el.value = String(v);
    });
    var cth = $("#org-cth");
    if (cth) cth.checked = !!state.origin.cth;
  }

  /* ------------------------------------------------------------------ calculations */
  function itemAmount(it) { return toNum(it.qty) * toNum(it.price); }
  function itemCbm(it) { return toNum(it.l) * toNum(it.w) * toNum(it.h) / 1000000 * toNum(it.pkgs); }
  function totals(st) {
    var sub = 0, pkgs = 0, nw = 0, gw = 0, cbm = 0;
    st.items.forEach(function (it) {
      sub += itemAmount(it); pkgs += toNum(it.pkgs); nw += toNum(it.nw); gw += toNum(it.gw); cbm += itemCbm(it);
    });
    var freight = toNum(st.invoice.freight), insurance = toNum(st.invoice.insurance);
    return { sub: sub, freight: freight, insurance: insurance, total: sub + freight + insurance, pkgs: pkgs, nw: nw, gw: gw, cbm: cbm };
  }
  function originCalc(o) {
    var ag = o.agreement || "evfta";
    var isEv = ag === "evfta";
    var value = toNum(o.value), vnm = toNum(o.vnm);
    var ceiling = isEv ? clamp(toNum(o.ceiling), 0, 100) : 40;
    var share = value > 0 ? vnm / value * 100 : 0;
    var rvc = value > 0 ? (value - vnm) / value * 100 : 0;
    var passValue = value > 0 && (isEv ? share <= ceiling + 1e-9 : rvc >= 40 - 1e-9);
    var pass = passValue || !!o.cth;
    return { ag: ag, isEv: isEv, value: value, vnm: vnm, ceiling: ceiling, share: share, rvc: rvc, orig: 100 - share, passValue: passValue, pass: pass, cth: !!o.cth };
  }

  /* ------------------------------------------------------------------ document templates (HTML) */
  var SITE_FOOT = "TradeDocGen · " + SITE_HOST;

  function partyBox(lbl, p) {
    var lines = [];
    if (p.name) lines.push("<strong>" + esc(p.name) + "</strong>");
    if (p.addr) lines.push(esc(p.addr));
    var meta = [];
    if (p.tax) meta.push(T.lb_taxid + ": " + esc(p.tax));
    if (p.contact) meta.push(esc(p.contact));
    if (meta.length) lines.push('<span class="doc-muted">' + meta.join(" · ") + "</span>");
    return '<div class="doc-party"><div class="doc-lbl">' + esc(lbl) + '</div><div class="doc-val">' + lines.join("<br>") + "</div></div>";
  }
  function docFoot(extra) {
    return '<div class="doc-foot"><span>' + esc(T.lb_generated) + " · " + esc(SITE_FOOT) + "</span><span>" + esc(extra || "") + "</span></div>";
  }

  function renderInvoice(st) {
    var inv = st.invoice, tt = totals(st), cur = inv.currency || "USD";
    var rows = st.items.map(function (it, i) {
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.desc) + "</td><td>" + esc(it.hs) + '</td><td class="num">' + esc(it.qty) + "</td><td>" + esc(it.unit) + '</td><td class="num">' + fmtNum(toNum(it.price), (cur === "VND" || cur === "KRW") ? 0 : 2, (cur === "VND" || cur === "KRW") ? 0 : 2) + '</td><td class="num">' + fmtNum(itemAmount(it), (cur === "VND" || cur === "KRW") ? 0 : 2, (cur === "VND" || cur === "KRW") ? 0 : 2) + "</td></tr>";
    }).join("");
    if (!rows) rows = '<tr><td colspan="7" class="doc-muted">—</td></tr>';
    var tot = "";
    tot += '<tr><td>' + esc(T.lb_subtotal) + '</td><td class="num">' + fmtMoney(tt.sub, cur) + "</td></tr>";
    if (tt.freight > 0) tot += '<tr><td>' + esc(T.lb_freight) + '</td><td class="num">' + fmtMoney(tt.freight, cur) + "</td></tr>";
    if (tt.insurance > 0) tot += '<tr><td>' + esc(T.lb_insurance) + '</td><td class="num">' + fmtMoney(tt.insurance, cur) + "</td></tr>";
    tot += '<tr class="grand"><td>' + esc(T.lb_total) + '</td><td class="num">' + fmtMoney(tt.total, cur) + "</td></tr>";
    var kv = '<table class="doc-kv"><tbody>' +
      "<tr><td class=\"k\">" + esc(T.lb_invoice_no) + "</td><td>" + esc(inv.no) + '</td><td class="k">' + esc(T.lb_date) + "</td><td>" + esc(fmtDate(inv.date)) + '</td><td class="k">' + esc(T.lb_incoterm) + "</td><td>" + esc(inv.incoterm) + '</td><td class="k">' + esc(T.lb_currency) + "</td><td>" + esc(cur) + "</td></tr>" +
      '<tr><td class="k">' + esc(T.lb_port_load) + "</td><td>" + esc(inv.portLoad) + '</td><td class="k">' + esc(T.lb_port_discharge) + "</td><td>" + esc(inv.portDischarge) + '</td><td class="k">' + esc(T.lb_vessel) + "</td><td>" + esc(inv.vessel) + '</td><td class="k">' + esc(T.lb_origin) + "</td><td>" + esc(inv.origin) + "</td></tr>" +
      '<tr><td class="k">' + esc(T.lb_payment) + '</td><td colspan="7">' + esc(inv.payment) + "</td></tr>" +
      "</tbody></table>";
    var itemsTbl = '<table class="doc-table"><thead><tr><th>#</th><th>' + esc(T.lb_desc) + "</th><th>" + esc(T.lb_hs) + '</th><th class="num">' + esc(T.lb_qty) + "</th><th>" + esc(T.lb_unit) + '</th><th class="num">' + esc(T.lb_unit_price) + '</th><th class="num">' + esc(T.lb_amount) + "</th></tr></thead><tbody>" + rows + "</tbody></table>";
    var notes = inv.notes ? '<div class="doc-notes"><div class="doc-lbl">' + esc(T.lb_notes) + "</div>" + esc(inv.notes).replace(/\n/g, "<br>") + "</div>" : "";
    return '<div class="doc">' +
      '<div class="doc-head"><div class="doc-brand">TradeDocGen<small>' + esc(T.brand_sub) + '</small></div><div class="doc-title-wrap"><div class="doc-title">' + esc(T.doc_invoice_title) + '</div><div class="doc-no">' + esc(T.lb_no) + " " + esc(inv.no) + "</div></div></div>" +
      '<div class="doc-parties">' + partyBox(T.lb_seller, st.seller) + partyBox(T.lb_buyer, st.buyer) + "</div>" +
      kv + itemsTbl +
      '<table class="doc-totals"><tbody>' + tot + "</tbody></table>" +
      notes +
      '<div class="doc-sign"><div><div class="doc-lbl">' + esc(T.lb_for_seller) + '</div><div class="line"></div><div class="who">' + esc(st.seller.name) + "</div></div><div></div></div>" +
      docFoot("1 / 1") +
      "</div>";
  }

  function renderPL(st) {
    var inv = st.invoice, tt = totals(st);
    var rows = st.items.map(function (it, i) {
      var dim = (it.l && it.w && it.h) ? esc(it.l) + " × " + esc(it.w) + " × " + esc(it.h) : "—";
      return "<tr><td>" + (i + 1) + "</td><td>" + esc(it.desc) + "<br><span class=\"doc-muted\">" + esc(T.lb_hs) + ": " + esc(it.hs) + "</span></td><td class=\"num\">" + esc(it.qty) + " " + esc(it.unit) + "</td><td class=\"num\">" + esc(it.pkgs) + '</td><td class="num">' + fmtKg(toNum(it.nw)) + '</td><td class="num">' + fmtKg(toNum(it.gw)) + '</td><td class="num">' + dim + '</td><td class="num">' + fmtCbm(itemCbm(it)) + "</td></tr>";
    }).join("");
    if (!rows) rows = '<tr><td colspan="8" class="doc-muted">—</td></tr>';
    var kv = '<table class="doc-kv"><tbody>' +
      "<tr><td class=\"k\">" + esc(T.lb_invoice_no) + "</td><td>" + esc(inv.no) + '</td><td class="k">' + esc(T.lb_date) + "</td><td>" + esc(fmtDate(inv.date)) + '</td><td class="k">' + esc(T.lb_port_discharge) + "</td><td>" + esc(inv.portDischarge) + "</td></tr>" +
      '<tr><td class="k">' + esc(T.lb_vessel) + "</td><td>" + esc(inv.vessel) + '</td><td class="k">' + esc(T.lb_shipping_marks) + '</td><td colspan="3">' + esc(inv.marks) + "</td></tr>" +
      "</tbody></table>";
    var tbl = '<table class="doc-table"><thead><tr><th>#</th><th>' + esc(T.lb_desc) + '</th><th class="num">' + esc(T.lb_qty) + '</th><th class="num">' + esc(T.lb_pkgs) + '</th><th class="num">' + esc(T.lb_nw) + '</th><th class="num">' + esc(T.lb_gw) + '</th><th class="num">' + esc(T.lb_dims) + '</th><th class="num">' + esc(T.lb_cbm) + "</th></tr></thead><tbody>" + rows +
      '<tr class="total-row"><td colspan="3">' + esc(T.lb_pl_summary).toUpperCase() + '</td><td class="num">' + fmtNum(tt.pkgs, 0, 0) + '</td><td class="num">' + fmtKg(tt.nw) + '</td><td class="num">' + fmtKg(tt.gw) + '</td><td class="num">' + fmtCbm(tt.cbm) + ' CBM</td><td class="num">' + fmtCbm(tt.cbm) + "</td></tr></tbody></table>";
    var summary = '<div class="doc-2col"><div class="doc-party"><div class="doc-lbl">' + esc(T.lb_total_pkgs) + '</div><div class="doc-big">' + fmtNum(tt.pkgs, 0, 0) + '</div></div><div class="doc-party"><div class="doc-lbl">' + esc(T.lb_total_nw) + " / " + esc(T.lb_total_gw) + '</div><div class="doc-val"><strong>' + fmtKg(tt.nw) + " kg</strong> / <strong>" + fmtKg(tt.gw) + ' kg</strong></div></div><div class="doc-party"><div class="doc-lbl">' + esc(T.lb_total_cbm) + '</div><div class="doc-val"><strong>' + fmtCbm(tt.cbm) + " CBM</strong></div></div></div>";
    return '<div class="doc">' +
      '<div class="doc-head"><div class="doc-brand">TradeDocGen<small>' + esc(T.brand_sub) + '</small></div><div class="doc-title-wrap"><div class="doc-title">' + esc(T.doc_pl_title) + '</div><div class="doc-no">' + esc(T.lb_no) + " " + esc(inv.no) + "</div></div></div>" +
      '<div class="doc-parties">' + partyBox(T.lb_seller, st.seller) + partyBox(T.lb_buyer, st.buyer) + "</div>" +
      kv + tbl + summary +
      '<div class="doc-sign"><div><div class="doc-lbl">' + esc(T.lb_for_seller) + '</div><div class="line"></div><div class="who">' + esc(st.seller.name) + "</div></div><div></div></div>" +
      docFoot("1 / 1") +
      "</div>";
  }

  function renderOrigin(st) {
    var o = st.origin, c = originCalc(o);
    var agName = T["ag_" + c.ag] || c.ag;
    var basis = c.isEv ? T.basis_exw : T.basis_fob;
    var pct = function (v) { return fmtNum(v, 1, 1) + "%"; };
    var verdict, verdictCls = c.pass ? "pass" : "fail";
    if (c.cth) verdict = T.org_pass_psr; else if (c.passValue) verdict = T.org_pass; else verdict = T.org_fail;
    var bigNum = c.isEv ? pct(c.share) : pct(c.rvc);
    var bigLbl = c.isEv ? T.org_nom : T.org_rvc;
    var formula = c.isEv
      ? T.org_formula_nom + "\n" + fmtNum(c.vnm) + " ÷ " + fmtNum(c.value) + " × 100 = " + pct(c.share) + "   (ceiling " + fmtNum(c.ceiling, 0, 1) + "%)  →  " + (c.passValue ? "PASS" : "FAIL") + (c.cth ? "  /  PSR met" : "")
      : T.org_formula_rvc + "\n(" + fmtNum(c.value) + " − " + fmtNum(c.vnm) + ") ÷ " + fmtNum(c.value) + " × 100 = " + pct(c.rvc) + "   (≥ 40%)  →  " + (c.passValue ? "PASS" : "FAIL") + (c.cth ? "  /  PSR met" : "");
    var rule = c.isEv ? T.org_rule_evfta : (c.ag === "acfta" ? T.org_rule_acfta : T.org_rule_rvc);
    var kv = '<table class="doc-kv"><tbody>' +
      '<tr><td class="k">' + esc(T.lb_criterion) + "</td><td>" + esc(agName) + '</td><td class="k">' + esc(T.org_basis) + "</td><td>" + esc(basis) + "</td></tr>" +
      '<tr><td class="k">' + esc(T.org_value) + "</td><td>" + fmtNum(c.value) + '</td><td class="k">' + esc(T.org_vnm) + "</td><td>" + fmtNum(c.vnm) + "</td></tr>" +
      '<tr><td class="k">' + esc(c.isEv ? T.lb_ceiling : T.lb_criterion) + "</td><td>" + (c.isEv ? fmtNum(c.ceiling, 0, 1) + "%" : "RVC ≥ 40% / CTH") + '</td><td class="k">' + esc(T.lb_checked_on) + "</td><td>" + esc(fmtDate(nowDate())) + "</td></tr>" +
      "</tbody></table>";
    var check = "<ol class=\"doc-check\">" + T.org_checklist.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>";
    var stmt = c.isEv ? '<div class="doc-party" style="margin-top:10px"><div class="doc-lbl">' + esc(T.org_statement_title) + '</div><div class="doc-val">' + esc(T.org_statement_text) + "</div></div>" : "";
    return '<div class="doc">' +
      '<div class="doc-head"><div class="doc-brand">TradeDocGen<small>' + esc(T.brand_sub) + '</small></div><div class="doc-title-wrap"><div class="doc-title" style="font-size:16px">' + esc(T.doc_origin_title) + '</div><div class="doc-no">' + esc(st.invoice.no) + " · " + esc(fmtDate(nowDate())) + "</div></div></div>" +
      '<div class="doc-2col" style="margin-bottom:12px">' +
      '<div class="doc-party"><div class="doc-lbl">' + esc(bigLbl) + '</div><div class="doc-big">' + bigNum + '</div><div class="doc-muted">' + (c.isEv ? "EXW " + fmtNum(c.value) + " → VNM " + fmtNum(c.vnm) : "FOB " + fmtNum(c.value) + " → VNM " + fmtNum(c.vnm)) + "</div></div>" +
      '<div class="doc-party"><div class="doc-lbl">' + esc(T.org_result) + '</div><div style="margin-top:6px"><span class="doc-verdict ' + verdictCls + '">' + esc(verdict) + "</span></div></div>" +
      "</div>" +
      kv +
      '<div class="doc-formula">' + esc(formula) + "</div>" +
      '<p class="doc-muted" style="margin:8px 0 0">' + esc(rule) + "</p>" +
      '<div class="doc-lbl" style="margin-top:12px">' + esc(T.org_checklist_title) + "</div>" + check +
      stmt +
      '<p class="doc-muted" style="margin-top:10px">' + esc(T.org_disclaimer) + "</p>" +
      docFoot("1 / 1") +
      "</div>";
  }

  /* ------------------------------------------------------------------ render */
  function renderPaper() {
    var el = $("#paper");
    if (!el) return;
    var html;
    if (activeTab === "pl") html = renderPL(state);
    else if (activeTab === "origin") html = renderOrigin(state);
    else html = renderInvoice(state);
    el.innerHTML = html;
    var pro = Pro.isActive();
    el.classList.toggle("free-preview", !pro);
    el.setAttribute("data-wm", T.watermark || "");
  }
  function updateOriginPanel() {
    var ag = state.origin.agreement || "evfta";
    var isEv = ag === "evfta";
    var basisEl = $("#org-basis");
    if (basisEl) basisEl.textContent = isEv ? T.basis_exw : T.basis_fob;
    var wrap = $("#org-ceiling-wrap");
    if (wrap) wrap.hidden = !isEv;
    var note = $("#org-rule-note");
    if (note) note.textContent = isEv ? T.org_rule_evfta : (ag === "acfta" ? T.org_rule_acfta : T.org_rule_rvc);
    var cn = $("#org-ceiling-note");
    if (cn) cn.hidden = !isEv;
  }
  function setTab(tab) {
    activeTab = tab;
    $$(".out-tab").forEach(function (b) {
      var on_ = b.getAttribute("data-out-tab") === tab;
      b.classList.toggle("active", on_);
      b.setAttribute("aria-selected", on_ ? "true" : "false");
    });
    var panel = $("#origin-panel");
    if (panel) panel.hidden = tab !== "origin";
    updateOriginPanel();
    renderPaper();
  }

  /* ------------------------------------------------------------------ items editor */
  function itemRowHtml(it, i) {
    var amount = fmtNum(itemAmount(it), 0, 2);
    var cbm = fmtCbm(itemCbm(it));
    function numInput(f, cls) {
      return '<input data-f="' + f + '" type="number" inputmode="decimal" step="any" class="num" value="' + esc(it[f] == null ? "" : it[f]) + '" aria-label="' + f + '">';
    }
    return '<tr data-idx="' + i + '">' +
      '<td><input data-f="desc" type="text" value="' + esc(it.desc || "") + '" aria-label="' + esc(T.col_desc) + '"></td>' +
      '<td><input data-f="hs" type="text" value="' + esc(it.hs || "") + '" aria-label="' + esc(T.col_hs) + '"></td>' +
      "<td>" + numInput("qty") + "</td>" +
      '<td><input data-f="unit" type="text" value="' + esc(it.unit || "") + '" aria-label="' + esc(T.col_unit) + '"></td>' +
      "<td>" + numInput("price") + "</td>" +
      '<td class="out-cell" data-out="amount">' + amount + "</td>" +
      "<td>" + numInput("pkgs") + "</td>" +
      "<td>" + numInput("nw") + "</td>" +
      "<td>" + numInput("gw") + "</td>" +
      "<td>" + numInput("l") + "</td>" +
      "<td>" + numInput("w") + "</td>" +
      "<td>" + numInput("h") + "</td>" +
      '<td class="out-cell" data-out="cbm">' + cbm + "</td>" +
      '<td><button type="button" class="item-del" data-del="' + i + '" aria-label="' + esc(T.del_aria) + '">✕</button></td>' +
      "</tr>";
  }
  function renderItems() {
    var body = $("#items-body");
    if (!body) return;
    body.innerHTML = state.items.map(itemRowHtml).join("");
  }
  function refreshRowOut(idx) {
    var tr = $('#items-body tr[data-idx="' + idx + '"]');
    if (!tr) return;
    var it = state.items[idx];
    var a = tr.querySelector('[data-out="amount"]');
    var c = tr.querySelector('[data-out="cbm"]');
    if (a) a.textContent = fmtNum(itemAmount(it), 0, 2);
    if (c) c.textContent = fmtCbm(itemCbm(it));
  }

  var itemsBody = $("#items-body");
  on(itemsBody, "input", function (e) {
    var inp = e.target;
    if (!inp || !inp.getAttribute) return;
    var f = inp.getAttribute("data-f");
    if (!f) return;
    var tr = inp.closest("tr");
    if (!tr) return;
    var idx = parseInt(tr.getAttribute("data-idx"), 10);
    if (!(idx >= 0 && idx < state.items.length)) return;
    state.items[idx][f] = inp.value;
    refreshRowOut(idx);
    saveDraft();
    renderPaper();
  });
  on(itemsBody, "click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-del]") : null;
    if (!btn) return;
    var idx = parseInt(btn.getAttribute("data-del"), 10);
    if (!(idx >= 0 && idx < state.items.length)) return;
    state.items.splice(idx, 1);
    renderItems();
    saveDraft();
    renderPaper();
  });
  on($("#btn-add-item"), "click", function () {
    if (state.items.length >= FREE_MAX && !Pro.isActive()) {
      toast(T.toast_limit || "Free plan: up to 3 items.");
      openModal("pro-modal");
      return;
    }
    state.items.push(newItem());
    renderItems();
    saveDraft();
    renderPaper();
    var rows = $$("#items-body tr");
    var last = rows[rows.length - 1];
    if (last) { var d = last.querySelector('[data-f="desc"]'); if (d) d.focus(); }
  });

  /* ------------------------------------------------------------------ form events */
  var formEl = $("#doc-form");
  on(formEl, "input", function (e) {
    var el = e.target;
    if (!el || !el.id) return;
    var m = FIELD_MAP[el.id];
    if (m) {
      state[m[0]][m[1]] = el.value;
      saveDraft();
      renderPaper();
    }
  });
  on($("#org-agreement"), "change", function () {
    state.origin.agreement = $("#org-agreement").value;
    updateOriginPanel();
    saveDraft();
    renderPaper();
  });
  on($("#org-ceiling"), "input", function () {
    state.origin.ceiling = $("#org-ceiling").value;
    saveDraft();
    renderPaper();
  });
  on($("#org-value"), "input", function () { state.origin.value = $("#org-value").value; saveDraft(); renderPaper(); });
  on($("#org-vnm"), "input", function () { state.origin.vnm = $("#org-vnm").value; saveDraft(); renderPaper(); });
  on($("#org-cth"), "change", function () { state.origin.cth = $("#org-cth").checked; saveDraft(); renderPaper(); });

  $$(".out-tab").forEach(function (b) {
    on(b, "click", function () { setTab(b.getAttribute("data-out-tab")); });
  });

  on($("#btn-sample"), "click", function () {
    state = sampleData();
    syncForm(); renderItems(); updateOriginPanel(); renderPaper(); saveDraft();
  });
  on($("#btn-reset"), "click", function () {
    state = sampleData();
    syncForm(); renderItems(); updateOriginPanel(); renderPaper(); saveDraft();
    toast(T.toast_reset || "Reset");
  });

  /* ------------------------------------------------------------------ copy */
  on($("#btn-copy"), "click", function () {
    var el = $("#paper");
    var text = el ? (el.innerText || el.textContent || "") : "";
    function done() { toast(T.toast_copied || "Copied"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  });
  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ print / PDF */
  var DOC_CSS = [
    "@page{size:A4;margin:12mm}",
    "*{box-sizing:border-box}",
    "body{margin:0;color:#14202e;font-family:'Inter','Noto Sans KR','Segoe UI',Arial,sans-serif;font-size:11.5px;line-height:1.5;background:#fff}",
    ".pgbrk{page-break-before:always}",
    ".doc{font-size:11.5px;line-height:1.45}",
    ".doc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;border-bottom:2px solid #14202e;padding-bottom:8px;margin-bottom:12px}",
    ".doc-brand{font-weight:800;font-size:14px}.doc-brand small{display:block;font-weight:500;font-size:9.5px;color:#5a6a80}",
    ".doc-title-wrap{text-align:right}.doc-title{font-size:20px;font-weight:800;letter-spacing:.14em;line-height:1.15}.doc-no{font-size:11px;color:#44546a;font-weight:600}",
    ".doc-parties{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px}",
    ".doc-party{border:1px solid #b8c4d4;border-radius:5px;padding:7px 9px;background:#f8fafd}",
    ".doc-lbl{font-size:9px;text-transform:uppercase;letter-spacing:.08em;color:#5a6a80;font-weight:700;margin-bottom:2px}",
    ".doc-val{font-size:11.5px;white-space:pre-wrap;word-break:break-word}",
    "table.doc-kv{width:100%;border-collapse:collapse;margin-bottom:10px;font-size:11px}",
    "table.doc-kv td{border:1px solid #b8c4d4;padding:4px 7px;vertical-align:top}",
    "table.doc-kv td.k{background:#f1f5fb;font-weight:700;color:#3d4d63;width:14%;white-space:nowrap}",
    "table.doc-table{width:100%;border-collapse:collapse;font-size:11px;margin-bottom:9px}",
    "table.doc-table th,table.doc-table td{border:1px solid #a9b6c7;padding:4px 6px;vertical-align:top}",
    "table.doc-table th{background:#e8eef8;font-weight:700;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#26364b}",
    "table.doc-table td.num,table.doc-table th.num{text-align:right;white-space:nowrap}",
    "table.doc-table tr.total-row td{font-weight:800;background:#f1f5fb}",
    ".doc-totals{margin-left:auto;width:52%;border-collapse:collapse;font-size:11.5px;margin-bottom:10px}",
    ".doc-totals td{padding:3px 8px;border-bottom:1px solid #cdd8e6}.doc-totals td.num{text-align:right;white-space:nowrap}",
    ".doc-totals tr.grand td{border-top:2px solid #14202e;border-bottom:2px solid #14202e;font-weight:800;font-size:13px;padding-top:6px;padding-bottom:6px;background:#f8fafd}",
    ".doc-notes{border-top:1px dashed #b8c4d4;padding-top:7px;margin-top:5px;font-size:11px}",
    ".doc-sign{display:flex;justify-content:space-between;gap:20px;margin-top:22px;font-size:10.5px}",
    ".doc-sign>div{width:46%}.doc-sign .line{border-bottom:1px solid #14202e;height:32px;margin-bottom:4px}.doc-sign .who{font-weight:700}",
    ".doc-foot{margin-top:14px;padding-top:5px;border-top:1px solid #cdd8e6;font-size:9px;color:#6b7a90;display:flex;justify-content:space-between;gap:10px}",
    ".doc-verdict{display:inline-block;border-radius:999px;padding:4px 12px;font-weight:800;font-size:12px}",
    ".doc-verdict.pass{background:#dcf5e8;color:#0a6b45;border:1px solid #8fd6b2}.doc-verdict.fail{background:#fde4e1;color:#a62a1e;border:1px solid #edaaa1}",
    ".doc-big{font-size:24px;font-weight:800;line-height:1.1}.doc-muted{color:#5a6a80;font-size:10px}",
    ".doc-check{margin:5px 0 0;padding-left:18px;font-size:11px}.doc-check li{margin-bottom:3px}",
    ".doc-formula{font-family:Menlo,Consolas,monospace;background:#f1f5fb;border:1px solid #cdd8e6;border-radius:5px;padding:6px 9px;font-size:10.5px;white-space:pre-wrap}",
    ".doc-2col{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:9px}"
  ].join("\n");

  function safeName(s) {
    return String(s || "document").replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "document";
  }
  function printDocs(which) {
    var docs, title;
    var invNo = safeName(state.invoice.no || "no-number");
    if (which === "all") {
      docs = [renderInvoice(state), renderPL(state), renderOrigin(state)];
      title = "TradeDocSet_" + invNo;
    } else if (activeTab === "pl") {
      docs = [renderPL(state)]; title = "Packing_List_" + invNo;
    } else if (activeTab === "origin") {
      docs = [renderOrigin(state)]; title = "CO_Origin_Check_" + invNo;
    } else {
      docs = [renderInvoice(state)]; title = "Commercial_Invoice_" + invNo;
    }
    var win = window.open("", "_blank");
    if (!win) { toast(T.toast_popup_blocked || "Please allow pop-ups."); return; }
    var html = "<!doctype html><html lang=\"" + LANG + "\"><head><meta charset=\"utf-8\"><title>" + esc(title) + "</title><style>" + DOC_CSS + "</style></head><body>" + docs.join('<div class="pgbrk"></div>') + "<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},300);};<\/script></body></html>";
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  on($("#btn-print"), "click", function () { requirePro(function () { printDocs("current"); }); });
  on($("#btn-print-all"), "click", function () { requirePro(function () { printDocs("all"); }); });

  /* ------------------------------------------------------------------ Excel (.xls) export (SpreadsheetML 2003) */
  function xmlCell(v, style, type) {
    var isNum = type === "Number" || (type == null && typeof v === "number" && isFinite(v));
    var t = isNum ? "Number" : "String";
    var data = isNum ? String(v) : escXml(v == null ? "" : v);
    return "<Cell" + (style ? ' ss:StyleID="' + style + '"' : "") + "><Data ss:Type=\"" + t + "\">" + data + "</Data></Cell>";
  }
  function xmlRow(cells) { return "<Row>" + cells.join("") + "</Row>"; }
  function xmlSheet(name, rows) {
    return '<Worksheet ss:Name="' + escXml(name) + '"><Table>' + rows.join("") + "</Table></Worksheet>";
  }
  function buildXls() {
    var inv = state.invoice, tt = totals(state), cur = inv.currency || "USD", o = state.origin, c = originCalc(o);
    var money = function (v) { return Math.round(v * 100) / 100; };
    var ci = [];
    ci.push(xmlRow([xmlCell("COMMERCIAL INVOICE", "title")]));
    ci.push(xmlRow([xmlCell(T.lb_invoice_no, "b"), xmlCell(inv.no), xmlCell(T.lb_date, "b"), xmlCell(fmtDate(inv.date)), xmlCell(T.lb_incoterm, "b"), xmlCell(inv.incoterm), xmlCell(T.lb_currency, "b"), xmlCell(cur)]));
    ci.push(xmlRow([xmlCell(T.lb_payment, "b"), xmlCell(inv.payment), xmlCell(T.lb_origin, "b"), xmlCell(inv.origin)]));
    ci.push(xmlRow([xmlCell(T.lb_seller, "b"), xmlCell(state.seller.name), xmlCell(T.lb_taxid, "b"), xmlCell(state.seller.tax)]));
    ci.push(xmlRow([xmlCell(T.f_seller_addr, "b"), xmlCell(state.seller.addr), xmlCell(T.f_seller_contact, "b"), xmlCell(state.seller.contact)]));
    ci.push(xmlRow([xmlCell(T.lb_buyer, "b"), xmlCell(state.buyer.name), xmlCell(T.lb_taxid, "b"), xmlCell(state.buyer.tax)]));
    ci.push(xmlRow([xmlCell(T.f_buyer_addr, "b"), xmlCell(state.buyer.addr), xmlCell(T.f_buyer_contact, "b"), xmlCell(state.buyer.contact)]));
    ci.push(xmlRow([xmlCell(T.lb_port_load, "b"), xmlCell(inv.portLoad), xmlCell(T.lb_port_discharge, "b"), xmlCell(inv.portDischarge)]));
    ci.push(xmlRow([xmlCell(T.lb_vessel, "b"), xmlCell(inv.vessel), xmlCell(T.lb_origin, "b"), xmlCell(inv.origin)]));
    ci.push(xmlRow([]));
    ci.push(xmlRow([xmlCell("#", "hdr"), xmlCell(T.lb_desc, "hdr"), xmlCell(T.lb_hs, "hdr"), xmlCell(T.lb_qty, "hdr"), xmlCell(T.lb_unit, "hdr"), xmlCell(T.lb_unit_price, "hdr"), xmlCell(T.lb_amount, "hdr")]));
    state.items.forEach(function (it, i) {
      ci.push(xmlRow([xmlCell(i + 1), xmlCell(it.desc), xmlCell(it.hs), xmlCell(toNum(it.qty), "int", "Number"), xmlCell(it.unit), xmlCell(toNum(it.price), "num", "Number"), xmlCell(money(itemAmount(it)), "num", "Number")]));
    });
    ci.push(xmlRow([]));
    ci.push(xmlRow([xmlCell(T.lb_subtotal, "b"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(money(tt.sub), "num", "Number")]));
    ci.push(xmlRow([xmlCell(T.lb_freight, "b"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(money(tt.freight), "num", "Number")]));
    ci.push(xmlRow([xmlCell(T.lb_insurance, "b"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(money(tt.insurance), "num", "Number")]));
    ci.push(xmlRow([xmlCell(T.lb_total, "b"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(money(tt.total), "num", "Number")]));
    ci.push(xmlRow([xmlCell(T.lb_notes, "b"), xmlCell(inv.notes)]));
    ci.push(xmlRow([xmlCell(T.lb_generated + " · " + SITE_FOOT)]));

    var pl = [];
    pl.push(xmlRow([xmlCell("PACKING LIST", "title")]));
    pl.push(xmlRow([xmlCell(T.lb_invoice_no, "b"), xmlCell(inv.no), xmlCell(T.lb_date, "b"), xmlCell(fmtDate(inv.date)), xmlCell(T.lb_port_discharge, "b"), xmlCell(inv.portDischarge)]));
    pl.push(xmlRow([xmlCell(T.lb_seller, "b"), xmlCell(state.seller.name), xmlCell(T.lb_buyer, "b"), xmlCell(state.buyer.name)]));
    pl.push(xmlRow([xmlCell(T.lb_shipping_marks, "b"), xmlCell(inv.marks)]));
    pl.push(xmlRow([]));
    pl.push(xmlRow([xmlCell("#", "hdr"), xmlCell(T.lb_desc, "hdr"), xmlCell(T.lb_hs, "hdr"), xmlCell(T.lb_qty, "hdr"), xmlCell(T.lb_pkgs, "hdr"), xmlCell(T.lb_nw, "hdr"), xmlCell(T.lb_gw, "hdr"), xmlCell(T.col_dims + " L", "hdr"), xmlCell("W", "hdr"), xmlCell("H", "hdr"), xmlCell(T.lb_cbm, "hdr")]));
    state.items.forEach(function (it, i) {
      pl.push(xmlRow([xmlCell(i + 1), xmlCell(it.desc), xmlCell(it.hs), xmlCell(toNum(it.qty), "int", "Number"), xmlCell(toNum(it.pkgs), "int", "Number"), xmlCell(toNum(it.nw), "num", "Number"), xmlCell(toNum(it.gw), "num", "Number"), xmlCell(toNum(it.l), "num", "Number"), xmlCell(toNum(it.w), "num", "Number"), xmlCell(toNum(it.h), "num", "Number"), xmlCell(Math.round(itemCbm(it) * 1000) / 1000, "num3", "Number")]));
    });
    pl.push(xmlRow([xmlCell(T.lb_pl_summary.toUpperCase(), "b"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(tt.pkgs, "int", "Number"), xmlCell(tt.nw, "num", "Number"), xmlCell(tt.gw, "num", "Number"), xmlCell(""), xmlCell(""), xmlCell(""), xmlCell(Math.round(tt.cbm * 1000) / 1000, "num3", "Number")]));
    pl.push(xmlRow([xmlCell(T.lb_generated + " · " + SITE_FOOT)]));

    var og = [];
    var verdict = c.cth ? T.org_pass_psr : (c.passValue ? T.org_pass : T.org_fail);
    og.push(xmlRow([xmlCell("CERTIFICATE OF ORIGIN — ORIGIN CHECK", "title")]));
    og.push(xmlRow([xmlCell(T.lb_invoice_no, "b"), xmlCell(inv.no), xmlCell(T.lb_checked_on, "b"), xmlCell(fmtDate(nowDate()))]));
    og.push(xmlRow([xmlCell(T.org_agreement, "b"), xmlCell(T["ag_" + c.ag] || c.ag)]));
    og.push(xmlRow([xmlCell(T.org_basis, "b"), xmlCell(c.isEv ? T.basis_exw : T.basis_fob)]));
    og.push(xmlRow([xmlCell(T.org_value, "b"), xmlCell(c.value, "num", "Number"), xmlCell(T.org_vnm, "b"), xmlCell(c.vnm, "num", "Number")]));
    og.push(xmlRow([xmlCell(c.isEv ? T.lb_ceiling : T.org_rvc, "b"), xmlCell(c.isEv ? c.ceiling : 40, "num", "Number"), xmlCell(c.isEv ? T.org_nom : T.org_rvc, "b"), xmlCell(Math.round((c.isEv ? c.share : c.rvc) * 10) / 10, "num", "Number")]));
    og.push(xmlRow([xmlCell(T.org_result, "b"), xmlCell(verdict, "b")]));
    og.push(xmlRow([xmlCell(T.org_rule_label || "Rule note", "b"), xmlCell(c.isEv ? T.org_rule_evfta : (c.ag === "acfta" ? T.org_rule_acfta : T.org_rule_rvc))]));
    og.push(xmlRow([]));
    og.push(xmlRow([xmlCell(T.org_checklist_title, "hdr")]));
    T.org_checklist.forEach(function (x, i) { og.push(xmlRow([xmlCell((i + 1) + ". " + x)])); });
    if (c.isEv) {
      og.push(xmlRow([]));
      og.push(xmlRow([xmlCell(T.org_statement_title, "hdr")]));
      og.push(xmlRow([xmlCell(T.org_statement_text)]));
    }
    og.push(xmlRow([]));
    og.push(xmlRow([xmlCell(T.org_disclaimer)]));
    og.push(xmlRow([xmlCell(T.lb_generated + " · " + SITE_FOOT)]));

    return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      "<Styles>" +
      '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Calibri" ss:Size="11"/></Style>' +
      '<Style ss:ID="title"><Font ss:Bold="1" ss:Size="15" ss:Color="#1D4ED8"/></Style>' +
      '<Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="b"><Font ss:Bold="1"/></Style>' +
      '<Style ss:ID="int"><NumberFormat ss:Format="#,##0"/></Style>' +
      '<Style ss:ID="num"><NumberFormat ss:Format="#,##0.00"/></Style>' +
      '<Style ss:ID="num3"><NumberFormat ss:Format="#,##0.000"/></Style>' +
      "</Styles>" +
      xmlSheet("Commercial Invoice", ci) + xmlSheet("Packing List", pl) + xmlSheet("Origin Check", og) +
      "</Workbook>";
  }
  function downloadFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = filename; a.style.display = "none";
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 800);
    } catch (e) { toast("Download failed"); }
  }
  on($("#btn-xls"), "click", function () {
    requirePro(function () {
      var name = "TradeDocGen_" + safeName(state.invoice.no) + "_" + nowDate() + ".xls";
      downloadFile(name, buildXls(), "application/vnd.ms-excel;charset=utf-8");
      toast(T.toast_exported || "Excel file downloaded");
    });
  });

  /* ------------------------------------------------------------------ templates */
  function readTemplates() {
    try { var a = JSON.parse(localStorage.getItem(TPL_STORE) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeTemplates(a) {
    try { localStorage.setItem(TPL_STORE, JSON.stringify(a.slice(0, 50))); } catch (e) {}
  }
  function renderTemplates() {
    var ul = $("#tpl-list"); var empty = $("#tpl-empty");
    var a = readTemplates();
    if (!ul) return;
    if (empty) empty.hidden = a.length > 0;
    ul.innerHTML = a.map(function (tpl) {
      var d = tpl.savedAt ? String(tpl.savedAt).slice(0, 10) : "";
      return '<li class="saved-item" data-tpl-id="' + esc(tpl.id) + '"><div class="saved-main"><strong>' + esc(tpl.name) + "</strong><small>" + esc(d) + " · " + esc(tpl.items || 0) + " items</small></div>" +
        '<div class="btn-group"><button type="button" class="btn btn-sm btn-primary" data-tpl-load="' + esc(tpl.id) + '">' + esc(T.tpl_load) + '</button><button type="button" class="btn btn-sm btn-ghost" data-tpl-del="' + esc(tpl.id) + '">' + esc(T.tpl_delete) + "</button></div></li>";
    }).join("");
  }
  on($("#btn-save-tpl"), "click", function () {
    requirePro(function () {
      renderTemplates();
      openModal("tpl-modal");
      var n = $("#tpl-name");
      if (n) n.focus();
    });
  });
  on($("#tpl-save"), "click", function () {
    requirePro(function () {
      var nameEl = $("#tpl-name");
      var a = readTemplates();
      var name = (nameEl && nameEl.value ? nameEl.value : "").trim() || (T.tpl_title + " " + (a.length + 1));
      a.unshift({ id: String(Date.now()) + Math.floor(Math.random() * 1e4), name: name, savedAt: new Date().toISOString(), items: state.items.length, data: JSON.parse(JSON.stringify(state)) });
      writeTemplates(a);
      if (nameEl) nameEl.value = "";
      renderTemplates();
      toast(T.toast_saved || "Template saved");
    });
  });
  on($("#tpl-list"), "click", function (e) {
    var load = e.target.closest ? e.target.closest("[data-tpl-load]") : null;
    var del = e.target.closest ? e.target.closest("[data-tpl-del]") : null;
    if (load) {
      requirePro(function () {
        var id = load.getAttribute("data-tpl-load");
        var tpl = readTemplates().filter(function (x) { return x.id === id; })[0];
        if (!tpl) return;
        state = JSON.parse(JSON.stringify(tpl.data));
        if (!state.origin) state.origin = sampleData().origin;
        syncForm(); renderItems(); updateOriginPanel(); renderPaper(); saveDraft();
        closeModals();
        toast(T.toast_loaded || "Template loaded");
      });
    } else if (del) {
      var did = del.getAttribute("data-tpl-del");
      writeTemplates(readTemplates().filter(function (x) { return x.id !== did; }));
      renderTemplates();
      toast(T.toast_deleted || "Template deleted");
    }
  });

  /* ------------------------------------------------------------------ pro refresh hook */
  window.__tdgRefreshPro = function () {
    var cth = $("#org-cth");
    renderPaper();
  };

  /* ------------------------------------------------------------------ boot */
  syncForm();
  renderItems();
  updateOriginPanel();
  setTab("invoice");
  saveDraft();
})();
