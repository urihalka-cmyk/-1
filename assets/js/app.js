/* ==========================================================================
   VietTradeCalc — app.js
   Duty & VAT calculator · FCT calculator · CBM & container calculator
   Pro license (Gumroad) · saved calculations · CSV / Excel / PDF reports
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.VTC_CONFIG || {};
  var I18N = window.VTC_I18N || {};
  var LANG = (document.documentElement.getAttribute("lang") || "en").slice(0, 2).toLowerCase();
  var T = I18N[LANG] || I18N.en || {};
  var LOCALE = { en: "en-US", ko: "ko-KR", vi: "vi-VN" }[LANG] || "en-US";
  var ROOT = document.documentElement.getAttribute("data-root") || "";
  var PAGE = document.documentElement.getAttribute("data-page") || "";
  var GUM = CONFIG.gumroad || {};
  var SITE_URL = (CONFIG.siteUrl || "https://urihalka-cmyk.github.io/-1").replace(/\/$/, "");
  var SITE_HOST = SITE_URL.replace(/^https?:\/\//, "");
  var FX_DEFAULT = { USD: (CONFIG.fx && CONFIG.fx.usd) || 26300, KRW: (CONFIG.fx && CONFIG.fx.krw) || 19 };

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $$(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function on(el, ev, fn) {
    if (el) el.addEventListener(ev, fn);
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }
  function toNum(el) {
    if (!el) return 0;
    var v = parseFloat(String(el.value).replace(/,/g, "").replace(/\s/g, ""));
    return isFinite(v) ? v : 0;
  }
  function numStr(v, digits) {
    if (!isFinite(v)) return "—";
    try {
      return v.toLocaleString(LOCALE, { minimumFractionDigits: digits || 0, maximumFractionDigits: digits || 0 });
    } catch (e) {
      return String(Math.round(v));
    }
  }
  function fmtVND(v) {
    return numStr(v, 0) + "\u00A0VND";
  }
  function fmtUSD(v) {
    return "$" + numStr(v, 2);
  }
  function fmtKRW(v) {
    return numStr(v, 0) + "\u00A0KRW";
  }
  function fmtCur(v, cur) {
    return cur === "USD" ? fmtUSD(v) : cur === "KRW" ? fmtKRW(v) : fmtVND(v);
  }
  function fmtPct(v) {
    if (!isFinite(v)) return "—";
    return numStr(Math.round(v * 100) / 100, 0) + "%";
  }
  function fmtPct1(v) {
    if (!isFinite(v)) return "—";
    return numStr(Math.round(v * 10) / 10, 1) + "%";
  }
  function fmtCbm(v) {
    return numStr(v, 2) + "\u00A0CBM";
  }
  function dateStr(d) {
    d = d || new Date();
    try {
      return d.toLocaleString(LOCALE, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
    } catch (e) {
      return d.toISOString().slice(0, 16).replace("T", " ");
    }
  }

  /* ------------------------------------------------------------------ toast */
  var toastTimer = null;
  function toast(msg) {
    var box = $("#toast");
    if (!box) return;
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      box.classList.remove("show");
    }, 2600);
  }

  /* ------------------------------------------------------------------ theme */
  function applyTheme(t) {
    if (t === "dark" || t === "light") document.documentElement.setAttribute("data-theme", t);
  }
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
      applyTheme(next);
      try {
        localStorage.setItem("vtc_theme", next);
      } catch (e) {}
      sync();
    });
    sync();
  })();

  /* ------------------------------------------------------------------ modals */
  var lastFocus = null;
  function openModal(id) {
    var m = $("#" + id);
    if (!m) return;
    lastFocus = document.activeElement;
    m.hidden = false;
    document.body.classList.add("modal-open");
    var f = m.querySelector("input, button, a");
    if (f) {
      try {
        f.focus({ preventScroll: true });
      } catch (e) {}
    }
  }
  function closeModals() {
    $$(".modal-backdrop").forEach(function (m) {
      m.hidden = true;
    });
    document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) {
      try {
        lastFocus.focus({ preventScroll: true });
      } catch (e) {}
    }
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest && t.closest("[data-close-modal]")) {
      e.preventDefault();
      closeModals();
      return;
    }
    if (t.classList && t.classList.contains("modal-backdrop")) {
      closeModals();
      return;
    }
    var pro = t.closest && t.closest("[data-open-pro]");
    if (pro) {
      e.preventDefault();
      openModal("pro-modal");
      return;
    }
    var sv = t.closest && t.closest("[data-open-saved]");
    if (sv) {
      e.preventDefault();
      requirePro(function () {
        renderSaved();
        openModal("saved-modal");
      });
      return;
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeModals();
  });

  /* ------------------------------------------------------------------ Pro state */
  var PRO_STORE = "vtc_pro_v1";
  var SAVED_STORE = "vtc_saved_v1";
  var Pro = {
    read: function () {
      try {
        return JSON.parse(localStorage.getItem(PRO_STORE) || "{}") || {};
      } catch (e) {
        return {};
      }
    },
    write: function (o) {
      try {
        localStorage.setItem(PRO_STORE, JSON.stringify(o || {}));
      } catch (e) {}
    },
    isActive: function () {
      return !!this.read().active;
    }
  };
  var pendingProAction = null;
  function requirePro(fn) {
    if (Pro.isActive()) {
      fn();
      return false;
    }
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
    $$("[data-pro-hide]").forEach(function (el) {
      el.hidden = active;
    });
    var keyInput = $("#pro-license-input");
    var st = Pro.read();
    if (keyInput && st.key && !active && !keyInput.value) keyInput.value = st.key;
    $$("[data-pro-chip]").forEach(function (el) {
      el.hidden = !active;
    });
    document.documentElement.setAttribute("data-pro", active ? "active" : "free");
  }
  function setLicenseMsg(msg, kind) {
    var el = $("#pro-license-msg");
    if (!el) return;
    el.textContent = msg || "";
    el.className = "license-msg " + (kind || "muted");
  }
  function verifyLicense(key) {
    var productId = GUM.licenseProductId || "vietnam-cipl-customs-checklist";
    var endpoint = GUM.licenseEndpoint || "https://api.gumroad.com/v2/licenses/verify";
    var body = new URLSearchParams();
    body.set("product_id", productId);
    body.set("license_key", key);
    body.set("increment_uses_count", "false");
    return fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: body.toString()
    }).then(function (res) {
      return res.json().then(function (data) {
        return { ok: res.ok, data: data };
      });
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
    if (fn) {
      setTimeout(fn, 60);
    }
  }
  function initLicenseUI() {
    var btn = $("#pro-verify-btn");
    var input = $("#pro-license-input");
    on(btn, "click", function () {
      var key = (input && input.value ? input.value : "").trim();
      if (!key) {
        setLicenseMsg(T.license_empty || "Please enter your license key.", "warn");
        return;
      }
      btn.disabled = true;
      setLicenseMsg(T.license_checking || "Checking your license key…", "muted");
      verifyLicense(key)
        .then(function (r) {
          btn.disabled = false;
          var d = r.data || {};
          if (purchaseIsValid(d)) {
            Pro.write({ key: key, active: true, verifiedAt: new Date().toISOString(), email: d.purchase.email || "" });
            setLicenseMsg(T.license_ok || "License verified — Pro is active on this device.", "ok");
            onProActivated();
          } else if (d.success === false) {
            setLicenseMsg(T.license_invalid || "That license key is not valid.", "err");
          } else {
            Pro.write({ key: key, pending: true });
            setLicenseMsg(T.license_pending || "Could not reach Gumroad right now. Your key is saved — try again later.", "warn");
          }
        })
        .catch(function () {
          btn.disabled = false;
          Pro.write({ key: key, pending: true });
          setLicenseMsg(T.license_pending || "Could not reach Gumroad right now. Your key is saved — try again later.", "warn");
        });
    });
    on(input, "keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        if (btn) btn.click();
      }
    });
    var deact = $("#pro-deactivate");
    on(deact, "click", function () {
      Pro.write({});
      setLicenseMsg("", "muted");
      updateProUI();
      toast(T.license_deactivated || "Pro deactivated on this device.");
    });
    // Background re-verify when a key is stored but not yet active.
    var st = Pro.read();
    if (st.key && !st.active) {
      verifyLicense(st.key)
        .then(function (r) {
          if (purchaseIsValid(r.data)) {
            Pro.write({ key: st.key, active: true, verifiedAt: new Date().toISOString(), email: r.data.purchase.email || "" });
            updateProUI();
            toast(T.license_ok || "License verified — Pro is active.");
          }
        })
        .catch(function () {});
    }
  }

  /* ------------------------------------------------------------------ Saved calculations */
  function readSaved() {
    try {
      var a = JSON.parse(localStorage.getItem(SAVED_STORE) || "[]");
      return Array.isArray(a) ? a : [];
    } catch (e) {
      return [];
    }
  }
  function writeSaved(a) {
    try {
      localStorage.setItem(SAVED_STORE, JSON.stringify(a.slice(0, 200)));
    } catch (e) {}
  }
  function saveItem(type, title, summary, payload) {
    var a = readSaved();
    a.unshift({
      id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: type,
      title: title,
      summary: summary,
      at: new Date().toISOString(),
      lang: LANG,
      payload: payload
    });
    writeSaved(a);
    toast(T.toast_saved || "Saved");
    renderSaved();
  }
  function typeLabel(type) {
    return type === "duty" ? T.type_duty || "Duty & VAT" : type === "fct" ? T.type_fct || "FCT" : T.type_cbm || "CBM & Container";
  }
  var pageForType = { duty: "index", fct: "fct-calculator", cbm: "cbm-container-calculator" };
  function renderSaved() {
    var list = $("#saved-list");
    var empty = $("#saved-empty");
    if (!list) return;
    var a = readSaved();
    list.innerHTML = "";
    if (empty) empty.hidden = a.length > 0;
    a.forEach(function (item) {
      var li = document.createElement("li");
      li.className = "saved-item";
      li.setAttribute("data-id", item.id);
      var d = new Date(item.at);
      li.innerHTML =
        '<div class="saved-main"><strong>' +
        esc(typeLabel(item.type) + " · " + item.title) +
        "</strong><small>" +
        esc(dateStr(d) + (item.summary ? " — " + item.summary : "")) +
        "</small></div>" +
        '<div class="btn-group"><button type="button" class="btn btn-sm btn-primary" data-saved-open>' +
        esc(T.saved_open || "Open") +
        '</button><button type="button" class="btn btn-sm" data-saved-del>' +
        esc(T.saved_delete || "Delete") +
        "</button></div>";
      list.appendChild(li);
    });
  }
  document.addEventListener("click", function (e) {
    var t = e.target;
    var openBtn = t.closest && t.closest("[data-saved-open]");
    var delBtn = t.closest && t.closest("[data-saved-del]");
    if (openBtn) {
      var id1 = openBtn.closest(".saved-item").getAttribute("data-id");
      var item = readSaved().filter(function (x) {
        return x.id === id1;
      })[0];
      if (!item) return;
      closeModals();
      if ((PAGE === "duty" && item.type === "duty") || (PAGE === "fct" && item.type === "fct") || (PAGE === "cbm" && item.type === "cbm")) {
        loadPayload(item.type, item.payload);
        toast(T.toast_loaded || "Loaded");
      } else {
        var slug = pageForType[item.type] || "index";
        window.location.href = ROOT + slug + ".html?load=" + encodeURIComponent(item.id);
      }
    }
    if (delBtn) {
      var id2 = delBtn.closest(".saved-item").getAttribute("data-id");
      var ok = true;
      try {
        ok = window.confirm(T.confirm_delete || "Delete this saved calculation?");
      } catch (err) {}
      if (!ok) return;
      writeSaved(
        readSaved().filter(function (x) {
          return x.id !== id2;
        })
      );
      renderSaved();
      toast(T.toast_deleted || "Deleted");
    }
  });
  function applyLoadParam() {
    var id = null;
    try {
      id = new URLSearchParams(window.location.search).get("load");
    } catch (e) {}
    if (!id) return;
    var item = readSaved().filter(function (x) {
      return x.id === id;
    })[0];
    if (item && item.payload) loadPayload(item.type, item.payload);
  }

  /* ------------------------------------------------------------------ Reports (print / CSV / Excel) */
  function collectFields(form) {
    var out = [];
    if (!form) return out;
    $$("input[id], select[id]", form).forEach(function (el) {
      if (el.type === "hidden" || el.type === "radio" || el.type === "checkbox") return;
      if (el.closest("[hidden]")) return;
      if (el.type === "radio") return;
      var lab = form.querySelector('label[for="' + el.id + '"]') || document.querySelector('label[for="' + el.id + '"]');
      var label = lab ? lab.textContent.trim() : el.id;
      var val = el.tagName === "SELECT" ? (el.options[el.selectedIndex] ? el.options[el.selectedIndex].textContent.trim() : el.value) : el.value;
      if (val === "" || val == null) return;
      out.push([label, String(val)]);
    });
    $$("input[type=radio]:checked", form).forEach(function (el) {
      if (el.closest("[hidden]")) return;
      var lab = form.querySelector('label[for="' + el.id + '"]');
      out.push([T.report_mode || "Contract basis", lab ? lab.textContent.trim() : el.value]);
    });
    return out;
  }
  function collectTable(table) {
    var rows = [];
    if (!table) return rows;
    var head = [];
    $$("thead th", table).forEach(function (th) {
      head.push(th.textContent.trim());
    });
    if (head.length) rows.push(head);
    $$("tbody tr, tfoot tr", table).forEach(function (tr) {
      if (tr.classList.contains("is-zero") || tr.hidden) return;
      var cells = [];
      $$("td", tr).forEach(function (td) {
        var clone = td.cloneNode(true);
        $$(".best-tag", clone).forEach(function (b) {
          b.parentNode.removeChild(b);
        });
        cells.push(clone.textContent.replace(/\s+/g, " ").trim());
      });
      rows.push(cells);
    });
    return rows;
  }
  function buildReport(opts) {
    // opts: {title, inputs, tables:[{heading, rows}], notes:[...]}
    var out = { title: opts.title, subtitle: opts.subtitle || "", date: dateStr(), inputs: opts.inputs || [], tables: opts.tables || [], notes: opts.notes || [] };
    return out;
  }
  function reportToCsv(rep) {
    var lines = [];
    function row(arr) {
      lines.push(
        arr
          .map(function (c) {
            var s = c == null ? "" : String(c);
            return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          })
          .join(",")
      );
    }
    row([rep.title]);
    if (rep.subtitle) row([rep.subtitle]);
    row([(T.report_date || "Date"), rep.date]);
    row([]);
    if (rep.inputs.length) {
      row([T.report_inputs || "Inputs", ""]);
      rep.inputs.forEach(function (p) {
        row([p[0], p[1]]);
      });
      row([]);
    }
    rep.tables.forEach(function (tb) {
      if (tb.heading) row([tb.heading]);
      tb.rows.forEach(function (r) {
        row(r);
      });
      row([]);
    });
    rep.notes.forEach(function (n) {
      row([n]);
    });
    row([T.report_footer || "Generated with VietTradeCalc"]);
    return "\ufeff" + lines.join("\r\n");
  }
  function reportToXlsHtml(rep) {
    var html =
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>VietTradeCalc</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--><style>td,th{border:1px solid #cbd5e1;padding:4px;vertical-align:top}th{background:#eef3f9;font-weight:bold}h1{font-size:14pt}h2{font-size:11pt}</style></head><body>';
    html += "<h1>" + esc(rep.title) + "</h1>";
    if (rep.subtitle) html += "<p>" + esc(rep.subtitle) + "</p>";
    html += "<p>" + esc((T.report_date || "Date") + ": " + rep.date) + "</p>";
    if (rep.inputs.length) {
      html += "<h2>" + esc(T.report_inputs || "Inputs") + "</h2><table>";
      rep.inputs.forEach(function (p) {
        html += "<tr><td>" + esc(p[0]) + "</td><td>" + esc(p[1]) + "</td></tr>";
      });
      html += "</table>";
    }
    rep.tables.forEach(function (tb) {
      if (tb.heading) html += "<h2>" + esc(tb.heading) + "</h2>";
      html += "<table>";
      tb.rows.forEach(function (r, i) {
        html += "<tr>" + r.map(function (c) {
          return i === 0 ? "<th>" + esc(c) + "</th>" : "<td>" + esc(c) + "</td>";
        }).join("") + "</tr>";
      });
      html += "</table>";
    });
    rep.notes.forEach(function (n) {
      html += "<p>" + esc(n) + "</p>";
    });
    html += "<p>" + esc(T.report_footer || "Generated with VietTradeCalc") + "</p></body></html>";
    return html;
  }
  function downloadFile(filename, content, mime) {
    try {
      var blob = new Blob([content], { type: mime });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 500);
    } catch (e) {
      toast(T.toast_export_fail || "Export failed in this browser.");
    }
  }
  function fileStamp() {
    var d = new Date();
    function p(n) {
      return (n < 10 ? "0" : "") + n;
    }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }
  function printReport(rep) {
    var w = window.open("", "_blank", "width=920,height=1040");
    if (!w) {
      toast(T.toast_popup_blocked || "Please allow pop-ups to print the report.");
      return;
    }
    var css =
      "body{font-family:Inter,'Noto Sans KR','Be Vietnam Pro',Arial,sans-serif;color:#0f1b2d;margin:34px;line-height:1.5}" +
      ".head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0b6e6a;padding-bottom:10px;margin-bottom:12px}" +
      ".brand{font-weight:800;color:#0b6e6a;font-size:17px}.url{font-size:11px;color:#6b7a90}" +
      "h1{font-size:21px;margin:6px 0 2px}.sub{color:#5a6a80;font-size:12px;margin:0 0 4px}.date{font-size:11.5px;color:#5a6a80}" +
      "h2{font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:#5a6a80;margin:22px 0 8px}" +
      "table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border-bottom:1px solid #d8e1ec;padding:7px 8px;text-align:left}" +
      "th{background:#eef3f9;font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;color:#5a6a80}" +
      "td.num,th.num{text-align:right;font-variant-numeric:tabular-nums}" +
      ".kv td:first-child{width:46%;color:#5a6a80;font-weight:600}" +
      ".note{font-size:11px;color:#5a6a80;margin-top:24px;border-top:1px solid #d8e1ec;padding-top:10px}.foot{font-size:11px;color:#8aa0b5;margin-top:4px}" +
      "@media print{body{margin:14mm}}";
    var h = "";
    h += '<div class="head"><div><div class="brand">VietTradeCalc</div><div class="url">' + esc(SITE_HOST) + '</div></div><div class="url">' + esc(rep.date) + "</div></div>";
    h += "<h1>" + esc(rep.title) + "</h1>";
    if (rep.subtitle) h += '<p class="sub">' + esc(rep.subtitle) + "</p>";
    if (rep.inputs.length) {
      h += "<h2>" + esc(T.report_inputs || "Inputs") + '</h2><table class="kv">';
      rep.inputs.forEach(function (p) {
        h += "<tr><td>" + esc(p[0]) + "</td><td>" + esc(p[1]) + "</td></tr>";
      });
      h += "</table>";
    }
    rep.tables.forEach(function (tb) {
      h += "<h2>" + esc(tb.heading || "") + "</h2><table>";
      tb.rows.forEach(function (r, i) {
        h += "<tr>" + r.map(function (c, j) {
          var isNum = i > 0 && j > 0 && /^[\d.,$₫%\sA-Za-z-]+$/.test(String(c)) && /\d/.test(String(c));
          return i === 0 ? "<th>" + esc(c) + "</th>" : "<td" + (isNum ? ' class="num"' : "") + ">" + esc(c) + "</td>";
        }).join("") + "</tr>";
      });
      h += "</table>";
    });
    h += '<p class="note">' + esc(T.report_disclaimer || "") + "</p>";
    h += '<p class="foot">' + esc(T.report_footer || "") + "</p>";
    var doc = "<!doctype html><html lang=\"" + esc(LANG) + '"><head><meta charset="utf-8"><title>' + esc(rep.title) + "</title><style>" + css + "</style></head><body>" + h + '<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},250);};<\/script></body></html>';
    w.document.open();
    w.document.write(doc);
    w.document.close();
  }
  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        toast(ok ? T.toast_copied || "Copied" : T.toast_copied_fail || "Copy failed");
      } catch (e) {
        toast(T.toast_copied_fail || "Copy failed");
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          toast(T.toast_copied || "Copied");
        },
        fallback
      );
    } else {
      fallback();
    }
  }
  function wireExportButtons(prefix, getReport) {
    var btnPrint = $("#" + prefix + "-print");
    var btnCsv = $("#" + prefix + "-csv");
    var btnXls = $("#" + prefix + "-xls");
    on(btnPrint, "click", function () {
      requirePro(function () {
        printReport(getReport());
      });
    });
    on(btnCsv, "click", function () {
      requirePro(function () {
        var rep = getReport();
        downloadFile("VietTradeCalc-" + prefix + "-" + fileStamp() + ".csv", reportToCsv(rep), "text/csv;charset=utf-8");
        toast(T.toast_exported || "CSV downloaded");
      });
    });
    on(btnXls, "click", function () {
      requirePro(function () {
        var rep = getReport();
        downloadFile("VietTradeCalc-" + prefix + "-" + fileStamp() + ".xls", reportToXlsHtml(rep), "application/vnd.ms-excel;charset=utf-8");
        toast(T.toast_exported || "Excel file downloaded");
      });
    });
  }
  function reportNotes() {
    var n = [];
    if (T.report_note) n.push(T.report_note);
    return n;
  }

  /* ================================================================== 1) DUTY & VAT CALCULATOR */
  var dutyState = null;
  function initDuty() {
    var form = $("#duty-form");
    if (!form) return;
    var PRESETS = CONFIG.tariffPresets || {};
    var cifEl = $("#duty-cif");
    var curEl = $("#duty-currency");
    var fxWrap = $("#duty-fx-wrap");
    var fxEl = $("#duty-fx");
    var groupEl = $("#duty-group");
    var schemeEl = $("#duty-scheme");
    var rateEl = $("#duty-rate");
    var sctEl = $("#duty-sct");
    var vatEl = $("#duty-vat");
    var fxCache = { USD: FX_DEFAULT.USD, KRW: FX_DEFAULT.KRW };

    function fxValue() {
      var cur = curEl.value;
      if (cur === "VND") return 1;
      var v = toNum(fxEl);
      return v > 0 ? v : FX_DEFAULT[cur] || 1;
    }
    function syncFx() {
      var cur = curEl.value;
      if (cur === "VND") {
        if (fxWrap) fxWrap.hidden = true;
      } else {
        if (fxWrap) fxWrap.hidden = false;
        if (fxEl) fxEl.value = fxCache[cur] || FX_DEFAULT[cur];
        var lab = $("#duty-fx-unit");
        if (lab) lab.textContent = cur;
      }
    }
    function syncRate() {
      var g = groupEl.value;
      var s = schemeEl.value;
      if (g !== "custom" && s !== "custom" && PRESETS[g] && PRESETS[g][s] != null) {
        rateEl.value = PRESETS[g][s];
      }
    }
    function compute() {
      var cur = curEl.value;
      var fx = fxValue();
      var cifOrig = Math.max(0, toNum(cifEl));
      var cifVnd = cur === "VND" ? cifOrig : cifOrig * fx;
      var dutyPct = clamp(toNum(rateEl), 0, 100);
      var duty = (cifVnd * dutyPct) / 100;
      var sctPct = clamp(toNum(sctEl), 0, 100);
      var sct = ((cifVnd + duty) * sctPct) / 100;
      var vatPct = clamp(parseFloat(vatEl.value) || 0, 0, 100);
      var vatBase = cifVnd + duty + sct;
      var vat = (vatBase * vatPct) / 100;
      var total = duty + sct + vat;
      var landed = cifVnd + total;
      var eff = cifVnd > 0 ? (total / cifVnd) * 100 : 0;
      return {
        cur: cur,
        fx: fx,
        cifOrig: cifOrig,
        cifVnd: cifVnd,
        dutyPct: dutyPct,
        duty: duty,
        sctPct: sctPct,
        sct: sct,
        sctBase: cifVnd + duty,
        vatPct: vatPct,
        vatBase: vatBase,
        vat: vat,
        total: total,
        landed: landed,
        eff: eff
      };
    }
    function cell(row, col) {
      var tr = $('#duty-breakdown tr[data-row="' + row + '"]');
      return tr ? tr.querySelector('[data-col="' + col + '"]') : null;
    }
    function setCell(row, col, text) {
      var c = cell(row, col);
      if (c) c.textContent = text;
    }
    function render() {
      var r = compute();
      dutyState = r;
      var orig = function (vnd) {
        return r.cur === "VND" ? "" : "≈ " + fmtCur(vnd / r.fx, r.cur);
      };
      var t = $("#duty-out-total");
      var l = $("#duty-out-landed");
      if (t) t.textContent = fmtVND(r.total);
      if (l) l.textContent = fmtVND(r.landed);
      var to = $("#duty-out-total-orig");
      var lo = $("#duty-out-landed-orig");
      if (to) to.textContent = orig(r.total);
      if (lo) lo.textContent = orig(r.landed);

      setCell("cif", "base", "—");
      setCell("cif", "rate", "—");
      setCell("cif", "amount", fmtVND(r.cifVnd));
      setCell("duty", "base", fmtVND(r.cifVnd));
      setCell("duty", "rate", fmtPct(r.dutyPct));
      setCell("duty", "amount", fmtVND(r.duty));
      setCell("sct", "base", fmtVND(r.sctBase));
      setCell("sct", "rate", fmtPct(r.sctPct));
      setCell("sct", "amount", fmtVND(r.sct));
      setCell("vat", "base", fmtVND(r.vatBase));
      setCell("vat", "rate", fmtPct(r.vatPct));
      setCell("vat", "amount", fmtVND(r.vat));
      setCell("taxes", "base", "—");
      setCell("taxes", "rate", "—");
      setCell("taxes", "amount", fmtVND(r.total));
      setCell("landed", "base", "—");
      setCell("landed", "rate", "—");
      setCell("landed", "amount", fmtVND(r.landed));
      setCell("effective", "base", "—");
      setCell("effective", "rate", "—");
      setCell("effective", "amount", fmtPct1(r.eff));

      var sctRow = $('#duty-breakdown tr[data-row="sct"]');
      if (sctRow) sctRow.classList.toggle("is-zero", r.sctPct <= 0);
    }
    function getPayload() {
      return {
        cif: cifEl.value,
        cur: curEl.value,
        fx: fxCache[curEl.value] || FX_DEFAULT[curEl.value] || "",
        group: groupEl.value,
        scheme: schemeEl.value,
        rate: rateEl.value,
        sct: sctEl.value,
        vat: vatEl.value
      };
    }
    function setPayload(p) {
      if (!p) return;
      if (p.cif != null) cifEl.value = p.cif;
      if (p.cur) curEl.value = p.cur;
      if (p.cur && p.cur !== "VND" && p.fx) fxCache[p.cur] = parseFloat(p.fx) || FX_DEFAULT[p.cur];
      if (p.group && $('option[value="' + p.group + '"]', groupEl)) groupEl.value = p.group;
      if (p.scheme) schemeEl.value = p.scheme;
      if (p.rate != null) rateEl.value = p.rate;
      if (p.sct != null) sctEl.value = p.sct;
      if (p.vat != null) vatEl.value = p.vat;
      syncFx();
      render();
    }
    function getReport() {
      var r = compute();
      var title = ($("#duty-calc") && $("#duty-calc").getAttribute("data-report-title")) || "Vietnam Import Duty & VAT Calculation";
      var sub = ($("#duty-calc") && $("#duty-calc").getAttribute("data-report-subtitle")) || "";
      var summary = [
        [T.summary_total_tax || "Total taxes payable", fmtVND(r.total) + (r.cur !== "VND" ? " (" + fmtCur(r.total / r.fx, r.cur) + ")" : "")],
        [T.summary_landed || "Total landed cost", fmtVND(r.landed) + (r.cur !== "VND" ? " (" + fmtCur(r.landed / r.fx, r.cur) + ")" : "")],
        [T.summary_effective || "Effective tax rate", fmtPct(r.eff)]
      ];
      var rows = collectTable($("#duty-breakdown"));
      return buildReport({
        title: title,
        subtitle: sub,
        inputs: collectFields(form),
        tables: [
          { heading: T.report_summary || "Summary", rows: [[T.report_item || "Item", T.report_value || "Value"]].concat(summary) },
          { heading: T.report_results || "Results", rows: rows }
        ],
        notes: reportNotes()
      });
    }
    function copySummary() {
      var r = compute();
      var lines = [];
      lines.push(T.type_duty || "Duty & VAT");
      lines.push((T.summary_total_tax || "Total taxes payable") + ": " + fmtVND(r.total));
      lines.push((T.summary_landed || "Total landed cost") + ": " + fmtVND(r.landed));
      lines.push((T.summary_effective || "Effective tax rate") + ": " + fmtPct(r.eff));
      lines.push("— VietTradeCalc · " + SITE_URL + "/");
      copyText(lines.join("\n"));
    }
    function saveCalc() {
      var r = compute();
      var gText = groupEl.options[groupEl.selectedIndex] ? groupEl.options[groupEl.selectedIndex].textContent.trim() : "";
      var title = fmtCur(r.cifOrig, r.cur) + " · " + (gText.length > 42 ? gText.slice(0, 42) + "…" : gText);
      var summary = (T.summary_total_tax || "Total tax") + " " + fmtVND(r.total) + " · " + fmtPct(r.dutyPct) + " + " + fmtPct(r.vatPct) + " VAT";
      saveItem("duty", title, summary, getPayload());
    }

    on(curEl, "change", function () {
      if (curEl.value !== "VND") fxCache[curEl.value] = fxCache[curEl.value] || FX_DEFAULT[curEl.value];
      syncFx();
      render();
    });
    on(fxEl, "input", function () {
      if (fxEl.value !== "") fxCache[curEl.value] = toNum(fxEl);
      render();
    });
    on(groupEl, "change", function () {
      syncRate();
      render();
    });
    on(schemeEl, "change", function () {
      if (schemeEl.value !== "custom") syncRate();
      render();
    });
    [cifEl, rateEl, sctEl].forEach(function (el) {
      on(el, "input", render);
    });
    on(vatEl, "change", render);
    on(vatEl, "input", render);
    on($("#duty-reset"), "click", function () {
      cifEl.value = "50000";
      curEl.value = "USD";
      fxCache.USD = FX_DEFAULT.USD;
      fxCache.KRW = FX_DEFAULT.KRW;
      groupEl.value = "h84";
      schemeEl.value = "mfn";
      rateEl.value = PRESETS.h84 ? PRESETS.h84.mfn : 5;
      sctEl.value = "0";
      vatEl.value = "10";
      syncFx();
      render();
      toast(T.toast_reset || "Reset");
    });
    on($("#duty-copy"), "click", copySummary);
    on($("#duty-save"), "click", function () {
      requirePro(saveCalc);
    });
    wireExportButtons("duty", getReport);

    // expose for load
    window.VTC_CALC = window.VTC_CALC || {};
    window.VTC_CALC.loadDuty = setPayload;
    window.VTC_CALC.saveDuty = saveCalc;

    syncFx();
    render();
  }

  /* ================================================================== 2) FCT CALCULATOR */
  function initFct() {
    var form = $("#fct-form");
    if (!form) return;
    var PRESETS = CONFIG.fctPresets || {};
    var amtEl = $("#fct-amount");
    var curEl = $("#fct-currency");
    var fxWrap = $("#fct-fx-wrap");
    var fxEl = $("#fct-fx");
    var presetEl = $("#fct-preset");
    var vatEl = $("#fct-vat");
    var citEl = $("#fct-cit");
    var fxCache = { USD: FX_DEFAULT.USD, KRW: FX_DEFAULT.KRW };
    function mode() {
      var c = form.querySelector('input[name="fct-mode"]:checked');
      return c ? c.value : "gross";
    }
    function fxValue() {
      var cur = curEl.value;
      if (cur === "VND") return 1;
      var v = toNum(fxEl);
      return v > 0 ? v : FX_DEFAULT[cur] || 1;
    }
    function syncFx() {
      var cur = curEl.value;
      if (cur === "VND") {
        if (fxWrap) fxWrap.hidden = true;
      } else {
        if (fxWrap) fxWrap.hidden = false;
        if (fxEl) fxEl.value = fxCache[cur] || FX_DEFAULT[cur];
        var lab = $("#fct-fx-unit");
        if (lab) lab.textContent = cur;
      }
    }
    function syncPreset() {
      var p = PRESETS[presetEl.value];
      if (p && presetEl.value !== "custom") {
        vatEl.value = p.vat;
        citEl.value = p.cit;
      }
    }
    function compute() {
      var cur = curEl.value;
      var fx = fxValue();
      var amtOrig = Math.max(0, toNum(amtEl));
      var amtVnd = cur === "VND" ? amtOrig : amtOrig * fx;
      var v = clamp(toNum(vatEl), 0, 100) / 100;
      var c = clamp(toNum(citEl), 0, 100) / 100;
      var m = mode();
      var taxable;
      var invalid = false;
      if (m === "net") {
        if (v + c >= 1) {
          invalid = true;
          taxable = 0;
        } else {
          taxable = amtVnd / (1 - v - c);
        }
      } else {
        taxable = amtVnd;
      }
      var vat = taxable * v;
      var cit = taxable * c;
      var total = vat + cit;
      var netToContractor = m === "gross" ? amtVnd - total : amtVnd;
      var payerCost = m === "gross" ? amtVnd : amtVnd + total;
      return {
        cur: cur,
        fx: fx,
        amtOrig: amtOrig,
        amtVnd: amtVnd,
        vatPct: v * 100,
        citPct: c * 100,
        mode: m,
        taxable: taxable,
        vat: vat,
        cit: cit,
        total: total,
        netToContractor: netToContractor,
        payerCost: payerCost,
        invalid: invalid
      };
    }
    function setCell(row, col, text) {
      var tr = $('#fct-breakdown tr[data-row="' + row + '"]');
      var c = tr ? tr.querySelector('[data-col="' + col + '"]') : null;
      if (c) c.textContent = text;
    }
    function render() {
      var r = compute();
      var orig = function (vnd) {
        return r.cur === "VND" ? "" : "≈ " + fmtCur(vnd / r.fx, r.cur);
      };
      var t = $("#fct-out-total");
      var p = $("#fct-out-cost");
      if (t) t.textContent = r.invalid ? "—" : fmtVND(r.total);
      if (p) p.textContent = r.invalid ? "—" : fmtVND(r.payerCost);
      var to = $("#fct-out-total-orig");
      var po = $("#fct-out-cost-orig");
      if (to) to.textContent = r.invalid ? "" : orig(r.total);
      if (po) po.textContent = r.invalid ? "" : orig(r.payerCost);
      var err = $("#fct-invalid");
      if (err) err.hidden = !r.invalid;

      setCell("taxable", "base", "—");
      setCell("taxable", "rate", "—");
      setCell("taxable", "amount", r.invalid ? "—" : fmtVND(r.taxable));
      setCell("vat", "base", r.invalid ? "—" : fmtVND(r.taxable));
      setCell("vat", "rate", fmtPct(r.vatPct));
      setCell("vat", "amount", r.invalid ? "—" : fmtVND(r.vat));
      setCell("cit", "base", r.invalid ? "—" : fmtVND(r.taxable));
      setCell("cit", "rate", fmtPct(r.citPct));
      setCell("cit", "amount", r.invalid ? "—" : fmtVND(r.cit));
      setCell("total", "base", "—");
      setCell("total", "rate", "—");
      setCell("total", "amount", r.invalid ? "—" : fmtVND(r.total));
      setCell("net", "base", "—");
      setCell("net", "rate", "—");
      setCell("net", "amount", r.invalid ? "—" : fmtVND(r.netToContractor));
      setCell("cost", "base", "—");
      setCell("cost", "rate", "—");
      setCell("cost", "amount", r.invalid ? "—" : fmtVND(r.payerCost));
      var vatRow = $('#fct-breakdown tr[data-row="vat"]');
      if (vatRow) vatRow.classList.toggle("is-zero", r.vatPct <= 0);
    }
    function getPayload() {
      return {
        amount: amtEl.value,
        cur: curEl.value,
        fx: fxCache[curEl.value] || FX_DEFAULT[curEl.value] || "",
        preset: presetEl.value,
        vat: vatEl.value,
        cit: citEl.value,
        mode: mode()
      };
    }
    function setPayload(p) {
      if (!p) return;
      if (p.amount != null) amtEl.value = p.amount;
      if (p.cur) curEl.value = p.cur;
      if (p.cur && p.cur !== "VND" && p.fx) fxCache[p.cur] = parseFloat(p.fx) || FX_DEFAULT[p.cur];
      if (p.preset && $('option[value="' + p.preset + '"]', presetEl)) presetEl.value = p.preset;
      if (p.vat != null) vatEl.value = p.vat;
      if (p.cit != null) citEl.value = p.cit;
      var radio = form.querySelector('input[name="fct-mode"][value="' + (p.mode || "gross") + '"]');
      if (radio) radio.checked = true;
      syncFx();
      render();
    }
    function getReport() {
      var r = compute();
      var title = ($("#fct-calc") && $("#fct-calc").getAttribute("data-report-title")) || "Vietnam Foreign Contractor Tax (FCT) Calculation";
      var sub = ($("#fct-calc") && $("#fct-calc").getAttribute("data-report-subtitle")) || "";
      var summary = [
        [T.fct_res_total || "Total FCT payable", r.invalid ? "—" : fmtVND(r.total)],
        [T.fct_res_cost || "Total cost to Vietnamese payer", r.invalid ? "—" : fmtVND(r.payerCost)],
        [T.fct_res_net || "Amount received by contractor", r.invalid ? "—" : fmtVND(r.netToContractor)]
      ];
      return buildReport({
        title: title,
        subtitle: sub,
        inputs: collectFields(form),
        tables: [
          { heading: T.report_summary || "Summary", rows: [[T.report_item || "Item", T.report_value || "Value"]].concat(summary) },
          { heading: T.report_results || "Results", rows: collectTable($("#fct-breakdown")) }
        ],
        notes: reportNotes()
      });
    }
    function copySummary() {
      var r = compute();
      if (r.invalid) {
        toast(T.fct_invalid || "VAT + CIT rate must be below 100%.");
        return;
      }
      var lines = [];
      lines.push(T.type_fct || "Foreign Contractor Tax (FCT)");
      lines.push((T.fct_res_taxable || "Taxable revenue") + ": " + fmtVND(r.taxable));
      lines.push("CIT: " + fmtVND(r.cit) + " · VAT: " + fmtVND(r.vat));
      lines.push((T.fct_res_total || "Total FCT payable") + ": " + fmtVND(r.total));
      lines.push((T.fct_res_cost || "Total cost to Vietnamese payer") + ": " + fmtVND(r.payerCost));
      lines.push("— VietTradeCalc · " + SITE_URL + "/");
      copyText(lines.join("\n"));
    }
    function saveCalc() {
      var r = compute();
      if (r.invalid) return;
      var pText = presetEl.options[presetEl.selectedIndex] ? presetEl.options[presetEl.selectedIndex].textContent.trim() : "";
      var title = fmtCur(r.amtOrig, r.cur) + " · " + (r.mode === "net" ? "Net" : "Gross") + " · " + (pText.length > 38 ? pText.slice(0, 38) + "…" : pText);
      var summary = (T.fct_res_total || "FCT") + " " + fmtVND(r.total) + " · VAT " + fmtPct(r.vatPct) + " · CIT " + fmtPct(r.citPct);
      saveItem("fct", title, summary, getPayload());
    }

    on(curEl, "change", function () {
      if (curEl.value !== "VND") fxCache[curEl.value] = fxCache[curEl.value] || FX_DEFAULT[curEl.value];
      syncFx();
      render();
    });
    on(fxEl, "input", function () {
      if (fxEl.value !== "") fxCache[curEl.value] = toNum(fxEl);
      render();
    });
    on(presetEl, "change", function () {
      syncPreset();
      render();
    });
    [amtEl, vatEl, citEl].forEach(function (el) {
      on(el, "input", render);
    });
    $$('input[name="fct-mode"]', form).forEach(function (el) {
      on(el, "change", render);
    });
    on($("#fct-reset"), "click", function () {
      amtEl.value = "100000";
      curEl.value = "USD";
      fxCache.USD = FX_DEFAULT.USD;
      fxCache.KRW = FX_DEFAULT.KRW;
      presetEl.value = "services";
      vatEl.value = PRESETS.services ? PRESETS.services.vat : 5;
      citEl.value = PRESETS.services ? PRESETS.services.cit : 5;
      var g = form.querySelector('input[name="fct-mode"][value="gross"]');
      if (g) g.checked = true;
      syncFx();
      render();
      toast(T.toast_reset || "Reset");
    });
    on($("#fct-copy"), "click", copySummary);
    on($("#fct-save"), "click", function () {
      requirePro(saveCalc);
    });
    wireExportButtons("fct", getReport);

    window.VTC_CALC = window.VTC_CALC || {};
    window.VTC_CALC.loadFct = setPayload;

    syncFx();
    render();
  }

  /* ================================================================== 3) CBM & CONTAINER CALCULATOR */
  function initCbm() {
    var rowsEl = $("#cbm-rows");
    if (!rowsEl) return;
    var tpl = $("#cbm-row-template");
    var addBtn = $("#cbm-add");
    var lfEl = $("#cbm-load-factor");
    var rateEl = $("#cbm-rate");
    var types = CONFIG.containers || [
      { id: "20gp", cbm: 33.2, payload: 28200 },
      { id: "40gp", cbm: 67.7, payload: 26750 },
      { id: "40hc", cbm: 76.4, payload: 26560 }
    ];
    var freeLimit = (CONFIG.pro && CONFIG.pro.freeCbmRows) || 3;

    function rows() {
      return $$(".cbm-row", rowsEl);
    }
    function renumber() {
      rows().forEach(function (row, i) {
        var n = row.querySelector(".cbm-row-num span");
        if (n) n.textContent = String(i + 1);
      });
    }
    function addRow(payload) {
      if (!tpl) return;
      var frag = tpl.content.cloneNode(true);
      var row = frag.querySelector(".cbm-row");
      if (payload) {
        Object.keys(payload).forEach(function (k) {
          var inp = row.querySelector('[data-f="' + k + '"]');
          if (inp && payload[k] != null) inp.value = payload[k];
        });
      }
      rowsEl.appendChild(frag);
      renumber();
      render();
    }
    function rowData(row) {
      function v(f) {
        var el = row.querySelector('[data-f="' + f + '"]');
        return el ? el.value : "";
      }
      var l = toNum(row.querySelector('[data-f="l"]'));
      var w = toNum(row.querySelector('[data-f="w"]'));
      var h = toNum(row.querySelector('[data-f="h"]'));
      var qty = Math.max(0, toNum(row.querySelector('[data-f="qty"]')));
      var kg = Math.max(0, toNum(row.querySelector('[data-f="kg"]')));
      var unitCbm = (l * w * h) / 1000000;
      return {
        name: v("name"),
        l: v("l"),
        w: v("w"),
        h: v("h"),
        qty: v("qty"),
        kg: v("kg"),
        unitCbm: unitCbm,
        cbm: unitCbm * qty,
        weight: kg * qty,
        qtyNum: qty
      };
    }
    function compute() {
      var items = rows().map(rowData);
      var totalCbm = 0;
      var totalWeight = 0;
      var totalUnits = 0;
      items.forEach(function (it) {
        totalCbm += it.cbm;
        totalWeight += it.weight;
        totalUnits += it.qtyNum;
      });
      var lf = clamp((parseFloat(lfEl ? lfEl.value : 85) || 85) / 100, 0.3, 1);
      var rate = Math.max(0, toNum(rateEl));
      var results = types.map(function (ct) {
        var usable = ct.cbm * lf;
        var byVol = totalCbm > 0 ? Math.ceil(totalCbm / usable - 1e-9) : 0;
        var byWt = totalWeight > 0 ? Math.ceil(totalWeight / ct.payload - 1e-9) : 0;
        var required = Math.max(byVol, byWt, totalCbm > 0 || totalWeight > 0 ? 1 : 0);
        var fillV = required > 0 ? (totalCbm / (required * usable)) * 100 : 0;
        var fillW = required > 0 ? (totalWeight / (required * ct.payload)) * 100 : 0;
        return {
          id: ct.id,
          cbm: ct.cbm,
          payload: ct.payload,
          usable: usable,
          byVol: byVol,
          byWt: byWt,
          required: required,
          fillV: fillV,
          fillW: fillW,
          capacityUsed: required * usable
        };
      });
      var best = null;
      results.forEach(function (r) {
        if (!best) {
          best = r;
          return;
        }
        if (r.required < best.required) best = r;
        else if (r.required === best.required && r.fillV > best.fillV) best = r;
      });
      return {
        items: items,
        totalCbm: totalCbm,
        totalWeight: totalWeight,
        totalUnits: totalUnits,
        density: totalCbm > 0 ? totalWeight / totalCbm : 0,
        lf: lf,
        rate: rate,
        results: results,
        best: best,
        transport: totalCbm * rate,
        transportPerContainer: best && best.required > 0 ? (totalCbm * rate) / best.required : 0
      };
    }
    function typeName(id) {
      var tr = $('#cbm-container-table tr[data-ct="' + id + '"]');
      var n = tr ? tr.querySelector("[data-name]") : null;
      return n ? n.textContent.trim() : id.toUpperCase();
    }
    function render() {
      var r = compute();
      rows().forEach(function (row, i) {
        var it = r.items[i];
        var out = row.querySelector(".cbm-item-out");
        if (out) {
          if (it.cbm > 0 || it.weight > 0) {
            out.textContent = "= " + numStr(it.unitCbm, 4) + " m³ × " + numStr(it.qtyNum, 0) + " → " + fmtCbm(it.cbm) + " · " + numStr(it.weight, 1) + " kg";
          } else {
            out.textContent = "";
          }
        }
      });
      var set = function (id, text) {
        var el = $(id);
        if (el) el.textContent = text;
      };
      set("#cbm-out-cbm", fmtCbm(r.totalCbm));
      set("#cbm-out-weight", numStr(r.totalWeight, 1) + " kg");
      set("#cbm-out-units", numStr(r.totalUnits, 0));
      set("#cbm-out-density", numStr(r.density, 1) + " kg/m³");
      set("#cbm-out-transport", fmtVND(r.transport));
      set("#cbm-out-transport-container", fmtVND(r.transportPerContainer));

      r.results.forEach(function (res) {
        var tr = $('#cbm-container-table tr[data-ct="' + res.id + '"]');
        if (!tr) return;
        var sc = function (col, text) {
          var c = tr.querySelector('[data-col="' + col + '"]');
          if (c) c.textContent = text;
        };
        sc("usable", numStr(res.usable, 1) + " CBM");
        sc("byvol", numStr(res.byVol, 0));
        sc("bywt", numStr(res.byWt, 0));
        sc("required", numStr(res.required, 0));
        sc("fillv", fmtPct(res.fillV));
        sc("fillw", fmtPct(res.fillW));
        tr.classList.toggle("is-best", !!r.best && r.best.id === res.id && (r.totalCbm > 0 || r.totalWeight > 0));
        var tag = tr.querySelector(".best-tag");
        if (tag) tag.hidden = !(tr.classList.contains("is-best"));
      });
      var bestEl = $("#cbm-out-best");
      if (bestEl) {
        if (r.best && (r.totalCbm > 0 || r.totalWeight > 0)) {
          bestEl.textContent = (T.cbm_recommend || "Best fit: {type} × {n} ({v}% full by volume)")
            .replace("{type}", typeName(r.best.id))
            .replace("{n}", numStr(r.best.required, 0))
            .replace("{v}", numStr(Math.round(r.best.fillV), 0));
        } else {
          bestEl.textContent = "";
        }
      }
    }
    function getPayload() {
      return {
        rows: rows().map(function (row) {
          var o = {};
          ["name", "l", "w", "h", "qty", "kg"].forEach(function (f) {
            var el = row.querySelector('[data-f="' + f + '"]');
            o[f] = el ? el.value : "";
          });
          return o;
        }),
        lf: lfEl ? lfEl.value : "85",
        rate: rateEl ? rateEl.value : ""
      };
    }
    function setPayload(p) {
      if (!p || !p.rows || !p.rows.length) return;
      while (rows().length > 1) {
        var last = rows()[rows().length - 1];
        last.parentNode.removeChild(last);
      }
      // reuse first row
      var first = rows()[0];
      ["name", "l", "w", "h", "qty", "kg"].forEach(function (f) {
        var el = first.querySelector('[data-f="' + f + '"]');
        if (el) el.value = p.rows[0][f] != null ? p.rows[0][f] : "";
      });
      for (var i = 1; i < p.rows.length; i++) addRow(p.rows[i]);
      if (lfEl && p.lf != null) lfEl.value = p.lf;
      if (rateEl && p.rate != null) rateEl.value = p.rate;
      renumber();
      render();
    }
    function itemsTableRows(r) {
      var head = [
        T.cbm_col_no || "#",
        T.cbm_name || "Item",
        T.cbm_col_dim || "L × W × H (cm)",
        T.cbm_qty || "Qty",
        T.cbm_col_cbm || "CBM",
        T.cbm_col_kg || "Weight (kg)"
      ];
      var out = [head];
      r.items.forEach(function (it, i) {
        if (!it.cbm && !it.weight) return;
        out.push([String(i + 1), it.name || "—", it.l + " × " + it.w + " × " + it.h, String(it.qtyNum), numStr(it.cbm, 3), numStr(it.weight, 1)]);
      });
      return out;
    }
    function containerTableRows(r) {
      var head = [
        T.cbm_res_container || "Container",
        T.cbm_res_usable || "Usable CBM / unit",
        T.cbm_res_byvol || "By volume",
        T.cbm_res_bywt || "By weight",
        T.cbm_res_required || "Containers needed",
        T.cbm_res_fillv || "Volume fill",
        T.cbm_res_fillw || "Weight fill"
      ];
      var out = [head];
      r.results.forEach(function (res) {
        out.push([
          typeName(res.id),
          numStr(res.usable, 1),
          numStr(res.byVol, 0),
          numStr(res.byWt, 0),
          numStr(res.required, 0),
          fmtPct(res.fillV),
          fmtPct(res.fillW)
        ]);
      });
      return out;
    }
    function getReport() {
      var r = compute();
      var title = ($("#cbm-calc") && $("#cbm-calc").getAttribute("data-report-title")) || "CBM & Container Load Calculation";
      var sub = ($("#cbm-calc") && $("#cbm-calc").getAttribute("data-report-subtitle")) || "";
      var summary = [
        [T.cbm_res_total_cbm || "Total CBM", fmtCbm(r.totalCbm)],
        [T.cbm_res_total_weight || "Total weight", numStr(r.totalWeight, 1) + " kg"],
        [T.cbm_res_units || "Total units", numStr(r.totalUnits, 0)],
        [T.cbm_res_density || "Cargo density", numStr(r.density, 1) + " kg/m³"],
        [T.cbm_res_loadfactor || "Usable-space factor", fmtPct(r.lf * 100)],
        [T.cbm_res_transport || "Estimated inland trucking cost", fmtVND(r.transport)],
        [T.cbm_res_transport_c || "Inland trucking cost per container", fmtVND(r.transportPerContainer)]
      ];
      if (r.best && (r.totalCbm > 0 || r.totalWeight > 0)) {
        summary.push([
          T.cbm_res_best || "Best fit",
          typeName(r.best.id) + " × " + numStr(r.best.required, 0) + " (" + fmtPct(r.best.fillV) + " / " + fmtPct(r.best.fillW) + ")"
        ]);
      }
      var inputs = collectFields($("#cbm-settings"));
      return buildReport({
        title: title,
        subtitle: sub,
        inputs: inputs,
        tables: [
          { heading: T.report_summary || "Summary", rows: [[T.report_item || "Item", T.report_value || "Value"]].concat(summary) },
          { heading: T.cbm_res_items || "Items", rows: itemsTableRows(r) },
          { heading: T.cbm_res_containers || "Container load", rows: containerTableRows(r) }
        ],
        notes: reportNotes()
      });
    }
    function saveCalc() {
      var r = compute();
      if (!(r.totalCbm > 0 || r.totalWeight > 0)) return;
      var n = r.items.filter(function (it) {
        return it.cbm > 0 || it.weight > 0;
      }).length;
      var title = fmtCbm(r.totalCbm) + " · " + n + " " + (T.cbm_items_word || "items") + " · " + numStr(r.totalWeight, 1) + " kg";
      var summary = r.best ? typeName(r.best.id) + " × " + r.best.required + " · " + fmtVND(r.transport) : fmtVND(r.transport);
      saveItem("cbm", title, summary, getPayload());
    }
    function copySummary() {
      var r = compute();
      var lines = [];
      lines.push(T.type_cbm || "CBM & Container");
      lines.push((T.cbm_res_total_cbm || "Total CBM") + ": " + fmtCbm(r.totalCbm));
      lines.push((T.cbm_res_total_weight || "Total weight") + ": " + numStr(r.totalWeight, 1) + " kg");
      r.results.forEach(function (res) {
        lines.push(typeName(res.id) + ": " + res.required + " · " + fmtPct(res.fillV));
      });
      lines.push((T.cbm_res_transport || "Estimated inland trucking cost") + ": " + fmtVND(r.transport));
      lines.push("— VietTradeCalc · " + SITE_URL + "/");
      copyText(lines.join("\n"));
    }

    on(addBtn, "click", function () {
      function addAndFocus() {
        addRow(null);
        var rs = rows();
        var last = rs[rs.length - 1];
        var inp = last ? last.querySelector('[data-f="l"]') : null;
        if (inp) {
          try {
            inp.focus();
          } catch (e) {}
        }
      }
      if (rows().length < freeLimit) addAndFocus();
      else requirePro(addAndFocus);
    });
    rowsEl.addEventListener("click", function (e) {
      var del = e.target.closest ? e.target.closest("[data-del]") : null;
      if (!del) return;
      var row = del.closest(".cbm-row");
      if (!row) return;
      if (rows().length <= 1) {
        $$("input", row).forEach(function (inp) {
          inp.value = inp.getAttribute("data-default") || "";
        });
      } else {
        row.parentNode.removeChild(row);
        renumber();
      }
      render();
    });
    rowsEl.addEventListener("input", render);
    on(lfEl, "change", render);
    on(lfEl, "input", render);
    on(rateEl, "input", render);
    on($("#cbm-reset"), "click", function () {
      while (rows().length > 0) rowsEl.removeChild(rowsEl.firstElementChild);
      var defaults = (CONFIG.cbmDefaults || []).slice();
      if (!defaults.length) defaults = [{ name: "", l: "60", w: "40", h: "40", qty: "100", kg: "12" }];
      defaults.forEach(function (d) {
        addRow(d);
      });
      if (lfEl) lfEl.value = "85";
      if (rateEl) rateEl.value = String((CONFIG.inlandRate && CONFIG.inlandRate.default) || 450000);
      render();
      toast(T.toast_reset || "Reset");
    });
    on($("#cbm-copy"), "click", copySummary);
    on($("#cbm-save"), "click", function () {
      requirePro(saveCalc);
    });
    wireExportButtons("cbm", getReport);

    window.VTC_CALC = window.VTC_CALC || {};
    window.VTC_CALC.loadCbm = setPayload;

    renumber();
    render();
  }

  function loadPayload(type, payload) {
    try {
      if (type === "duty" && window.VTC_CALC && window.VTC_CALC.loadDuty) window.VTC_CALC.loadDuty(payload);
      if (type === "fct" && window.VTC_CALC && window.VTC_CALC.loadFct) window.VTC_CALC.loadFct(payload);
      if (type === "cbm" && window.VTC_CALC && window.VTC_CALC.loadCbm) window.VTC_CALC.loadCbm(payload);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ boot */
  function boot() {
    initLicenseUI();
    updateProUI();
    initDuty();
    initFct();
    initCbm();
    applyLoadParam();
    renderSaved();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
