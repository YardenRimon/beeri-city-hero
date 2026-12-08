// נתוני המשחק: 4 חיים התחלתיים (מוות מאפס, סגירה שומרת), סגנונות, חרבות יסודות, תלבושות, מכונאי סודי, משדרים ושמועות

const BASE_MOVE = {
  id: "basic_punch",
  name: "אגרוף רגיל",
  emoji: "👊",
  damage: 8,
  staminaCost: 4,
  desc: "המכה הבסיסית של בן אדם רגיל.",
  effect: null
};

const FIGHTING_STYLES = {
  judo: {
    id: "judo",
    name: "לוחם ג'ודו",
    shortName: "ג'ודו",
    emoji: "🥋",
    color: "#38bdf8",
    outfitColor: "#f8fafc",
    accentColor: "#2563eb",
    desc: "סגנון הטלות, ריתוקים ושליטה! הופך את הכוח של היריב נגדו.",
    starterMoveId: "judo_sweep",
    moves: [
      {
        id: "judo_sweep",
        name: "גריפת רגל",
        emoji: "👟",
        price: 0,
        damage: 12,
        staminaCost: 5,
        effect: null,
        desc: "מוציאה את היריב משיווי משקל ומפילה אותו."
      },
      {
        id: "judo_seoi",
        name: "הטלת כתף (סאוי נאגה)",
        emoji: "🥋",
        price: 45,
        damage: 19,
        staminaCost: 9,
        effect: null,
        desc: "הטלה חזקה מעבר לכתף שגורמת לנזק משמעותי."
      },
      {
        id: "judo_hip",
        name: "זריקת מותן",
        emoji: "💥",
        price: 85,
        damage: 25,
        staminaCost: 12,
        effect: "weaken",
        desc: "הטלה עוצמתית שמחלישה את המכה הבאה של היריב!"
      },
      {
        id: "judo_hold",
        name: "נעילת ריתוק",
        emoji: "🔒",
        price: 130,
        damage: 28,
        staminaCost: 16,
        effect: "stun",
        desc: "מרתקת את היריב למזרן והוא מפסיד את התור הבא!"
      },
      {
        id: "judo_ippon",
        name: "איפון מושלם!",
        emoji: "🏆",
        price: 200,
        damage: 52,
        staminaCost: 23,
        effect: null,
        desc: "ההטלה האגדית של הג'ודו — נזק אדיר במכה אחת!"
      }
    ]
  },

  capoeira: {
    id: "capoeira",
    name: "לוחם קפוארה",
    shortName: "קפוארה",
    emoji: "🤸",
    color: "#f59e0b",
    outfitColor: "#facc15",
    accentColor: "#16a34a",
    desc: "סגנון אקרובטי ומהיר! משלב קצב, בעיטות מסתובבות, התחמקויות ותלבושות קפוארה מגניבות.",
    starterMoveId: "cap_ginga",
    moves: [
      {
        id: "cap_ginga",
        name: "ג'ינגה קצבית",
        emoji: "🌀",
        price: 0,
        damage: 11,
        staminaCost: 4,
        effect: "recover_stamina",
        desc: "תנועת קפוארה בסיסית: פוגעת ביריב ומחזירה קצת סיבולת!"
      },
      {
        id: "cap_meialua",
        name: "בעיטת מיה-לואה",
        emoji: "🦵",
        price: 45,
        damage: 18,
        staminaCost: 8,
        effect: null,
        desc: "בעיטה קשתית מהירה שפוגעת בעוצמה."
      },
      {
        id: "cap_au",
        name: "גלגלון קרב (אאו)",
        emoji: "🤸",
        price: 85,
        damage: 21,
        staminaCost: 11,
        effect: "dodge",
        desc: "פוגע ביריב ומתחמק אוטומטית מהמכה הבאה!"
      },
      {
        id: "cap_salto",
        name: "בעיטת סלטה באוויר",
        emoji: "⚡",
        price: 130,
        damage: 32,
        staminaCost: 15,
        effect: "crit",
        desc: "זינוק אווירי עם סיכוי גבוה למכה קריטית!"
      },
      {
        id: "cap_storm",
        name: "סופת קפוארה",
        emoji: "🌪️",
        price: 200,
        damage: 48,
        staminaCost: 22,
        effect: "crit",
        desc: "מהלך העל של הקפוארה: רצף בעיטות מסתובבות אדירות!"
      }
    ]
  },

  ninja: {
    id: "ninja",
    name: "נינג'ה",
    shortName: "נינג'ה",
    emoji: "🥷",
    color: "#a855f7",
    outfitColor: "#1e1b4b",
    accentColor: "#c084fc",
    desc: "לוחם צללים מהיר וערמומי! יכול לבחור חרבות אש, קרח, מים ולבה ותלבושות נינג'ה.",
    starterMoveId: "ninja_shuriken",
    moves: [
      {
        id: "ninja_shuriken",
        name: "זריקת שוריקן",
        emoji: "✴️",
        price: 0,
        damage: 12,
        staminaCost: 4,
        effect: null,
        desc: "זריקה מהירה ומדויקת שצורכת מעט מאוד סיבולת."
      },
      {
        id: "ninja_smoke",
        name: "פצצת עשן",
        emoji: "💨",
        price: 45,
        damage: 11,
        staminaCost: 7,
        effect: "dodge",
        desc: "תוקף ונעלם בענן עשן — מתחמק מהמכה הבאה של היריב!"
      },
      {
        id: "ninja_shadow",
        name: "מכת צל כפולה",
        emoji: "🌑",
        price: 85,
        damage: 26,
        staminaCost: 12,
        effect: null,
        desc: "תקיפה זריזה משני כיוונים בבת אחת."
      },
      {
        id: "ninja_katana",
        name: "חתך קאטנה מהיר",
        emoji: "⚔️",
        price: 130,
        damage: 35,
        staminaCost: 16,
        effect: "crit",
        desc: "חיתוך בזק עם סיכוי גבוה למכה קריטית!"
      },
      {
        id: "ninja_storm",
        name: "סערת להבי הצל",
        emoji: "🌌",
        price: 200,
        damage: 50,
        staminaCost: 22,
        effect: "crit",
        desc: "מתקפת הנינג'ה האולטימטיבית — מטר של להבים מהצללים!"
      }
    ]
  }
};

// כלי לחימה: סכינים קטנות, חרב, גרזן קרב + חרבות יסודות לנינג'ה (אש, קרח, מים, לבה)!
const WEAPONS = [
  {
    id: "small_knives",
    name: "סכינים קטנות",
    emoji: "🗡️",
    price: 55,
    bonusDmg: 5,
    bonusSpeed: 0.25,
    element: null,
    styleOnly: null,
    color: "#cbd5e1",
    desc: "סכיני הטלה מהירות וקלות — מוסיפות +5 נזק ומעט מהירות ריצה!"
  },
  {
    id: "sword",
    name: "חרב קרב",
    emoji: "⚔️",
    price: 95,
    bonusDmg: 9,
    bonusSpeed: 0,
    element: null,
    styleOnly: null,
    color: "#94a3b8",
    desc: "חרב חדה ומאוזנת — מוסיפה +9 נזק לכל המתקפות בקרבות!"
  },
  {
    id: "battle_axe",
    name: "גרזן קרב",
    emoji: "🪓",
    price: 165,
    bonusDmg: 15,
    bonusSpeed: 0,
    element: null,
    styleOnly: null,
    color: "#d97706",
    desc: "גרזן קרב עוצמתי במיוחד — מוסיף +15 נזק כבד לכל מהלך!"
  },
  {
    id: "fire_sword",
    name: "חרב אש",
    emoji: "🔥",
    price: 120,
    bonusDmg: 12,
    bonusSpeed: 0,
    element: "fire",
    styleOnly: "ninja",
    color: "#f97316",
    desc: "חרב נינג'ה בוערת! +12 נזק ומוסיפה כוויית אש (+4 נזק בונוס בכל מכה)."
  },
  {
    id: "ice_sword",
    name: "חרב קרח",
    emoji: "❄️",
    price: 125,
    bonusDmg: 11,
    bonusSpeed: 0,
    element: "ice",
    styleOnly: "ninja",
    color: "#38bdf8",
    desc: "חרב נינג'ה מקפיאה! +11 נזק וסיכוי להקפיא את היריב לתור שלם!"
  },
  {
    id: "water_sword",
    name: "חרב מים",
    emoji: "💧",
    price: 125,
    bonusDmg: 11,
    bonusSpeed: 0.2,
    element: "water",
    styleOnly: "ninja",
    color: "#0ea5e9",
    desc: "חרב נינג'ה זורמת! +11 נזק ומחזירה +5 סיבולת בכל תקיפה!"
  },
  {
    id: "lava_sword",
    name: "חרב לבה",
    emoji: "🌋",
    price: 210,
    bonusDmg: 20,
    bonusSpeed: 0,
    element: "lava",
    styleOnly: "ninja",
    color: "#dc2626",
    desc: "החרב הנדירה ביותר לנינג'ה! +20 נזק אדיר + התפרצות לבה לוהטת!"
  }
];

// תלבושות לקפוארה, נינג'ה, ג'ודו ולכל הלוחמים
const OUTFITS = [
  {
    id: "capoeira_brazil",
    name: "תלבושת קפוארה ברזיל",
    emoji: "🇧🇷",
    styleOnly: "capoeira",
    price: 60,
    bodyColor: "#16a34a",
    trimColor: "#facc15",
    bonusStamina: 10,
    desc: "תלבושת קפוארה חגיגית וגמישה! +10 סיבולת מקסימלית."
  },
  {
    id: "capoeira_flame",
    name: "תלבושת קפוארה זהב",
    emoji: "✨",
    styleOnly: "capoeira",
    price: 130,
    bodyColor: "#ea580c",
    trimColor: "#fde047",
    bonusStamina: 18,
    desc: "תלבושת קפוארה נוצצת לאלופים! +18 סיבולת מקסימלית."
  },
  {
    id: "judo_blackbelt",
    name: "חליפת ג'ודו חגורה שחורה",
    emoji: "🥋",
    styleOnly: "judo",
    price: 85,
    bodyColor: "#f8fafc",
    trimColor: "#0f172a",
    bonusStamina: 14,
    desc: "חליפת מאסטר ג'ודו אמיתי! +14 סיבולת מקסימלית."
  },
  {
    id: "ninja_shadow_suit",
    name: "תלבושת נינג'ה שחורה",
    emoji: "🥷",
    styleOnly: "ninja",
    price: 65,
    bodyColor: "#0f172a",
    trimColor: "#a855f7",
    bonusStamina: 10,
    desc: "מיוחדת לנינג'ה! חליפת צללים מגניבה +10 סיבולת מקסימלית."
  },
  {
    id: "ninja_crimson_suit",
    name: "תלבושת נינג'ה אדומה",
    emoji: "🔥",
    styleOnly: "ninja",
    price: 120,
    bodyColor: "#7f1d1d",
    trimColor: "#facc15",
    bonusStamina: 16,
    desc: "מיוחדת לנינג'ה! חליפת אש מלכותית +16 סיבולת מקסימלית."
  },
  {
    id: "ninja_cyber_suit",
    name: "חליפת נינג'ה סייבר",
    emoji: "⚡",
    styleOnly: "ninja",
    price: 185,
    bodyColor: "#0e7490",
    trimColor: "#38bdf8",
    bonusStamina: 24,
    desc: "מיוחדת לנינג'ה! זוהרת בכחול ניאון +24 סיבולת מקסימלית."
  },
  {
    id: "hero_jacket",
    name: "ז'קט אלוף העיר",
    emoji: "🧥",
    styleOnly: null,
    price: 90,
    bodyColor: "#1d4ed8",
    trimColor: "#facc15",
    bonusStamina: 12,
    desc: "תלבושת חגיגית שמתאימה לכל דמות +12 סיבולת מקסימלית."
  }
];

// שדרוגי המכונאי הסודי (יש ממש מעט מכונאים בעיר!)
const SECRET_UPGRADES = [
  // עולם 1 — מכונאי 1: הגנה וטורבו
  {
    id: "turbo_boots",
    mechanicKey: "city_mech_1",
    name: "מגפי טורבו",
    emoji: "👟",
    price: 80,
    desc: "מגבירים את מהירות הריצה בעיר — מושלם לברוח מרובוטים!"
  },
  {
    id: "robot_shield",
    mechanicKey: "city_mech_1",
    name: "מגן נגד רובוטים",
    emoji: "🛡️",
    price: 110,
    desc: "חוסם פגיעת רובוט אחת בכל התפרצות רובוטים בעיר!"
  },
  {
    id: "emp_transmitter",
    mechanicKey: "city_mech_1",
    name: "משדר שיבוש רובוטים",
    emoji: "📡",
    price: 140,
    mechanicOnly: true,
    desc: "בלעדי למכונאים סודיים! לחיצה אחת בזמן התפרצות מרחיקה את הרובוטים!"
  },
  {
    id: "cyber_core",
    mechanicKey: "city_mech_1",
    name: "ליבת כוח סודית",
    emoji: "🔋",
    price: 160,
    desc: "מוסיפה +2 חיים מקסימליים ו-+15 סיבולת מקסימלית מיד!"
  },

  // עולם 1 — מכונאי 2: קרבות וכסף
  {
    id: "power_gloves",
    mechanicKey: "city_mech_2",
    name: "כפפות כוח מגנטיות",
    emoji: "🥊",
    price: 95,
    desc: "מוסיפות +8 נזק קבוע לכל הפעלולים והמהלכים שלך בקרב!"
  },
  {
    id: "coin_magnet",
    mechanicKey: "city_mech_2",
    name: "מגנט שקלים",
    emoji: "🧲",
    price: 105,
    desc: "מוסיף +30% כסף בונוס מכל ניצחון בקרבות!"
  },
  {
    id: "adrenaline_pack",
    mechanicKey: "city_mech_2",
    name: "סוללת אדרנלין",
    emoji: "⚡",
    price: 125,
    desc: "נשימה ומנוחה בקרב מחזירה +26 סיבולת במקום 16!"
  },
  {
    id: "crit_chip",
    mechanicKey: "city_mech_2",
    name: "שבב מכה קריטית",
    emoji: "💎",
    price: 150,
    mechanicOnly: true,
    desc: "בלעדי למכונאים סודיים! סיכוי של 25% למכה חזקה פי 1.5 בכל תור!"
  },

  // עולם 2 — מכונאי 1: סייבר והגנה עתידנית
  {
    id: "jet_boots",
    mechanicKey: "w2_mech_1",
    name: "מגפי סילון (ג'ט)",
    emoji: "🚀",
    price: 130,
    desc: "מהירות על ברחובות העיר עם מנוע סילון עתידני!"
  },
  {
    id: "plasma_armor",
    mechanicKey: "w2_mech_1",
    name: "שריון פלזמה",
    emoji: "🦺",
    price: 170,
    desc: "מוסיף מיד +3 חיים מקסימליים ו-+20 סיבולת מקסימלית!"
  },
  {
    id: "freeze_emitter",
    mechanicKey: "w2_mech_1",
    name: "מקרן הקפאה",
    emoji: "❄️",
    price: 185,
    mechanicOnly: true,
    desc: "בלעדי למכונאים סודיים! סיכוי להקפיא את היריב או הרובוט בכל מכה!"
  },
  {
    id: "infinite_cell",
    mechanicKey: "w2_mech_1",
    name: "ליבת אנרגיה עתידנית",
    emoji: "🌟",
    price: 210,
    desc: "מחזירה אוטומטית +6 סיבולת בכל תור בזמן קרב!"
  },

  // עולם 2 — מכונאי 2: נשק חלל ורובוטים
  {
    id: "laser_amp",
    mechanicKey: "w2_mech_2",
    name: "מאיץ לייזר",
    emoji: "🔫",
    price: 145,
    desc: "מוסיף +14 נזק לייזר לכל הפעלולים והמהלכים שלך!"
  },
  {
    id: "robot_bounty",
    mechanicKey: "w2_mech_2",
    name: "משכפל פרסי רובוטים",
    emoji: "🤖",
    price: 160,
    desc: "מכפיל (x2) את הכסף שאתה מרוויח מניצחון על רובוטים!"
  },
  {
    id: "nano_healer",
    mechanicKey: "w2_mech_2",
    name: "ננו-בוטים מרפאים",
    emoji: "🩺",
    price: 190,
    desc: "מרפא לך אוטומטית +1 חיים אחרי כל ניצחון בקרב!"
  },
  {
    id: "supernova_core",
    mechanicKey: "w2_mech_2",
    name: "ליבת סופר-נובה",
    emoji: "🌌",
    price: 240,
    mechanicOnly: true,
    desc: "בלעדי למכונאים סודיים! +20 נזק על בכל קרב וגם +2 חיים מקסימליים!"
  }
];

const MECHANIC_PROFILES = {
  city_mech_1: {
    title: "🔧 מכונאי סודי — טורבו והגנה",
    intro: "אני מתמחה במגפי טורבו, מגנים נגד רובוטים ומשדר שיבוש! בפינה הצפון-מערבית מסתתר מכונאי נוסף עם שדרוגי קרבות וכסף!"
  },
  city_mech_2: {
    title: "⚙️ מכונאי סודי — קרבות וכסף",
    intro: "מצאת את המכונאי השני של עיר הגיבורים! אצלי יש שדרוגים אחרים לגמרי: כפפות כוח, מגנט שקלים ואדרנלין!"
  },
  w2_mech_1: {
    title: "🔧 מכונאי העתיד — סייבר והגנה",
    intro: "ברוך הבא למחסה הסייבר! אצלי תמצא מגפי סילון, שריון פלזמה ומקרן הקפאה — ובצפון-מערב העיר מחכה מכונאי החלל!"
  },
  w2_mech_2: {
    title: "🛸 מכונאי העתיד — לייזר וחלל",
    intro: "מצאת את מכונאי החלל הסודי של עולם 2! אצלי יש מאיץ לייזר, ננו-בוטים מרפאים וליבת סופר-נובה!"
  }
};

// יריבים בזירת הקרבות
const OPPONENTS = [
  {
    id: "rookie_brawler",
    name: "מתאמן צעיר",
    emoji: "🥊",
    maxHp: 45,
    heartHitChance: 0.68,
    heartDamage: 1,
    reward: 45,
    level: "קל",
    desc: "יריב מעולה לקרב ראשון בזירה!"
  },
  {
    id: "street_dancer",
    name: "ברייקדאנסר זריז",
    emoji: "🕺",
    maxHp: 72,
    heartHitChance: 0.78,
    heartDamage: 1,
    reward: 75,
    level: "בינוני",
    desc: "מהיר מאוד ואוהב לבעוט בקצב."
  },
  {
    id: "market_guard",
    name: "שומר השוק החזק",
    emoji: "🛡️",
    maxHp: 105,
    heartHitChance: 0.82,
    heartDamage: 1,
    reward: 110,
    level: "מאתגר",
    desc: "חזק וקשוח — כדאי להביא חרב או גרזן קרב!"
  },
  {
    id: "rogue_bot",
    name: "רובוט קרב ענק",
    emoji: "🤖",
    maxHp: 145,
    heartHitChance: 0.78,
    heartDamage: 2,
    reward: 165,
    level: "קשה",
    desc: "רובוט משוריין שפוגע חזק במיוחד (2 חיים במכה)!"
  },
  {
    id: "city_champion",
    name: "אלוף העיר האגדי",
    emoji: "👑",
    maxHp: 195,
    heartHitChance: 0.88,
    heartDamage: 2,
    reward: 260,
    level: "בוס!",
    desc: "הלוחם הכי חזק בעיר. האם תצליח לקחת ממנו את הכתר?"
  }
];

// משדרים ושמועות בעיר
const CITY_RUMORS = [
  { type: "secret", text: "💬 שמועה בעיר: בכל עולם מסתתרים 2 מכונאים סודיים שונים — אחד בדרום-מזרח ואחד בצפון-מערב, ולכל אחד שדרוגים אחרים!" },
  { type: "normal", text: "📡 משדר העיר: תחרות הריקודים פתוחה! מקום ראשון זוכה ב-100 ₪ במזומן!" },
  { type: "alert", text: "🚨 אזהרת שידור: כשפורצים רובוטים לעיר אפשר להילחם בהם או להתחבא אצל אחד המכונאים הסודיים!" },
  { type: "secret", text: "💬 שמועה מסתורית: שחקן חכם יכול להפוך בעצמו למכונאי סודי ולפתוח שדרוגים נדירים אצל כל המכונאים!" },
  { type: "normal", text: "📢 משדר הדוכנים: הכיכר באמצע העיר היא שער המעבר לעולם הבא (עיר העתיד)!" },
  { type: "normal", text: "✨ טיפ גיבורים: אפשר לשדרג פעלולים עד רמה 5 וגם להיכנס לכל בניין בעיר כדי לגלות הפתעות!" }
];

const TRIVIA_BANK = [
  { q: "איזה כוכב לכת מכונה 'כוכב הלכת האדום'?", options: ["מאדים", "נוגה", "שבתאי", "צדק"], answer: 0 },
  { q: "כמה רגליים יש לתמנון?", options: ["6", "8", "10", "12"], answer: 1 },
  { q: "מאיזו מדינה הגיעה אמנות הלחימה קפוארה?", options: ["יפן", "ברזיל", "סין", "איטליה"], answer: 1 },
  { q: "מאיזו מדינה הגיע הג'ודו?", options: ["יפן", "צרפת", "קוריאה", "ארה\"ב"], answer: 0 },
  { q: "כמה זה 7 כפול 6?", options: ["36", "42", "48", "49"], answer: 1 },
  { q: "איזו חיה היא הכי מהירה ביבשה?", options: ["אריה", "ברדלס (צ'יטה)", "סוס", "נמר"], answer: 1 },
  { q: "איזה גז צמחים מייצרים שעוזר לנו לנשום?", options: ["חמצן", "הליום", "פחמן", "חנקן"], answer: 0 },
  { q: "כמה ימים יש בשנה רגילה?", options: ["360", "365", "370", "355"], answer: 1 },
  { q: "מהו היצור החי הכי גדול בכדור הארץ?", options: ["פיל אפריקאי", "לווייתן כחול", "ג'ירפה", "כריש לבן"], answer: 1 },
  { q: "כמה זה 120 פחות 45?", options: ["65", "75", "85", "70"], answer: 1 },
  { q: "איזה כוכב לכת מפורסם בזכות הטבעות הגדולות שלו?", options: ["שבתאי", "חמה", "מאדים", "נפטון"], answer: 0 },
  { q: "איזה צבע מקבלים כשמערבבים כחול וצהוב?", options: ["סגול", "כתום", "ירוק", "חום"], answer: 2 },
  { q: "כמה צלעות יש למשושה?", options: ["5", "6", "7", "8"], answer: 1 },
  { q: "איזו יבשת היא הכי גדולה בעולם?", options: ["אפריקה", "אירופה", "אסיה", "אמריקה"], answer: 2 },
  { q: "איזו ציפור לא יודעת לעוף אבל שוחה מצוין בקור?", options: ["נשר", "פינגווין", "ינשוף", "פלמינגו"], answer: 1 },
  { q: "כמה זה 9 כפול 9?", options: ["72", "81", "90", "89"], answer: 1 }
];
