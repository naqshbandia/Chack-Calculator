import React, { useState, useEffect } from 'react';
import { X, Store, User, Phone, MapPin, Check } from 'lucide-react';
import { ShopProfile } from '../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  shopProfile: ShopProfile;
  onSaveProfile: (profile: ShopProfile) => void;
}

export const ShopSettingsModal: React.FC<Props> = ({
  isOpen,
  onClose,
  shopProfile,
  onSaveProfile,
}) => {
  const [shopName, setShopName] = useState(shopProfile.shopName);
  const [ownerName, setOwnerName] = useState(shopProfile.ownerName);
  const [phone, setPhone] = useState(shopProfile.phone);
  const [address, setAddress] = useState(shopProfile.address);
  const [businessTagline, setBusinessTagline] = useState(shopProfile.businessTagline);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShopName(shopProfile.shopName);
      setOwnerName(shopProfile.ownerName);
      setPhone(shopProfile.phone);
      setAddress(shopProfile.address);
      setBusinessTagline(shopProfile.businessTagline);
      setSavedSuccess(false);
    }
  }, [isOpen, shopProfile]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      shopName: shopName.trim() || 'ابوحماد چک ٹمبر اسٹور',
      ownerName: ownerName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      businessTagline: businessTagline.trim(),
    });
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-lg my-6 bg-gradient-to-b from-[#0f3024] via-[#092218] to-[#04120c] border-2 border-[#ffd700] rounded-3xl p-5 sm:p-6 text-white shadow-2xl space-y-4">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 p-2 rounded-full bg-black/40 text-gray-300 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center pb-3 border-b border-[#ffd700]/30">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#ffd700] to-[#b8860b] text-black shadow-lg mb-1.5">
            <Store className="w-6 h-6 stroke-[2.2]" />
          </div>
          <h2 className="text-lg sm:text-xl font-black text-[#ffd700] tracking-wide">
            دکاندار و ٹھیکیدار بزنس پروفائل
          </h2>
          <p className="text-xs text-gray-300">
            یہ نام اور الفاظ آپ کے تمام بلوں، PDF اور تصاویر (JPG) کے اوپر چھپیں گے
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Shop Name */}
          <div>
            <label className="block text-xs font-bold text-gray-200 mb-1">
              دکان یا ٹھیکیدار کا نام (Shop / Contractor Name):
            </label>
            <div className="relative">
              <input
                type="text"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="مثلاً: خان ٹمبر اسٹور اینڈ چک سپلائر"
                required
                className="w-full py-2.5 px-3 pl-9 rounded-xl bg-white text-black font-extrabold text-sm border-2 border-[#ffd700] outline-none focus:ring-2 focus:ring-[#00ffcc]"
              />
              <Store className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
            </div>
          </div>

          {/* Owner & Phone in 2 cols */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-200 mb-1">
                پروپرائٹر / ٹھیکیدار کا نام:
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="مثلاً: حاجی گل خان"
                  className="w-full py-2.5 px-3 pl-9 rounded-xl bg-white text-black font-bold text-xs border border-gray-400 outline-none focus:border-[#ffd700]"
                />
                <User className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-200 mb-1">
                کاروباری موبائل نمبر:
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  dir="ltr"
                  className="w-full py-2.5 px-3 pl-9 rounded-xl bg-white text-black font-bold text-xs border border-gray-400 outline-none focus:border-[#ffd700] text-right font-mono"
                />
                <Phone className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
              </div>
            </div>
          </div>

          {/* Address */}
          <div>
            <label className="block text-xs font-bold text-gray-200 mb-1">
              پتہ یا مقام (Address / City):
            </label>
            <div className="relative">
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="مثلاً: مین لکڑی مارکیٹ، بنوں روڈ"
                className="w-full py-2.5 px-3 pl-9 rounded-xl bg-white text-black font-bold text-xs border border-gray-400 outline-none focus:border-[#ffd700]"
              />
              <MapPin className="w-4 h-4 text-gray-500 absolute left-3 top-3" />
            </div>
          </div>

          {/* Business Tagline / Items Available */}
          <div>
            <label className="block text-xs font-bold text-gray-200 mb-1">
              کاروباری تفصیل / الفاظ (ہمارے ہاں کیا کیا ملتا ہے؟):
            </label>
            <textarea
              rows={2}
              value={businessTagline}
              onChange={(e) => setBusinessTagline(e.target.value)}
              placeholder="مثلاً: ہمارے ہاں ہر قسم کی اعلیٰ کوالٹی ناڑی چک، کانا چک، پشاوری چک اور لکڑی کی کٹنگ مناسب ریٹ پر کی جاتی ہے۔"
              className="w-full py-2 px-3 rounded-xl bg-white text-black font-medium text-xs border border-gray-400 outline-none focus:border-[#ffd700] leading-relaxed resize-none"
            />
          </div>

          {/* Live Preview Box */}
          <div className="bg-white/95 text-black p-3 rounded-xl border border-[#ffd700] text-center space-y-1 shadow">
            <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
              بل کے اوپر کی جھلک (Receipt Header Preview):
            </div>
            <div className="text-base font-black text-emerald-950">
              {shopName || 'دکان کا نام'}
            </div>
            <div className="text-[11px] text-gray-700 font-semibold">
              {ownerName && `پروپرائٹر: ${ownerName} | `}
              {phone && `رابطہ: ${phone}`}
            </div>
            {businessTagline && (
              <div className="text-[10px] text-gray-600 bg-yellow-50 p-1 rounded border border-yellow-200 italic">
                "{businessTagline}"
              </div>
            )}
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="w-full py-3 bg-gradient-to-r from-[#ffd700] to-[#b8860b] hover:from-[#ffe040] hover:to-[#c59210] text-black font-black text-sm rounded-xl shadow-xl transition active:scale-95 cursor-pointer flex items-center justify-center gap-2 touch-manipulation"
          >
            {savedSuccess ? (
              <>
                <Check className="w-5 h-5 text-emerald-900" />
                <span>محفوظ ہو گیا!</span>
              </>
            ) : (
              <>
                <Check className="w-5 h-5" />
                <span>بزنس پروفائل محفوظ کریں (Save Profile)</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
