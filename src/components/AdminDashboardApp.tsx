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
  Clipboard,
  UserCheck,
  MessageSquareText,
} from 'lucide-react';
import { auth, getFirebaseProjectId } from '../firebase';
import {
  ADMIN_EMAIL,
  adminDeleteFeedback,
  adminDeleteRegistration,
  adminMarkFeedbackStatus,
  adminResetLicenseDevice,
  adminSaveCustomerRegistration,
  adminSetBlacklistKey,
  adminToggleUserAccess,
  CloudBlacklistRecord,
  consumeAdminRedirectSignIn,
  ExtraCollectionAlert,
  FeedbackRecord,
  FeedbackSnapshotEvents,
  isAuthorizedAdminUser,
  RegistrationSnapshotEvents,
  signInAdminWithGoogle,
  signInAdminWithGoogleRedirect,
  signOutAdmin,
  subscribeAdminExtraAlerts,
  subscribeAllFeedback,
  subscribeAllRegistrations,
  subscribeCloudBlacklist,
  UNAUTHORIZED_DOMAIN_PREFIX,
} from '../services/firebaseService';
import { RegisteredUser } from '../types';
import {
  cleanDigits,
  formatWhatsAppPhone,
  generateSecureLicenseCode,
  openExternalUrl,
  parseWhatsAppRegistrationText,
} from '../utils/calculator';

type AdminKpiView = 'all' | 'pending' | 'verified' | 'suspicious' | 'blacklist' | 'generator';

interface AdminAlertItem {
  id: string;
  kind: 'new_registration' | 'suspicious' | 'feedback' | 'extra';
  title: string;
  body: string;
  phone?: string;
  deviceId?: string;
  couponCode?: string;
  targetView: AdminKpiView;
  createdAtLabel: string;
  read: boolean;
}

const ADMIN_ALERTS_STORAGE_KEY = 'admin_live_alerts_v1';
const ADMIN_LAST_SEEN_MS_KEY = 'admin_last_seen_alert_ms_v1';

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

  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body,
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
    tag,
    requireInteraction: true,
    renotify: true,
    vibrate: [200, 100, 200],
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // Fallback if browser denies constructor inside standalone/worker context
  }
}

function updateAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as unknown as {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && nav.setAppBadge) {
      void nav.setAppBadge(count).catch(() => undefined);
    } else if (nav.clearAppBadge) {
      void nav.clearAppBadge().catch(() => undefined);
    }
  } catch {
    // ignore unsupported badge API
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
  const [inboxTab, setInboxTab] = useState<'alerts' | 'feedback'>('alerts');
  const [showIosInstallGuide, setShowIosInstallGuide] = useState(false);

  // Firestore data
  const [customers, setCustomers] = useState<RegisteredUser[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<FeedbackRecord[]>([]);
  const [cloudBlacklist, setCloudBlacklist] = useState<CloudBlacklistRecord[]>([]);
  const [newBlockKey, setNewBlockKey] = useState('');
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Real-time persistent alert inbox + sound + Android/Browser Notification API
  const [alerts, setAlerts] = useState<AdminAlertItem[]>(() => {
    try {
      const raw = localStorage.getItem(ADMIN_ALERTS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 60) : [];
    } catch {
      return [];
    }
  });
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

  // OTP Generator, WhatsApp Paste & Old Code Lookup state
  const [waPasteText, setWaPasteText] = useState('');
  const [otpName, setOtpName] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const [otpDevice, setOtpDevice] = useState('');
  const [otpCustomCode, setOtpCustomCode] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [isSavingOtpUser, setIsSavingOtpUser] = useState(false);
  const [oldCodeQuery, setOldCodeQuery] = useState('');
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
      const next = [item, ...deduped].slice(0, 60);
      try {
        localStorage.setItem(ADMIN_ALERTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    if (soundEnabledRef.current) {
      playNotificationChime(urgent);
    }
    void triggerSystemNotification(item.title, item.body, item.id);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(ADMIN_ALERTS_STORAGE_KEY, JSON.stringify(alerts.slice(0, 60)));
    } catch {
      // ignore
    }
  }, [alerts]);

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
      setFeedbackItems([]);
      setCloudBlacklist([]);
      return;
    }

    let lastSeenMs = 0;
    try {
      lastSeenMs = Number(localStorage.getItem(ADMIN_LAST_SEEN_MS_KEY) || '0') || 0;
    } catch {
      lastSeenMs = 0;
    }

    const markSeenNow = () => {
      try {
        localStorage.setItem(ADMIN_LAST_SEEN_MS_KEY, String(Date.now()));
      } catch {
        // ignore
      }
    };

    const unsubRegs = subscribeAllRegistrations(
      (list: RegisteredUser[], events: RegistrationSnapshotEvents) => {
        setCustomers(list);

        if (events.isInitial) {
          // Catch up missed new/suspicious registrations that arrived while admin app was closed
          if (lastSeenMs > 0) {
            const missed = list.filter((r) => (r.updatedAtMs || 0) > lastSeenMs);
            if (missed.length > 0) {
              missed.slice(0, 5).forEach((reg) => {
                const isSusp = reg.status === 'suspicious' || (reg.attempts || 0) >= 3;
                pushLiveAlert(
                  {
                    id: `missed_reg_${reg.id || reg.phone}_${reg.updatedAtMs || 0}`,
                    kind: isSusp ? 'suspicious' : 'new_registration',
                    title: isSusp
                      ? `⚠️ مشکوک سرگرمی: ${reg.name}`
                      : `نیا کسٹمر (آف لائن دوران): ${reg.name}`,
                    body: `موبائل: ${reg.phone} • ڈیوائس: ${reg.deviceId} • ${reg.couponCode ? `کوڈ: ${reg.couponCode}` : 'منظوری کے انتظار میں'}`,
                    phone: reg.phone,
                    deviceId: reg.deviceId,
                    couponCode: reg.couponCode,
                    targetView: isSusp ? 'suspicious' : reg.status === 'pending' ? 'pending' : 'all',
                    createdAtLabel: reg.registeredAt,
                    read: false,
                  },
                  isSusp
                );
              });
              showToastMsg(`🔔 ایپ بند رہنے کے دوران ${missed.length} نئے کسٹمر اپڈیٹس موصول ہوئیں!`);
            }
          }
          markSeenNow();
          return;
        }

        events.added.forEach((reg) => {
          const alertItem: AdminAlertItem = {
            id: `reg_add_${reg.id || reg.phone}_${Date.now()}`,
            kind: 'new_registration',
            title: `نیا کسٹمر رجسٹرڈ: ${reg.name}`,
            body: `موبائل: ${reg.phone} • ڈیوائس: ${reg.deviceId} • ${reg.couponCode ? `کوڈ: ${reg.couponCode}` : 'منظوری کے انتظار میں'}`,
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
        markSeenNow();
      },
      (err) => {
        showToastMsg('⚠️ ڈیٹا لوڈ کرنے میں مسئلہ: ' + err.message);
      }
    );

    const unsubFeedback = subscribeAllFeedback(
      (items: FeedbackRecord[], events: FeedbackSnapshotEvents) => {
        setFeedbackItems(items);

        if (events.isInitial) {
          const missedNew = items.filter(
            (fb) => fb.status === 'new' && (lastSeenMs === 0 || fb.createdAtMs > lastSeenMs)
          );
          if (missedNew.length > 0) {
            missedNew.slice(0, 5).forEach((fb) => {
              pushLiveAlert(
                {
                  id: `fb_${fb.id}`,
                  kind: 'feedback',
                  title: `💬 کسٹمر سوال / مسئلہ: ${fb.name}`,
                  body: `${fb.phone ? fb.phone + ' • ' : ''}${fb.message.slice(0, 120)}`,
                  phone: fb.phone || undefined,
                  targetView: 'all',
                  createdAtLabel: fb.createdAtLabel,
                  read: false,
                },
                true
              );
            });
            showToastMsg(`💬 ${missedNew.length} نئے کسٹمر سوالات / مسائل موصول ہوئے ہیں!`);
          }
          return;
        }

        events.added.forEach((fb) => {
          pushLiveAlert(
            {
              id: `fb_${fb.id}`,
              kind: 'feedback',
              title: `💬 نیا سوال / مسئلہ: ${fb.name}`,
              body: `${fb.phone ? fb.phone + ' • ' : ''}${fb.message.slice(0, 120)}`,
              phone: fb.phone || undefined,
              targetView: 'all',
              createdAtLabel: fb.createdAtLabel,
              read: false,
            },
            true
          );
          showToastMsg(`💬 نیا پیغام: ${fb.name}`);
        });
      },
      () => {
        // ignore if empty/initial permission pending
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
      unsubFeedback();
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

  const handleDeleteReg = async (regId: string, user?: RegisteredUser) => {
    setBusyId(regId);
    try {
      await adminDeleteRegistration(regId, user);
      setConfirmDeleteId(null);
      showToastMsg('🗑️ ریکارڈ اور لائسنس حذف کر دیا گیا۔');
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'حذف ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleApproveCustomer = async (user: RegisteredUser) => {
    const key = user.id || user.phone;
    setBusyId(`approve_${key}`);
    try {
      const code = user.couponCode?.trim() || generateSecureLicenseCode();
      await adminSaveCustomerRegistration({
        name: user.name,
        phone: user.phone,
        deviceId: user.deviceId,
        couponCode: code,
        existingRegId: user.id,
      });
      syncLocalCustomerDirectoryMirror({
        name: user.name,
        phone: user.phone,
        deviceId: user.deviceId,
        couponCode: code,
      });
      showToastMsg(`✅ ${user.name} منظور ہو گئے! مستقل لائسنس کوڈ: ${code}`);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'منظوری میں مسئلہ');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetDevice = async (user: RegisteredUser) => {
    const key = user.id || user.phone;
    setBusyId(`reset_${key}`);
    try {
      await adminResetLicenseDevice(user);
      showToastMsg(`🔓 ${user.name} کی ڈیوائس لاک ری سیٹ ہو گئی — اب وہ نیا فون پر یہی کوڈ لگا سکتے ہیں!`);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'ڈیوائس ری سیٹ ناکام');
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

  const syncLocalCustomerDirectoryMirror = useCallback((entry: { name: string; phone: string; deviceId: string; couponCode: string }) => {
    try {
      const raw = localStorage.getItem('registered_users');
      const existing: RegisteredUser[] = raw ? JSON.parse(raw) : [];
      const list = Array.isArray(existing) ? existing : [];
      const filtered = list.filter(
        (u) => !(u.deviceId === entry.deviceId && cleanDigits(u.phone).slice(-10) === cleanDigits(entry.phone).slice(-10))
      );
      const updated: RegisteredUser[] = [
        {
          name: entry.name || `کسٹمر (${entry.phone})`,
          phone: entry.phone,
          deviceId: entry.deviceId,
          couponCode: entry.couponCode,
          registeredAt: new Date().toLocaleDateString('ur-PK'),
          status: 'verified',
        },
        ...filtered,
      ];
      localStorage.setItem('registered_users', JSON.stringify(updated));
    } catch {
      // ignore storage quota
    }
  }, []);

  const saveGeneratedCustomer = async (name: string, phone: string, deviceId: string, code: string) => {
    setIsSavingOtpUser(true);
    try {
      await adminSaveCustomerRegistration({
        name: name.trim(),
        phone: phone.trim(),
        deviceId: deviceId.trim(),
        couponCode: code,
      });
      syncLocalCustomerDirectoryMirror({
        name: name.trim(),
        phone: phone.trim(),
        deviceId: deviceId.trim(),
        couponCode: code,
      });
      showToastMsg(`✅ کوڈ (${code}) بن گیا اور کسٹمر ڈائریکٹری میں محفوظ ہو گیا!`);
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'کسٹمر محفوظ کرنے میں مسئلہ');
    } finally {
      setIsSavingOtpUser(false);
    }
  };

  const processWhatsAppPaste = async (rawText: string) => {
    setWaPasteText(rawText);
    const parsed = parseWhatsAppRegistrationText(rawText);
    if (parsed.name) setOtpName(parsed.name);
    if (parsed.phone) setOtpPhone(parsed.phone);
    if (parsed.deviceId) setOtpDevice(parsed.deviceId);

    const phoneDigits = cleanDigits(parsed.phone);
    if (phoneDigits.length >= 5 && parsed.deviceId.trim().length >= 2) {
      const code = cleanDigits(otpCustomCode) || generateSecureLicenseCode();
      setGeneratedOtp(code);
      await saveGeneratedCustomer(parsed.name, parsed.phone, parsed.deviceId, code);
    } else if (rawText.trim()) {
      showToastMsg('ℹ️ میسج سے نمبر یا ڈیوائس آئی ڈی مکمل نہیں ملی — نیچے دستی خانے چیک کریں۔');
    }
  };

  const handleDirectClipboardPaste = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        showToastMsg('⚠️ براہ کرم نیچے والے باکس میں دبا کر (Paste) کریں۔');
        return;
      }
      const clip = await navigator.clipboard.readText();
      if (!clip || !clip.trim()) {
        showToastMsg('⚠️ کلپ بورڈ خالی ہے — پہلے واٹس ایپ میسج کاپی کریں۔');
        return;
      }
      await processWhatsAppPaste(clip);
    } catch {
      showToastMsg('⚠️ کلپ بورڈ تک براہ راست رسائی نہیں ملی — نیچے باکس میں Paste کریں۔');
    }
  };

  const handleGenerateOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpPhone.trim() || !otpDevice.trim()) {
      showToastMsg('⚠️ موبائل نمبر اور 4 ہندسوں کی ڈیوائس آئی ڈی دونوں درج کریں۔');
      return;
    }
    const customDigits = cleanDigits(otpCustomCode) || otpCustomCode.trim();
    const code = customDigits || generateSecureLicenseCode();
    setGeneratedOtp(code);
    await saveGeneratedCustomer(otpName, otpPhone, otpDevice, code);
    setOtpCustomCode('');
  };

  const markAllAlertsRead = () => {
    setAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
    try {
      localStorage.setItem(ADMIN_LAST_SEEN_MS_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    updateAppBadge(0);
  };

  const handleMarkFeedbackReviewed = async (id: string) => {
    setBusyId(`fb_${id}`);
    try {
      await adminMarkFeedbackStatus(id, 'reviewed');
      showToastMsg('✅ پیغام پڑھا ہوا (Reviewed) نشان زد ہو گیا۔');
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'اپڈیٹ ناکام');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    setBusyId(`fb_del_${id}`);
    try {
      await adminDeleteFeedback(id);
      showToastMsg('🗑️ کسٹمر پیغام حذف ہو گیا۔');
    } catch (err) {
      showToastMsg(err instanceof Error ? err.message : 'حذف ناکام');
    } finally {
      setBusyId(null);
    }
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
  const newFeedbackCount = feedbackItems.filter((f) => f.status === 'new').length;
  const unreadAlertsCount = alerts.filter((a) => !a.read).length;
  const totalUnreadBadge = unreadAlertsCount + newFeedbackCount;

  useEffect(() => {
    updateAppBadge(totalUnreadBadge);
  }, [totalUnreadBadge]);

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
    all: 'تمام رجسٹرڈ کسٹمرز (Customer List)',
    pending: 'نئے کسٹمرز (OTP انتظار)',
    verified: 'تصدیق شدہ (ان لاک) کسٹمرز',
    suspicious: 'مشکوک / غلط OTP الرٹ',
    blacklist: 'ریموٹ بلیک لسٹ و بلاک شدہ کسٹمرز',
    generator: 'ان لاک کوپن کوڈ جنریٹر',
  };

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-[#041811] via-[#07241a] to-[#020a07] text-white p-3 sm:p-5"
      dir="rtl"
    >
      <div className="max-w-3xl mx-auto space-y-4 pb-10">
        {/* Top Bar — All buttons cleanly centered on one single row inside border */}
        <header className="bg-black/65 border-2 border-[#ffd700]/60 rounded-2xl p-3 shadow-xl space-y-2.5 overflow-hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black font-black flex items-center justify-center shrink-0 shadow">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-sm sm:text-base font-black text-[#ffd700] truncate">
                ابوحماد گرافکس • ایڈمن کنٹرول ایپ
              </h1>
              <p className="text-[10.5px] text-emerald-300 font-bold truncate">
                لائیو کسٹمر مانیٹرنگ، OTP و ریموٹ بلیک لسٹ
              </p>
            </div>
          </div>

          <div className="w-full flex items-center justify-center gap-1 flex-nowrap pt-2 border-t border-white/10">
            <a
              href="./"
              className="flex-1 min-w-0 px-1.5 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-[10px] sm:text-[11px] rounded-xl flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 text-[#ffd700] shrink-0" />
              <span className="truncate">مرکزی ایپ</span>
            </a>

            {isStandalone ? (
              <span className="flex-1 min-w-0 px-1.5 py-1.5 bg-emerald-800/80 border border-emerald-400/50 text-emerald-100 font-black text-[10px] sm:text-[11px] rounded-xl flex items-center justify-center gap-1 whitespace-nowrap">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">انسٹال شدہ</span>
              </span>
            ) : (installPrompt || isIosDevice) && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="flex-1 min-w-0 px-1.5 py-1.5 bg-[#00ffcc] text-black font-black text-[10px] sm:text-[11px] rounded-xl flex items-center justify-center gap-1 cursor-pointer shadow whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">انسٹال ایپ</span>
              </button>
            )}

            {isAuthorizedGoogle && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView((prev) => (prev === 'generator' ? 'all' : 'generator'));
                    setShowInbox(false);
                  }}
                  title="OTP کوپن جنریٹر"
                  className={`shrink-0 px-2.5 py-1.5 rounded-xl border cursor-pointer transition flex items-center justify-center ${
                    activeView === 'generator'
                      ? 'bg-[#ffd700] text-black border-white'
                      : 'bg-black/50 text-[#ffd700] border-[#ffd700]/40 hover:bg-white/10'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="ایڈمن لاگ آؤٹ"
                  className="flex-1 min-w-0 px-1.5 py-1.5 bg-rose-950/85 hover:bg-rose-900 border border-rose-500/60 text-rose-200 rounded-xl cursor-pointer flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-black whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">لاگ آؤٹ</span>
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
            {/* Live Monitoring & Screen Notification Control Panel — Clean Symmetrical Mobile Grid */}
            <div className="bg-black/55 border border-emerald-500/40 rounded-2xl p-3 space-y-2.5 shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div>
                  <div className="text-xs font-black text-[#ffd700]">
                    کسٹمر ایڈیشن ماسٹر کنٹرول
                  </div>
                  <div className="text-[11px] text-gray-300 font-bold flex items-center gap-1.5 flex-wrap">
                    <span>قدرت اللہ خان</span>
                    <span>•</span>
                    <span dir="ltr" className="font-mono text-white">03329106002</span>
                    <span>•</span>
                    <span className="text-emerald-400 inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      آن لائن
                    </span>
                  </div>
                </div>
                <span className="text-[10.5px] font-black text-emerald-200 bg-emerald-950/70 border border-emerald-500/35 px-2 py-0.5 rounded-lg">
                  لائیو مانیٹرنگ فعال ہے
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  className={`col-span-2 py-2 px-3 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border ${
                    notifPermission === 'granted'
                      ? 'bg-emerald-700 border-emerald-400 text-white'
                      : 'bg-[#ffd700] border-white text-black animate-pulse'
                  }`}
                >
                  {notifPermission === 'granted' ? <Check className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
                  <span>
                    {notifPermission === 'granted' ? 'اسکرین نوٹیفکیشن فعال ہے ✓' : 'اسکرین نوٹیفکیشن آن کریں'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={`py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border ${
                    soundEnabled
                      ? 'bg-emerald-950 border-[#00ffcc]/50 text-[#00ffcc]'
                      : 'bg-black/50 border-white/20 text-gray-300'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-3.5 h-3.5 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{soundEnabled ? 'آواز: آن' : 'آواز: بند'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTestLiveAlert}
                  className="py-2 px-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-[#ffd700] shrink-0" />
                  <span className="truncate">ٹیسٹ الرٹ</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleWakeLock}
                  className={`py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border ${
                    wakeLockActive
                      ? 'bg-amber-600 border-amber-300 text-white'
                      : 'bg-white/10 border-white/20 text-amber-200 hover:bg-white/20'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{wakeLockActive ? 'اسکرین آن ہے ✓' : 'اسکرین آن رکھیں'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showInbox;
                    setShowInbox(nextOpen);
                    if (nextOpen) {
                      setInboxTab(newFeedbackCount > 0 ? 'feedback' : 'alerts');
                      markAllAlertsRead();
                    }
                  }}
                  className={`relative py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer border ${
                    showInbox
                      ? 'bg-amber-500 text-black border-amber-300'
                      : 'bg-black/60 text-[#ffd700] border-[#ffd700]/45 hover:bg-white/10'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">ان باکس / پیغامات</span>
                  {totalUnreadBadge > 0 && (
                    <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-mono">
                      {totalUnreadBadge}
                    </span>
                  )}
                </button>
              </div>

              <div className="text-[10px] text-emerald-100/85 bg-black/40 border border-white/10 rounded-xl p-2 leading-relaxed text-center">
                ایپ کھلی یا بیک گراؤنڈ میں ہونے پر ہر نیا رجسٹریشن، غلط کوڈ اور کسٹمر سوال فوراً آواز اور اسکرین نوٹیفکیشن سے ملتا ہے۔ مکمل بند (Force Close) ہونے پر دوبارہ کھولتے ہی تمام رُکے ہوئے پیغامات فوراً ان باکس میں ظاہر ہو جاتے ہیں۔
              </div>
            </div>

            {/* LIVE ON-SCREEN ALERT BANNER FOR UNREAD INQUIRIES OR ALERTS */}
            {(newFeedbackCount > 0 || unreadAlertsCount > 0) && !showInbox && (
              <button
                type="button"
                onClick={() => {
                  setShowInbox(true);
                  setInboxTab(newFeedbackCount > 0 ? 'feedback' : 'alerts');
                  markAllAlertsRead();
                }}
                className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-600/90 via-rose-700/90 to-amber-600/90 border-2 border-[#ffd700] text-white shadow-xl flex items-center justify-between gap-2 cursor-pointer text-right animate-pulse"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing className="w-5 h-5 text-[#ffd700] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-[#ffd700] truncate">
                      {newFeedbackCount > 0
                        ? `💬 ${newFeedbackCount} نیا کسٹمر سوال / مسئلہ آیا ہے!`
                        : `🔔 ${unreadAlertsCount} نیا لائیو الرٹ موصول ہوا ہے!`}
                    </div>
                    <div className="text-[10.5px] text-white/95 truncate">
                      دیکھنے اور جواب دینے کے لیے یہاں کلک کریں
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 bg-black/60 text-[#ffd700] font-black text-[10px] rounded-xl shrink-0">
                  کھولیں ▾
                </span>
              </button>
            )}

            {/* 6 Clickable KPI Count Cards in Symmetrical 2-Column Mobile Grid (Direct Filtering — Zero Duplicate Bottom Tabs) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setActiveView('all')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
                  activeView === 'all'
                    ? 'bg-emerald-950/90 border-[#ffd700] shadow-lg scale-[1.01]'
                    : 'bg-black/50 border-white/15 hover:border-white/40'
                }`}
              >
                <div className="text-2xl font-black text-[#ffd700] font-mono">{totalCount}</div>
                <div className="text-xs text-white font-bold mt-0.5">کل کسٹمرز</div>
                <div className="text-[10px] text-[#ffd700] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('pending')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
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
                <div className="text-xs text-sky-100 font-bold mt-0.5">نئے / OTP انتظار</div>
                <div className="text-[10px] text-sky-300 font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('verified')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
                  activeView === 'verified'
                    ? 'bg-emerald-950/90 border-[#00ffcc] shadow-lg scale-[1.01]'
                    : 'bg-emerald-950/45 border-emerald-500/35 hover:border-[#00ffcc]/70'
                }`}
              >
                <div className="text-2xl font-black text-[#00ffcc] font-mono">{verifiedCount}</div>
                <div className="text-xs text-emerald-100 font-bold mt-0.5">تصدیق شدہ (ان لاک)</div>
                <div className="text-[10px] text-[#00ffcc] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('suspicious')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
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
                <div className="text-xs text-amber-100 font-bold mt-0.5">مشکوک الرٹ</div>
                <div className="text-[10px] text-[#ffd700] font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('blacklist')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
                  activeView === 'blacklist'
                    ? 'bg-rose-950/90 border-rose-400 shadow-lg scale-[1.01]'
                    : 'bg-rose-950/45 border-rose-500/35 hover:border-rose-400/70'
                }`}
              >
                <div className="text-2xl font-black text-rose-400 font-mono">{blacklistCount}</div>
                <div className="text-xs text-rose-100 font-bold mt-0.5">ریموٹ بلیک لسٹ</div>
                <div className="text-[10px] text-rose-300 font-bold mt-1">فہرست کھولیں ▾</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('generator')}
                className={`relative rounded-2xl p-3.5 text-center border-2 transition cursor-pointer ${
                  activeView === 'generator'
                    ? 'bg-[#ffd700]/20 border-[#ffd700] shadow-lg scale-[1.01]'
                    : 'bg-black/50 border-[#ffd700]/35 hover:border-[#ffd700]'
                }`}
              >
                <div className="flex items-center justify-center h-8">
                  <KeyRound className="w-6 h-6 text-[#ffd700]" />
                </div>
                <div className="text-xs text-[#ffd700] font-bold mt-0.5">کوپن کوڈ جنریٹر</div>
                <div className="text-[10px] text-gray-300 font-bold mt-1">کوڈ بنائیں ▾</div>
              </button>
            </div>

            {/* IN-APP LIVE ALERT & CUSTOMER INQUIRIES INBOX */}
            {showInbox && (
              <div className="bg-black/80 border-2 border-[#ffd700]/70 rounded-2xl p-3.5 space-y-3 shadow-2xl">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setInboxTab('alerts')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer flex items-center gap-1 ${
                        inboxTab === 'alerts'
                          ? 'bg-[#ffd700] text-black'
                          : 'bg-white/10 text-gray-200 hover:bg-white/20'
                      }`}
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      <span>الرٹس ({alerts.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInboxTab('feedback')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer flex items-center gap-1 ${
                        inboxTab === 'feedback'
                          ? 'bg-[#00ffcc] text-black'
                          : 'bg-white/10 text-gray-200 hover:bg-white/20'
                      }`}
                    >
                      <MessageSquareText className="w-3.5 h-3.5" />
                      <span>سوالات / مسائل ({feedbackItems.length})</span>
                      {newFeedbackCount > 0 && (
                        <span className="px-1.5 rounded-full bg-rose-600 text-white text-[9px] font-mono">
                          {newFeedbackCount}
                        </span>
                      )}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowInbox(false)}
                    className="p-1 text-gray-400 hover:text-white cursor-pointer"
                    aria-label="ان باکس بند کریں"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {inboxTab === 'alerts' ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={handleTestLiveAlert}
                        className="px-2.5 py-1 bg-emerald-800 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                      >
                        ٹیسٹ گھنٹی
                      </button>
                      {alerts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setAlerts([]);
                            try {
                              localStorage.removeItem(ADMIN_ALERTS_STORAGE_KEY);
                            } catch {
                              // ignore
                            }
                          }}
                          className="px-2.5 py-1 bg-rose-900 hover:bg-rose-800 text-rose-100 rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          سب صاف کریں
                        </button>
                      )}
                    </div>

                    {alerts.length === 0 ? (
                      <div className="text-center py-6 text-xs text-gray-400 font-bold">
                        ابھی تک کوئی نیا لائیو الرٹ موصول نہیں ہوا۔ جیسے ہی کوئی نیا کسٹمر، غلط کوڈ یا سوال آئے گا، یہاں فوری الرٹ اور گھنٹی بجے گی۔
                      </div>
                    ) : (
                      <div className="max-h-64 overflow-y-auto space-y-2">
                        {alerts.map((al) => (
                          <div
                            key={al.id}
                            className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                              al.kind === 'suspicious'
                                ? 'bg-amber-950/50 border-amber-500/60'
                                : al.kind === 'feedback'
                                ? 'bg-sky-950/50 border-sky-400/60'
                                : 'bg-emerald-950/45 border-[#00ffcc]/40'
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="font-black text-[#ffd700]">{al.title}</div>
                              <div className="text-[11px] text-gray-200">{al.body}</div>
                              <div className="text-[10px] text-gray-400">{al.createdAtLabel}</div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {al.kind === 'feedback' ? (
                                <button
                                  type="button"
                                  onClick={() => setInboxTab('feedback')}
                                  className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  سوال دیکھیں
                                </button>
                              ) : (
                                <>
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
                                </>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {feedbackItems.length === 0 ? (
                      <div className="text-center py-6 text-xs text-gray-400 font-bold">
                        ابھی تک کسی کسٹمر نے کوئی سوال یا مسئلہ نہیں بھیجا۔
                      </div>
                    ) : (
                      feedbackItems.map((fb) => (
                        <div
                          key={fb.id}
                          className={`p-3 rounded-xl border text-xs space-y-2 ${
                            fb.status === 'new'
                              ? 'bg-sky-950/60 border-[#00ffcc]'
                              : 'bg-black/50 border-white/15'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex items-center gap-1.5">
                              <span className="font-black text-[#ffd700]">{fb.name}</span>
                              {fb.status === 'new' ? (
                                <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] font-black">
                                  نیا
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-800 text-emerald-100 text-[9px] font-bold">
                                  پڑھا گیا
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400">{fb.createdAtLabel}</span>
                          </div>

                          <div className="text-gray-100 leading-relaxed bg-black/40 p-2 rounded-lg border border-white/10">
                            {fb.message}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-mono text-[11px] text-[#00ffcc]" dir="ltr">
                              {fb.phone || 'نمبر درج نہیں'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              {fb.phone && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = formatWhatsAppPhone(fb.phone);
                                    const reply = `السلام علیکم ${fb.name}! آپ کے پیغام "${fb.message.slice(0, 60)}" کے بارے میں ابوحماد ایڈمن کی طرف سے رابطہ ہے۔`;
                                    const url = target
                                      ? `https://api.whatsapp.com/send?phone=${target}&text=${encodeURIComponent(reply)}`
                                      : `https://api.whatsapp.com/send?text=${encodeURIComponent(reply)}`;
                                    openExternalUrl(url);
                                  }}
                                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10.5px] font-black flex items-center gap-1 cursor-pointer"
                                >
                                  <MessageCircle className="w-3 h-3 fill-current" />
                                  <span>جواب دیں</span>
                                </button>
                              )}
                              {fb.status === 'new' && (
                                <button
                                  type="button"
                                  disabled={busyId === `fb_${fb.id}`}
                                  onClick={() => handleMarkFeedbackReviewed(fb.id)}
                                  className="px-2.5 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded-lg text-[10.5px] font-black cursor-pointer"
                                >
                                  پڑھا گیا ✓
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busyId === `fb_del_${fb.id}`}
                                onClick={() => handleDeleteFeedback(fb.id)}
                                className="p-1 bg-rose-950 hover:bg-rose-900 text-rose-200 rounded-lg cursor-pointer"
                                title="پیغام حذف کریں"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ACTIVE KPI VIEW HEADER & SEARCH */}
            {activeView !== 'generator' && (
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
            )}

            {/* OTP COUPON GENERATOR VIEW (WhatsApp Auto-Paste + Manual Generator + Old Code Lookup) */}
            {activeView === 'generator' && (() => {
              let localSavedUsers: RegisteredUser[] = [];
              try {
                const rawLocal = localStorage.getItem('registered_users');
                const parsed = rawLocal ? JSON.parse(rawLocal) : [];
                if (Array.isArray(parsed)) localSavedUsers = parsed;
              } catch {
                localSavedUsers = [];
              }

              const combinedDirectory: RegisteredUser[] = [
                ...customers,
                ...localSavedUsers.filter(
                  (lu) =>
                    !customers.some(
                      (cu) =>
                        cu.deviceId === lu.deviceId &&
                        cleanDigits(cu.phone).slice(-10) === cleanDigits(lu.phone).slice(-10)
                    )
                ),
              ];

              const lookupQuery = oldCodeQuery.trim();
              const lookupDigits = cleanDigits(lookupQuery);
              const oldCodeMatches = lookupQuery
                ? combinedDirectory.filter((u) => {
                    const uDigits = cleanDigits(u.phone);
                    return (
                      (lookupDigits.length > 0 && uDigits.includes(lookupDigits)) ||
                      u.phone.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                      u.name.toLowerCase().includes(lookupQuery.toLowerCase()) ||
                      u.deviceId.toLowerCase().includes(lookupQuery.toLowerCase())
                    );
                  })
                : [];

              return (
                <div className="space-y-4">
                  {/* 1. WhatsApp Message Auto-Paste Box */}
                  <div className="bg-black/55 border-2 border-[#ffd700]/60 rounded-2xl p-4 space-y-3 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm sm:text-base font-black text-[#ffd700] flex items-center gap-2">
                        <Clipboard className="w-4 h-4 shrink-0" />
                        <span>واٹس ایپ میسج پیسٹ کریں (فوری آٹو کوڈ)</span>
                      </h3>
                    </div>

                    <p className="text-xs text-gray-200 leading-relaxed">
                      واٹس ایپ سے میسج کاپی کر کے یہاں پیسٹ کریں — نام، نمبر اور ڈیوائس آئی ڈی خودکار اٹھ کر کوڈ بن جائے گا اور لسٹڈ ڈائریکٹری میں آ جائے گا۔
                    </p>

                    <button
                      type="button"
                      onClick={handleDirectClipboardPaste}
                      disabled={isSavingOtpUser}
                      className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-[#ffd700] to-[#eab308] hover:from-[#ffe040] hover:to-[#facc15] text-black font-black text-xs sm:text-sm rounded-xl shadow flex items-center justify-center gap-2 cursor-pointer transition active:scale-95"
                    >
                      <Clipboard className="w-4 h-4" />
                      <span>ڈائریکٹ پیسٹ کریں</span>
                    </button>

                    <textarea
                      rows={4}
                      value={waPasteText}
                      onChange={(e) => void processWhatsAppPaste(e.target.value)}
                      placeholder={'واٹس ایپ میسج یہاں پیسٹ کریں، مثلاً:\nنام: Qudrat ullah Khan\nنمبر: 03329106002\nڈیوائس آئی ڈی: 2861'}
                      className="w-full p-3 rounded-xl bg-black/70 border border-emerald-500/40 focus:border-[#00ffcc] text-white text-xs sm:text-sm font-mono outline-none resize-y leading-relaxed placeholder:text-gray-400"
                    />
                  </div>

                  {/* 2. Unlock Coupon Code Display Box */}
                  <div className="bg-black/55 border-2 border-[#00ffcc]/50 rounded-2xl p-4 text-center space-y-3 shadow-xl">
                    {generatedOtp ? (
                      <>
                        <div className="text-xs font-black text-emerald-300 flex items-center justify-center gap-1.5">
                          <UserCheck className="w-4 h-4 text-[#00ffcc]" />
                          <span>
                            {otpName.trim() ? `${otpName.trim()} • ` : ''}
                            {otpPhone.trim()} (ID: {otpDevice.trim()})
                          </span>
                        </div>
                        <div className="text-3xl font-black font-mono text-[#00ffcc] tracking-widest bg-black/70 py-2.5 px-6 rounded-xl inline-block border border-[#00ffcc]/40">
                          {generatedOtp}
                        </div>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(generatedOtp)}
                            className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedCode === generatedOtp ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                            <span>{copiedCode === generatedOtp ? 'کاپی ہو گیا!' : 'کوڈ کاپی کریں'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSendWhatsAppOtp(otpPhone, generatedOtp, otpName || 'محترم گاہک')}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4 fill-current" />
                            <span>واٹس ایپ بھیجیں</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="py-2 space-y-1">
                        <div className="text-sm font-black text-white">ان لاک کوپن کوڈ یہاں ظاہر ہوگا</div>
                        <p className="text-xs text-gray-300 leading-relaxed">
                          واٹس ایپ میسج پیسٹ کرتے ہی کوپن کوڈ خودکار یہاں آ جائے گا اور کسٹمر لسٹ میں محفوظ ہو جائے گا۔
                        </p>
                      </div>
                    )}
                  </div>

                  {/* 3. Manual Unlock Code Generator */}
                  <div className="bg-black/55 border-2 border-[#ffd700]/60 rounded-2xl p-4 space-y-3 shadow-xl">
                    <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#ffd700]">
                      <KeyRound className="w-4 h-4" />
                      <span>دستی ان لاک کوڈ بنائیں</span>
                    </div>
                    <p className="text-xs text-gray-300">
                      نام، موبائل نمبر اور 4 ہندسوں کی ڈیوائس آئی ڈی دستی درج کر کے بھی کوڈ بنا سکتے ہیں۔
                    </p>

                    <form onSubmit={handleGenerateOtp} className="space-y-3">
                      <div>
                        <label className="block text-xs font-black text-[#ffd700] mb-1">
                          کسٹمر کا نام (اختیاری)
                        </label>
                        <input
                          type="text"
                          value={otpName}
                          onChange={(e) => setOtpName(e.target.value)}
                          placeholder="مثلاً: حاجی محمد اسلم"
                          className="w-full py-2.5 px-3 rounded-xl bg-black/70 border border-emerald-500/40 focus:border-[#ffd700] text-white font-bold text-sm outline-none placeholder:text-gray-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-[#ffd700] mb-1">
                          کسٹمر کا موبائل نمبر *
                        </label>
                        <input
                          type="tel"
                          value={otpPhone}
                          onChange={(e) => setOtpPhone(e.target.value)}
                          placeholder="03001234567"
                          dir="ltr"
                          className="w-full py-2.5 px-3 rounded-xl bg-black/70 border border-emerald-500/40 focus:border-[#ffd700] text-white font-bold text-sm font-mono text-center outline-none placeholder:text-gray-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-black text-[#ffd700] mb-1">
                          4 ہندسوں کی ڈیوائس آئی ڈی *
                        </label>
                        <input
                          type="text"
                          value={otpDevice}
                          onChange={(e) => setOtpDevice(e.target.value)}
                          placeholder="1234"
                          dir="ltr"
                          className="w-full py-2.5 px-3 rounded-xl bg-black/70 border border-emerald-500/40 focus:border-[#ffd700] text-white font-bold text-sm font-mono text-center outline-none placeholder:text-gray-400"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#00ffcc] mb-1">
                          اپنی مرضی کا یا پرانا کوڈ (اختیاری — خالی چھوڑیں تو نیا 6 ہندسوں کا کوڈ بنے گا)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={otpCustomCode}
                          onChange={(e) => setOtpCustomCode(e.target.value)}
                          placeholder="خالی = نیا محفوظ 6 ہندسوں کا کوڈ"
                          dir="ltr"
                          className="w-full py-2.5 px-3 rounded-xl bg-black/70 border border-[#00ffcc]/40 focus:border-[#00ffcc] text-white font-bold text-sm font-mono text-center outline-none placeholder:text-gray-400"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={isSavingOtpUser}
                        className="w-full py-3 bg-gradient-to-r from-[#ffd700] to-[#eab308] hover:from-[#ffe040] hover:to-[#facc15] text-black font-black text-sm rounded-xl shadow cursor-pointer flex items-center justify-center gap-2 transition active:scale-95"
                      >
                        {isSavingOtpUser ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Zap className="w-4 h-4" />
                        )}
                        <span>{isSavingOtpUser ? 'محفوظ ہو رہا ہے...' : 'مستقل لائسنس کوڈ بنائیں اور محفوظ کریں'}</span>
                      </button>
                    </form>
                  </div>

                  {/* 4. Old Code Lookup by Mobile Number */}
                  <div className="bg-black/55 border-2 border-emerald-500/50 rounded-2xl p-4 space-y-3 shadow-xl">
                    <div className="flex items-center gap-2 text-sm sm:text-base font-black text-[#00ffcc]">
                      <Search className="w-4 h-4" />
                      <span>پرانا کوڈ تلاش کریں (موبائل نمبر)</span>
                    </div>
                    <p className="text-xs text-gray-300">
                      محفوظ شدہ کسٹمرز (Cloud Directory و مقامی ریکارڈ) سے فوری پرانا کوڈ نکالیں۔
                    </p>

                    <div className="relative">
                      <input
                        type="tel"
                        value={oldCodeQuery}
                        onChange={(e) => setOldCodeQuery(e.target.value)}
                        placeholder="03XXXXXXXXX پرانا کوڈ تلاش کریں"
                        dir="ltr"
                        className="w-full py-2.5 px-4 rounded-xl bg-black/70 border border-emerald-500/50 focus:border-[#00ffcc] text-white font-bold text-sm font-mono text-center outline-none placeholder:text-gray-400"
                      />
                    </div>

                    {lookupQuery && (
                      oldCodeMatches.length === 0 ? (
                        <div className="text-center py-4 text-xs text-gray-400 font-bold bg-black/40 rounded-xl border border-white/10">
                          اس نمبر کا کوئی پرانا محفوظ شدہ کوڈ نہیں ملا۔
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                          {oldCodeMatches.map((match, idx) => {
                            const code = match.couponCode?.trim() || '';
                            return (
                              <div
                                key={match.id || `${match.phone}_${match.deviceId}_${idx}`}
                                className="p-3 rounded-xl bg-emerald-950/50 border border-[#00ffcc]/40 flex flex-wrap items-center justify-between gap-2 text-xs"
                              >
                                <div className="space-y-0.5 min-w-0">
                                  <div className="font-black text-[#ffd700]">{match.name}</div>
                                  <div className="text-gray-200 font-mono" dir="ltr">
                                    {match.phone} • ID: <span className="text-[#00ffcc]">{match.deviceId}</span>
                                  </div>
                                  <div className="text-[11px] text-gray-300">
                                    محفوظ کوڈ:{' '}
                                    <span className="font-mono font-black text-sm text-[#00ffcc]">
                                      {code || 'ابھی جاری نہیں ہوا'}
                                    </span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {code ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleCopy(code)}
                                        className="px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        {copiedCode === code ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                        <span>کاپی</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSendWhatsAppOtp(match.phone, code, match.name)}
                                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <MessageCircle className="w-3.5 h-3.5 fill-current" />
                                        <span>واٹس ایپ</span>
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => void handleApproveCustomer(match)}
                                      className="px-2.5 py-1.5 bg-[#ffd700] text-black rounded-lg font-black cursor-pointer"
                                    >
                                      منظور کریں
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })()}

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
            {activeView !== 'generator' && (filteredCustomers.length === 0 ? (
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
                          <span className="text-[11px] text-gray-300">لائسنس کوڈ:</span>
                          {user.couponCode ? (
                            <>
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
                            </>
                          ) : (
                            <span className="text-[11px] font-bold text-amber-300 bg-amber-950/60 border border-amber-500/40 px-2 py-0.5 rounded">
                              منظوری کے انتظار میں
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {!user.couponCode ? (
                            <button
                              type="button"
                              disabled={busyId === `approve_${regKey}`}
                              onClick={() => void handleApproveCustomer(user)}
                              className="px-3 py-1.5 bg-gradient-to-r from-[#ffd700] to-[#eab308] hover:brightness-105 text-black rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>{busyId === `approve_${regKey}` ? 'بن رہا ہے...' : 'منظور کریں اور کوڈ بنائیں'}</span>
                            </button>
                          ) : (
                            <>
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
                                disabled={busyId === `reset_${regKey}`}
                                onClick={() => void handleResetDevice(user)}
                                className="px-2.5 py-1.5 bg-sky-700 hover:bg-sky-600 text-white rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer"
                                title="نئے موبائل کے لیے ڈیوائس لاک ری سیٹ کریں"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>ڈیوائس ری سیٹ</span>
                              </button>
                            </>
                          )}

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
                                onClick={() => handleDeleteReg(user.id!, user)}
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
