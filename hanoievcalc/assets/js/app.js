/* HanoiEVCalc — Hanoi 2027 Low Emission Zone & petrol → electric motorbike calculator */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.HEV_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.HEV_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function loc() { return LANG === "ko" ? "ko-KR" : (LANG === "vi" ? "vi-VN" : "en-US"); }
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }

  var SKEY = "hev_state_v1", PKEY = "hev_pro_key", TKEY = "hev_scenarios_v1", THKEY = "hev_theme";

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
  var activeTab = "fuel";
  var STATE_VER = 4;

  /* ================= formatting ================= */
  function fmtV(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n);
    var neg = v < 0; v = Math.abs(v);
    var s;
    if (LANG === "vi") s = v.toLocaleString("vi-VN") + " ₫";
    else if (LANG === "ko") s = v.toLocaleString("en-US") + "동";
    else s = "₫" + v.toLocaleString("en-US");
    return (neg ? "− " : "") + s;
  }
  function fmtVsign(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return (n > 0 ? "+" : "") + fmtV(n);
  }
  function numFmt(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-US");
  }
  function decFmt(n, d) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var s = n.toFixed(d === undefined ? 1 : d);
    if (LANG === "vi") s = s.replace(".", ",");
    return s;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    var s = String(v === undefined || v === null ? "" : v).replace(/,/g, ".").replace(/[^0-9.\-]/g, "");
    var n = Number(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) {
    if (v === 0 || v === "0") return "0";
    if (!v) return "";
    return String(v);
  }
  function unit(k) {
    if (k === "km") return LANG === "ko" ? " km" : " km";
    if (k === "kwh") return " kWh";
    return "";
  }

  /* ================= data lookups ================= */
  function modelById(id) {
    for (var i = 0; i < D.models.length; i++) if (D.models[i].id === id) return D.models[i];
    return D.models[0];
  }

  /* ================= state ================= */
  var NUM_KEYS = ["km", "lpp", "pprice", "evkwh", "homekwh", "station", "lease", "maintP", "maintE",
    "priceP", "priceE", "price", "oldbike", "plate", "ins", "chkwh", "vat"];
  var STR_KEYS = ["cmode", "presetId", "vehFuel", "vehKind", "vehYear", "vehUse", "modelId", "mode"];
  var BOOL_KEYS = ["poor"];
  var FIELDS = {
    "f-km": "km", "f-lpp": "lpp", "f-pprice": "pprice", "f-evkwh": "evkwh",
    "f-homekwh": "homekwh", "f-station": "station", "f-lease": "lease",
    "f-maintp": "maintP", "f-mainte": "maintE", "f-pricep": "priceP", "f-pricee": "priceE",
    "o-price": "price", "o-oldbike": "oldbike", "o-plate": "plate", "o-ins": "ins", "f-chkwh": "chkwh"
  };
  var SELECTS = {
    "f-cmode": "cmode", "f-vehfuel": "vehFuel", "f-vehkind": "vehKind", "f-vehyear": "vehYear",
    "f-vehuse": "vehUse", "o-model": "modelId", "o-mode": "mode", "f-vat": "vat"
  };
  var CHECKS = { "o-poor": "poor" };

  function freshState() {
    var d = D.defaults;
    var st = {};
    NUM_KEYS.forEach(function (k) { st[k] = +d[k] || 0; });
    STR_KEYS.forEach(function (k) { st[k] = d[k]; });
    BOOL_KEYS.forEach(function (k) { st[k] = !!d[k]; });
    st.presetId = d.modelId;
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
      NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
      STR_KEYS.forEach(function (k) { if (typeof s[k] === "string" && s[k] !== "") state[k] = s[k]; });
      BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS, BOOL_KEYS).forEach(function (k) { st[k] = state[k]; });
    return st;
  }

  /* ================= core math ================= */
  function tierCost(kwh) {
    var tiers = D.tiers, prev = 0, rem = Math.max(0, kwh), cost = 0, marginal = tiers[0].price;
    for (var i = 0; i < tiers.length; i++) {
      var ti = tiers[i];
      var span = ti.upto === 0 ? Infinity : ti.upto - prev;
      var take = Math.min(rem, span);
      if (take > 0) { cost += take * ti.price; rem -= take; marginal = ti.price; }
      prev = ti.upto;
      if (rem <= 0) break;
    }
    return { cost: cost, marginal: marginal };
  }

  function calcFuel(st) {
    var vat = (st.vat || 10) / 100;
    var litres = st.km / 100 * st.lpp;
    var petrolMonth = litres * st.pprice;
    var evKwh = st.km / 100 * st.evkwh;
    var chargeEx;
    if (st.cmode === "home") {
      chargeEx = tierCost(st.homekwh + evKwh).cost - tierCost(st.homekwh).cost;
    } else {
      chargeEx = evKwh * st.station;
    }
    var charge = chargeEx * (1 + vat);
    var lease = st.lease;
    var maintEM = st.maintE / 12, maintPM = st.maintP / 12;
    var petrolTotal = petrolMonth + maintPM;
    var evTotal = charge + lease + maintEM;
    var saveM = petrolTotal - evTotal;
    var priceDiff = st.priceE - st.priceP;
    var payback = null;
    if (saveM > 0) payback = priceDiff <= 0 ? 0 : Math.ceil(priceDiff / saveM);
    var co2P = litres * 12 * 2.37, co2E = evKwh * 12 * 0.6295;
    var tco5E = st.priceE + 60 * evTotal, tco5P = st.priceP + 60 * petrolTotal;
    var years = [];
    for (var y = 1; y <= 5; y++) {
      var ce = st.priceE + y * 12 * evTotal, cp = st.priceP + y * 12 * petrolTotal;
      years.push({ y: y, ev: ce, p: cp, diff: cp - ce });
    }
    return {
      litres: litres, petrolMonth: petrolMonth, evKwh: evKwh, chargeEx: chargeEx, charge: charge,
      lease: lease, maintEM: maintEM, maintPM: maintPM, petrolTotal: petrolTotal, evTotal: evTotal,
      saveM: saveM, saveY: saveM * 12, priceDiff: priceDiff, payback: payback,
      co2P: co2P, co2E: co2E, co2Saved: co2P - co2E, tco5E: tco5E, tco5P: tco5P, tco5Diff: tco5P - tco5E, years: years
    };
  }

  function todayUTC() {
    var d = new Date();
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  function daysTo(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (!m) return null;
    var ms = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    return Math.round((ms - todayUTC()) / 86400000);
  }
  function yearLevel(y) { return y === "pre2008" ? 1 : (y === "0816" ? 2 : (y === "1726" ? 3 : 4)); }

  function calcLez(st) {
    var out = { electric: st.vehFuel === "electric", app: st.vehUse === "app", level: yearLevel(st.vehYear),
      verdictKey: "", rows: {}, days: {
        p2: daysTo(D.lez.dates.phase2), inspect: daysTo(D.lez.dates.inspect),
        p3: daysTo(D.lez.dates.phase3), stable: daysTo(D.lez.dates.stable)
      } };
    var tl = UI.tl_rows;
    if (out.electric) {
      out.verdictKey = "v_electric";
      out.rows = { now: "✓", p2: "✓", p3: "✓", s2030: "✓" };
      return out;
    }
    out.rows.now = tl[0][out.app ? 2 : 3];
    if (out.app) {
      out.verdictKey = "v_app_p2";
      out.rows.p2 = tl[1][2]; out.rows.p3 = tl[2][2]; out.rows.s2030 = tl[3][2];
    } else {
      out.verdictKey = out.level < 3 ? "v_personal_old" : "v_personal_ok";
      out.rows.p2 = tl[1][3]; out.rows.p3 = tl[2][3]; out.rows.s2030 = tl[3][3];
    }
    return out;
  }

  function calcRoad(st) {
    var m = modelById(st.modelId);
    var price = st.price > 0 ? st.price : (st.mode === "lease" && m.priceLease ? m.priceLease : m.priceWith);
    var regfee = price * 0.02;
    var roadTotal = price + regfee + st.plate + st.ins;
    var support = st.poor ? Math.min(20000000, price) : 0;
    var net = Math.max(0, roadTotal - support - st.oldbike);
    var leaseM = st.mode === "lease" ? m.leaseMonthly : 0;
    var deposit = st.mode === "lease" ? 500000 : 0;
    var year1 = net + leaseM * 12;
    var cmp = null;
    if (m.priceWith && m.priceLease && m.leaseMonthly) {
      var diff = m.priceWith - m.priceLease;
      cmp = { diff: diff, months: Math.floor(diff / m.leaseMonthly) };
    }
    return { model: m, price: price, regfee: regfee, roadTotal: roadTotal, support: support, net: net,
      leaseM: leaseM, deposit: deposit, year1: year1, cmp: cmp, leaseMode: st.mode === "lease" };
  }

  function calcCharge(st) {
    var vat = (st.vat || 10) / 100;
    var evKwh = st.km / 100 * st.evkwh;
    var cur = tierCost(st.chkwh), nw = tierCost(st.chkwh + evKwh);
    var inc = nw.cost - cur.cost;
    var fuel = calcFuel(st);
    return {
      curKwh: st.chkwh, evKwh: evKwh, newKwh: st.chkwh + evKwh,
      curEx: cur.cost, newEx: nw.cost, incEx: inc,
      curIncl: cur.cost * (1 + vat), newIncl: nw.cost * (1 + vat), incIncl: inc * (1 + vat),
      marginal: nw.marginal, avgIncl: st.chkwh + evKwh > 0 ? nw.cost * (1 + vat) / (st.chkwh + evKwh) : 0,
      station: evKwh * st.station * (1 + vat),
      evTotal: fuel.charge + fuel.lease
    };
  }

  /* ================= selects / tables ================= */
  function buildModelSelect() {
    var s = $("#o-model");
    if (!s) return;
    var html = "";
    D.models.forEach(function (m) {
      var locked = !m.free && !pro;
      html += '<option value="' + esc(m.id) + '">' + esc(m.emoji + " " + m.name) + (locked ? " ★ Pro" : "") + "</option>";
    });
    s.innerHTML = html;
  }
  function renderStaticTables() {
    // zones
    var zb = $("#zone-body");
    if (zb) {
      zb.innerHTML = D.zones.map(function (z) {
        return "<tr><td><strong>" + esc(z.name) + "</strong></td><td class=\"num\">" + z.area.toLocaleString(loc(), {maximumFractionDigits:2}) +
          '</td><td class="num">' + z.pop.toLocaleString(loc()) + "</td><td>" + esc(z.note) + "</td></tr>";
      }).join("");
    }
    var sl = $("#streets-list");
    if (sl) sl.textContent = D.lez.boundary.join(" · ");
    var tb = $("#timeline-body");
    if (tb) {
      tb.innerHTML = UI.tl_rows.map(function (r) {
        return "<tr><td><strong>" + esc(r[0]) + "</strong></td><td>" + esc(r[1]) + "</td><td>" + esc(r[2]) + "</td><td>" + esc(r[3]) + "</td></tr>";
      }).join("");
    }
    var qb = $("#qcvn-body");
    if (qb) {
      qb.innerHTML = D.qcvn.map(function (q) {
        return "<tr><td><strong>" + q.level + "</strong> · " + esc(q.year) + '</td><td class="num">' + decFmt(q.co, 1) +
          '%</td><td class="num">' + numFmt(q.hc4) + '</td><td class="num">' + numFmt(q.hc2) + "</td></tr>";
      }).join("");
    }
    var trb = $("#tier-body");
    if (trb) {
      trb.innerHTML = D.tiers.map(function (tr, i) {
        var label = tr.upto === 0 ? (i * 0 + 701) + "+" : ((i === 0 ? 0 : D.tiers[i - 1].upto + 1) + " – " + tr.upto);
        return "<tr><td>" + (i + 1) + '</td><td class="num">' + label + '</td><td class="num">' + numFmt(tr.price) + "</td></tr>";
      }).join("");
    }
  }

  function syncInputs() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el || document.activeElement === el) return;
      el.value = inFmt(state[FIELDS[id]]);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var k = SELECTS[id];
      if (k === "vat") { el.value = String(state.vat || 10); return; }
      if (k === "cmode") {
        el.value = state.cmode;
        var hk = document.getElementById("f-homekwh"), stk = document.getElementById("f-station");
        if (hk && hk.parentElement) hk.parentElement.style.opacity = state.cmode === "home" ? "1" : "0.55";
        if (stk && stk.parentElement) stk.parentElement.style.opacity = state.cmode === "station" ? "1" : "0.55";
        return;
      }
      el.value = state[k];
    });
    var mm = document.getElementById("o-mode");
    if (mm) {
      var m = modelById(state.modelId);
      var leaseOpt = mm.querySelector('option[value="lease"]');
      if (leaseOpt) leaseOpt.disabled = !m.priceLease;
      if (!m.priceLease) state.mode = "with";
      mm.value = state.mode;
    }
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.checked = !!state[CHECKS[id]];
    });
  }

  function renderPresets() {
    var grid = $("#preset-grid");
    if (!grid) return;
    var html = "";
    D.models.forEach(function (m) {
      var locked = !m.free && !pro;
      var showPrice = m.priceLease ? m.priceLease : m.priceWith;
      html += '<button type="button" class="preset-chip' + (m.id === state.presetId ? " active" : "") + '" data-preset="' + esc(m.id) + '">' +
        '<span class="pc-name">' + esc(m.emoji) + " " + esc(m.name) + "</span>" +
        '<span class="pc-meta">' + esc(fmtV(showPrice)) + (m.leaseMonthly ? " · " + esc(fmtV(m.leaseMonthly)) + "/" + esc(LANG === "ko" ? "월" : (LANG === "vi" ? "th" : "mo")) : "") +
        (locked ? ' · <b class="pill pill-pro">★ Pro</b>' : "") + "</span></button>";
    });
    grid.innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { applyPreset(btn.getAttribute("data-preset")); });
    });
  }
  function applyPreset(id) {
    var m = modelById(id);
    if (!m) return;
    if (!m.free && !pro) { openPro(); return; }
    state.presetId = id; state.modelId = id;
    var useLease = !!(m.priceLease && m.leaseMonthly);
    state.mode = useLease ? "lease" : "with";
    state.priceE = useLease ? m.priceLease : m.priceWith;
    state.evkwh = m.kwh100; state.lease = useLease ? m.leaseMonthly : 0;
    state.price = state.priceE;
    saveState(); syncInputs(); renderAll();
  }

  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }

  /* ================= renders ================= */
  function renderFuel() {
    var f = calcFuel(state);
    var el = $("#res-month");
    el.textContent = fmtV(f.saveM);
    el.className = "res-big " + (f.saveM > 0 ? "pos" : "neg");
    setTxt("t-petrol", fmtV(f.petrolTotal));
    setTxt("t-charge", fmtV(f.charge) + (state.cmode === "home" ? "" : ""));
    setTxt("t-lease", fmtV(f.lease));
    setTxt("t-maint-e", fmtV(f.maintEM));
    setTxt("t-ev-total", fmtV(f.evTotal));
    setTxt("t-save-month", fmtV(f.saveM));
    setTxt("t-save-year", fmtV(f.saveY));
    var pb = "—";
    if (f.payback === 0) pb = t("payback_now");
    else if (f.payback === null) pb = t("payback_never");
    else pb = f.payback + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " months"));
    setTxt("t-payback", pb);
    setTxt("t-co2", (f.co2Saved >= 0 ? "" : "− ") + decFmt(Math.abs(f.co2Saved), 0) + " kg");
    setTxt("t-tco-ev", fmtV(f.tco5E));
    setTxt("t-tco-p", fmtV(f.tco5P));
    setTxt("t-tco-diff", fmtV(f.tco5Diff));

    var advEl = $("#fuel-advice"), cls = "good", key = "adv_fuel_ok";
    if (f.saveM <= 0) { cls = "warn-callout"; key = "adv_fuel_neg"; }
    else if (f.lease > 0 && f.saveM < f.petrolTotal * 0.35) { cls = "ok-callout"; key = "adv_fuel_lean"; }
    advEl.innerHTML = '<div class="callout ' + cls + '">' + esc(t(key)) + "</div>";

    var body = "";
    if (!pro) {
      body = '<tr class="row-locked" data-open-pro><td>1 – 5</td><td class="num">★ Pro</td><td class="num">★ Pro</td><td class="num">★ Pro</td></tr>';
    } else {
      f.years.forEach(function (yr) {
        body += "<tr><td>" + yr.y + '</td><td class="num">' + esc(fmtV(yr.ev)) + '</td><td class="num">' + esc(fmtV(yr.p)) + '</td><td class="num"><strong>' + esc(fmtV(yr.diff)) + "</strong></td></tr>";
      });
    }
    var tcoBody = $("#tco-body");
    if (tcoBody) {
      tcoBody.innerHTML = body;
      $$("#tco-body .row-locked").forEach(function (r) { r.addEventListener("click", openPro); });
    }
    var tl = $("#tco-locked");
    if (tl) tl.innerHTML = pro ? "" : '<div class="callout warn-callout">' + esc(t("tco_locked")) + "</div>";
  }

  function renderLez() {
    var z = calcLez(state);
    var vEl = $("#res-verdict");
    vEl.textContent = z.electric ? "✓" : (z.app ? "✕" : (z.level < 3 ? "⚠" : "✓"));
    vEl.className = "res-big " + (z.electric || (!z.app && z.level >= 3) ? "pos" : "neg");
    var box = $("#lez-verdict");
    if (box) {
      var cls = z.electric ? "good" : (z.app ? "warn-callout" : (z.level < 3 ? "warn-callout" : "ok-callout"));
      box.innerHTML = '<div class="callout ' + cls + '" style="margin-top:8px">' + esc(t(z.verdictKey)) + "</div>";
    }
    setTxt("v-now", z.rows.now);
    setTxt("v-p2", z.rows.p2);
    setTxt("v-p3", z.rows.p3);
    setTxt("v-2030", z.rows.s2030);
    setTxt("cd-p2", z.days.p2 + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")));
    setTxt("cd-inspect", z.days.inspect + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")));
    setTxt("cd-p3", z.days.p3 + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")));
    setTxt("cd-stable", z.days.stable + (LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days")));
  }

  function renderRoad() {
    var r = calcRoad(state);
    setTxt("res-net", fmtV(r.net));
    setTxt("r-price", fmtV(r.price));
    setTxt("r-regfee", fmtV(r.regfee));
    setTxt("r-plate", fmtV(state.plate));
    setTxt("r-ins", fmtV(state.ins));
    setTxt("r-road-total", fmtV(r.roadTotal));
    setTxt("r-support", r.support > 0 ? "− " + fmtV(r.support) : fmtV(0));
    setTxt("r-oldbike", "− " + fmtV(state.oldbike));
    setTxt("r-net", fmtV(r.net));
    setTxt("r-lease-month", r.leaseMode ? fmtV(r.leaseM) : "—");
    setTxt("r-deposit", r.leaseMode ? fmtV(r.deposit) : "—");
    setTxt("r-lease-year1", r.leaseMode ? fmtV(r.year1) : "—");
    var note = $("#o-model-note");
    if (note) note.textContent = r.model.emoji + " " + r.model.name + " — " + r.model.note;
    var cdiff = $("#cmp-diff"), cmon = $("#cmp-months"), cnote = $("#cmp-note");
    if (r.cmp) {
      cdiff.textContent = fmtV(r.cmp.diff);
      cmon.textContent = r.cmp.months + (LANG === "ko" ? "개월" : (LANG === "vi" ? " tháng" : " months"));
      cnote.innerHTML = "";
    } else {
      cdiff.textContent = "—"; cmon.textContent = "—";
      cnote.innerHTML = '<p class="calc-note">' + esc(t("cmp_none")) + "</p>";
    }
    var rn = $("#road-note");
    if (rn) rn.innerHTML = '<div class="callout ' + (state.poor ? "good" : "ok-callout") + '" style="margin-top:8px">' +
      esc(state.poor ? t("support_poor_yes") : t("support_poor_no")) + "</div>";
  }

  function renderCharge() {
    var c = calcCharge(state);
    setTxt("res-bill", fmtV(c.incIncl));
    setTxt("c-cur-kwh", numFmt(c.curKwh) + " kWh");
    setTxt("c-ev-kwh", decFmt(c.evKwh, 1) + " kWh");
    setTxt("c-new-kwh", numFmt(c.newKwh) + " kWh");
    setTxt("c-cur-bill", fmtV(c.curIncl));
    setTxt("c-new-bill", fmtV(c.newIncl));
    setTxt("c-inc", fmtV(c.incEx));
    setTxt("c-inc-vat", fmtV(c.incIncl));
    setTxt("c-marginal", fmtV(c.marginal) + "/kWh");
    setTxt("c-avg", fmtV(c.avgIncl) + "/kWh");
    setTxt("c-station", fmtV(c.station));
    setTxt("c-ev-total", fmtV(c.evTotal));
    var n = $("#ch-evkwh-note");
    if (n) n.textContent = (LANG === "ko" ? "①탭 기준: 월 " + decFmt(state.km, 0) + " km × " + decFmt(state.evkwh, 1) + " kWh/100km = " + decFmt(c.evKwh, 1) + " kWh/월 · 부가세 " + state.vat + "%"
      : (LANG === "vi" ? "Theo thẻ ①: " + decFmt(state.km, 0) + " km/tháng × " + decFmt(state.evkwh, 1) + " kWh/100km = " + decFmt(c.evKwh, 1) + " kWh/tháng · VAT " + state.vat + "%"
        : "From tab ①: " + decFmt(state.km, 0) + " km/month × " + decFmt(state.evkwh, 1) + " kWh/100km = " + decFmt(c.evKwh, 1) + " kWh/month · VAT " + state.vat + "%"));
  }

  function renderAll() {
    syncInputs();
    renderPresets();
    renderFuel();
    renderLez();
    renderRoad();
    renderCharge();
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
  function applyProState() { refreshProUI(); buildModelSelect(); syncInputs(); renderAll(); }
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
    $("#tpl-list").innerHTML = html;
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getScenarios()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        NUM_KEYS.forEach(function (k) { if (typeof s[k] === "number") state[k] = s[k]; });
        STR_KEYS.forEach(function (k) { if (typeof s[k] === "string") state[k] = s[k]; });
        BOOL_KEYS.forEach(function (k) { if (typeof s[k] === "boolean") state[k] = s[k]; });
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
    return '<div class="p-head"><div><div class="p-brand">HanoiEVCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var f = calcFuel(state), z = calcLez(state), r = calcRoad(state), c = calcCharge(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    var base = state.km + " km · " + decFmt(state.lpp, 1) + " L/100km · " + decFmt(state.evkwh, 1) + " kWh/100km · " + r.model.name;

    if (which === "fuel" || which === "all") {
      var rows = [
        [t("r_petrol_cost"), fmtV(f.petrolTotal)], [t("r_charge_cost"), fmtV(f.charge)],
        [t("r_lease"), fmtV(f.lease)], [t("r_maint_e"), fmtV(f.maintEM)], [t("r_ev_month"), fmtV(f.evTotal)],
        [t("r_save_month"), fmtV(f.saveM)], [t("r_save_year"), fmtV(f.saveY)],
        [t("r_payback"), f.payback === 0 ? t("payback_now") : (f.payback === null ? t("payback_never") : f.payback + " m")],
        [t("r_co2"), decFmt(f.co2Saved, 0) + " kg"], [t("r_tco5_ev"), fmtV(f.tco5E)], [t("r_tco5_p"), fmtV(f.tco5P)],
        [t("r_tco5_diff"), fmtV(f.tco5Diff)]
      ];
      var body = "";
      rows.forEach(function (x, i) { body += pRow(x[0], x[1], i === 4 || i === 5 || i === 11); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_fuel") + " — " + base) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_month_lbl")) + "</span><b>" + esc(fmtV(f.saveM)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_save_year")) + "</span><b>" + esc(fmtV(f.saveY)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_tco5_diff")) + "</span><b>" + esc(fmtV(f.tco5Diff)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "lez" || which === "all") {
      var rows2 = [
        [t("lez_now"), z.rows.now], [t("lez_p2"), z.rows.p2], [t("lez_p3"), z.rows.p3], [t("lez_2030"), z.rows.s2030],
        [t("cd_p2"), z.days.p2 + " d"], [t("cd_inspect"), z.days.inspect + " d"], [t("cd_p3"), z.days.p3 + " d"],
        [t("cd_stable"), z.days.stable + " d"], ["QCVN level", z.electric ? "—" : String(z.level)]
      ];
      var b2 = "";
      rows2.forEach(function (x, i) { b2 += pRow(x[0], x[1], i === 1); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_lez") + " — " + (z.electric ? t("opt_electric") : (z.app ? t("opt_app") : t("opt_personal")))) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_verdict_lbl")) + "</span><b>" + esc(z.electric ? "✓" : (z.app ? "✕" : (z.level < 3 ? "⚠" : "✓"))) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("cd_p2")) + "</span><b>" + z.days.p2 + " d</b></div></div>" +
        '<p class="p-note">' + esc(t(z.verdictKey)) + "</p>" +
        '<table class="p-table"><tbody>' + b2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("lez_fine")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "onroad" || which === "all") {
      var rows3 = [
        [t("r_price"), fmtV(r.price)], [t("r_regfee"), fmtV(r.regfee)], [t("r_plate"), fmtV(state.plate)],
        [t("r_ins"), fmtV(state.ins)], [t("r_road_total"), fmtV(r.roadTotal)], [t("r_support"), "− " + fmtV(r.support)],
        [t("r_oldbike"), "− " + fmtV(state.oldbike)], [t("r_net"), fmtV(r.net)],
        [t("r_lease_month"), r.leaseMode ? fmtV(r.leaseM) : "—"], [t("r_deposit"), r.leaseMode ? fmtV(r.deposit) : "—"],
        [t("r_lease_year1"), r.leaseMode ? fmtV(r.year1) : "—"]
      ];
      var b3 = "";
      rows3.forEach(function (x, i) { b3 += pRow(x[0], x[1], i === 4 || i === 7); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_road") + " — " + r.model.name + (r.leaseMode ? " (lease)" : "")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_road_lbl")) + "</span><b>" + esc(fmtV(r.net)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_road_total")) + "</span><b>" + esc(fmtV(r.roadTotal)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_support")) + "</span><b>" + esc(fmtV(r.support)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b3 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("support_note")) + "</p>" + wm + "</div>";
    }
    if (which === "charge" || which === "all") {
      var rows4 = [
        [t("r_cur_kwh"), numFmt(c.curKwh) + " kWh"], [t("r_ev_kwh"), decFmt(c.evKwh, 1) + " kWh"],
        [t("r_new_kwh"), numFmt(c.newKwh) + " kWh"], [t("r_cur_bill"), fmtV(c.curIncl)],
        [t("r_new_bill"), fmtV(c.newIncl)], [t("r_inc"), fmtV(c.incEx)], [t("r_inc_vat"), fmtV(c.incIncl)],
        [t("r_marginal"), fmtV(c.marginal) + "/kWh"], [t("r_avg"), fmtV(c.avgIncl) + "/kWh"],
        [t("r_station_cost"), fmtV(c.station)], [t("r_ev_total"), fmtV(c.evTotal)]
      ];
      var b4 = "";
      rows4.forEach(function (x, i) { b4 += pRow(x[0], x[1], i === 6); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_charge") + " — " + numFmt(c.curKwh) + " + " + decFmt(c.evKwh, 1) + " kWh · VAT " + state.vat + "%") +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_bill_lbl")) + "</span><b>" + esc(fmtV(c.incIncl)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_new_bill")) + "</span><b>" + esc(fmtV(c.newIncl)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + b4 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("vat_note")) + " " + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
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
    var f = calcFuel(state), z = calcLez(state), r = calcRoad(state), c = calcCharge(state);
    var summary = [
      ["HanoiEVCalc — " + r.model.name + " · " + state.km + " km/month"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      [t("res_month_lbl"), [Math.round(f.saveM), "n"]],
      [t("r_save_year"), [Math.round(f.saveY), "n"]],
      [t("r_tco5_diff"), [Math.round(f.tco5Diff), "n"]],
      [t("res_verdict_lbl"), z.electric ? "Electric" : (z.app ? "BANNED (app)" : (z.level < 3 ? "Limited from 2028" : "OK"))],
      [t("res_road_lbl"), [Math.round(r.net), "n"]],
      [t("r_support"), [Math.round(r.support), "n"]],
      [t("res_bill_lbl"), [Math.round(c.incIncl), "n"]],
      [t("r_ev_month"), [Math.round(f.evTotal), "n"]]
    ];
    var fuel = [
      ["HanoiEVCalc — " + t("pr_fuel")],
      [t("f_km"), [state.km, "n"]], [t("f_lpp"), [state.lpp, "n"]], [t("f_pprice"), [state.pprice, "n"]],
      [t("f_evkwh"), [state.evkwh, "n"]], [t("f_cmode"), state.cmode], [t("f_homekwh"), [state.homekwh, "n"]],
      [t("f_station"), [state.station, "n"]], [t("f_lease"), [state.lease, "n"]], [t("f_maintp"), [state.maintP, "n"]],
      [t("f_mainte"), [state.maintE, "n"]], [t("f_pricep"), [state.priceP, "n"]], [t("f_pricee"), [state.priceE, "n"]],
      ["litres/month", [f.litres, "n"]], [t("r_petrol_cost"), [Math.round(f.petrolTotal), "n"]],
      ["EV kWh/month", [f.evKwh, "n"]], [t("r_charge_cost"), [Math.round(f.charge), "n"]],
      [t("r_ev_month"), [Math.round(f.evTotal), "n"]], [t("r_save_month"), [Math.round(f.saveM), "n"]],
      [t("r_save_year"), [Math.round(f.saveY), "n"]], [t("r_tco5_ev"), [Math.round(f.tco5E), "n"]],
      [t("r_tco5_p"), [Math.round(f.tco5P), "n"]], [t("r_co2"), [Math.round(f.co2Saved), "n"]]
    ];
    f.years.forEach(function (yr) { fuel.push(["Year " + yr.y, [Math.round(yr.ev), "n"], [Math.round(yr.p), "n"], [Math.round(yr.diff), "n"]]); });
    var lez = [
      ["HanoiEVCalc — " + t("pr_lez")],
      [t("f_vehfuel"), state.vehFuel], [t("f_vehkind"), state.vehKind], [t("f_vehyear"), state.vehYear],
      [t("f_vehuse"), state.vehUse], ["QCVN level", [z.level, "n"]], [t("res_verdict_lbl"), t(z.verdictKey)],
      [t("lez_now"), z.rows.now], [t("lez_p2"), z.rows.p2], [t("lez_p3"), z.rows.p3], [t("lez_2030"), z.rows.s2030],
      [t("cd_p2"), [z.days.p2, "n"]], [t("cd_inspect"), [z.days.inspect, "n"]], [t("cd_p3"), [z.days.p3, "n"]]
    ];
    var road = [
      ["HanoiEVCalc — " + t("pr_road")],
      [t("f_model"), r.model.name], [t("f_mode"), state.mode], [t("r_price"), [r.price, "n"]],
      [t("r_regfee"), [Math.round(r.regfee), "n"]], [t("r_plate"), [state.plate, "n"]], [t("r_ins"), [state.ins, "n"]],
      [t("r_road_total"), [Math.round(r.roadTotal), "n"]], [t("f_poor"), state.poor ? "Y" : "N"],
      [t("r_support"), [Math.round(r.support), "n"]], [t("r_oldbike"), [state.oldbike, "n"]],
      [t("r_net"), [Math.round(r.net), "n"]], [t("r_lease_month"), [r.leaseM, "n"]],
      [t("r_deposit"), [r.deposit, "n"]], [t("r_lease_year1"), [Math.round(r.year1), "n"]]
    ];
    var charge = [
      ["HanoiEVCalc — " + t("pr_charge")],
      [t("f_chkwh"), [state.chkwh, "n"]], [t("f_vat"), [state.vat, "n"]], [t("r_ev_kwh"), [c.evKwh, "n"]],
      [t("r_new_kwh"), [c.newKwh, "n"]], [t("r_cur_bill"), [Math.round(c.curIncl), "n"]],
      [t("r_new_bill"), [Math.round(c.newIncl), "n"]], [t("r_inc"), [Math.round(c.incEx), "n"]],
      [t("r_inc_vat"), [Math.round(c.incIncl), "n"]], [t("r_marginal"), [c.marginal, "n"]],
      [t("r_avg"), [Math.round(c.avgIncl), "n"]], [t("r_station_cost"), [Math.round(c.station), "n"]]
    ];
    D.tiers.forEach(function (tr, i) { charge.push(["Tier " + (i + 1), tr.upto === 0 ? "701+" : String(tr.upto), [tr.price, "n"]]); });
    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, state[k]]); });
    BOOL_KEYS.forEach(function (k) { inputs.push([k, state[k] ? "Y" : "N"]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Fuel_vs_EV", fuel) + sheet("LEZ_Check", lez) +
      sheet("OnRoad_Support", road) + sheet("Home_Charging", charge) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "HanoiEVCalc_" + r.model.id + "_" + LANG + ".xls";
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
    var f = calcFuel(state), z = calcLez(state), r = calcRoad(state), c = calcCharge(state);
    var lines = [];
    lines.push("HanoiEVCalc — " + r.model.name + " · " + state.km + " km/month (" + new Date().toLocaleDateString("en-GB") + ")");
    lines.push(t("r_petrol_cost") + ": " + fmtV(f.petrolTotal) + " · " + t("r_ev_month") + ": " + fmtV(f.evTotal) + " · " + t("r_save_month") + ": " + fmtV(f.saveM));
    lines.push(t("r_tco5_diff") + ": " + fmtV(f.tco5Diff) + " · " + t("r_co2") + ": " + decFmt(f.co2Saved, 0) + " kg");
    lines.push(t("res_verdict_lbl") + ": " + t(z.verdictKey));
    lines.push(t("res_road_lbl") + ": " + fmtV(r.net) + " (" + t("r_support") + " " + fmtV(r.support) + ")");
    lines.push(t("res_bill_lbl") + ": " + fmtV(c.incIncl) + " (" + decFmt(c.evKwh, 1) + " kWh)");
    return lines.join("\n");
  }
  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(t("toast_copied")); } catch (e) {}
    ta.remove();
  }

  /* ================= events ================= */
  function bindEvents() {
    Object.keys(FIELDS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var handler = function () {
        var k = FIELDS[id];
        state[k] = Math.max(0, parseNum(el.value));
        if (id === "o-price") { /* editable price */ }
        saveState(); renderAll();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });
    Object.keys(SELECTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        var k = SELECTS[id];
        if (k === "vat") { state.vat = parseNum(el.value) || 10; }
        else if (k === "modelId") {
          var m = modelById(el.value);
          if (!m.free && !pro) { el.value = state.modelId; openPro(); return; }
          state.modelId = m.id; state.presetId = m.id;
          if (!m.priceLease) state.mode = "with";
          var useLease = state.mode === "lease" && m.priceLease > 0;
          state.price = useLease ? m.priceLease : m.priceWith;
          state.priceE = state.price; state.evkwh = m.kwh100; state.lease = useLease ? m.leaseMonthly : 0;
        } else if (k === "mode") {
          var mm = modelById(state.modelId);
          state.mode = el.value;
          state.price = state.mode === "lease" && mm.priceLease ? mm.priceLease : mm.priceWith;
          state.lease = state.mode === "lease" ? mm.leaseMonthly : 0;
        } else {
          state[k] = el.value;
        }
        saveState(); syncInputs(); renderAll();
      });
    });
    Object.keys(CHECKS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () { state[CHECKS[id]] = !!el.checked; saveState(); renderAll(); });
    });

    $$(".out-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".out-tab").forEach(function (x) { x.classList.remove("active"); x.setAttribute("aria-selected", "false"); });
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        activeTab = btn.getAttribute("data-tab");
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
    });

    $("#btn-copy").addEventListener("click", function () {
      var txt = summaryText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied")); }, function () { fallbackCopy(txt); });
      } else fallbackCopy(txt);
    });
    $("#btn-print").addEventListener("click", function () { doPrint(activeTab); });
    $("#btn-printall").addEventListener("click", function () { if (!pro) { openPro(); return; } doPrint("all"); });
    $("#btn-xls").addEventListener("click", function () { exportExcel(); });
    $("#btn-save").addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      renderScenarios();
      $("#tpl-modal").hidden = false;
    });

    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!pro) { openPro(); return; }
        renderScenarios();
        $("#tpl-modal").hidden = false;
      });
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
      var key = ($("#pro-license-input").value || "").trim();
      var msg = $("#pro-license-msg");
      msg.textContent = t("pro_verifying");
      verifyLicense(key).then(function (r) {
        msg.textContent = r.msg;
        if (r.ok) { setPro(true, key); $("#pro-license-input").value = ""; toast(t("pro_active_ok")); }
      });
    });
    $("#pro-deactivate").addEventListener("click", function () { setPro(false, ""); toast(t("toast_pro_off")); });
    $("#tpl-save").addEventListener("click", function () {
      var name = ($("#tpl-name").value || "").trim();
      if (!name) { $("#tpl-name").focus(); return; }
      var arr = getScenarios();
      arr.unshift({
        name: name,
        meta: modelById(state.modelId).name + " · " + state.km + " km · " + new Date().toLocaleDateString("en-GB"),
        state: snapshotState()
      });
      setScenarios(arr.slice(0, 40));
      $("#tpl-name").value = "";
      renderScenarios();
      toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  if (!loadState()) { saveState(); }
  renderStaticTables();
  buildModelSelect();
  bindEvents();
  renderAll();

  try {
    var savedKey = localStorage.getItem(PKEY);
    if (savedKey) {
      pro = true;
      verifyLicense(savedKey).then(function (r) {
        if (!r.ok) { pro = false; try { localStorage.removeItem(PKEY); } catch (e) {} }
        applyProState();
      });
    }
  } catch (e) {}
})();
