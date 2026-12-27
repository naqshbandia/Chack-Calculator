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
  const keypadHeightRef = useRef<number>(365);
  const [activeNavIdx, setActiveNavIdx] = useState<number | null>(null);

  useEffect(() => {
    setActiveNavIdx(null);
  }, [activeTab]);

  // Calculate rows and split totals: Table 1 (size >= 12) and Table 2 (size <= 11)
  let upperTotal = 0;
  let lowerTotal = 0;
  let upperQtyTotal = 0;
  let lowerQtyTotal = 0;

  const rows = currentConfig.data.map(([size, cut], dataIndex) => {
    const qtyStr = quantities[dataIndex] || '';
    const qty = parseFloat(qtyStr) || 0;
    const rowTotal = size * cut * qty;
    const hundred = rowTotal / 100;

    if (size >= 12) {
      upperTotal += rowTotal;
      upperQtyTotal += qty;
    } else {
      lowerTotal += rowTotal;
      lowerQtyTotal += qty;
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
  const grandQtyTotal = upperQtyTotal + lowerQtyTotal;

  const fRateUpperNum = parseFloat(fotwariRateUpper) || 0;
  const hRateUpperNum = parseFloat(hundredRateUpper) || 0;
  const fRateLowerNum = parseFloat(fotwariRateLower) || 0;
  const hRateLowerNum = parseFloat(hundredRateLower) || 0;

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

  const getShortFieldName = (navIdx: number): string => {
    if (navIdx < 0 || navIdx >= totalNavigableCount) return '';
    if (navIdx < upperCount) return `سائز ${upperRows[navIdx].size}`;
    if (navIdx === upperRateStartIdx) return 'فٹواری ریٹ (12)';
    if (navIdx === upperRateStartIdx + 1) return 'سینکڑے ریٹ (12)';
    if (navIdx < lowerRateStartIdx) {
      return `سائز ${lowerRows[navIdx - lowerRowsStartIdx].size}`;
    }
    if (navIdx === lowerRateStartIdx) return 'فٹواری ریٹ (5)';
    return 'سینکڑے ریٹ (5)';
  };

  const getTargetInfo = (navIdx: number | null): KeypadTargetInfo | null => {
    if (navIdx === null || navIdx < 0 || navIdx >= totalNavigableCount) return null;

    const prevShort = navIdx > 0 ? getShortFieldName(navIdx - 1) : '';
    const nextShort = navIdx < totalNavigableCount - 1 ? getShortFieldName(navIdx + 1) : '';
    const prevLabel = prevShort || 'پچھلا';
    const nextLabel = nextShort || 'آخری';

    if (navIdx < upperCount) {
      const row = upperRows[navIdx];
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'qty',
        badgeLabel: `سائز ${row.size} فٹ · تعداد`,
        subtitleLabel: `18 تا 12 · خانہ ${row.dataIndex + 1}/${rows.length}`,
        unitLabel: 'تعداد',
        initialValue: row.qtyStr,
        prevLabel,
        nextLabel,
        nextSectionLabel: 'ریٹ (سائز 18 تا 12)',
        nextSectionNavIdx: upperRateStartIdx,
      };
    }

    if (navIdx === upperRateStartIdx) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'فٹواری ریٹ (18 تا 12)',
        subtitleLabel: 'خودکار لنک',
        unitLabel: 'روپے',
        initialValue: fotwariRateUpper,
        prevLabel,
        nextLabel,
        nextSectionLabel: 'سائز 11 تا 5',
        nextSectionNavIdx: lowerRowsStartIdx,
      };
    }

    if (navIdx === upperRateStartIdx + 1) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'سینکڑے ریٹ (18 تا 12)',
        subtitleLabel: 'خودکار لنک',
        unitLabel: 'روپے',
        initialValue: hundredRateUpper,
        prevLabel,
        nextLabel,
        nextSectionLabel: 'سائز 11 تا 5',
        nextSectionNavIdx: lowerRowsStartIdx,
      };
    }

    if (navIdx < lowerRateStartIdx) {
      const lPos = navIdx - lowerRowsStartIdx;
      const row = lowerRows[lPos];
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'qty',
        badgeLabel: `سائز ${row.size} فٹ · تعداد`,
        subtitleLabel: `11 تا 5 · خانہ ${row.dataIndex + 1}/${rows.length}`,
        unitLabel: 'تعداد',
        initialValue: row.qtyStr,
        prevLabel,
        nextLabel,
        nextSectionLabel: 'ریٹ (سائز 11 تا 5)',
        nextSectionNavIdx: lowerRateStartIdx,
      };
    }

    if (navIdx === lowerRateStartIdx) {
      return {
        navIdx,
        totalCount: totalNavigableCount,
        kind: 'rate',
        badgeLabel: 'فٹواری ریٹ (11 تا 5)',
        subtitleLabel: 'خودکار لنک',
        unitLabel: 'روپے',
        initialValue: fotwariRateLower,
        prevLabel,
        nextLabel,
      };
    }

    return {
      navIdx,
      totalCount: totalNavigableCount,
      kind: 'rate',
      badgeLabel: 'سینکڑے ریٹ (11 تا 5)',
      subtitleLabel: 'خودکار لنک',
      unitLabel: 'روپے',
      initialValue: hundredRateLower,
      prevLabel,
      nextLabel,
    };
  };

  const scrollToField = useCallback((idx: number) => {
    window.requestAnimationFrame(() => {
      const el = fieldRefs.current[idx];
      if (!el) return;
      try {
        // Scroll the real table row right above the docked keypad (with ~18px breathing room)
        const rowEl = el.closest('tr') || el;
        const rect = rowEl.getBoundingClientRect();
        const padH = keypadHeightRef.current || 365;
        const desiredBottomInViewport = Math.max(120, window.innerHeight - padH - 18);
        const targetY = window.scrollY + rect.bottom - desiredBottomInViewport;
        window.scrollTo({ top: Math.max(0, targetY), behavior: 'smooth' });
      } catch {
        // ignore
      }
    });
  }, []);

  // Re-align the active row whenever it changes (ensuring bottom padding is already mounted)
  useEffect(() => {
    if (activeNavIdx === null) return;
    const t = window.setTimeout(() => {
      scrollToField(activeNavIdx);
    }, 40);
    return () => window.clearTimeout(t);
  }, [activeNavIdx, scrollToField]);

  const handleKeypadHeightChange = useCallback((h: number) => {
    if (h > 100) {
      keypadHeightRef.current = h;
    }
  }, []);

  const openKeypadAt = (navIdx: number) => {
    const clamped = Math.max(0, Math.min(totalNavigableCount - 1, navIdx));
    setActiveNavIdx(clamped);
    scrollToField(clamped);
  };

  const handleKeypadNavigate = (delta: number, currentCalculatedValue: string) => {
    if (activeNavIdx === null) return;
    commitValueForNavIdx(activeNavIdx, currentCalculatedValue);
    const nextIdx = Math.max(0, Math.min(totalNavigableCount - 1, activeNavIdx + delta));
    setActiveNavIdx(nextIdx);
    scrollToField(nextIdx);
  };

  const handleKeypadJumpTo = (targetIdx: number, currentCalculatedValue: string) => {
    if (activeNavIdx === null) return;
    commitValueForNavIdx(activeNavIdx, currentCalculatedValue);
    const clamped = Math.max(0, Math.min(totalNavigableCount - 1, targetIdx));
    setActiveNavIdx(clamped);
    scrollToField(clamped);
  };

  const renderRow = (row: (typeof rows)[number], navIdx: number, variant: 'upper' | 'lower') => {
    const isFocused = activeNavIdx === navIdx;
    const isUpper = variant === 'upper';

    return (
      <tr
        key={row.dataIndex}
        className={`transition-colors ${
          isFocused
            ? isDark
              ? 'bg-slate-800/90'
              : 'bg-rose-50/70'
            : isDark
            ? isUpper
              ? 'bg-slate-900'
              : 'bg-slate-900/70'
            : isUpper
            ? 'bg-white'
            : 'bg-[#FAFBFC]'
        }`}
      >
        <td
          className={`py-1.5 px-1 font-bold font-mono tabular-nums text-xs sm:text-sm ${
            isDark ? 'text-slate-100' : 'text-slate-900'
          }`}
        >
          {row.size}
        </td>
        <td
          className={`py-1.5 px-1 font-medium font-mono tabular-nums text-xs sm:text-sm ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          {row.cut}
        </td>
        <td className="py-1 px-1">
          <button
            ref={(el) => {
              fieldRefs.current[navIdx] = el;
            }}
            type="button"
            onClick={() => openKeypadAt(navIdx)}
            dir="ltr"
            className={`w-16 sm:w-20 h-9 px-1 text-center rounded-xl border outline-none font-mono tabular-nums text-sm transition cursor-pointer touch-manipulation inline-flex items-center justify-center ${
              row.qty > 0
                ? isDark
                  ? 'font-bold text-white'
                  : 'font-bold text-slate-900'
                : isDark
                ? 'font-medium text-slate-500'
                : 'font-medium text-slate-400'
            } ${
              isFocused
                ? isDark
                  ? 'animate-active-cell bg-slate-800 text-white'
                  : 'animate-active-cell bg-white text-slate-900'
                : isDark
                ? 'border-slate-700 bg-slate-950 hover:border-slate-500'
                : 'border-slate-200 bg-[#F6F8F9] hover:border-slate-400 hover:bg-white'
            }`}
          >
            <span>{row.qtyStr && row.qtyStr !== '0' ? row.qtyStr : '0'}</span>
            {isFocused && (
              <span className="inline-block w-[2px] h-4 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
            )}
          </button>
        </td>
        <td
          className={`py-1.5 px-1 font-mono tabular-nums font-semibold text-xs sm:text-sm ${
            isDark
              ? row.rowTotal > 0 ? 'text-emerald-300' : 'text-slate-500'
              : row.rowTotal > 0 ? 'text-slate-900' : 'text-slate-400'
          }`}
        >
          {row.rowTotal.toLocaleString()}
        </td>
        <td
          className={`py-1.5 px-1 font-mono tabular-nums font-medium text-xs sm:text-sm ${
            isDark
              ? row.hundred > 0 ? 'text-slate-200' : 'text-slate-600'
              : row.hundred > 0 ? 'text-slate-700' : 'text-slate-400'
          }`}
        >
          {row.hundred.toFixed(2)}
        </td>
      </tr>
    );
  };

  const activeTargetInfo = getTargetInfo(activeNavIdx);

  const renderRateBand = (
    section: 'upper' | 'lower',
    rateStartIdx: number,
    fRateStr: string,
    hRateStr: string,
    fRateNum: number,
    hRateNum: number,
    secTotal: number,
    secHundred: number,
    secAmount: number
  ) => {
    const isUpper = section === 'upper';
    return (
      <tr
        className={`border-t border-b ${
          isDark ? 'border-slate-700' : 'border-slate-200'
        }`}
      >
        <td
          colSpan={5}
          className={`p-2.5 ${
            isDark
              ? 'bg-slate-800/80 text-white'
              : isUpper
              ? 'bg-[#F3F6F8] text-slate-900'
              : 'bg-[#F7F6F4] text-slate-900'
          }`}
        >
          <div className="grid grid-cols-[0.88fr_1fr_0.96fr_0.92fr_1.34fr] gap-1 text-center items-end">
            {/* 1 (Right). Fotwari Rate Input */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                فٹواری ریٹ
              </span>
              <button
                ref={(el) => {
                  fieldRefs.current[rateStartIdx] = el;
                }}
                type="button"
                onClick={() => openKeypadAt(rateStartIdx)}
                dir="ltr"
                className={`w-full h-9 px-0.5 text-center rounded-xl border outline-none font-mono tabular-nums text-xs sm:text-sm transition cursor-pointer touch-manipulation flex items-center justify-center ${
                  fRateNum > 0
                    ? isDark ? 'font-bold text-white' : 'font-bold text-slate-900'
                    : 'font-medium text-slate-400'
                } ${
                  activeNavIdx === rateStartIdx
                    ? isDark
                      ? 'animate-active-cell bg-slate-900 text-white'
                      : 'animate-active-cell bg-white text-slate-900'
                    : isDark
                    ? 'border-slate-600 bg-slate-950'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                }`}
              >
                <span className="truncate">{fRateStr && fRateStr !== '0' ? fRateStr : '0'}</span>
                {activeNavIdx === rateStartIdx && (
                  <span className="inline-block w-[2px] h-3.5 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
                )}
              </button>
            </div>

            {/* 2 (Right). Hundred Rate Input */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                سینکڑے ریٹ
              </span>
              <button
                ref={(el) => {
                  fieldRefs.current[rateStartIdx + 1] = el;
                }}
                type="button"
                onClick={() => openKeypadAt(rateStartIdx + 1)}
                dir="ltr"
                className={`w-full h-9 px-0.5 text-center rounded-xl border outline-none font-mono tabular-nums text-xs sm:text-sm transition cursor-pointer touch-manipulation flex items-center justify-center ${
                  hRateNum > 0
                    ? isDark ? 'font-bold text-white' : 'font-bold text-slate-900'
                    : 'font-medium text-slate-400'
                } ${
                  activeNavIdx === rateStartIdx + 1
                    ? isDark
                      ? 'animate-active-cell bg-slate-900 text-white'
                      : 'animate-active-cell bg-white text-slate-900'
                    : isDark
                    ? 'border-slate-600 bg-slate-950'
                    : 'border-slate-300 bg-white hover:border-slate-400'
                }`}
              >
                <span className="truncate">{hRateStr && hRateStr !== '0' ? hRateStr : '0'}</span>
                {activeNavIdx === rateStartIdx + 1 && (
                  <span className="inline-block w-[2px] h-3.5 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
                )}
              </button>
            </div>

            {/* 3 (Left). Total Fotwari */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                ٹوٹل فٹواری
              </span>
              <div
                className={`w-full h-9 px-0.5 rounded-xl border flex items-center justify-center font-mono tabular-nums font-semibold text-xs sm:text-sm truncate ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {secTotal.toLocaleString()}
              </div>
            </div>

            {/* 4 (Left). Total Hundred */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                ٹوٹل سینکڑے
              </span>
              <div
                className={`w-full h-9 px-0.5 rounded-xl border flex items-center justify-center font-mono tabular-nums font-semibold text-xs sm:text-sm truncate ${
                  isDark
                    ? 'bg-slate-900 border-slate-700 text-slate-200'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {secHundred.toFixed(2)}
              </div>
            </div>

            {/* 5 (Far Left End). Total Rupees */}
            <div className="flex flex-col items-center gap-1 min-w-0">
              <span
                className={`text-[10px] sm:text-[11px] font-semibold leading-tight whitespace-nowrap ${
                  isDark ? 'text-slate-200' : 'text-slate-800'
                }`}
              >
                کل رقم
              </span>
              {(() => {
                const formattedAmt = secAmount.toLocaleString('en-US', {
                  maximumFractionDigits: 2,
                });
                const amtFontClass =
                  formattedAmt.length >= 10
                    ? 'text-[9.5px] sm:text-[11px]'
                    : formattedAmt.length >= 8
                    ? 'text-[10.5px] sm:text-xs'
                    : 'text-xs sm:text-sm';
                return (
                  <div
                    className={`w-full h-9 px-1 rounded-xl flex items-center justify-center font-mono tabular-nums font-bold ${amtFontClass} whitespace-nowrap overflow-hidden ${
                      isDark
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    {formattedAmt}
                  </div>
                );
              })()}
            </div>
          </div>
        </td>
      </tr>
    );
  };

  return (
    <div
      className={`space-y-3 select-none transition-[padding] duration-200 ${
        activeNavIdx !== null ? 'pb-[460px]' : 'pb-4'
      }`}
      dir="rtl"
    >
      {/* Clean Segmented Chak Selector Tabs */}
      <div
        className={`grid grid-cols-4 gap-1 p-1 rounded-2xl border shadow-lg shadow-black/20 ${
          isDark
            ? 'bg-slate-900/95 border-slate-700'
            : 'bg-white/90 border-white/70 backdrop-blur-sm'
        }`}
      >
        {CHAK_CONFIGS.map((conf, index) => {
          const isActive = activeTab === index;
          return (
            <button
              key={conf.name}
              type="button"
              onClick={() => onTabChange(index)}
              className={`h-9 px-1 text-[11.5px] sm:text-xs font-semibold rounded-xl transition truncate cursor-pointer touch-manipulation active:scale-95 ${
                isActive
                  ? isDark
                    ? 'bg-white text-slate-900 shadow-sm font-bold'
                    : 'bg-gradient-to-l from-[#0b4f6c] to-[#0d6b66] text-white shadow-sm font-bold'
                  : isDark
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              {conf.urduName}
            </button>
          );
        })}
      </div>

      {/* Clean Section Heading: Sizes 18 to 12 */}
      <button
        type="button"
        onClick={() => openKeypadAt(0)}
        className={`w-full h-10 flex items-center justify-between gap-2 px-3 rounded-xl border text-xs sm:text-sm font-bold shadow-md shadow-black/15 transition active:scale-[0.99] cursor-pointer touch-manipulation ${
          isDark
            ? 'bg-slate-900/95 border-slate-700 text-white'
            : 'bg-white border-white/80 text-slate-900 hover:bg-slate-50'
        }`}
      >
        <span>18 سے 12 تک کا حساب</span>
        <span
          className={`px-2.5 py-1 font-semibold rounded-lg text-[11px] inline-flex items-center gap-1 shrink-0 ${
            isDark ? 'bg-slate-800 text-slate-200' : 'bg-sky-50 text-sky-900 border border-sky-200/70'
          }`}
        >
          <ArrowDown className="w-3 h-3" />
          <span>سائز 18</span>
        </span>
      </button>

      {/* ==================== UNIFIED CLEAN WHITE TABLE (SIZES 18 TO 5) ==================== */}
      <div
        className={`overflow-hidden rounded-2xl border shadow-xl shadow-black/25 ${
          isDark ? 'border-slate-700 bg-slate-900/95 text-white' : 'border-white/80 bg-white text-slate-900'
        }`}
      >
        <table className="w-full text-center border-collapse text-xs sm:text-sm">
          <thead>
            <tr
              className={`border-b font-semibold text-xs ${
                isDark
                  ? 'bg-slate-800 text-slate-200 border-slate-700'
                  : 'bg-[#F3F6F8] text-slate-600 border-slate-200'
              }`}
            >
              <th className="py-2.5 px-1 w-[16%]">سائز</th>
              <th className="py-2.5 px-1 w-[16%]">کٹنگ</th>
              <th className="py-2.5 px-1 w-[26%]">تعداد</th>
              <th className="py-2.5 px-1 w-[21%]">فٹواری</th>
              <th className="py-2.5 px-1 w-[21%]">سینکڑے</th>
            </tr>
          </thead>

          <tbody className={isDark ? 'divide-y divide-slate-800' : 'divide-y divide-slate-100'}>
            {/* Section 1 Rows: Sizes 18 down to 12 */}
            {upperRows.map((row, i) => renderRow(row, i, 'upper'))}

            {/* Subtotal Row inside table (Sizes 18 to 12) including Total Quantity */}
            <tr
              className={`border-t font-bold text-xs sm:text-sm ${
                isDark
                  ? 'bg-slate-800/70 text-white border-slate-700'
                  : 'bg-[#F8FAFB] text-slate-900 border-slate-200'
              }`}
            >
              <td colSpan={2} className="py-2 px-2 text-right font-semibold text-[11px] sm:text-xs whitespace-nowrap">
                ٹوٹل (18 تا 12)
              </td>
              <td
                className={`py-2 px-1 font-mono tabular-nums text-sm ${
                  isDark ? 'text-rose-300' : 'text-[#CE444C]'
                }`}
              >
                {upperQtyTotal.toLocaleString()}
              </td>
              <td className="py-2 px-1 font-mono tabular-nums text-sm">
                {upperTotal.toLocaleString()}
              </td>
              <td
                className={`py-2 px-1 font-mono tabular-nums text-sm ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {upperHundred.toFixed(2)}
              </td>
            </tr>

            {/* Clean Rate Band: 18-12 */}
            {renderRateBand(
              'upper',
              upperRateStartIdx,
              fotwariRateUpper,
              hundredRateUpper,
              fRateUpperNum,
              hRateUpperNum,
              upperTotal,
              upperHundred,
              upperSectionTotalAmount
            )}

            {/* Clean Section Heading Row: Sizes 11 to 5 */}
            <tr
              className={`border-t border-b ${
                isDark
                  ? 'bg-slate-800 text-slate-200 border-slate-700'
                  : 'bg-[#F3F6F8] text-slate-800 border-slate-200'
              }`}
            >
              <td colSpan={5} className="py-2 px-3 text-right text-xs font-bold">
                11 سے 5 تک کا حساب
              </td>
            </tr>

            {/* Section 2 Rows: Sizes 11 down to 5 */}
            {lowerRows.map((row, i) => renderRow(row, lowerRowsStartIdx + i, 'lower'))}
          </tbody>

          <tfoot>
            {/* Subtotal Row inside table (Sizes 11 to 5) including Total Quantity */}
            <tr
              className={`border-t font-bold text-xs sm:text-sm ${
                isDark
                  ? 'bg-slate-800/70 text-white border-slate-700'
                  : 'bg-[#F8FAFB] text-slate-900 border-slate-200'
              }`}
            >
              <td colSpan={2} className="py-2 px-2 text-right font-semibold text-[11px] sm:text-xs whitespace-nowrap">
                ٹوٹل (11 تا 5)
              </td>
              <td
                className={`py-2 px-1 font-mono tabular-nums text-sm ${
                  isDark ? 'text-rose-300' : 'text-[#CE444C]'
                }`}
              >
                {lowerQtyTotal.toLocaleString()}
              </td>
              <td className="py-2 px-1 font-mono tabular-nums text-sm">
                {lowerTotal.toLocaleString()}
              </td>
              <td
                className={`py-2 px-1 font-mono tabular-nums text-sm ${
                  isDark ? 'text-slate-300' : 'text-slate-600'
                }`}
              >
                {lowerHundred.toFixed(2)}
              </td>
            </tr>

            {/* Clean Rate Band: 11-5 */}
            {renderRateBand(
              'lower',
              lowerRateStartIdx,
              fotwariRateLower,
              hundredRateLower,
              fRateLowerNum,
              hRateLowerNum,
              lowerTotal,
              lowerHundred,
              lowerSectionTotalAmount
            )}
          </tfoot>
        </table>
      </div>

      {/* ==================== GRAND TOTAL SUMMARY ==================== */}
      <div
        className={`p-4 rounded-2xl border shadow-xl shadow-black/25 space-y-2.5 ${
          isDark
            ? 'bg-slate-900/95 border-slate-700 text-white'
            : 'bg-white border-white/80 text-slate-900'
        }`}
      >
        <div
          className={`text-xs sm:text-sm font-bold border-b pb-2 flex items-center justify-between ${
            isDark ? 'border-slate-700 text-slate-200' : 'border-slate-200 text-slate-800'
          }`}
        >
          <span>مجموعی کل حساب</span>
        </div>

        {/* 3-Column Total Quantities / Fotwari / Hundred Summary */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div
            className={`rounded-xl border py-2 px-1 ${
              isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
            }`}
          >
            <div className={`text-[10.5px] font-semibold ${isDark ? 'text-rose-300' : 'text-[#CE444C]'}`}>
              کل تعداد (نگ)
            </div>
            <div className="font-mono tabular-nums font-bold text-sm sm:text-base mt-0.5">
              {grandQtyTotal.toLocaleString()}
            </div>
          </div>

          <div
            className={`rounded-xl border py-2 px-1 ${
              isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
            }`}
          >
            <div className={`text-[10.5px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              کل فٹواری
            </div>
            <div className="font-mono tabular-nums font-bold text-sm sm:text-base mt-0.5">
              {grandTotal.toLocaleString()}
            </div>
          </div>

          <div
            className={`rounded-xl border py-2 px-1 ${
              isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
            }`}
          >
            <div className={`text-[10.5px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              کل سینکڑے
            </div>
            <div className="font-mono tabular-nums font-bold text-sm sm:text-base mt-0.5">
              {grandHundred.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between items-center">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
              رقم حصہ اول (18 تا 12)
            </span>
            <span className="font-mono tabular-nums font-semibold text-sm">
              {upperSectionTotalAmount.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              روپے
            </span>
          </div>

          <div
            className={`flex justify-between items-center border-b pb-2 ${
              isDark ? 'border-slate-700' : 'border-slate-200'
            }`}
          >
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>
              رقم حصہ دوم (11 تا 5)
            </span>
            <span className="font-mono tabular-nums font-semibold text-sm">
              {lowerSectionTotalAmount.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              روپے
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center pt-0.5">
          <span className="text-sm sm:text-base font-bold">
            کل بل رقم
          </span>
          <span
            className={`font-mono tabular-nums font-bold text-xl ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            {combinedGrandBillAmount.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}{' '}
            روپے
          </span>
        </div>
      </div>

      {/* Action Buttons Grid */}
      <div className="grid grid-cols-2 gap-2.5 pt-0.5 no-print relative z-10">
        <button
          type="button"
          onClick={onSaveBill}
          className="h-12 px-3 bg-[#DF535B] hover:bg-[#CE444C] active:scale-[0.98] text-white font-bold text-xs sm:text-sm rounded-full shadow-lg shadow-black/25 transition flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
        >
          <Save className="w-4 h-4 shrink-0" />
          <span>بل محفوظ کریں</span>
        </button>

        <button
          type="button"
          onClick={onShowSavedBills}
          className={`h-12 px-3 border font-bold text-xs sm:text-sm rounded-full shadow-lg shadow-black/20 transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
            isDark
              ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
              : 'bg-white hover:bg-slate-50 border-white/80 text-slate-900'
          }`}
        >
          <FolderOpen className="w-4 h-4 shrink-0" />
          <span>محفوظ شدہ بل</span>
        </button>

        <button
          type="button"
          onClick={onOpenPDFModal}
          className={`col-span-2 h-11 px-3 font-bold text-xs sm:text-sm rounded-full shadow-lg shadow-black/25 transition active:scale-[0.98] flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation ${
            isDark
              ? 'bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-500 hover:to-teal-500 text-white border border-sky-400/30'
              : 'bg-gradient-to-r from-[#0284c7] to-[#0f766e] hover:from-[#0369a1] hover:to-[#0d5c55] text-white border border-white/25'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>A4 PDF بل بنائیں</span>
        </button>
      </div>

      {/* Custom Chak Calculator Docked Keypad */}
      <ChakKeypadModal
        isOpen={activeNavIdx !== null}
        target={activeTargetInfo}
        onLiveChange={commitValueForNavIdx}
        onCommitValue={commitValueForNavIdx}
        onNavigate={handleKeypadNavigate}
        onJumpTo={handleKeypadJumpTo}
        onHeightChange={handleKeypadHeightChange}
        onClose={() => setActiveNavIdx(null)}
        theme={theme}
      />
    </div>
  );
};
