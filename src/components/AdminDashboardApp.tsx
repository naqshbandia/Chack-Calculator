import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  ShieldAlert,
  Users,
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
} from 'lucide-react';
import { auth } from '../firebase';
import {
  ADMIN_EMAIL,
  adminDeleteRegistration,
  adminSetBlacklistKey,
  adminToggleUserAccess,
  CloudBlacklistRecord,
  completeAdminLoginFromGmailPaste,
  detectRuntimePlatform,
  isAdminEmailPendingVerification,
  isAuthorizedAdminUser,
  reloadCurrentAdminUser,
  resendAdminVerificationEmail,
  sendAdminGmailMagicLink,
  sendAdminPasswordSetupEmail,
  signInAdminWithEmail,
  signInAdminWithGoogle,
  signOutAdmin,
  subscribeAllRegistrations,
  subscribeCloudBlacklist,
} from '../services/firebaseService';
import { RegisteredUser } from '../types';
import {
  calculateExpectedOtp,
  formatWhatsAppPhone,
  openExternalUrl,
} from '../utils/calculator';

type AdminTab = 'customers' | 'blacklist' | 'generator';
type CustomerFilter = 'all' | 'pending' | 'verified' | 'suspicious' | 'blocked';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function AdminDashboardApp() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [loginMethod, setLoginMethod] = useState<'password' | 'gmailLink'>('password');
  const [linkRequested, setLinkRequested] = useState(false);
  const [emailPassword, setEmailPassword] = useState('');
  const [pastedGmailLink, setPastedGmailLink] = useState('');
  const isNativeApk = detectRuntimePlatform() === 'APK';

  const [activeTab, setActiveTab] = useState<AdminTab>('customers');
  const [filter, setFilter] = useState<CustomerFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [customers, setCustomers] = useState<RegisteredUser[]>([]);
  const [cloudBlacklist, setCloudBlacklist] = useState<CloudBlacklistRecord[]>([]);
  const [newBlockKey, setNewBlockKey] = useState('');
  const [toast, setToast] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // OTP Generator state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpDevice, setOtpDevice] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // PWA Install Prompt
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const showToastMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 4000);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });

    // If opened directly from a Firebase Email Sign-In Link in browser/PWA
    if (typeof window !== 'undefined' && window.location.href.includes('oobCode=')) {
      completeAdminLoginFromGmailPaste(window.location.href)
        .then((u) => {
          setFirebaseUser(u);
          window.history.replaceState({}, '', window.location.pathname);
          showToastMsg('✅ جی میل لنک سے کامیابی سے لاگ ان ہو گیا!');
        })
        .catch(() => {
          // If resetPassword link opened directly, ignore and let user paste/use UI
        });
    }

    return unsub;
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const isAuthorizedGoogle = isAuthorizedAdminUser(firebaseUser);
  const isFullyUnlocked = isAuthorizedGoogle;

  useEffect(() => {
    if (!authReady || !isFullyUnlocked) {
      setCustomers([]);
      setCloudBlacklist([]);
      return;
    }

    const unsubRegs = subscribeAllRegistrations(
      (list) => setCustomers(list),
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

    return () => {
      unsubRegs();
      unsubBlack();
    };
  }, [authReady, isFullyUnlocked]);


  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      await signInAdminWithGoogle();
      showToastMsg('✅ ایڈمن کلاؤڈ پورٹل کامیابی سے لاگ ان ہو گیا!');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'لاگ ان میں خرابی۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      const user = await signInAdminWithEmail(emailPassword);
      setFirebaseUser(user);
      if (isAuthorizedAdminUser(user)) {
        showToastMsg('✅ اب آپ مستقل طور پر لاگ ان ہو چکے ہیں — دوبارہ کوڈ نہیں مانگے گا!');
      } else if (isAdminEmailPendingVerification(user)) {
        setAuthNotice('تصدیقی ای میل بھیج دی گئی ہے۔ اپنی Gmail کھول کر لنک پر کلک کریں اور نیچے "تصدیق چیک کریں" دبائیں۔');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ای میل لاگ ان میں خرابی۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSendGmailAuthLink = async () => {
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      await sendAdminPasswordSetupEmail();
      setLinkRequested(true);
      setAuthNotice(
        `✅ ${ADMIN_EMAIL} پر لنک بھیج دیا گیا ہے!\n` +
        'اب اپنی Gmail کھولیں، نیلے لنک پر کلک کر کے کوئی بھی 6 ہندسوں کا پاس ورڈ Save کریں، اور پھر اوپر سفید باکس میں وہی پاس ورڈ لکھ کر ایڈمن پینل کھول لیں۔'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'ای میل بھیجنے میں مسئلہ۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handlePasteGmailLogin = async () => {
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      const user = await completeAdminLoginFromGmailPaste(pastedGmailLink, emailPassword);
      setFirebaseUser(user);
      setPastedGmailLink('');
      if (isAuthorizedAdminUser(user)) {
        showToastMsg('✅ جی میل تصدیق مکمل! اب ایپ مستقل لاگ ان رہے گی۔');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'لنک سے لاگ ان میں خرابی۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCheckEmailVerification = async () => {
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      const refreshed = await reloadCurrentAdminUser();
      setFirebaseUser(refreshed ? ({ ...refreshed } as User) : null);
      if (isAuthorizedAdminUser(refreshed)) {
        showToastMsg('✅ ای میل کی تصدیق مکمل ہو گئی!');
      } else {
        setAuthError('ابھی تک ای میل تصدیق نہیں ہوئی۔ Gmail ان باکس یا Spam میں لنک پر کلک کر کے دوبارہ چیک کریں۔');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'تصدیق چیک کرنے میں مسئلہ۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthError('');
    setAuthNotice('');
    setIsSigningIn(true);
    try {
      await resendAdminVerificationEmail();
      setAuthNotice(`✅ ${ADMIN_EMAIL} پر دوبارہ تصدیقی لنک بھیج دیا گیا ہے۔`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'لنک دوبارہ بھیجنے میں مسئلہ۔');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOutAdmin();
    setLinkRequested(false);
    setPastedGmailLink('');
    setEmailPassword('');
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      showToastMsg('✅ Admin App ہوم اسکرین پر انسٹال ہو رہی ہے!');
    }
  };

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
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
          ? `🚫 ${user.name} کو ریموٹ بلیک لسٹ میں شامل کر دیا گیا (تمام ڈیوائسز پر بلاک)۔`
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

  const totalCount = customers.length;
  const verifiedCount = customers.filter((c) => c.status === 'verified').length;
  const pendingCount = customers.filter((c) => c.status === 'pending').length;
  const alertCount = customers.filter(
    (c) => c.status === 'blocked' || c.status === 'suspicious' || (c.attempts || 0) >= 3
  ).length;

  const filteredCustomers = customers.filter((c) => {
    const isBlockedUser =
      c.status === 'blocked' ||
      cloudBlacklist.some((b) => b.key === c.deviceId || c.phone.includes(b.key));
    if (filter === 'pending' && c.status !== 'pending') return false;
    if (filter === 'verified' && (c.status !== 'verified' || isBlockedUser)) return false;
    if (filter === 'suspicious' && c.status !== 'suspicious' && (c.attempts || 0) < 3) return false;
    if (filter === 'blocked' && !isBlockedUser) return false;

    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.deviceId.toLowerCase().includes(q)
    );
  });

  return (
    <div
      className="min-h-screen bg-gradient-to-b from-[#041811] via-[#07241a] to-[#020a07] text-white p-3 sm:p-5"
      dir="rtl"
    >
      <div className="max-w-3xl mx-auto space-y-4 pb-10">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2 bg-black/60 border-2 border-[#ffd700]/60 rounded-2xl p-3.5 shadow-xl">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black font-black flex items-center justify-center shrink-0 shadow">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-[#ffd700] truncate">
                ابوحماد گرافکس • ایڈمن کنٹرول ایپ
              </h1>
              <p className="text-[11px] text-emerald-300 font-bold truncate">
                لائیو کسٹمر مانیٹرنگ، OTP و ریموٹ بلیک لسٹ سسٹم
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="px-2.5 py-1.5 bg-[#00ffcc] text-black font-black text-[11px] rounded-xl flex items-center gap-1 cursor-pointer shadow"
              >
                <Download className="w-3.5 h-3.5" />
                <span>انسٹال ایپ</span>
              </button>
            )}
            {isFullyUnlocked && (
              <button
                type="button"
                onClick={handleLogout}
                title="ایڈمن لاگ آؤٹ"
                className="p-2 bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-200 rounded-xl cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Status Toast */}
        {toast && (
          <div className="p-3 rounded-2xl bg-emerald-950 border-2 border-[#00ffcc] text-[#00ffcc] text-xs font-black text-center shadow-lg">
            {toast}
          </div>
        )}

        {/* Auth Gate */}
        {!authReady ? (
          <div className="max-w-md mx-auto bg-black/60 border-2 border-[#ffd700]/50 rounded-3xl p-8 text-center space-y-3 mt-10">
            <RefreshCw className="w-8 h-8 text-[#00ffcc] mx-auto animate-spin" />
            <p className="text-xs font-bold text-gray-300">ایڈمن سیشن چیک ہو رہا ہے...</p>
          </div>
        ) : !isFullyUnlocked ? (
          <div className="max-w-md mx-auto bg-black/60 border-2 border-[#ffd700] rounded-3xl p-5 sm:p-6 text-center space-y-4 shadow-2xl mt-5">
            <div className="space-y-1">
              <ShieldAlert className="w-11 h-11 text-[#00ffcc] mx-auto" />
              <h2 className="text-lg font-black text-[#ffd700]">ایڈمن ایپ تصدیق</h2>
              <p className="text-[11px] text-gray-300 leading-relaxed">
                صرف ایک بار تصدیق کریں — اس کے بعد ایپ ہمیشہ کھلی رہے گی
              </p>
            </div>

            {/* Locked Admin Email Field (Cannot be changed by anyone else) */}
            <div className="bg-emerald-950/60 border border-[#00ffcc]/40 rounded-2xl p-3 space-y-1 text-right">
              <label className="text-[11px] text-[#00ffcc] font-black flex items-center justify-between">
                <span>مجاز ایڈمن جی میل (تبدیل نہیں ہو سکتا)</span>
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

            {firebaseUser && !isAuthorizedGoogle && !isAdminEmailPendingVerification(firebaseUser) && (
              <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-500 text-rose-200 text-xs font-bold">
                موجودہ ای میل ({firebaseUser.email}) مجاز نہیں ہے۔ براہ کرم {ADMIN_EMAIL} استعمال کریں۔
              </div>
            )}

            {authNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-950 border border-emerald-500 text-emerald-200 text-xs font-bold leading-relaxed">
                {authNotice}
              </div>
            )}

            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-950 border border-rose-500 text-rose-200 text-xs font-bold leading-relaxed">
                {authError}
              </div>
            )}

            {isAdminEmailPendingVerification(firebaseUser) ? (
              <div className="space-y-2.5 bg-amber-950/50 border border-amber-500/50 rounded-2xl p-4">
                <p className="text-xs text-amber-200 font-bold leading-relaxed">
                  آپ کا ای میل اکاؤنٹ لاگ ان ہے مگر تصدیق باقی ہے۔ اپنی Gmail کھول کر تصدیقی لنک پر کلک کریں:
                </p>
                <button
                  type="button"
                  onClick={handleCheckEmailVerification}
                  disabled={isSigningIn}
                  className="w-full py-3 bg-[#00ffcc] text-black font-black text-xs rounded-xl cursor-pointer shadow"
                >
                  {isSigningIn ? 'چیک ہو رہا ہے...' : '✅ میں نے تصدیق کر دی — آگے بڑھیں'}
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isSigningIn}
                  className="w-full py-2.5 bg-black/50 border border-amber-400/50 text-amber-200 font-bold text-xs rounded-xl cursor-pointer"
                >
                  دوبارہ تصدیقی لنک بھیجیں
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {!isNativeApk && (
                  <button
                    type="button"
                    onClick={handleGoogleSignIn}
                    disabled={isSigningIn}
                    className="w-full py-3 px-4 bg-white hover:bg-gray-100 text-black font-black text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSigningIn ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                    <span>گوگل اکاؤنٹ سے سائن ان کریں</span>
                  </button>
                )}

                {loginMethod === 'password' ? (
                  <form
                    onSubmit={handleEmailSignIn}
                    className="space-y-3 bg-black/40 border border-white/15 rounded-2xl p-3.5 text-right"
                  >
                    <input
                      type="password"
                      value={emailPassword}
                      onChange={(e) => setEmailPassword(e.target.value)}
                      placeholder="اپنا 6+ ہندسوں کا کوڈ / پاس ورڈ لکھیں"
                      dir="ltr"
                      className="w-full py-3 px-3 rounded-xl bg-white text-black font-black text-sm text-center border-2 border-[#ffd700] outline-none"
                      required
                    />
                    <button
                      type="submit"
                      disabled={isSigningIn}
                      className="w-full py-3 bg-gradient-to-r from-[#ffd700] to-[#b8860b] text-black font-black text-sm rounded-xl cursor-pointer shadow-lg"
                    >
                      {isSigningIn ? 'کھل رہا ہے...' : 'ایڈمن پینل کھولیں'}
                    </button>

                    <div className="pt-2.5 border-t border-white/10 space-y-2 text-center">
                      <p className="text-[11px] text-emerald-300 font-bold leading-relaxed">
                        پہلی بار پاس ورڈ سیٹ کرنے کے لیے نیچے بٹن دبائیں، پھر Gmail میں آئے لنک پر کلک کر کے کوئی بھی 6 ہندسوں کا کوڈ Save کریں:
                      </p>
                      <button
                        type="button"
                        onClick={handleSendGmailAuthLink}
                        disabled={isSigningIn}
                        className="w-full py-2.5 bg-emerald-900/80 hover:bg-emerald-800 border border-[#00ffcc]/50 text-[#00ffcc] font-black text-xs rounded-xl cursor-pointer"
                      >
                        {linkRequested ? 'دوبارہ جی میل پر پاس ورڈ لنک بھیجیں' : 'جی میل پر پاس ورڈ سیٹ لنک بھیجیں'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLoginMethod('gmailLink');
                          setAuthError('');
                        }}
                        className="w-full text-[11px] text-gray-300 underline font-bold pt-1 cursor-pointer"
                      >
                        یا Gmail لنک یہاں پیسٹ کر کے سیٹ کریں
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2.5 bg-black/40 border border-white/15 rounded-2xl p-3.5 text-right">
                    <button
                      type="button"
                      onClick={handleSendGmailAuthLink}
                      disabled={isSigningIn}
                      className="w-full py-3 bg-gradient-to-r from-[#ffd700] to-[#b8860b] text-black font-black text-sm rounded-xl cursor-pointer shadow-lg"
                    >
                      {isSigningIn
                        ? 'بھیجا جا رہا ہے...'
                        : linkRequested
                          ? 'دوبارہ جی میل پر لنک بھیجیں'
                          : 'سبمٹ کریں (جی میل پر لنک بھیجیں)'}
                    </button>

                    <div className="space-y-2 pt-2 border-t border-white/10">
                      <input
                        type="password"
                        value={emailPassword}
                        onChange={(e) => setEmailPassword(e.target.value)}
                        placeholder="پہلے اپنا 6+ ہندسوں کا نیا کوڈ یہاں لکھیں"
                        dir="ltr"
                        className="w-full py-2.5 px-3 rounded-xl bg-white text-black font-bold text-xs text-center border-2 border-[#ffd700] outline-none"
                      />
                      <input
                        type="text"
                        value={pastedGmailLink}
                        onChange={(e) => setPastedGmailLink(e.target.value)}
                        placeholder="Gmail سے کاپی کیا ہوا لنک یہاں پیسٹ کریں"
                        dir="ltr"
                        className="w-full py-2.5 px-3 rounded-xl bg-white text-black font-mono text-xs text-center border-2 border-[#00ffcc] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handlePasteGmailLogin}
                        disabled={isSigningIn || !pastedGmailLink.trim()}
                        className="w-full py-3 bg-[#00ffcc] disabled:opacity-40 text-black font-black text-xs rounded-xl cursor-pointer shadow"
                      >
                        {isSigningIn ? 'تصدیق ہو رہی ہے...' : 'تصدیق کریں اور ایڈمن پینل کھولیں'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('password');
                        setAuthError('');
                      }}
                      className="w-full text-[11px] text-[#ffd700] underline font-bold text-center pt-1 cursor-pointer"
                    >
                      واپس کوڈ / پاس ورڈ لاگ ان پر جائیں
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* LIVE ADMIN WORKSPACE */
          <div className="space-y-4">
            {/* 4 Live KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-black/50 border border-white/15 rounded-2xl p-3 text-center">
                <div className="text-[11px] text-gray-300 font-bold">کل رجسٹرڈ</div>
                <div className="text-2xl font-black text-white font-mono mt-0.5">{totalCount}</div>
              </div>
              <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-2xl p-3 text-center">
                <div className="text-[11px] text-emerald-300 font-bold">تصدیق شدہ (ان لاک)</div>
                <div className="text-2xl font-black text-[#00ffcc] font-mono mt-0.5">{verifiedCount}</div>
              </div>
              <div className="bg-amber-950/60 border border-amber-500/40 rounded-2xl p-3 text-center">
                <div className="text-[11px] text-amber-300 font-bold">نئے / زیرِ التواء</div>
                <div className="text-2xl font-black text-[#ffd700] font-mono mt-0.5">{pendingCount}</div>
              </div>
              <div className="bg-rose-950/60 border border-rose-500/40 rounded-2xl p-3 text-center">
                <div className="text-[11px] text-rose-300 font-bold">مشکوک / بلاک</div>
                <div className="text-2xl font-black text-rose-400 font-mono mt-0.5">{alertCount}</div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="grid grid-cols-3 gap-1.5 bg-black/50 p-1.5 rounded-2xl border border-[#ffd700]/30 text-xs font-black">
              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className={`py-2.5 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'customers' ? 'bg-emerald-600 text-white shadow' : 'text-gray-300 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>کسٹمرز ({totalCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('blacklist')}
                className={`py-2.5 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'blacklist' ? 'bg-rose-600 text-white shadow' : 'text-gray-300 hover:text-white'
                }`}
              >
                <Ban className="w-4 h-4" />
                <span>بلیک لسٹ ({cloudBlacklist.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('generator')}
                className={`py-2.5 px-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === 'generator' ? 'bg-[#ffd700] text-black shadow' : 'text-gray-300 hover:text-white'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>کوپن جنریٹر</span>
              </button>
            </div>

            {/* TAB 1: LIVE CUSTOMERS MONITOR */}
            {activeTab === 'customers' && (
              <div className="space-y-3">
                {/* Search + Filter */}
                <div className="bg-black/45 border border-white/15 rounded-2xl p-3 space-y-2.5">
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

                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    {(
                      [
                        ['all', 'سب'],
                        ['pending', 'نئے (OTP انتظار)'],
                        ['verified', 'تصدیق شدہ'],
                        ['suspicious', 'مشکوک / چوری الرٹ'],
                        ['blocked', 'بلاک شدہ'],
                      ] as [CustomerFilter, string][]
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setFilter(key)}
                        className={`px-2.5 py-1 rounded-lg border cursor-pointer transition ${
                          filter === key
                            ? 'bg-[#ffd700] text-black border-[#ffd700]'
                            : 'bg-black/50 text-gray-300 border-white/15 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Customer Cards */}
                {filteredCustomers.length === 0 ? (
                  <div className="bg-black/40 border border-white/10 rounded-2xl p-8 text-center text-xs text-gray-400 font-bold">
                    ابھی تک اس فہرست میں کوئی کسٹمر موجود نہیں ہے۔
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredCustomers.map((user) => {
                      const isBlockedNow =
                        user.status === 'blocked' ||
                        cloudBlacklist.some((b) => b.key === user.deviceId || user.phone.includes(b.key));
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
                          {/* Top Row */}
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

                          {/* Details Row */}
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

                          {/* OTP + Actions Row */}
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

            {/* TAB 2: REMOTE BLACKLIST */}
            {activeTab === 'blacklist' && (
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

            {/* TAB 3: OTP COUPON GENERATOR */}
            {activeTab === 'generator' && (
              <div className="bg-black/50 border border-[#ffd700]/40 rounded-2xl p-4 space-y-4">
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
          </div>
        )}
      </div>
    </div>
  );
}
