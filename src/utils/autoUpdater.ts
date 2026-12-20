import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

interface OtaConfig {
  appKey: 'calculator' | 'admin';
  versionUrl: string;
  buildVersion: string;
}

interface RemoteVersionManifest {
  version: string;
  url: string;
  publishedAt?: string;
}

const LAST_APPLIED_KEY = 'abuhamad_ota_last_version';
const CHECK_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes between checks

let isChecking = false;
let lastCheckAt = 0;
let initialized = false;
let pendingBundleId: string | null = null;
let toastEl: HTMLDivElement | null = null;

function showUpdateBanner(message: string, onApplyNow?: () => void) {
  if (typeof document === 'undefined') return;
  try {
    if (toastEl && toastEl.parentNode) {
      toastEl.parentNode.removeChild(toastEl);
    }
    const bar = document.createElement('div');
    bar.dir = 'rtl';
    bar.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:14px;z-index:99999;' +
      'background:linear-gradient(90deg,#042f24,#065f46);color:#ffd700;' +
      'border:1.5px solid #ffd700;border-radius:16px;padding:10px 14px;' +
      'display:flex;align-items:center;justify-content:space-between;gap:10px;' +
      'box-shadow:0 12px 30px rgba(0,0,0,0.45);font-family:sans-serif;font-size:12px;font-weight:800;';

    const text = document.createElement('span');
    text.textContent = message;
    text.style.lineHeight = '1.4';
    bar.appendChild(text);

    if (onApplyNow) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'ابھی اپڈیٹ کریں';
      btn.style.cssText =
        'background:#ffd700;color:#042f24;border:none;border-radius:10px;' +
        'padding:6px 10px;font-size:11px;font-weight:900;white-space:nowrap;cursor:pointer;';
      btn.onclick = () => {
        btn.disabled = true;
        btn.textContent = 'اپڈیٹ ہو رہا ہے...';
        onApplyNow();
      };
      bar.appendChild(btn);
    }

    document.body.appendChild(bar);
    toastEl = bar;

    if (!onApplyNow) {
      window.setTimeout(() => {
        if (bar.parentNode) bar.parentNode.removeChild(bar);
      }, 4500);
    }
  } catch {
    // ignore DOM errors
  }
}

async function readLocalOtaConfig(): Promise<OtaConfig | null> {
  try {
    const res = await fetch(`./ota-config.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<OtaConfig>;
    if (!data?.versionUrl || !data.versionUrl.startsWith('https://')) return null;
    return {
      appKey: data.appKey === 'admin' ? 'admin' : 'calculator',
      versionUrl: data.versionUrl,
      buildVersion: String(data.buildVersion || 'builtin'),
    };
  } catch {
    return null;
  }
}

async function checkAndDownloadLiveUpdate(force = false): Promise<void> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (isChecking || pendingBundleId) return;
  if (!force && Date.now() - lastCheckAt < CHECK_COOLDOWN_MS) return;

  isChecking = true;
  lastCheckAt = Date.now();

  try {
    const config = await readLocalOtaConfig();
    if (!config) return;

    const sep = config.versionUrl.includes('?') ? '&' : '?';
    const remoteRes = await fetch(`${config.versionUrl}${sep}t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!remoteRes.ok) return;

    const remote = (await remoteRes.json()) as Partial<RemoteVersionManifest>;
    if (!remote?.version || !remote?.url || !remote.url.startsWith('https://')) return;

    let currentVersion = config.buildVersion;
    try {
      const current = await CapacitorUpdater.current();
      if (current?.bundle?.version && current.bundle.version !== 'builtin') {
        currentVersion = current.bundle.version;
      }
    } catch {
      // keep config.buildVersion
    }

    const lastApplied = localStorage.getItem(LAST_APPLIED_KEY) || '';
    if (remote.version === currentVersion || remote.version === lastApplied) {
      return;
    }

    // Download new live web bundle silently in background
    const bundle = await CapacitorUpdater.download({
      url: remote.url,
      version: remote.version,
    });

    if (!bundle?.id) return;

    // Queue automatically for next launch/background AND offer instant one-tap reload
    await CapacitorUpdater.next({ id: bundle.id });
    pendingBundleId = bundle.id;
    localStorage.setItem(LAST_APPLIED_KEY, remote.version);

    showUpdateBanner('نیا اپڈیٹ ڈاؤنلوڈ ہو گیا ہے! اگلی بار خود لاگو ہو جائے گا۔', () => {
      void CapacitorUpdater.set({ id: bundle.id }).catch(() => {
        showUpdateBanner('براہ کرم ایپ بند کر کے دوبارہ کھولیں۔');
      });
    });
  } catch (err) {
    console.warn('Live OTA update check skipped:', err);
  } finally {
    isChecking = false;
  }
}

export function initNativeLiveAutoUpdater(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  try {
    if (!Capacitor.isNativePlatform()) return;
  } catch {
    return;
  }

  // Always confirm current bundle booted cleanly so rollback protection works properly
  void CapacitorUpdater.notifyAppReady().catch(() => {
    // ignore
  });

  // Check shortly after launch (never blocks offline startup)
  window.setTimeout(() => {
    void checkAndDownloadLiveUpdate(true);
  }, 2500);

  // Re-check whenever phone comes back online or app returns to foreground
  window.addEventListener('online', () => {
    void checkAndDownloadLiveUpdate(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkAndDownloadLiveUpdate(false);
    }
  });
}
