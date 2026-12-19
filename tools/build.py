# -*- coding: utf-8 -*-
"""VietTradeCalc static site generator.

Run from anywhere:  python3 tools/build.py
Generates:
  index.html, fct-calculator.html, cbm-container-calculator.html, guide.html           (English, root)
  ko/*.html, vi/*.html                                                                 (Korean / Vietnamese)
  assets/js/config.js, assets/js/i18n.js
  sitemap.xml, robots.txt, .nojekyll
"""
import html
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent
sys.path.insert(0, str(HERE))

import texts_en  # noqa: E402
import texts_ko  # noqa: E402
import texts_vi  # noqa: E402

LANGS = ["en", "ko", "vi"]
TEXTS = {"en": texts_en.T, "ko": texts_ko.T, "vi": texts_vi.T}
JSTEXT = {"en": texts_en.JS, "ko": texts_ko.JS, "vi": texts_vi.JS}

BASE = "https://urihalka-cmyk.github.io/-1"
SLUGS = ["index", "fct-calculator", "cbm-container-calculator", "guide"]
PAGE_KEYS = {"index": "duty", "fct-calculator": "fct", "cbm-container-calculator": "cbm", "guide": "guide"}
OG_LOCALE = {"en": "en_US", "ko": "ko_KR", "vi": "vi_VN"}
LANG_LABEL = {"en": "EN", "ko": "한국어", "vi": "VI"}
LASTMOD = "2026-12-19"
ASSET_VER = "20261219d"

GUM = {
    "cipl": "https://halka2.gumroad.com/l/vietnam-cipl-customs-checklist",
    "label": "https://halka2.gumroad.com/l/vietnam-import-labelling-nameplate-guide",
    "bonded": "https://halka2.gumroad.com/l/vietnam-bonded-warehouse-survey-toolkit",
}

# Typical reference duty rates by product group: mfn, vkfta, akfta, evfta
TARIFF_PRESETS = {
    "h84": {"mfn": 5, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h85": {"mfn": 10, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h39": {"mfn": 10, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h72": {"mfn": 10, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h61": {"mfn": 20, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h64": {"mfn": 20, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h94": {"mfn": 20, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h33": {"mfn": 20, "vkfta": 0, "akfta": 0, "evfta": 0},
    "h19": {"mfn": 15, "vkfta": 0, "akfta": 0, "evfta": 0},
}

FCT_PRESETS = {
    "goods": {"vat": 0, "cit": 1},
    "goods_services": {"vat": 3, "cit": 2},
    "services": {"vat": 5, "cit": 5},
    "construction_incl": {"vat": 3, "cit": 2},
    "construction_excl": {"vat": 5, "cit": 2},
    "royalty": {"vat": 5, "cit": 10},
    "hotel": {"vat": 5, "cit": 10},
    "transport_other": {"vat": 3, "cit": 2},
}

CONTAINERS = [
    {"id": "20gp", "cbm": 33.2, "payload": 28200},
    {"id": "40gp", "cbm": 67.7, "payload": 26750},
    {"id": "40hc", "cbm": 76.4, "payload": 26560},
]

CBM_DEFAULT_ROWS = [
    {"name": "", "l": "60", "w": "40", "h": "40", "qty": "100", "kg": "12"},
    {"name": "", "l": "120", "w": "100", "h": "110", "qty": "8", "kg": "180"},
]

INLAND_RATE_DEFAULT = 450000


def E(s):
    return html.escape(str(s), quote=True)


def canonical(lang, slug):
    prefix = "" if lang == "en" else lang + "/"
    if slug == "index":
        return BASE + "/" + prefix
    return BASE + "/" + prefix + slug + ".html"


def tpath(lang, slug):
    prefix = "" if lang == "en" else lang + "/"
    return prefix + slug + ".html"


def href(from_lang, from_slug, to_lang, to_slug):
    """Relative link from a page to another page (same or different language)."""
    if to_lang == from_lang:
        return to_slug + ".html"
    rp = "" if from_lang == "en" else "../"
    return rp + tpath(to_lang, to_slug)


def out_path(lang, slug):
    prefix = "" if lang == "en" else lang + "/"
    return OUT / (prefix + slug + ".html")


# --------------------------------------------------------------------------- shared chrome

def jsonld(lang, slug, t, desc):
    graph = []
    if slug == "index":
        graph.append({
            "@type": "WebApplication",
            "name": "VietTradeCalc",
            "url": canonical(lang, slug),
            "description": desc,
            "applicationCategory": "FinanceApplication",
            "operatingSystem": "Any",
            "inLanguage": lang,
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            "publisher": {"@type": "Organization", "name": "VietTradeCalc", "url": BASE + "/"},
        })
    if slug in ("index", "fct-calculator", "cbm-container-calculator"):
        if slug == "index":
            qa = [(t[f"faq{i}_q"], t[f"faq{i}_a"]) for i in range(1, 6)]
        elif slug == "fct-calculator":
            qa = [(t[f"fct_faq{i}_q"], t[f"fct_faq{i}_a"]) for i in range(1, 5)]
        else:
            qa = [(t[f"cbm_faq{i}_q"], t[f"cbm_faq{i}_a"]) for i in range(1, 5)]
        graph.append({
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in qa
            ],
        })
    if slug == "guide":
        graph.append({
            "@type": "Article",
            "headline": t["guide_h1"],
            "description": desc,
            "inLanguage": lang,
            "datePublished": LASTMOD,
            "dateModified": LASTMOD,
            "author": {"@type": "Organization", "name": "VietTradeCalc", "url": BASE + "/"},
            "publisher": {"@type": "Organization", "name": "VietTradeCalc"},
            "mainEntityOfPage": canonical(lang, slug),
        })
    if not graph:
        return ""
    data = {"@context": "https://schema.org", "@graph": graph}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + "</script>"


def header_html(lang, slug, t):
    rp = "" if lang == "en" else "../"
    items = [
        ("index", t["nav_duty"]),
        ("fct-calculator", t["nav_fct"]),
        ("cbm-container-calculator", t["nav_cbm"]),
        ("guide", t["nav_guide"]),
    ]
    nav = "".join(
        f'<a href="{E(href(lang, slug, lang, s))}"' + (' aria-current="page"' if s == slug else "") + f'>{E(label)}</a>'
        for s, label in items
    )
    lang_links = ""
    for l2 in LANGS:
        target = href(lang, slug, l2, slug)
        cur = ' aria-current="true"' if l2 == lang else ""
        lang_links += f'<a href="{E(target)}" hreflang="{l2}" lang="{l2}"{cur}>{LANG_LABEL[l2]}</a>'
    return f"""
<div class="topbar"><div class="container">{E(t["topbar_notice"])} <a href="{E(href(lang, slug, lang, 'guide'))}#vat">{E(t["nav_guide"])} →</a></div></div>
<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="{E(href(lang, slug, lang, 'index'))}">
      <img src="{rp}assets/img/logo.svg" alt="" width="34" height="34">
      <span class="brand-name">VietTradeCalc</span>
      <small>{E(t["tagline"])}</small>
    </a>
    <nav class="main-nav" aria-label="Main">{nav}</nav>
    <div class="header-actions">
      <div class="lang-switch" role="group" aria-label="Language">{lang_links}</div>
      <button type="button" class="icon-btn" id="theme-toggle" aria-label="Toggle dark mode" aria-pressed="false">🌙</button>
      <button type="button" class="btn btn-sm btn-ghost" data-open-saved>{E(t["nav_saved"])}</button>
      <button type="button" class="btn btn-pro" data-open-pro>★ Pro</button>
    </div>
  </div>
</header>"""


def footer_html(lang, slug, t):
    rp = "" if lang == "en" else "../"
    links = "".join(
        f'<li><a href="{E(href(lang, slug, lang, s))}">{E(lbl)}</a></li>'
        for s, lbl in [
            ("index", t["nav_duty"]),
            ("fct-calculator", t["nav_fct"]),
            ("cbm-container-calculator", t["nav_cbm"]),
            ("guide", t["nav_guide"]),
        ]
    )
    kits = [
        (GUM["cipl"], t["kit1_p"], t["kit1_t"]),
        (GUM["label"], t["kit2_p"], t["kit2_t"]),
        (GUM["bonded"], t["kit3_p"], t["kit3_t"]),
    ]
    kit_lis = "".join(
        f'<li><a href="{u}" target="_blank" rel="noopener">{E(title)} — {price}</a></li>' for u, price, title in kits
    )
    return f"""
<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div>
        <a class="footer-brand" href="{E(href(lang, slug, lang, 'index'))}"><img src="{rp}assets/img/logo.svg" alt="">VietTradeCalc</a>
        <p>{E(t["footer_desc"])}</p>
      </div>
      <div>
        <h4>{E(t["footer_links"])}</h4>
        <ul>{links}<li><a href="#" data-open-pro>★ {E(t["nav_pro"])}</a></li></ul>
      </div>
      <div>
        <h4>{E(t["footer_tools"])}</h4>
        <ul>{kit_lis}</ul>
      </div>
    </div>
    <div class="disclaimer">
      <p>{E(t["footer_disclaimer"])}</p>
      <p class="copyright">{E(t["footer_copyright"])}</p>
    </div>
  </div>
</footer>"""


def pro_modal_html(lang, slug, t):
    return f"""
<div class="modal-backdrop" id="pro-modal" hidden>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="pro-modal-title">
    <button type="button" class="modal-close" data-close-modal aria-label="{E(t['close_label'])}">×</button>
    <span class="modal-badge">★ {E(t['pro_badge'])}</span>
    <h2 id="pro-modal-title">{E(t['pro_title'])}</h2>
    <p class="modal-lead">{E(t['pro_lead'])}</p>
    <ul class="pro-feature-list">
      <li>{E(t['pro_f1'])}</li>
      <li>{E(t['pro_f2'])}</li>
      <li>{E(t['pro_f3'])}</li>
      <li>{E(t['pro_f4'])}</li>
      <li>{E(t['pro_f5'])}</li>
    </ul>
    <div class="pro-active-box" id="pro-active-box" hidden>
      <span>{E(t['pro_active_text'])}</span>
      <button type="button" class="btn btn-sm" id="pro-deactivate">{E(t['pro_deactivate'])}</button>
    </div>
    <div class="pro-price-box" id="pro-cta-box">
      <div>
        <div class="price">$12 <small style="font-size:.8rem;font-weight:600;color:var(--muted)">{E(t['pro_one_time'])}</small></div>
        <div class="price-note">{E(t['pro_price_note'])}</div>
      </div>
      <a class="btn btn-accent" href="{GUM['cipl']}?wanted=true" target="_blank" rel="noopener">{E(t['pro_cta'])}</a>
    </div>
    <p class="field-hint" data-pro-hide>{E(t['pro_after_buy'])}</p>
    <div class="license-box" id="pro-license-box">
      <h3>{E(t['pro_license_title'])}</h3>
      <p class="license-help">{E(t['pro_license_help'])}</p>
      <div class="license-row">
        <input id="pro-license-input" type="text" autocomplete="off" spellcheck="false" placeholder="{E(t['pro_license_placeholder'])}" aria-label="{E(t['pro_license_title'])}">
        <button type="button" class="btn btn-primary" id="pro-verify-btn">{E(t['pro_license_btn'])}</button>
      </div>
      <p class="license-msg" id="pro-license-msg" role="status"></p>
      <p class="license-help">{E(t['pro_license_help2'])}</p>
    </div>
    <p class="field-hint" style="margin-top:14px">{E(t['pro_modal_note'])}</p>
  </div>
</div>
<div class="modal-backdrop" id="saved-modal" hidden>
  <div class="modal" role="dialog" aria-modal="true" aria-labelledby="saved-modal-title">
    <button type="button" class="modal-close" data-close-modal aria-label="{E(t['close_label'])}">×</button>
    <span class="modal-badge">★ Pro</span>
    <h2 id="saved-modal-title">{E(t['saved_title'])}</h2>
    <p class="modal-lead">{E(t['saved_lead'])}</p>
    <ul class="saved-list" id="saved-list"></ul>
    <p class="saved-empty" id="saved-empty">{E(t['saved_empty'])}</p>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
<div class="sr-only" aria-hidden="true">{E(t['footer_disclaimer'])}</div>
"""


def page(lang, slug, title, desc, body, toc=""):
    rp = "" if lang == "en" else "../"
    scripts = (
        '<script>(function(){try{var t=localStorage.getItem("vtc_theme");if(t)document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>'
    )
    alternates = ""
    for l2 in LANGS:
        alternates += f'<link rel="alternate" hreflang="{l2}" href="{canonical(l2, slug)}">\n'
    alternates += f'<link rel="alternate" hreflang="x-default" href="{canonical("en", slug)}">'
    fonts = (
        '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
        '<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">'
    )
    return f"""<!doctype html>
<html lang="{lang}" data-root="{rp}" data-page="{PAGE_KEYS[slug]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(title)}</title>
<meta name="description" content="{E(desc)}">
<meta name="keywords" content="{E(TEXTS[lang]['meta_keywords'])}">
<meta name="author" content="VietTradeCalc">
<meta name="robots" content="index,follow">
<meta name="theme-color" content="#0b6e6a">
<link rel="canonical" href="{canonical(lang, slug)}">
{alternates}
<meta property="og:type" content="website">
<meta property="og:site_name" content="VietTradeCalc">
<meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}">
<meta property="og:url" content="{canonical(lang, slug)}">
<meta property="og:image" content="{BASE}/assets/img/og-cover.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{OG_LOCALE[lang]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{E(title)}">
<meta name="twitter:description" content="{E(desc)}">
<meta name="twitter:image" content="{BASE}/assets/img/og-cover.png">
<link rel="icon" href="{rp}assets/img/favicon.svg" type="image/svg+xml">
{fonts}
<link rel="stylesheet" href="{rp}assets/css/style.css?v={ASSET_VER}">
{scripts}
{jsonld(lang, slug, TEXTS[lang], desc)}
</head>
<body>
{header_html(lang, slug, TEXTS[lang])}
{body}
{footer_html(lang, slug, TEXTS[lang])}
{pro_modal_html(lang, slug, TEXTS[lang])}
<script src="{rp}assets/js/config.js?v={ASSET_VER}"></script>
<script src="{rp}assets/js/i18n.js?v={ASSET_VER}"></script>
<script src="{rp}assets/js/app.js?v={ASSET_VER}"></script>
</body>
</html>
"""


# --------------------------------------------------------------------------- calculators

def duty_calc_html(t):
    groups = ["h84", "h85", "h39", "h72", "h61", "h64", "h94", "h33", "h19", "custom"]
    group_opts = "".join(
        f'<option value="{g}"' + (" selected" if g == "h84" else "") + f'>{E(t["duty_group_" + g])}</option>' for g in groups
    )
    schemes = [
        ("mfn", t["duty_scheme_mfn"]),
        ("vkfta", t["duty_scheme_vkfta"]),
        ("akfta", t["duty_scheme_akfta"]),
        ("evfta", t["duty_scheme_evfta"]),
        ("custom", t["duty_scheme_custom"]),
    ]
    scheme_opts = "".join(f'<option value="{v}"">{E(lbl)}</option>' for v, lbl in schemes)
    vat_opts = "".join(
        f'<option value="{v}">{E(t["duty_vat_" + v])}</option>' for v in ["10", "8", "5", "0"]
    )
    return f"""
<section class="container overlap" id="calculator">
  <div class="calc-card" id="duty-calc" data-report-title="{E(t['duty_report_title'])}" data-report-subtitle="{E(t['duty_report_subtitle'])}">
    <form class="calc-form" id="duty-form" autocomplete="off" novalidate>
      <div class="calc-title-bar">
        <div><h2>{E(t['duty_title'])}</h2><p>{E(t['duty_subtitle'])}</p></div>
        <span class="pill pill-light">{E(t['duty_badge'])}</span>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="duty-cif">{E(t['duty_cif'])}</label>
          <input id="duty-cif" type="number" inputmode="decimal" min="0" step="100" value="50000">
        </div>
        <div class="field">
          <label for="duty-currency">{E(t['duty_currency'])}</label>
          <select id="duty-currency">
            <option value="USD">USD — US Dollar</option>
            <option value="KRW">KRW — Korean Won</option>
            <option value="VND">VND — Vietnamese Dong</option>
          </select>
        </div>
      </div>
      <div class="field" id="duty-fx-wrap">
        <label for="duty-fx">{E(t['duty_fx'])} <span id="duty-fx-unit">USD</span> = ? VND)</label>
        <input id="duty-fx" type="number" inputmode="decimal" min="0" step="0.01" value="26300">
        <span class="field-hint">{E(t['duty_fx_hint'])}</span>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="duty-group">{E(t['duty_group'])}</label>
          <select id="duty-group">{group_opts}</select>
        </div>
        <div class="field">
          <label for="duty-scheme">{E(t['duty_scheme'])}</label>
          <select id="duty-scheme">{scheme_opts}</select>
        </div>
      </div>
      <p class="field-hint" style="margin-top:-6px;margin-bottom:12px">{E(t['duty_group_hint'])}</p>
      <div class="field-row">
        <div class="field">
          <label for="duty-rate">{E(t['duty_rate'])}</label>
          <div class="input-affix"><input id="duty-rate" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="5"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="duty-sct">{E(t['duty_sct'])}</label>
          <div class="input-affix"><input id="duty-sct" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="0"><span class="affix">%</span></div>
        </div>
      </div>
      <p class="field-hint" style="margin-top:-6px;margin-bottom:12px">{E(t['duty_sct_hint'])}</p>
      <div class="field">
        <label for="duty-vat">{E(t['duty_vat'])}</label>
        <select id="duty-vat">{vat_opts}</select>
      </div>
      <div class="calc-actions">
        <button type="button" class="btn btn-sm" id="duty-reset">{E(t['duty_reset'])}</button>
        <button type="button" class="btn btn-sm" id="duty-copy">{E(t['duty_copy'])}</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-sm" id="duty-save">{E(t['duty_save'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="duty-print">{E(t['duty_print'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="duty-csv">{E(t['duty_csv'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="duty-xls">{E(t['duty_xls'])} <span class="chip-pro">Pro</span></button>
      </div>
    </form>
    <div class="calc-results" aria-live="polite">
      <div class="result-hero">
        <div class="result-hero-item">
          <span class="res-label">{E(t['duty_res_total'])}</span>
          <strong class="res-big" id="duty-out-total">—</strong>
          <span class="res-sub" id="duty-out-total-orig"></span>
        </div>
        <div class="result-hero-item accent">
          <span class="res-label">{E(t['duty_res_landed'])}</span>
          <strong class="res-big" id="duty-out-landed">—</strong>
          <span class="res-sub" id="duty-out-landed-orig"></span>
        </div>
      </div>
      <div class="breakdown-wrap">
        <table class="breakdown" id="duty-breakdown">
          <thead><tr><th>{E(t['res_item'])}</th><th>{E(t['res_base'])}</th><th>{E(t['res_rate'])}</th><th class="num">{E(t['res_amount_vnd'])}</th></tr></thead>
          <tbody>
            <tr data-row="cif"><td>{E(t['duty_row_cif'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="duty"><td>{E(t['duty_row_duty'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="sct" class="is-zero"><td>{E(t['duty_row_sct'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="vat"><td>{E(t['duty_row_vat'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
          </tbody>
          <tfoot>
            <tr data-row="taxes"><td>{E(t['duty_row_taxes'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="landed"><td>{E(t['duty_row_landed'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="effective"><td>{E(t['duty_row_effective'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
          </tfoot>
        </table>
      </div>
      <p class="calc-note">{E(t['duty_res_note'])}</p>
    </div>
  </div>
</section>"""


def fct_calc_html(t):
    presets = [
        "goods", "goods_services", "services", "construction_incl", "construction_excl",
        "royalty", "hotel", "transport_other", "custom",
    ]
    preset_opts = "".join(
        f'<option value="{p}"' + (" selected" if p == "services" else "") + f'>{E(t["fct_preset_" + p])}</option>'
        for p in presets
    )
    return f"""
<section class="container overlap">
  <div class="calc-card" id="fct-calc" data-report-title="{E(t['fct_report_title'])}" data-report-subtitle="{E(t['fct_report_subtitle'])}">
    <form class="calc-form" id="fct-form" autocomplete="off" novalidate>
      <div class="calc-title-bar">
        <div><h2>{E(t['fct_title'])}</h2><p>{E(t['fct_subtitle'])}</p></div>
        <span class="pill pill-light">{E(t['fct_badge'])}</span>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="fct-amount">{E(t['fct_amount'])}</label>
          <input id="fct-amount" type="number" inputmode="decimal" min="0" step="100" value="100000">
        </div>
        <div class="field">
          <label for="fct-currency">{E(t['fct_currency'])}</label>
          <select id="fct-currency">
            <option value="USD">USD — US Dollar</option>
            <option value="KRW">KRW — Korean Won</option>
            <option value="VND">VND — Vietnamese Dong</option>
          </select>
        </div>
      </div>
      <div class="field" id="fct-fx-wrap">
        <label for="fct-fx">{E(t['fct_fx'])} <span id="fct-fx-unit">USD</span> = ? VND)</label>
        <input id="fct-fx" type="number" inputmode="decimal" min="0" step="0.01" value="26300">
        <span class="field-hint">{E(t['fct_fx_hint'])}</span>
      </div>
      <div class="field">
        <label for="fct-preset">{E(t['fct_preset'])}</label>
        <select id="fct-preset">{preset_opts}</select>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="fct-vat">{E(t['fct_vat'])}</label>
          <div class="input-affix"><input id="fct-vat" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="5"><span class="affix">%</span></div>
        </div>
        <div class="field">
          <label for="fct-cit">{E(t['fct_cit'])}</label>
          <div class="input-affix"><input id="fct-cit" type="number" inputmode="decimal" min="0" max="100" step="0.1" value="5"><span class="affix">%</span></div>
        </div>
      </div>
      <div class="field">
        <span class="field-label" id="fct-mode-label">{E(t['fct_mode'])}</span>
        <div class="segmented" role="radiogroup" aria-labelledby="fct-mode-label">
          <label for="fct-mode-gross"><input type="radio" id="fct-mode-gross" name="fct-mode" value="gross" checked><span>{E(t['fct_mode_gross'])}</span></label>
          <label for="fct-mode-net"><input type="radio" id="fct-mode-net" name="fct-mode" value="net"><span>{E(t['fct_mode_net'])}</span></label>
        </div>
      </div>
      <p class="field-hint">{E(t['fct_mode_gross_desc'])}</p>
      <p class="field-hint">{E(t['fct_mode_net_desc'])}</p>
      <div class="calc-actions">
        <button type="button" class="btn btn-sm" id="fct-reset">{E(t['fct_reset'])}</button>
        <button type="button" class="btn btn-sm" id="fct-copy">{E(t['fct_copy'])}</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-sm" id="fct-save">{E(t['fct_save'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="fct-print">{E(t['fct_print'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="fct-csv">{E(t['fct_csv'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="fct-xls">{E(t['fct_xls'])} <span class="chip-pro">Pro</span></button>
      </div>
    </form>
    <div class="calc-results" aria-live="polite">
      <div class="result-hero">
        <div class="result-hero-item">
          <span class="res-label">{E(t['fct_res_total'])}</span>
          <strong class="res-big" id="fct-out-total">—</strong>
          <span class="res-sub" id="fct-out-total-orig"></span>
        </div>
        <div class="result-hero-item accent">
          <span class="res-label">{E(t['fct_res_cost'])}</span>
          <strong class="res-big" id="fct-out-cost">—</strong>
          <span class="res-sub" id="fct-out-cost-orig"></span>
        </div>
      </div>
      <p class="invalid-msg" id="fct-invalid" hidden>{E(t['fct_invalid'])}</p>
      <div class="breakdown-wrap">
        <table class="breakdown" id="fct-breakdown">
          <thead><tr><th>{E(t['res_item'])}</th><th>{E(t['res_base'])}</th><th>{E(t['res_rate'])}</th><th class="num">{E(t['res_amount_vnd'])}</th></tr></thead>
          <tbody>
            <tr data-row="taxable"><td>{E(t['fct_row_taxable'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="vat"><td>{E(t['fct_row_vat'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="cit"><td>{E(t['fct_row_cit'])}</td><td class="num" data-col="base">—</td><td class="rate-cell" data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
          </tbody>
          <tfoot>
            <tr data-row="total"><td>{E(t['fct_row_total'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="net"><td>{E(t['fct_row_net'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
            <tr data-row="cost"><td>{E(t['fct_row_cost'])}</td><td data-col="base">—</td><td data-col="rate">—</td><td class="num" data-col="amount">—</td></tr>
          </tfoot>
        </table>
      </div>
      <p class="calc-note">{E(t['fct_res_note'])}</p>
    </div>
  </div>
</section>"""


def _cbm_row_inner(t, i, d=None):
    d = d or {"name": "", "l": "", "w": "", "h": "", "qty": "", "kg": ""}

    def v(k):
        return f' value="{E(d.get(k, ""))}"' if d.get(k, "") != "" else ""

    return f"""<div class="cbm-row-head">
        <span class="cbm-row-num">#<span>{i}</span></span>
        <button type="button" class="icon-btn row-del" data-del aria-label="{E(t['cbm_del'])}" title="{E(t['cbm_del'])}">✕</button>
      </div>
      <div class="cbm-grid">
        <label class="field cbm-name"><span class="field-label">{E(t['cbm_name'])}</span><input type="text" data-f="name" placeholder="{E(t['cbm_name_ph'])}" maxlength="40"{v('name')}></label>
        <label class="field"><span class="field-label">{E(t['cbm_len'])}</span><input type="number" inputmode="decimal" min="0" step="0.1" data-f="l"{v('l')}></label>
        <label class="field"><span class="field-label">{E(t['cbm_wid'])}</span><input type="number" inputmode="decimal" min="0" step="0.1" data-f="w"{v('w')}></label>
        <label class="field"><span class="field-label">{E(t['cbm_hei'])}</span><input type="number" inputmode="decimal" min="0" step="0.1" data-f="h"{v('h')}></label>
        <label class="field"><span class="field-label">{E(t['cbm_qty'])}</span><input type="number" inputmode="numeric" min="0" step="1" data-f="qty"{v('qty')}></label>
        <label class="field"><span class="field-label">{E(t['cbm_weight'])}</span><input type="number" inputmode="decimal" min="0" step="0.1" data-f="kg"{v('kg')}></label>
      </div>
      <p class="cbm-item-out"></p>"""


def cbm_calc_html(t):
    rows_html = "".join(
        f'<div class="cbm-row">{_cbm_row_inner(t, i + 1, d)}</div>' for i, d in enumerate(CBM_DEFAULT_ROWS)
    )
    lf_opts = "".join(
        f'<option value="{v}"' + (" selected" if v == 85 else "") + f">{v}%</option>" for v in [75, 80, 85, 90, 95]
    )
    ct_rows = ""
    for cid, name in [("20gp", t["cbm_ct_20gp"]), ("40gp", t["cbm_ct_40gp"]), ("40hc", t["cbm_ct_40hc"])]:
        ct_rows += (
            f'<tr data-ct="{cid}"><td><span data-name>{E(name)}</span> <span class="best-tag" hidden>{E(t["cbm_res_best_tag"])}</span></td>'
            f'<td class="num" data-col="usable">—</td><td class="num" data-col="byvol">—</td><td class="num" data-col="bywt">—</td>'
            f'<td class="num" data-col="required">—</td><td class="num" data-col="fillv">—</td><td class="num" data-col="fillw">—</td></tr>'
        )
    return f"""
<section class="container overlap">
  <div class="calc-card" id="cbm-calc" data-report-title="{E(t['cbm_report_title'])}" data-report-subtitle="{E(t['cbm_report_subtitle'])}">
    <form class="calc-form" id="cbm-form" autocomplete="off" novalidate>
      <div class="calc-title-bar">
        <div><h2>{E(t['cbm_title'])}</h2><p>{E(t['cbm_subtitle'])}</p></div>
        <span class="pill pill-light">{E(t['cbm_badge'])}</span>
      </div>
      <div class="field">
        <span class="field-label">{E(t['cbm_rows_title'])}</span>
        <div class="cbm-rows" id="cbm-rows">{rows_html}</div>
      </div>
      <div class="btn-group" style="margin-bottom:8px">
        <button type="button" class="btn btn-sm" id="cbm-add">＋ {E(t['cbm_add'])}</button>
      </div>
      <p class="field-hint" style="margin-bottom:14px">{E(t['cbm_free_note'])}</p>
      <div class="field-row" id="cbm-settings">
        <div class="field">
          <label for="cbm-load-factor">{E(t['cbm_load_factor'])}</label>
          <select id="cbm-load-factor">{lf_opts}</select>
        </div>
        <div class="field">
          <label for="cbm-rate">{E(t['cbm_rate'])}</label>
          <input id="cbm-rate" type="number" inputmode="numeric" min="0" step="10000" value="{INLAND_RATE_DEFAULT}">
        </div>
      </div>
      <p class="field-hint" style="margin-top:-6px;margin-bottom:12px">{E(t['cbm_load_factor_hint'])} {E(t['cbm_rate_hint'])}</p>
      <div class="calc-actions">
        <button type="button" class="btn btn-sm" id="cbm-reset">{E(t['cbm_reset'])}</button>
        <button type="button" class="btn btn-sm" id="cbm-copy">{E(t['cbm_copy'])}</button>
        <span class="spacer"></span>
        <button type="button" class="btn btn-sm" id="cbm-save">{E(t['cbm_save'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="cbm-print">{E(t['cbm_print'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="cbm-csv">{E(t['cbm_csv'])} <span class="chip-pro">Pro</span></button>
        <button type="button" class="btn btn-sm" id="cbm-xls">{E(t['cbm_xls'])} <span class="chip-pro">Pro</span></button>
      </div>
    </form>
    <div class="calc-results" aria-live="polite">
      <div class="result-hero">
        <div class="result-hero-item">
          <span class="res-label">{E(t['cbm_res_total_cbm'])}</span>
          <strong class="res-big" id="cbm-out-cbm">—</strong>
          <span class="res-sub"><span id="cbm-out-weight">—</span> · <span id="cbm-out-units">—</span> {E(t['cbm_units_word'])} · <span id="cbm-out-density">—</span></span>
        </div>
        <div class="result-hero-item accent">
          <span class="res-label">{E(t['cbm_res_transport'])}</span>
          <strong class="res-big" id="cbm-out-transport">—</strong>
          <span class="res-sub">{E(t['cbm_per_container_prefix'])} <span id="cbm-out-transport-container">—</span></span>
        </div>
      </div>
      <p class="res-sub" id="cbm-out-best" style="margin:0;font-weight:700"></p>
      <div class="breakdown-wrap">
        <table class="breakdown" id="cbm-container-table">
          <thead><tr><th>{E(t['cbm_res_container'])}</th><th class="num">{E(t['cbm_res_usable'])}</th><th class="num">{E(t['cbm_res_byvol'])}</th><th class="num">{E(t['cbm_res_bywt'])}</th><th class="num">{E(t['cbm_res_required'])}</th><th class="num">{E(t['cbm_res_fillv'])}</th><th class="num">{E(t['cbm_res_fillw'])}</th></tr></thead>
          <tbody>{ct_rows}</tbody>
        </table>
      </div>
      <p class="calc-note">{E(t['cbm_res_table_note'])} {E(t['cbm_res_note'])}</p>
    </div>
  </div>
  <template id="cbm-row-template"><div class="cbm-row">{_cbm_row_inner(t, 1)}</div></template>
</section>"""


# --------------------------------------------------------------------------- sections

def faq_html(t, title, items):
    out = ""
    for q, a in items:
        out += f'<details><summary>{E(q)}</summary><p>{E(a)}</p></details>'
    return f"""
<section class="section" id="faq">
  <div class="container">
    <div class="section-head"><h2>{E(title)}</h2></div>
    <div class="faq">{out}</div>
  </div>
</section>"""


def pro_section_html(t):
    return f"""
<section class="section section-alt" id="pricing">
  <div class="container">
    <div class="section-head">
      <span class="kicker">{E(t['pro_section_kicker'])}</span>
      <h2>{E(t['pro_section_title'])}</h2>
      <p>{E(t['pro_section_lead'])}</p>
    </div>
    <div class="pro-grid">
      <div class="plan">
        <h3>{E(t['pro_free_title'])}</h3>
        <p class="plan-desc">{E(t['pro_free_desc'])}</p>
        <div class="plan-price">$0</div>
        <ul>
          <li>{E(t['pro_free_f1'])}</li>
          <li>{E(t['pro_free_f2'])}</li>
          <li>{E(t['pro_free_f3'])}</li>
          <li>{E(t['pro_free_f4'])}</li>
        </ul>
        <a class="btn" href="#calculator">{E(t['index_cta_calc'])}</a>
      </div>
      <div class="plan plan-pro">
        <h3>{E(t['pro_plan_pro_title'])}</h3>
        <p class="plan-desc">{E(t['pro_plan_pro_desc'])}</p>
        <div class="plan-price">$12 <small>{E(t['pro_one_time'])}</small></div>
        <ul>
          <li>{E(t['pro_f1'])}</li>
          <li>{E(t['pro_f2'])}</li>
          <li>{E(t['pro_f3'])}</li>
          <li>{E(t['pro_f4'])}</li>
          <li>{E(t['pro_f5'])}</li>
        </ul>
        <button type="button" class="btn btn-accent" data-open-pro>{E(t['pro_cta'])}</button>
        <p class="plan-note">{E(t['pro_price_note'])}</p>
      </div>
    </div>
  </div>
</section>"""


def kit_html(t):
    kits = [
        (GUM["cipl"], t["kit1_p"], t["kit1_t"], t["kit1_d"]),
        (GUM["label"], t["kit2_p"], t["kit2_t"], t["kit2_d"]),
        (GUM["bonded"], t["kit3_p"], t["kit3_t"], t["kit3_d"]),
    ]
    items = "".join(
        f'<a class="kit-item" href="{u}" target="_blank" rel="noopener"><span class="kit-price">{E(p)}</span><strong>{E(title)}</strong><span>{E(desc)}</span><em>{E(t["kit_view"])}</em></a>'
        for u, p, title, desc in kits
    )
    return f"""
<section class="section" id="toolkit">
  <div class="container">
    <div class="kit-banner">
      <div class="kit-head"><h2>{E(t['kit_title'])}</h2><span>{E(t['kit_sub'])}</span></div>
      <div class="kit-list">{items}</div>
    </div>
  </div>
</section>"""


def how_html(t):
    cards = [(t["duty_how1_t"], t["duty_how1_d"]), (t["duty_how2_t"], t["duty_how2_d"]), (t["duty_how3_t"], t["duty_how3_d"]), (t["duty_how4_t"], t["duty_how4_d"])]
    out = "".join(f'<div class="card"><h3>{E(a)}</h3><p>{E(b)}</p></div>' for a, b in cards)
    return f"""
<section class="section section-alt" id="how">
  <div class="container">
    <div class="section-head">
      <span class="kicker">{E(t['index_how_kicker'])}</span>
      <h2>{E(t['index_how_title'])}</h2>
      <p>{E(t['index_how_lead'])}</p>
    </div>
    <div class="grid-4">{out}</div>
  </div>
</section>"""


def more_html(lang, slug, t):
    return f"""
<section class="section" id="more">
  <div class="container">
    <div class="section-head"><h2>{E(t['more_title'])}</h2><p>{E(t['more_lead'])}</p></div>
    <div class="grid-3">
      <div class="card">
        <div class="card-icon">🧾</div>
        <h3>{E(t['card_fct_t'])}</h3>
        <p>{E(t['card_fct_d'])}</p>
        <a class="card-link" href="{E(href(lang, slug, lang, 'fct-calculator'))}">{E(t['card_fct_cta'])}</a>
      </div>
      <div class="card">
        <div class="card-icon">📦</div>
        <h3>{E(t['card_cbm_t'])}</h3>
        <p>{E(t['card_cbm_d'])}</p>
        <a class="card-link" href="{E(href(lang, slug, lang, 'cbm-container-calculator'))}">{E(t['card_cbm_cta'])}</a>
      </div>
      <div class="card">
        <div class="card-icon">📘</div>
        <h3>{E(t['card_guide_t'])}</h3>
        <p>{E(t['card_guide_d'])}</p>
        <a class="card-link" href="{E(href(lang, slug, lang, 'guide'))}">{E(t['card_guide_cta'])}</a>
      </div>
    </div>
  </div>
</section>"""


# --------------------------------------------------------------------------- pages

def build_index(lang):
    t = TEXTS[lang]
    slug = "index"
    hero = f"""
<section class="hero">
  <div class="container">
    <div class="hero-badges">
      <span class="pill">⚡ {E(t['hero_pill1'])}</span>
      <span class="pill">🌐 {E(t['hero_pill2'])}</span>
      <span class="pill">✓ {E(t['hero_pill3'])}</span>
    </div>
    <h1>{E(t['index_h1_a'])} <span class="accent">{E(t['index_h1_b'])}</span></h1>
    <p class="lead">{E(t['index_lead'])}</p>
    <div class="hero-stats">
      <span>✓ <b>{E(t['index_stat1'])}</b></span>
      <span>✓ <b>{E(t['index_stat2'])}</b></span>
      <span>✓ <b>{E(t['index_stat3'])}</b></span>
    </div>
    <div class="hero-cta">
      <a class="btn btn-accent" href="#calculator">{E(t['index_cta_calc'])}</a>
      <a class="btn btn-ghost hero-btn-ghost" href="{E(href(lang, slug, lang, 'fct-calculator'))}">{E(t['index_cta_fct'])}</a>
      <a class="btn btn-ghost hero-btn-ghost" href="{E(href(lang, slug, lang, 'cbm-container-calculator'))}">{E(t['index_cta_cbm'])}</a>
    </div>
  </div>
</section>"""
    body = (
        hero
        + duty_calc_html(t)
        + how_html(t)
        + more_html(lang, slug, t)
        + pro_section_html(t)
        + kit_html(t)
        + faq_html(t, t["faq_title"], [(t[f"faq{i}_q"], t[f"faq{i}_a"]) for i in range(1, 6)])
    )
    return page(lang, slug, t["index_meta_title"], t["index_meta_desc"], body)


def build_fct(lang):
    t = TEXTS[lang]
    slug = "fct-calculator"
    hero = f"""
<section class="hero hero-compact">
  <div class="container">
    <div class="hero-badges">
      <span class="pill">🧾 {E(t['fct_badge'])}</span>
      <span class="pill">✓ {E(t['hero_pill3'])}</span>
    </div>
    <h1>{E(t['fct_h1_a'])} <span class="accent">{E(t['fct_h1_b'])}</span></h1>
    <p class="lead">{E(t['fct_lead'])}</p>
  </div>
</section>"""
    rate_rows = [
        ("goods", "0%*", "1%"),
        ("goods_services", "3%", "2%"),
        ("services", "5%", "5%"),
        ("construction_incl", "3%", "2%"),
        ("construction_excl", "5%", "2%"),
        ("royalty", "5%", "10%"),
        ("hotel", "5%", "10%"),
        ("transport_other", "3%", "2%"),
    ]
    rows = ""
    for key, vat, cit in rate_rows:
        label = t["fct_preset_" + key]
        parts = label.split(" — ")
        if len(parts) > 1 and any(tok in parts[-1] for tok in ("VAT", "CIT", "TNDN")):
            parts = parts[:-1]
        short = " — ".join(parts)
        rows += f'<tr><td>{E(short)}</td><td class="num">{vat}</td><td class="num">{cit}</td></tr>'
    table_section = f"""
<section class="section" id="rates">
  <div class="container">
    <div class="section-head"><h2>{E(t['fct_table_title'])}</h2><p>{E(t['fct_table_lead'])}</p></div>
    <div class="breakdown-wrap">
      <table class="breakdown">
        <thead><tr><th>{E(t['fct_th_trade'])}</th><th class="num">{E(t['fct_th_vat'])}</th><th class="num">{E(t['fct_th_cit'])}</th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
    <p class="calc-note" style="margin-top:10px">{E(t['fct_table_note'])}</p>
  </div>
</section>
<section class="section section-alt" id="gross-net">
  <div class="container">
    <div class="section-head"><h2>{E(t['fct_expl_title'])}</h2></div>
    <div class="grid-2">
      <div class="card"><div class="card-icon">🇻🇳</div><h3>{E(t['fct_expl_gross_title'])}</h3><p>{E(t['fct_expl_gross_p'])}</p></div>
      <div class="card"><div class="card-icon">🌍</div><h3>{E(t['fct_expl_net_title'])}</h3><p>{E(t['fct_expl_net_p'])}</p></div>
    </div>
  </div>
</section>"""
    body = (
        hero
        + fct_calc_html(t)
        + table_section
        + faq_html(t, t["fct_faq_title"], [(t[f"fct_faq{i}_q"], t[f"fct_faq{i}_a"]) for i in range(1, 5)])
        + kit_html(t)
    )
    return page(lang, slug, t["fct_meta_title"], t["fct_meta_desc"], body)


def build_cbm(lang):
    t = TEXTS[lang]
    slug = "cbm-container-calculator"
    hero = f"""
<section class="hero hero-compact">
  <div class="container">
    <div class="hero-badges">
      <span class="pill">📦 {E(t['cbm_badge'])}</span>
      <span class="pill">✓ {E(t['hero_pill3'])}</span>
    </div>
    <h1>{E(t['cbm_h1_a'])} <span class="accent">{E(t['cbm_h1_b'])}</span></h1>
    <p class="lead">{E(t['cbm_lead'])}</p>
  </div>
</section>"""
    spec_section = f"""
<section class="section" id="container-spec">
  <div class="container">
    <div class="section-head"><h2>{E(t['cbm_spec_title'])}</h2><p>{E(t['cbm_spec_lead'])}</p></div>
    <div class="breakdown-wrap">
      <table class="breakdown">
        <thead><tr><th>{E(t['cbm_spec_type'])}</th><th>{E(t['cbm_spec_internal'])}</th><th class="num">{E(t['cbm_spec_volume'])}</th><th class="num">{E(t['cbm_spec_payload'])}</th></tr></thead>
        <tbody>
          <tr><td><strong>20ft GP</strong></td><td>5.90 × 2.35 × 2.39</td><td class="num">33.2 CBM</td><td class="num">≈ 28,200 kg</td></tr>
          <tr><td><strong>40ft GP</strong></td><td>12.03 × 2.35 × 2.39</td><td class="num">67.7 CBM</td><td class="num">≈ 26,750 kg</td></tr>
          <tr><td><strong>40ft HC</strong></td><td>12.03 × 2.35 × 2.69</td><td class="num">76.4 CBM</td><td class="num">≈ 26,560 kg</td></tr>
        </tbody>
      </table>
    </div>
    <p class="calc-note" style="margin-top:10px">{E(t['cbm_spec_note'])}</p>
  </div>
</section>
<section class="section section-alt" id="how-to-read">
  <div class="container">
    <div class="section-head"><h2>{E(t['cbm_expl_title'])}</h2></div>
    <div class="grid-3">
      <div class="card"><div class="card-icon">📐</div><h3>{E(t['cbm_expl1_t'])}</h3><p>{E(t['cbm_expl1_d'])}</p></div>
      <div class="card"><div class="card-icon">⚖️</div><h3>{E(t['cbm_expl2_t'])}</h3><p>{E(t['cbm_expl2_d'])}</p></div>
      <div class="card"><div class="card-icon">🚚</div><h3>{E(t['cbm_expl3_t'])}</h3><p>{E(t['cbm_expl3_d'])}</p></div>
    </div>
  </div>
</section>"""
    body = (
        hero
        + cbm_calc_html(t)
        + spec_section
        + faq_html(t, t["cbm_faq_title"], [(t[f"cbm_faq{i}_q"], t[f"cbm_faq{i}_a"]) for i in range(1, 5)])
        + kit_html(t)
    )
    return page(lang, slug, t["cbm_meta_title"], t["cbm_meta_desc"], body)


def build_guide(lang):
    t = TEXTS[lang]
    slug = "guide"
    rp = "" if lang == "en" else "../"
    body_html = (
        t["guide_body"]
        .replace("{{root}}", rp)
        .replace("{{disclaimer}}", E(t["footer_disclaimer"]))
    )
    toc_items = "".join(f'<li><a href="#{anchor}">{E(t["guide_toc" + str(i)])}</a></li>' for i, anchor in enumerate(
        ["cif", "duty", "sct", "vat", "example", "fct", "cbm", "docs"], start=1
    ))
    body = f"""
<section class="hero hero-compact">
  <div class="container">
    <div class="hero-badges">
      <span class="pill">📘 {E(t['nav_guide'])}</span>
      <span class="pill">✓ {E(t['guide_updated'])}</span>
    </div>
    <h1>{E(t['guide_h1'])}</h1>
    <p class="lead">{E(t['guide_lead'])}</p>
  </div>
</section>
<section class="section">
  <div class="container">
    <nav class="toc" aria-label="{E(t['guide_toc_title'])}">
      <strong>{E(t['guide_toc_title'])}</strong>
      <ol>{toc_items}</ol>
    </nav>
    <article class="prose">{body_html}</article>
    <div class="kit-banner" style="margin-top:36px">
      <div class="kit-head"><h2>{E(t['kit_title'])}</h2><span>{E(t['kit_sub'])}</span></div>
      <div class="kit-list">
        <a class="kit-item" href="{GUM['cipl']}" target="_blank" rel="noopener"><span class="kit-price">{E(t['kit1_p'])}</span><strong>{E(t['kit1_t'])}</strong><span>{E(t['kit1_d'])}</span><em>{E(t['kit_view'])}</em></a>
        <a class="kit-item" href="{GUM['label']}" target="_blank" rel="noopener"><span class="kit-price">{E(t['kit2_p'])}</span><strong>{E(t['kit2_t'])}</strong><span>{E(t['kit2_d'])}</span><em>{E(t['kit_view'])}</em></a>
        <a class="kit-item" href="{GUM['bonded']}" target="_blank" rel="noopener"><span class="kit-price">{E(t['kit3_p'])}</span><strong>{E(t['kit3_t'])}</strong><span>{E(t['kit3_d'])}</span><em>{E(t['kit_view'])}</em></a>
      </div>
    </div>
  </div>
</section>"""
    return page(lang, slug, t["guide_meta_title"], t["guide_meta_desc"], body)


# --------------------------------------------------------------------------- assets / ext

def write_js_assets():
    cfg = {
        "siteUrl": BASE,
        "gumroad": {
            "store": "https://halka2.gumroad.com",
            "proCheckoutUrl": GUM["cipl"] + "?wanted=true",
            "licenseProductId": "vietnam-cipl-customs-checklist",
            "licenseEndpoint": "https://api.gumroad.com/v2/licenses/verify",
            "toolkits": [
                {"id": "cipl", "price": "$12", "url": GUM["cipl"]},
                {"id": "label", "price": "$14", "url": GUM["label"]},
                {"id": "bonded", "price": "$19", "url": GUM["bonded"]},
            ],
        },
        "fx": {"usd": 26300, "krw": 19},
        "tariffPresets": TARIFF_PRESETS,
        "fctPresets": FCT_PRESETS,
        "containers": CONTAINERS,
        "cbmDefaults": CBM_DEFAULT_ROWS,
        "inlandRate": {"default": INLAND_RATE_DEFAULT, "currency": "VND"},
        "pro": {"freeCbmRows": 3},
        "pages": {"duty": "index", "fct": "fct-calculator", "cbm": "cbm-container-calculator"},
    }
    (OUT / "assets" / "js").mkdir(parents=True, exist_ok=True)
    (OUT / "assets" / "js" / "config.js").write_text(
        "/* VietTradeCalc configuration — edit Gumroad links / presets here and rebuild (python3 tools/build.py) */\n"
        "window.VTC_CONFIG = " + json.dumps(cfg, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    (OUT / "assets" / "js" / "i18n.js").write_text(
        "/* Dynamic strings for app.js (generated from tools/texts_*.py) */\n"
        "window.VTC_I18N = " + json.dumps(JSTEXT, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )


def write_sitemap():
    lines = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for slug in SLUGS:
        for lang in LANGS:
            lines.append("  <url>")
            lines.append(f"    <loc>{canonical(lang, slug)}</loc>")
            if lang == "en" and slug == "index":
                lines.append("    <changefreq>weekly</changefreq>")
                lines.append("    <priority>1.0</priority>")
            elif slug in ("fct-calculator", "cbm-container-calculator"):
                lines.append("    <priority>0.9</priority>")
            elif slug == "guide":
                lines.append("    <priority>0.8</priority>")
            else:
                lines.append("    <priority>0.7</priority>")
            lines.append(f"    <lastmod>{LASTMOD}</lastmod>")
            for l2 in LANGS:
                lines.append(f'    <xhtml:link rel="alternate" hreflang="{l2}" href="{canonical(l2, slug)}"/>')
            lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{canonical("en", slug)}"/>')
            lines.append("  </url>")
    lines.append("</urlset>")
    (OUT / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")
    (OUT / "robots.txt").write_text(
        "User-agent: *\nAllow: /\n\nSitemap: " + BASE + "/sitemap.xml\n", encoding="utf-8"
    )
    (OUT / ".nojekyll").write_text("", encoding="utf-8")


def main():
    build_fns = {
        "index": build_index,
        "fct-calculator": build_fct,
        "cbm-container-calculator": build_cbm,
        "guide": build_guide,
    }
    count = 0
    for lang in LANGS:
        for slug, fn in build_fns.items():
            p = out_path(lang, slug)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(fn(lang), encoding="utf-8")
            count += 1
            print("wrote", p.relative_to(OUT))
    write_js_assets()
    write_sitemap()
    print("done:", count, "pages")


if __name__ == "__main__":
    main()
