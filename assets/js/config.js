/* VietTradeCalc configuration — edit Gumroad links / presets here and rebuild (python3 tools/build.py) */
window.VTC_CONFIG = {
  "siteUrl": "https://urihalka-cmyk.github.io/viettradecalc",
  "gumroad": {
    "store": "https://halka2.gumroad.com",
    "proCheckoutUrl": "https://halka2.gumroad.com/l/vietnam-cipl-customs-checklist?wanted=true",
    "licenseProductId": "vietnam-cipl-customs-checklist",
    "licenseEndpoint": "https://api.gumroad.com/v2/licenses/verify",
    "toolkits": [
      {
        "id": "cipl",
        "price": "$12",
        "url": "https://halka2.gumroad.com/l/vietnam-cipl-customs-checklist"
      },
      {
        "id": "label",
        "price": "$14",
        "url": "https://halka2.gumroad.com/l/vietnam-import-labelling-nameplate-guide"
      },
      {
        "id": "bonded",
        "price": "$19",
        "url": "https://halka2.gumroad.com/l/vietnam-bonded-warehouse-survey-toolkit"
      }
    ]
  },
  "fx": {
    "usd": 26300,
    "krw": 19
  },
  "tariffPresets": {
    "h84": {
      "mfn": 5,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h85": {
      "mfn": 10,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h39": {
      "mfn": 10,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h72": {
      "mfn": 10,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h61": {
      "mfn": 20,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h64": {
      "mfn": 20,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h94": {
      "mfn": 20,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h33": {
      "mfn": 20,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    },
    "h19": {
      "mfn": 15,
      "vkfta": 0,
      "akfta": 0,
      "evfta": 0
    }
  },
  "fctPresets": {
    "goods": {
      "vat": 0,
      "cit": 1
    },
    "goods_services": {
      "vat": 3,
      "cit": 2
    },
    "services": {
      "vat": 5,
      "cit": 5
    },
    "construction_incl": {
      "vat": 3,
      "cit": 2
    },
    "construction_excl": {
      "vat": 5,
      "cit": 2
    },
    "royalty": {
      "vat": 5,
      "cit": 10
    },
    "hotel": {
      "vat": 5,
      "cit": 10
    },
    "transport_other": {
      "vat": 3,
      "cit": 2
    }
  },
  "containers": [
    {
      "id": "20gp",
      "cbm": 33.2,
      "payload": 28200
    },
    {
      "id": "40gp",
      "cbm": 67.7,
      "payload": 26750
    },
    {
      "id": "40hc",
      "cbm": 76.4,
      "payload": 26560
    }
  ],
  "cbmDefaults": [
    {
      "name": "",
      "l": "60",
      "w": "40",
      "h": "40",
      "qty": "100",
      "kg": "12"
    },
    {
      "name": "",
      "l": "120",
      "w": "100",
      "h": "110",
      "qty": "8",
      "kg": "180"
    }
  ],
  "inlandRate": {
    "default": 450000,
    "currency": "VND"
  },
  "pro": {
    "freeCbmRows": 3
  },
  "pages": {
    "duty": "index",
    "fct": "fct-calculator",
    "cbm": "cbm-container-calculator"
  }
};
