/* MenuCostCalc — recipe cost, delivery fees, break-even, menu audit, Pro license */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.MCC_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.MCC_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, vars) {
    var s = t(key);
    for (var k in vars) { s = s.split("{" + k + "}").join(vars[k]); }
    return s;
  }

  var SKEY = "mcc_state_v1", PKEY = "mcc_pro_key", TKEY = "mcc_menus_v1";
  var FREE_ING = 5, FREE_MENU = 5;

  /* ---------------- theme toggle (all pages) ---------------- */
  var themeBtn = $("#theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = DOC.getAttribute("data-theme") === "dark" ? "light" : "dark";
      DOC.setAttribute("data-theme", cur);
      themeBtn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
      try { localStorage.setItem("mcc_theme", cur); } catch (e) {}
    });
  }

  if (!document.getElementById("app")) {
    /* guide page: wire modals for the Pro button only */
    $$("[data-open-pro]").forEach(function (b) {
      b.addEventListener("click", function () { var m = $("#pro-modal"); if (m) m.hidden = false; });
    });
    $$("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", function () { var m = b.closest(".modal-backdrop"); if (m) m.hidden = true; });
    });
    return;
  }

  var pro = false;
  var activeTab = "recipe";
  var FX = D.fx;

  function defaultCur() { return LANG === "ko" ? "KRW" : LANG === "vi" ? "VND" : "USD"; }

  /* ================= money helpers ================= */
  function toVND(amount, cur) {
    if (cur === "VND") return amount;
    if (cur === "KRW") return amount * FX.krwVnd;
    if (cur === "USD") return amount * FX.usdVnd;
    return amount;
  }
  function fromVND(v, cur) {
    if (cur === "VND") return v;
    if (cur === "KRW") return v / FX.krwVnd;
    if (cur === "USD") return v / FX.usdVnd;
    return v;
  }
  function conv(amount, from, to) {
    if (from === to) return amount;
    return fromVND(toVND(amount, from), to);
  }
  function roundMoney(v, cur) {
    if (!isFinite(v)) return 0;
    var u = D.roundUnit[cur] || 1;
    var a = Math.abs(v);
    if (a === 0) return 0;
    if (a < u * 5) return Math.round(v * 100) / 100;
    return Math.round(v / u) * u;
  }
  function ceilTo(v, u) { return Math.ceil(v / u - 1e-9) * u; }
  function fmt(n, cur) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    cur = cur || state.cur;
    if (cur === "USD") {
      return "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    var v = Math.round(n);
    var s = v.toLocaleString("en-US");
    if (cur === "VND") return s + " ₫";
    return "₩" + s;
  }
  function fmtNum(n, d) {
    if (!isFinite(n)) return "—";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d === undefined ? 1 : d });
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ================= state ================= */
  function presetById(id) {
    for (var i = 0; i < D.presets.length; i++) if (D.presets[i].id === id) return D.presets[i];
    return D.presets[0];
  }
  function platformById(id) {
    for (var i = 0; i < D.platforms.length; i++) if (D.platforms[i].id === id) return D.platforms[i];
    return D.platforms[0];
  }
  function fromVNDDef(v) { return state.cur === "VND" ? v : roundMoney(conv(v, "VND", state.cur), state.cur); }

  function freshState() {
    var p = presetById("caphe");
    var st = {
      cur: defaultCur(), presetId: "caphe", round: 1, lang: LANG,
      ings: clone(p.ings), laborMin: p.laborMin, wage: p.wage, util: p.util, other: p.other, waste: p.waste,
      targetFc: p.targetFc, vat: p.vat, curPrice: p.price,
      platformId: "grab", commission: 25, ads: 0, payment: 0, delivery: 0, feeVat: 0, withhold: 4.5,
      appPrice: 0, inStore: 0,
      be: {
        rent: D.be.rent, staff: D.be.staff, util: D.be.util, soft: D.be.soft, marketing: D.be.marketing,
        loan: D.be.loan, other: D.be.other, days: D.be.days, orders: D.be.orders, target: D.be.target,
        contrib: 0, auto: true
      },
      menu: clone(D.menu)
    };
    // convert the VND defaults into the page currency when needed
    var c = st.cur;
    if (c !== "VND") {
      st.ings.forEach(function (r) { r.price = roundMoney(conv(r.price, "VND", c), c); });
      st.wage = roundMoney(conv(st.wage, "VND", c), c);
      st.util = roundMoney(conv(st.util, "VND", c), c);
      st.other = roundMoney(conv(st.other, "VND", c), c);
      st.curPrice = roundMoney(conv(st.curPrice, "VND", c), c);
      ["rent", "staff", "util", "soft", "marketing", "loan", "other", "target"].forEach(function (k) {
        st.be[k] = roundMoney(conv(st.be[k], "VND", c), c);
      });
      st.menu.forEach(function (m) { m.cost = roundMoney(conv(m.cost, "VND", c), c); m.price = roundMoney(conv(m.price, "VND", c), c); });
    }
    // initial app price / in-store price from the preset (including VAT, rounded up)
    var raw = 0;
    var ing = 0;
    st.ings.forEach(function (r) { if (r.price > 0 && r.size > 0 && r.used > 0) ing += r.price * r.used / r.size; });
    var plate = ing * (1 + st.waste / 100) + (st.laborMin / 60 * st.wage) + st.util + st.other;
    raw = plate / (st.targetFc / 100) * (1 + st.vat / 100);
    var up = ceilTo(raw, D.roundUnit[c] || 1);
    st.appPrice = up;
    st.inStore = st.curPrice;
    return st;
  }

  var state = freshState();

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object" || !s.cur) return false;
      ["cur", "presetId", "round", "ings", "laborMin", "wage", "util", "other", "waste", "targetFc", "vat", "curPrice",
        "platformId", "commission", "ads", "payment", "delivery", "feeVat", "withhold", "appPrice", "inStore", "be", "menu"].forEach(function (k) {
        if (s[k] !== undefined) state[k] = s[k];
      });
      if (!Array.isArray(state.ings) || !state.ings.length) state = freshState();
      if (!Array.isArray(state.menu)) state.menu = clone(D.menu);
      if (!state.be) state.be = freshState().be;
      return true;
    } catch (e) { return false; }
  }
  function saveState() {
    try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {}
  }

  function convertAll(from, to) {
    if (from === to) return;
    state.ings.forEach(function (r) { r.price = roundMoney(conv(+r.price || 0, from, to), to); });
    state.wage = roundMoney(conv(+state.wage || 0, from, to), to);
    state.util = roundMoney(conv(+state.util || 0, from, to), to);
    state.other = roundMoney(conv(+state.other || 0, from, to), to);
    state.curPrice = roundMoney(conv(+state.curPrice || 0, from, to), to);
    state.delivery = roundMoney(conv(+state.delivery || 0, from, to), to);
    state.appPrice = roundMoney(conv(+state.appPrice || 0, from, to), to);
    state.inStore = roundMoney(conv(+state.inStore || 0, from, to), to);
    ["rent", "staff", "util", "soft", "marketing", "loan", "other", "target"].forEach(function (k) {
      state.be[k] = roundMoney(conv(+state.be[k] || 0, from, to), to);
    });
    if (!state.be.auto) state.be.contrib = roundMoney(conv(+state.be.contrib || 0, from, to), to);
    state.menu.forEach(function (m) { m.cost = roundMoney(conv(+m.cost || 0, from, to), to); m.price = roundMoney(conv(+m.price || 0, from, to), to); });
    state.cur = to;
  }

  /* ================= calculations ================= */
  function calcRecipe() {
    var ing = 0;
    state.ings.forEach(function (r) {
      var p = +r.price || 0, s = +r.size || 0, u = +r.used || 0;
      if (p > 0 && s > 0 && u > 0) ing += p * u / s;
    });
    var wasteCost = ing * (+state.waste || 0) / 100;
    var labor = (+state.laborMin || 0) / 60 * (+state.wage || 0);
    var util = +state.util || 0, other = +state.other || 0;
    var plate = ing + wasteCost + labor + util + other;
    var tfc = Math.max(1, +state.targetFc || 1) / 100;
    var base = plate / tfc;
    var vat = +state.vat || 0;
    var raw = base * (1 + vat / 100);
    var u = D.roundUnit[state.cur] || 1;
    var price = state.round ? ceilTo(raw, u) : raw;
    var netPrice = price / (1 + vat / 100);
    var profit = netPrice - plate;
    var fcPct = netPrice > 0 ? plate / netPrice * 100 : 0;
    var margin = netPrice > 0 ? profit / netPrice * 100 : 0;
    return { ing: ing, wasteCost: wasteCost, labor: labor, util: util, other: other, plate: plate, base: base, raw: raw, price: price, netPrice: netPrice, profit: profit, fcPct: fcPct, margin: margin, vat: vat };
  }

  function channelCalc(p, P, plate, vat) {
    var del = +p.delivery || 0;
    if (p.cur !== "*" && p.cur !== state.cur) del = roundMoney(conv(del, p.cur, state.cur), state.cur);
    var rate = (+p.commission + +p.ads + +p.payment) / 100;
    var baseFees = P * rate + del;
    var feeVat = baseFees * (+p.feeVat || 0) / 100;
    var withhold = P * (+p.withhold || 0) / 100;
    var total = baseFees + feeVat + withhold;
    var net = P - total;
    var profit = P / (1 + vat / 100) - P * (rate + (+p.withhold || 0) / 100) - del - plate;
    return { comm: P * (+p.commission || 0) / 100, ads: P * (+p.ads || 0) / 100, pay: P * (+p.payment || 0) / 100, del: del, feeVat: feeVat, withhold: withhold, total: total, net: net, profit: profit, eff: P > 0 ? total / P * 100 : 0 };
  }

  function calcDelivery(R) {
    var P = +state.appPrice || 0;
    var c = channelCalc(state, P, R.plate, R.vat);
    var effRate = (+state.commission + +state.ads + +state.payment + +state.withhold) / 100;
    var denom = 1 / (1 + R.vat / 100) - effRate;
    var needed = denom > 0 ? (state.inStore / (1 + R.vat / 100) + (+state.delivery || 0) * (1 + (+state.feeVat || 0) / 100)) / denom : 0;
    var gap = state.inStore > 0 ? (needed / state.inStore - 1) * 100 : 0;
    return { P: P, comm: c.comm, ads: c.ads, pay: c.pay, del: c.del, feeVat: c.feeVat, withhold: c.withhold, total: c.total, net: c.net, profit: c.profit, eff: c.eff, needed: needed, gap: gap };
  }

  function calcBE(Dl) {
    var b = state.be;
    var fixed = (+b.rent || 0) + (+b.staff || 0) + (+b.util || 0) + (+b.soft || 0) + (+b.marketing || 0) + (+b.loan || 0) + (+b.other || 0);
    var contrib = b.auto ? Dl.profit : (+b.contrib || 0);
    var days = Math.max(1, +b.days || 30);
    var orders = +b.orders || 0;
    var beOrders = contrib > 0 ? Math.ceil(fixed / contrib / days) : 0;
    var beRev = beOrders * (+state.appPrice || 0);
    var monthProfit = orders * days * contrib - fixed;
    var utilPct = beOrders > 0 ? orders / beOrders * 100 : 0;
    var targetOrders = contrib > 0 ? Math.ceil((fixed + (+b.target || 0)) / contrib / days) : 0;
    var mos = orders > 0 ? (orders - beOrders) / orders * 100 : 0;
    return { fixed: fixed, contrib: contrib, beOrders: beOrders, beRev: beRev, monthProfit: monthProfit, utilPct: utilPct, targetOrders: targetOrders, mos: mos, days: days, orders: orders };
  }

  function calcMenu() {
    var vat = +state.vat || 0;
    var items = state.menu.map(function (m) {
      var net = (+m.price || 0) / (1 + vat / 100);
      var cost = +m.cost || 0;
      var profit = net - cost;
      var fc = net > 0 ? cost / net * 100 : 0;
      var margin = net > 0 ? profit / net * 100 : 0;
      var status = fc <= 30 ? "star" : (fc <= 35 ? "ok" : "warn");
      return { name: m.name, cost: cost, price: +m.price || 0, net: net, profit: profit, fc: fc, margin: margin, status: status };
    });
    var n = items.length;
    var avgFc = 0, avgMargin = 0, reprice = 0;
    items.forEach(function (x) { avgFc += x.fc; avgMargin += x.margin; if (x.status === "warn") reprice++; });
    if (n) { avgFc /= n; avgMargin /= n; }
    return { items: items, n: n, avgFc: avgFc, avgMargin: avgMargin, reprice: reprice };
  }

  /* ================= recipe pane ================= */
  function renderPresetGrid() {
    var html = "";
    D.presets.forEach(function (p) {
      var locked = !p.free && !pro;
      var vndPrice = 0;
      p.ings.forEach(function (i) { vndPrice += i.price * i.used / i.size; });
      var vndPlate = vndPrice * (1 + p.waste / 100) + (p.laborMin / 60 * p.wage) + p.util + p.other;
      var showPlate = state.cur === "VND" ? vndPlate : conv(vndPlate, "VND", state.cur);
      html += '<button type="button" class="preset-chip' + (locked ? " locked" : "") + (state.presetId === p.id ? " active" : "") + '" data-preset="' + p.id + '">' +
        '<span class="pc-name">' + p.emoji + " " + esc(p.name) + (locked ? " 🔒" : "") + "</span>" +
        '<span class="pc-meta">' + esc(t("res_plate")) + " " + esc(fmt(roundMoney(showPlate, state.cur))) + " · FC " + p.targetFc + "%" + (locked ? " · " + esc(t("preset_pro")) : "") + "</span></button>";
    });
    $("#preset-grid").innerHTML = html;
    $$("#preset-grid .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-preset");
        var p = presetById(id);
        if (!p.free && !pro) { openPro(); return; }
        applyPreset(id);
      });
    });
  }

  function applyPreset(id) {
    var p = presetById(id);
    var c = state.cur;
    function m(v) { return c === "VND" ? v : roundMoney(conv(v, "VND", c), c); }
    state.presetId = id;
    state.ings = p.ings.map(function (i) { return { name: i.name, price: m(i.price), size: i.size, used: i.used, unit: i.unit }; });
    state.laborMin = p.laborMin; state.wage = m(p.wage); state.util = m(p.util); state.other = m(p.other); state.waste = p.waste;
    state.targetFc = p.targetFc; state.vat = p.vat; state.curPrice = m(p.price);
    // set app price to the suggested price incl. VAT (rounded up) and in-store price to the sample price
    var ing = 0;
    p.ings.forEach(function (i) { ing += i.price * i.used / i.size; });
    var plate = ing * (1 + p.waste / 100) + (p.laborMin / 60 * p.wage) + p.util + p.other;
    var raw = plate / (p.targetFc / 100) * (1 + p.vat / 100);
    var up = ceilTo(raw, D.roundUnit[c] || 1);
    state.appPrice = c === "VND" ? up : roundMoney(conv(up, "VND", c), c);
    state.inStore = m(p.price);
    saveState();
    renderPresetGrid();
    renderIngs(); renderRecipeInputs(); renderRecipeSummary();
    syncDeliveryInputs(); renderDeliveryOut();
    syncBeInputs(); renderBeOut();
    toast(tf("toast_preset", { name: p.name }));
  }

  function renderIngs() {
    var html = "";
    state.ings.forEach(function (r, i) {
      html += '<tr data-i="' + i + '">' +
        '<td class="w-name"><input class="ing-name" type="text" value="' + esc(r.name) + '" aria-label="' + esc(t("col_ing_name")) + '"></td>' +
        '<td class="w-price"><input class="ing-price" type="number" min="0" step="any" inputmode="decimal" value="' + (r.price || "") + '" aria-label="' + esc(t("col_pack_price")) + '"></td>' +
        '<td class="w-size"><input class="ing-size" type="number" min="0" step="any" inputmode="decimal" value="' + (r.size || "") + '" aria-label="' + esc(t("col_pack_qty")) + '"></td>' +
        '<td class="w-used"><input class="ing-used" type="number" min="0" step="any" inputmode="decimal" value="' + (r.used || "") + '" aria-label="' + esc(t("col_used_qty")) + '"></td>' +
        '<td class="w-unit"><input class="ing-unit" type="text" value="' + esc(r.unit || "") + '" aria-label="' + esc(t("col_unit")) + '"></td>' +
        '<td class="w-cost ing-cost">—</td>' +
        '<td><button type="button" class="row-del" aria-label="Delete row">×</button></td>' +
        "</tr>";
    });
    $("#ing-body").innerHTML = html;
    $$("#ing-body tr").forEach(function (tr, i) {
      var r = state.ings[i];
      tr.querySelector(".ing-name").addEventListener("input", function () { r.name = this.value; saveState(); });
      tr.querySelector(".ing-price").addEventListener("input", function () { r.price = +this.value || 0; saveState(); renderRecipeSummary(); });
      tr.querySelector(".ing-size").addEventListener("input", function () { r.size = +this.value || 0; saveState(); renderRecipeSummary(); });
      tr.querySelector(".ing-used").addEventListener("input", function () { r.used = +this.value || 0; saveState(); renderRecipeSummary(); });
      tr.querySelector(".ing-unit").addEventListener("input", function () { r.unit = this.value; saveState(); });
      tr.querySelector(".row-del").addEventListener("click", function () {
        state.ings.splice(i, 1); saveState(); renderIngs(); renderRecipeSummary();
      });
    });
    updateIngCosts();
    $("#ing-count").textContent = tf("ing_count", { n: state.ings.length, max: pro ? "∞" : FREE_ING });
  }

  function updateIngCosts() {
    $$("#ing-body tr").forEach(function (tr, i) {
      var r = state.ings[i];
      var p = +r.price || 0, s = +r.size || 0, u = +r.used || 0;
      var cell = tr.querySelector(".ing-cost");
      cell.textContent = (p > 0 && s > 0 && u > 0) ? fmt(p * u / s) : "—";
    });
  }

  function renderRecipeInputs() {
    $("#r-labormin").value = state.laborMin;
    $("#r-wage").value = state.wage;
    $("#r-waste").value = state.waste;
    $("#r-util").value = state.util;
    $("#r-other").value = state.other;
    $("#r-target").value = state.targetFc;
    $("#r-vat").value = String(state.vat);
    $("#r-curprice").value = state.curPrice || "";
    $("#cur-select").value = state.cur;
    $$("#round-chips .style-chip").forEach(function (b) {
      b.classList.toggle("active", (b.getAttribute("data-round") === "1") === !!state.round);
    });
  }

  function renderRecipeSummary() {
    var R = calcRecipe();
    updateIngCosts();
    $("#res-plate").textContent = fmt(R.plate);
    $("#res-price").textContent = fmt(R.price);
    $("#res-ing").textContent = fmt(R.ing);
    $("#res-waste").textContent = fmt(R.wasteCost);
    $("#res-labor").textContent = fmt(R.labor);
    $("#res-util").textContent = fmt(R.util);
    $("#res-other").textContent = fmt(R.other);
    $("#res-plate2").textContent = fmt(R.plate);
    $("#res-vat").textContent = fmt(R.price - R.netPrice) + " (" + (R.vat) + "%)";
    $("#res-profit").textContent = fmt(R.profit);
    $("#res-fc").textContent = fmtNum(R.fcPct, 1) + "%";
    $("#res-margin").textContent = fmtNum(R.margin, 1) + "%";

    // bars
    var parts = [
      [t("b_ing"), R.ing], [t("b_waste"), R.wasteCost], [t("b_labor"), R.labor], [t("b_util"), R.util], [t("b_other"), R.other]
    ];
    var bars = "";
    parts.forEach(function (p) {
      var pct = R.plate > 0 ? p[1] / R.plate * 100 : 0;
      if (pct <= 0.05) return;
      bars += '<div class="bar-row"><div class="bar-top"><span>' + esc(p[0]) + '</span><span class="bar-val">' + esc(fmt(p[1])) + " <small>(" + fmtNum(pct, 0) + "%)</small></span></div>" +
        '<div class="bar-track"><div class="bar-fill" style="width:' + Math.min(100, pct).toFixed(1) + '%"></div></div></div>';
    });
    $("#recipe-bars").innerHTML = bars || '<p class="muted">—</p>';

    // current price check
    var note = $("#chk-note");
    var cp = +state.curPrice || 0;
    if (cp > 0) {
      var net = cp / (1 + R.vat / 100);
      var fc = net > 0 ? R.plate / net * 100 : 0;
      note.hidden = false;
      note.className = "callout " + (fc <= 30 ? "good" : (fc <= 35 ? "ok-callout" : "warn-callout"));
      if (fc <= 30) note.textContent = tf("chk_good", { pct: fmtNum(fc, 1) + "%" });
      else if (fc <= 35) note.textContent = tf("chk_ok", { pct: fmtNum(fc, 1) + "%" });
      else note.textContent = tf("chk_high", { pct: fmtNum(fc, 1) + "%", target: state.targetFc, price: fmt(R.price) });
    } else {
      note.hidden = true;
    }

    // scenario table
    var rows = "";
    [25, 30, 35, 40].forEach(function (fcT) {
      var pr = R.plate / (fcT / 100) * (1 + R.vat / 100);
      if (state.round) pr = ceilTo(pr, D.roundUnit[state.cur] || 1);
      var pf = pr / (1 + R.vat / 100) - R.plate;
      rows += "<tr><td>" + fcT + "%</td><td class='num'>" + esc(fmt(pr)) + "</td><td class='num'>" + esc(fmt(pf)) + "</td></tr>";
    });
    $("#scen-body").innerHTML = rows;

    // delivery + break-even are downstream of the recipe numbers
    renderDeliveryOut();
    renderBeOut();
    return R;
  }

  /* ================= delivery pane ================= */
  function renderPlatformSelect() {
    var html = "";
    D.platforms.forEach(function (p) {
      html += '<option value="' + p.id + '">' + esc(p.name) + "</option>";
    });
    $("#d-platform").innerHTML = html;
    $("#d-platform").value = state.platformId;
  }

  function applyPlatform(id) {
    var p = platformById(id);
    state.platformId = id;
    var switched = false;
    if (p.cur !== "*" && p.cur !== state.cur) { convertAll(state.cur, p.cur); switched = true; }
    state.commission = p.commission; state.ads = p.ads; state.payment = p.payment;
    state.feeVat = p.feeVat; state.withhold = p.withhold;
    state.delivery = +p.delivery || 0;
    saveState();
    if (switched) { renderAll(); return; }
    syncDeliveryInputs(); renderDeliveryOut(); if (state.be.auto) renderBeOut();
  }

  function deliveryTouched() {
    renderDeliveryOut();
    if (state.be.auto) renderBeOut();
  }

  function syncDeliveryInputs() {
    $("#d-comm").value = state.commission;
    $("#d-ads").value = state.ads;
    $("#d-pay").value = state.payment;
    $("#d-del").value = state.delivery;
    $("#d-feevat").value = state.feeVat;
    $("#d-withhold").value = state.withhold;
    $("#d-appprice").value = Math.round(state.appPrice * 100) / 100;
    $("#d-instore").value = Math.round(state.inStore * 100) / 100;
    $("#d-platform").value = state.platformId;
  }

  function renderDeliveryOut() {
    var R = calcRecipe();
    var L = calcDelivery(R);
    if (L.P > 0) {
      $("#del-net").textContent = fmt(L.net);
      $("#del-profit").textContent = fmt(L.profit);
      $("#del-comm").textContent = fmt(L.comm);
      $("#del-ads").textContent = fmt(L.ads);
      $("#del-pay").textContent = fmt(L.pay);
      $("#del-del").textContent = fmt(L.del);
      $("#del-feevat").textContent = fmt(L.feeVat);
      $("#del-withhold").textContent = fmt(L.withhold);
      $("#del-fees").textContent = fmt(L.total);
      $("#del-eff").textContent = fmtNum(L.eff, 1) + "%";
      $("#del-needed").textContent = L.needed > 0 ? fmt(L.needed) : "—";
      $("#del-gap").textContent = state.inStore > 0 && L.needed > 0 ? (L.gap >= 0 ? "+" : "") + fmtNum(L.gap, 1) + "%" : "—";
    } else {
      ["#del-net", "#del-profit", "#del-comm", "#del-ads", "#del-pay", "#del-del", "#del-feevat", "#del-withhold", "#del-fees", "#del-eff", "#del-needed", "#del-gap"].forEach(function (s) { $(s).textContent = "—"; });
    }

    // channel comparison
    var html = "", locked = 0, P = L.P;
    D.platforms.forEach(function (p) {
      if (p.id === "custom") return;
      if (p.cur !== "*" && p.cur !== state.cur && !pro) {
        locked++;
        html += '<tr class="locked"><td>' + esc(p.name) + '</td><td class="num">🔒</td><td class="num">🔒</td><td class="num">🔒 Pro</td></tr>';
        return;
      }
      var c = channelCalc(p, P, R.plate, R.vat);
      html += '<tr' + (p.id === state.platformId ? ' class="active"' : '') + '><td>' + esc(p.name) + '</td><td class="num">' + esc(fmt(c.total)) + '</td><td class="num">' + esc(fmt(c.net)) + '</td><td class="num">' + esc(fmt(c.profit)) + '</td></tr>';
    });
    $("#ch-body").innerHTML = html;
    var cl = $("#ch-locked");
    if (locked > 0) { cl.hidden = false; cl.textContent = tf("ch_locked", { n: locked }); }
    else { cl.hidden = true; cl.textContent = ""; }
  }

  /* ================= break-even pane ================= */
  function syncBeInputs() {
    $$("[data-be]").forEach(function (el) { el.value = state.be[el.getAttribute("data-be")]; });
    $("#be-days").value = state.be.days;
    $("#be-orders").value = state.be.orders;
    $("#be-target").value = state.be.target;
    var R = calcRecipe();
    var Dl = calcDelivery(R);
    if (state.be.auto) {
      $("#be-contrib").value = Math.round(Dl.profit * 100) / 100;
      $("#be-contrib").readOnly = true;
      $("#be-contrib-note").textContent = t("contrib_auto");
    } else {
      $("#be-contrib").value = state.be.contrib;
      $("#be-contrib").readOnly = false;
      $("#be-contrib-note").textContent = "";
    }
  }

  function renderBeOut() {
    var R = calcRecipe();
    var Dl = calcDelivery(R);
    if (state.be.auto) {
      var el = $("#be-contrib");
      if (el) { el.value = Math.round(Dl.profit * 100) / 100; el.readOnly = true; }
      var n = $("#be-contrib-note");
      if (n) n.textContent = t("contrib_auto");
    }
    var B = calcBE(Dl);
    $("#be-beorders").textContent = B.beOrders > 0 ? String(B.beOrders) : "—";
    var mp = $("#be-monthprofit");
    mp.textContent = fmt(B.monthProfit);
    mp.style.color = B.monthProfit < 0 ? "var(--danger)" : "var(--ok)";
    $("#be-fixed").textContent = fmt(B.fixed);
    $("#be-berev").textContent = B.beOrders > 0 ? fmt(B.beRev) : "—";
    $("#be-utilpct").textContent = B.beOrders > 0 ? fmtNum(B.utilPct, 0) + "%" : "—";
    $("#be-targetorders").textContent = B.targetOrders > 0 ? String(B.targetOrders) : "—";
    $("#be-mos").textContent = B.orders > 0 && B.beOrders > 0 ? fmtNum(B.mos, 1) + "%" : "—";

    var html = "";
    [0.8, 0.9, 1, 1.1, 1.2].forEach(function (f) {
      var o = Math.round(B.orders * f);
      var p = o * B.days * B.contrib - B.fixed;
      var label = f === 1 ? esc(t("be_cur")) + " (" + o + ")" : (f < 1 ? "−" : "+") + Math.round(Math.abs(f - 1) * 100) + "% (" + o + ")";
      html += "<tr><td>" + label + "</td><td class='num " + (p < 0 ? "be-neg" : "be-pos") + "'>" + esc(fmt(p)) + "</td></tr>";
    });
    $("#be-scen-body").innerHTML = html;
  }

  /* ================= menu audit pane ================= */
  function renderMenuTable() {
    var html = "";
    state.menu.forEach(function (m, i) {
      html += '<tr data-i="' + i + '">' +
        '<td class="w-name"><input class="ml-name" type="text" value="' + esc(m.name) + '" aria-label="' + esc(t("ml_col_name")) + '"></td>' +
        '<td class="w-money"><input class="ml-cost" type="number" min="0" step="any" inputmode="decimal" value="' + (m.cost || "") + '" aria-label="' + esc(t("ml_col_cost")) + '"></td>' +
        '<td class="w-money"><input class="ml-price" type="number" min="0" step="any" inputmode="decimal" value="' + (m.price || "") + '" aria-label="' + esc(t("ml_col_price")) + '"></td>' +
        '<td class="num ml-fc">—</td><td class="num ml-profit">—</td><td class="num ml-margin">—</td><td class="ml-status">—</td>' +
        '<td><button type="button" class="row-del" aria-label="Delete row">×</button></td></tr>';
    });
    $("#ml-body").innerHTML = html;
    $$("#ml-body tr").forEach(function (tr, i) {
      var m = state.menu[i];
      tr.querySelector(".ml-name").addEventListener("input", function () { m.name = this.value; saveState(); });
      tr.querySelector(".ml-cost").addEventListener("input", function () { m.cost = +this.value || 0; saveState(); renderMenuOut(); });
      tr.querySelector(".ml-price").addEventListener("input", function () { m.price = +this.value || 0; saveState(); renderMenuOut(); });
      tr.querySelector(".row-del").addEventListener("click", function () { state.menu.splice(i, 1); saveState(); renderMenuTable(); });
    });
    renderMenuOut();
    $("#ml-count").textContent = tf("ml_count", { n: state.menu.length, max: pro ? "∞" : FREE_MENU });
    $("#ml-locked").hidden = pro || state.menu.length < FREE_MENU;
  }

  function renderMenuOut() {
    var M = calcMenu();
    $$("#ml-body tr").forEach(function (tr, i) {
      var x = M.items[i];
      if (!x) return;
      tr.querySelector(".ml-fc").textContent = fmtNum(x.fc, 1) + "%";
      tr.querySelector(".ml-profit").textContent = fmt(x.profit);
      tr.querySelector(".ml-margin").textContent = fmtNum(x.margin, 1) + "%";
      var cls = x.status === "star" ? "badge-good" : (x.status === "ok" ? "badge-mid" : "badge-bad");
      var txt = x.status === "star" ? t("ml_status_star") : (x.status === "ok" ? t("ml_status_ok") : t("ml_status_warn"));
      tr.querySelector(".ml-status").innerHTML = '<span class="badge ' + cls + '">' + esc(txt) + "</span>";
    });
    $("#ml-sum-items").textContent = String(M.n);
    $("#ml-sum-avgfc").textContent = M.n ? fmtNum(M.avgFc, 1) + "%" : "—";
    $("#ml-sum-avgmargin").textContent = M.n ? fmtNum(M.avgMargin, 1) + "%" : "—";
    $("#ml-sum-reprice").textContent = String(M.reprice);
    $("#ml-locked").hidden = pro || state.menu.length < FREE_MENU;
  }

  /* ================= render all ================= */
  function renderAll() {
    renderPlatformSelect();
    renderPresetGrid();
    renderIngs();
    renderRecipeInputs();
    renderRecipeSummary();
    syncDeliveryInputs();
    renderDeliveryOut();
    syncBeInputs();
    renderBeOut();
    renderMenuTable();
  }

  /* ================= Pro ================= */
  function openPro() {
    var m = $("#pro-modal");
    if (!m) return;
    m.hidden = false;
    refreshProUI();
  }
  function refreshProUI() {
    $("#pro-active-box").hidden = !pro;
    $("#pro-license-box").hidden = pro;
    $("#pro-cta-box").hidden = pro;
  }
  function applyProState() {
    renderPresetGrid();
    renderIngs();
    renderDeliveryOut();
    renderMenuTable();
    refreshProUI();
  }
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

  /* ================= saved menus ================= */
  function getMenus() {
    try { return JSON.parse(localStorage.getItem(TKEY) || "[]"); } catch (e) { return []; }
  }
  function setMenus(arr) { try { localStorage.setItem(TKEY, JSON.stringify(arr)); } catch (e) {} }
  function renderMenus() {
    var arr = getMenus(), html = "";
    arr.forEach(function (m, i) {
      html += '<li class="saved-item"><div><strong>' + esc(m.name) + "</strong><span>" + esc(m.meta || "") + "</span></div>" +
        '<div class="saved-actions"><button type="button" class="btn btn-ghost btn-sm" data-load="' + i + '">' + esc(t("tpl_load")) + "</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-del="' + i + '">' + esc(t("tpl_delete")) + "</button></div></li>";
    });
    $("#tpl-list").innerHTML = html;
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var m = getMenus()[+b.getAttribute("data-load")];
        if (!m) return;
        var s = m.state;
        ["cur", "presetId", "round", "ings", "laborMin", "wage", "util", "other", "waste", "targetFc", "vat", "curPrice",
          "platformId", "commission", "ads", "payment", "delivery", "feeVat", "withhold", "appPrice", "inStore", "be", "menu"].forEach(function (k) {
          if (s[k] !== undefined) state[k] = clone(s[k]);
        });
        saveState();
        renderAll();
        $("#tpl-modal").hidden = true;
        toast(t("toast_loaded"));
      });
    });
    $$("#tpl-list [data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr2 = getMenus(); arr2.splice(+b.getAttribute("data-del"), 1); setMenus(arr2);
        renderMenus(); toast(t("toast_deleted"));
      });
    });
  }

  /* ================= print ================= */
  function printSection(which) {
    var R = calcRecipe(), L = calcDelivery(R), B = calcBE(L), M = calcMenu();
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    var head = '<div class="p-head"><div><div class="p-brand">MenuCostCalc</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>" + esc(state.cur) + " · VAT " + state.vat + "%</div></div></div>";

    if (which === "recipe" || which === "all") {
      var ingRows = state.ings.map(function (r) {
        var c = (+r.price > 0 && +r.size > 0 && +r.used > 0) ? (+r.price * +r.used / +r.size) : 0;
        return "<tr><td>" + esc(r.name) + "</td><td class='num'>" + esc(fmt(r.price)) + "</td><td class='num'>" + esc(fmtNum(r.size, 2)) + " " + esc(r.unit || "") + "</td><td class='num'>" + esc(fmtNum(r.used, 2)) + " " + esc(r.unit || "") + "</td><td class='num'>" + esc(fmt(c)) + "</td></tr>";
      }).join("");
      out += '<div class="p-sheet">' + head + "<h1>" + esc(t("pr_recipe")) + " — " + esc(presetById(state.presetId).name) + "</h1>" +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_plate")) + "</span><b>" + esc(fmt(R.plate)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_price")) + "</span><b>" + esc(fmt(R.price)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_profit")) + "</span><b>" + esc(fmt(R.profit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_fc")) + "</span><b>" + esc(fmtNum(R.fcPct, 1)) + "%</b></div></div>" +
        "<table class='p-table'><thead><tr><th>" + esc(t("col_ing_name")) + "</th><th class='num'>" + esc(t("col_pack_price")) + "</th><th class='num'>" + esc(t("col_pack_qty")) + "</th><th class='num'>" + esc(t("col_used_qty")) + "</th><th class='num'>" + esc(t("col_ing_cost")) + "</th></tr></thead><tbody>" + ingRows + "</tbody></table>" +
        "<h2>" + esc(t("sec_extras")) + "</h2><table class='p-table'><tbody>" +
        "<tr><td>" + esc(t("b_waste")) + " (" + state.waste + "%)</td><td class='num'>" + esc(fmt(R.wasteCost)) + "</td></tr>" +
        "<tr><td>" + esc(t("b_labor")) + " (" + state.laborMin + " min × " + esc(fmt(state.wage)) + "/h)</td><td class='num'>" + esc(fmt(R.labor)) + "</td></tr>" +
        "<tr><td>" + esc(t("b_util")) + "</td><td class='num'>" + esc(fmt(R.util)) + "</td></tr>" +
        "<tr><td>" + esc(t("b_other")) + "</td><td class='num'>" + esc(fmt(R.other)) + "</td></tr>" +
        "<tr class='p-tot'><td>" + esc(t("res_plate")) + "</td><td class='num'>" + esc(fmt(R.plate)) + "</td></tr>" +
        "<tr><td>" + esc(t("res_price")) + " (" + esc(t("res_vat")) + " " + R.vat + "%)</td><td class='num'>" + esc(fmt(R.price)) + "</td></tr>" +
        "<tr><td>" + esc(t("res_profit")) + " / " + esc(t("res_margin")) + "</td><td class='num'>" + esc(fmt(R.profit)) + " · " + esc(fmtNum(R.margin, 1)) + "%</td></tr>" +
        "</tbody></table>" + wm + '<div class="p-foot">' + esc(CFG.siteUrl || "") + "</div></div>";
    }
    if (which === "delivery" || which === "all") {
      var plat = platformById(state.platformId);
      out += '<div class="p-sheet">' + head + "<h1>" + esc(t("pr_delivery")) + " — " + esc(plat.name) + "</h1>" +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_net")) + "</span><b>" + esc(fmt(L.net)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_order_profit")) + "</span><b>" + esc(fmt(L.profit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_eff")) + "</span><b>" + esc(fmtNum(L.eff, 1)) + "%</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_needed")) + "</span><b>" + esc(fmt(L.needed)) + "</b></div></div>" +
        "<table class='p-table'><tbody>" +
        "<tr><td>" + esc(t("f_appprice")) + "</td><td class='num'>" + esc(fmt(L.P)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_commission")) + " (" + state.commission + "%)</td><td class='num'>" + esc(fmt(L.comm)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_ads")) + " (" + state.ads + "%)</td><td class='num'>" + esc(fmt(L.ads)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_payment")) + " (" + state.payment + "%)</td><td class='num'>" + esc(fmt(L.pay)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_delivery")) + "</td><td class='num'>" + esc(fmt(L.del)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_feevat")) + " (" + state.feeVat + "%)</td><td class='num'>" + esc(fmt(L.feeVat)) + "</td></tr>" +
        "<tr><td>" + esc(t("d_withhold")) + " (" + state.withhold + "%)</td><td class='num'>" + esc(fmt(L.withhold)) + "</td></tr>" +
        "<tr class='p-tot'><td>" + esc(t("res_fees")) + "</td><td class='num'>" + esc(fmt(L.total)) + "</td></tr>" +
        "<tr><td>" + esc(t("f_instore")) + " → " + esc(t("res_gap")) + "</td><td class='num'>" + esc(fmt(state.inStore)) + " → " + (L.gap >= 0 ? "+" : "") + esc(fmtNum(L.gap, 1)) + "%</td></tr>" +
        "</tbody></table>" + wm + '<div class="p-foot">' + esc(CFG.siteUrl || "") + "</div></div>";
    }
    if (which === "breakeven" || which === "all") {
      out += '<div class="p-sheet">' + head + "<h1>" + esc(t("pr_be")) + "</h1>" +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("res_be_orders")) + "</span><b>" + esc(String(B.beOrders)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_month_profit")) + "</span><b>" + esc(fmt(B.monthProfit)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_be_rev")) + "</span><b>" + esc(fmt(B.beRev)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("res_mos")) + "</span><b>" + esc(fmtNum(B.mos, 1)) + "%</b></div></div>" +
        "<table class='p-table'><thead><tr><th>" + esc(t("be_fixed_title")) + "</th><th class='num'>" + esc(state.cur) + "</th></tr></thead><tbody>" +
        "<tr><td>" + esc(t("fx_rent")) + "</td><td class='num'>" + esc(fmt(state.be.rent)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_staff")) + "</td><td class='num'>" + esc(fmt(state.be.staff)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_util")) + "</td><td class='num'>" + esc(fmt(state.be.util)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_soft")) + "</td><td class='num'>" + esc(fmt(state.be.soft)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_marketing")) + "</td><td class='num'>" + esc(fmt(state.be.marketing)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_loan")) + "</td><td class='num'>" + esc(fmt(state.be.loan)) + "</td></tr>" +
        "<tr><td>" + esc(t("fx_other")) + "</td><td class='num'>" + esc(fmt(state.be.other)) + "</td></tr>" +
        "<tr class='p-tot'><td>" + esc(t("be_fixed_title")) + "</td><td class='num'>" + esc(fmt(B.fixed)) + "</td></tr>" +
        "<tr><td>" + esc(t("f_contrib")) + "</td><td class='num'>" + esc(fmt(B.contrib)) + "</td></tr>" +
        "<tr><td>" + esc(t("f_days")) + " / " + esc(t("f_orders")) + " / " + esc(t("f_target_profit")) + "</td><td class='num'>" + state.be.days + " / " + state.be.orders + " / " + esc(fmt(state.be.target)) + "</td></tr>" +
        "<tr><td>" + esc(t("res_util")) + " · " + esc(t("res_target_orders")) + "</td><td class='num'>" + esc(fmtNum(B.utilPct, 0)) + "% · " + esc(String(B.targetOrders)) + "</td></tr>" +
        "</tbody></table>" + wm + '<div class="p-foot">' + esc(CFG.siteUrl || "") + "</div></div>";
    }
    if (which === "menu" || which === "all") {
      var mlRows = M.items.map(function (x) {
        return "<tr><td>" + esc(x.name) + "</td><td class='num'>" + esc(fmt(x.cost)) + "</td><td class='num'>" + esc(fmt(x.price)) + "</td><td class='num'>" + esc(fmtNum(x.fc, 1)) + "%</td><td class='num'>" + esc(fmt(x.profit)) + "</td><td class='num'>" + esc(fmtNum(x.margin, 1)) + "%</td></tr>";
      }).join("");
      out += '<div class="p-sheet">' + head + "<h1>" + esc(t("pr_menu")) + "</h1>" +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("ml_sum_items")) + "</span><b>" + M.n + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("ml_sum_avg_fc")) + "</span><b>" + esc(fmtNum(M.avgFc, 1)) + "%</b></div>" +
        '<div class="p-box"><span>' + esc(t("ml_sum_avg_margin")) + "</span><b>" + esc(fmtNum(M.avgMargin, 1)) + "%</b></div>" +
        '<div class="p-box"><span>' + esc(t("ml_sum_reprice")) + "</span><b>" + M.reprice + "</b></div></div>" +
        "<table class='p-table'><thead><tr><th>" + esc(t("ml_col_name")) + "</th><th class='num'>" + esc(t("ml_col_cost")) + "</th><th class='num'>" + esc(t("ml_col_price")) + "</th><th class='num'>" + esc(t("ml_col_fc")) + "</th><th class='num'>" + esc(t("ml_col_profit")) + "</th><th class='num'>" + esc(t("ml_col_margin")) + "</th></tr></thead><tbody>" + mlRows + "</tbody></table>" +
        wm + '<div class="p-foot">' + esc(CFG.siteUrl || "") + "</div></div>";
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
    var R = calcRecipe(), L = calcDelivery(R), B = calcBE(L), M = calcMenu();
    var summary = [
      ["MenuCostCalc — " + t("pr_title")],
      ["Currency", state.cur], ["VAT %", [state.vat, "n"]], ["Recipe", presetById(state.presetId).name],
      [],
      [t("res_plate"), [R.plate, "n"]], [t("res_price"), [R.price, "n"]], [t("res_profit"), [R.profit, "n"]],
      [t("res_fc") + " %", [R.fcPct, "n"]], [t("res_margin") + " %", [R.margin, "n"]],
      [],
      [t("res_net"), [L.net, "n"]], [t("res_fees"), [L.total, "n"]], [t("res_eff") + " %", [L.eff, "n"]],
      [t("res_needed"), [L.needed, "n"]], [t("res_gap") + " %", [L.gap, "n"]],
      [],
      [t("res_be_orders"), [B.beOrders, "n"]], [t("res_month_profit"), [B.monthProfit, "n"]],
      [t("be_fixed_title"), [B.fixed, "n"]], [t("f_contrib"), [B.contrib, "n"]],
      [t("res_target_orders"), [B.targetOrders, "n"]], [t("res_mos") + " %", [B.mos, "n"]],
      [],
      [t("ml_sum_avg_fc") + " %", [M.avgFc, "n"]], [t("ml_sum_avg_margin") + " %", [M.avgMargin, "n"]], [t("ml_sum_reprice"), [M.reprice, "n"]],
    ];
    var ing = [[t("col_ing_name"), t("col_pack_price"), t("col_pack_qty"), t("col_used_qty"), t("col_unit"), t("col_ing_cost")]];
    state.ings.forEach(function (r) {
      var c = (+r.price > 0 && +r.size > 0 && +r.used > 0) ? (+r.price * +r.used / +r.size) : 0;
      ing.push([r.name, [+r.price || 0, "n"], [+r.size || 0, "n"], [+r.used || 0, "n"], r.unit || "", [c, "n"]]);
    });
    ing.push([]);
    ing.push([t("b_waste") + " " + state.waste + "%", "", "", "", "", [R.wasteCost, "n"]]);
    ing.push([t("b_labor"), [state.laborMin, "n"], [state.wage, "n"], "", "", [R.labor, "n"]]);
    ing.push([t("b_util"), "", "", "", "", [R.util, "n"]]);
    ing.push([t("b_other"), "", "", "", "", [R.other, "n"]]);
    ing.push([t("res_plate"), "", "", "", "", [R.plate, "n"]]);
    ing.push([t("res_price"), "", "", "", "", [R.price, "n"]]);
    ing.push([t("res_profit"), "", "", "", "", [R.profit, "n"]]);

    var del = [["Channel", platformById(state.platformId).name], [t("f_commission") + " %", [state.commission, "n"]], [t("f_ads") + " %", [state.ads, "n"]], [t("f_payment") + " %", [state.payment, "n"]], [t("f_delivery"), [state.delivery, "n"]], [t("f_feevat") + " %", [state.feeVat, "n"]], [t("f_withhold") + " %", [state.withhold, "n"]], [t("f_appprice"), [L.P, "n"]], [],
      [t("d_commission"), [L.comm, "n"]], [t("d_ads"), [L.ads, "n"]], [t("d_payment"), [L.pay, "n"]], [t("d_delivery"), [L.del, "n"]], [t("d_feevat"), [L.feeVat, "n"]], [t("d_withhold"), [L.withhold, "n"]], [t("res_fees"), [L.total, "n"]], [t("res_net"), [L.net, "n"]], [t("res_order_profit"), [L.profit, "n"]], [],
      [t("ch_title")], ["", t("ch_col_fee"), t("ch_col_net"), t("ch_col_profit")]];
    D.platforms.forEach(function (p) {
      if (p.id === "custom") return;
      if (p.cur !== "*" && p.cur !== state.cur && !pro) return;
      var c = channelCalc(p, L.P, R.plate, R.vat);
      del.push([p.name, [c.total, "n"], [c.net, "n"], [c.profit, "n"]]);
    });

    var be = [[t("fx_rent"), [state.be.rent, "n"]], [t("fx_staff"), [state.be.staff, "n"]], [t("fx_util"), [state.be.util, "n"]], [t("fx_soft"), [state.be.soft, "n"]], [t("fx_marketing"), [state.be.marketing, "n"]], [t("fx_loan"), [state.be.loan, "n"]], [t("fx_other"), [state.be.other, "n"]], [t("be_fixed_title"), [B.fixed, "n"]], [],
      [t("f_contrib"), [B.contrib, "n"]], [t("f_days"), [state.be.days, "n"]], [t("f_orders"), [state.be.orders, "n"]], [t("f_target_profit"), [state.be.target, "n"]], [],
      [t("res_be_orders"), [B.beOrders, "n"]], [t("res_be_rev"), [B.beRev, "n"]], [t("res_month_profit"), [B.monthProfit, "n"]], [t("res_util") + " %", [B.utilPct, "n"]], [t("res_target_orders"), [B.targetOrders, "n"]], [t("res_mos") + " %", [B.mos, "n"]], [],
      [t("be_scen_title")], [t("be_col_orders"), t("be_col_profit")]];
    [0.8, 0.9, 1, 1.1, 1.2].forEach(function (f) {
      var o = Math.round(B.orders * f);
      be.push([[o, "n"], [o * B.days * B.contrib - B.fixed, "n"]]);
    });

    var ml = [[t("ml_col_name"), t("ml_col_cost"), t("ml_col_price"), t("ml_col_fc") + " %", t("ml_col_profit"), t("ml_col_margin") + " %", t("ml_col_status")]];
    M.items.forEach(function (x) {
      ml.push([x.name, [x.cost, "n"], [x.price, "n"], [x.fc, "n"], [x.profit, "n"], [x.margin, "n"], x.status === "star" ? t("ml_status_star") : (x.status === "ok" ? t("ml_status_ok") : t("ml_status_warn"))]);
    });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Recipe_Cost", ing) + sheet("Delivery_Fees", del) + sheet("BreakEven", be) + sheet("Menu_Audit", ml) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "MenuCostCalc_" + presetById(state.presetId).id + "_" + state.cur + ".xls";
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ================= toast ================= */
  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2600);
  }

  /* ================= copy summary ================= */
  function summaryText() {
    var R = calcRecipe(), L = calcDelivery(R), B = calcBE(L), M = calcMenu();
    var lines = [];
    lines.push("MenuCostCalc — " + presetById(state.presetId).name + " (" + state.cur + ", VAT " + state.vat + "%)");
    if (activeTab === "recipe") {
      lines.push(t("res_plate") + ": " + fmt(R.plate));
      lines.push(t("res_price") + ": " + fmt(R.price) + " (" + t("res_vat") + ")");
      lines.push(t("res_profit") + ": " + fmt(R.profit) + " · " + t("res_fc") + " " + fmtNum(R.fcPct, 1) + "% · " + t("res_margin") + " " + fmtNum(R.margin, 1) + "%");
      lines.push(t("res_ing") + " " + fmt(R.ing) + " · " + t("b_labor") + " " + fmt(R.labor) + " · " + t("b_util") + " " + fmt(R.util) + " · " + t("b_other") + " " + fmt(R.other) + " · " + t("b_waste") + " " + fmt(R.wasteCost));
    } else if (activeTab === "delivery") {
      lines.push(t("f_appprice") + ": " + fmt(L.P) + " · " + platformById(state.platformId).name);
      lines.push(t("res_fees") + ": " + fmt(L.total) + " (" + fmtNum(L.eff, 1) + "%) · " + t("res_net") + " " + fmt(L.net));
      lines.push(t("res_order_profit") + ": " + fmt(L.profit));
      lines.push(t("res_needed") + ": " + fmt(L.needed) + " (" + (L.gap >= 0 ? "+" : "") + fmtNum(L.gap, 1) + "%)");
    } else if (activeTab === "breakeven") {
      lines.push(t("be_fixed_title") + ": " + fmt(B.fixed) + " · " + t("f_contrib") + " " + fmt(B.contrib));
      lines.push(t("res_be_orders") + ": " + B.beOrders + " · " + t("res_be_rev") + " " + fmt(B.beRev));
      lines.push(t("res_month_profit") + ": " + fmt(B.monthProfit) + " · " + t("res_target_orders") + " " + B.targetOrders + " · " + t("res_mos") + " " + fmtNum(B.mos, 1) + "%");
    } else {
      lines.push(t("ml_sum_items") + ": " + M.n + " · " + t("ml_sum_avg_fc") + " " + fmtNum(M.avgFc, 1) + "% · " + t("ml_sum_avg_margin") + " " + fmtNum(M.avgMargin, 1) + "% · " + t("ml_sum_reprice") + " " + M.reprice);
      M.items.forEach(function (x) { lines.push("- " + x.name + ": " + fmt(x.price) + " / " + fmt(x.cost) + " → " + fmtNum(x.fc, 1) + "% · " + fmt(x.profit)); });
    }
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
    // tabs
    $$(".out-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".out-tab").forEach(function (x) { x.classList.remove("active"); x.setAttribute("aria-selected", "false"); });
        btn.classList.add("active"); btn.setAttribute("aria-selected", "true");
        activeTab = btn.getAttribute("data-tab");
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === activeTab); });
      });
    });

    // currency
    $("#cur-select").addEventListener("change", function () {
      var nc = this.value, oc = state.cur;
      if (nc === oc) return;
      convertAll(oc, nc);
      saveState();
      renderAll();
    });

    // recipe inputs
    $("#r-labormin").addEventListener("input", function () { state.laborMin = Math.max(0, +this.value || 0); saveState(); renderRecipeSummary(); });
    $("#r-wage").addEventListener("input", function () { state.wage = Math.max(0, +this.value || 0); saveState(); renderRecipeSummary(); });
    $("#r-waste").addEventListener("input", function () { state.waste = Math.max(0, Math.min(100, +this.value || 0)); saveState(); renderRecipeSummary(); });
    $("#r-util").addEventListener("input", function () { state.util = Math.max(0, +this.value || 0); saveState(); renderRecipeSummary(); });
    $("#r-other").addEventListener("input", function () { state.other = Math.max(0, +this.value || 0); saveState(); renderRecipeSummary(); });
    $("#r-target").addEventListener("input", function () { state.targetFc = Math.max(1, Math.min(95, +this.value || 1)); saveState(); renderRecipeSummary(); });
    $("#r-vat").addEventListener("change", function () { state.vat = +this.value || 0; saveState(); renderRecipeSummary(); renderMenuOut(); saveState(); });
    $("#r-curprice").addEventListener("input", function () { state.curPrice = Math.max(0, +this.value || 0); saveState(); renderRecipeSummary(); });
    $$("#round-chips .style-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        state.round = b.getAttribute("data-round") === "1" ? 1 : 0;
        $$("#round-chips .style-chip").forEach(function (x) { x.classList.remove("active"); });
        b.classList.add("active");
        saveState(); renderRecipeSummary();
      });
    });
    $("#btn-add-ing").addEventListener("click", function () {
      if (!pro && state.ings.length >= FREE_ING) { openPro(); return; }
      state.ings.push({ name: "", price: 0, size: 1, used: 0, unit: "g" });
      saveState(); renderIngs(); renderRecipeSummary();
    });

    // delivery
    $("#d-platform").addEventListener("change", function () { applyPlatform(this.value); });
    $("#d-comm").addEventListener("input", function () { state.commission = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-ads").addEventListener("input", function () { state.ads = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-pay").addEventListener("input", function () { state.payment = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-del").addEventListener("input", function () { state.delivery = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-feevat").addEventListener("input", function () { state.feeVat = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-withhold").addEventListener("input", function () { state.withhold = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-appprice").addEventListener("input", function () { state.appPrice = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });
    $("#d-instore").addEventListener("input", function () { state.inStore = Math.max(0, +this.value || 0); saveState(); deliveryTouched(); });

    // break-even
    $$("[data-be]").forEach(function (el) {
      el.addEventListener("input", function () {
        var k = el.getAttribute("data-be");
        state.be[k] = Math.max(0, +this.value || 0);
        saveState(); renderBeOut();
      });
    });
    $("#be-days").addEventListener("input", function () { state.be.days = Math.max(1, Math.min(31, +this.value || 30)); saveState(); renderBeOut(); });
    $("#be-orders").addEventListener("input", function () { state.be.orders = Math.max(0, +this.value || 0); saveState(); renderBeOut(); });
    $("#be-target").addEventListener("input", function () { state.be.target = Math.max(0, +this.value || 0); saveState(); renderBeOut(); });
    $("#be-contrib").addEventListener("input", function () {
      if (state.be.auto) return;
      state.be.contrib = Math.max(0, +this.value || 0);
      saveState(); renderBeOut();
    });
    $("#be-use-delivery").addEventListener("click", function () {
      state.be.auto = true;
      saveState(); syncBeInputs(); renderBeOut();
      toast(t("toast_contrib_auto"));
    });

    // menu list
    $("#btn-add-menu").addEventListener("click", function () {
      if (!pro && state.menu.length >= FREE_MENU) { openPro(); return; }
      state.menu.push({ name: "", cost: 0, price: 0 });
      saveState(); renderMenuTable();
    });

    // toolbar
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
      renderMenus();
      $("#tpl-modal").hidden = false;
    });

    // modals
    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!pro) { openPro(); return; }
        renderMenus();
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
      var arr = getMenus();
      arr.unshift({
        name: name,
        meta: presetById(state.presetId).name + " · " + state.cur + " · " + new Date().toLocaleDateString("en-GB"),
        state: { cur: state.cur, presetId: state.presetId, round: state.round, ings: clone(state.ings), laborMin: state.laborMin, wage: state.wage, util: state.util, other: state.other, waste: state.waste, targetFc: state.targetFc, vat: state.vat, curPrice: state.curPrice, platformId: state.platformId, commission: state.commission, ads: state.ads, payment: state.payment, delivery: state.delivery, feeVat: state.feeVat, withhold: state.withhold, appPrice: state.appPrice, inStore: state.inStore, be: clone(state.be), menu: clone(state.menu) }
      });
      setMenus(arr.slice(0, 30));
      $("#tpl-name").value = "";
      renderMenus();
      toast(t("toast_saved"));
    });
  }

  /* ================= boot ================= */
  var loaded = loadState();
  if (!loaded) { saveState(); }
  bindEvents();
  renderAll();

  // silent Pro check from saved key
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
