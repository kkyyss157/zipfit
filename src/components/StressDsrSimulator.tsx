import {Check, ShieldAlert, TrendingDown} from 'lucide-react';
import {
  StressDsrRateType,
  StressDsrRegion,
  StressDsrStage,
  UserFinanceProfile,
} from '../types/housing';
import {
  formatEok,
  formatMonthlyMan,
  simulateStressDsrStages,
} from '../utils/finance';

interface StressDsrSimulatorProps {
  profile: UserFinanceProfile;
  onChangeProfile: (next: UserFinanceProfile) => void;
}

export function StressDsrSimulator({
  profile,
  onChangeProfile,
}: StressDsrSimulatorProps) {
  const region: StressDsrRegion = profile.stressDsrRegion ?? 'metro';
  const rateType: StressDsrRateType = profile.stressDsrRateType ?? 'variable';
  const activeStage: StressDsrStage = !profile.applyStressDsr
    ? 'none'
    : profile.stressDsrStage ?? 'stage2';

  const stages = simulateStressDsrStages(profile, region, rateType);
  const maxLoanBaseline = Math.max(1, stages[0]?.maxMortgageLoanMan ?? 1);

  const handleSetRegion = (nextRegion: StressDsrRegion) => {
    onChangeProfile({
      ...profile,
      stressDsrRegion: nextRegion,
    });
  };

  const handleSetRateType = (nextType: StressDsrRateType) => {
    onChangeProfile({
      ...profile,
      stressDsrRateType: nextType,
    });
  };

  const handleSelectStage = (stage: StressDsrStage) => {
    onChangeProfile({
      ...profile,
      applyStressDsr: stage !== 'none',
      stressDsrStage: stage,
      stressDsrRegion: region,
      stressDsrRateType: rateType,
    });
  };

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
            <TrendingDown className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            02-1. 스트레스 DSR 단계별 대출 한도 · 월 상환액 실시간 시뮬레이터
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            동일한 소득·현금 조건에서 스트레스 DSR 단계(미적용 → 1단계 → 2단계 → 3단계)와 금리 유형에 따라 주담대 한도와 월 상환액이 얼마나 줄어드는지 실시간 비교합니다.
          </p>
        </div>

        {/* Region & Rate Type Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="스트레스 DSR 지역 구분"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs"
          >
            {(
              [
                {id: 'metro', label: '수도권'},
                {id: 'non_metro', label: '비수도권'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSetRegion(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  region === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="대출 금리 유형"
            className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs"
          >
            {(
              [
                {id: 'variable', label: '변동형 (100%)'},
                {id: 'mixed', label: '혼합형 (60%)'},
                {id: 'periodic', label: '주기형 (30%)'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSetRateType(opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                  rateType === opt.id
                    ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stage Comparison Cards */}
      <div className="p-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {stages.map((item) => {
          const isCurrent = activeStage === item.stage;
          const barWidthPct = Math.max(
            6,
            Math.round((item.maxMortgageLoanMan / maxLoanBaseline) * 100)
          );

          return (
            <div
              key={item.stage}
              className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                isCurrent
                  ? 'border-blue-600 dark:border-blue-500 bg-blue-50/40 dark:bg-blue-950/40 ring-1 ring-blue-600/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-mono-num font-bold rounded shrink-0 ${
                      item.addRatePct === 0
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        : 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    +{item.addRatePct.toFixed(2)}%p
                  </span>
                </div>

                <div className="pt-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    주담대 최대 한도 (산정금리 {item.dsrEvaluationRatePct.toFixed(2)}%)
                  </div>
                  <div className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                    {formatEok(item.maxMortgageLoanMan)}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isCurrent ? 'bg-blue-600 dark:bg-blue-500' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                      style={{width: `${barWidthPct}%`}}
                    />
                  </div>
                  <div className="text-[11px] mt-1 tabular-nums">
                    {item.loanReductionMan > 0 ? (
                      <span className="font-semibold text-red-600 dark:text-red-400">
                        미적용 대비 -{formatEok(item.loanReductionMan)} 감소
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">기준 한도 (감소 없음)</span>
                    )}
                  </div>
                </div>

                <dl className="space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">매매 가능 최대가</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatEok(item.maxBuyPriceMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">약정금리 월 상환액</dt>
                    <dd className="font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                      {formatMonthlyMan(item.monthlyPaymentMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px] pl-1.5">
                    <dt className="text-slate-500 dark:text-slate-400">└ 첫 달 이자 / 원금</dt>
                    <dd className="text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatMonthlyMan(item.firstMonthInterestMan)} /{' '}
                      {formatMonthlyMan(item.firstMonthPrincipalMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <dt className="text-slate-500 dark:text-slate-400">가산금리 현실화 시</dt>
                    <dd className="font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      월 {formatMonthlyMan(item.stressedMonthlyPaymentMan)}
                    </dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => handleSelectStage(item.stage)}
                className={`w-full py-2 text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {isCurrent && <Check className="w-3.5 h-3.5" />}
                {isCurrent ? '현재 예산에 적용 중' : '이 단계로 적용'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>
          스트레스 DSR은 한도 산정 시에만 미래 금리 변동 위험(가산금리)을 더해 대출 원금을 제한하며, 실제 첫 달 원리금 납입은 계약 금리(연{' '}
          <strong className="text-slate-800 dark:text-slate-200">
            {profile.mortgageRate.toFixed(2)}%
          </strong>
          ) 기준으로 계산됩니다. 혼합형(60%)·주기형(30%)을 선택하면 한도 감소폭을 줄일 수 있습니다.
        </span>
      </div>
    </section>
  );
}
