/* ============================================================
   CLUB DATABASE — representative 2022-2025 manufacturer lineups.
   Not a complete catalog; the picker offers a "Custom / other"
   path for anything missing.

   Shape:
     CLUB_DB[brand][category] = [{ model, specs: [...] }, ...]
   Categories: Driver, Fairway, Hybrid, Irons, Wedge, Putter
   ============================================================ */

// Shared spec presets
const DR = ["9°", "10.5°", "12°"]
const DR_LOW = ["8°", "9°", "10.5°"]
const FW = ["15°", "18°", "21°"]
const FW_T = ["13.5°", "15°", "16.5°", "18°"]
const HY = ["19°", "22°", "25°", "28°"]
const HY_LOW = ["17°", "19°", "21°", "24°"]
const IR = ["4-PW", "5-PW", "5-PW, AW"]
const IR_GI = ["5-PW", "5-PW, AW", "6-PW, AW, SW"]
const IR_PLAYER = ["3-PW", "4-PW"]
const WG = ["50°", "52°", "54°", "56°", "58°", "60°"]
const WG_FULL = ["46°", "48°", "50°", "52°", "54°", "56°", "58°", "60°", "62°"]
const PT = ['33"', '34"', '35"']

export const CLUB_CATEGORIES = ["Driver", "Fairway", "Hybrid", "Irons", "Wedge", "Putter"]

export const CLUB_DB = {
  "TaylorMade": {
    "Driver": [
      { model: "Qi35", specs: DR },
      { model: "Qi35 Max", specs: DR },
      { model: "Qi35 LS", specs: DR_LOW },
      { model: "Qi10", specs: DR },
      { model: "Qi10 Max", specs: DR },
      { model: "Stealth 2", specs: DR },
    ],
    "Fairway": [
      { model: "Qi35", specs: FW },
      { model: "Qi10", specs: FW },
      { model: "Qi10 Max", specs: FW },
      { model: "Stealth 2", specs: FW },
    ],
    "Hybrid": [
      { model: "Qi10 Rescue", specs: HY },
      { model: "Qi10 Max Rescue", specs: HY },
      { model: "Stealth 2 Rescue", specs: HY },
    ],
    "Irons": [
      { model: "P790", specs: IR },
      { model: "P770", specs: IR },
      { model: "P7MC", specs: IR_PLAYER },
      { model: "P7MB", specs: IR_PLAYER },
      { model: "Qi", specs: IR_GI },
      { model: "Qi HL", specs: IR_GI },
    ],
    "Wedge": [
      { model: "MG4", specs: WG },
      { model: "MG3", specs: WG },
      { model: "Hi-Toe 3", specs: ["50°", "52°", "54°", "56°", "58°", "60°", "62°"] },
    ],
    "Putter": [
      { model: "Spider Tour", specs: PT },
      { model: "Spider Tour X", specs: PT },
      { model: "Spider GT", specs: PT },
      { model: "TP Reserve", specs: PT },
    ],
  },

  "Callaway": {
    "Driver": [
      { model: "Elyte", specs: DR },
      { model: "Elyte Triple Diamond", specs: DR_LOW },
      { model: "Paradym Ai Smoke Max", specs: DR },
      { model: "Paradym Ai Smoke Triple Diamond", specs: DR_LOW },
      { model: "Paradym Ai Smoke Max D", specs: DR },
      { model: "Paradym", specs: DR },
    ],
    "Fairway": [
      { model: "Elyte", specs: FW },
      { model: "Paradym Ai Smoke Max", specs: FW },
      { model: "Paradym Ai Smoke Ti", specs: FW_T },
      { model: "Paradym", specs: FW },
    ],
    "Hybrid": [
      { model: "Elyte", specs: HY },
      { model: "Paradym Ai Smoke", specs: HY },
      { model: "Apex 24", specs: HY_LOW },
    ],
    "Irons": [
      { model: "Elyte", specs: IR_GI },
      { model: "Apex Ai200", specs: IR },
      { model: "Apex Ai300", specs: IR },
      { model: "Apex Pro '24", specs: IR_PLAYER },
      { model: "Apex CB '24", specs: IR_PLAYER },
      { model: "Paradym Ai Smoke", specs: IR_GI },
    ],
    "Wedge": [
      { model: "Opus", specs: WG },
      { model: "Opus Platinum", specs: WG },
      { model: "Jaws Raw", specs: WG },
      { model: "Jaws Forged", specs: WG },
    ],
  },

  "Titleist": {
    "Driver": [
      { model: "GT2", specs: ["9°", "10°", "11°"] },
      { model: "GT3", specs: ["8°", "9°", "10°"] },
      { model: "GT4", specs: ["9°", "10°"] },
      { model: "TSR2", specs: ["8°", "9°", "10°", "11°"] },
      { model: "TSR3", specs: ["8°", "9°", "10°"] },
    ],
    "Fairway": [
      { model: "GT2", specs: ["15°", "16.5°", "18°", "21°"] },
      { model: "GT3", specs: ["13.5°", "15°", "16.5°", "18°"] },
      { model: "TSR2", specs: ["15°", "16.5°", "18°", "21°"] },
      { model: "TSR3", specs: ["13.5°", "15°", "16.5°", "18°"] },
    ],
    "Hybrid": [
      { model: "GT2", specs: ["18°", "21°", "24°"] },
      { model: "GT3", specs: ["19°", "21°", "24°"] },
      { model: "TSR2", specs: ["18°", "21°", "24°"] },
      { model: "TSR3", specs: ["19°", "21°", "24°"] },
    ],
    "Irons": [
      { model: "T100", specs: IR_PLAYER },
      { model: "T150", specs: IR },
      { model: "T200", specs: IR },
      { model: "T350", specs: IR_GI },
      { model: "620 CB", specs: IR_PLAYER },
      { model: "620 MB", specs: IR_PLAYER },
    ],
    "Wedge": [
      { model: "Vokey SM10", specs: WG_FULL },
      { model: "Vokey SM9", specs: WG_FULL },
      { model: "Vokey WedgeWorks", specs: ["54°", "56°", "58°", "60°", "62°"] },
    ],
  },

  "Ping": {
    "Driver": [
      { model: "G440 Max", specs: DR },
      { model: "G440 LST", specs: ["9°", "10.5°"] },
      { model: "G440 SFT", specs: ["10.5°"] },
      { model: "G430 Max 10K", specs: DR },
      { model: "G430 Max", specs: DR },
      { model: "G430 LST", specs: ["9°", "10.5°"] },
    ],
    "Fairway": [
      { model: "G440 Max", specs: FW },
      { model: "G440 SFT", specs: ["16°", "19°", "22°"] },
      { model: "G430 Max", specs: FW },
      { model: "G430 SFT", specs: ["16°", "19°", "22°"] },
    ],
    "Hybrid": [
      { model: "G440", specs: ["19°", "22°", "26°", "30°"] },
      { model: "G430", specs: ["19°", "22°", "26°", "30°"] },
      { model: "G425", specs: ["19°", "22°", "26°", "30°"] },
    ],
    "Irons": [
      { model: "Blueprint T", specs: IR_PLAYER },
      { model: "Blueprint S", specs: IR_PLAYER },
      { model: "i530", specs: IR },
      { model: "i230", specs: IR },
      { model: "G730", specs: IR_GI },
      { model: "G430", specs: IR_GI },
    ],
    "Wedge": [
      { model: "s159", specs: WG_FULL },
      { model: "Glide 4.0", specs: WG },
      { model: "ChipR", specs: ["38.5°"] },
    ],
    "Putter": [
      { model: "PLD Milled Anser", specs: PT },
      { model: "PLD Milled DS72", specs: PT },
      { model: "PLD Milled Oslo 3", specs: PT },
      { model: "Tyne 4", specs: PT },
    ],
  },

  "Cobra": {
    "Driver": [
      { model: "DS-Adapt X", specs: DR },
      { model: "DS-Adapt LS", specs: DR_LOW },
      { model: "DS-Adapt Max-K", specs: DR },
      { model: "Darkspeed X", specs: DR },
      { model: "Darkspeed LS", specs: DR_LOW },
      { model: "Darkspeed Max", specs: DR },
    ],
    "Fairway": [
      { model: "DS-Adapt X", specs: FW },
      { model: "Darkspeed X", specs: FW },
      { model: "Darkspeed Max", specs: FW },
      { model: "Aerojet", specs: FW },
    ],
    "Hybrid": [
      { model: "DS-Adapt", specs: HY_LOW },
      { model: "Darkspeed", specs: HY_LOW },
      { model: "Aerojet", specs: HY_LOW },
    ],
    "Irons": [
      { model: "King Tour", specs: IR_PLAYER },
      { model: "King Forged Tec", specs: IR },
      { model: "King Forged Tec X", specs: IR },
      { model: "Darkspeed", specs: IR_GI },
      { model: "Aerojet", specs: IR_GI },
    ],
    "Wedge": [
      { model: "Snakebite", specs: WG },
      { model: "Snakebite X", specs: WG },
      { model: "King MIM", specs: WG },
    ],
    "Putter": [
      { model: "3D Printed Agera", specs: PT },
      { model: "3D Printed Grandsport-35", specs: PT },
      { model: "3D Printed Vintage Nova", specs: PT },
    ],
  },

  "Mizuno": {
    "Driver": [
      { model: "ST-Max 230", specs: ["9.5°", "10.5°", "12°"] },
      { model: "ST-Z 230", specs: ["9.5°", "10.5°"] },
      { model: "ST-X 230", specs: ["10.5°", "12°"] },
      { model: "ST-G", specs: ["9°", "10.5°"] },
    ],
    "Fairway": [
      { model: "ST-Max 230", specs: ["15°", "18°"] },
      { model: "ST-Z 230", specs: ["15°", "18°"] },
      { model: "ST-G", specs: ["13.5°", "15°", "18°"] },
    ],
    "Irons": [
      { model: "Pro 241", specs: IR_PLAYER },
      { model: "Pro 243", specs: IR },
      { model: "Pro 245", specs: IR },
      { model: "JPX925 Hot Metal", specs: IR_GI },
      { model: "JPX925 Hot Metal Pro", specs: IR },
      { model: "JPX923 Forged", specs: IR },
    ],
    "Wedge": [
      { model: "T24", specs: WG_FULL },
      { model: "T22", specs: WG },
    ],
    "Putter": [
      { model: "M-Craft I", specs: PT },
      { model: "M-Craft II", specs: PT },
      { model: "M-Craft OMOI", specs: PT },
    ],
  },

  "Srixon": {
    "Driver": [
      { model: "ZXi", specs: ["8.5°", "9.5°", "10.5°"] },
      { model: "ZXi LS", specs: ["8.5°", "9.5°"] },
      { model: "ZXi Max", specs: ["9.5°", "10.5°", "12°"] },
      { model: "ZX5 Mk II", specs: ["9.5°", "10.5°"] },
      { model: "ZX7 Mk II", specs: ["8.5°", "9.5°", "10.5°"] },
    ],
    "Fairway": [
      { model: "ZXi", specs: FW },
      { model: "ZX Mk II", specs: FW },
    ],
    "Hybrid": [
      { model: "ZXi", specs: ["19°", "22°", "25°"] },
      { model: "ZX Mk II", specs: ["19°", "22°", "25°"] },
    ],
    "Irons": [
      { model: "ZXi4", specs: IR },
      { model: "ZXi5", specs: IR },
      { model: "ZXi7", specs: IR_PLAYER },
      { model: "ZX5 Mk II", specs: IR },
      { model: "ZX7 Mk II", specs: IR_PLAYER },
      { model: "Z-Forged II", specs: IR_PLAYER },
    ],
  },

  "Cleveland": {
    "Driver": [
      { model: "Launcher XL 2", specs: DR },
      { model: "Launcher XL 2 Draw", specs: ["10.5°", "12°"] },
    ],
    "Fairway": [
      { model: "Halo XL", specs: FW },
      { model: "Launcher XL Halo", specs: FW },
    ],
    "Hybrid": [
      { model: "Halo XL", specs: HY },
      { model: "Halo XL Hy-Wood", specs: ["18°", "20°"] },
      { model: "Launcher XL Halo", specs: HY },
    ],
    "Irons": [
      { model: "ZipCore XL", specs: IR_GI },
      { model: "Halo XL Full-Face", specs: IR_GI },
      { model: "Launcher XL", specs: IR_GI },
    ],
    "Wedge": [
      { model: "RTZ", specs: WG_FULL },
      { model: "RTX 6 ZipCore", specs: WG_FULL },
      { model: "RTX Full-Face 2", specs: WG },
      { model: "CBX 4 ZipCore", specs: WG },
      { model: "CBX Full-Face 2", specs: ["54°", "56°", "58°", "60°", "64°"] },
      { model: "Smart Sole Full-Face", specs: ["42°", "50°", "58°", "64°"] },
    ],
    "Putter": [
      { model: "HB Soft 2", specs: PT },
      { model: "HB Soft Milled", specs: PT },
      { model: "Frontline Elite", specs: PT },
    ],
  },

  "Wilson": {
    "Driver": [
      { model: "Dynapower Carbon", specs: DR },
      { model: "Dynapower Titanium", specs: ["9°", "10.5°", "13°"] },
    ],
    "Fairway": [
      { model: "Dynapower", specs: FW },
      { model: "Launch Pad 2", specs: FW },
    ],
    "Hybrid": [
      { model: "Dynapower", specs: HY },
      { model: "Launch Pad 2", specs: HY },
    ],
    "Irons": [
      { model: "Staff Model Blade", specs: IR_PLAYER },
      { model: "Staff Model CB", specs: IR_PLAYER },
      { model: "Dynapower", specs: IR_GI },
      { model: "D9 Forged", specs: IR },
    ],
    "Wedge": [
      { model: "Staff Model", specs: WG },
      { model: "Staff Model Hi-Toe", specs: ["54°", "56°", "58°", "60°", "64°"] },
    ],
    "Putter": [
      { model: "Infinite Buckingham", specs: PT },
      { model: "Infinite Windy City", specs: PT },
      { model: "Infinite Michigan Ave", specs: PT },
    ],
  },

  "PXG": {
    "Driver": [
      { model: "0311 Black Ops", specs: DR },
      { model: "0311 Black Ops Tour-1", specs: DR_LOW },
      { model: "0311 GEN6", specs: DR },
      { model: "0211", specs: DR },
    ],
    "Fairway": [
      { model: "0311 Black Ops", specs: FW },
      { model: "0311 GEN6", specs: FW },
      { model: "0211", specs: FW },
    ],
    "Hybrid": [
      { model: "0311 Black Ops", specs: ["19°", "22°", "25°"] },
      { model: "0311 GEN6", specs: ["19°", "22°", "25°", "28°"] },
      { model: "0211", specs: HY },
    ],
    "Irons": [
      { model: "0311 GEN6 P", specs: IR },
      { model: "0311 GEN6 XP", specs: IR_GI },
      { model: "0317 ST", specs: IR_PLAYER },
      { model: "0317 CB", specs: IR_PLAYER },
    ],
    "Wedge": [
      { model: "Sugar Daddy II", specs: WG },
      { model: "0311 3X Forged", specs: WG_FULL },
    ],
    "Putter": [
      { model: "Battle Ready II Blackjack", specs: PT },
      { model: "Battle Ready II Closer", specs: PT },
      { model: "Battle Ready II Bat Attack", specs: PT },
      { model: "Allan", specs: PT },
    ],
  },

  "Odyssey": {
    "Putter": [
      { model: "Ai-ONE #1", specs: PT },
      { model: "Ai-ONE #7", specs: PT },
      { model: "Ai-ONE Milled Three T", specs: PT },
      { model: "White Hot OG #1", specs: PT },
      { model: "White Hot OG 2-Ball", specs: PT },
      { model: "Jailbird 380", specs: PT },
    ],
  },

  "Scotty Cameron": {
    "Putter": [
      { model: "Super Select Newport", specs: PT },
      { model: "Super Select Newport 2", specs: PT },
      { model: "Super Select Squareback 2", specs: PT },
      { model: "Phantom 5", specs: PT },
      { model: "Phantom 7", specs: PT },
      { model: "Phantom 11", specs: PT },
    ],
  },

  "Bettinardi": {
    "Putter": [
      { model: "Queen B #6", specs: PT },
      { model: "Queen B #11", specs: PT },
      { model: "Studio Stock 9", specs: PT },
      { model: "Studio Stock 28", specs: PT },
      { model: "BB1", specs: PT },
      { model: "Inovai 8.0", specs: PT },
    ],
  },

  "L.A.B. Golf": {
    "Putter": [
      { model: "DF3", specs: PT },
      { model: "DF 2.1", specs: PT },
      { model: "Mezz.1", specs: PT },
      { model: "Mezz.1 Max", specs: PT },
      { model: "Link.1", specs: PT },
      { model: "OZ.1", specs: PT },
    ],
  },

  "Tour Edge": {
    "Driver": [
      { model: "Exotics C723", specs: ["9.5°", "10.5°", "12°"] },
      { model: "Exotics E723", specs: ["9.5°", "10.5°", "12°"] },
      { model: "Hot Launch C523", specs: ["9.5°", "10.5°", "12°"] },
      { model: "Hot Launch E523", specs: ["10.5°", "12°", "15°"] },
    ],
    "Fairway": [
      { model: "Exotics C723", specs: FW },
      { model: "Exotics E723", specs: FW },
      { model: "Hot Launch C523", specs: FW },
    ],
    "Hybrid": [
      { model: "Exotics C723", specs: HY_LOW },
      { model: "Exotics E723", specs: HY },
      { model: "Hot Launch E523", specs: HY },
    ],
    "Irons": [
      { model: "Exotics C723", specs: IR },
      { model: "Exotics E723", specs: IR_GI },
      { model: "Hot Launch C523", specs: IR_GI },
      { model: "Hot Launch E523", specs: IR_GI },
    ],
    "Wedge": [
      { model: "Hot Launch SuperSpin VibRCor C523", specs: WG },
      { model: "Hot Launch SuperSpin VibRCor E523", specs: WG },
    ],
    "Putter": [
      { model: "Wingman 300", specs: PT },
      { model: "Wingman 400", specs: PT },
      { model: "Wingman 500", specs: PT },
    ],
  },

  "Takomo": {
    "Irons": [
      { model: "101", specs: IR },
      { model: "101T", specs: IR },
      { model: "201", specs: IR },
      { model: "301 CB", specs: IR_PLAYER },
      { model: "301 MB", specs: IR_PLAYER },
    ],
  },
}
