import {
  ApartmentComplex,
  BudgetResult,
  ComplexOverride,
  StressDsrRateType,
  StressDsrRegion,
  StressDsrStage,
  UserFinanceProfile,
} from '../types/housing';
import {BANK_RATE_PRESETS, BankRatePreset} from '../data/bankRates';

/**
 * 원리금균등 월 상환액 계산 (만원)
 */
export function calcEqualPrincipalInterestMonthly(
  principalMan: number,
  annualRatePct: number,
  years: number
): number {
  if (principalMan <= 0 || years <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r <= 0) return principalMan / n;
  const factor = Math.pow(1 + r, n);
  return (principalMan * r * factor) / (factor - 1);
}

export interface LoanPaymentBreakdown {
  monthlyPaymentMan: number;
  firstMonthInterestMan: number;
  firstMonthPrincipalMan: number;
  firstYearInterestMan: number;
  totalInterestMan: number;
}

/**
 * 원리금균등 기준 첫 달 이자·원금 분리 및 1년/만기 누적 이자 계산 (만원)
 */
export function calcLoanPaymentBreakdown(
  principalMan: number,
  annualRatePct: number,
  years: number
): LoanPaymentBreakdown {
  if (principalMan <= 0 || years <= 0) {
    return {
      monthlyPaymentMan: 0,
      firstMonthInterestMan: 0,
      firstMonthPrincipalMan: 0,
      firstYearInterestMan: 0,
      totalInterestMan: 0,
    };
  }

  const r = Math.max(0, annualRatePct) / 100 / 12;
  const n = years * 12;
  const rawMonthly = calcEqualPrincipalInterestMonthly(
    principalMan,
    annualRatePct,
    years
  );
  const firstMonthInterestRaw = principalMan * r;
  const firstMonthPrincipalRaw = Math.max(0, rawMonthly - firstMonthInterestRaw);

  let remaining = principalMan;
  let firstYearInterestRaw = 0;
  for (let m = 0; m < Math.min(12, n); m += 1) {
    const interest = remaining * r;
    const principal = Math.min(remaining, rawMonthly - interest);
    firstYearInterestRaw += interest;
    remaining = Math.max(0, remaining - principal);
  }

  const totalInterestRaw = Math.max(0, rawMonthly * n - principalMan);

  return {
    monthlyPaymentMan: Math.round(rawMonthly),
    firstMonthInterestMan: Math.round(firstMonthInterestRaw),
    firstMonthPrincipalMan: Math.round(firstMonthPrincipalRaw),
    firstYearInterestMan: Math.round(firstYearInterestRaw),
    totalInterestMan: Math.round(totalInterestRaw),
  };
}

/**
 * 월 상환 여력으로부터 최대 원금 역산 (만원)
 */
export function calcMaxPrincipalFromMonthly(
  monthlyPaymentMan: number,
  annualRatePct: number,
  years: number
): number {
  if (monthlyPaymentMan <= 0 || years <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r <= 0) return monthlyPaymentMan * n;
  const factor = Math.pow(1 + r, n);
  return (monthlyPaymentMan * (factor - 1)) / (r * factor);
}

/**
 * 주택 매매 취득세 + 중개보수 + 등기비용 추정 (만원)
 * 1주택자 기준 (6억 이하 1%, 6~9억 1~3% 누진, 9억 초과 3% + 지방교육세/농특세 약 0.3%)
 */
export function estimateAcquisitionCostMan(
  priceMan: number,
  isFirstTimeBuyer: boolean
): number {
  if (priceMan <= 0) return 0;
  let acqTaxRate = 0.011;
  if (priceMan > 90000) {
    acqTaxRate = 0.033;
  } else if (priceMan > 60000) {
    // 6억~9억 구간 선형 누진 (약 1.1% -> 3.3%)
    const pct = ((priceMan / 10000) * (2 / 3) - 3) / 100;
    acqTaxRate = Math.max(0.011, Math.min(0.033, pct * 1.1));
  }

  let acqTax = priceMan * acqTaxRate;
  if (isFirstTimeBuyer && priceMan <= 120000) {
    // 생애최초 취득세 감면 최대 200만원
    acqTax = Math.max(0, acqTax - 200);
  }

  // 중개보수 (약 0.4%~0.5% 수준) + 법무/등기비 (약 100만원)
  const brokerageRate = priceMan >= 90000 ? 0.005 : 0.004;
  const brokerage = priceMan * brokerageRate;
  return Math.round(acqTax + brokerage + 100);
}

export function getStressDsrStageBaseRate(
  stage: StressDsrStage,
  region: StressDsrRegion
): number {
  if (stage === 'none') return 0;
  if (stage === 'stage1') return 0.38; // 기본 1.50% * 25%
  if (stage === 'stage2') return region === 'metro' ? 1.2 : 0.75; // 2단계 수도권 1.2%p / 비수도권 0.75%p
  return 1.5; // 3단계 100% (1.50%p)
}

export function getStressDsrRateTypeWeight(rateType: StressDsrRateType): number {
  if (rateType === 'mixed') return 0.6;
  if (rateType === 'periodic') return 0.3;
  return 1.0;
}

export function getStressDsrAddRatePct(profile: UserFinanceProfile): number {
  if (!profile.applyStressDsr || profile.stressDsrStage === 'none') {
    return 0;
  }
  const stage: StressDsrStage = profile.stressDsrStage ?? 'stage2';
  const region: StressDsrRegion = profile.stressDsrRegion ?? 'metro';
  const rateType: StressDsrRateType = profile.stressDsrRateType ?? 'variable';
  const base = getStressDsrStageBaseRate(stage, region);
  const weight = getStressDsrRateTypeWeight(rateType);
  return Math.round(base * weight * 100) / 100;
}

export function getEffectiveLtvPct(profile: UserFinanceProfile): number {
  const fallback = profile.isFirstTimeBuyer ? 80 : 70;
  if (
    typeof profile.ltvLimitPct === 'number' &&
    Number.isFinite(profile.ltvLimitPct)
  ) {
    return Math.min(100, Math.max(0, Math.round(profile.ltvLimitPct)));
  }
  return fallback;
}

/**
 * 사용자 금융 프로필 기반 매매 + 전세 최대 가용 예산 산출
 */
export function calculateUserBudget(profile: UserFinanceProfile): BudgetResult {
  // 사용자 설정 DSR 비율 기준 연/월 원리금 상환 한도 (기본 40%)
  const dsrRatio =
    Math.min(100, Math.max(0, profile.dsrLimitPct ?? 40)) / 100;
  const annualDsrLimitMan = profile.annualIncomeMan * dsrRatio;
  const monthlyDsrCapacityMan = Math.max(
    0,
    annualDsrLimitMan / 12 - profile.existingDebtMonthlyMan
  );

  // 스트레스 DSR 단계별 가산 금리 적용 (한도 산정용)
  const stressAddPct = getStressDsrAddRatePct(profile);
  const dsrRateForBuy = profile.mortgageRate + stressAddPct;
  const dsrMaxMortgageMan = Math.round(
    calcMaxPrincipalFromMonthly(
      monthlyDsrCapacityMan,
      dsrRateForBuy,
      profile.loanYears
    )
  );

  const ltvRatio = getEffectiveLtvPct(profile) / 100;
  // 사용자 설정 LTV 비율 반영 (기본 생애최초 80%, 일반 70%)
  const rawMaxPriceByCashAndLtv = Math.round(
    profile.cashMan / (1 - ltvRatio + 0.035)
  );
  const rawMaxPriceByCashAndDsr = Math.round(
    (profile.cashMan + dsrMaxMortgageMan) / 1.032
  );

  const maxBuyPriceMan = Math.max(
    0,
    Math.min(rawMaxPriceByCashAndLtv, rawMaxPriceByCashAndDsr)
  );

  const estimatedBuyClosingCostMan = estimateAcquisitionCostMan(
    maxBuyPriceMan,
    profile.isFirstTimeBuyer
  );

  const maxMortgageLoanMan = Math.max(
    0,
    Math.min(
      dsrMaxMortgageMan,
      Math.round(maxBuyPriceMan * ltvRatio),
      Math.max(0, maxBuyPriceMan + estimatedBuyClosingCostMan - profile.cashMan)
    )
  );

  const buyLoanBreakdown = calcLoanPaymentBreakdown(
    maxMortgageLoanMan,
    profile.mortgageRate,
    profile.loanYears
  );

  // 전세 한도: 일반적으로 보증금의 80% 이내, 소득/DSR 및 보증한도(약 5억 캡 가정) 반영
  // 전세대출은 이자 상환액 기준으로 DSR 또는 연소득 약 3.5~4배 수준 한도 반영
  const monthlyInterestCapacityMan = monthlyDsrCapacityMan;
  const maxJeonseByIncomeMan = Math.min(
    50000,
    Math.round(
      Math.min(
        profile.annualIncomeMan * 4.2,
        (monthlyInterestCapacityMan * 12) / (profile.jeonseRate / 100)
      )
    )
  );

  // 보증금의 80% 대출 가능할 때 현금으로 감당 가능한 최대 전세가 = cash / 0.2 (단, 대출한도 + 현금 이내)
  const maxJeonseByLtv = Math.round(profile.cashMan / 0.2);
  const maxJeonseByLoanCap = profile.cashMan + Math.max(0, maxJeonseByIncomeMan);
  const maxJeonseDepositMan = Math.max(
    0,
    Math.min(maxJeonseByLtv, maxJeonseByLoanCap)
  );
  const maxJeonseLoanMan = Math.max(0, maxJeonseDepositMan - profile.cashMan);
  const maxJeonseMonthlyInterestMan = Math.round(
    (maxJeonseLoanMan * (profile.jeonseRate / 100)) / 12
  );
  const maxJeonseYearlyInterestMan = Math.round(
    maxJeonseLoanMan * (profile.jeonseRate / 100)
  );

  return {
    maxBuyPriceMan,
    maxMortgageLoanMan,
    estimatedBuyClosingCostMan,
    maxBuyMonthlyPaymentMan: buyLoanBreakdown.monthlyPaymentMan,
    maxBuyFirstMonthInterestMan: buyLoanBreakdown.firstMonthInterestMan,
    maxBuyFirstMonthPrincipalMan: buyLoanBreakdown.firstMonthPrincipalMan,
    maxBuyYearlyInterestMan: buyLoanBreakdown.firstYearInterestMan,
    maxBuyTotalInterestMan: buyLoanBreakdown.totalInterestMan,
    maxJeonseDepositMan,
    maxJeonseLoanMan,
    maxJeonseMonthlyInterestMan,
    maxJeonseYearlyInterestMan,
    monthlyDsrCapacityMan: Math.round(monthlyDsrCapacityMan),
  };
}

export interface ComplexAffordability {
  effectiveSaleMan: number;
  effectiveJeonseMan: number;
  effectiveMaintenanceMan: number;
  buyFitsBudget: boolean;
  jeonseFitsBudget: boolean;
  buyShortfallMan: number;
  jeonseShortfallMan: number;
  buyNeededLoanMan: number;
  buyClosingCostMan: number;
  buyMonthlyLoanMan: number;
  buyMonthlyInterestMan: number;
  buyMonthlyPrincipalMan: number;
  buyTotalInterestMan: number;
  buyMonthlyTotalMan: number;
  buyDsrPct: number;
  jeonseNeededLoanMan: number;
  jeonseMonthlyInterestMan: number;
  jeonseYearlyInterestMan: number;
  jeonseMonthlyTotalMan: number;
  gapInvestmentMan: number;
}

export function evaluateComplexAffordability(
  complex: ApartmentComplex,
  profile: UserFinanceProfile,
  budget: BudgetResult,
  override?: ComplexOverride
): ComplexAffordability {
  const effectiveSaleMan = override?.salePriceMan ?? complex.salePriceMan;
  const effectiveJeonseMan = override?.jeonsePriceMan ?? complex.jeonsePriceMan;
  const effectiveMaintenanceMan =
    override?.monthlyMaintenanceMan ?? complex.monthlyMaintenanceMan;

  const buyClosingCostMan = estimateAcquisitionCostMan(
    effectiveSaleMan,
    profile.isFirstTimeBuyer
  );
  const buyNeededLoanMan = Math.max(
    0,
    effectiveSaleMan + buyClosingCostMan - profile.cashMan
  );
  const buyLoanBreakdown = calcLoanPaymentBreakdown(
    buyNeededLoanMan,
    profile.mortgageRate,
    profile.loanYears
  );
  const buyMonthlyLoanMan = buyLoanBreakdown.monthlyPaymentMan;
  const buyMonthlyTotalMan = buyMonthlyLoanMan + effectiveMaintenanceMan;
  const monthlyIncomeMan = profile.annualIncomeMan / 12;
  const buyDsrPct =
    monthlyIncomeMan <= 0
      ? buyMonthlyLoanMan + profile.existingDebtMonthlyMan > 0
        ? 999
        : 0
      : Math.round(
          ((buyMonthlyLoanMan + profile.existingDebtMonthlyMan) /
            monthlyIncomeMan) *
            100
        );

  const buyFitsBudget = effectiveSaleMan <= budget.maxBuyPriceMan;
  const buyShortfallMan = Math.max(0, effectiveSaleMan - budget.maxBuyPriceMan);

  const jeonseNeededLoanMan = Math.max(0, effectiveJeonseMan - profile.cashMan);
  const jeonseMonthlyInterestMan = Math.round(
    (jeonseNeededLoanMan * (profile.jeonseRate / 100)) / 12
  );
  const jeonseYearlyInterestMan = Math.round(
    jeonseNeededLoanMan * (profile.jeonseRate / 100)
  );
  const jeonseMonthlyTotalMan = jeonseMonthlyInterestMan + effectiveMaintenanceMan;
  const jeonseFitsBudget = effectiveJeonseMan <= budget.maxJeonseDepositMan;
  const jeonseShortfallMan = Math.max(
    0,
    effectiveJeonseMan - budget.maxJeonseDepositMan
  );

  const gapInvestmentMan = Math.max(0, effectiveSaleMan - effectiveJeonseMan);

  return {
    effectiveSaleMan,
    effectiveJeonseMan,
    effectiveMaintenanceMan,
    buyFitsBudget,
    jeonseFitsBudget,
    buyShortfallMan,
    jeonseShortfallMan,
    buyNeededLoanMan,
    buyClosingCostMan,
    buyMonthlyLoanMan,
    buyMonthlyInterestMan: buyLoanBreakdown.firstMonthInterestMan,
    buyMonthlyPrincipalMan: buyLoanBreakdown.firstMonthPrincipalMan,
    buyTotalInterestMan: buyLoanBreakdown.totalInterestMan,
    buyMonthlyTotalMan,
    buyDsrPct,
    jeonseNeededLoanMan,
    jeonseMonthlyInterestMan,
    jeonseYearlyInterestMan,
    jeonseMonthlyTotalMan,
    gapInvestmentMan,
  };
}

export interface BankInterestSimulation {
  bank: BankRatePreset;
  buyMonthlyPaymentMan: number;
  buyFirstMonthInterestMan: number;
  buyFirstMonthPrincipalMan: number;
  buyTotalInterestMan: number;
  jeonseMonthlyInterestMan: number;
  jeonseYearlyInterestMan: number;
}

export function evaluateBankRatesForLoans(
  buyLoanMan: number,
  jeonseLoanMan: number,
  loanYears: number
): BankInterestSimulation[] {
  return BANK_RATE_PRESETS.map((bank) => {
    const buy = calcLoanPaymentBreakdown(buyLoanMan, bank.mortgageRate, loanYears);
    const jeonseMonthlyInterestMan = Math.round(
      (jeonseLoanMan * (bank.jeonseRate / 100)) / 12
    );
    const jeonseYearlyInterestMan = Math.round(
      jeonseLoanMan * (bank.jeonseRate / 100)
    );
    return {
      bank,
      buyMonthlyPaymentMan: buy.monthlyPaymentMan,
      buyFirstMonthInterestMan: buy.firstMonthInterestMan,
      buyFirstMonthPrincipalMan: buy.firstMonthPrincipalMan,
      buyTotalInterestMan: buy.totalInterestMan,
      jeonseMonthlyInterestMan,
      jeonseYearlyInterestMan,
    };
  });
}

export interface StressDsrStageResult {
  stage: StressDsrStage;
  title: string;
  subtitle: string;
  addRatePct: number;
  dsrEvaluationRatePct: number;
  maxMortgageLoanMan: number;
  maxBuyPriceMan: number;
  loanReductionMan: number;
  buyReductionMan: number;
  monthlyPaymentMan: number;
  firstMonthInterestMan: number;
  firstMonthPrincipalMan: number;
  stressedMonthlyPaymentMan: number;
}

export function simulateStressDsrStages(
  profile: UserFinanceProfile,
  region: StressDsrRegion,
  rateType: StressDsrRateType
): StressDsrStageResult[] {
  const stages: {stage: StressDsrStage; title: string; subtitle: string}[] = [
    {stage: 'none', title: '미적용 (0%)', subtitle: '기존 DSR 기준'},
    {stage: 'stage1', title: '1단계 (25%)', subtitle: '초기 가산금리 25%'},
    {
      stage: 'stage2',
      title: '2단계 (50%·수도권 강화)',
      subtitle: region === 'metro' ? '수도권 +1.2%p 기준' : '비수도권 +0.75%p 기준',
    },
    {stage: 'stage3', title: '3단계 (100%)', subtitle: '전 금융권 100% 반영'},
  ];

  const weight = getStressDsrRateTypeWeight(rateType);
  const results = stages.map((meta) => {
    const addRatePct =
      meta.stage === 'none'
        ? 0
        : Math.round(
            getStressDsrStageBaseRate(meta.stage, region) * weight * 100
          ) / 100;
    const simulatedProfile: UserFinanceProfile = {
      ...profile,
      applyStressDsr: meta.stage !== 'none',
      stressDsrStage: meta.stage,
      stressDsrRegion: region,
      stressDsrRateType: rateType,
    };
    const b = calculateUserBudget(simulatedProfile);
    const stressedMonthlyPaymentMan = Math.round(
      calcEqualPrincipalInterestMonthly(
        b.maxMortgageLoanMan,
        profile.mortgageRate + addRatePct,
        profile.loanYears
      )
    );
    return {
      ...meta,
      addRatePct,
      dsrEvaluationRatePct:
        Math.round((profile.mortgageRate + addRatePct) * 100) / 100,
      maxMortgageLoanMan: b.maxMortgageLoanMan,
      maxBuyPriceMan: b.maxBuyPriceMan,
      loanReductionMan: 0,
      buyReductionMan: 0,
      monthlyPaymentMan: b.maxBuyMonthlyPaymentMan,
      firstMonthInterestMan: b.maxBuyFirstMonthInterestMan,
      firstMonthPrincipalMan: b.maxBuyFirstMonthPrincipalMan,
      stressedMonthlyPaymentMan,
    };
  });

  const baseline = results[0];
  return results.map((item) => ({
    ...item,
    loanReductionMan: Math.max(
      0,
      baseline.maxMortgageLoanMan - item.maxMortgageLoanMan
    ),
    buyReductionMan: Math.max(0, baseline.maxBuyPriceMan - item.maxBuyPriceMan),
  }));
}

export type RepaymentMethod = 'equal_pi' | 'equal_p' | 'bullet';

export interface YearlyRepaymentRow {
  year: number;
  principalPaidMan: number;
  interestPaidMan: number;
  totalPaidMan: number;
  endingBalanceMan: number;
}

export interface LoanRepaymentSummary {
  method: RepaymentMethod;
  firstMonthPaymentMan: number;
  firstMonthInterestMan: number;
  firstMonthPrincipalMan: number;
  lastMonthPaymentMan: number;
  averageMonthPaymentMan: number;
  totalInterestMan: number;
  totalRepaymentMan: number;
  yearlySchedule: YearlyRepaymentRow[];
}

export function calculateRepaymentSchedule(
  principalMan: number,
  annualRatePct: number,
  years: number,
  method: RepaymentMethod,
  graceYears = 0
): LoanRepaymentSummary {
  const safePrincipal = Math.max(0, principalMan);
  const safeYears = Math.max(1, Math.round(years));
  const totalMonths = safeYears * 12;
  const safeGraceMonths = Math.min(
    Math.max(0, Math.round(graceYears) * 12),
    Math.max(0, totalMonths - 12)
  );
  const amortMonths = Math.max(1, totalMonths - safeGraceMonths);
  const r = Math.max(0, annualRatePct) / 100 / 12;

  let remaining = safePrincipal;
  let totalInterestRaw = 0;
  let firstMonthPaymentRaw = 0;
  let firstMonthInterestRaw = 0;
  let firstMonthPrincipalRaw = 0;
  let lastMonthPaymentRaw = 0;

  const fixedPrincipalAfterGrace = safePrincipal / amortMonths;
  const fixedPaymentAfterGrace = calcEqualPrincipalInterestMonthly(
    safePrincipal,
    annualRatePct,
    amortMonths / 12
  );

  const yearlySchedule: YearlyRepaymentRow[] = [];
  let yearPrincipal = 0;
  let yearInterest = 0;

  for (let m = 1; m <= totalMonths; m += 1) {
    const interest = remaining * r;
    let principal = 0;

    if (method === 'bullet') {
      principal = m === totalMonths ? remaining : 0;
    } else if (m <= safeGraceMonths) {
      principal = 0;
    } else if (method === 'equal_p') {
      principal = Math.min(remaining, fixedPrincipalAfterGrace);
    } else {
      principal =
        m === totalMonths
          ? remaining
          : Math.min(remaining, Math.max(0, fixedPaymentAfterGrace - interest));
    }

    const payment = principal + interest;
    remaining = Math.max(0, remaining - principal);
    totalInterestRaw += interest;

    if (m === 1) {
      firstMonthPaymentRaw = payment;
      firstMonthInterestRaw = interest;
      firstMonthPrincipalRaw = principal;
    }
    if (m === totalMonths) {
      lastMonthPaymentRaw = payment;
    }

    yearPrincipal += principal;
    yearInterest += interest;

    if (m % 12 === 0 || m === totalMonths) {
      yearlySchedule.push({
        year: Math.ceil(m / 12),
        principalPaidMan: Math.round(yearPrincipal),
        interestPaidMan: Math.round(yearInterest),
        totalPaidMan: Math.round(yearPrincipal + yearInterest),
        endingBalanceMan: Math.round(remaining),
      });
      yearPrincipal = 0;
      yearInterest = 0;
    }
  }

  const totalRepaymentRaw = safePrincipal + totalInterestRaw;
  const avgMonthRaw =
    method === 'bullet'
      ? firstMonthInterestRaw
      : totalRepaymentRaw / totalMonths;

  return {
    method,
    firstMonthPaymentMan: Math.round(firstMonthPaymentRaw),
    firstMonthInterestMan: Math.round(firstMonthInterestRaw),
    firstMonthPrincipalMan: Math.round(firstMonthPrincipalRaw),
    lastMonthPaymentMan: Math.round(lastMonthPaymentRaw),
    averageMonthPaymentMan: Math.round(avgMonthRaw),
    totalInterestMan: Math.round(totalInterestRaw),
    totalRepaymentMan: Math.round(totalRepaymentRaw),
    yearlySchedule,
  };
}

/**
 * 만원 단위 숫자를 "8억 4,500만" 또는 "8.5억" 형태로 변환
 */
export function formatEok(manWon: number, compact = false): string {
  if (!Number.isFinite(manWon) || manWon <= 0) return '0원';
  const eok = Math.floor(manWon / 10000);
  const rest = Math.round(manWon % 10000);
  if (compact) {
    const decimal = (manWon / 10000).toFixed(1).replace(/\.0$/, '');
    return `${decimal}억`;
  }
  if (eok === 0) return `${rest.toLocaleString('ko-KR')}만`;
  if (rest === 0) return `${eok.toLocaleString('ko-KR')}억`;
  return `${eok.toLocaleString('ko-KR')}억 ${rest.toLocaleString('ko-KR')}만`;
}

export function formatMonthlyMan(manWon: number): string {
  return `${Math.round(manWon).toLocaleString('ko-KR')}만원`;
}

export interface DetailedTransactionCostResult {
  dealType: 'buy' | 'jeonse';
  priceMan: number;
  acquisitionTaxMan: number;
  localEducationTaxMan: number;
  ruralSpecialTaxMan: number;
  firstTimeReductionMan: number;
  totalTaxMan: number;
  brokerageRatePct: number;
  brokerageFeeMan: number;
  legalAndStampMan: number;
  hugInsuranceMan: number;
  totalClosingCostMan: number;
}

/**
 * 매매 취득세(지방교육세·농특세·생애최초 감면) / 전세 보증보험료 및 법정 중개보수 정밀 계산 (만원)
 */
export function calculateDetailedTransactionCosts(params: {
  dealType: 'buy' | 'jeonse';
  priceMan: number;
  houseCount: 1 | 2 | 3;
  isFirstTimeBuyer: boolean;
  isOver85Sqm: boolean;
  loanMan?: number;
}): DetailedTransactionCostResult {
  const price = Math.max(0, params.priceMan);

  if (params.dealType === 'jeonse') {
    // 전세 법정 중개보수 상한요율
    let brokerageRatePct = 0.4;
    let brokerageCapMan: number | null = null;
    if (price < 5000) {
      brokerageRatePct = 0.5;
      brokerageCapMan = 20;
    } else if (price < 10000) {
      brokerageRatePct = 0.4;
      brokerageCapMan = 30;
    } else if (price < 60000) {
      brokerageRatePct = 0.3;
    } else if (price < 120000) {
      brokerageRatePct = 0.4;
    } else if (price < 150000) {
      brokerageRatePct = 0.5;
    } else {
      brokerageRatePct = 0.6;
    }

    const rawBrokerage = price * (brokerageRatePct / 100);
    const brokerageFeeMan = Math.round(
      brokerageCapMan !== null ? Math.min(rawBrokerage, brokerageCapMan) : rawBrokerage
    );
    // HUG 전세보증보험료 추정 (연 약 0.128% * 2년 기준 단순화)
    const hugInsuranceMan = Math.round(price * 0.00128 * 2);
    const legalAndStampMan = 15; // 확정일자·전입·대출 인지세 등

    return {
      dealType: 'jeonse',
      priceMan: price,
      acquisitionTaxMan: 0,
      localEducationTaxMan: 0,
      ruralSpecialTaxMan: 0,
      firstTimeReductionMan: 0,
      totalTaxMan: 0,
      brokerageRatePct,
      brokerageFeeMan,
      legalAndStampMan,
      hugInsuranceMan,
      totalClosingCostMan: brokerageFeeMan + hugInsuranceMan + legalAndStampMan,
    };
  }

  // 매매 취득세율 (비조정/일반 1주택 vs 다주택)
  let baseTaxPct = 1.0;
  if (params.houseCount === 1) {
    if (price <= 60000) baseTaxPct = 1.0;
    else if (price <= 90000) {
      baseTaxPct = Math.max(1.0, Math.min(3.0, (price / 10000) * (2 / 3) - 3));
    } else {
      baseTaxPct = 3.0;
    }
  } else if (params.houseCount === 2) {
    baseTaxPct = price <= 60000 ? 1.0 : price <= 90000 ? 2.0 : 3.0;
  } else {
    baseTaxPct = 8.0;
  }

  let acquisitionTaxMan = Math.round(price * (baseTaxPct / 100));
  let firstTimeReductionMan = 0;
  if (params.isFirstTimeBuyer && params.houseCount === 1 && price <= 120000) {
    firstTimeReductionMan = Math.min(200, acquisitionTaxMan);
    acquisitionTaxMan = Math.max(0, acquisitionTaxMan - firstTimeReductionMan);
  }

  const localEducationTaxMan = Math.round(acquisitionTaxMan * 0.1);
  const ruralSpecialTaxMan = params.isOver85Sqm ? Math.round(price * 0.002) : 0;
  const totalTaxMan = acquisitionTaxMan + localEducationTaxMan + ruralSpecialTaxMan;

  // 매매 법정 중개보수 상한요율
  let brokerageRatePct = 0.4;
  let brokerageCapMan: number | null = null;
  if (price < 5000) {
    brokerageRatePct = 0.6;
    brokerageCapMan = 25;
  } else if (price < 20000) {
    brokerageRatePct = 0.5;
    brokerageCapMan = 80;
  } else if (price < 90000) {
    brokerageRatePct = 0.4;
  } else if (price < 120000) {
    brokerageRatePct = 0.5;
  } else if (price < 150000) {
    brokerageRatePct = 0.6;
  } else {
    brokerageRatePct = 0.7;
  }
  const rawBrokerage = price * (brokerageRatePct / 100);
  const brokerageFeeMan = Math.round(
    brokerageCapMan !== null ? Math.min(rawBrokerage, brokerageCapMan) : rawBrokerage
  );

  // 법무사/국민주택채권/인지세 추정
  const legalAndStampMan = Math.round(90 + Math.min(250, price * 0.0012));

  return {
    dealType: 'buy',
    priceMan: price,
    acquisitionTaxMan,
    localEducationTaxMan,
    ruralSpecialTaxMan,
    firstTimeReductionMan,
    totalTaxMan,
    brokerageRatePct,
    brokerageFeeMan,
    legalAndStampMan,
    hugInsuranceMan: 0,
    totalClosingCostMan: totalTaxMan + brokerageFeeMan + legalAndStampMan,
  };
}

