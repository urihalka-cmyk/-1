# VietTradeCalc — Vietnam Import Duty, VAT, FCT & Container Calculators

**Live site:** https://urihalka-cmyk.github.io/-1/  
**Repository:** https://github.com/urihalka-cmyk/-1 (GitHub Pages is published from the `gh-pages` branch; `main` holds the same source)

> If the repository is renamed (e.g. to `viettradecalc`), change `BASE` at the top of `tools/build.py` and `siteUrl` in `assets/js/config.js`, run `python3 tools/build.py`, then push both branches. GitHub Pages will serve the site at the new `https://urihalka-cmyk.github.io/<repo>/` URL.

A free, static **micro-SaaS** web app that helps importers, exporters, customs brokers and logistics teams working with Vietnam estimate their landed cost and tax in seconds — in **English, 한국어 and Tiếng Việt**.

| Page | English | 한국어 | Tiếng Việt |
| --- | --- | --- | --- |
| Home + Import Duty & VAT calculator | [index.html](index.html) | [ko/index.html](ko/index.html) | [vi/index.html](vi/index.html) |
| Foreign Contractor Tax (FCT) calculator | [fct-calculator.html](fct-calculator.html) | [ko/fct-calculator.html](ko/fct-calculator.html) | [vi/fct-calculator.html](vi/fct-calculator.html) |
| CBM & Container load calculator | [cbm-container-calculator.html](cbm-container-calculator.html) | [ko/cbm-container-calculator.html](ko/cbm-container-calculator.html) | [vi/cbm-container-calculator.html](vi/cbm-container-calculator.html) |
| 2026 Import tax & logistics guide | [guide.html](guide.html) | [ko/guide.html](ko/guide.html) | [vi/guide.html](vi/guide.html) |

## Features

### 1. Vietnam Import Duty & VAT Calculator
- CIF / customs value in **USD, KRW or VND** with editable exchange rate
- Tariff treatment presets: **MFN · VKFTA · AKFTA · EVFTA · custom**
- Product-group reference rates (HS 84, 85, 39, 72, 61–62, 64, 94, 33, 19–21) — all editable
- Optional **Special Consumption Tax (TTĐB)** at the import stage: base = CIF + import duty
- **VAT 10% / 8% (reduced, eligible goods until 31 Dec 2026) / 5% / 0%**
- Instant results: import duty, SCT, VAT, **total taxes payable**, **total landed cost**, effective tax rate, with a full breakdown table

### 2. Vietnam Foreign Contractor Tax (FCT) Calculator
- Activity presets (CIT / VAT): goods 1% / —, goods supplied with services 2% / 3%, services 5% / 5%, construction 2% / 3–5%, royalties 10% / 5%, hotel management 10% / 5%, transport & other 2% / 3%, custom
- **Gross vs Net contract** switch (net uses the 2026 gross-up: taxable = net ÷ (1 − VAT − CIT))
- Results: taxable revenue, VAT, CIT, **total FCT**, amount received by the contractor, **total cost to the Vietnamese payer**
- Full rate table, gross vs net worked examples and FAQ

### 3. CBM & Container Load Calculator
- Multi-item lines: L × W × H (cm), quantity, kg per unit (free plan: up to 3 rows)
- Totals: **CBM, weight, units, cargo density**
- **20ft GP / 40ft GP / 40ft HC**: usable CBM, containers needed by volume and by weight, required containers, volume & weight fill %, **best-fit recommendation**
- Editable usable-space factor (default 85%) and **inland trucking rate VND/CBM** → estimated inland transport cost
- Standard container reference table

### Freemium → Pro
- **Free:** all three calculators, instant results, copy summary.
- **Pro:** one-click **printable / PDF quote & tax report**, **CSV and Excel (.xls) export**, **unlimited CBM item rows**, **saved calculations** (localStorage) that reload on the matching calculator.
- Upgrade modal links to Gumroad with **license key verification** against `POST https://api.gumroad.com/v2/licenses/verify` (the key is stored only in this browser's localStorage).
- Until a dedicated "VietTradeCalc Pro" product exists, Pro is bundled with the *2026 Vietnam Import-Export CIPL & Customs Checklist* ($12) on Gumroad; the 3 Gumroad toolkits are promoted on every page.

## Tech / structure

Pure static site — no build tools needed to deploy, no cookies, no analytics, no backend. All calculation runs in the browser.

```
index.html, fct-calculator.html, cbm-container-calculator.html, guide.html   (English, root)
ko/…, vi/…                                                                  (Korean / Vietnamese)
assets/css/style.css
assets/js/config.js      — Gumroad links, license product id, tariff/FCT presets, container specs
assets/js/i18n.js        — dynamic UI strings (generated)
assets/js/app.js         — all calculators, Pro licensing, exports, saved history
assets/img/logo.svg, favicon.svg, og-cover.png
sitemap.xml, robots.txt, .nojekyll
tools/build.py           — static site generator (python3 tools/build.py)
tools/texts_en.py, texts_ko.py, texts_vi.py
tools/make_og.py         — social share image generator (Pillow)
```

### Rebuild after editing texts or presets

```bash
python3 tools/build.py        # writes all 12 HTML pages, config.js, i18n.js, sitemap.xml, robots.txt
python3 tools/make_og.py      # regenerates assets/img/og-cover.png
```

## Switching to a dedicated Gumroad Pro product

1. Create the product in Gumroad (e.g. **VietTradeCalc Pro**, $14, enable *Generate a unique license key per sale*).
2. Update `assets/js/config.js` (generated from `tools/build.py` → `write_js_assets()`):
   - `gumroad.proCheckoutUrl` → `https://halka2.gumroad.com/l/<pro-permalink>?wanted=true`
   - `gumroad.licenseProductId` → `<pro-permalink>`
   - `gumroad.toolkits` — keep the three existing toolkit links as the side/bottom banner
3. Update the checkout link and price text in `tools/build.py` (`pro_modal_html`, `pro_section_html`) and the `pro_price_note` texts, then run `python3 tools/build.py` and push.

The license check accepts a key when the Gumroad API returns `success: true` and the purchase is not refunded, chargebacked or disputed.

## SEO

- Per-language `<title>`, meta description, canonical, `hreflang` alternates (en / ko / vi / x-default)
- Open Graph + Twitter Card meta with `assets/img/og-cover.png`
- JSON-LD: `WebApplication`, `FAQPage`, `Article`
- `sitemap.xml`, `robots.txt`

## Legal note

VietTradeCalc gives planning estimates only and is not tax, legal or accounting advice. Rates and rules quoted (Resolution 204/2025/QH15 VAT reduction until 31 Dec 2026; Circular 20/2026/TT-BTC; Circular 69/2025/TT-BTC; Circular 103/2014/TT-BTC; Law 66/2025/QH15; Law 48/2024/QH15) should be verified with a licensed customs broker / tax adviser or the Vietnamese customs authority before filing. Not affiliated with the Government of Vietnam or Vietnam Customs.
