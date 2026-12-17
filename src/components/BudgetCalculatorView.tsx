import {
  ArrowRight,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import {BudgetResult, UserFinanceProfile} from '../types/housing';
import {
  evaluateBankRatesForLoans,
  formatEok,
  formatMonthlyMan,
  getEffectiveLtvPct,
  getStressDsrAddRatePct,
} from '../utils/finance';
import {
  BANK_RATE_DISCLAIMER,
  BANK_RATE_PRESETS,
  findBankPresetById,
} from '../data/bankRates';
import {StressDsrSimulator} from './StressDsrSimulator';

interface BudgetCalculatorViewProps {
  profile: UserFinanceProfile;
  budget: BudgetResult;
  onChangeProfile: (next: UserFinanceProfile) => void;
  onResetProfile: () => void;
  onApplyToMap: () => void;
}

export function BudgetCalculatorView({
  profile,
  budget,
  onChangeProfile,
  onResetProfile,
  onApplyToMap,
}: BudgetCalculatorViewProps) {
  const effectiveLtvPct = getEffectiveLtvPct(profile);

  const update = <K extends keyof UserFinanceProfile>(
    key: K,
    val: UserFinanceProfile[K]
  ) => {
    onChangeProfile({...profile, [key]: val});
  };

  const handleSelectBank = (bankId: string) => {
    if (bankId === 'custom') {
      onChangeProfile({...profile, selectedBankId: 'custom'});
      return;
    }
    const preset = findBankPresetById(bankId);
    if (!preset) return;
    onChangeProfile({
      ...profile,
      selectedBankId: preset.id,
      mortgageRate: preset.mortgageRate,
      jeonseRate: preset.jeonseRate,
    });
  };

  const activeBank = findBankPresetById(profile.selectedBankId);
  const bankSimulations = evaluateBankRatesForLoans(
    budget.maxMortgageLoanMan,
    budget.maxJeonseLoanMan,
    profile.loanYears
  );

  const monthlyIncomeMan = Math.round(profile.annualIncomeMan / 12);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 transition-colors">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              예산·DSR 매매 및 전세 한도 계산기
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              보유 현금과 연소득, 기존 대출을 바탕으로 DSR 40%와 취득세·중개보수까지 반영한 현실적인 매매·전세 가용 예산을 산출합니다.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onResetProfile}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              기본값 복원
            </button>
            <button
              type="button"
              onClick={onApplyToMap}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              이 조건으로 지도 탐색
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Inputs Panel */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                내 자금·소득 조건 입력
              </div>
              <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  DSR
                </span>
                <input
                  type="number"
                  aria-label="DSR 기준 비율(%)"
                  min={0}
                  max={100}
                  step={1}
                  value={profile.dsrLimitPct ?? 40}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    const clamped = Number.isFinite(raw)
                      ? Math.min(100, Math.max(0, Math.round(raw)))
                      : 0;
                    update('dsrLimitPct', clamped);
                  }}
                  className="w-10 text-right text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  %
                </span>
                <div className="flex flex-col border-l border-slate-200 dark:border-slate-700 pl-1 ml-0.5">
                  <button
                    type="button"
                    aria-label="DSR 비율 올리기"
                    onClick={() =>
                      update(
                        'dsrLimitPct',
                        Math.min(100, (profile.dsrLimitPct ?? 40) + 1)
                      )
                    }
                    className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="DSR 비율 내리기"
                    onClick={() =>
                      update(
                        'dsrLimitPct',
                        Math.max(0, (profile.dsrLimitPct ?? 40) - 1)
                      )
                    }
                    className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {/* Cash (0원 ~ 15억) */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    보유 현금 (자기자본)
                  </span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    {formatEok(profile.cashMan)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="보유 현금 1,000만원 내리기"
                    onClick={() =>
                      update('cashMan', Math.max(0, profile.cashMan - 1000))
                    }
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-400">
                    <input
                      type="number"
                      aria-label="보유 현금 직접 입력(만원)"
                      min={0}
                      max={150000}
                      step={1000}
                      value={profile.cashMan}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const clamped = Number.isFinite(raw)
                          ? Math.min(150000, Math.max(0, Math.round(raw)))
                          : 0;
                        update('cashMan', clamped);
                      }}
                      className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      만원
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="보유 현금 1,000만원 올리기"
                    onClick={() =>
                      update(
                        'cashMan',
                        Math.min(150000, profile.cashMan + 1000)
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150000}
                  step={1000}
                  value={Math.min(150000, Math.max(0, profile.cashMan))}
                  onChange={(e) => update('cashMan', Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  <span>0원</span>
                  <span>5억</span>
                  <span>15억</span>
                </div>
              </div>

              {/* Annual Income (0원 ~ 10억) */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    부부 합산 세전 연소득
                  </span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    {formatEok(profile.annualIncomeMan)} (월{' '}
                    {formatMonthlyMan(monthlyIncomeMan)})
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="부부 합산 연소득 500만원 내리기"
                    onClick={() =>
                      update(
                        'annualIncomeMan',
                        Math.max(0, profile.annualIncomeMan - 500)
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-400">
                    <input
                      type="number"
                      aria-label="부부 합산 연소득 직접 입력(만원)"
                      min={0}
                      max={100000}
                      step={500}
                      value={profile.annualIncomeMan}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const clamped = Number.isFinite(raw)
                          ? Math.min(100000, Math.max(0, Math.round(raw)))
                          : 0;
                        update('annualIncomeMan', clamped);
                      }}
                      className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                      만원
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="부부 합산 연소득 500만원 올리기"
                    onClick={() =>
                      update(
                        'annualIncomeMan',
                        Math.min(100000, profile.annualIncomeMan + 500)
                      )
                    }
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100000}
                  step={500}
                  value={Math.min(100000, Math.max(0, profile.annualIncomeMan))}
                  onChange={(e) =>
                    update('annualIncomeMan', Number(e.target.value))
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                  <span>0원</span>
                  <span>5억</span>
                  <span>10억</span>
                </div>
              </div>

              {/* Existing Debt */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    기존 대출 월 상환액 (만원)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={5}
                    value={profile.existingDebtMonthlyMan}
                    onChange={(e) =>
                      update(
                        'existingDebtMonthlyMan',
                        Math.max(0, Number(e.target.value) || 0)
                      )
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    주담대 만기 (년)
                  </span>
                  <select
                    value={profile.loanYears}
                    onChange={(e) =>
                      update('loanYears', Number(e.target.value))
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  >
                    <option value={20}>20년</option>
                    <option value={30}>30년</option>
                    <option value={40}>40년</option>
                  </select>
                </label>
              </div>

              {/* Bank Preset Selector */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    은행별 참고 금리 선택
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {activeBank ? activeBank.shortName : '직접 입력'}
                  </span>
                </div>
                <p className="text-[clamp(8px,2.2vw,11px)] tracking-[-0.03em] whitespace-nowrap text-center text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 rounded-md px-1.5 sm:px-2.5 py-1.5 leading-snug">
                  {BANK_RATE_DISCLAIMER}
                </p>
                <select
                  aria-label="은행별 참고 금리 선택"
                  value={activeBank ? activeBank.id : 'custom'}
                  onChange={(e) => handleSelectBank(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer"
                >
                  <option value="custom">
                    직접 입력 (주담대 {profile.mortgageRate}% · 전세 {profile.jeonseRate}%)
                  </option>
                  {BANK_RATE_PRESETS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} — 주담대 {b.mortgageRate.toFixed(2)}% · 전세{' '}
                      {b.jeonseRate.toFixed(2)}%
                    </option>
                  ))}
                </select>
              </div>

              {/* Rates */}
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    매매 주담대 금리 (%)
                  </span>
                  <input
                    type="number"
                    min={1.5}
                    max={8}
                    step={0.05}
                    value={profile.mortgageRate}
                    onChange={(e) =>
                      onChangeProfile({
                        ...profile,
                        selectedBankId: 'custom',
                        mortgageRate: Math.max(1, Number(e.target.value) || 4.35),
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    전세대출 금리 (%)
                  </span>
                  <input
                    type="number"
                    min={1.5}
                    max={8}
                    step={0.05}
                    value={profile.jeonseRate}
                    onChange={(e) =>
                      onChangeProfile({
                        ...profile,
                        selectedBankId: 'custom',
                        jeonseRate: Math.max(1, Number(e.target.value) || 4.25),
                      })
                    }
                    className="w-full px-3 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>
              </div>

              {/* Toggles */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                    <input
                      type="checkbox"
                      checked={profile.isFirstTimeBuyer}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        onChangeProfile({
                          ...profile,
                          isFirstTimeBuyer: checked,
                          ltvLimitPct: checked ? 80 : 70,
                        });
                      }}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        생애최초 주택 구입자
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        LTV {effectiveLtvPct}% 적용 및 취득세 최대 200만원 감면
                      </div>
                    </div>
                  </label>

                  <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 shrink-0">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      LTV
                    </span>
                    <input
                      type="number"
                      aria-label="LTV 기준 비율(%)"
                      min={0}
                      max={100}
                      step={1}
                      value={effectiveLtvPct}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const clamped = Number.isFinite(raw)
                          ? Math.min(100, Math.max(0, Math.round(raw)))
                          : 0;
                        update('ltvLimitPct', clamped);
                      }}
                      className="w-10 text-right text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      %
                    </span>
                    <div className="flex flex-col border-l border-slate-200 dark:border-slate-700 pl-1 ml-0.5">
                      <button
                        type="button"
                        aria-label="LTV 비율 올리기"
                        onClick={() =>
                          update('ltvLimitPct', Math.min(100, effectiveLtvPct + 1))
                        }
                        className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                      >
                        <ChevronUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="LTV 비율 내리기"
                        onClick={() =>
                          update('ltvLimitPct', Math.max(0, effectiveLtvPct - 1))
                        }
                        className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                <label className="flex items-center justify-between cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      스트레스 DSR 금리 가산 (+
                      {getStressDsrAddRatePct(profile).toFixed(2)}%p)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      주담대 한도 산정 시 단계별 스트레스 금리 반영
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={
                      profile.applyStressDsr &&
                      profile.stressDsrStage !== 'none'
                    }
                    onChange={(e) =>
                      onChangeProfile({
                        ...profile,
                        applyStressDsr: e.target.checked,
                        stressDsrStage: e.target.checked
                          ? profile.stressDsrStage &&
                            profile.stressDsrStage !== 'none'
                            ? profile.stressDsrStage
                            : 'stage2'
                          : 'none',
                      })
                    }
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Results Panel */}
          <section className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Max Buy Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                    매매 최대 가용 예산
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    LTV {effectiveLtvPct}% · DSR {profile.dsrLimitPct ?? 40}%
                  </span>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatEok(budget.maxBuyPriceMan)}
                </div>
                <dl className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">예상 주담대 한도</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatEok(budget.maxMortgageLoanMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">취득세·중개보수 예비비</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatEok(budget.estimatedBuyClosingCostMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <dt className="font-semibold text-slate-700 dark:text-slate-300">
                      월 대출 원리금 (연 {profile.mortgageRate.toFixed(2)}%)
                    </dt>
                    <dd className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      {formatMonthlyMan(budget.maxBuyMonthlyPaymentMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px] pl-2">
                    <dt className="text-slate-500 dark:text-slate-400">├ 첫 달 이자 납입</dt>
                    <dd className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                      {formatMonthlyMan(budget.maxBuyFirstMonthInterestMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px] pl-2">
                    <dt className="text-slate-500 dark:text-slate-400">└ 첫 달 원금 상환</dt>
                    <dd className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatMonthlyMan(budget.maxBuyFirstMonthPrincipalMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px] pt-1 border-t border-slate-100 dark:border-slate-800">
                    <dt className="text-slate-500 dark:text-slate-400">
                      첫해 연 이자 / {profile.loanYears}년 총 이자
                    </dt>
                    <dd className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatEok(budget.maxBuyYearlyInterestMan)} /{' '}
                      {formatEok(budget.maxBuyTotalInterestMan, true)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Max Jeonse Card */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    전세 최대 가용 보증금
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    보증금 80% 이내
                  </span>
                </div>
                <div className="text-3xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatEok(budget.maxJeonseDepositMan)}
                </div>
                <dl className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">예상 전세대출 한도</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatEok(budget.maxJeonseLoanMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500 dark:text-slate-400">투입 자기자본</dt>
                    <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                      {formatEok(
                        Math.min(profile.cashMan, budget.maxJeonseDepositMan)
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                    <dt className="font-semibold text-slate-700 dark:text-slate-300">
                      월 이자 납입 (연 {profile.jeonseRate.toFixed(2)}%)
                    </dt>
                    <dd className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatMonthlyMan(budget.maxJeonseMonthlyInterestMan)}
                    </dd>
                  </div>
                  <div className="flex justify-between text-[11px] pl-2">
                    <dt className="text-slate-500 dark:text-slate-400">└ 연간 이자 납입 총액</dt>
                    <dd className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {formatEok(budget.maxJeonseYearlyInterestMan)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* DSR Capacity Summary */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                DSR {profile.dsrLimitPct ?? 40}% 기준 월 상환 여력 및 현금흐름 가이드
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">월 가용 상환 한도</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                    {formatMonthlyMan(budget.monthlyDsrCapacityMan)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    매매 vs 전세 월 현금흐름 차
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                    {formatMonthlyMan(
                      Math.max(
                        0,
                        budget.maxBuyMonthlyPaymentMan -
                          budget.maxJeonseMonthlyInterestMan
                      )
                    )}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    적정 비상예비자금 (권장)
                  </div>
                  <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                    {formatEok(
                      Math.round(budget.maxBuyMonthlyPaymentMan * 6)
                    )}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                ※ 위 금액은 2026년 수도권 가계대출 DSR 40%·스트레스 금리 가산 기준을 단순화해 반영한 시뮬레이션이며, 실제 대출 승인액은 은행별 상품·신용점수·규제지역 여부에 따라 달라집니다.
              </p>
            </div>
          </section>
        </div>

        {/* Section 02-1: Stress DSR Stage Simulator */}
        <StressDsrSimulator
          profile={profile}
          onChangeProfile={onChangeProfile}
        />

        {/* Section 03: Bank-by-bank Rate & Interest Comparison */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                은행별 참고 금리(%) 및 이자납입 비교
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                현재 예상 대출액(매매 주담대{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatEok(budget.maxMortgageLoanMan)}
                </strong>{' '}
                · 전세대출{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatEok(budget.maxJeonseLoanMan)}
                </strong>
                , 만기 {profile.loanYears}년) 기준 은행별 월·총 이자 부담입니다.
              </p>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              행의 &ldquo;금리 적용&rdquo; 클릭 시 앱 전체 시뮬레이션에 반영됩니다
            </span>
          </div>
          <div className="px-2 sm:px-6 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-800/60 text-[clamp(8.5px,2.3vw,12px)] tracking-[-0.03em] whitespace-nowrap text-center font-medium text-amber-900 dark:text-amber-300">
            ※ {BANK_RATE_DISCLAIMER}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[780px] text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-semibold">은행 / 상품 유형</th>
                  <th className="py-3 px-4 font-semibold">매매 주담대 금리</th>
                  <th className="py-3 px-4 font-semibold">매매 첫 달 이자</th>
                  <th className="py-3 px-4 font-semibold">
                    매매 월 원리금 ({profile.loanYears}년 총 이자)
                  </th>
                  <th className="py-3 px-4 font-semibold">전세 대출 금리</th>
                  <th className="py-3 px-4 font-semibold">전세 월 이자 (연 이자)</th>
                  <th className="py-3 px-4 font-semibold text-right">선택</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {bankSimulations.map((row) => {
                  const isSelected = activeBank?.id === row.bank.id;
                  return (
                    <tr
                      key={row.bank.id}
                      className={
                        isSelected
                          ? 'bg-blue-50/50 dark:bg-blue-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors'
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-slate-100">
                          {row.bank.bankName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {row.bank.mortgageProduct} · {row.bank.note}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-blue-700 dark:text-blue-400">
                        연 {row.bank.mortgageRate.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                        월 {formatMonthlyMan(row.buyFirstMonthInterestMan)}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatMonthlyMan(row.buyMonthlyPaymentMan)}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 ml-1">
                          ({formatEok(row.buyTotalInterestMan, true)})
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        연 {row.bank.jeonseRate.toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          월 {formatMonthlyMan(row.jeonseMonthlyInterestMan)}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 ml-1">
                          (연 {formatEok(row.jeonseYearlyInterestMan)})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleSelectBank(row.bank.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                            isSelected
                              ? 'bg-blue-600 text-white'
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                          {isSelected ? '적용 중' : '금리 적용'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            ※ 은행별 금리는 시중은행·인터넷은행·정책대출 참고 수준(우대금리 일부 반영) 예시이며, 실제 약정 금리는 개인 신용·소득·우대조건에 따라 다르므로 좌측 금리 입력창에서 직접 수정할 수 있습니다.
          </div>
        </section>
      </div>
    </div>
  );
}
