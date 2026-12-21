/* ==========================================================================
   MultiViralGen — app.js
   1 topic → 6 channels: 30 hook formulas · 15/30/45/60s scripts · captions
   · repurpose pack · 7-day plan · Pro license (Gumroad) · PDF / Excel
   ========================================================================== */
(function () {
  "use strict";

  var CONFIG = window.MVG_CONFIG || {};
  var I18N = window.MVG_I18N || {};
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
  var PRO_STORE = "mvg_pro_v1";
  var DRAFT_STORE = "mvg_draft_v1";
  var TPL_STORE = "mvg_projects_v1";
  var SITE_HOST = String(CONFIG.siteUrl || "").replace(/^https?:\/\//, "").replace(/\/$/, "");

  var LEN_PLAN = {
    15: [["hook", 0, 3], ["problem", 3, 6], ["value", 6, 10, 1], ["cta", 10, 15]],
    30: [["hook", 0, 3], ["problem", 3, 7], ["value", 7, 13, 1], ["value", 13, 19, 2], ["proof", 19, 24], ["cta", 24, 30]],
    45: [["hook", 0, 3], ["problem", 3, 8], ["value", 8, 15, 1], ["value", 15, 22, 2], ["value", 22, 32, 3], ["proof", 32, 38], ["cta", 38, 45]],
    60: [["hook", 0, 4], ["problem", 4, 10], ["value", 10, 18, 1], ["value", 18, 27, 2], ["value", 27, 37, 3], ["proof", 37, 47], ["cta", 47, 60]]
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function escXml(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function setVal(id, v) { var el = document.getElementById(id); if (el) el.value = v == null ? "" : String(v); }
  function setText(id, v) { var el = document.getElementById(id); if (el) el.textContent = v; }
  function nowDate() {
    var d = new Date();
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function nowISO() { return new Date().toISOString(); }
  function hasBatchim(str) {
    str = String(str).trim();
    if (!str) return null;
    var c = str.charCodeAt(str.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return null;
    return ((c - 0xAC00) % 28) !== 0;
  }
  var JOSA_PAIRS = [["이", "가"], ["은", "는"], ["을", "를"], ["이란", "란"], ["과", "와"]];
  function josa(word, post) {
    var b = hasBatchim(word);
    if (b === null) return post;
    for (var i = 0; i < JOSA_PAIRS.length; i++) {
      var pr = JOSA_PAIRS[i];
      if (post === pr[0] || post === pr[1]) return b ? pr[0] : pr[1];
    }
    return post;
  }
  function fill(tpl, s) {
    return String(tpl == null ? "" : tpl).replace(/\{(\w+)\}(이란|이|은|을|를|과|와)?/g, function (m, k, post) {
      var v = s && s[k] != null ? String(s[k]) : "";
      if (post) v += josa(v, post);
      return v;
    });
  }
  function slugify(str) {
    var s = String(str || "");
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
    s = s.replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
    return s.slice(0, 16);
  }
  function truncate(str, n) { str = String(str || ""); return str.length > n ? str.slice(0, n - 1) + "…" : str; }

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
      try { localStorage.setItem("mvg_theme", next); } catch (e) {}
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
      if (document.getElementById("tpl-modal")) { if (!requirePro(function () { renderTemplates(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); })) return; }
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
    $$("[data-pro-hide]").forEach(function (el) { el.hidden = active; });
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

  /* ====================================================================== GENERATOR (index page only) */
  var app = $("#app");
  if (PAGE !== "index" || !app) return;

  var selectedHook = null; // formula index 0..29 chosen by the user (null = auto top-ranked)
  var activeTab = "generate";

  function readState() {
    return {
      topic: val("in-topic").trim(),
      audience: val("in-audience").trim(),
      benefit: val("in-benefit").trim(),
      proof: val("in-proof").trim(),
      points: val("in-points").split("\n").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 3),
      platform: val("in-platform") || "tiktok",
      goal: val("in-goal") || "follow",
      tone: val("in-tone") || "friendly",
      length: parseInt(val("in-length") || "30", 10) || 30,
      langSel: val("in-lang") || LANG,
      hookIdx: selectedHook
    };
  }

  function writeState(s) {
    if (!s || typeof s !== "object") return;
    setVal("in-topic", s.topic || "");
    setVal("in-audience", s.audience || "");
    setVal("in-benefit", s.benefit || "");
    setVal("in-proof", s.proof || "");
    setVal("in-points", (s.points || []).join("\n"));
    if (s.platform) setVal("in-platform", s.platform);
    if (s.goal) setVal("in-goal", s.goal);
    if (s.tone) setVal("in-tone", s.tone);
    if (s.length) setVal("in-length", String(s.length));
    var langSel = s.langSel || LANG;
    if (!Pro.isActive() && langSel !== LANG) langSel = LANG;
    setVal("in-lang", langSel);
    selectedHook = (s.hookIdx != null && s.hookIdx !== "") ? Number(s.hookIdx) : null;
  }

  function outLangs(s) {
    var sel = s.langSel;
    if (sel === "all") return Pro.isActive() ? ["en", "ko", "vi"] : [LANG];
    if (sel !== LANG && !Pro.isActive()) return [LANG];
    return I18N[sel] ? [sel] : [LANG];
  }

  function slotsFor(d, s, opts) {
    opts = opts || {};
    var T = s.topic || d.fallback.T;
    var A = s.audience || d.fallback.A;
    var B = s.benefit || d.fallback.B;
    var P = s.proof || d.fallback.P;
    var slug = slugify(s.topic) || "content";
    var base = { T: T, A: A, B: B, P: P, sec: s.length, slug: slug, N: opts.n != null ? opts.n : 3 };
    base.cta = fill(d.goal_cta[s.goal] || d.goal_cta.follow, base);
    base.cta_short = fill(d.goal_cta_short[s.goal] || d.goal_cta_short.follow, base);
    base.q = fill(d.q_line, base);
    base.cta_os = d.cta_os[s.goal] || d.cta_os.follow;
    // value beats
    var vals = [];
    var proofsVo, proofsShort;
    for (var i = 0; i < 3; i++) {
      if (s.points[i]) vals.push({ vo: s.points[i], short: s.points[i] });
      else vals.push({ vo: fill(d.beat_vo["v" + (i + 1)], base), short: fill(d.beat_short["v" + (i + 1)], base) });
    }
    if (s.proof) {
      proofsVo = fill(d.beat_vo.proof_tpl, base);
      proofsShort = fill(d.beat_short.proof_tpl, base);
    } else {
      proofsVo = d.beat_vo.proof_fb;
      proofsShort = d.beat_short.proof_fb;
    }
    base.v1 = vals[0].short; base.v2 = vals[1].short; base.v3 = vals[2].short;
    base.proof_short = proofsShort;
    base.problem = fill(d.beat_vo.problem, base);
    base.problem_short = fill(d.beat_short.problem, base);
    return { slots: base, vals: vals, proofVo: proofsVo, proofShort: proofsShort, tags: "" };
  }

  function hookText(d, idx, s) {
    var h = d.hooks[idx];
    var sl = slotsFor(d, s, { n: h.n || 3 });
    return fill(h.tpl, sl.slots);
  }

  function rankHooks(d, s) {
    var pref = (d.tone_pref && d.tone_pref[s.tone]) || [];
    var arr = d.hooks.map(function (h, i) {
      return { idx: i, strength: h.strength, pref: pref.indexOf(i) >= 0 ? 1 : 0, text: hookText(d, i, s) };
    });
    arr.sort(function (a, b) { return (b.pref - a.pref) || (b.strength - a.strength) || (a.idx - b.idx); });
    return arr;
  }

  function computeScore(d, s, chosenIdx) {
    var st = d.hooks[chosenIdx].strength;
    var hookScore = st * 6; // max 30
    var inputScore = (s.benefit ? 15 : 0) + (s.proof ? 15 : 0); // max 30
    var pointsScore = Math.min(3, s.points.length) * 5; // max 15
    var nums = /\d/.test([s.benefit, s.proof].concat(s.points).join(" ")) ? 10 : 0;
    var goalScore = 5;
    var lenScore = s.length <= 60 ? 10 : 0;
    var total = Math.max(0, Math.min(100, hookScore + inputScore + pointsScore + nums + goalScore + lenScore));
    var tips = [];
    if (!s.proof) tips.push(d.tips.proof);
    if (!s.benefit) tips.push(d.tips.benefit);
    if (s.points.length < 1) tips.push(d.tips.points);
    if (!nums) tips.push(d.tips.numbers);
    if (st < 4) tips.push(d.tips.hook);
    return {
      total: total, tips: tips.slice(0, 3),
      rows: [
        [d.score.rows.hook, hookScore, 30],
        [d.score.rows.input, inputScore, 30],
        [d.score.rows.points, pointsScore, 15],
        [d.score.rows.numbers, nums, 10],
        [d.score.rows.goal, goalScore, 5],
        [d.score.rows.length, lenScore, 10]
      ]
    };
  }

  function buildBeats(d, s, sl, hookTxt) {
    var plan = LEN_PLAN[s.length] || LEN_PLAN[30];
    return plan.map(function (b) {
      var key = b[0], start = b[1], end = b[2];
      var out = { key: key, label: "", time: start + "–" + end + "s", vo: "", os: "", broll: "" };
      if (key === "hook") {
        out.label = d.beat_labels.hook;
        out.vo = hookTxt;
        out.os = truncate(String(sl.slots.T).toUpperCase(), 30);
        out.broll = d.beat_broll.hook;
      } else if (key === "problem") {
        out.label = d.beat_labels.problem;
        out.vo = sl.slots.problem;
        out.os = d.beat_os.problem;
        out.broll = d.beat_broll.problem;
      } else if (key === "value") {
        var vi = b[3];
        out.label = d.beat_labels.value.replace("{i}", String(vi));
        out.vo = sl.vals[vi - 1].vo;
        out.os = d.beat_os.value.replace("{i}", String(vi));
        out.broll = d.beat_broll.value;
      } else if (key === "proof") {
        out.label = d.beat_labels.proof;
        out.vo = sl.proofVo;
        out.os = d.beat_os.proof;
        out.broll = d.beat_broll.proof;
      } else if (key === "cta") {
        out.label = d.beat_labels.cta;
        out.vo = sl.slots.cta;
        out.os = fill(d.beat_os.cta, { cta_os: sl.slots.cta_os });
        out.broll = d.beat_broll.cta;
      }
      return out;
    });
  }

  function buildPack(lang, s, rankedIdx) {
    var d = I18N[lang] || I18N[LANG];
    var sl = slotsFor(d, s);
    var rk = (lang === LANG && rankedIdx) ? rankedIdx : rankHooks(d, s);
    var chosen = (s.hookIdx != null) ? s.hookIdx : rk[0].idx;
    var hookTxt = hookText(d, chosen, s);
    sl.slots.hook = hookTxt;
    sl.slots.cta = fill(d.goal_cta[s.goal] || d.goal_cta.follow, sl.slots);
    sl.slots.cta_short = fill(d.goal_cta_short[s.goal] || d.goal_cta_short.follow, sl.slots);
    sl.slots.q = fill(d.q_line, sl.slots);
    var capDef = d.captions[s.platform] || d.captions.tiktok;
    var tagList = (capDef.tags || []).concat(["#" + sl.slots.slug]);
    var seen = {}, uniq = [];
    tagList.forEach(function (x) { if (!seen[x]) { seen[x] = 1; uniq.push(x); } });
    sl.slots.tags = uniq.join(" ");
    var caption = fill(capDef.tmpl, sl.slots);
    var desc = capDef.desc ? fill(capDef.desc, sl.slots) : "";
    var beats = buildBeats(d, s, sl, hookTxt);
    var titles = d.titles.map(function (t) { return fill(t, sl.slots); });
    var repurpose = {
      threads: fill(d.repurpose.threads, sl.slots),
      x: fill(d.repurpose.x, sl.slots),
      facebook: fill(d.repurpose.facebook, sl.slots),
      email_subject: fill(d.repurpose.email.subject, sl.slots),
      email_body: fill(d.repurpose.email.tmpl, sl.slots),
      blog_h1: fill(d.repurpose.blog.h1, sl.slots),
      blog_outline: d.repurpose.blog.outline.map(function (x) { return fill(x, sl.slots); })
    };
    var plan = d.plan7.map(function (p, i) {
      var h = d.hooks[p.hook_idx];
      var psl = slotsFor(d, s, { n: h.n || 3 });
      return {
        d: i + 1, pillar: p.pillar, format: p.format, platform: p.platform,
        platformName: UI["pf_" + p.platform] || p.platform,
        goalName: UI["goal_" + p.cta] || p.cta,
        hookType: h.type, hook: fill(h.tpl, psl.slots), note: p.note
      };
    });
    var score = computeScore(d, s, chosen);
    return {
      lang: lang, slots: sl.slots, ranked: rk, chosen: chosen, hookText: hookTxt, beats: beats,
      caption: caption, captionDesc: desc, tags: sl.slots.tags, titles: titles, repurpose: repurpose,
      plan: plan, score: score, platformName: UI["pf_" + s.platform] || s.platform,
      platformNote: d.platform_note[s.platform] || ""
    };
  }

  var currentPacks = [];

  function renderScore(pack) {
    var sc = pack.score;
    setText("score-num", String(sc.total));
    setText("score-sec", String(parseInt(val("in-length") || "30", 10)) + "s");
    setText("score-plat", pack.platformName);
    setText("score-label", UI.score_label || "Viral score");
    setText("sec-label", UI.sec_label || "Length");
    var tipsEl = $("#score-tips");
    if (tipsEl) {
      tipsEl.innerHTML = sc.tips.map(function (tp) { return "<li>" + esc(tp) + "</li>"; }).join("");
    }
    var rowsEl = $("#score-rows");
    if (rowsEl) {
      rowsEl.innerHTML = sc.rows.map(function (r) {
        return "<tr><td>" + esc(r[0]) + "</td><td class=\"num\"><b>" + r[1] + "</b> / " + r[2] + "</td></tr>";
      }).join("");
    }
  }

  function renderGenerator(packs) {
    var main = packs[0];
    var DL = I18N[main.lang] || D;
    renderScore(main);

    // hook options
    var hEl = $("#hook-options");
    if (hEl) {
      var limit = Pro.isActive() ? 10 : 5;
      var opts = main.ranked.slice(0, limit);
      hEl.innerHTML = opts.map(function (o) {
        var sel = o.idx === main.chosen ? " selected" : "";
        return '<button type="button" class="hook-opt' + sel + '" data-hook-idx="' + o.idx + '">' +
          '<span class="hook-stars">' + "★".repeat(o.strength) + '</span>' +
          '<span class="hook-txt">' + esc(o.text) + "</span>" +
          '<span class="hook-type">' + esc(DL.hooks[o.idx].type) + "</span>" +
          "</button>";
      }).join("");
    }

    // script beats
    var bEl = $("#script-beats");
    if (bEl) {
      bEl.innerHTML = packs.map(function (p) {
        var head = packs.length > 1 ? '<div class="lang-tag">' + esc(langName(p.lang)) + "</div>" : "";
        return head + p.beats.map(function (b) {
          return '<div class="beat">' +
            '<div class="beat-head"><span class="beat-label">' + esc(b.label) + '</span><span class="beat-time">' + esc(b.time) + "</span></div>" +
            '<div class="beat-row"><span class="beat-k">VO</span><p>' + esc(b.vo) + "</p></div>" +
            '<div class="beat-row"><span class="beat-k">' + (p.lang === "ko" ? "자막" : p.lang === "vi" ? "Chữ" : "TEXT") + "</span><p>" + esc(b.os) + "</p></div>" +
            '<div class="beat-row"><span class="beat-k">B-roll</span><p>' + esc(b.broll) + "</p></div>" +
            "</div>";
        }).join("");
      }).join("");
    }

    // caption
    setText("caption-platform", main.platformName);
    var noteEl = $("#platform-note");
    if (noteEl) noteEl.textContent = main.platformNote;
    var cEl = $("#caption-box");
    if (cEl) {
      cEl.innerHTML = packs.map(function (p) {
        var head = packs.length > 1 ? '<div class="lang-tag">' + esc(langName(p.lang)) + "</div>" : "";
        var cap = p.caption;
        var extra = "";
        if (p.captionDesc) extra += '<div class="cap-row"><span class="beat-k">Description</span><p>' + esc(p.captionDesc) + "</p></div>";
        extra += '<div class="cap-row"><span class="beat-k">' + esc(UI.out_hashtags || "Hashtags") + "</span><p>" + esc(p.tags) + "</p></div>";
        if (val("in-platform") === "x") {
          var len = cap.length;
          extra += '<div class="cap-row"><span class="beat-k">X</span><p>' + len + " " + esc(UI.char_unit || "characters") +
            (len > 280 ? ' · <b class="warn-txt">' + esc(UI.x_long || "") + "</b>" : "") + "</p></div>";
        }
        return head + '<pre class="cap-pre">' + esc(cap) + "</pre>" + extra;
      }).join("");
    }

    // titles
    var tEl = $("#title-options");
    if (tEl) {
      tEl.innerHTML = packs.map(function (p) {
        var head = packs.length > 1 ? '<li class="lang-tag">' + esc(langName(p.lang)) + "</li>" : "";
        return head + p.titles.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("");
      }).join("");
    }
  }

  function langName(code) { return { en: "English", ko: "한국어", vi: "Tiếng Việt" }[code] || code; }

  function renderHookBank() {
    var el = $("#hook-bank");
    if (!el) return;
    var s = readState();
    var d = D;
    var sl = slotsFor(d, s);
    var all = d.hooks.map(function (h, i) {
      var psl = slotsFor(d, s, { n: h.n || 3 });
      return { i: i, type: h.type, text: fill(h.tpl, psl.slots), strength: h.strength };
    });
    if (Pro.isActive()) {
      el.innerHTML = all.map(function (h) {
        return '<div class="hook-card"><div class="hook-card-head"><span class="hook-num">' + (h.i + 1) + '</span><span class="hook-type">' + esc(h.type) + '</span><span class="hook-stars">' + "★".repeat(h.strength) + "</span></div><p>" + esc(h.text) + "</p></div>";
      }).join("");
    } else {
      el.innerHTML = all.slice(0, 6).map(function (h) {
        return '<div class="hook-card"><div class="hook-card-head"><span class="hook-num">' + (h.i + 1) + '</span><span class="hook-type">' + esc(h.type) + '</span><span class="hook-stars">' + "★".repeat(h.strength) + "</span></div><p>" + esc(h.text) + "</p></div>";
      }).join("") + '<div class="lock-box"><strong>🔒 ' + esc(UI.hooks_locked_title || "24 more hook formulas are in Pro") + "</strong><p>" + esc(UI.hooks_locked_text || "") +
        '</p><button type="button" class="btn btn-accent btn-sm" data-open-pro>★ Pro</button></div>';
    }
  }

  function renderRepurpose(packs) {
    var el = $("#rp-out");
    if (!el) return;
    var pro = Pro.isActive();
    var html = "";
    packs.forEach(function (p) {
      var head = packs.length > 1 ? '<div class="lang-tag">' + esc(langName(p.lang)) + "</div>" : "";
      html += head;
      html += '<div class="rp-card"><h4>' + esc(UI.rp_threads || "Threads post") + '</h4><pre class="cap-pre">' + esc(p.repurpose.threads) + "</pre></div>";
      html += '<div class="rp-card"><h4>' + esc(UI.rp_x || "X post") + ' <span class="pill pill-light">' + p.repurpose.x.length + " " + esc(UI.char_unit || "characters") + "</span></h4><pre class=\"cap-pre\">" + esc(p.repurpose.x) + "</pre></div>";
      if (pro) {
        html += '<div class="rp-card"><h4>' + esc(UI.rp_facebook || "Facebook post") + '</h4><pre class="cap-pre">' + esc(p.repurpose.facebook) + "</pre></div>";
        html += '<div class="rp-card"><h4>' + esc(UI.rp_email || "Email teaser") + '</h4><div class="cap-row"><span class="beat-k">' + esc(UI.rp_email_subject || "Subject") + "</span><p><b>" + esc(p.repurpose.email_subject) + "</b></p></div><pre class=\"cap-pre\">" + esc(p.repurpose.email_body) + "</pre></div>";
        html += '<div class="rp-card"><h4>' + esc(UI.rp_blog || "Blog outline") + '</h4><p><b>' + esc(p.repurpose.blog_h1) + "</b></p><ol>" + p.repurpose.blog_outline.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol></div>";
      }
    });
    if (!pro) {
      html += '<div class="lock-box"><strong>🔒 ' + esc(UI.rp_locked_title || "3 more formats are in Pro") + "</strong><p>" + esc(UI.rp_locked_text || "") +
        '</p><button type="button" class="btn btn-accent btn-sm" data-open-pro>★ Pro</button></div>';
    }
    el.innerHTML = html;
  }

  function renderPlan(packs) {
    var el = $("#plan-out");
    if (!el) return;
    var plan = packs[0].plan;
    var pro = Pro.isActive();
    var shown = pro ? plan : plan.slice(0, 3);
    var html = shown.map(function (p) {
      return '<div class="plan-card"><div class="plan-card-head"><span class="plan-day">' + esc((UI.plan_day || "Day {d}").replace("{d}", String(p.d))) + '</span><span class="pill pill-light">' + esc(p.platformName) + '</span><span class="pill pill-light">' + esc(p.goalName) + "</span></div>" +
        '<div class="plan-field"><span class="beat-k">' + esc(UI.plan_hook || "Hook") + '</span><p><b>' + esc(p.hookType) + "</b> — " + esc(p.hook) + "</p></div>" +
        '<div class="plan-field"><span class="beat-k">Format</span><p>' + esc(p.format) + "</p></div>" +
        '<div class="plan-field"><span class="beat-k">' + esc(UI.plan_note || "Note") + "</span><p>" + esc(p.note) + "</p></div></div>";
    }).join("");
    if (!pro) {
      html += '<div class="lock-box"><strong>🔒 ' + esc(UI.plan_locked_title || "Days 4–7 are in Pro") + "</strong><p>" + esc(UI.plan_locked_text || "") +
        '</p><button type="button" class="btn btn-accent btn-sm" data-open-pro>★ Pro</button></div>';
    }
    el.innerHTML = html;
  }

  function renderAll() {
    var s = readState();
    var langs = outLangs(s);
    var packs = langs.map(function (lg, i) { return buildPack(lg, s, i === 0 ? null : null); });
    // for the page language use the same ranking to keep chosen hook consistent
    currentPacks = packs;
    renderGenerator(packs);
    renderHookBank();
    renderRepurpose(packs);
    renderPlan(packs);
    saveDraft();
  }

  function saveDraft() {
    try { localStorage.setItem(DRAFT_STORE, JSON.stringify(readState())); } catch (e) {}
  }

  /* ------------------------------------------------------------------ tabs */
  function setTab(key) {
    activeTab = key;
    $$(".out-tab").forEach(function (b) {
      var on_ = b.getAttribute("data-tab") === key;
      b.classList.toggle("active", on_);
      b.setAttribute("aria-selected", on_ ? "true" : "false");
    });
    $$(".pane").forEach(function (p) { p.classList.toggle("active", p.getAttribute("data-pane") === key); });
  }
  $$(".out-tab").forEach(function (b) { b.addEventListener("click", function () { setTab(b.getAttribute("data-tab")); }); });

  ["input", "change"].forEach(function (ev) {
    app.addEventListener(ev, function (e) {
      if (!e.target) return;
      if (e.target.id === "in-lang") {
        var v = e.target.value;
        if (v !== LANG && !Pro.isActive()) {
          e.target.value = LANG;
          openModal("pro-modal");
          return;
        }
      }
      if (e.target.id === "tpl-name") return;
      renderAll();
    });
  });

  /* hook option click */
  on($("#hook-options"), "click", function (e) {
    var b = e.target.closest ? e.target.closest("[data-hook-idx]") : null;
    if (!b) return;
    selectedHook = Number(b.getAttribute("data-hook-idx"));
    renderAll();
  });

  on($("#btn-generate"), "click", function () {
    renderAll();
    var sc = $("#score-num");
    if (sc) sc.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  on($("#btn-sample"), "click", function () {
    var smp = D.sample;
    setVal("in-topic", smp.T); setVal("in-audience", smp.A); setVal("in-benefit", smp.B);
    setVal("in-proof", smp.P); setVal("in-points", smp.points);
    selectedHook = null;
    renderAll();
  });

  /* ------------------------------------------------------------------ restore draft */
  (function restore() {
    try {
      var raw = localStorage.getItem(DRAFT_STORE);
      if (raw) writeState(JSON.parse(raw));
    } catch (e) {}
    if (!val("in-topic")) {
      var smp = D.sample;
      setVal("in-topic", smp.T); setVal("in-audience", smp.A); setVal("in-benefit", smp.B);
      setVal("in-proof", smp.P); setVal("in-points", smp.points);
    } else {
      // if the saved draft is only another language's sample topic, swap to this page's sample
      var isOtherSample = Object.keys(I18N).some(function (k) {
        return k !== LANG && I18N[k] && I18N[k].sample && I18N[k].sample.T === val("in-topic");
      });
      if (isOtherSample) {
        var smp2 = D.sample;
        setVal("in-topic", smp2.T); setVal("in-audience", smp2.A); setVal("in-benefit", smp2.B);
        setVal("in-proof", smp2.P); setVal("in-points", smp2.points);
        selectedHook = null;
      }
    }
    renderAll();
  })();

  /* ------------------------------------------------------------------ summary text (copy) */
  function packLines(p) {
    var L = [];
    L.push("== " + langName(p.lang) + " ==");
    L.push("");
    L.push("HOOK (" + D.hooks[p.chosen].type + ", " + "★".repeat(D.hooks[p.chosen].strength) + ")");
    L.push(p.hookText);
    L.push("");
    L.push("SCRIPT (" + val("in-length") + "s · " + p.platformName + " · " + (UI["goal_" + val("in-goal")] || "") + ")");
    p.beats.forEach(function (b) { L.push("[" + b.time + "] " + b.label + " — " + b.vo + "  {on-screen: " + b.os + "}"); });
    L.push("");
    L.push("CAPTION (" + p.platformName + ")");
    L.push(p.caption);
    if (p.captionDesc) L.push("Description: " + p.captionDesc);
    L.push("Hashtags: " + p.tags);
    L.push("");
    L.push("TITLES");
    p.titles.forEach(function (t, i) { L.push(" " + (i + 1) + ". " + t); });
    L.push("");
    L.push("REPURPOSE — Threads");
    L.push(p.repurpose.threads);
    L.push("");
    L.push("REPURPOSE — X (" + p.repurpose.x.length + " chars)");
    L.push(p.repurpose.x);
    if (Pro.isActive() || p.lang === LANG) {
      L.push("");
      L.push("REPURPOSE — Facebook");
      L.push(p.repurpose.facebook);
      L.push("");
      L.push("REPURPOSE — Email");
      L.push("Subject: " + p.repurpose.email_subject);
      L.push(p.repurpose.email_body);
      L.push("");
      L.push("REPURPOSE — Blog outline");
      L.push(p.repurpose.blog_h1);
      p.repurpose.blog_outline.forEach(function (x) { L.push(" - " + x); });
    }
    if (Pro.isActive()) {
      L.push("");
      L.push("7-DAY PLAN");
      p.plan.forEach(function (d) { L.push(" Day " + d.d + " · " + d.pillar + " · " + d.platformName + " · " + d.hookType + " · " + d.goalName + " — " + d.hook); });
    }
    return L.join("\n");
  }

  function fullPackText() {
    var out = ["MultiViralGen content pack — " + nowDate() + " · " + SITE_HOST, ""];
    currentPacks.forEach(function (p) { out.push(packLines(p)); out.push(""); });
    return out.join("\n");
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
    } catch (e) {}
  }
  on($("#btn-copy"), "click", function () {
    var text = fullPackText();
    function done() { toast("Copied ✓"); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  });

  /* ------------------------------------------------------------------ print / PDF */
  var DOC_CSS = [
    "@page{size:A4;margin:12mm}",
    "*{box-sizing:border-box}",
    "body{margin:0;color:#1b1630;font-family:'Inter','Noto Sans KR','Be Vietnam Pro','Segoe UI',Arial,sans-serif;font-size:11.5px;line-height:1.5;background:#fff}",
    ".doc-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px;border-bottom:2px solid #4c1d95;padding-bottom:8px;margin-bottom:12px}",
    ".doc-brand{font-weight:800;font-size:14px;color:#4c1d95}.doc-brand small{display:block;font-weight:500;font-size:9.5px;color:#6b6285}",
    ".doc-title-wrap{text-align:right}.doc-title{font-size:17px;font-weight:800;letter-spacing:.04em;line-height:1.2}.doc-no{font-size:10px;color:#55496e;font-weight:600}",
    ".doc-sec{font-size:13px;margin:14px 0 6px;padding-bottom:3px;border-bottom:1px solid #c9bfe0}",
    ".doc-sub{font-size:11px;font-weight:700;margin:8px 0 3px;color:#4c1d95}",
    "table.doc-table{width:100%;border-collapse:collapse;font-size:10.5px;margin-bottom:9px}",
    "table.doc-table th,table.doc-table td{border:1px solid #b9afd0;padding:4px 6px;vertical-align:top}",
    "table.doc-table th{background:#efe9fb;font-weight:700;text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.04em;color:#33245c}",
    "table.doc-table td.num,table.doc-table th.num{text-align:right;white-space:nowrap}",
    ".beat-doc{border:1px solid #c9bfe0;border-radius:6px;padding:6px 8px;margin-bottom:6px;page-break-inside:avoid}",
    ".beat-doc b{color:#33245c}",
    ".doc-pre{white-space:pre-wrap;font-family:inherit;margin:2px 0 6px}",
    ".doc-foot{margin-top:14px;padding-top:5px;border-top:1px solid #d8d0ea;font-size:9px;color:#6b6285;display:flex;justify-content:space-between;gap:10px}",
    ".wm{color:#b45309;font-weight:700}"
  ].join("\n");

  function sheetHTML(mode) {
    var pro = Pro.isActive();
    var parts = [];
    var mainD = D;
    parts.push('<div class="doc-head"><div class="doc-brand">MultiViralGen<small>1 topic → 6 channels · hook · script · caption · repurpose</small></div>' +
      '<div class="doc-title-wrap"><div class="doc-title">CONTENT PACK</div><div class="doc-no">' + esc(nowDate()) + " · " + esc(SITE_HOST) + "</div></div></div>");

    currentPacks.forEach(function (p) {
      parts.push('<h2 class="doc-sec">' + esc(langName(p.lang)) + " — " + esc(p.hookText) + "</h2>");
      parts.push('<h3 class="doc-sec">Hook (' + esc(D.hooks[p.chosen].type) + ", " + p.score.total + "/100)</h3>");
      if (pro || mode === "all") {
        var hooksList = (pro ? p.ranked : p.ranked.slice(0, 5));
        parts.push('<table class="doc-table"><thead><tr><th>#</th><th>Type</th><th>Hook</th><th>Strength</th></tr></thead><tbody>' +
          hooksList.map(function (o) { return "<tr><td>" + (o.idx + 1) + "</td><td>" + esc(D.hooks[o.idx].type) + "</td><td>" + esc(o.text) + "</td><td>" + "★".repeat(o.strength) + "</td></tr>"; }).join("") +
          "</tbody></table>");
      }
      parts.push('<h3 class="doc-sec">' + esc(UI.out_script || "Script") + " · " + esc(p.platformName) + " · " + esc(val("in-length")) + "s</h3>");
      p.beats.forEach(function (b) {
        parts.push('<div class="beat-doc"><b>' + esc(b.time) + " · " + esc(b.label) + "</b><div><b>VO:</b> " + esc(b.vo) + "</div><div><b>On-screen:</b> " + esc(b.os) + " · <b>B-roll:</b> " + esc(b.broll) + "</div></div>");
      });
      parts.push('<h3 class="doc-sec">' + "Caption · " + esc(p.platformName) + "</h3>");
      parts.push('<pre class="doc-pre">' + esc(p.caption) + "</pre>");
      if (p.captionDesc) parts.push("<div><b>Description:</b> " + esc(p.captionDesc) + "</div>");
      parts.push("<div><b>Hashtags:</b> " + esc(p.tags) + "</div>");
      parts.push('<h3 class="doc-sec">Title / thumbnail</h3><ul>' + p.titles.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>");
      if (mode === "all") {
        parts.push('<h3 class="doc-sec">Repurpose</h3>');
        parts.push('<div class="doc-sub">Threads</div><pre class="doc-pre">' + esc(p.repurpose.threads) + "</pre>");
        parts.push('<div class="doc-sub">X (' + p.repurpose.x.length + ")</div><pre class=\"doc-pre\">" + esc(p.repurpose.x) + "</pre>");
        if (pro) {
          parts.push('<div class="doc-sub">Facebook</div><pre class="doc-pre">' + esc(p.repurpose.facebook) + "</pre>");
          parts.push('<div class="doc-sub">Email — ' + esc(p.repurpose.email_subject) + '</div><pre class="doc-pre">' + esc(p.repurpose.email_body) + "</pre>");
          parts.push('<div class="doc-sub">Blog outline — ' + esc(p.repurpose.blog_h1) + "</div><ol>" + p.repurpose.blog_outline.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ol>");
        }
        parts.push('<h3 class="doc-sec">7-day plan</h3><table class="doc-table"><thead><tr><th>Day</th><th>Pillar</th><th>Platform</th><th>Hook</th><th>CTA</th></tr></thead><tbody>' +
          p.plan.map(function (d) { return "<tr><td>" + d.d + "</td><td>" + esc(d.pillar) + " · " + esc(d.format) + "</td><td>" + esc(d.platformName) + "</td><td>" + esc(d.hookType) + " — " + esc(d.hook) + "</td><td>" + esc(d.goalName) + "</td></tr>"; }).join("") +
          "</tbody></table>");
      }
    });
    if (!pro) parts.push('<div class="doc-foot"><span class="wm">FREE VERSION — MultiViralGen · Pro ($12) removes this watermark</span><span>' + esc(SITE_HOST) + "</span></div>");
    else parts.push('<div class="doc-foot"><span>MultiViralGen Pro</span><span>' + esc(SITE_HOST) + "</span></div>");
    return '<div class="doc">' + parts.join("") + "</div>";
  }

  function printDocs(mode) {
    var win = window.open("", "_blank");
    if (!win) { toast("Please allow pop-ups"); return; }
    var title = "MultiViralGen_Content_Pack_" + nowDate();
    var html = "<!doctype html><html lang=\"" + LANG + "\"><head><meta charset=\"utf-8\"><title>" + esc(title) + "</title><style>" + DOC_CSS + "</style></head><body>" + sheetHTML(mode) +
      "<script>window.onload=function(){setTimeout(function(){window.focus();window.print();},300);};<\/script></body></html>";
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
  on($("#btn-print"), "click", function () { printDocs("current"); });
  on($("#btn-print-all"), "click", function () { requirePro(function () { printDocs("all"); }); });

  /* ------------------------------------------------------------------ Excel (.xls) export (SpreadsheetML 2003) */
  function xmlCell(v, style, type) {
    var isNum = type === "Number" || (type == null && typeof v === "number" && isFinite(v));
    var tt = isNum ? "Number" : "String";
    var data = isNum ? String(v) : escXml(v == null ? "" : v);
    return "<Cell" + (style ? ' ss:StyleID="' + style + '"' : "") + '><Data ss:Type="' + tt + '">' + data + "</Data></Cell>";
  }
  function xmlRow(cells) { return "<Row>" + cells.join("") + "</Row>"; }
  function xmlSheet(name, rows) { return '<Worksheet ss:Name="' + escXml(name) + '"><Table>' + rows.join("") + "</Table></Worksheet>"; }

  function buildXls() {
    var p = currentPacks[0];
    var s1 = [];
    s1.push(xmlRow([xmlCell("MultiViralGen Content Pack", "title")]));
    s1.push(xmlRow([xmlCell("Date", "b"), xmlCell(nowDate())]));
    s1.push(xmlRow([xmlCell("Topic", "b"), xmlCell(val("in-topic"))]));
    s1.push(xmlRow([xmlCell("Audience", "b"), xmlCell(val("in-audience"))]));
    s1.push(xmlRow([xmlCell("Benefit", "b"), xmlCell(val("in-benefit"))]));
    s1.push(xmlRow([xmlCell("Proof", "b"), xmlCell(val("in-proof"))]));
    s1.push(xmlRow([xmlCell("Platform", "b"), xmlCell(p.platformName)]));
    s1.push(xmlRow([xmlCell("Goal", "b"), xmlCell(UI["goal_" + val("in-goal")] || val("in-goal"))]));
    s1.push(xmlRow([xmlCell("Tone", "b"), xmlCell(UI["tone_" + val("in-tone")] || val("in-tone"))]));
    s1.push(xmlRow([xmlCell("Length (s)", "b"), xmlCell(parseInt(val("in-length"), 10) || 30, "num", "Number")]));
    s1.push(xmlRow([xmlCell("Viral score", "b"), xmlCell(p.score.total, "num", "Number")]));
    s1.push(xmlRow([]));
    p.score.rows.forEach(function (r) { s1.push(xmlRow([xmlCell(r[0], "b"), xmlCell(r[1], "num", "Number"), xmlCell(r[2], "num", "Number")])); });

    var s2 = [xmlRow([xmlCell("#", "h"), xmlCell("Type", "h"), xmlCell("Strength", "h"), xmlCell("Hook", "h")])];
    p.ranked.forEach(function (o) {
      s2.push(xmlRow([xmlCell(o.idx + 1, "num", "Number"), xmlCell(D.hooks[o.idx].type), xmlCell(o.strength, "num", "Number"), xmlCell(o.text)]));
    });

    var s3 = [xmlRow([xmlCell("Time", "h"), xmlCell("Beat", "h"), xmlCell("Voiceover", "h"), xmlCell("On-screen", "h"), xmlCell("B-roll", "h")])];
    p.beats.forEach(function (b) { s3.push(xmlRow([xmlCell(b.time), xmlCell(b.label), xmlCell(b.vo), xmlCell(b.os), xmlCell(b.broll)])); });

    var s4 = [xmlRow([xmlCell("Item", "h"), xmlCell("Text", "h")])];
    s4.push(xmlRow([xmlCell("Caption (" + p.platformName + ")", "b"), xmlCell(p.caption)]));
    if (p.captionDesc) s4.push(xmlRow([xmlCell("Description", "b"), xmlCell(p.captionDesc)]));
    s4.push(xmlRow([xmlCell("Hashtags", "b"), xmlCell(p.tags)]));
    p.titles.forEach(function (t, i) { s4.push(xmlRow([xmlCell("Title " + (i + 1), "b"), xmlCell(t)])); });

    var s5 = [xmlRow([xmlCell("Format", "h"), xmlCell("Text", "h")])];
    s5.push(xmlRow([xmlCell("Threads", "b"), xmlCell(p.repurpose.threads)]));
    s5.push(xmlRow([xmlCell("X", "b"), xmlCell(p.repurpose.x)]));
    s5.push(xmlRow([xmlCell("Facebook", "b"), xmlCell(p.repurpose.facebook)]));
    s5.push(xmlRow([xmlCell("Email subject", "b"), xmlCell(p.repurpose.email_subject)]));
    s5.push(xmlRow([xmlCell("Email body", "b"), xmlCell(p.repurpose.email_body)]));
    s5.push(xmlRow([xmlCell("Blog H1", "b"), xmlCell(p.repurpose.blog_h1)]));
    s5.push(xmlRow([xmlCell("Blog outline", "b"), xmlCell(p.repurpose.blog_outline.join(" | "))]));

    var s6 = [xmlRow([xmlCell("Day", "h"), xmlCell("Pillar", "h"), xmlCell("Format", "h"), xmlCell("Platform", "h"), xmlCell("Hook formula", "h"), xmlCell("Hook", "h"), xmlCell("Goal", "h"), xmlCell("Note", "h")])];
    p.plan.forEach(function (d) { s6.push(xmlRow([xmlCell(d.d, "num", "Number"), xmlCell(d.pillar), xmlCell(d.format), xmlCell(d.platformName), xmlCell(d.hookType), xmlCell(d.hook), xmlCell(d.goalName), xmlCell(d.note)])); });

    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Styles>' +
      '<Style ss:ID="Default" ss:Name="Normal"><Font ss:FontName="Arial" ss:Size="10"/></Style>' +
      '<Style ss:ID="title"><Font ss:FontName="Arial" ss:Size="14" ss:Bold="1" ss:Color="#4C1D95"/></Style>' +
      '<Style ss:ID="h"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#4C1D95" ss:Pattern="Solid"/></Style>' +
      '<Style ss:ID="b"><Font ss:FontName="Arial" ss:Size="10" ss:Bold="1"/></Style>' +
      '<Style ss:ID="num"><Alignment ss:Horizontal="Right" ss:Vertical="Top"/></Style>' +
      '</Styles>' +
      xmlSheet("Summary", s1) +
      xmlSheet("Hooks", s2) +
      xmlSheet("Script", s3) +
      xmlSheet("Captions", s4) +
      xmlSheet("Repurpose", s5) +
      xmlSheet("Plan_7Day", s6) +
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
      downloadFile("MultiViralGen_Content_Pack_" + nowDate() + ".xls", buildXls(), "application/vnd.ms-excel");
      toast("Saved ✓");
    });
  });

  on($("#btn-plan-csv"), "click", function () {
    requirePro(function () {
      var p = currentPacks[0];
      var rows = [["day", "pillar", "format", "platform", "hook_type", "hook", "goal", "note"]];
      p.plan.forEach(function (d) {
        rows.push([d.d, d.pillar, d.format, d.platformName, d.hookType, d.hook, d.goalName, d.note]);
      });
      var csv = "\uFEFF" + rows.map(function (r) {
        return r.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(",");
      }).join("\r\n");
      downloadFile("MultiViralGen_7Day_Plan_" + nowDate() + ".csv", csv, "text/csv;charset=utf-8");
      toast("Saved ✓");
    });
  });

  /* ------------------------------------------------------------------ saved projects (Pro) */
  function readPlans() { try { return JSON.parse(localStorage.getItem(TPL_STORE) || "[]") || []; } catch (e) { return []; } }
  function writePlans(a) { try { localStorage.setItem(TPL_STORE, JSON.stringify(a || [])); } catch (e) {} }
  function renderTemplates() {
    var ul = $("#tpl-list"), empty = $("#tpl-empty");
    if (!ul) return;
    var a = readPlans();
    ul.innerHTML = a.map(function (p) {
      return '<li class="saved-item"><div class="saved-main"><strong>' + esc(p.name) + "</strong><small>" + esc(p.savedAt || "") + "</small></div><span class=\"saved-actions\"><button type=\"button\" class=\"btn btn-sm\" data-tpl-load=\"" + esc(p.id) + '">' + esc(UI.tpl_load || "Load") + '</button><button type="button" class="btn btn-sm btn-ghost" data-tpl-del="' + esc(p.id) + '">' + esc(UI.tpl_delete || "Delete") + "</button></span></li>";
    }).join("");
    if (empty) { empty.hidden = a.length > 0; empty.textContent = UI.saved_empty || ""; }
  }
  on($("#btn-save"), "click", function () {
    requirePro(function () { renderTemplates(); openModal("tpl-modal"); var n = $("#tpl-name"); if (n) n.focus(); });
  });
  on($("#tpl-save"), "click", function () {
    requirePro(function () {
      var n = $("#tpl-name");
      var name = (n && n.value ? n.value : "").trim() || ("Project " + nowDate());
      var a = readPlans();
      a.unshift({ id: "p" + Date.now().toString(36), name: name, savedAt: nowDate() + " " + new Date().toTimeString().slice(0, 5), data: readState() });
      writePlans(a); renderTemplates();
      if (n) n.value = "";
      toast("Saved ✓");
    });
  });
  on($("#tpl-list"), "click", function (e) {
    var b = e.target.closest ? e.target : null;
    if (!b) return;
    var loadBtn = b.closest("[data-tpl-load]");
    var delBtn = b.closest("[data-tpl-del]");
    if (loadBtn) {
      var id = loadBtn.getAttribute("data-tpl-load");
      var p = readPlans().filter(function (x) { return x.id === id; })[0];
      if (p) { writeState(p.data); renderAll(); closeModals(); toast("Loaded ✓"); }
    }
    if (delBtn) {
      var id2 = delBtn.getAttribute("data-tpl-del");
      writePlans(readPlans().filter(function (x) { return x.id !== id2; }));
      renderTemplates();
    }
  });
})();
