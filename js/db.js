// Crust & Chilly POS - Local Database Module
// Manages localStorage data access, transactional order creation with recipe deduction, and seeding.

const DB_PREFIX = "new_pos_";
const AUTH_SALT = "cc_pos_auth_salt_2026_v1";
const SESSION_SECRET = "cc_pos_session_guard_2026_v1";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_MS = 60 * 1000; // 60 seconds

// Localhost-Only Test Date Simulator (lets developer step dates forward/back safely without touching production)
(function installLocalTestClock() {
  const NativeDate = window.Date;
  const TEST_DATE_KEY = "cc_pos_test_date";
  const isLocalEnv = () => {
    try {
      return window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1" ||
        window.location.protocol === "file:";
    } catch (e) {
      return false;
    }
  };

  const formatLocalYmd = (d) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const computeOffsetMs = () => {
    if (!isLocalEnv()) return 0;
    try {
      const saved = localStorage.getItem(TEST_DATE_KEY);
      if (!saved) return 0;
      const parts = saved.split("-").map(Number);
      if (parts.length !== 3 || parts.some(isNaN)) return 0;
      const realNow = new NativeDate();
      const realMid = new NativeDate(realNow.getFullYear(), realNow.getMonth(), realNow.getDate()).getTime();
      const targetMid = new NativeDate(parts[0], parts[1] - 1, parts[2]).getTime();
      return targetMid - realMid;
    } catch (e) {
      return 0;
    }
  };

  let offsetMs = computeOffsetMs();

  if (isLocalEnv()) {
    function PatchedDate(...args) {
      if (!(this instanceof PatchedDate)) {
        return new PatchedDate().toString();
      }
      if (args.length === 0) {
        return new NativeDate(NativeDate.now() + offsetMs);
      }
      return new NativeDate(...args);
    }
    PatchedDate.prototype = NativeDate.prototype;
    Object.setPrototypeOf(PatchedDate, NativeDate);
    PatchedDate.now = () => NativeDate.now() + offsetMs;
    PatchedDate.parse = NativeDate.parse;
    PatchedDate.UTC = NativeDate.UTC;
    window.Date = PatchedDate;
  }

  window.testClock = {
    isLocalhost: isLocalEnv,
    realNow: () => NativeDate.now(),
    getRealDateStr: () => formatLocalYmd(new NativeDate()),
    getTestDate: () => {
      if (!isLocalEnv()) return "";
      try { return localStorage.getItem(TEST_DATE_KEY) || ""; } catch (e) { return ""; }
    },
    isActive: () => isLocalEnv() && offsetMs !== 0,
    setTestDate: (ymd) => {
      if (!isLocalEnv()) return;
      try {
        if (!ymd) {
          localStorage.removeItem(TEST_DATE_KEY);
        } else {
          localStorage.setItem(TEST_DATE_KEY, String(ymd));
        }
      } catch (e) { }
      offsetMs = computeOffsetMs();
      window.dispatchEvent(new CustomEvent("test-clock-changed", { detail: { testDate: ymd || "" } }));
    },
    shiftDays: (deltaDays) => {
      if (!isLocalEnv()) return;
      const cur = new window.Date();
      cur.setDate(cur.getDate() + (Number(deltaDays) || 0));
      window.testClock.setTestDate(formatLocalYmd(cur));
    },
    reset: () => window.testClock.setTestDate("")
  };
})();

// Global HTML escaping helper to prevent XSS across dynamic templates
window.escapeHtml = function (value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

// Pure-JS synchronous SHA-256 for password hashing & session integrity verification
function sha256Sync(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = "";
  const words = [];
  const str = unescape(encodeURIComponent(String(ascii || "")));
  const asciiBitLength = str.length * 8;

  let hash = sha256Sync.h = sha256Sync.h || [];
  let k = sha256Sync.k = sha256Sync.k || [];
  let primeCounter = k.length;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = str + "\x80";
  while ((padded.length % 64) - 56) padded += "\x00";
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    if (j >> 8) return "";
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  const h = hash.slice(0);
  for (let j = 0; j < words.length;) {
    const w = words.slice(j, (j += 16));
    const oldHash = h.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = h[0], e = h[4];
      const temp1 = h[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & h[5]) ^ (~e & h[6])) +
        k[i] +
        (w[i] = i < 16 ? w[i] : (
          w[i - 16] +
          (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
          w[i - 7] +
          (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
        ) | 0);
      const temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
      h.unshift((temp1 + temp2) | 0);
      h[4] = (h[4] + temp1) | 0;
      h.pop();
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + oldHash[i]) | 0;
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (h[i] >> (j * 8)) & 255;
      result += (b < 16 ? "0" : "") + b.toString(16);
    }
  }
  return result;
}

function hashPassword(username, password) {
  const cleanUser = String(username || "").toLowerCase().trim();
  const cleanPass = String(password || "");
  return sha256Sync(`${AUTH_SALT}:${cleanUser}:${cleanPass}`);
}

function signSessionPayload(payload) {
  return sha256Sync(`${SESSION_SECRET}:${payload.id}:${payload.username}:${payload.role}:${payload.issuedAt}:${payload.expiresAt}`);
}

function getDefaultUsers() {
  // Store only precomputed SHA-256 hash for Admin (no plaintext passwords in source code)
  return [
    { id: "u1", username: "sanketadmin", passwordHash: "8263675fbaa98166e169a2cb2c4f04baae5a8d21697348125f7966e475d631c2", role: "admin", name: "Sanket Barot (Admin)" }
  ];
}

function sanitizeUsersList(usersList) {
  if (!Array.isArray(usersList)) return { updated: false, list: getDefaultUsers() };
  let updated = false;
  const cleaned = usersList
    .filter(u => {
      if (!u || !u.username || u.role !== "admin") {
        if (u && (u.role === "manager" || u.role === "staff")) updated = true;
        return false;
      }
      return true;
    })
    .map(u => {
      const copy = {
        id: u.id || `u_${u.username}`,
        username: String(u.username).trim(),
        role: "admin",
        name: String(u.name || u.username),
        passwordHash: u.passwordHash || ""
      };
      if (u.password !== undefined) {
        if (!copy.passwordHash && u.password) {
          copy.passwordHash = hashPassword(copy.username, u.password);
        }
        updated = true;
      }
      if (!copy.passwordHash) {
        const def = getDefaultUsers().find(d => d.username === copy.username.toLowerCase());
        if (def) {
          copy.passwordHash = def.passwordHash;
          updated = true;
        }
      }
      return copy;
    });
  if (cleaned.length === 0) return { updated: true, list: getDefaultUsers() };
  return { updated, list: cleaned };
}

// Global cloud sync tracking
window.cloudSyncStatus = "connecting"; // 'connecting' | 'connected' | 'permission-denied' | 'error' | 'offline'
window.cloudSyncMessage = "Connecting to Cloud Firestore...";

const updateSyncStatus = (status, msg = "") => {
  window.cloudSyncStatus = status;
  window.cloudSyncMessage = msg;
  window.dispatchEvent(new CustomEvent("cloud-sync-status", { detail: { status, message: msg } }));
};

// 10 Standard Categories
const INITIAL_CATEGORIES = [
  { id: "cat1", name: "Burger", icon: "hamburger" },
  { id: "cat2", name: "Tikka Pav", icon: "hotdog" },
  { id: "cat3", name: "Sandwich", icon: "bread-slice" },
  { id: "cat4", name: "Frankie", icon: "wrap" },
  { id: "cat5", name: "French Fries", icon: "box-tissue" },
  { id: "cat6", name: "Maggi", icon: "bowl-food" },
  { id: "cat7", name: "Slice", icon: "bread-slice" },
  { id: "cat8", name: "Mojito", icon: "glass-water" },
  { id: "cat9", name: "Combo", icon: "utensils" },
  { id: "cat10", name: "Cold Drinks & Water", icon: "bottle-water" }
];

// 93 Fresh Menu Items with Exact Food Costing & Gross Profit Margin
const INITIAL_PRODUCTS = [

  // 1. Burger (cat1)
  // Classic
  { id: "p1", name: "Classic Burger", price: 49, ingredientCost: 36.5, packagingCost: 3.5, costPrice: 40, grossProfit: 9, category: "cat1", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p2", name: "Veg Delight Burger", price: 59, ingredientCost: 38.5, packagingCost: 3.5, costPrice: 42, grossProfit: 17, category: "cat1", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p3", name: "Aloo Tikki Burger", price: 69, ingredientCost: 41.5, packagingCost: 3.5, costPrice: 45, grossProfit: 24, category: "cat1", subCategory: "Classic", available: true, veg: true, recipe: {} },
  // Signature
  { id: "p4", name: "Makhani Burger", price: 109, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 63, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p5", name: "Peri Peri Burger", price: 119, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 73, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p6", name: "Tandoori Burger", price: 119, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 73, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p7", name: "Spicy Schezwan Burger", price: 139, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 93, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p8", name: "Cheezy Jalapeno Burger", price: 139, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 93, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p9", name: "Pizzeria Burger", price: 139, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 93, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p10", name: "Indian Style Burger", price: 149, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 103, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p11", name: "Afghani Burger", price: 149, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 103, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p12", name: "Hot & Spicy Chilly Garlic Burger", price: 149, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 103, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p13", name: "Crust & Chilly Special Burger", price: 169, ingredientCost: 42.5, packagingCost: 3.5, costPrice: 46, grossProfit: 123, category: "cat1", subCategory: "Signature", available: true, veg: true, recipe: {} },
  // Premium
  { id: "p14", name: "Cheese Blast Aloo Tikki", price: 149, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 83, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p15", name: "Cheese Blast Peri Peri", price: 159, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 93, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p16", name: "Cheese Blast Tandoori", price: 159, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 93, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p17", name: "Cheese Blast Cheezy Jalapeno", price: 159, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 93, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p18", name: "Cheese Blast Spicy Schezwan", price: 169, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 103, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p19", name: "Cheese Blast Hot & Spicy Chilly Garlic", price: 169, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 103, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p20", name: "Cheese Blast Crust & Chilly Special", price: 179, ingredientCost: 62.5, packagingCost: 3.5, costPrice: 66, grossProfit: 113, category: "cat1", subCategory: "Premium", available: true, veg: true, recipe: {} },

  // 2. Tikka Pav (cat2)
  // Classic
  { id: "p21", name: "Veg Delight Tikka Pav", price: 149, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 74, category: "cat2", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p22", name: "Makhani Tikka Pav", price: 149, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 74, category: "cat2", subCategory: "Classic", available: true, veg: true, recipe: {} },
  // Signature
  { id: "p23", name: "Pizzeria Tikka Pav", price: 179, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 99, category: "cat2", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p24", name: "1000 Island Tikka Pav", price: 179, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 99, category: "cat2", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p25", name: "Cheezy Jalapeno Tikka Pav", price: 189, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 109, category: "cat2", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p26", name: "Spicy Schezwan Tikka Pav", price: 189, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 109, category: "cat2", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p27", name: "Indian Style Tikka Pav", price: 189, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 109, category: "cat2", subCategory: "Signature", available: true, veg: true, recipe: {} },
  // Premium
  { id: "p28", name: "Tandoori Tikka Pav", price: 199, ingredientCost: 92.5, packagingCost: 5, costPrice: 97.5, grossProfit: 101.5, category: "cat2", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p29", name: "Peri Peri Tikka Pav", price: 199, ingredientCost: 92.5, packagingCost: 5, costPrice: 97.5, grossProfit: 101.5, category: "cat2", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p30", name: "Hot & Spicy Chilly Garlic Tikka Pav", price: 199, ingredientCost: 92.5, packagingCost: 5, costPrice: 97.5, grossProfit: 101.5, category: "cat2", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p31", name: "Afghani Garlic Tikka Pav", price: 209, ingredientCost: 92.5, packagingCost: 5, costPrice: 97.5, grossProfit: 111.5, category: "cat2", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p32", name: "Crust & Chilly Special Tikka Pav", price: 229, ingredientCost: 104, packagingCost: 5, costPrice: 109, grossProfit: 120, category: "cat2", subCategory: "Premium", available: true, veg: true, recipe: {} },

  // 3. Sandwich (cat3)
  // Classic
  { id: "p33", name: "Veg Sandwich", price: 99, ingredientCost: 55, packagingCost: 5, costPrice: 60, grossProfit: 39, category: "cat3", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p34", name: "Cheese Chutney Sandwich", price: 109, ingredientCost: 60, packagingCost: 5, costPrice: 65, grossProfit: 44, category: "cat3", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p35", name: "Veg Cheese Sandwich", price: 119, ingredientCost: 75, packagingCost: 5, costPrice: 80, grossProfit: 39, category: "cat3", subCategory: "Classic", available: true, veg: true, recipe: {} },
  { id: "p36", name: "Coleslaw Cheese Sandwich", price: 119, ingredientCost: 80, packagingCost: 5, costPrice: 85, grossProfit: 34, category: "cat3", subCategory: "Classic", available: true, veg: true, recipe: {} },
  // Signature
  { id: "p37", name: "Junglee Sandwich", price: 169, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 64, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p38", name: "Pizzeria Sandwich", price: 179, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 74, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p39", name: "1000 Island Sandwich", price: 179, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 74, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p40", name: "Peri Peri Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p41", name: "Tandoori Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p42", name: "Spicy Schezwan Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p43", name: "Afghani Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p44", name: "Cheezy Jalapeno Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p45", name: "Makhani Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p46", name: "Hot & Spicy Chilly Garlic Sandwich", price: 189, ingredientCost: 100, packagingCost: 5, costPrice: 105, grossProfit: 84, category: "cat3", subCategory: "Signature", available: true, veg: true, recipe: {} },
  // Premium
  { id: "p47", name: "Tandoori Paneer Sandwich", price: 199, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 74, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p48", name: "Peri Peri Paneer Sandwich", price: 199, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 74, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p49", name: "Indian Style Paneer Sandwich", price: 199, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 74, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p50", name: "Afghani Garlic Paneer Sandwich", price: 209, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 84, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p51", name: "Spicy Schezwan Paneer Sandwich", price: 209, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 84, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },
  { id: "p52", name: "Crust & Chilly Premium Sandwich", price: 219, ingredientCost: 120, packagingCost: 5, costPrice: 125, grossProfit: 94, category: "cat3", subCategory: "Premium", available: true, veg: true, recipe: {} },

  // 4. Frankie (cat4)
  // Regular
  { id: "p53", name: "Veg Delight Frankie", price: 129, ingredientCost: 76, packagingCost: 5, costPrice: 81, grossProfit: 48, category: "cat4", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p54", name: "Corn Delight Frankie", price: 139, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 64, category: "cat4", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p55", name: "Paneer Delight Frankie", price: 149, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 74, category: "cat4", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p56", name: "Cheese Chilly Paneer Frankie", price: 149, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 74, category: "cat4", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p57", name: "Cheese Chilly Corn Frankie", price: 149, ingredientCost: 70, packagingCost: 5, costPrice: 75, grossProfit: 74, category: "cat4", subCategory: "Regular", available: true, veg: true, recipe: {} },
  // Special
  { id: "p58", name: "Tandoori Frankie", price: 169, ingredientCost: 76, packagingCost: 5, costPrice: 81, grossProfit: 88, category: "cat4", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p59", name: "Peri Peri Frankie", price: 169, ingredientCost: 76, packagingCost: 5, costPrice: 81, grossProfit: 88, category: "cat4", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p60", name: "Crust & Chilly Special Frankie", price: 189, ingredientCost: 76, packagingCost: 5, costPrice: 81, grossProfit: 108, category: "cat4", subCategory: "Special", available: true, veg: true, recipe: {} },

  // 5. French Fries (cat5)
  // Regular
  { id: "p61", name: "Golden Fries", price: 79, ingredientCost: 40, packagingCost: 5, costPrice: 45, grossProfit: 34, category: "cat5", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p62", name: "Peri Peri Fries", price: 99, ingredientCost: 50, packagingCost: 5, costPrice: 55, grossProfit: 44, category: "cat5", subCategory: "Regular", available: true, veg: true, recipe: {} },
  // Loaded
  { id: "p63", name: "Cheesy Loaded Fries", price: 119, ingredientCost: 65, packagingCost: 5, costPrice: 70, grossProfit: 49, category: "cat5", subCategory: "Loaded", available: true, veg: true, recipe: {} },

  // 6. Maggi (cat6)
  // Regular
  { id: "p64", name: "Masala Maggi", price: 59, ingredientCost: 25, packagingCost: 5, costPrice: 30, grossProfit: 29, category: "cat6", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p65", name: "Tadka Maggi", price: 79, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 44, category: "cat6", subCategory: "Regular", available: true, veg: true, recipe: {} },
  // Special
  { id: "p66", name: "Veg Loaded Maggi", price: 89, ingredientCost: 35, packagingCost: 5, costPrice: 40, grossProfit: 49, category: "cat6", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p67", name: "Cheese Blast Maggi", price: 99, ingredientCost: 40, packagingCost: 5, costPrice: 45, grossProfit: 54, category: "cat6", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p68", name: "Cheese Blast Tadka Maggi", price: 109, ingredientCost: 45, packagingCost: 5, costPrice: 50, grossProfit: 59, category: "cat6", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p69", name: "Cheese Blast Veg. Loaded Maggi", price: 119, ingredientCost: 50, packagingCost: 5, costPrice: 55, grossProfit: 64, category: "cat6", subCategory: "Special", available: true, veg: true, recipe: {} },

  // 7. Slice (cat7)
  // Regular
  { id: "p70", name: "Butter Slice", price: 29, ingredientCost: 7, packagingCost: 5, costPrice: 12, grossProfit: 17, category: "cat7", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p71", name: "Sing Sev Slice", price: 39, ingredientCost: 10, packagingCost: 5, costPrice: 15, grossProfit: 24, category: "cat7", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p72", name: "Jam Slice", price: 39, ingredientCost: 12, packagingCost: 5, costPrice: 17, grossProfit: 22, category: "cat7", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p73", name: "Chocolate Slice", price: 39, ingredientCost: 17, packagingCost: 5, costPrice: 22, grossProfit: 17, category: "cat7", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p74", name: "Cheese Slice", price: 39, ingredientCost: 20, packagingCost: 5, costPrice: 25, grossProfit: 14, category: "cat7", subCategory: "Regular", available: true, veg: true, recipe: {} },
  // Special
  { id: "p75", name: "Cheese Chutney Slice", price: 49, ingredientCost: 22, packagingCost: 5, costPrice: 27, grossProfit: 22, category: "cat7", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p76", name: "Cheese Jam Slice", price: 49, ingredientCost: 22, packagingCost: 5, costPrice: 27, grossProfit: 22, category: "cat7", subCategory: "Special", available: true, veg: true, recipe: {} },
  { id: "p77", name: "Cheese Chocolate Slice", price: 49, ingredientCost: 25, packagingCost: 5, costPrice: 30, grossProfit: 19, category: "cat7", subCategory: "Special", available: true, veg: true, recipe: {} },

  // 8. Mojito (cat8)
  // Regular
  { id: "p78", name: "Mint Mojito", price: 99, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 64, category: "cat8", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p79", name: "Blue Lagoon Mojito", price: 99, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 64, category: "cat8", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p80", name: "Blue Berry Mojito", price: 99, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 64, category: "cat8", subCategory: "Regular", available: true, veg: true, recipe: {} },
  { id: "p81", name: "Green Apple Mojito", price: 99, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 64, category: "cat8", subCategory: "Regular", available: true, veg: true, recipe: {} },
  // Special
  { id: "p82", name: "Cranberry Mojito", price: 99, ingredientCost: 30, packagingCost: 5, costPrice: 35, grossProfit: 64, category: "cat8", subCategory: "Special", available: true, veg: true, recipe: {} },

  // 9. Combo (cat9)
  // Burger Combo
  { id: "p83", name: "Signature Burger + Fries + Cold Drink", price: 199, ingredientCost: 85, packagingCost: 5, costPrice: 90, grossProfit: 109, category: "cat9", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p84", name: "Premium Burger + Fries + Mojito", price: 249, ingredientCost: 125, packagingCost: 5, costPrice: 130, grossProfit: 119, category: "cat9", subCategory: "Premium", available: true, veg: true, recipe: {} },
  // Sandwich Combo
  { id: "p85", name: "Signature Sandwich + Fries + Cold Drink", price: 249, ingredientCost: 150, packagingCost: 5, costPrice: 155, grossProfit: 94, category: "cat9", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p86", name: "Premium Sandwich + Fries + Mojito", price: 299, ingredientCost: 180, packagingCost: 5, costPrice: 185, grossProfit: 114, category: "cat9", subCategory: "Premium", available: true, veg: true, recipe: {} },
  // Tikka Pav Combo
  { id: "p87", name: "Signature Tikka Pav + Fries + Cold Drink", price: 249, ingredientCost: 110, packagingCost: 5, costPrice: 115, grossProfit: 134, category: "cat9", subCategory: "Signature", available: true, veg: true, recipe: {} },
  { id: "p88", name: "Premium Tikka Pav + Fries + Mojito", price: 299, ingredientCost: 145, packagingCost: 5, costPrice: 150, grossProfit: 149, category: "cat9", subCategory: "Premium", available: true, veg: true, recipe: {} },

  // 10. Cold Drinks & Water (cat10)
  { id: "p89", name: "Cold Drink (Small)", price: 10, ingredientCost: 8, packagingCost: 0, costPrice: 8, grossProfit: 2, category: "cat10", subCategory: "Beverages", available: true, veg: true, recipe: {} },
  { id: "p90", name: "Cold Drink (Medium)", price: 20, ingredientCost: 16, packagingCost: 0, costPrice: 16, grossProfit: 4, category: "cat10", subCategory: "Beverages", available: true, veg: true, recipe: {} },
  { id: "p91", name: "Cold Drink (Large)", price: 30, ingredientCost: 24, packagingCost: 0, costPrice: 24, grossProfit: 6, category: "cat10", subCategory: "Beverages", available: true, veg: true, recipe: {} },
  { id: "p92", name: "Water Bottle (Small)", price: 10, ingredientCost: 4, packagingCost: 0, costPrice: 4, grossProfit: 6, category: "cat10", subCategory: "Beverages", available: true, veg: true, recipe: {} },
  { id: "p93", name: "Water Bottle (Large)", price: 20, ingredientCost: 7, packagingCost: 0, costPrice: 7, grossProfit: 13, category: "cat10", subCategory: "Beverages", available: true, veg: true, recipe: {} }
];

const db = {
  // Generic Read/Write with safe storage & corruption recovery
  get(key) {
    let data = null;
    try {
      data = localStorage.getItem(DB_PREFIX + key);
    } catch (e) {
      return null;
    }
    if (!data) return null;
    let parsed = null;
    try {
      parsed = JSON.parse(data);
    } catch (e) {
      return null;
    }
    if (key === "products" && Array.isArray(parsed)) {
      // Preserve user edits to price, cost, name, and newly added items without seed overrides
      return parsed;
    }
    if (key === "users" && Array.isArray(parsed)) {
      const normUsers = sanitizeUsersList(parsed);
      if (normUsers.updated) {
        try { localStorage.setItem(DB_PREFIX + "users", JSON.stringify(normUsers.list)); } catch (e) { }
        return normUsers.list;
      }
    }
    return parsed;
  },

  set(key, val) {
    let storedVal = val;
    if (key === "users" && Array.isArray(val)) {
      storedVal = sanitizeUsersList(val).list;
    }

    // Diff changed/added orders BEFORE saving so edits (payment mode, phone, status) sync per-order to new_pos_orders
    const changedOrders = [];
    if (key === "orders" && Array.isArray(storedVal)) {
      const prevOrders = this.get("orders") || [];
      const prevMap = new Map();
      prevOrders.forEach(o => { if (o && o.id) prevMap.set(o.id, JSON.stringify(o)); });
      const nowIso = new Date().toISOString();
      storedVal = storedVal.map(o => {
        if (!o || !o.id) return o;
        const prevJson = prevMap.get(o.id);
        const curJson = JSON.stringify(o);
        if (prevJson !== curJson) {
          const updatedOrder = { ...o, updatedAt: nowIso };
          changedOrders.push(updatedOrder);
          return updatedOrder;
        }
        return o;
      });
    }

    try {
      localStorage.setItem(DB_PREFIX + key, JSON.stringify(storedVal));
    } catch (e) {
      console.error(`Storage write failed for '${key}':`, e);
      if (typeof window.showToast === "function") {
        window.showToast("Local storage full or blocked. Clear old browser cache if issue persists.", "error");
      }
    }
    if (["orders", "expenses", "purchases", "settings", "products", "categories", "orderCounter", "aggregatorSettlements"].includes(key)) {
      this.saveToIndexedDbVault(key, storedVal);
    }
    // Trigger storage event locally for SPA notification sync if needed
    try {
      window.dispatchEvent(new CustomEvent("db-update", { detail: { key, val: storedVal, source: "local" } }));
    } catch (e) { }
    if (key === "orders") {
      changedOrders.forEach(ord => this.syncSingleOrderToFirebase(ord));
    } else {
      this.syncToFirebase(key, storedVal);
    }
  },

  // Normalize catalog items - remove invalid/BOGO entries and compute missing costPrice/grossProfit WITHOUT overriding user edits
  normalizeProducts(productsList) {
    if (!Array.isArray(productsList)) {
      return { updated: false, list: [] };
    }
    let updated = false;

    let list = productsList.filter(p => {
      if (!p || !p.id || !p.name) {
        updated = true;
        return false;
      }
      const lower = p.name.toLowerCase();
      if (lower.includes("buy 1 get 1") || lower.includes("bogo")) {
        updated = true;
        return false;
      }
      return true;
    }).map(p => {
      const copy = { ...p };
      const pPrice = Number(copy.price) || 0;
      const ingCost = Number(copy.ingredientCost) || 0;
      const pkgCost = Number(copy.packagingCost) || 0;
      if (copy.costPrice === undefined || copy.costPrice === null || isNaN(Number(copy.costPrice))) {
        copy.costPrice = (ingCost + pkgCost > 0) ? (ingCost + pkgCost) : Math.round(pPrice * 0.32 * 10) / 10;
        updated = true;
      }
      if (copy.grossProfit === undefined || copy.grossProfit === null || isNaN(Number(copy.grossProfit))) {
        copy.grossProfit = Math.max(0, Math.round((pPrice - Number(copy.costPrice)) * 100) / 100);
        updated = true;
      }
      return copy;
    });

    list.sort((a, b) => {
      const numA = parseInt((a.id || "").replace(/\D/g, ""), 10) || 0;
      const numB = parseInt((b.id || "").replace(/\D/g, ""), 10) || 0;
      return numA - numB;
    });

    return { updated, list };
  },

  generateSecureNtfyTopic() {
    try {
      const bytes = new Uint8Array(8);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
        return "cc_pos_" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
      }
    } catch (e) { }
    return "cc_pos_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  },

  // Initialize Database with Demo Data
  init(force = false) {
    // Safe initialization without erasing orders, transactions, or user session
    if (!this.get("initialized") || force) {
      this.seedData();
      localStorage.setItem(DB_PREFIX + "initialized", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v2", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v3", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v4", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v5", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v6", "true");
      localStorage.setItem(DB_PREFIX + "catalog_v7", "true");
      console.log("Crust & Chilly POS: Database initialized with 93-item menu catalog.");
    } else {
      // Auto-update missing settings without overwriting user custom changes
      const currentSettings = this.get("settings") || {};
      let settingsChanged = false;
      if (!currentSettings.restaurantName) { currentSettings.restaurantName = "Crust & Chilly"; settingsChanged = true; }
      if (!currentSettings.address) { currentSettings.address = "Shop No. 09, Shree Sanidhya Flora, Near Turquoise BLU Road, Shela, Ahmedabad - 380057, Gujarat"; settingsChanged = true; }
      if (!currentSettings.phone) { currentSettings.phone = "+91 9664870840"; settingsChanged = true; }
      if (!currentSettings.owner) { currentSettings.owner = "Sanket Brahmbhatt"; settingsChanged = true; }
      if (!currentSettings.instagram) { currentSettings.instagram = "crustandchillyindia"; settingsChanged = true; }
      if (!currentSettings.upiId) { currentSettings.upiId = "7487980840@okbizaxis"; settingsChanged = true; }
      if (!currentSettings.ntfyTopic || currentSettings.ntfyTopic === "crustchilly_pos_966487") { currentSettings.ntfyTopic = this.generateSecureNtfyTopic(); settingsChanged = true; }
      if (!currentSettings.targetPrepMinutes) { currentSettings.targetPrepMinutes = 15; settingsChanged = true; }
      if (settingsChanged) {
        localStorage.setItem(DB_PREFIX + "settings", JSON.stringify(currentSettings));
        try { localStorage.setItem(DB_PREFIX + "settings", JSON.stringify(currentSettings)); } catch (e) { }
      }

      // Populate 88 new items catalog with exact food costing if not yet seeded or empty
      const currentProducts = this.get("products") || [];
      const currentCats = this.get("categories") || [];
      if (!this.get("catalog_v2") || currentProducts.length === 0 || currentCats.length === 0) {
        this.set("categories", INITIAL_CATEGORIES);
        this.set("products", INITIAL_PRODUCTS);
        localStorage.setItem(DB_PREFIX + "catalog_v2", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v3", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v4", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v5", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v6", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v7", "true");
      } else if (!this.get("catalog_v7")) {
        // Add Cold Drinks & Water category (cat10, p89-p93) -> 93 items across 10 categories
        const cat10 = INITIAL_CATEGORIES.find(c => c.id === "cat10");
        const mergedCats = currentCats.some(c => c && c.id === "cat10")
          ? currentCats
          : [...currentCats, ...(cat10 ? [cat10] : [])];
        this.set("categories", mergedCats);

        const normExisting = this.normalizeProducts(currentProducts).list;
        const existingIds = new Set(normExisting.map(p => p.id));
        const newBeverages = INITIAL_PRODUCTS.filter(p => !existingIds.has(p.id));
        this.set("products", [...normExisting, ...newBeverages]);

        localStorage.setItem(DB_PREFIX + "catalog_v5", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v6", "true");
        localStorage.setItem(DB_PREFIX + "catalog_v7", "true");
        console.log("Crust & Chilly POS: Menu catalog updated to v7 with Cold Drinks & Water (93 items).");
      } else {
        const normResult = this.normalizeProducts(currentProducts);
        if (normResult.updated) {
          this.set("products", normResult.list);
        }
      }
    }

    // Start global background order pipeline (New Orders 15s -> Cooking 15m SLA) on all pages
    this.startAutoOrderPipeline();

    // Environment Isolation:
    // When running locally on 127.0.0.1 or localhost, keep Cloud Sync completely OFF so local test data never pollutes live Firebase!
    // Live Cloud Sync to Firebase ONLY activates on the real live production site (sanketbusiness.aitoolcor.com).
    const isLocalhost = window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";

    if (isLocalhost) {
      updateSyncStatus("local-only", "Local Sandbox (Live Cloud Sync Disabled on Localhost)");
      console.log("Crust & Chilly POS: Local environment (" + window.location.hostname + ") detected. Live Firebase sync is isolated so local testing never touches production data.");
      return;
    }

    // Initialize Firebase
    try {
      const firebaseConfig = {
        apiKey: "AIzaSyAwD7GGWEB6D6uC7vHtMqtU2fnYUmSWQZw",
        authDomain: "crust-chilly-new-pos.firebaseapp.com",
        projectId: "crust-chilly-new-pos",
        storageBucket: "crust-chilly-new-pos.firebasestorage.app",
        messagingSenderId: "233553325945",
        appId: "1:233553325945:web:33b9f9a9d07e5bdd2489a8"
      };

      if (typeof firebase !== "undefined") {
        if (!firebase.apps.length) {
          firebase.initializeApp(firebaseConfig);
        }
        this.fs = firebase.firestore();

        // Enable offline persistence safely with multi-tab synchronization
        this.fs.enablePersistence({ synchronizeTabs: true }).catch(err => {
          console.warn("Firestore offline persistence notice:", err.code);
        });

        // Recover any missing orders from IndexedDB vault before cloud sync
        this.restoreOrdersFromIndexedDbIfMissing();

        this._firestoreUnsubs = this._firestoreUnsubs || [];
        const attachAllListeners = () => {
          // Detach any old listeners before re-attaching (e.g., right after Firebase Auth login)
          this._firestoreUnsubs.forEach(unsub => { try { if (typeof unsub === "function") unsub(); } catch (e) { } });
          this._firestoreUnsubs = [];

          // Listen to individual order documents collection (new_pos_orders) so no single-doc overwrite can ever lose an order!
          const unsubOrders = this.fs.collection("new_pos_orders").onSnapshot(
            { includeMetadataChanges: true },
            (snap) => {
              const isFromCache = Boolean(snap.metadata && snap.metadata.fromCache);
              if (snap.empty) return;
              const localOrders = this.get("orders") || [];
              const mergedMap = new Map(localOrders.filter(o => o && o.id).map(o => [o.id, o]));
              let changed = false;

              snap.forEach((docSnap) => {
                const remoteO = docSnap.data();
                if (!remoteO || !remoteO.id) return;
                const existing = mergedMap.get(remoteO.id);
                if (!existing) {
                  mergedMap.set(remoteO.id, remoteO);
                  changed = true;
                } else {
                  const rTime = new Date(remoteO.updatedAt || remoteO.createdAt || 0).getTime();
                  const lTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
                  if (rTime > lTime) {
                    mergedMap.set(remoteO.id, remoteO);
                    changed = true;
                  }
                }
              });

              if (changed) {
                const merged = Array.from(mergedMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
                try { localStorage.setItem(DB_PREFIX + "orders", JSON.stringify(merged)); } catch (e) { }
                this.saveToIndexedDbVault("orders", merged);
                window.dispatchEvent(new CustomEvent("db-update", { detail: { key: "orders", val: merged, source: "cloud" } }));
                if (!isFromCache) {
                  this.syncToFirebase("orders", merged);
                }
              }
            },
            (err) => console.warn("Individual orders collection sync warning:", err)
          );

          // Real-time synchronization of local keys with Firestore documents
          const SYNC_KEYS = ["users", "categories", "ingredients", "products", "settings", "permissions", "orders", "expenses", "deletedExpenseIds", "purchases", "orderCounter", "aggregatorSettlements"];
          SYNC_KEYS.forEach(key => {
            const unsubKey = this.fs.collection("new_pos").doc(key).onSnapshot(
              { includeMetadataChanges: true },
              (doc) => {
                const isFromCache = Boolean(doc.metadata && doc.metadata.fromCache);
                if (!isFromCache) {
                  updateSyncStatus("connected", "Live Synced with Cloud");
                } else if (window.cloudSyncStatus !== "connected") {
                  updateSyncStatus("connecting", "Syncing with Cloud...");
                }
                if (doc.exists) {
                  const dataObj = doc.data() || {};
                  let val = null;
                  if (key === "settings" || key === "permissions") {
                    val = dataObj.data;
                  } else if (key === "orderCounter") {
                    val = dataObj.value;
                  } else {
                    val = dataObj.list;
                  }

                  if (val !== undefined && val !== null) {
                    // --- BI-DIRECTIONAL MERGE FOR ORDERS (Never lose any order across PC & Laptop) ---
                    if (key === "orders" && Array.isArray(val)) {
                      const localOrders = this.get("orders") || [];
                      const mergedMap = new Map();

                      // 1. Ingest all incoming remote orders from cloud
                      val.forEach(o => {
                        if (o && o.id) mergedMap.set(o.id, o);
                      });

                      // 2. Ingest local orders: preserve any locally created orders not yet in cloud, and preserve newest status
                      let hasLocalAdditions = false;
                      localOrders.forEach(localO => {
                        if (!localO || !localO.id) return;
                        if (!mergedMap.has(localO.id)) {
                          mergedMap.set(localO.id, localO);
                          hasLocalAdditions = true;
                        } else {
                          const remoteO = mergedMap.get(localO.id);
                          const localTime = new Date(localO.updatedAt || localO.createdAt || 0).getTime();
                          const remoteTime = new Date(remoteO.updatedAt || remoteO.createdAt || 0).getTime();
                          if (localTime > remoteTime) {
                            mergedMap.set(localO.id, localO);
                            hasLocalAdditions = true;
                          }
                        }
                      });

                      // Sort newest first
                      val = Array.from(mergedMap.values()).sort((a, b) => {
                        return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
                      });

                      // Only push merged orders back to cloud after a real server snapshot (never overwrite server with stale local cache!)
                      if (hasLocalAdditions && !isFromCache) {
                        this.syncToFirebase("orders", val);
                      }
                    }

                    // --- UNION MERGE FOR DELETED EXPENSE TOMBSTONES ---
                    if (key === "deletedExpenseIds" && Array.isArray(val)) {
                      const localDel = this.get("deletedExpenseIds") || [];
                      const unionSet = new Set([...val, ...localDel].filter(Boolean));
                      val = Array.from(unionSet).slice(-500);
                      const localExpenses = this.get("expenses") || [];
                      const cleanedExpenses = localExpenses.filter(e => e && !unionSet.has(e.id));
                      if (cleanedExpenses.length !== localExpenses.length) {
                        this.set("expenses", cleanedExpenses);
                      }
                    }

                    // --- BI-DIRECTIONAL MERGE FOR EXPENSES & PURCHASES (with Tombstone filter) ---
                    if ((key === "expenses" || key === "purchases") && Array.isArray(val)) {
                      const deletedSet = key === "expenses" ? new Set(this.get("deletedExpenseIds") || []) : new Set();
                      const localList = this.get(key) || [];
                      const mergedMap = new Map();
                      val.forEach(item => {
                        if (item && item.id && !deletedSet.has(item.id)) mergedMap.set(item.id, item);
                      });
                      let hasLocalAdditions = false;
                      localList.forEach(localItem => {
                        if (!localItem || !localItem.id || deletedSet.has(localItem.id)) return;
                        if (!mergedMap.has(localItem.id)) {
                          mergedMap.set(localItem.id, localItem);
                          hasLocalAdditions = true;
                        }
                      });
                      val = Array.from(mergedMap.values()).sort((a, b) => {
                        return new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0);
                      });
                      if (hasLocalAdditions && !isFromCache) {
                        this.syncToFirebase(key, val);
                      }
                    }

                    // --- ORDER COUNTER KEEP HIGHEST ---
                    if (key === "orderCounter") {
                      const localCounter = this.get("orderCounter") || 1000;
                      const remoteCounter = Number(val) || 1000;
                      val = Math.max(localCounter, remoteCounter);
                    }

                    // Ensure Cold Drinks & Water (cat10) exists in synced categories
                    if (key === "categories" && Array.isArray(val)) {
                      if (!val.some(c => c && c.id === "cat10")) {
                        const cat10 = INITIAL_CATEGORIES.find(c => c.id === "cat10");
                        if (cat10) {
                          val = [...val, cat10];
                          this.syncToFirebase("categories", val);
                        }
                      }
                    }

                    // Normalize products from cloud without overwriting user edits or newly added items
                    if (key === "products" && Array.isArray(val)) {
                      if (val.length === 0) {
                        val = INITIAL_PRODUCTS;
                        if (!isFromCache) this.syncToFirebase("products", val);
                      } else {
                        const normCloud = this.normalizeProducts(val);
                        val = normCloud.list;
                        if (normCloud.updated && !isFromCache) {
                          this.syncToFirebase("products", val);
                        }
                      }
                    }

                    // Sanitize cloud users so plaintext passwords are never stored locally or in Firestore
                    if (key === "users" && Array.isArray(val)) {
                      const normUsers = sanitizeUsersList(val);
                      val = normUsers.list;
                      if (normUsers.updated) {
                        this.syncToFirebase("users", val);
                      }
                    }

                    const localStr = localStorage.getItem(DB_PREFIX + key);
                    const remoteStr = JSON.stringify(val);
                    if (localStr !== remoteStr) {
                      try { localStorage.setItem(DB_PREFIX + key, remoteStr); } catch (e) { }
                      window.dispatchEvent(new CustomEvent("db-update", { detail: { key, val, source: "cloud" } }));

                      // Trigger reactive UI update in app controller
                      if (window.app && typeof window.app.onCloudUpdate === "function") {
                        window.app.onCloudUpdate(key, val);
                      }
                      if (key === "orders") {
                        this.processAutoOrderTransitions();
                      }
                    }
                  }
                } else if (!isFromCache) {
                  // If document does NOT exist in cloud (verified from server):
                  // For live business orders, expenses, and purchases: start with a clean slate ([]) in new cloud!
                  // Never push old local test orders to a clean live cloud database!
                  if (["orders", "expenses", "purchases", "aggregatorSettlements"].includes(key)) {
                    this.syncToFirebase(key, []);
                  } else if (key === "orderCounter") {
                    this.syncToFirebase(key, 1000);
                  } else {
                    const localData = this.get(key);
                    if (localData !== null) {
                      this.syncToFirebase(key, localData);
                    }
                  }
                }
              },
              (err) => {
                console.warn(`Firestore sync error on doc '${key}':`, err);
                if (err.code === "permission-denied" || (err.message && err.message.toLowerCase().includes("permission"))) {
                  updateSyncStatus("permission-denied", "Firebase Firestore Rules Permission Denied. Please enable read/write in Firebase Console.");
                } else {
                  updateSyncStatus("error", err.message || "Cloud connection error");
                }
              }
            );
            this._firestoreUnsubs.push(unsubKey);
          });
          this._firestoreUnsubs.push(unsubOrders);
        };

        attachAllListeners();

        // Automatically re-attach Firestore listeners after Firebase Auth login (no page reload needed)
        if (typeof firebase.auth === "function") {
          firebase.auth().onAuthStateChanged((fbUser) => {
            if (fbUser) {
              attachAllListeners();
            }
          });
        }
      } else {
        updateSyncStatus("offline", "Firebase SDK not loaded");
      }
    } catch (e) {
      console.error("Firebase SDK initialization failed:", e);
      updateSyncStatus("error", e.message || "Firebase init failed");
    }
  },

  // Asynchronous backup sync to Cloud Firestore
  syncToFirebase(key, val) {
    if (!this.fs) return;
    // Skip writing the monolithic 'orders' array doc (1 MiB Firestore limit risk);
    // every order is synced individually to the 'new_pos_orders' collection via syncSingleOrderToFirebase().
    if (key === "orders") return;
    const isLocalhost = window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";
    if (isLocalhost) return; // Hard-prevent any local data from ever saving to live Firebase!
    try {
      // Clean undefined values so Firestore does not throw serialization error
      const cleanVal = JSON.parse(JSON.stringify(val !== undefined ? val : null));
      let dataObj = {};
      if (key === "settings" || key === "permissions") {
        dataObj = { data: cleanVal };
      } else if (key === "orderCounter") {
        dataObj = { value: cleanVal };
      } else {
        dataObj = { list: cleanVal };
      }
      this.fs.collection("new_pos").doc(key).set(dataObj)
        .then(() => {
          updateSyncStatus("connected", "Live Synced with Cloud");
        })
        .catch(err => {
          console.warn(`Error syncing ${key} to Firebase:`, err);
          if (err.code === "permission-denied" || (err.message && err.message.toLowerCase().includes("permission"))) {
            updateSyncStatus("permission-denied", "Firebase Firestore Rules Permission Denied");
          } else {
            updateSyncStatus("error", err.message);
          }
        });
    } catch (err) {
      console.warn(`Serialization error syncing ${key}:`, err);
    }
  },

  // Sync a single order to its own Firestore doc (immune to array-overwrite races)
  syncSingleOrderToFirebase(order) {
    if (!this.fs || !order || !order.id) return;
    const isLocalhost = window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";
    if (isLocalhost) return;
    try {
      const cleanOrder = JSON.parse(JSON.stringify(order));
      this.fs.collection("new_pos_orders").doc(String(order.id)).set(cleanOrder, { merge: true })
        .catch(err => console.warn(`Single order sync warning (${order.id}):`, err));
    } catch (e) { }
  },

  // Atomic Firestore transaction BEFORE order creation & print so orderNumber/tokenNumber never change after printing
  reserveOrderNumbersBeforeCreate() {
    const orders = this.get("orders") || [];
    const currentCounter = this.get("orderCounter") || 1000;
    const maxOrderNum = orders.reduce((max, o) => Math.max(max, Number(o.orderNumber) || 0), currentCounter);
    const localOrderNo = maxOrderNum + 1;

    const getIstDateString = (dateObj) => {
      const date = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
      const istDate = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));
      return `${istDate.getUTCFullYear()}-${String(istDate.getUTCMonth() + 1).padStart(2, "0")}-${String(istDate.getUTCDate()).padStart(2, "0")}`;
    };
    const todayIstStr = getIstDateString(new Date());
    let maxTokenToday = 0;
    orders.forEach(o => {
      if (o && o.createdAt && getIstDateString(new Date(o.createdAt)) === todayIstStr && o.tokenNumber > maxTokenToday) {
        maxTokenToday = o.tokenNumber;
      }
    });
    const localTokenNo = maxTokenToday + 1;
    const fallback = { orderNumber: localOrderNo, tokenNumber: localTokenNo };

    const isLocalhost = window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.protocol === "file:";
    if (!this.fs || isLocalhost || typeof this.fs.runTransaction !== "function") {
      return Promise.resolve(fallback);
    }

    const counterRef = this.fs.collection("new_pos").doc("atomic_counters");
    const txPromise = this.fs.runTransaction((tx) => {
      return tx.get(counterRef).then((snap) => {
        const data = snap.exists ? (snap.data() || {}) : {};
        const prevOrder = Number(data.orderNumber) || 1000;
        const nextOrderNo = Math.max(prevOrder + 1, localOrderNo);
        const prevTokenDate = data.tokenDate || "";
        const prevToken = (prevTokenDate === todayIstStr) ? (Number(data.tokenNumber) || 0) : 0;
        const nextTokenNo = (prevTokenDate === todayIstStr)
          ? Math.max(prevToken + 1, localTokenNo)
          : localTokenNo;

        tx.set(counterRef, {
          orderNumber: nextOrderNo,
          tokenDate: todayIstStr,
          tokenNumber: nextTokenNo,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        return { orderNumber: nextOrderNo, tokenNumber: nextTokenNo };
      });
    }).catch(() => fallback);

    const timeoutPromise = new Promise(resolve => setTimeout(() => resolve(fallback), 1500));
    return Promise.race([txPromise, timeoutPromise]);
  },

  // IndexedDB Local Vault Mirror (survives large data & accidental localStorage wipes)
  saveToIndexedDbVault(key, val) {
    if (typeof indexedDB === "undefined") return;
    try {
      const req = indexedDB.open("cc_pos_vault_db", 1);
      req.onupgradeneeded = (ev) => {
        const idb = ev.target.result;
        if (!idb.objectStoreNames.contains("vault")) idb.createObjectStore("vault");
      };
      req.onsuccess = (ev) => {
        try {
          const idb = ev.target.result;
          const tx = idb.transaction("vault", "readwrite");
          tx.objectStore("vault").put(val, key);
        } catch (e) { }
      };
    } catch (e) { }
  },

  restoreOrdersFromIndexedDbIfMissing() {
    if (typeof indexedDB === "undefined") return;
    try {
      const req = indexedDB.open("cc_pos_vault_db", 1);
      req.onupgradeneeded = (ev) => {
        const idb = ev.target.result;
        if (!idb.objectStoreNames.contains("vault")) idb.createObjectStore("vault");
      };
      req.onsuccess = (ev) => {
        try {
          const idb = ev.target.result;
          const tx = idb.transaction("vault", "readonly");
          const getReq = tx.objectStore("vault").get("orders");
          getReq.onsuccess = () => {
            const vaultOrders = getReq.result;
            if (!Array.isArray(vaultOrders) || vaultOrders.length === 0) return;
            const localOrders = this.get("orders") || [];
            if (vaultOrders.length > localOrders.length) {
              const mergedMap = new Map(localOrders.filter(o => o && o.id).map(o => [o.id, o]));
              let added = false;
              vaultOrders.forEach(vo => {
                if (vo && vo.id && !mergedMap.has(vo.id)) {
                  mergedMap.set(vo.id, vo);
                  added = true;
                }
              });
              if (added) {
                const merged = Array.from(mergedMap.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
                localStorage.setItem(DB_PREFIX + "orders", JSON.stringify(merged));
                window.dispatchEvent(new CustomEvent("db-update", { detail: { key: "orders", val: merged, source: "local" } }));
              }
            }
          };
        } catch (e) { }
      };
    } catch (e) { }
  },

  downloadFullBackupFile() {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: "Crust & Chilly POS",
      version: "1.3.2",
      data: {
        orders: this.get("orders") || [],
        expenses: this.get("expenses") || [],
        purchases: this.get("purchases") || [],
        products: this.get("products") || [],
        categories: this.get("categories") || [],
        settings: this.get("settings") || {},
        orderCounter: this.get("orderCounter") || 1000
      }
    };
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}_${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Crust_Chilly_Full_Backup_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    if (window.showToast) window.showToast("Full POS Backup (.json) downloaded!", "success");
  },

  restoreBackupData(parsed) {
    const src = (parsed && parsed.data) ? parsed.data : parsed;
    if (!src || typeof src !== "object") return { success: false, message: "Invalid backup file format." };
    let restoredOrders = 0;

    if (Array.isArray(src.orders)) {
      const localOrders = this.get("orders") || [];
      const map = new Map(localOrders.filter(o => o && o.id).map(o => [o.id, o]));
      src.orders.forEach(o => {
        if (o && o.id && !map.has(o.id)) {
          map.set(o.id, o);
          restoredOrders++;
          this.syncSingleOrderToFirebase(o);
        }
      });
      const merged = Array.from(map.values()).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      this.set("orders", merged);
    }

    ["expenses", "purchases"].forEach(k => {
      if (Array.isArray(src[k])) {
        const local = this.get(k) || [];
        const map = new Map(local.filter(x => x && x.id).map(x => [x.id, x]));
        src[k].forEach(x => { if (x && x.id && !map.has(x.id)) map.set(x.id, x); });
        this.set(k, Array.from(map.values()));
      }
    });

    if (src.orderCounter) {
      this.set("orderCounter", Math.max(Number(this.get("orderCounter") || 1000), Number(src.orderCounter) || 1000));
    }
    return { success: true, restoredOrders };
  },

  seedData() {
    // 1. Users Setup (Admin / Manager / Staff - hashed passwords only)
    const users = getDefaultUsers();
    this.set("users", users);

    // 2. Categories (9 categories)
    this.set("categories", INITIAL_CATEGORIES);

    // 3. Raw Materials (Clean slate)
    this.set("ingredients", []);

    // 4. Products (88 fresh menu items)
    this.set("products", INITIAL_PRODUCTS);

    // 5. System Settings
    const settings = {
      restaurantName: "Crust & Chilly",
      owner: "Sanket Brahmbhatt",
      phone: "+91 9664870840",
      address: "Shop No. 09, Shree Sanidhya Flora, Near Turquoise BLU Road, Shela, Ahmedabad - 380057, Gujarat",
      instagram: "crustandchillyindia",
      upiId: "7487980840@okbizaxis",
      ntfyTopic: this.generateSecureNtfyTopic(),
      gstPercentage: 5,
      enableGst: false,
      serviceCharge: 0,
      targetPrepMinutes: 15,
      currencySymbol: "₹"
    };
    this.set("settings", settings);

    // 6. Initialize empty lists for transactions only if not already present
    if (!this.get("orders")) localStorage.setItem(DB_PREFIX + "orders", JSON.stringify([]));
    if (!this.get("expenses")) localStorage.setItem(DB_PREFIX + "expenses", JSON.stringify([]));
    if (!this.get("purchases")) localStorage.setItem(DB_PREFIX + "purchases", JSON.stringify([]));
    if (!this.get("orderCounter")) localStorage.setItem(DB_PREFIX + "orderCounter", JSON.stringify(1000));

    // 7. Initialize default permissions matrix (Admin only)
    const defaultPerms = {
      admin: ["dashboard", "reports", "counter", "pos", "orders", "menu"]
    };
    const currentPerms = this.get("permissions");
    if (!currentPerms) {
      this.set("permissions", defaultPerms);
    } else {
      let updated = false;
      const allAdminViews = ["dashboard", "reports", "counter", "pos", "orders", "menu"];
      if (!currentPerms.admin) { currentPerms.admin = [...allAdminViews]; updated = true; }
      allAdminViews.forEach(v => {
        if (!currentPerms.admin.includes(v)) { currentPerms.admin.push(v); updated = true; }
      });
      if (currentPerms.manager || currentPerms.staff) {
        delete currentPerms.manager;
        delete currentPerms.staff;
        updated = true;
      }
      if (updated) this.set("permissions", currentPerms);
    }
  },

  // Helper APIs for CRUD

  // Auth Helpers (Strict hashed credential verification + brute-force lockout + signed session)
  getLoginGuardState() {
    try {
      const raw = localStorage.getItem("cc_pos_login_guard");
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return {
          attempts: Number(parsed.attempts) || 0,
          lockedUntil: Number(parsed.lockedUntil) || 0
        };
      }
    } catch (e) { }
    return { attempts: 0, lockedUntil: 0 };
  },

  setLoginGuardState(state) {
    try {
      localStorage.setItem("cc_pos_login_guard", JSON.stringify(state));
    } catch (e) { }
  },

  login(username, password) {
    const guard = this.getLoginGuardState();
    const nowMs = (window.testClock && typeof window.testClock.realNow === "function") ? window.testClock.realNow() : Date.now();
    if (guard.lockedUntil > nowMs) {
      const remainingSec = Math.ceil((guard.lockedUntil - nowMs) / 1000);
      return {
        success: false,
        lockedSeconds: remainingSec,
        message: `Too many failed attempts. Try again in ${remainingSec}s.`
      };
    }

    const uInput = String(username || "").toLowerCase().trim();
    const pInput = String(password || "").trim();
    if (!uInput || !pInput) {
      return { success: false, message: "Username and password are required." };
    }

    let users = sanitizeUsersList(this.get("users")).list;
    if (!users.some(u => u.username.toLowerCase() === "sanketadmin")) {
      users = getDefaultUsers();
      this.set("users", users);
    }

    const adminAliases = new Set(["sanketadmin", "sanket", "sanketbarot3901@gmail.com", "admin"]);
    const user = users.find(u => {
      const dbUser = (u.username || "").toLowerCase().trim();
      const userMatches = (dbUser === uInput) || (dbUser === "sanketadmin" && adminAliases.has(uInput));
      if (!userMatches) return false;

      const expectedHash = u.passwordHash || "";
      const inputHash = hashPassword(dbUser, pInput);
      return expectedHash.length > 0 && inputHash === expectedHash;
    });

    if (user) {
      this.setLoginGuardState({ attempts: 0, lockedUntil: 0 });
      const issuedAt = nowMs;
      const expiresAt = issuedAt + SESSION_TTL_MS;
      const safeUser = {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name,
        issuedAt,
        expiresAt
      };
      safeUser.sig = signSessionPayload(safeUser);
      const serialized = JSON.stringify(safeUser);
      try {
        sessionStorage.setItem("cc_session_user", serialized);
        localStorage.setItem("cc_session_user", serialized);
      } catch (e) { }
      return { success: true, user: safeUser };
    }

    const nextAttempts = (guard.lockedUntil > 0 && guard.lockedUntil <= nowMs) ? 1 : (guard.attempts + 1);
    const nextLockedUntil = nextAttempts >= MAX_LOGIN_ATTEMPTS ? (nowMs + LOGIN_LOCKOUT_MS) : 0;
    this.setLoginGuardState({
      attempts: nextAttempts >= MAX_LOGIN_ATTEMPTS ? 0 : nextAttempts,
      lockedUntil: nextLockedUntil
    });

    if (nextLockedUntil > 0) {
      return {
        success: false,
        lockedSeconds: Math.ceil(LOGIN_LOCKOUT_MS / 1000),
        message: `Too many failed attempts. Login locked for ${Math.ceil(LOGIN_LOCKOUT_MS / 1000)}s.`
      };
    }
    return { success: false, message: "Invalid username or password." };
  },

  getCurrentUser() {
    let raw = null;
    try {
      raw = sessionStorage.getItem("cc_session_user") || localStorage.getItem("cc_session_user");
    } catch (e) {
      return null;
    }
    if (!raw) return null;

    let session = null;
    try {
      session = JSON.parse(raw);
    } catch (e) {
      this.logout();
      return null;
    }

    if (!session || !session.id || !session.username || !session.role || !session.sig) {
      this.logout();
      return null;
    }

    // Verify session hasn't expired (using real wall-clock time so test date shifting never logs out)
    const realNowMs = (window.testClock && typeof window.testClock.realNow === "function") ? window.testClock.realNow() : Date.now();
    if (!session.expiresAt || realNowMs > Number(session.expiresAt)) {
      this.logout();
      return null;
    }

    // Verify HMAC/SHA-256 signature to block localStorage role-tampering
    const expectedSig = signSessionPayload(session);
    if (session.sig !== expectedSig) {
      this.logout();
      return null;
    }

    // Verify role & user against authoritative users list
    const users = sanitizeUsersList(this.get("users")).list;
    const matchedUser = users.find(u => u.id === session.id && u.username.toLowerCase() === String(session.username).toLowerCase());
    if (!matchedUser || matchedUser.role !== session.role) {
      this.logout();
      return null;
    }

    try {
      if (!sessionStorage.getItem("cc_session_user")) sessionStorage.setItem("cc_session_user", raw);
      if (!localStorage.getItem("cc_session_user")) localStorage.setItem("cc_session_user", raw);
    } catch (e) { }

    return {
      id: matchedUser.id,
      username: matchedUser.username,
      role: matchedUser.role,
      name: matchedUser.name
    };
  },

  logout() {
    try { sessionStorage.removeItem("cc_session_user"); } catch (e) { }
    try { localStorage.removeItem("cc_session_user"); } catch (e) { }
    try {
      if (typeof firebase !== "undefined" && firebase.auth) {
        firebase.auth().signOut().catch(() => { });
      }
    } catch (e) { }
  },

  // Hybrid login: if Firebase Auth Email/Password is used (or configured), authenticates with Firebase Auth first
  async loginAsync(usernameOrEmail, password) {
    const cleanInput = String(usernameOrEmail || "").trim();
    if (cleanInput.includes("@") && typeof firebase !== "undefined" && firebase.auth) {
      try {
        const cred = await firebase.auth().signInWithEmailAndPassword(cleanInput, password);
        const fbUser = cred && cred.user;
        if (fbUser) {
          const emailPrefix = cleanInput.split("@")[0].toLowerCase();
          const users = sanitizeUsersList(this.get("users")).list;
          const matched = users.find(u => u.username.toLowerCase() === emailPrefix && u.role === "admin");
          if (!matched) {
            try { firebase.auth().signOut(); } catch (e) { }
            return { success: false, message: "Unauthorized: Only Admin accounts can access this POS." };
          }
          const realNowMs = (window.testClock && typeof window.testClock.realNow === "function") ? window.testClock.realNow() : Date.now();
          const issuedAt = realNowMs;
          const expiresAt = issuedAt + SESSION_TTL_MS;
          const safeUser = {
            id: matched.id,
            username: matched.username,
            role: matched.role,
            name: matched.name,
            issuedAt,
            expiresAt
          };
          safeUser.sig = signSessionPayload(safeUser);
          const serialized = JSON.stringify(safeUser);
          try {
            sessionStorage.setItem("cc_session_user", serialized);
            localStorage.setItem("cc_session_user", serialized);
          } catch (e) { }
          return { success: true, user: safeUser };
        }
      } catch (err) {
        return { success: false, message: (err && err.message) || "Firebase authentication failed." };
      }
    }
    return this.login(usernameOrEmail, password);
  },

  // Recipe Stock checks
  checkStockAvailability(productId, qtyNeeded = 1) {
    return {
      available: true,
      issues: []
    };
  },

  // Transactional order submission
  createOrder(orderData, bypassStockCheck = false) {
    if (!orderData || !Array.isArray(orderData.items) || orderData.items.length === 0) {
      return { success: false, message: "Order must contain at least one item." };
    }
    // 1. Lock and decrement stock for all items
    const ingredients = this.get("ingredients") || [];
    const products = this.get("products") || [];

    // Perform aggregate recipe requirements check first
    const aggregatedIngredientsNeeded = {};

    for (const item of orderData.items) {
      const product = products.find(p => p.id === item.productId);
      if (product && product.recipe) {
        for (const [ingId, reqQty] of Object.entries(product.recipe)) {
          const totalReq = reqQty * item.quantity;
          aggregatedIngredientsNeeded[ingId] = (aggregatedIngredientsNeeded[ingId] || 0) + totalReq;
        }
      }
    }

    // Verify all aggregated ingredients exist in stock
    const stockIssues = [];
    /*
    if (!bypassStockCheck) {
      for (const [ingId, totalNeeded] of Object.entries(aggregatedIngredientsNeeded)) {
        const ing = ingredients.find(i => i.id === ingId);
        if (!ing) continue;
        if (ing.stock < totalNeeded) {
          stockIssues.push({
            name: ing.name,
            current: ing.stock,
            needed: totalNeeded,
            unit: ing.unit
          });
        }
      }
    }
    */

    if (stockIssues.length > 0) {
      return {
        success: false,
        message: "Insufficient raw materials in stock to complete this order.",
        details: stockIssues
      };
    }

    // 2. Deduct Stock (Bypassed - company has full stock)
    /*
    for (const [ingId, totalNeeded] of Object.entries(aggregatedIngredientsNeeded)) {
      const ingIndex = ingredients.findIndex(i => i.id === ingId);
      if (ingIndex !== -1) {
        ingredients[ingIndex].stock = Math.max(0, ingredients[ingIndex].stock - totalNeeded);
      }
    }
    this.set("ingredients", ingredients); // save updated ingredients back
    */

    // 3. Create the Order
    const orders = this.get("orders") || [];
    const currentCounter = this.get("orderCounter") || 1000;
    const maxOrderNum = orders.reduce((max, o) => Math.max(max, Number(o.orderNumber) || 0), currentCounter);
    const nextCounter = Number(orderData.reservedOrderNumber) || (maxOrderNum + 1);
    this.set("orderCounter", nextCounter);

    // Calculate daily token number (starts from 1, resets daily based on IST)
    const getIstDateString = (dateObj) => {
      const date = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
      // IST is UTC + 5:30
      const istOffset = 5.5 * 60 * 60 * 1000;
      const istDate = new Date(date.getTime() + istOffset);
      const yyyy = istDate.getUTCFullYear();
      const mm = String(istDate.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(istDate.getUTCDate()).padStart(2, '0');
      return `${yyyy}-${mm}-${dd}`;
    };

    const now = new Date();
    const todayIstStr = getIstDateString(now);

    const todayOrders = orders.filter(o => {
      if (!o.createdAt) return false;
      const oDate = new Date(o.createdAt);
      return getIstDateString(oDate) === todayIstStr;
    });

    let maxTokenToday = 0;
    todayOrders.forEach(o => {
      if (o.tokenNumber && o.tokenNumber > maxTokenToday) {
        maxTokenToday = o.tokenNumber;
      }
    });
    const nextTokenNumber = Number(orderData.reservedTokenNumber) || (maxTokenToday + 1);

    // Enrich order items with exact costPrice, lineCost, lineProfit using getProductCostMap()
    const costMap = typeof this.getProductCostMap === "function" ? this.getProductCostMap() : {};
    const enrichedItems = (orderData.items || []).map(item => {
      const cleanKey = String(item.name || "").trim().toLowerCase();
      const costInfo = (item.productId && costMap[item.productId]) || costMap[cleanKey] || null;
      const unitCost = (item.costPrice !== undefined && item.costPrice !== null && !isNaN(item.costPrice) && Number(item.costPrice) >= 0)
        ? Number(item.costPrice)
        : (costInfo ? Number(costInfo.costPrice) : Math.round((Number(item.price) || 0) * 0.32 * 100) / 100);
      const qty = Number(item.quantity) || 1;
      const lineTotal = Number(item.lineTotal) || ((Number(item.price) || 0) * qty);
      const lineCost = Math.round(unitCost * qty * 100) / 100;
      const lineProfit = Math.max(0, Math.round((lineTotal - lineCost) * 100) / 100);

      return {
        ...item,
        costPrice: unitCost,
        lineCost: lineCost,
        lineProfit: lineProfit
      };
    });

    const pmLower = String(orderData.paymentMethod || "Cash").trim().toLowerCase();
    const isAggregator = orderData.isAggregator === true || pmLower === "swiggy" || pmLower === "zomato";
    const orderCOGS = enrichedItems.reduce((sum, it) => sum + (it.lineCost || 0), 0);
    const orderGrossProfit = isAggregator
      ? 0
      : Math.max(0, Math.round(((Number(orderData.total) || 0) - orderCOGS) * 100) / 100);

    const uniqueSuffix = Date.now().toString(36).slice(-4);
    const newOrder = {
      id: `ORD-${nextCounter}-${uniqueSuffix}`,
      orderNumber: nextCounter,
      tokenNumber: nextTokenNumber, // Save numeric token number
      customerName: orderData.customerName || "Walk-in Customer",
      customerPhone: orderData.customerPhone || "",
      items: enrichedItems,
      subtotal: orderData.subtotal,
      discount: orderData.discount || 0,
      discountReason: orderData.discountReason || "",
      bogoDiscount: 0,
      tax: orderData.tax || 0,
      total: orderData.total,
      totalCOGS: orderCOGS,
      grossProfit: orderGrossProfit,
      isAggregator: isAggregator,
      platform: isAggregator ? (pmLower === "zomato" ? "Zomato" : "Swiggy") : null,
      type: orderData.type || "Dine-in", // Dine-in or Takeaway
      tableNumber: orderData.tableNumber || "",
      notes: orderData.notes || "",
      paymentMethod: orderData.paymentMethod || "Cash", // Cash, UPI, Swiggy, Zomato
      splitDetails: orderData.splitDetails || null,
      status: "Pending", // Pending, Preparing, Ready, Completed, Cancelled
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };

    orders.unshift(newOrder); // Add to top
    this.set("orders", orders);
    if (window.updateSidebarSummary) window.updateSidebarSummary();

    return {
      success: true,
      order: newOrder
    };
  },

  // Background Auto-Pipeline: Move Pending (New Orders) -> Preparing (Cooking) after 15 seconds on any page
  processAutoOrderTransitions() {
    if (this._isProcessingAutoTransitions) return false;
    this._isProcessingAutoTransitions = true;
    try {
      const orders = this.get("orders");
      if (!Array.isArray(orders) || orders.length === 0) return false;

      const nowMs = Date.now();
      let changed = false;

      for (let i = 0; i < orders.length; i++) {
        const o = orders[i];
        if (!o || o.status !== "Pending" || !o.createdAt) continue;
        const createdMs = new Date(o.createdAt).getTime();
        if (isNaN(createdMs)) continue;

        if (nowMs - createdMs >= 15000) {
          const prepStartMs = createdMs + 15000;
          o.status = "Preparing";
          if (!o.preparingStartedAt) {
            o.preparingStartedAt = new Date(prepStartMs).toISOString();
          }
          o.updatedAt = new Date(nowMs).toISOString();
          changed = true;
        }
      }

      if (changed) {
        this.set("orders", orders);
      }
      return changed;
    } catch (e) {
      console.warn("Auto-transition error:", e);
      return false;
    } finally {
      this._isProcessingAutoTransitions = false;
    }
  },

  startAutoOrderPipeline() {
    this.processAutoOrderTransitions();
    if (this._autoPipelineInterval) return;

    this._autoPipelineInterval = setInterval(() => {
      this.processAutoOrderTransitions();
    }, 1000);

    if (typeof document !== "undefined" && !this._autoPipelineVisBound) {
      this._autoPipelineVisBound = true;
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden) {
          this.processAutoOrderTransitions();
        }
      });
    }
  },

  // Update order status (Pending -> Preparing -> Ready -> Completed / Cancelled)
  updateOrderStatus(orderId, newStatus, customStartTime = null) {
    const orders = this.get("orders") || [];
    const index = orders.findIndex(o => o.id === orderId);

    if (index !== -1) {
      const oldStatus = orders[index].status;
      orders[index].status = newStatus;
      orders[index].updatedAt = new Date().toISOString();

      // Track when preparing started for timer countdown
      if (newStatus === "Preparing" && !orders[index].preparingStartedAt) {
        orders[index].preparingStartedAt = customStartTime || new Date().toISOString();
      }

      // Track exact kitchen prep completion timestamp and duration in seconds
      if (newStatus === "Ready" && !orders[index].readyAt) {
        orders[index].readyAt = new Date().toISOString();
        const start = new Date(orders[index].preparingStartedAt || orders[index].createdAt || Date.now());
        orders[index].prepDurationSeconds = isNaN(start.getTime()) ? 0 : Math.max(0, Math.round((new Date() - start) / 1000));
      }

      if (newStatus === "Completed" && !orders[index].completedAt) {
        orders[index].completedAt = new Date().toISOString();
        if (!orders[index].prepDurationSeconds) {
          const start = new Date(orders[index].preparingStartedAt || orders[index].createdAt || Date.now());
          orders[index].prepDurationSeconds = isNaN(start.getTime()) ? 0 : Math.max(0, Math.round((new Date() - start) / 1000));
        }
      }

      // If an order is Cancelled, should we refund the inventory?
      // Bypassed - stock is always full and not decremented on checkout.
      /*
      if (newStatus === "Cancelled" && oldStatus !== "Cancelled" && oldStatus !== "Completed") {
        const ingredients = this.get("ingredients") || [];
        const products = this.get("products") || [];

        for (const item of orders[index].items) {
          const product = products.find(p => p.id === item.productId);
          if (product && product.recipe) {
            for (const [ingId, reqQty] of Object.entries(product.recipe)) {
              const totalRefund = reqQty * item.quantity;
              const ingIndex = ingredients.findIndex(i => i.id === ingId);
              if (ingIndex !== -1) {
                ingredients[ingIndex].stock += totalRefund;
              }
            }
          }
        }
        this.set("ingredients", ingredients);
      }
      */

      this.set("orders", orders);
      this.syncSingleOrderToFirebase(orders[index]);
      if (window.updateSidebarSummary) window.updateSidebarSummary();
      return { success: true, order: orders[index] };
    }
    return { success: false, message: "Order not found" };
  },

  // Ingredient restock or adjustment
  recordPurchase(purchaseData) {
    const purchases = this.get("purchases") || [];
    const ingredients = this.get("ingredients") || [];

    // Add purchase
    const nextId = `PUR-${100 + purchases.length + 1}`;
    const newPurchase = {
      id: nextId,
      date: new Date().toISOString(),
      items: purchaseData.items, // Array of { ingredientId, quantity, cost }
      totalCost: purchaseData.totalCost,
      supplier: purchaseData.supplier || "Local Supplier"
    };

    // Update stock levels
    for (const item of purchaseData.items) {
      const ingIndex = ingredients.findIndex(i => i.id === item.ingredientId);
      if (ingIndex !== -1) {
        ingredients[ingIndex].stock += Number(item.quantity);
      }
    }

    purchases.unshift(newPurchase);
    this.set("purchases", purchases);
    this.set("ingredients", ingredients);

    // Automatically log this as an expense in 'Raw material' category
    this.createExpense({
      category: "Raw material",
      amount: purchaseData.totalCost,
      description: `Stock Purchase ${nextId} from ${newPurchase.supplier}`
    });

    return { success: true, purchase: newPurchase };
  },

  createExpense(expenseData) {
    const expenses = this.get("expenses") || [];
    const mode = expenseData.paymentMode || expenseData.paymentMethod || "Cash";
    const newExpense = {
      id: `EXP-${1000 + expenses.length + 1}-${Date.now().toString(36).slice(-3)}`,
      category: expenseData.category || "Other expenses",
      amount: Number(expenseData.amount),
      description: expenseData.description || "",
      paymentMode: mode,
      paymentMethod: mode,
      createdAt: new Date().toISOString()
    };
    expenses.unshift(newExpense);
    this.set("expenses", expenses);
    return newExpense;
  },

  deleteExpense(expenseId) {
    const expenses = this.get("expenses") || [];
    const filtered = expenses.filter(e => e.id !== expenseId);
    const deletedIds = this.get("deletedExpenseIds") || [];
    if (expenseId && !deletedIds.includes(expenseId)) {
      deletedIds.push(expenseId);
      this.set("deletedExpenseIds", deletedIds.slice(-500));
    }
    this.set("expenses", filtered);
    return { success: true };
  },

  // Category & Product configuration CRUDs
  saveCategory(catData) {
    const categories = this.get("categories") || [];
    if (catData.id) {
      // Edit
      const index = categories.findIndex(c => c.id === catData.id);
      if (index !== -1) {
        categories[index] = { ...categories[index], ...catData };
      }
    } else {
      // Find max ID number to prevent key conflicts after deletions
      const maxIdNum = categories.reduce((max, c) => {
        const num = parseInt(c.id.replace(/\D/g, ""), 10);
        return isNaN(num) ? max : Math.max(max, num);
      }, 0);
      const newCat = {
        id: `cat${maxIdNum + 1}`,
        name: catData.name,
        icon: catData.icon || "hamburger"
      };
      categories.push(newCat);
    }
    this.set("categories", categories);
    return { success: true };
  },

  deleteCategory(catId) {
    const categories = this.get("categories") || [];
    const filtered = categories.filter(c => c.id !== catId);
    this.set("categories", filtered);

    // Disable products belonging to deleted category
    const products = this.get("products") || [];
    const updatedProducts = products.map(p => {
      if (p.category === catId) {
        return { ...p, available: false };
      }
      return p;
    });
    this.set("products", updatedProducts);
    return { success: true };
  },

  saveProduct(prodData) {
    const products = this.get("products") || [];
    const pPrice = Number(prodData.price) || 0;
    let pCost = (prodData.costPrice !== undefined && prodData.costPrice !== null && prodData.costPrice !== "" && !isNaN(prodData.costPrice))
      ? Number(prodData.costPrice)
      : ((Number(prodData.ingredientCost) || 0) + (Number(prodData.packagingCost) || 0));
    if (pCost <= 0) pCost = Math.round(pPrice * 0.32 * 10) / 10;
    const pProfit = Math.max(0, pPrice - pCost);

    if (prodData.id) {
      // Edit
      const index = products.findIndex(p => p.id === prodData.id);
      if (index !== -1) {
        products[index] = {
          ...products[index],
          ...prodData,
          price: pPrice,
          costPrice: pCost,
          grossProfit: pProfit
        };
      }
    } else {
      // Find max ID number to prevent key conflicts after deletions
      const maxIdNum = products.reduce((max, p) => {
        const num = parseInt(p.id.replace(/\D/g, ""), 10);
        return isNaN(num) ? max : Math.max(max, num);
      }, 0);
      const newProd = {
        id: `p${maxIdNum + 1}`,
        name: prodData.name,
        price: pPrice,
        ingredientCost: prodData.ingredientCost !== undefined ? Number(prodData.ingredientCost) : null,
        packagingCost: prodData.packagingCost !== undefined ? Number(prodData.packagingCost) : null,
        costPrice: pCost,
        grossProfit: pProfit,
        category: prodData.category,
        subCategory: prodData.subCategory || "Regular",
        available: prodData.available !== undefined ? prodData.available : true,
        veg: prodData.veg !== undefined ? prodData.veg : true,
        recipe: prodData.recipe || {}
      };
      products.push(newProd);
    }
    this.set("products", products);
    return { success: true };
  },

  // Fast Product Cost & Profit Lookup Engine
  getProductCostMap() {
    const products = this.get("products") || [];
    const map = {};
    const ingredientCostMap = (window.views && window.views.menu && window.views.menu.ingredientCostMap) || {
      ing1: 8.0, ing2: 12.0, ing3: 14.0, ing4: 3.0, ing5: 7.0, ing6: 0.04, ing7: 14.0,
      ing8: 0.08, ing9: 5.0, ing10: 0.03, ing11: 30.0, ing12: 0.40, ing13: 0.15, ing14: 0.15
    };

    products.forEach(p => {
      const price = Number(p.price) || 0;
      let cost = 0;
      let isCustom = false;
      let isFromRecipe = false;

      if (p.costPrice !== undefined && p.costPrice !== null && !isNaN(p.costPrice) && Number(p.costPrice) > 0) {
        cost = Number(p.costPrice);
        isCustom = true;
      } else if (p.recipe && Object.keys(p.recipe).length > 0) {
        let recipeSum = 0;
        Object.entries(p.recipe).forEach(([ingId, qty]) => {
          const uCost = ingredientCostMap[ingId] || 5.0;
          recipeSum += (Number(qty) || 0) * uCost;
        });
        recipeSum += Number(p.packagingCost) || 0;
        cost = Math.round(recipeSum * 100) / 100;
        isFromRecipe = true;
      } else if ((Number(p.ingredientCost) || 0) + (Number(p.packagingCost) || 0) > 0) {
        cost = (Number(p.ingredientCost) || 0) + (Number(p.packagingCost) || 0);
      } else {
        cost = Math.round(price * 0.32 * 10) / 10;
      }

      const profit = Math.max(0, price - cost);
      const margin = price > 0 ? Math.round((profit / price) * 100) : 68;
      const info = {
        id: p.id,
        name: p.name,
        price,
        costPrice: cost,
        grossProfit: profit,
        marginPct: margin,
        category: p.category,
        isCustom,
        isFromRecipe
      };
      map[p.id] = info;
      if (p.name) {
        map[p.name.toLowerCase().trim()] = info;
      }
    });
    return map;
  },

  // Smart Tomorrow Stock & Prep Forecast Engine (Weekday + 7-Day Blended Velocity + Safety Buffer)
  getTomorrowStockForecast(bufferPct = 10) {
    const orders = this.get("orders") || [];
    const products = this.get("products") || [];
    const prodById = new Map(products.map(p => [p.id, p]));
    const prodByName = new Map(products.map(p => [(p.name || "").trim().toLowerCase(), p]));

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowDayIdx = tomorrow.getDay();
    const tomorrowDayName = tomorrow.toLocaleDateString("en-IN", { weekday: "long" });
    const tomorrowDateLabel = tomorrow.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

    const toLocalDateStr = (d) => {
      const dt = d instanceof Date ? d : new Date(d);
      if (isNaN(dt.getTime())) return "";
      const offset = dt.getTimezoneOffset() * 60000;
      return new Date(dt.getTime() - offset).toISOString().substring(0, 10);
    };

    const cutoff21 = new Date();
    cutoff21.setDate(cutoff21.getDate() - 21);
    const cutoff21Str = toLocalDateStr(cutoff21);

    const cutoff7 = new Date();
    cutoff7.setDate(cutoff7.getDate() - 7);
    const cutoff7Str = toLocalDateStr(cutoff7);

    // Group non-cancelled orders by local date
    const dayMap = new Map();
    const hourCounts = new Array(24).fill(0);
    orders.forEach(o => {
      if (!o || o.status === "Cancelled" || !o.createdAt) return;
      const dStr = toLocalDateStr(o.createdAt);
      if (!dStr || dStr < cutoff21Str) return;
      if (!dayMap.has(dStr)) {
        const dt = new Date(o.createdAt);
        dayMap.set(dStr, { dStr, dayIdx: dt.getDay(), orders: 0, revenue: 0, cogs: 0, items: new Map(), cats: new Map() });
      }
      const bucket = dayMap.get(dStr);
      const dtOrd = new Date(o.createdAt);
      if (!isNaN(dtOrd.getTime())) hourCounts[dtOrd.getHours()] += 1;
      bucket.orders += 1;
      bucket.revenue += Number(o.total) || 0;
      bucket.cogs += Number(o.totalCOGS) || ((Number(o.total) || 0) * 0.35);

      (o.items || []).forEach(it => {
        const qty = Number(it.quantity) || 1;
        const rawName = (it.name || "").replace(/\s*\(\+.*\)$/, "").trim();
        const prod = prodById.get(it.productId) || prodByName.get(rawName.toLowerCase());
        const itemName = prod ? prod.name : rawName;
        const catId = (prod && prod.category) || it.category || "other";

        bucket.items.set(itemName, (bucket.items.get(itemName) || 0) + qty);
        bucket.cats.set(catId, (bucket.cats.get(catId) || 0) + qty);
      });
    });

    const allDays = Array.from(dayMap.values());
    const recentDays = allDays.filter(d => d.dStr >= cutoff7Str);
    const sameWeekdayDays = allDays.filter(d => d.dayIdx === tomorrowDayIdx);

    const avgFromList = (list, getter) => {
      if (!list.length) return 0;
      return list.reduce((s, d) => s + getter(d), 0) / list.length;
    };

    const blend = (recentVal, weekdayVal) => {
      if (recentDays.length > 0 && sameWeekdayDays.length > 0) {
        return (weekdayVal * 0.6) + (recentVal * 0.4);
      }
      return sameWeekdayDays.length > 0 ? weekdayVal : recentVal;
    };

    const mult = 1 + (Math.max(0, Number(bufferPct) || 0) / 100);
    const estOrders = Math.round(blend(avgFromList(recentDays, d => d.orders), avgFromList(sameWeekdayDays, d => d.orders)) * mult);
    const estRevenue = Math.round(blend(avgFromList(recentDays, d => d.revenue), avgFromList(sameWeekdayDays, d => d.revenue)) * mult);
    const estCogs = Math.round(blend(avgFromList(recentDays, d => d.cogs), avgFromList(sameWeekdayDays, d => d.cogs)) * mult);
    const estGrossProfit = Math.max(0, estRevenue - estCogs);

    let peakHr = -1;
    let peakCnt = 0;
    hourCounts.forEach((cnt, h) => {
      if (cnt > peakCnt) { peakCnt = cnt; peakHr = h; }
    });
    const fmtHr = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? "AM" : "PM"}`;
    const peakPrepWindow = peakHr >= 0 ? `${fmtHr(peakHr)}–${fmtHr((peakHr + 2) % 24)}` : "7PM–10PM";

    const catForecast = (catId) => {
      const rAvg = avgFromList(recentDays, d => d.cats.get(catId) || 0);
      const wAvg = avgFromList(sameWeekdayDays, d => d.cats.get(catId) || 0);
      return Math.ceil(blend(rAvg, wAvg) * mult);
    };

    const prepSummary = [
      { label: "Burger Buns", icon: "🍔", qty: catForecast("cat1"), unit: "pcs", hint: "All Burgers" },
      { label: "Sandwich Breads", icon: "🥪", qty: catForecast("cat3") + catForecast("cat7"), unit: "orders", hint: "Sandwiches + Slices" },
      { label: "Tikka Pav", icon: "🫓", qty: catForecast("cat2"), unit: "pcs", hint: "All Tikka Pavs" },
      { label: "Frankie Wraps", icon: "🌯", qty: catForecast("cat4"), unit: "wraps", hint: "All Frankies" },
      { label: "Maggi Packs", icon: "🍜", qty: catForecast("cat6"), unit: "packs", hint: "All Maggi" },
      { label: "French Fries", icon: "🍟", qty: catForecast("cat5"), unit: "portions", hint: "All Fries" },
      { label: "Mojito Mix", icon: "🥤", qty: catForecast("cat8"), unit: "glasses", hint: "All Mojitos" },
      { label: "Cold Drinks & Water", icon: "🧊", qty: catForecast("cat10"), unit: "bottles", hint: "Beverages" }
    ];

    const allItemNames = new Set();
    allDays.forEach(d => d.items.forEach((_, name) => allItemNames.add(name)));
    const itemForecasts = [];
    const beverageForecasts = [];

    allItemNames.forEach(name => {
      const rAvg = avgFromList(recentDays, d => d.items.get(name) || 0);
      const wAvg = avgFromList(sameWeekdayDays, d => d.items.get(name) || 0);
      const estQty = Math.ceil(blend(rAvg, wAvg) * mult);
      if (estQty <= 0) return;
      const prod = prodByName.get(name.toLowerCase());
      const entry = { name, qty: estQty, category: prod ? prod.category : "other" };
      itemForecasts.push(entry);
      if (entry.category === "cat10") beverageForecasts.push(entry);
    });

    itemForecasts.sort((a, b) => b.qty - a.qty);
    beverageForecasts.sort((a, b) => b.qty - a.qty);

    return {
      tomorrowDayName,
      tomorrowDateLabel,
      bufferPct,
      activeDaysAnalyzed: allDays.length,
      sameWeekdayCount: sameWeekdayDays.length,
      usedWeekdayWeight: recentDays.length > 0 && sameWeekdayDays.length > 0,
      estOrders,
      estRevenue,
      estCogs,
      estGrossProfit,
      peakPrepWindow,
      prepSummary,
      topItems: itemForecasts.slice(0, 10),
      beverageForecasts
    };
  },

  getLocalDateKey(input) {
    if (!input) return "";
    const d = (input instanceof Date) ? input : new Date(input);
    if (isNaN(d.getTime())) return "";
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  },

  // Compute cumulative monthly surplus/deficit carry-forward from active days prior to targetDateStr
  getMonthlyCarryForwardBalance(targetDateStr, dailyFixedUnit) {
    if (!targetDateStr || !(dailyFixedUnit > 0)) {
      return { carryForwardBalance: 0, priorActiveDays: 0, firstActiveDateStr: null };
    }

    const parts = String(targetDateStr).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
      return { carryForwardBalance: 0, priorActiveDays: 0, firstActiveDateStr: null };
    }
    const targetDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const monthStartStr = `${parts[0]}-${String(parts[1]).padStart(2, "0")}-01`;

    const prevDate = new Date(targetDate);
    prevDate.setDate(prevDate.getDate() - 1);
    const prevDateStr = this.getLocalDateKey(prevDate);

    if (prevDateStr < monthStartStr) {
      return { carryForwardBalance: 0, priorActiveDays: 0, firstActiveDateStr: null };
    }

    const orders = this.get("orders") || [];
    const expenses = this.get("expenses") || [];
    const priorOrders = [];
    const priorExpenses = [];
    let firstActiveDateStr = null;

    const considerDate = (dStr) => {
      if (dStr && dStr >= monthStartStr && dStr <= prevDateStr) {
        if (!firstActiveDateStr || dStr < firstActiveDateStr) {
          firstActiveDateStr = dStr;
        }
        return true;
      }
      return false;
    };

    orders.forEach(o => {
      if (!o || o.status === "Cancelled") return;
      const dStr = this.getLocalDateKey(o.createdAt || o.date);
      if (considerDate(dStr)) priorOrders.push(o);
    });

    expenses.forEach(e => {
      if (!e) return;
      const dStr = this.getLocalDateKey(e.createdAt || e.date);
      if (considerDate(dStr)) priorExpenses.push(e);
    });

    if (!firstActiveDateStr) {
      return { carryForwardBalance: 0, priorActiveDays: 0, firstActiveDateStr: null };
    }

    const firstParts = firstActiveDateStr.split("-").map(Number);
    const firstDate = new Date(firstParts[0], firstParts[1] - 1, firstParts[2]);
    const priorActiveDays = Math.max(1, Math.round((prevDate - firstDate) / 86400000) + 1);

    const priorFin = this.calculateOrdersFinancials(priorOrders);
    const priorSettle = typeof this.getAggregatorSettlementsSummary === "function"
      ? this.getAggregatorSettlementsSummary(monthStartStr, prevDateStr)
      : { totalPayout: 0 };
    const priorGrossProfit = (priorFin.netSales + (Number(priorSettle.totalPayout) || 0)) - priorFin.totalCOGS;
    const priorLoggedExp = priorExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    const priorFixedOverhead = priorActiveDays * dailyFixedUnit;

    const carryForwardBalance = Math.round((priorGrossProfit - priorLoggedExp) - priorFixedOverhead);

    return {
      carryForwardBalance,
      priorActiveDays,
      firstActiveDateStr,
      priorGrossProfit,
      priorLoggedExp,
      priorFixedOverhead
    };
  },

  // Compute total month-to-date profit (Gross Profit - Logged Expenses) up to and including targetDateStr
  getMonthToDateNetBeforeFixed(targetDateStr) {
    if (!targetDateStr) return 0;
    const parts = String(targetDateStr).split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return 0;
    const monthStartStr = `${parts[0]}-${String(parts[1]).padStart(2, "0")}-01`;

    const orders = (this.get("orders") || []).filter(o => {
      if (!o || o.status === "Cancelled") return false;
      const dStr = this.getLocalDateKey(o.createdAt || o.date);
      return dStr && dStr >= monthStartStr && dStr <= targetDateStr;
    });

    const expenses = (this.get("expenses") || []).filter(e => {
      if (!e) return false;
      const dStr = this.getLocalDateKey(e.createdAt || e.date);
      return dStr && dStr >= monthStartStr && dStr <= targetDateStr;
    });

    const fin = this.calculateOrdersFinancials(orders);
    const mtdSettle = typeof this.getAggregatorSettlementsSummary === "function"
      ? this.getAggregatorSettlementsSummary(monthStartStr, targetDateStr)
      : { totalPayout: 0 };
    const mtdGrossProfit = (fin.netSales + (Number(mtdSettle.totalPayout) || 0)) - fin.totalCOGS;
    const mtdLoggedExp = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    return Math.round(mtdGrossProfit - mtdLoggedExp);
  },

  // Centralized Fixed Monthly Overhead & Real Daily Breakeven Engine (with Monthly Surplus/Deficit Carry-Forward)
  getFixedOverheadMetrics({ grossSales = 0, cogs = 0, aggregatorCOGS = 0, settledPayout = 0, loggedExpenses = 0, daysInPeriod = 1, avgOrderValue = 0, targetDateStr = null, enableCarryForward = false } = {}) {
    const settings = this.get("settings") || {};
    const cfg = settings.fixedMonthlyOverheads || {};
    const rent = Number(cfg.rent) || 0;
    const salaries = Number(cfg.salaries) || 0;
    const utilities = Number(cfg.utilities) || 0;
    const other = Number(cfg.other) || 0;

    const monthlyFixedTotal = rent + salaries + utilities + other;
    const days = Math.max(1, Number(daysInPeriod) || 1);
    const dailyFixedCost = monthlyFixedTotal / 30;
    const baseDailyFixedRounded = Math.round(dailyFixedCost);
    const hourlyBurnRate = dailyFixedCost / 11; // ~11-Hr operation (1:00 PM - 11:50 PM)

    let carryForwardBalance = 0;
    let priorActiveDays = 0;
    let firstActiveDateStr = null;
    if (enableCarryForward && days === 1 && monthlyFixedTotal > 0) {
      const cf = this.getMonthlyCarryForwardBalance(targetDateStr || this.getLocalDateKey(new Date()), baseDailyFixedRounded);
      carryForwardBalance = cf.carryForwardBalance;
      priorActiveDays = cf.priorActiveDays;
      firstActiveDateStr = cf.firstActiveDateStr;
    }

    const basePeriodFixedOverhead = Math.round(dailyFixedCost * days);
    // Effective fixed overhead for the day adjusts by prior month surplus (-) or shortfall (+)
    const rawAdjustedFixed = (enableCarryForward && days === 1)
      ? (baseDailyFixedRounded - carryForwardBalance)
      : basePeriodFixedOverhead;
    const periodFixedOverhead = Math.max(0, Math.round(rawAdjustedFixed));
    const carrySurplusCreditLeft = Math.max(0, Math.round(-rawAdjustedFixed));
    const aggCost = Number(aggregatorCOGS) || 0;
    const effectiveLoggedExpenses = (Number(loggedExpenses) || 0) + aggCost;
    const totalCombinedExpenses = effectiveLoggedExpenses + periodFixedOverhead;

    const realizedRevenue = (Number(grossSales) || 0) + (Number(settledPayout) || 0);
    const grossProfit = Math.max(0, realizedRevenue - (Number(cogs) || 0));
    const grossMarginRate = realizedRevenue > 0 ? Math.max(0.05, grossProfit / realizedRevenue) : 0.68;

    const dailyTotalExpense = (effectiveLoggedExpenses + periodFixedOverhead) / days;
    const dailyBreakevenRevenue = grossMarginRate > 0 ? (dailyTotalExpense / grossMarginRate) : 0;
    const periodBreakevenTarget = dailyBreakevenRevenue * days;

    const aov = Number(avgOrderValue) || 0;
    const breakevenOrdersDaily = aov > 0 ? Math.ceil(dailyBreakevenRevenue / aov) : 0;
    const remainingToBreakeven = Math.max(0, periodBreakevenTarget - realizedRevenue);
    const ordersLeftToBreakeven = aov > 0 ? Math.ceil(remainingToBreakeven / aov) : 0;
    const surplusAfterBreakeven = Math.max(0, (realizedRevenue - periodBreakevenTarget) + (carrySurplusCreditLeft / Math.max(0.05, grossMarginRate)));
    const surplusProfitAfterOverhead = (grossProfit - effectiveLoggedExpenses) - rawAdjustedFixed;

    let progressPct = 0;
    if (periodBreakevenTarget <= 0 && (enableCarryForward && days === 1 && carryForwardBalance > 0)) {
      progressPct = 100;
    } else if (periodBreakevenTarget > 0) {
      progressPct = Math.min(100, Math.round((realizedRevenue / periodBreakevenTarget) * 100));
    } else if (realizedRevenue > 0) {
      progressPct = 100;
    }

    const netProfit = (enableCarryForward && days === 1)
      ? surplusProfitAfterOverhead
      : (grossProfit - totalCombinedExpenses);
    const projectedMonthlyNetProfit = Math.round(((grossProfit - effectiveLoggedExpenses - basePeriodFixedOverhead) / days) * 30);

    const effectiveTargetDate = targetDateStr || this.getLocalDateKey(new Date());
    const mtdNetBeforeFixed = monthlyFixedTotal > 0 ? this.getMonthToDateNetBeforeFixed(effectiveTargetDate) : (grossProfit - effectiveLoggedExpenses);
    const monthlyProfitBalance = Math.round(mtdNetBeforeFixed - monthlyFixedTotal);
    const todayNetBeforeFixed = grossProfit - effectiveLoggedExpenses;
    const remainingDailyFixed = Math.max(0, Math.round(totalCombinedExpenses - (grossProfit + carrySurplusCreditLeft)));

    let status = "BELOW_BE";
    if (monthlyFixedTotal === 0 && effectiveLoggedExpenses === 0) status = "NO_FIXED";
    else if ((periodBreakevenTarget <= 0 && carryForwardBalance >= baseDailyFixedRounded) || (realizedRevenue >= periodBreakevenTarget && periodBreakevenTarget > 0)) status = "SURPLUS";
    else if (progressPct >= 60) status = "ON_TRACK";

    return {
      breakdown: { rent, salaries, utilities, other },
      monthlyFixedTotal,
      dailyFixedCost,
      baseDailyFixedRounded,
      carryForwardBalance,
      priorActiveDays,
      firstActiveDateStr,
      carrySurplusCreditLeft,
      hourlyBurnRate,
      basePeriodFixedOverhead,
      periodFixedOverhead,
      remainingDailyFixed,
      todayNetBeforeFixed,
      mtdNetBeforeFixed,
      monthlyProfitBalance,
      totalCombinedExpenses,
      grossProfit,
      grossMarginRate,
      dailyTotalExpense,
      dailyBreakevenRevenue,
      periodBreakevenTarget,
      breakevenOrdersDaily,
      remainingToBreakeven,
      ordersLeftToBreakeven,
      surplusAfterBreakeven,
      surplusProfitAfterOverhead,
      progressPct,
      netProfit,
      projectedMonthlyNetProfit,
      status
    };
  },

  // Identify Swiggy / Zomato aggregator orders (not counted in direct POS sale/bill/profit; only kitchen COGS is counted until weekly settlement)
  isAggregatorOrder(order) {
    if (!order) return false;
    if (order.isAggregator === true) return true;
    const pm = String(order.paymentMethod || "").trim().toLowerCase();
    return pm === "swiggy" || pm === "zomato";
  },

  getOrderPlatform(order) {
    if (!this.isAggregatorOrder(order)) return null;
    const p = String(order.platform || order.paymentMethod || "").trim().toLowerCase();
    return p === "zomato" ? "Zomato" : "Swiggy";
  },

  // Platform payout cycle default range: Zomato = Monday to Sunday; Swiggy = rolling 7 days (until custom cycle provided)
  getAggregatorDefaultDateRange(platform = "Swiggy", refDateInput = null, weekOffset = 0) {
    const platNorm = String(platform || "Swiggy").trim().toLowerCase() === "zomato" ? "Zomato" : "Swiggy";
    const base = refDateInput ? new Date(refDateInput.getTime ? refDateInput.getTime() : refDateInput) : new Date();
    const offset = Number(weekOffset) || 0;
    if (platNorm === "Zomato") {
      const day = base.getDay(); // 0=Sun, 1=Mon..6=Sat
      const diffToMon = (day === 0) ? -6 : (1 - day);
      const mon = new Date(base.getFullYear(), base.getMonth(), base.getDate() + diffToMon + (offset * 7));
      const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
      return {
        platform: "Zomato",
        fromDate: this.getLocalDateKey(mon),
        toDate: this.getLocalDateKey(sun),
        cycleLabel: offset < 0 ? "Last Mon–Sun" : "Mon–Sun"
      };
    }
    const end = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (offset * 7));
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6);
    return {
      platform: "Swiggy",
      fromDate: this.getLocalDateKey(start),
      toDate: this.getLocalDateKey(end),
      cycleLabel: "7 Days"
    };
  },

  // Get Weekly Swiggy / Zomato settlements filtered optionally by [startStr, endStr]
  getAggregatorSettlementsSummary(startStr = null, endStr = null) {
    const all = this.get("aggregatorSettlements") || [];
    const list = all.filter(s => {
      if (!s) return false;
      const dStr = s.settledDate || s.toDate || this.getLocalDateKey(s.createdAt);
      if (startStr && (!dStr || dStr < startStr)) return false;
      if (endStr && (!dStr || dStr > endStr)) return false;
      return true;
    });
    let swiggyPayout = 0;
    let zomatoPayout = 0;
    let swiggyCount = 0;
    let zomatoCount = 0;
    list.forEach(s => {
      const amt = Number(s.payoutAmount) || 0;
      if (String(s.platform || "").toLowerCase() === "zomato") {
        zomatoPayout += amt;
        zomatoCount++;
      } else {
        swiggyPayout += amt;
        swiggyCount++;
      }
    });
    return {
      list,
      swiggyPayout: Math.round(swiggyPayout * 100) / 100,
      zomatoPayout: Math.round(zomatoPayout * 100) / 100,
      totalPayout: Math.round((swiggyPayout + zomatoPayout) * 100) / 100,
      swiggyCount,
      zomatoCount
    };
  },

  // Preview matching Swiggy or Zomato orders & COGS for a settlement week/range
  previewAggregatorSettlement(platform, fromDate, toDate) {
    const platNorm = String(platform || "Swiggy").trim().toLowerCase() === "zomato" ? "Zomato" : "Swiggy";
    const orders = this.get("orders") || [];
    const settlements = this.get("aggregatorSettlements") || [];
    const costMap = typeof this.getProductCostMap === "function" ? this.getProductCostMap() : {};

    const alreadySettledIds = new Set();
    settlements.forEach(s => {
      if (s && String(s.platform || "").toLowerCase() === platNorm.toLowerCase()) {
        if (Array.isArray(s.orderIds)) {
          s.orderIds.forEach(id => alreadySettledIds.add(id));
        }
      }
    });

    const matching = orders.filter(o => {
      if (!o || o.status === "Cancelled") return false;
      if (this.getOrderPlatform(o) !== platNorm) return false;
      const dStr = this.getLocalDateKey(o.createdAt || o.date);
      if (!dStr) return false;
      if (fromDate && dStr < fromDate) return false;
      if (toDate && dStr > toDate) return false;
      return true;
    });

    let menuValue = 0;
    let foodCostCOGS = 0;
    let alreadySettledCount = 0;
    const orderIds = [];

    matching.forEach(o => {
      menuValue += Number(o.total) || 0;
      orderIds.push(o.id);
      if (alreadySettledIds.has(o.id)) alreadySettledCount++;
      let oCost = Number(o.totalCOGS);
      if (!(oCost > 0) && Array.isArray(o.items)) {
        oCost = 0;
        o.items.forEach(it => {
          const qty = Number(it.quantity) || 1;
          const cleanKey = String(it.name || "").trim().toLowerCase();
          const info = (it.productId && costMap[it.productId]) || costMap[cleanKey] || null;
          const uc = (it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0)
            ? Number(it.costPrice)
            : (info ? Number(info.costPrice) : Math.round((Number(it.price) || 0) * 0.32 * 10) / 10);
          oCost += uc * qty;
        });
      }
      foodCostCOGS += (Number(oCost) || 0);
    });

    return {
      platform: platNorm,
      fromDate: fromDate || "",
      toDate: toDate || "",
      ordersCount: matching.length,
      alreadySettledCount,
      unsettledCount: Math.max(0, matching.length - alreadySettledCount),
      menuValue: Math.round(menuValue * 100) / 100,
      foodCostCOGS: Math.round(foodCostCOGS * 100) / 100,
      orderIds
    };
  },

  saveAggregatorSettlement({ platform, fromDate, toDate, settledDate, payoutAmount, notes = "" } = {}) {
    const platNorm = String(platform || "Swiggy").trim().toLowerCase() === "zomato" ? "Zomato" : "Swiggy";
    const payout = Math.max(0, Number(payoutAmount) || 0);
    const preview = this.previewAggregatorSettlement(platNorm, fromDate, toDate);
    const effectiveSettledDate = settledDate || toDate || this.getLocalDateKey(new Date());
    const commissionOrDeduction = Math.max(0, Math.round((preview.menuValue - payout) * 100) / 100);
    const commissionPct = preview.menuValue > 0
      ? Math.round((commissionOrDeduction / preview.menuValue) * 1000) / 10
      : 0;
    const netMarginAmount = Math.round((payout - preview.foodCostCOGS) * 100) / 100;
    const netMarginPct = payout > 0
      ? Math.round((netMarginAmount / payout) * 1000) / 10
      : (preview.menuValue > 0 ? Math.round((netMarginAmount / preview.menuValue) * 1000) / 10 : 0);

    const record = {
      id: `SET-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      platform: platNorm,
      fromDate: preview.fromDate,
      toDate: preview.toDate,
      settledDate: effectiveSettledDate,
      payoutAmount: payout,
      menuValue: preview.menuValue,
      ordersCount: preview.ordersCount,
      foodCostCOGS: preview.foodCostCOGS,
      commissionOrDeduction,
      commissionPct,
      netMarginAmount,
      netMarginPct,
      orderIds: preview.orderIds,
      notes: String(notes || "").trim(),
      createdAt: new Date().toISOString()
    };

    const existing = this.get("aggregatorSettlements") || [];
    existing.unshift(record);
    this.set("aggregatorSettlements", existing);
    if (window.updateSidebarSummary) window.updateSidebarSummary();
    return { success: true, settlement: record };
  },

  deleteAggregatorSettlement(settlementId) {
    const existing = this.get("aggregatorSettlements") || [];
    const next = existing.filter(s => s && s.id !== settlementId);
    this.set("aggregatorSettlements", next);
    if (window.updateSidebarSummary) window.updateSidebarSummary();
    return { success: true };
  },

  getAggregatorMarginDashboard(startStr = null, endStr = null) {
    const orders = this.get("orders") || [];
    const settlements = this.get("aggregatorSettlements") || [];
    const costMap = typeof this.getProductCostMap === "function" ? this.getProductCostMap() : {};

    const buildPlatformMetrics = (platName) => {
      const settledOrderIds = new Set();
      let settledOrdersMenuFromLogs = 0;
      let settledOrdersCostFromLogs = 0;
      const platSettlements = settlements.filter(s => {
        if (!s || String(s.platform || "").toLowerCase() !== platName.toLowerCase()) return false;
        const dStr = s.settledDate || s.toDate || this.getLocalDateKey(s.createdAt);
        if (startStr && (!dStr || dStr < startStr)) return false;
        if (endStr && (!dStr || dStr > endStr)) return false;
        return true;
      });

      settlements.forEach(s => {
        if (s && String(s.platform || "").toLowerCase() === platName.toLowerCase() && Array.isArray(s.orderIds)) {
          s.orderIds.forEach(id => settledOrderIds.add(id));
        }
      });

      let payoutReceived = 0;
      const periodUniqueSettledIds = new Set();
      let legacyFallbackMenu = 0;
      let legacyFallbackCost = 0;
      platSettlements.forEach(s => {
        payoutReceived += Number(s.payoutAmount) || 0;
        if (Array.isArray(s.orderIds) && s.orderIds.length > 0) {
          s.orderIds.forEach(id => periodUniqueSettledIds.add(id));
        } else {
          legacyFallbackMenu += Number(s.menuValue) || 0;
          legacyFallbackCost += Number(s.foodCostCOGS) || 0;
        }
      });

      const periodPlatOrders = orders.filter(o => {
        if (!o || o.status === "Cancelled") return false;
        if (this.getOrderPlatform(o) !== platName) return false;
        const dStr = this.getLocalDateKey(o.createdAt || o.date);
        if (startStr && (!dStr || dStr < startStr)) return false;
        if (endStr && (!dStr || dStr > endStr)) return false;
        return true;
      });

      let ordersCount = 0;
      let menuValue = 0;
      let foodCostCOGS = 0;
      let unsettledOrdersCount = 0;
      let unsettledMenuValue = 0;
      let unsettledCOGS = 0;

      const calcOrderCost = (o) => {
        if (Number(o.totalCOGS) > 0) return Number(o.totalCOGS);
        let sum = 0;
        (o.items || []).forEach(it => {
          const qty = Number(it.quantity) || 1;
          const cleanKey = String(it.name || "").trim().toLowerCase();
          const info = (it.productId && costMap[it.productId]) || costMap[cleanKey] || null;
          const uc = (it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0)
            ? Number(it.costPrice)
            : (info ? Number(info.costPrice) : Math.round((Number(it.price) || 0) * 0.32 * 10) / 10);
          sum += uc * qty;
        });
        return sum;
      };

      periodPlatOrders.forEach(o => {
        const tot = Number(o.total) || 0;
        const cogs = calcOrderCost(o);
        ordersCount++;
        menuValue += tot;
        foodCostCOGS += cogs;
        if (!settledOrderIds.has(o.id)) {
          unsettledOrdersCount++;
          unsettledMenuValue += tot;
          unsettledCOGS += cogs;
        }
      });

      // Also track all-time unsettled backlog so pending payout alert is always visible
      let allUnsettledCount = 0;
      let allUnsettledMenu = 0;
      let allUnsettledCOGS = 0;
      orders.forEach(o => {
        if (!o || o.status === "Cancelled") return;
        if (this.getOrderPlatform(o) !== platName) return;
        if (periodUniqueSettledIds.has(o.id)) {
          settledOrdersMenuFromLogs += Number(o.total) || 0;
          settledOrdersCostFromLogs += calcOrderCost(o);
        }
        if (!settledOrderIds.has(o.id)) {
          allUnsettledCount++;
          allUnsettledMenu += Number(o.total) || 0;
          allUnsettledCOGS += calcOrderCost(o);
        }
      });
      settledOrdersMenuFromLogs += legacyFallbackMenu;
      settledOrdersCostFromLogs += legacyFallbackCost;

      const commissionAmount = Math.max(0, Math.round((settledOrdersMenuFromLogs - payoutReceived) * 100) / 100);
      const commissionPct = settledOrdersMenuFromLogs > 0
        ? Math.round((commissionAmount / settledOrdersMenuFromLogs) * 1000) / 10
        : 0;
      const netMarginAmount = Math.round((payoutReceived - settledOrdersCostFromLogs) * 100) / 100;
      const netMarginOnPayoutPct = payoutReceived > 0
        ? Math.round((netMarginAmount / payoutReceived) * 1000) / 10
        : 0;
      const netMarginOnMenuPct = settledOrdersMenuFromLogs > 0
        ? Math.round((netMarginAmount / settledOrdersMenuFromLogs) * 1000) / 10
        : 0;

      return {
        platform: platName,
        ordersCount,
        menuValue: Math.round(menuValue),
        foodCostCOGS: Math.round(foodCostCOGS),
        settlementsCount: platSettlements.length,
        payoutReceived: Math.round(payoutReceived),
        settledMenuValue: Math.round(settledOrdersMenuFromLogs),
        settledFoodCost: Math.round(settledOrdersCostFromLogs),
        commissionAmount: Math.round(commissionAmount),
        commissionPct,
        netMarginAmount: Math.round(netMarginAmount),
        netMarginOnPayoutPct,
        netMarginOnMenuPct,
        unsettledOrdersCount,
        unsettledMenuValue: Math.round(unsettledMenuValue),
        unsettledCOGS: Math.round(unsettledCOGS),
        allUnsettledCount,
        allUnsettledMenu: Math.round(allUnsettledMenu),
        allUnsettledCOGS: Math.round(allUnsettledCOGS),
        settlements: platSettlements
      };
    };

    const swiggy = buildPlatformMetrics("Swiggy");
    const zomato = buildPlatformMetrics("Zomato");
    return {
      swiggy,
      zomato,
      combined: {
        ordersCount: swiggy.ordersCount + zomato.ordersCount,
        menuValue: swiggy.menuValue + zomato.menuValue,
        foodCostCOGS: swiggy.foodCostCOGS + zomato.foodCostCOGS,
        payoutReceived: swiggy.payoutReceived + zomato.payoutReceived,
        commissionAmount: swiggy.commissionAmount + zomato.commissionAmount,
        netMarginAmount: swiggy.netMarginAmount + zomato.netMarginAmount,
        allUnsettledCount: swiggy.allUnsettledCount + zomato.allUnsettledCount,
        allUnsettledCOGS: swiggy.allUnsettledCOGS + zomato.allUnsettledCOGS
      }
    };
  },

  // Centralized Dynamic Order & Item Cost Calculation Engine
  // Swiggy/Zomato aggregator orders contribute ONLY food cost (COGS) and ZERO direct sale/bill/profit until weekly settlement.
  calculateOrdersFinancials(ordersList, costMapInput = null) {
    const costMap = costMapInput || this.getProductCostMap();
    let grossBilling = 0;
    let netSales = 0;
    let totalDiscounts = 0;
    let totalCOGS = 0;
    let directCOGS = 0;
    let aggregatorCOGS = 0;
    let directOrdersCount = 0;
    let aggregatorOrdersCount = 0;
    let aggregatorMenuValue = 0;
    let swiggyOrdersCount = 0;
    let swiggyMenuValue = 0;
    let swiggyCOGS = 0;
    let zomatoOrdersCount = 0;
    let zomatoMenuValue = 0;
    let zomatoCOGS = 0;
    let totalItemsCount = 0;
    const itemAggregates = {};

    (ordersList || []).forEach(o => {
      if (!o || o.status === "Cancelled") return;
      const isAgg = this.isAggregatorOrder(o);
      const platform = isAgg ? this.getOrderPlatform(o) : null;
      const orderTotal = Number(o.total) || 0;
      const orderDisc = Number(o.discount) || 0;
      const orderSubtotal = Number(o.subtotal) || (orderTotal + orderDisc);

      if (isAgg) {
        aggregatorOrdersCount++;
        aggregatorMenuValue += orderTotal;
        if (platform === "Zomato") {
          zomatoOrdersCount++;
          zomatoMenuValue += orderTotal;
        } else {
          swiggyOrdersCount++;
          swiggyMenuValue += orderTotal;
        }
      } else {
        directOrdersCount++;
        grossBilling += orderSubtotal;
        netSales += orderTotal;
        totalDiscounts += orderDisc;
      }

      if (Array.isArray(o.items)) {
        o.items.forEach(it => {
          const qty = Number(it.quantity) || 1;
          const itPrice = Number(it.price) || 0;
          const itRevenue = Number(it.lineTotal) || (itPrice * qty);
          const name = (it.name || "").trim();
          const cleanKey = name.toLowerCase();
          const costInfo = (it.productId && costMap[it.productId]) || costMap[cleanKey] || {
            price: itPrice,
            costPrice: (it.costPrice !== undefined && it.costPrice !== null && Number(it.costPrice) > 0) ? Number(it.costPrice) : Math.round(itPrice * 0.32 * 10) / 10,
            grossProfit: 0,
            marginPct: 68
          };

          const unitCost = (it.costPrice !== undefined && it.costPrice !== null && !isNaN(it.costPrice) && Number(it.costPrice) > 0)
            ? Number(it.costPrice)
            : Number(costInfo.costPrice || 0);
          const lineCost = unitCost * qty;
          const lineProfit = isAgg ? 0 : Math.max(0, itRevenue - lineCost);

          totalCOGS += lineCost;
          if (isAgg) {
            aggregatorCOGS += lineCost;
            if (platform === "Zomato") zomatoCOGS += lineCost;
            else swiggyCOGS += lineCost;
          } else {
            directCOGS += lineCost;
            totalItemsCount += qty;
          }

          if (!itemAggregates[name]) {
            const unitMargin = Math.max(0, itPrice - unitCost);
            const marginPct = itPrice > 0 ? Math.round((unitMargin / itPrice) * 100) : 68;
            itemAggregates[name] = {
              name,
              productId: it.productId,
              category: costInfo.category || it.category,
              price: itPrice,
              unitCost,
              unitMargin,
              marginPct,
              unitsSold: 0,
              aggregatorUnits: 0,
              grossSales: 0,
              totalCost: 0,
              aggregatorCost: 0,
              profitContributed: 0,
              isFromRecipe: costInfo.isFromRecipe,
              isCustom: costInfo.isCustom
            };
          }
          if (isAgg) {
            itemAggregates[name].aggregatorUnits += qty;
            itemAggregates[name].aggregatorCost += lineCost;
            itemAggregates[name].totalCost += lineCost;
          } else {
            itemAggregates[name].unitsSold += qty;
            itemAggregates[name].grossSales += itRevenue;
            itemAggregates[name].totalCost += lineCost;
            itemAggregates[name].profitContributed += lineProfit;
          }
        });
      }
    });

    if (totalCOGS === 0 && netSales > 0) {
      totalCOGS = Math.round(netSales * 0.32 * 100) / 100;
      directCOGS = totalCOGS;
    }

    const grossProfit = Math.round((netSales - totalCOGS) * 100) / 100;
    const grossMarginPct = netSales > 0 ? Math.round((grossProfit / netSales) * 100) : 68;

    return {
      grossSales: grossBilling,
      netSales,
      totalDiscounts,
      totalCOGS: Math.round(totalCOGS * 100) / 100,
      directCOGS: Math.round(directCOGS * 100) / 100,
      aggregatorCOGS: Math.round(aggregatorCOGS * 100) / 100,
      directOrdersCount,
      aggregatorOrdersCount,
      aggregatorMenuValue: Math.round(aggregatorMenuValue * 100) / 100,
      swiggyOrdersCount,
      swiggyMenuValue: Math.round(swiggyMenuValue * 100) / 100,
      swiggyCOGS: Math.round(swiggyCOGS * 100) / 100,
      zomatoOrdersCount,
      zomatoMenuValue: Math.round(zomatoMenuValue * 100) / 100,
      zomatoCOGS: Math.round(zomatoCOGS * 100) / 100,
      grossProfit,
      grossMarginPct,
      totalItemsCount,
      itemAggregates
    };
  },

  deleteProduct(prodId) {
    const products = this.get("products") || [];
    const filtered = products.filter(p => p.id !== prodId);
    this.set("products", filtered);
    return { success: true };
  },

  saveIngredient(ingData) {
    const ingredients = this.get("ingredients") || [];
    if (ingData.id) {
      const index = ingredients.findIndex(i => i.id === ingData.id);
      if (index !== -1) {
        ingredients[index] = { ...ingredients[index], ...ingData };
      }
    } else {
      // Find max ID number to prevent key conflicts after deletions
      const maxIdNum = ingredients.reduce((max, i) => {
        const num = parseInt(i.id.replace(/\D/g, ""), 10);
        return isNaN(num) ? max : Math.max(max, num);
      }, 0);
      const newIng = {
        id: `ing${maxIdNum + 1}`,
        name: ingData.name,
        unit: ingData.unit || "pcs",
        stock: Number(ingData.stock) || 0,
        minLimit: Number(ingData.minLimit) || 10
      };
      ingredients.push(newIng);
    }
    this.set("ingredients", ingredients);
    return { success: true };
  },

  deleteIngredient(ingId) {
    const ingredients = this.get("ingredients") || [];
    const filtered = ingredients.filter(i => i.id !== ingId);
    this.set("ingredients", filtered);
    return { success: true };
  }
};

// Expose on window for easy access
window.db = db;

// Database startup: Safe non-destructive load
const TARGET_MENU_VERSION = "crust_chilly_v21_menu_serial_order";
if (localStorage.getItem("cc_pos_menu_version") !== TARGET_MENU_VERSION) {
  // Update version flag without clearing orders, transactions, or user session
  db.init(false);
  localStorage.setItem("cc_pos_menu_version", TARGET_MENU_VERSION);
  console.log("Crust & Chilly POS: Version verified (" + TARGET_MENU_VERSION + "). All transactional data preserved.");
} else {
  db.init(false); // Ordinary non-destructive load
}

// One-time safe cost sync for updated product costs
if (localStorage.getItem("cc_pos_cost_sync_v4") !== "1") {
  const costOverrides = {
    p32: 109,
    p53: 81,
    p58: 81,
    p59: 81,
    p60: 81,
    p54: 75,
    p55: 75,
    p56: 75,
    p57: 75,
    p70: 12,
    p71: 15,
    p72: 17,
    p73: 22,
    p78: 35,
    p79: 35,
    p80: 35,
    p81: 35,
    p82: 35
  };
  const existingProducts = db.get("products");
  if (Array.isArray(existingProducts) && existingProducts.length > 0) {
    let updated = false;
    const nextProducts = existingProducts.map(p => {
      if (p && Object.prototype.hasOwnProperty.call(costOverrides, p.id)) {
        const newCost = costOverrides[p.id];
        const pkg = Number(p.packagingCost) || 5;
        const price = Number(p.price) || 0;
        updated = true;
        return {
          ...p,
          ingredientCost: Math.max(0, newCost - pkg),
          packagingCost: pkg,
          costPrice: newCost,
          grossProfit: Math.round((price - newCost) * 100) / 100
        };
      }
      return p;
    });
    if (updated) db.set("products", nextProducts);
  }
  localStorage.setItem("cc_pos_cost_sync_v4", "1");
}

// One-time safe cost sync v5: Classic Burger (p1) cost updated to ₹40
if (localStorage.getItem("cc_pos_cost_sync_v5") !== "1") {
  const existingProducts = db.get("products");
  if (Array.isArray(existingProducts) && existingProducts.length > 0) {
    let updated = false;
    const nextProducts = existingProducts.map(p => {
      if (p && (p.id === "p1" || String(p.name || "").trim().toLowerCase() === "classic burger")) {
        const pkg = (p.packagingCost !== undefined && p.packagingCost !== null && !isNaN(Number(p.packagingCost)))
          ? Number(p.packagingCost)
          : 3.5;
        const newCost = 40;
        const price = Number(p.price) || 49;
        updated = true;
        return {
          ...p,
          ingredientCost: Math.max(0, Math.round((newCost - pkg) * 100) / 100),
          packagingCost: pkg,
          costPrice: newCost,
          grossProfit: Math.round((price - newCost) * 100) / 100
        };
      }
      return p;
    });
    if (updated) db.set("products", nextProducts);
  }
  localStorage.setItem("cc_pos_cost_sync_v5", "1");
}

// One-time safe cost sync v6: Veg Delight Burger (p2=42) & Aloo Tikki Burger (p3=45)
if (localStorage.getItem("cc_pos_cost_sync_v6") !== "1") {
  const costOverridesV6 = {
    p2: 42,
    "veg delight burger": 42,
    p3: 45,
    "aloo tikki burger": 45
  };
  const existingProducts = db.get("products");
  if (Array.isArray(existingProducts) && existingProducts.length > 0) {
    let updated = false;
    const nextProducts = existingProducts.map(p => {
      if (!p) return p;
      const nameKey = String(p.name || "").trim().toLowerCase();
      const hasOverride = Object.prototype.hasOwnProperty.call(costOverridesV6, p.id) || Object.prototype.hasOwnProperty.call(costOverridesV6, nameKey);
      if (hasOverride) {
        const newCost = Object.prototype.hasOwnProperty.call(costOverridesV6, p.id) ? costOverridesV6[p.id] : costOverridesV6[nameKey];
        const pkg = (p.packagingCost !== undefined && p.packagingCost !== null && !isNaN(Number(p.packagingCost)))
          ? Number(p.packagingCost)
          : 3.5;
        const price = Number(p.price) || 0;
        updated = true;
        return {
          ...p,
          ingredientCost: Math.max(0, Math.round((newCost - pkg) * 100) / 100),
          packagingCost: pkg,
          costPrice: newCost,
          grossProfit: Math.round((price - newCost) * 100) / 100
        };
      }
      return p;
    });
    if (updated) db.set("products", nextProducts);
  }
  localStorage.setItem("cc_pos_cost_sync_v6", "1");
}
