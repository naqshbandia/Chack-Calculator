import React, { useState } from 'react';
import { Share2, CheckCircle, User, Phone } from 'lucide-react';
import { getDeviceId } from '../utils/calculator';
import { AppTheme } from '../types';

interface Props {
  onRegister: (name: string, phone: string) => void;
  onOpenAPKModal: () => void;
  theme: AppTheme;
}

export const RegistrationCard: React.FC<Props> = ({ onRegister, onOpenAPKModal, theme }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const deviceId = getDeviceId();
  const isDark = theme === 'dark';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!name.trim() || !phone.trim()) {
      setFormError('براہ کرم اپنا نام اور موبائل نمبر درج فرمائیں۔');
      return;
    }

    try {
      const formData = new FormData();
      formData.append('_captcha', 'false');
      formData.append('_subject', 'New Calculator Registration');
      formData.append('Name', name);
      formData.append('Mobile', phone);
      formData.append('DeviceID', deviceId);
      
      fetch('https://formsubmit.co/mirakhel2021@gmail.com', {
        method: 'POST',
        body: formData,
        mode: 'no-cors'
      }).catch(() => {});
    } catch {
      // offline or ignored
    }

    onRegister(name.trim(), phone.trim());
  };

  return (
    <div 
      className={`p-4 sm:p-6 rounded-3xl border-2 shadow-2xl space-y-4 transition-colors ${
        isDark 
          ? 'bg-black/60 backdrop-blur-md border-[#ffd700] text-white' 
          : 'bg-white border-emerald-600 text-slate-900 shadow-emerald-950/10'
      }`} 
      dir="rtl"
    >
      {/* Notice & Fee box */}
      <div 
        className={`border-2 p-4 rounded-2xl text-center space-y-3 ${
          isDark 
            ? 'bg-black/40 border-[#ffd700]' 
            : 'bg-emerald-50/70 border-emerald-500'
        }`}
      >
        <p className={`text-xs sm:text-sm leading-relaxed font-semibold ${isDark ? 'text-white' : 'text-slate-800'}`}>
          محترم و مکرم! اس کیلکولیٹر کو مستقل استعمال کرنے کے لیے فیس ادا کرنا لازمی ہے۔
          <br />
          <span className={`font-bold text-xs ${isDark ? 'text-[#00ffcc]' : 'text-emerald-800'}`}>
            (لاگ اِن کیلیے نیٹ ضروری ہے بعد میں مکمل آف لائین استعمال کریں)
          </span>
        </p>

        <div className={`text-base sm:text-lg font-black py-1.5 px-4 rounded-xl inline-block border ${
          isDark
            ? 'text-[#ffd700] bg-black/60 border-[#ffd700]/40'
            : 'text-emerald-900 bg-white border-emerald-300 shadow-sm'
        }`}>
          رجسٹریشن فیس: <span className={isDark ? 'text-[#00ffcc]' : 'text-emerald-600 font-black'}>500 روپے</span>
        </div>

        {/* Special Discount Box */}
        <div className="bg-gradient-to-r from-[#ffd700] to-[#b8860b] text-black font-black text-xs py-1.5 px-3 rounded-lg shadow">
          🎊 خوشخبری: خصوصی ڈسکاؤنٹ آفر! 🎊
        </div>

        <div className={`border border-dashed p-2.5 rounded-xl space-y-1 ${
          isDark ? 'border-[#ffd700] bg-black/30' : 'border-emerald-600 bg-white'
        }`}>
          <p className={`text-[11px] sm:text-xs ${isDark ? 'text-gray-200' : 'text-slate-700'}`}>
            اگر آپ <span className="text-emerald-500 font-bold">دو دوست</span> مل کر یا <span className="text-emerald-500 font-bold">دو موبائل پر</span> رجسٹر کرواتے ہیں
          </p>
          <p className={`text-xs sm:text-sm font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
            تو دونوں کی مجموعی فیس صرف <span className="bg-[#00ffcc] text-black px-1.5 py-0.5 rounded font-bold">850 روپے</span> ہوگی
          </p>
        </div>

        {/* EasyPaisa Box */}
        <div className={`p-3 rounded-2xl border space-y-1 text-center shadow-inner ${
          isDark ? 'bg-white/10 border-white/15' : 'bg-emerald-900 text-white border-emerald-800'
        }`}>
          <p className="text-[#00ffcc] font-black text-sm sm:text-base tracking-wide">
            📱 easypaisa Account
          </p>
          <p className="text-lg sm:text-xl font-black text-white tracking-widest font-mono" dir="ltr">
            03329106002
          </p>
          <p className="text-xs sm:text-sm text-[#ffd700] font-bold">
            نام: Qudrat Ullah Khan
          </p>
        </div>
      </div>

      {/* Registration Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className={`block text-xs font-bold mb-1 ${isDark ? 'text-gray-300' : 'text-slate-700'}`}>
            اپنا نام لکھیں:
          </label>
          <div className="relative">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثلاً: محمد خان"
              required
              className="w-full py-3 px-4 pl-10 rounded-xl bg-white text-black font-bold text-sm border-2 border-[#ffd700] outline-none focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400 placeholder:font-normal shadow-sm"
            />
            <User className="w-5 h-5 text-gray-400 absolute left-3 top-3.5" />
          </div>
        </div>

        <div>
          <label className={`block text-xs font-semibold mb-1 ${isDark ? 'text-gray-300' : 'text-slate-700'}`}>
            موبائل نمبر درج کریں:
          </label>
          <div className="relative">
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="03001234567"
              required
              dir="ltr"
              className="w-full py-3 px-4 pl-10 rounded-xl bg-white text-black font-bold text-sm border-2 border-[#ffd700] outline-none focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400 placeholder:font-normal text-right font-mono shadow-sm"
            />
            <Phone className="w-5 h-5 text-gray-400 absolute left-3 top-3.5" />
          </div>
        </div>

        <div className={`p-2 rounded-xl text-center text-[11px] border ${
          isDark ? 'bg-black/40 text-gray-300 border-gray-700' : 'bg-slate-100 text-slate-700 border-slate-300'
        }`}>
          آپ کی ڈیوائس آئی ڈی (Device ID): <span className="text-amber-500 font-mono font-bold">{deviceId}</span>
        </div>

        {formError && (
          <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-500 text-red-200 text-xs text-center font-bold">
            {formError}
          </div>
        )}

        <button
          type="submit"
          className="w-full py-3.5 px-4 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-black text-base rounded-2xl shadow-xl transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-2 touch-manipulation"
        >
          <CheckCircle className="w-5 h-5" />
          فارم رجسٹر کریں اور آگے بڑھیں
        </button>
      </form>

      {/* Share App & Archive.org link */}
      <div className="pt-2 text-center">
        <button
          type="button"
          onClick={onOpenAPKModal}
          className={`text-xs hover:underline font-bold inline-flex items-center gap-1.5 touch-manipulation cursor-pointer ${
            isDark ? 'text-[#00ffcc]' : 'text-emerald-700'
          }`}
        >
          <Share2 className="w-3.5 h-3.5" />
          ایپ لنک اور مزید ایپس (Archive.org) شیئر کریں
        </button>
      </div>
    </div>
  );
};
