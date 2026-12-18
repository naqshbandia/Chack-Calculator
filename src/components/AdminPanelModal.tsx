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
  Lock,
  Unlock,
  Users,
  AlertTriangle,
  ExternalLink,
  CheckCircle2,
  Clock,
  Cloud,
} from 'lucide-react';
import {
  calculateExpectedOtp,
  getBlacklist,
  verifyAdminPassword,
  blockItem,
  unblockItem,
  clearEntireBlacklist,
  isUserBlocked,
  formatWhatsAppPhone,
  openExternalUrl,
  getShareableAppUrl,
} from '../utils/calculator';
import { auth } from '../firebase';
import {
  ADMIN_EMAIL,
  adminSetBlacklistKey,
  adminToggleUserAccess,
  CloudBlacklistRecord,
  isAuthorizedAdminUser,
  signInAdminWithGoogle,
  subscribeAllRegistrations,
  subscribeCloudBlacklist,
} from '../services/firebaseService';
import { RegisteredUser, AppTheme } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  registeredUsers: RegisteredUser[];
  onBlacklistUpdated: () => void;
  theme: AppTheme;
}

export const AdminPanelModal: React.FC<Props> = ({
  isOpen,
  onClose,
  registeredUsers,
  onBlacklistUpdated,
}) => {
  const [isAdminAuth, setIsAdminAuth] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [authError, setAuthError] = useState('');

  // Firebase Cloud Admin Auth
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudUsers, setCloudUsers] = useState<RegisteredUser[]>([]);
  const [cloudBlacklist, setCloudBlacklist] = useState<CloudBlacklistRecord[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);

  // Admin Tabs: 'generator' | 'blacklist' | 'users'
  const [activeTab, setActiveTab] = useState<'generator' | 'blacklist' | 'users'>('users');

  // Generator inputs
  const [targetPhone, setTargetPhone] = useState('');
  const [targetDevice, setTargetDevice] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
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
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (isOpen) {
      refreshBlacklistState();
      setStatusMessage('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !isAdminAuth || !isCloudAdmin) {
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
  }, [isOpen, isAdminAuth, isCloudAdmin]);

  if (!isOpen) return null;

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyAdminPassword(adminPass)) {
      setIsAdminAuth(true);
      setAuthError('');
    } else {
      setAuthError('غلط ایڈمن پن کوڈ! صرف مجاز ایڈمن ہی رسائی حاصل کر سکتا ہے۔');
    }
  };

  const handleCloudGoogleSignIn = async () => {
    setCloudLoading(true);
    try {
      await signInAdminWithGoogle();
      setStatusMessage('✅ گوگل کلاؤڈ لائیو ڈیٹا منسلک ہو گیا!');
      setTimeout(() => setStatusMessage(''), 3000);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'گوگل سائن ان میں مسئلہ');
      setTimeout(() => setStatusMessage(''), 4000);
    } finally {
      setCloudLoading(false);
    }
  };

  const handleOpenDedicatedAdminApp = () => {
    const base = getShareableAppUrl().replace(/\/+$/, '');
    openExternalUrl(`${base}/admin.html`);
  };

  const handleGenerateCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetPhone.trim() || !targetDevice.trim()) {
      setStatusMessage('⚠️ براہ کرم موبائل نمبر اور ڈیوائس آئی ڈی دونوں درج کریں۔');
      setTimeout(() => setStatusMessage(''), 3000);
      return;
    }
    const code = calculateExpectedOtp(targetPhone.trim(), targetDevice.trim());
    setGeneratedCode(code);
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

  // Merge cloud users (when signed in) + any local-only registrations
  const combinedUsers: RegisteredUser[] = isCloudAdmin
    ? [
        ...cloudUsers,
        ...registeredUsers.filter(
          (localU) => !cloudUsers.some((cu) => cu.deviceId === localU.deviceId && cu.phone === localU.phone)
        ),
      ]
    : registeredUsers;

  const combinedBlacklist = Array.from(
    new Set([...cloudBlacklist.map((b) => b.key), ...blacklist])
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-xl my-6 bg-gradient-to-b from-[#160d08] via-[#0f1f18] to-[#06150f] border-2 border-[#ffd700] rounded-3xl p-5 sm:p-6 text-white shadow-2xl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 p-2 rounded-full bg-black/50 text-gray-300 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center pb-4 border-b border-[#ffd700]/30">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black shadow-lg mb-2">
            <ShieldAlert className="w-8 h-8 stroke-[2.2]" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-[#ffd700] tracking-wide">
            خفیہ ایڈمن پورٹل (Admin Panel)
          </h2>
          <p className="text-xs text-gray-300 mt-1">
            کوپن جنریٹر، لائیو کسٹمر لسٹ اور ریموٹ بلیک لسٹ کنٹرول
          </p>
        </div>

        {/* Status notification toast */}
        {statusMessage && (
          <div className="my-2 p-2.5 rounded-xl bg-emerald-950 border border-emerald-400 text-emerald-300 text-xs text-center font-bold">
            {statusMessage}
          </div>
        )}

        {/* If Not Authenticated: Login Card */}
        {!isAdminAuth ? (
          <form onSubmit={handleAdminLogin} className="py-6 space-y-4 max-w-sm mx-auto">
            <div className="text-center space-y-1">
              <Lock className="w-10 h-10 text-[#ffd700] mx-auto mb-2 opacity-90" />
              <label className="block text-sm font-bold text-gray-200">
                ایڈمن خفیہ پن کوڈ درج کریں:
              </label>
              <p className="text-xs text-gray-400">(صرف ایڈمن کی ذاتی رسائی کیلیے)</p>
            </div>

            <input
              type="password"
              value={adminPass}
              onChange={(e) => setAdminPass(e.target.value)}
              placeholder="••••••••"
              className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-black text-center text-xl tracking-[0.3em] border-2 border-[#ffd700] outline-none focus:ring-2 focus:ring-[#00ffcc]"
              autoFocus
            />

            {authError && (
              <div className="p-2.5 rounded-lg bg-red-950/80 border border-red-500 text-red-200 text-xs text-center font-bold">
                {authError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 px-4 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-black rounded-xl shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <KeyRound className="w-4 h-4" />
              ایڈمن پورٹل کھولیں
            </button>
          </form>
        ) : (
          /* Authenticated Admin Dashboard */
          <div className="py-3 space-y-4">
            {/* Cloud Sync + Standalone Admin App Banner */}
            <div className="p-3 rounded-2xl bg-black/50 border border-[#00ffcc]/40 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Cloud className={`w-4 h-4 ${isCloudAdmin ? 'text-[#00ffcc]' : 'text-amber-400'}`} />
                  <span>
                    {isCloudAdmin
                      ? `لائیو کلاؤڈ منسلک (${firebaseUser?.email})`
                      : 'لائیو کسٹمرز دیکھنے کیلئے گوگل سائن ان کریں:'}
                  </span>
                </div>
                {!isCloudAdmin && (
                  <button
                    type="button"
                    disabled={cloudLoading}
                    onClick={handleCloudGoogleSignIn}
                    className="px-3 py-1 bg-white text-black font-black text-[11px] rounded-lg cursor-pointer"
                  >
                    {cloudLoading ? 'جاری...' : `سائن ان (${ADMIN_EMAIL})`}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleOpenDedicatedAdminApp}
                className="w-full py-2 px-3 bg-emerald-900/80 hover:bg-emerald-800 border border-[#00ffcc]/40 text-[#00ffcc] font-black text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>الگ ایڈمن کنٹرول ایپ (Admin App / PWA) کھولیں</span>
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-3 gap-1.5 bg-black/50 p-1.5 rounded-xl border border-[#ffd700]/30 text-xs font-bold">
              <button
                onClick={() => setActiveTab('users')}
                className={`py-2 px-1 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer ${
                  activeTab === 'users'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>کسٹمرز ({combinedUsers.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('blacklist')}
                className={`py-2 px-1 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer ${
                  activeTab === 'blacklist'
                    ? 'bg-rose-600 text-white shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <Ban className="w-3.5 h-3.5" />
                <span>بلیک لسٹ ({combinedBlacklist.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('generator')}
                className={`py-2 px-1 rounded-lg transition flex items-center justify-center gap-1 cursor-pointer ${
                  activeTab === 'generator'
                    ? 'bg-[#ffd700] text-black shadow'
                    : 'text-gray-300 hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>کوپن جنریٹر</span>
              </button>
            </div>

            {/* TAB: CUSTOMERS */}
            {activeTab === 'users' && (
              <div className="space-y-3">
                <div className="text-xs text-gray-300 font-semibold flex justify-between items-center">
                  <span>رجسٹرڈ کسٹمرز ({combinedUsers.length}):</span>
                  <span className="text-[10px] text-gray-400">1-کلک پر ریموٹ بلاک / بحال کریں</span>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {combinedUsers.length === 0 ? (
                    <div className="text-center py-8 text-xs text-gray-400 bg-black/30 rounded-xl border border-gray-800">
                      ابھی تک کوئی کسٹمر رجسٹر نہیں ہوا ہے۔
                    </div>
                  ) : (
                    combinedUsers.map((user, idx) => {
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

                          <div className="flex items-center justify-between pt-1 border-t border-gray-800">
                            <div>
                              <span className="text-[10px] text-gray-300">کوڈ: </span>
                              <span className="font-mono font-bold text-[#00ffcc] text-xs">{user.couponCode}</span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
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

                              <button
                                onClick={() => handleSendWhatsAppToCustomer(user.phone, user.couponCode, user.name)}
                                className="px-2.5 py-1 bg-teal-700 hover:bg-teal-600 text-white rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                              >
                                <MessageCircle className="w-3 h-3 fill-current" />
                                <span>کوڈ</span>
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

            {/* TAB: BLACKLIST */}
            {activeTab === 'blacklist' && (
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

            {/* TAB: COUPON GENERATOR */}
            {activeTab === 'generator' && (
              <div className="space-y-4">
                <form onSubmit={handleGenerateCode} className="space-y-3 bg-black/40 p-4 rounded-xl border border-gray-700">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-300 mb-1">
                        کسٹمر کا موبائل نمبر:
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
                        کسٹمر کی ڈیوائس آئی ڈی:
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
                    className="w-full py-2.5 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-extrabold rounded-lg text-sm shadow transition cursor-pointer"
                  >
                    ⚡ ان لاک کوپن کوڈ بنائیں
                  </button>
                </form>

                {generatedCode && (
                  <div className="bg-gradient-to-r from-emerald-950 to-black border-2 border-[#00ffcc] p-4 rounded-xl text-center space-y-3">
                    <div className="text-3xl font-black text-[#00ffcc] font-mono tracking-widest bg-black/60 py-2 px-4 rounded-lg inline-block border border-[#00ffcc]/40">
                      {generatedCode}
                    </div>

                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        onClick={handleCopyCode}
                        className="px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copied ? 'کاپی ہوگیا!' : 'کوڈ کاپی'}</span>
                      </button>

                      <button
                        onClick={() => handleSendWhatsAppToCustomer(targetPhone, generatedCode)}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5 fill-current" />
                        <span>واٹس ایپ بھیجیں</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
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
