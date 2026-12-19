import React, { useState } from 'react';
import {
  CheckCircle,
  User,
  Phone,
  RefreshCw,
  Smartphone,
  Copy,
  Check,
  Wifi,
  ShieldCheck,
  MessageCircle,
  KeyRound,
  Eye,
  EyeOff,
  X,
  Unlock,
  ChevronLeft,
} from 'lucide-react';
import { getDeviceId, isUserBlocked } from '../utils/calculator';
import {
  verifyAndBindLicenseOnline,
  recordCustomerFailedAttempt,
} from '../services/firebaseService';
import { AppTheme } from '../types';

interface Props {
  onRegister: (name: string, phone: string) => void;
  onExistingUnlock: (phone: string, name?: string) => void;
  theme: AppTheme;
}

const EASYPAISA_NUMBER = '03329106002';

export const RegistrationCard: React.FC<Props> = ({
  onRegister,
  onExistingUnlock,
  theme,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [copied, setCopied] = useState(false);

  // Existing customer quick-unlock modal state
  const [isOldModalOpen, setIsOldModalOpen] = useState(false);
  const [oldPhone, setOldPhone] = useState('');
  const [oldCode, setOldCode] = useState('');
  const [showOldCode, setShowOldCode] = useState(false);
  const [isVerifyingOld, setIsVerifyingOld] = useState(false);
  const [oldError, setOldError] = useState('');
  const [oldFailedCount, setOldFailedCount] = useState(0);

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
      formData.append('_subject', 'نئی کیلکولیٹر رجسٹریشن - منظوری درکار ہے');
      formData.append('Name', name.trim());
      formData.append('Mobile', phone.trim());
      formData.append('DeviceID', deviceId);
      formData.append('Status', 'Pending Admin Approval');
      formData.append(
        'Action',
        'فیس کا اسکرین شاٹ کنفرم کرنے کے بعد ایڈمن پینل (/admin.html) سے 6 ہندسوں کا مستقل کوڈ بنا کر واٹس ایپ پر بھیجیں۔'
      );

      fetch('https://formsubmit.co/mirakhel2023@gmail.com', {
        method: 'POST',
        body: formData,
        mode: 'no-cors',
      }).catch(() => {});
    } catch {
      // offline or ignored
    }

    onRegister(name.trim(), phone.trim());
  };

  const openOldCustomerModal = () => {
    setOldPhone((prev) => prev || phone.trim());
    setOldError('');
    setIsOldModalOpen(true);
  };

  const handleOldCustomerUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setOldError('');

    const trimmedPhone = oldPhone.trim();
    const trimmedCode = oldCode.trim();
    if (!trimmedPhone) {
      setOldError('براہ کرم اپنا رجسٹرڈ موبائل نمبر درج کریں۔');
      return;
    }
    if (!trimmedCode) {
      setOldError('براہ کرم اپنا OTP / لائسنس کوڈ درج کریں۔');
      return;
    }
    if (isUserBlocked(trimmedPhone, deviceId)) {
      setOldError('یہ نمبر یا ڈیوائس ایڈمن کی جانب سے بلاک ہے۔ براہ کرم واٹس ایپ پر رابطہ کریں۔');
      return;
    }

    setIsVerifyingOld(true);
    try {
      const result = await verifyAndBindLicenseOnline(trimmedPhone, trimmedCode, deviceId);
      if (result.ok) {
        setIsOldModalOpen(false);
        onExistingUnlock(trimmedPhone, name.trim() || undefined);
      } else {
        if (result.reason === 'invalid' || result.reason === 'device_mismatch') {
          const nextFail = oldFailedCount + 1;
          setOldFailedCount(nextFail);
          void recordCustomerFailedAttempt(
            name.trim() || 'پرانا کسٹمر',
            trimmedPhone,
            deviceId,
            nextFail
          );
        }
        setOldError(
          result.message ||
            'غلط کوڈ یا نمبر! اگر آپ کو نیا کوڈ یا ڈیوائس ری سیٹ چاہیے تو واٹس ایپ پر رابطہ کریں۔'
        );
      }
    } finally {
      setIsVerifyingOld(false);
    }
  };

  const oldWhatsappMessage = [
    'محترم قدرت اللہ بھائی! میں پرانا کسٹمر ہوں اور ایپ ان لاک / اپڈیٹ کروانا چاہتا ہوں۔',
    `موبائل نمبر: ${(oldPhone || phone || '').trim() || 'درج نہیں کیا'}`,
    `پرانا OTP کوڈ: ${oldCode.trim() || 'درج نہیں کیا'}`,
    `نئی ڈیوائس آئی ڈی: ${deviceId}`,
    '(تصدیق کے لیے پرانے واٹس ایپ کوڈ / ادائیگی کا اسکرین شاٹ بھی ساتھ بھیج رہا ہوں۔)',
  ].join('\n');
  const oldWhatsappUrl = `https://wa.me/923329106002?text=${encodeURIComponent(oldWhatsappMessage)}`;

  return (
    <>
    <div
      className={`overflow-hidden rounded-3xl border shadow-xl transition-colors ${
        isDark
          ? 'bg-gradient-to-b from-[#07261c] via-[#041a13] to-[#03130e] border-[#ffd700]/50 text-white shadow-black/50'
          : 'bg-white border-emerald-200/90 text-slate-900 shadow-emerald-950/10'
      }`}
      dir="rtl"
    >
      {/* Elegant Top Accent Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-[#064e3b] via-[#10b981] to-[#f59e0b]" />

      <div className="p-2.5 sm:p-4 space-y-2 sm:space-y-2.5">
        {/* Top Single-Line Registration Fee Header */}
        <div
          className={`w-full flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 shadow-sm whitespace-nowrap ${
            isDark
              ? 'bg-gradient-to-l from-emerald-950/80 to-black/60 border-[#ffd700]/50 text-[#ffd700]'
              : 'bg-gradient-to-l from-emerald-50 via-white to-emerald-50/70 border-emerald-300 text-emerald-950'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 text-[12.5px] sm:text-sm font-black">
            <ShieldCheck className={`w-4 h-4 shrink-0 ${isDark ? 'text-[#00ffcc]' : 'text-emerald-700'}`} />
            <span>رجسٹریشن فیس (لائف ٹائم)</span>
          </span>
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[12.5px] sm:text-sm font-black shadow-sm whitespace-nowrap ${
              isDark
                ? 'bg-[#00ffcc] text-[#052e16]'
                : 'bg-gradient-to-r from-emerald-700 to-emerald-600 text-white'
            }`}
          >
            500 روپے
          </span>
        </div>

        {/* Short Instruction Paragraph */}
        <div
          className={`flex items-start gap-1.5 rounded-xl border px-2.5 py-1.5 text-[10.5px] sm:text-xs font-bold leading-[1.45] ${
            isDark
              ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-100'
              : 'bg-emerald-50/70 border-emerald-200/90 text-emerald-950'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5 fill-current" />
          <p className="text-right">
            رجسٹریشن فیس ادا کرنے کے بعد اس کا اسکرین شاٹ حاصل کر کے واٹس ایپ پر ایڈمن کو بھیج دیں تاکہ آپ کو بروقت OTP کوڈ موصول ہو سکے۔
          </p>
        </div>

        {/* Side-by-Side Compact Boxes: New Customers & Old Customers */}
        <div className="grid grid-cols-2 gap-2">
          {/* Box 1: New Customers / Instant Guide */}
          <div
            className={`rounded-2xl border p-2 sm:p-2.5 flex flex-col justify-between gap-1 ${
              isDark
                ? 'border-[#00ffcc]/40 bg-gradient-to-b from-emerald-950/60 to-black/40'
                : 'border-emerald-200 bg-gradient-to-b from-emerald-50/90 to-white shadow-sm'
            }`}
          >
            <div className="flex items-center justify-between gap-1 whitespace-nowrap">
              <span
                className={`inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-black ${
                  isDark ? 'text-[#00ffcc]' : 'text-emerald-900'
                }`}
              >
                <Wifi className="w-3 h-3 shrink-0" />
                <span>نئے کسٹمرز</span>
              </span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black shrink-0 ${
                  isDark ? 'bg-[#00ffcc]/20 text-[#00ffcc]' : 'bg-emerald-700 text-white'
                }`}
              >
                500 روپے
              </span>
            </div>
            <p
              className={`text-[10px] sm:text-[11px] font-semibold leading-[1.4] text-right ${
                isDark ? 'text-emerald-100/90' : 'text-slate-700'
              }`}
            >
              لاگ اِن کیلئے نیٹ ضروری، بعد میں مکمل آف لائن۔ اسکرین شاٹ بھیج کر بروقت OTP کوڈ حاصل کریں۔
            </p>
          </div>

          {/* Box 2: Existing Customers Update Offer (Clickable Quick Unlock) */}
          <button
            type="button"
            onClick={openOldCustomerModal}
            className={`group rounded-2xl border p-2 sm:p-2.5 flex flex-col justify-between gap-1 text-right transition active:scale-[0.98] cursor-pointer touch-manipulation ${
              isDark
                ? 'border-[#ffd700]/60 bg-gradient-to-b from-amber-950/60 to-black/45 hover:border-[#ffd700] hover:from-amber-950/80'
                : 'border-amber-300 bg-gradient-to-b from-amber-50/95 to-white shadow-sm hover:border-amber-500 hover:shadow-md'
            }`}
          >
            <div className="flex items-center justify-between gap-1 w-full whitespace-nowrap">
              <span
                className={`inline-flex items-center gap-1 text-[10.5px] sm:text-xs font-black ${
                  isDark ? 'text-[#ffd700]' : 'text-amber-900'
                }`}
              >
                <RefreshCw className="w-3 h-3 shrink-0" />
                <span>پرانے کسٹمرز</span>
              </span>
              <span className="rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white px-1.5 py-0.5 text-[9px] sm:text-[10px] font-black shrink-0">
                150 روپے
              </span>
            </div>
            <p
              className={`text-[10px] sm:text-[11px] font-semibold leading-[1.35] text-right ${
                isDark ? 'text-amber-100/90' : 'text-slate-700'
              }`}
            >
              پرانی ایپ ہٹا کر یہ نیا ورژن انسٹال کریں اور صرف{' '}
              <span className={`font-black whitespace-nowrap ${isDark ? 'text-[#ffd700]' : 'text-amber-800'}`}>
                150 روپے
              </span>{' '}
              میں اپڈیٹ کریں۔
            </p>
            <div
              className={`mt-0.5 flex items-center justify-between w-full rounded-lg px-1.5 py-0.5 text-[9.5px] sm:text-[10.5px] font-black ${
                isDark
                  ? 'bg-[#ffd700]/15 text-[#ffd700] group-hover:bg-[#ffd700]/25'
                  : 'bg-amber-100/90 text-amber-900 group-hover:bg-amber-200/90'
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <KeyRound className="w-2.5 h-2.5 shrink-0" />
                <span>پرانا کوڈ لگائیں</span>
              </span>
              <ChevronLeft className="w-3 h-3 shrink-0" />
            </div>
          </button>
        </div>

        {/* Compact EasyPaisa Account Card */}
        <div className="rounded-2xl bg-gradient-to-l from-[#042f24] via-[#064e3b] to-[#022018] border border-amber-400/45 px-3 py-2 shadow-md space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10.5px] sm:text-xs">
            <span className="inline-flex items-center gap-1 text-[#34f5c5] font-black whitespace-nowrap">
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span dir="ltr">easypaisa</span>
            </span>
            <span className="text-[#ffd700] font-bold flex items-center gap-1 whitespace-nowrap">
              <span>نام:</span>
              <span dir="ltr" className="font-extrabold">
                Qudrat Ullah Khan
              </span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2" dir="ltr">
            <span className="text-[17px] sm:text-xl font-black text-white tracking-wider font-mono select-all leading-none">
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
        </div>

        {/* Registration Form Divider */}
        <div className="flex items-center gap-2">
          <div className={`h-px flex-1 ${isDark ? 'bg-white/15' : 'bg-emerald-200'}`} />
          <span
            className={`text-[10.5px] font-black whitespace-nowrap ${
              isDark ? 'text-[#ffd700]' : 'text-emerald-800'
            }`}
          >
            رجسٹریشن فارم پُر کریں
          </span>
          <div className={`h-px flex-1 ${isDark ? 'bg-white/15' : 'bg-emerald-200'}`} />
        </div>

        {/* Compact Single-Row Registration Form */}
        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="reg-name"
                className={`block text-[10.5px] sm:text-[11px] font-extrabold mb-0.5 ${
                  isDark ? 'text-gray-200' : 'text-slate-700'
                }`}
              >
                اپنا نام:
              </label>
              <div className="relative">
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="محمد خان"
                  required
                  className={`w-full py-2 px-2.5 pl-7 rounded-xl font-bold text-xs sm:text-sm border outline-none transition shadow-sm placeholder:font-normal ${
                    isDark
                      ? 'bg-white text-slate-900 border-amber-400/80 focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400'
                      : 'bg-emerald-50/35 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 placeholder:text-gray-400'
                  }`}
                />
                <User className="w-3.5 h-3.5 text-emerald-700/70 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className={`block text-[10.5px] sm:text-[11px] font-extrabold mb-0.5 ${
                  isDark ? 'text-gray-200' : 'text-slate-700'
                }`}
              >
                موبائل نمبر:
              </label>
              <div className="relative">
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  required
                  dir="ltr"
                  className={`w-full py-2 px-2 pl-7 rounded-xl font-bold text-[11.5px] sm:text-sm border outline-none transition text-left font-mono shadow-sm placeholder:font-normal ${
                    isDark
                      ? 'bg-white text-slate-900 border-amber-400/80 focus:ring-2 focus:ring-[#00ffcc] placeholder:text-gray-400'
                      : 'bg-emerald-50/35 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 placeholder:text-gray-400'
                  }`}
                />
                <Phone className="w-3.5 h-3.5 text-emerald-700/70 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Slim Device ID Row */}
          <div
            className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-center gap-1.5 text-[11px] ${
              isDark
                ? 'bg-black/40 text-gray-200 border-white/15'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            <span className="font-bold">آپ کی ڈیوائس آئی ڈی:</span>
            <span
              dir="ltr"
              className={`font-mono font-black text-[11px] px-2 py-0.5 rounded-md border leading-none ${
                isDark
                  ? 'bg-amber-500/15 border-amber-400/40 text-[#ffd700]'
                  : 'bg-amber-50 border-amber-300 text-amber-700'
              }`}
            >
              {deviceId}
            </span>
          </div>

          {formError && (
            <div className="p-2 rounded-xl bg-red-950/90 border border-red-400 text-red-100 text-[11px] text-center font-bold">
              {formError}
            </div>
          )}

          {/* Sleek Single-Line Submit Button */}
          <button
            type="submit"
            className="w-full py-2.5 sm:py-3 px-2 bg-gradient-to-r from-[#d49b00] via-[#ffd700] to-[#d49b00] hover:brightness-105 text-[#052e16] font-black text-[13px] sm:text-[15px] rounded-2xl shadow-lg shadow-amber-500/25 border border-amber-300/80 transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap touch-manipulation"
          >
            <CheckCircle className="w-[17px] h-[17px] shrink-0" />
            <span>فارم رجسٹر کریں اور آگے بڑھیں</span>
          </button>
        </form>
      </div>
    </div>

    {/* Existing Customer Quick Unlock Modal */}
    {isOldModalOpen && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="پرانے کسٹمرز OTP لاگ ان"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isVerifyingOld) {
            setIsOldModalOpen(false);
          }
        }}
      >
        <div
          className={`w-full max-w-sm overflow-hidden rounded-3xl border shadow-2xl ${
            isDark
              ? 'bg-gradient-to-b from-[#07261c] via-[#041a13] to-[#03130e] border-[#ffd700]/60 text-white'
              : 'bg-white border-amber-300 text-slate-900'
          }`}
        >
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-[#ffd700] to-emerald-600" />

          <div className="p-4 space-y-3">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-[#ffd700] text-[#052e16] flex items-center justify-center shadow shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className={`text-sm sm:text-base font-black leading-tight ${isDark ? 'text-[#ffd700]' : 'text-amber-900'}`}>
                    پرانے کسٹمرز • کوڈ سے کھولیں
                  </h3>
                  <p className={`text-[10.5px] font-bold ${isDark ? 'text-emerald-200' : 'text-slate-600'}`}>
                    اپنا نمبر اور OTP کوڈ درج کریں
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOldModalOpen(false)}
                disabled={isVerifyingOld}
                aria-label="بند کریں"
                className={`p-1.5 rounded-xl border transition cursor-pointer ${
                  isDark
                    ? 'border-white/20 text-gray-300 hover:bg-white/10'
                    : 'border-slate-200 text-slate-500 hover:bg-slate-100'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold leading-relaxed ${
                isDark
                  ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-100'
                  : 'bg-amber-50/80 border-amber-200 text-slate-700'
              }`}
            >
              پہلی بار تصدیق کیلئے نیٹ آن رکھیں۔ اگر کوڈ نہ کھلے تو نیچے واٹس ایپ بٹن دبائیں (نمبر، کوڈ اور آئی ڈی خود شامل ہو جائیں گے) اور پرانے کوڈ کا اسکرین شاٹ ساتھ بھیج دیں۔
            </p>

            <form onSubmit={handleOldCustomerUnlock} className="space-y-2.5">
              <div>
                <label
                  htmlFor="old-cust-phone"
                  className={`block text-[11px] font-extrabold mb-0.5 ${
                    isDark ? 'text-gray-200' : 'text-slate-700'
                  }`}
                >
                  رجسٹرڈ موبائل نمبر:
                </label>
                <div className="relative">
                  <input
                    id="old-cust-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    dir="ltr"
                    value={oldPhone}
                    onChange={(e) => setOldPhone(e.target.value)}
                    placeholder="03001234567"
                    disabled={isVerifyingOld}
                    required
                    className={`w-full py-2.5 px-3 pl-9 rounded-xl font-bold text-sm font-mono text-left border-2 outline-none transition ${
                      isDark
                        ? 'bg-white text-slate-900 border-amber-400/80 focus:border-[#00ffcc]'
                        : 'bg-slate-50 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600'
                    }`}
                  />
                  <Phone className="w-4 h-4 text-emerald-700/70 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label
                  htmlFor="old-cust-otp"
                  className={`block text-[11px] font-extrabold mb-0.5 ${
                    isDark ? 'text-gray-200' : 'text-slate-700'
                  }`}
                >
                  پرانا / مستقل OTP کوڈ:
                </label>
                <div className="relative">
                  <input
                    id="old-cust-otp"
                    type={showOldCode ? 'text' : 'password'}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    dir="ltr"
                    value={oldCode}
                    onChange={(e) => setOldCode(e.target.value)}
                    placeholder="••••••"
                    disabled={isVerifyingOld}
                    required
                    className={`w-full py-2.5 px-10 rounded-xl font-black text-lg text-center tracking-[0.2em] font-mono border-2 outline-none transition ${
                      isDark
                        ? 'bg-white text-slate-900 border-amber-400/80 focus:border-[#00ffcc]'
                        : 'bg-slate-50 text-slate-900 border-amber-400 focus:bg-white focus:border-emerald-600'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldCode((v) => !v)}
                    aria-label={showOldCode ? 'کوڈ چھپائیں' : 'کوڈ دیکھیں'}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showOldCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div
                className={`px-2.5 py-1.5 rounded-xl border flex items-center justify-center gap-1.5 text-[11px] ${
                  isDark
                    ? 'bg-black/40 border-white/15 text-gray-200'
                    : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <span className="font-bold">آپ کی ڈیوائس آئی ڈی:</span>
                <span
                  dir="ltr"
                  className={`font-mono font-black px-2 py-0.5 rounded-md border leading-none ${
                    isDark
                      ? 'bg-amber-500/15 border-amber-400/40 text-[#ffd700]'
                      : 'bg-amber-50 border-amber-300 text-amber-700'
                  }`}
                >
                  {deviceId}
                </span>
              </div>

              {oldError && (
                <div className="p-2.5 rounded-xl bg-rose-950/90 border border-rose-500 text-rose-100 text-[11px] text-center font-bold leading-relaxed">
                  {oldError}
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifyingOld}
                className="w-full py-3 px-3 bg-gradient-to-r from-[#d49b00] via-[#ffd700] to-[#d49b00] hover:brightness-105 disabled:opacity-70 text-[#052e16] font-black text-sm rounded-2xl shadow-lg shadow-amber-500/25 border border-amber-300/80 transition active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {isVerifyingOld ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                    <span>تصدیق ہو رہی ہے...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-4 h-4 stroke-[2.5] shrink-0" />
                    <span>تصدیق کریں اور ایپ کھولیں</span>
                  </>
                )}
              </button>
            </form>

            <a
              href={oldWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-[11.5px] font-black transition active:scale-95 ${
                isDark
                  ? 'bg-emerald-700/35 border border-emerald-400/60 text-[#00ffcc] hover:bg-emerald-700/50'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>کوڈ کام نہ کرے؟ واٹس ایپ پر رابطہ کریں</span>
            </a>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
