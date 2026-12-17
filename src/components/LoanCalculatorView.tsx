import {useState} from 'react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  ChevronUp,
  Percent,
  TrendingUp,
} from 'lucide-react';
import {BudgetResult, UserFinanceProfile} from '../types/housing';
import {
  calculateRepaymentSchedule,
  evaluateBankRatesForLoans,
  formatEok,
  formatMonthlyMan,
  RepaymentMethod,
} from '../utils/finance';
import {
  BANK_RATE_DISCLAIMER,
  BANK_RATE_PRESETS,
  findBankPresetById,
} from '../data/bankRates';

interface LoanCalculatorViewProps {
  profile: UserFinanceProfile;
  budget: BudgetResult;
  onChangeProfile: (next: UserFinanceProfile) => void;
  onGoToBudget: () => void;
}

export function LoanCalculatorView({
  profile,
  budget,
  onChangeProfile,
  onGoToBudget,
}: LoanCalculatorViewProps) {
  const [principalMan, setPrincipalMan] = useState<number>(() =>
    Math.max(10000, budget.maxMortgageLoanMan || 40000)
  );
  const [annualRatePct, setAnnualRatePct] = useState<number>(
    profile.mortgageRate
  );
  const [years, setYears] = useState<number>(profile.loanYears || 30);
  const [graceYears, setGraceYears] = useState<number>(0);
  const [method, setMethod] = useState<RepaymentMethod>('equal_pi');
  const [rateTypeForPreset, setRateTypeForPreset] = useState<'buy' | 'jeonse'>(
    'buy'
  );
  const [selectedBankId, setSelectedBankId] = useState<string>(
    profile.selectedBankId ?? 'custom'
  );
  const [showAllYears, setShowAllYears] = useState(false);

  const summary = calculateRepaymentSchedule(
    principalMan,
    annualRatePct,
    years,
    method,
    method === 'bullet' ? 0 : graceYears
  );

  const sensitivityOffsets = [-0.5, 0, 0.5, 1.0];
  const sensitivityRows = sensitivityOffsets.map((offset) => {
    const testRate = Math.max(0.5, Math.round((annualRatePct + offset) * 100) / 100);
    const res = calculateRepaymentSchedule(
      principalMan,
      testRate,
      years,
      method,
      method === 'bullet' ? 0 : graceYears
    );
    return {
      offset,
      rate: testRate,
      firstMonthPaymentMan: res.firstMonthPaymentMan,
      firstMonthInterestMan: res.firstMonthInterestMan,
      totalInterestMan: res.totalInterestMan,
    };
  });

  const bankSimulations = evaluateBankRatesForLoans(
    rateTypeForPreset === 'buy' ? principalMan : 0,
    rateTypeForPreset === 'jeonse' ? principalMan : 0,
    years
  );

  const handleLoadFromBudget = (target: 'buy' | 'jeonse') => {
    setRateTypeForPreset(target);
    if (target === 'buy') {
      setPrincipalMan(Math.max(5000, budget.maxMortgageLoanMan));
      setAnnualRatePct(profile.mortgageRate);
      setYears(profile.loanYears);
      setMethod('equal_pi');
    } else {
      setPrincipalMan(Math.max(5000, budget.maxJeonseLoanMan));
      setAnnualRatePct(profile.jeonseRate);
      setYears(2);
      setGraceYears(0);
      setMethod('bullet');
    }
  };

  const handlePickBank = (bankId: string) => {
    setSelectedBankId(bankId);
    const preset = findBankPresetById(bankId);
    if (!preset) return;
    setAnnualRatePct(
      rateTypeForPreset === 'buy' ? preset.mortgageRate : preset.jeonseRate
    );
  };

  const handleApplyRateToApp = () => {
    onChangeProfile({
      ...profile,
      selectedBankId,
      ...(rateTypeForPreset === 'buy'
        ? {mortgageRate: annualRatePct, loanYears: years}
        : {jeonseRate: annualRatePct}),
    });
  };

  const interestToPrincipalPct =
    principalMan > 0
      ? Math.round((summary.totalInterestMan / principalMan) * 100)
      : 0;

  const displayedSchedule = showAllYears
    ? summary.yearlySchedule
    : summary.yearlySchedule.slice(0, 10);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-950 transition-colors">
      <div className="max-w-6xl mx-auto px-4 lg:px-8 py-8 space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              대출 · 이자 상환 계산기
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
              원리금균등·원금균등·만기일시(전세) 방식과 거치기간, 은행별 금리(%)에 따른 월 납입액과 연차별 원금·이자 스케줄을 정밀 계산합니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLoadFromBudget('buy')}
              className="px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap cursor-pointer"
            >
              내 매매 한도 불러오기 ({formatEok(budget.maxMortgageLoanMan, true)})
            </button>
            <button
              type="button"
              onClick={() => handleLoadFromBudget('jeonse')}
              className="px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-950 whitespace-nowrap cursor-pointer"
            >
              내 전세 한도 불러오기 ({formatEok(budget.maxJeonseLoanMan, true)})
            </button>
            <button
              type="button"
              onClick={onGoToBudget}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              예산·DSR 계산기
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Calculator Input + Summary Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Inputs */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                대출 조건 입력
              </div>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRateTypeForPreset('buy');
                    if (method === 'bullet') setMethod('equal_pi');
                  }}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    rateTypeForPreset === 'buy'
                      ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  매매 주담대
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRateTypeForPreset('jeonse');
                    setMethod('bullet');
                  }}
                  className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                    rateTypeForPreset === 'jeonse'
                      ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  전세 대출
                </button>
              </div>
            </div>

            {/* Principal */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">대출 원금</span>
                <span className="font-mono-num font-bold text-blue-700 dark:text-blue-400">
                  {formatEok(principalMan)}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="대출 원금 1,000만원 내리기"
                  onClick={() =>
                    setPrincipalMan((prev) => Math.max(0, prev - 1000))
                  }
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 bg-white dark:bg-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-400">
                  <input
                    type="number"
                    aria-label="대출 원금 직접 입력(만원)"
                    min={0}
                    max={500000}
                    step={1000}
                    value={principalMan}
                    onFocus={(e) => e.currentTarget.select()}
                    onChange={(e) => {
                      const raw = Number(e.target.value);
                      const clamped = Number.isFinite(raw)
                        ? Math.min(500000, Math.max(0, Math.round(raw)))
                        : 0;
                      setPrincipalMan(clamped);
                    }}
                    className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    만원
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="대출 원금 1,000만원 올리기"
                  onClick={() =>
                    setPrincipalMan((prev) => Math.min(500000, prev + 1000))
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
                value={Math.min(150000, Math.max(0, principalMan))}
                onChange={(e) => setPrincipalMan(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
                <span>0원</span>
                <span>5억</span>
                <span>15억</span>
              </div>
            </div>

            {/* Repayment Method */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                상환 방식
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {id: 'equal_pi', label: '원리금균등', desc: '매월 동일 금액'},
                    {id: 'equal_p', label: '원금균등', desc: '이자 점점 감소'},
                    {id: 'bullet', label: '만기일시', desc: '매월 이자만 납부'},
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                      method === m.id
                        ? 'border-blue-600 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold">{m.label}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Bank Preset + Rate */}
            <div className="space-y-2.5">
              <label className="block space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  은행별 참고 금리 불러오기
                </span>
                <p className="text-[clamp(8px,2.2vw,11px)] tracking-[-0.03em] whitespace-nowrap text-center text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 rounded-md px-1.5 sm:px-2.5 py-1.5 leading-snug">
                  {BANK_RATE_DISCLAIMER}
                </p>
                <select
                  value={selectedBankId}
                  onChange={(e) => handlePickBank(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer"
                >
                  <option value="custom">직접 금리 입력</option>
                  {BANK_RATE_PRESETS.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} —{' '}
                      {rateTypeForPreset === 'buy'
                        ? `주담대 연 ${b.mortgageRate.toFixed(2)}%`
                        : `전세 연 ${b.jeonseRate.toFixed(2)}%`}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    연 금리 (%)
                  </span>
                  <input
                    type="number"
                    min={0.5}
                    max={12}
                    step={0.05}
                    value={annualRatePct}
                    onChange={(e) => {
                      setSelectedBankId('custom');
                      setAnnualRatePct(
                        Math.max(0.1, Number(e.target.value) || 3.5)
                      );
                    }}
                    className="w-full px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    대출 기간 (년)
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    step={1}
                    value={years}
                    onChange={(e) =>
                      setYears(
                        Math.min(40, Math.max(1, Number(e.target.value) || 30))
                      )
                    }
                    className="w-full px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    거치기간 (년)
                  </span>
                  <select
                    disabled={method === 'bullet'}
                    value={method === 'bullet' ? 0 : graceYears}
                    onChange={(e) => setGraceYears(Number(e.target.value))}
                    className="w-full px-2.5 py-2 text-xs font-mono-num text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 disabled:bg-slate-100 dark:disabled:bg-slate-800/40 disabled:text-slate-400 dark:disabled:text-slate-600 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  >
                    <option value={0}>없음</option>
                    <option value={1}>1년</option>
                    <option value={2}>2년</option>
                    <option value={3}>3년</option>
                  </select>
                </label>
              </div>
            </div>

            <button
              type="button"
              onClick={handleApplyRateToApp}
              className="w-full py-2.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-950 transition-colors cursor-pointer"
            >
              현재 입력 금리({annualRatePct.toFixed(2)}%)를 지도·예산 프로필에 반영하기
            </button>
          </section>

          {/* Right Summary + Sensitivity */}
          <section className="lg:col-span-7 space-y-5">
            {/* Primary KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  첫 달 납입액
                </div>
                <div className="text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                  {formatMonthlyMan(summary.firstMonthPaymentMan)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span>이자</span>
                    <strong className="text-amber-700 dark:text-amber-400">
                      {formatMonthlyMan(summary.firstMonthInterestMan)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>원금</span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {formatMonthlyMan(summary.firstMonthPrincipalMan)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  총 납입 이자 ({years}년)
                </div>
                <div className="text-2xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
                  {formatEok(summary.totalInterestMan)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span>원금 대비 이자율</span>
                    <strong className="text-slate-900 dark:text-slate-100">{interestToPrincipalPct}%</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>원금+이자 총합</span>
                    <strong className="text-slate-900 dark:text-slate-100">{formatEok(summary.totalRepaymentMan, true)}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  평균 · 마지막 달 납입
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatMonthlyMan(summary.averageMonthPaymentMan)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums space-y-0.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between">
                    <span>마지막 달</span>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {method === 'bullet'
                        ? formatEok(summary.lastMonthPaymentMan, true)
                        : formatMonthlyMan(summary.lastMonthPaymentMan)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>적용 금리</span>
                    <strong className="text-slate-900 dark:text-slate-100">연 {annualRatePct.toFixed(2)}%</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Rate Sensitivity Table */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <Percent className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  금리 변동 민감도 (-0.5%p ~ +1.0%p)
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {formatEok(principalMan)} · {years}년 기준
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800">
                {sensitivityRows.map((row) => (
                  <div
                    key={row.offset}
                    className={`p-4 space-y-1 text-xs ${
                      row.offset === 0
                        ? 'bg-blue-50/40 dark:bg-blue-950/40'
                        : 'bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900 dark:text-slate-100 font-mono-num">
                        연 {row.rate.toFixed(2)}%
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          row.offset < 0
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            : row.offset === 0
                            ? 'bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300'
                            : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {row.offset === 0
                          ? '현재'
                          : row.offset > 0
                          ? `+${row.offset.toFixed(1)}%p`
                          : `${row.offset.toFixed(1)}%p`}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums pt-1">
                      월 {formatMonthlyMan(row.firstMonthPaymentMan)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      첫 달 이자 {formatMonthlyMan(row.firstMonthInterestMan)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      총 이자 {formatEok(row.totalInterestMan, true)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bank Rates Snapshot for current principal */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  동일 대출금({formatEok(principalMan)}) 은행별 이자 비교
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {rateTypeForPreset === 'buy' ? '매매 주담대 기준' : '전세대출 기준'}
                </span>
              </div>
              <div className="px-2 sm:px-5 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-800/60 text-[clamp(8.5px,2.3vw,11px)] tracking-[-0.03em] whitespace-nowrap text-center font-medium text-amber-900 dark:text-amber-300">
                ※ {BANK_RATE_DISCLAIMER}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {bankSimulations.map((row) => {
                  const rate =
                    rateTypeForPreset === 'buy'
                      ? row.bank.mortgageRate
                      : row.bank.jeonseRate;
                  const monthlyInt =
                    rateTypeForPreset === 'buy'
                      ? row.buyFirstMonthInterestMan
                      : row.jeonseMonthlyInterestMan;
                  const extraText =
                    rateTypeForPreset === 'buy'
                      ? `월 원리금 ${formatMonthlyMan(row.buyMonthlyPaymentMan)}`
                      : `연 이자 ${formatEok(row.jeonseYearlyInterestMan)}`;
                  const isActive = selectedBankId === row.bank.id;

                  return (
                    <div
                      key={row.bank.id}
                      className={`px-5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                        isActive ? 'bg-blue-50/40 dark:bg-blue-950/40' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {row.bank.bankName}
                        </span>
                        <span className="ml-2 font-mono-num font-bold text-blue-700 dark:text-blue-400">
                          연 {rate.toFixed(2)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="text-slate-600 dark:text-slate-400 hidden sm:inline">
                          {extraText}
                        </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          첫 달 이자 {formatMonthlyMan(monthlyInt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handlePickBank(row.bank.id)}
                          className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                            isActive
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isActive ? '선택됨' : '적용'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>

        {/* Yearly Amortization Schedule */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                연차별 원금 · 이자 상환 스케줄
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                매년 납입하는 원금·이자 비중과 남은 대출 잔액 추이를 확인하세요.
              </p>
            </div>
            {summary.yearlySchedule.length > 10 && (
              <button
                type="button"
                onClick={() => setShowAllYears((v) => !v)}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-950 cursor-pointer shrink-0"
              >
                {showAllYears
                  ? '10년차까지만 보기'
                  : `전체 ${summary.yearlySchedule.length}년 보기`}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px] text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                  <th className="py-3 px-4 font-semibold">연차</th>
                  <th className="py-3 px-4 font-semibold">연간 원금 상환</th>
                  <th className="py-3 px-4 font-semibold">연간 이자 납입</th>
                  <th className="py-3 px-4 font-semibold">연간 총 납입액</th>
                  <th className="py-3 px-4 font-semibold">연말 대출 잔액</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {displayedSchedule.map((row) => (
                  <tr key={row.year} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-slate-100">
                      {row.year}년차
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-200">
                      {formatMonthlyMan(row.principalPaidMan)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-amber-700 dark:text-amber-400">
                      {formatMonthlyMan(row.interestPaidMan)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-blue-700 dark:text-blue-400">
                      {formatMonthlyMan(row.totalPaidMan)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {row.endingBalanceMan > 0
                        ? formatEok(row.endingBalanceMan)
                        : '완납 (0원)'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
