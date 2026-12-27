import React from 'react';
import { User, Phone } from 'lucide-react';
import { AppTheme, ShopProfile } from '../types';

interface Props {
  customerName: string;
  customerPhone: string;
  onCustomerNameChange: (val: string) => void;
  onCustomerPhoneChange: (val: string) => void;
  billNo: string;
  shopProfile: ShopProfile;
  onOpenShopSettings: () => void;
  theme?: AppTheme;
}

export const CustomerHeader: React.FC<Props> = ({
  customerName,
  customerPhone,
  onCustomerNameChange,
  onCustomerPhoneChange,
  theme = 'light',
}) => {
  const isDark = theme === 'dark';

  return (
    <div
      className={`rounded-2xl border p-2 shadow-lg shadow-black/20 transition-colors ${
        isDark
          ? 'bg-slate-900/95 border-slate-700'
          : 'bg-white border-white/80'
      }`}
      dir="rtl"
    >
      {/* Clean Single Row: Customer Name & Mobile Number (Shop info, Bill #, Date & Time appear inside PDF & 3-line menu) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="relative">
          <input
            type="text"
            value={customerName}
            onChange={(e) => onCustomerNameChange(e.target.value)}
            placeholder="کسٹمر کا نام"
            className={`w-full h-10 px-3 pl-8 text-xs sm:text-sm font-semibold rounded-xl border outline-none transition ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-slate-400'
                : 'bg-[#F8FAFB] border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400'
            }`}
          />
          <User
            className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}
          />
        </div>

        <div className="relative">
          <input
            type="tel"
            value={customerPhone}
            onChange={(e) => onCustomerPhoneChange(e.target.value)}
            placeholder="موبائل نمبر"
            dir="ltr"
            className={`w-full h-10 px-3 pl-8 text-xs sm:text-sm font-semibold rounded-xl border outline-none transition text-right font-mono tabular-nums ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-white placeholder:text-slate-500 focus:border-slate-400'
                : 'bg-[#F8FAFB] border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-slate-400'
            }`}
          />
          <Phone
            className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
              isDark ? 'text-slate-500' : 'text-slate-400'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
