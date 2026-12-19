import { ChakConfig, ShopProfile } from '../types';

export const CHAK_CONFIGS: ChakConfig[] = [
  {
    name: "naari",
    urduName: "ناڑی چک",
    data: [
      [18, 10], [17, 10], [16, 10], [15, 10], [14, 10],
      [13, 10], [12, 10], [11, 10], [10, 10],
      [9, 20], [8, 20], [7, 20], [6, 20], [5, 20]
    ]
  },
  {
    name: "kana",
    urduName: "کانا چک",
    data: [
      [18, 10], [17, 10],
      [16, 12], [15, 12],
      [14, 15],
      [13, 20],
      [12, 25], [11, 25], [10, 25], [9, 25], [8, 25], [7, 25], [6, 25], [5, 25]
    ]
  },
  {
    name: "peshawari",
    urduName: "پشاوری چک",
    data: [
      [18, 20], [17, 20], [16, 20], [15, 20], [14, 20],
      [13, 20], [12, 20], [11, 20], [10, 20],
      [9, 20], [8, 20], [7, 20], [6, 20], [5, 20]
    ]
  },
  {
    name: "lakki",
    urduName: "لکی مروت",
    data: [
      [18, 10], [17, 10],
      [16, 12], [15, 12],
      [14, 15],
      [13, 20],
      [12, 25], [11, 25], [10, 25], [9, 25], [8, 25], [7, 25], [6, 25], [5, 25]
    ]
  }
];

export const BASE_OFFSET = 5050;

export const DEFAULT_SHOP_PROFILE: ShopProfile = {
  shopName: "ابوحماد چک ٹمبر اسٹور",
  ownerName: "قدرت اللہ خان",
  phone: "03329106002",
  address: "مین بازار، لکڑی مارکیٹ",
  businessTagline: "ہمارے ہاں ہر قسم کی ناڑی، کانا، پشاوری چک اور معیاری کٹنگ کی لکڑی مناسب ریٹ پر دستیاب ہے۔",
};

const DEVICE_ID_STORAGE_KEY = 'ah_device_id';

export function getDeviceId(): string {
  if (typeof window === 'undefined') return "1001";
  try {
    const saved = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (saved && /^\d{4}$/.test(saved)) {
      return saved;
    }
  } catch {
    // ignore storage access errors
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    tz = '';
  }
  const info = [
    window.screen?.width || 360,
    window.screen?.height || 640,
    window.screen?.colorDepth || 24,
    Math.round((window.devicePixelRatio || 1) * 100),
    nav.platform || '',
    nav.hardwareConcurrency || 0,
    nav.deviceMemory || 0,
    tz,
    nav.language || '',
  ].join('|');

  let hash = 0;
  for (let i = 0; i < info.length; i++) {
    hash = ((hash << 5) - hash) + info.charCodeAt(i);
    hash |= 0;
  }
  const clean = Math.abs(hash).toString().slice(-4).padStart(4, '0');

  try {
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, clean);
  } catch {
    // ignore quota errors
  }
  return clean;
}

export function cleanDigits(str: string): string {
  const normalized = (str || '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
  return normalized.replace(/[^0-9]/g, '');
}

/**
 * Filter out legacy dummy entries like "033" or "0"
 */
function sanitizeBlacklist(list: unknown[]): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map(item => String(item).trim())
    .filter(item => {
      // Discard empty or dummy prefix placeholders
      if (!item || item === "0" || item === "033" || item === "03") return false;
      return true;
    });
}

// Remote blacklist URL: './blacklist.json' works automatically on GitHub Pages & web hosting.
// If wrapping as a local-file APK, you may optionally set your raw GitHub URL below:
export const REMOTE_BLACKLIST_URL = './blacklist.json';
export const GITHUB_RAW_BLACKLIST_URL = '';

export function getRemoteBlacklistCache(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem('remote_admin_blacklist');
    if (saved) {
      return sanitizeBlacklist(JSON.parse(saved));
    }
  } catch {
    // fallback
  }
  return [];
}

export async function syncRemoteBlacklist(): Promise<string[]> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return getRemoteBlacklistCache();
  }
  const targets = [GITHUB_RAW_BLACKLIST_URL, REMOTE_BLACKLIST_URL].filter(Boolean);
  for (const baseUrl of targets) {
    try {
      const sep = baseUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${baseUrl}${sep}t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) continue;
      const data = await res.json();
      if (data && Array.isArray(data.blocked)) {
        const sanitized = sanitizeBlacklist(data.blocked);
        localStorage.setItem('remote_admin_blacklist', JSON.stringify(sanitized));
        return sanitized;
      }
    } catch {
      // try next or keep cached list when offline
    }
  }
  return getRemoteBlacklistCache();
}

export function getBlacklist(): string[] {
  if (typeof window === 'undefined') return [];
  let localList: string[] = [];
  try {
    const saved = localStorage.getItem("admin_blacklist");
    if (saved) {
      const parsed = JSON.parse(saved);
      const sanitized = sanitizeBlacklist(parsed);
      // If sanitized differs from parsed, update storage to remove residual dummy entries
      if (sanitized.length !== parsed.length) {
        saveBlacklist(sanitized);
      }
      localList = sanitized;
    }
  } catch {
    // fallback
  }
  const remoteList = getRemoteBlacklistCache();
  return Array.from(new Set([...remoteList, ...localList]));
}

export function saveBlacklist(list: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = sanitizeBlacklist(list);
    localStorage.setItem("admin_blacklist", JSON.stringify(sanitized));
  } catch {
    // fallback
  }
}

/**
 * Checks if a specific target phone or device matches a single blacklist entry
 */
function isSingleItemMatch(blacklistItem: string, targetPhone: string, targetDeviceId: string): boolean {
  const bClean = blacklistItem.trim().toLowerCase();
  const bDigits = cleanDigits(bClean);

  const phoneDigits = cleanDigits(targetPhone);
  const devClean = targetDeviceId.trim().toLowerCase();

  // 1. Exact match with device ID
  if (devClean && bClean === devClean) {
    return true;
  }

  // 2. Exact match with phone digits
  if (phoneDigits && bDigits) {
    if (phoneDigits === bDigits) return true;

    // Standard 10-digit match (e.g. 03001234567 vs 923001234567 vs 3001234567)
    if (phoneDigits.length >= 10 && bDigits.length >= 10) {
      if (phoneDigits.slice(-10) === bDigits.slice(-10)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Returns true only if the user's phone or device ID is explicitly in the blacklist
 */
export function isUserBlocked(phone: string, deviceId: string): boolean {
  const list = getBlacklist();
  if (list.length === 0) return false;

  for (const item of list) {
    if (isSingleItemMatch(item, phone, deviceId)) {
      return true;
    }
  }
  return false;
}

/**
 * Adds an item (phone or device ID) to blacklist
 */
export function blockItem(item: string): void {
  const clean = item.trim();
  if (!clean) return;
  const list = getBlacklist();

  // Check if already in list
  const exists = list.some(b => isSingleItemMatch(b, clean, clean));
  if (!exists) {
    const updated = [clean, ...list];
    saveBlacklist(updated);
  }
}

/**
 * Removes an item (phone or device ID) from blacklist completely
 */
export function unblockItem(item: string): void {
  const clean = item.trim();
  if (!clean) return;
  const list = getBlacklist();

  const updated = list.filter(entry => {
    // If it matches the item to unblock, remove it
    if (isSingleItemMatch(entry, clean, clean)) {
      return false;
    }
    if (entry.toLowerCase() === clean.toLowerCase()) {
      return false;
    }
    return true;
  });

  saveBlacklist(updated);
}

/**
 * Clear the whole blacklist
 */
export function clearEntireBlacklist(): void {
  saveBlacklist([]);
}

export function generateSecureLicenseCode(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    const num = 100000 + (arr[0] % 900000);
    return String(num);
  }
  const num = 100000 + Math.floor(Math.random() * 900000);
  return String(num);
}

export function calculateExpectedOtp(phone: string, deviceId: string): string {
  const lastFour = cleanDigits(phone).slice(-4);
  const pVal = parseInt(lastFour, 10) || 0;
  const dVal = parseInt(cleanDigits(deviceId), 10) || 0;
  return String(pVal + dVal + BASE_OFFSET);
}

export function verifyCouponCode(code: string, phone: string, deviceId: string): boolean {
  const normalized = cleanDigits(code);
  const cleanCode = (normalized || (code || '').trim()).toUpperCase();
  const expected = calculateExpectedOtp(phone, deviceId);
  return cleanCode === expected;
}

export function formatUrduNumber(num: number | string, decimals = 2): string {
  const val = typeof num === 'string' ? parseFloat(num) : num;
  if (isNaN(val)) return '0';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals === 0 ? 0 : 2,
    maximumFractionDigits: decimals === 0 ? 0 : 2,
  });
}

// Archive.org & Live App Share Links
export const ARCHIVE_ITEM_ID = 'abu-hamad-area-calculator_202612';
export const ARCHIVE_DETAILS_URL = `https://archive.org/details/${ARCHIVE_ITEM_ID}`;
export const ARCHIVE_EMBED_URL = `https://archive.org/embed/${ARCHIVE_ITEM_ID}`;
export const PUBLIC_APP_URL = 'https://ais-pre-bljb2qcbu2gfpnsbnczlaf-333755380292.asia-northeast1.run.app';

export function getShareableAppUrl(): string {
  if (typeof window === 'undefined') return PUBLIC_APP_URL;
  const host = window.location.hostname || '';
  if (!host || host.startsWith('ais-dev-') || host === 'localhost' || host === '127.0.0.1') {
    return PUBLIC_APP_URL;
  }
  return window.location.origin;
}

/**
 * Formats Pakistani / international phone numbers for WhatsApp wa.me links
 * Converts 03001234567 -> 923001234567
 */
export function formatWhatsAppPhone(phone: string): string {
  let digits = cleanDigits(phone);
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = '92' + digits.slice(1);
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = '92' + digits;
  }
  return digits.length >= 10 ? digits : '';
}

/**
 * Opens an external URL cleanly via anchor click without window.open popup blocking
 */
export function openExternalUrl(url: string): void {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        document.body.removeChild(link);
      } catch {
        // ignore
      }
    }, 500);
  } catch {
    window.location.href = url;
  }
}

/**
 * Safe recursive-descent math expression evaluator for Chak Calculator Keypad
 * Supports +, -, *, /, parentheses (), and decimals without eval().
 */
export function evaluateChakExpression(rawExpr: string): number {
  const normalized = (rawExpr || '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');

  if (!normalized) return 0;

  let pos = 0;

  const parseNumber = (): number => {
    const start = pos;
    let seenDot = false;
    while (pos < normalized.length) {
      const ch = normalized[pos];
      if ((ch >= '0' && ch <= '9') || (ch === '.' && !seenDot)) {
        if (ch === '.') seenDot = true;
        pos++;
      } else {
        break;
      }
    }
    if (pos === start) return NaN;
    const val = parseFloat(normalized.slice(start, pos));
    return isNaN(val) ? NaN : val;
  };

  const parseFactor = (): number => {
    if (pos >= normalized.length) return NaN;
    const ch = normalized[pos];
    if (ch === '+') {
      pos++;
      return parseFactor();
    }
    if (ch === '-') {
      pos++;
      return -parseFactor();
    }
    if (ch === '(') {
      pos++;
      const inner = parseExpression();
      if (normalized[pos] === ')') pos++;
      return inner;
    }
    return parseNumber();
  };

  const parseTerm = (): number => {
    let left = parseFactor();
    while (pos < normalized.length) {
      const op = normalized[pos];
      if (op === '*' || op === '/') {
        pos++;
        const right = parseFactor();
        if (isNaN(right)) return left;
        left = op === '*' ? left * right : right === 0 ? 0 : left / right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseExpression = (): number => {
    let left = parseTerm();
    while (pos < normalized.length) {
      const op = normalized[pos];
      if (op === '+' || op === '-') {
        pos++;
        const right = parseTerm();
        if (isNaN(right)) return left;
        left = op === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const result = parseExpression();
  if (!isFinite(result) || isNaN(result)) return 0;
  return Math.max(0, Number(result.toFixed(4)));
}

/**
 * Checks whether Fotwari rate and Hundred rate are an equivalent pair (1 hundred = 100 fotwari)
 */
export function isLinkedRatePair(fotwariRate = 0, hundredRate = 0): boolean {
  if (fotwariRate <= 0 || hundredRate <= 0) return false;
  return Math.abs(hundredRate - fotwariRate * 100) <= Math.max(0.5, fotwariRate * 0.02);
}

/**
 * Computes section rupee total accurately without double-counting when Fotwari & Hundred rates
 * represent the same rate (e.g. 15 Rs/ft === 1500 Rs/hundred).
 */
export function computeSectionSubtotal(
  totalFotwari: number,
  totalHundred: number,
  fotwariRate = 0,
  hundredRate = 0
): number {
  if (fotwariRate > 0 && hundredRate > 0) {
    if (isLinkedRatePair(fotwariRate, hundredRate)) {
      return totalFotwari * fotwariRate;
    }
    return totalFotwari * fotwariRate + totalHundred * hundredRate;
  }
  if (fotwariRate > 0) return totalFotwari * fotwariRate;
  if (hundredRate > 0) return totalHundred * hundredRate;
  return 0;
}

export interface ParsedWhatsAppRegistration {
  name: string;
  phone: string;
  deviceId: string;
}

/**
 * Extracts customer name, phone number, and 4-digit Device ID from pasted WhatsApp messages.
 */
export function parseWhatsAppRegistrationText(rawText: string): ParsedWhatsAppRegistration {
  const text = (rawText || '').replace(/\r/g, '').trim();
  if (!text) {
    return { name: '', phone: '', deviceId: '' };
  }

  let name = '';
  let phone = '';
  let deviceId = '';

  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    const nameMatch = line.match(/^(?:کسٹمر\s*کا\s*)?(?:نام|Name)\s*[:：\-]\s*(.+)$/i);
    if (nameMatch && !name) {
      name = nameMatch[1].trim();
      continue;
    }

    const phoneMatch = line.match(
      /^(?:کسٹمر\s*کا\s*)?(?:موبائل\s*نمبر|موبائل|فون|نمبر|Phone|Mobile|Tel)\s*[:：\-]\s*([+0-9\s\-]{7,24})$/i
    );
    if (phoneMatch && !phone) {
      const digits = cleanDigits(phoneMatch[1]);
      if (digits.startsWith('923') && digits.length === 12) {
        phone = '0' + digits.slice(2);
      } else {
        phone = digits || phoneMatch[1].trim();
      }
      continue;
    }

    const deviceMatch = line.match(
      /^(?:ڈیوائس\s*آئی\s*ڈی|ڈیوائس\s*نمبر|ڈیوائس|آئی\s*ڈی|Device\s*ID|DeviceID|Device)\s*[:：\-]\s*([A-Za-z0-9_\-]{2,16})$/i
    );
    if (deviceMatch && !deviceId) {
      deviceId = deviceMatch[1].trim();
      continue;
    }
  }

  // Fallback inline label matches if message was on one line
  if (!name) {
    const inlineName = text.match(/(?:نام|Name)\s*[:：\-]\s*([^\n\r]+)/i);
    if (inlineName) {
      name = inlineName[1].split(/(?:نمبر|موبائل|فون|ڈیوائس|Phone|Mobile|Device)/i)[0].trim();
    }
  }

  if (!phone) {
    const inlinePhone = text.match(/(?:\+?92[\s\-]?3\d{2}[\s\-]?\d{7}|03\d{2}[\s\-]?\d{7})/);
    if (inlinePhone) {
      const digits = cleanDigits(inlinePhone[0]);
      phone = digits.startsWith('923') && digits.length === 12 ? '0' + digits.slice(2) : digits;
    }
  }

  if (!deviceId) {
    const inlineDevice = text.match(
      /(?:ڈیوائس\s*آئی\s*ڈی|ڈیوائس|Device\s*ID|DeviceID|ID)\s*[:：\-]?\s*([A-Za-z0-9_\-]{3,12})/i
    );
    if (inlineDevice) {
      deviceId = inlineDevice[1].trim();
    } else {
      // Look for standalone 4-digit code not inside phone digits
      const strippedPhone = phone ? text.replace(phone, ' ') : text;
      const fourDigitMatch = strippedPhone.match(/\b(\d{4})\b/);
      if (fourDigitMatch && fourDigitMatch[1] !== '5050') {
        deviceId = fourDigitMatch[1];
      }
    }
  }

  return {
    name: name.slice(0, 100),
    phone: phone.slice(0, 25),
    deviceId: deviceId.slice(0, 32),
  };
}


