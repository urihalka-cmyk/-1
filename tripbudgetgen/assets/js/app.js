/* TripBudgetGen — budget, FX, itinerary, checklist, Pro license */
(function () {
  "use strict";
  var DOC = document.documentElement;
  var LANG = DOC.getAttribute("data-lang") || "en";
  var ALL = window.TBG_I18N || {};
  var D = ALL[LANG] || ALL.en;
  var UI = D.ui;
  var CFG = window.TBG_CONFIG || {};
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function t(key) { return UI[key] === undefined ? key : UI[key]; }
  function tf(key, vars) {
    var s = t(key);
    for (var k in vars) { s = s.replace("{" + k + "}", vars[k]); }
    return s;
  }

  var SKEY = "tbg_state_v1", PKEY = "tbg_pro_key", TKEY = "tbg_trips_v1";
  var FREE_ITIN = 8, FREE_CK = 3;

  /* ---------------- theme toggle (all pages) ---------------- */
  var themeBtn = $("#theme-toggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var cur = DOC.getAttribute("data-theme") === "dark" ? "light" : "dark";
      DOC.setAttribute("data-theme", cur);
      themeBtn.setAttribute("aria-pressed", cur === "dark" ? "true" : "false");
      try { localStorage.setItem("tbg_theme", cur); } catch (e) {}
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
    return; /* nothing else on the guide page */
  }

  /* ================= state ================= */
  function destById(id) {
    for (var i = 0; i < D.dests.length; i++) if (D.dests[i].id === id) return D.dests[i];
    return D.dests[0];
  }
  function homeCur(region) { return region === "vn" ? "VND" : region === "kr" ? "KRW" : "USD"; }

  var FX = D.fx;
  var state = {
    destId: "vn-hanoi", travelers: 2, days: 4, date: "2027-01-01", cur: "VND", style: "comfort",
    budget: { flight: 4500000, stay: 900000, food: 600000, transport: 300000, activities: 350000, shopping: 250000, esim: 120000, buffer: 10 },
    target: 0,
    itinerary: [],
    ck: { region: "vn", season: "winter", type: "couple", days: 4 },
    checked: {},
    fx: { krwVnd: FX.krwVnd, usdVnd: FX.usdVnd, usdKrw: FX.usdKrw, fee: FX.fee },
    fxConv: { amount: 1000000, from: "VND", to: "KRW" }
  };
  var pro = false;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function loadState() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (!raw) return false;
      var s = JSON.parse(raw);
      if (!s || typeof s !== "object") return false;
      ["destId", "travelers", "days", "date", "cur", "style", "target", "ck", "fx", "fxConv", "checked", "itinerary"].forEach(function (k) {
        if (s[k] !== undefined) state[k] = s[k];
      });
      if (s.budget) for (var k in state.budget) if (typeof s.budget[k] === "number") state.budget[k] = s.budget[k];
      return true;
    } catch (e) { return false; }
  }
  function saveState() {
    try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {}
  }

  /* first visit: preload the free Hanoi preset itinerary */
  function preloadHanoi() {
    var it = null;
    for (var i = 0; i < D.itineraries.length; i++) if (D.itineraries[i].id === "hanoi") it = D.itineraries[i];
    if (it) state.itinerary = clone(it.rows);
  }

  /* ================= FX helpers ================= */
  function toVND(amount, cur) {
    if (cur === "VND") return amount;
    if (cur === "KRW") return amount * state.fx.krwVnd;
    if (cur === "USD") return amount * state.fx.usdVnd;
    return amount;
  }
  function fromVND(v, cur) {
    if (cur === "VND") return v;
    if (cur === "KRW") return v / state.fx.krwVnd;
    if (cur === "USD") return v / state.fx.usdVnd;
    return v;
  }
  function conv(amount, from, to) {
    if (from === to) return amount;
    return fromVND(toVND(amount, from), to);
  }
  function fmt(n, cur) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    cur = cur || state.cur;
    var v = Math.round(n);
    var s = v.toLocaleString("en-US");
    if (cur === "VND") return s + " ₫";
    if (cur === "KRW") return "₩" + s;
    return "$" + s;
  }
  function fmtNum(n, d) {
    if (!isFinite(n)) return "—";
    return Number(n).toLocaleString("en-US", { maximumFractionDigits: d === undefined ? 2 : d });
  }
  function smartRound(v, cur, big) {
    if (!isFinite(v)) return 0;
    if (cur === "VND") { var u = big ? 100000 : 10000; return Math.round(v / u) * u; }
    if (cur === "KRW") { var u2 = big ? 10000 : 1000; return Math.round(v / u2) * u2; }
    if (cur === "USD") { var u3 = big ? 5 : 1; return Math.round(v / u3) * u3; }
    return Math.round(v);
  }

  /* ================= budget ================= */
  function calcBudget() {
    var items = {}, sub = 0, catById = {};
    D.cats.forEach(function (c) { catById[c.id] = c; });
    D.cats.forEach(function (c) {
      if (c.basis === "pct") return;
      var v = +state.budget[c.id] || 0;
      var tot = c.basis === "pp" ? v * state.travelers : v * state.travelers * state.days;
      items[c.id] = tot; sub += tot;
    });
    items.buffer = Math.round(sub * (+state.budget.buffer || 0) / 100);
    var total = sub + items.buffer;
    return {
      items: items, sub: sub, total: total,
      pp: state.travelers ? total / state.travelers : 0,
      perday: state.days ? total / state.days : 0,
      ppd: state.travelers && state.days ? total / state.travelers / state.days : 0
    };
  }

  function applyPreset(style) {
    var dest = destById(state.destId);
    var region = dest.region;
    var preset = (D.presets[region] || D.presets.other)[style];
    var home = homeCur(region);
    D.cats.forEach(function (c) {
      if (c.basis === "pct") { state.budget[c.id] = preset[c.id]; return; }
      state.budget[c.id] = smartRound(conv(preset[c.id], home, state.cur), state.cur, c.id === "flight");
    });
    state.style = style;
    $$(".style-chip").forEach(function (b) { b.classList.toggle("active", b.getAttribute("data-style") === style); });
  }

  function renderBudgetInputs() {
    $$("#budget-body input").forEach(function (inp) {
      var id = inp.getAttribute("data-cat");
      inp.value = state.budget[id] === 0 ? "" : state.budget[id];
      inp.placeholder = "0";
    });
    $("#in-dest").value = state.destId;
    $("#in-travelers").value = state.travelers;
    $("#in-days").value = state.days;
    $("#in-nights").value = Math.max(0, state.days - 1);
    $("#in-date").value = state.date;
    $("#in-cur").value = state.cur;
    $("#in-target").value = state.target ? state.target : "";
  }

  function dateDiffDays(dateStr) {
    var p = (dateStr || "").split("-");
    if (p.length !== 3) return NaN;
    var target = new Date(+p[0], +p[1] - 1, +p[2]);
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }

  function seasonText() {
    var diff = dateDiffDays(state.date);
    var head;
    if (isNaN(diff)) head = "";
    else if (diff < 0) head = t("sn_depart_past");
    else if (diff === 0) head = t("sn_depart_today");
    else head = tf("sn_depart_d", { n: diff });
    var d = state.date || "";
    var advice;
    if (d >= "2026-12-30" && d <= "2027-01-04") advice = t("sn_ny");
    else if (d >= "2027-01-27" && d <= "2027-02-15") advice = t("sn_tet");
    else advice = t("sn_normal");
    var rates = tf("sn_banner", { k: fmtNum(state.fx.krwVnd, 2), u: fmtNum(state.fx.usdVnd, 0), r: fmtNum(state.fx.usdKrw, 0) });
    return { head: head, advice: advice, rates: rates };
  }

  function renderBudget() {
    var b = calcBudget();
    D.cats.forEach(function (c) {
      var el = $("#tot-" + c.id);
      if (!el) return;
      el.textContent = (c.basis === "pct" ? ((+state.budget.buffer || 0) + "% · ") : "") + fmt(b.items[c.id], state.cur);
    });
    $("#sum-total").textContent = fmt(b.total, state.cur);
    $("#sum-pp").textContent = fmt(b.pp, state.cur);
    $("#sum-perday").textContent = fmt(b.perday, state.cur);
    $("#sum-ppd").textContent = fmt(b.ppd, state.cur);
    var others = ["KRW", "VND", "USD"].filter(function (c) { return c !== state.cur; });
    $("#sum-other").textContent = others.map(function (c) {
      return fmt(fromVND(toVND(b.total, state.cur), c), c);
    }).join(" · ");

    // target
    var tRow = $("#target-row");
    if (state.target > 0) {
      var diff = state.target - b.total;
      tRow.hidden = false;
      $("#sum-target").textContent = fmt(state.target, state.cur);
      if (diff >= 0) {
        $("#target-label").textContent = t("sum_under");
        $("#target-diff").textContent = fmt(diff, state.cur);
        $("#target-diff").style.color = "var(--ok)";
      } else {
        $("#target-label").textContent = t("sum_over");
        $("#target-diff").textContent = fmt(-diff, state.cur);
        $("#target-diff").style.color = "var(--danger)";
      }
    } else {
      tRow.hidden = true;
      $("#sum-target").textContent = "—";
    }

    // bars
    var bars = [];
    D.cats.forEach(function (c) {
      var amt = b.items[c.id] || 0;
      var pct = b.total > 0 ? amt / b.total * 100 : 0;
      bars.push('<div class="bar-row"><div class="bar-top"><span>' + esc(t("cat_" + c.id)) + '</span><span class="bar-val">' + esc(fmt(amt, state.cur)) + ' <small>' + pct.toFixed(1) + '%</small></span></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + Math.max(0, Math.min(100, pct)).toFixed(1) + '%"></div></div></div>');
    });
    $("#budget-bars").innerHTML = bars.join("");

    // season callout
    var s = seasonText();
    $("#season-note").innerHTML = (s.head ? "<strong>" + esc(s.head) + "</strong> · " : "") + esc(s.advice) + '<br><span class="note-rates">' + esc(s.rates) + "</span>";

    $("#fx-rate-info-kv").value = fmtNum(state.fx.krwVnd, 3);
    $("#fx-rate-info-uv").value = fmtNum(state.fx.usdVnd, 0);
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }

  /* ================= itinerary ================= */
  var IT_LIMIT = FREE_ITIN;
  function renderPresets() {
    var html = "";
    D.itineraries.forEach(function (it) {
      var locked = !it.free && !pro;
      html += '<button type="button" class="preset-chip' + (locked ? " locked" : "") + '" data-itin="' + it.id + '">' +
        '<span class="pc-name">' + esc(it.name) + "</span>" +
        '<span class="pc-meta">' + esc(it.rows.length + " · " + (it.cur === "VND" ? "VND" : "KRW")) + "</span>" +
        '<span class="pill ' + (it.free ? "pill-free" : "pill-pro") + '">' + (it.free ? esc(t("it_preset_free")) : "★ " + esc(t("it_preset_pro"))) + "</span></button>";
    });
    $("#itinerary-presets").innerHTML = html;
    $$("#itinerary-presets .preset-chip").forEach(function (btn) {
      btn.addEventListener("click", function () { loadPreset(btn.getAttribute("data-itin")); });
    });
  }

  function loadPreset(id) {
    var it = null;
    D.itineraries.forEach(function (x) { if (x.id === id) it = x; });
    if (!it) return;
    if (!it.free && !pro) { openPro(); return; }
    state.itinerary = clone(it.rows);
    state.days = it.days;
    state.destId = it.dest;
    state.cur = it.cur;
    state.ck.region = it.region;
    state.ck.days = it.days;
    applyPreset(state.style);
    renderAll();
    toast(tf("it_preset_loaded", { name: it.name }));
  }

  function renderItinerary() {
    var rows = state.itinerary.slice(0, pro ? 9999 : FREE_ITIN);
    state.itinerary = state.itinerary.slice(0, pro ? 9999 : FREE_ITIN);
    var html = "";
    rows.forEach(function (r, i) {
      html += '<tr class="itin-row">' +
        '<td class="col-day"><input class="it-day" type="number" min="1" max="60" value="' + esc(r.day) + '" aria-label="Day"></td>' +
        '<td class="col-time"><input class="it-time" type="text" value="' + esc(r.time) + '" placeholder="' + esc(t("ph_time")) + '" aria-label="Time"></td>' +
        '<td class="col-place"><input class="it-place" type="text" value="' + esc(r.place) + '" placeholder="' + esc(t("ph_place")) + '" aria-label="Place"></td>' +
        '<td class="col-cost"><input class="it-cost" type="number" min="0" step="any" value="' + esc(r.cost) + '" aria-label="Cost"></td>' +
        '<td class="col-note"><input class="it-note" type="text" value="' + esc(r.note) + '" placeholder="' + esc(t("ph_note")) + '" aria-label="Note"></td>' +
        '<td class="col-x"><button type="button" class="row-del" aria-label="Remove">×</button></td></tr>';
    });
    $("#itin-body").innerHTML = html;
    $$("#itin-body tr").forEach(function (tr, i) {
      var r = state.itinerary[i];
      tr.querySelector(".it-day").addEventListener("input", function () { r.day = +this.value || 1; saveState(); });
      tr.querySelector(".it-time").addEventListener("input", function () { r.time = this.value; saveState(); });
      tr.querySelector(".it-place").addEventListener("input", function () { r.place = this.value; saveState(); });
      tr.querySelector(".it-cost").addEventListener("input", function () { r.cost = +this.value || 0; saveState(); renderItinTotals(); });
      tr.querySelector(".it-note").addEventListener("input", function () { r.note = this.value; saveState(); });
      tr.querySelector(".row-del").addEventListener("click", function () { state.itinerary.splice(i, 1); saveState(); renderItinerary(); });
    });
    $("#itin-rows").textContent = tf("it_rows", { n: rows.length, m: pro ? t("it_unlimited") : FREE_ITIN });
    $("#itin-locked-note").textContent = pro ? t("it_edit_note") : t("it_locked_note");
    $("#btn-add-itin").disabled = false;
    renderItinTotals();
  }
  function renderItinTotals() {
    var sum = 0;
    state.itinerary.forEach(function (r) { sum += +r.cost || 0; });
    $("#itin-total").textContent = t("it_total") + ": " + fmt(sum, state.cur);
    $("#itin-perday").textContent = t("it_per_day") + ": " + fmt(sum / Math.max(1, state.days), state.cur);
  }

  /* ================= checklist ================= */
  function ckKey(catId, idx) { return catId + ":" + idx; }
  function visibleChecklist() {
    var c = state.ck, out = [], lockedCats = 0;
    D.checklist.forEach(function (cat, ci) {
      if (!cat.free && !pro) { lockedCats++; return; }
      var items = [];
      cat.items.forEach(function (item, ii) {
        var w = item.when || [];
        var ok = w.length === 0 || w.indexOf(c.region) >= 0 || w.indexOf(c.season) >= 0 || w.indexOf(c.type) >= 0;
        if (ok) items.push({ key: ckKey(cat.id, ii), text: item.t });
      });
      if (items.length) out.push({ id: cat.id, items: items, index: ci });
    });
    return { cats: out, lockedCats: lockedCats };
  }
  function renderChecklist() {
    var vis = visibleChecklist();
    var html = "", done = 0, total = 0;
    vis.cats.forEach(function (cat) {
      var rows = cat.items.map(function (it) {
        var on = !!state.checked[it.key];
        total++; if (on) done++;
        return '<label class="ck-item' + (on ? " done" : "") + '"><input type="checkbox" data-key="' + esc(it.key) + '"' + (on ? " checked" : "") + '><span>' + esc(it.text) + "</span></label>";
      }).join("");
      html += '<div class="ck-cat"><h4>' + esc(catTitles(cat.id)) + '</h4><div class="ck-items">' + rows + "</div></div>";
    });
    $("#ck-list").innerHTML = html;
    var pct = total ? Math.round(done / total * 100) : 0;
    $("#ck-progress").textContent = tf("ck_progress", { done: done, total: total }) + (total && done === total ? " — " + t("ck_done_all") : "");
    $("#ck-progress-fill").style.width = pct + "%";
    $("#ck-locked").hidden = pro;
    $$("#ck-list input[type=checkbox]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var k = cb.getAttribute("data-key");
        if (cb.checked) state.checked[k] = true; else delete state.checked[k];
        saveState();
        renderChecklist();
      });
    });
    $("#ck-region").value = state.ck.region;
    $("#ck-season").value = state.ck.season;
    $("#ck-type").value = state.ck.type;
    $("#ck-days").value = state.ck.days;
  }

  /* ================= FX ================= */
  function renderFx() {
    $("#fx-krwvnd").value = state.fx.krwVnd;
    $("#fx-usdvnd").value = state.fx.usdVnd;
    $("#fx-usdkrw").value = state.fx.usdKrw;
    $("#fx-fee").value = state.fx.fee;
    $("#fx-amount").value = state.fxConv.amount;
    $("#fx-from").value = state.fxConv.from;
    $("#fx-to").value = state.fxConv.to;
    renderFxResult();
    renderQuick();
  }
  function renderFxResult() {
    var c = state.fxConv;
    var mid = conv(+c.amount || 0, c.from, c.to);
    var after = mid * (1 - (+state.fx.fee || 0) / 100);
    $("#fx-result").textContent = fmt(mid, c.to);
    $("#fx-result-fee").textContent = fmt(after, c.to);
  }
  function renderQuick() {
    var rows = D.quickFx.map(function (q) {
      var from = q[0], to = q[1], amt = q[2];
      var label = fmtNum(amt, 0) + " " + from + " → " + to;
      return "<tr><td>" + esc(label) + '</td><td class="num">' + esc(fmt(conv(amt, from, to), to)) + "</td></tr>";
    });
    $("#fx-quick").innerHTML = rows.join("");
    var kv = $("#fx-rate-info-kv"), uv = $("#fx-rate-info-uv");
    if (kv) kv.value = fmtNum(state.fx.krwVnd, 3);
    if (uv) uv.value = fmtNum(state.fx.usdVnd, 0);
  }
  function syncRates(changed) {
    if (changed === "krwvnd" || changed === "usdvnd") {
      if (state.fx.krwVnd > 0) state.fx.usdKrw = state.fx.usdVnd / state.fx.krwVnd;
    } else if (changed === "usdkrw") {
      if (state.fx.usdKrw > 0) state.fx.krwVnd = state.fx.usdVnd / state.fx.usdKrw;
    }
    saveState();
    renderBudget();
    renderFx();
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
    renderPresets();
    renderItinerary();
    renderChecklist();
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

  /* ================= trips (Pro) ================= */
  function getTrips() {
    try { return JSON.parse(localStorage.getItem(TKEY) || "[]"); } catch (e) { return []; }
  }
  function setTrips(arr) { try { localStorage.setItem(TKEY, JSON.stringify(arr)); } catch (e) {} }
  function renderTrips() {
    var arr = getTrips(), html = "";
    arr.forEach(function (tr, i) {
      html += '<li class="saved-item"><div><strong>' + esc(tr.name) + "</strong><span>" + esc(tr.meta || "") + "</span></div>" +
        '<div class="saved-actions"><button type="button" class="btn btn-ghost btn-sm" data-load="' + i + '">' + esc(t("tpl_load")) + "</button>" +
        '<button type="button" class="btn btn-ghost btn-sm" data-del="' + i + '">' + esc(t("tpl_delete")) + "</button></div></li>";
    });
    $("#tpl-list").innerHTML = html;
    $("#tpl-empty").hidden = arr.length > 0;
    $$("#tpl-list [data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        var tr = getTrips()[+b.getAttribute("data-load")];
        if (!tr) return;
        var s = tr.state;
        ["destId", "travelers", "days", "date", "cur", "style", "budget", "target", "itinerary", "ck", "checked"].forEach(function (k) {
          if (s[k] !== undefined) state[k] = s[k];
        });
        saveState();
        renderAll();
        $("#tpl-modal").hidden = true;
        toast(t("toast_loaded"));
      });
    });
    $$("#tpl-list [data-del]").forEach(function (b) {
      b.addEventListener("click", function () {
        var arr2 = getTrips(); arr2.splice(+b.getAttribute("data-del"), 1); setTrips(arr2);
        renderTrips(); toast(t("toast_deleted"));
      });
    });
  }

  /* ================= render all ================= */
  function renderAll() {
    renderBudgetInputs();
    renderBudget();
    renderPresets();
    renderItinerary();
    renderChecklist();
    renderFx();
  }

  /* ================= print & excel ================= */
  function printSheet() {
    var b = calcBudget();
    var dest = destById(state.destId);
    var s = seasonText();
    var catRows = D.cats.map(function (c) {
      var el = '<tr><td>' + esc(t("cat_" + c.id)) + "</td><td>" + esc(c.basis === "pct" ? ((+state.budget.buffer || 0) + "%") : fmtNum(state.budget[c.id], 0) + " " + state.cur) + "</td><td class='num'>" + esc(fmt(b.items[c.id], state.cur)) + "</td></tr>";
      return el;
    }).join("");
    var itRows = state.itinerary.map(function (r) {
      return "<tr><td>" + esc(t("pr_day") + " " + r.day) + "</td><td>" + esc(r.time) + "</td><td>" + esc(r.place) + "</td><td class='num'>" + esc(fmt(+r.cost || 0, state.cur)) + "</td><td>" + esc(r.note) + "</td></tr>";
    }).join("");
    var vis = visibleChecklist();
    var ckHtml = vis.cats.map(function (cat) {
      return "<li><strong>" + esc(catTitles(cat.id)) + ":</strong> " + cat.items.map(function (i) { return esc(i.text) + (state.checked[i.key] ? " ✓" : " ☐"); }).join(" · ") + "</li>";
    }).join("");
    var itSum = 0; state.itinerary.forEach(function (r) { itSum += +r.cost || 0; });
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    $("#print-area").innerHTML =
      '<div class="p-sheet">' +
      '<div class="p-head"><div><div class="p-brand">TripBudgetGen</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>" + esc(dest.name) + "</div></div></div>" +
      "<h1>" + esc(t("pr_title")) + "</h1>" +
      '<div class="p-kv"><span>' + esc(t("pr_dest")) + ": <b>" + esc(dest.name) + "</b></span><span>" + esc(t("pr_days")) + ": <b>" + state.days + "</b></span><span>" + esc(t("pr_travelers")) + ": <b>" + state.travelers + "</b></span><span>" + esc(t("pr_cur")) + ": <b>" + esc(state.cur) + "</b></span><span>" + esc(state.date) + "</span></div>" +
      '<div class="p-totals"><div class="p-box"><span>' + esc(t("pr_total")) + "</span><b>" + esc(fmt(b.total, state.cur)) + "</b></div>" +
      '<div class="p-box"><span>' + esc(t("pr_pp")) + "</span><b>" + esc(fmt(b.pp, state.cur)) + "</b></div>" +
      '<div class="p-box"><span>' + esc(t("pr_ppd")) + "</span><b>" + esc(fmt(b.ppd, state.cur)) + "</b></div></div>" +
      '<p class="p-note">' + esc(s.head ? s.head + " · " : "") + esc(s.advice) + "</p>" +
      "<h2>" + esc(t("pr_breakdown")) + "</h2><table class='p-table'><thead><tr><th>" + esc(t("col_cat")) + "</th><th>" + esc(t("col_input")) + "</th><th class='num'>" + esc(t("col_total")) + "</th></tr></thead><tbody>" + catRows +
      "<tr class='p-tot'><td colspan='2'>" + esc(t("pr_total")) + "</td><td class='num'>" + esc(fmt(b.total, state.cur)) + "</td></tr></tbody></table>" +
      "<h2>" + esc(t("pr_itinerary")) + " <small>(" + esc(fmt(itSum, state.cur)) + ")</small></h2><table class='p-table'><thead><tr><th>" + esc(t("it_col_day")) + "</th><th>" + esc(t("it_col_time")) + "</th><th>" + esc(t("it_col_place")) + "</th><th class='num'>" + esc(t("it_col_cost")) + "</th><th>" + esc(t("it_col_note")) + "</th></tr></thead><tbody>" + itRows + "</tbody></table>" +
      "<h2>" + esc(t("pr_checklist")) + "</h2><ul class='p-ck'>" + ckHtml + "</ul>" +
      "<h2>" + esc(t("pr_fx")) + "</h2><p class='p-note'>1 KRW = " + fmtNum(state.fx.krwVnd, 3) + " VND · 1 USD = " + fmtNum(state.fx.usdVnd, 0) + " VND · 1 USD = " + fmtNum(state.fx.usdKrw, 0) + " KRW · " + esc(t("fx_fee")) + " " + fmtNum(state.fx.fee, 2) + "%</p>" +
      wm + '<div class="p-foot">' + esc(t("pr_footer")) + " · " + esc(CFG.siteUrl || "") + "</div></div>";
  }
  function catTitles(id) {
    var m = {
      docs: { en: "Documents", ko: "서류", vi: "Giấy tờ" },
      money: { en: "Money & cards", ko: "돈·카드", vi: "Tiền & thẻ" },
      comms: { en: "Phone & apps", ko: "휴대폰·앱", vi: "Điện thoại & ứng dụng" },
      clothes: { en: "Clothes", ko: "의류", vi: "Quần áo" },
      toiletries: { en: "Toiletries", ko: "세면·생활", vi: "Đồ vệ sinh" },
      health: { en: "Health & medicine", ko: "건강·상비약", vi: "Sức khỏe & thuốc" },
      tech: { en: "Tech & gadgets", ko: "전자기기", vi: "Thiết bị điện tử" },
      local: { en: "Local tips", ko: "현지 팁", vi: "Mẹo địa phương" }
    };
    return (m[id] && m[id][LANG]) || id;
  }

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
    var b = calcBudget();
    var dest = destById(state.destId);
    var sumRows = [
      [["TripBudgetGen — " + t("pr_title")]],
      [["Destination", dest.name], ["Date", state.date], ["Days", [state.days, "n"]], ["Travellers", [state.travelers, "n"]], ["Currency", state.cur]],
      [],
      [["Category", "Per person (" + state.cur + ")", "Basis", "Total (" + state.cur + ")"]],
    ];
    D.cats.forEach(function (c) {
      sumRows.push([[t("cat_" + c.id)], [ +state.budget[c.id] || 0, "n"], [c.basis], [b.items[c.id], "n"]]);
    });
    sumRows.push([["TOTAL"], [], [], [b.total, "n"]]);
    sumRows.push([["Per person"], [], [], [Math.round(b.pp), "n"]]);
    sumRows.push([["Per day"], [], [], [Math.round(b.perday), "n"]]);
    sumRows.push([["Per person / day"], [], [], [Math.round(b.ppd), "n"]]);
    sumRows.push([["KRW", "VND", "USD"], [], [], [Math.round(toVND(b.total, state.cur) / state.fx.krwVnd), Math.round(toVND(b.total, state.cur)), Math.round(toVND(b.total, state.cur) / state.fx.usdVnd)]]);
    var budRows = [["#", "Place / activity", "Day", "Time", "Cost (" + state.cur + ")", "Note"]];
    var itSum = 0;
    state.itinerary.forEach(function (r, i) { itSum += +r.cost || 0; budRows.push([[i + 1, "n"], r.place, [r.day, "n"], r.time, [+r.cost || 0, "n"], r.note]); });
    budRows.push(["Itinerary total", "", "", "", [itSum, "n"], ""]);
    var packRows = [["Category", "Item", "Packed"]];
    var vis = visibleChecklist();
    vis.cats.forEach(function (cat) {
      cat.items.forEach(function (i) { packRows.push([catTitles(cat.id), i.text, state.checked[i.key] ? "YES" : ""]); });
    });
    var fxRows = [["Rate", "Value"], ["1 KRW -> VND", [state.fx.krwVnd, "n"]], ["1 USD -> VND", [state.fx.usdVnd, "n"]], ["1 USD -> KRW", [state.fx.usdKrw, "n"]], ["Fee %", [state.fx.fee, "n"]]];
    D.quickFx.forEach(function (q) { fxRows.push([q[0] + " " + q[1] + " " + q[2], [Math.round(conv(q[2], q[0], q[1])), "n"]]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", sumRows) + sheet("Budget", sumRows.slice(3)) + sheet("Itinerary", budRows) + sheet("Packing", packRows) + sheet("FX", fxRows) + "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "TripBudgetGen_" + dest.id + "_" + (state.date || "trip") + ".xls";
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

  /* ================= summary text ================= */
  function summaryText() {
    var b = calcBudget();
    var dest = destById(state.destId);
    var lines = [];
    lines.push("TripBudgetGen — " + t("pr_title") + " · " + dest.name + " · " + (state.date || ""));
    lines.push(state.travelers + " pax · " + state.days + " days · " + state.cur);
    D.cats.forEach(function (c) { lines.push("- " + t("cat_" + c.id) + ": " + fmt(b.items[c.id], state.cur)); });
    lines.push(t("sum_total") + ": " + fmt(b.total, state.cur));
    lines.push(t("sum_pp") + ": " + fmt(b.pp, state.cur) + " · " + t("sum_ppd") + ": " + fmt(b.ppd, state.cur));
    lines.push(t("sum_other") + ": " + ["KRW", "VND", "USD"].filter(function (c) { return c !== state.cur; }).map(function (c) { return fmt(fromVND(toVND(b.total, state.cur), c), c); }).join(" · "));
    return lines.join("\n");
  }

  /* ================= events ================= */
  function bindEvents() {
    // tabs
    $$(".out-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$(".out-tab").forEach(function (x) { x.classList.remove("active"); x.setAttribute("aria-selected", "false"); });
        btn.classList.add("active"); btn.setAttribute("aria-selected", "true");
        var id = btn.getAttribute("data-tab");
        $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === id); });
      });
    });
    // budget basics
    $("#in-dest").addEventListener("change", function () {
      var d = destById(this.value);
      state.destId = d.id; state.cur = d.cur; state.days = d.days;
      state.ck.region = d.region; state.ck.days = d.days;
      applyPreset(state.style);
      renderAll();
      saveState();
    });
    $("#in-travelers").addEventListener("input", function () { state.travelers = Math.max(1, Math.min(30, +this.value || 1)); $("#in-nights").value = Math.max(0, state.days - 1); saveState(); renderBudget(); renderItinTotals(); });
    $("#in-days").addEventListener("input", function () { state.days = Math.max(1, Math.min(60, +this.value || 1)); $("#in-nights").value = Math.max(0, state.days - 1); state.ck.days = state.days; saveState(); renderBudget(); renderItinTotals(); });
    $("#in-date").addEventListener("change", function () { state.date = this.value; saveState(); renderBudget(); });
    $("#in-cur").addEventListener("change", function () {
      var nc = this.value, oc = state.cur;
      if (nc === oc) return;
      D.cats.forEach(function (c) {
        if (c.basis === "pct") return;
        state.budget[c.id] = smartRound(conv(+state.budget[c.id] || 0, oc, nc), nc, c.id === "flight");
      });
      state.target = state.target ? smartRound(conv(state.target, oc, nc), nc) : 0;
      state.itinerary.forEach(function (r) { r.cost = smartRound(conv(+r.cost || 0, oc, nc), nc); });
      state.cur = nc;
      saveState(); renderAll();
    });
    $$(".style-chip").forEach(function (b) {
      b.addEventListener("click", function () {
        applyPreset(b.getAttribute("data-style")); saveState(); renderAll();
        toast(tf("toast_preset", { name: t("style_" + state.style) }));
      });
    });
    $$("#budget-body input").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var id = inp.getAttribute("data-cat");
        state.budget[id] = Math.max(0, +inp.value || 0);
        saveState(); renderBudget();
      });
    });
    $("#in-target").addEventListener("input", function () { state.target = Math.max(0, +this.value || 0); saveState(); renderBudget(); });

    // itinerary
    $("#btn-add-itin").addEventListener("click", function () {
      if (!pro && state.itinerary.length >= FREE_ITIN) { openPro(); return; }
      var last = state.itinerary[state.itinerary.length - 1];
      state.itinerary.push({ day: last ? last.day : 1, time: "", place: "", cost: 0, note: "" });
      saveState(); renderItinerary();
    });

    // checklist controls
    ["ck-region", "ck-season", "ck-type", "ck-days"].forEach(function (id) {
      var el = $("#" + id);
      if (!el) return;
      el.addEventListener("change", function () {
        if (id === "ck-days") state.ck.days = Math.max(1, +this.value || 1);
        else state.ck[id.split("-")[1]] = this.value;
        saveState(); renderChecklist();
      });
    });
    $("#ck-reset").addEventListener("click", function () { state.checked = {}; saveState(); renderChecklist(); toast(t("toast_checklist_reset")); });

    // fx
    $("#fx-krwvnd").addEventListener("input", function () { state.fx.krwVnd = Math.max(0, +this.value || 0); syncRates("krwvnd"); });
    $("#fx-usdvnd").addEventListener("input", function () { state.fx.usdVnd = Math.max(0, +this.value || 0); syncRates("usdvnd"); });
    $("#fx-usdkrw").addEventListener("input", function () { state.fx.usdKrw = Math.max(0, +this.value || 0); syncRates("usdkrw"); });
    $("#fx-fee").addEventListener("input", function () { state.fx.fee = Math.max(0, +this.value || 0); saveState(); renderFxResult(); });
    $("#fx-amount").addEventListener("input", function () { state.fxConv.amount = Math.max(0, +this.value || 0); saveState(); renderFxResult(); });
    $("#fx-from").addEventListener("change", function () { state.fxConv.from = this.value; saveState(); renderFxResult(); });
    $("#fx-to").addEventListener("change", function () { state.fxConv.to = this.value; saveState(); renderFxResult(); });
    $("#fx-swap").addEventListener("click", function () {
      var a = state.fxConv.from; state.fxConv.from = state.fxConv.to; state.fxConv.to = a;
      saveState(); renderFx();
    });
    $("#fx-reset-rates").addEventListener("click", function () {
      state.fx = { krwVnd: FX.krwVnd, usdVnd: FX.usdVnd, usdKrw: FX.usdKrw, fee: FX.fee };
      saveState(); renderAll(); toast(t("toast_rates_reset"));
    });

    // summary actions
    $("#btn-copy").addEventListener("click", function () {
      var txt = summaryText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast(t("toast_copied")); }, function () { fallbackCopy(txt); });
      } else fallbackCopy(txt);
    });
    $("#btn-print").addEventListener("click", function () { printSheet(); setTimeout(function () { window.print(); }, 60); });
    $("#btn-xls").addEventListener("click", function () { exportExcel(); });
    $("#btn-save").addEventListener("click", function () {
      if (!pro) { openPro(); return; }
      renderTrips();
      $("#tpl-modal").hidden = false;
    });

    // pro modal
    $$("[data-open-pro]").forEach(function (b) { b.addEventListener("click", openPro); });
    $$("[data-open-templates]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!pro) { openPro(); return; }
        renderTrips();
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
      var arr = getTrips();
      var dest = destById(state.destId);
      arr.unshift({
        name: name,
        meta: dest.name + " · " + state.days + "d · " + state.travelers + " pax · " + state.cur + " · " + new Date().toLocaleDateString("en-GB"),
        state: { destId: state.destId, travelers: state.travelers, days: state.days, date: state.date, cur: state.cur, style: state.style, budget: clone(state.budget), target: state.target, itinerary: clone(state.itinerary), ck: clone(state.ck), checked: clone(state.checked) }
      });
      setTrips(arr.slice(0, 30));
      $("#tpl-name").value = "";
      renderTrips();
      toast(t("toast_saved"));
    });
  }

  function fallbackCopy(txt) {
    var ta = document.createElement("textarea");
    ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(t("toast_copied")); } catch (e) {}
    ta.remove();
  }

  /* ================= boot ================= */
  var loaded = loadState();
  if (!loaded || !state.itinerary || !state.itinerary.length) {
    if (!loaded) { preloadHanoi(); state.ck.days = state.days; }
  }
  bindEvents();
  renderAll();
  renderTrips();

  // silent Pro check from saved key
  try {
    var savedKey = localStorage.getItem(PKEY);
    if (savedKey) {
      pro = true; /* optimistic; re-verified below */
      verifyLicense(savedKey).then(function (r) {
        if (!r.ok) { pro = false; try { localStorage.removeItem(PKEY); } catch (e) {} }
        applyProState();
      });
    }
  } catch (e) {}
})();
