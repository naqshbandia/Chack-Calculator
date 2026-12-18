import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Save,
  FolderOpen,
  FileText,
  ArrowDown,
} from 'lucide-react';
import { CHAK_CONFIGS, computeSectionSubtotal } from '../utils/calculator';
import { AppTheme } from '../types';
import { ChakKeypadModal, KeypadTargetInfo } from './ChakKeypadModal';

interface Props {
  activeTab: number;
  onTabChange: (index: number) => void;
  quantities: Record<number, string>;
  onQuantityChange: (index: number, val: string) => void;
  fotwariRateUpper: string;
  onFotwariRateUpperChange: (val: string) => void;
  hundredRateUpper: string;
  onHundredRateUpperChange: (val: string) => void;
  fotwariRateLower: string;
  onFotwariRateLowerChange: (val: string) => void;
  hundredRateLower: string;
  onHundredRateLowerChange: (val: string) => void;
  onSaveBill: () => void;
  onShowSavedBills: () => void;
  onOpenPDFModal: () => void;
  theme: AppTheme;
}

export const CalculatorTable: React.FC<Props> = ({
  activeTab,
  onTabChange,
  quantities,
  onQuantityChange,
  fotwariRateUpper,
  onFotwariRateUpperChange,
  hundredRateUpper,
  onHundredRateUpperChange,
  fotwariRateLower,
  onFotwariRateLowerChange,
  hundredRateLower,
  onHundredRateLowerChange,
  onSaveBill,
  onShowSavedBills,
  onOpenPDFModal,
  theme,
}) => {
  const currentConfig = CHAK_CONFIGS[activeTab] || CHAK_CONFIGS[0];
  const isDark = theme === 'dark';

  // Refs in exact top-to-bottom visual order:
  // [Table 1 rows] -> [Table 1 rates (2)] -> [Table 2 rows] -> [Table 2 rates (2)]
  const fieldRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeNavIdx, setActiveNavIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveNavIdx(null);
  }, [activeTab]);

  // Calculate rows and split totals: Table 1 (size >= 12) and Table 2 (size <= 11)
  let upperTotal = 0;
  let lowerTotal = 0;

  const rows = currentConfig.data.map(([size, cut], dataIndex) => {
    const qtyStr = quantities[dataIndex] || '';
    const qty = parseFloat(qtyStr) || 0;
    const rowTotal = size * cut * qty;
    const hundred = rowTotal / 100;

    if (size >= 12) {
      upperTotal += rowTotal;
    } else {
      lowerTotal += rowTotal;
    }

    return {
      dataIndex,
      size,
      cut,
      qtyStr,
      qty,
      rowTotal,
      hundred,
    };
  });

  const upperRows = rows.filter((r) => r.size >= 12);
  const lowerRows = rows.filter((r) => r.size <= 11);

  const upperCount = upperRows.length;
  const upperRateStartIdx = upperCount; // +0 fotwari, +1 hundred
  const lowerRowsStartIdx = upperCount + 2;
  const lowerRateStartIdx = upperCount + 2 + lowerRows.length; // +0 fotwari, +1 hundred
  const totalNavigableCount = rows.length + 4;

  const upperHundred = upperTotal / 100;
  const lowerHundred = lowerTotal / 100;
  const grandTotal = upperTotal + lowerTotal;
  const grandHundred = grandTotal / 100;

  const fRateUpperNum = parseFloat(fotwariRateUpper) || 0;
  const hRateUpperNum = parseFloat(hundredRateUpper) || 0;
  const fRateLowerNum = parseFloat(fotwariRateLower) || 0;
  const hRateLowerNum = parseFloat(hundredRateLower) || 0;

  // Accurate single-value calculation (1 hundred rate == 100 * fotwari rate; never double-counted)
  const upperSectionTotalAmount = computeSectionSubtotal(
    upperTotal,
    upperHundred,
    fRateUpperNum,
    hRateUpperNum
  );
  const lowerSectionTotalAmount = computeSectionSubtotal(
    lowerTotal,
    lowerHundred,
    fRateLowerNum,
    hRateLowerNum
  );
  const combinedGrandBillAmount = upperSectionTotalAmount + lowerSectionTotalAmount;

  // Synchronized Fotwari <-> Hundred handlers (e.g. 15 Rs/ft <-> 1500 Rs/hundred)
  const formatLinkedNumber = (n: number): string => {
    if (!isFinite(n) || n <= 0) return '';
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(4)));
  };

  const applyUpperFotwariRate = useCallback(
    (val: string) => {
      onFotwariRateUpperChange(val);
      const num = parseFloat(val);
      if (!val || isNaN(num) || num <= 0) {
        onHundredRateUpperChange('');
      } else {
        onHundredRateUpperChange(formatLinkedNumber(num * 100));
      }
    },
    [onFotwariRateUpperChange, onHundredRateUpperChange]
  );

  const applyUpperHundredRate = useCallback(
    (val: string) => {
      onHundredRateUpperChange(val);
      const num = parseFloat(val);
      if (!val || isNaN(num) || num <= 0) {
        onFotwariRateUpperChange('');
      } else {
        onFotwariRateUpperChange(formatLinkedNumber(num / 100));
      }
    },
    [onFotwariRateUpperChange, onHundredRateUpperChange]
  );

  const applyLowerFotwariRate = useCallback(
    (val: string) => {
      onFotwariRateLowerChange(val);
      const num = parseFloat(val);
      if (!val || isNaN(num) || num <= 0) {
        onHundredRateLowerChange('');
      } else {
        onHundredRateLowerChange(formatLinkedNumber(num * 100));
      }
    },
    [onFotwariRateLowerChange, onHundredRateLowerChange]
  );

  const applyLowerHundredRate = useCallback(
    (val: string) => {
      onHundredRateLowerChange(val);
      const num = parseFloat(val);
      if (!val || isNaN(num) || num <= 0) {
        onFotwariRateLowerChange('');
      } else {
        onFotwariRateLowerChange(formatLinkedNumber(num / 100));
      }
    },
    [onFotwariRateLowerChange, onHundredRateLowerChange]
  );

  const commitValueForNavIdx = useCallback(
    (navIdx: number, val: string) => {
      if (navIdx < upperCount) {
        onQuantityChange(upperRows[navIdx].dataIndex, val);
      } else if (navIdx === upperRateStartIdx) {
        applyUpperFotwariRate(val);
      } else if (navIdx === upperRateStartIdx + 1) {
        applyUpperHundredRate(val);
      } else if (navIdx < lowerRateStartIdx) {
        const lPos = navIdx - lowerRowsStartIdx;
        onQuantityChange(lowerRows[lPos].dataIndex, val);
      } else if (navIdx === lowerRateStartIdx) {
        applyLowerFotwariRate(val);
      } else if (navIdx === lowerRateStartIdx + 1) {
        applyLowerHundredRate(val);
      }
    },
    [
      upperCount,
      upperRows,
      upperRateStartIdx,
      lowerRateStartIdx,
      lowerRowsStartIdx,
      lowerRows,
      onQuantityChange,
      applyUpperFotwariRate,
      applyUpperHundredRate,
      applyLowerFotwariRate,
      applyLowerHundredRate,
    ]
  );

  const getTargetInfo = (navIdx: number | null): KeypadTargetInfo | null => {
    if (navIdx === null || navIdx < 0 || navIdx >= totalNavigableCount) return null;

    if (navIdx < upperCount) {
      const row = upperRows[navIdx];
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'qty',
        badgeLabel: `سائز: ${row.size} فٹ`,
        subtitleLabel: `قطار ${row.dataIndex + 1} / ${rows.length} • کٹنگ: ${row.cut}`,
        initialValue: row.qtyStr,
      };
    }

    if (navIdx === upperRateStartIdx) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'فٹواری ریٹ (12 تک)',
        subtitleLabel: 'حصہ اول (سائز 18 تا 12) • سینکڑے ریٹ خودکار بنے گا',
        initialValue: fotwariRateUpper,
      };
    }

    if (navIdx === upperRateStartIdx + 1) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'سینکڑے ریٹ (12 تک)',
        subtitleLabel: 'حصہ اول (سائز 18 تا 12) • فٹواری ریٹ خودکار بنے گا',
        initialValue: hundredRateUpper,
      };
    }

    if (navIdx < lowerRateStartIdx) {
      const lPos = navIdx - lowerRowsStartIdx;
      const row = lowerRows[lPos];
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'qty',
        badgeLabel: `سائز: ${row.size} فٹ`,
        subtitleLabel: `قطار ${row.dataIndex + 1} / ${rows.length} • کٹنگ: ${row.cut}`,
        initialValue: row.qtyStr,
      };
    }

    if (navIdx === lowerRateStartIdx) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'فٹواری ریٹ (11 تا 5)',
        subtitleLabel: 'حصہ دوم (سائز 11 تا 5) • سینکڑے ریٹ خودکار بنے گا',
        initialValue: fotwariRateLower,
      };
    }

    return {
      navIdx,
      totalCount: totalNavigableCount,
      kind: 'rate',
      badgeLabel: 'سینکڑے ریٹ (11 تا 5)',
      subtitleLabel: 'حصہ دوم (سائز 11 تا 5) • فٹواری ریٹ خودکار بنے گا',
      initialValue: hundredRateLower,
    };
  };

  const openKeypadAt = (navIdx: number) => {
    const clamped = Math.max(0, Math.min(totalNavigableCount - 1, navIdx));
    setActiveNavIdx(clamped);
    const el = fieldRefs.current[clamped];
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        // ignore
      }
    }
  };

  const handleKeypadNavigate = (delta: number, currentCalculatedValue: string) => {
    if (activeNavIdx === null) return;
    commitValueForNavIdx(activeNavIdx, currentCalculatedValue);
    const nextIdx = Math.max(0, Math.min(totalNavigableCount - 1, activeNavIdx + delta));
    setActiveNavIdx(nextIdx);
    const el = fieldRefs.current[nextIdx];
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        // ignore
      }
    }
  };

  const renderRow = (row: (typeof rows)[number], navIdx: number, variant: 'upper' | 'lower') => {
    const isFocused = activeNavIdx === navIdx;
    const isUpper = variant === 'upper';

    return (
      <tr
        key={row.dataIndex}
        className={`transition-colors ${
          isFocused ? 'bg-amber-100/80' : isUpper ? 'hover:bg-emerald-50/40' : 'hover:bg-amber-50/60'
        }`}
      >
        <td
          className={`py-1.5 px-1 font-semibold font-mono text-xs sm:text-sm ${
            isUpper
              ? 'bg-[#e0f2f1] text-emerald-950'
              : 'bg-[#fef3c7] text-amber-950'
          }`}
        >
          {row.size}
        </td>
        <td
          className={`py-1.5 px-1 font-semibold font-mono text-xs sm:text-sm ${
            isUpper
              ? 'bg-[#ffe0b2] text-amber-950'
              : 'bg-[#fed7aa] text-orange-950'
          }`}
        >
          {row.cut}
        </td>
        <td className={`py-1 px-1 ${isUpper ? 'bg-white' : 'bg-[#fffdf7]'}`}>
          <button
            ref={(el) => {
              fieldRefs.current[navIdx] = el;
            }}
            type="button"
            onClick={() => openKeypadAt(navIdx)}
            className={`w-16 sm:w-20 py-1.5 px-1 text-center rounded-lg border outline-none font-mono text-sm transition cursor-pointer touch-manipulation ${
              row.qty > 0 ? 'font-bold text-black' : 'font-medium text-gray-400'
            } ${
              isFocused
                ? isUpper
                  ? 'border-emerald-700 ring-2 ring-[#ffd700] bg-amber-50'
                  : 'border-amber-700 ring-2 ring-[#ffd700] bg-amber-50'
                : isUpper
                ? 'border-gray-300 bg-white hover:border-emerald-600'
                : 'border-amber-300/80 bg-white hover:border-amber-600'
            }`}
          >
            {row.qtyStr && row.qtyStr !== '0' ? row.qtyStr : '0'}
          </button>
        </td>
        <td
          className={`py-1.5 px-1 font-mono font-semibold text-xs sm:text-sm ${
            isUpper
              ? 'bg-[#e8f5e9] text-emerald-900'
              : 'bg-[#fef9c3] text-amber-900'
          }`}
        >
          {row.rowTotal.toLocaleString()}
        </td>
        <td
          className={`py-1.5 px-1 font-mono font-medium text-xs sm:text-sm ${
            isUpper
              ? 'bg-gray-50 text-gray-800'
              : 'bg-[#faf7f2] text-stone-800'
          }`}
        >
          {row.hundred.toFixed(2)}
        </td>
      </tr>
    );
  };

  const activeTargetInfo = getTargetInfo(activeNavIdx);

  return (
    <div className="space-y-3 select-none pb-4" dir="rtl">
      {/* Chak Selector Tabs */}
      <div className="grid grid-cols-4 gap-1 sm:gap-2">
        {CHAK_CONFIGS.map((conf, index) => {
          const isActive = activeTab === index;
          return (
            <button
              key={conf.name}
              type="button"
              onClick={() => onTabChange(index)}
              className={`py-2 px-1 text-[11px] sm:text-xs font-bold rounded-xl transition border truncate cursor-pointer touch-manipulation active:scale-95 ${
                isActive
                  ? isDark
                    ? 'bg-[#ffd700] text-black border-[#ffd700] shadow-md'
                    : 'bg-emerald-800 text-amber-300 border-emerald-900 shadow-sm'
                  : isDark
                  ? 'bg-black/40 text-[#ffd700] border-[#ffd700]/40 hover:bg-black/60'
                  : 'bg-white text-emerald-950 border-emerald-300 hover:bg-emerald-50'
              }`}
            >
              {conf.urduName}
            </button>
          );
        })}
      </div>

      {/* Quick Start Calculator Keypad Bar */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border text-[11px] font-medium ${
          isDark
            ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200'
            : 'bg-emerald-50 border-emerald-300 text-emerald-900'
        }`}
      >
        <span>تعداد یا ریٹ باکس دبا کر کیلکولیٹر کی پیڈ سے حساب اور تیر (↓) سے خانہ بدلیں</span>
        <button
          type="button"
          onClick={() => openKeypadAt(0)}
          className="px-2.5 py-1 bg-[#ffd700] text-black font-bold rounded-lg text-[10.5px] flex items-center gap-1 shadow active:scale-95 cursor-pointer touch-manipulation shrink-0"
        >
          <ArrowDown className="w-3 h-3" />
          <span>شروع (سائز 18)</span>
        </button>
      </div>

      {/* ==================== UNIFIED SINGLE TABLE (SIZES 18 TO 5) ==================== */}
      <div
        className={`overflow-hidden rounded-2xl border shadow-md bg-white text-black ${
          isDark ? 'border-[#ffd700]/65' : 'border-emerald-700/70'
        }`}
      >
        <table className="w-full text-center border-collapse text-xs sm:text-sm">
          <thead>
            <tr
              className={
                isDark
                  ? 'bg-black text-white border-b border-[#00ffcc]/50 font-semibold'
                  : 'bg-emerald-900 text-white border-b border-emerald-950 font-semibold'
              }
            >
              <th className="py-2 px-1 w-[16%]">سائز</th>
              <th className="py-2 px-1 w-[16%]">کٹنگ</th>
              <th className="py-2 px-1 w-[26%]">تعداد</th>
              <th className="py-2 px-1 w-[21%]">فٹواری</th>
              <th className="py-2 px-1 w-[21%]">سینکڑے</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-200">
            {/* Section 1 Rows: Sizes 18 down to 12 */}
            {upperRows.map((row, i) => renderRow(row, i, 'upper'))}

            {/* Subtotal Row inside table (Sizes 18 to 12) */}
            <tr
              className={`border-t font-bold text-xs sm:text-sm ${
                isDark
                  ? 'bg-emerald-950 text-[#00ffcc] border-[#00ffcc]/45'
                  : 'bg-emerald-800 text-white border-emerald-900'
              }`}
            >
              <td colSpan={3} className="py-2 px-2 text-right font-semibold">
                ٹوٹل (سائز 18 تا 12):
              </td>
              <td className="py-2 px-1 font-mono text-[#00ffcc] text-sm">
                {upperTotal.toLocaleString()}
              </td>
              <td className="py-2 px-1 font-mono text-[#ffd700] text-sm">
                {upperHundred.toFixed(2)}
              </td>
            </tr>

            {/* Embedded Distinct Color Band Inside Unified Table: 18-12 Rates & Amount */}
            <tr className="border-t border-b border-indigo-400/60">
              <td
                colSpan={5}
                className={`p-2 transition-colors ${
                  isDark
                    ? 'bg-gradient-to-r from-[#0f172a] via-[#172554] to-[#0f172a] text-white'
                    : 'bg-gradient-to-r from-indigo-100 via-blue-100 to-indigo-100 text-slate-900'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1 text-[10px] font-bold">
                    <span className={isDark ? 'text-sky-300' : 'text-indigo-900'}>
                      💠 ریٹ اور حساب (سائز 18 تا 12)
                    </span>
                    <span className={isDark ? 'text-sky-200/80' : 'text-indigo-700'}>
                      نیچے سائز 11 تا 5 جاری ہے ↓
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1 sm:gap-1.5 text-center items-stretch">
                    {/* 1 (Right). Fotwari Rate Input */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-white/10 border-sky-400/35' : 'bg-white border-indigo-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-sky-100' : 'text-indigo-950'
                        }`}
                      >
                        فٹواری ریٹ
                      </span>
                      <button
                        ref={(el) => {
                          fieldRefs.current[upperRateStartIdx] = el;
                        }}
                        type="button"
                        onClick={() => openKeypadAt(upperRateStartIdx)}
                        className={`w-full mt-1 py-1 px-0.5 text-center rounded-lg border outline-none font-mono text-xs sm:text-sm transition cursor-pointer touch-manipulation ${
                          fRateUpperNum > 0 ? 'font-bold text-black' : 'font-medium text-gray-400'
                        } ${
                          activeNavIdx === upperRateStartIdx
                            ? 'border-indigo-700 ring-2 ring-[#ffd700] bg-amber-50'
                            : 'border-indigo-400 bg-white'
                        }`}
                      >
                        {fotwariRateUpper && fotwariRateUpper !== '0' ? fotwariRateUpper : '0'}
                      </button>
                    </div>

                    {/* 2 (Right). Hundred Rate Input */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-white/10 border-sky-400/35' : 'bg-white border-indigo-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-sky-100' : 'text-indigo-950'
                        }`}
                      >
                        سینکڑے ریٹ
                      </span>
                      <button
                        ref={(el) => {
                          fieldRefs.current[upperRateStartIdx + 1] = el;
                        }}
                        type="button"
                        onClick={() => openKeypadAt(upperRateStartIdx + 1)}
                        className={`w-full mt-1 py-1 px-0.5 text-center rounded-lg border outline-none font-mono text-xs sm:text-sm transition cursor-pointer touch-manipulation ${
                          hRateUpperNum > 0 ? 'font-bold text-black' : 'font-medium text-gray-400'
                        } ${
                          activeNavIdx === upperRateStartIdx + 1
                            ? 'border-indigo-700 ring-2 ring-[#ffd700] bg-amber-50'
                            : 'border-indigo-400 bg-white'
                        }`}
                      >
                        {hundredRateUpper && hundredRateUpper !== '0' ? hundredRateUpper : '0'}
                      </button>
                    </div>

                    {/* 3 (Left). Total Fotwari */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-sky-950/70 border-sky-400/30' : 'bg-white/90 border-indigo-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-sky-300' : 'text-indigo-900'
                        }`}
                      >
                        ٹوٹل فٹواری
                      </span>
                      <span
                        className={`font-mono font-semibold text-xs sm:text-sm mt-1 truncate ${
                          isDark ? 'text-cyan-300' : 'text-blue-800'
                        }`}
                      >
                        {upperTotal.toLocaleString()}
                      </span>
                    </div>

                    {/* 4 (Left). Total Hundred */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-sky-950/70 border-sky-400/30' : 'bg-white/90 border-indigo-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-sky-300' : 'text-indigo-900'
                        }`}
                      >
                        ٹوٹل سینکڑے
                      </span>
                      <span
                        className={`font-mono font-semibold text-xs sm:text-sm mt-1 truncate ${
                          isDark ? 'text-amber-300' : 'text-indigo-700'
                        }`}
                      >
                        {upperHundred.toFixed(2)}
                      </span>
                    </div>

                    {/* 5 (Far Left End). Total Rupees */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark
                          ? 'bg-blue-700/80 border-amber-300/60'
                          : 'bg-indigo-900 border-indigo-950 text-white'
                      }`}
                    >
                      <span className="text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap text-amber-300">
                        کل رقم
                      </span>
                      <span className="font-mono font-bold text-xs sm:text-sm mt-1 truncate text-white">
                        {upperSectionTotalAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </td>
            </tr>

            {/* Section 2 Rows (Color-changed warm Amber tint inside SAME table): Sizes 11 down to 5 */}
            {lowerRows.map((row, i) => renderRow(row, lowerRowsStartIdx + i, 'lower'))}
          </tbody>

          <tfoot>
            {/* Subtotal Row inside table (Sizes 11 to 5) */}
            <tr
              className={`border-t font-bold text-xs sm:text-sm ${
                isDark
                  ? 'bg-amber-950/90 text-[#ffd700] border-[#ffd700]/50'
                  : 'bg-amber-800 text-white border-amber-950'
              }`}
            >
              <td colSpan={3} className="py-2 px-2 text-right font-semibold">
                ٹوٹل (سائز 11 تا 5):
              </td>
              <td className="py-2 px-1 font-mono text-[#00ffcc] text-sm">
                {lowerTotal.toLocaleString()}
              </td>
              <td className="py-2 px-1 font-mono text-[#ffd700] text-sm">
                {lowerHundred.toFixed(2)}
              </td>
            </tr>

            {/* Embedded Distinct Purple/Violet Band Inside Unified Table: 11-5 Rates & Amount */}
            <tr className="border-t border-purple-400/60">
              <td
                colSpan={5}
                className={`p-2 transition-colors ${
                  isDark
                    ? 'bg-gradient-to-r from-[#1e1033] via-[#2e1065] to-[#1e1033] text-white'
                    : 'bg-gradient-to-r from-purple-100 via-fuchsia-50 to-purple-100 text-slate-900'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between px-1 text-[10px] font-bold">
                    <span className={isDark ? 'text-purple-300' : 'text-purple-900'}>
                      💠 ریٹ اور حساب (سائز 11 تا 5)
                    </span>
                    <span className={isDark ? 'text-purple-200/80' : 'text-purple-700'}>
                      فٹواری / سینکڑے خودکار
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1 sm:gap-1.5 text-center items-stretch">
                    {/* 1 (Right). Fotwari Rate Input */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-white/10 border-purple-400/35' : 'bg-white border-purple-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-purple-100' : 'text-purple-950'
                        }`}
                      >
                        فٹواری ریٹ
                      </span>
                      <button
                        ref={(el) => {
                          fieldRefs.current[lowerRateStartIdx] = el;
                        }}
                        type="button"
                        onClick={() => openKeypadAt(lowerRateStartIdx)}
                        className={`w-full mt-1 py-1 px-0.5 text-center rounded-lg border outline-none font-mono text-xs sm:text-sm transition cursor-pointer touch-manipulation ${
                          fRateLowerNum > 0 ? 'font-bold text-black' : 'font-medium text-gray-400'
                        } ${
                          activeNavIdx === lowerRateStartIdx
                            ? 'border-purple-700 ring-2 ring-[#ffd700] bg-amber-50'
                            : 'border-purple-400 bg-white'
                        }`}
                      >
                        {fotwariRateLower && fotwariRateLower !== '0' ? fotwariRateLower : '0'}
                      </button>
                    </div>

                    {/* 2 (Right). Hundred Rate Input */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-white/10 border-purple-400/35' : 'bg-white border-purple-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-purple-100' : 'text-purple-950'
                        }`}
                      >
                        سینکڑے ریٹ
                      </span>
                      <button
                        ref={(el) => {
                          fieldRefs.current[lowerRateStartIdx + 1] = el;
                        }}
                        type="button"
                        onClick={() => openKeypadAt(lowerRateStartIdx + 1)}
                        className={`w-full mt-1 py-1 px-0.5 text-center rounded-lg border outline-none font-mono text-xs sm:text-sm transition cursor-pointer touch-manipulation ${
                          hRateLowerNum > 0 ? 'font-bold text-black' : 'font-medium text-gray-400'
                        } ${
                          activeNavIdx === lowerRateStartIdx + 1
                            ? 'border-purple-700 ring-2 ring-[#ffd700] bg-amber-50'
                            : 'border-purple-400 bg-white'
                        }`}
                      >
                        {hundredRateLower && hundredRateLower !== '0' ? hundredRateLower : '0'}
                      </button>
                    </div>

                    {/* 3 (Left). Total Fotwari */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-purple-950/70 border-purple-400/30' : 'bg-white/90 border-purple-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-purple-300' : 'text-purple-900'
                        }`}
                      >
                        ٹوٹل فٹواری
                      </span>
                      <span
                        className={`font-mono font-semibold text-xs sm:text-sm mt-1 truncate ${
                          isDark ? 'text-fuchsia-300' : 'text-purple-800'
                        }`}
                      >
                        {lowerTotal.toLocaleString()}
                      </span>
                    </div>

                    {/* 4 (Left). Total Hundred */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark ? 'bg-purple-950/70 border-purple-400/30' : 'bg-white/90 border-purple-300'
                      }`}
                    >
                      <span
                        className={`text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap ${
                          isDark ? 'text-purple-300' : 'text-purple-900'
                        }`}
                      >
                        ٹوٹل سینکڑے
                      </span>
                      <span
                        className={`font-mono font-semibold text-xs sm:text-sm mt-1 truncate ${
                          isDark ? 'text-amber-300' : 'text-purple-700'
                        }`}
                      >
                        {lowerHundred.toFixed(2)}
                      </span>
                    </div>

                    {/* 5 (Far Left End). Total Rupees */}
                    <div
                      className={`rounded-xl px-1 py-1.5 flex flex-col justify-between border ${
                        isDark
                          ? 'bg-purple-700/80 border-amber-300/60'
                          : 'bg-purple-900 border-purple-950 text-white'
                      }`}
                    >
                      <span className="text-[9px] sm:text-[10px] font-semibold leading-tight whitespace-nowrap text-amber-300">
                        کل رقم
                      </span>
                      <span className="font-mono font-bold text-xs sm:text-sm mt-1 truncate text-white">
                        {lowerSectionTotalAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ==================== GRAND TOTAL SUMMARY (BOTH SECTIONS COMBINED) ==================== */}
      <div
        className={`p-3.5 rounded-2xl shadow-lg border space-y-2 ${
          isDark
            ? 'bg-gradient-to-r from-emerald-950 via-black to-emerald-950 border-[#ffd700]/75 text-white'
            : 'bg-emerald-950 border-emerald-900 text-white'
        }`}
      >
        <div className="text-center text-xs sm:text-sm font-bold text-[#ffd700] border-b border-white/15 pb-1.5">
          مجموعی کل حساب (دونوں حصوں کا مجموعہ)
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-medium bg-white/5 p-2 rounded-xl border border-white/10">
          <div className="flex justify-between items-center">
            <span className="text-gray-300">کل فٹواری:</span>
            <span className="font-mono font-semibold text-sm text-[#00ffcc]">{grandTotal.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-gray-300">کل سینکڑے:</span>
            <span className="font-mono font-semibold text-sm text-[#ffd700]">{grandHundred.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex justify-between items-center text-xs font-medium text-gray-200">
          <span>رقم حصہ اول (سائز 18 تا 12):</span>
          <span className="font-mono font-semibold text-sm text-[#00ffcc]">
            {upperSectionTotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} روپے
          </span>
        </div>

        <div className="flex justify-between items-center text-xs font-medium text-gray-200 border-b border-white/15 pb-1.5">
          <span>رقم حصہ دوم (سائز 11 تا 5):</span>
          <span className="font-mono font-semibold text-sm text-[#ffd700]">
            {lowerSectionTotalAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} روپے
          </span>
        </div>

        <div className="flex justify-between items-center pt-0.5">
          <span className="text-sm sm:text-base font-bold text-[#ffd700]">
            مجموعی بل (GRAND TOTAL):
          </span>
          <span className="font-mono font-bold text-lg sm:text-xl text-white">
            {combinedGrandBillAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} روپے
          </span>
        </div>
      </div>

      {/* Action Buttons Grid */}
      <div className="grid grid-cols-2 gap-2.5 pt-1 no-print relative z-10">
        <button
          type="button"
          onClick={onSaveBill}
          className="py-3 px-3 bg-[#009688] hover:bg-[#00897b] active:scale-95 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <Save className="w-4 h-4" />
          <span>💾 بل محفوظ کریں</span>
        </button>

        <button
          type="button"
          onClick={onShowSavedBills}
          className="py-3 px-3 bg-[#1565c0] hover:bg-[#0d47a1] active:scale-95 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <FolderOpen className="w-4 h-4" />
          <span>📂 محفوظ شدہ بل</span>
        </button>

        <button
          type="button"
          onClick={onOpenPDFModal}
          className="col-span-2 py-3 px-3 bg-[#8e24aa] hover:bg-[#7b1fa2] active:scale-95 text-white font-bold text-xs sm:text-sm rounded-2xl shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <FileText className="w-4 h-4" />
          <span>📄 A4 PDF بل بنائیں</span>
        </button>
      </div>

      {/* Custom Chak Calculator Keypad Modal */}
      <ChakKeypadModal
        isOpen={activeNavIdx !== null}
        target={activeTargetInfo}
        onCommitValue={commitValueForNavIdx}
        onNavigate={handleKeypadNavigate}
        onClose={() => setActiveNavIdx(null)}
      />
    </div>
  );
};
