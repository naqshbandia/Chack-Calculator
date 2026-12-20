import React, { useState } from 'react';
import { X, Search, Eye, FileText, Pencil, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import { SavedBill, ShopProfile } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bills: SavedBill[];
  onSelectForPrint: (bill: SavedBill) => void;
  onEditBill: (bill: SavedBill) => void;
  onToggleSent: (id: string) => void;
  currentShopProfile: ShopProfile;
}

type FilterMode = 'all' | 'sent' | 'unsent';

export const SavedBillsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  bills,
  onSelectForPrint,
  onEditBill,
  onToggleSent,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  if (!isOpen) return null;

  const sentCount = bills.filter((b) => b.isSent).length;
  const unsentCount = bills.length - sentCount;

  const normalizeDigits = (val: string) =>
    (val || '').replace(/[^0-9]/g, '');

  const normalizePhoneForSearch = (val: string) => {
    const d = normalizeDigits(val);
    if (d.startsWith('92') && d.length >= 10) return '0' + d.slice(2);
    return d;
  };

  const filteredBills = bills.filter((b) => {
    if (filterMode === 'sent' && !b.isSent) return false;
    if (filterMode === 'unsent' && b.isSent) return false;

    const rawQuery = searchTerm.trim();
    if (!rawQuery) return true;

    const s = rawQuery.toLowerCase().replace(/\s+/g, ' ');
    const queryNoHash = s.replace(/^#/, '');
    const queryDigits = normalizeDigits(rawQuery);
    const queryPhone = normalizePhoneForSearch(rawQuery);

    // 1. Name & Chak match (partial, extra-space tolerant)
    const nameMatch = (b.customerName || '').toLowerCase().replace(/\s+/g, ' ').includes(s);
    const chakMatch = (b.chakName || '').toLowerCase().includes(s);

    // 2. Bill number match (handles "5", "#5", "000005", etc.)
    const billDigits = normalizeDigits(b.billNo);
    const billNoTrimmed = billDigits.replace(/^0+/, '') || '0';
    const queryBillTrimmed = queryDigits.replace(/^0+/, '') || '';
    const billMatch =
      b.billNo.toLowerCase().includes(queryNoHash) ||
      (queryDigits.length > 0 &&
        (billDigits.includes(queryDigits) ||
          (queryBillTrimmed !== '' && billNoTrimmed === queryBillTrimmed)));

    // 3. Mobile number match (handles dashes, spaces, +92 / 03 formats)
    const billPhoneDigits = normalizeDigits(b.customerPhone);
    const billPhoneLocal = normalizePhoneForSearch(b.customerPhone);
    const phoneMatch =
      (b.customerPhone || '').toLowerCase().includes(s) ||
      (queryDigits.length > 0 &&
        (billPhoneDigits.includes(queryDigits) ||
          billPhoneLocal.includes(queryPhone)));

    return nameMatch || chakMatch || billMatch || phoneMatch;
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-xl my-6 bg-[#0c241b] border-2 border-[#ffd700] rounded-3xl p-4 sm:p-5 text-white shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#ffd700]/30">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#1565c0] rounded-xl text-white">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-[#ffd700]">
                محفوظ شدہ بلز
              </h3>
              <p className="text-[11px] text-gray-300">
                آف لائن ریکارڈ • اوپن، ترمیم اور A4 PDF
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-black/40 text-gray-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Offline Summary Counters */}
        <div className="grid grid-cols-3 gap-1.5 my-2.5 text-center">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`py-2 px-1.5 rounded-xl border transition cursor-pointer ${
              filterMode === 'all'
                ? 'bg-[#ffd700] text-black border-[#ffd700]'
                : 'bg-black/40 text-white border-gray-700 hover:border-[#ffd700]/60'
            }`}
          >
            <div className="text-base font-black leading-none">{bills.length}</div>
            <div className="text-[10.5px] font-bold mt-1">کل محفوظ</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('sent')}
            className={`py-2 px-1.5 rounded-xl border transition cursor-pointer ${
              filterMode === 'sent'
                ? 'bg-emerald-500 text-black border-emerald-400'
                : 'bg-emerald-950/50 text-emerald-300 border-emerald-700/70 hover:border-emerald-400'
            }`}
          >
            <div className="text-base font-black leading-none">{sentCount}</div>
            <div className="text-[10.5px] font-bold mt-1">بھیجی گئیں</div>
          </button>

          <button
            type="button"
            onClick={() => setFilterMode('unsent')}
            className={`py-2 px-1.5 rounded-xl border transition cursor-pointer ${
              filterMode === 'unsent'
                ? 'bg-amber-400 text-black border-amber-300'
                : 'bg-amber-950/40 text-amber-300 border-amber-700/70 hover:border-amber-400'
            }`}
          >
            <div className="text-base font-black leading-none">{unsentCount}</div>
            <div className="text-[10.5px] font-bold mt-1">باقی</div>
          </button>
        </div>

        {/* Smart Search Bar (Bill #, Mobile #, or Customer Name) */}
        <div className="mb-3 space-y-1">
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بل نمبر، موبائل نمبر یا کسٹمر کا نام لکھیں..."
              className="w-full py-2.5 px-3 pl-16 rounded-xl bg-black/55 text-white placeholder:text-gray-400 text-xs border border-gray-600 outline-none focus:border-[#ffd700] font-semibold"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                title="تلاش صاف کریں"
                className="absolute left-8 top-1/2 -translate-y-1/2 p-1 text-gray-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <Search className="w-4 h-4 text-[#ffd700] absolute left-2.5 top-1/2 -translate-y-1/2" />
          </div>
          {searchTerm.trim() !== '' && (
            <div className="text-[10.5px] font-bold text-[#ffd700] px-1">
              {filteredBills.length === 0
                ? 'اس تلاش کے مطابق کوئی بل نہیں ملا۔'
                : `${filteredBills.length} بل ملے`}
            </div>
          )}
        </div>

        {/* Bills List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {filteredBills.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-xs">
              {bills.length === 0
                ? 'ابھی تک کوئی بل محفوظ نہیں کیا گیا۔'
                : filterMode === 'sent'
                ? 'ابھی تک کوئی بل بھیجا گیا مارک نہیں ہوا۔'
                : filterMode === 'unsent'
                ? 'تمام محفوظ بل بھیجے جا چکے ہیں۔'
                : 'کوئی مماثل بل نہیں ملا۔'}
            </div>
          ) : (
            filteredBills.map((bill) => (
              <div
                key={bill.id}
                className="bg-black/45 border border-gray-700/80 hover:border-[#ffd700]/60 rounded-2xl p-3 text-xs space-y-2 transition"
              >
                {/* Title + Status badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded bg-[#ffd700] text-black font-mono font-black text-xs shrink-0">
                      #{bill.billNo}
                    </span>
                    <span className="font-extrabold text-sm text-white truncate">
                      {bill.customerName || 'عام گاہک'}
                    </span>
                  </div>

                  <span className="px-2 py-0.5 bg-emerald-900/60 text-[#00ffcc] font-bold rounded text-[11px] shrink-0">
                    {bill.chakName}
                  </span>
                </div>

                {/* Offline Status Strip */}
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => onToggleSent(bill.id)}
                    title="اسٹیٹس تبدیل کریں"
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold cursor-pointer border ${
                      bill.isSent
                        ? 'bg-emerald-900/70 text-emerald-300 border-emerald-500/60'
                        : 'bg-amber-950/70 text-amber-300 border-amber-500/50'
                    }`}
                  >
                    {bill.isSent ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span>بھیجا گیا</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>صرف محفوظ</span>
                      </>
                    )}
                  </button>

                  {bill.pdfSaved && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-950/80 text-purple-200 border border-purple-500/50 font-bold">
                      <FileText className="w-3 h-3 shrink-0" />
                      <span>PDF محفوظ</span>
                    </span>
                  )}

                  {bill.updatedAt && (
                    <span className="text-[10px] text-sky-300 font-bold">ترمیم شدہ</span>
                  )}
                </div>

                {/* Numbers */}
                <div className="grid grid-cols-2 gap-1 text-gray-300 text-[11px]">
                  <div>
                    موبائل:{' '}
                    <span className="text-white font-mono" dir="ltr">
                      {bill.customerPhone || '---'}
                    </span>
                  </div>
                  <div>
                    تاریخ: <span className="text-white font-mono">{bill.date}</span>
                  </div>
                  <div>
                    کل فٹواری:{' '}
                    <span className="text-[#00ffcc] font-mono font-bold">
                      {bill.grandTotal.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    سینکڑے:{' '}
                    <span className="text-[#ffd700] font-mono font-bold">
                      {bill.grandHundred.toFixed(2)}
                    </span>
                  </div>
                </div>

                {(bill.totalBillAmount || bill.fotwariAmount > 0 || bill.hundredAmount > 0) && (
                  <div className="text-emerald-400 font-bold text-xs bg-emerald-950/40 p-1.5 rounded-lg">
                    مجموعی کل رقم:{' '}
                    {(bill.totalBillAmount ?? bill.fotwariAmount + bill.hundredAmount).toLocaleString(
                      'en-US',
                      { minimumFractionDigits: 2 }
                    )}{' '}
                    روپے
                  </div>
                )}

                {/* Actions: Edit in Calculator + Open A4 PDF (No Delete — Lifetime Safe!) */}
                <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => {
                      onEditBill(bill);
                      onClose();
                    }}
                    title="کیلکولیٹر میں کھول کر ترمیم کریں"
                    className="py-2 px-2 bg-sky-600 hover:bg-sky-500 active:scale-95 text-white rounded-xl flex items-center justify-center gap-1 font-black text-xs cursor-pointer touch-manipulation shadow whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5 shrink-0" />
                    <span>کھولیں / ترمیم</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectForPrint(bill);
                      onClose();
                    }}
                    title="A4 PDF بل کھولیں، محفوظ یا واٹس ایپ پر شیئر کریں"
                    className="py-2 px-2 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 text-white rounded-xl flex items-center justify-center gap-1 font-black text-xs cursor-pointer touch-manipulation shadow whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" />
                    <span>A4 PDF / شیئر</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer with Lifetime Protection Notice */}
        <div className="pt-3 border-t border-gray-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>تمام بلز لائف ٹائم محفوظ ہیں</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold rounded-lg cursor-pointer shrink-0"
          >
            بند کریں
          </button>
        </div>
      </div>
    </div>
  );
};
