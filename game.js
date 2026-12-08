// גיבור העיר - מנוע המשחק הראשי
// תכונות: 4 חיים התחלתיים (מוות מאפס, סגירה שומרת), השתגרות לעיר, שלטים בעברית על כל דוכן,
// המון תושבים ברחוב שניתן להילחם נגדם, מעט מכונאים סודיים, חרבות אש/קרח/מים/לבה ותלבושות,
// תחרויות עם מקומות ופרסים (100 ₪ למקום ראשון), התפרצויות רובוטים שסוגרות חנויות, משדרים ושמועות,
// ודלת סתרים לעולם הבא!

const SAVE_KEY = "city_hero_game_save_v2";
const CANVAS_W = 960;
const CANVAS_H = 580;

// יצירת מצב התחלתי חדש (4 חיים!)
function createInitialState() {
  return {
    zone: "starter", // "starter" | "city" | "world2"
    x: 220,
    y: 460,
    facing: 1,
    hp: 4,
    maxHp: 4,
    stamina: 30,
    maxStamina: 30,
    coins: 35,
    wins: 0,
    style: null, // null | "judo" | "capoeira" | "ninja"
    unlockedMoves: [BASE_MOVE.id],
    moveLevels: {},
    ownedWeapons: [],
    equippedWeapon: null,
    ownedOutfits: [],
    equippedOutfit: null,
    isSecretMechanic: false,
    secretUpgrades: [],
    carriedCore: null, // { id, name, emoji } כשמחזיקים ליבת כוח ביד בדרך לתחנה!
    hpUpgrades: 0,
    staminaUpgrades: 0,
    survivedOutbreaks: 0,
    secretDoorNotified: false,
    world2Visited: false,
    highestWorld: 1,
    worldWins: {},
    defeatedWorldBosses: {},
    bigCityMigrated: true,
    rumorsLog: [CITY_RUMORS[1].text, CITY_RUMORS[0].text]
  };
}

let state = loadGame();

// אלמנטים של ה-DOM
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const hudEl = document.getElementById("hud");
const hudInventory = document.getElementById("hud-inventory");
const hudAvatar = document.getElementById("hud-avatar");
const hudRole = document.getElementById("hud-role");
const hudHpText = document.getElementById("hud-hp-text");
const hudHearts = document.getElementById("hud-hearts");
const hudStaminaText = document.getElementById("hud-stamina-text");
const hudStaminaBar = document.getElementById("hud-stamina-bar");
const hudCoins = document.getElementById("hud-coins");
const hudWins = document.getElementById("hud-wins");
const zoneBanner = document.getElementById("zone-banner");
const questHint = document.getElementById("quest-hint");
const interactBtn = document.getElementById("interact-btn");
const broadcastBar = document.getElementById("broadcast-bar");
const broadcastTag = document.getElementById("broadcast-tag");
const broadcastText = document.getElementById("broadcast-text");
const robotAlert = document.getElementById("robot-alert");
const robotTimerEl = document.getElementById("robot-timer");
const btnFightRobot = document.getElementById("btn-fight-robot");
const btnShelterRun = document.getElementById("btn-shelter-run");
const btnEmp = document.getElementById("btn-emp");
const modalOverlay = document.getElementById("modal-overlay");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const modalClose = document.getElementById("modal-close");
const placeSearchInput = document.getElementById("place-search-input");
const placeSearchResults = document.getElementById("place-search-results");
const placeSearchClear = document.getElementById("place-search-clear");
const toastContainer = document.getElementById("toast-container");
const joystickWrap = document.getElementById("joystick-wrap");
const joystickBase = document.getElementById("joystick-base");
const joystickKnob = document.getElementById("joystick-knob");
const joystickMoveHandle = document.getElementById("joystick-move-handle");
const JOYSTICK_POS_KEY = "city_hero_joystick_pos_v1";
const joystickState = {
  active: false,
  pointerId: null,
  dx: 0,
  dy: 0,
  repositioning: false,
  repoPointerId: null,
  repoOffsetX: 0,
  repoOffsetY: 0
};

// מצב ריצה בזמן אמת (לא נשמר ב-localStorage)
const keys = {};
let moveTarget = null;
const pointerFollow = {
  active: false,
  pointerId: null,
  screenX: 0,
  screenY: 0,
  startX: 0,
  startY: 0,
  dragged: false
};
let modalOpen = false;
let modalLocked = false;
let inSecretMechanicModal = false;
let activeBattleToken = 0;
let animTime = 0;
let teleportEffect = 0;
let teleportTargetZone = null;
let nearTarget = null;
let activeMinigameCleanup = null;
let buildingCooldowns = {};
let saveDebounceTimer = null;
let playerMoving = false;

function clearAllKeys() {
  for (const k of Object.keys(keys)) keys[k] = false;
  pointerFollow.active = false;
  pointerFollow.pointerId = null;
  joystickState.active = false;
  joystickState.pointerId = null;
  joystickState.dx = 0;
  joystickState.dy = 0;
  if (joystickKnob) joystickKnob.style.transform = "translate(0px, 0px)";
}
window.addEventListener("blur", clearAllKeys);

// מצלמה שעוקבת בצורה חלקה אחרי השחקן ברחבי העיר הגדולה
const camera = { x: 0, y: 0, initialized: false };

// התפרצות רובוטים
let robotOutbreak = {
  active: false,
  timer: 0,
  nextIn: 36, // שניות עד ההתפרצות הראשונה בעיר
  robots: [],
  shieldUsedThisWave: false,
  invulnTimer: 0
};

// משדר שמועות מתחלף
let rumorTimer = 14;
let rumorIndex = 0;

// דמויות (שחקנים ברחוב + אוכלוסייה קטנה של תושבים שאינם שחקנים)
let streetPeople = [];
let livePlayers = {}; // שחקנים אמיתיים חיים מחלונות/טאבים אחרים (BroadcastChannel)
const myPlayerId = "p_" + Math.random().toString(36).slice(2, 8);
const myPlayerName = "גיבור_" + Math.floor(100 + Math.random() * 899);
let mpChannel = null;
try {
  if (typeof BroadcastChannel !== "undefined") {
    mpChannel = new BroadcastChannel("city_hero_live_multiplayer_v1");
    mpChannel.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.id === myPlayerId) return;
      if (msg.type === "pos") {
        livePlayers[msg.id] = { ...msg, lastSeen: Date.now() };
      } else if (msg.type === "leave") {
        delete livePlayers[msg.id];
      }
    };
  }
} catch (e) {}
let mpBroadcastTimer = 0;

// בניינים אמיתיים, רחובות ודוכנים בעיר גדולה עם מצלמה שזזה איתך!
const CITY_BUILDINGS = [
  { x: 710, y: 70, w: 330, h: 155, color: "#1e3a5f", roof: "#2b4c7e", accent: "#60a5fa", name: "בניין המשרדים", windows: 5 },
  { x: 1360, y: 70, w: 320, h: 155, color: "#3b2f5e", roof: "#524182", accent: "#c084fc", name: "קניון הגיבורים", windows: 5 },
  { x: 1940, y: 70, w: 330, h: 155, color: "#2d3b4e", roof: "#40526b", accent: "#facc15", name: "מגדל השעון", windows: 5 },

  { x: 110, y: 455, w: 340, h: 210, color: "#3f2e2b", roof: "#5c433e", accent: "#fb923c", name: "קפה השדרה", windows: 4 },
  { x: 1940, y: 455, w: 340, h: 210, color: "#1f3d3b", roof: "#2d5754", accent: "#34d399", name: "מרכז הספורט", windows: 4 },

  { x: 110, y: 940, w: 340, h: 195, color: "#2e364f", roof: "#434e70", accent: "#818cf8", name: "מוזיאון העיר", windows: 4 },
  { x: 1940, y: 940, w: 340, h: 185, color: "#3b2640", roof: "#523559", accent: "#f472b6", name: "מגדל התקשורת", windows: 4 },

  { x: 110, y: 1355, w: 340, h: 175, color: "#2c3e50", roof: "#3e556b", accent: "#38bdf8", name: "בניין מגורים", windows: 5 },
  { x: 710, y: 1355, w: 340, h: 175, color: "#1e3a4c", roof: "#2a5169", accent: "#22d3ee", name: "בית החולים העירוני", windows: 5 },
  { x: 1360, y: 1355, w: 330, h: 175, color: "#3b3525", roof: "#574e36", accent: "#facc15", name: "בנק העיר", windows: 5 }
];

const WORLD2_BUILDINGS = [
  { x: 710, y: 70, w: 330, h: 155, color: "#172554", roof: "#1e3a8a", accent: "#38bdf8", name: "מעבדת העתיד", windows: 5 },
  { x: 1360, y: 70, w: 320, h: 155, color: "#3b0764", roof: "#581c87", accent: "#e879f9", name: "תחנת החלל", windows: 5 },
  { x: 1940, y: 70, w: 330, h: 155, color: "#0f2942", roof: "#164e63", accent: "#67e8f9", name: "מגדל הלייזר", windows: 5 },

  { x: 110, y: 455, w: 340, h: 210, color: "#1e1b4b", roof: "#3730a3", accent: "#818cf8", name: "מרכז הרובוטיקה", windows: 4 },
  { x: 1940, y: 455, w: 340, h: 210, color: "#134e4a", roof: "#115e59", accent: "#2dd4bf", name: "אקדמיית הסייבר", windows: 4 },

  { x: 110, y: 940, w: 340, h: 195, color: "#2e1065", roof: "#4c1d95", accent: "#c084fc", name: "מגדל הקוונטים", windows: 4 },
  { x: 1940, y: 940, w: 340, h: 185, color: "#1e293b", roof: "#334155", accent: "#38bdf8", name: "בניין המשדרים", windows: 4 },

  { x: 110, y: 1355, w: 340, h: 175, color: "#172554", roof: "#1d4ed8", accent: "#60a5fa", name: "מגורי העתיד", windows: 5 },
  { x: 710, y: 1355, w: 340, h: 175, color: "#083344", roof: "#155e75", accent: "#22d3ee", name: "מרפאת הסייבר", windows: 5 },
  { x: 1360, y: 1355, w: 330, h: 175, color: "#3b0764", roof: "#6b21a8", accent: "#f0abfc", name: "כספת הכוכבים", windows: 5 }
];

const ZONES = {
  starter: {
    name: "השכונה השקטה",
    worldW: 1500,
    worldH: 900,
    spawnX: 220,
    spawnY: 460,
    buildings: [
      { x: 120, y: 120, w: 220, h: 145, color: "#b45309", roof: "#7c2d12", accent: "#fde047", name: "הבית שלך", windows: 3 },
      { x: 430, y: 120, w: 220, h: 145, color: "#1d4ed8", roof: "#1e3a8a", accent: "#93c5fd", name: "בית השכן", windows: 3 },
      { x: 740, y: 120, w: 220, h: 145, color: "#0f766e", roof: "#134e4a", accent: "#5eead4", name: "חנות המכולת", windows: 3 },
      { x: 240, y: 615, w: 240, h: 145, color: "#7e22ce", roof: "#581c87", accent: "#e9d5ff", name: "מתנ״ס השכונה", windows: 4 }
    ],
    booths: [
      {
        id: "teleport_to_city",
        x: 1180,
        y: 395,
        w: 165,
        h: 130,
        emoji: "🌀",
        signTitle: "שער שיגור",
        signSub: "מעבר לעיר הגיבורים",
        color: "#06b6d4",
        isPortal: true,
        canClose: false
      }
    ]
  },

  city: {
    name: "עיר הגיבורים (עולם 1)",
    worldW: 2400,
    worldH: 1600,
    spawnX: 1200,
    spawnY: 925,
    buildings: CITY_BUILDINGS,
    shelterZones: [
      { x: 1935, y: 1295, w: 365, h: 250 },
      { x: 80, y: 38, w: 375, h: 205 }
    ],
    booths: [
      {
        id: "dojo",
        x: 820,
        y: 590,
        w: 185,
        h: 105,
        emoji: "🥋",
        signTitle: "דוכן אמנויות לחימה",
        signSub: "בחירת סגנון ומהלכים",
        color: "#2563eb",
        canClose: true
      },
      {
        id: "broadcast_board",
        x: 1320,
        y: 590,
        w: 175,
        h: 105,
        emoji: "📡",
        signTitle: "לוח משדרים ושמועות",
        signSub: "חדשות העיר ורמזים",
        color: "#0284c7",
        canClose: false
      },
      {
        id: "gear_shop",
        x: 705,
        y: 425,
        w: 195,
        h: 105,
        emoji: "⚔️",
        signTitle: "דוכן נשקים ותלבושות",
        signSub: "חרבות יסודות, גרזן ותלבושות",
        color: "#9333ea",
        canClose: true
      },
      {
        id: "training",
        x: 1525,
        y: 425,
        w: 185,
        h: 105,
        emoji: "💪",
        signTitle: "דוכן אימונים ושדרוגים",
        signSub: "שדרוג חיים, סיבולת וריפוי",
        color: "#16a34a",
        canClose: true
      },
      {
        id: "dance_comp",
        x: 705,
        y: 940,
        w: 190,
        h: 105,
        emoji: "💃",
        signTitle: "במת תחרות ריקודים",
        signSub: "מקום ראשון: 100 ₪!",
        color: "#db2777",
        canClose: true
      },
      {
        id: "trivia_comp",
        x: 925,
        y: 1050,
        w: 180,
        h: 105,
        emoji: "🧠",
        signTitle: "במת תחרות חוכמה",
        signSub: "חידון פרסים ודירוג",
        color: "#0891b2",
        canClose: true
      },
      {
        id: "arena",
        x: 1430,
        y: 970,
        w: 220,
        h: 108,
        emoji: "🏟️",
        signTitle: "זירת הקרבות",
        signSub: "קרבות נגד לוחמי העיר",
        color: "#dc2626",
        canClose: true
      },
      {
        id: "secret_mechanic",
        mechanicKey: "city_mech_1",
        x: 2045,
        y: 1375,
        w: 170,
        h: 105,
        emoji: "🔧",
        signTitle: "מכונאי טורבו והגנה 🛡️",
        signSub: "טורבו, מגן ומשדר שיבוש",
        color: "#7c3aed",
        isSecret: true,
        canClose: false
      },
      {
        id: "secret_mechanic_2",
        mechanicKey: "city_mech_2",
        x: 175,
        y: 95,
        w: 185,
        h: 105,
        emoji: "⚙️",
        signTitle: "מכונאי קרבות וכסף 🛡️",
        signSub: "כפפות כוח, מגנט שקלים וקריטיקל",
        color: "#db2777",
        isSecret: true,
        canClose: false
      },
      {
        id: "core_station",
        x: 1095,
        y: 88,
        w: 210,
        h: 112,
        emoji: "⚡",
        signTitle: "⚡ תחנת ליבות הכוח",
        signSub: "התקן כאן ליבות כוח מהמכונאים!",
        color: "#06b6d4",
        isCoreStation: true,
        canClose: false
      },
      {
        id: "secret_door",
        x: 1120,
        y: 720,
        w: 160,
        h: 160,
        emoji: "🌀",
        signTitle: "כיכר השער — לעולם הבא!",
        signSub: "לחץ למעבר לעיר העתיד (עולם 2)",
        color: "#f59e0b",
        isPortal: true,
        isPlazaPortal: true,
        canClose: false
      }
    ]
  },

  world2: {
    name: "עיר העתיד (העולם הבא!)",
    worldW: 2400,
    worldH: 1600,
    spawnX: 1200,
    spawnY: 925,
    buildings: WORLD2_BUILDINGS,
    shelterZones: [
      { x: 1935, y: 1295, w: 365, h: 250 },
      { x: 80, y: 38, w: 375, h: 205 }
    ],
    booths: [
      {
        id: "core_station",
        x: 1095,
        y: 88,
        w: 210,
        h: 112,
        emoji: "⚡",
        signTitle: "⚡ תחנת ליבות הכוח",
        signSub: "התקן כאן ליבות כוח מהמכונאים!",
        color: "#06b6d4",
        isCoreStation: true,
        canClose: false
      },
      {
        id: "back_to_world1",
        x: 1120,
        y: 720,
        w: 160,
        h: 160,
        emoji: "🌀",
        signTitle: "כיכר השער — לעולם הבא!",
        signSub: "מעבר לעולם 3 או לכל עולם",
        color: "#06b6d4",
        isPortal: true,
        isPlazaPortal: true,
        canClose: false
      },
      {
        id: "dojo",
        x: 920,
        y: 575,
        w: 175,
        h: 105,
        emoji: "🥋",
        signTitle: "דוג'ו העל",
        signSub: "מהלכים מתקדמים",
        color: "#2563eb",
        canClose: true
      },
      {
        id: "gear_shop",
        x: 1315,
        y: 575,
        w: 195,
        h: 105,
        emoji: "⚔️",
        signTitle: "דוכן נשקים ותלבושות",
        signSub: "חרבות אש/קרח/מים/לבה",
        color: "#9333ea",
        canClose: true
      },
      {
        id: "training",
        x: 1540,
        y: 575,
        w: 185,
        h: 105,
        emoji: "💪",
        signTitle: "מרכז שדרוג עתידני",
        signSub: "שדרוג חיים וסיבולת",
        color: "#16a34a",
        canClose: true
      },
      {
        id: "arena",
        x: 1345,
        y: 930,
        w: 230,
        h: 108,
        emoji: "👑",
        signTitle: "זירת האלופים (עולם 2)",
        signSub: "קרבות בוס ופרסי ענק",
        color: "#dc2626",
        canClose: true
      },
      {
        id: "dance_comp",
        x: 720,
        y: 930,
        w: 205,
        h: 105,
        emoji: "💃",
        signTitle: "במת ריקוד עתידנית",
        signSub: "מקום ראשון: 100 ₪!",
        color: "#db2777",
        canClose: true
      },
      {
        id: "secret_mechanic",
        mechanicKey: "w2_mech_1",
        x: 2045,
        y: 1375,
        w: 175,
        h: 105,
        emoji: "🔧",
        signTitle: "מכונאי סייבר והגנה 🛡️",
        signSub: "מגפי סילון, פלזמה והקפאה",
        color: "#7e22ce",
        isSecret: true,
        canClose: false
      },
      {
        id: "secret_mechanic_2",
        mechanicKey: "w2_mech_2",
        x: 175,
        y: 95,
        w: 190,
        h: 105,
        emoji: "🛸",
        signTitle: "מכונאי לייזר וחלל 🛡️",
        signSub: "לייזר, ננו-ריפוי וסופר-נובה",
        color: "#0ea5e9",
        isSecret: true,
        canClose: false
      }
    ]
  }
};

// ===== מחולל עולמות אינסופיים (עולם 1, 2, 3, 4, 5 ... עד אינסוף!) =====
const INFINITE_WORLD_THEMES = [
  {
    name: "עיר הלבה והאש",
    emoji: "🌋",
    ground: "#2a0a0a",
    block: "#3b1313",
    road: "#451a03",
    curb: "#f97316",
    line: "#facc15",
    park: "#7c2d12",
    accent: "#fb923c",
    roof: "#7c2d12",
    bldColor: "#451a03",
    bldNames: ["מגדל הלבה", "קניון האש", "מבצר הדרקון", "קפה הגחלים", "זירת הגעש", "מוזיאון הלבה", "מגדל הפלדה", "בניין הגיצים", "מרפאת האש", "בנק האודם"]
  },
  {
    name: "ממלכת הקרח והקריסטל",
    emoji: "❄️",
    ground: "#082f49",
    block: "#0c4a6e",
    road: "#164e63",
    curb: "#67e8f9",
    line: "#e0f2fe",
    park: "#155e75",
    accent: "#38bdf8",
    roof: "#0e7490",
    bldColor: "#164e63",
    bldNames: ["ארמון הקרח", "מגדל הקריסטל", "קניון השלג", "בית קפה קפוא", "היכל הכפור", "מוזיאון הקרחון", "מגדל הצפון", "בניין הקרח", "מרפאת השלג", "כספת היהלום"]
  },
  {
    name: "עיר הג'ונגל והברקת",
    emoji: "🌿",
    ground: "#052e16",
    block: "#064e3b",
    road: "#1e293b",
    curb: "#34d399",
    line: "#a7f3d0",
    park: "#166534",
    accent: "#4ade80",
    roof: "#047857",
    bldColor: "#065f46",
    bldNames: ["מגדל הברקת", "קניון הטבע", "בית העץ הענק", "שוק הפירות", "מרכז הטיגריס", "מוזיאון הג'ונגל", "מגדל הצמרת", "מגורי היער", "מרפאת העלים", "בנק הברקת"]
  },
  {
    name: "עיר הגלקסיה והכוכבים",
    emoji: "🌌",
    ground: "#1e0b36",
    block: "#2e1065",
    road: "#1e1b4b",
    curb: "#e879f9",
    line: "#fde047",
    park: "#3b0764",
    accent: "#f0abfc",
    roof: "#581c87",
    bldColor: "#3b0764",
    bldNames: ["מצפה הכוכבים", "קניון הירח", "מגדל הגלקסיה", "קפה האסטרונאוט", "תחנת השיגור", "מוזיאון החלל", "מגדל השביט", "מגורי החלל", "מרפאת האור", "בנק הכוכבים"]
  },
  {
    name: "עיר הזהב והמלכים",
    emoji: "👑",
    ground: "#29200b",
    block: "#423315",
    road: "#3f3117",
    curb: "#facc15",
    line: "#fef08a",
    park: "#713f12",
    accent: "#fde047",
    roof: "#a16207",
    bldColor: "#713f12",
    bldNames: ["ארמון המלך", "קניון הזהב", "מגדל הכתר", "קפה המלכות", "היכל האבירים", "מוזיאון האוצר", "מגדל השמש", "מגורי הארמון", "מרפאת המלכים", "הבנק המלכותי"]
  },
  {
    name: "עיר הברקים והסופה",
    emoji: "⚡",
    ground: "#0f172a",
    block: "#1e293b",
    road: "#172554",
    curb: "#60a5fa",
    line: "#facc15",
    park: "#1e3a8a",
    accent: "#93c5fd",
    roof: "#1d4ed8",
    bldColor: "#1e3a8a",
    bldNames: ["מגדל הברק", "קניון החשמל", "תחנת הסופה", "קפה הטורבו", "מרכז האנרגיה", "מוזיאון הברקים", "מגדל המתח", "מגורי הסופה", "מרפאת הברק", "כספת הפלזמה"]
  }
];

const DYNAMIC_ZONES = {};
const DYNAMIC_MECHANIC_UPGRADES = {};

function getWorldNumber(zoneName = state.zone) {
  if (!zoneName || zoneName === "starter") return 0;
  if (zoneName === "city") return 1;
  if (zoneName === "world2") return 2;
  if (zoneName.startsWith("world")) {
    const n = parseInt(zoneName.slice(5), 10);
    return Number.isFinite(n) && n >= 2 ? n : 1;
  }
  return 1;
}

function zoneNameForWorld(n) {
  if (n <= 1) return "city";
  return "world" + n;
}

function getWorldDisplayName(n) {
  if (n <= 1) return "עיר הגיבורים (עולם 1)";
  if (n === 2) return "עיר העתיד (עולם 2)";
  const theme = INFINITE_WORLD_THEMES[(n - 3) % INFINITE_WORLD_THEMES.length];
  return `${theme.emoji} ${theme.name} (עולם ${n})`;
}

function getDynamicMechanicData(mechanicKey) {
  if (DYNAMIC_MECHANIC_UPGRADES[mechanicKey]) return DYNAMIC_MECHANIC_UPGRADES[mechanicKey];
  const m = /^w(\d+)_mech_(1|2)$/.exec(mechanicKey);
  if (!m) return null;
  const worldN = parseInt(m[1], 10);
  const slot = m[2];
  const theme = INFINITE_WORLD_THEMES[(worldN - 3) % INFINITE_WORLD_THEMES.length];
  const basePrice = 120 + worldN * 35;

  if (slot === "1") {
    const data = {
      profile: {
        title: `🔧 מכונאי ${theme.name} — הגנה ומהירות (עולם ${worldN})`,
        intro: `ברוך הבא לעולם ${worldN}! אצלי יש שדרוגי הגנה, חיים ומהירות מיוחדים לעולם ${worldN} — ובפינה הצפון-מערבית מחכה המכונאי השני!`
      },
      upgrades: [
        {
          id: `w${worldN}_hp_core`,
          mechanicKey,
          name: `שריון ${theme.emoji} עולם ${worldN}`,
          emoji: "🛡️",
          price: basePrice,
          bonusMaxHp: 2,
          bonusMaxStam: 15,
          desc: `מוסיף מיד +2 חיים מקסימליים ו-+15 סיבולת מקסימלית!`
        },
        {
          id: `w${worldN}_speed_mod`,
          mechanicKey,
          name: `מנוע טורבו עולם ${worldN}`,
          emoji: "🚀",
          price: basePrice + 30,
          bonusSpeed: 0.45,
          desc: `מגביר עוד יותר את מהירות התנועה שלך בכל העולמות!`
        },
        {
          id: `w${worldN}_mega_heart`,
          mechanicKey,
          name: `לב ענק עולם ${worldN}`,
          emoji: "❤️‍🔥",
          price: basePrice + 65,
          mechanicOnly: true,
          bonusMaxHp: 3,
          desc: `בלעדי למכונאים סודיים! מוסיף +3 חיים מקסימליים מיד!`
        }
      ]
    };
    DYNAMIC_MECHANIC_UPGRADES[mechanicKey] = data;
    return data;
  } else {
    const dmgBoost = 6 + worldN * 3;
    const superBoost = 12 + worldN * 4;
    const data = {
      profile: {
        title: `⚙️ מכונאי ${theme.name} — כוח ועוצמה (עולם ${worldN})`,
        intro: `מצאת את המכונאי השני של עולם ${worldN}! אצלי תמצא שדרוגי כוח ונזק אדירים שיחזקו אותך לכל העולמות הבאים!`
      },
      upgrades: [
        {
          id: `w${worldN}_dmg_mod`,
          mechanicKey,
          name: `מגבר כוח ${theme.emoji} עולם ${worldN}`,
          emoji: "💥",
          price: basePrice + 15,
          bonusDmg: dmgBoost,
          desc: `מוסיף +${dmgBoost} נזק קבוע לכל הפעלולים והמהלכים שלך!`
        },
        {
          id: `w${worldN}_coin_mod`,
          mechanicKey,
          name: `מאיץ פרסים עולם ${worldN}`,
          emoji: "💰",
          price: basePrice + 45,
          bonusCoinPct: 0.15,
          desc: `מוסיף עוד +15% כסף בונוס על כל ניצחון בכל עולם!`
        },
        {
          id: `w${worldN}_ultra_core`,
          mechanicKey,
          name: `ליבת על ${theme.emoji} עולם ${worldN}`,
          emoji: "🌌",
          price: basePrice + 90,
          mechanicOnly: true,
          bonusDmg: superBoost,
          bonusMaxStam: 20,
          desc: `בלעדי למכונאים סודיים! מוסיף +${superBoost} נזק על ו-+20 סיבולת!`
        }
      ]
    };
    DYNAMIC_MECHANIC_UPGRADES[mechanicKey] = data;
    return data;
  }
}

function getSecretUpgradeById(id) {
  const staticU = SECRET_UPGRADES.find((u) => u.id === id);
  if (staticU) return staticU;
  const m = /^w(\d+)_/.exec(id);
  if (m) {
    const n = parseInt(m[1], 10);
    for (const slot of ["1", "2"]) {
      const data = getDynamicMechanicData(`w${n}_mech_${slot}`);
      const found = data && data.upgrades.find((u) => u.id === id);
      if (found) return found;
    }
  }
  return null;
}

function getCurrentZone(zoneName = state.zone) {
  if (ZONES[zoneName]) return ZONES[zoneName];
  const n = getWorldNumber(zoneName);
  if (n <= 1) return ZONES.city;
  if (n === 2) return ZONES.world2;
  const key = `world${n}`;
  if (DYNAMIC_ZONES[key]) return DYNAMIC_ZONES[key];

  const theme = INFINITE_WORLD_THEMES[(n - 3) % INFINITE_WORLD_THEMES.length];
  const buildings = CITY_BUILDINGS.map((b, i) => ({
    ...b,
    color: theme.bldColor,
    roof: theme.roof,
    accent: theme.accent,
    name: theme.bldNames[i % theme.bldNames.length]
  }));

  const z = {
    name: getWorldDisplayName(n),
    worldNumber: n,
    theme,
    worldW: 2400,
    worldH: 1600,
    spawnX: 1200,
    spawnY: 925,
    buildings,
    shelterZones: [
      { x: 1935, y: 1295, w: 365, h: 250 },
      { x: 80, y: 38, w: 375, h: 205 }
    ],
    booths: [
      {
        id: "core_station",
        x: 1095,
        y: 88,
        w: 210,
        h: 112,
        emoji: "⚡",
        signTitle: `⚡ תחנת ליבות הכוח (עולם ${n})`,
        signSub: "התקן כאן ליבות כוח מהמכונאים!",
        color: "#06b6d4",
        isCoreStation: true,
        canClose: false
      },
      {
        id: "secret_door",
        x: 1120,
        y: 720,
        w: 160,
        h: 160,
        emoji: "🌀",
        signTitle: `כיכר השער — לעולם ${n + 1}!`,
        signSub: `מעבר לעולם הבא או לכל עולם`,
        color: theme.accent,
        isPortal: true,
        isPlazaPortal: true,
        canClose: false
      },
      {
        id: "dojo",
        x: 820,
        y: 590,
        w: 185,
        h: 105,
        emoji: "🥋",
        signTitle: `דוג'ו עולם ${n}`,
        signSub: "שדרוג פעלולים ומהלכים",
        color: "#2563eb",
        canClose: true
      },
      {
        id: "broadcast_board",
        x: 1320,
        y: 590,
        w: 175,
        h: 105,
        emoji: "📡",
        signTitle: "לוח משדרים ושמועות",
        signSub: "חדשות העולמות ורמזים",
        color: "#0284c7",
        canClose: false
      },
      {
        id: "gear_shop",
        x: 705,
        y: 425,
        w: 195,
        h: 105,
        emoji: "⚔️",
        signTitle: "דוכן נשקים ותלבושות",
        signSub: "חרבות יסודות, גרזן ותלבושות",
        color: "#9333ea",
        canClose: true
      },
      {
        id: "training",
        x: 1525,
        y: 425,
        w: 185,
        h: 105,
        emoji: "💪",
        signTitle: `מרכז שדרוג (עולם ${n})`,
        signSub: "שדרוג חיים, סיבולת וריפוי",
        color: "#16a34a",
        canClose: true
      },
      {
        id: "dance_comp",
        x: 705,
        y: 940,
        w: 190,
        h: 105,
        emoji: "💃",
        signTitle: `במת ריקוד עולם ${n}`,
        signSub: "מקום ראשון: 100 ₪!",
        color: "#db2777",
        canClose: true
      },
      {
        id: "trivia_comp",
        x: 925,
        y: 1050,
        w: 180,
        h: 105,
        emoji: "🧠",
        signTitle: `תחרות חוכמה עולם ${n}`,
        signSub: "חידון פרסים ודירוג",
        color: "#0891b2",
        canClose: true
      },
      {
        id: "arena",
        x: 1430,
        y: 970,
        w: 225,
        h: 108,
        emoji: "👑",
        signTitle: `זירת האלופים (עולם ${n})`,
        signSub: "קרבות חזקים ופרסי ענק!",
        color: "#dc2626",
        canClose: true
      },
      {
        id: "secret_mechanic",
        mechanicKey: `w${n}_mech_1`,
        x: 2045,
        y: 1375,
        w: 185,
        h: 105,
        emoji: "🔧",
        signTitle: `מכונאי הגנה (עולם ${n}) 🛡️`,
        signSub: `שריון, טורבו ולב עולם ${n}`,
        color: "#7c3aed",
        isSecret: true,
        canClose: false
      },
      {
        id: "secret_mechanic_2",
        mechanicKey: `w${n}_mech_2`,
        x: 175,
        y: 95,
        w: 185,
        h: 105,
        emoji: "⚙️",
        signTitle: `מכונאי כוח (עולם ${n}) 🛡️`,
        signSub: `כוח על ופרסי עולם ${n}`,
        color: "#db2777",
        isSecret: true,
        canClose: false
      }
    ]
  };

  DYNAMIC_ZONES[key] = z;
  return z;
}

function getZoneShelters(z) {
  if (!z) return [];
  if (Array.isArray(z.shelterZones)) return z.shelterZones;
  if (z.shelterZone) return [z.shelterZone];
  return [];
}

function isPointInShelter(x, y) {
  const shelters = getZoneShelters(getCurrentZone());
  for (const s of shelters) {
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return true;
  }
  return false;
}

function isPlayerProtectedFromRobots() {
  return inSecretMechanicModal || isPointInShelter(state.x, state.y);
}

// יצירת המון תושבים ברחוב שניתן לדבר איתם או להזמין אותם לקרב!
function spawnStreetPeople(zoneName) {
  if (zoneName === "starter") {
    streetPeople = [
      {
        id: "neighbor_1",
        name: "שכן ידידותי",
        emoji: "🙂",
        x: 560,
        y: 430,
        vx: 0.55,
        vy: 0,
        minX: 380,
        maxX: 980,
        color: "#38bdf8",
        fighter: false,
        quote: "היי! לך לאורך הרחוב אל שער השיגור מימין כדי להגיע לעיר הגיבורים הגדולה!"
      }
    ];
    return;
  }

  const worldN = getWorldNumber(zoneName);
  const scaleMult = 1 + Math.max(0, worldN - 1) * 0.45;
  const isHigher = worldN >= 2;
  // רוב הדמויות ברחוב הן שחקנים מחוברים (ועוד מעט מאוד תושבים שאינם שחקנים!)
  const templates = isHigher
    ? [
        { name: "שחקן: ליאור_77", emoji: "🥷", hp: Math.round(80 * scaleMult), reward: Math.round(75 * scaleMult), dmg: 1, color: "#a855f7", fighter: true, isPlayer: true, laneY: 765 },
        { name: "שחקן: אופק_פרו", emoji: "🥋", hp: Math.round(88 * scaleMult), reward: Math.round(82 * scaleMult), dmg: 1, color: "#38bdf8", fighter: true, isPlayer: true, laneY: 835 },
        { name: "שחקן: שירה_X", emoji: "🤸", hp: Math.round(70 * scaleMult), reward: Math.round(66 * scaleMult), dmg: 1, color: "#facc15", fighter: true, isPlayer: true, laneY: 325 },
        { name: "שחקן: אלון_99", emoji: "🥷", hp: Math.round(76 * scaleMult), reward: Math.round(72 * scaleMult), dmg: 1, color: "#22d3ee", fighter: true, isPlayer: true, laneY: 1245 },
        { name: "שחקן: מאסטר_רום", emoji: "🦾", hp: Math.round(102 * scaleMult), reward: Math.round(105 * scaleMult), dmg: 2, color: "#f97316", fighter: true, isPlayer: true, laneY: 800 },
        { name: "שחקן: נועה_ניאון", emoji: "⚡", hp: Math.round(84 * scaleMult), reward: Math.round(80 * scaleMult), dmg: 1, color: "#f472b6", fighter: true, isPlayer: true, laneY: 345 },
        { name: "תושב עיר (לא שחקן)", emoji: "🙂", hp: Math.round(42 * scaleMult), reward: Math.round(35 * scaleMult), dmg: 1, color: "#94a3b8", fighter: true, isPlayer: false, laneY: 1220 }
      ]
    : [
        { name: "שחקן: אדם_10", emoji: "🥋", hp: 55, reward: 45, dmg: 1, color: "#38bdf8", fighter: true, isPlayer: true, laneY: 755 },
        { name: "שחקן: דנה_ריקוד", emoji: "🤸", hp: 50, reward: 42, dmg: 1, color: "#f472b6", fighter: true, isPlayer: true, laneY: 840 },
        { name: "שחקן: רועי_נינג'ה", emoji: "🥷", hp: 65, reward: 58, dmg: 1, color: "#a855f7", fighter: true, isPlayer: true, laneY: 795 },
        { name: "שחקן: תומר_ג'ודו", emoji: "🥋", hp: 72, reward: 65, dmg: 1, color: "#e2e8f0", fighter: true, isPlayer: true, laneY: 315 },
        { name: "שחקן: עידו_קפוארה", emoji: "🤸", hp: 68, reward: 60, dmg: 1, color: "#facc15", fighter: true, isPlayer: true, laneY: 1235 },
        { name: "שחקן: יעל_כוכב", emoji: "🥷", hp: 60, reward: 52, dmg: 1, color: "#2dd4bf", fighter: true, isPlayer: true, laneY: 775 },
        { name: "שחקן: נועם_גיבור", emoji: "🥊", hp: 48, reward: 40, dmg: 1, color: "#fb923c", fighter: true, isPlayer: true, laneY: 350 },
        { name: "שחקן: איתי_אש", emoji: "🔥", hp: 75, reward: 70, dmg: 1, color: "#ef4444", fighter: true, isPlayer: true, laneY: 1255 },
        { name: "שחקן: מאיה_ספידי", emoji: "⚡", hp: 58, reward: 50, dmg: 1, color: "#34d399", fighter: true, isPlayer: true, laneY: 855 },
        { name: "תושב עיר (לא שחקן)", emoji: "🙂", hp: 38, reward: 30, dmg: 1, color: "#94a3b8", fighter: true, isPlayer: false, laneY: 740 },
        { name: "תושבת עיר (לא שחקן)", emoji: "🧢", hp: 40, reward: 32, dmg: 1, color: "#64748b", fighter: true, isPlayer: false, laneY: 1215 }
      ];

  streetPeople = templates.map((t, i) => {
    const startX = 240 + ((i * 215) % 1850);
    const speed = 0.65 + (i % 4) * 0.22;
    return {
      id: "npc_" + i,
      name: t.name,
      emoji: t.emoji,
      x: startX,
      y: t.laneY,
      vx: i % 2 === 0 ? speed : -speed,
      vy: 0,
      minX: 120,
      maxX: 2240,
      color: t.color,
      fighter: t.fighter,
      isPlayer: t.isPlayer,
      maxHp: t.hp,
      reward: t.reward,
      heartDamage: t.dmg,
      quote: t.isPlayer
        ? "היי! אני שחקן בעיר! רוצה קרב או לבדוק את הדוכנים?"
        : CITY_RUMORS[i % CITY_RUMORS.length].text
    };
  });
}

// ===== שמירה וטעינה (נשמר אוטומטית בלי לתקוע את המשחק!) =====
function saveGame(immediate = false) {
  if (immediate) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
    return;
  }
  if (saveDebounceTimer) return;
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {}
  }, 450);
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed) {
        const merged = Object.assign(createInitialState(), parsed);
        if (!merged.moveLevels || typeof merged.moveLevels !== "object") merged.moveLevels = {};
        if (!merged.worldWins || typeof merged.worldWins !== "object") merged.worldWins = {};
        if (!merged.defeatedWorldBosses || typeof merged.defeatedWorldBosses !== "object") merged.defeatedWorldBosses = {};
        if (merged.hp <= 0) merged.hp = merged.maxHp;
        // מעבר חלק ממפה קטנה ישנה למפת העיר הגדולה החדשה
        if (!parsed.bigCityMigrated) {
          const z = ZONES[merged.zone] || ZONES.starter;
          merged.x = z.spawnX;
          merged.y = z.spawnY;
          merged.bigCityMigrated = true;
        }
        return merged;
      }
    }
  } catch (e) {}
  return createInitialState();
}

function clearSaveAndRestart() {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {}
  state = createInitialState();
  robotOutbreak.active = false;
  robotOutbreak.robots = [];
  robotOutbreak.nextIn = 36;
  robotAlert.classList.add("hidden");
  broadcastBar.classList.remove("alert-mode");
  moveTarget = null;
  spawnStreetPeople("starter");
  closeModal(true);
  updateHUD();
  setBroadcast("📡 משדר העיר", "משחק חדש התחיל! יש לך 4 חיים — היכנס לשער השיגור כדי להגיע לעיר.", false);
  showToast("המשחק התחיל מחדש!");
}

window.addEventListener("beforeunload", () => {
  saveGame(true);
});

// ===== כלי עזר =====
function isSecretDoorUnlocked() {
  return state.wins >= 3;
}

function getEffectiveMaxStamina() {
  const outfit = OUTFITS.find((o) => o.id === state.equippedOutfit);
  return state.maxStamina + (outfit ? outfit.bonusStamina : 0);
}

function getEquippedWeaponObj() {
  return WEAPONS.find((w) => w.id === state.equippedWeapon) || null;
}

function getPlayerMoveSpeed() {
  let speed = 5.0;
  if (state.secretUpgrades.includes("turbo_boots")) speed += 1.8;
  if (state.secretUpgrades.includes("jet_boots")) speed += 2.2;
  for (const id of state.secretUpgrades) {
    const u = getSecretUpgradeById(id);
    if (u && u.bonusSpeed) speed += u.bonusSpeed;
  }
  const w = getEquippedWeaponObj();
  if (w && w.bonusSpeed) speed += w.bonusSpeed;
  return Math.min(11.5, speed);
}

function getSecretBonusDamage() {
  let bonus = 0;
  if (state.secretUpgrades.includes("power_gloves")) bonus += 8;
  if (state.secretUpgrades.includes("laser_amp")) bonus += 14;
  if (state.secretUpgrades.includes("supernova_core")) bonus += 20;
  for (const id of state.secretUpgrades) {
    const u = getSecretUpgradeById(id);
    if (u && u.bonusDmg) bonus += u.bonusDmg;
  }
  return bonus;
}

function isPowerCoreUpgrade(u) {
  if (!u || !u.id) return false;
  return u.id.includes("core") || u.id === "infinite_cell";
}

function getCoreStationBooth() {
  const z = getCurrentZone();
  return (z && z.booths && z.booths.find((b) => b.id === "core_station")) || null;
}

function getSecretCoinMultiplier() {
  let mult = 1;
  if (state.secretUpgrades.includes("coin_magnet")) mult += 0.3;
  for (const id of state.secretUpgrades) {
    const u = getSecretUpgradeById(id);
    if (u && u.bonusCoinPct) mult += u.bonusCoinPct;
  }
  return mult;
}

// ===== מערכת כוח גיבור, בוס לכל עולם והשלמת עולם לפני מעבר לעולם הבא =====
function getPlayerPower() {
  let power = 0;
  if (state.style) power += 15;
  power += state.maxHp * 4;
  power += Math.floor(getEffectiveMaxStamina() / 3);
  const w = getEquippedWeaponObj();
  if (w) power += w.bonusDmg * 2;
  power += state.unlockedMoves.length * 7;
  if (state.moveLevels) {
    for (const lvl of Object.values(state.moveLevels)) {
      power += Math.max(0, (lvl || 1) - 1) * 10;
    }
  }
  power += state.secretUpgrades.length * 14 + getSecretBonusDamage();
  return Math.round(power);
}

function getRequiredPowerForWorld(worldN) {
  return 45 + Math.max(0, worldN - 1) * 35;
}

function getWorldBoss(worldN) {
  const scale = 1 + Math.max(0, worldN - 1) * 0.55;
  const presets = [
    { name: "אלוף עיר הגיבורים", emoji: "👑", desc: "הבוס של עולם 1 — נצח אותו כדי לפתוח את הדרך לעולם הבא!" },
    { name: "מפקד עיר העתיד", emoji: "🤖", desc: "הבוס העתידני של עולם 2 — חזק ומשוריין!" },
    { name: "דרקון הלבה", emoji: "🌋", desc: "שליט עיר הלבה והאש (עולם 3)!" },
    { name: "מלך הקרח", emoji: "❄️", desc: "שליט ממלכת הקרח והקריסטל (עולם 4)!" },
    { name: "שומר הג'ונגל", emoji: "🌿", desc: "שליט עיר הג'ונגל והברקת (עולם 5)!" },
    { name: "מפקד הגלקסיה", emoji: "🌌", desc: "שליט עיר הגלקסיה והכוכבים (עולם 6)!" },
    { name: "קיסר הזהב", emoji: "👑", desc: "שליט עיר הזהב והמלכים (עולם 7)!" },
    { name: "אדון הברקים", emoji: "⚡", desc: "שליט עיר הברקים והסופה (עולם 8)!" }
  ];
  const p = worldN <= presets.length ? presets[worldN - 1] : presets[2 + ((worldN - 3) % (presets.length - 2))];
  return {
    id: `world_boss_${worldN}`,
    name: worldN > presets.length ? `${p.name} (עולם ${worldN})` : p.name,
    emoji: p.emoji,
    desc: p.desc,
    maxHp: Math.round(85 * scale),
    reward: Math.round(135 * scale),
    heartDamage: worldN >= 3 ? 2 : 1,
    heartHitChance: Math.min(0.82, 0.62 + (worldN - 1) * 0.04),
    level: `בוס עולם ${worldN}!`,
    isWorldBoss: true,
    bossWorld: worldN
  };
}

function getWorldCompletionStatus(worldN) {
  const w = Math.max(1, worldN);
  const winsNeeded = 3;
  const winsInWorld = (state.worldWins && state.worldWins[w]) || 0;
  const power = getPlayerPower();
  const reqPower = getRequiredPowerForWorld(w);
  const boss = getWorldBoss(w);
  const bossDefeated = Boolean(state.defeatedWorldBosses && state.defeatedWorldBosses[w]);

  const winsOk = winsInWorld >= winsNeeded;
  const powerOk = power >= reqPower;
  const completed = winsOk && powerOk && bossDefeated;

  return {
    worldN: w,
    winsInWorld,
    winsNeeded,
    winsOk,
    power,
    reqPower,
    powerOk,
    boss,
    bossDefeated,
    completed
  };
}

const MAX_MOVE_LEVEL = 5;

function getMoveLevel(moveId) {
  if (!state.moveLevels) state.moveLevels = {};
  return Math.max(1, Math.min(MAX_MOVE_LEVEL, state.moveLevels[moveId] || 1));
}

function getMoveUpgradeCost(move) {
  const lvl = getMoveLevel(move.id);
  return Math.round(35 + lvl * 25 + (move.price || 0) * 0.25);
}

function getEffectiveMove(move) {
  const level = getMoveLevel(move.id);
  return {
    ...move,
    level,
    damage: move.damage + (level - 1) * 6,
    staminaCost: Math.max(2, move.staminaCost - Math.floor((level - 1) / 2))
  };
}

function upgradeMoveById(moveId) {
  let baseMove = moveId === BASE_MOVE.id ? BASE_MOVE : null;
  if (!baseMove && state.style && FIGHTING_STYLES[state.style]) {
    baseMove = FIGHTING_STYLES[state.style].moves.find((x) => x.id === moveId) || null;
  }
  if (!baseMove) return false;
  const lvl = getMoveLevel(moveId);
  if (lvl >= MAX_MOVE_LEVEL) return false;
  const cost = getMoveUpgradeCost(baseMove);
  if (state.coins < cost) return false;

  state.coins -= cost;
  if (!state.moveLevels) state.moveLevels = {};
  state.moveLevels[moveId] = lvl + 1;
  SoundFX.win();
  showToast(`⬆️ ${baseMove.name} שודרג לרמה ${lvl + 1}! (+6 נזק!)`);
  updateHUD();
  return true;
}

function getPlayerMoves() {
  const list = [getEffectiveMove(BASE_MOVE)];
  if (state.style && FIGHTING_STYLES[state.style]) {
    FIGHTING_STYLES[state.style].moves.forEach((m) => {
      if (state.unlockedMoves.includes(m.id)) list.push(getEffectiveMove(m));
    });
  }
  return list;
}

function showToast(text) {
  const div = document.createElement("div");
  div.className = "toast";
  div.textContent = text;
  toastContainer.appendChild(div);
  setTimeout(() => div.remove(), 2900);
}

function setBroadcast(tag, text, isAlert = false) {
  broadcastTag.textContent = tag;
  broadcastText.textContent = text;
  broadcastBar.classList.toggle("alert-mode", isAlert);
  if (!state.rumorsLog.includes(text)) {
    state.rumorsLog.unshift(text);
    if (state.rumorsLog.length > 12) state.rumorsLog.pop();
  }
}

function updateHUD() {
  const styleObj = state.style ? FIGHTING_STYLES[state.style] : null;
  const outfitObj = OUTFITS.find((o) => o.id === state.equippedOutfit);
  hudAvatar.textContent = outfitObj ? outfitObj.emoji : styleObj ? styleObj.emoji : "🧑";

  let roleText = styleObj ? styleObj.name : "בן אדם רגיל";
  if (state.isSecretMechanic) roleText += " • 🔧 מכונאי סודי";
  hudRole.textContent = roleText;

  hudHpText.textContent = `${state.hp} / ${state.maxHp}`;
  const fullHearts = "❤️".repeat(Math.max(0, state.hp));
  const emptyHearts = "🖤".repeat(Math.max(0, state.maxHp - state.hp));
  hudHearts.textContent = fullHearts + emptyHearts;

  const maxStam = getEffectiveMaxStamina();
  if (state.stamina > maxStam) state.stamina = maxStam;
  hudStaminaText.textContent = `${state.stamina} / ${maxStam}`;
  hudStaminaBar.style.width = `${Math.max(0, Math.min(100, (state.stamina / maxStam) * 100))}%`;

  hudCoins.textContent = `${state.coins} ₪`;
  hudWins.textContent = state.wins;

  // עדכון פס "מה יש לי" בלוח למעלה בצד
  if (hudInventory) {
    const weaponObj = getEquippedWeaponObj();
    const movesCount = getPlayerMoves().length;
    const chips = [];
    chips.push(`<span class="inv-chip highlight">💪 כוח: ${getPlayerPower()}</span>`);
    if (state.carriedCore) {
      chips.push(`<span class="inv-chip secret">✋ ביד: ${state.carriedCore.emoji} ${state.carriedCore.name} (לך להתקין!)</span>`);
    }
    chips.push(`<span class="inv-chip${weaponObj ? " highlight" : ""}">⚔️ נשק: ${weaponObj ? `${weaponObj.emoji} ${weaponObj.name}` : "ללא"}</span>`);
    chips.push(`<span class="inv-chip${outfitObj ? " highlight" : ""}">👕 תלבושת: ${outfitObj ? `${outfitObj.emoji} ${outfitObj.name}` : "רגילה"}</span>`);
    chips.push(`<span class="inv-chip">💥 ${movesCount} ${movesCount === 1 ? "מהלך" : "מהלכים"}</span>`);
    if (state.ownedWeapons.length > 1) {
      chips.push(`<span class="inv-chip">🗡️ ${state.ownedWeapons.length} נשקים</span>`);
    }
    if (state.secretUpgrades.length > 0) {
      const secretNames = state.secretUpgrades
        .map((id) => {
          const u = getSecretUpgradeById(id);
          return u ? `${u.emoji} ${u.name}` : "";
        })
        .filter(Boolean);
      const shown = secretNames.slice(0, 3).join(" • ") + (secretNames.length > 3 ? ` (+${secretNames.length - 3})` : "");
      chips.push(`<span class="inv-chip secret">🔧 ${shown}</span>`);
    }
    hudInventory.innerHTML = chips.join("");
  }

  const z = getCurrentZone();
  zoneBanner.textContent = z.name;

  // הנחיה חיה למעלה
  if (state.zone === "starter") {
    questHint.textContent = "לך לאורך הרחוב אל שער השיגור הזוהר כדי להגיע לעיר הגיבורים!";
  } else if (state.carriedCore) {
    questHint.textContent = `🔋 יש לך ביד את ${state.carriedCore.name}! עקוב אחרי החצים הזוהרים אל ⚡ תחנת ליבות הכוח בצפון העיר!`;
  } else if (robotOutbreak.active) {
    questHint.textContent = isPlayerProtectedFromRobots()
      ? "🛡️ אתה מוגן אצל המכונאי הסודי! אפשר לחכות או לצאת להילחם ברובוטים!"
      : "🚨 רובוטים בעיר! לחץ על רובוט כדי להילחם בו, או רוץ למכונאי הסודי למחסה!";
  } else {
    const wNum = getWorldNumber(state.zone);
    const st = getWorldCompletionStatus(wNum);
    if (st.completed) {
      questHint.textContent = `🌟 סיימת את עולם ${wNum}! כנס לכיכר המרכזית כדי לעבור לעולם ${wNum + 1}!`;
    } else if (!state.style) {
      questHint.textContent = "לך לדוכן אמנויות הלחימה ובחר סגנון כדי להתחזק ולסיים את העולם!";
    } else {
      questHint.textContent = `יעד עולם ${wNum}: 🏆 ${Math.min(st.winsInWorld, st.winsNeeded)}/${st.winsNeeded} ניצחונות • 💪 כוח ${st.power}/${st.reqPower} • 👑 בוס ${st.bossDefeated ? "✅" : "❌"}`;
    }
  }

  // כפתור משדר השיבוש למכונאי סודי בזמן התפרצות
  if (robotOutbreak.active && state.secretUpgrades.includes("emp_transmitter")) {
    btnEmp.classList.remove("hidden");
  } else {
    btnEmp.classList.add("hidden");
  }

  saveGame();
}

// ===== טיפול באיבוד חיים (בלי איפוס משחק — רק הפסד בקרב וחזרה עם כל הציוד!) =====
function losePlayerHearts(amount, reasonText) {
  state.hp = Math.max(0, state.hp - amount);
  SoundFX.hit();
  updateHUD();

  if (state.hp <= 0) {
    triggerBattleDefeat(reasonText);
    return true;
  }
  return false;
}

function triggerBattleDefeat(reasonText) {
  SoundFX.lose();
  // מחזירים חיים וסיבולת מלאים ושומרים את כל הכסף, הציוד, המהלכים וההתקדמות!
  state.hp = state.maxHp;
  state.stamina = getEffectiveMaxStamina();
  robotOutbreak.invulnTimer = 2.5;
  saveGame();

  openModal("😵 הפסדת בקרב!", `
    <div class="intro-box" style="border-color:#f97316; background:rgba(249,115,22,0.16); text-align:center;">
      <div style="font-size:52px; margin-bottom:8px;">🥊</div>
      <div style="font-size:20px; font-weight:900; margin-bottom:6px;">${reasonText}</div>
      <div>הפסדת הפעם, אבל <strong>המשחק לא מתאפס!</strong> כל הכסף, הנשקים, התלבושות והניצחונות שלך נשארו אצלך.</div>
      <div style="margin-top:8px; color:#86efac; font-weight:800;">❤️ החיים והסיבולת שלך התמלאו מחדש — אפשר להמשיך מיד!</div>
    </div>
    <button class="action-btn green" id="btn-back-after-loss">🏙️ חזרה לעיר</button>
  `);
  document.getElementById("btn-back-after-loss").onclick = () => {
    closeModal();
    updateHUD();
  };
}

// ===== התפרצות רובוטים בעיר (אפשר להילחם בהם או להתחבא אצל המכונאי הסודי!) =====
function startRobotOutbreak() {
  if (state.zone === "starter" || modalOpen || robotOutbreak.active) return;

  const z = getCurrentZone();
  robotOutbreak.active = true;
  robotOutbreak.timer = 22;
  robotOutbreak.shieldUsedThisWave = false;
  robotOutbreak.invulnTimer = 1.6;
  robotOutbreak.robots = [];

  const worldN = getWorldNumber(state.zone);
  const scaleMult = 1 + Math.max(0, worldN - 1) * 0.4;
  const count = worldN >= 2 ? 4 : 3;
  const names =
    worldN >= 2
      ? [`רובוט לייזר (עולם ${worldN})`, `רובוט מגן סייבר`, `רובוט טורבו`, `מפקד רובוטים #${worldN}`]
      : ["רובוט סיור", "רובוט ברזל", "רובוט תוקף"];

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + 0.5;
    const dist = 340 + (i % 2) * 80;
    let rx = Math.max(80, Math.min(z.worldW - 80, state.x + Math.cos(angle) * dist));
    let ry = Math.max(80, Math.min(z.worldH - 80, state.y + Math.sin(angle) * dist));
    // לא מזמנים רובוט בתוך מחסה המכונאי הסודי
    if (isPointInShelter(rx, ry)) {
      rx = Math.max(120, rx - 420);
      ry = Math.max(120, ry - 320);
    }
    robotOutbreak.robots.push({
      id: "robot_" + Date.now() + "_" + i,
      name: names[i % names.length],
      emoji: "🤖",
      x: rx,
      y: ry,
      speed: Math.min(3.3, (worldN >= 2 ? 2.1 : 1.75) + i * 0.14),
      maxHp: Math.round((55 + i * 12) * scaleMult),
      reward: Math.round((45 + i * 10) * scaleMult),
      heartDamage: 1,
      heartHitChance: 0.45
    });
  }

  SoundFX.siren();
  robotAlert.classList.remove("hidden");
  robotTimerEl.textContent = Math.ceil(robotOutbreak.timer);
  setBroadcast(
    "🚨 משדר חירום",
    "רובוטים פרצו לעיר! אפשר להילחם בהם ישירות (לחץ על רובוט) או להתחבא אצל המכונאי הסודי!",
    true
  );
  showToast("🚨 רובוטים בעיר! הילחם בהם או רוץ למכונאי הסודי!");
  updateHUD();
}

function endRobotOutbreak(reason = "timeout") {
  robotOutbreak.active = false;
  robotOutbreak.robots = [];
  robotOutbreak.nextIn = 42 + Math.random() * 18;
  robotAlert.classList.add("hidden");
  broadcastBar.classList.remove("alert-mode");
  state.survivedOutbreaks += 1;

  const bonus = reason === "defeated" ? 50 : reason === "emp" ? 35 : reason === "shelter" ? 15 : 25;
  state.coins += bonus;
  SoundFX.win();
  const msg =
    reason === "defeated"
      ? `ניצחת והשמדת את כל הרובוטים! הדוכנים נפתחו מחדש (+${bonus} ₪ בונוס גיבור)!`
      : reason === "emp"
      ? `משדר השיבוש סילק את כל הרובוטים! הדוכנים נפתחו מחדש (+${bonus} ₪)!`
      : reason === "shelter"
      ? `חיכית בבטחה אצל המכונאי הסודי והרובוטים עזבו! הדוכנים פתוחים (+${bonus} ₪)!`
      : `הרובוטים עזבו את העיר! בעלי החנויות פתחו שוב את הדוכנים (+${bonus} ₪ בונוס הישרדות)!`;
  setBroadcast("📡 משדר העיר", msg, false);
  showToast(`✅ מתקפת הרובוטים נגמרה! קיבלת ${bonus} ₪`);
  updateHUD();
}

function startRobotBattle(robot) {
  if (!robot || !robotOutbreak.active) return;
  SoundFX.click();
  startBattle({
    id: robot.id,
    name: robot.name,
    emoji: "🤖",
    maxHp: robot.maxHp,
    reward: robot.reward,
    heartDamage: robot.heartDamage || 1,
    heartHitChance: robot.heartHitChance || 0.45,
    isRobot: true,
    robotRef: robot
  });
}

btnEmp.addEventListener("click", () => {
  if (!robotOutbreak.active) return;
  SoundFX.emp();
  endRobotOutbreak("emp");
});

if (btnFightRobot) {
  btnFightRobot.addEventListener("click", () => {
    if (!robotOutbreak.active || robotOutbreak.robots.length === 0) return;
    // בוחרים את הרובוט הקרוב ביותר לשחקן ונכנסים לקרב!
    let closest = robotOutbreak.robots[0];
    let bestD = Infinity;
    for (const r of robotOutbreak.robots) {
      const d = Math.hypot(state.x - r.x, state.y - r.y);
      if (d < bestD) {
        bestD = d;
        closest = r;
      }
    }
    startRobotBattle(closest);
  });
}

if (btnShelterRun) {
  btnShelterRun.addEventListener("click", () => {
    if (modalOpen) return;
    const z = getCurrentZone();
    const mechs = z.booths.filter((b) => b.isSecret);
    if (mechs.length === 0) return;
    // רץ אל המכונאי הסודי הקרוב ביותר!
    let mech = mechs[0];
    let bestD = Infinity;
    for (const m of mechs) {
      const d = Math.hypot(state.x - (m.x + m.w / 2), state.y - (m.y + m.h / 2));
      if (d < bestD) {
        bestD = d;
        mech = m;
      }
    }
    SoundFX.click();
    moveTarget = {
      x: mech.x + mech.w / 2,
      y: mech.y + mech.h / 2,
      autoOpen: { isNpc: false, booth: mech }
    };
    showToast(`🛡️ רץ אל ${mech.signTitle} — שם אתה מוגן!`);
  });
}

// ===== מערכת חלונות (Modals) =====
function openModal(title, htmlContent) {
  clearAllKeys();
  modalOpen = true;
  moveTarget = null;
  modalTitle.textContent = title;
  modalBody.innerHTML = htmlContent;
  modalOverlay.classList.remove("hidden");
  interactBtn.classList.add("hidden");
}

function closeModal(force = false) {
  if (modalLocked && !force) return;
  activeBattleToken += 1;
  if (activeMinigameCleanup) {
    activeMinigameCleanup();
    activeMinigameCleanup = null;
  }
  clearAllKeys();
  modalOpen = false;
  inSecretMechanicModal = false;
  modalOverlay.classList.add("hidden");
  modalBody.innerHTML = "";
  updateHUD();
}

modalClose.addEventListener("click", () => {
  SoundFX.click();
  closeModal();
});

modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay && !modalLocked) {
    SoundFX.click();
    closeModal();
  }
});

// ===== מעבר אזור (שיגור / דלת סתרים) =====
function beginTeleport(targetZone, arrivalText) {
  SoundFX.teleport();
  teleportEffect = 1.0;
  teleportTargetZone = { zone: targetZone, text: arrivalText };
  moveTarget = null;
}

// ===== כניסה לדוכן או לאיש ברחוב =====
function handleInteraction(target) {
  if (!target || modalOpen) return;

  // אם זה רובוט ברחוב!
  if (target.isRobot) {
    startRobotBattle(target.robot);
    return;
  }

  // אם זה בניין / בית שניתן להיכנס אליו!
  if (target.isBuilding) {
    enterBuilding(target.building);
    return;
  }

  // אם זה תושב ברחוב
  if (target.isNpc) {
    openNpcModal(target.npc);
    return;
  }

  const booth = target.booth;

  // אם יש התפרצות רובוטים והחנות סגורה!
  if (robotOutbreak.active && booth.canClose) {
    SoundFX.wrong();
    showToast("🔒 הדוכן סגור בגלל הרובוטים! ברח עד שהם ילכו!");
    return;
  }

  SoundFX.click();

  switch (booth.id) {
    case "teleport_to_city":
      beginTeleport("city", "השתגרת לעיר הגיבורים! בחר סגנון לחימה או הירשם לתחרויות!");
      break;
    case "core_station":
      openCoreStationModal();
      break;
    case "secret_door":
    case "back_to_world1":
      openWorldPortalModal();
      break;
    case "dojo":
      openDojoModal();
      break;
    case "gear_shop":
      openGearShopModal();
      break;
    case "training":
      openTrainingModal();
      break;
    case "dance_comp":
      openDanceCompetition();
      break;
    case "trivia_comp":
      openTriviaCompetition();
      break;
    case "arena":
      openArenaMenu();
      break;
    case "secret_mechanic":
    case "secret_mechanic_2":
      openSecretMechanicModal(booth.mechanicKey || "city_mech_1");
      break;
    case "broadcast_board":
      openBroadcastsModal();
      break;
  }
}

// ===== תחנת התקנת ליבות הכוח (לוקחים את הליבה ביד מהמכונאי ומתקינים כאן!) =====
function openCoreStationModal() {
  const installedCores = state.secretUpgrades
    .map((id) => getSecretUpgradeById(id))
    .filter((u) => u && isPowerCoreUpgrade(u));

  const carried = state.carriedCore ? getSecretUpgradeById(state.carriedCore.id) || state.carriedCore : null;

  const carrySection = carried
    ? `<div class="intro-box" style="border-color:#22d3ee; background:rgba(6,182,212,0.2); text-align:center;">
         <div style="font-size:52px; margin-bottom:6px;">${carried.emoji}</div>
         <div style="font-size:20px; font-weight:900;">הגעת עם ${carried.name} ביד!</div>
         <div style="margin-top:6px;">${carried.desc || "התקן את ליבת הכוח בתוך התחנה כדי להפעיל את כל הכוח שלה!"}</div>
         <div style="margin-top:12px;">
           <button class="action-btn green" id="btn-install-core" style="font-size:17px; padding:12px 22px;">
             ⚡ התקן את ${carried.name} עכשיו!
           </button>
         </div>
       </div>`
    : `<div class="intro-box" style="text-align:center;">
         <div style="font-size:44px; margin-bottom:6px;">⚡</div>
         <div><strong>תחנת ליבות הכוח</strong> מוכנה להתקנה!</div>
         <div style="margin-top:6px; color:#cbd5e1;">
           קנה <strong>ליבת כוח</strong> אצל אחד מהמכונאים הסודיים — הדמות שלך תחזיק אותה ביד, והחצים הזוהרים יובילו אותך ישר לכאן להתקנה!
         </div>
       </div>`;

  const installedHtml =
    installedCores.length > 0
      ? `<div class="section-heading">🔋 ליבות כוח שכבר התקנת (${installedCores.length})</div>
         <div class="card-grid">
           ${installedCores
             .map(
               (u) => `
               <div class="game-card owned">
                 <div class="card-emoji">${u.emoji}</div>
                 <div class="card-title">${u.name}</div>
                 <div class="card-desc">${u.desc}</div>
                 <button class="action-btn green" disabled>✅ מותקנת ופועלת!</button>
               </div>
             `
             )
             .join("")}
         </div>`
      : "";

  openModal("⚡ תחנת ליבות הכוח", `
    ${carrySection}
    ${installedHtml}
    <button class="action-btn" id="btn-close-core-station">חזרה לעיר</button>
  `);

  const installBtn = document.getElementById("btn-install-core");
  if (installBtn && carried) {
    installBtn.onclick = () => {
      if (!state.secretUpgrades.includes(carried.id)) {
        state.secretUpgrades.push(carried.id);
        if (carried.id === "cyber_core") {
          state.maxHp += 2;
          state.hp = state.maxHp;
          state.maxStamina += 15;
          state.stamina = getEffectiveMaxStamina();
        } else if (carried.id === "supernova_core") {
          state.maxHp += 2;
          state.hp = state.maxHp;
        }
        if (carried.bonusMaxHp) {
          state.maxHp += carried.bonusMaxHp;
          state.hp = state.maxHp;
        }
        if (carried.bonusMaxStam) {
          state.maxStamina += carried.bonusMaxStam;
          state.stamina = getEffectiveMaxStamina();
        }
      }
      state.carriedCore = null;
      SoundFX.win();
      setBroadcast("⚡ משדר העיר", `ליבת הכוח ${carried.name} הותקנה בהצלחה בתחנת ליבות הכוח!`, false);
      showToast(`⚡ ${carried.name} הותקנה ופועלת עכשיו!`);
      updateHUD();
      openCoreStationModal();
    };
  }
  const closeBtn = document.getElementById("btn-close-core-station");
  if (closeBtn) closeBtn.onclick = () => closeModal();
}

// ===== שער העולמות האינסופיים (נפתח רק אחרי שמסיימים את העולם הנוכחי וחזקים מספיק!) =====
function openWorldPortalModal() {
  const curr = Math.max(1, getWorldNumber(state.zone));
  const nextW = curr + 1;
  const st = getWorldCompletionStatus(curr);
  const alreadyUnlockedNext = (state.highestWorld || 1) >= nextW;
  const canAdvance = st.completed || alreadyUnlockedNext;
  const maxUnlocked = Math.max(state.highestWorld || 1, st.completed ? nextW : curr);
  const nextName = getWorldDisplayName(nextW);

  const quickButtons = [];
  const startList = Math.max(1, maxUnlocked - 7);
  for (let w = startList; w <= maxUnlocked; w++) {
    const isHere = w === curr;
    quickButtons.push(
      `<button class="action-btn ${isHere ? "green" : ""}" data-jump-world="${w}" ${isHere ? "disabled" : ""}>🌍 עולם ${w}${isHere ? " (כאן)" : ""}</button>`
    );
  }

  openModal("🌀 שער העולמות האינסופיים", `
    <div class="intro-box" style="text-align:center;">
      <div style="font-size:46px; margin-bottom:4px;">${canAdvance ? "🌀" : "🔒"}</div>
      <div style="font-size:18px; font-weight:900;">אתה נמצא כרגע ב: ${getWorldDisplayName(curr)}</div>
      <div style="margin-top:6px;">
        ${
          canAdvance
            ? `<span style="color:#4ade80; font-weight:900;">✅ סיימת את עולם ${curr} ואתה חזק מספיק! השער לעולם הבא פתוח!</span>`
            : `כדי לעבור אל <strong>${nextName}</strong>, צריך קודם לסיים את עולם ${curr} ולהתחזק:`
        }
      </div>
    </div>

    <div class="card-grid">
      <div class="game-card ${st.winsOk ? "owned" : ""}">
        <div class="card-emoji">🏆</div>
        <div class="card-title">${st.winsOk ? "✅" : "⏳"} ניצחונות בעולם ${curr}</div>
        <div class="card-desc">נצח ${st.winsNeeded} קרבות בעולם הזה (זירה, רחוב, בניינים או רובוטים).</div>
        <div class="card-meta"><span class="badge">${Math.min(st.winsInWorld, st.winsNeeded)} / ${st.winsNeeded} ניצחונות</span></div>
      </div>

      <div class="game-card ${st.powerOk ? "owned" : ""}">
        <div class="card-emoji">💪</div>
        <div class="card-title">${st.powerOk ? "✅" : "⏳"} כוח גיבור מספיק</div>
        <div class="card-desc">שדרג פעלולים, קנה נשקים, אמן חיים/סיבולת או שדרג אצל המכונאים הסודיים!</div>
        <div class="card-meta"><span class="badge">כוח: ${st.power} / ${st.reqPower}</span></div>
      </div>

      <div class="game-card ${st.bossDefeated ? "owned" : ""}">
        <div class="card-emoji">${st.boss.emoji}</div>
        <div class="card-title">${st.bossDefeated ? "✅" : "👑"} בוס עולם ${curr}: ${st.boss.name}</div>
        <div class="card-desc">${st.boss.desc}</div>
        <div class="card-meta">
          <span class="badge">❤️ חיים: ${st.boss.maxHp}</span>
          <span class="badge">💵 פרס: ${st.boss.reward} ₪</span>
        </div>
        ${
          st.bossDefeated
            ? `<button class="action-btn green" disabled>✅ הבוס הובס!</button>`
            : `<button class="action-btn red" id="btn-fight-world-boss">⚔️ הילחם בבוס של עולם ${curr}!</button>`
        }
      </div>
    </div>

    <div style="display:flex; flex-direction:column; gap:8px;">
      ${
        canAdvance
          ? `<button class="action-btn orange" id="btn-go-next-world" style="font-size:17px; padding:13px;">
               🚀 עבור לעולם הבא: ${nextName}!
             </button>`
          : `<button class="action-btn" disabled style="font-size:15px; padding:12px;">
               🔒 השער ל-${nextName} נעול — השלם את 3 המשימות למעלה!
             </button>`
      }
      ${
        curr > 1
          ? `<button class="action-btn" id="btn-go-prev-world">⬅️ חזור לעולם ${curr - 1}: ${getWorldDisplayName(curr - 1)}</button>`
          : ""
      }
    </div>
    ${
      maxUnlocked > 1
        ? `<div class="section-heading">🌍 עולמות שפתחת (עד עולם ${maxUnlocked})</div>
           <div style="display:flex; flex-wrap:wrap; gap:8px;">${quickButtons.join("")}</div>`
        : ""
    }
  `);

  function travelToWorld(targetN) {
    if (targetN > maxUnlocked) return;
    const zKey = zoneNameForWorld(targetN);
    state.world2Visited = state.world2Visited || targetN >= 2;
    state.highestWorld = Math.max(state.highestWorld || 1, targetN);
    closeModal();
    beginTeleport(zKey, `🌟 הגעת אל ${getWorldDisplayName(targetN)}! השלם את האתגרים וחפש את 2 המכונאים הסודיים!`);
  }

  const nextBtn = document.getElementById("btn-go-next-world");
  if (nextBtn) nextBtn.onclick = () => travelToWorld(nextW);
  const bossBtn = document.getElementById("btn-fight-world-boss");
  if (bossBtn) bossBtn.onclick = () => startBattle(st.boss);
  const prevBtn = document.getElementById("btn-go-prev-world");
  if (prevBtn) prevBtn.onclick = () => travelToWorld(curr - 1);
  modalBody.querySelectorAll("[data-jump-world]").forEach((btn) => {
    btn.onclick = () => travelToWorld(Number(btn.getAttribute("data-jump-world")));
  });
}

// ===== כניסה לבניינים ובתים בעיר (אולי מישהו שרוצה להרביץ, אולי מישהו נחמד, ואולי רובוט!) =====
function enterBuilding(b) {
  SoundFX.click();
  const key = `${state.zone}_${b.name}`;
  const now = Date.now();
  const lastVisit = buildingCooldowns[key] || 0;

  if (now - lastVisit < 22000) {
    openModal(`🏢 בתוך ${b.name}`, `
      <div class="intro-box" style="text-align:center;">
        <div style="font-size:44px; margin-bottom:6px;">🏠</div>
        <div>כבר בדקת את <strong>${b.name}</strong> ממש עכשיו — כרגע שקט כאן בפנים.</div>
        <div style="margin-top:6px; color:#cbd5e1;">נסה להיכנס לבניין אחר בעיר או לחזור לכאן בעוד כמה שניות!</div>
      </div>
      <button class="action-btn green" id="bld-leave">🚪 צא חזרה לרחוב</button>
    `);
    document.getElementById("bld-leave").onclick = () => closeModal();
    return;
  }

  buildingCooldowns[key] = now;
  const roll = Math.random();
  const isW2 = state.zone === "world2";

  if (roll < 0.36) {
    // 1. מישהו שסתם רוצה להרביץ לך!
    const bullies = [
      { name: "בריון המסדרון", emoji: "😠", hp: isW2 ? 95 : 52, reward: isW2 ? 85 : 48 },
      { name: "לוחם קשוח מהבניין", emoji: "🥊", hp: isW2 ? 105 : 60, reward: isW2 ? 95 : 55 },
      { name: "שומר עצבני", emoji: "💢", hp: isW2 ? 115 : 66, reward: isW2 ? 105 : 62 }
    ];
    const bully = bullies[Math.floor(Math.random() * bullies.length)];
    openModal(`🏢 בתוך ${b.name}`, `
      <div class="intro-box" style="border-color:#f97316; background:rgba(249,115,22,0.16); text-align:center;">
        <div style="font-size:52px; margin-bottom:6px;">${bully.emoji}</div>
        <div style="font-size:20px; font-weight:900;">${bully.name} קפץ מולך!</div>
        <div style="margin-top:6px;">"היי! מה אתה עושה בתוך ${b.name}?! בא לי להרביץ — בוא לקרב!"</div>
        <div style="margin-top:8px; color:#facc15; font-weight:800;">❤️ חיים של היריב: ${bully.hp} | 💵 פרס ניצחון: ${bully.reward} ₪</div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
        <button class="action-btn red" id="bld-fight">⚔️ הילחם בו!</button>
        <button class="action-btn" id="bld-run">🏃 צא חזרה לרחוב</button>
      </div>
    `);
    document.getElementById("bld-fight").onclick = () => {
      startBattle({
        id: "bld_bully_" + Date.now(),
        name: bully.name,
        emoji: bully.emoji,
        maxHp: bully.hp,
        reward: bully.reward,
        heartDamage: 1,
        heartHitChance: 0.44
      });
    };
    document.getElementById("bld-run").onclick = () => closeModal();
  } else if (roll < 0.72) {
    // 2. מישהו נחמד שרוצה לעזור לך!
    const giftCoins = isW2 ? 45 + Math.floor(Math.random() * 35) : 25 + Math.floor(Math.random() * 25);
    state.coins += giftCoins;
    state.hp = state.maxHp;
    state.stamina = getEffectiveMaxStamina();
    SoundFX.win();
    updateHUD();

    const helpers = [
      { name: "שכן נחמד", emoji: "😊", line: `איזה כיף שבאת לבקר ב-${b.name}! הנה חטיף אנרגיה, ריפוי מלא ומתנה בשבילך!` },
      { name: "רופאה אדיבה", emoji: "👩‍⚕️", line: "נראה שעבדת קשה בעיר! ריפאתי לך את כל החיים והסיבולת, וקח גם קצת כסף לדרך!" },
      { name: "מעריץ שלך", emoji: "🤩", line: "וואו! אתה הגיבור של העיר! קח ממני מתנה כדי שתקנה נשק מגניב יותר!" }
    ];
    const helper = helpers[Math.floor(Math.random() * helpers.length)];

    openModal(`🏢 בתוך ${b.name}`, `
      <div class="intro-box" style="border-color:#22c55e; background:rgba(22,163,74,0.18); text-align:center;">
        <div style="font-size:52px; margin-bottom:6px;">${helper.emoji}</div>
        <div style="font-size:20px; font-weight:900;">${helper.name} שמח לעזור לך!</div>
        <div style="margin-top:6px;">"${helper.line}"</div>
        <div style="margin-top:10px; font-size:18px; color:#86efac; font-weight:900;">
          ❤️ חיים מלאים • ⚡ סיבולת מלאה • 💵 +${giftCoins} ₪!
        </div>
      </div>
      <button class="action-btn green" id="bld-thanks">🙌 תודה רבה! חזרה לעיר</button>
    `);
    document.getElementById("bld-thanks").onclick = () => closeModal();
  } else {
    // 3. רובוט שמתחבא בתוך הבניין!
    const rHp = isW2 ? 105 : 62;
    const rReward = isW2 ? 95 : 58;
    SoundFX.siren();
    openModal(`🏢 בתוך ${b.name}`, `
      <div class="intro-box" style="border-color:#ef4444; background:rgba(220,38,38,0.18); text-align:center;">
        <div style="font-size:54px; margin-bottom:6px;">🤖</div>
        <div style="font-size:20px; font-weight:900;">הפתעה! רובוט מתחבא בתוך ${b.name}!</div>
        <div style="margin-top:6px;">"ביפ-בופ! זיהיתי גיבור עיר! מתכונן לקרב!"</div>
        <div style="margin-top:8px; color:#facc15; font-weight:800;">❤️ חיים של הרובוט: ${rHp} | 💵 פרס השמדה: ${rReward} ₪</div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
        <button class="action-btn red" id="bld-fight-bot">⚔️ הילחם ברובוט!</button>
        <button class="action-btn" id="bld-escape-bot">🏃 ברח חזרה לרחוב</button>
      </div>
    `);
    document.getElementById("bld-fight-bot").onclick = () => {
      startBattle({
        id: "bld_robot_" + Date.now(),
        name: "רובוט מסתתר",
        emoji: "🤖",
        maxHp: rHp,
        reward: rReward,
        heartDamage: 1,
        heartHitChance: 0.45
      });
    };
    document.getElementById("bld-escape-bot").onclick = () => closeModal();
  }
}

// ===== 1. אינטראקציה עם איש ברחוב (שיחה + הזמנה לקרב!) =====
function openNpcModal(npc) {
  if (!npc.fighter) {
    openModal(`${npc.emoji} ${npc.name}`, `
      <div class="intro-box">${npc.quote}</div>
      <button class="action-btn" id="npc-ok">הבנתי!</button>
    `);
    document.getElementById("npc-ok").onclick = () => closeModal();
    return;
  }

  openModal(`${npc.emoji} ${npc.name}`, `
    <div class="intro-box">
      <strong>${npc.name} אומר:</strong><br/>
      "${npc.quote}"
    </div>
    <div class="card-grid">
      <div class="game-card">
        <div class="card-emoji">⚔️</div>
        <div class="card-title">הזמן לקרב רחוב!</div>
        <div class="card-desc">הילחם נגד ${npc.name} ממש כאן ברחוב וזכה בכסף ובניצחון!</div>
        <div class="card-meta">
          <span class="badge">❤️ יריב: ${npc.maxHp}</span>
          <span class="badge">💵 פרס: ${npc.reward} ₪</span>
        </div>
        <button class="action-btn red" id="btn-street-fight">⚔️ התחל קרב!</button>
      </div>
      <div class="game-card">
        <div class="card-emoji">👋</div>
        <div class="card-title">המשך לטייל בעיר</div>
        <div class="card-desc">להמשיך להסתובב ברחובות ולבדוק דוכנים אחרים.</div>
        <button class="action-btn" id="btn-npc-bye">חזרה לרחוב</button>
      </div>
    </div>
  `);

  document.getElementById("btn-street-fight").onclick = () => {
    startBattle({
      id: npc.id,
      name: npc.name,
      emoji: npc.emoji,
      maxHp: npc.maxHp,
      heartHitChance: 0.72,
      heartDamage: npc.heartDamage || 1,
      reward: npc.reward,
      level: "קרב רחוב"
    });
  };
  document.getElementById("btn-npc-bye").onclick = () => closeModal();
}

// ===== 2. דוכן אמנויות הלחימה (בחירת ג'ודו / קפוארה / נינג'ה + קניית מהלכים!) =====
function openDojoModal() {
  if (!state.style) {
    const cards = Object.values(FIGHTING_STYLES)
      .map(
        (s) => `
        <div class="game-card">
          <div class="card-emoji">${s.emoji}</div>
          <div class="card-title">${s.shortName}</div>
          <div class="card-desc">${s.desc}</div>
          <button class="action-btn orange" data-pick-style="${s.id}">בחר ${s.shortName}!</button>
        </div>
      `
      )
      .join("");

    openModal("🥋 דוכן אמנויות הלחימה — בחר את הסגנון שלך!", `
      <div class="intro-box">
        התחלת כבן אדם רגיל! עכשיו בחר את סגנון הלחימה שלך: <strong>ג'ודו, קפוארה או נינג'ה</strong>.
        ברגע שתבחר, תקבל מהלך פתיחה בחינם ותוכל לקנות מהלכים מיוחדים של הסגנון שלך!
      </div>
      <div class="card-grid">${cards}</div>
    `);

    modalBody.querySelectorAll("[data-pick-style]").forEach((btn) => {
      btn.onclick = () => {
        const sid = btn.getAttribute("data-pick-style");
        const s = FIGHTING_STYLES[sid];
        state.style = sid;
        if (!state.unlockedMoves.includes(s.starterMoveId)) {
          state.unlockedMoves.push(s.starterMoveId);
        }
        SoundFX.win();
        setBroadcast("📢 משדר העיר", `לוחם חדש הצטרף לעיר בתור ${s.name}!`, false);
        showToast(`${s.emoji} הפכת ל${s.name}!`);
        updateHUD();
        openDojoModal();
      };
    });
    return;
  }

  const styleObj = FIGHTING_STYLES[state.style];
  const allDojoMoves = [BASE_MOVE, ...styleObj.moves];
  const moveCards = allDojoMoves
    .map((rawM) => {
      const owned = rawM.id === BASE_MOVE.id || state.unlockedMoves.includes(rawM.id);
      const eff = getEffectiveMove(rawM);
      const canBuy = state.coins >= rawM.price;
      const upCost = getMoveUpgradeCost(rawM);
      const canUpgrade = eff.level < MAX_MOVE_LEVEL && state.coins >= upCost;

      let btnHtml = "";
      if (!owned) {
        btnHtml = `<button class="action-btn orange" data-buy-move="${rawM.id}" ${canBuy ? "" : "disabled"}>💵 קנה ב-${rawM.price} ₪</button>`;
      } else if (eff.level >= MAX_MOVE_LEVEL) {
        btnHtml = `<button class="action-btn green" disabled>👑 רמה מקסימלית (${MAX_MOVE_LEVEL})!</button>`;
      } else {
        btnHtml = `<button class="action-btn purple" data-upgrade-move="${rawM.id}" ${canUpgrade ? "" : "disabled"}>⬆️ שדרג לרמה ${eff.level + 1} (+6 נזק) • ${upCost} ₪</button>`;
      }

      return `
        <div class="game-card ${owned ? "owned" : ""}">
          <div class="card-emoji">${rawM.emoji}</div>
          <div class="card-title">${rawM.name}${owned ? ` <span style="color:#facc15; font-size:13px;">(⭐ רמה ${eff.level})</span>` : ""}</div>
          <div class="card-desc">${rawM.desc}</div>
          <div class="card-meta">
            <span class="badge">💥 נזק: ${eff.damage}</span>
            <span class="badge">⚡ סיבולת: ${eff.staminaCost}</span>
          </div>
          ${btnHtml}
        </div>
      `;
    })
    .join("");

  openModal(`${styleObj.emoji} מהלכים ופעלולים — ${styleObj.shortName}`, `
    <div class="intro-box">
      אתה <strong>${styleObj.name}</strong>! כאן קונים מהלכים חדשים וגם <strong>משדרגים פעלולים קיימים עד רמה ${MAX_MOVE_LEVEL}</strong>!
      <br/>כסף זמין: <strong>${state.coins} ₪</strong>
    </div>
    <div class="card-grid">${moveCards}</div>
  `);

  modalBody.querySelectorAll("[data-buy-move]").forEach((btn) => {
    btn.onclick = () => {
      const mid = btn.getAttribute("data-buy-move");
      const m = styleObj.moves.find((x) => x.id === mid);
      if (!m || state.coins < m.price) return;
      state.coins -= m.price;
      state.unlockedMoves.push(m.id);
      SoundFX.coin();
      showToast(`✨ למדת פעלול חדש: ${m.name}!`);
      updateHUD();
      openDojoModal();
    };
  });

  modalBody.querySelectorAll("[data-upgrade-move]").forEach((btn) => {
    btn.onclick = () => {
      const mid = btn.getAttribute("data-upgrade-move");
      if (upgradeMoveById(mid)) {
        openDojoModal();
      }
    };
  });
}

// ===== 3. דוכן נשקים ותלבושות (חרב אש/קרח/מים/לבה, סכינים, גרזן קרב, תלבושות לקפוארה ונינג'ה!) =====
function openGearShopModal() {
  const weaponCards = WEAPONS.map((w) => {
    const owned = state.ownedWeapons.includes(w.id);
    const equipped = state.equippedWeapon === w.id;
    const lockedByStyle = w.styleOnly && state.style !== w.styleOnly;
    const canBuy = !lockedByStyle && state.coins >= w.price;

    let btnHtml = "";
    if (equipped) {
      btnHtml = `<button class="action-btn green" disabled>⭐ מצויד עכשיו</button>`;
    } else if (owned) {
      btnHtml = `<button class="action-btn" data-equip-weapon="${w.id}">צייד נשק</button>`;
    } else if (lockedByStyle) {
      const reqName = FIGHTING_STYLES[w.styleOnly].shortName;
      btnHtml = `<button class="action-btn" disabled>🔒 בלעדי ל${reqName}</button>`;
    } else {
      btnHtml = `<button class="action-btn orange" data-buy-weapon="${w.id}" ${canBuy ? "" : "disabled"}>💵 קנה ב-${w.price} ₪</button>`;
    }

    return `
      <div class="game-card ${equipped ? "equipped" : owned ? "owned" : ""}">
        <div class="card-emoji">${w.emoji}</div>
        <div class="card-title">${w.name}</div>
        <div class="card-desc">${w.desc}</div>
        <div class="card-meta">
          <span class="badge">⚔️ +${w.bonusDmg} נזק</span>
          ${w.styleOnly ? `<span class="badge">🥷 לנינג'ה</span>` : `<span class="badge">לכולם</span>`}
        </div>
        ${btnHtml}
      </div>
    `;
  }).join("");

  const outfitCards = OUTFITS.map((o) => {
    const owned = state.ownedOutfits.includes(o.id);
    const equipped = state.equippedOutfit === o.id;
    const lockedByStyle = o.styleOnly && state.style !== o.styleOnly;
    const canBuy = !lockedByStyle && state.coins >= o.price;

    let btnHtml = "";
    if (equipped) {
      btnHtml = `<button class="action-btn green" disabled>⭐ לבוש עכשיו</button>`;
    } else if (owned) {
      btnHtml = `<button class="action-btn" data-equip-outfit="${o.id}">לבש תלבושת</button>`;
    } else if (lockedByStyle) {
      const reqName = FIGHTING_STYLES[o.styleOnly].shortName;
      btnHtml = `<button class="action-btn" disabled>🔒 בלעדי ל${reqName}</button>`;
    } else {
      btnHtml = `<button class="action-btn purple" data-buy-outfit="${o.id}" ${canBuy ? "" : "disabled"}>💵 קנה ב-${o.price} ₪</button>`;
    }

    return `
      <div class="game-card ${equipped ? "equipped" : owned ? "owned" : ""}">
        <div class="card-emoji">${o.emoji}</div>
        <div class="card-title">${o.name}</div>
        <div class="card-desc">${o.desc}</div>
        <div class="card-meta">
          <span class="badge">⚡ +${o.bonusStamina} סיבולת</span>
          ${o.styleOnly ? `<span class="badge">ל${FIGHTING_STYLES[o.styleOnly].shortName}</span>` : `<span class="badge">לכולם</span>`}
        </div>
        ${btnHtml}
      </div>
    `;
  }).join("");

  openModal("⚔️ דוכן נשקים ותלבושות", `
    <div class="intro-box">
      כאן אפשר לקנות <strong>סכינים קטנות, חרב, גרזן קרב</strong>, ובמיוחד לנינג'ה — <strong>חרב אש, חרב קרח, חרב מים וחרב לבה</strong>!
      בנוסף יש כאן <strong>תלבושות</strong> מיוחדות לקפוארה, ג'ודו ונינג'ה! כסף זמין: <strong>${state.coins} ₪</strong>
    </div>
    <div class="section-heading">⚔️ כלי לחימה וחרבות יסודות</div>
    <div class="card-grid">${weaponCards}</div>
    <div class="section-heading">👕 תלבושות</div>
    <div class="card-grid">${outfitCards}</div>
  `);

  modalBody.querySelectorAll("[data-buy-weapon]").forEach((btn) => {
    btn.onclick = () => {
      const w = WEAPONS.find((x) => x.id === btn.getAttribute("data-buy-weapon"));
      if (!w || state.coins < w.price) return;
      state.coins -= w.price;
      state.ownedWeapons.push(w.id);
      state.equippedWeapon = w.id;
      SoundFX.coin();
      showToast(`${w.emoji} קנית וציידת ${w.name}!`);
      updateHUD();
      openGearShopModal();
    };
  });

  modalBody.querySelectorAll("[data-equip-weapon]").forEach((btn) => {
    btn.onclick = () => {
      state.equippedWeapon = btn.getAttribute("data-equip-weapon");
      SoundFX.click();
      updateHUD();
      openGearShopModal();
    };
  });

  modalBody.querySelectorAll("[data-buy-outfit]").forEach((btn) => {
    btn.onclick = () => {
      const o = OUTFITS.find((x) => x.id === btn.getAttribute("data-buy-outfit"));
      if (!o || state.coins < o.price) return;
      state.coins -= o.price;
      state.ownedOutfits.push(o.id);
      state.equippedOutfit = o.id;
      state.stamina = getEffectiveMaxStamina();
      SoundFX.coin();
      showToast(`${o.emoji} לבשת ${o.name}!`);
      updateHUD();
      openGearShopModal();
    };
  });

  modalBody.querySelectorAll("[data-equip-outfit]").forEach((btn) => {
    btn.onclick = () => {
      state.equippedOutfit = btn.getAttribute("data-equip-outfit");
      state.stamina = Math.min(state.stamina, getEffectiveMaxStamina());
      SoundFX.click();
      updateHUD();
      openGearShopModal();
    };
  });
}

// ===== 4. דוכן אימונים ושדרוגים (שדרוג חיים וסיבולת + ריפוי!) =====
function openTrainingModal() {
  const hpCost = 55 + state.hpUpgrades * 45;
  const stamCost = 40 + state.staminaUpgrades * 30;
  const healCost = state.hp < state.maxHp ? 20 : 0;

  openModal("💪 דוכן אימונים ושדרוגים", `
    <div class="intro-box">
      שדרג את ה<strong>חיים</strong> וה<strong>סיבולת</strong> שלך כדי לשרוד קרבות קשים והתפרצויות רובוטים!
      כסף זמין: <strong>${state.coins} ₪</strong>
    </div>
    <div class="card-grid">
      <div class="game-card">
        <div class="card-emoji">❤️</div>
        <div class="card-title">שדרוג חיים (+1 לב)</div>
        <div class="card-desc">מוסיף עוד לב קבוע לחיים המקסימליים (כרגע: ${state.maxHp} חיים) ומרפא אותך!</div>
        <button class="action-btn red" id="btn-up-hp" ${state.coins >= hpCost ? "" : "disabled"}>💵 שדרג ב-${hpCost} ₪</button>
      </div>

      <div class="game-card">
        <div class="card-emoji">⚡</div>
        <div class="card-title">שדרוג סיבולת (+10)</div>
        <div class="card-desc">מאפשר להשתמש ביותר מהלכים חזקים ברצף (כרגע: ${getEffectiveMaxStamina()} סיבולת).</div>
        <button class="action-btn green" id="btn-up-stam" ${state.coins >= stamCost ? "" : "disabled"}>💵 שדרג ב-${stamCost} ₪</button>
      </div>

      <div class="game-card">
        <div class="card-emoji">🩹</div>
        <div class="card-title">מנוחה וריפוי מלא</div>
        <div class="card-desc">מחזיר את כל החיים והסיבולת שלך למקסימום לפני הקרב הבא!</div>
        <button class="action-btn" id="btn-heal" ${state.coins >= healCost ? "" : "disabled"}>
          ${healCost === 0 ? "✨ מנוחה בחינם (החיים מלאים)" : `💵 רפא הכל ב-${healCost} ₪`}
        </button>
      </div>
    </div>
  `);

  document.getElementById("btn-up-hp").onclick = () => {
    if (state.coins < hpCost) return;
    state.coins -= hpCost;
    state.hpUpgrades += 1;
    state.maxHp += 1;
    state.hp = state.maxHp;
    SoundFX.coin();
    showToast(`❤️ החיים המקסימליים עלו ל-${state.maxHp}!`);
    updateHUD();
    openTrainingModal();
  };

  document.getElementById("btn-up-stam").onclick = () => {
    if (state.coins < stamCost) return;
    state.coins -= stamCost;
    state.staminaUpgrades += 1;
    state.maxStamina += 10;
    state.stamina = getEffectiveMaxStamina();
    SoundFX.coin();
    showToast(`⚡ הסיבולת עלתה ל-${getEffectiveMaxStamina()}!`);
    updateHUD();
    openTrainingModal();
  };

  document.getElementById("btn-heal").onclick = () => {
    if (state.coins < healCost) return;
    state.coins -= healCost;
    state.hp = state.maxHp;
    state.stamina = getEffectiveMaxStamina();
    SoundFX.win();
    showToast("✨ התרפאת לגמרי והסיבולת מלאה!");
    updateHUD();
    openTrainingModal();
  };
}

// ===== 5. מכונאי סודי (2 מכונאים שונים בכל עולם + מחסה מוגן מהרובוטים!) =====
let activeMechanicKey = "city_mech_1";

function openSecretMechanicModal(mechanicKey = activeMechanicKey) {
  activeMechanicKey = mechanicKey || (state.zone === "world2" ? "w2_mech_1" : "city_mech_1");
  inSecretMechanicModal = true;
  const becomeCost = 100;
  const discount = state.isSecretMechanic ? 0.8 : 1;
  const profile =
    MECHANIC_PROFILES[activeMechanicKey] ||
    (getDynamicMechanicData(activeMechanicKey) && getDynamicMechanicData(activeMechanicKey).profile) ||
    MECHANIC_PROFILES.city_mech_1;
  const dynData = getDynamicMechanicData(activeMechanicKey);
  const mechUpgrades = dynData
    ? dynData.upgrades
    : SECRET_UPGRADES.filter((u) => u.mechanicKey === activeMechanicKey);

  const shelterBanner = robotOutbreak.active
    ? `<div class="intro-box" style="border-color:#22c55e; background:rgba(22,163,74,0.22);">
         🛡️ <strong>אתה מוגן כאן אצל המכונאי הסודי!</strong> הרובוטים לא יכולים להיכנס לכאן או לפגוע בך.
         <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
           <button class="action-btn green" id="btn-wait-robots">⏳ חכה כאן בשקט עד שהרובוטים יעזבו</button>
           <button class="action-btn red" id="btn-exit-fight-robots">⚔️ צא להילחם ברובוטים</button>
         </div>
       </div>`
    : "";

  const cards = mechUpgrades.map((u) => {
    const owned = state.secretUpgrades.includes(u.id);
    const isCarryingThis = state.carriedCore && state.carriedCore.id === u.id;
    const coreUpgrade = isPowerCoreUpgrade(u);
    const blockedByCarried = coreUpgrade && state.carriedCore && !isCarryingThis;
    const price = Math.round(u.price * discount);
    const locked = u.mechanicOnly && !state.isSecretMechanic;
    const canBuy = !locked && !blockedByCarried && state.coins >= price;

    let btnHtml = "";
    if (owned) {
      btnHtml = `<button class="action-btn green" disabled>✅ מותקן ופועל</button>`;
    } else if (isCarryingThis) {
      btnHtml = `<button class="action-btn orange" disabled>✋ ביד שלך! קח אל ⚡ תחנת ליבות הכוח</button>`;
    } else if (blockedByCarried) {
      btnHtml = `<button class="action-btn" disabled>✋ התקן קודם את הליבה שבידך</button>`;
    } else if (locked) {
      btnHtml = `<button class="action-btn" disabled>🔒 רק למכונאים סודיים</button>`;
    } else {
      btnHtml = `<button class="action-btn purple" data-buy-secret="${u.id}" ${canBuy ? "" : "disabled"}>💵 ${coreUpgrade ? "קח ליבת כוח ליד" : "בקש שדרוג"} (${price} ₪)</button>`;
    }

    return `
      <div class="game-card ${owned || isCarryingThis ? "owned" : ""}">
        <div class="card-emoji">${u.emoji}</div>
        <div class="card-title">${u.name}</div>
        <div class="card-desc">${u.desc}${coreUpgrade && !owned ? "<br/><strong style='color:#38bdf8;'>⚡ אחרי הקנייה — קח אותה ביד והתקן בתחנת ליבות הכוח!</strong>" : ""}</div>
        ${btnHtml}
      </div>
    `;
  }).join("");

  const mechanicBanner = state.isSecretMechanic
    ? `<div class="intro-box secret">🔧 <strong>אתה מכונאי סודי!</strong> ${profile.intro}<br/>יש לך 20% הנחה וגישה לכל השדרוגים הנדירים!</div>`
    : `<div class="intro-box secret">
        🔧 <strong>ששש... מצאת אותי!</strong> ${profile.intro}
        <div style="margin-top:10px;">
          <button class="action-btn purple" id="btn-become-mech" ${state.coins >= becomeCost ? "" : "disabled"}>
            🔧 הפוך למכונאי סודי (${becomeCost} ₪)
          </button>
        </div>
      </div>`;

  openModal(profile.title, `
    ${shelterBanner}
    ${mechanicBanner}
    <div style="font-size:14px; font-weight:700;">כסף זמין: ${state.coins} ₪</div>
    <div class="card-grid">${cards}</div>
  `);

  const waitRobotsBtn = document.getElementById("btn-wait-robots");
  if (waitRobotsBtn) {
    waitRobotsBtn.onclick = () => {
      endRobotOutbreak("shelter");
      openSecretMechanicModal(activeMechanicKey);
    };
  }
  const exitFightBtn = document.getElementById("btn-exit-fight-robots");
  if (exitFightBtn) {
    exitFightBtn.onclick = () => {
      closeModal();
      if (robotOutbreak.active && robotOutbreak.robots.length > 0) {
        startRobotBattle(robotOutbreak.robots[0]);
      }
    };
  }

  const becomeBtn = document.getElementById("btn-become-mech");
  if (becomeBtn) {
    becomeBtn.onclick = () => {
      if (state.coins < becomeCost) return;
      state.coins -= becomeCost;
      state.isSecretMechanic = true;
      SoundFX.win();
      setBroadcast("💬 שמועה מסתורית", "שמועה רצה בעיר: שחקן חדש הצטרף למסדר המכונאים הסודיים!", false);
      showToast("🔧 הפכת למכונאי סודי!");
      updateHUD();
      openSecretMechanicModal(activeMechanicKey);
    };
  }

  modalBody.querySelectorAll("[data-buy-secret]").forEach((btn) => {
    btn.onclick = () => {
      const u = getSecretUpgradeById(btn.getAttribute("data-buy-secret"));
      if (!u) return;
      const price = Math.round(u.price * discount);
      if (state.coins < price) return;

      // אם זו ליבת כוח — שמים אותה ביד של השחקן ומסמנים חצים אל תחנת ליבות הכוח!
      if (isPowerCoreUpgrade(u)) {
        if (state.carriedCore) {
          showToast("✋ כבר יש לך ליבת כוח ביד! לך להתקין אותה בתחנה!");
          return;
        }
        state.coins -= price;
        state.carriedCore = { id: u.id, name: u.name, emoji: u.emoji };
        SoundFX.coin();
        setBroadcast("⚡ משימת ליבת כוח", `קיבלת את ${u.name} ביד! עקוב אחרי החצים הזוהרים אל ⚡ תחנת ליבות הכוח כדי להתקין אותה!`, false);
        showToast(`✋ ${u.emoji} ${u.name} ביד שלך! עקוב אחרי החצים לתחנת ליבות הכוח!`);
        updateHUD();
        closeModal();
        return;
      }

      state.coins -= price;
      state.secretUpgrades.push(u.id);
      if (u.id === "plasma_armor") {
        state.maxHp += 3;
        state.hp = state.maxHp;
        state.maxStamina += 20;
        state.stamina = getEffectiveMaxStamina();
      }
      if (u.bonusMaxHp) {
        state.maxHp += u.bonusMaxHp;
        state.hp = state.maxHp;
      }
      if (u.bonusMaxStam) {
        state.maxStamina += u.bonusMaxStam;
        state.stamina = getEffectiveMaxStamina();
      }
      SoundFX.coin();
      showToast(`${u.emoji} קיבלת שדרוג סודי: ${u.name}!`);
      updateHUD();
      openSecretMechanicModal(activeMechanicKey);
    };
  });
}

// ===== 6. לוח משדרים ושמועות =====
function openBroadcastsModal() {
  const items = [
    ...state.rumorsLog.map((t) => ({ text: t, cls: t.includes("🚨") ? "alert-rumor" : t.includes("שמועה") ? "secret-rumor" : "" })),
    ...CITY_RUMORS.map((r) => ({
      text: r.text,
      cls: r.type === "alert" ? "alert-rumor" : r.type === "secret" ? "secret-rumor" : ""
    }))
  ];

  // הסרת כפילויות
  const seen = new Set();
  const unique = items.filter((it) => {
    if (seen.has(it.text)) return false;
    seen.add(it.text);
    return true;
  });

  openModal("📡 משדרים ושמועות בעיר", `
    <div class="intro-box">
      כאן מתעדכנים כל המשדרים של העיר, התרעות הרובוטים והשמועות הסודיות שמסתובבות ברחובות!
    </div>
    <div class="rumor-list">
      ${unique.map((it) => `<div class="rumor-item ${it.cls}">${it.text}</div>`).join("")}
    </div>
  `);
}

// ===== 7. תחרות ריקודים (מקום ראשון = 100 ₪!) =====
function openDanceCompetition() {
  const dirs = [
    { key: "ArrowUp", symbol: "⬆️", idx: 0 },
    { key: "ArrowDown", symbol: "⬇️", idx: 1 },
    { key: "ArrowLeft", symbol: "⬅️", idx: 2 },
    { key: "ArrowRight", symbol: "➡️", idx: 3 }
  ];

  let score = 0;
  let combo = 0;
  let step = 0;
  const totalSteps = 12;
  let currentDir = dirs[Math.floor(Math.random() * 4)];
  let finished = false;

  openModal("💃 תחרות הריקודים של העיר", `
    <div class="intro-box">
      נרשמת לתחרות הריקודים! לחץ על החץ הנכון במקלדת או על המסך.
      <br/>🥇 <strong>מקום ראשון: 100 ₪</strong> | 🥈 <strong>מקום שני: 60 ₪</strong> | 🥉 <strong>מקום שלישי: 30 ₪</strong>
    </div>
    <div class="dance-stage">
      <div class="dance-stats">
        <span>ניקוד: <strong id="dance-score">0</strong></span>
        <span>רצף: <strong id="dance-combo">0</strong>🔥</span>
        <span>צעד: <strong id="dance-step">1 / ${totalSteps}</strong></span>
      </div>
      <div class="dance-dancer" id="dance-dancer">🕺</div>
      <div class="dance-prompt" id="dance-prompt">${currentDir.symbol}</div>
      <div class="dance-pads">
        ${dirs.map((d) => `<button class="dance-pad" data-dir="${d.key}">${d.symbol}</button>`).join("")}
      </div>
    </div>
  `);

  const scoreEl = document.getElementById("dance-score");
  const comboEl = document.getElementById("dance-combo");
  const stepEl = document.getElementById("dance-step");
  const dancerEl = document.getElementById("dance-dancer");
  const promptEl = document.getElementById("dance-prompt");

  function finishDance() {
    finished = true;
    let place = "מקום רביעי";
    let medal = "🎖️";
    let reward = 15;

    if (score >= 110) {
      place = "מקום ראשון!";
      medal = "🥇";
      reward = 100;
    } else if (score >= 80) {
      place = "מקום שני!";
      medal = "🥈";
      reward = 60;
    } else if (score >= 45) {
      place = "מקום שלישי!";
      medal = "🥉";
      reward = 30;
    }

    state.coins += reward;
    SoundFX.win();
    setBroadcast("📢 משדר העיר", `תחרות הריקודים הסתיימה! השחקן זכה ב${place} וקיבל ${reward} ₪!`, false);
    updateHUD();

    modalBody.innerHTML = `
      <div class="dance-stage">
        <div style="font-size:60px;">${medal}</div>
        <h3 style="margin:0; font-size:26px;">${place}</h3>
        <div style="font-size:18px;">ניקוד סופי: <strong>${score}</strong></div>
        <div style="font-size:22px; color:#facc15; font-weight:900;">זכית ב-${reward} ₪!</div>
        <button class="action-btn orange" id="dance-again">💃 הירשם לעוד סיבוב</button>
        <button class="action-btn" id="dance-done">חזרה לעיר</button>
      </div>
    `;
    document.getElementById("dance-again").onclick = () => openDanceCompetition();
    document.getElementById("dance-done").onclick = () => closeModal();
  }

  function handleDir(key) {
    if (finished) return;
    if (key === currentDir.key) {
      combo += 1;
      score += 10 + Math.min(combo, 5);
      SoundFX.danceNote(currentDir.idx);
      dancerEl.textContent = combo % 2 === 0 ? "🕺" : "💃";
      dancerEl.style.transform = `scale(1.18) rotate(${combo % 2 === 0 ? 12 : -12}deg)`;
    } else {
      combo = 0;
      SoundFX.wrong();
      dancerEl.style.transform = "scale(0.88)";
    }
    setTimeout(() => (dancerEl.style.transform = "scale(1)"), 120);

    step += 1;
    scoreEl.textContent = score;
    comboEl.textContent = combo;

    if (step >= totalSteps) {
      finishDance();
      return;
    }

    currentDir = dirs[Math.floor(Math.random() * 4)];
    promptEl.textContent = currentDir.symbol;
    stepEl.textContent = `${step + 1} / ${totalSteps}`;
  }

  const keyHandler = (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      handleDir(e.key);
    }
  };
  window.addEventListener("keydown", keyHandler);
  activeMinigameCleanup = () => window.removeEventListener("keydown", keyHandler);

  modalBody.querySelectorAll(".dance-pad").forEach((pad) => {
    pad.onclick = () => handleDir(pad.getAttribute("data-dir"));
  });
}

// ===== 8. תחרות חוכמה (מקומות ופרסים בשקלים!) =====
function openTriviaCompetition() {
  const pool = [...TRIVIA_BANK].sort(() => Math.random() - 0.5).slice(0, 3);
  let idx = 0;
  let correctCount = 0;

  function renderQuestion() {
    const item = pool[idx];
    openModal("🧠 תחרות החוכמה של העיר", `
      <div class="intro-box">
        שאלה <strong>${idx + 1} מתוך ${pool.length}</strong> | 🥇 3/3 = <strong>90 ₪</strong> | 🥈 2/3 = <strong>55 ₪</strong> | 🥉 1/3 = <strong>25 ₪</strong>
      </div>
      <div class="trivia-box">
        <div class="trivia-q">${item.q}</div>
        <div class="trivia-options">
          ${item.options.map((opt, i) => `<button class="trivia-opt" data-opt="${i}">${opt}</button>`).join("")}
        </div>
      </div>
    `);

    modalBody.querySelectorAll(".trivia-opt").forEach((btn) => {
      btn.onclick = () => {
        const chosen = Number(btn.getAttribute("data-opt"));
        modalBody.querySelectorAll(".trivia-opt").forEach((b) => (b.disabled = true));
        if (chosen === item.answer) {
          btn.classList.add("correct");
          correctCount += 1;
          SoundFX.coin();
        } else {
          btn.classList.add("wrong");
          modalBody.querySelector(`[data-opt="${item.answer}"]`).classList.add("correct");
          SoundFX.wrong();
        }
        setTimeout(() => {
          idx += 1;
          if (idx < pool.length) {
            renderQuestion();
          } else {
            let place = "מקום רביעי";
            let medal = "🎖️";
            let reward = 10;
            if (correctCount === 3) {
              place = "מקום ראשון!";
              medal = "🥇";
              reward = 90;
            } else if (correctCount === 2) {
              place = "מקום שני!";
              medal = "🥈";
              reward = 55;
            } else if (correctCount === 1) {
              place = "מקום שלישי!";
              medal = "🥉";
              reward = 25;
            }

            state.coins += reward;
            SoundFX.win();
            setBroadcast("📢 משדר העיר", `תחרות החוכמה: השחקן סיים ב${place} וזכה ב-${reward} ₪!`, false);
            updateHUD();

            modalBody.innerHTML = `
              <div class="trivia-box" style="text-align:center;">
                <div style="font-size:54px;">${medal}</div>
                <h3 style="margin:0; font-size:24px;">${place}</h3>
                <div>ענית נכון על ${correctCount} מתוך ${pool.length} שאלות!</div>
                <div style="font-size:22px; color:#facc15; font-weight:900;">זכית ב-${reward} ₪!</div>
                <button class="action-btn" id="trivia-again">🧠 שחק שוב</button>
                <button class="action-btn green" id="trivia-done">חזרה לעיר</button>
              </div>
            `;
            document.getElementById("trivia-again").onclick = () => openTriviaCompetition();
            document.getElementById("trivia-done").onclick = () => closeModal();
          }
        }, 700);
      };
    });
  }

  renderQuestion();
}

// ===== 9. זירת הקרבות + בוס העולם + מנוע הקרב =====
function openArenaMenu() {
  const currW = Math.max(1, getWorldNumber(state.zone));
  const scale = 1 + Math.max(0, currW - 1) * 0.45;
  const boss = getWorldBoss(currW);
  const bossDefeated = Boolean(state.defeatedWorldBosses && state.defeatedWorldBosses[currW]);

  const scaledOpponents = OPPONENTS.map((op) => ({
    ...op,
    maxHp: Math.round(op.maxHp * scale),
    reward: Math.round(op.reward * scale)
  }));

  const bossCard = `
    <div class="game-card ${bossDefeated ? "owned" : ""}" style="border-color:#facc15;">
      <div class="card-emoji">${boss.emoji}</div>
      <div class="card-title">👑 בוס עולם ${currW}: ${boss.name}</div>
      <div class="card-desc">${boss.desc}</div>
      <div class="card-meta">
        <span class="badge">❤️ יריב: ${boss.maxHp}</span>
        <span class="badge">💵 פרס: ${boss.reward} ₪</span>
      </div>
      <button class="action-btn orange" id="btn-arena-world-boss">⚔️ ${bossDefeated ? "הילחם שוב בבוס!" : "אתגר את בוס העולם!"}</button>
    </div>
  `;

  const cards = scaledOpponents.map(
    (op) => `
      <div class="game-card">
        <div class="card-emoji">${op.emoji}</div>
        <div class="card-title">${op.name}</div>
        <div class="card-desc">${op.desc}</div>
        <div class="card-meta">
          <span class="badge">רמה: ${op.level}</span>
          <span class="badge">❤️ יריב: ${op.maxHp}</span>
          <span class="badge">💵 פרס: ${op.reward} ₪</span>
        </div>
        <button class="action-btn red" data-fight="${op.id}">⚔️ הירשם לקרב!</button>
      </div>
    `
  ).join("");

  openModal(`🏟️ זירת הקרבות — עולם ${currW}`, `
    <div class="intro-box">
      נצח 3 קרבות + את <strong>בוס עולם ${currW}</strong> והתחזק כדי לפתוח את שער עולם ${currW + 1}!
      <br/>החיים שלך: <strong>${state.hp} / ${state.maxHp} ❤️</strong> | סיבולת: <strong>${state.stamina} / ${getEffectiveMaxStamina()} ⚡</strong> | כוח: <strong>${getPlayerPower()} 💪</strong>
    </div>
    <div class="card-grid">${bossCard}${cards}</div>
  `);

  document.getElementById("btn-arena-world-boss").onclick = () => startBattle(boss);
  modalBody.querySelectorAll("[data-fight]").forEach((btn) => {
    btn.onclick = () => {
      const op = scaledOpponents.find((x) => x.id === btn.getAttribute("data-fight"));
      if (op) startBattle(op);
    };
  });
}

function startBattle(opponent) {
  const myBattleToken = ++activeBattleToken;
  let enemyHp = opponent.maxHp;
  let dodgeNext = false;
  let enemyStunned = false;
  let enemyWeakened = false;
  let busy = false;
  let logText = `הקרב מול ${opponent.name} התחיל! בחר את המהלך שלך.`;

  const styleObj = state.style ? FIGHTING_STYLES[state.style] : null;
  const weapon = getEquippedWeaponObj();
  const playerEmoji = styleObj ? styleObj.emoji : "🧑";
  const playerName = (styleObj ? styleObj.name : "בן אדם רגיל") + (weapon ? ` (${weapon.emoji} ${weapon.name})` : "");

  function renderBattle(pAnim = "", eAnim = "") {
    const moves = getPlayerMoves();
    const maxStam = getEffectiveMaxStamina();
    const wBonus = (weapon ? weapon.bonusDmg : 0) + getSecretBonusDamage();
    const restGain = state.secretUpgrades.includes("adrenaline_pack") ? 26 : 16;

    const movesHtml = moves
      .map((m) => {
        const disabled = busy || state.stamina < m.staminaCost;
        return `
          <button class="move-btn" data-use-move="${m.id}" ${disabled ? "disabled" : ""}>
            <span class="move-name">${m.emoji} ${m.name}${m.level > 1 ? ` (⭐${m.level})` : ""}</span>
            <span class="move-stats">💥 ${m.damage + wBonus} נזק | ⚡ ${m.staminaCost} סיבולת</span>
          </button>
        `;
      })
      .join("");

    openModal(`⚔️ קרב: נגד ${opponent.name}`, `
      <div class="battle-stage">
        <div class="fighters-row">
          <div class="fighter-card ${pAnim}">
            <div class="fighter-sprite">${playerEmoji}</div>
            <div class="fighter-name">${playerName}</div>
            <div style="font-size:16px; margin-bottom:4px;">${"❤️".repeat(state.hp)}${"🖤".repeat(Math.max(0, state.maxHp - state.hp))}</div>
            <div class="stat-label"><span>⚡ סיבולת</span><span>${state.stamina}/${maxStam}</span></div>
            <div class="stat-bar"><div class="stat-bar-fill stamina-fill" style="width:${(state.stamina / maxStam) * 100}%"></div></div>
          </div>

          <div class="vs-badge">נגד</div>

          <div class="fighter-card ${eAnim}">
            <div class="fighter-sprite">${opponent.emoji}</div>
            <div class="fighter-name">${opponent.name}</div>
            <div class="stat-label"><span>❤️ חיים</span><span>${enemyHp}/${opponent.maxHp}</span></div>
            <div class="stat-bar"><div class="stat-bar-fill hp-fill" style="width:${(enemyHp / opponent.maxHp) * 100}%"></div></div>
          </div>
        </div>

        <div class="battle-log">${logText}</div>

        <div class="moves-grid">
          ${movesHtml}
          <button class="move-btn rest-btn" id="battle-rest" ${busy ? "disabled" : ""}>
            <span class="move-name">💨 נשימה ומנוחה</span>
            <span class="move-stats">⚡ מחזיר +${restGain} סיבולת</span>
          </button>
        </div>
      </div>
    `);

    modalBody.querySelectorAll("[data-use-move]").forEach((btn) => {
      btn.onclick = () => {
        const m = moves.find((x) => x.id === btn.getAttribute("data-use-move"));
        if (m) doPlayerTurn(m);
      };
    });
    const restBtn = document.getElementById("battle-rest");
    if (restBtn) restBtn.onclick = () => doPlayerTurn(null);
  }

  function doPlayerTurn(move) {
    if (busy) return;
    busy = true;
    const maxStam = getEffectiveMaxStamina();

    if (!move) {
      const restAmount = state.secretUpgrades.includes("adrenaline_pack") ? 26 : 16;
      state.stamina = Math.min(maxStam, state.stamina + restAmount);
      SoundFX.click();
      logText = `לקחת נשימה עמוקה והחזרת +${restAmount} סיבולת! ⚡`;
      renderBattle("attack", "");
    } else {
      state.stamina = Math.max(0, state.stamina - move.staminaCost);
      let dmg = move.damage + (weapon ? weapon.bonusDmg : 0) + getSecretBonusDamage();
      let extraMsg = "";

      if (state.secretUpgrades.includes("infinite_cell")) {
        state.stamina = Math.min(maxStam, state.stamina + 6);
        extraMsg += " 🌟 +6 סיבולת!";
      }

      if (move.effect === "crit" && Math.random() < 0.42) {
        dmg = Math.round(dmg * 1.45);
        extraMsg += " מכה קריטית! 🔥";
        SoundFX.crit();
      } else if (state.secretUpgrades.includes("crit_chip") && Math.random() < 0.25) {
        dmg = Math.round(dmg * 1.5);
        extraMsg += " 💎 מכה קריטית משבב!";
        SoundFX.crit();
      } else {
        SoundFX.hit();
      }

      if (state.secretUpgrades.includes("freeze_emitter") && Math.random() < 0.25) {
        enemyStunned = true;
        extraMsg += " ❄️ מקרן הקפאה!";
      }

      if (move.effect === "dodge") {
        dodgeNext = true;
        extraMsg += " (תתחמק מהמכה הבאה!)";
      } else if (move.effect === "stun") {
        enemyStunned = true;
        extraMsg += " (היריב משותק לתור!)";
      } else if (move.effect === "weaken") {
        enemyWeakened = true;
        extraMsg += " (היריב נחלש!)";
      } else if (move.effect === "recover_stamina") {
        state.stamina = Math.min(maxStam, state.stamina + 7);
        extraMsg += " (+7 סיבולת!)";
      }

      // אפקטים של חרבות יסודות (אש, קרח, מים, לבה)!
      if (weapon && weapon.element === "fire") {
        dmg += 4;
        extraMsg += " 🔥 +4 כוויית אש!";
      } else if (weapon && weapon.element === "lava") {
        dmg += 7;
        extraMsg += " 🌋 +7 פיצוץ לבה!";
      } else if (weapon && weapon.element === "ice" && Math.random() < 0.35) {
        enemyStunned = true;
        extraMsg += " ❄️ היריב קפא מקרח!";
      } else if (weapon && weapon.element === "water") {
        state.stamina = Math.min(maxStam, state.stamina + 5);
        extraMsg += " 💧 +5 סיבולת מים!";
      }

      enemyHp = Math.max(0, enemyHp - dmg);
      logText = `השתמשת ב-${move.name} וגרמת ${dmg} נזק!${extraMsg}`;
      renderBattle("attack", "hit");
    }

    updateHUD();

    // בדיקת ניצחון!
    if (enemyHp <= 0) {
      setTimeout(() => {
        if (myBattleToken !== activeBattleToken || !modalOpen) return;
        let finalReward = opponent.reward;
        if (opponent.isRobot && state.secretUpgrades.includes("robot_bounty")) {
          finalReward *= 2;
        }
        finalReward = Math.round(finalReward * getSecretCoinMultiplier());
        state.coins += finalReward;
        state.wins += 1;
        const currW = getWorldNumber(state.zone);
        if (currW >= 1) {
          if (!state.worldWins) state.worldWins = {};
          state.worldWins[currW] = (state.worldWins[currW] || 0) + 1;
        }
        if (opponent.isWorldBoss && opponent.bossWorld) {
          if (!state.defeatedWorldBosses) state.defeatedWorldBosses = {};
          state.defeatedWorldBosses[opponent.bossWorld] = true;
        }
        state.stamina = getEffectiveMaxStamina();
        if (state.secretUpgrades.includes("nano_healer") && state.hp < state.maxHp) {
          state.hp = Math.min(state.maxHp, state.hp + 1);
        }
        SoundFX.win();

        let unlockedDoorMsg = "";
        if (currW >= 1) {
          const stNow = getWorldCompletionStatus(currW);
          if (stNow.completed && (state.highestWorld || 1) < currW + 1) {
            state.highestWorld = currW + 1;
            unlockedDoorMsg = `<div style="margin-top:8px; color:#38bdf8; font-weight:900;">🌟 סיימת את עולם ${currW} ואתה חזק מספיק! שער עולם ${currW + 1} נפתח בכיכר המרכזית!</div>`;
            setBroadcast("🌟 משדר מיוחד", `כל הכבוד! השלמת את עולם ${currW} ושער ${getWorldDisplayName(currW + 1)} נפתח בכיכר המרכזית!`, false);
          } else if (opponent.isWorldBoss) {
            unlockedDoorMsg = `<div style="margin-top:8px; color:#facc15; font-weight:900;">👑 הבסת את בוס עולם ${currW}! בדוק את שער הכיכר המרכזית!</div>`;
          }
        }

        let robotClearedMsg = "";
        if (opponent.isRobot && robotOutbreak.active) {
          robotOutbreak.robots = robotOutbreak.robots.filter((r) => r.id !== opponent.id);
          robotOutbreak.invulnTimer = 2.5;
          if (robotOutbreak.robots.length === 0) {
            endRobotOutbreak("defeated");
            robotClearedMsg = `<div style="margin-top:8px; color:#4ade80; font-weight:900;">🤖 השמדת את כל הרובוטים והצלת את העיר! (+50 ₪ בונוס גיבור!)</div>`;
          } else {
            robotClearedMsg = `<div style="margin-top:8px; color:#fb923c; font-weight:800;">🤖 נותרו עוד ${robotOutbreak.robots.length} רובוטים בעיר!</div>`;
          }
        }

        if (!opponent.isRobot && !unlockedDoorMsg) {
          setBroadcast("🏆 משדר העיר", `ניצחון מרשים! השחקן ניצח את ${opponent.name} וזכה ב-${finalReward} ₪!`, false);
        }

        updateHUD();
        modalBody.innerHTML = `
          <div class="battle-stage" style="text-align:center;">
            <div style="font-size:62px;">🏆</div>
            <h3 style="margin:0; font-size:26px;">ניצחת את ${opponent.name}!</h3>
            <div style="font-size:22px; color:#facc15; font-weight:900;">קיבלת ${finalReward} ₪!</div>
            ${robotClearedMsg}
            ${unlockedDoorMsg}
            <button class="action-btn green" id="battle-back">חזרה לעיר</button>
          </div>
        `;
        document.getElementById("battle-back").onclick = () => closeModal();
      }, 650);
      return;
    }

    // תור היריב
    setTimeout(() => {
      if (myBattleToken !== activeBattleToken || !modalOpen) return;
      if (enemyStunned) {
        enemyStunned = false;
        logText = `${opponent.name} משותק או קפוא ולא הצליח לתקוף!`;
        busy = false;
        renderBattle("", "");
        return;
      }

      if (dodgeNext) {
        dodgeNext = false;
        logText = `התחמקת בזריזות מהמתקפה של ${opponent.name}! 💨`;
        busy = false;
        renderBattle("", "attack");
        return;
      }

      const hitChance = enemyWeakened ? opponent.heartHitChance * 0.5 : opponent.heartHitChance;
      enemyWeakened = false;

      if (Math.random() <= hitChance) {
        const lost = opponent.heartDamage || 1;
        logText = `${opponent.name} פגע בך! איבדת ${lost} ❤️ חיים!`;
        const died = losePlayerHearts(lost, `${opponent.name} ניצח אותך בקרב ונגמרו לך כל החיים!`);
        if (died) return;
        busy = false;
        renderBattle("hit", "attack");
      } else {
        logText = `${opponent.name} ניסה לתקוף אבל החטיא!`;
        busy = false;
        renderBattle("", "attack");
      }
    }, 700);
  }

  renderBattle();
}

// ===== 10. תיק ציוד ופעלולים (כולל שדרוג פעלולים ישירות מהתיק!) =====
function openBagModal() {
  const moves = getPlayerMoves();
  const w = getEquippedWeaponObj();
  const o = OUTFITS.find((x) => x.id === state.equippedOutfit);

  openModal("🎒 הציוד והפעלולים שלי", `
    <div class="intro-box">
      <strong>סגנון:</strong> ${state.style ? FIGHTING_STYLES[state.style].name : "בן אדם רגיל"} |
      <strong>נשק מצויד:</strong> ${w ? `${w.emoji} ${w.name} (+${w.bonusDmg} נזק)` : "ללא"} |
      <strong>תלבושת:</strong> ${o ? `${o.emoji} ${o.name}` : "רגילה"} |
      <strong>כסף זמין:</strong> <span style="color:#facc15; font-weight:800;">${state.coins} ₪</span>
    </div>
    <div class="section-heading">⚡ הפעלולים והמהלכים שלך (${moves.length}) — אפשר לשדרג כאן!</div>
    <div class="card-grid">
      ${moves
        .map((m) => {
          const upCost = getMoveUpgradeCost(m);
          const canUp = m.level < MAX_MOVE_LEVEL && state.coins >= upCost;
          const upBtn =
            m.level >= MAX_MOVE_LEVEL
              ? `<button class="action-btn green" disabled>👑 רמה מקסימלית (${MAX_MOVE_LEVEL})!</button>`
              : `<button class="action-btn purple" data-bag-upgrade="${m.id}" ${canUp ? "" : "disabled"}>⬆️ שדרג לרמה ${m.level + 1} (+6 נזק) • ${upCost} ₪</button>`;
          return `
            <div class="game-card owned">
              <div class="card-emoji">${m.emoji}</div>
              <div class="card-title">${m.name} <span style="color:#facc15; font-size:13px;">(⭐ רמה ${m.level})</span></div>
              <div class="card-desc">${m.desc}</div>
              <div class="card-meta">
                <span class="badge">💥 ${m.damage} נזק</span>
                <span class="badge">⚡ ${m.staminaCost} סיבולת</span>
              </div>
              ${upBtn}
            </div>
          `;
        })
        .join("")}
    </div>
  `);

  modalBody.querySelectorAll("[data-bag-upgrade]").forEach((btn) => {
    btn.onclick = () => {
      const mid = btn.getAttribute("data-bag-upgrade");
      if (upgradeMoveById(mid)) {
        openBagModal();
      }
    };
  });
}

// ===== כפתורי ה-HUD =====
const btnFocusSearch = document.getElementById("btn-focus-search");
if (btnFocusSearch && placeSearchInput) {
  btnFocusSearch.onclick = () => {
    SoundFX.click();
    if (modalOpen) closeModal();
    placeSearchInput.focus();
    renderPlaceSearchDropdown();
  };
}
document.getElementById("btn-bag").onclick = () => {
  SoundFX.click();
  openBagModal();
};
if (hudInventory) {
  hudInventory.onclick = () => {
    SoundFX.click();
    openBagModal();
  };
}
document.getElementById("btn-rumors").onclick = () => {
  SoundFX.click();
  openBroadcastsModal();
};
document.getElementById("btn-sound").onclick = (e) => {
  SoundFX.muted = !SoundFX.muted;
  e.target.textContent = SoundFX.muted ? "🔇" : "🔊";
};
const btnFullscreen = document.getElementById("btn-fullscreen");
if (btnFullscreen) {
  btnFullscreen.onclick = () => {
    SoundFX.click();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };
}
const btnHudToggle = document.getElementById("btn-hud-toggle");
if (btnHudToggle && hudEl) {
  btnHudToggle.onclick = () => {
    SoundFX.click();
    const collapsed = hudEl.classList.toggle("collapsed");
    btnHudToggle.textContent = collapsed ? "▼" : "▲";
    resizeCanvas();
  };
}
document.getElementById("btn-reset").onclick = () => {
  if (confirm("להתחיל משחק חדש לגמרי מההתחלה?")) {
    clearSaveAndRestart();
  }
};

// ===== התאמת קנבס למסך מלא + מצלמה שעוקבת אחרי השחקן =====
const view = {
  vw: window.innerWidth,
  vh: window.innerHeight,
  dpr: window.devicePixelRatio || 1,
  zoom: 1,
  minimapRect: { x: 0, y: 0, w: 184, h: 122 }
};

function resizeCanvas() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  view.vw = vw;
  view.vh = vh;
  view.dpr = dpr;

  canvas.width = Math.max(1, Math.floor(vw * dpr));
  canvas.height = Math.max(1, Math.floor(vh * dpr));

  // זום נעים וחד לעיר הגדולה — המסך זז איתך תוך כדי תנועה!
  view.zoom = Math.max(0.85, Math.min(1.22, Math.min(vw / 1020, vh / 640)));

  const mmW = vw < 700 ? 136 : 186;
  const mmH = vw < 700 ? 90 : 124;
  view.minimapRect = { x: vw - mmW - 12, y: vh - mmH - 36, w: mmW, h: mmH };
}

function updateCamera(immediate = false) {
  const z = getCurrentZone();
  const visW = view.vw / view.zoom;
  const visH = view.vh / view.zoom;

  let targetX = state.x - visW / 2;
  let targetY = state.y - visH / 2;

  if (z.worldW <= visW) {
    targetX = (z.worldW - visW) / 2;
  } else {
    targetX = Math.max(0, Math.min(z.worldW - visW, targetX));
  }
  if (z.worldH <= visH) {
    targetY = (z.worldH - visH) / 2;
  } else {
    targetY = Math.max(0, Math.min(z.worldH - visH, targetY));
  }

  if (immediate || !camera.initialized) {
    camera.x = targetX;
    camera.y = targetY;
    camera.initialized = true;
  } else {
    camera.x += (targetX - camera.x) * 0.14;
    camera.y += (targetY - camera.y) * 0.14;
  }
}

function collidesWithBuildings(nx, ny, radius = 18) {
  const z = getCurrentZone();
  const buildings = z.buildings || [];
  for (const b of buildings) {
    if (nx + radius > b.x && nx - radius < b.x + b.w && ny + radius > b.y && ny - radius < b.y + b.h) {
      return true;
    }
  }
  return false;
}

function tryMovePlayer(dx, dy) {
  const z = getCurrentZone();
  const nextX = Math.max(36, Math.min(z.worldW - 36, state.x + dx));
  const nextY = Math.max(52, Math.min(z.worldH - 36, state.y + dy));
  if (!collidesWithBuildings(nextX, state.y)) state.x = nextX;
  if (!collidesWithBuildings(state.x, nextY)) state.y = nextY;
}

window.addEventListener("resize", resizeCanvas);
document.addEventListener("fullscreenchange", () => {
  if (btnFullscreen) btnFullscreen.textContent = document.fullscreenElement ? "🗗" : "⛶";
  resizeCanvas();
});

interactBtn.addEventListener("click", () => handleInteraction(nearTarget));

// ===== קלט מקלדת ועכבר =====
function isTypingInInput() {
  const el = document.activeElement;
  return el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}

window.addEventListener("keydown", (e) => {
  if (isTypingInInput()) {
    if (e.key === "Escape") {
      document.activeElement.blur();
      if (placeSearchResults) placeSearchResults.classList.add("hidden");
    }
    return;
  }
  keys[e.key.toLowerCase()] = true;
  keys[e.key] = true;

  if (!modalOpen && (e.key === " " || e.key === "Enter" || e.key.toLowerCase() === "e" || e.key === "ק")) {
    if (nearTarget) {
      e.preventDefault();
      handleInteraction(nearTarget);
    }
  }
  if (modalOpen && e.key === "Escape" && !modalLocked) {
    closeModal();
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.key.toLowerCase()] = false;
  keys[e.key] = false;
});

function handleCanvasTap(sx, sy) {
  // לחיצה על המיני-מפה מנווטת את השחקן ישירות לשם!
  const mm = view.minimapRect;
  if (sx >= mm.x && sx <= mm.x + mm.w && sy >= mm.y && sy <= mm.y + mm.h) {
    const z = getCurrentZone();
    const tx = ((sx - mm.x) / mm.w) * z.worldW;
    const ty = ((sy - mm.y) / mm.h) * z.worldH;
    moveTarget = { x: tx, y: ty, autoOpen: null };
    return;
  }

  const cx = sx / view.zoom + camera.x;
  const cy = sy / view.zoom + camera.y;

  // בדיקת לחיצה על רובוט כדי להילחם בו!
  if (robotOutbreak.active) {
    for (const r of robotOutbreak.robots) {
      if (Math.hypot(cx - r.x, cy - r.y) < 42) {
        startRobotBattle(r);
        return;
      }
    }
  }

  // בדיקת לחיצה על דוכן
  const booths = getVisibleBooths();
  for (const b of booths) {
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y - 26 && cy <= b.y + b.h) {
      const dist = Math.hypot(state.x - (b.x + b.w / 2), state.y - (b.y + b.h / 2));
      if (dist < 175) {
        handleInteraction({ isNpc: false, booth: b });
      } else {
        moveTarget = { x: b.x + b.w / 2, y: b.y + b.h / 2, autoOpen: { isNpc: false, booth: b } };
      }
      return;
    }
  }

  // בדיקת לחיצה על בניין או בית כדי להיכנס אליו!
  const z = getCurrentZone();
  for (const b of z.buildings || []) {
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h + 12) {
      const doorX = b.x + b.w / 2;
      const doorY = b.y + b.h + 24;
      const dist = Math.hypot(state.x - doorX, state.y - doorY);
      if (dist < 130) {
        enterBuilding(b);
      } else {
        moveTarget = { x: doorX, y: doorY, autoOpen: { isBuilding: true, building: b } };
      }
      return;
    }
  }

  // בדיקת לחיצה על איש ברחוב
  for (const npc of streetPeople) {
    if (Math.hypot(cx - npc.x, cy - npc.y) < 38) {
      const dist = Math.hypot(state.x - npc.x, state.y - npc.y);
      if (dist < 120) {
        handleInteraction({ isNpc: true, npc });
      } else {
        moveTarget = { x: npc.x, y: npc.y, autoOpen: { isNpc: true, npc } };
      }
      return;
    }
  }
}

// שליטה רציפה עם האצבע / עכבר: השחקן עוקב אחרי האצבע שלך בזמן אמת!
canvas.addEventListener("pointerdown", (e) => {
  if (modalOpen) return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  moveTarget = null;
  pointerFollow.active = true;
  pointerFollow.pointerId = e.pointerId;
  pointerFollow.screenX = sx;
  pointerFollow.screenY = sy;
  pointerFollow.startX = sx;
  pointerFollow.startY = sy;
  pointerFollow.dragged = false;
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (err) {}
});

canvas.addEventListener("pointermove", (e) => {
  if (!pointerFollow.active || modalOpen) return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  pointerFollow.screenX = sx;
  pointerFollow.screenY = sy;
  if (Math.hypot(sx - pointerFollow.startX, sy - pointerFollow.startY) > 10) {
    pointerFollow.dragged = true;
  }
});

function stopPointerFollow(e) {
  if (!pointerFollow.active) return;
  const wasDragged = pointerFollow.dragged;
  const sx = pointerFollow.screenX;
  const sy = pointerFollow.screenY;
  pointerFollow.active = false;
  pointerFollow.pointerId = null;
  try {
    if (e && e.pointerId != null) canvas.releasePointerCapture(e.pointerId);
  } catch (err) {}

  // לחיצה קצרה על דוכן / בניין / איש / רובוט / מיני-מפה — מפעילה אינטראקציה
  if (!wasDragged && !modalOpen) {
    handleCanvasTap(sx, sy);
  }
}

canvas.addEventListener("pointerup", stopPointerFollow);
// ===== ג'ויסטיק וירטואלי על המסך + אפשרות להזיז אותו לכל מקום! =====
function clampJoystickToScreen(left, top) {
  if (!joystickWrap) return { left, top };
  const w = joystickWrap.offsetWidth || 120;
  const h = joystickWrap.offsetHeight || 140;
  return {
    left: Math.max(8, Math.min(window.innerWidth - w - 8, left)),
    top: Math.max(8, Math.min(window.innerHeight - h - 8, top))
  };
}

function applySavedJoystickPosition() {
  if (!joystickWrap) return;
  try {
    const raw = localStorage.getItem(JOYSTICK_POS_KEY);
    if (raw) {
      const pos = JSON.parse(raw);
      if (typeof pos.left === "number" && typeof pos.top === "number") {
        const clamped = clampJoystickToScreen(pos.left, pos.top);
        joystickWrap.style.left = `${clamped.left}px`;
        joystickWrap.style.top = `${clamped.top}px`;
        joystickWrap.style.bottom = "auto";
        joystickWrap.style.right = "auto";
      }
    }
  } catch (e) {}
}

function updateJoystickVector(clientX, clientY) {
  if (!joystickBase || !joystickKnob) return;
  const rect = joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.36;
  let vx = clientX - cx;
  let vy = clientY - cy;
  const dist = Math.hypot(vx, vy);
  if (dist > maxR) {
    vx = (vx / dist) * maxR;
    vy = (vy / dist) * maxR;
  }
  joystickKnob.style.transform = `translate(${vx}px, ${vy}px)`;
  joystickState.dx = Math.abs(vx) < 4 ? 0 : vx / maxR;
  joystickState.dy = Math.abs(vy) < 4 ? 0 : vy / maxR;
}

if (joystickBase) {
  joystickBase.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (modalOpen) return;
    moveTarget = null;
    pointerFollow.active = false;
    joystickState.active = true;
    joystickState.pointerId = e.pointerId;
    try {
      joystickBase.setPointerCapture(e.pointerId);
    } catch (err) {}
    updateJoystickVector(e.clientX, e.clientY);
  });

  joystickBase.addEventListener("pointermove", (e) => {
    if (!joystickState.active || e.pointerId !== joystickState.pointerId) return;
    e.stopPropagation();
    updateJoystickVector(e.clientX, e.clientY);
  });

  const endJoystick = (e) => {
    if (!joystickState.active || (e && e.pointerId !== joystickState.pointerId)) return;
    joystickState.active = false;
    joystickState.pointerId = null;
    joystickState.dx = 0;
    joystickState.dy = 0;
    if (joystickKnob) joystickKnob.style.transform = "translate(0px, 0px)";
    try {
      if (e && e.pointerId != null) joystickBase.releasePointerCapture(e.pointerId);
    } catch (err) {}
  };
  joystickBase.addEventListener("pointerup", endJoystick);
  joystickBase.addEventListener("pointercancel", endJoystick);
}

if (joystickMoveHandle && joystickWrap) {
  joystickMoveHandle.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    const rect = joystickWrap.getBoundingClientRect();
    joystickState.repositioning = true;
    joystickState.repoPointerId = e.pointerId;
    joystickState.repoOffsetX = e.clientX - rect.left;
    joystickState.repoOffsetY = e.clientY - rect.top;
    joystickWrap.style.left = `${rect.left}px`;
    joystickWrap.style.top = `${rect.top}px`;
    joystickWrap.style.bottom = "auto";
    joystickWrap.style.right = "auto";
    try {
      joystickMoveHandle.setPointerCapture(e.pointerId);
    } catch (err) {}
  });

  joystickMoveHandle.addEventListener("pointermove", (e) => {
    if (!joystickState.repositioning || e.pointerId !== joystickState.repoPointerId) return;
    e.stopPropagation();
    const pos = clampJoystickToScreen(
      e.clientX - joystickState.repoOffsetX,
      e.clientY - joystickState.repoOffsetY
    );
    joystickWrap.style.left = `${pos.left}px`;
    joystickWrap.style.top = `${pos.top}px`;
  });

  const endRepo = (e) => {
    if (!joystickState.repositioning || (e && e.pointerId !== joystickState.repoPointerId)) return;
    joystickState.repositioning = false;
    joystickState.repoPointerId = null;
    try {
      if (e && e.pointerId != null) joystickMoveHandle.releasePointerCapture(e.pointerId);
      const rect = joystickWrap.getBoundingClientRect();
      localStorage.setItem(JOYSTICK_POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
    } catch (err) {}
    showToast("🕹️ מיקום הג'ויסטיק נשמר!");
  };
  joystickMoveHandle.addEventListener("pointerup", endRepo);
  joystickMoveHandle.addEventListener("pointercancel", endRepo);
}

// ===== חיפוש מקומות בעיר + ניווט וכניסה אוטומטית =====
function getSearchablePlaces() {
  const z = getCurrentZone();
  const list = [];

  for (const b of getVisibleBooths()) {
    list.push({
      id: "booth_" + b.id,
      emoji: b.emoji,
      title: b.signTitle,
      subtitle: b.signSub,
      typeLabel: b.isPortal ? "שער" : b.isSecretDoor ? "דלת סתרים" : "דוכן",
      x: b.x + b.w / 2,
      y: b.y + b.h + 18,
      interactTarget: { isNpc: false, booth: b },
      keywords: `${b.signTitle} ${b.signSub} ${b.id}`
    });
  }

  for (const b of z.buildings || []) {
    list.push({
      id: "bld_" + b.name,
      emoji: "🏢",
      title: b.name,
      subtitle: "כניסה לבניין",
      typeLabel: "בניין",
      x: b.x + b.w / 2,
      y: b.y + b.h + 24,
      interactTarget: { isBuilding: true, building: b },
      keywords: `${b.name} בניין בית`
    });
  }

  if (robotOutbreak.active) {
    for (const r of robotOutbreak.robots) {
      list.push({
        id: "bot_" + r.id,
        emoji: "🤖",
        title: r.name,
        subtitle: "קרב רובוט!",
        typeLabel: "רובוט",
        x: r.x,
        y: r.y,
        interactTarget: { isRobot: true, robot: r },
        keywords: `${r.name} רובוט רובוטים קרב`
      });
    }
  }

  return list;
}

function goToSearchedPlace(place) {
  if (!place) return;
  SoundFX.click();
  if (placeSearchInput) placeSearchInput.blur();
  if (placeSearchResults) placeSearchResults.classList.add("hidden");

  // מביא את השחקן ישירות אל פתח המקום, ממרכז את המסך, ונכנס אליו!
  const z = getCurrentZone();
  state.x = Math.max(40, Math.min(z.worldW - 40, place.x));
  state.y = Math.max(60, Math.min(z.worldH - 40, place.y));
  moveTarget = null;
  updateCamera(true);
  showToast(`🧭 מצאת את ${place.title}! נכנס...`);
  setTimeout(() => {
    if (!modalOpen) handleInteraction(place.interactTarget);
  }, 180);
}

function renderPlaceSearchDropdown() {
  if (!placeSearchInput || !placeSearchResults) return;
  const q = placeSearchInput.value.trim().toLowerCase();
  if (placeSearchClear) placeSearchClear.classList.toggle("hidden", q.length === 0);

  const places = getSearchablePlaces();
  const matches = q
    ? places.filter((p) => p.keywords.toLowerCase().includes(q) || p.title.toLowerCase().includes(q))
    : places.slice(0, 8);

  if (matches.length === 0) {
    placeSearchResults.innerHTML = `<div class="place-result-empty">לא נמצא מקום בשם "${placeSearchInput.value.trim()}" באזור הזה</div>`;
  } else {
    placeSearchResults.innerHTML = matches
      .slice(0, 9)
      .map(
        (p, idx) => `
          <button type="button" class="place-result-item" data-place-idx="${idx}">
            <span class="place-result-main"><span>${p.emoji}</span><span>${p.title}</span></span>
            <span class="place-result-sub">${p.typeLabel} ← היכנס</span>
          </button>
        `
      )
      .join("");

    placeSearchResults.querySelectorAll("[data-place-idx]").forEach((btn) => {
      btn.onmousedown = (ev) => {
        ev.preventDefault();
        const item = matches[Number(btn.getAttribute("data-place-idx"))];
        goToSearchedPlace(item);
      };
    });
  }

  placeSearchResults.classList.remove("hidden");
  return matches;
}

if (placeSearchInput) {
  placeSearchInput.addEventListener("focus", () => {
    clearAllKeys();
    renderPlaceSearchDropdown();
  });
  placeSearchInput.addEventListener("input", () => {
    renderPlaceSearchDropdown();
  });
  placeSearchInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      const matches = renderPlaceSearchDropdown() || [];
      if (matches.length > 0) {
        goToSearchedPlace(matches[0]);
      }
    } else if (e.key === "Escape") {
      placeSearchInput.blur();
      if (placeSearchResults) placeSearchResults.classList.add("hidden");
    }
  });
  placeSearchInput.addEventListener("blur", () => {
    setTimeout(() => {
      if (placeSearchResults) placeSearchResults.classList.add("hidden");
    }, 150);
  });
}

if (placeSearchClear && placeSearchInput) {
  placeSearchClear.addEventListener("click", () => {
    placeSearchInput.value = "";
    placeSearchClear.classList.add("hidden");
    renderPlaceSearchDropdown();
    placeSearchInput.focus();
  });
}

window.addEventListener("resize", applySavedJoystickPosition);

canvas.addEventListener("pointercancel", () => {
  pointerFollow.active = false;
  pointerFollow.pointerId = null;
});

function getVisibleBooths() {
  const z = getCurrentZone();
  return z.booths.filter((b) => !(b.isSecretDoor && !isSecretDoorUnlocked()));
}

// ===== עדכון לולאת המשחק =====
function update(dt) {
  animTime += dt;

  // אנימציית השתגרות / מעבר עולם
  if (teleportEffect > 0) {
    teleportEffect -= dt * 1.4;
    if (teleportTargetZone && teleportEffect <= 0.45) {
      state.zone = teleportTargetZone.zone;
      const nz = getCurrentZone();
      state.x = nz.spawnX;
      state.y = nz.spawnY;
      camera.initialized = false;
      spawnStreetPeople(state.zone);
      showToast(teleportTargetZone.text);
      setBroadcast("📡 משדר העיר", teleportTargetZone.text, false);
      teleportTargetZone = null;
      updateHUD();
      updateCamera(true);
    }
    if (teleportEffect < 0) teleportEffect = 0;
    return;
  }

  // גם כשהחלון של המכונאי הסודי פתוח — זמן הרובוטים ממשיך לרדת בבטחה בלי לפגוע!
  if (modalOpen) {
    if (inSecretMechanicModal && robotOutbreak.active) {
      robotOutbreak.timer -= dt;
      robotTimerEl.textContent = Math.max(0, Math.ceil(robotOutbreak.timer));
      if (robotOutbreak.timer <= 0) {
        endRobotOutbreak("shelter");
        openSecretMechanicModal();
      }
    }
    return;
  }

  // החלפת משדרים ושמועות באופן קבוע
  if (!robotOutbreak.active && state.zone !== "starter") {
    rumorTimer -= dt;
    if (rumorTimer <= 0) {
      rumorTimer = 15;
      rumorIndex = (rumorIndex + 1) % CITY_RUMORS.length;
      const r = CITY_RUMORS[rumorIndex];
      setBroadcast(r.type === "secret" ? "💬 שמועה בעיר" : "📡 משדר העיר", r.text, false);
    }
  }

  // תנועת השחקן (חלקה ותואמת קצב פריימים, כולל התנגשות חלקה עם בניינים!)
  const dtScale = dt * 60;
  const speed = getPlayerMoveSpeed() * dtScale;
  let dx = 0;
  let dy = 0;
  if (keys["arrowleft"] || keys["a"] || keys["ש"]) dx -= 1;
  if (keys["arrowright"] || keys["d"] || keys["ג"]) dx += 1;
  if (keys["arrowup"] || keys["w"] || keys["'"]) dy -= 1;
  if (keys["arrowdown"] || keys["s"] || keys["ד"]) dy += 1;

  playerMoving = false;
  if (joystickState.active && (joystickState.dx !== 0 || joystickState.dy !== 0)) {
    moveTarget = null;
    playerMoving = true;
    tryMovePlayer(joystickState.dx * speed, joystickState.dy * speed);
    if (Math.abs(joystickState.dx) > 0.1) state.facing = joystickState.dx > 0 ? 1 : -1;
  } else if (dx !== 0 || dy !== 0) {
    moveTarget = null;
    playerMoving = true;
    const len = Math.hypot(dx, dy);
    tryMovePlayer((dx / len) * speed, (dy / len) * speed);
    if (dx !== 0) state.facing = dx > 0 ? 1 : -1;
  } else if (pointerFollow.active) {
    // השחקן הולך רציף אחרי האצבע / עכבר כל עוד מחזיקים ומזיזים!
    const targetWx = pointerFollow.screenX / view.zoom + camera.x;
    const targetWy = pointerFollow.screenY / view.zoom + camera.y;
    const fdx = targetWx - state.x;
    const fdy = targetWy - state.y;
    const dist = Math.hypot(fdx, fdy);
    if (dist > 12) {
      playerMoving = true;
      const step = Math.min(speed, dist);
      tryMovePlayer((fdx / dist) * step, (fdy / dist) * step);
      if (Math.abs(fdx) > 1.5) state.facing = fdx > 0 ? 1 : -1;
    }
  } else if (moveTarget) {
    const mdx = moveTarget.x - state.x;
    const mdy = moveTarget.y - state.y;
    const dist = Math.hypot(mdx, mdy);
    if (dist < 22) {
      const auto = moveTarget.autoOpen;
      moveTarget = null;
      if (auto) handleInteraction(auto);
    } else {
      playerMoving = true;
      const prevX = state.x;
      const prevY = state.y;
      tryMovePlayer((mdx / dist) * speed, (mdy / dist) * speed);
      if (Math.abs(mdx) > 1) state.facing = mdx > 0 ? 1 : -1;
      // אם נתקענו בבניין בדרך, ננסה לעקוף אותו בעדינות
      if (Math.hypot(state.x - prevX, state.y - prevY) < 0.4) {
        tryMovePlayer(0, (mdy >= 0 ? 1 : -1) * speed);
        if (Math.hypot(state.x - prevX, state.y - prevY) < 0.4) {
          tryMovePlayer((mdx >= 0 ? 1 : -1) * speed, 0);
        }
      }
    }
  }

  updateCamera(false);

  // שידור מיקום לשחקנים אמיתיים חיים בטאבים אחרים
  if (mpChannel) {
    mpBroadcastTimer -= dt;
    if (mpBroadcastTimer <= 0) {
      mpBroadcastTimer = 0.12;
      const st = state.style ? FIGHTING_STYLES[state.style] : null;
      const out = OUTFITS.find((o) => o.id === state.equippedOutfit);
      mpChannel.postMessage({
        type: "pos",
        id: myPlayerId,
        name: myPlayerName,
        zone: state.zone,
        x: state.x,
        y: state.y,
        emoji: out ? out.emoji : st ? st.emoji : "🧑",
        color: out ? out.bodyColor : st ? st.outfitColor : "#38bdf8"
      });
    }
    const now = Date.now();
    Object.keys(livePlayers).forEach((k) => {
      if (now - livePlayers[k].lastSeen > 3000) delete livePlayers[k];
    });
  }

  // תנועת האנשים ברחוב
  for (const npc of streetPeople) {
    npc.x += npc.vx * dtScale;
    if (npc.x < npc.minX || npc.x > npc.maxX) npc.vx *= -1;
  }

  // ניהול התפרצות רובוטים בעיר (כולל מחסה מוגן אצל המכונאי הסודי ולחימה ברובוטים!)
  if (state.zone !== "starter") {
    if (!robotOutbreak.active) {
      robotOutbreak.nextIn -= dt;
      if (robotOutbreak.nextIn <= 0) {
        startRobotOutbreak();
      }
    } else {
      robotOutbreak.timer -= dt;
      if (robotOutbreak.invulnTimer > 0) robotOutbreak.invulnTimer -= dt;
      robotTimerEl.textContent = Math.max(0, Math.ceil(robotOutbreak.timer));

      const playerSafe = isPlayerProtectedFromRobots();

      for (const r of robotOutbreak.robots) {
        const rx = state.x - r.x;
        const ry = state.y - r.y;
        const d = Math.hypot(rx, ry) || 1;
        const stepX = (rx / d) * r.speed * dtScale;
        const stepY = (ry / d) * r.speed * dtScale;
        const nextRx = r.x + stepX;
        const nextRy = r.y + stepY;

        // רובוטים לא יכולים להיכנס למחסה של המכונאי הסודי!
        if (!isPointInShelter(nextRx, nextRy)) {
          r.x = nextRx;
          r.y = nextRy;
        }

        if (!playerSafe && d < 32 && robotOutbreak.invulnTimer <= 0) {
          robotOutbreak.invulnTimer = 1.8;
          if (state.secretUpgrades.includes("robot_shield") && !robotOutbreak.shieldUsedThisWave) {
            robotOutbreak.shieldUsedThisWave = true;
            SoundFX.click();
            showToast("🛡️ מגן הרובוטים חסם את הפגיעה!");
          } else {
            showToast("🤖 רובוט פגע בך! -1 חיים! (לחץ עליו כדי להילחם בו!)");
            const died = losePlayerHearts(1, "רובוט הכריע אותך ברחוב!");
            if (died) return;
          }
        }
      }

      if (robotOutbreak.timer <= 0) {
        endRobotOutbreak("timeout");
      }
    }
  }

  // בדיקת קרבה לרובוטים, דוכנים ואנשים ברחוב
  nearTarget = null;

  if (robotOutbreak.active && !isPlayerProtectedFromRobots()) {
    let bestRobotDist = 115;
    for (const r of robotOutbreak.robots) {
      const d = Math.hypot(state.x - r.x, state.y - r.y);
      if (d < bestRobotDist) {
        bestRobotDist = d;
        nearTarget = { isRobot: true, robot: r };
      }
    }
  }

  if (!nearTarget) {
    let bestDist = 125;
    for (const b of getVisibleBooths()) {
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const d = Math.hypot(state.x - cx, state.y - cy);
      if (d < bestDist) {
        bestDist = d;
        nearTarget = { isNpc: false, booth: b };
      }
    }
  }

  if (!nearTarget) {
    let npcBest = 75;
    for (const npc of streetPeople) {
      const d = Math.hypot(state.x - npc.x, state.y - npc.y);
      if (d < npcBest) {
        npcBest = d;
        nearTarget = { isNpc: true, npc };
      }
    }
  }

  // בדיקת קרבה לדלת כניסה של בניין או בית!
  if (!nearTarget) {
    let bBest = 82;
    for (const b of getCurrentZone().buildings || []) {
      const doorX = b.x + b.w / 2;
      const doorY = b.y + b.h + 18;
      const d = Math.hypot(state.x - doorX, state.y - doorY);
      if (d < bBest) {
        bBest = d;
        nearTarget = { isBuilding: true, building: b };
      }
    }
  }

  if (nearTarget) {
    interactBtn.classList.remove("hidden");
    if (nearTarget.isRobot) {
      interactBtn.textContent = `⚔️ הילחם נגד ${nearTarget.robot.name}! (רווח)`;
    } else if (nearTarget.isBuilding) {
      interactBtn.textContent = `🚪 כניסה לתוך ${nearTarget.building.name} (רווח)`;
    } else if (nearTarget.isNpc) {
      interactBtn.textContent = `⚔️ דבר / הילחם נגד ${nearTarget.npc.name} (רווח)`;
    } else if (robotOutbreak.active && nearTarget.booth.canClose) {
      interactBtn.textContent = `🔒 ${nearTarget.booth.signTitle} סגור בגלל רובוטים!`;
    } else {
      interactBtn.textContent = `${nearTarget.booth.emoji} כניסה אל ${nearTarget.booth.signTitle} (רווח)`;
    }
  } else {
    interactBtn.classList.add("hidden");
  }
}

// ===== ציור המפה, השלטים, האנשים, הרובוטים והדמות =====
function drawRoundedRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCityBuildings(buildings, isW2) {
  for (const b of buildings) {
    // צל עמוק לבניין אמיתי
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    drawRoundedRect(b.x + 12, b.y + 14, b.w, b.h, 12);
    ctx.fill();

    // חזית הבניין
    ctx.fillStyle = b.color;
    drawRoundedRect(b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = isW2 ? b.accent : "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // גג תלת-ממדי
    ctx.fillStyle = b.roof;
    drawRoundedRect(b.x + 8, b.y + 8, b.w - 16, b.h * 0.42, 8);
    ctx.fill();

    // פרטים על הגג (יחידות מיזוג / אנטנה / מסגרת)
    ctx.fillStyle = "rgba(15, 23, 42, 0.45)";
    ctx.fillRect(b.x + 20, b.y + 16, 36, 20);
    ctx.fillRect(b.x + b.w - 58, b.y + 16, 36, 20);

    // חלונות מוארים בחזית הבניין
    const cols = b.windows || 4;
    const rows = 2;
    const winW = Math.max(18, (b.w - 44) / cols - 10);
    const startY = b.y + b.h * 0.54;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const wx = b.x + 22 + c * ((b.w - 44) / cols);
        const wy = startY + r * 26;
        if (wy + 16 < b.y + b.h - 24) {
          ctx.fillStyle = isW2 ? "rgba(56, 189, 248, 0.65)" : (r + c) % 3 === 0 ? "#fde047" : "#bae6fd";
          ctx.fillRect(wx, wy, winW, 15);
        }
      }
    }

    // דלת כניסה מוארת לבניין (אפשר להיכנס לכל בית ובניין!)
    const doorW = 30;
    const doorH = 26;
    const doorX = b.x + b.w / 2 - doorW / 2;
    const doorY = b.y + b.h - doorH;
    ctx.fillStyle = "#0f172a";
    drawRoundedRect(doorX, doorY, doorW, doorH, 5);
    ctx.fill();
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#fde047";
    ctx.beginPath();
    ctx.arc(doorX + doorW - 7, doorY + 14, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // שלט שם הבניין בעברית מעל הדלת
    ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    const labelW = Math.min(b.w - 16, 175);
    drawRoundedRect(b.x + b.w / 2 - labelW / 2, b.y + b.h - 52, labelW, 22, 7);
    ctx.fill();
    ctx.fillStyle = b.accent || "#f8fafc";
    ctx.font = "bold 11.5px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("🚪 " + b.name, b.x + b.w / 2, b.y + b.h - 37);
  }
}

function drawCrosswalk(x, y, w, h, horizontal) {
  ctx.fillStyle = "rgba(248, 250, 252, 0.72)";
  if (horizontal) {
    for (let sy = y + 8; sy < y + h - 8; sy += 22) {
      ctx.fillRect(x, sy, w, 11);
    }
  } else {
    for (let sx = x + 8; sx < x + w - 8; sx += 22) {
      ctx.fillRect(sx, y, 11, h);
    }
  }
}

function drawBackground() {
  const z = getCurrentZone();
  const minX = camera.x - 100;
  const minY = camera.y - 100;
  const fullW = view.vw / view.zoom + 200;
  const fullH = view.vh / view.zoom + 200;

  if (state.zone === "starter") {
    // שכונה ירוקה וגדולה
    ctx.fillStyle = "#166534";
    ctx.fillRect(minX, minY, fullW, fullH);

    // פארק שכונתי ירוק בהיר
    ctx.fillStyle = "#15803d";
    drawRoundedRect(640, 600, 420, 200, 28);
    ctx.fill();
    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.ellipse(850, 700, 95, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // מדרכות וכביש שכונתי ארוך לשער השיגור
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(0, 372, z.worldW, 176);
    ctx.fillStyle = "#475569";
    ctx.fillRect(0, 390, z.worldW, 140);
    ctx.strokeStyle = "#facc15";
    ctx.setLineDash([26, 18]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 460);
    ctx.lineTo(1220, 460);
    ctx.stroke();
    ctx.setLineDash([]);

    drawCrosswalk(460, 395, 36, 130, true);
    drawCrosswalk(920, 395, 36, 130, true);
    drawCityBuildings(z.buildings, false);
    return;
  }

  const isW2 = state.zone === "world2";
  const th = z.theme || null;
  // קרקע ומדרכות עיר אמיתית (תומך בכל העולמות האינסופיים!)
  ctx.fillStyle = th ? th.ground : isW2 ? "#0b1120" : "#1e293b";
  ctx.fillRect(minX, minY, fullW, fullH);

  // בלוקים ומדרכות
  ctx.fillStyle = th ? th.block : isW2 ? "#162038" : "#273549";
  ctx.fillRect(0, 0, z.worldW, z.worldH);

  // פארקים עירוניים סביב הכיכר
  ctx.fillStyle = th ? th.park : isW2 ? "#0f2e3a" : "#14532d";
  drawRoundedRect(695, 420, 415, 130, 18);
  ctx.fill();
  drawRoundedRect(1300, 420, 420, 130, 18);
  ctx.fill();
  drawRoundedRect(695, 1055, 415, 100, 18);
  ctx.fill();
  drawRoundedRect(1300, 1055, 420, 100, 18);
  ctx.fill();

  // שדרות ורחובות ראשיים (אופקיים + אנכיים כמו בעיר אמיתית!)
  const roadColor = th ? th.road : isW2 ? "#1e1b4b" : "#334155";
  const curbColor = th ? th.curb : isW2 ? "#38bdf8" : "#64748b";
  const hRoads = [
    { y: 260, h: 130 },
    { y: 720, h: 160 },
    { y: 1180, h: 130 }
  ];
  const vRoads = [
    { x: 520, w: 140 },
    { x: 1130, w: 140 },
    { x: 1740, w: 140 }
  ];

  // שפת מדרכה
  ctx.fillStyle = curbColor;
  hRoads.forEach((r) => ctx.fillRect(0, r.y - 6, z.worldW, r.h + 12));
  vRoads.forEach((r) => ctx.fillRect(r.x - 6, 0, r.w + 12, z.worldH));

  // אספלט הכבישים
  ctx.fillStyle = roadColor;
  hRoads.forEach((r) => ctx.fillRect(0, r.y, z.worldW, r.h));
  vRoads.forEach((r) => ctx.fillRect(r.x, 0, r.w, z.worldH));

  // קווי הפרדה על הכבישים
  ctx.strokeStyle = th ? th.line : isW2 ? "#38bdf8" : "#facc15";
  ctx.setLineDash([28, 22]);
  ctx.lineWidth = 3.5;
  hRoads.forEach((r) => {
    ctx.beginPath();
    ctx.moveTo(20, r.y + r.h / 2);
    ctx.lineTo(z.worldW - 20, r.y + r.h / 2);
    ctx.stroke();
  });
  vRoads.forEach((r) => {
    ctx.beginPath();
    ctx.moveTo(r.x + r.w / 2, 20);
    ctx.lineTo(r.x + r.w / 2, z.worldH - 20);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // מעברי חצייה בצמתים
  for (const hr of hRoads) {
    for (const vr of vRoads) {
      drawCrosswalk(vr.x - 36, hr.y + 8, 28, hr.h - 16, true);
      drawCrosswalk(vr.x + vr.w + 8, hr.y + 8, 28, hr.h - 16, true);
      drawCrosswalk(vr.x + 8, hr.y - 36, vr.w - 16, 28, false);
      drawCrosswalk(vr.x + 8, hr.y + hr.h + 8, vr.w - 16, 28, false);
    }
  }

  // כיכר מרכזית גדולה — שער המעבר לעולם הבא!
  const plazaPulse = 6 * Math.sin(animTime * 4);
  ctx.fillStyle = isW2 ? "rgba(56, 189, 248, 0.22)" : "rgba(245, 158, 11, 0.22)";
  ctx.beginPath();
  ctx.arc(1200, 800, 102 + plazaPulse * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isW2 ? "#38bdf8" : "#facc15";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  ctx.strokeStyle = isW2 ? "rgba(168, 85, 247, 0.7)" : "rgba(56, 189, 248, 0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1200, 800, 74 - plazaPulse * 0.5, 0, Math.PI * 2);
  ctx.stroke();

  // סמטאות המכונאים הסודיים + שדות הגנה זוהרים נגד רובוטים!
  for (const s of getZoneShelters(z)) {
    ctx.fillStyle = robotOutbreak.active ? "rgba(22, 163, 74, 0.22)" : "rgba(3, 7, 18, 0.58)";
    drawRoundedRect(s.x, s.y, s.w, s.h, 20);
    ctx.fill();
    ctx.strokeStyle = robotOutbreak.active ? "#4ade80" : "rgba(168, 85, 247, 0.55)";
    ctx.lineWidth = robotOutbreak.active ? 4 : 2;
    ctx.setLineDash(robotOutbreak.active ? [] : [10, 8]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = robotOutbreak.active ? "#86efac" : "#d8b4fe";
    ctx.font = "bold 14px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(
      robotOutbreak.active ? "🛡️ אזור מוגן מהרובוטים!" : "🛡️ מחסה מכונאי סודי",
      s.x + s.w / 2,
      s.y + 24
    );
  }

  // בניינים אמיתיים בעיר
  drawCityBuildings(z.buildings || [], isW2);

  // עצים ופנסי רחוב לאורך השדרות
  const treeSpots = [
    [720, 480], [820, 480], [1020, 480], [1380, 480], [1560, 480], [1680, 480],
    [740, 1105], [960, 1105], [1420, 1105], [1660, 1105],
    [480, 700], [480, 910], [1900, 700], [1900, 910]
  ];
  treeSpots.forEach(([tx, ty]) => {
    ctx.fillStyle = isW2 ? "#06b6d4" : "#15803d";
    ctx.beginPath();
    ctx.arc(tx, ty, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isW2 ? "#67e8f9" : "#22c55e";
    ctx.beginPath();
    ctx.arc(tx - 4, ty - 4, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  // הבהוב אדום עדין על כל המסך בזמן התפרצות רובוטים
  if (robotOutbreak.active && !isPlayerProtectedFromRobots()) {
    const pulse = 0.06 + Math.sin(animTime * 9) * 0.05;
    ctx.fillStyle = `rgba(220, 38, 38, ${pulse})`;
    ctx.fillRect(minX, minY, fullW, fullH);
  }
}

function drawBooths() {
  const booths = getVisibleBooths();
  for (const b of booths) {
    const isNear = nearTarget && nearTarget.booth && nearTarget.booth.id === b.id;
    const isClosed = robotOutbreak.active && b.canClose;

    if (b.isPortal) {
      // שער שיגור מסתובב (כולל שער הכיכר המרכזית לעולם הבא!)
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      const baseR = b.isPlazaPortal ? 26 : 18;
      for (let i = 3; i >= 1; i--) {
        ctx.beginPath();
        ctx.arc(cx, cy, baseR + i * 14 + Math.sin(animTime * 4 + i) * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = b.isPlazaPortal
          ? i === 1
            ? "#fef9c3"
            : i === 2
            ? "rgba(245,158,11,0.55)"
            : "rgba(168,85,247,0.38)"
          : i === 1
          ? "#ecfeff"
          : i === 2
          ? "rgba(56,189,248,0.5)"
          : "rgba(168,85,247,0.3)";
        ctx.fill();
      }
      ctx.font = b.isPlazaPortal ? "40px Segoe UI" : "34px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(b.emoji, cx, cy + 14);
      if (b.isPlazaPortal) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        drawRoundedRect(cx - 88, cy + 44, 176, 22, 8);
        ctx.fill();
        ctx.fillStyle = "#fde047";
        ctx.font = "bold 11px Segoe UI";
        ctx.fillText(b.signSub, cx, cy + 59);
      }
    } else if (b.isSecretDoor) {
      // דלת סתרים זוהרת לעולם הבא! (ללא shadowBlur כבד לביצועים חלקים)
      ctx.fillStyle = "rgba(250, 204, 21, 0.28)";
      drawRoundedRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12, 18);
      ctx.fill();
      ctx.fillStyle = "#78350f";
      drawRoundedRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = "26px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("🚪", b.x + b.w / 2, b.y + 38);
    } else {
      // גוף הדוכן
      if (isNear && !isClosed) {
        ctx.fillStyle = "rgba(250, 204, 21, 0.22)";
        drawRoundedRect(b.x - 5, b.y - 5, b.w + 10, b.h + 10, 18);
        ctx.fill();
      }
      ctx.fillStyle = isClosed ? "#334155" : b.isSecret ? "#3b0764" : "#1e293b";
      drawRoundedRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.lineWidth = isNear ? 3 : 2;
      ctx.strokeStyle = isClosed ? "#ef4444" : isNear ? "#facc15" : b.color;
      ctx.stroke();

      // גגון מפוספס של הדוכן
      ctx.fillStyle = isClosed ? "#475569" : b.color;
      drawRoundedRect(b.x, b.y, b.w, 26, 12);
      ctx.fill();

      // אימוג'י מרכזי של הדוכן
      ctx.font = "28px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(isClosed ? "🔒" : b.emoji, b.x + b.w / 2, b.y + 58);

      // תריס סגירה בזמן התפרצות רובוטים
      if (isClosed) {
        ctx.fillStyle = "rgba(185, 28, 28, 0.9)";
        drawRoundedRect(b.x + 12, b.y + 66, b.w - 24, 24, 8);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 12px Segoe UI";
        ctx.fillText("סגור — רובוטים!", b.x + b.w / 2, b.y + 82);
      } else {
        // שלט משני: מה מוכרים בדוכן!
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        drawRoundedRect(b.x + 6, b.y + 68, b.w - 12, 26, 8);
        ctx.fill();
        ctx.fillStyle = "#fde047";
        ctx.font = "bold 11px Segoe UI";
        ctx.fillText(b.signSub, b.x + b.w / 2, b.y + 85);
      }
    }

    // שלט ראשי ברור בעברית מעל כל דוכן ושער!
    const signW = Math.max(b.w, 132);
    const signX = b.x + b.w / 2 - signW / 2;
    const signY = b.isSecretDoor ? b.y + b.h + 2 : b.y - 24;
    ctx.fillStyle = b.isSecret ? "rgba(88, 28, 135, 0.92)" : "rgba(15, 23, 42, 0.94)";
    drawRoundedRect(signX, signY, signW, 24, 8);
    ctx.fill();
    ctx.strokeStyle = isClosed ? "#ef4444" : b.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(b.signTitle, b.x + b.w / 2, signY + 16);
  }
}

// ציור דמות אנושית אמיתית עם ראש, שיער, גוף, ידיים ורגליים זזות!
function drawHumanCharacter(x, y, opts) {
  const {
    shirtColor = "#38bdf8",
    trimColor = "#0284c7",
    pantsColor = "#1e293b",
    skinColor = "#fcd5b4",
    hairColor = "#27272a",
    facing = 1,
    walking = false,
    walkPhase = 0,
    isNinja = false,
    headbandColor = null,
    weaponEmoji = null,
    scale = 1
  } = opts;

  const swing = walking ? Math.sin(walkPhase) * 6 : 0;
  const bob = walking ? Math.abs(Math.sin(walkPhase)) * -2.5 : Math.sin(animTime * 3 + x * 0.02) * 1;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // צל על הקרקע
  ctx.fillStyle = "rgba(0,0,0,0.38)";
  ctx.beginPath();
  ctx.ellipse(0, 22, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // רגליים נעות
  ctx.strokeStyle = pantsColor;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, 7 + bob);
  ctx.lineTo(-5 - swing * 0.7, 20);
  ctx.moveTo(4, 7 + bob);
  ctx.lineTo(5 + swing * 0.7, 20);
  ctx.stroke();

  // נעליים
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(-5 - swing * 0.7, 20, 3.2, 0, Math.PI * 2);
  ctx.arc(5 + swing * 0.7, 20, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // גוף / חולצה / חליפת לחימה
  ctx.fillStyle = shirtColor;
  drawRoundedRect(-10, -8 + bob, 20, 18, 6);
  ctx.fill();
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // חגורה
  ctx.fillStyle = trimColor;
  ctx.fillRect(-10, 4 + bob, 20, 3.5);

  // ידיים נעות
  ctx.strokeStyle = isNinja ? shirtColor : skinColor;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(-10, -4 + bob);
  ctx.lineTo(-14, 5 + swing * 0.5 + bob);
  ctx.moveTo(10, -4 + bob);
  ctx.lineTo(14, 5 - swing * 0.5 + bob);
  ctx.stroke();

  // ראש
  ctx.fillStyle = isNinja ? "#1e293b" : skinColor;
  ctx.beginPath();
  ctx.arc(0, -17 + bob, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (isNinja) {
    // פס עיניים של נינג'ה
    ctx.fillStyle = skinColor;
    drawRoundedRect(-7, -20 + bob, 14, 5.5, 2.5);
    ctx.fill();
  } else {
    // שיער
    ctx.fillStyle = hairColor;
    ctx.beginPath();
    ctx.arc(0, -20 + bob, 10.5, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  // סרט ראש ללוחמים
  if (headbandColor) {
    ctx.fillStyle = headbandColor;
    ctx.fillRect(-10, -22 + bob, 20, 3.5);
  }

  // עיניים
  const eyeOff = facing * 2;
  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(-3 + eyeOff, -17.5 + bob, 1.5, 0, Math.PI * 2);
  ctx.arc(3 + eyeOff, -17.5 + bob, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // נשק ביד
  if (weaponEmoji) {
    ctx.font = "19px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(weaponEmoji, facing * 20, 4 + bob);
  }

  ctx.restore();
}

function drawStreetPeople() {
  const skinTones = ["#fcd5b4", "#f1c27d", "#e0ac69", "#c68642"];
  const hairColors = ["#1e1b18", "#5c3a21", "#b45309", "#334155"];

  for (let i = 0; i < streetPeople.length; i++) {
    const npc = streetPeople[i];
    const walking = Math.abs(npc.vx) > 0.05;
    drawHumanCharacter(npc.x, npc.y, {
      shirtColor: npc.color,
      trimColor: npc.isPlayer ? "#ffffff" : "#94a3b8",
      pantsColor: i % 2 === 0 ? "#1e293b" : "#334155",
      skinColor: skinTones[i % skinTones.length],
      hairColor: hairColors[i % hairColors.length],
      facing: npc.vx >= 0 ? 1 : -1,
      walking,
      walkPhase: animTime * 9 + i * 1.7,
      isNinja: npc.emoji === "🥷",
      headbandColor: npc.isPlayer ? npc.color : null,
      scale: 0.95
    });

    // שלט שם קטן בעברית (ירוק לשחקן, אפור לתושב)
    ctx.fillStyle = npc.isPlayer ? "rgba(6, 78, 59, 0.9)" : "rgba(15,23,42,0.82)";
    drawRoundedRect(npc.x - 52, npc.y - 45, 104, 16, 6);
    ctx.fill();
    ctx.fillStyle = npc.isPlayer ? "#6ee7b7" : "#cbd5e1";
    ctx.font = "bold 10px Segoe UI";
    ctx.textAlign = "center";
    const label = npc.isPlayer ? "🟢 " + npc.name.replace("שחקן: ", "") : "תושב";
    ctx.fillText(label, npc.x, npc.y - 33);
  }

  // ציור שחקנים אמיתיים מחוברים מחלונות/טאבים אחרים בזמן אמת!
  Object.values(livePlayers).forEach((lp) => {
    if (lp.zone !== state.zone) return;
    drawHumanCharacter(lp.x, lp.y, {
      shirtColor: lp.color || "#22c55e",
      trimColor: "#4ade80",
      walking: true,
      walkPhase: animTime * 9,
      headbandColor: "#4ade80",
      scale: 1.02
    });
    ctx.fillStyle = "rgba(6, 78, 59, 0.95)";
    drawRoundedRect(lp.x - 48, lp.y - 48, 96, 17, 6);
    ctx.fill();
    ctx.fillStyle = "#86efac";
    ctx.font = "bold 10px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("🟢 " + lp.name, lp.x, lp.y - 36);
  });
}

function drawRobots() {
  if (!robotOutbreak.active) return;
  for (const r of robotOutbreak.robots) {
    const hover = Math.sin(animTime * 10 + r.x) * 3;
    ctx.fillStyle = "rgba(239, 68, 68, 0.25)";
    ctx.beginPath();
    ctx.arc(r.x, r.y + hover, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath();
    ctx.arc(r.x, r.y + hover, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.font = "23px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("🤖", r.x, r.y + 8 + hover);

    // תגית ברורה שניתן ללחוץ ולהילחם ברובוט!
    ctx.fillStyle = "rgba(127, 29, 29, 0.94)";
    drawRoundedRect(r.x - 48, r.y - 42 + hover, 96, 17, 6);
    ctx.fill();
    ctx.fillStyle = "#fecaca";
    ctx.font = "bold 10px Segoe UI";
    ctx.fillText("⚔️ לחץ לקרב!", r.x, r.y - 30 + hover);
  }
}

function drawPlayer() {
  const styleObj = state.style ? FIGHTING_STYLES[state.style] : null;
  const outfit = OUTFITS.find((o) => o.id === state.equippedOutfit);
  const weapon = getEquippedWeaponObj();

  const bodyColor = outfit ? outfit.bodyColor : styleObj ? styleObj.outfitColor : "#38bdf8";
  const trimColor = outfit ? outfit.trimColor : styleObj ? styleObj.accentColor : "#facc15";

  // הבהוב בזמן חסינות אחרי פגיעה
  if (robotOutbreak.invulnTimer > 0 && Math.floor(animTime * 16) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  // הילת מגן רובוטים או מחסה המכונאי הסודי
  if (
    (robotOutbreak.active && isPlayerProtectedFromRobots()) ||
    (state.secretUpgrades.includes("robot_shield") && robotOutbreak.active && !robotOutbreak.shieldUsedThisWave)
  ) {
    ctx.strokeStyle = isPlayerProtectedFromRobots() ? "#4ade80" : "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.x, state.y - 4, 32, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHumanCharacter(state.x, state.y, {
    shirtColor: bodyColor,
    trimColor,
    pantsColor: "#0f172a",
    skinColor: "#fcd5b4",
    hairColor: "#1e1b18",
    facing: state.facing,
    walking: playerMoving,
    walkPhase: animTime * 13,
    isNinja: state.style === "ninja",
    headbandColor: styleObj ? trimColor : null,
    weaponEmoji: weapon ? weapon.emoji : null,
    scale: 1.12
  });

  // ליבת כוח זוהרת ביד של הדמות כשהשחקן סוחב אותה לתחנה!
  if (state.carriedCore) {
    const coreX = state.x + state.facing * 22;
    const coreY = state.y - 2 + Math.sin(animTime * 9) * 2.5;
    const pulseR = 13 + Math.sin(animTime * 8) * 3;
    ctx.fillStyle = "rgba(34, 211, 238, 0.35)";
    ctx.beginPath();
    ctx.arc(coreX, coreY, pulseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fde047";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = "20px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(state.carriedCore.emoji || "🔋", coreX, coreY + 7);
  }

  // תגית "אתה" מעל השחקן
  ctx.fillStyle = "rgba(15,23,42,0.92)";
  drawRoundedRect(state.x - 28, state.y - 52, 56, 18, 7);
  ctx.fill();
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 11px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText("אתה", state.x, state.y - 39);

  ctx.globalAlpha = 1;
}

// חצים זוהרים על המפה שמובילים את השחקן אל תחנת ליבות הכוח כשהליבה בידו!
function drawCoreGuideArrows() {
  if (!state.carriedCore) return;
  const station = getCoreStationBooth();
  if (!station) return;

  const tx = station.x + station.w / 2;
  const ty = station.y + station.h / 2;
  const dx = tx - state.x;
  const dy = ty - state.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 45) return;

  const ang = Math.atan2(dy, dx);
  const spacing = 58;
  const flowOffset = (animTime * 95) % spacing;

  ctx.save();
  // שורה של חצים זוהרים נעים מהשחקן ישר אל תחנת ליבות הכוח
  for (let d = 52 + flowOffset; d < Math.min(dist - 40, 620); d += spacing) {
    const ax = state.x + Math.cos(ang) * d;
    const ay = state.y + Math.sin(ang) * d;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#0891b2";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -9);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // חץ כיוון גדול וברור מסביב לדמות עם תווית "לתחנת ליבות הכוח"
  const indX = state.x + Math.cos(ang) * 58;
  const indY = state.y + Math.sin(ang) * 58;
  ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
  drawRoundedRect(indX - 66, indY - 28, 132, 20, 8);
  ctx.fill();
  ctx.strokeStyle = "#22d3ee";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = "#fde047";
  ctx.font = "bold 10.5px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText(`⚡ לתחנת הליבות (${Math.round(dist / 10)} מ')`, indX, indY - 14);
  ctx.restore();
}

function drawTeleportOverlay() {
  if (teleportEffect <= 0) return;
  const alpha = Math.sin(teleportEffect * Math.PI);
  ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.85})`;
  ctx.fillRect(0, 0, view.vw, view.vh);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText("✨ משתגר... ✨", view.vw / 2, view.vh / 2);
}

function drawMinimap() {
  const z = getCurrentZone();
  const mm = view.minimapRect;
  const sx = mm.w / z.worldW;
  const sy = mm.h / z.worldH;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  drawRoundedRect(mm.x, mm.y, mm.w, mm.h, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // בניינים במיני-מפה
  ctx.fillStyle = "rgba(100, 116, 139, 0.55)";
  for (const b of z.buildings || []) {
    ctx.fillRect(mm.x + b.x * sx, mm.y + b.y * sy, Math.max(3, b.w * sx), Math.max(3, b.h * sy));
  }

  // מחסות המכונאים הסודיים במיני-מפה
  for (const sh of getZoneShelters(z)) {
    ctx.fillStyle = robotOutbreak.active ? "rgba(74, 222, 128, 0.45)" : "rgba(168, 85, 247, 0.35)";
    ctx.fillRect(mm.x + sh.x * sx, mm.y + sh.y * sy, sh.w * sx, sh.h * sy);
  }

  // דוכנים
  for (const b of getVisibleBooths()) {
    ctx.fillStyle = b.isSecret ? "#c084fc" : b.color;
    ctx.beginPath();
    ctx.arc(mm.x + (b.x + b.w / 2) * sx, mm.y + (b.y + b.h / 2) * sy, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // רובוטים במיני-מפה
  if (robotOutbreak.active) {
    ctx.fillStyle = "#ef4444";
    for (const r of robotOutbreak.robots) {
      ctx.beginPath();
      ctx.arc(mm.x + r.x * sx, mm.y + r.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // מסגרת המצלמה הנוכחית
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1;
  ctx.strokeRect(
    mm.x + Math.max(0, camera.x) * sx,
    mm.y + Math.max(0, camera.y) * sy,
    Math.min(mm.w, (view.vw / view.zoom) * sx),
    Math.min(mm.h, (view.vh / view.zoom) * sy)
  );

  // סימון זוהר לתחנת ליבות הכוח במיני-מפה כשמחזיקים ליבת כוח ביד!
  if (state.carriedCore) {
    const stBooth = getCoreStationBooth();
    if (stBooth) {
      const bx = mm.x + (stBooth.x + stBooth.w / 2) * sx;
      const by = mm.y + (stBooth.y + stBooth.h / 2) * sy;
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(mm.x + state.x * sx, mm.y + state.y * sy);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 6 + Math.sin(animTime * 8) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // נקודת השחקן
  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(mm.x + state.x * sx, mm.y + state.y * sy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // כותרת קטנה
  ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
  ctx.font = "bold 10px Segoe UI";
  ctx.textAlign = "right";
  ctx.fillText("🗺️ מפת העיר", mm.x + mm.w - 6, mm.y + 13);
  ctx.restore();
}

// ===== לולאת המשחק הראשית (מוגנת מפני תקיעות!) =====
let lastTs = performance.now();
function loop(ts) {
  try {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    update(dt);

    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.save();
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-camera.x, -camera.y);

    drawBackground();
    drawBooths();
    drawCoreGuideArrows();
    drawStreetPeople();
    drawRobots();
    drawPlayer();

    // טבעת עדינה מתחת לאצבע בזמן שהשחקן עוקב אחריה!
    if (pointerFollow.active && !modalOpen) {
      const fx = pointerFollow.screenX / view.zoom + camera.x;
      const fy = pointerFollow.screenY / view.zoom + camera.y;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(fx, fy, 14 + Math.sin(animTime * 8) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(56, 189, 248, 0.25)";
      ctx.beginPath();
      ctx.arc(fx, fy, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    drawMinimap();
    drawTeleportOverlay();
  } catch (err) {
    console.error("Game loop error recovered:", err);
  }

  requestAnimationFrame(loop);
}

// אתחול המשחק
spawnStreetPeople(state.zone);
resizeCanvas();
applySavedJoystickPosition();
updateCamera(true);
updateHUD();
requestAnimationFrame(loop);
