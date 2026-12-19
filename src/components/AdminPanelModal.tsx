import React, { useState, useEffect } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  X,
  ShieldAlert,
  KeyRound,
  Ban,
  Copy,
  Check,
  MessageCircle,
  Unlock,
  Users,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  Clock,
  LogOut,
  RefreshCw,
  Clipboard,
  Search,
  Zap,
} from 'lucide-react';
import {
  cleanDigits,
  getBlacklist,
  blockItem,
  unblockItem,
  clearEntireBlacklist,
  isUserBlocked,
  formatWhatsAppPhone,
  openExternalUrl,
  getShareableAppUrl,
  generateSecureLicenseCode,
  parseWhatsAppRegistrationText,
} from '../utils/calculator';
import { auth, getFirebaseProjectId } from '../firebase';
import {
  ADMIN_EMAIL,
  adminResetLicenseDevice,
  adminSaveCustomerRegistration,
  adminSetBlacklistKey,
  adminToggleUserAccess,
  CloudBlacklistRecord,
  consumeAdminRedirectSignIn,
  isAuthorizedAdminUser,
  signInAdminWithGoogle,
  signOutAdmin,
  subscribeAllRegistrations,
  subscribeCloudBlacklist,
  UNAUTHORIZED_DOMAIN_PREFIX,
} from '../services/firebaseService';
import { RegisteredUser, AppTheme } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  registeredUsers: RegisteredUser[];
  onBlacklistUpdated: () => void;
  theme: AppTheme;
}

type ModalView = 'all' | 'pending' | 'verified' | 'blacklist' | 'generator';

export const AdminPanelModal: React.FC<Props> = ({
  isOpen,
  onClose,
  registeredUsers,
  onBlacklistUpdated,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudUsers, setCloudUsers] = useState<RegisteredUser[]>([]);
  const [cloudBlacklist, setCloudBlacklist] = useState<CloudBlacklistRecord[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeView, setActiveView] = useState<ModalView>('all');

  // Generator inputs
  const [waPasteText, setWaPasteText] = useState('');
  const [targetName, setTargetName] = useState('');
  const [targetPhone, setTargetPhone] = useState('');
  const [targetDevice, setTargetDevice] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [isSavingCode, setIsSavingCode] = useState(false);
  const [oldCodeSearch, setOldCodeSearch] = useState('');
  const [copied, setCopied] = useState(false);

  // Blacklist state
  const [blacklist, setBlacklist] = useState<string[]>([]);
  const [newBlockItem, setNewBlockItem] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const isCloudAdmin = isAuthorizedAdminUser(firebaseUser);

  const refreshBlacklistState = () => {
    setBlacklist(getBlacklist());
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });

    void consumeAdminRedirectSignIn()
      .then((u) => {
        if (u) setFirebaseUser(u);
      })
      .catch((err) => {
        setAuthError(err instanceof Error ? err.message : 'گوگل سائن ان میں خرابی۔');
      });

    return unsub;
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshBlacklistState();
      setStatusMessage('');
      setAuthError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !isCloudAdmin) {
      return;
    }

    const unsubUsers = subscribeAllRegistrations(
      (list) => setCloudUsers(list),
      (err) => setStatusMessage('⚠️ کلاؤڈ کسٹمرز لوڈ ناکام: ' + err.message)
    );
    const unsubBlack = subscribeCloudBlacklist(
      (items) => setCloudBlacklist(items),
      (err) => setStatusMessage('⚠️ کلاؤڈ بلیک لسٹ لوڈ ناکام: ' + err.message)
    );
    return () => {
      unsubUsers();
      unsubBlack();
    };
  }, [isOpen, isCloudAdmin]);

  if (!isOpen) return null;

  const handleCloudGoogleSignIn = async () => {
    setCloudLoading(true);
    setAuthError('');
    try {
      await signInAdminWithGoogle();
      setStatusMessage('✅ گوگل کلاؤڈ لائیو ڈیٹا منسلک ہو گیا!');
      setTimeout(() => setStatusMessage(''), 3000);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'گوگل سائن ان میں مسئلہ');
    } finally {
      setCloudLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAdmin();
    setCloudUsers([]);
    setCloudBlacklist([]);
  };

  const handleOpenDedicatedAdminApp = () => {
    const base =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin.replace(/\/+$/, '')
        : getShareableAppUrl().replace(/\/+$/, '');
    openExternalUrl(`${base}/admin.html`);
  };

  const saveModalGeneratedUser = async (custName: string, phone: string, devId: string, code: string) => {
    setIsSavingCode(true);
    try {
      await adminSaveCustomerRegistration({
        name: custName.trim(),
        phone: phone.trim(),
        deviceId: devId.trim(),
        couponCode: code,
      });
      setStatusMessage(`✅ کوڈ (${code}) بن گیا اور کسٹمر لسٹ میں محفوظ ہو گیا!`);
      setTimeout(() => setStatusMessage(''), 3500);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'محفوظ کرنے میں مسئلہ');
    } finally {
      setIsSavingCode(false);
    }
  };

  const handleModalWhatsAppPaste = async (rawText: string) => {
    setWaPasteText(rawText);
    const parsed = parseWhatsAppRegistrationText(rawText);
    if (parsed.name) setTargetName(parsed.name);
    if (parsed.phone) setTargetPhone(parsed.phone);
    if (parsed.deviceId) setTargetDevice(parsed.deviceId);

    if (cleanDigits(parsed.phone).length >= 5 && parsed.deviceId.trim().length >= 2) {
      const code = generateSecureLicenseCode();
      setGeneratedCode(code);
      await saveModalGeneratedUser(parsed.name, parsed.phone, parsed.deviceId, code);
    }
  };

  const handleDirectModalPaste = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        setStatusMessage('⚠️ نیچے باکس میں دبا کر Paste کریں۔');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setStatusMessage('⚠️ کلپ بورڈ خالی ہے۔');
        return;
      }
      await handleModalWhatsAppPaste(text);
    } catch {
      setStatusMessage('⚠️ براہ کرم نیچے باکس میں دبا کر Paste کریں۔');
    }
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPhone.trim() || !targetDevice.trim()) {
      setStatusMessage('⚠️ براہ کرم موبائل نمبر اور ڈیوائس آئی ڈی دونوں درج کریں۔');
      setTimeout(() => setStatusMessage(''), 3000);
      return;
    }
    const code = generateSecureLicenseCode();
    setGeneratedCode(code);
    await saveModalGeneratedUser(targetName, targetPhone, targetDevice, code);
  };

  const handleApproveModalUser = async (user: RegisteredUser) => {
    const code = user.couponCode?.trim() || generateSecureLicenseCode();
    try {
      await adminSaveCustomerRegistration({
        name: user.name,
        phone: user.phone,
        deviceId: user.deviceId,
        couponCode: code,
        existingRegId: user.id,
      });
      setStatusMessage(`✅ ${user.name} منظور ہو گئے! مستقل لائسنس کوڈ: ${code}`);
      setTimeout(() => setStatusMessage(''), 4000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'منظوری ناکام');
    }
  };

  const handleResetModalDevice = async (user: RegisteredUser) => {
    try {
      await adminResetLicenseDevice(user);
      setStatusMessage(`🔓 ${user.name} کی ڈیوائس لاک ری سیٹ ہو گئی!`);
      setTimeout(() => setStatusMessage(''), 3500);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'ری سیٹ ناکام');
    }
  };

  const handleCopyCode = () => {
    if (!generatedCode) return;
    navigator.clipboard.writeText(generatedCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendWhatsAppToCustomer = (phone: string, code: string, custName = 'محترم گاہک') => {
    const text =
      `السلام علیکم ${custName}!%0A` +
      `آپ کی فیس موصول ہو گئی ہے اور ابوحماد پرو چک کیلکولیٹر کیلیے آپ کا ان لاک کوپن کوڈ یہ ہے:%0A%0A` +
      `🔑 *کوپن کوڈ:* ${code}%0A%0A` +
      `اس کوڈ کو ایپ کے سیکیورٹی لاک میں درج کر کے ان لاک کریں۔ شکریہ!%0A` +
      `قدرت اللہ خان - 03329106002`;

    const target = formatWhatsAppPhone(phone);
    const url = target
      ? `https://api.whatsapp.com/send?phone=${target}&text=${text}`
      : `https://api.whatsapp.com/send?text=${text}`;
    openExternalUrl(url);
  };

  const handleAddBlockItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newBlockItem.trim();
    if (!clean) return;
    blockItem(clean);
    if (isCloudAdmin) {
      try {
        await adminSetBlacklistKey(clean, true);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'کلاؤڈ بلاک ناکام');
      }
    }
    refreshBlacklistState();
    setNewBlockItem('');
    onBlacklistUpdated();
    setStatusMessage(`✅ "${clean}" کو بلاک لسٹ میں شامل کر دیا گیا۔`);
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleRemoveBlockItem = async (item: string) => {
    unblockItem(item);
    if (isCloudAdmin) {
      try {
        await adminSetBlacklistKey(item, false);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'کلاؤڈ بحالی ناکام');
      }
    }
    refreshBlacklistState();
    onBlacklistUpdated();
    setStatusMessage(`✅ کسٹمر "${item}" کو کامیابی سے بحال (Unblock) کر دیا گیا ہے۔`);
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleClearAll = () => {
    clearEntireBlacklist();
    refreshBlacklistState();
    onBlacklistUpdated();
    setStatusMessage('✅ مقامی بلاک لسٹ صاف کر دی گئی ہے۔');
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleQuickToggleBlockUser = async (user: RegisteredUser) => {
    const isCurrentlyBlocked =
      user.status === 'blocked' ||
      isUserBlocked(user.phone, user.deviceId) ||
      cloudBlacklist.some((b) => b.key === user.deviceId || user.phone.includes(b.key));

    if (isCurrentlyBlocked) {
      unblockItem(user.phone);
      if (user.deviceId) unblockItem(user.deviceId);
    } else {
      blockItem(user.phone);
      if (user.deviceId) blockItem(user.deviceId);
    }

    if (isCloudAdmin) {
      try {
        await adminToggleUserAccess(user, !isCurrentlyBlocked);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : 'کلاؤڈ اپڈیٹ ناکام');
      }
    }

    refreshBlacklistState();
    onBlacklistUpdated();
    setStatusMessage(
      !isCurrentlyBlocked
        ? `🚫 ${user.name} کو بلاک کر دیا گیا ہے۔`
        : `✅ ${user.name} (${user.phone}) کی رسائی بحال کر دی گئی ہے۔`
    );
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const combinedUsers: RegisteredUser[] = isCloudAdmin
    ? [
        ...cloudUsers,
        ...registeredUsers.filter(
          (localU) => !cloudUsers.some((cu) => cu.deviceId === localU.deviceId && cu.phone === localU.phone)
        ),
      ]
    : [];

  const combinedBlacklist = Array.from(
    new Set([...cloudBlacklist.map((b) => b.key), ...blacklist])
  );

  const pendingCount = combinedUsers.filter((u) => u.status === 'pending').length;
  const verifiedCount = combinedUsers.filter((u) => u.status === 'verified').length;

  const visibleUsers = combinedUsers.filter((u) => {
    if (activeView === 'pending') return u.status === 'pending';
    if (activeView === 'verified') return u.status === 'verified';
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-xl my-6 bg-gradient-to-b from-[#160d08] via-[#0f1f18] to-[#06150f] border-2 border-[#ffd700] rounded-3xl p-5 sm:p-6 text-white shadow-2xl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 p-2 rounded-full bg-black/50 text-gray-300 hover:text-white cursor-pointer"
          aria-label="بند کریں"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center pb-4 border-b border-[#ffd700]/30">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black shadow-lg mb-2">
            <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#ffd700] tracking-wide">
            ایڈمن کلاؤڈ پورٹل (Admin Panel)
          </h2>
          <p className="text-xs text-gray-300 mt-1">
            گوگل اکاؤنٹ ({ADMIN_EMAIL}) سے محفوظ لائیو کنٹرول
          </p>
        </div>

        {/* Status notification toast */}
        {statusMessage && (
          <div className="my-2 p-2.5 rounded-xl bg-emerald-950 border border-emerald-400 text-emerald-300 text-xs text-center font-bold">
            {statusMessage}
          </div>
        )}

        {/* Strict Google Auth Gate */}
        {!authReady ? (
          <div className="py-10 text-center space-y-2">
            <RefreshCw className="w-7 h-7 text-[#00ffcc] mx-auto animate-spin" />
            <p className="text-xs text-gray-300 font-bold">تصدیق چیک ہو رہی ہے...</p>
          </div>
        ) : !isCloudAdmin ? (
          <div className="py-6 space-y-4 max-w-sm mx-auto text-center">
            <div className="space-y-1">
              <ShieldAlert className="w-10 h-10 text-[#00ffcc] mx-auto mb-1" />
              <p className="text-sm font-black text-white">1-ٹاپ گوگل ایڈمن سائن ان</p>
              <p className="text-xs text-gray-300 leading-relaxed">
                فائر بیس رولز کے مطابق صرف تصدیق شدہ ایڈمن ای میل{' '}
                <span className="font-mono text-[#ffd700] font-bold" dir="ltr">{ADMIN_EMAIL}</span>{' '}
                سے ہی رسائی ممکن ہے۔
              </p>
            </div>

            {firebaseUser && (
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs font-bold space-y-2">
                <div>
                  موجودہ لاگ ان ({firebaseUser.email || 'نامعلوم'}) مجاز ایڈمن نہیں ہے۔
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-1 bg-rose-700 hover:bg-rose-600 text-white rounded-lg text-[11px] font-black cursor-pointer"
                >
                  موجودہ اکاؤنٹ لاگ آؤٹ کریں
                </button>
              </div>
            )}

            {authError && (
              authError.startsWith(UNAUTHORIZED_DOMAIN_PREFIX) ? (
                <div className="p-3 rounded-2xl bg-rose-950/90 border border-rose-500 text-rose-100 text-xs space-y-2 text-right">
                  <div className="font-black text-[#ffd700] text-center">
                    ⚠️ یہ ڈومین Firebase Authorized Domains میں شامل نہیں ہے
                  </div>
                  <div className="bg-black/70 border border-white/15 rounded-xl p-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[#00ffcc] truncate select-all" dir="ltr">
                      {authError.slice(UNAUTHORIZED_DOMAIN_PREFIX.length) || window.location.hostname}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const host = authError.slice(UNAUTHORIZED_DOMAIN_PREFIX.length) || window.location.hostname;
                        navigator.clipboard.writeText(host).catch(() => undefined);
                        setStatusMessage(`✅ ڈومین "${host}" کاپی ہو گیا!`);
                        setTimeout(() => setStatusMessage(''), 2500);
                      }}
                      className="px-2.5 py-1 bg-white text-black font-black rounded-lg text-[10px] shrink-0 cursor-pointer flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>کاپی</span>
                    </button>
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
                <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs font-bold">
                  {authError}
                </div>
              )
            )}

            <button
              type="button"
              disabled={cloudLoading}
              onClick={handleCloudGoogleSignIn}
              className="w-full py-3.5 px-4 bg-white hover:bg-gray-100 text-black font-black rounded-xl shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-sm"
            >
              {cloudLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              )}
              <span>{cloudLoading ? 'سائن ان ہو رہا ہے...' : `گوگل سے سائن ان کریں (${ADMIN_EMAIL})`}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenDedicatedAdminApp}
              className="w-full py-2.5 px-3 bg-emerald-900/70 hover:bg-emerald-800 border border-[#00ffcc]/40 text-[#00ffcc] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>الگ ایڈمن PWA ایپ (/admin.html) کھولیں</span>
            </button>
          </div>
        ) : (
          /* Authenticated Admin Workspace */
          <div className="py-3 space-y-4">
            {/* Top Connected Bar + Dedicated Admin App Link */}
            <div className="p-3 rounded-2xl bg-black/50 border border-[#00ffcc]/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#00ffcc]">
                  <CheckCircle2 className="w-4 h-4" />
                  <span dir="ltr">{firebaseUser?.email}</span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-2.5 py-1 bg-rose-950 hover:bg-rose-900 border border-rose-500/40 text-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>لاگ آؤٹ</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleOpenDedicatedAdminApp}
                className="w-full py-2 px-3 bg-emerald-900/80 hover:bg-emerald-800 border border-[#00ffcc]/40 text-[#00ffcc] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>الگ ایڈمن کنٹرول PWA ایپ (الگ آئیکن و لائیو الرٹس) کھولیں</span>
              </button>
            </div>

            {/* Clickable KPI Filter Cards + Coupon Generator Trigger */}
            <div className="grid grid-cols-5 gap-1.5 text-center text-[11px] font-black">
              <button
                type="button"
                onClick={() => setActiveView('all')}
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  activeView === 'all'
                    ? 'bg-emerald-700/80 border-[#00ffcc] text-white shadow'
                    : 'bg-black/45 border-white/15 text-gray-300 hover:border-white/30'
                }`}
              >
                <div className="text-base font-mono">{combinedUsers.length}</div>
                <div className="truncate">کل کسٹمر</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('pending')}
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  activeView === 'pending'
                    ? 'bg-amber-700/80 border-[#ffd700] text-white shadow'
                    : 'bg-black/45 border-white/15 text-amber-300 hover:border-amber-400/50'
                }`}
              >
                <div className="text-base font-mono">{pendingCount}</div>
                <div className="truncate">نئے OTP</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('verified')}
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  activeView === 'verified'
                    ? 'bg-emerald-800/80 border-[#00ffcc] text-white shadow'
                    : 'bg-black/45 border-white/15 text-[#00ffcc] hover:border-[#00ffcc]/50'
                }`}
              >
                <div className="text-base font-mono">{verifiedCount}</div>
                <div className="truncate">تصدیق شدہ</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('blacklist')}
                className={`p-2 rounded-xl border transition cursor-pointer ${
                  activeView === 'blacklist'
                    ? 'bg-rose-700/80 border-rose-400 text-white shadow'
                    : 'bg-black/45 border-white/15 text-rose-300 hover:border-rose-400/50'
                }`}
              >
                <div className="text-base font-mono">{combinedBlacklist.length}</div>
                <div className="truncate">بلیک لسٹ</div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('generator')}
                className={`p-2 rounded-xl border transition cursor-pointer flex flex-col items-center justify-center ${
                  activeView === 'generator'
                    ? 'bg-[#ffd700] border-white text-black shadow'
                    : 'bg-black/45 border-[#ffd700]/40 text-[#ffd700] hover:bg-[#ffd700]/15'
                }`}
              >
                <KeyRound className="w-4 h-4 mb-0.5" />
                <div className="truncate">کوپن کوڈ</div>
              </button>
            </div>

            {/* CUSTOMERS VIEW (all / pending / verified) */}
            {(activeView === 'all' || activeView === 'pending' || activeView === 'verified') && (
              <div className="space-y-2.5">
                <div className="text-xs text-gray-300 font-semibold flex justify-between items-center">
                  <span className="flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#00ffcc]" />
                    رجسٹرڈ کسٹمرز ({visibleUsers.length})
                  </span>
                  <span className="text-[10px] text-gray-400">1-کلک پر ریموٹ بلاک / بحال کریں</span>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {visibleUsers.length === 0 ? (
                    <div className="text-center py-8 text-xs text-gray-400 bg-black/30 rounded-xl border border-gray-800">
                      اس فہرست میں فی الحال کوئی کسٹمر موجود نہیں ہے۔
                    </div>
                  ) : (
                    visibleUsers.map((user, idx) => {
                      const userIsBlocked =
                        user.status === 'blocked' ||
                        isUserBlocked(user.phone, user.deviceId) ||
                        cloudBlacklist.some((b) => b.key === user.deviceId || user.phone.includes(b.key));
                      const isSuspicious = user.status === 'suspicious' || (user.attempts || 0) >= 3;

                      return (
                        <div
                          key={user.id || idx}
                          className={`border rounded-xl p-3 text-xs space-y-2 transition ${
                            userIsBlocked
                              ? 'bg-rose-950/40 border-rose-600/80 shadow-md'
                              : isSuspicious
                              ? 'bg-amber-950/35 border-amber-500/80'
                              : 'bg-black/50 border-gray-700 hover:border-[#ffd700]/50'
                          }`}
                        >
                          <div className="flex justify-between items-center gap-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-extrabold text-sm text-[#ffd700]">{user.name}</span>
                              {userIsBlocked ? (
                                <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                                  بلاک شدہ
                                </span>
                              ) : isSuspicious ? (
                                <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-[10px] font-bold">
                                  مشکوک ({user.attempts} کوششیں)
                                </span>
                              ) : user.status === 'verified' ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-800 text-emerald-200 text-[10px] font-bold inline-flex items-center gap-0.5">
                                  <CheckCircle2 className="w-3 h-3" /> تصدیق شدہ
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-sky-800 text-sky-200 text-[10px] font-bold inline-flex items-center gap-0.5">
                                  <Clock className="w-3 h-3" /> نیا (OTP انتظار)
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400">{user.registeredAt}</span>
                          </div>

                          <div className="grid grid-cols-2 gap-1 text-[11px] text-gray-300">
                            <div>موبائل: <span className="text-white font-mono" dir="ltr">{user.phone}</span></div>
                            <div>ڈیوائس: <span className="text-white font-mono">{user.deviceId}</span></div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-gray-800">
                            <div>
                              <span className="text-[10px] text-gray-300">کوڈ: </span>
                              {user.couponCode ? (
                                <span className="font-mono font-bold text-[#00ffcc] text-xs">{user.couponCode}</span>
                              ) : (
                                <span className="text-[10px] font-bold text-amber-300">زیرِ منظوری</span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {!user.couponCode ? (
                                <button
                                  type="button"
                                  onClick={() => void handleApproveModalUser(user)}
                                  className="px-2.5 py-1 bg-[#ffd700] text-black rounded-lg font-black text-[11px] flex items-center gap-1 cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>منظور کریں</span>
                                </button>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSendWhatsAppToCustomer(user.phone, user.couponCode, user.name)}
                                    className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                                  >
                                    <MessageCircle className="w-3 h-3 fill-current" />
                                    <span>کوڈ</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleResetModalDevice(user)}
                                    className="px-2 py-1 bg-sky-700 hover:bg-sky-600 text-white rounded-lg font-bold text-[10px] cursor-pointer"
                                    title="ڈیوائس ری سیٹ"
                                  >
                                    ری سیٹ
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => handleQuickToggleBlockUser(user)}
                                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer transition ${
                                  userIsBlocked
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : 'bg-rose-700 hover:bg-rose-600 text-white'
                                }`}
                              >
                                {userIsBlocked ? (
                                  <>
                                    <Unlock className="w-3 h-3" />
                                    <span>بحال</span>
                                  </>
                                ) : (
                                  <>
                                    <Ban className="w-3 h-3" />
                                    <span>بلاک</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* BLACKLIST VIEW */}
            {activeView === 'blacklist' && (
              <div className="space-y-4">
                <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-3 text-xs text-gray-200">
                  <div className="font-bold text-rose-300 flex items-center gap-1 mb-1">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    بلیک لسٹ کنٹرول (بلاک و بحالی):
                  </div>
                  نمبر یا ڈیوائس آئی ڈی شامل کرنے سے کلاؤڈ اور مقامی دونوں جگہ فوری بلاک ہو جائے گا۔
                </div>

                <form onSubmit={handleAddBlockItem} className="flex gap-2">
                  <input
                    type="text"
                    value={newBlockItem}
                    onChange={(e) => setNewBlockItem(e.target.value)}
                    placeholder="موبائل نمبر (03...) یا ڈیوائس آئی ڈی..."
                    dir="ltr"
                    className="flex-1 py-2.5 px-3 rounded-xl bg-white text-black font-bold text-xs border-2 border-rose-500 outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl flex items-center gap-1 shadow cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                    <span>فوری بلاک</span>
                  </button>
                </form>

                <div className="bg-black/50 border border-gray-700 rounded-xl p-3 max-h-60 overflow-y-auto space-y-2">
                  <div className="text-xs font-bold text-gray-300 flex justify-between items-center border-b border-gray-700 pb-1.5">
                    <span>موجودہ بلاک شدہ افراد ({combinedBlacklist.length}):</span>
                    {blacklist.length > 0 && (
                      <button
                        onClick={handleClearAll}
                        className="text-[11px] text-rose-400 hover:underline font-bold cursor-pointer"
                      >
                        مقامی لسٹ صاف کریں
                      </button>
                    )}
                  </div>

                  {combinedBlacklist.length === 0 ? (
                    <div className="text-center py-6 text-xs text-emerald-400 font-bold">
                      ✅ اس وقت کوئی نمبر بلاک نہیں ہے۔
                    </div>
                  ) : (
                    combinedBlacklist.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-rose-950/40 border border-rose-900/80 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Ban className="w-4 h-4 text-rose-400" />
                          <span className="font-mono font-bold text-rose-200" dir="ltr">{item}</span>
                        </div>
                        <button
                          onClick={() => handleRemoveBlockItem(item)}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5" />
                          <span>بحال کریں</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* COUPON GENERATOR VIEW */}
            {activeView === 'generator' && (() => {
              const query = oldCodeSearch.trim();
              const qDigits = cleanDigits(query);
              const oldMatches = query
                ? combinedUsers.filter(
                    (u) =>
                      (qDigits.length > 0 && cleanDigits(u.phone).includes(qDigits)) ||
                      u.phone.toLowerCase().includes(query.toLowerCase()) ||
                      u.name.toLowerCase().includes(query.toLowerCase()) ||
                      u.deviceId.toLowerCase().includes(query.toLowerCase())
                  )
                : [];

              return (
                <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
                  <div className="bg-black/40 p-3.5 rounded-xl border border-[#ffd700]/40 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#ffd700] flex items-center gap-1.5">
                        <Clipboard className="w-4 h-4" />
                        واٹس ایپ میسج پیسٹ کریں (فوری آٹو کوڈ)
                      </span>
                      <button
                        type="button"
                        onClick={handleDirectModalPaste}
                        className="px-3 py-1.5 bg-[#ffd700] text-black font-black text-[11px] rounded-lg cursor-pointer"
                      >
                        ڈائریکٹ پیسٹ کریں
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={waPasteText}
                      onChange={(e) => void handleModalWhatsAppPaste(e.target.value)}
                      placeholder={'نام: Qudrat ullah Khan\nنمبر: 03329106002\nڈیوائس آئی ڈی: 2861'}
                      className="w-full p-2.5 rounded-lg bg-black/70 border border-gray-600 text-white font-mono text-xs outline-none"
                    />
                  </div>

                  {generatedCode && (
                    <div className="bg-gradient-to-r from-emerald-950 to-black border-2 border-[#00ffcc] p-4 rounded-xl text-center space-y-3">
                      <div className="text-3xl font-black text-[#00ffcc] font-mono tracking-widest bg-black/60 py-2 px-4 rounded-lg inline-block border border-[#00ffcc]/40">
                        {generatedCode}
                      </div>

                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCopyCode}
                          className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copied ? 'کاپی ہوگیا!' : 'کوڈ کاپی'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSendWhatsAppToCustomer(targetPhone, generatedCode, targetName || 'محترم گاہک')}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5 fill-current" />
                          <span>واٹس ایپ بھیجیں</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleGenerateCode} className="space-y-3 bg-black/40 p-4 rounded-xl border border-gray-700">
                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        کسٹمر کا نام (اختیاری):
                      </label>
                      <input
                        type="text"
                        value={targetName}
                        onChange={(e) => setTargetName(e.target.value)}
                        placeholder="مثلاً: حاجی محمد اسلم"
                        className="w-full py-2 px-3 rounded-lg bg-white text-black font-bold text-sm border border-gray-400 outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-gray-300 mb-1">
                          کسٹمر کا موبائل نمبر *:
                        </label>
                        <input
                          type="tel"
                          value={targetPhone}
                          onChange={(e) => setTargetPhone(e.target.value)}
                          placeholder="03001234567"
                          dir="ltr"
                          className="w-full py-2.5 px-3 rounded-lg bg-white text-black font-bold text-sm text-right font-mono border border-gray-400 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-300 mb-1">
                          4 ہندسوں کی ڈیوائس آئی ڈی *:
                        </label>
                        <input
                          type="text"
                          value={targetDevice}
                          onChange={(e) => setTargetDevice(e.target.value)}
                          placeholder="1234"
                          dir="ltr"
                          className="w-full py-2.5 px-3 rounded-lg bg-white text-black font-bold text-sm text-center font-mono border border-gray-400 outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSavingCode}
                      className="w-full py-2.5 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-extrabold rounded-lg text-sm shadow transition cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <Zap className="w-4 h-4" />
                      <span>{isSavingCode ? 'محفوظ ہو رہا ہے...' : 'کوڈ بنائیں اور محفوظ کریں'}</span>
                    </button>
                  </form>

                  <div className="bg-black/40 p-3.5 rounded-xl border border-emerald-500/40 space-y-2.5">
                    <div className="text-xs font-black text-[#00ffcc] flex items-center gap-1.5">
                      <Search className="w-4 h-4" />
                      <span>پرانا کوڈ تلاش کریں (موبائل نمبر)</span>
                    </div>
                    <input
                      type="tel"
                      value={oldCodeSearch}
                      onChange={(e) => setOldCodeSearch(e.target.value)}
                      placeholder="03XXXXXXXXX"
                      dir="ltr"
                      className="w-full py-2 px-3 rounded-lg bg-white text-black font-bold text-xs font-mono text-center outline-none"
                    />
                    {query && (
                      oldMatches.length === 0 ? (
                        <div className="text-center py-2 text-[11px] text-gray-400">کوئی پرانا کوڈ نہیں ملا۔</div>
                      ) : (
                        <div className="space-y-1.5">
                          {oldMatches.map((m, idx) => (
                            <div key={m.id || idx} className="p-2 rounded-lg bg-emerald-950/50 border border-[#00ffcc]/30 flex items-center justify-between gap-2 text-xs">
                              <div>
                                <div className="font-bold text-[#ffd700]">{m.name}</div>
                                <div className="font-mono text-[11px] text-gray-300" dir="ltr">{m.phone} • {m.couponCode}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSendWhatsAppToCustomer(m.phone, m.couponCode, m.name)}
                                className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-bold cursor-pointer"
                              >
                                واٹس ایپ
                              </button>
                            </div>
                          ))}
                        </div>
                      )
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-gray-800 flex items-center justify-between text-xs text-gray-400">
          <span>ایڈمن: قدرت اللہ خان (03329106002)</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            بند کریں
          </button>
        </div>
      </div>
    </div>
  );
};
