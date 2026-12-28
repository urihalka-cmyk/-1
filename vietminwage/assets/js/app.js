/* VietMinWage — Vietnam 2027 minimum wage, BHXH/BHYT/BHTN & employer labour cost */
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

  var SKEY = "vmw_state_v1", PKEY = "vmw_pro_key", TKEY = "vmw_scenarios_v1", THKEY = "vmw_theme";
  var DAYS_W = LANG === "ko" ? "일" : (LANG === "vi" ? " ngày" : " days");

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
  var activeTab = "wage";
  var STATE_VER = 1;

  /* ================= formatting ================= */
  function fmtN(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    var v = Math.round(n), neg = v < 0; v = Math.abs(v);
    var s = v.toLocaleString("en-US").replace(/,/g, ".");
    return (neg ? "−" : "") + s;
  }
  function fmtV(n) {
    if (n === null || n === undefined || !isFinite(n)) return "—";
    return fmtN(n) + " đ";
  }
  function pct(n, d) { if (!isFinite(n)) return "—"; return (n * 100).toFixed(d === undefined ? 1 : d).replace(".", ",") + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function parseNum(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    var s = String(v || "").replace(/[^0-9.\-]/g, "");
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function inFmt(v) { if (v === 0 || v === "0") return "0"; if (!v) return ""; return String(v); }
  function setTxt(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function dmy(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); return m ? (m[3] + "/" + m[2] + "/" + m[1]) : "—"; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function regionById(id) {
    var arr = DATA.regions;
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return arr[0];
  }
  function extraRate(id) {
    if (id === "trained") return 0.07;
    if (id === "heavy") return 0.05;
    if (id === "special") return 0.07;
    return 0;
  }

  /* ================= state ================= */
  var NUM_KEYS = ["wPay", "wDays", "wHours", "iSalary", "cSalary"];
  var STR_KEYS = ["presetId", "wRegion", "wType", "wExtra", "wProv", "iRegion", "iWho", "cRegion"];
  var FIELDS = {
    "w-pay": "wPay", "w-days": "wDays", "w-hours": "wHours", "i-salary": "iSalary"
  };
  var SELECTS = {
    "w-region": "wRegion", "w-type": "wType", "w-extra": "wExtra", "w-prov": "wProv",
    "i-region": "iRegion", "i-who": "iWho"
  };
  var ROSTER_FREE = 5, ROSTER_MAX = 10;

  function copyRoster(arr) {
    var out = [];
    for (var i = 0; i < ROSTER_MAX; i++) {
      var x = (arr && arr[i]) || { n: "", r: "I", s: 0 };
      out.push({ n: String(x.n || ""), r: x.r || "I", s: +x.s || 0 });
    }
    return out;
  }
  function freshState() {
    var d = D.defaults, st = {};
    NUM_KEYS.forEach(function (k) { st[k] = +d[k] || 0; });
    STR_KEYS.forEach(function (k) { st[k] = d[k] === undefined ? "" : d[k]; });
    st.cRoster = copyRoster(d.cRoster);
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
      if (Array.isArray(s.cRoster)) state.cRoster = copyRoster(s.cRoster);
      return true;
    } catch (e) { return false; }
  }
  function saveState() { try { localStorage.setItem(SKEY, JSON.stringify(state)); } catch (e) {} }
  function snapshotState() {
    var st = { v: STATE_VER };
    NUM_KEYS.concat(STR_KEYS).forEach(function (k) { st[k] = state[k]; });
    st.cRoster = copyRoster(state.cRoster);
    return st;
  }

  /* ================= core math ================= */
  function calcWage(st) {
    var rg = regionById(st.wRegion);
    var m27 = rg.m27, h27 = rg.h27, m26 = rg.m26, h26 = rg.h26;
    var days = Math.max(1, Math.round(st.wDays) || 26);
    var hours = Math.max(1, st.wHours || 8);
    var pay = Math.max(0, st.wPay);
    var monthly, hourly;
    if (st.wType === "hour") { hourly = pay; monthly = pay * hours * days; }
    else if (st.wType === "day") { monthly = pay * days; hourly = pay / hours; }
    else if (st.wType === "week") { monthly = pay * 52 / 12; hourly = monthly / (days * hours); }
    else { monthly = pay; hourly = pay / (days * hours); }
    var ex = extraRate(st.wExtra);
    var reqM = m27 * (1 + ex);
    var reqH = h27 * (1 + ex);
    var basisReq, basisNow, unit;
    if (st.wType === "hour") { basisReq = reqH; basisNow = hourly; unit = "đ/h"; }
    else if (st.wType === "day") { basisReq = reqM / days; basisNow = pay; unit = "đ/day"; }
    else if (st.wType === "week") { basisReq = reqM * 12 / 52; basisNow = pay; unit = "đ/wk"; }
    else { basisReq = reqM; basisNow = monthly; unit = "đ/mo"; }
    var gap = basisNow - basisReq;
    var ok = gap >= -0.5;
    var needPct = (!ok && basisReq > 0) ? (-gap / basisReq) : 0;
    var delta = m27 - m26;
    return {
      rg: rg, m27: m27, h27: h27, m26: m26, h26: h26, days: days, hours: hours, pay: pay,
      monthly: monthly, hourly: hourly, ex: ex, reqM: reqM, reqH: reqH,
      basisReq: basisReq, basisNow: basisNow, unit: unit, gap: gap, ok: ok, needPct: needPct,
      delta: delta, incPct: delta / m26, bhtnCap: m27 * DATA.bhtnCapFactor, tcMax: m27 * DATA.tcFactor
    };
  }

  function calcIns(st) {
    var rg = regionById(st.iRegion);
    var m27 = rg.m27, m26 = rg.m26;
    var who = st.iWho || "viet";
    var rates = DATA.rates[who] || DATA.rates.viet;
    var cap = DATA.bhxhCap;
    var capBhtn = m27 * DATA.bhtnCapFactor;
    var sal = Math.max(0, st.iSalary);
    var belowFloor = sal < m27;
    var overCap = sal > cap;
    var overBhtn = sal > capBhtn;
    var base = Math.min(Math.max(sal, m27), cap);
    var baseBhtn = who === "viet" ? Math.min(Math.max(sal, m27), capBhtn) : 0;
    var keys = ["pension", "sick", "oda", "bhyt", "bhtn"];
    var items = [], totalEe = 0, totalEr = 0;
    keys.forEach(function (k) {
      var r = rates[k];
      var b = k === "bhtn" ? baseBhtn : base;
      var ee = b * r.ee, er = b * r.er;
      totalEe += ee; totalEr += er;
      items.push({ key: k, base: b, ree: r.ee, rer: r.er, ee: ee, er: er });
    });
    var kpcd = who === "owner" ? 0 : base * DATA.kpcd;
    var erRate = totalEr / (sal > 0 ? sal : 1);
    var deltaM = m27 - m26;
    var delta = (who === "owner" ? 0.295 : (totalEr / base) + DATA.kpcd) * deltaM;
    return {
      rg: rg, m27: m27, m26: m26, who: who, cap: cap, capBhtn: capBhtn, sal: sal,
      belowFloor: belowFloor, overCap: overCap, overBhtn: overBhtn,
      base: base, baseBhtn: baseBhtn, items: items, totalEe: totalEe, totalEr: totalEr,
      kpcd: kpcd, net: sal - totalEe, cost: sal + totalEr, costKpcd: sal + totalEr + kpcd,
      delta: delta, erPct: totalEr / base, eePct: totalEe / base
    };
  }

  function calcCost(st) {
    var rows = [], sum = { gross: 0, er: 0, kpcd: 0, count: 0, mincost: 0, delta: 0, below: [], capped: 0 };
    for (var i = 0; i < ROSTER_MAX; i++) {
      if (i >= ROSTER_FREE && !pro) break;
      var r = st.cRoster[i] || { n: "", r: "I", s: 0 };
      var rg = regionById(r.r);
      var s = Math.max(0, r.s || 0);
      var active = s > 0;
      var base = active ? Math.min(Math.max(s, rg.m27), DATA.bhxhCap) : 0;
      var er = base * 0.215;
      var kpcd = base * DATA.kpcd;
      var total = s + er + kpcd;
      var row = { i: i, n: r.n || "", r: r.r || "I", s: s, floor: rg.m27, base: base, er: er, kpcd: kpcd, total: total, active: active, below: active && s < rg.m27 };
      rows.push(row);
      if (active) {
        sum.gross += s; sum.er += er; sum.kpcd += kpcd; sum.count += 1;
        sum.mincost += rg.m27 * (1 + 0.215 + DATA.kpcd);
        sum.delta += (rg.m27 - rg.m26) * (0.215 + DATA.kpcd);
        if (s < rg.m27) sum.below.push(row);
        if (s > DATA.bhxhCap) sum.capped += 1;
      }
    }
    sum.totalm = sum.gross + sum.er + sum.kpcd;
    sum.totaly = sum.totalm * 12;
    sum.per = sum.count ? sum.totalm / sum.count : 0;
    sum.pct = sum.gross ? (sum.er + sum.kpcd) / sum.gross : 0;
    return { rows: rows, sum: sum };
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
    $$("#preset-grid .preset-chip").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-preset") === state.presetId);
    });
    var po = $("#prov-out");
    if (po) po.textContent = provLine(state.wProv);
  }

  function provLine(name) {
    if (!name) return "";
    var found = null;
    DATA.provinces.forEach(function (p) { if (p[0] === name) found = p; });
    if (!found) return "";
    var named = found[1], rest = found[2], parts = [];
    ["I", "II", "III", "IV"].forEach(function (rid) {
      if (named[rid] !== undefined) parts.push(t("reg_" + rid) + ": " + named[rid] + t("prov_wards"));
      else if (rid === rest) parts.push(t("reg_" + rid) + ": " + t("g_rest"));
    });
    return name + " — " + parts.join(" · ");
  }

  /* ================= render: tab ① wage ================= */
  function renderWage() {
    var g = calcWage(state);
    setTxt("res-wage-lbl", tf("res_wage_lbl", t("reg_" + g.rg.id)));
    setTxt("res-wage", fmtV(g.m27));
    setTxt("r-w-min27", fmtV(g.m27));
    setTxt("r-w-hour27", fmtV(g.h27));
    setTxt("r-w-min26", fmtV(g.m26));
    setTxt("r-w-hour26", fmtV(g.h26));
    setTxt("r-w-inc", "+" + fmtV(g.delta) + " (+" + pct(g.incPct) + ")");
    setTxt("r-w-req", g.ex > 0 ? (fmtV(g.reqM) + " (+" + Math.round(g.ex * 100) + "%)") : fmtV(g.reqM));
    setTxt("r-w-conv", fmtV(g.monthly));
    setTxt("r-w-convh", fmtV(g.hourly));
    if (g.ok) setTxt("r-w-gap", "+" + fmtV(g.gap));
    else setTxt("r-w-gap", "−" + fmtV(-g.gap) + " (" + pct(g.needPct) + ")");
    if (g.ok) setTxt("r-w-status", tf("status_ok", fmtV(g.gap)));
    else setTxt("r-w-status", tg("status_low", fmtV(-g.gap), pct(g.needPct)));
    var stEl = document.getElementById("r-w-status");
    if (stEl) { stEl.classList.toggle("pos", g.ok); stEl.classList.toggle("neg", !g.ok); }
    setTxt("r-w-bhtncap", fmtV(g.bhtnCap));
    setTxt("r-w-tccap", fmtV(g.tcMax));

    var adv = "";
    if (!g.ok) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(t("adv_w_low")) + "</div>";
    if (g.ex > 0) adv += '<p class="calc-note">' + esc(t("adv_w_extra")) + "</p>";
    adv += '<p class="calc-note">' + esc(tf("adv_w_floor", t("reg_" + g.rg.id))) + "</p>";
    if (state.wType === "hour") adv += '<p class="calc-note">' + esc(t("adv_w_hour")) + "</p>";
    adv += '<p class="calc-note">' + esc(t("adv_w_note")) + "</p>";
    var box = $("#wage-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ② insurance ================= */
  function renderIns() {
    var c = calcIns(state);
    var owner = c.who === "owner";
    setTxt("res-ins-lbl", owner ? t("r_i_total") : t("res_ins_lbl"));
    setTxt("res-ins", fmtV(owner ? c.totalEe : c.totalEr));

    var tb = $("#ins-body");
    if (tb) {
      var h = "";
      c.items.forEach(function (it) {
        var name = t("i_row_" + it.key);
        var eeTxt = it.ree > 0 ? (pct(it.ree, 1).replace(",0%", "%") + " · " + fmtV(it.ee)) : "—";
        var erTxt = it.rer > 0 ? (pct(it.rer, 1).replace(",0%", "%") + " · " + fmtV(it.er)) : "—";
        h += "<tr><td>" + esc(name) + "</td><td class='num'>" + esc(it.key === "bhtn" && c.who !== "viet" ? "—" : fmtV(it.base)) +
          "</td><td class='num'>" + esc(eeTxt) + "</td><td class='num'>" + esc(erTxt) + "</td></tr>";
      });
      h += "<tr><td><strong>" + esc(t("i_row_total")) + "</strong></td><td></td><td class='num'><strong>" +
        esc(pct(c.eePct, 1) + " · " + fmtV(c.totalEe)) + "</strong></td><td class='num'><strong>" +
        esc(pct(c.erPct, 1) + " · " + fmtV(c.totalEr)) + "</strong></td></tr>";
      tb.innerHTML = h;
    }

    var bb = $("#bhtn-body");
    if (bb) {
      var hb = "";
      DATA.regions.forEach(function (rg) {
        hb += "<tr><td>" + esc(t("reg_" + rg.id)) + "</td><td class='num'>" + esc(fmtV(rg.m26 * DATA.bhtnCapFactor)) +
          "</td><td class='num'>" + esc(fmtV(rg.m27 * DATA.bhtnCapFactor)) + "</td><td class='num'>" + esc(fmtV(rg.m27 * DATA.tcFactor)) +
          "</td><td class='num'>" + esc(fmtV(rg.m27)) + "</td></tr>";
      });
      bb.innerHTML = hb;
    }

    setTxt("r-i-base", fmtV(c.base));
    setTxt("r-i-basebhtn", c.who === "viet" ? fmtV(c.baseBhtn) : "—");
    setTxt("r-i-ee", fmtV(c.totalEe));
    setTxt("r-i-er", fmtV(c.totalEr));
    setTxt("r-i-total", fmtV(c.totalEe + c.totalEr));
    setTxt("r-i-net", fmtV(c.net));
    setTxt("r-i-cost", fmtV(c.cost));
    setTxt("r-i-costkpcd", fmtV(c.costKpcd));
    setTxt("r-i-capbhxh", fmtV(c.cap));
    setTxt("r-i-capbhtn", fmtV(c.capBhtn));
    setTxt("r-i-floor", fmtV(c.m27));
    setTxt("r-i-delta", "+" + fmtV(c.delta));

    var adv = "";
    if (c.belowFloor) adv += '<div class="warn-callout" style="margin-top:10px">' + esc(tf("adv_i_floor", fmtV(c.m27))) + "</div>";
    if (c.overCap) adv += '<p class="calc-note">' + esc(tf("adv_i_cap", fmtV(c.capBhtn))) + "</p>";
    if (owner) adv += '<p class="calc-note">' + esc(t("adv_i_owner")) + "</p>";
    else if (c.who === "foreign") adv += '<p class="calc-note">' + esc(t("adv_i_foreign")) + "</p>";
    else {
      adv += '<p class="calc-note">' + esc(t("adv_i_bhtn")) + "</p>";
      adv += '<p class="calc-note">' + esc(t("adv_i_kpcd")) + "</p>";
    }
    adv += '<p class="calc-note">' + esc(t("adv_i_allowance")) + "</p>";
    var box = $("#ins-advice");
    if (box) box.innerHTML = adv;
  }

  /* ================= render: tab ③ employer cost ================= */
  function regionSelectHtml(idx, cur) {
    var h = '<select data-idx="' + idx + '" data-f="r" aria-label="region">';
    DATA.regions.forEach(function (rg) {
      h += '<option value="' + rg.id + '"' + (rg.id === cur ? " selected" : "") + ">" + esc(t("reg_" + rg.id)) + "</option>";
    });
    return h + "</select>";
  }
  function renderRoster() {
    var tb = $("#roster-body");
    if (!tb) return;
    var h = "";
    for (var i = 0; i < ROSTER_MAX; i++) {
      var r = state.cRoster[i];
      var locked = i >= ROSTER_FREE && !pro;
      var rg = regionById(r.r);
      if (locked) {
        h += '<tr class="row-locked" data-lock="1" style="cursor:pointer"><td>' + (i + 1) +
          "</td><td>🔒 Pro</td><td>🔒</td><td class='num'>🔒</td><td class='num'>" + esc(fmtN(rg.m27)) +
          "</td><td class='num'>🔒</td><td class='num'>🔒</td><td class='num'>🔒</td></tr>";
      } else {
        var s = r.s || 0;
        var base = s > 0 ? Math.min(Math.max(s, rg.m27), DATA.bhxhCap) : 0;
        var er = base * 0.215, kpcd = base * DATA.kpcd, total = s + er + kpcd;
        var below = s > 0 && s < rg.m27;
        h += '<tr data-row="' + i + '"><td>' + (i + 1) + "</td>" +
          '<td class="cell-input"><input type="text" data-idx="' + i + '" data-f="n" value="' + esc(r.n) + '" placeholder="' + esc(t("roster_name_ph")) + '" aria-label="name"></td>' +
          '<td class="cell-input">' + regionSelectHtml(i, r.r) + "</td>" +
          '<td class="cell-input"><input type="text" inputmode="numeric" data-idx="' + i + '" data-f="s" value="' + (s > 0 ? esc(String(s)) : "") + '" aria-label="salary"></td>' +
          '<td class="num" data-c="floor"' + (below ? ' style="color:var(--danger);font-weight:700"' : "") + ">" + esc(fmtN(rg.m27)) + "</td>" +
          "<td class='num' data-c=\"er\">" + esc(fmtV(er)) + "</td><td class='num' data-c=\"kpcd\">" + esc(fmtV(kpcd)) +
          "</td><td class='num'><strong data-c=\"total\">" + esc(fmtV(total)) + "</strong></td></tr>";
      }
    }
    tb.innerHTML = h;
    $$("#roster-body tr[data-lock]").forEach(function (tr) { tr.addEventListener("click", openPro); });
  }

  function updateRosterRow(i) {
    var tr = $('#roster-body tr[data-row="' + i + '"]');
    var r = state.cRoster[i];
    if (!tr || !r) return;
    var rg = regionById(r.r);
    var s = Math.max(0, r.s || 0);
    var base = s > 0 ? Math.min(Math.max(s, rg.m27), DATA.bhxhCap) : 0;
    var er = base * 0.215, kpcd = base * DATA.kpcd, total = s + er + kpcd;
    var below = s > 0 && s < rg.m27;
    var fc = tr.querySelector('[data-c="floor"]');
    if (fc) {
      fc.textContent = fmtN(rg.m27);
      fc.style.color = below ? "var(--danger)" : "";
      fc.style.fontWeight = below ? "700" : "";
    }
    var e = tr.querySelector('[data-c="er"]'); if (e) e.textContent = fmtV(er);
    var k = tr.querySelector('[data-c="kpcd"]'); if (k) k.textContent = fmtV(kpcd);
    var t = tr.querySelector('[data-c="total"]'); if (t) t.textContent = fmtV(total);
  }

  function renderCostSummary() {
    var c = calcCost(state);
    var s = c.sum;
    setTxt("res-cost", fmtV(s.totalm));
    setTxt("r-c-gross", fmtV(s.gross));
    setTxt("r-c-er", fmtV(s.er));
    setTxt("r-c-kpcd", fmtV(s.kpcd));
    setTxt("r-c-totalm", fmtV(s.totalm));
    setTxt("r-c-totaly", fmtV(s.totaly));
    setTxt("r-c-per", fmtV(s.per));
    setTxt("r-c-pct", pct(s.pct));
    setTxt("r-c-head", String(s.count));
    setTxt("r-c-mincost", fmtV(s.mincost));
    setTxt("r-c-2026delta", "+" + fmtV(s.delta));
    setTxt("roster-gross", fmtN(s.gross));
    setTxt("roster-er", fmtN(s.er));
    setTxt("roster-kpcd", fmtN(s.kpcd));
    setTxt("roster-total", fmtN(s.totalm));
    var ln = $("#roster-locked-note");
    if (ln) ln.innerHTML = pro ? "" : '<p class="calc-note">' + esc(t("cost_locked")) + "</p>";
    var adv = "";
    if (s.below.length) {
      var names = s.below.map(function (r) { return (r.n || ("#" + (r.i + 1))) + " (" + fmtN(r.s) + " → " + fmtN(r.floor) + ")"; }).join(", ");
      adv += '<div class="warn-callout" style="margin-top:10px">' + esc(tg("adv_c_below", s.below.length, names)) + "</div>";
    }
    if (s.capped > 0) adv += '<p class="calc-note">' + esc(tf("adv_c_cap", s.capped)) + "</p>";
    if (!s.below.length && s.count > 0) adv += '<p class="calc-note">' + esc(t("adv_c_ok")) + "</p>";
    var box = $("#cost-advice");
    if (box) box.innerHTML = adv;
  }

  function renderCost() {
    renderRoster();
    renderCostSummary();
  }

  /* ================= render: tab ④ timeline ================= */
  function renderSched() {
    var d = daysTo("2027-01-01");
    setTxt("res-sched", d === null ? "—" : (d > 0 ? "D-" + d : (d === 0 ? "D-DAY" : "D+" + (-d))));
    DATA.events.forEach(function (ev) {
      var key = ev[0], iso = ev[1];
      setTxt("cd-" + key.slice(3) + "-date", dmy(iso) + " · " + dday(iso));
    });
    setTxt("r-s-effective", "01/01/2027 · " + dday("2027-01-01"));
    setTxt("r-s-inc", "+7,3% – +9,2% (+310.000 – +390.000 đ)");
    setTxt("r-s-bhtncap", fmtV(5700000 * 20) + " → " + fmtV(4040000 * 20));
    setTxt("r-s-capbhxh", fmtV(DATA.bhxhCap));
    setTxt("r-s-fine", "40–60 / 60–100 / 100–150 tr đ");
    setTxt("r-s-regions", "7");
    var box = $("#sched-advice");
    if (box) box.innerHTML = '<p class="calc-note">' + esc(t("adv_s")) + "</p>";
  }

  function renderAll() {
    renderWage();
    renderIns();
    renderCost();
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
        if (Array.isArray(s.cRoster)) state.cRoster = copyRoster(s.cRoster);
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
    return '<div class="p-head"><div><div class="p-brand">VietMinWage</div><div class="p-sub">' + esc(t("pr_footer")) + "</div></div>" +
      '<div class="p-meta"><div>' + esc(t("pr_prepared")) + ": " + new Date().toLocaleDateString("en-GB") + "</div><div>₫ · VND · " + esc(LANG.toUpperCase()) + "</div></div></div>" +
      "<h1>" + esc(title) + "</h1>";
  }
  function pRow(label, val, tot) {
    return "<tr" + (tot ? ' class="p-tot"' : "") + "><td>" + esc(label) + "</td><td class='num'>" + esc(val) + "</td></tr>";
  }
  function printSection(which) {
    var g = calcWage(state), c = calcIns(state), co = calcCost(state);
    var wm = pro ? "" : '<div class="p-wm">' + esc(t("pr_wm")) + "</div>";
    var out = "";
    if (which === "wage" || which === "all") {
      var rows = [
        [t("f_w_region"), t("reg_" + g.rg.id)], [t("f_w_type"), t("opt_wt_" + state.wType)], [t("f_w_pay"), fmtV(g.pay)],
        [t("f_w_days"), String(g.days)], [t("f_w_hours"), String(g.hours)], [t("f_w_extra"), t("opt_we_" + state.wExtra)],
        [t("r_w_min27"), fmtV(g.m27)], [t("r_w_hour27"), fmtV(g.h27)], [t("r_w_min26"), fmtV(g.m26)], [t("r_w_hour26"), fmtV(g.h26)],
        [t("r_w_inc"), "+" + fmtV(g.delta) + " (+" + pct(g.incPct) + ")"], [t("r_w_req"), fmtV(g.reqM)],
        [t("r_w_conv"), fmtV(g.monthly)], [t("r_w_convh"), fmtV(g.hourly)],
        [t("r_w_gap"), g.ok ? ("+" + fmtV(g.gap)) : ("−" + fmtV(-g.gap) + " (" + pct(g.needPct) + ")")],
        [t("r_w_status"), g.ok ? tf("status_ok", fmtV(g.gap)) : tg("status_low", fmtV(-g.gap), pct(g.needPct))],
        [t("r_w_bhtncap"), fmtV(g.bhtnCap)], [t("r_w_tccap"), fmtV(g.tcMax)]
      ];
      var body = "";
      rows.forEach(function (r, i) { body += pRow(r[0], r[1], i === 10 || i === 11 || i === 14 || i === 15); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_wage")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_w_min27")) + "</span><b>" + esc(fmtV(g.m27)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_w_req")) + "</span><b>" + esc(fmtV(g.reqM)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_w_status")) + "</span><b>" + esc(g.ok ? "PASS" : "BELOW") + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "ins" || which === "all") {
      var rows2 = [
        [t("f_i_region"), t("reg_" + c.rg.id)], [t("f_i_who"), t("opt_who_" + c.who)], [t("f_i_salary"), fmtV(c.sal)],
        [t("r_i_base"), fmtV(c.base)], [t("r_i_basebhtn"), c.who === "viet" ? fmtV(c.baseBhtn) : "—"],
        [t("r_i_ee"), fmtV(c.totalEe)], [t("r_i_er"), fmtV(c.totalEr)], [t("r_i_total"), fmtV(c.totalEe + c.totalEr)],
        [t("r_i_net"), fmtV(c.net)], [t("r_i_cost"), fmtV(c.cost)], [t("r_i_costkpcd"), fmtV(c.costKpcd)],
        [t("r_i_capbhxh"), fmtV(c.cap)], [t("r_i_capbhtn"), fmtV(c.capBhtn)], [t("r_i_floor"), fmtV(c.m27)], [t("r_i_delta"), "+" + fmtV(c.delta)]
      ];
      c.items.forEach(function (it) {
        rows2.push([t("i_row_" + it.key), pct(it.ree, 1) + " / " + pct(it.rer, 1) + " · " + fmtV(it.ee) + " / " + fmtV(it.er)]);
      });
      var body2 = "";
      rows2.forEach(function (r, i) { body2 += pRow(r[0], r[1], i === 6 || i === 7 || i === 10); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_ins")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_i_er")) + "</span><b>" + esc(fmtV(c.totalEr)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_i_ee")) + "</span><b>" + esc(fmtV(c.totalEe)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_i_costkpcd")) + "</span><b>" + esc(fmtV(c.costKpcd)) + "</b></div></div>" +
        '<table class="p-table"><tbody>' + body2 + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "cost" || which === "all") {
      var body3 = "";
      co.rows.forEach(function (r) {
        body3 += "<tr><td>" + (r.i + 1) + "</td><td>" + esc(r.n || "—") + "</td><td>" + esc(t("reg_" + r.r)) + "</td><td class='num'>" + esc(fmtN(r.s)) +
          "</td><td class='num'>" + esc(fmtN(r.floor)) + "</td><td class='num'>" + esc(fmtN(r.er)) + "</td><td class='num'>" + esc(fmtN(r.kpcd)) +
          "</td><td class='num'>" + esc(fmtN(r.total)) + "</td></tr>";
      });
      var rows3 = [
        [t("r_c_gross"), fmtV(co.sum.gross)], [t("r_c_er"), fmtV(co.sum.er)], [t("r_c_kpcd"), fmtV(co.sum.kpcd)],
        [t("r_c_totalm"), fmtV(co.sum.totalm)], [t("r_c_totaly"), fmtV(co.sum.totaly)], [t("r_c_per"), fmtV(co.sum.per)],
        [t("r_c_pct"), pct(co.sum.pct)], [t("r_c_head"), String(co.sum.count)],
        [t("r_c_mincost"), fmtV(co.sum.mincost)], [t("r_c_2026delta"), "+" + fmtV(co.sum.delta)]
      ];
      var body3b = "";
      rows3.forEach(function (r, i) { body3b += pRow(r[0], r[1], i === 3 || i === 4); });
      out += '<div class="p-sheet">' + sheetHead(t("pr_cost")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_c_totalm")) + "</span><b>" + esc(fmtV(co.sum.totalm)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_c_totaly")) + "</span><b>" + esc(fmtV(co.sum.totaly)) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_c_head")) + "</span><b>" + esc(String(co.sum.count)) + "</b></div></div>" +
        '<table class="p-table"><thead><tr>' + t("roster_head").map(function (hh) { return "<th>" + esc(hh) + "</th>"; }).join("") + "</tr></thead><tbody>" + body3 + "</tbody></table>" +
        '<table class="p-table"><tbody>' + body3b + "</tbody></table>" +
        '<p class="p-note">' + esc(t("footer_disclaimer")) + "</p>" + wm + "</div>";
    }
    if (which === "sched" || which === "all") {
      var body4 = "";
      DATA.events.forEach(function (ev) { body4 += pRow(dmy(ev[1]) + " · " + dday(ev[1]), t(ev[0]), false); });
      var ch = "";
      t("chkdl_items").forEach(function (s, i) { ch += "<tr><td>" + (i + 1) + "</td><td>" + esc(s) + "</td></tr>"; });
      out += '<div class="p-sheet">' + sheetHead(t("pr_sched")) +
        '<div class="p-totals"><div class="p-box"><span>' + esc(t("r_s_effective")) + "</span><b>" + esc("01/01/2027 · " + dday("2027-01-01")) + "</b></div>" +
        '<div class="p-box"><span>' + esc(t("r_s_bhtncap")) + "</span><b>" + esc(fmtV(5700000 * 20) + " → " + fmtV(4040000 * 20)) + "</b></div></div>" +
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
    var g = calcWage(state), c = calcIns(state), co = calcCost(state);
    var summary = [
      ["VietMinWage — Vietnam 2027 minimum wage, BHXH/BHYT/BHTN & employer cost"],
      [t("pr_prepared"), new Date().toLocaleDateString("en-GB")],
      ["== Tab 1: 2027 minimum wage =="],
      [t("f_w_region"), t("reg_" + g.rg.id)], [t("f_w_pay"), [g.pay, "n"]], [t("r_w_min27"), [g.m27, "n"]], [t("r_w_hour27"), [g.h27, "n"]],
      [t("r_w_req"), [Math.round(g.reqM), "n"]], [t("r_w_conv"), [Math.round(g.monthly), "n"]], [t("r_w_convh"), [Math.round(g.hourly), "n"]],
      [t("r_w_gap"), [Math.round(g.gap), "n"]], [t("r_w_status"), g.ok ? "PASS" : "BELOW"],
      ["== Tab 2: insurance =="],
      [t("f_i_region"), t("reg_" + c.rg.id)], [t("f_i_who"), t("opt_who_" + c.who)], [t("f_i_salary"), [c.sal, "n"]],
      [t("r_i_base"), [Math.round(c.base), "n"]], [t("r_i_basebhtn"), [Math.round(c.baseBhtn), "n"]],
      [t("r_i_ee"), [Math.round(c.totalEe), "n"]], [t("r_i_er"), [Math.round(c.totalEr), "n"]],
      [t("r_i_total"), [Math.round(c.totalEe + c.totalEr), "n"]], [t("r_i_net"), [Math.round(c.net), "n"]],
      [t("r_i_cost"), [Math.round(c.cost), "n"]], [t("r_i_costkpcd"), [Math.round(c.costKpcd), "n"]],
      [t("r_i_capbhxh"), [c.cap, "n"]], [t("r_i_capbhtn"), [c.capBhtn, "n"]],
      ["== Tab 3: employer cost =="],
      [t("r_c_gross"), [Math.round(co.sum.gross), "n"]], [t("r_c_er"), [Math.round(co.sum.er), "n"]],
      [t("r_c_kpcd"), [Math.round(co.sum.kpcd), "n"]], [t("r_c_totalm"), [Math.round(co.sum.totalm), "n"]],
      [t("r_c_totaly"), [Math.round(co.sum.totaly), "n"]], [t("r_c_per"), [Math.round(co.sum.per), "n"]],
      [t("r_c_pct"), [Math.round(co.sum.pct * 1000) / 10, "n"]], [t("r_c_head"), [co.sum.count, "n"]]
    ];
    var wrows = [
      ["VietMinWage — " + t("pr_wage")],
      [t("f_w_region"), t("reg_" + g.rg.id)], [t("f_w_type"), t("opt_wt_" + state.wType)], [t("f_w_pay"), [g.pay, "n"]],
      [t("f_w_days"), [g.days, "n"]], [t("f_w_hours"), [g.hours, "n"]], [t("f_w_extra"), t("opt_we_" + state.wExtra)],
      [t("r_w_min27"), [g.m27, "n"]], [t("r_w_hour27"), [g.h27, "n"]], [t("r_w_min26"), [g.m26, "n"]], [t("r_w_hour26"), [g.h26, "n"]],
      [t("r_w_inc"), [g.delta, "n"], g.incPct * 100], [t("r_w_req"), [Math.round(g.reqM), "n"]],
      [t("r_w_conv"), [Math.round(g.monthly), "n"]], [t("r_w_convh"), [Math.round(g.hourly), "n"]],
      [t("r_w_gap"), [Math.round(g.gap), "n"]], [t("r_w_status"), g.ok ? "PASS" : "BELOW"],
      [t("r_w_bhtncap"), [g.bhtnCap, "n"]], [t("r_w_tccap"), [Math.round(g.tcMax), "n"]],
      [], [t("wage_table_title")], t("wage_head")
    ];
    DATA.regions.forEach(function (rg) {
      wrows.push([t("reg_" + rg.id), rg.m26, rg.m27, rg.m27 - rg.m26, rg.h26, rg.h27, rg.m27 * DATA.bhtnCapFactor]);
    });
    var irows = [
      ["VietMinWage — " + t("pr_ins")],
      [t("f_i_region"), t("reg_" + c.rg.id)], [t("f_i_who"), t("opt_who_" + c.who)], [t("f_i_salary"), [c.sal, "n"]],
      [t("r_i_base"), [Math.round(c.base), "n"]], [t("r_i_basebhtn"), [Math.round(c.baseBhtn), "n"]],
      [t("i_row_pension"), c.items[0].ree, c.items[0].rer, Math.round(c.items[0].ee), Math.round(c.items[0].er)],
      [t("i_row_sick"), c.items[1].ree, c.items[1].rer, Math.round(c.items[1].ee), Math.round(c.items[1].er)],
      [t("i_row_oda"), c.items[2].ree, c.items[2].rer, Math.round(c.items[2].ee), Math.round(c.items[2].er)],
      [t("i_row_bhyt"), c.items[3].ree, c.items[3].rer, Math.round(c.items[3].ee), Math.round(c.items[3].er)],
      [t("i_row_bhtn"), c.items[4].ree, c.items[4].rer, Math.round(c.items[4].ee), Math.round(c.items[4].er)],
      [t("i_row_total"), Math.round(c.eePct * 1000) / 1000, Math.round(c.erPct * 1000) / 1000, Math.round(c.totalEe), Math.round(c.totalEr)],
      [t("r_i_total"), [Math.round(c.totalEe + c.totalEr), "n"]], [t("r_i_net"), [Math.round(c.net), "n"]],
      [t("r_i_cost"), [Math.round(c.cost), "n"]], [t("r_i_costkpcd"), [Math.round(c.costKpcd), "n"]],
      [t("r_i_capbhxh"), [c.cap, "n"]], [t("r_i_capbhtn"), [c.capBhtn, "n"]], [t("r_i_floor"), [c.m27, "n"]], [t("r_i_delta"), [Math.round(c.delta), "n"]],
      [], [t("bhtn_title")], t("bhtn_head")
    ];
    DATA.regions.forEach(function (rg) {
      irows.push([t("reg_" + rg.id), rg.m26 * DATA.bhtnCapFactor, rg.m27 * DATA.bhtnCapFactor, rg.m27 * DATA.tcFactor, rg.m27]);
    });
    irows.push([]);
    irows.push([t("allow_title")]);
    t("allow_items").forEach(function (a, i) { irows.push([i + 1, a]); });

    var crows = [["VietMinWage — " + t("pr_cost")], t("roster_head")];
    co.rows.forEach(function (r) {
      crows.push([r.i + 1, r.n, t("reg_" + r.r), Math.round(r.s), r.floor, Math.round(r.er), Math.round(r.kpcd), Math.round(r.total)]);
    });
    crows.push([]);
    crows.push([t("r_c_gross"), Math.round(co.sum.gross)]); crows.push([t("r_c_er"), Math.round(co.sum.er)]);
    crows.push([t("r_c_kpcd"), Math.round(co.sum.kpcd)]); crows.push([t("r_c_totalm"), Math.round(co.sum.totalm)]);
    crows.push([t("r_c_totaly"), Math.round(co.sum.totaly)]); crows.push([t("r_c_per"), Math.round(co.sum.per)]);
    crows.push([t("r_c_pct"), Math.round(co.sum.pct * 1000) / 10]); crows.push([t("r_c_head"), co.sum.count]);
    crows.push([t("r_c_mincost"), Math.round(co.sum.mincost)]); crows.push([t("r_c_2026delta"), Math.round(co.sum.delta)]);
    crows.push([]); crows.push([t("adv_c_note")]);

    var rrows = [["VietMinWage — 2026 → 2027 region table (NĐ 399/2026/NĐ-CP)"], t("wage_head")];
    DATA.regions.forEach(function (rg) {
      rrows.push([t("reg_" + rg.id), rg.m26, rg.m27, rg.m27 - rg.m26, rg.h26, rg.h27, rg.m27 * DATA.bhtnCapFactor]);
    });
    rrows.push([]);
    rrows.push(["#", "Tỉnh, thành phố", "I", "II", "III", "IV"]);
    DATA.provinces.forEach(function (p, idx) {
      var named = p[1], rest = p[2], cells = [];
      ["I", "II", "III", "IV"].forEach(function (rid) {
        if (named[rid] !== undefined) cells.push(named[rid]);
        else if (rid === rest) cells.push(t("g_rest"));
        else cells.push("–");
      });
      rrows.push([idx + 1, p[0], cells[0], cells[1], cells[2], cells[3]]);
    });

    var inputs = [["Input", "Value"]];
    NUM_KEYS.forEach(function (k) { inputs.push([k, [state[k], "n"]]); });
    STR_KEYS.forEach(function (k) { inputs.push([k, String(state[k])]); });
    state.cRoster.forEach(function (r, i) { inputs.push(["roster_" + (i + 1), r.n + " | " + r.r + " | " + r.s]); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      sheet("Summary", summary) + sheet("Wage_Check", wrows) + sheet("Insurance", irows) +
      sheet("Labor_Cost", crows) + sheet("Region_Table", rrows) + sheet("Inputs", inputs) +
      "</Workbook>";
    var blob = new Blob(["\ufeff" + xml], { type: "application/vnd.ms-excel;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "VietMinWage_" + LANG + ".xls";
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
    var g = calcWage(state), c = calcIns(state), co = calcCost(state);
    var lines = [];
    lines.push("VietMinWage — " + new Date().toLocaleDateString("en-GB"));
    lines.push(t("f_w_region") + ": " + t("reg_" + g.rg.id) + " · " + t("r_w_min27") + ": " + fmtV(g.m27) + " · " + t("r_w_hour27") + ": " + fmtV(g.h27));
    lines.push(t("r_w_conv") + ": " + fmtV(g.monthly) + " · " + t("r_w_convh") + ": " + fmtV(g.hourly));
    lines.push(t("r_w_req") + ": " + fmtV(g.reqM) + " · " + t("r_w_gap") + ": " + (g.ok ? "+" : "−") + fmtV(Math.abs(g.gap)));
    lines.push(t("r_w_status") + ": " + (g.ok ? tf("status_ok", fmtV(g.gap)) : tg("status_low", fmtV(-g.gap), pct(g.needPct))));
    lines.push(t("r_w_bhtncap") + ": " + fmtV(g.bhtnCap) + " · " + t("r_w_tccap") + ": " + fmtV(g.tcMax));
    lines.push(t("res_ins_lbl") + ": " + fmtV(c.totalEr) + " · " + t("r_i_ee") + ": " + fmtV(c.totalEe) + " · " + t("r_i_costkpcd") + ": " + fmtV(c.costKpcd));
    lines.push(t("res_cost_lbl") + ": " + fmtV(co.sum.totalm) + " · " + t("r_c_totaly") + ": " + fmtV(co.sum.totaly) + " · " + t("r_c_head") + ": " + co.sum.count);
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
        if (id === "w-days") v = clamp(Math.round(v), 1, 31);
        else if (id === "w-hours") v = clamp(v, 1, 24);
        else if (id === "w-pay" || id === "i-salary") v = Math.max(0, v);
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
        state[SELECTS[id]] = el.value; saveState();
        if (id === "w-prov") { var po = $("#prov-out"); if (po) po.textContent = provLine(el.value); return; }
        renderAll();
      });
    });
    // roster delegation
    var rb = $("#roster-body");
    if (rb) {
      rb.addEventListener("input", function (e) {
        var el = e.target;
        if (!el || !el.getAttribute) return;
        var idx = +el.getAttribute("data-idx"), f = el.getAttribute("data-f");
        if (isNaN(idx) || !f) return;
        if (f === "n") state.cRoster[idx].n = el.value;
        else if (f === "s") state.cRoster[idx].s = Math.max(0, parseNum(el.value));
        else if (f === "r") state.cRoster[idx].r = el.value;
        saveState(); updateRosterRow(idx); renderCostSummary();
      });
      rb.addEventListener("change", function (e) {
        var el = e.target;
        if (!el || !el.getAttribute) return;
        var idx = +el.getAttribute("data-idx"), f = el.getAttribute("data-f");
        if (isNaN(idx) || f !== "r") return;
        state.cRoster[idx].r = el.value;
        saveState(); updateRosterRow(idx); renderCostSummary();
      });
    }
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
      var g = calcWage(state), co = calcCost(state);
      var arr = getScenarios();
      arr.unshift({ name: name, meta: fmtV(g.m27) + " · " + fmtV(co.sum.totalm) + " · " + t("r_w_status") + " " + (g.ok ? "PASS" : "BELOW"), state: snapshotState(), at: Date.now() });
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
