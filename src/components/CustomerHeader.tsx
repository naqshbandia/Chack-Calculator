import React from 'react';
import { User, Phone } from 'lucide-react';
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
}) => {
  return (
    <div
      className="bg-gradient-to-r from-[#ffd700] via-[#ffd700] to-[#b8860b] text-black p-2 rounded-2xl shadow-md mb-2 border border-white/60"
      dir="rtl"
    >
      {/* Clean Single Row: Customer Name & Mobile Number (Shop info, Bill #, Date & Time appear inside PDF & 3-line menu) */}
      <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
        <div className="relative">
          <input
            type="text"
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="کسٹمر کا نام"
            className="w-full py-1.5 px-2.5 pl-7 text-xs sm:text-sm font-semibold bg-white/95 text-black rounded-xl border border-black/20 placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-black shadow-inner"
          />
          <User className="w-3.5 h-3.5 text-gray-600 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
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
          <Phone className="w-3.5 h-3.5 text-gray-600 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>
    </div>
  );
};
