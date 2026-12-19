import React, { useState, useRef } from 'react';
import { Lock, Unlock, MessageCircle, RotateCcw, Eye, EyeOff, RefreshCw, Wifi } from 'lucide-react';
import { getDeviceId } from '../utils/calculator';
import {
  recordCustomerFailedAttempt,
  verifyAndBindLicenseOnline,
} from '../services/firebaseService';
import { AppTheme } from '../types';

interface Props {
  userName: string;
  userPhone: string;
  onUnlock: () => void;
  onReset: () => void;
  onOpenAPKModal?: () => void;
  theme: AppTheme;
}

export const SecurityLockCard: React.FC<Props> = ({
  userName,
  userPhone,
  onUnlock,
  onReset,
  theme,
}) => {
  const [couponCode, setCouponCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const failedCountRef = useRef(0);
  const deviceId = getDeviceId();
  const isDark = theme === 'dark';

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!couponCode.trim()) {
      setErrorMsg('براہ کرم ایڈمن کا بھیجا ہوا 6 ہندسوں کا لائسنس کوڈ درج کریں۔');
      return;
    }

    setIsVerifying(true);
    try {
      const result = await verifyAndBindLicenseOnline(userPhone, couponCode, deviceId);
      if (result.ok) {
        onUnlock();
      } else {
        if (result.reason === 'invalid' || result.reason === 'device_mismatch') {
          failedCountRef.current += 1;
          void recordCustomerFailedAttempt(userName, userPhone, deviceId, failedCountRef.current);
        }
        setErrorMsg(
          result.message ||
            'غلط کوڈ! فیس ادا کرنے کے بعد واٹس ایپ (03329106002) سے درست کوڈ حاصل کریں۔'
        );
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const whatsappMessage = `محترم قدرت اللہ بھائی! میں نے رجسٹریشن فارم سبمٹ کر دیا ہے۔%0Aنام: ${encodeURIComponent(userName)}%0Aنمبر: ${encodeURIComponent(userPhone)}%0Aڈیوائس آئی ڈی: ${deviceId}%0Aبراہ کرم فیس تصدیق کے بعد میرا مستقل لائسنس کوڈ بھیج دیں۔`;
  const whatsappUrl = `https://wa.me/923329106002?text=${whatsappMessage}`;

  return (
    <div
      className={`overflow-hidden rounded-3xl border shadow-xl transition-colors ${
        isDark
          ? 'bg-gradient-to-b from-[#07261c] via-[#041a13] to-[#03130e] border-[#ffd700]/50 text-white'
          : 'bg-white border-emerald-200/90 text-slate-900 shadow-emerald-950/10'
      }`}
      dir="rtl"
    >
      <div className="h-1.5 w-full bg-gradient-to-r from-[#064e3b] via-[#10b981] to-[#f59e0b]" />

      <div className="p-4 sm:p-6 space-y-4">
        {/* Icon and title */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#d49b00] via-[#ffd700] to-[#d49b00] text-[#052e16] shadow-lg">
            <Lock className="w-7 h-7 stroke-[2.3]" />
          </div>
          <h2 className={`text-xl sm:text-2xl font-black tracking-wide ${isDark ? 'text-[#ffd700]' : 'text-emerald-950'}`}>
            سیکیورٹی لاک
          </h2>
          <p className={`text-xs sm:text-sm font-semibold leading-relaxed ${isDark ? 'text-gray-200' : 'text-slate-600'}`}>
            محترم <span className={`font-black ${isDark ? 'text-[#00ffcc]' : 'text-emerald-700'}`}>{userName || 'کسٹمر'}</span>!
            فیس ادا کرنے کے بعد واٹس ایپ پر اسکرین شاٹ بھیجیں اور ایڈمن سے موصول شدہ اپنا مستقل کوڈ درج کریں۔
          </p>
          <div
            className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1 text-[10px] sm:text-[11px] font-bold border ${
              isDark
                ? 'bg-emerald-900/50 border-[#00ffcc]/30 text-[#00ffcc]'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <Wifi className="w-3 h-3 shrink-0" />
            <span>صرف پہلی بار تصدیق کے لیے نیٹ • بعد میں زندگی بھر آف لائن</span>
          </div>
        </div>

        {/* User details card */}
        <div
          className={`border p-3 rounded-2xl text-xs space-y-1.5 text-center ${
            isDark ? 'bg-black/40 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center justify-center gap-2">
            <span className="font-bold">موبائل نمبر:</span>
            <span className="font-mono font-black text-amber-600" dir="ltr">
              {userPhone}
            </span>
          </div>
          <div className="flex items-center justify-center gap-2">
            <span className="font-bold">آپ کی ڈیوائس آئی ڈی:</span>
            <span
              dir="ltr"
              className={`font-mono font-black px-2 py-0.5 rounded-lg border ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/40 text-[#ffd700]'
                  : 'bg-amber-50 border-amber-300 text-amber-700'
              }`}
            >
              {deviceId}
            </span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleUnlock} className="space-y-3.5">
          <div>
            <label className={`block text-xs font-extrabold mb-1.5 text-center ${isDark ? 'text-gray-200' : 'text-slate-700'}`}>
              مستقل لائسنس کوڈ (6 ہندسے):
            </label>
            <div className="relative">
              <input
                type={showCode ? 'text' : 'password'}
                inputMode="numeric"
                autoComplete="one-time-code"
                dir="ltr"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                placeholder="••••••"
                disabled={isVerifying}
                className="w-full py-3.5 px-12 rounded-2xl bg-white text-black font-black text-center text-xl tracking-[0.25em] border-2 border-amber-400 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 shadow-inner font-mono"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                aria-label={showCode ? 'کوڈ چھپائیں' : 'کوڈ دیکھیں'}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-100 text-xs text-center font-bold leading-relaxed">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={isVerifying}
            className="w-full py-3.5 px-3 bg-gradient-to-r from-[#d49b00] via-[#ffd700] to-[#d49b00] hover:brightness-105 disabled:opacity-70 text-[#052e16] font-black text-sm sm:text-base rounded-2xl shadow-lg shadow-amber-500/25 border border-amber-300/80 transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap touch-manipulation"
          >
            {isVerifying ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin shrink-0" />
                <span>تصدیق ہو رہی ہے...</span>
              </>
            ) : (
              <>
                <Unlock className="w-5 h-5 stroke-[2.5] shrink-0" />
                <span>ان لاک کریں (Unlock App)</span>
              </>
            )}
          </button>
        </form>

        {/* WhatsApp Link */}
        <div className="pt-1 text-center space-y-2.5">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs sm:text-sm font-black transition shadow touch-manipulation active:scale-95 whitespace-nowrap ${
              isDark
                ? 'bg-emerald-600/35 hover:bg-emerald-600/45 border border-emerald-400 text-[#00ffcc]'
                : 'bg-emerald-700 hover:bg-emerald-800 text-white'
            }`}
          >
            <MessageCircle className="w-4 h-4 fill-current shrink-0" />
            <span>واٹس ایپ پر اسکرین شاٹ اور کوڈ حاصل کریں</span>
          </a>

          <div className="flex items-center justify-center text-xs pt-1">
            <button
              type="button"
              onClick={onReset}
              className={`hover:underline inline-flex items-center gap-1 font-bold touch-manipulation cursor-pointer ${
                isDark ? 'text-[#ffd700]' : 'text-slate-600'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              دوبارہ رجسٹریشن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
