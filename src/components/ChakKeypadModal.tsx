import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, ChevronDown, ChevronUp, Delete, ArrowLeft } from 'lucide-react';
import { evaluateChakExpression, computeSectionSubtotal } from '../utils/calculator';
import { AppTheme } from '../types';

export interface KeypadTargetInfo {
  navIdx: number;
  totalCount: number;
  kind: 'qty' | 'rate';
  badgeLabel: string; // Active field title e.g. "سائز 18 فٹ · تعداد" or "فٹواری ریٹ (18 تا 12)"
  subtitleLabel: string; // Quiet context e.g. "18 تا 12 · خانہ 1 / 14"
  unitLabel: string; // e.g. "تعداد" or "روپے"
  initialValue: string;
  // Live complete-row preview metadata
  size?: number;
  cut?: number;
  rateRole?: 'fotwari' | 'hundred';
  sectionTotal?: number;
  sectionHundred?: number;
  sectionRangeLabel?: string;
  // Navigation labels
  prevLabel?: string;
  nextLabel?: string;
  nextSectionLabel?: string;
  nextSectionNavIdx?: number;
}

interface Props {
  isOpen: boolean;
  target: KeypadTargetInfo | null;
  onLiveChange?: (navIdx: number, numericValue: string) => void;
  onCommitValue: (navIdx: number, numericValue: string) => void;
  onNavigate: (delta: number, currentCalculatedValue: string) => void;
  onJumpTo?: (targetIdx: number, currentCalculatedValue: string) => void;
  onClose: () => void;
  theme?: AppTheme;
}

export const ChakKeypadModal: React.FC<Props> = ({
  isOpen,
  target,
  onLiveChange,
  onCommitValue,
  onNavigate,
  onJumpTo,
  onClose,
  theme = 'light',
}) => {
  const [expression, setExpression] = useState('0');
  const lastSyncedKeyRef = useRef<string | null>(null);
  const isDark = theme === 'dark';

  // Sync expression ONLY when opening or switching to a different cell (never mid-expression on live preview updates)
  useEffect(() => {
    if (!isOpen || !target) {
      lastSyncedKeyRef.current = null;
      return;
    }
    const syncKey = String(target.navIdx);
    if (lastSyncedKeyRef.current === syncKey) return;
    lastSyncedKeyRef.current = syncKey;
    const clean = (target.initialValue || '').trim();
    setExpression(clean && clean !== '0' ? clean : '0');
  }, [isOpen, target?.navIdx, target?.initialValue]);

  const evaluatedNumber = evaluateChakExpression(expression);
  const formattedResult =
    evaluatedNumber === 0
      ? '0'
      : Number.isInteger(evaluatedNumber)
      ? String(evaluatedNumber)
      : String(Number(evaluatedNumber.toFixed(2)));

  const hasOperator = /[+\-×÷()]/.test(expression);

  const pushLiveValue = useCallback(
    (nextExpr: string) => {
      if (!target || !onLiveChange) return;
      const val = evaluateChakExpression(nextExpr);
      const out =
        val > 0
          ? Number.isInteger(val)
            ? String(val)
            : String(Number(val.toFixed(2)))
          : '';
      onLiveChange(target.navIdx, out);
    },
    [target, onLiveChange]
  );

  const commitAndClose = useCallback(() => {
    if (!target) return;
    const finalVal = evaluatedNumber > 0 ? formattedResult : '';
    onCommitValue(target.navIdx, finalVal);
    onClose();
  }, [target, evaluatedNumber, formattedResult, onCommitValue, onClose]);

  const handleStep = useCallback(
    (delta: number) => {
      if (!target) return;
      const finalVal = evaluatedNumber > 0 ? formattedResult : '';
      onNavigate(delta, finalVal);
    },
    [target, evaluatedNumber, formattedResult, onNavigate]
  );

  const handleJumpSection = useCallback(() => {
    if (!target || target.nextSectionNavIdx === undefined) return;
    const finalVal = evaluatedNumber > 0 ? formattedResult : '';
    if (onJumpTo) {
      onJumpTo(target.nextSectionNavIdx, finalVal);
    } else {
      onNavigate(target.nextSectionNavIdx - target.navIdx, finalVal);
    }
  }, [target, evaluatedNumber, formattedResult, onJumpTo, onNavigate]);

  const appendToken = useCallback(
    (token: string) => {
      setExpression((prev) => {
        const operators = ['+', '-', '×', '÷'];
        let next = prev;
        if (prev === '0') {
          if (token === '.') next = '0.';
          else if (token === '00') next = '0';
          else if (operators.includes(token)) next = '0' + token;
          else next = token;
        } else {
          const lastChar = prev.slice(-1);
          if (operators.includes(token) && operators.includes(lastChar)) {
            next = prev.slice(0, -1) + token;
          } else {
            next = prev + token;
          }
        }
        pushLiveValue(next);
        return next;
      });
    },
    [pushLiveValue]
  );

  const handleBackspace = useCallback(() => {
    setExpression((prev) => {
      const next = prev.length <= 1 ? '0' : prev.slice(0, -1);
      pushLiveValue(next);
      return next;
    });
  }, [pushLiveValue]);

  const handleClear = useCallback(() => {
    setExpression('0');
    pushLiveValue('0');
  }, [pushLiveValue]);

  const handleEquals = useCallback(() => {
    const val = evaluateChakExpression(expression);
    const out =
      val === 0 ? '0' : Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
    setExpression(out);
    pushLiveValue(out);
  }, [expression, pushLiveValue]);

  // Physical keyboard support for desktop & external keyboards
  useEffect(() => {
    if (!isOpen || !target) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        appendToken(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        appendToken('.');
      } else if (e.key === '+') {
        e.preventDefault();
        appendToken('+');
      } else if (e.key === '-') {
        e.preventDefault();
        appendToken('-');
      } else if (e.key === '*') {
        e.preventDefault();
        appendToken('×');
      } else if (e.key === '/') {
        e.preventDefault();
        appendToken('÷');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        commitAndClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleStep(-1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isOpen,
    target,
    appendToken,
    handleBackspace,
    handleEquals,
    commitAndClose,
    handleStep,
    onClose,
  ]);

  if (!isOpen || !target) return null;

  const isFirst = target.navIdx <= 0;
  const isLast = target.navIdx >= target.totalCount - 1;

  // Live row math for quantity mode
  const rowSize = target.size ?? 0;
  const rowCut = target.cut ?? 0;
  const liveRowFotwari = target.kind === 'qty' ? rowSize * rowCut * evaluatedNumber : 0;
  const liveRowHundred = liveRowFotwari / 100;

  // Live rate math for rate mode
  const secTotal = target.sectionTotal ?? 0;
  const secHundred = target.sectionHundred ?? 0;
  const liveFotwariRate =
    target.kind === 'rate'
      ? target.rateRole === 'fotwari'
        ? evaluatedNumber
        : evaluatedNumber / 100
      : 0;
  const liveHundredRate =
    target.kind === 'rate'
      ? target.rateRole === 'hundred'
        ? evaluatedNumber
        : evaluatedNumber * 100
      : 0;
  const liveSectionAmount =
    target.kind === 'rate'
      ? computeSectionSubtotal(secTotal, secHundred, liveFotwariRate, liveHundredRate)
      : 0;

  const formatRatePreview = (n: number) => {
    if (!isFinite(n) || n <= 0) return '0';
    return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
  };

  const digitBtnClass = isDark
    ? 'bg-slate-800 hover:bg-slate-700 text-white'
    : 'bg-[#F6F8F9] hover:bg-[#ECEFF2] text-[#263238]';

  const utilBtnClass = isDark
    ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
    : 'bg-[#E9EFF2] hover:bg-[#DCE4E9] text-[#263238]';

  const opBtnClass = isDark
    ? 'bg-slate-600 hover:bg-slate-500 text-white'
    : 'bg-[#99ADB6] hover:bg-[#879CA6] text-white';

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-50 flex justify-center pointer-events-none no-print"
      dir="rtl"
    >
      <div
        className={`pointer-events-auto w-full max-w-md rounded-t-[24px] px-3 pt-2 pb-3 shadow-[0_-10px_36px_rgba(15,23,42,0.16)] space-y-2 ${
          isDark
            ? 'bg-slate-900 text-white border-t border-slate-700'
            : 'bg-white text-slate-900 border-t border-slate-200'
        }`}
      >
        {/* Subtle handle + Active Field Title */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 flex items-baseline gap-2">
            <h3
              className={`text-sm font-bold leading-tight truncate ${
                isDark ? 'text-white' : 'text-slate-900'
              }`}
            >
              {target.badgeLabel}
            </h3>
            <span
              className={`text-[11px] font-medium truncate shrink-0 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {target.subtitleLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بند کریں"
            className={`w-8 h-8 rounded-full flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 ${
              isDark
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Complete Live Active Row Strip (shows Size, Cut, Qty, Fotwari, Hundred right above keypad) */}
        {target.kind === 'qty' ? (
          <div
            className={`rounded-xl border overflow-hidden ${
              isDark
                ? 'border-slate-700 bg-slate-950'
                : 'border-slate-200 bg-[#F8FAFB]'
            }`}
          >
            <div
              className={`grid grid-cols-5 text-center text-[10px] font-semibold py-1 border-b ${
                isDark
                  ? 'border-slate-800 text-slate-400 bg-slate-800/70'
                  : 'border-slate-200 text-slate-500 bg-[#F3F6F8]'
              }`}
            >
              <div>سائز</div>
              <div>کٹنگ</div>
              <div className="text-[#DF535B] font-bold">تعداد</div>
              <div>فٹواری</div>
              <div>سینکڑے</div>
            </div>
            <div className="grid grid-cols-5 text-center items-center py-1 px-1 gap-1 font-mono tabular-nums text-xs sm:text-sm">
              <div className="font-bold">{rowSize}</div>
              <div className={isDark ? 'text-slate-400' : 'text-slate-500'}>{rowCut}</div>
              <div
                className={`h-8 rounded-lg border flex items-center justify-center font-bold animate-active-cell px-0.5 truncate ${
                  isDark ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'
                }`}
                dir="ltr"
              >
                <span className="truncate">{formattedResult}</span>
                <span className="inline-block w-[2px] h-4 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
              </div>
              <div
                className={`font-bold truncate ${
                  liveRowFotwari > 0
                    ? isDark
                      ? 'text-emerald-300'
                      : 'text-slate-900'
                    : isDark
                    ? 'text-slate-600'
                    : 'text-slate-400'
                }`}
              >
                {liveRowFotwari.toLocaleString()}
              </div>
              <div
                className={`font-semibold truncate ${
                  liveRowHundred > 0
                    ? isDark
                      ? 'text-slate-200'
                      : 'text-slate-700'
                    : isDark
                    ? 'text-slate-600'
                    : 'text-slate-400'
                }`}
              >
                {liveRowHundred.toFixed(2)}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-xl border overflow-hidden ${
              isDark
                ? 'border-slate-700 bg-slate-950'
                : 'border-slate-200 bg-[#F8FAFB]'
            }`}
          >
            <div
              className={`grid grid-cols-5 text-center text-[10px] font-semibold py-1 border-b ${
                isDark
                  ? 'border-slate-800 text-slate-400 bg-slate-800/70'
                  : 'border-slate-200 text-slate-500 bg-[#F3F6F8]'
              }`}
            >
              <div className={target.rateRole === 'fotwari' ? 'text-[#DF535B] font-bold' : ''}>
                فٹواری ریٹ
              </div>
              <div className={target.rateRole === 'hundred' ? 'text-[#DF535B] font-bold' : ''}>
                سینکڑے ریٹ
              </div>
              <div>ٹوٹل فٹ</div>
              <div>سینکڑے</div>
              <div>کل رقم</div>
            </div>
            <div className="grid grid-cols-5 text-center items-center py-1 px-1 gap-1 font-mono tabular-nums text-[11px] sm:text-xs">
              <div
                className={`h-8 rounded-lg border flex items-center justify-center font-bold px-0.5 truncate ${
                  target.rateRole === 'fotwari'
                    ? isDark
                      ? 'bg-slate-900 text-white animate-active-cell'
                      : 'bg-white text-slate-900 animate-active-cell'
                    : isDark
                    ? 'border-slate-700 bg-slate-900/50 text-slate-300'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
                dir="ltr"
              >
                <span className="truncate">{formatRatePreview(liveFotwariRate)}</span>
                {target.rateRole === 'fotwari' && (
                  <span className="inline-block w-[2px] h-3.5 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
                )}
              </div>
              <div
                className={`h-8 rounded-lg border flex items-center justify-center font-bold px-0.5 truncate ${
                  target.rateRole === 'hundred'
                    ? isDark
                      ? 'bg-slate-900 text-white animate-active-cell'
                      : 'bg-white text-slate-900 animate-active-cell'
                    : isDark
                    ? 'border-slate-700 bg-slate-900/50 text-slate-300'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
                dir="ltr"
              >
                <span className="truncate">{formatRatePreview(liveHundredRate)}</span>
                {target.rateRole === 'hundred' && (
                  <span className="inline-block w-[2px] h-3.5 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
                )}
              </div>
              <div className="font-semibold truncate">{secTotal.toLocaleString()}</div>
              <div className="font-semibold truncate">{secHundred.toFixed(2)}</div>
              <div
                className={`h-8 rounded-lg flex items-center justify-center font-bold px-0.5 truncate ${
                  isDark ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
                }`}
              >
                {liveSectionAmount.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </div>
            </div>
          </div>
        )}

        {/* Clean White Input Display Box with Blinking Cursor (matching reference screenshot) */}
        <div
          className={`rounded-xl border px-3 py-1.5 transition-colors ${
            isDark
              ? 'bg-slate-950 border-slate-700 text-white'
              : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2" dir="ltr">
            <span
              className={`text-[11px] font-semibold shrink-0 ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
              dir="rtl"
            >
              {target.unitLabel}
            </span>
            <div className="min-w-0 flex items-center justify-end gap-2">
              {hasOperator && (
                <span
                  className={`text-xs font-mono truncate ${
                    isDark ? 'text-slate-400' : 'text-slate-500'
                  }`}
                >
                  {expression} =
                </span>
              )}
              <div className="text-[22px] leading-tight font-bold font-mono tabular-nums tracking-tight flex items-center justify-end">
                <span className="truncate">{hasOperator ? formattedResult : expression}</span>
                <span className="inline-block w-[2.5px] h-5 bg-[#DF535B] rounded-full animate-caret-blink ml-0.5 shrink-0" />
              </div>
            </div>
          </div>
        </div>

        {/* Primary Full-Width Save / Confirm Pill Button */}
        <button
          type="button"
          onClick={commitAndClose}
          className="w-full h-10 rounded-full bg-[#DF535B] hover:bg-[#CE444C] active:scale-[0.985] text-white font-bold text-sm tracking-wide shadow-sm transition cursor-pointer touch-manipulation flex items-center justify-center gap-2"
        >
          <span>
            {target.kind === 'qty'
              ? `محفوظ کریں · تعداد ${formattedResult}`
              : `محفوظ کریں · ریٹ ${formattedResult}`}
          </span>
        </button>

        {/* Exact 4x5 Clean Keypad Grid matching reference screenshot (tall + spanning 2 rows) */}
        <div className="grid grid-cols-4 gap-1.5 font-mono select-none" dir="ltr">
          {/* Row 1: C, ÷, ×, Backspace */}
          <button
            type="button"
            onClick={handleClear}
            className={`h-11 rounded-xl text-lg font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation ${utilBtnClass}`}
          >
            C
          </button>
          <button
            type="button"
            onClick={() => appendToken('÷')}
            className={`h-11 rounded-xl text-xl font-normal active:scale-[0.96] transition cursor-pointer touch-manipulation ${utilBtnClass}`}
          >
            ÷
          </button>
          <button
            type="button"
            onClick={() => appendToken('×')}
            className={`h-11 rounded-xl text-xl font-normal active:scale-[0.96] transition cursor-pointer touch-manipulation ${utilBtnClass}`}
          >
            ×
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="پیچھے مٹائیں"
            className={`h-11 rounded-xl flex items-center justify-center active:scale-[0.96] transition cursor-pointer touch-manipulation ${utilBtnClass}`}
          >
            <Delete className="w-5 h-5" />
          </button>

          {/* Row 2: 7, 8, 9, − */}
          {['7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className={`h-11 rounded-xl text-xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation tabular-nums ${digitBtnClass}`}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => appendToken('-')}
            className={`h-11 rounded-xl text-2xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation ${opBtnClass}`}
          >
            −
          </button>

          {/* Row 3: 4, 5, 6, + (tall spanning rows 3 & 4) */}
          {['4', '5', '6'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className={`h-11 rounded-xl text-xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation tabular-nums ${digitBtnClass}`}
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => appendToken('+')}
            className={`row-span-2 rounded-xl text-3xl font-normal active:scale-[0.96] transition cursor-pointer touch-manipulation flex items-center justify-center ${opBtnClass}`}
          >
            +
          </button>

          {/* Row 4: 1, 2, 3 (tall + continues on column 4) */}
          {['1', '2', '3'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className={`h-11 rounded-xl text-xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation tabular-nums ${digitBtnClass}`}
            >
              {d}
            </button>
          ))}

          {/* Row 5: 0, 00, ., = */}
          <button
            type="button"
            onClick={() => appendToken('0')}
            className={`h-11 rounded-xl text-xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation tabular-nums ${digitBtnClass}`}
          >
            0
          </button>
          <button
            type="button"
            onClick={() => appendToken('00')}
            className={`h-11 rounded-xl text-lg font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation tabular-nums ${digitBtnClass}`}
          >
            00
          </button>
          <button
            type="button"
            onClick={() => appendToken('.')}
            className={`h-11 rounded-xl text-2xl font-bold active:scale-[0.96] transition cursor-pointer touch-manipulation ${digitBtnClass}`}
          >
            .
          </button>
          <button
            type="button"
            onClick={handleEquals}
            className={`h-11 rounded-xl text-2xl font-medium active:scale-[0.96] transition cursor-pointer touch-manipulation ${utilBtnClass}`}
          >
            =
          </button>
        </div>

        {/* Bottom Section Navigation Bar */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleStep(-1)}
              disabled={isFirst}
              className={`h-10 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition active:scale-[0.98] disabled:opacity-35 cursor-pointer touch-manipulation whitespace-nowrap truncate ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-slate-100 hover:bg-slate-700'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ChevronUp className="w-4 h-4 shrink-0" />
              <span className="truncate">{target.prevLabel || 'پچھلا خانہ'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleStep(1)}
              disabled={isLast}
              className={`h-10 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1 transition active:scale-[0.98] disabled:opacity-35 cursor-pointer touch-manipulation whitespace-nowrap truncate ${
                isDark
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
            >
              <span className="truncate">{target.nextLabel || 'اگلا خانہ'}</span>
              <ChevronDown className="w-4 h-4 shrink-0" />
            </button>
          </div>

          {target.nextSectionLabel && target.nextSectionNavIdx !== undefined && (
            <button
              type="button"
              onClick={handleJumpSection}
              className={`w-full h-8 px-3 rounded-xl text-[11.5px] font-semibold flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer touch-manipulation whitespace-nowrap ${
                isDark
                  ? 'bg-slate-800/80 text-slate-200 hover:bg-slate-800'
                  : 'bg-[#F3F6F8] text-slate-700 hover:bg-[#E7EDF1]'
              }`}
            >
              <span>اگلا سیکشن: {target.nextSectionLabel}</span>
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
