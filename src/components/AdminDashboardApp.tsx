import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ShieldAlert,
  Ban,
  KeyRound,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  MessageCircle,
  Copy,
  Check,
  Unlock,
  Trash2,
  LogOut,
  Smartphone,
  Download,
  RefreshCw,
  Lock,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  Share,
  X,
  Home,
  Globe,
  Sun,
  Zap,
} from 'lucide-react';
import { auth, getFirebaseProjectId } from '../firebase';
import {
  ADMIN_EMAIL,
  adminDeleteRegistration,
  adminSetBlacklistKey,
  adminToggleUserAccess,
  CloudBlacklistRecord,
  consumeAdminRedirectSignIn,
  ExtraCollectionAlert,
  isAuthorizedAdminUser,
  RegistrationSnapshotEvents,
  signInAdminWithGoogle,
  signInAdminWithGoogleRedirect,
  signOutAdmin,
  subscribeAdminExtraAlerts,
  subscribeAllRegistrations,
  subscribeCloudBlacklist,
  UNAUTHORIZED_DOMAIN_PREFIX,
} from '../services/firebaseService';
import { RegisteredUser } from '../types';
import {
  calculateExpectedOtp,
  formatWhatsAppPhone,
  openExternalUrl,
} from '../utils/calculator';

type AdminKpiView = 'all' | 'pending' | 'verified' | 'suspicious' | 'blacklist';

interface AdminAlertItem {
  id: string;
  kind: 'new_registration' | 'suspicious' | 'extra';
  title: string;
  body: string;
  phone?: string;
  deviceId?: string;
  couponCode?: string;
  targetView: AdminKpiView;
  createdAtLabel: string;
  read: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function playNotificationChime(urgent = false): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime;
    const notes = urgent ? [880, 660, 880] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.3);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1000);
  } catch {
    // Audio playback may be blocked prior to first user interaction
  }
}

async function triggerSystemNotification(
  title: string,
  body: string,
  tag: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: './pwa-192x192.png',
          badge: './pwa-192x192.png',
          tag,
        });
        return;
      }
    }
    new Notification(title, {
      body,
      icon: './pwa-192x192.png',
      tag,
    });
  } catch {
    // Fallback if browser denies constructor inside standalone/worker context
  }
}

export default function AdminDashboardApp() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Top clickable KPI view selector (replaces duplicate bottom tabs)
  const [activeView, setActiveView] = useState<AdminKpiView>('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Compact overlay panels triggered from header controls
  const [showInbox, setShowInbox] = useState(false);
  const [showGenerator, setShowGenerator] = useState(false);
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);

  // Firestore data
  const [customers, setCustomers] = useState<RegisteredUser[]>([]);
  const [cloudBlacklist, setCloudBlacklist] = useState<CloudBlacklistRecord[]>([]);
  const [newBlockKey, setNewBlockKey] = useState('');
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Real-time alert inbox + sound + Android/Browser Notification API
  const [alerts, setAlerts] = useState<AdminAlertItem[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('admin_sound_enabled') !== 'false';
    } catch {
      return true;
    }
  });
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // OTP Generator state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpDevice, setOtpDevice] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // PWA Install State & Wake Lock
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  const showToastMsg = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4500);
  }, []);

  const pushLiveAlert = useCallback((item: AdminAlertItem, urgent = false) => {
    setAlerts((prev) => {
      const deduped = prev.filter((a) => a.id !== item.id);
      return [item, ...deduped].slice(0, 50);
    });
    if (soundEnabledRef.current) {
      playNotificationChime(urgent);
    }
    void triggerSystemNotification(item.title, item.body, item.id);
  }, []);

  useEffect(() => {
    const standaloneCheck =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(Boolean(standaloneCheck));
    setIsIosDevice(/iphone|ipad|ipod/i.test(navigator.userAgent || ''));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });

    void consumeAdminRedirectSignIn()
      .then((u) => {
        if (u) {
          setFirebaseUser(u);
          showToastMsg('✅ گوگل ایڈمن اکاؤنٹ کامیابی سے منسلک ہو گیا!');
        }
      })
      .catch((err) => {
        setAuthError(err instanceof Error ? err.message : 'گوگل سائن ان میں خرابی۔');
      });

    return unsub;
  }, [showToastMsg]);

  const isAuthorizedGoogle = isAuthorizedAdminUser(firebaseUser);

  useEffect(() => {
    if (!authReady || !isAuthorizedGoogle) {
      setCustomers([]);
      setCloudBlacklist([]);
      return;
    }

    const unsubRegs = subscribeAllRegistrations(
      (list: RegisteredUser[], events: RegistrationSnapshotEvents) => {
        setCustomers(list);

        if (!events.isInitial) {
          events.added.forEach((reg) => {
            const alertItem: AdminAlertItem = {
              id: `reg_add_${reg.id || reg.phone}_${Date.now()}`,
              kind: 'new_registration',
              title: `نیا کسٹمر رجسٹرڈ: ${reg.name}`,
              body: `موبائل: ${reg.phone} • ڈیوائس: ${reg.deviceId} • OTP: ${reg.couponCode}`,
              phone: reg.phone,
              deviceId: reg.deviceId,
              couponCode: reg.couponCode,
              targetView: reg.status === 'pending' ? 'pending' : 'all',
              createdAtLabel: reg.registeredAt,
              read: false,
            };
            pushLiveAlert(alertItem, false);
            showToastMsg(`🔔 نیا کسٹمر: ${reg.name} (${reg.phone})`);
          });

          events.suspiciousEscalated.forEach((reg) => {
            const alertItem: AdminAlertItem = {
              id: `reg_susp_${reg.id || reg.phone}_${reg.attempts || 0}_${Date.now()}`,
              kind: 'suspicious',
              title: `⚠️ مشکوک سرگرمی: ${reg.name}`,
              body: `${reg.attempts} غلط OTP کوششیں • موبائل: ${reg.phone} • ڈیوائس: ${reg.deviceId}`,
              phone: reg.phone,
              deviceId: reg.deviceId,
              couponCode: reg.couponCode,
              targetView: 'suspicious',
              createdAtLabel: reg.registeredAt,
              read: false,
            };
            pushLiveAlert(alertItem, true);
            showToastMsg(`⚠️ مشکوک الرٹ: ${reg.name} (${reg.attempts} کوششیں)`);
          });
        }
      },
      (err) => {
        showToastMsg('⚠️ ڈیٹا لوڈ کرنے میں مسئلہ: ' + err.message);
      }
    );

    const unsubBlack = subscribeCloudBlacklist(
      (list) => setCloudBlacklist(list),
      (err) => {
        showToastMsg('⚠️ بلیک لسٹ لوڈ کرنے میں مسئلہ: ' + err.message);
      }
    );

    const unsubExtra = subscribeAdminExtraAlerts((extra: ExtraCollectionAlert) => {
      pushLiveAlert(
        {
          id: `${extra.id}_${Date.now()}`,
          kind: 'extra',
          title: extra.title,
          body: extra.detail,
          phone: extra.phone,
          targetView: 'all',
          createdAtLabel: extra.createdAtLabel,
          read: false,
        },
        false
      );
      showToastMsg(`🔔 ${extra.title}`);
    });

    return () => {
      unsubRegs();
      unsubBlack();
      unsubExtra();
    };
  }, [authReady, isAuthorizedGoogle, pushLiveAlert, showToastMsg]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      const user = await signInAdminWithGoogle();
      if (user) {
        setFirebaseUser(user);
        showToastMsg('✅ گوگل کلاؤڈ ایڈمن پورٹل کھل گیا!');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'لاگ ان میں خرابی۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      await signInAdminWithGoogleRedirect();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'موبائل ری ڈائریکٹ لاگ ان میں خرابی۔');
      setIsSigningIn(false);
    }
  };

  const handleToggleWakeLock = async () => {
    if (wakeLockActive && wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // ignore
      }
      wakeLockRef.current = null;
      setWakeLockActive(false);
      showToastMsg('اسکرین Wake Lock بند کر دیا گیا۔');
      return;
    }

    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void>; addEventListener?: (e: string, cb: () => void) => void }> };
    };
    if (!nav.wakeLock) {
      showToastMsg('⚠️ یہ براؤزر اسکرین آن رکھنے (Wake Lock) کی سہولت سپورٹ نہیں کرتا۔');
      return;
    }
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        setWakeLockActive(false);
      });
      showToastMsg('☀️ اسکرین اب مانیٹرنگ کے دوران آن رہے گی!');
    } catch {
      showToastMsg('⚠️ اسکرین آن رکھنے کی اجازت نہیں ملی۔');
    }
  };

  const handleTestLiveAlert = () => {
    playNotificationChime(false);
    void triggerSystemNotification(
      'AbuHamad Admin Control',
      'ٹیسٹ الرٹ: لائیو مانیٹرنگ، آواز اور نوٹیفکیشن سسٹم بالکل درست کام کر رہا ہے!',
      `admin-test-${Date.now()}`
    );
    showToastMsg('⚡ ٹیسٹ الرٹ و گھنٹی بجائی گئی!');
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setAlerts([]);
  };

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    try {
      localStorage.setItem('admin_sound_enabled', String(next));
    } catch {
      // ignore
    }
    if (next) {
      playNotificationChime(false);
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifPermission('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifPermission(perm);
      if (perm === 'granted') {
        playNotificationChime(false);
        void triggerSystemNotification(
          'AbuHamad Admin Control',
          'لائیو کسٹمر الرٹس اور Android نوٹیفکیشنز فعال ہو گئے ہیں!',
          'admin-notif-test'
        );
        showToastMsg('🔔 Android / براؤزر نوٹیفکیشنز آن ہو گئے!');
      } else {
        showToastMsg('⚠️ براؤزر کی سیٹنگز سے Notifications کی اجازت دیں۔');
      }
    } catch {
      showToastMsg('⚠️ نوٹیفکیشن اجازت طلب کرنے میں مسئلہ۔');
    }
  };

  const handleInstallPwa = async () => {
    if (installPrompt) {
      await installPrompt.prompt();
      const res = await installPrompt.userChoice;
      if (res.outcome === 'accepted') {
        setInstallPrompt(null);
        showToastMsg('✅ Admin App ہوم اسکرین پر انسٹال ہو رہی ہے!');
      }
      return;
    }
    if (isIosDevice) {
      setShowIosInstallGuide((prev) => !prev);
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => undefined);
    setCopiedCode(text);
    window.setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleSendWhatsAppOtp = (phone: string, code: string, name = 'محترم گاہک') => {
    const text =
      `السلام علیکم ${name}!\n` +
      `آپ کی فیس موصول ہو گئی ہے اور ابوحماد پرو چک کیلکولیٹر کے لیے آپ کا ان لاک کوپن کوڈ یہ ہے:\n\n` +
      `🔑 *کوپن کوڈ:* ${code}\n\n` +
      `اس کوڈ کو ایپ کے سیکیورٹی لاک میں درج کر کے ان لاک کریں۔ شکریہ!\n` +
      `قدرت اللہ خان - 03329106002`;
    const target = formatWhatsAppPhone(phone);
    const url = target
      ? `https://api.whatsapp.com/send?phone=${target}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    openExternalUrl(url);
  };

  const handleToggleBlock = async (user: RegisteredUser) => {
    const key = user.id || user.phone;
    const isBlockedNow =
      user.status === 'blocked' ||
      cloudBlacklist.some((b) => b.key === user.deviceId || user.phone.includes(b.key));
    setBusyId(key);
    try {
      await adminToggleUserAccess(user, !isBlockedNow);
      showToastMsg(
        !isBlockedNow
          ? `🚫 ${user.name} کو ریموٹ بلیک لسٹ میں شامل کر دیا گیا۔`
          : `✅ ${user.name} کو بحال کر دیا گیا۔`
      );
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'تبدیلی ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReg = async (regId: string) => {
    setBusyId(regId);
    try {
      await adminDeleteRegistration(regId);
      setConfirmDeleteId(null);
      showToastMsg('🗑️ ریکارڈ حذف کر دیا گیا۔');
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'حذف ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddCloudBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockKey.trim()) return;
    setBusyId('add-block');
    try {
      await adminSetBlacklistKey(newBlockKey.trim(), true);
      setNewBlockKey('');
      showToastMsg('✅ نمبر / ڈیوائس ریموٹ بلیک لسٹ میں شامل ہو گئی!');
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'بلاک ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveCloudBlock = async (key: string) => {
    setBusyId(`unblock-${key}`);
    try {
      await adminSetBlacklistKey(key, false);
      showToastMsg(`✅ "${key}" کو ریموٹ بلیک لسٹ سے نکال کر بحال کر دیا گیا!`);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'بحالی ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleGenerateOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpPhone.trim() || !otpDevice.trim()) {
      showToastMsg('⚠️ موبائل نمبر اور ڈیوائس آئی ڈی دونوں درج کریں۔');
      return;
    }
    setGeneratedOtp(calculateExpectedOtp(otpPhone.trim(), otpDevice.trim()));
  };

  const markAllAlertsRead = () => {
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  };

  // Live KPI Counts
  const isUserInBlacklist = (c: RegisteredUser) =>
    c.status === 'blocked' ||
    cloudBlacklist.some((b) => b.key === c.deviceId || c.phone.includes(b.key));

  const totalCount = customers.length;
  const pendingCount = customers.filter((c) => c.status === 'pending' && !isUserInBlacklist(c)).length;
  const verifiedCount = customers.filter((c) => c.status === 'verified' && !isUserInBlacklist(c)).length;
  const suspiciousCount = customers.filter(
    (c) => (c.status === 'suspicious' || (c.attempts || 0) >= 3) && !isUserInBlacklist(c)
  ).length;
  const blacklistCount = cloudBlacklist.length;
  const unreadAlertsCount = alerts.filter((a) => !a.read).length;

  const filteredCustomers = customers.filter((c) => {
    const blocked = isUserInBlacklist(c);
    if (activeView === 'pending' && (c.status !== 'pending' || blocked)) return false;
    if (activeView === 'verified' && (c.status !== 'verified' || blocked)) return false;
    if (activeView === 'suspicious' && (blocked || (c.status !== 'suspicious' && (c.attempts || 0) < 3))) {
      return false;
    }
    if (activeView === 'blacklist' && !blocked) return false;

    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.deviceId.toLowerCase().includes(q)
    );
  });

  const viewTitleMap: Record<AdminKpiView, string> = {
    all: 'تمام رجسٹرڈ کسٹمرز',
    pending: 'نئے کسٹمرز (OTP انتظار)',
    verified: 'تصدیق شدہ (ان لاک) کسٹمرز',
    suspicious: 'مشکوک / چوری الرٹ کسٹمرز',
    blacklist: 'ریموٹ بلیک لسٹ و بلاک شدہ کسٹمرز',
  };

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-[#041811] via-[#07241a] to-[#020a07] text-white p-3 sm:p-5"
      dir="rtl"
    >
      <div className="max-w-3xl mx-auto space-y-4 pb-10">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2 bg-black/65 border-2 border-[#ffd700]/60 rounded-2xl p-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black font-black flex items-center justify-center shrink-0 shadow">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-[#ffd700] truncate">
                ابوحماد گرافکس • ایڈمن کنٹرول ایپ
              </h1>
              <p className="text-[11px] text-emerald-300 font-bold truncate">
                لائیو کسٹمر مانیٹرنگ، OTP و ریموٹ بلیک لسٹ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <a
              href="./"
              className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-[11px] rounded-xl flex items-center gap-1"
            >
              <Home className="w-3.5 h-3.5 text-[#ffd700]" />
              <span>مرکزی ایپ</span>
            </a>

            {isStandalone ? (
              <span className="px-2.5 py-1.5 bg-emerald-800/80 border border-emerald-400/50 text-emerald-100 font-black text-[11px] rounded-xl flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                <span>ایپ انسٹال ہے</span>
              </span>
            ) : (installPrompt || isIosDevice) && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="px-2.5 py-1.5 bg-[#00ffcc] text-black font-black text-[11px] rounded-xl flex items-center gap-1 cursor-pointer shadow"
              >
                <Download className="w-3.5 h-3.5" />
                <span>انسٹال ایپ</span>
              </button>
            )}

            {isAuthorizedGoogle && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setShowGenerator((v) => !v);
                    setShowInbox(false);
                  }}
                  title="OTP کوپن جنریٹر"
                  className={`p-2 rounded-xl border cursor-pointer transition ${
                    showGenerator
                      ? 'bg-[#ffd700] text-black border-white'
                      : 'bg-black/50 text-[#ffd700] border-[#ffd700]/40 hover:bg-white/10'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="ایڈمن لاگ آؤٹ"
                  className="px-2.5 py-1.5 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 rounded-xl cursor-pointer flex items-center gap-1 text-[11px] font-black"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>لاگ آؤٹ</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* iOS Safari Add-to-Home-Screen Guide */}
        {showIosInstallGuide && !isStandalone && (
          <div className="p-3 rounded-2xl bg-emerald-950/90 border border-[#00ffcc]/50 text-xs text-emerald-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Share className="w-4 h-4 text-[#00ffcc] shrink-0" />
              <span>iPhone/iPad پر انسٹال کرنے کے لیے Safari میں <strong>Share</strong> بٹن دبائیں اور <strong>Add to Home Screen</strong> منتخب کریں۔</span>
            </div>
            <button type="button" onClick={() => setShowIosInstallGuide(false)} className="p-1 text-gray-300 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Status Toast */}
        {toast && (
          <div className="p-3 rounded-2xl bg-emerald-950 border-2 border-[#00ffcc] text-[#00ffcc] text-xs font-black text-center shadow-lg">
            {toast}
          </div>
        )}

        {/* Auth Gate — Strict 1-Tap Google Sign-In ONLY */}
        {!authReady ? (
          <div className="max-w-md mx-auto bg-black/60 border-2 border-[#ffd700]/50 rounded-3xl p-8 text-center space-y-3 mt-10">
            <RefreshCw className="w-8 h-8 text-[#00ffcc] mx-auto animate-spin" />
            <p className="text-xs font-bold text-gray-300">ایڈمن سیشن چیک ہو رہا ہے...</p>
          </div>
        ) : !isAuthorizedGoogle ? (
          <div className="max-w-md mx-auto bg-black/60 border-2 border-[#ffd700] rounded-3xl p-5 sm:p-6 text-center space-y-4 shadow-2xl mt-5">
            <div className="space-y-1">
              <ShieldAlert className="w-11 h-11 text-[#00ffcc] mx-auto" />
              <h2 className="text-lg font-black text-[#ffd700]">ایڈمن 1-ٹاپ گوگل لاگ ان</h2>
              <p className="text-[11px] text-gray-300 leading-relaxed">
                سیکیورٹی کے لیے صرف مجاز گوگل اکاؤنٹ سے سائن ان کریں — ایک بار لاگ ان کے بعد ایپ ہمیشہ کھلی رہے گی۔
              </p>
            </div>

            <div className="bg-emerald-950/60 border border-[#00ffcc]/40 rounded-2xl p-3 space-y-1 text-right">
              <label className="text-[11px] text-[#00ffcc] font-black flex items-center justify-between">
                <span>مجاز ایڈمن ای میل</span>
                <Lock className="w-3.5 h-3.5" />
              </label>
              <input
                type="email"
                value={ADMIN_EMAIL}
                readOnly
                disabled
                dir="ltr"
                className="w-full py-2 px-3 rounded-xl bg-black/70 border border-white/15 text-white font-mono text-xs text-center font-bold outline-none cursor-not-allowed"
              />
            </div>

            {firebaseUser && (
              <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-500 text-rose-200 text-xs font-bold space-y-2">
                <div>
                  موجودہ ای میل ({firebaseUser.email || 'نامعلوم'}) مجاز نہیں ہے یا تصدیق شدہ نہیں۔ براہ کرم {ADMIN_EMAIL} استعمال کریں۔
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-[11px] font-black cursor-pointer"
                >
                  موجودہ اکاؤنٹ لاگ آؤٹ کریں
                </button>
              </div>
            )}

            {authError && (
              authError.startsWith(UNAUTHORIZED_DOMAIN_PREFIX) ? (
                <div className="p-3 rounded-2xl bg-rose-950/90 border border-rose-500 text-rose-100 text-xs space-y-2.5 text-right">
                  <div className="font-black text-[#ffd700] text-center">
                    ⚠️ یہ ڈومین ابھی Firebase Authorized Domains میں شامل نہیں ہے
                  </div>
                  <div className="bg-black/70 border border-white/15 rounded-xl p-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#00ffcc] truncate select-all" dir="ltr">
                      {authError.slice(UNAUTHORIZED_DOMAIN_PREFIX.length) || window.location.hostname}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(authError.slice(UNAUTHORIZED_DOMAIN_PREFIX.length) || window.location.hostname)
                      }
                      className="px-2.5 py-1 bg-white text-black font-black rounded-lg text-[10px] shrink-0 cursor-pointer flex items-center gap-1"
                    >
                      {copiedCode === (authError.slice(UNAUTHORIZED_DOMAIN_PREFIX.length) || window.location.hostname) ? (
                        <Check className="w-3 h-3 text-emerald-700" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>کاپی</span>
                    </button>
                  </div>
                  <div className="text-[11px] leading-relaxed text-rose-100">
                    1️⃣ اوپر سے ڈومین کاپی کریں۔<br />
                    2️⃣ نیچے بٹن سے Firebase Console کھولیں → <strong>Authorized domains → Add domain</strong> میں پیسٹ کریں۔<br />
                    3️⃣ واپس آ کر دوبارہ گوگل سائن ان دبائیں۔
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openExternalUrl(
                        `https://console.firebase.google.com/project/${getFirebaseProjectId()}/authentication/settings`
                      )
                    }
                    className="w-full py-2 px-3 bg-[#ffd700] hover:bg-[#ffe040] text-black font-black rounded-xl text-xs cursor-pointer"
                  >
                    Firebase Authorized Domains کھولیں
                  </button>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-500 text-rose-200 text-xs font-bold leading-relaxed">
                  {authError}
                </div>
              )
            )}

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSigningIn}
              className="w-full py-3.5 px-4 bg-gradient-to-r from-[#ffd700] to-[#eab308] hover:from-[#ffe040] hover:to-[#facc15] text-black font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-95"
            >
              {isSigningIn ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldAlert className="w-4 h-4" />
              )}
              <span>{isSigningIn ? 'سائن ان ہو رہا ہے...' : `1 کلک میں گوگل سے کھولیں (${ADMIN_EMAIL})`}</span>
            </button>

            <button
              type="button"
              onClick={handleGoogleRedirectSignIn}
              disabled={isSigningIn}
              className="w-full py-3 px-4 bg-emerald-950/80 hover:bg-emerald-900 border border-[#00ffcc]/40 text-white font-black text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer transition active:scale-95"
            >
              <Globe className="w-4 h-4 text-[#00ffcc]" />
              <span>متبادل موبائل گوگل لاگ ان (Redirect)</span>
            </button>

            <p className="text-[11px] text-gray-300 leading-relaxed pt-1">
              ٹپ: اگر انسٹال شدہ ایپ میں گوگل ونڈو نہ کھلے تو اوپر <strong>⋮ → Open in Chrome</strong> میں کھول کر لاگ ان کریں یا نیچے متبادل Redirect بٹن استعمال کریں۔
            </p>
          </div>
        ) : (
          /* LIVE ADMIN WORKSPACE */
          <div className="space-y-4">
            {/* Live Monitoring & Screen Notification Control Panel */}
            <div className="bg-black/55 border border-emerald-500/40 rounded-2xl p-3.5 space-y-3 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="text-xs font-black text-emerald-200">
                    لائیو مانیٹرنگ فعال ہے — نیا کسٹمر، OTP الرٹ یا آرڈر فوراً اسکرین پر آئے گا
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className={`px-3 py-1.5 rounded-xl font-black text-[11px] flex items-center gap-1.5 cursor-pointer border ${
                    notifPermission === 'granted'
                      ? 'bg-emerald-700 border-emerald-400 text-white'
                      : 'bg-[#ffd700] border-white text-black animate-pulse'
                  }`}
                >
                  {notifPermission === 'granted' ? <Check className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
                  <span>
                    {notifPermission === 'granted' ? 'اسکرین نوٹیفکیشن فعال ہے' : 'اسکرین نوٹیفکیشن آن کریں'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`px-3 py-1.5 rounded-xl font-black text-[11px] flex items-center gap-1.5 cursor-pointer border ${
                    soundEnabled
                      ? 'bg-emerald-950 border-[#00ffcc]/50 text-[#00ffcc]'
                      : 'bg-black/50 border-white/20 text-gray-300'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                  <span>{soundEnabled ? 'آواز: آن' : 'آواز: بند'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestLiveAlert}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-[#ffd700]" />
                  <span>ٹیسٹ الرٹ</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleWakeLock}
                  className={`px-3 py-1.5 rounded-xl font-black text-[11px] flex items-center gap-1.5 cursor-pointer border ${
                    wakeLockActive
                      ? 'bg-amber-600 border-amber-300 text-white'
                      : 'bg-white/10 border-white/20 text-amber-200 hover:bg-white/20'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>{wakeLockActive ? 'اسکرین آن ہے ✓' : 'اسکرین آن رکھیں'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowInbox((v) => !v);
                    setShowGenerator(false);
                    if (!showInbox) markAllAlertsRead();
                  }}
                  className={`relative px-3 py-1.5 rounded-xl font-black text-[11px] flex items-center gap-1.5 cursor-pointer border ${
                    showInbox
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-black/60 text-[#ffd700] border-[#ffd700]/45 hover:bg-white/10'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>ان باکس</span>
                  {unreadAlertsCount > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                      {unreadAlertsCount}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* 5 Clickable KPI Count Cards (Direct Filtering — No Duplicate Bottom Tabs) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => setActiveView('all')}
                className={`relative rounded-2xl p-3 text-center border-2 transition cursor-pointer ${
                  activeView === 'all'
                    ? 'bg-emerald-950/85 border-[#ffd700] shadow-lg scale-[1.01]'
                    : 'bg-black/50 border-white/15 hover:border-white/40'
                }`}
              >
                <div className="text-2xl font-black text-[#ffd700] font-mono">{totalCount}</div>
                <div className="text-[11px] text-white font-bold mt-0.5">کل کسٹمرز</div>
                <div className="text-[10px] text-[#ffd700] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('pending')}
                className={`relative rounded-2xl p-3 text-center border-2 transition cursor-pointer ${
                  activeView === 'pending'
                    ? 'bg-sky-950/90 border-sky-400 shadow-lg scale-[1.01]'
                    : 'bg-sky-950/40 border-sky-500/35 hover:border-sky-400/70'
                }`}
              >
                {pendingCount > 0 && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-[#ffd700] text-black text-[9px] font-black">
                    {pendingCount} نیا
                  </span>
                )}
                <div className="text-2xl font-black text-sky-300 font-mono">{pendingCount}</div>
                <div className="text-[11px] text-sky-100 font-bold mt-0.5">نئے / OTP انتظار</div>
                <div className="text-[10px] text-sky-300 font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('verified')}
                className={`relative rounded-2xl p-3 text-center border-2 transition cursor-pointer ${
                  activeView === 'verified'
                    ? 'bg-emerald-950/90 border-[#00ffcc] shadow-lg scale-[1.01]'
                    : 'bg-emerald-950/45 border-emerald-500/35 hover:border-[#00ffcc]/70'
                }`}
              >
                <div className="text-2xl font-black text-[#00ffcc] font-mono">{verifiedCount}</div>
                <div className="text-[11px] text-emerald-100 font-bold mt-0.5">تصدیق شدہ</div>
                <div className="text-[10px] text-[#00ffcc] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('suspicious')}
                className={`relative rounded-2xl p-3 text-center border-2 transition cursor-pointer ${
                  activeView === 'suspicious'
                    ? 'bg-amber-950/90 border-[#ffd700] shadow-lg scale-[1.01]'
                    : 'bg-amber-950/45 border-amber-500/35 hover:border-[#ffd700]/70'
                }`}
              >
                {suspiciousCount > 0 && (
                  <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                    الرٹ
                  </span>
                )}
                <div className="text-2xl font-black text-[#ffd700] font-mono">{suspiciousCount}</div>
                <div className="text-[11px] text-amber-100 font-bold mt-0.5">مشکوک الرٹ</div>
                <div className="text-[10px] text-[#ffd700] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('blacklist')}
                className={`relative col-span-2 sm:col-span-1 rounded-2xl p-3 text-center border-2 transition cursor-pointer ${
                  activeView === 'blacklist'
                    ? 'bg-rose-950/90 border-rose-400 shadow-lg scale-[1.01]'
                    : 'bg-rose-950/45 border-rose-500/35 hover:border-rose-400/70'
                }`}
              >
                <div className="text-2xl font-black text-rose-400 font-mono">{blacklistCount}</div>
                <div className="text-[11px] text-rose-100 font-bold mt-0.5">بلاک / بلیک لسٹ</div>
                <div className="text-[10px] text-rose-300 font-bold mt-1">فہرست کھولیں ▾</div>
              </button>
            </div>

            {/* IN-APP LIVE ALERT INBOX */}
            {showInbox && (
              <div className="bg-black/75 border-2 border-[#ffd700]/70 rounded-2xl p-4 space-y-3 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="flex items-center gap-2 text-sm font-black text-[#ffd700]">
                    <BellRing className="w-4 h-4" />
                    <span>لائیو الرٹس ان باکس ({alerts.length})</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        playNotificationChime(false);
                        if (notifPermission === 'granted') {
                          void triggerSystemNotification(
                            'ٹیسٹ الرٹ - AbuHamad Admin',
                            'لائیو الرٹ اور گھنٹی سسٹم درست کام کر رہا ہے!',
                            'admin-test-chime'
                          );
                        }
                      }}
                      className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      ٹیسٹ گھنٹی
                    </button>
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAlerts([])}
                        className="px-2.5 py-1 bg-rose-900 hover:bg-rose-800 text-rose-100 rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        سب صاف کریں
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowInbox(false)}
                      className="p-1 text-gray-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {alerts.length === 0 ? (
                  <div className="text-center py-6 text-xs text-gray-400 font-bold">
                    ابھی تک کوئی نیا لائیو الرٹ موصول نہیں ہوا۔ جیسے ہی کوئی نیا کسٹمر یا آرڈر آئے گا، یہاں فوری الرٹ اور گھنٹی بجے گی۔
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          al.kind === 'suspicious'
                            ? 'bg-amber-950/50 border-amber-500/60'
                            : 'bg-emerald-950/45 border-[#00ffcc]/40'
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-black text-[#ffd700]">{al.title}</div>
                          <div className="text-[11px] text-gray-200">{al.body}</div>
                          <div className="text-[10px] text-gray-400">{al.createdAtLabel}</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {al.phone && al.couponCode && (
                            <button
                              type="button"
                              onClick={() => handleSendWhatsAppOtp(al.phone!, al.couponCode!)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              واٹس ایپ کوڈ
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveView(al.targetView);
                              setShowInbox(false);
                            }}
                            className="px-2.5 py-1 bg-white/15 hover:bg-white/25 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                          >
                            فہرست دیکھیں
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* OTP COUPON GENERATOR PANEL (Header Toggle) */}
            {showGenerator && (
              <div className="bg-black/75 border-2 border-[#ffd700]/70 rounded-2xl p-4 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <div className="flex items-center gap-2 text-sm font-black text-[#ffd700]">
                    <KeyRound className="w-4 h-4" />
                    <span>فوری ان لاک کوپن کوڈ جنریٹر</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowGenerator(false)}
                    className="p-1 text-gray-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleGenerateOtp} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-gray-300 mb-1">کسٹمر کا موبائل نمبر:</label>
                      <input
                        type="tel"
                        value={otpPhone}
                        onChange={(e) => setOtpPhone(e.target.value)}
                        placeholder="03001234567"
                        dir="ltr"
                        className="w-full py-2.5 px-3 rounded-xl bg-white text-black font-bold text-sm font-mono outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-300 mb-1">کسٹمر کی ڈیوائس آئی ڈی:</label>
                      <input
                        type="text"
                        value={otpDevice}
                        onChange={(e) => setOtpDevice(e.target.value)}
                        placeholder="1234"
                        dir="ltr"
                        className="w-full py-2.5 px-3 rounded-xl bg-white text-black font-bold text-sm font-mono text-center outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-3 bg-gradient-to-r from-[#ffd700] to-[#b8860b] text-black font-black rounded-xl shadow cursor-pointer"
                  >
                    ⚡ ان لاک کوپن کوڈ بنائیں
                  </button>
                </form>

                {generatedOtp && (
                  <div className="bg-emerald-950/70 border-2 border-[#00ffcc] rounded-2xl p-4 text-center space-y-3">
                    <div className="text-3xl font-black font-mono text-[#00ffcc] tracking-widest">
                      {generatedOtp}
                    </div>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(generatedOtp)}
                        className="px-4 py-2 bg-gray-800 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode === generatedOtp ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                        <span>کاپی</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSendWhatsAppOtp(otpPhone, generatedOtp)}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-4 h-4 fill-current" />
                        <span>واٹس ایپ بھیجیں</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ACTIVE KPI VIEW HEADER & SEARCH */}
            <div className="bg-black/45 border border-white/15 rounded-2xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs sm:text-sm font-black text-[#ffd700]">
                  {viewTitleMap[activeView]}
                </h2>
                <span className="text-[11px] font-mono text-gray-300">
                  {activeView === 'blacklist'
                    ? `${cloudBlacklist.length} بلاک اندراجات`
                    : `${filteredCustomers.length} ریکارڈز`}
                </span>
              </div>

              {activeView !== 'blacklist' && (
                <div className="relative">
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="نام، موبائل نمبر یا ڈیوائس آئی ڈی تلاش کریں..."
                    className="w-full py-2.5 pr-9 pl-3 rounded-xl bg-white text-black font-bold text-xs outline-none"
                  />
                  <Search className="w-4 h-4 text-gray-500 absolute right-3 top-3" />
                </div>
              )}
            </div>

            {/* BLACKLIST MANAGEMENT VIEW (Triggered by clicking Blacklist KPI card) */}
            {activeView === 'blacklist' && (
              <div className="bg-black/50 border border-rose-500/40 rounded-2xl p-4 space-y-4">
                <div className="text-xs text-gray-200 leading-relaxed bg-rose-950/40 border border-rose-500/30 p-3 rounded-xl">
                  یہاں سے بلاک کیا گیا موبائل نمبر یا ڈیوائس آئی ڈی تمام صارفین کے موبائل ایپس (APK اور PWA) پر فوراً لاگو ہو جاتی ہے۔
                </div>

                <form onSubmit={handleAddCloudBlock} className="flex gap-2">
                  <input
                    type="text"
                    value={newBlockKey}
                    onChange={(e) => setNewBlockKey(e.target.value)}
                    placeholder="موبائل نمبر (03...) یا ڈیوائس آئی ڈی"
                    dir="ltr"
                    className="flex-1 py-2.5 px-3 rounded-xl bg-white text-black font-bold text-xs outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busyId === 'add-block'}
                    className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Ban className="w-4 h-4" />
                    <span>فوری بلاک</span>
                  </button>
                </form>

                {cloudBlacklist.length === 0 ? (
                  <div className="text-center py-6 text-xs text-emerald-400 font-bold">
                    ✅ اس وقت ریموٹ بلیک لسٹ بالکل خالی ہے۔
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cloudBlacklist.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs"
                      >
                        <div>
                          <div className="font-mono font-black text-rose-200" dir="ltr">{item.key}</div>
                          <div className="text-[10px] text-gray-400">{item.updatedAtLabel}</div>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === `unblock-${item.key}`}
                          onClick={() => handleRemoveCloudBlock(item.key)}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl flex items-center gap-1 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>بحال کریں</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* FILTERED CUSTOMERS LIST */}
            {filteredCustomers.length === 0 ? (
              activeView !== 'blacklist' && (
                <div className="bg-black/40 border border-white/10 rounded-2xl p-8 text-center text-xs text-gray-400 font-bold">
                  اس فہرست میں فی الحال کوئی کسٹمر موجود نہیں ہے۔
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                {filteredCustomers.map((user) => {
                  const isBlockedNow = isUserInBlacklist(user);
                  const isSuspicious = user.status === 'suspicious' || (user.attempts || 0) >= 3;
                  const regKey = user.id || user.phone;
                  const isBusy = busyId === regKey;

                  return (
                    <div
                      key={regKey}
                      className={`rounded-2xl border-2 p-3.5 space-y-2.5 shadow-lg transition ${
                        isBlockedNow
                          ? 'bg-rose-950/50 border-rose-500'
                          : isSuspicious
                          ? 'bg-amber-950/40 border-amber-500'
                          : 'bg-black/55 border-emerald-500/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-black text-sm text-[#ffd700] truncate">{user.name}</span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-gray-200 font-mono text-[10px] font-bold">
                            {user.platform || 'WEB'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {isBlockedNow ? (
                            <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-black inline-flex items-center gap-1">
                              <Ban className="w-3 h-3" /> بلاک شدہ
                            </span>
                          ) : isSuspicious ? (
                            <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-black text-[10px] font-black inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> مشکوک ({user.attempts} غلط کوششیں)
                            </span>
                          ) : user.status === 'verified' ? (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-700 text-white text-[10px] font-black inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> تصدیق شدہ
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-lg bg-sky-700 text-white text-[10px] font-black inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" /> نیا (OTP انتظار)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] bg-black/35 p-2 rounded-xl border border-white/10">
                        <div>
                          <span className="text-gray-400">موبائل: </span>
                          <span className="font-mono font-bold text-white" dir="ltr">{user.phone}</span>
                        </div>
                        <div>
                          <span className="text-gray-400">ڈیوائس ID: </span>
                          <span className="font-mono font-bold text-[#00ffcc]">{user.deviceId}</span>
                        </div>
                        <div className="col-span-2 sm:col-span-1 text-gray-300 text-[10px] flex items-center gap-1">
                          <Smartphone className="w-3 h-3 text-gray-400" />
                          <span>{user.registeredAt}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-gray-300">OTP کوڈ:</span>
                          <span className="font-mono font-black text-sm text-[#00ffcc] bg-black/60 px-2 py-0.5 rounded border border-[#00ffcc]/30">
                            {user.couponCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopy(user.couponCode)}
                            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                            title="کوڈ کاپی کریں"
                          >
                            {copiedCode === user.couponCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppOtp(user.phone, user.couponCode, user.name)}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5 fill-current" />
                            <span>واٹس ایپ کوڈ</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleBlock(user)}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                              isBlockedNow
                                ? 'bg-sky-600 hover:bg-sky-500 text-white'
                                : 'bg-rose-600 hover:bg-rose-500 text-white'
                            }`}
                          >
                            {isBlockedNow ? <Unlock className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            <span>{isBlockedNow ? 'بحال کریں' : 'فوری بلاک'}</span>
                          </button>

                          {user.id && (
                            confirmDeleteId === user.id ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDeleteReg(user.id!)}
                                className="px-2 py-1.5 bg-rose-700 text-white rounded-xl text-[10px] font-black cursor-pointer"
                              >
                                پکا حذف؟
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(user.id!)}
                                className="p-1.5 bg-white/10 hover:bg-rose-900 text-gray-300 hover:text-white rounded-xl cursor-pointer"
                                title="حذف کریں"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
