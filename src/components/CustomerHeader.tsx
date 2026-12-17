import React, { useState, useEffect } from 'react';
import { User, Phone, Calendar, Clock, Hash, Store, Edit3 } from 'lucide-react';
import { ShopProfile } from '../types';

interface Props {
  customerName: string;
  customerPhone: string;
  onCustomerNameChange: (val: string) => void;
  onCustomerPhoneChange: (val: string) => void;
  billNo: string;
  shopProfile: ShopProfile;
  onOpenShopSettings: () => void;
}

export const CustomerHeader: React.FC<Props> = ({
  customerName,
  customerPhone,
  onCustomerNameChange,
  onCustomerPhoneChange,
  billNo,
  shopProfile,
  onOpenShopSettings,
}) => {
  const [currentDate, setCurrentDate] = useState('');
  const [currentTime, setCurrentTime] = useState('');

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      setCurrentDate(now.toLocaleDateString('ur-PK', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }));
      setCurrentTime(now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }));
    };

    updateDateTime();
    const interval = setInterval(updateDateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div 
      className="bg-gradient-to-r from-[#ffd700] via-[#ffd700] to-[#b8860b] text-black p-2.5 sm:p-3 rounded-2xl shadow-lg mb-2.5 border border-white/60 space-y-2"
      dir="rtl"
    >
      {/* Contractor / Shop Banner with Edit Button */}
      <div className="flex items-center justify-between pb-1.5 border-b border-black/15">
        <div className="flex items-center gap-1.5 truncate">
          <Store className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-950 shrink-0" />
          <div className="truncate">
            <span className="text-sm sm:text-base font-normal font-lalezar text-emerald-950 block leading-tight truncate">
              {shopProfile.shopName || 'ابوحماد چک ٹمبر اسٹور'}
            </span>
            {shopProfile.ownerName && (
              <span className="text-[9.5px] text-black/80 font-medium block leading-tight truncate">
                پروپرائٹر: {shopProfile.ownerName}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenShopSettings}
          className="flex items-center gap-1 px-2 py-1 bg-black text-[#ffd700] hover:bg-neutral-900 rounded-xl text-[10.5px] sm:text-xs font-bold shrink-0 transition active:scale-95 shadow cursor-pointer touch-manipulation"
        >
          <Edit3 className="w-3 h-3" />
          <span>دکان نام تبدیل</span>
        </button>
      </div>

      {/* Customer Name & Mobile Number in ONE Single Row */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        <div className="relative">
          <input
            type="text"
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="کسٹمر کا نام"
            className="w-full py-1.5 px-2.5 pl-7 text-xs sm:text-sm font-semibold bg-white/95 text-black rounded-xl border border-black/20 placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-black shadow-inner"
          />
          <User className="w-3.5 h-3.5 text-gray-600 absolute left-2 top-2 pointer-events-none" />
        </div>

        <div className="relative">
          <input
            type="tel"
            value={customerPhone}
            onChange={(e) => onCustomerPhoneChange(e.target.value)}
            placeholder="موبائل نمبر"
            dir="ltr"
            className="w-full py-1.5 px-2.5 pl-7 text-xs sm:text-sm font-semibold bg-white/95 text-black rounded-xl border border-black/20 placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-black text-right font-mono shadow-inner"
          />
          <Phone className="w-3.5 h-3.5 text-gray-600 absolute left-2 top-2 pointer-events-none" />
        </div>
      </div>

      {/* Bill Meta Row - Single Compact Line */}
      <div className="flex items-center justify-between text-[10.5px] sm:text-xs font-semibold gap-1 pt-1 border-t border-black/15">
        <div className="flex items-center gap-1 text-black truncate">
          <Calendar className="w-3 h-3 shrink-0" />
          <span className="truncate">{currentDate}</span>
        </div>

        <div className="flex items-center gap-1 text-black shrink-0">
          <Clock className="w-3 h-3" />
          <span dir="ltr">{currentTime}</span>
        </div>

        <div className="bg-black text-[#ffd700] px-2.5 py-0.5 rounded-lg text-[11px] sm:text-xs font-bold flex items-center gap-1 shadow shrink-0">
          <Hash className="w-3 h-3 text-[#00ffcc]" />
          <span>بل #{billNo}</span>
        </div>
      </div>
    </div>
  );
};
