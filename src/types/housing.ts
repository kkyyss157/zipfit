export type DealMode = 'presale' | 'both' | 'buy' | 'jeonse';

export type ActiveTab = 'map' | 'calculator' | 'loan' | 'risk' | 'compare' | 'tax';

export type SafetyLevel = 'safe' | 'caution' | 'danger';

export type StressDsrStage = 'none' | 'stage1' | 'stage2' | 'stage3';
export type StressDsrRegion = 'metro' | 'non_metro';
export type StressDsrRateType = 'variable' | 'mixed' | 'periodic';

export interface UserFinanceProfile {
  /** 보유 현금 (만원) */
  cashMan: number;
  /** 부부 합산 세전 연소득 (만원) */
  annualIncomeMan: number;
  /** 기존 대출 월 원리금 상환액 (만원) */
  existingDebtMonthlyMan: number;
  /** 적용 DSR 한도 비율 (%, 기본 40) */
  dsrLimitPct?: number;
  /** 선택된 은행 프리셋 ID ('custom' 또는 BANK_RATE_PRESETS id) */
  selectedBankId?: string;
  /** 매매 주담대 예상 연금리 (%) */
  mortgageRate: number;
  /** 전세대출 예상 연금리 (%) */
  jeonseRate: number;
  /** 생애최초 여부 (기본 LTV 80% vs 70%, 취득세 감면) */
  isFirstTimeBuyer: boolean;
  /** 적용 LTV 한도 비율 (%, 기본 생애최초 80 / 일반 70) */
  ltvLimitPct?: number;
  /** 스트레스 DSR 가산 금리 적용 여부 */
  applyStressDsr: boolean;
  /** 스트레스 DSR 적용 단계 */
  stressDsrStage?: StressDsrStage;
  /** 스트레스 DSR 지역 구분 (수도권 vs 비수도권) */
  stressDsrRegion?: StressDsrRegion;
  /** 스트레스 DSR 금리 유형 (변동형 100% / 혼합형 60% / 주기형 30%) */
  stressDsrRateType?: StressDsrRateType;
  /** 주담대 만기 (년) */
  loanYears: number;
}

export interface BudgetResult {
  /** 매매 최대 가능 주택가격 (만원) */
  maxBuyPriceMan: number;
  /** 매매 최대 주담대 한도 (만원) */
  maxMortgageLoanMan: number;
  /** 매매 예상 부대비용(취득세+중개보수, 만원) */
  estimatedBuyClosingCostMan: number;
  /** 매매 최대 한도 이용 시 월 대출 원리금 (만원) */
  maxBuyMonthlyPaymentMan: number;
  /** 매매 최대 한도 이용 시 첫 달 이자 납입액 (만원) */
  maxBuyFirstMonthInterestMan: number;
  /** 매매 최대 한도 이용 시 첫 달 원금 상환액 (만원) */
  maxBuyFirstMonthPrincipalMan: number;
  /** 매매 최대 한도 이용 시 첫해 연간 이자 납입액 (만원) */
  maxBuyYearlyInterestMan: number;
  /** 매매 최대 한도 이용 시 만기 총 누적 이자 (만원) */
  maxBuyTotalInterestMan: number;
  /** 전세 최대 가능 보증금 (만원) */
  maxJeonseDepositMan: number;
  /** 전세 최대 대출 한도 (만원) */
  maxJeonseLoanMan: number;
  /** 전세 최대 한도 이용 시 월 대출 이자 (만원) */
  maxJeonseMonthlyInterestMan: number;
  /** 전세 최대 한도 이용 시 연간 대출 이자 (만원) */
  maxJeonseYearlyInterestMan: number;
  /** DSR 40% 기준 월 가용 총 상환 여력 (만원) */
  monthlyDsrCapacityMan: number;
}

export interface WorkplaceTarget {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export interface CommuteConfig {
  workplace1: WorkplaceTarget | null;
  workplace2: WorkplaceTarget | null;
  enablePartner: boolean;
  maxCommuteMinutes: number;
  onlyWithinBudgetAndCommute: boolean;
}

export interface ComplexOverride {
  salePriceMan?: number;
  jeonsePriceMan?: number;
  priorMortgageMan?: number;
  monthlyMaintenanceMan?: number;
}

export interface RiskDiagnosticInput {
  salePriceMan: number;
  jeonseDepositMan: number;
  priorMortgageMan: number;
  /** 공시가격 (미입력 시 시세의 70%로 추정) */
  officialPriceMan?: number;
  /** 준공연도 */
  builtYear: number;
  /** 세대당 주차대수 */
  parkingPerUnit: number;
  /** 향후 2년 주변 입주 물량 비율 (%, 적정 0.5% 대비) */
  twoYearSupplyPct: number;
  /** 주택 유형 */
  propertyType: 'apartment' | 'officetel' | 'villa';
  /** 준공연도 실데이터 확인 여부 */
  isBuiltYearVerified?: boolean;
  /** 주차대수 실데이터 확인 여부 */
  isParkingVerified?: boolean;
}

export interface RiskCheckItem {
  id: string;
  label: string;
  valueText: string;
  level: SafetyLevel;
  detail: string;
}

export interface RiskDiagnosticResult {
  score: number;
  level: SafetyLevel;
  levelLabel: string;
  jeonseRatioPct: number;
  seniorPlusDepositRatioPct: number;
  hugLimitMan: number;
  isHugEligible: boolean;
  checks: RiskCheckItem[];
  summary: string;
}

export interface ApartmentComplex {
  id: string;
  name: string;
  address: string;
  districtId: string;
  lat: number;
  lng: number;
  googleRating?: number;
  googleRatingCount?: number;
  /** 대표 공급 평형 (평) */
  areaPyeong: number;
  /** 전용면적 (m2) */
  areaSqm: number;
  /** 세대수 */
  households: number;
  /** 준공연도 */
  builtYear: number;
  /** 세대당 주차대수 */
  parkingPerUnit: number;
  /** 기준 매매가 (만원) */
  salePriceMan: number;
  /** 기준 전세가 (만원) */
  jeonsePriceMan: number;
  /** 최근 1년 가격 변동률 (%) */
  oneYearChangePct: number;
  /** 추정 월 관리비 (만원) */
  monthlyMaintenanceMan: number;
  /** 향후 2년 주변 입주물량 압력 (%) */
  twoYearSupplyPct: number;
  /** 선순위 근저당 기본 가정 (기본 0, 사용자가 등기부 확인 후 직접 입력) */
  priorMortgageMan: number;
  /** 데이터 출처 (국토교통부 실거래가 매칭 vs 권역 추정) */
  dataSource?: 'molit' | 'simulation';
  latestSaleDate?: string;
  latestJeonseDate?: string;
  saleCount?: number;
  jeonseCount?: number;
  matchedMolitName?: string;
  dongName?: string;
  /** 개별 지표 실데이터 확인 여부 (false면 추정/미확인 표시) */
  isSaleVerified?: boolean;
  isJeonseVerified?: boolean;
  isBuiltYearVerified?: boolean;
  isHouseholdsVerified?: boolean;
  isParkingVerified?: boolean;
  /** 카카오 로컬 키워드 검색으로 찾은 실시간 견본주택/분양현장 여부 */
  isLivePresalePlace?: boolean;
  /** 분양중인 신규 단지 여부 */
  isPresale?: boolean;
  /** 분양 상태 라벨 */
  presaleStage?: '청약접수중' | '선착순분양' | '분양예정';
  /** 분양/입주 예정 일정 안내 */
  presaleSchedule?: string;
  /** 시공사 / 브랜드 */
  developer?: string;
  /** 시·도 코드 (전국 분양 필터링용) */
  sidoCode?: string;
}

export interface ChecklistState {
  sunlight: boolean;
  noise: boolean;
  parking: boolean;
  slope: boolean;
  schoolAndTransit: boolean;
  memo: string;
}

export interface DistrictPreset {
  id: string;
  name: string;
  searchQuery: string;
  lawdCodes: string[];
  avgPricePerPyeongMan: number;
  avgJeonseRatio: number;
  supplyPressurePct: number;
}
