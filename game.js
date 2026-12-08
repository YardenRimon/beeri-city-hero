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
    x: 190,
    y: 310,
    facing: 1,
    hp: 4,
    maxHp: 4,
    stamina: 30,
    maxStamina: 30,
    coins: 35,
    wins: 0,
    style: null, // null | "judo" | "capoeira" | "ninja"
    unlockedMoves: [BASE_MOVE.id],
    ownedWeapons: [],
    equippedWeapon: null,
    ownedOutfits: [],
    equippedOutfit: null,
    isSecretMechanic: false,
    secretUpgrades: [],
    hpUpgrades: 0,
    staminaUpgrades: 0,
    survivedOutbreaks: 0,
    secretDoorNotified: false,
    world2Visited: false,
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
const btnEmp = document.getElementById("btn-emp");
const modalOverlay = document.getElementById("modal-overlay");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const modalClose = document.getElementById("modal-close");
const toastContainer = document.getElementById("toast-container");

// מצב ריצה בזמן אמת (לא נשמר ב-localStorage)
const keys = {};
let moveTarget = null;
let modalOpen = false;
let modalLocked = false;
let animTime = 0;
let teleportEffect = 0;
let teleportTargetZone = null;
let nearTarget = null;
let activeMinigameCleanup = null;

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

// דוכנים ומבנים בכל אזור (עם שלטים מלאים בעברית!)
const ZONES = {
  starter: {
    name: "השכונה השקטה",
    booths: [
      {
        id: "teleport_to_city",
        x: 700,
        y: 235,
        w: 150,
        h: 120,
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
    booths: [
      {
        id: "dojo",
        x: 75,
        y: 78,
        w: 175,
        h: 102,
        emoji: "🥋",
        signTitle: "דוכן אמנויות לחימה",
        signSub: "בחירת סגנון ומהלכים",
        color: "#2563eb",
        canClose: true
      },
      {
        id: "gear_shop",
        x: 295,
        y: 78,
        w: 185,
        h: 102,
        emoji: "⚔️",
        signTitle: "דוכן נשקים ותלבושות",
        signSub: "חרבות יסודות, גרזן ותלבושות",
        color: "#9333ea",
        canClose: true
      },
      {
        id: "training",
        x: 525,
        y: 78,
        w: 175,
        h: 102,
        emoji: "💪",
        signTitle: "דוכן אימונים ושדרוגים",
        signSub: "שדרוג חיים, סיבולת וריפוי",
        color: "#16a34a",
        canClose: true
      },
      {
        id: "broadcast_board",
        x: 745,
        y: 78,
        w: 160,
        h: 102,
        emoji: "📡",
        signTitle: "לוח משדרים ושמועות",
        signSub: "חדשות העיר ורמזים",
        color: "#0284c7",
        canClose: false
      },
      {
        id: "dance_comp",
        x: 95,
        y: 418,
        w: 185,
        h: 102,
        emoji: "💃",
        signTitle: "במת תחרות ריקודים",
        signSub: "מקום ראשון: 100 ₪!",
        color: "#db2777",
        canClose: true
      },
      {
        id: "trivia_comp",
        x: 335,
        y: 418,
        w: 185,
        h: 102,
        emoji: "🧠",
        signTitle: "במת תחרות חוכמה",
        signSub: "חידון פרסים ודירוג",
        color: "#0891b2",
        canClose: true
      },
      {
        id: "arena",
        x: 575,
        y: 418,
        w: 185,
        h: 102,
        emoji: "🏟️",
        signTitle: "זירת הקרבות",
        signSub: "קרבות נגד לוחמי העיר",
        color: "#dc2626",
        canClose: true
      },
      {
        id: "secret_mechanic",
        x: 825,
        y: 448,
        w: 112,
        h: 92,
        emoji: "🔧",
        signTitle: "מכונאי סודי",
        signSub: "שדרוגים נסתרים",
        color: "#6b21a8",
        isSecret: true,
        canClose: false
      },
      {
        id: "secret_door",
        x: 425,
        y: 12,
        w: 115,
        h: 54,
        emoji: "🚪",
        signTitle: "דלת סתרים",
        signSub: "לעולם הבא!",
        color: "#f59e0b",
        isSecretDoor: true,
        canClose: false
      }
    ]
  },

  world2: {
    name: "עיר העתיד (העולם הבא!)",
    booths: [
      {
        id: "back_to_world1",
        x: 78,
        y: 78,
        w: 170,
        h: 98,
        emoji: "🌀",
        signTitle: "שער חזרה",
        signSub: "חזרה לעיר הגיבורים",
        color: "#06b6d4",
        isPortal: true,
        canClose: false
      },
      {
        id: "gear_shop",
        x: 300,
        y: 78,
        w: 190,
        h: 98,
        emoji: "⚔️",
        signTitle: "דוכן נשקים ותלבושות",
        signSub: "חרבות אש/קרח/מים/לבה",
        color: "#9333ea",
        canClose: true
      },
      {
        id: "training",
        x: 535,
        y: 78,
        w: 180,
        h: 98,
        emoji: "💪",
        signTitle: "מרכז שדרוג עתידני",
        signSub: "שדרוג חיים וסיבולת",
        color: "#16a34a",
        canClose: true
      },
      {
        id: "dojo",
        x: 755,
        y: 78,
        w: 165,
        h: 98,
        emoji: "🥋",
        signTitle: "דוג'ו העל",
        signSub: "מהלכים מתקדמים",
        color: "#2563eb",
        canClose: true
      },
      {
        id: "arena",
        x: 205,
        y: 422,
        w: 215,
        h: 102,
        emoji: "👑",
        signTitle: "זירת האלופים (עולם 2)",
        signSub: "קרבות בוס ופרסי ענק",
        color: "#dc2626",
        canClose: true
      },
      {
        id: "dance_comp",
        x: 475,
        y: 422,
        w: 195,
        h: 102,
        emoji: "💃",
        signTitle: "במת ריקוד עתידנית",
        signSub: "מקום ראשון: 100 ₪!",
        color: "#db2777",
        canClose: true
      },
      {
        id: "secret_mechanic",
        x: 822,
        y: 446,
        w: 115,
        h: 92,
        emoji: "🔧",
        signTitle: "מכונאי סודי בכיר",
        signSub: "שדרוגים נדירים",
        color: "#7e22ce",
        isSecret: true,
        canClose: false
      }
    ]
  }
};

// יצירת המון תושבים ברחוב שניתן לדבר איתם או להזמין אותם לקרב!
function spawnStreetPeople(zoneName) {
  if (zoneName === "starter") {
    streetPeople = [
      {
        id: "neighbor_1",
        name: "שכן ידידותי",
        emoji: "🙂",
        x: 360,
        y: 250,
        vx: 0.35,
        vy: 0,
        minX: 280,
        maxX: 460,
        color: "#38bdf8",
        fighter: false,
        quote: "היי! היכנס לשער השיגור מימין כדי להגיע לעיר הגיבורים!"
      }
    ];
    return;
  }

  const isW2 = zoneName === "world2";
  // רוב הדמויות ברחוב הן שחקנים מחוברים (ועוד מעט מאוד תושבים שאינם שחקנים!)
  const templates = isW2
    ? [
        { name: "שחקן: ליאור_77", emoji: "🥷", hp: 110, reward: 105, dmg: 1, color: "#a855f7", fighter: true, isPlayer: true },
        { name: "שחקן: אופק_פרו", emoji: "🥋", hp: 120, reward: 115, dmg: 1, color: "#38bdf8", fighter: true, isPlayer: true },
        { name: "שחקן: שירה_X", emoji: "🤸", hp: 95, reward: 90, dmg: 1, color: "#facc15", fighter: true, isPlayer: true },
        { name: "שחקן: אלון_99", emoji: "🥷", hp: 105, reward: 100, dmg: 1, color: "#22d3ee", fighter: true, isPlayer: true },
        { name: "שחקן: מאסטר_רום", emoji: "🦾", hp: 140, reward: 145, dmg: 2, color: "#f97316", fighter: true, isPlayer: true },
        { name: "תושב עיר (לא שחקן)", emoji: "🙂", hp: 55, reward: 45, dmg: 1, color: "#94a3b8", fighter: true, isPlayer: false }
      ]
    : [
        { name: "שחקן: אדם_10", emoji: "🥋", hp: 55, reward: 45, dmg: 1, color: "#38bdf8", fighter: true, isPlayer: true },
        { name: "שחקן: דנה_ריקוד", emoji: "🤸", hp: 50, reward: 42, dmg: 1, color: "#f472b6", fighter: true, isPlayer: true },
        { name: "שחקן: רועי_נינג'ה", emoji: "🥷", hp: 65, reward: 58, dmg: 1, color: "#a855f7", fighter: true, isPlayer: true },
        { name: "שחקן: תומר_ג'ודו", emoji: "🥋", hp: 72, reward: 65, dmg: 1, color: "#e2e8f0", fighter: true, isPlayer: true },
        { name: "שחקן: עידו_קפוארה", emoji: "🤸", hp: 68, reward: 60, dmg: 1, color: "#facc15", fighter: true, isPlayer: true },
        { name: "שחקן: יעל_כוכב", emoji: "🥷", hp: 60, reward: 52, dmg: 1, color: "#2dd4bf", fighter: true, isPlayer: true },
        { name: "שחקן: נועם_גיבור", emoji: "🥊", hp: 48, reward: 40, dmg: 1, color: "#fb923c", fighter: true, isPlayer: true },
        { name: "תושב עיר (לא שחקן)", emoji: "🙂", hp: 38, reward: 30, dmg: 1, color: "#94a3b8", fighter: true, isPlayer: false },
        { name: "תושבת עיר (לא שחקן)", emoji: "🧢", hp: 40, reward: 32, dmg: 1, color: "#64748b", fighter: true, isPlayer: false }
      ];

  streetPeople = templates.map((t, i) => {
    const laneY = 225 + (i % 3) * 62 + (Math.random() * 14 - 7);
    const startX = 120 + ((i * 103) % 720);
    const speed = 0.45 + (i % 4) * 0.16;
    return {
      id: "npc_" + i,
      name: t.name,
      emoji: t.emoji,
      x: startX,
      y: laneY,
      vx: i % 2 === 0 ? speed : -speed,
      vy: 0,
      minX: 70,
      maxX: 880,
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

// ===== שמירה וטעינה (נשמר אוטומטית כל עוד חיים, ומתאפס לגמרי אם מתים!) =====
function saveGame() {
  if (state.hp <= 0) return; // אם מתנו — לא שומרים מצב מת
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {}
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.hp > 0) {
        return Object.assign(createInitialState(), parsed);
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
  if (state.hp > 0) saveGame();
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
  let speed = 3.6;
  if (state.secretUpgrades.includes("turbo_boots")) speed += 1.4;
  const w = getEquippedWeaponObj();
  if (w && w.bonusSpeed) speed += w.bonusSpeed;
  return speed;
}

function getPlayerMoves() {
  const list = [BASE_MOVE];
  if (state.style && FIGHTING_STYLES[state.style]) {
    FIGHTING_STYLES[state.style].moves.forEach((m) => {
      if (state.unlockedMoves.includes(m.id)) list.push(m);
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
    chips.push(`<span class="inv-chip${weaponObj ? " highlight" : ""}">⚔️ נשק: ${weaponObj ? `${weaponObj.emoji} ${weaponObj.name}` : "ללא"}</span>`);
    chips.push(`<span class="inv-chip${outfitObj ? " highlight" : ""}">👕 תלבושת: ${outfitObj ? `${outfitObj.emoji} ${outfitObj.name}` : "רגילה"}</span>`);
    chips.push(`<span class="inv-chip">💥 ${movesCount} ${movesCount === 1 ? "מהלך" : "מהלכים"}</span>`);
    if (state.ownedWeapons.length > 1) {
      chips.push(`<span class="inv-chip">🗡️ ${state.ownedWeapons.length} נשקים</span>`);
    }
    if (state.secretUpgrades.length > 0) {
      const secretNames = state.secretUpgrades
        .map((id) => {
          const u = SECRET_MECHANIC_UPGRADES.find((x) => x.id === id);
          return u ? `${u.emoji} ${u.name}` : "";
        })
        .filter(Boolean);
      chips.push(`<span class="inv-chip secret">🔧 ${secretNames.join(" • ")}</span>`);
    }
    hudInventory.innerHTML = chips.join("");
  }

  const z = ZONES[state.zone];
  zoneBanner.textContent = z.name;

  // הנחיה חיה למעלה
  if (state.zone === "starter") {
    questHint.textContent = "היכנס לשער השיגור הזוהר כדי להשתגר לעיר הגיבורים!";
  } else if (robotOutbreak.active) {
    questHint.textContent = "🚨 ברח מהרובוטים! כל הדוכנים סגורים עד שהם הולכים!";
  } else if (!state.style) {
    questHint.textContent = "לך לדוכן אמנויות הלחימה ובחר סגנון: ג'ודו, קפוארה או נינג'ה!";
  } else if (state.zone === "city" && !isSecretDoorUnlocked()) {
    questHint.textContent = `התקדם בעיר! ניצחונות לפתיחת דלת הסתרים לעולם הבא: ${state.wins} / 3`;
  } else if (state.zone === "city" && !state.world2Visited) {
    questHint.textContent = "🚪 דלת הסתרים נפתחה למעלה במרכז! עבר בה לעולם הבא!";
  } else {
    questHint.textContent = "הסתובב ברחובות, הילחם בתושבים, התחרה בתחרויות וחפש את המכונאי הסודי!";
  }

  // כפתור משדר השיבוש למכונאי סודי בזמן התפרצות
  if (robotOutbreak.active && state.secretUpgrades.includes("emp_transmitter")) {
    btnEmp.classList.remove("hidden");
  } else {
    btnEmp.classList.add("hidden");
  }

  saveGame();
}

// ===== טיפול באיבוד חיים + מוות שמאפס את המשחק =====
function losePlayerHearts(amount, reasonText) {
  state.hp = Math.max(0, state.hp - amount);
  SoundFX.hit();
  updateHUD();

  if (state.hp <= 0) {
    triggerPermadeathGameOver(reasonText);
    return true;
  }
  return false;
}

function triggerPermadeathGameOver(reasonText) {
  SoundFX.lose();
  robotOutbreak.active = false;
  robotOutbreak.robots = [];
  robotAlert.classList.add("hidden");
  broadcastBar.classList.remove("alert-mode");

  try {
    localStorage.removeItem(SAVE_KEY);
  } catch (e) {}

  modalLocked = true;
  openModal("💀 נגמרו לך כל החיים!", `
    <div class="intro-box" style="border-color:#ef4444; background:rgba(220,38,38,0.18); text-align:center;">
      <div style="font-size:52px; margin-bottom:8px;">💔</div>
      <div style="font-size:20px; font-weight:900; margin-bottom:6px;">${reasonText}</div>
      <div>ברגע שכל החיים שלך יורדים לאפס — המשחק מתחיל מחדש!</div>
      <div style="margin-top:8px; color:#fde047;">טיפ: בפעם הבאה שדרג חיים בדוכן האימונים או ברח מהרובוטים!</div>
    </div>
    <button class="action-btn red" id="btn-restart-dead">🔄 התחל משחק חדש מההתחלה</button>
  `);
  document.getElementById("modal-close").classList.add("hidden");
  document.getElementById("btn-restart-dead").onclick = () => {
    document.getElementById("modal-close").classList.remove("hidden");
    modalLocked = false;
    clearSaveAndRestart();
  };
}

// ===== התפרצות רובוטים בעיר =====
function startRobotOutbreak() {
  if (state.zone === "starter" || modalOpen || robotOutbreak.active) return;

  robotOutbreak.active = true;
  robotOutbreak.timer = 14;
  robotOutbreak.shieldUsedThisWave = false;
  robotOutbreak.invulnTimer = 1.2;
  robotOutbreak.robots = [];

  const count = state.zone === "world2" ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    robotOutbreak.robots.push({
      x: fromLeft ? 40 : CANVAS_W - 40,
      y: 200 + i * 75,
      speed: (state.zone === "world2" ? 2.15 : 1.75) + i * 0.12
    });
  }

  SoundFX.siren();
  robotAlert.classList.remove("hidden");
  robotTimerEl.textContent = Math.ceil(robotOutbreak.timer);
  setBroadcast("🚨 משדר חירום", "התפרצות רובוטים בעיר! כל בעלי החנויות סגרו את הדוכנים — התחמק מהרובוטים!", true);
  showToast("🚨 רובוטים פרצו לעיר! החנויות נסגרו!");
  updateHUD();
}

function endRobotOutbreak(usedEmp = false) {
  robotOutbreak.active = false;
  robotOutbreak.robots = [];
  robotOutbreak.nextIn = 38 + Math.random() * 18;
  robotAlert.classList.add("hidden");
  state.survivedOutbreaks += 1;

  const bonus = usedEmp ? 35 : 25;
  state.coins += bonus;
  SoundFX.win();
  setBroadcast(
    "📡 משדר העיר",
    usedEmp
      ? `משדר השיבוש סילק את כל הרובוטים! הדוכנים נפתחו מחדש (+${bonus} ₪)!`
      : `הרובוטים עזבו את העיר! בעלי החנויות פתחו שוב את הדוכנים (+${bonus} ₪ בונוס הישרדות)!`,
    false
  );
  showToast(`✅ שרדת את הרובוטים! קיבלת ${bonus} ₪`);
  updateHUD();
}

btnEmp.addEventListener("click", () => {
  if (!robotOutbreak.active) return;
  SoundFX.emp();
  endRobotOutbreak(true);
});

// ===== מערכת חלונות (Modals) =====
function openModal(title, htmlContent) {
  modalOpen = true;
  moveTarget = null;
  modalTitle.textContent = title;
  modalBody.innerHTML = htmlContent;
  modalOverlay.classList.remove("hidden");
  interactBtn.classList.add("hidden");
}

function closeModal(force = false) {
  if (modalLocked && !force) return;
  if (activeMinigameCleanup) {
    activeMinigameCleanup();
    activeMinigameCleanup = null;
  }
  modalOpen = false;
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
    case "secret_door":
      if (isSecretDoorUnlocked()) {
        state.world2Visited = true;
        beginTeleport("world2", "🌟 עברת בדלת הסתרים אל העולם הבא — עיר העתיד!");
      }
      break;
    case "back_to_world1":
      beginTeleport("city", "חזרת לעיר הגיבורים!");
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
      openSecretMechanicModal();
      break;
    case "broadcast_board":
      openBroadcastsModal();
      break;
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
  const moveCards = styleObj.moves
    .map((m) => {
      const owned = state.unlockedMoves.includes(m.id);
      const canBuy = state.coins >= m.price;
      return `
        <div class="game-card ${owned ? "owned" : ""}">
          <div class="card-emoji">${m.emoji}</div>
          <div class="card-title">${m.name}</div>
          <div class="card-desc">${m.desc}</div>
          <div class="card-meta">
            <span class="badge">💥 נזק: ${m.damage}</span>
            <span class="badge">⚡ סיבולת: ${m.staminaCost}</span>
          </div>
          ${
            owned
              ? `<button class="action-btn green" disabled>✅ נרכש ומוכן לקרב</button>`
              : `<button class="action-btn orange" data-buy-move="${m.id}" ${canBuy ? "" : "disabled"}>💵 קנה ב-${m.price} ₪</button>`
          }
        </div>
      `;
    })
    .join("");

  openModal(`${styleObj.emoji} חנות מהלכי ${styleObj.shortName}`, `
    <div class="intro-box">
      אתה <strong>${styleObj.name}</strong>! כאן קונים את כל המהלכים של ${styleObj.shortName}.
      כסף זמין: <strong>${state.coins} ₪</strong>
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
      showToast(`✨ למדת מהלך חדש: ${m.name}!`);
      updateHUD();
      openDojoModal();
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

// ===== 5. מכונאי סודי (שדרוגים סודיים + הפיכת השחקן למכונאי סודי!) =====
function openSecretMechanicModal() {
  const becomeCost = 100;
  const discount = state.isSecretMechanic ? 0.8 : 1;

  const cards = SECRET_UPGRADES.map((u) => {
    const owned = state.secretUpgrades.includes(u.id);
    const price = Math.round(u.price * discount);
    const locked = u.mechanicOnly && !state.isSecretMechanic;
    const canBuy = !locked && state.coins >= price;

    return `
      <div class="game-card ${owned ? "owned" : ""}">
        <div class="card-emoji">${u.emoji}</div>
        <div class="card-title">${u.name}</div>
        <div class="card-desc">${u.desc}</div>
        ${
          owned
            ? `<button class="action-btn green" disabled>✅ מותקן ופועל</button>`
            : locked
            ? `<button class="action-btn" disabled>🔒 רק למכונאים סודיים</button>`
            : `<button class="action-btn purple" data-buy-secret="${u.id}" ${canBuy ? "" : "disabled"}>💵 בקש שדרוג (${price} ₪)</button>`
        }
      </div>
    `;
  }).join("");

  const mechanicBanner = state.isSecretMechanic
    ? `<div class="intro-box secret">🔧 <strong>אתה כבר מכונאי סודי!</strong> יש לך 20% הנחה על כל השדרוגים וגישה למשדר השיבוש נגד רובוטים!</div>`
    : `<div class="intro-box secret">
        🔧 <strong>ששש... מצאת את המכונאי הסודי!</strong> יש ממש מעט כמונו בעיר.
        אפשר לבקש ממני שדרוגים מיוחדים בכסף — וגם <strong>להפוך בעצמך למכונאי סודי</strong>!
        <div style="margin-top:10px;">
          <button class="action-btn purple" id="btn-become-mech" ${state.coins >= becomeCost ? "" : "disabled"}>
            🔧 הפוך למכונאי סודי (${becomeCost} ₪)
          </button>
        </div>
      </div>`;

  openModal("🔧 המכונאי הסודי", `
    ${mechanicBanner}
    <div style="font-size:14px; font-weight:700;">כסף זמין: ${state.coins} ₪</div>
    <div class="card-grid">${cards}</div>
  `);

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
      openSecretMechanicModal();
    };
  }

  modalBody.querySelectorAll("[data-buy-secret]").forEach((btn) => {
    btn.onclick = () => {
      const u = SECRET_UPGRADES.find((x) => x.id === btn.getAttribute("data-buy-secret"));
      if (!u) return;
      const price = Math.round(u.price * discount);
      if (state.coins < price) return;
      state.coins -= price;
      state.secretUpgrades.push(u.id);
      if (u.id === "cyber_core") {
        state.maxHp += 2;
        state.hp = state.maxHp;
        state.maxStamina += 15;
        state.stamina = getEffectiveMaxStamina();
      }
      SoundFX.coin();
      showToast(`${u.emoji} קיבלת שדרוג סודי: ${u.name}!`);
      updateHUD();
      openSecretMechanicModal();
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

// ===== 9. זירת הקרבות + מנוע הקרב (כולל חרבות אש/קרח/מים/לבה!) =====
function openArenaMenu() {
  const cards = OPPONENTS.map(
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

  openModal("🏟️ זירת הקרבות", `
    <div class="intro-box">
      בחר יריב לקרב! זכור: אם כל החיים שלך יורדים לאפס — המשחק מתחיל מחדש!
      <br/>החיים שלך: <strong>${state.hp} / ${state.maxHp} ❤️</strong> | סיבולת: <strong>${state.stamina} / ${getEffectiveMaxStamina()} ⚡</strong>
    </div>
    <div class="card-grid">${cards}</div>
  `);

  modalBody.querySelectorAll("[data-fight]").forEach((btn) => {
    btn.onclick = () => {
      const op = OPPONENTS.find((x) => x.id === btn.getAttribute("data-fight"));
      if (op) startBattle(op);
    };
  });
}

function startBattle(opponent) {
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
    const wBonus = weapon ? weapon.bonusDmg : 0;

    const movesHtml = moves
      .map((m) => {
        const disabled = busy || state.stamina < m.staminaCost;
        return `
          <button class="move-btn" data-use-move="${m.id}" ${disabled ? "disabled" : ""}>
            <span class="move-name">${m.emoji} ${m.name}</span>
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
            <span class="move-stats">⚡ מחזיר +16 סיבולת</span>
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
      state.stamina = Math.min(maxStam, state.stamina + 16);
      SoundFX.click();
      logText = "לקחת נשימה עמוקה והחזרת +16 סיבולת! ⚡";
      renderBattle("attack", "");
    } else {
      state.stamina = Math.max(0, state.stamina - move.staminaCost);
      let dmg = move.damage + (weapon ? weapon.bonusDmg : 0);
      let extraMsg = "";

      if (move.effect === "crit" && Math.random() < 0.42) {
        dmg = Math.round(dmg * 1.45);
        extraMsg += " מכה קריטית! 🔥";
        SoundFX.crit();
      } else {
        SoundFX.hit();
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
        state.coins += opponent.reward;
        state.wins += 1;
        state.stamina = getEffectiveMaxStamina();
        SoundFX.win();

        let unlockedDoorMsg = "";
        if (isSecretDoorUnlocked() && !state.secretDoorNotified) {
          state.secretDoorNotified = true;
          unlockedDoorMsg = `<div style="margin-top:8px; color:#38bdf8; font-weight:900;">🚪 התקדמת מספיק! דלת סתרים לעולם הבא נפתחה בצפון העיר!</div>`;
          setBroadcast("🌟 משדר מיוחד", "דלת סתרים נפתחה בצפון עיר הגיבורים! אפשר לעבור בה לעולם הבא!", false);
        } else {
          setBroadcast("🏆 משדר העיר", `ניצחון מרשים! השחקן ניצח את ${opponent.name} וזכה ב-${opponent.reward} ₪!`, false);
        }

        updateHUD();
        modalBody.innerHTML = `
          <div class="battle-stage" style="text-align:center;">
            <div style="font-size:62px;">🏆</div>
            <h3 style="margin:0; font-size:26px;">ניצחת את ${opponent.name}!</h3>
            <div style="font-size:22px; color:#facc15; font-weight:900;">קיבלת ${opponent.reward} ₪!</div>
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

// ===== 10. תיק ציוד ומהלכים =====
function openBagModal() {
  const moves = getPlayerMoves();
  const w = getEquippedWeaponObj();
  const o = OUTFITS.find((x) => x.id === state.equippedOutfit);

  openModal("🎒 הציוד והמהלכים שלי", `
    <div class="intro-box">
      <strong>סגנון:</strong> ${state.style ? FIGHTING_STYLES[state.style].name : "בן אדם רגיל"} |
      <strong>נשק מצויד:</strong> ${w ? `${w.emoji} ${w.name} (+${w.bonusDmg} נזק)` : "ללא"} |
      <strong>תלבושת:</strong> ${o ? `${o.emoji} ${o.name}` : "רגילה"} |
      <strong>מכונאי סודי:</strong> ${state.isSecretMechanic ? "כן 🔧" : "עדיין לא"}
    </div>
    <div class="section-heading">⚡ המהלכים שלך (${moves.length})</div>
    <div class="card-grid">
      ${moves
        .map(
          (m) => `
          <div class="game-card owned">
            <div class="card-emoji">${m.emoji}</div>
            <div class="card-title">${m.name}</div>
            <div class="card-desc">${m.desc}</div>
            <div class="card-meta">
              <span class="badge">💥 ${m.damage} נזק</span>
              <span class="badge">⚡ ${m.staminaCost} סיבולת</span>
            </div>
          </div>
        `
        )
        .join("")}
    </div>
  `);
}

// ===== כפתורי ה-HUD =====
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

// ===== התאמת קנבס למסך מלא =====
const view = {
  vw: window.innerWidth,
  vh: window.innerHeight,
  dpr: window.devicePixelRatio || 1,
  scale: 1,
  offsetX: 0,
  offsetY: 0
};

function resizeCanvas() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  view.vw = vw;
  view.vh = vh;
  view.dpr = dpr;

  canvas.width = Math.max(1, Math.floor(vw * dpr));
  canvas.height = Math.max(1, Math.floor(vh * dpr));

  // מרווח עליון חכם כדי שכל הדוכנים והשלטים יישארו גלויים מתחת ללוח שבפינה
  const hudRect = hudEl ? hudEl.getBoundingClientRect() : null;
  const topSafe = hudRect ? Math.min(138, Math.max(76, hudRect.height + 16)) : 96;
  const bottomSafe = 30;
  const sideSafe = 12;

  const availW = Math.max(320, vw - sideSafe * 2);
  const availH = Math.max(240, vh - topSafe - bottomSafe);
  view.scale = Math.min(availW / CANVAS_W, availH / CANVAS_H);
  view.offsetX = (vw - CANVAS_W * view.scale) / 2;
  view.offsetY = topSafe + (availH - CANVAS_H * view.scale) / 2;
}

window.addEventListener("resize", resizeCanvas);
document.addEventListener("fullscreenchange", () => {
  if (btnFullscreen) btnFullscreen.textContent = document.fullscreenElement ? "🗗" : "⛶";
  resizeCanvas();
});

interactBtn.addEventListener("click", () => handleInteraction(nearTarget));

// ===== קלט מקלדת ועכבר =====
window.addEventListener("keydown", (e) => {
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

canvas.addEventListener("click", (e) => {
  if (modalOpen) return;
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;
  const cx = (sx - view.offsetX) / view.scale;
  const cy = (sy - view.offsetY) / view.scale;

  // בדיקת לחיצה על דוכן
  const booths = getVisibleBooths();
  for (const b of booths) {
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y - 26 && cy <= b.y + b.h) {
      const dist = Math.hypot(state.x - (b.x + b.w / 2), state.y - (b.y + b.h / 2));
      if (dist < 145) {
        handleInteraction({ isNpc: false, booth: b });
      } else {
        moveTarget = { x: b.x + b.w / 2, y: b.y + b.h / 2, autoOpen: { isNpc: false, booth: b } };
      }
      return;
    }
  }

  // בדיקת לחיצה על איש ברחוב
  for (const npc of streetPeople) {
    if (Math.hypot(cx - npc.x, cy - npc.y) < 32) {
      const dist = Math.hypot(state.x - npc.x, state.y - npc.y);
      if (dist < 95) {
        handleInteraction({ isNpc: true, npc });
      } else {
        moveTarget = { x: npc.x, y: npc.y, autoOpen: { isNpc: true, npc } };
      }
      return;
    }
  }

  moveTarget = { x: cx, y: cy, autoOpen: null };
});

function getVisibleBooths() {
  const z = ZONES[state.zone];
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
      state.x = CANVAS_W / 2;
      state.y = 300;
      spawnStreetPeople(state.zone);
      showToast(teleportTargetZone.text);
      setBroadcast("📡 משדר העיר", teleportTargetZone.text, false);
      teleportTargetZone = null;
      updateHUD();
    }
    if (teleportEffect < 0) teleportEffect = 0;
    return;
  }

  if (modalOpen) return;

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

  // תנועת השחקן
  const speed = getPlayerMoveSpeed();
  let dx = 0;
  let dy = 0;
  if (keys["arrowleft"] || keys["a"] || keys["ש"]) dx -= 1;
  if (keys["arrowright"] || keys["d"] || keys["ג"]) dx += 1;
  if (keys["arrowup"] || keys["w"] || keys["'"]) dy -= 1;
  if (keys["arrowdown"] || keys["s"] || keys["ד"]) dy += 1;

  if (dx !== 0 || dy !== 0) {
    moveTarget = null;
    const len = Math.hypot(dx, dy);
    state.x += (dx / len) * speed;
    state.y += (dy / len) * speed;
    if (dx !== 0) state.facing = dx > 0 ? 1 : -1;
  } else if (moveTarget) {
    const mdx = moveTarget.x - state.x;
    const mdy = moveTarget.y - state.y;
    const dist = Math.hypot(mdx, mdy);
    if (dist < 14) {
      const auto = moveTarget.autoOpen;
      moveTarget = null;
      if (auto) handleInteraction(auto);
    } else {
      state.x += (mdx / dist) * speed;
      state.y += (mdy / dist) * speed;
      if (Math.abs(mdx) > 1) state.facing = mdx > 0 ? 1 : -1;
    }
  }

  state.x = Math.max(36, Math.min(CANVAS_W - 36, state.x));
  state.y = Math.max(52, Math.min(CANVAS_H - 36, state.y));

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
    npc.x += npc.vx;
    if (npc.x < npc.minX || npc.x > npc.maxX) npc.vx *= -1;
  }

  // ניהול התפרצות רובוטים בעיר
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

      for (const r of robotOutbreak.robots) {
        const rx = state.x - r.x;
        const ry = state.y - r.y;
        const d = Math.hypot(rx, ry) || 1;
        r.x += (rx / d) * r.speed;
        r.y += (ry / d) * r.speed;

        if (d < 32 && robotOutbreak.invulnTimer <= 0) {
          robotOutbreak.invulnTimer = 1.6;
          if (state.secretUpgrades.includes("robot_shield") && !robotOutbreak.shieldUsedThisWave) {
            robotOutbreak.shieldUsedThisWave = true;
            SoundFX.click();
            showToast("🛡️ מגן הרובוטים חסם את הפגיעה!");
          } else {
            showToast("🤖 רובוט פגע בך! -1 חיים!");
            const died = losePlayerHearts(1, "רובוטים תפסו אותך בעיר ונגמרו לך כל החיים!");
            if (died) return;
          }
        }
      }

      if (robotOutbreak.timer <= 0) {
        endRobotOutbreak(false);
      }
    }
  }

  // בדיקת קרבה לדוכנים ואנשים ברחוב
  nearTarget = null;
  let bestDist = 115;

  for (const b of getVisibleBooths()) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const d = Math.hypot(state.x - cx, state.y - cy);
    if (d < bestDist) {
      bestDist = d;
      nearTarget = { isNpc: false, booth: b };
    }
  }

  if (!nearTarget) {
    let npcBest = 65;
    for (const npc of streetPeople) {
      const d = Math.hypot(state.x - npc.x, state.y - npc.y);
      if (d < npcBest) {
        npcBest = d;
        nearTarget = { isNpc: true, npc };
      }
    }
  }

  if (nearTarget) {
    interactBtn.classList.remove("hidden");
    if (nearTarget.isNpc) {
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

function drawBackground() {
  // מילוי רקע רציף מקצה לקצה של כל המסך בלי שוליים שחורים
  const minX = -view.offsetX / view.scale;
  const minY = -view.offsetY / view.scale;
  const fullW = view.vw / view.scale;
  const fullH = view.vh / view.scale;

  if (state.zone === "starter") {
    // שכונה ירוקה ונעימה על כל המסך
    ctx.fillStyle = "#166534";
    ctx.fillRect(minX, minY, fullW, fullH);

    // שביל אבן רציף מקצה המסך השמאלי ועד שער השיגור
    ctx.fillStyle = "#475569";
    ctx.fillRect(minX, 240, fullW, 130);
    ctx.strokeStyle = "#facc15";
    ctx.setLineDash([22, 16]);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(minX, 305);
    ctx.lineTo(740, 305);
    ctx.stroke();
    ctx.setLineDash([]);

    // בתים חמודים ברקע
    const houses = [
      { x: 90, y: 70, c: "#b45309", roof: "#7c2d12", label: "הבית שלך" },
      { x: 310, y: 70, c: "#1d4ed8", roof: "#1e3a8a", label: "בית השכן" },
      { x: 160, y: 425, c: "#0f766e", roof: "#134e4a", label: "פארק השכונה" }
    ];
    houses.forEach((h) => {
      ctx.fillStyle = h.c;
      drawRoundedRect(h.x, h.y + 30, 145, 95, 10);
      ctx.fill();
      ctx.fillStyle = h.roof;
      ctx.beginPath();
      ctx.moveTo(h.x - 10, h.y + 35);
      ctx.lineTo(h.x + 72, h.y - 5);
      ctx.lineTo(h.x + 155, h.y + 35);
      ctx.closePath();
      ctx.fill();
      // שלט קטן בעברית
      ctx.fillStyle = "rgba(15,23,42,0.85)";
      drawRoundedRect(h.x + 12, h.y + 88, 120, 24, 8);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(h.label, h.x + 72, h.y + 105);
    });
    return;
  }

  const isW2 = state.zone === "world2";
  // רקע העיר על כל המסך (עולם 1 או עולם 2 העתידני)
  ctx.fillStyle = isW2 ? "#0f172a" : "#1e293b";
  ctx.fillRect(minX, minY, fullW, fullH);

  // רחוב ראשי ומדרכות נמשכים מקצה לקצה
  ctx.fillStyle = isW2 ? "#1e1b4b" : "#334155";
  ctx.fillRect(minX, 196, fullW, 204);

  // קווי כביש
  ctx.strokeStyle = isW2 ? "#38bdf8" : "#facc15";
  ctx.setLineDash([24, 18]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(minX, 298);
  ctx.lineTo(minX + fullW, 298);
  ctx.stroke();
  ctx.setLineDash([]);

  // כיכר מרכזית יפה
  ctx.fillStyle = isW2 ? "rgba(56, 189, 248, 0.14)" : "rgba(148, 163, 184, 0.16)";
  ctx.beginPath();
  ctx.arc(CANVAS_W / 2, 298, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = isW2 ? "#38bdf8" : "rgba(250, 204, 21, 0.45)";
  ctx.lineWidth = 3;
  ctx.stroke();

  // שלט רחוב במרכז הכיכר
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  drawRoundedRect(CANVAS_W / 2 - 78, 283, 156, 30, 10);
  ctx.fill();
  ctx.fillStyle = isW2 ? "#7dd3fc" : "#fef08a";
  ctx.font = "bold 14px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText(isW2 ? "כיכר עיר העתיד" : "כיכר עיר הגיבורים", CANVAS_W / 2, 303);

  // פינה סודית חשוכה למכונאי הסודי
  ctx.fillStyle = "rgba(3, 7, 18, 0.62)";
  drawRoundedRect(810, 420, 140, 140, 16);
  ctx.fill();

  // עצים / עמודי ניאון דקורטיביים
  const spots = [
    [35, 115], [35, 470], [932, 115], [270, 208], [710, 208], [295, 390]
  ];
  spots.forEach(([tx, ty]) => {
    ctx.fillStyle = isW2 ? "#06b6d4" : "#15803d";
    ctx.beginPath();
    ctx.arc(tx, ty, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isW2 ? "#67e8f9" : "#22c55e";
    ctx.beginPath();
    ctx.arc(tx - 3, ty - 4, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  // הבהוב אדום עדין על כל המסך בזמן התפרצות רובוטים
  if (robotOutbreak.active) {
    const pulse = 0.08 + Math.sin(animTime * 9) * 0.06;
    ctx.fillStyle = `rgba(220, 38, 38, ${pulse})`;
    ctx.fillRect(minX, minY, fullW, fullH);
  }
}

function drawBooths() {
  const booths = getVisibleBooths();
  for (const b of booths) {
    const isNear = nearTarget && !nearTarget.isNpc && nearTarget.booth.id === b.id;
    const isClosed = robotOutbreak.active && b.canClose;

    if (b.isPortal) {
      // שער שיגור מסתובב
      const cx = b.x + b.w / 2;
      const cy = b.y + b.h / 2;
      for (let i = 3; i >= 1; i--) {
        ctx.beginPath();
        ctx.arc(cx, cy, 18 + i * 13 + Math.sin(animTime * 4 + i) * 3, 0, Math.PI * 2);
        ctx.fillStyle = i === 1 ? "#ecfeff" : i === 2 ? "rgba(56,189,248,0.5)" : "rgba(168,85,247,0.3)";
        ctx.fill();
      }
      ctx.font = "34px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText(b.emoji, cx, cy + 12);
    } else if (b.isSecretDoor) {
      // דלת סתרים זוהרת לעולם הבא!
      ctx.save();
      ctx.shadowColor = "#facc15";
      ctx.shadowBlur = 18 + Math.sin(animTime * 5) * 6;
      ctx.fillStyle = "#78350f";
      drawRoundedRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      ctx.font = "26px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("🚪", b.x + b.w / 2, b.y + 34);
    } else {
      // גוף הדוכן
      ctx.save();
      if (isNear && !isClosed) {
        ctx.shadowColor = "#facc15";
        ctx.shadowBlur = 16;
      }
      ctx.fillStyle = isClosed ? "#334155" : b.isSecret ? "#3b0764" : "#1e293b";
      drawRoundedRect(b.x, b.y, b.w, b.h, 14);
      ctx.fill();
      ctx.lineWidth = isNear ? 3 : 2;
      ctx.strokeStyle = isClosed ? "#ef4444" : isNear ? "#facc15" : b.color;
      ctx.stroke();
      ctx.restore();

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

function drawStreetPeople() {
  for (const npc of streetPeople) {
    const bob = Math.sin(animTime * 6 + npc.x * 0.05) * 2;
    // צל
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(npc.x, npc.y + 18, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // גוף
    ctx.fillStyle = npc.color;
    ctx.beginPath();
    ctx.arc(npc.x, npc.y + bob, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = "18px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(npc.emoji, npc.x, npc.y + 6 + bob);

    // שלט שם קטן בעברית (ירוק לשחקן, אפור לתושב שאינו שחקן)
    ctx.fillStyle = npc.isPlayer ? "rgba(6, 78, 59, 0.9)" : "rgba(15,23,42,0.82)";
    drawRoundedRect(npc.x - 52, npc.y - 31 + bob, 104, 16, 6);
    ctx.fill();
    ctx.fillStyle = npc.isPlayer ? "#6ee7b7" : "#cbd5e1";
    ctx.font = "bold 10px Segoe UI";
    const label = npc.isPlayer ? "🟢 " + npc.name.replace("שחקן: ", "") : "תושב";
    ctx.fillText(label, npc.x, npc.y - 19 + bob);
  }

  // ציור שחקנים אמיתיים מחוברים מחלונות/טאבים אחרים בזמן אמת!
  Object.values(livePlayers).forEach((lp) => {
    if (lp.zone !== state.zone) return;
    ctx.fillStyle = lp.color || "#22c55e";
    ctx.beginPath();
    ctx.arc(lp.x, lp.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = "20px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(lp.emoji || "🧑", lp.x, lp.y + 7);
    ctx.fillStyle = "rgba(6, 78, 59, 0.95)";
    drawRoundedRect(lp.x - 48, lp.y - 34, 96, 17, 6);
    ctx.fill();
    ctx.fillStyle = "#86efac";
    ctx.font = "bold 10px Segoe UI";
    ctx.fillText("🟢 " + lp.name, lp.x, lp.y - 22);
  });
}

function drawRobots() {
  if (!robotOutbreak.active) return;
  for (const r of robotOutbreak.robots) {
    const hover = Math.sin(animTime * 10 + r.x) * 3;
    ctx.save();
    ctx.shadowColor = "#ef4444";
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#7f1d1d";
    ctx.beginPath();
    ctx.arc(r.x, r.y + hover, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.font = "24px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText("🤖", r.x, r.y + 8 + hover);
  }
}

function drawPlayer() {
  const styleObj = state.style ? FIGHTING_STYLES[state.style] : null;
  const outfit = OUTFITS.find((o) => o.id === state.equippedOutfit);
  const weapon = getEquippedWeaponObj();
  const bob = Math.sin(animTime * 8) * 2;

  const bodyColor = outfit ? outfit.bodyColor : styleObj ? styleObj.outfitColor : "#38bdf8";
  const trimColor = outfit ? outfit.trimColor : styleObj ? styleObj.accentColor : "#0284c7";

  // הבהוב בזמן חסינות אחרי פגיעה
  if (robotOutbreak.invulnTimer > 0 && Math.floor(animTime * 16) % 2 === 0) {
    ctx.globalAlpha = 0.5;
  }

  // צל
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(state.x, state.y + 22, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // הילה למכונאי סודי או מגן רובוטים
  if (state.secretUpgrades.includes("robot_shield") && robotOutbreak.active && !robotOutbreak.shieldUsedThisWave) {
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(state.x, state.y + bob, 27, 0, Math.PI * 2);
    ctx.stroke();
  }

  // גוף השחקן
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.arc(state.x, state.y + bob, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = trimColor;
  ctx.stroke();

  // אימוג'י השחקן
  ctx.font = "22px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText(outfit ? outfit.emoji : styleObj ? styleObj.emoji : "🧑", state.x, state.y + 8 + bob);

  // הצגת הנשק המצויד ליד הדמות!
  if (weapon) {
    ctx.font = "20px Segoe UI";
    ctx.fillText(weapon.emoji, state.x + state.facing * 23, state.y + 6 + bob);
  }

  // תגית "אתה" מעל השחקן
  ctx.fillStyle = "rgba(15,23,42,0.9)";
  drawRoundedRect(state.x - 28, state.y - 38 + bob, 56, 18, 7);
  ctx.fill();
  ctx.fillStyle = "#facc15";
  ctx.font = "bold 11px Segoe UI";
  ctx.fillText("אתה", state.x, state.y - 25 + bob);

  ctx.globalAlpha = 1;
}

function drawTeleportOverlay() {
  if (teleportEffect <= 0) return;
  const alpha = Math.sin(teleportEffect * Math.PI);
  const minX = -view.offsetX / view.scale;
  const minY = -view.offsetY / view.scale;
  ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.85})`;
  ctx.fillRect(minX, minY, view.vw / view.scale, view.vh / view.scale);

  ctx.fillStyle = "#ffffff";
  ctx.font = "900 32px Segoe UI";
  ctx.textAlign = "center";
  ctx.fillText("✨ משתגר... ✨", CANVAS_W / 2, CANVAS_H / 2);
}

// ===== לולאת המשחק הראשית =====
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  update(dt);

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.save();
  ctx.translate(view.offsetX, view.offsetY);
  ctx.scale(view.scale, view.scale);

  drawBackground();
  drawBooths();
  drawStreetPeople();
  drawRobots();
  drawPlayer();
  drawTeleportOverlay();

  ctx.restore();

  requestAnimationFrame(loop);
}

// אתחול המשחק
spawnStreetPeople(state.zone);
updateHUD();
resizeCanvas();
requestAnimationFrame(loop);
