import { ARCHIVE_DETAILS_URL, ARCHIVE_ITEM_ID } from './calculator';

export type ArchiveAppKind =
  | 'area'
  | 'chak'
  | 'khanqah'
  | 'hisab'
  | 'graphics'
  | 'generic';

export interface ArchiveAppItem {
  fileName: string;
  title: string;
  urduSubtitle: string;
  description: string;
  sizeBytes: number;
  sizeLabel: string;
  downloadUrl: string;
  detailsUrl: string;
  iconUrl?: string;
  kind: ArchiveAppKind;
  mtime?: number;
}

const ARCHIVE_CACHE_KEY = 'archive_more_apps_cache_v3';

export function formatApkSize(bytes: number): string {
  if (!bytes || bytes <= 0) return 'APK';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function cleanApkTitle(fileName: string): string {
  return fileName
    .replace(/\.apk$/i, '')
    .replace(/\s*\(\d+\)\s*$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeMatchTokens(name: string): string {
  return cleanApkTitle(name)
    .replace(/\b(icon|logo|img|image|app|apk)\b/gi, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function detectAppKind(title: string): { kind: ArchiveAppKind; urduSubtitle: string; description: string } {
  const lower = title.toLowerCase();
  if (
    lower.includes('area') ||
    lower.includes('land') ||
    lower.includes('plot') ||
    lower.includes('marla') ||
    lower.includes('kanal') ||
    lower.includes('survey')
  ) {
    return {
      kind: 'area',
      urduSubtitle: 'زمین، پلاٹ اور رقبے کی پیمائش کا کیلکولیٹر',
      description:
        'زمین، پلاٹ، مثلث اور ٹیڑھے کھیتوں کے رقبے کو کنال، مرلہ، سرسائی اور مربع فٹ میں 100% درستگی سے ناپنے، نقشہ دیکھنے اور HD PDF/JPG رپورٹ واٹس ایپ کرنے کی مکمل آف لائن ایپ۔',
    };
  }
  if (lower.includes('chack') || lower.includes('chak') || lower.includes('timber') || lower.includes('lakri')) {
    return {
      kind: 'chak',
      urduSubtitle: 'لکڑی و چک پیمائش اور خودکار بلنگ ایپ',
      description:
        'ناڑی چک، کانا چک، پشاوری چک اور لکی مروت کے تمام سائز کی پیمائش، فٹواری و سینکڑے کا خودکار حساب، علیحدہ ریٹس، محفوظ بل ریکارڈ اور خوبصورت HD پرنٹ رسید تیار کرنے والی پروفیشنل ایپ۔',
    };
  }
  if (
    lower.includes('khanqah') ||
    lower.includes('falah') ||
    lower.includes('darul') ||
    lower.includes('masjid') ||
    lower.includes('quran') ||
    lower.includes('namaz') ||
    lower.includes('dua') ||
    lower.includes('zikr') ||
    lower.includes('naat') ||
    lower.includes('islam')
  ) {
    return {
      kind: 'khanqah',
      urduSubtitle: 'دینی و روحانی آفیشل اینڈرائیڈ ایپ',
      description:
        'خانقاہ دارالفلاح کی آفیشل اینڈرائیڈ ایپلی کیشن، جس میں مستند دینی و روحانی رہنمائی، بیانات، اوراد و وظائف اور اہم اعلانات آسانی سے دستیاب ہیں۔',
    };
  }
  if (
    lower.includes('khata') ||
    lower.includes('bill') ||
    lower.includes('hisab') ||
    lower.includes('shop') ||
    lower.includes('store') ||
    lower.includes('calc')
  ) {
    return {
      kind: 'hisab',
      urduSubtitle: 'کاروباری حساب کتاب اور بلنگ ایپ',
      description:
        'روزمرہ کاروبار، دکانداروں اور ٹھیکیداروں کے حساب کتاب، کھاتہ جات اور فوری بلنگ کے لیے تیار کردہ آسان اور تیز رفتار ایپ۔',
    };
  }
  if (lower.includes('grfx') || lower.includes('graphic') || lower.includes('design') || lower.includes('studio')) {
    return {
      kind: 'graphics',
      urduSubtitle: 'ابوحماد گرافکس ڈیزائننگ ایپ',
      description:
        'ابوحماد گرافکس اسٹوڈیو کی جانب سے گرافک ڈیزائن اور تخلیقی کاموں کے لیے خصوصی اینڈرائیڈ ایپ۔',
    };
  }
  return {
    kind: 'generic',
    urduSubtitle: 'ابوحماد گرافکس کی آفیشل اینڈرائیڈ ایپ',
    description:
      'ابوحماد گرافکس کی جانب سے تیار کردہ آفیشل اینڈرائیڈ ایپلی کیشن — تیز رفتار، محفوظ اور روزمرہ استعمال کے لیے نہایت آسان۔',
  };
}

function buildDownloadUrl(fileName: string): string {
  return `https://archive.org/download/${ARCHIVE_ITEM_ID}/${encodeURIComponent(fileName)}`;
}

export const DEFAULT_ARCHIVE_APPS: ArchiveAppItem[] = [
  {
    fileName: ' Abu-Hamad Area calculator.apk',
    title: 'Abu-Hamad Area calculator',
    urduSubtitle: 'زمین، پلاٹ اور رقبے کی پیمائش کا کیلکولیٹر',
    description:
      'زمین، پلاٹ، مثلث اور ٹیڑھے کھیتوں کے رقبے کو کنال، مرلہ، سرسائی اور مربع فٹ میں 100% درستگی سے ناپنے، نقشہ دیکھنے اور HD PDF/JPG رپورٹ واٹس ایپ کرنے کی مکمل آف لائن ایپ۔',
    sizeBytes: 9094286,
    sizeLabel: '8.67 MB',
    downloadUrl: buildDownloadUrl(' Abu-Hamad Area calculator.apk'),
    detailsUrl: ARCHIVE_DETAILS_URL,
    kind: 'area',
  },
  {
    fileName: ' Chack Calculator.apk',
    title: 'Chack Calculator',
    urduSubtitle: 'لکڑی و چک پیمائش اور خودکار بلنگ ایپ',
    description:
      'ناڑی چک، کانا چک، پشاوری چک اور لکی مروت کے تمام سائز کی پیمائش، فٹواری و سینکڑے کا خودکار حساب، علیحدہ ریٹس، محفوظ بل ریکارڈ اور خوبصورت HD پرنٹ رسید تیار کرنے والی پروفیشنل ایپ۔',
    sizeBytes: 129652,
    sizeLabel: '127 KB',
    downloadUrl: buildDownloadUrl(' Chack Calculator.apk'),
    detailsUrl: ARCHIVE_DETAILS_URL,
    kind: 'chak',
  },
  {
    fileName: 'Khanqah-Darul-Falah (1).apk',
    title: 'Khanqah Darul Falah',
    urduSubtitle: 'دینی و روحانی آفیشل اینڈرائیڈ ایپ',
    description:
      'خانقاہ دارالفلاح کی آفیشل اینڈرائیڈ ایپلی کیشن، جس میں مستند دینی و روحانی رہنمائی، بیانات، اوراد و وظائف اور اہم اعلانات آسانی سے دستیاب ہیں۔',
    sizeBytes: 7400927,
    sizeLabel: '7.06 MB',
    downloadUrl: buildDownloadUrl('Khanqah-Darul-Falah (1).apk'),
    detailsUrl: ARCHIVE_DETAILS_URL,
    kind: 'khanqah',
  },
];

export function getCachedArchiveApps(): ArchiveAppItem[] {
  if (typeof window === 'undefined') return DEFAULT_ARCHIVE_APPS;
  try {
    const raw = localStorage.getItem(ARCHIVE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback to defaults
  }
  return DEFAULT_ARCHIVE_APPS;
}

interface ArchiveFileEntry {
  name?: string;
  size?: string | number;
  mtime?: string | number;
  format?: string;
}

function findMatchingIconUrl(apkRawName: string, imageEntries: { rawName: string; key: string }[]): string | undefined {
  const apkKey = normalizeMatchTokens(apkRawName);
  if (!apkKey) return undefined;

  // 1. Exact normalized match
  const exact = imageEntries.find((img) => img.key === apkKey);
  if (exact) return buildDownloadUrl(exact.rawName);

  // 2. Partial containment match (e.g. "khanqah.png" matches "Khanqah-Darul-Falah (1).apk")
  const partial = imageEntries.find(
    (img) => img.key.length >= 4 && (apkKey.includes(img.key) || img.key.includes(apkKey))
  );
  if (partial) return buildDownloadUrl(partial.rawName);

  return undefined;
}

export async function fetchArchiveApps(): Promise<{ apps: ArchiveAppItem[]; fromLive: boolean }> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return { apps: DEFAULT_ARCHIVE_APPS, fromLive: false };
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9000);

    const res = await fetch(
      `https://archive.org/metadata/${ARCHIVE_ITEM_ID}?t=${Date.now()}`,
      { cache: 'no-store', signal: controller.signal }
    );
    window.clearTimeout(timer);

    if (!res.ok) {
      return { apps: getCachedArchiveApps(), fromLive: false };
    }

    const data = await res.json();
    const files: ArchiveFileEntry[] = Array.isArray(data?.files) ? data.files : [];

    // Collect any uploaded image files in the Archive folder (png/jpg/webp/svg)
    const imageEntries: { rawName: string; key: string }[] = [];
    files.forEach((f) => {
      const rawName = String(f.name || '');
      if (/\.(png|jpe?g|webp|svg)$/i.test(rawName) && !rawName.includes('__ia_thumb')) {
        const base = rawName.replace(/\.(png|jpe?g|webp|svg)$/i, '');
        imageEntries.push({
          rawName,
          key: normalizeMatchTokens(base),
        });
      }
    });

    const apkFiles = files.filter((f) => {
      const name = String(f.name || '').trim().toLowerCase();
      return name.endsWith('.apk');
    });

    if (apkFiles.length === 0) {
      return { apps: getCachedArchiveApps(), fromLive: false };
    }

    const mapped: ArchiveAppItem[] = apkFiles.map((f) => {
      const rawName = String(f.name || '');
      const title = cleanApkTitle(rawName) || 'Abu-Hamad App';
      const sizeBytes = Number(f.size) || 0;
      const mtime = Number(f.mtime) || 0;
      const { kind, urduSubtitle, description } = detectAppKind(title);
      const matchedIcon = findMatchingIconUrl(rawName, imageEntries);

      return {
        fileName: rawName,
        title,
        urduSubtitle,
        description,
        sizeBytes,
        sizeLabel: formatApkSize(sizeBytes),
        downloadUrl: buildDownloadUrl(rawName),
        detailsUrl: ARCHIVE_DETAILS_URL,
        iconUrl: matchedIcon,
        kind,
        mtime,
      };
    });

    // Keep Area Calculator & Chack Calculator on top, followed by newest uploaded apps first
    const priority = (kind: ArchiveAppKind) =>
      kind === 'area' ? 0 : kind === 'chak' ? 1 : kind === 'khanqah' ? 2 : 3;
    mapped.sort((a, b) => {
      const pDiff = priority(a.kind) - priority(b.kind);
      if (pDiff !== 0) return pDiff;
      return (b.mtime || 0) - (a.mtime || 0);
    });

    try {
      localStorage.setItem(ARCHIVE_CACHE_KEY, JSON.stringify(mapped));
    } catch {
      // ignore quota errors
    }

    return { apps: mapped, fromLive: true };
  } catch {
    return { apps: getCachedArchiveApps(), fromLive: false };
  }
}
