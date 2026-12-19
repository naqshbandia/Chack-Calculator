import React, { useState } from 'react';
import {
  CheckCircle,
  User,
  Phone,
  Sparkles,
  RefreshCw,
  Smartphone,
  Copy,
  Check,
  Wifi,
  Users,
  ShieldCheck,
} from 'lucide-react';
import { getDeviceId } from '../utils/calculator';
import { AppTheme } from '../types';

interface Props {
  onRegister: (name: string, phone: string) => void;
  theme: AppTheme;
}

const EASYPAISA_NUMBER = '03329106002';

export const RegistrationCard: React.FC<Props> = ({ onRegister, theme }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [copied, setCopied] = useState(false);
  const deviceId = getDeviceId();
  const isDark = theme === 'dark';

  const handleCopyNumber = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(EASYPAISA_NUMBER);
      } else {
        const el = document.createElement('textarea');
        el.value = EASYPAISA_NUMBER;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors on restricted WebViews
    }
  };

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
        mode: 'no-cors',
      }).catch(() => {});
    } catch {
      // offline or ignored
    }

    onRegister(name.trim(), phone.trim());
  };

  return (
    <div
      className={`overflow-hidden rounded-3xl border shadow-xl transition-colors ${
        isDark
          ? 'bg-gradient-to-b from-[#07261c] via-[#041a13] to-[#03130e] border-[#ffd700]/50 text-white shadow-black/50'
          : 'bg-white border-emerald-200/90 text-slate-900 shadow-emerald-950/10'
      }`}
      dir="rtl"
    >
      {/* Elegant Top Accent Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#064e3b] via-[#10b981] to-[#f59e0b]" />

      <div className="p-3.5 sm:p-5 space-y-3.5">
        {/* Notice & Fee Panel */}
        <div
          className={`rounded-2xl border p-3.5 sm:p-4 text-center space-y-3 ${
            isDark
              ? 'bg-black/35 border-[#ffd700]/30'
              : 'bg-gradient-to-b from-emerald-50/90 via-emerald-50/40 to-white border-emerald-200'
          }`}
        >
          <div className="space-y-2">
            <p
              className={`text-[13px] sm:text-sm leading-relaxed font-bold ${
                isDark ? 'text-gray-100' : 'text-slate-800'
              }`}
            >
              محترم و مکرم! اس کیلکولیٹر کو مستقل استعمال کرنے کے لیے رجسٹریشن فیس ادا کرنا لازمی ہے۔
            </p>

            <div
              className={`inline-flex flex-wrap items-center justify-center gap-1 rounded-full px-3 py-1 text-[10px] sm:text-[11px] font-bold border leading-snug max-w-full ${
                isDark
                  ? 'bg-emerald-900/50 border-[#00ffcc]/30 text-[#00ffcc]'
                  : 'bg-emerald-100/80 border-emerald-300/80 text-emerald-900'
              }`}
            >
              <Wifi className="w-3 h-3 shrink-0" />
              <span>لاگ اِن کے لیے نیٹ ضروری ہے • بعد میں مکمل آف لائن</span>
            </div>
          </div>

          {/* Standard Registration Fee */}
          <div
            className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-2 shadow-sm ${
              isDark
                ? 'bg-black/50 border-[#ffd700]/45 text-[#ffd700]'
                : 'bg-white border-emerald-300/90 text-emerald-950'
            }`}
          >
            <span className="text-xs sm:text-sm font-bold opacity-90">رجسٹریشن فیس:</span>
            <span
              className={`text-lg sm:text-xl font-black whitespace-nowrap ${
                isDark ? 'text-[#00ffcc]' : 'text-emerald-700'
              }`}
            >
              500 روپے
            </span>
          </div>

          {/* Single-Line Special Discount Banner */}
          <div className="rounded-xl bg-gradient-to-r from-[#d49b00] via-[#ffd700] to-[#d49b00] text-[#052e16] font-black text-[12px] sm:text-[13px] py-1.5 px-3 shadow-md shadow-amber-500/20 flex items-center justify-center gap-1.5 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>خوشخبری: خصوصی ڈسکاؤنٹ آفر!</span>
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          </div>

          {/* Offer Cards Grid / Stack */}
          <div className="space-y-2.5 text-center">
            {/* Offer 1: Two Friends / Two Mobiles */}
            <div
              className={`rounded-xl border border-dashed p-2.5 sm:p-3 space-y-1 ${
                isDark
                  ? 'border-[#00ffcc]/45 bg-emerald-950/35'
                  : 'border-emerald-400 bg-white/95 shadow-sm'
              }`}
            >
              <div
                className={`inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-extrabold ${
                  isDark ? 'text-[#00ffcc]' : 'text-emerald-800'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>دو دوست یا دو موبائل پر رجسٹریشن</span>
              </div>
              <p
                className={`text-[12px] sm:text-[13px] font-bold leading-relaxed ${
                  isDark ? 'text-gray-100' : 'text-slate-800'
                }`}
              >
                اگر آپ دو دوست مل کر رجسٹر کرواتے ہیں تو دونوں کی مجموعی فیس صرف{' '}
                <span className="inline-block whitespace-nowrap rounded-lg bg-emerald-600 text-white font-black px-2 py-0.5 text-[12px] sm:text-[13px] shadow-sm align-middle mx-0.5">
                  850 روپے
                </span>{' '}
                ہوگی۔
              </p>
            </div>

            {/* Offer 2: Existing Customers Update Offer (150 Rs) */}
            <div
              className={`rounded-xl border p-2.5 sm:p-3 space-y-1.5 ${
                isDark
                  ? 'border-[#ffd700]/55 bg-gradient-to-br from-amber-950/45 to-emerald-950/40'
                  : 'border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50/70 to-white shadow-sm'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] sm:text-xs font-black ${
                    isDark ? 'text-[#ffd700]' : 'text-amber-900'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                  <span>پرانے کسٹمرز کے لیے خصوصی آفر</span>
                </span>
                <span className="inline-block whitespace-nowrap rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white font-black px-2.5 py-0.5 text-[11px] sm:text-xs shadow-sm">
                  صرف 150 روپے
                </span>
              </div>
              <p
                className={`text-[11.5px] sm:text-xs font-semibold leading-relaxed text-right ${
                  isDark ? 'text-amber-100/95' : 'text-slate-700'
                }`}
              >
                جنہوں نے پہلے سے ایپ انسٹال کی ہے، وہ پرانا ورژن اَن انسٹال کر کے یہ نیا ورژن انسٹال کریں اور صرف{' '}
                <span className={`font-black whitespace-nowrap ${isDark ? 'text-[#ffd700]' : 'text-amber-800'}`}>
                  150 روپے
                </span>{' '}
                میں اپڈیٹ کر لیں۔
              </p>
            </div>
          </div>

          {/* EasyPaisa Account Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#042f24] via-[#064e3b] to-[#022018] border border-amber-400/40 p-3.5 text-center shadow-md space-y-2">
            <div className="inline-flex items-center justify-center gap-1.5 text-[#34f5c5] font-black text-xs sm:text-sm tracking-wide">
              <Smartphone className="w-4 h-4 shrink-0" />
              <span dir="ltr">easypaisa Account</span>
            </div>

            <div className="flex items-center justify-center gap-2" dir="ltr">
              <span className="text-xl sm:text-2xl font-black text-white tracking-wider font-mono select-all">
                {EASYPAISA_NUMBER}
              </span>
              <button
                type="button"
                onClick={handleCopyNumber}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold border transition active:scale-95 cursor-pointer whitespace-nowrap ${
                  copied
                    ? 'bg-emerald-400/25 border-emerald-300 text-emerald-200'
                    : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
                }`}
                aria-label="کاپی کریں"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'کاپی ہوا' : 'کاپی'}</span>
              </button>
            </div>

            <p className="text-xs sm:text-[13px] text-[#ffd700] font-bold flex items-center justify-center gap-1.5">
              <span>نام:</span>
              <span dir="ltr" className="font-extrabold tracking-wide">
                Qudrat Ullah Khan
              </span>
            </p>
          </div>
        </div>

        {/* Form Header Divider */}
        <div className="flex items-center gap-2 pt-0.5">
          <div className={`h-px flex-1 ${isDark ? 'bg-white/15' : 'bg-emerald-200'}`} />
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap ${
              isDark ? 'text-[#ffd700]' : 'text-emerald-800'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>رجسٹریشن فارم پُر کریں</span>
          </span>
          <div className={`h-px flex-1 ${isDark ? 'bg-white/15' : 'bg-emerald-200'}`} />
        </div>

        {/* Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label
              className={`block text-xs font-extrabold mb-1 ${
                isDark ? 'text-gray-200' : 'text-slate-700'
              }`}
            >
              اپنا نام لکھیں:
            </label>
            <div className="relative">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثلاً: محمد خان"
                required
                className={`w-full py-2.5 sm:py-3 px-4 pl-10 rounded-xl font-bold text-sm border outline-none transition shadow-sm placeholder:font-normal ${
                  isDark
                    ? 'bg-white text-slate-900 border-amber-400/80 focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400'
                    : 'bg-emerald-50/30 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 placeholder:text-gray-400'
                }`}
              />
              <User className="w-4 h-4 text-emerald-700/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div>
            <label
              className={`block text-xs font-extrabold mb-1 ${
                isDark ? 'text-gray-200' : 'text-slate-700'
              }`}
            >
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
                className={`w-full py-2.5 sm:py-3 px-4 pl-10 rounded-xl font-bold text-sm border outline-none transition text-right font-mono shadow-sm placeholder:font-normal ${
                  isDark
                    ? 'bg-white text-slate-900 border-amber-400/80 focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400'
                    : 'bg-emerald-50/30 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 placeholder:text-gray-400'
                }`}
              />
              <Phone className="w-4 h-4 text-emerald-700/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Clean Bidi-Safe Device ID Pill */}
          <div
            className={`px-3 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs ${
              isDark
                ? 'bg-black/40 text-gray-200 border-white/15'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            <span className="font-bold">آپ کی ڈیوائس آئی ڈی:</span>
            <span
              dir="ltr"
              className={`font-mono font-black text-xs px-2 py-0.5 rounded-lg border ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/40 text-[#ffd700]'
                  : 'bg-amber-50 border-amber-300 text-amber-700'
              }`}
            >
              {deviceId}
            </span>
          </div>

          {formError && (
            <div className="p-2.5 rounded-xl bg-red-950/90 border border-red-400 text-red-100 text-xs text-center font-bold">
              {formError}
            </div>
          )}

          {/* Sleek Single-Line Submit Button */}
          <button
            type="submit"
            className="w-full py-3.5 px-2.5 bg-gradient-to-r from-[#d49b00] via-[#ffd700] to-[#d49b00] hover:brightness-105 text-[#052e16] font-black text-[13px] sm:text-[15px] rounded-2xl shadow-lg shadow-amber-500/25 border border-amber-300/80 transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap touch-manipulation"
          >
            <CheckCircle className="w-[18px] h-[18px] shrink-0" />
            <span>فارم رجسٹر کریں اور آگے بڑھیں</span>
          </button>
        </form>
      </div>
    </div>
  );
};
