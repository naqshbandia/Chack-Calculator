import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  LayoutGrid,
  Download,
  Share2,
  Check,
  Info,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { AppTheme } from '../types';
import {
  ArchiveAppItem,
  fetchArchiveApps,
  getCachedArchiveApps,
} from '../utils/archiveApps';
import { openExternalUrl } from '../utils/calculator';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  theme: AppTheme;
}

function getHashHue(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

const AppVectorIcon: React.FC<{ app: ArchiveAppItem }> = ({ app }) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (app.iconUrl && !imgFailed) {
    return (
      <img
        src={app.iconUrl}
        alt={app.title}
        onError={() => setImgFailed(true)}
        className="w-20 h-20 rounded-2xl object-cover shadow-md border border-emerald-400/30 mx-auto"
      />
    );
  }

  if (app.kind === 'area') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-emerald-400/40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="areaBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0f513b" />
            <stop offset="100%" stopColor="#042419" />
          </linearGradient>
          <linearGradient id="areaGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffe57f" />
            <stop offset="100%" stopColor="#d4af37" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="24" fill="url(#areaBg)" />
        <path
          d="M24 0v120M48 0v120M72 0v120M96 0v120M0 24h120M0 48h120M0 72h120M0 96h120"
          stroke="#ffffff"
          strokeOpacity="0.06"
          strokeWidth="1"
        />
        <polygon
          points="60,18 32,74 88,74"
          fill="none"
          stroke="url(#areaGold)"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <line x1="60" y1="14" x2="45" y2="78" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="60" y1="14" x2="75" y2="78" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="60" cy="20" r="4" fill="#ffd700" stroke="#042419" strokeWidth="1.5" />
        <path d="M44 54 Q60 63 76 54" fill="none" stroke="#00ffcc" strokeWidth="2" />
        <text
          x="60"
          y="92"
          fill="#ffffff"
          fontFamily="sans-serif"
          fontSize="7.5"
          fontWeight="900"
          textAnchor="middle"
          letterSpacing="0.5"
        >
          ABU-HAMAD GRFX
        </text>
        <text
          x="60"
          y="104"
          fill="#99f6e4"
          fontFamily="sans-serif"
          fontSize="5.8"
          fontWeight="700"
          textAnchor="middle"
          letterSpacing="0.4"
        >
          AREA CALCULATOR
        </text>
      </svg>
    );
  }

  if (app.kind === 'chak') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-emerald-400/30"
        aria-hidden="true"
      >
        <rect width="120" height="120" rx="24" fill="#081410" />
        <circle cx="60" cy="60" r="44" fill="none" stroke="#ffd700" strokeWidth="5" />
        <rect x="40" y="34" width="40" height="52" rx="6" fill="#ffd700" />
        <rect x="45" y="39" width="30" height="12" rx="2.5" fill="#99f6e4" />
        <g fill="#081410">
          <rect x="45" y="56" width="7" height="6" rx="1.2" />
          <rect x="56.5" y="56" width="7" height="6" rx="1.2" />
          <rect x="68" y="56" width="7" height="6" rx="1.2" />
          <rect x="45" y="65" width="7" height="6" rx="1.2" />
          <rect x="56.5" y="65" width="7" height="6" rx="1.2" />
          <rect x="68" y="65" width="7" height="6" rx="1.2" />
          <rect x="45" y="74" width="7" height="6" rx="1.2" />
          <rect x="56.5" y="74" width="7" height="6" rx="1.2" />
          <rect x="68" y="74" width="7" height="6" rx="1.2" />
        </g>
      </svg>
    );
  }

  if (app.kind === 'khanqah') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-amber-400/40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="khanqahBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#065f46" />
            <stop offset="100%" stopColor="#022c22" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="24" fill="url(#khanqahBg)" />
        <rect x="8" y="8" width="104" height="104" rx="18" fill="none" stroke="#ffd700" strokeOpacity="0.45" strokeWidth="2" />
        <path d="M66 20 A14 14 0 1 0 66 44 A11 11 0 1 1 66 20 Z" fill="#ffd700" />
        <polygon points="71,28 73,33 78,33 74,36 75,41 71,38 67,41 68,36 64,33 69,33" fill="#00ffcc" />
        <path d="M32 82 L32 64 Q60 44 88 64 L88 82 Z" fill="none" stroke="#ffd700" strokeWidth="3.5" strokeLinejoin="round" />
        <rect x="52" y="64" width="16" height="18" rx="8" fill="#ffd700" fillOpacity="0.25" stroke="#ffd700" strokeWidth="2" />
        <text
          x="60"
          y="99"
          fill="#ffd700"
          fontFamily="sans-serif"
          fontSize="7.2"
          fontWeight="900"
          textAnchor="middle"
        >
          KHANQAH DARUL FALAH
        </text>
      </svg>
    );
  }

  if (app.kind === 'hisab') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-sky-400/40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="hisabBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0c4a6e" />
            <stop offset="100%" stopColor="#082f49" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="24" fill="url(#hisabBg)" />
        <rect x="30" y="22" width="60" height="76" rx="10" fill="#ffffff" fillOpacity="0.12" stroke="#ffd700" strokeWidth="3" />
        <line x1="42" y1="42" x2="78" y2="42" stroke="#00ffcc" strokeWidth="4" strokeLinecap="round" />
        <line x1="42" y1="56" x2="72" y2="56" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
        <line x1="42" y1="70" x2="66" y2="70" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="74" cy="82" r="9" fill="#ffd700" />
        <path d="M70 82 l3 3 l5 -6" fill="none" stroke="#082f49" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (app.kind === 'graphics') {
    return (
      <svg
        viewBox="0 0 120 120"
        className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-purple-400/40"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gfxBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4c1d95" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
        </defs>
        <rect width="120" height="120" rx="24" fill="url(#gfxBg)" />
        <polygon points="60,20 88,68 60,92 32,68" fill="#ffd700" fillOpacity="0.18" stroke="#ffd700" strokeWidth="3.5" strokeLinejoin="round" />
        <circle cx="60" cy="54" r="7" fill="#00ffcc" />
        <line x1="60" y1="20" x2="60" y2="47" stroke="#ffd700" strokeWidth="3" />
        <text x="60" y="106" fill="#ffd700" fontFamily="sans-serif" fontSize="8" fontWeight="900" textAnchor="middle">
          ABU-HAMAD GRFX
        </text>
      </svg>
    );
  }

  // Unique auto-generated vector Android App Icon for any brand-new APK uploaded in the folder
  const hue = getHashHue(app.title);
  const words = app.title.split(/\s+/).filter(Boolean);
  const initials =
    words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'AH';
  const shortTag = (words[0] || 'APP').slice(0, 12).toUpperCase();

  return (
    <svg
      viewBox="0 0 120 120"
      className="w-20 h-20 rounded-2xl shadow-md mx-auto border border-[#ffd700]/60"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`dynBg-${hue}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={`hsl(${hue}, 65%, 24%)`} />
          <stop offset="100%" stopColor={`hsl(${(hue + 30) % 360}, 70%, 10%)`} />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="24" fill={`url(#dynBg-${hue})`} />
      <rect x="8" y="8" width="104" height="104" rx="18" fill="none" stroke="#ffd700" strokeOpacity="0.45" strokeWidth="2" />
      <circle cx="60" cy="48" r="24" fill="#ffd700" fillOpacity="0.14" stroke="#ffd700" strokeWidth="3" />
      <text
        x="60"
        y="55"
        fill="#ffd700"
        fontFamily="sans-serif"
        fontSize="20"
        fontWeight="900"
        textAnchor="middle"
      >
        {initials}
      </text>
      <text
        x="60"
        y="90"
        fill="#ffffff"
        fontFamily="sans-serif"
        fontSize="8.5"
        fontWeight="800"
        textAnchor="middle"
      >
        {shortTag}
      </text>
      <text
        x="60"
        y="103"
        fill="#00ffcc"
        fontFamily="sans-serif"
        fontSize="6.5"
        fontWeight="700"
        textAnchor="middle"
      >
        ANDROID APK
      </text>
    </svg>
  );
};

export const MoreAppsModal: React.FC<Props> = ({ isOpen, onClose, theme }) => {
  const isDark = theme === 'dark';
  const [apps, setApps] = useState<ArchiveAppItem[]>(() => getCachedArchiveApps());
  const [isLoading, setIsLoading] = useState(false);
  const [copiedFileName, setCopiedFileName] = useState<string | null>(null);
  const [expandedIntroMap, setExpandedIntroMap] = useState<Record<string, boolean>>({});
  const [syncBadge, setSyncBadge] = useState<string>('');

  const loadFromArchive = async (showStatus = false) => {
    setIsLoading(true);
    if (showStatus) setSyncBadge('');
    const result = await fetchArchiveApps();
    setApps(result.apps);
    setIsLoading(false);
    if (showStatus) {
      setSyncBadge(
        result.fromLive
          ? `✅ تمام دستیاب ایپس (${result.apps.length}) تازہ ہو گئیں`
          : 'آف لائن محفوظ شدہ فہرست'
      );
      window.setTimeout(() => setSyncBadge(''), 2500);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadFromArchive(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleIntro = (fileName: string) => {
    setExpandedIntroMap((prev) => ({
      ...prev,
      [fileName]: !prev[fileName],
    }));
  };

  const handleShareApp = async (app: ArchiveAppItem) => {
    const shareMsg =
      `${app.title} (${app.sizeLabel} • APK)\n` +
      `${app.urduSubtitle}\n\n` +
      `براہِ راست ڈاؤن لوڈ لنک:\n${app.downloadUrl}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: app.title,
          text: shareMsg,
          url: app.downloadUrl,
        });
        return;
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareMsg);
      setCopiedFileName(app.fileName);
      window.setTimeout(() => setCopiedFileName(null), 2200);
    } catch {
      openExternalUrl(`https://api.whatsapp.com/send?text=${encodeURIComponent(shareMsg)}`);
    }
  };

  const handleOpenCustomAppWhatsApp = () => {
    const msg = 'السلام علیکم! مجھے اپنے کاروبار کے لیے کسٹم اینڈرائیڈ ایپ بنوانے کے بارے میں معلومات چاہیے۔';
    openExternalUrl(`https://api.whatsapp.com/send?phone=923329106002&text=${encodeURIComponent(msg)}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/75 backdrop-blur-sm animate-in fade-in"
      onClick={onClose}
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[88vh] flex flex-col rounded-3xl overflow-hidden shadow-2xl border-2 ${
          isDark
            ? 'bg-[#071a12] border-[#ffd700]/70 text-white'
            : 'bg-slate-100 border-emerald-700 text-slate-900'
        }`}
      >
        {/* Top Green Header */}
        <div className="bg-gradient-to-r from-[#064e3b] to-[#042f2e] text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0 border-b border-[#ffd700]/30">
          <div className="flex items-center gap-2 min-w-0">
            <LayoutGrid className="w-5 h-5 text-[#00ffcc] shrink-0" />
            <h2 className="text-sm sm:text-base font-black truncate">
              مزید ایپس • ابوحماد گرافکس
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => loadFromArchive(true)}
              disabled={isLoading}
              title="نئی ایپس چیک کریں"
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer active:scale-95 disabled:opacity-60"
              aria-label="ریفریش"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer active:scale-95"
              aria-label="بند کریں"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Optional Status Banner */}
        {syncBadge && (
          <div className="px-4 py-1.5 bg-emerald-600 text-white text-[11px] font-black text-center shrink-0">
            {syncBadge}
          </div>
        )}

        {/* Scrollable Cards List */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
          {apps.map((app) => {
            const isCopied = copiedFileName === app.fileName;
            const isIntroOpen = Boolean(expandedIntroMap[app.fileName]);
            return (
              <div
                key={app.fileName}
                className={`rounded-3xl p-4 sm:p-5 text-center border shadow-md space-y-2.5 transition ${
                  isDark
                    ? 'bg-gradient-to-b from-[#0b2a1e] to-[#051610] border-emerald-500/35'
                    : 'bg-white border-emerald-200/90'
                }`}
              >
                {/* App Icon */}
                <AppVectorIcon app={app} />

                {/* App Name & Size */}
                <div className="space-y-0.5 pt-0.5">
                  <h3
                    className={`text-base sm:text-lg font-black tracking-tight ${
                      isDark ? 'text-[#ffd700]' : 'text-slate-900'
                    }`}
                    dir="ltr"
                  >
                    {app.title}
                  </h3>
                  <p className={`text-[11px] font-semibold ${isDark ? 'text-gray-300' : 'text-slate-600'}`}>
                    {app.urduSubtitle}
                  </p>
                  <div
                    className={`text-xs font-bold font-mono pt-0.5 ${
                      isDark ? 'text-[#00ffcc]' : 'text-slate-500'
                    }`}
                    dir="ltr"
                  >
                    {app.sizeLabel} · APK
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-1">
                  {/* Full-width Download APK button */}
                  <button
                    type="button"
                    onClick={() => openExternalUrl(app.downloadUrl)}
                    className="w-full py-2.5 px-4 bg-[#007a55] hover:bg-[#006646] active:scale-[0.98] text-white font-black text-xs sm:text-sm rounded-2xl shadow transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>APK ڈاؤن لوڈ کریں</span>
                  </button>

                  {/* 2 Buttons in a single row: Share App Link + Introduction / تعارف */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleShareApp(app)}
                      className={`py-2.5 px-2.5 font-black text-xs rounded-2xl border transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        isDark
                          ? 'bg-amber-950/50 border-[#ffd700]/50 text-[#ffd700] hover:bg-amber-900/50'
                          : 'bg-[#fffbeb] border-amber-300 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{isCopied ? 'کاپی ہو گیا!' : 'ایپ لنک شیئر'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleIntro(app.fileName)}
                      className={`py-2.5 px-2.5 font-black text-xs rounded-2xl border transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
                        isIntroOpen
                          ? isDark
                            ? 'bg-emerald-800/70 border-[#00ffcc]/60 text-[#00ffcc]'
                            : 'bg-emerald-100 border-emerald-500 text-emerald-950'
                          : isDark
                          ? 'bg-white/10 border-white/20 text-gray-200 hover:bg-white/15'
                          : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <Info className="w-3.5 h-3.5 shrink-0" />
                      <span>تعارف</span>
                      {isIntroOpen ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Collapsible Introduction Box */}
                {isIntroOpen && (
                  <div
                    className={`mt-2 p-3 rounded-2xl border text-right text-xs leading-relaxed animate-in fade-in ${
                      isDark
                        ? 'bg-black/45 border-[#00ffcc]/30 text-gray-200'
                        : 'bg-emerald-50/80 border-emerald-200 text-slate-700'
                    }`}
                  >
                    <div className={`font-black text-[11px] mb-1 ${isDark ? 'text-[#ffd700]' : 'text-emerald-900'}`}>
                      ایپ کا تعارف:
                    </div>
                    <p>{app.description || app.urduSubtitle}</p>
                  </div>
                )}
              </div>
            );
          })}

          {/* Bottom Promo Card for Custom Business Apps */}
          <div
            className={`rounded-3xl p-4 border-2 text-center space-y-2.5 shadow-md ${
              isDark
                ? 'bg-gradient-to-br from-[#0e3a2b] via-[#072118] to-black border-[#ffd700]/60'
                : 'bg-gradient-to-br from-emerald-900 to-emerald-950 border-emerald-700 text-white'
            }`}
          >
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#ffd700]/15 border border-[#ffd700]/40 text-[#ffd700] text-[11px] font-black">
              <Sparkles className="w-3.5 h-3.5" />
              <span>کسٹم بزنس ایپ سروس</span>
            </div>

            <div className="space-y-1">
              <h4 className="text-sm sm:text-base font-black text-white">
                کیا آپ کو اپنے کاروبار کے لیے ایسی ایپ چاہیے؟
              </h4>
              <p className="text-[11px] text-emerald-100/90 leading-relaxed">
                اپنی دکان، ٹمبر اسٹور، کھاتہ، بلنگ یا کسی بھی کاروباری ضرورت کے لیے خوبصورت اینڈرائیڈ ایپ بنوانے کے لیے ابوحماد گرافکس ڈیزائنر سے رابطہ کریں۔
              </p>
            </div>

            <button
              type="button"
              onClick={handleOpenCustomAppWhatsApp}
              className="w-full py-2.5 px-4 bg-[#25D366] hover:bg-[#1ebe5b] active:scale-[0.98] text-black font-black text-xs sm:text-sm rounded-2xl shadow-lg transition flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
            >
              <MessageCircle className="w-4 h-4 fill-current shrink-0" />
              <span>کسٹم ایپ بنوانے کے لیے واٹس ایپ کریں</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
