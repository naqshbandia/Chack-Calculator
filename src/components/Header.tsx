import React, { useState, useRef } from 'react';
import {
  Lock,
  RotateCcw,
  WifiOff,
  Wifi,
  ShieldCheck,
  Store,
  Sun,
  Moon,
  Menu,
  X,
  FolderOpen,
  Sparkles,
  Info,
  LayoutGrid,
  Shield,
  Share2,
  MessageCircle,
  ArrowRight,
} from 'lucide-react';
import { AppTheme, ThemePreference } from '../types';
import { openExternalUrl } from '../utils/calculator';

interface Props {
  userName?: string;
  userPhone?: string;
  isUnlocked: boolean;
  theme: AppTheme;
  themePreference: ThemePreference;
  onChangeThemePreference: (pref: ThemePreference) => void;
  onOpenAPKModal: () => void; // Opens Share App & Archive.org Modal
  onOpenAdminModal: () => void;
  onOpenShopSettings: () => void;
  onShowSavedBills: () => void;
  onOpenMoreApps: () => void;
  onLockApp: () => void;
  onResetApp: () => void;
  onNewCalculation?: () => void;
  isOnline: boolean;
}

type MenuSubView = 'main' | 'about' | 'features' | 'privacy';

export const Header: React.FC<Props> = ({
  userName,
  userPhone,
  isUnlocked,
  theme,
  themePreference,
  onChangeThemePreference,
  onOpenAPKModal,
  onOpenAdminModal,
  onOpenShopSettings,
  onShowSavedBills,
  onOpenMoreApps,
  onLockApp,
  onResetApp,
  onNewCalculation,
  isOnline,
}) => {
  const isDark = theme === 'dark';
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [menuView, setMenuView] = useState<MenuSubView>('main');
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<number | null>(null);

  const handleSecretLogoTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current) {
      window.clearTimeout(logoTapTimerRef.current);
    }
    if (logoTapCountRef.current >= 5) {
      logoTapCountRef.current = 0;
      onOpenAdminModal();
      return;
    }
    logoTapTimerRef.current = window.setTimeout(() => {
      logoTapCountRef.current = 0;
    }, 1500);
  };

  const openMenu = () => {
    setMenuView('main');
    setIsMenuOpen(true);
  };

  const closeMenu = () => {
    setIsMenuOpen(false);
    setMenuView('main');
  };

  return (
    <header className="mb-2 no-print w-full max-w-full overflow-hidden" dir="rtl">
      {/* SINGLE CLEAN TOP BAR: Brand + New Calculation (Reset) + Online + 3-Line Menu (☰) */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border shadow-lg shadow-black/20 transition-colors w-full max-w-full ${
          isDark
            ? 'bg-slate-900/95 border-slate-700 text-white'
            : 'bg-white border-white/80 text-slate-900'
        }`}
      >
        {/* Brand section */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleSecretLogoTap}
            className={`w-8 h-8 rounded-xl font-black flex items-center justify-center text-[11px] shrink-0 cursor-pointer transition active:scale-95 ${
              isDark
                ? 'bg-[#ffd700] text-black'
                : 'bg-slate-900 text-white'
            }`}
          >
            AH
          </button>
          <div className="truncate min-w-0">
            <div
              className={`text-[13px] sm:text-sm font-bold tracking-tight leading-tight truncate ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              ابوحماد گرافکس
            </div>
            <div
              className={`text-[10px] font-medium leading-tight truncate ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              چک کیلکولیٹر و بلنگ
            </div>
          </div>
        </div>

        {/* Right/End Controls: Reset / New Calculation + Online + 3-Line Hamburger Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isUnlocked && onNewCalculation && (
            <button
              type="button"
              onClick={onNewCalculation}
              title="پرانا حساب صاف کر کے نیا حساب شروع کریں"
              className={`h-9 px-2.5 rounded-xl font-semibold text-[11px] sm:text-xs border transition active:scale-95 cursor-pointer touch-manipulation flex items-center gap-1 whitespace-nowrap ${
                isDark
                  ? 'bg-slate-800 text-white border-slate-600 hover:bg-slate-700'
                  : 'bg-[#F3F6F8] text-slate-800 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>نیا حساب</span>
            </button>
          )}

          <div
            title={isOnline ? 'آن لائن' : 'آف لائن موڈ'}
            className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              isOnline
                ? isDark
                  ? 'bg-slate-800 text-emerald-400 border-slate-700'
                  : 'bg-white text-emerald-700 border-slate-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4 text-amber-600" />}
          </div>

          {/* 3-Line Hamburger Menu Button */}
          <button
            type="button"
            onClick={openMenu}
            title="مینیو کھولیں"
            aria-label="مینیو"
            className={`h-9 px-2.5 rounded-xl font-semibold text-xs border transition active:scale-95 cursor-pointer touch-manipulation flex items-center gap-1 ${
              isDark
                ? 'bg-slate-800 text-white border-slate-600 hover:bg-slate-700'
                : 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
            }`}
          >
            <Menu className="w-4 h-4" />
            <span className="hidden sm:inline">مینیو</span>
          </button>
        </div>
      </div>

      {/* ==================== 3-LINE HAMBURGER MENU DRAWER ==================== */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-start animate-in fade-in"
          onClick={closeMenu}
          dir="rtl"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-[85%] max-w-xs h-full flex flex-col justify-between shadow-2xl border-l-2 overflow-hidden ${
              isDark
                ? 'bg-gradient-to-b from-[#092218] via-[#071a12] to-black border-[#ffd700]/60 text-white'
                : 'bg-white border-emerald-700 text-slate-900'
            }`}
          >
            {/* Top Emerald Menu Banner */}
            <div className="bg-gradient-to-r from-[#064e3b] to-[#042f2e] text-white p-4 flex items-center justify-between border-b border-[#ffd700]/30 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black font-black flex items-center justify-center text-xs shadow">
                  AH
                </div>
                <div>
                  <div className="text-sm font-black text-[#ffd700]">
                    Abu-Hamad Grfx
                  </div>
                  <div className="text-[11px] font-bold text-emerald-200">
                    ایپ مینیو (App Menu)
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeMenu}
                className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                aria-label="بند کریں"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {menuView !== 'main' && (
                <button
                  type="button"
                  onClick={() => setMenuView('main')}
                  className={`w-full py-2 px-3 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer ${
                    isDark
                      ? 'bg-white/10 border-white/20 text-[#ffd700]'
                      : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>واپس مینیو پر جائیں</span>
                </button>
              )}

              {menuView === 'main' && (
                <>
                  {/* Registered User Card (Moved cleanly inside 3-Line Menu!) */}
                  {isUnlocked && (
                    <div className="p-2.5 rounded-2xl bg-gradient-to-r from-[#ffd700] via-[#ffd700] to-[#b8860b] text-black shadow space-y-2">
                      <div className="flex items-center gap-1.5 font-black text-xs">
                        <ShieldCheck className="w-4 h-4 text-emerald-950 shrink-0" />
                        <span className="truncate">
                          {userName || 'صارف'} ({userPhone || '---'})
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu();
                            onLockApp();
                          }}
                          className="py-1.5 px-2 bg-black/90 hover:bg-black text-[#ffd700] text-[11px] font-black rounded-lg flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <Lock className="w-3 h-3" />
                          <span>ایپ لاک</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            closeMenu();
                            onResetApp();
                          }}
                          className="py-1.5 px-2 bg-black/90 hover:bg-black text-rose-300 text-[11px] font-black rounded-lg flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>ری سیٹ</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Theme Selector (Auto / Dark / Light) */}
                  <div
                    className={`p-2.5 rounded-2xl border space-y-1.5 ${
                      isDark ? 'bg-black/40 border-[#ffd700]/30' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className={`text-[11px] font-black flex items-center gap-1.5 ${isDark ? 'text-[#ffd700]' : 'text-emerald-950'}`}>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>اسکرین تھیم موڈ</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeThemePreference('auto')}
                        className={`py-1.5 px-1 rounded-xl text-[11px] font-black border flex items-center justify-center gap-1 cursor-pointer transition ${
                          themePreference === 'auto'
                            ? 'bg-emerald-700 text-white border-emerald-500 shadow'
                            : isDark
                            ? 'bg-white/5 text-gray-300 border-white/15'
                            : 'bg-white text-slate-700 border-gray-300'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>آٹو</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onChangeThemePreference('dark')}
                        className={`py-1.5 px-1 rounded-xl text-[11px] font-black border flex items-center justify-center gap-1 cursor-pointer transition ${
                          themePreference === 'dark'
                            ? 'bg-emerald-700 text-white border-emerald-500 shadow'
                            : isDark
                            ? 'bg-white/5 text-gray-300 border-white/15'
                            : 'bg-white text-slate-700 border-gray-300'
                        }`}
                      >
                        <Moon className="w-3 h-3" />
                        <span>ڈارک</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onChangeThemePreference('light')}
                        className={`py-1.5 px-1 rounded-xl text-[11px] font-black border flex items-center justify-center gap-1 cursor-pointer transition ${
                          themePreference === 'light'
                            ? 'bg-emerald-700 text-white border-emerald-500 shadow'
                            : isDark
                            ? 'bg-white/5 text-gray-300 border-white/15'
                            : 'bg-white text-slate-700 border-gray-300'
                        }`}
                      >
                        <Sun className="w-3 h-3" />
                        <span>لائٹ</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Tools (when unlocked) */}
                  {isUnlocked && (
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          closeMenu();
                          onOpenShopSettings();
                        }}
                        className={`py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 border cursor-pointer transition active:scale-95 ${
                          isDark
                            ? 'bg-emerald-950/70 border-emerald-500/40 text-[#00ffcc]'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5 shrink-0" />
                        <span>دکان سیٹنگ</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          closeMenu();
                          onShowSavedBills();
                        }}
                        className={`py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1.5 border cursor-pointer transition active:scale-95 ${
                          isDark
                            ? 'bg-white/5 border-white/15 text-white'
                            : 'bg-slate-50 border-slate-300 text-slate-900'
                        }`}
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-[#ffd700] shrink-0" />
                        <span>محفوظ بل</span>
                      </button>
                    </div>
                  )}

                  {/* Menu Cards matching Screenshot Layout */}
                  {/* 1. About App */}
                  <button
                    type="button"
                    onClick={() => setMenuView('about')}
                    className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 text-right cursor-pointer transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-white/5 border-white/15 hover:bg-white/10'
                        : 'bg-white border-gray-200 hover:bg-gray-50 shadow-sm'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                      <Info className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-black">ایپ کا تعارف (About App)</span>
                  </button>

                  {/* 2. App Features */}
                  <button
                    type="button"
                    onClick={() => setMenuView('features')}
                    className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 text-right cursor-pointer transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-white/5 border-white/15 hover:bg-white/10'
                        : 'bg-white border-gray-200 hover:bg-gray-50 shadow-sm'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-teal-100 text-teal-700 shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-black">ایپ کی خصوصیات (App Features)</span>
                  </button>

                  {/* 3. More Apps (Opens MoreAppsModal synced with Archive.org folder) */}
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenMoreApps();
                    }}
                    className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 text-right cursor-pointer transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-emerald-950/60 border-emerald-500/40 hover:bg-emerald-900/60'
                        : 'bg-emerald-50 border-emerald-300 hover:bg-emerald-100 shadow-sm'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-emerald-700 text-white shrink-0">
                      <LayoutGrid className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-black">مزید ایپس (More Apps)</div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-emerald-300' : 'text-emerald-800'}`}>
                        ابوحماد گرافکس کی تمام ایپس مع آئیکن
                      </div>
                    </div>
                  </button>

                  {/* 4. Privacy Policy & Terms */}
                  <button
                    type="button"
                    onClick={() => setMenuView('privacy')}
                    className={`w-full p-2.5 rounded-2xl border flex items-center gap-2.5 text-right cursor-pointer transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-white/5 border-white/15 hover:bg-white/10'
                        : 'bg-white border-gray-200 hover:bg-gray-50 shadow-sm'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-sky-100 text-sky-700 shrink-0">
                      <Shield className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-black">پرائیویسی پالیسی اور شرائط</span>
                  </button>

                  {/* 5. Share App Link (Replaces APK Install!) */}
                  <button
                    type="button"
                    onClick={() => {
                      closeMenu();
                      onOpenAPKModal();
                    }}
                    className={`w-full p-2.5 rounded-2xl border-2 flex items-center gap-2.5 text-right cursor-pointer transition active:scale-[0.98] ${
                      isDark
                        ? 'bg-amber-950/50 border-[#ffd700]/70 hover:bg-amber-900/50'
                        : 'bg-amber-50 border-amber-400 hover:bg-amber-100 shadow-sm'
                    }`}
                  >
                    <span className="p-2 rounded-xl bg-amber-500 text-white shrink-0">
                      <Share2 className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-black ${isDark ? 'text-[#ffd700]' : 'text-amber-950'}`}>
                        ایپ لنک شیئر کریں (Share App Link)
                      </div>
                      <div className={`text-[10px] truncate ${isDark ? 'text-amber-200/80' : 'text-amber-800'}`}>
                        لائیو ایپ اور آرکائیو لنک شیئر کریں
                      </div>
                    </div>
                  </button>
                </>
              )}

              {/* SUBVIEW: ABOUT APP */}
              {menuView === 'about' && (
                <div className={`p-3.5 rounded-2xl border space-y-2 text-xs leading-relaxed ${
                  isDark ? 'bg-black/40 border-white/15 text-gray-200' : 'bg-slate-50 border-gray-200 text-slate-800'
                }`}>
                  <h4 className={`text-sm font-black ${isDark ? 'text-[#ffd700]' : 'text-emerald-900'}`}>
                    ابوحماد گرافکس • پرو چک کیلکولیٹر
                  </h4>
                  <p>
                    یہ جدید کیلکولیٹر خاص طور پر لکڑی اور چک کے کاروباری حضرات، آرے والوں اور ٹھیکیداروں کے لیے تیار کیا گیا ہے تاکہ ناڑی چک، کانا چک، پشاوری چک اور لکی مروت کے تمام سائز کی پیمائش، فٹواری، سینکڑے اور بلنگ سیکنڈوں میں مکمل درستگی کے ساتھ کی جا سکے۔
                  </p>
                  <p className="font-bold text-emerald-500">
                    تیار کردہ: قدرت اللہ خان (ابوحماد گرافکس ڈیزائنر)
                  </p>
                </div>
              )}

              {/* SUBVIEW: APP FEATURES */}
              {menuView === 'features' && (
                <div className={`p-3.5 rounded-2xl border space-y-2 text-xs leading-relaxed ${
                  isDark ? 'bg-black/40 border-white/15 text-gray-200' : 'bg-slate-50 border-gray-200 text-slate-800'
                }`}>
                  <h4 className={`text-sm font-black ${isDark ? 'text-[#ffd700]' : 'text-emerald-900'}`}>
                    ایپ کی نمایاں خصوصیات
                  </h4>
                  <ul className="space-y-1.5 list-disc pr-4">
                    <li>چاروں مشہور چک سسٹم (ناڑی، کانا، پشاوری، لکی مروت)</li>
                    <li>دو علیحدہ ٹیبل: سائز 18 تا 12 اور سائز 11 تا 5 کے علیحدہ ریٹ و حساب</li>
                    <li>تیر کے بٹن (↓ / ↑) سے ایک خانے سے اگلے خانے میں فوری منتقلی</li>
                    <li>لال زار اردو فونٹ کے ساتھ خوبصورت HD PNG اور PDF بل رسید</li>
                    <li>محفوظ شدہ بلز کا مکمل ریکارڈ اور براہِ راست واٹس ایپ شیئر</li>
                  </ul>
                </div>
              )}

              {/* SUBVIEW: PRIVACY POLICY & TERMS */}
              {menuView === 'privacy' && (
                <div className={`p-3.5 rounded-2xl border space-y-2 text-xs leading-relaxed ${
                  isDark ? 'bg-black/40 border-white/15 text-gray-200' : 'bg-slate-50 border-gray-200 text-slate-800'
                }`}>
                  <h4 className={`text-sm font-black ${isDark ? 'text-[#ffd700]' : 'text-emerald-900'}`}>
                    پرائیویسی پالیسی اور شرائط
                  </h4>
                  <p>
                    آپ کے تمام محفوظ شدہ بلز، گاہکوں کے نام، ریٹس اور دکان کی تفصیلات صرف آپ کے اپنے موبائل/براؤزر کے لوکل اسٹوریج میں محفوظ رہتی ہیں اور کسی بیرونی سرور پر شیئر نہیں کی جاتیں۔
                  </p>
                  <p>
                    یہ سافٹ ویئر صرف مجاز لائسنس یافتہ صارفین کے ذاتی اور کاروباری استعمال کے لیے ہے۔
                  </p>
                </div>
              )}
            </div>

            {/* Menu Footer (Matching Screenshot Contact Section) */}
            <div className={`p-3.5 border-t space-y-2 text-center shrink-0 ${
              isDark ? 'border-white/15 bg-black/50' : 'border-gray-200 bg-slate-50'
            }`}>
              <p className={`text-[11px] font-bold ${isDark ? 'text-gray-300' : 'text-slate-600'}`}>
                کیا آپ کو رہنمائی، مشورہ یا کسٹم بزنس ایپ چاہیے؟
              </p>
              <button
                type="button"
                onClick={() =>
                  openExternalUrl(
                    'https://wa.me/923329106002?text=' +
                      encodeURIComponent('السلام علیکم! مجھے ابوحماد گرافکس کیلکولیٹر کے بارے میں رہنمائی چاہیے۔')
                  )
                }
                className="w-full py-2.5 px-3 bg-emerald-700 hover:bg-emerald-600 text-white font-black text-xs rounded-xl shadow flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
              >
                <MessageCircle className="w-4 h-4 fill-current" />
                <span>واٹس ایپ پر پیغام بھیجیں • رابطہ کریں</span>
              </button>
              <div className={`text-[10px] font-mono ${isDark ? 'text-gray-500' : 'text-gray-400'}`}>
                Abu-Hamad Grfx • Pro Chak Calculator
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
