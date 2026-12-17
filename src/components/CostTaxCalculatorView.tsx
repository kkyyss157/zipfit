import {useState} from 'react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Receipt,
  Wallet,
} from 'lucide-react';
import {BudgetResult, UserFinanceProfile} from '../types/housing';
import {
  calculateDetailedTransactionCosts,
  formatEok,
  formatMonthlyMan,
  getEffectiveLtvPct,
} from '../utils/finance';

interface CostTaxCalculatorViewProps {
  profile: UserFinanceProfile;
  budget: BudgetResult;
  onGoToBudget: () => void;
  onGoToLoan: () => void;
}

export function CostTaxCalculatorView({
  profile,
  budget,
  onGoToBudget,
  onGoToLoan,
}: CostTaxCalculatorViewProps) {
  const [dealType, setDealType] = useState<'buy' | 'jeonse'>('buy');
  const [priceMan, setPriceMan] = useState<number>(() =>
    Math.max(20000, budget.maxBuyPriceMan || 90000)
  );
  const [houseCount, setHouseCount] = useState<1 | 2 | 3>(1);
  const [isFirstTimeBuyer, setIsFirstTimeBuyer] = useState<boolean>(
    profile.isFirstTimeBuyer
  );
  const [isOver85Sqm, setIsOver85Sqm] = useState<boolean>(false);
  const [movingInteriorMan, setMovingInteriorMan] = useState<number>(800);

  const costs = calculateDetailedTransactionCosts({
    dealType,
    priceMan,
    houseCount,
    isFirstTimeBuyer,
    isOver85Sqm,
  });

  const extraReserveMan = Math.max(0, movingInteriorMan);
  const totalOutOfPocketCostMan = costs.totalClosingCostMan + extraReserveMan;

  const buyLtvRatio =
    isFirstTimeBuyer === profile.isFirstTimeBuyer
      ? getEffectiveLtvPct(profile) / 100
      : isFirstTimeBuyer
      ? 0.8
      : 0.7;

  const assumedLoanMan =
    dealType === 'buy'
      ? Math.min(budget.maxMortgageLoanMan, Math.round(priceMan * buyLtvRatio))
      : Math.min(budget.maxJeonseLoanMan, Math.round(priceMan * 0.8));

  const equityNeededMan = Math.max(0, priceMan - assumedLoanMan);
  const totalCashNeededMan = equityNeededMan + totalOutOfPocketCostMan;
  const cashGapMan = profile.cashMan - totalCashNeededMan;

  const handleLoadBudgetPrice = (type: 'buy' | 'jeonse') => {
    setDealType(type);
    setPriceMan(
      type === 'buy'
        ? Math.max(10000, budget.maxBuyPriceMan)
        : Math.max(10000, budget.maxJeonseDepositMan)
    );
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 transition-colors">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              세금 · 중개보수 · 총필요자금 계산기
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              매매 시 취득세(지방교육세·농특세·생애최초 감면)와 법정 중개보수, 전세 시 보증보험료·이사비까지 합산한 실제 입주 필요 현금을 계산합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToBudget}
              className="px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              예산·DSR 계산기
            </button>
            <button
              type="button"
              onClick={onGoToLoan}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              대출·이자 계산기
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Inputs */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Calculator className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                거래 조건 입력
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => handleLoadBudgetPrice('buy')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    dealType === 'buy'
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  매매
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadBudgetPrice('jeonse')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    dealType === 'jeonse'
                      ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  전세
                </button>
              </div>
            </div>

            {/* Price */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  {dealType === 'buy' ? '매매 거래가' : '전세 보증금'}
                </span>
                <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                  {formatEok(priceMan)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="거래 금액 1,000만원 내리기"
                  onClick={() =>
                    setPriceMan((prev) => Math.max(0, prev - 1000))
                  }
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 focus-within:border-emerald-600 dark:focus-within:border-emerald-400">
                  <input
                    type="number"
                    aria-label="거래 금액 직접 입력(만원)"
                    min={0}
                    max={1000000}
                    step={1000}
                    value={priceMan}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const clamped = Number.isFinite(raw)
                        ? Math.min(1000000, Math.max(0, Math.round(raw)))
                        : 0;
                      setPriceMan(clamped);
                    }}
                    className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    만원
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="거래 금액 1,000만원 올리기"
                  onClick={() =>
                    setPriceMan((prev) => Math.min(1000000, prev + 1000))
                  }
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="range"
                min={0}
                max={300000}
                step={1000}
                value={Math.min(300000, Math.max(0, priceMan))}
                onChange={(e) => setPriceMan(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                <span>0원</span>
                <span>15억</span>
                <span>30억</span>
              </div>
            </div>

            {dealType === 'buy' && (
              <>
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    취득 후 보유 주택 수
                  </span>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    {([1, 2, 3] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setHouseCount(cnt)}
                        className={`py-2 rounded-lg border font-semibold cursor-pointer ${
                          houseCount === cnt
                            ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {cnt === 3 ? '3주택 이상' : `${cnt}주택`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        생애최초 주택 구입 (12억 이하 최대 200만 감면)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        1주택 취득 시 취득세 산출세액에서 최대 200만원 공제
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isFirstTimeBuyer}
                      onChange={(e) => setIsFirstTimeBuyer(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        전용면적 85㎡ 초과 (농어촌특별세 0.2% 추가)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        국민평형(84㎡) 이하 비과세, 85㎡ 초과 시 0.2% 부과
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isOver85Sqm}
                      onChange={(e) => setIsOver85Sqm(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-emerald-600 cursor-pointer"
                    />
                  </label>
                </div>
              </>
            )}

            <label className="block space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                이사 · 도배 · 인테리어 예비비 (만원)
              </span>
              <input
                type="number"
                min={0}
                max={30000}
                step={50}
                value={movingInteriorMan}
                onChange={(e) =>
                  setMovingInteriorMan(Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-400"
              />
            </label>
          </section>

          {/* Right Breakdown */}
          <section className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  <Receipt className="w-4 h-4" />
                  총 세금 · 부대비용 합계
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatEok(totalOutOfPocketCostMan)}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  법정 부대비 {formatMonthlyMan(costs.totalClosingCostMan)} +
                  이사·예비비 {formatMonthlyMan(extraReserveMan)}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-400">
                  <Wallet className="w-4 h-4" />
                  예상 총 필요 현금 (계약~입주)
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatEok(totalCashNeededMan)}
                </div>
                <p
                  className={`text-xs font-semibold tabular-nums ${
                    cashGapMan >= 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  보유 현금({formatEok(profile.cashMan)}) 대비{' '}
                  {cashGapMan >= 0
                    ? `${formatEok(cashGapMan)} 여유`
                    : `${formatEok(Math.abs(cashGapMan))} 부족`}
                </p>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <ClipboardList className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  세목별 상세 산출 내역
                </h2>
              </div>
              <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {dealType === 'buy' ? (
                  <>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600 dark:text-slate-400">
                        취득세 본세
                        {costs.firstTimeReductionMan > 0 && (
                          <span className="ml-1.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                            (생애최초 -{formatMonthlyMan(costs.firstTimeReductionMan)} 감면 적용)
                          </span>
                        )}
                      </dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMonthlyMan(costs.acquisitionTaxMan)}
                      </dd>
                    </div>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600 dark:text-slate-400">지방교육세 (취득세의 10%)</dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMonthlyMan(costs.localEducationTaxMan)}
                      </dd>
                    </div>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600 dark:text-slate-400">
                        농어촌특별세 (85㎡ 초과 시 0.2%)
                      </dt>
                      <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                        {formatMonthlyMan(costs.ruralSpecialTaxMan)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div className="px-6 py-3 flex justify-between">
                    <dt className="text-slate-600 dark:text-slate-400">
                      전세보증금 반환보증료 추정 (HUG 2년 기준)
                    </dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatMonthlyMan(costs.hugInsuranceMan)}
                    </dd>
                  </div>
                )}

                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">
                    법정 중개보수 상한 (요율 {costs.brokerageRatePct.toFixed(1)}%, VAT 별도)
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatMonthlyMan(costs.brokerageFeeMan)}
                  </dd>
                </div>
                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">
                    {dealType === 'buy'
                      ? '법무사 등기 · 채권할인 · 인지세(추정)'
                      : '확정일자 · 인지세 등 부대비용'}
                  </dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatMonthlyMan(costs.legalAndStampMan)}
                  </dd>
                </div>
                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-400">이사 · 인테리어 예비비</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatMonthlyMan(extraReserveMan)}
                  </dd>
                </div>
                <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-800/70 flex justify-between font-bold text-slate-900 dark:text-slate-100">
                  <dt>예상 최대 대출 ({formatEok(assumedLoanMan)}) 제외 자기자본</dt>
                  <dd className="tabular-nums">{formatEok(equityNeededMan)}</dd>
                </div>
              </dl>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
