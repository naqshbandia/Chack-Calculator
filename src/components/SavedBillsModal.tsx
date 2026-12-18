import React, { useState } from 'react';
import { X, Search, Trash2, Eye, Share2, FileText } from 'lucide-react';
import { SavedBill, ShopProfile } from '../types';
import { formatWhatsAppPhone, openExternalUrl } from '../utils/calculator';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  bills: SavedBill[];
  onDeleteBill: (id: string) => void;
  onClearAll: () => void;
  onSelectForPrint: (bill: SavedBill) => void;
  currentShopProfile: ShopProfile;
}

export const SavedBillsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  bills,
  onDeleteBill,
  onClearAll,
  onSelectForPrint,
  currentShopProfile,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  if (!isOpen) return null;

  const filteredBills = bills.filter((b) => {
    const s = searchTerm.toLowerCase();
    return (
      b.customerName.toLowerCase().includes(s) ||
      b.customerPhone.includes(s) ||
      b.billNo.includes(s) ||
      b.chakName.toLowerCase().includes(s)
    );
  });

  const handleShareWhatsApp = (b: SavedBill) => {
    const profile = b.shopProfile || currentShopProfile;
    const totalRupees = b.totalBillAmount ?? (b.fotwariAmount + b.hundredAmount);
    const upperSummary =
      (b.upperTotal || 0) > 0
        ? `سائز 18 تا 12: ${b.upperTotal?.toLocaleString()} فٹ (${b.upperHundred?.toFixed(2)} سینکڑے)%0A`
        : '';
    const lowerSummary =
      (b.lowerTotal || 0) > 0
        ? `سائز 11 تا 5: ${b.lowerTotal?.toLocaleString()} فٹ (${b.lowerHundred?.toFixed(2)} سینکڑے)%0A`
        : '';

    const text =
      `*${profile.shopName}*%0A` +
      (profile.ownerName ? `پروپرائٹر: ${profile.ownerName}%0A` : '') +
      `*بل رسید نمبر: #${b.billNo}*%0A` +
      `کسٹمر: ${b.customerName || 'محترم گاہک'}%0A` +
      `موبائل: ${b.customerPhone || '---'}%0A` +
      `چک کا نام: ${b.chakName}%0A` +
      `تاریخ: ${b.date} | وقت: ${b.time}%0A` +
      `--------------------%0A` +
      upperSummary +
      lowerSummary +
      `مجموعی فٹواری: ${b.grandTotal.toLocaleString()}%0A` +
      `مجموعی سینکڑے: ${b.grandHundred.toFixed(2)}%0A` +
      (totalRupees > 0 ? `*مجموعی کل رقم: ${totalRupees.toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے*%0A` : '') +
      `--------------------%0A` +
      (profile.businessTagline ? `"${profile.businessTagline}"%0A` : '') +
      `شکریہ!`;

    const target = formatWhatsAppPhone(b.customerPhone);
    const url = target
      ? `https://wa.me/${target}?text=${text}`
      : `https://wa.me/?text=${text}`;
    openExternalUrl(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-xl my-6 bg-[#0c241b] border-2 border-[#ffd700] rounded-3xl p-4 sm:p-5 text-white shadow-2xl flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#ffd700]/30">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#1565c0] rounded-xl text-white">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-[#ffd700]">
                محفوظ شدہ بلز (Saved Bills)
              </h3>
              <p className="text-[11px] text-gray-300">
                کل محفوظ بل: {bills.length}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-black/40 text-gray-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="my-3">
          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="کسٹمر کے نام، فون یا بل نمبر سے تلاش کریں..."
              className="w-full py-2 px-3 pl-9 rounded-xl bg-black/50 text-white placeholder:text-gray-400 text-xs border border-gray-600 outline-none focus:border-[#ffd700]"
            />
            <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" />
          </div>
        </div>

        {/* Bills List */}
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {filteredBills.length === 0 ? (
            <div className="text-center py-10 text-gray-400 text-xs">
              {bills.length === 0 ? 'ابھی تک کوئی بل محفوظ نہیں کیا گیا۔' : 'کوئی مماثل بل نہیں ملا۔'}
            </div>
          ) : (
            filteredBills.map((bill) => (
              <div
                key={bill.id}
                className="bg-black/40 border border-gray-700/80 hover:border-[#ffd700]/60 rounded-xl p-3 text-xs space-y-2 transition"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#ffd700] text-black font-mono font-black text-xs">
                      #{bill.billNo}
                    </span>
                    <span className="font-extrabold text-sm text-white">
                      {bill.customerName || 'عام گاہک'}
                    </span>
                  </div>

                  <span className="px-2 py-0.5 bg-emerald-900/60 text-[#00ffcc] font-bold rounded text-[11px]">
                    {bill.chakName}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1 text-gray-300 text-[11px]">
                  <div>موبائل: <span className="text-white font-mono" dir="ltr">{bill.customerPhone || '---'}</span></div>
                  <div>تاریخ: <span className="text-white font-mono">{bill.date}</span></div>
                  <div>کل فٹواری: <span className="text-[#00ffcc] font-mono font-bold">{bill.grandTotal.toLocaleString()}</span></div>
                  <div>سینکڑے: <span className="text-[#ffd700] font-mono font-bold">{bill.grandHundred.toFixed(2)}</span></div>
                </div>

                {(bill.totalBillAmount || bill.fotwariAmount > 0 || bill.hundredAmount > 0) && (
                  <div className="text-emerald-400 font-bold text-xs bg-emerald-950/40 p-1.5 rounded">
                    مجموعی کل رقم: {(bill.totalBillAmount ?? (bill.fotwariAmount + bill.hundredAmount)).toLocaleString('en-US', { minimumFractionDigits: 2 })} روپے
                  </div>
                )}

                {/* Actions */}
                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-gray-800">
                  <button
                    type="button"
                    onClick={() => handleShareWhatsApp(bill)}
                    title="واٹس ایپ پر بھیجیں"
                    className="p-2 px-3 bg-emerald-700 hover:bg-emerald-600 active:scale-95 text-white rounded-xl flex items-center gap-1 font-bold text-xs cursor-pointer touch-manipulation shadow"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>واٹس ایپ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectForPrint(bill);
                      onClose();
                    }}
                    title="A4 سائز کلک ایبل PDF بل بنائیں"
                    className="p-2 px-3 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 text-white rounded-xl flex items-center gap-1 font-bold text-xs cursor-pointer touch-manipulation shadow"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>A4 PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteBill(bill.id)}
                    title="بل ختم کریں"
                    className="p-2 px-2.5 bg-rose-900/80 hover:bg-rose-800 active:scale-95 text-rose-200 rounded-xl text-xs cursor-pointer touch-manipulation shadow"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer with Safe 2-Tap Clear All */}
        {bills.length > 0 && (
          <div className="pt-3 border-t border-gray-800 flex items-center justify-between gap-2">
            {confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white text-xs font-black rounded-lg cursor-pointer"
                >
                  ہاں، سب ختم کریں
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2.5 py-1 bg-gray-700 text-gray-200 text-xs font-bold rounded-lg cursor-pointer"
                >
                  نہیں
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-xs text-rose-400 hover:text-rose-300 font-bold cursor-pointer"
              >
                تمام بلز ختم کریں (Clear All)
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              بند کریں
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
