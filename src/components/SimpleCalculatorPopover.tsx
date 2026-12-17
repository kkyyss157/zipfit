import {useCallback, useEffect, useState} from 'react';
import {Calculator, Delete, History, X} from 'lucide-react';

interface SimpleCalculatorPopoverProps {
  open: boolean;
  onClose: () => void;
}

type Operator = '+' | '-' | '×' | '÷';

interface HistoryItem {
  expression: string;
  result: string;
}

function formatNumberDisplay(valStr: string): string {
  if (valStr === '오류' || valStr === '0으로 나눌 수 없음') return valStr;
  if (valStr.endsWith('.')) {
    const intPart = valStr.slice(0, -1);
    const num = Number(intPart);
    if (!Number.isFinite(num)) return valStr;
    return `${num.toLocaleString('ko-KR')}.`;
  }
  const [intPart, decPart] = valStr.split('.');
  const num = Number(intPart);
  if (!Number.isFinite(num)) return valStr;
  const formattedInt =
    intPart === '-0' ? '-0' : num.toLocaleString('ko-KR');
  return decPart !== undefined ? `${formattedInt}.${decPart}` : formattedInt;
}

function toCleanResultString(n: number): string {
  if (!Number.isFinite(n)) return '오류';
  const rounded = Number(n.toPrecision(12));
  return String(rounded);
}

export function SimpleCalculatorPopover({
  open,
  onClose,
}: SimpleCalculatorPopoverProps) {
  const [display, setDisplay] = useState('0');
  const [storedValue, setStoredValue] = useState<number | null>(null);
  const [pendingOp, setPendingOp] = useState<Operator | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [expression, setExpression] = useState('');
  const [memory, setMemory] = useState<number | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const compute = (a: number, b: number, op: Operator): number | 'div0' => {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '×') return a * b;
    if (b === 0) return 'div0';
    return a / b;
  };

  const inputDigit = useCallback(
    (digit: string) => {
      if (display === '0으로 나눌 수 없음' || display === '오류') {
        setDisplay(digit);
        setWaitingForOperand(false);
        setExpression('');
        return;
      }
      if (waitingForOperand) {
        setDisplay(digit);
        setWaitingForOperand(false);
      } else {
        if (display.replace(/[-.]/g, '').length >= 14) return;
        setDisplay(display === '0' ? digit : display + digit);
      }
    },
    [display, waitingForOperand]
  );

  const inputDot = useCallback(() => {
    if (display === '0으로 나눌 수 없음' || display === '오류') {
      setDisplay('0.');
      setWaitingForOperand(false);
      return;
    }
    if (waitingForOperand) {
      setDisplay('0.');
      setWaitingForOperand(false);
      return;
    }
    if (!display.includes('.')) {
      setDisplay(`${display}.`);
    }
  }, [display, waitingForOperand]);

  const clearAll = useCallback(() => {
    setDisplay('0');
    setStoredValue(null);
    setPendingOp(null);
    setWaitingForOperand(false);
    setExpression('');
  }, []);

  const clearEntry = useCallback(() => {
    setDisplay('0');
    setWaitingForOperand(false);
  }, []);

  const backspace = useCallback(() => {
    if (waitingForOperand || display === '0으로 나눌 수 없음' || display === '오류') {
      setDisplay('0');
      setWaitingForOperand(false);
      return;
    }
    if (display.length <= 1 || (display.length === 2 && display.startsWith('-'))) {
      setDisplay('0');
    } else {
      setDisplay(display.slice(0, -1));
    }
  }, [display, waitingForOperand]);

  const handleOperator = useCallback(
    (nextOp: Operator) => {
      const current = Number(display);
      if (!Number.isFinite(current)) return;

      if (storedValue !== null && pendingOp && !waitingForOperand) {
        const res = compute(storedValue, current, pendingOp);
        if (res === 'div0') {
          setDisplay('0으로 나눌 수 없음');
          setStoredValue(null);
          setPendingOp(null);
          setExpression('');
          return;
        }
        const resStr = toCleanResultString(res);
        setDisplay(resStr);
        setStoredValue(res);
        setExpression(`${formatNumberDisplay(resStr)} ${nextOp}`);
      } else {
        setStoredValue(current);
        setExpression(`${formatNumberDisplay(display)} ${nextOp}`);
      }
      setPendingOp(nextOp);
      setWaitingForOperand(true);
    },
    [display, pendingOp, storedValue, waitingForOperand]
  );

  const handleEquals = useCallback(() => {
    const current = Number(display);
    if (!Number.isFinite(current)) return;
    if (storedValue === null || !pendingOp) {
      setExpression(`${formatNumberDisplay(display)} =`);
      setWaitingForOperand(true);
      return;
    }
    const res = compute(storedValue, current, pendingOp);
    const exprText = `${formatNumberDisplay(String(storedValue))} ${pendingOp} ${formatNumberDisplay(display)} =`;
    if (res === 'div0') {
      setDisplay('0으로 나눌 수 없음');
      setStoredValue(null);
      setPendingOp(null);
      setExpression(exprText);
      return;
    }
    const resStr = toCleanResultString(res);
    setDisplay(resStr);
    setExpression(exprText);
    setHistory((prev) =>
      [{expression: exprText, result: formatNumberDisplay(resStr)}, ...prev].slice(0, 15)
    );
    setStoredValue(null);
    setPendingOp(null);
    setWaitingForOperand(true);
  }, [display, pendingOp, storedValue]);

  const applyUnary = (fn: 'percent' | 'inv' | 'sq' | 'sqrt' | 'neg') => {
    const current = Number(display);
    if (!Number.isFinite(current)) return;

    if (fn === 'neg') {
      if (current === 0) return;
      setDisplay(display.startsWith('-') ? display.slice(1) : `-${display}`);
      return;
    }
    if (fn === 'percent') {
      const base = storedValue !== null ? (storedValue * current) / 100 : current / 100;
      setDisplay(toCleanResultString(base));
      setWaitingForOperand(true);
      return;
    }
    if (fn === 'inv') {
      if (current === 0) {
        setDisplay('0으로 나눌 수 없음');
        return;
      }
      const resStr = toCleanResultString(1 / current);
      setExpression(`1/(${formatNumberDisplay(display)})`);
      setDisplay(resStr);
      setWaitingForOperand(true);
      return;
    }
    if (fn === 'sq') {
      const resStr = toCleanResultString(current * current);
      setExpression(`sqr(${formatNumberDisplay(display)})`);
      setDisplay(resStr);
      setWaitingForOperand(true);
      return;
    }
    if (fn === 'sqrt') {
      if (current < 0) {
        setDisplay('오류');
        return;
      }
      const resStr = toCleanResultString(Math.sqrt(current));
      setExpression(`√(${formatNumberDisplay(display)})`);
      setDisplay(resStr);
      setWaitingForOperand(true);
    }
  };

  // Keyboard support while popover is open
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        inputDigit(e.key);
      } else if (e.key === '.') {
        e.preventDefault();
        inputDot();
      } else if (e.key === '+') {
        e.preventDefault();
        handleOperator('+');
      } else if (e.key === '-') {
        e.preventDefault();
        handleOperator('-');
      } else if (e.key === '*') {
        e.preventDefault();
        handleOperator('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleOperator('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, inputDigit, inputDot, handleOperator, handleEquals, backspace, onClose]);

  if (!open) return null;

  const currentNum = Number(display);
  const formattedDisplay = formatNumberDisplay(display);

  return (
    <div
      role="dialog"
      aria-label="간편 표준 계산기"
      className="fixed top-28 right-4 z-50 w-[320px] bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden select-none"
    >
      {/* Window Title Bar */}
      <div className="px-3 py-2 bg-slate-100 dark:bg-slate-900 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Calculator className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
          <span>계산기</span>
          <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 ml-1">
            표준
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            title="계산 기록"
            className={`p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer ${
              showHistory
                ? 'bg-slate-200 dark:bg-slate-800 text-blue-700 dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <History className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="계산기 닫기"
            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-950/60 hover:text-red-600 dark:hover:text-red-400 text-slate-600 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Display */}
      <div className="px-4 pt-3 pb-2 bg-slate-100 dark:bg-slate-900 text-right">
        <div className="h-4 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
          {expression || '\u00A0'}
        </div>
        <div
          className={`font-semibold text-slate-900 dark:text-slate-50 tabular-nums truncate mt-1 ${
            formattedDisplay.length > 13
              ? 'text-2xl'
              : formattedDisplay.length > 10
              ? 'text-3xl'
              : 'text-4xl'
          }`}
        >
          {formattedDisplay}
        </div>
      </div>

      {/* Memory Bar */}
      <div className="grid grid-cols-5 gap-1 px-2 pb-1.5 text-[11px] font-medium">
        <button
          type="button"
          disabled={memory === null}
          onClick={() => setMemory(null)}
          className="py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-slate-700 dark:text-slate-300 cursor-pointer"
        >
          MC
        </button>
        <button
          type="button"
          disabled={memory === null}
          onClick={() => {
            if (memory !== null) {
              setDisplay(toCleanResultString(memory));
              setWaitingForOperand(true);
            }
          }}
          className="py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-600 text-slate-700 dark:text-slate-300 cursor-pointer"
        >
          MR
        </button>
        <button
          type="button"
          onClick={() => {
            if (Number.isFinite(currentNum)) {
              setMemory((m) => (m ?? 0) + currentNum);
              setWaitingForOperand(true);
            }
          }}
          className="py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          M+
        </button>
        <button
          type="button"
          onClick={() => {
            if (Number.isFinite(currentNum)) {
              setMemory((m) => (m ?? 0) - currentNum);
              setWaitingForOperand(true);
            }
          }}
          className="py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          M-
        </button>
        <button
          type="button"
          onClick={() => {
            if (Number.isFinite(currentNum)) {
              setMemory(currentNum);
              setWaitingForOperand(true);
            }
          }}
          className="py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          MS
        </button>
      </div>

      {/* History Drawer or Keypad */}
      {showHistory ? (
        <div className="h-[286px] bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 p-3 overflow-y-auto space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 pb-1 border-b border-slate-100 dark:border-slate-800">
            <span>최근 계산 기록</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
              >
                기록 지우기
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-400 dark:text-slate-500">
              아직 기록이 없습니다
            </div>
          ) : (
            history.map((h, idx) => (
              <button
                key={`${h.expression}-${idx}`}
                type="button"
                onClick={() => {
                  setDisplay(h.result.replace(/,/g, ''));
                  setShowHistory(false);
                  setWaitingForOperand(true);
                }}
                className="w-full text-right p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {h.expression}
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {h.result}
                </div>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-1 p-1.5 bg-slate-100 dark:bg-slate-900">
          {/* Row 1 */}
          <button
            type="button"
            onClick={() => applyUnary('percent')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-sm text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            %
          </button>
          <button
            type="button"
            onClick={clearEntry}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            CE
          </button>
          <button
            type="button"
            onClick={clearAll}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            C
          </button>
          <button
            type="button"
            onClick={backspace}
            aria-label="지우기"
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <Delete className="w-4 h-4" />
          </button>

          {/* Row 2 */}
          <button
            type="button"
            onClick={() => applyUnary('inv')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            1/x
          </button>
          <button
            type="button"
            onClick={() => applyUnary('sq')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            x²
          </button>
          <button
            type="button"
            onClick={() => applyUnary('sqrt')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            ²√x
          </button>
          <button
            type="button"
            onClick={() => handleOperator('÷')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            ÷
          </button>

          {/* Row 3 */}
          {['7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => inputDigit(d)}
              className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('×')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            ×
          </button>

          {/* Row 4 */}
          {['4', '5', '6'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => inputDigit(d)}
              className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('-')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            −
          </button>

          {/* Row 5 */}
          {['1', '2', '3'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => inputDigit(d)}
              className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleOperator('+')}
            className="h-11 rounded-md bg-slate-50 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            +
          </button>

          {/* Row 6 */}
          <button
            type="button"
            onClick={() => applyUnary('neg')}
            className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            +/−
          </button>
          <button
            type="button"
            onClick={() => inputDigit('0')}
            className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base font-semibold text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={inputDot}
            className="h-11 rounded-md bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 text-base font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
          >
            .
          </button>
          <button
            type="button"
            onClick={handleEquals}
            className="h-11 rounded-md bg-blue-700 dark:bg-blue-600 hover:bg-blue-800 dark:hover:bg-blue-500 text-base font-bold text-white cursor-pointer"
          >
            =
          </button>
        </div>
      )}
    </div>
  );
}
