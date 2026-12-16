import {useState} from 'react';
import {ArrowRight, Calculator, Receipt, Wallet} from 'lucide-react';
import {BudgetResult, UserFinanceProfile} from '../types/housing';
import {
  calculateDetailedTransactionCosts,
  formatEok,
  formatMonthlyMan,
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

  const assumedLoanMan =
    dealType === 'buy'
      ? Math.min(budget.maxMortgageLoanMan, Math.round(priceMan * (isFirstTimeBuyer ? 0.8 : 0.7)))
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
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              세금 · 중개보수 · 총필요자금 계산기
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              매매 시 취득세(지방교육세·농특세·생애최초 감면)와 법정 중개보수, 전세 시 보증보험료·이사비까지 합산한 실제 입주 필요 현금을 계산합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onGoToBudget}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap cursor-pointer"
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
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Calculator className="w-4 h-4 text-emerald-600" />
                01. 거래 조건 입력
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => handleLoadBudgetPrice('buy')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    dealType === 'buy'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  매매
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadBudgetPrice('jeonse')}
                  className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                    dealType === 'jeonse'
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  전세
                </button>
              </div>
            </div>

            {/* Price */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  {dealType === 'buy' ? '매매 거래가' : '전세 보증금'}
                </span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatEok(priceMan)}
                </span>
              </div>
              <input
                type="range"
                min={10000}
                max={300000}
                step={1000}
                value={Math.min(300000, Math.max(10000, priceMan))}
                onChange={(e) => setPriceMan(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1000}
                  max={1000000}
                  step={500}
                  value={priceMan}
                  onChange={(e) =>
                    setPriceMan(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="flex-1 px-3 py-1.5 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                />
                <span className="text-xs text-slate-500">만원</span>
              </div>
            </div>

            {dealType === 'buy' && (
              <>
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-700">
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
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {cnt === 3 ? '3주택 이상' : `${cnt}주택`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        생애최초 주택 구입 (12억 이하 최대 200만 감면)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        1주택 취득 시 취득세 산출세액에서 최대 200만원 공제
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isFirstTimeBuyer}
                      onChange={(e) => setIsFirstTimeBuyer(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                    />
                  </label>

                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        전용면적 85㎡ 초과 (농어촌특별세 0.2% 추가)
                      </div>
                      <div className="text-[11px] text-slate-500">
                        국민평형(84㎡) 이하 비과세, 85㎡ 초과 시 0.2% 부과
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={isOver85Sqm}
                      onChange={(e) => setIsOver85Sqm(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600 cursor-pointer"
                    />
                  </label>
                </div>
              </>
            )}

            <label className="block space-y-1 pt-2 border-t border-slate-100">
              <span className="text-xs font-semibold text-slate-700">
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
                className="w-full px-3 py-2 text-xs font-mono-num border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
              />
            </label>
          </section>

          {/* Right Breakdown */}
          <section className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                  <Receipt className="w-4 h-4" />
                  총 세금 · 부대비용 합계
                </div>
                <div className="text-3xl font-bold text-slate-900 tabular-nums">
                  {formatEok(totalOutOfPocketCostMan)}
                </div>
                <p className="text-xs text-slate-500 tabular-nums">
                  법정 부대비 {formatMonthlyMan(costs.totalClosingCostMan)} +
                  이사·예비비 {formatMonthlyMan(extraReserveMan)}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-blue-700">
                  <Wallet className="w-4 h-4" />
                  예상 총 필요 현금 (계약~입주)
                </div>
                <div className="text-3xl font-bold text-slate-900 tabular-nums">
                  {formatEok(totalCashNeededMan)}
                </div>
                <p
                  className={`text-xs font-semibold tabular-nums ${
                    cashGapMan >= 0 ? 'text-emerald-700' : 'text-red-600'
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
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-bold text-slate-900">
                  02. 세목별 상세 산출 내역
                </h2>
              </div>
              <dl className="divide-y divide-slate-100 text-xs">
                {dealType === 'buy' ? (
                  <>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600">
                        취득세 본세
                        {costs.firstTimeReductionMan > 0 && (
                          <span className="ml-1.5 text-emerald-700 font-semibold">
                            (생애최초 -{formatMonthlyMan(costs.firstTimeReductionMan)} 감면 적용)
                          </span>
                        )}
                      </dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatMonthlyMan(costs.acquisitionTaxMan)}
                      </dd>
                    </div>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600">지방교육세 (취득세의 10%)</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatMonthlyMan(costs.localEducationTaxMan)}
                      </dd>
                    </div>
                    <div className="px-6 py-3 flex justify-between">
                      <dt className="text-slate-600">
                        농어촌특별세 (85㎡ 초과 시 0.2%)
                      </dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatMonthlyMan(costs.ruralSpecialTaxMan)}
                      </dd>
                    </div>
                  </>
                ) : (
                  <div className="px-6 py-3 flex justify-between">
                    <dt className="text-slate-600">
                      전세보증금 반환보증료 추정 (HUG 2년 기준)
                    </dt>
                    <dd className="font-semibold text-slate-900 tabular-nums">
                      {formatMonthlyMan(costs.hugInsuranceMan)}
                    </dd>
                  </div>
                )}

                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600">
                    법정 중개보수 상한 (요율 {costs.brokerageRatePct.toFixed(1)}%, VAT 별도)
                  </dt>
                  <dd className="font-semibold text-slate-900 tabular-nums">
                    {formatMonthlyMan(costs.brokerageFeeMan)}
                  </dd>
                </div>
                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600">
                    {dealType === 'buy'
                      ? '법무사 등기 · 채권할인 · 인지세(추정)'
                      : '확정일자 · 인지세 등 부대비용'}
                  </dt>
                  <dd className="font-semibold text-slate-900 tabular-nums">
                    {formatMonthlyMan(costs.legalAndStampMan)}
                  </dd>
                </div>
                <div className="px-6 py-3 flex justify-between">
                  <dt className="text-slate-600">이사 · 인테리어 예비비</dt>
                  <dd className="font-semibold text-slate-900 tabular-nums">
                    {formatMonthlyMan(extraReserveMan)}
                  </dd>
                </div>
                <div className="px-6 py-3.5 bg-slate-50 flex justify-between font-bold text-slate-900">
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
