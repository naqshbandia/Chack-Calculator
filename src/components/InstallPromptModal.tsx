import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Share2,
  ExternalLink,
  Link2,
  Archive,
  MessageCircle,
} from 'lucide-react';
import {
  ARCHIVE_ITEM_ID,
  ARCHIVE_DETAILS_URL,
  getShareableAppUrl,
  openExternalUrl,
} from '../utils/calculator';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallPromptModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const [copiedLive, setCopiedLive] = useState(false);
  const [copiedArchive, setCopiedArchive] = useState(false);
  const [copiedBoth, setCopiedBoth] = useState(false);

  if (!isOpen) return null;

  const liveUrl = getShareableAppUrl();

  const copyText = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Fallback copy
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        onDone();
      } catch {
        // ignore
      }
      document.body.removeChild(ta);
    }
  };

  const combinedShareMessage =
    `ابوحماد گرافکس • پرو چک کیلکولیٹر و بلنگ سسٹم\n\n` +
    `لائیو ایپ لنک:\n${liveUrl}\n\n` +
    `مزید ایپس (ابوحماد ایریا کیلکولیٹر - Archive.org ID: ${ARCHIVE_ITEM_ID}):\n${ARCHIVE_DETAILS_URL}`;

  const handleNativeOrWhatsAppShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ابوحماد گرافکس - پرو چک کیلکولیٹر',
          text: combinedShareMessage,
          url: liveUrl,
        });
        return;
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(combinedShareMessage)}`;
    openExternalUrl(waUrl);
  };

  const handleShareWhatsAppDirect = () => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(combinedShareMessage)}`;
    openExternalUrl(waUrl);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg my-6 bg-gradient-to-b from-[#0f3d2e] via-[#09291e] to-[#04130e] border-2 border-[#ffd700] rounded-3xl p-5 text-white shadow-2xl space-y-4"
        dir="rtl"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 p-1.5 rounded-full bg-black/40 text-gray-300 hover:text-white hover:bg-black/60 transition cursor-pointer"
          aria-label="بند کریں"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center pt-1 pb-3 border-b border-[#ffd700]/30">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black shadow-lg mb-2">
            <Share2 className="w-7 h-7 stroke-[2.3]" />
          </div>
          <h2 className="text-xl font-black text-[#ffd700] tracking-wide">
            ایپ لنک شیئر کریں (Share App Link)
          </h2>
          <p className="text-xs text-gray-300 mt-1">
            پرو چک کیلکولیٹر اور آرکائیو ایپ کا لنک دوستوں اور کاروباری حضرات کے ساتھ شیئر کریں
          </p>
        </div>

        {/* 1. Live App Share Link */}
        <div className="bg-black/45 border border-[#00ffcc]/40 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#00ffcc] flex items-center gap-1.5">
              <Link2 className="w-4 h-4" />
              پرو چک کیلکولیٹر (لائیو ایپ لنک):
            </span>
          </div>

          <div className="flex items-center gap-2 bg-black/70 border border-gray-600 rounded-xl p-2 text-xs" dir="ltr">
            <input
              type="text"
              readOnly
              value={liveUrl}
              className="bg-transparent text-gray-200 flex-1 outline-none font-mono text-[11px] min-w-0"
            />
            <button
              type="button"
              onClick={() =>
                copyText(liveUrl, () => {
                  setCopiedLive(true);
                  setTimeout(() => setCopiedLive(false), 2000);
                })
              }
              className="px-2.5 py-1.5 bg-[#ffd700] hover:bg-[#ffe040] text-black font-black rounded-lg flex items-center gap-1 text-[11px] shrink-0 cursor-pointer"
            >
              {copiedLive ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLive ? 'کاپی!' : 'کاپی'}</span>
            </button>
          </div>
        </div>

        {/* 2. Archive.org Link with ID */}
        <div className="bg-black/45 border border-[#ffd700]/40 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-[#ffd700] flex items-center gap-1.5">
              <Archive className="w-4 h-4 shrink-0" />
              مزید ایپس • آرکائیو لنک (Archive.org):
            </span>
            <span className="text-[10px] font-mono bg-emerald-950 text-[#00ffcc] px-2 py-0.5 rounded border border-emerald-500/40" dir="ltr">
              ID: {ARCHIVE_ITEM_ID}
            </span>
          </div>

          <div className="flex items-center gap-2 bg-black/70 border border-gray-600 rounded-xl p-2 text-xs" dir="ltr">
            <input
              type="text"
              readOnly
              value={ARCHIVE_DETAILS_URL}
              className="bg-transparent text-gray-200 flex-1 outline-none font-mono text-[11px] min-w-0"
            />
            <button
              type="button"
              onClick={() =>
                copyText(ARCHIVE_DETAILS_URL, () => {
                  setCopiedArchive(true);
                  setTimeout(() => setCopiedArchive(false), 2000);
                })
              }
              className="px-2.5 py-1.5 bg-[#ffd700] hover:bg-[#ffe040] text-black font-black rounded-lg flex items-center gap-1 text-[11px] shrink-0 cursor-pointer"
            >
              {copiedArchive ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedArchive ? 'کاپی!' : 'کاپی'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => openExternalUrl(ARCHIVE_DETAILS_URL)}
            className="w-full py-2 px-3 bg-emerald-900/80 hover:bg-emerald-800 border border-emerald-400/40 text-emerald-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Archive.org پر ابوحماد ایریا کیلکولیٹر کھولیں</span>
          </button>
        </div>

        {/* Share Both Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={handleNativeOrWhatsAppShare}
            className="py-3 px-3 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-black text-xs sm:text-sm rounded-xl shadow-lg flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <Share2 className="w-4 h-4 stroke-[2.5]" />
            <span>دونوں لنک شیئر کریں</span>
          </button>

          <button
            type="button"
            onClick={handleShareWhatsAppDirect}
            className="py-3 px-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition"
          >
            <MessageCircle className="w-4 h-4 fill-current" />
            <span>واٹس ایپ پر بھیجیں</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            copyText(combinedShareMessage, () => {
              setCopiedBoth(true);
              setTimeout(() => setCopiedBoth(false), 2000);
            })
          }
          className="w-full py-2 px-3 bg-white/10 hover:bg-white/15 border border-white/20 text-gray-200 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copiedBoth ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedBoth ? 'دونوں لنک پیغام سمیت کاپی ہو گئے!' : 'مکمل شیئر پیغام (دونوں لنک) کاپی کریں'}</span>
        </button>

        {/* Footer info */}
        <div className="pt-2 border-t border-gray-800 text-center text-[10px] text-gray-400">
          Abu-Hamad Grfx • پرو چک کیلکولیٹر • 03329106002
        </div>
      </div>
    </div>
  );
};
