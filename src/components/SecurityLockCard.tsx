import React, { useState, useRef } from 'react';
import { Lock, Unlock, MessageCircle, RotateCcw, Share2 } from 'lucide-react';
import { getDeviceId, verifyCouponCode } from '../utils/calculator';
import { recordCustomerFailedAttempt, recordCustomerUnlockSuccess } from '../services/firebaseService';
import { AppTheme } from '../types';

interface Props {
  userName: string;
  userPhone: string;
  onUnlock: () => void;
  onReset: () => void;
  onOpenAPKModal: () => void;
  theme: AppTheme;
}

export const SecurityLockCard: React.FC<Props> = ({
  userName,
  userPhone,
  onUnlock,
  onReset,
  onOpenAPKModal,
  theme,
}) => {
  const [couponCode, setCouponCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const failedCountRef = useRef(0);
  const deviceId = getDeviceId();
  const isDark = theme === 'dark';

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!couponCode.trim()) {
      setErrorMsg('براہ کرم کوپن کوڈ درج کریں۔');
      return;
    }

    const isValid = verifyCouponCode(couponCode, userPhone, deviceId);
    if (isValid) {
      void recordCustomerUnlockSuccess(userName, userPhone, deviceId, couponCode);
      onUnlock();
    } else {
      failedCountRef.current += 1;
      void recordCustomerFailedAttempt(userName, userPhone, deviceId, failedCountRef.current);
      setErrorMsg('غلط کوڈ! فیس ادا کرنے کے بعد واٹس ایپ (03329106002) سے درست کوڈ حاصل کریں۔');
    }
  };

  const whatsappMessage = `محترم قدرت اللہ بھائی! میں نے رجسٹریشن کر لی ہے۔%0Aنام: ${encodeURIComponent(userName)}%0Aنمبر: ${encodeURIComponent(userPhone)}%0Aڈیوائس آئی ڈی: ${deviceId}%0Aبراہ کرم میرا ان لاک کوپن کوڈ بھیج دیں۔`;
  const whatsappUrl = `https://wa.me/923329106002?text=${whatsappMessage}`;

  return (
    <div 
      className={`p-5 sm:p-7 rounded-3xl border-2 shadow-2xl space-y-5 transition-colors ${
        isDark 
          ? 'bg-black/60 backdrop-blur-md border-[#ffd700] text-white' 
          : 'bg-white border-emerald-600 text-slate-900 shadow-xl'
      }`} 
      dir="rtl"
    >
      {/* Icon and title */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black shadow-lg">
          <Lock className="w-8 h-8 stroke-[2.2]" />
        </div>
        <h2 className={`text-2xl font-black tracking-wide ${isDark ? 'text-[#ffd700]' : 'text-emerald-900'}`}>
          سیکیورٹی لاک
        </h2>
        <p className={`text-xs sm:text-sm ${isDark ? 'text-gray-300' : 'text-slate-600'}`}>
          محترم <span className="text-emerald-600 font-extrabold">{userName || 'کسٹمر'}</span>! اپنا کوپن کوڈ درج کریں
        </p>
      </div>

      {/* User details card */}
      <div className={`border p-3 rounded-2xl text-xs space-y-1 text-center ${
        isDark ? 'bg-black/40 border-gray-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-800'
      }`}>
        <div>موبائل نمبر: <span className="font-mono font-bold text-amber-500" dir="ltr">{userPhone}</span></div>
        <div>ڈیوائس آئی ڈی (Device ID): <span className="font-mono font-bold text-emerald-600">{deviceId}</span></div>
      </div>

      {/* Form */}
      <form onSubmit={handleUnlock} className="space-y-4">
        <div>
          <label className={`block text-xs font-bold mb-1.5 text-center ${isDark ? 'text-gray-300' : 'text-slate-700'}`}>
            کوپن کوڈ (Coupon Code):
          </label>
          <input
            type="password"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value)}
            placeholder="••••••"
            className="w-full py-3.5 px-4 rounded-2xl bg-white text-black font-black text-center text-xl tracking-[0.3em] border-2 border-[#ffd700] outline-none focus:ring-2 focus:ring-[#00ffcc] shadow-inner"
            autoFocus
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs text-center font-bold">
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3.5 px-4 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-black text-base rounded-2xl shadow-xl transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 touch-manipulation"
        >
          <Unlock className="w-5 h-5 stroke-[2.5]" />
          ان لاک کریں (Unlock App)
        </button>
      </form>

      {/* WhatsApp Link */}
      <div className="pt-2 text-center space-y-3">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black transition shadow touch-manipulation active:scale-95 ${
            isDark 
              ? 'bg-emerald-600/30 hover:bg-emerald-600/40 border border-emerald-400 text-[#00ffcc]' 
              : 'bg-emerald-700 hover:bg-emerald-800 text-white'
          }`}
        >
          <MessageCircle className="w-4 h-4 fill-current" />
          📱 واٹس ایپ سے کوڈ حاصل کریں (03329106002)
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

        {/* Share App & Archive.org Link */}
        <div className="border-t border-gray-700/40 pt-3">
          <button
            type="button"
            onClick={onOpenAPKModal}
            className={`text-xs hover:underline inline-flex items-center gap-1.5 font-bold touch-manipulation cursor-pointer ${
              isDark ? 'text-gray-300 hover:text-[#ffd700]' : 'text-slate-600 hover:text-emerald-800'
            }`}
          >
            <Share2 className="w-3.5 h-3.5 text-amber-500" />
            ایپ لنک اور مزید ایپس (Archive.org) شیئر کریں
          </button>
        </div>
      </div>
    </div>
  );
};
