/* ==========================================================================
   VietQuoteGen — app.js
   Quotation / invoice builder · cost → price calculator · clause library
   Pro license (Gumroad) · print / PDF (VI·EN·KO) · Excel (.xls) · saved quotes
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.VQG_CONFIG || {};
  var I18N = window.VQG_I18N || {};
  var LANG = (document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
  if (!I18N[LANG]) LANG = "en";
  var D = I18N[LANG] || {};
  var UI = D.ui || {};
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  var PAGE = document.documentElement.getAttribute("data-page") || "index";
  var GUM = {
    productUrl: CONFIG.proProductUrl || "",
    checkoutUrl: CONFIG.proCheckoutUrl || CONFIG.proProductUrl || "",
    licenseProductId: CONFIG.licenseProductId || "",
    licenseEndpoint: CONFIG.licenseEndpoint || "https://api.gumroad.com/v2/licenses/verify"
  };
  var PRO_STORE = "vqg_pro_v1";
  var DRAFT_STORE = "vqg_draft_v1";
  var QUOTES_STORE = "vqg_quotes_v1";
  var SITE_HOST = String(CONFIG.siteUrl || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  var FREE_ITEMS = 3;
  var MAX_ITEMS = 30;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function escXml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c];
    });
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? "" : String(v); }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function num(v) { var n = parseFloat(String(v == null ? "" : v).replace(/,/g, ".")); return isFinite(n) ? n : 0; }
  function todayISO() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }
  function nowDate() { return todayISO(); }
  function addDays(iso, days) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return "";
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    d.setUTCDate(d.getUTCDate() + (parseInt(days, 10) || 0));
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
  }
  function fmtDate(iso, lang) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
    if (!m) return iso || "";
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    if (lang === "vi") return m[3] + "/" + m[2] + "/" + m[1];
    if (lang === "ko") return m[1] + "." + m[2] + "." + m[3];
    return parseInt(m[3], 10) + " " + MON[parseInt(m[2], 10) - 1] + " " + m[1];
  }
  function toast(msg) {
    var box = $("#toast");
    if (!box) return;
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { box.classList.remove("show"); }, 2600);
  }

  /* ------------------------------------------------------------------ theme */
  (function initTheme() {
    var btn = $("#theme-toggle");
    try {
      var saved = localStorage.getItem("vqg_theme");
      if (saved) document.documentElement.setAttribute("data-theme", saved);
    } catch (e) {}
    function sync() {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      if (btn) { btn.textContent = dark ? "☀️" : "🌙"; btn.setAttribute("aria-pressed", dark ? "true" : "false"); }
    }
    on(btn, "click", function () {
      var dark = document.documentElement.getAttribute("data-theme") === "dark";
      var next = dark ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("vqg_theme", next); } catch (e) {}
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
    if (t.closest && t.closest("[data-open-pro]")) { e.preventDefault(); openModal("pro-modal"); return; }
    if (t.closest && t.closest("[data-open-templates]")) {
      e.preventDefault();
      if (document.getElementById("tpl-modal")) { if (!requirePro(function () { renderSaved(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); })) return; }
      else location.href = ROOT + "index.html#calculator";
      return;
    }
    if (t.closest && t.closest("[data-close-modal]")) { closeModals(); return; }
    if (t.classList && t.classList.contains("modal-backdrop")) closeModals();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModals(); });

  /* ------------------------------------------------------------------ Pro state */
  var Pro = {
    read: function () { try { return JSON.parse(localStorage.getItem(PRO_STORE) || "{}") || {}; } catch (e) { return {}; } },
    write: function (o) { try { localStorage.setItem(PRO_STORE, JSON.stringify(o || {})); } catch (e) {} },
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
    var box = $("#pro-active-box"), cta = $("#pro-cta-box"), lic = $("#pro-license-box");
    if (box) box.hidden = !active;
    if (cta) cta.hidden = active;
    if (lic) lic.hidden = active;
    var keyInput = $("#pro-license-input");
    var st = Pro.read();
    if (keyInput && st.key && !active && !keyInput.value) keyInput.value = st.key;
    document.documentElement.setAttribute("data-pro", active ? "active" : "free");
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
    }).then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); });
  }
  function purchaseIsValid(d) {
    if (!d || d.success !== true || !d.purchase) return false;
    var p = d.purchase;
    return !(p.refunded || p.chargebacked || p.disputed);
  }
  function onProActivated() {
    updateProUI();
    toast(UI.auth_ok || "Pro activated");
    if (PAGE === "index") renderAll();
    var fn = pendingProAction;
    pendingProAction = null;
    if (fn) setTimeout(fn, 60);
  }
  function initLicenseUI() {
    var btn = $("#pro-verify-btn");
    var input = $("#pro-license-input");
    on(btn, "click", function () {
      var key = (input && input.value ? input.value : "").trim();
      if (!key) { setLicenseMsg(UI.auth_empty || "Please enter your license key.", "warn"); return; }
      btn.disabled = true;
      setLicenseMsg(UI.auth_wait || "Checking your license key…", "muted");
      verifyLicense(key).then(function (r) {
        btn.disabled = false;
        var d = r.data || {};
        if (purchaseIsValid(d)) {
          Pro.write({ key: key, active: true, verifiedAt: nowISO(), email: (d.purchase && d.purchase.email) || "" });
          setLicenseMsg(UI.auth_ok || "License verified.", "ok");
          onProActivated();
        } else if (d.success === false) {
          setLicenseMsg(UI.lic_invalid || "That license key is not valid.", "err");
        } else {
          Pro.write({ key: key, pending: true });
          setLicenseMsg(UI.lic_network || "Could not reach Gumroad right now.", "warn");
        }
      }).catch(function () {
        btn.disabled = false;
        Pro.write({ key: key, pending: true });
        setLicenseMsg(UI.lic_network || "Could not reach Gumroad right now.", "warn");
      });
    });
    on(input, "keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); if (btn) btn.click(); } });
    on($("#pro-deactivate"), "click", function () {
      Pro.write({});
      setLicenseMsg("", "muted");
      updateProUI();
      toast(UI.lic_deactivated || "Pro deactivated on this device.");
      if (PAGE === "index") renderAll();
    });
    var st = Pro.read();
    if (st.key && !st.active) {
      verifyLicense(st.key).then(function (r) {
        if (purchaseIsValid(r.data)) {
          Pro.write({ key: st.key, active: true, verifiedAt: nowISO(), email: (r.data.purchase && r.data.purchase.email) || "" });
          updateProUI();
          if (PAGE === "index") renderAll();
          toast(UI.auth_ok || "License verified.");
        }
      }).catch(function () {});
    }
  }
  updateProUI();
  initLicenseUI();

  /* ====================================================================== INDEX PAGE */
  var app = $("#app");
  if (PAGE !== "index" || !app) return;

  /* ------------------------------------------------------------------ helpers */
  function docFor(lang) {
    var pack = I18N[lang] || I18N.en;
    return { doc: pack.doc, terms: pack.terms };
  }
  function fmtMoney(n, lang, cur) {
    n = Number(n) || 0;
    var neg = n < 0; n = Math.abs(n);
    if (cur === "USD") {
      var s = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      return (neg ? "-" : "") + "$" + s;
    }
    var v = Math.round(n).toLocaleString("en-US");
    if (lang === "vi") return (neg ? "-" : "") + v.replace(/,/g, ".") + " đ";
    return (neg ? "-" : "") + v + " VND";
  }
  function fmtNum(n, cur) {
    n = Number(n) || 0;
    if (cur === "USD") return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return Math.round(n).toLocaleString("en-US");
  }

  /* ---- number to words (VI / EN / KO) ---- */
  var VI_D = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  var VI_S = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ", "triệu tỷ", "tỷ tỷ"];
  function viWords(n) {
    if (n === 0) return "Không";
    var groups = [];
    while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
    var parts = [];
    for (var i = groups.length - 1; i >= 0; i--) {
      var g = groups[i];
      var leading = parts.length === 0;
      if (g === 0) { if (!leading) { /* skip empty middle group */ } continue; }
      var h = Math.floor(g / 100), t = Math.floor((g % 100) / 10), u = g % 10;
      var seg = [];
      if (!leading && h === 0) seg.push("không trăm");
      if (h > 0) seg.push(VI_D[h] + " trăm");
      if (t > 1) seg.push(VI_D[t] + " mươi");
      else if (t === 1) seg.push("mười");
      else if (u > 0 && !leading) seg.push("lẻ");
      if (u > 0) {
        if (t > 1 && u === 1) seg.push("mốt");
        else if (t >= 1 && u === 5) seg.push("lăm");
        else seg.push(VI_D[u]);
      }
      seg.push(VI_S[i] || "");
      parts.push(seg.join(" ").replace(/\s+/g, " ").trim());
    }
    var res = parts.join(" ").replace(/\s+/g, " ").trim();
    res = res.charAt(0).toUpperCase() + res.slice(1);
    return res;
  }
  var EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  var EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  var EN_S = ["", "thousand", "million", "billion", "trillion"];
  function enThree(g) {
    var out = [];
    var h = Math.floor(g / 100), r = g % 100;
    if (h) out.push(EN_ONES[h] + " hundred");
    if (r >= 20) { out.push(EN_TENS[Math.floor(r / 10)] + (r % 10 ? "-" + EN_ONES[r % 10] : "")); }
    else if (r > 0) out.push(EN_ONES[r]);
    return out.join(" ");
  }
  function enWords(n) {
    if (n === 0) return "Zero";
    var groups = [];
    while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
    var parts = [];
    for (var i = groups.length - 1; i >= 0; i--) {
      if (!groups[i]) continue;
      parts.push((enThree(groups[i]) + " " + EN_S[i]).trim());
    }
    var res = parts.join(" ").replace(/\s+/g, " ").trim();
    return res.charAt(0).toUpperCase() + res.slice(1);
  }
  var KO_D = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
  var KO_S = ["", "만", "억", "조"];
  function koFour(g) {
    var s = "";
    var q = Math.floor(g / 1000), b = Math.floor((g % 1000) / 100), t = Math.floor((g % 100) / 10), u = g % 10;
    if (q) s += (q === 1 ? "" : KO_D[q]) + "천";
    if (b) s += (b === 1 ? "" : KO_D[b]) + "백";
    if (t) s += (t === 1 ? "" : KO_D[t]) + "십";
    if (u) s += KO_D[u];
    return s;
  }
  function koWords(n) {
    if (n === 0) return "영";
    var groups = [];
    while (n > 0) { groups.push(n % 10000); n = Math.floor(n / 10000); }
    var parts = [];
    for (var i = groups.length - 1; i >= 0; i--) {
      var g = groups[i];
      if (!g) continue;
      var sc = KO_S[i] || "";
      parts.push((g === 1 && sc ? "일" : koFour(g)) + sc);
    }
    return parts.join(" ").trim();
  }
  function amountInWords(total, lang, cur) {
    var isUsd = cur === "USD";
    var whole = isUsd ? Math.floor(total) : Math.round(total);
    var cents = isUsd ? Math.round((total - whole) * 100) : 0;
    var words;
    if (lang === "vi") {
      words = viWords(whole) + (isUsd ? " đô la Mỹ" : " đồng");
    } else if (lang === "ko") {
      words = koWords(whole) + " " + (isUsd ? "미국 달러" : "동");
    } else {
      words = enWords(whole) + " " + (isUsd ? "US dollars" : "dong");
    }
    if (isUsd && cents > 0) words += " and " + (lang === "vi" ? cents + "/100" : lang === "ko" ? String(cents).padStart(2, "0") + "/100" : cents + "/100");
    return words;
  }

  /* ------------------------------------------------------------------ state */
  function readItems() {
    return $$("#items-body .item-row").map(function (row) {
      return {
        desc: ($(".it-desc", row) || {}).value || "",
        unit: ($(".it-unit", row) || {}).value || "",
        qty: num(($(".it-qty", row) || {}).value),
        price: num(($(".it-price", row) || {}).value)
      };
    });
  }
  function readState() {
    return {
      doctype: val("in-doctype") || "quote",
      docno: val("in-docno"),
      docdate: val("in-docdate") || todayISO(),
      status: val("in-status") || "unpaid",
      validdays: val("in-validdays") || "15",
      outlang: val("in-outlang") || LANG,
      currency: val("in-currency") || "VND",
      sellerName: val("in-seller-name"), sellerAddr: val("in-seller-addr"), sellerTax: val("in-seller-tax"),
      sellerPhone: val("in-seller-phone"), sellerEmail: val("in-seller-email"),
      buyerName: val("in-buyer-name"), buyerAddr: val("in-buyer-addr"), buyerTax: val("in-buyer-tax"), buyerContact: val("in-buyer-contact"),
      items: readItems(),
      discount: num(val("in-discount")), ship: num(val("in-ship")), vat: num(val("in-vat")), deposit: num(val("in-deposit")),
      payterms: val("in-payterms") || "deposit_balance",
      delivery: val("in-delivery") || "deliver_buyer",
      leaddays: parseInt(val("in-leaddays"), 10) || 0,
      warranty: val("in-warranty") || "12",
      notes: val("in-notes")
    };
  }
  function rowHTML(it, idx) {
    return '<tr class="item-row">' +
      '<td class="col-idx">' + (idx + 1) + "</td>" +
      '<td class="col-desc"><input class="it-desc" type="text" autocomplete="off" list="unit-list" placeholder="' + esc(UI.ph_item_desc || "") + '" value="' + esc(it.desc || "") + '" aria-label="' + esc(UI.in_desc || "Description") + '"></td>' +
      '<td class="col-unit"><input class="it-unit" type="text" autocomplete="off" list="unit-list" value="' + esc(it.unit || "") + '" aria-label="' + esc(UI.in_unit || "Unit") + '"></td>' +
      '<td class="col-qty"><input class="it-qty" type="number" min="0" step="any" value="' + esc(it.qty == null ? "" : it.qty) + '" aria-label="' + esc(UI.in_qty || "Qty") + '"></td>' +
      '<td class="col-price"><input class="it-price" type="number" min="0" step="any" value="' + esc(it.price == null ? "" : it.price) + '" aria-label="' + esc(UI.in_price || "Unit price") + '"></td>' +
      '<td class="col-amount it-amount">0</td>' +
      '<td class="col-x"><button type="button" class="row-del" aria-label="' + esc(UI.aria_remove || "Remove") + '" title="' + esc(UI.btn_remove_item || "Remove") + '">×</button></td>' +
      "</tr>";
  }
  function renumberRows() {
    $$("#items-body .item-row").forEach(function (row, i) {
      var c = $(".col-idx", row);
      if (c) c.textContent = i + 1;
    });
  }
  function addItemRow(it, focus) {
    var body = $("#items-body");
    if (!body) return;
    var count = $$(".item-row", body).length;
    if (count >= MAX_ITEMS) { toast("Max " + MAX_ITEMS + " lines"); return; }
    body.insertAdjacentHTML("beforeend", rowHTML(it || { desc: "", unit: "", qty: 1, price: 0 }, count));
    renumberRows();
    if (focus) {
      var rows = $$(".item-row", body);
      var inp = $(".it-desc", rows[rows.length - 1]);
      if (inp) inp.focus();
    }
  }
  function writeState(s) {
    setVal("in-doctype", s.doctype || "quote");
    setVal("in-docno", s.docno || "");
    setVal("in-docdate", s.docdate || todayISO());
    setVal("in-status", s.status || "unpaid");
    setVal("in-validdays", s.validdays || "15");
    setVal("in-outlang", s.outlang || LANG);
    setVal("in-currency", s.currency || "VND");
    setVal("in-seller-name", s.sellerName || ""); setVal("in-seller-addr", s.sellerAddr || "");
    setVal("in-seller-tax", s.sellerTax || ""); setVal("in-seller-phone", s.sellerPhone || ""); setVal("in-seller-email", s.sellerEmail || "");
    setVal("in-buyer-name", s.buyerName || ""); setVal("in-buyer-addr", s.buyerAddr || "");
    setVal("in-buyer-tax", s.buyerTax || ""); setVal("in-buyer-contact", s.buyerContact || "");
    setVal("in-discount", s.discount == null ? 0 : s.discount); setVal("in-ship", s.ship == null ? 0 : s.ship);
    setVal("in-vat", s.vat == null ? 10 : s.vat); setVal("in-deposit", s.deposit == null ? 30 : s.deposit);
    setVal("in-payterms", s.payterms || "deposit_balance"); setVal("in-delivery", s.delivery || "deliver_buyer");
    setVal("in-leaddays", s.leaddays == null ? 7 : s.leaddays); setVal("in-warranty", s.warranty || "12");
    setVal("in-notes", s.notes || "");
    var body = $("#items-body");
    if (body && s.items && s.items.length) {
      body.innerHTML = s.items.map(function (it, i) { return rowHTML(it, i); }).join("");
    }
    syncDocTypeUI();
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT_STORE, JSON.stringify(readState())); } catch (e) {}
  }
  function restoreDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_STORE);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return false;
      writeState(s);
      return true;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------------ calculations */
  function compute(st) {
    var cur = st.currency;
    function r(x) { return cur === "USD" ? Math.round(x * 100) / 100 : Math.round(x); }
    var items = st.items.map(function (it) {
      var amount = r((Number(it.qty) || 0) * (Number(it.price) || 0));
      return { desc: it.desc, unit: it.unit, qty: it.qty, price: it.price, amount: amount };
    });
    var subtotal = r(items.reduce(function (a, b) { return a + b.amount; }, 0));
    var discPct = Math.min(100, Math.max(0, Number(st.discount) || 0));
    var discount = r(subtotal * discPct / 100);
    var ship = r(Number(st.ship) || 0);
    var taxable = r(subtotal - discount + ship);
    var vatRate = Math.max(0, Number(st.vat) || 0);
    var vat = r(taxable * vatRate / 100);
    var total = r(taxable + vat);
    var depPct = Math.min(100, Math.max(0, Number(st.deposit) || 0));
    var deposit = r(total * depPct / 100);
    var balance = r(total - deposit);
    return { items: items, subtotal: subtotal, discPct: discPct, discount: discount, ship: ship, taxable: taxable, vatRate: vatRate, vat: vat, total: total, depPct: depPct, deposit: deposit, balance: balance, cur: cur };
  }

  function buildTerms(st, calc, docLang) {
    var T = docFor(docLang).terms;
    var out = [];
    var vd = parseInt(st.validdays, 10) || 0;
    if (st.doctype === "quote" && vd > 0) {
      out.push((T.validity || "").replace("{n}", vd).replace("{date}", fmtDate(st.docdate, docLang)));
    }
    var pay = T["pay_" + st.payterms] || T.pay_deposit_balance || "";
    out.push(pay.replace("{d}", calc.depPct).replace("{b}", Math.round((100 - calc.depPct) * 100) / 100));
    var del = T["deliver_" + st.delivery] || T.deliver_buyer || "";
    out.push(del.replace("{days}", st.leaddays));
    var wr = T["warranty_" + st.warranty] || "";
    if (wr) out.push(wr);
    var vatCl = (T.vat_excluded || "").replace("{r}", calc.vatRate);
    if (vatCl && calc.vatRate > 0) out.push(vatCl);
    return out.filter(function (x) { return x && String(x).trim(); });
  }

  function docHTML(st, docLang, calc, isPro) {
    var doc = docFor(docLang).doc;
    var cur = st.currency;
    var fm = function (n) { return fmtMoney(n, docLang, cur); };
    var isInv = st.doctype === "invoice";
    var title = isInv ? doc.title_invoice : doc.title_quote;
    var validDate = addDays(st.docdate, parseInt(st.validdays, 10) || 0);
    var rows = calc.items.filter(function (it) { return String(it.desc || "").trim() || it.qty || it.price; });
    if (!rows.length) rows = [{ desc: "—", unit: "", qty: "", price: "", amount: 0 }];

    var h = [];
    h.push('<div class="d-head"><div><div class="d-seller-name">' + esc(st.sellerName || "—") + "</div>" +
      '<div class="d-seller-sub">' + esc([st.sellerAddr, st.sellerTax ? doc.tax_code + ": " + st.sellerTax : "", st.sellerPhone, st.sellerEmail].filter(Boolean).join(" · ")) + "</div></div>" +
      '<div><div class="d-title">' + esc(title) + "</div>" +
      '<div class="d-meta"><b>' + esc(doc.no) + ":</b> " + esc(st.docno || "—") + " · <b>" + esc(doc.date) + ":</b> " + esc(fmtDate(st.docdate, docLang)) + "<br>" +
      "<b>" + esc(isInv ? doc.due_date : doc.valid_until) + ":</b> " + esc(fmtDate(validDate, docLang)) +
      (isInv ? " · <b>" + esc(doc.status) + ":</b> " + esc(st.status === "paid" ? doc.paid : doc.unpaid) : "") + "</div></div></div>");

    h.push('<div class="d-parties">' +
      '<div class="d-party"><h4>' + esc(doc.seller) + '</h4><div class="nm">' + esc(st.sellerName || "—") + "</div>" +
      (st.sellerAddr ? "<div>" + esc(doc.addr) + ": " + esc(st.sellerAddr) + "</div>" : "") +
      (st.sellerTax ? "<div>" + esc(doc.tax_code) + ": " + esc(st.sellerTax) + "</div>" : "") +
      ((st.sellerPhone || st.sellerEmail) ? "<div>" + esc([st.sellerPhone ? doc.tel + ": " + st.sellerPhone : "", st.sellerEmail ? doc.email + ": " + st.sellerEmail : ""].filter(Boolean).join(" · ")) + "</div>" : "") +
      "</div>" +
      '<div class="d-party"><h4>' + esc(doc.buyer) + '</h4><div class="nm">' + esc(st.buyerName || "—") + "</div>" +
      (st.buyerAddr ? "<div>" + esc(doc.addr) + ": " + esc(st.buyerAddr) + "</div>" : "") +
      (st.buyerTax ? "<div>" + esc(doc.tax_code) + ": " + esc(st.buyerTax) + "</div>" : "") +
      (st.buyerContact ? "<div>" + esc(doc.attn) + ": " + esc(st.buyerContact) + "</div>" : "") +
      "</div></div>");

    h.push('<table class="d-table"><thead><tr><th style="width:26px">' + esc(doc.col_no) + "</th><th>" + esc(doc.col_desc) + "</th><th>" + esc(doc.col_unit) + '</th><th class="num">' + esc(doc.col_qty) + '</th><th class="num">' + esc(doc.col_price) + '</th><th class="num">' + esc(doc.col_amount) + "</th></tr></thead><tbody>");
    rows.forEach(function (it, i) {
      h.push("<tr><td>" + (i + 1) + "</td><td>" + esc(it.desc || "—") + "</td><td>" + esc(it.unit || "") + '</td><td class="num">' + esc(fmtNum(it.qty, cur)) + '</td><td class="num">' + esc(fmtMoney(it.price, docLang, cur)) + '</td><td class="num">' + esc(fmtMoney(it.amount, docLang, cur)) + "</td></tr>");
    });
    h.push("</tbody></table>");

    var words = amountInWords(calc.total, docLang, cur);
    var tot = [];
    tot.push("<tr><td>" + esc(doc.subtotal) + '</td><td class="num">' + esc(fm(calc.subtotal)) + "</td></tr>");
    if (calc.discPct > 0) tot.push("<tr><td>" + esc(doc.discount) + " (" + esc(calc.discPct) + '%)</td><td class="num">− ' + esc(fm(calc.discount)) + "</td></tr>");
    if (calc.ship > 0) tot.push("<tr><td>" + esc(doc.ship) + '</td><td class="num">' + esc(fm(calc.ship)) + "</td></tr>");
    if (calc.discPct > 0 || calc.ship > 0) tot.push("<tr><td>" + esc(doc.taxable) + '</td><td class="num">' + esc(fm(calc.taxable)) + "</td></tr>");
    tot.push("<tr><td>" + esc(doc.vat) + " (" + esc(calc.vatRate) + '%)</td><td class="num">' + esc(fm(calc.vat)) + "</td></tr>");
    tot.push('<tr class="grand"><td>' + esc(doc.total) + '</td><td class="num">' + esc(fm(calc.total)) + "</td></tr>");
    if (calc.depPct > 0 && calc.depPct < 100) {
      tot.push("<tr><td>" + esc(doc.deposit) + " (" + esc(calc.depPct) + '%)</td><td class="num">' + esc(fm(calc.deposit)) + "</td></tr>");
      tot.push("<tr><td>" + esc(doc.balance) + '</td><td class="num">' + esc(fm(calc.balance)) + "</td></tr>");
    }

    h.push('<div class="d-totals"><div><div class="d-words"><b>' + esc(doc.in_words) + "</b>" + esc(words) + "</div>" +
      (st.docdate >= "2027-01-01" ? '<div class="d-note">' + esc(doc.vat_note) + "</div>" : "") +
      "</div><div><table>" + tot.join("") + "</table></div></div>");

    var terms = buildTerms(st, calc, docLang);
    if (terms.length) {
      h.push('<div class="d-terms"><h4>' + esc(doc.terms) + "</h4><ol>" + terms.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></div>");
    }
    if (String(st.notes || "").trim()) h.push('<div class="d-notes"><b>' + esc(doc.notes) + ":</b> " + esc(st.notes) + "</div>");

    h.push('<div class="d-sign"><div><div class="lbl">' + esc(doc.sign_seller) + '</div><div class="space"></div><div class="who">' + esc(st.sellerName || "") + "</div></div>" +
      '<div><div class="lbl">' + esc(doc.sign_buyer) + '</div><div class="space"></div><div class="who">' + esc(st.buyerName || "") + "</div></div></div>");

    h.push('<div class="d-foot"><span>' + esc(doc.made_with) + " · " + esc(SITE_HOST) + "</span>" +
      (isPro ? "<span>VietQuoteGen Pro</span>" : '<span class="d-wm">' + esc(doc.watermark) + "</span>") + "</div>");
    return h.join("");
  }

  function plainText(st, docLang, calc) {
    var doc = docFor(docLang).doc;
    var L = [];
    var isInv = st.doctype === "invoice";
    L.push("=== " + (isInv ? doc.title_invoice : doc.title_quote) + " ===");
    L.push(doc.no + ": " + st.docno + "  |  " + doc.date + ": " + fmtDate(st.docdate, docLang) + "  |  " + (isInv ? doc.due_date : doc.valid_until) + ": " + fmtDate(addDays(st.docdate, parseInt(st.validdays, 10) || 0), docLang));
    L.push("");
    L.push(doc.seller + ": " + st.sellerName);
    if (st.sellerAddr) L.push("  " + doc.addr + ": " + st.sellerAddr);
    if (st.sellerTax) L.push("  " + doc.tax_code + ": " + st.sellerTax);
    if (st.sellerPhone || st.sellerEmail) L.push("  " + [st.sellerPhone, st.sellerEmail].filter(Boolean).join(" | "));
    L.push(doc.buyer + ": " + st.buyerName);
    if (st.buyerAddr) L.push("  " + doc.addr + ": " + st.buyerAddr);
    if (st.buyerTax) L.push("  " + doc.tax_code + ": " + st.buyerTax);
    if (st.buyerContact) L.push("  " + doc.attn + ": " + st.buyerContact);
    L.push("");
    calc.items.forEach(function (it, i) {
      if (!String(it.desc || "").trim() && !it.qty && !it.price) return;
      L.push((i + 1) + ". " + (it.desc || "—") + " | " + fmtNum(it.qty, st.currency) + " " + (it.unit || "") + " x " + fmtMoney(it.price, docLang, st.currency) + " = " + fmtMoney(it.amount, docLang, st.currency));
    });
    L.push("");
    L.push(doc.subtotal + ": " + fmtMoney(calc.subtotal, docLang, st.currency));
    if (calc.discPct > 0) L.push(doc.discount + " (" + calc.discPct + "%): -" + fmtMoney(calc.discount, docLang, st.currency));
    if (calc.ship > 0) L.push(doc.ship + ": " + fmtMoney(calc.ship, docLang, st.currency));
    L.push(doc.vat + " (" + calc.vatRate + "%): " + fmtMoney(calc.vat, docLang, st.currency));
    L.push(doc.total + ": " + fmtMoney(calc.total, docLang, st.currency));
    if (calc.depPct > 0 && calc.depPct < 100) {
      L.push(doc.deposit + " (" + calc.depPct + "%): " + fmtMoney(calc.deposit, docLang, st.currency));
      L.push(doc.balance + ": " + fmtMoney(calc.balance, docLang, st.currency));
    }
    L.push(doc.in_words + ": " + amountInWords(calc.total, docLang, st.currency));
    var terms = buildTerms(st, calc, docLang);
    if (terms.length) { L.push(""); L.push(doc.terms + ":"); terms.forEach(function (x, i) { L.push("  " + (i + 1) + ". " + x); }); }
    if (String(st.notes || "").trim()) L.push(""); L.push(doc.notes + ": " + st.notes);
    L.push("");
    L.push(doc.made_with + " · " + SITE_HOST);
    return L.join("\n");
  }

  /* ------------------------------------------------------------------ render */
  var currentCalc = null;

  function syncDocTypeUI() {
    var inv = val("in-doctype") === "invoice";
    setText("lbl-validdays", inv ? UI.f_valid_days_invoice : UI.f_valid_days_quote);
    var sf = $("#status-field");
    if (sf) sf.style.opacity = inv ? "1" : ".55";
  }

  function renderSummary(st, calc) {
    var dl = st.outlang, cur = st.currency;
    var fm = function (n) { return fmtMoney(n, dl, cur); };
    setText("sum-subtotal", fm(calc.subtotal));
    setText("sum-discount-pct", calc.discPct > 0 ? "(" + calc.discPct + "%)" : "");
    setText("sum-discount", calc.discPct > 0 ? "− " + fm(calc.discount) : fm(0));
    setText("sum-ship", fm(calc.ship));
    setText("sum-taxable", fm(calc.taxable));
    setText("sum-vat-pct", "(" + calc.vatRate + "%)");
    setText("sum-vat", fm(calc.vat));
    setText("sum-total", fm(calc.total));
    setText("sum-deposit-pct", "(" + calc.depPct + "%)");
    setText("sum-deposit", fm(calc.deposit));
    setText("sum-balance", fm(calc.balance));
    setText("sum-words", amountInWords(calc.total, dl, cur));

    var noteBox = $("#vat-note-box");
    if (noteBox) {
      var msg = "";
      var in2027 = st.docdate >= "2027-01-01";
      if (calc.vatRate === 8) msg = in2027 ? (UI.note_old8 || "") : (UI.note_8 || "");
      else if (in2027) msg = UI.note_2027 || "";
      noteBox.hidden = !msg;
      noteBox.textContent = msg;
    }
    // per-row amounts
    $$("#items-body .item-row").forEach(function (row, i) {
      var c = $(".it-amount", row);
      var it = calc.items[i];
      if (c) c.textContent = it ? fmtMoney(it.amount, dl, cur) : "";
    });
  }

  function renderAll() {
    if (PAGE !== "index") return;
    syncDocTypeUI();
    var st = readState();
    var calc = compute(st);
    currentCalc = calc;
    renderSummary(st, calc);
    var prev = $("#doc-preview");
    if (prev) prev.innerHTML = docHTML(st, st.outlang, calc, Pro.isActive());
    renderTerms();
    renderPricing();
    saveDraft();
  }

  /* ------------------------------------------------------------------ copy & print */
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.top = "-1000px";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  on($("#btn-copy"), "click", function () {
    var st = readState();
    var text = plainText(st, st.outlang, compute(st));
    function done() { toast(UI.toast_copied || "Copied ✓"); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    else { fallbackCopy(text); done(); }
  });

  var DOC_CSS = [
    "@page{size:A4;margin:12mm}",
    "*{box-sizing:border-box}",
    "body{margin:0;color:#0f1b2d;font-family:'Inter','Be Vietnam Pro','Noto Sans KR','Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;background:#fff}",
    ".doc-paper{padding:0;max-width:none;box-shadow:none;border-radius:0}",
    ".d-head{display:flex;justify-content:space-between;gap:16px;border-bottom:3px solid #0f766e;padding-bottom:8px}",
    ".d-seller-name{font-weight:800;font-size:15px;text-transform:uppercase}",
    ".d-seller-sub{font-size:11px;color:#475569;margin-top:2px}",
    ".d-title{font-size:22px;font-weight:800;letter-spacing:.06em;color:#0f766e;text-align:right;line-height:1.15}",
    ".d-meta{text-align:right;font-size:11.5px;margin-top:4px}.d-meta b{color:#0f766e}",
    ".d-parties{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}",
    ".d-party{border:1px solid #d8e1ec;border-radius:8px;padding:9px 11px;background:#f8fafc}",
    ".d-party h4{margin:0 0 4px;font-size:10px;letter-spacing:.05em;color:#0f766e;text-transform:uppercase}",
    ".d-party div{font-size:11.5px}.d-party .nm{font-weight:800;font-size:12.5px}",
    "table.d-table{width:100%;border-collapse:collapse;margin-top:12px;font-size:11.5px}",
    ".d-table th{background:#0f766e;color:#fff;text-align:left;padding:6px 7px;font-size:10px;text-transform:uppercase;letter-spacing:.03em}",
    ".d-table td{border-bottom:1px solid #e2e8f0;padding:6px 7px;vertical-align:top}",
    ".d-table td.num,.d-table th.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}",
    ".d-totals{display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:12px;align-items:start}",
    ".d-totals table{width:100%;border-collapse:collapse;font-size:12px}",
    ".d-totals td{padding:4px 6px;border-bottom:1px dashed #cbd5e1}",
    ".d-totals td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".d-totals tr.grand td{font-weight:800;font-size:13.5px;color:#0f766e;border-bottom:2px solid #0f766e}",
    ".d-words{border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;background:#f8fafc;font-size:11.5px;line-height:1.45}",
    ".d-words b{color:#0f766e;display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px}",
    ".d-note{margin-top:7px;padding:6px 8px;border-left:3px solid #f59e0b;background:#fffbeb;font-size:10.5px;color:#7c2d12}",
    ".d-terms{margin-top:12px}.d-terms h4{font-size:10.5px;color:#0f766e;text-transform:uppercase;letter-spacing:.05em;margin:0 0 4px}",
    ".d-terms ol{margin:0;padding-left:17px;font-size:11.5px}.d-terms li{margin:2px 0}",
    ".d-notes{margin-top:9px;font-size:11.5px;white-space:pre-wrap}",
    ".d-sign{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:18px;text-align:center;font-size:11.5px}",
    ".d-sign .lbl{font-weight:700}.d-sign .space{height:42px}.d-sign .who{font-size:10.5px;color:#64748b}",
    ".d-foot{margin-top:14px;padding-top:5px;border-top:1px solid #e2e8f0;font-size:9.5px;color:#64748b;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}",
    ".d-wm{color:#b45309;font-weight:700}",
    ".pg{page-break-after:always}.pg:last-child{page-break-after:auto}"
  ].join("\n");

  function printDocs(mode) {
    var st = readState();
    var pro = Pro.isActive();
    var langs = mode === "all" ? ["vi", "en", "ko"] : [st.outlang];
    var parts = [];
    langs.forEach(function (lg) {
      var calc = compute(st);
      parts.push('<div class="pg"><div class="d-sheet">' + docHTML(st, lg, calc, pro) + "</div></div>");
    });
    var win = window.open("", "_blank");
    if (!win) { toast("Please allow pop-ups"); return; }
    var title = "VietQuoteGen_" + (st.docno || nowDate());
    var html = '<!doctype html><html lang="' + esc(st.outlang) + '"><head><meta charset="utf-8"><title>' + esc(title) + "</title><style>" + DOC_CSS + "</style></head><body>" + parts.join("") +
      "<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},300);};<\/script></body></html>";
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  on($("#btn-print"), "click", function () { printDocs("current"); });
  on($("#btn-print-all"), "click", function () { requirePro(function () { printDocs("all"); }); });

  /* ------------------------------------------------------------------ Excel (.xls) export */
  function xmlCell(v, style, type) {
    var isNum = type === "Number" || (type == null && typeof v === "number" && isFinite(v));
    var tt = isNum ? "Number" : "String";
    var data = isNum ? String(v) : escXml(v == null ? "" : v);
    return "<Cell" + (style ? ' ss:StyleID="' + style + '"' : "") + '><Data ss:Type="' + tt + '">' + data + "</Data></Cell>";
  }
  function xmlRow(cells) { return "<Row>" + cells.join("") + "</Row>"; }
  function xmlSheet(name, rows) { return '<Worksheet ss:Name="' + escXml(name) + '"><Table>' + rows.join("") + "</Table></Worksheet>"; }
  function buildXls() {
    var st = readState();
    var calc = compute(st);
    var dl = st.outlang;
    var doc = docFor(dl).doc;
    var cur = st.currency;
    var s1 = [];
    s1.push(xmlRow([xmlCell("VietQuoteGen — " + (st.doctype === "invoice" ? doc.title_invoice : doc.title_quote), "title")]));
    s1.push(xmlRow([xmlCell(doc.no, "b"), xmlCell(st.docno)]));
    s1.push(xmlRow([xmlCell(doc.date, "b"), xmlCell(st.docdate)]));
    s1.push(xmlRow([xmlCell(doc.valid_until + " / " + doc.due_date, "b"), xmlCell(addDays(st.docdate, parseInt(st.validdays, 10) || 0))]));
    s1.push(xmlRow([xmlCell(doc.seller, "b"), xmlCell(st.sellerName)]));
    s1.push(xmlRow([xmlCell(doc.addr, "b"), xmlCell(st.sellerAddr)]));
    s1.push(xmlRow([xmlCell(doc.tax_code, "b"), xmlCell(st.sellerTax)]));
    s1.push(xmlRow([xmlCell(doc.tel, "b"), xmlCell(st.sellerPhone)]));
    s1.push(xmlRow([xmlCell(doc.email, "b"), xmlCell(st.sellerEmail)]));
    s1.push(xmlRow([xmlCell(doc.buyer, "b"), xmlCell(st.buyerName)]));
    s1.push(xmlRow([xmlCell(doc.addr, "b"), xmlCell(st.buyerAddr)]));
    s1.push(xmlRow([xmlCell(doc.tax_code, "b"), xmlCell(st.buyerTax)]));
    s1.push(xmlRow([xmlCell(doc.attn, "b"), xmlCell(st.buyerContact)]));
    s1.push(xmlRow([]));
    s1.push(xmlRow([xmlCell(doc.col_no, "h"), xmlCell(doc.col_desc, "h"), xmlCell(doc.col_unit, "h"), xmlCell(doc.col_qty, "h"), xmlCell(doc.col_price, "h"), xmlCell(doc.col_amount, "h")]));
    calc.items.forEach(function (it, i) {
      if (!String(it.desc || "").trim() && !it.qty && !it.price) return;
      s1.push(xmlRow([xmlCell(i + 1, "num", "Number"), xmlCell(it.desc), xmlCell(it.unit), xmlCell(it.qty, "num", "Number"), xmlCell(it.price, "num", "Number"), xmlCell(it.amount, "num", "Number")]));
    });
    s1.push(xmlRow([]));
    s1.push(xmlRow([xmlCell(doc.subtotal, "b"), xmlCell(calc.subtotal, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.discount + " (" + calc.discPct + "%)", "b"), xmlCell(-calc.discount, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.ship, "b"), xmlCell(calc.ship, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.taxable, "b"), xmlCell(calc.taxable, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.vat + " (" + calc.vatRate + "%)", "b"), xmlCell(calc.vat, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.total, "b"), xmlCell(calc.total, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.deposit + " (" + calc.depPct + "%)", "b"), xmlCell(calc.deposit, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.balance, "b"), xmlCell(calc.balance, "num", "Number")]));
    s1.push(xmlRow([xmlCell(doc.in_words, "b"), xmlCell(amountInWords(calc.total, dl, cur))]));
    s1.push(xmlRow([xmlCell(doc.terms, "b")]));
    buildTerms(st, calc, dl).forEach(function (x, i) { s1.push(xmlRow([xmlCell((i + 1) + ".", "b"), xmlCell(x)])); });
    if (String(st.notes || "").trim()) s1.push(xmlRow([xmlCell(doc.notes, "b"), xmlCell(st.notes)]));

    var s2 = [xmlRow([xmlCell("#", "h"), xmlCell("Description", "h"), xmlCell("Unit", "h"), xmlCell("Qty", "h"), xmlCell("Unit price", "h"), xmlCell("Amount", "h")])];
    calc.items.forEach(function (it, i) {
      if (!String(it.desc || "").trim() && !it.qty && !it.price) return;
      s2.push(xmlRow([xmlCell(i + 1, "num", "Number"), xmlCell(it.desc), xmlCell(it.unit), xmlCell(it.qty, "num", "Number"), xmlCell(it.price, "num", "Number"), xmlCell(it.amount, "num", "Number")]));
    });

    var s3 = [xmlRow([xmlCell("Item", "h"), xmlCell("Value", "h")])];
    s3.push(xmlRow([xmlCell("Currency", "b"), xmlCell(cur)]));
    s3.push(xmlRow([xmlCell("Subtotal", "b"), xmlCell(calc.subtotal, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Discount %", "b"), xmlCell(calc.discPct, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Discount amount", "b"), xmlCell(calc.discount, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Shipping", "b"), xmlCell(calc.ship, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Taxable amount", "b"), xmlCell(calc.taxable, "num", "Number")]));
    s3.push(xmlRow([xmlCell("VAT %", "b"), xmlCell(calc.vatRate, "num", "Number")]));
    s3.push(xmlRow([xmlCell("VAT amount", "b"), xmlCell(calc.vat, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Total", "b"), xmlCell(calc.total, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Deposit %", "b"), xmlCell(calc.depPct, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Deposit", "b"), xmlCell(calc.deposit, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Balance due", "b"), xmlCell(calc.balance, "num", "Number")]));
    s3.push(xmlRow([xmlCell("Amount in words", "b"), xmlCell(amountInWords(calc.total, dl, cur))]));
    s3.push(xmlRow([xmlCell("Note", "b"), xmlCell(st.docdate >= "2027-01-01" ? "VAT 10% standard restored from 1 Jan 2027 (Resolution 204/2025/QH15 ended 31 Dec 2026)." : "VAT 8% cut valid until 31 Dec 2026.")]));

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      "<Styles>" +
      '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Arial" ss:Size="10"/></Style>' +
      '<Style ss:ID="title"><Font ss:FontName="Arial" ss:Size="14" ss:Bold="1" ss:Color="#0F766E"/></Style>' +
      '<Style ss:ID="h"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F766E" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="b"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1"/></Style>' +
      '<Style ss:ID="num"><Alignment ss:Horizontal="Right" ss:Vertical="Top"/></Style>' +
      "</Styles>" +
      xmlSheet("Quotation", s1) + xmlSheet("Line_Items", s2) + xmlSheet("Calc", s3) +
      "</Workbook>";
    return xml;
  }
  function downloadFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(url); document.body.removeChild(a); }, 800);
    } catch (e) { toast("Download failed"); }
  }
  on($("#btn-xls"), "click", function () {
    requirePro(function () {
      var st = readState();
      downloadFile("VietQuoteGen_" + (st.docno || nowDate()) + ".xls", buildXls(), "application/vnd.ms-excel");
      toast(UI.toast_saved || "Saved ✓");
    });
  });

  /* ------------------------------------------------------------------ saved quotes (Pro) */
  function readSaved() { try { return JSON.parse(localStorage.getItem(QUOTES_STORE) || "[]") || []; } catch (e) { return []; } }
  function writeSaved(a) { try { localStorage.setItem(QUOTES_STORE, JSON.stringify(a || [])); } catch (e) {} }
  function renderSaved() {
    var ul = $("#tpl-list"), empty = $("#tpl-empty");
    if (!ul) return;
    var a = readSaved();
    ul.innerHTML = a.map(function (p) {
      return '<li class="saved-item"><div class="saved-main"><strong>' + esc(p.name) + "</strong><small>" + esc(p.savedAt || "") + " · " + esc(p.label || "") + '</small></div><span class="saved-actions"><button type="button" class="btn btn-sm" data-tpl-load="' + esc(p.id) + '">' + esc(UI.tpl_load || "Load") + '</button><button type="button" class="btn btn-sm btn-ghost" data-tpl-del="' + esc(p.id) + '">' + esc(UI.tpl_delete || "Delete") + "</button></span></li>";
    }).join("");
    if (empty) { empty.hidden = a.length > 0; empty.textContent = UI.tpl_empty || ""; }
  }
  on($("#btn-save"), "click", function () {
    requirePro(function () { renderSaved(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); });
  });
  on($("#tpl-save"), "click", function () {
    requirePro(function () {
      var n = $("#tpl-name");
      var name = (n && n.value ? n.value : "").trim() || ("Quote " + nowDate());
      var st = readState();
      var a = readSaved();
      a.unshift({ id: "q" + Date.now().toString(36), name: name, savedAt: nowDate() + " " + new Date().toTimeString().slice(0, 5), label: st.docno + " · " + fmtMoney(compute(st).total, st.outlang, st.currency), data: st });
      writeSaved(a); renderSaved();
      if (n) n.value = "";
      toast(UI.toast_saved || "Saved ✓");
    });
  });
  on($("#tpl-list"), "click", function (e) {
    var el = e.target;
    if (!el.closest) return;
    var loadBtn = el.closest("[data-tpl-load]");
    var delBtn = el.closest("[data-tpl-del]");
    if (loadBtn) {
      var id = loadBtn.getAttribute("data-tpl-load");
      var p = readSaved().filter(function (x) { return x.id === id; })[0];
      if (p) { writeState(p.data); renderAll(); closeModals(); toast(UI.toast_loaded || "Loaded ✓"); }
    }
    if (delBtn) {
      var id2 = delBtn.getAttribute("data-tpl-del");
      writeSaved(readSaved().filter(function (x) { return x.id !== id2; }));
      renderSaved();
    }
  });

  /* ------------------------------------------------------------------ clause library */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(function () { toast(UI.toast_copied || "Copied ✓"); }).catch(function () { fallbackCopy(text); toast(UI.toast_copied || "Copied ✓"); }); }
    else { fallbackCopy(text); toast(UI.toast_copied || "Copied ✓"); }
  }
  function renderTerms() {
    var box = $("#terms-list");
    if (!box) return;
    var clauses = D.clauses || [];
    var free = D.clausesFree || 6;
    var pro = Pro.isActive();
    var html = [];
    clauses.forEach(function (c, i) {
      var unlocked = pro || i < free;
      if (unlocked) {
        html.push('<div class="clause-card"><div class="clause-head"><span class="clause-cat">' + esc(c.cat) + '</span><span class="clause-title">' + esc(c.t) + "</span>" +
          '<span class="pill ' + (i < free ? "pill-free" : "pill-pro") + '">' + esc(i < free ? (UI.tm_free_badge || "Free") : "Pro") + "</span></div>" +
          "<p>" + esc(c.b) + '</p><button type="button" class="btn btn-ghost btn-sm" data-copy-clause="' + i + '">' + esc(UI.tm_copy || "Copy") + "</button></div>");
      } else {
        html.push('<div class="clause-card locked"><div class="clause-head"><span class="clause-cat">' + esc(c.cat) + '</span><span class="clause-title">' + esc(c.t) + "</span>" +
          '<span class="pill pill-pro">★ Pro</span></div><p aria-hidden="true">' + esc((c.b || "").slice(0, 92)) + "…</p>" +
          '<button type="button" class="btn btn-ghost btn-sm" data-open-pro>' + esc(UI.tm_copy || "Copy") + " 🔒</button></div>");
      }
    });
    if (!pro) {
      html.push('<div class="lock-box"><strong>' + esc(UI.tm_lock_title || "") + "</strong><p>" + esc(UI.tm_lock_text || "") + '</p><button type="button" class="btn btn-pro btn-sm" data-open-pro>★ Pro — $12</button></div>');
    }
    box.innerHTML = html.join("");
    var note = $("#terms-lock-note");
    if (note) note.hidden = pro;
  }
  on($("#terms-list"), "click", function (e) {
    var btn = e.target.closest ? e.target.closest("[data-copy-clause]") : null;
    if (!btn) return;
    var i = parseInt(btn.getAttribute("data-copy-clause"), 10);
    var c = (D.clauses || [])[i];
    if (c) copyText(c.t + "\n" + c.b);
  });

  /* ------------------------------------------------------------------ pricing calculator */
  function pricingCalc() {
    var cost = num(val("pr-cost")) + num(val("pr-other"));
    var fee = num(val("pr-fee")) / 100, ads = num(val("pr-ads")) / 100, margin = num(val("pr-margin")) / 100, vat = num(val("pr-vat")) / 100;
    var denom = 1 - fee - ads - margin;
    function priceFor(m) {
      var d = 1 - fee - ads - m;
      return d > 0 ? cost / d : NaN;
    }
    var price = priceFor(margin);
    var priceIncl = price * (1 + vat);
    var beDen = 1 - fee - ads;
    var breakeven = beDen > 0 ? cost / beDen : NaN;
    var profit = price * margin;
    return { cost: cost, fee: fee, ads: ads, margin: margin, vat: vat, price: price, priceIncl: priceIncl, breakeven: breakeven, profit: profit, priceFor: priceFor };
  }
  function renderPricing() {
    var pc = pricingCalc();
    if (!$("#pr-price")) return;
    var cur = val("in-currency") || "VND";
    var lang = LANG;
    function fm(n) { return isFinite(n) ? fmtMoney(n, lang, cur) : "—"; }
    setText("pr-price", fm(pc.price));
    setText("pr-price-incl", fm(pc.priceIncl));
    setText("pr-breakeven", fm(pc.breakeven));
    setText("pr-profit", fm(pc.profit));
    setText("pr-margin-act", isFinite(pc.price) && pc.price > 0 ? (pc.profit / pc.price * 100).toFixed(1) + "%" : "—");

    var margins = [10, 15, 20, 25, 30, 35, 40];
    var active = Math.round(pc.margin * 100);
    var rows = margins.map(function (m) {
      var p = pc.priceFor(m / 100);
      var pi = p * (1 + pc.vat);
      var pf = p * (m / 100);
      var hi = Math.round(pc.margin * 100) === m ? ' style="background:var(--brand-50);font-weight:700"' : "";
      return "<tr" + hi + "><td>" + m + '%</td><td class="num">' + fm(p) + '</td><td class="num">' + fm(pf) + '</td><td class="num">' + fm(pi) + "</td></tr>";
    });
    var tb = $("#pr-table");
    if (tb) tb.innerHTML = rows.join("");

    var unit = num(val("pr-round")) || 10000;
    var units = [1000, 5000, 10000, 50000, 100000];
    var chips = units.map(function (u) {
      var r = isFinite(pc.price) ? Math.ceil(pc.price / u) * u : NaN;
      var rIncl = r * (1 + pc.vat);
      var sel = u === unit ? ' style="border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-ring)"' : "";
      return '<div class="round-chip"' + sel + "><span>" + fm(r) + "</span><small>" + (UI.pr_res_price_incl || "") + ": " + fm(rIncl) + "</small></div>";
    });
    var rl = $("#pr-round-list");
    if (rl) rl.innerHTML = chips.join("");
  }
  on($("#pr-copy"), "click", function () {
    var pc = pricingCalc();
    var cur = val("in-currency") || "VND";
    var L = [];
    L.push((UI.pr_title || "Cost → price") + " — " + todayISO());
    L.push((UI.pr_res_price || "Price excl. VAT") + ": " + fmtMoney(pc.price, LANG, cur));
    L.push((UI.pr_res_price_incl || "Customer pays") + ": " + fmtMoney(pc.priceIncl, LANG, cur));
    L.push((UI.pr_res_breakeven || "Break-even") + ": " + fmtMoney(pc.breakeven, LANG, cur));
    L.push((UI.pr_res_profit || "Profit") + ": " + fmtMoney(pc.profit, LANG, cur));
    L.push("");
    L.push((UI.pr_margin_col || "Margin") + " | " + (UI.pr_price_col || "Price") + " | " + (UI.pr_profit_col || "Profit") + " | " + (UI.pr_price_incl_col || "Customer pays"));
    [10, 15, 20, 25, 30, 35, 40].forEach(function (m) {
      var p = pc.priceFor(m / 100);
      L.push(m + "% | " + fmtMoney(p, LANG, cur) + " | " + fmtMoney(p * m / 100, LANG, cur) + " | " + fmtMoney(p * (1 + pc.vat), LANG, cur));
    });
    copyText(L.join("\n"));
  });

  /* ------------------------------------------------------------------ events */
  app.addEventListener("input", function (e) {
    if (e.target && e.target.closest && e.target.closest("#items-body")) { /* item edit */ }
    if (e.target && e.target.closest && e.target.closest("[data-pane='pricing']")) { renderPricing(); return; }
    if (e.target && e.target.closest && e.target.closest("[data-pane='terms']")) { return; }
    if (e.target && (e.target.id === "pr-cost" || e.target.id === "pr-other" || e.target.id === "pr-fee" || e.target.id === "pr-ads" || e.target.id === "pr-margin" || e.target.id === "pr-vat" || e.target.id === "pr-round")) { renderPricing(); return; }
    renderAll();
  });
  app.addEventListener("change", function (e) {
    if (e.target && (e.target.id === "pr-cost" || e.target.id === "pr-other" || e.target.id === "pr-fee" || e.target.id === "pr-ads" || e.target.id === "pr-margin" || e.target.id === "pr-vat" || e.target.id === "pr-round")) { renderPricing(); return; }
    if (e.target && (e.target.id === "in-currency" || e.target.id === "in-outlang")) { renderAll(); return; }
    renderAll();
  });

  on($("#btn-add-item"), "click", function () {
    var count = $$("#items-body .item-row").length;
    if (count >= FREE_ITEMS && !Pro.isActive()) {
      requirePro(function () { addItemRow({ desc: "", unit: "", qty: 1, price: 0 }, true); renderAll(); });
      return;
    }
    addItemRow({ desc: "", unit: "", qty: 1, price: 0 }, true);
    renderAll();
  });
  on($("#items-body"), "click", function (e) {
    var btn = e.target.closest ? e.target.closest(".row-del") : null;
    if (!btn) return;
    var rows = $$("#items-body .item-row");
    if (rows.length <= 1) { toast("At least 1 line"); return; }
    var row = btn.closest(".item-row");
    if (row) row.parentNode.removeChild(row);
    renumberRows();
    renderAll();
  });

  on($("#btn-sample"), "click", function () {
    var s = JSON.parse(JSON.stringify(D.sample || {}));
    var st = readState();
    // keep current UI language document language and today's date unless the sample sets year 2027
    var payload = {
      doctype: "quote", docno: s.docNo, docdate: todayISO(), status: "unpaid", validdays: "15", outlang: st.outlang, currency: "VND",
      sellerName: s.sellerName, sellerAddr: s.sellerAddr, sellerTax: s.sellerTax, sellerPhone: s.sellerPhone, sellerEmail: s.sellerEmail,
      buyerName: s.buyerName, buyerAddr: s.buyerAddr, buyerTax: s.buyerTax, buyerContact: s.buyerContact,
      items: s.items, discount: s.discountPct, ship: s.ship, vat: s.vatRate, deposit: s.depositPct,
      payterms: "deposit_balance", delivery: "deliver_buyer", leaddays: 7, warranty: "12", notes: ""
    };
    writeState(payload);
    renderAll();
    toast(UI.toast_loaded || "Loaded ✓");
  });

  /* ------------------------------------------------------------------ tabs */
  $$(".out-tab").forEach(function (b) {
    b.addEventListener("click", function () {
      var key = b.getAttribute("data-tab");
      $$(".out-tab").forEach(function (x) { x.classList.toggle("active", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === key); });
      if (key === "pricing") renderPricing();
      if (key === "terms") renderTerms();
    });
  });

  /* ------------------------------------------------------------------ boot */
  (function boot() {
    var had = restoreDraft();
    if (!had) {
      setVal("in-docdate", todayISO());
    }
    renderAll();
  })();
})();
