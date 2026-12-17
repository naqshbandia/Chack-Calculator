import React, { useState, useEffect, useCallback } from 'react';
import { X, Calculator, ChevronDown, ChevronUp, Check, Delete } from 'lucide-react';
import { evaluateChakExpression } from '../utils/calculator';

export interface KeypadTargetInfo {
  navIdx: number;
  totalCount: number;
  kind: 'qty' | 'rate';
  badgeLabel: string; // e.g. "سائز: 18 فٹ" or "فٹواری ریٹ"
  subtitleLabel: string; // e.g. "قطار 1 / 14 • کٹنگ: 10" or "ٹیبل 1 (18 تا 12)"
  initialValue: string;
}

interface Props {
  isOpen: boolean;
  target: KeypadTargetInfo | null;
  onCommitValue: (navIdx: number, numericValue: string) => void;
  onNavigate: (delta: number, currentCalculatedValue: string) => void;
  onClose: () => void;
}

export const ChakKeypadModal: React.FC<Props> = ({
  isOpen,
  target,
  onCommitValue,
  onNavigate,
  onClose,
}) => {
  const [expression, setExpression] = useState('0');

  // Sync expression whenever target changes (e.g. clicking a cell or pressing ↓ / ↑)
  useEffect(() => {
    if (!isOpen || !target) return;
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

  const appendToken = useCallback((token: string) => {
    setExpression((prev) => {
      const operators = ['+', '-', '×', '÷'];
      if (prev === '0') {
        if (token === '.') return '0.';
        if (operators.includes(token)) return '0' + token;
        if (token === ')') return '0';
        return token;
      }
      const lastChar = prev.slice(-1);
      // Prevent duplicate adjacent operators (except '(')
      if (operators.includes(token) && operators.includes(lastChar)) {
        return prev.slice(0, -1) + token;
      }
      return prev + token;
    });
  }, []);

  const handleBackspace = useCallback(() => {
    setExpression((prev) => {
      if (prev.length <= 1) return '0';
      return prev.slice(0, -1);
    });
  }, []);

  const handleClear = useCallback(() => {
    setExpression('0');
  }, []);

  const handleEquals = useCallback(() => {
    const val = evaluateChakExpression(expression);
    const out =
      val === 0 ? '0' : Number.isInteger(val) ? String(val) : String(Number(val.toFixed(2)));
    setExpression(out);
  }, [expression]);

  const handleQuickAdjust = useCallback(
    (delta: number) => {
      const next = Math.max(0, Number((evaluatedNumber + delta).toFixed(2)));
      const out = next === 0 ? '0' : Number.isInteger(next) ? String(next) : String(next);
      setExpression(out);
    },
    [evaluatedNumber]
  );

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
      } else if (e.key === '(' || e.key === ')') {
        e.preventDefault();
        appendToken(e.key);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-[2px] no-print"
      onClick={onClose}
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-gradient-to-b from-[#0b1320] via-[#0d1624] to-[#070d17] border-t-2 border-[#ffd700] rounded-t-3xl p-3.5 pb-4 text-white shadow-[0_-10px_40px_rgba(0,0,0,0.8)] space-y-2.5 animate-in slide-in-from-bottom-5 duration-200"
      >
        {/* Drag / Top Header Bar */}
        <div className="flex items-start justify-between gap-2">
          {/* Close Button on Left (end in RTL) -> put Title right, Close left */}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#f5c400] text-black flex items-center justify-center shadow shrink-0">
              <Calculator className="w-5 h-5" />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-sm font-bold text-white">چک کیلکولیٹر کی پیڈ</h3>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-black text-xs font-bold shadow-sm">
                  {target.badgeLabel}
                </span>
              </div>
              <div className="inline-flex items-center px-2 py-0.5 rounded-md bg-white/10 text-[11px] text-gray-200 font-medium">
                {target.subtitleLabel}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-gray-200 active:scale-95 transition cursor-pointer shrink-0"
            title="بند کریں"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Display Screen (Formula + Result) */}
        <div className="bg-black/80 border border-[#ffd700]/45 rounded-2xl px-3.5 py-2.5 space-y-1 shadow-inner">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-gray-300 font-medium">حساب / فارمولا:</span>
            <span
              className="font-mono font-bold text-emerald-400 text-sm truncate max-w-[65%]"
              dir="ltr"
            >
              {expression}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-gray-200 font-semibold">
              {target.kind === 'qty' ? 'نتیجہ (تعداد):' : 'نتیجہ (ریٹ):'}
            </span>
            <span className="font-mono font-bold text-2xl text-[#ffd700] tracking-wide" dir="ltr">
              {formattedResult}
            </span>
          </div>
        </div>

        {/* Quick Adjust Strip */}
        <div className="flex items-center justify-between gap-1.5">
          <span className="text-[11px] text-gray-300 font-medium shrink-0">فوری ایڈجسٹ:</span>
          <div className="flex items-center gap-1 overflow-x-auto" dir="ltr">
            {[5, 2, 1].map((n) => (
              <button
                key={`plus-${n}`}
                type="button"
                onClick={() => handleQuickAdjust(n)}
                className="px-2.5 py-1 rounded-full bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 font-mono font-semibold text-xs hover:bg-emerald-900 active:scale-95 cursor-pointer touch-manipulation"
              >
                +{n}
              </button>
            ))}
            {[-1, -2, -4].map((n) => (
              <button
                key={`minus-${n}`}
                type="button"
                onClick={() => handleQuickAdjust(n)}
                className="px-2.5 py-1 rounded-full bg-rose-950/90 border border-rose-500/60 text-rose-300 font-mono font-semibold text-xs hover:bg-rose-900 active:scale-95 cursor-pointer touch-manipulation"
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {/* 4x5 Calculator Grid (dir="ltr" to match screenshot layout) */}
        <div className="grid grid-cols-4 gap-1.5 font-mono" dir="ltr">
          {/* Row 1 */}
          <button
            type="button"
            onClick={() => appendToken('×')}
            className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-bold text-lg shadow cursor-pointer touch-manipulation"
          >
            ×
          </button>
          <button
            type="button"
            onClick={() => appendToken('÷')}
            className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-bold text-lg shadow cursor-pointer touch-manipulation"
          >
            ÷
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 active:scale-95 text-white font-bold text-base flex items-center justify-center shadow cursor-pointer touch-manipulation"
            title="پیچھے مٹائیں"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="py-2.5 rounded-xl bg-red-700 hover:bg-red-600 active:scale-95 text-white font-bold text-base shadow cursor-pointer touch-manipulation"
          >
            C
          </button>

          {/* Row 2 */}
          <button
            type="button"
            onClick={() => appendToken('-')}
            className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-bold text-xl shadow cursor-pointer touch-manipulation"
          >
            -
          </button>
          {['9', '8', '7'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className="py-2.5 rounded-xl bg-[#1a2232] hover:bg-[#242f45] active:scale-95 text-white font-semibold text-lg border border-white/10 shadow cursor-pointer touch-manipulation"
            >
              {d}
            </button>
          ))}

          {/* Row 3 */}
          <button
            type="button"
            onClick={() => appendToken('+')}
            className="py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-bold text-xl shadow cursor-pointer touch-manipulation"
          >
            +
          </button>
          {['6', '5', '4'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className="py-2.5 rounded-xl bg-[#1a2232] hover:bg-[#242f45] active:scale-95 text-white font-semibold text-lg border border-white/10 shadow cursor-pointer touch-manipulation"
            >
              {d}
            </button>
          ))}

          {/* Row 4 */}
          <button
            type="button"
            onClick={handleEquals}
            className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-bold text-xl shadow cursor-pointer touch-manipulation"
          >
            =
          </button>
          {['3', '2', '1'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className="py-2.5 rounded-xl bg-[#1a2232] hover:bg-[#242f45] active:scale-95 text-white font-semibold text-lg border border-white/10 shadow cursor-pointer touch-manipulation"
            >
              {d}
            </button>
          ))}

          {/* Row 5 */}
          {['(', ')', '.', '0'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => appendToken(d)}
              className="py-2.5 rounded-xl bg-[#121927] hover:bg-[#1e293d] active:scale-95 text-white font-semibold text-lg border border-white/10 shadow cursor-pointer touch-manipulation"
            >
              {d}
            </button>
          ))}
        </div>

        {/* Bottom Arrow Switcher & Confirm Row: Left = Previous (↑), Right = Next (↓) */}
        <div className="grid grid-cols-4 gap-1.5 pt-0.5" dir="ltr">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            disabled={isFirst}
            title="محفوظ کر کے اوپر پچھلے خانے میں جائیں"
            className="py-2.5 px-2 rounded-xl bg-[#1c2436] hover:bg-[#28334a] disabled:opacity-35 active:scale-95 text-white border border-white/15 flex items-center justify-center gap-1 cursor-pointer touch-manipulation"
          >
            <ChevronUp className="w-5 h-5 text-[#00ffcc]" />
            <span className="text-[11px] font-semibold">پچھلا</span>
          </button>

          <button
            type="button"
            onClick={commitAndClose}
            className="col-span-2 py-2.5 px-3 rounded-xl bg-[#f5c400] hover:bg-[#ffd629] active:scale-95 text-black font-bold text-sm shadow-lg flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
          >
            <Check className="w-4 h-4 stroke-[2.8]" />
            <span dir="rtl">
              {target.kind === 'qty'
                ? `تعداد درج کریں (${formattedResult})`
                : `ریٹ درج کریں (${formattedResult})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleStep(1)}
            disabled={isLast}
            title="محفوظ کر کے نیچے اگلے خانے میں جائیں"
            className="py-2.5 px-2 rounded-xl bg-[#1c2436] hover:bg-[#28334a] disabled:opacity-35 active:scale-95 text-white border border-white/15 flex items-center justify-center gap-1 cursor-pointer touch-manipulation"
          >
            <ChevronDown className="w-5 h-5 text-[#ffd700]" />
            <span className="text-[11px] font-semibold">اگلا</span>
          </button>
        </div>
      </div>
    </div>
  );
};
