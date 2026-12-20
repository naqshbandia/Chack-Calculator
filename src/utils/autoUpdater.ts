import { Capacitor, registerPlugin } from '@capacitor/core';

interface LiveUpdatePluginInterface {
  getCurrentVersion(): Promise<{ version: string }>;
  notifyAppReady(): Promise<{ ok: boolean }>;
  downloadAndStage(options: {
    url: string;
    version: string;
  }): Promise<{ staged: boolean; version: string; path: string }>;
  applyUpdate(options?: {
    path?: string;
    version?: string;
  }): Promise<{ applied: boolean }>;
}

const LiveUpdate = registerPlugin<LiveUpdatePluginInterface>('LiveUpdate');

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

const CHECK_COOLDOWN_MS = 3 * 60 * 1000; // 3 minutes between checks

let isChecking = false;
let lastCheckAt = 0;
let initialized = false;
let stagedVersion: string | null = null;
let cardEl: HTMLDivElement | null = null;

function showPlayStoreStyleUpdateCard(version: string, onApplyNow: () => void) {
  if (typeof document === 'undefined') return;
  try {
    if (cardEl && cardEl.parentNode) {
      cardEl.parentNode.removeChild(cardEl);
    }

    const card = document.createElement('div');
    card.dir = 'rtl';
    card.style.cssText =
      'position:fixed;left:12px;right:12px;bottom:14px;z-index:99999;' +
      'background:linear-gradient(135deg,#042f24,#064e3b);color:#ffffff;' +
      'border:2px solid #ffd700;border-radius:18px;padding:12px 14px;' +
      'box-shadow:0 14px 36px rgba(0,0,0,0.55);font-family:sans-serif;';

    const top = document.createElement('div');
    top.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;';

    const titleWrap = document.createElement('div');
    const title = document.createElement('div');
    title.textContent = 'نیا اپڈیٹ تیار ہے ✨';
    title.style.cssText = 'color:#ffd700;font-size:13.5px;font-weight:900;line-height:1.3;';
    const sub = document.createElement('div');
    sub.textContent = `ورژن ${version} ڈاؤنلوڈ ہو چکا ہے — تمام بل اور ڈیٹا محفوظ رہے گا۔`;
    sub.style.cssText = 'color:#d1fae5;font-size:11px;font-weight:700;line-height:1.4;margin-top:2px;';
    titleWrap.appendChild(title);
    titleWrap.appendChild(sub);
    top.appendChild(titleWrap);
    card.appendChild(top);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;';

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.textContent = 'ابھی اپڈیٹ کریں';
    applyBtn.style.cssText =
      'flex:1;background:#ffd700;color:#042f24;border:none;border-radius:12px;' +
      'padding:9px 12px;font-size:12px;font-weight:900;cursor:pointer;';
    applyBtn.onclick = () => {
      applyBtn.disabled = true;
      applyBtn.textContent = 'اپڈیٹ لاگو ہو رہا ہے...';
      onApplyNow();
    };

    const laterBtn = document.createElement('button');
    laterBtn.type = 'button';
    laterBtn.textContent = 'بعد میں';
    laterBtn.style.cssText =
      'background:rgba(255,255,255,0.14);color:#e2e8f0;border:1px solid rgba(255,255,255,0.28);' +
      'border-radius:12px;padding:9px 14px;font-size:12px;font-weight:800;cursor:pointer;';
    laterBtn.onclick = () => {
      if (card.parentNode) card.parentNode.removeChild(card);
    };

    actions.appendChild(applyBtn);
    actions.appendChild(laterBtn);
    card.appendChild(actions);

    document.body.appendChild(card);
    cardEl = card;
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
  if (!Capacitor.isPluginAvailable('LiveUpdate')) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (isChecking || stagedVersion) return;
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
      const cur = await LiveUpdate.getCurrentVersion();
      if (cur?.version) currentVersion = cur.version;
    } catch {
      // keep config.buildVersion
    }

    if (remote.version === currentVersion) return;

    const res = await LiveUpdate.downloadAndStage({
      url: remote.url,
      version: remote.version,
    });

    if (!res?.staged) return;
    stagedVersion = res.version;

    showPlayStoreStyleUpdateCard(res.version, () => {
      void LiveUpdate.applyUpdate({ path: res.path, version: res.version }).catch(() => {
        if (cardEl && cardEl.parentNode) cardEl.parentNode.removeChild(cardEl);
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

  // Confirm current bundle booted safely so auto-rollback never triggers on healthy builds
  if (Capacitor.isPluginAvailable('LiveUpdate')) {
    void LiveUpdate.notifyAppReady().catch(() => {
      // ignore
    });
  }

  // Check shortly after launch (never blocks offline startup)
  window.setTimeout(() => {
    void checkAndDownloadLiveUpdate(true);
  }, 2500);

  // Re-check automatically when online or app returns to foreground
  window.addEventListener('online', () => {
    void checkAndDownloadLiveUpdate(false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkAndDownloadLiveUpdate(false);
    }
  });
}
