import {useState} from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bike,
  Bus,
  CheckCircle2,
  Footprints,
  Heart,
  Navigation,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  Star,
  TrainFront,
  TrainTrack,
  X,
} from 'lucide-react';
import {
  ApartmentComplex,
  BudgetResult,
  ChecklistState,
  CommuteConfig,
  ComplexOverride,
  SafetyLevel,
  UserFinanceProfile,
} from '../types/housing';
import {
  evaluateBankRatesForLoans,
  evaluateComplexAffordability,
  formatEok,
  formatMonthlyMan,
} from '../utils/finance';
import {evaluateComplexRisk} from '../utils/risk';
import {estimateTransitMinutes} from '../utils/commute';
import {RouteOverlayState, TravelMode} from '../hooks/useRouteCalculator';
import {
  BANK_RATE_DISCLAIMER,
  findBankPresetById,
} from '../data/bankRates';
import {
  getVisibleTransitLegs,
  isStationWithinTransitLimit,
  NearbyTransitSnapshot,
  TransitTravelFilter,
} from './NearbyTransitOverlay';
import {getComplexDataSourceMeta} from '../utils/dataSource';

interface ComplexDetailDrawerProps {
  complex: ApartmentComplex;
  profile: UserFinanceProfile;
  onChangeProfile: (next: UserFinanceProfile) => void;
  budget: BudgetResult;
  commute: CommuteConfig;
  override?: ComplexOverride;
  onUpdateOverride: (complexId: string, next: ComplexOverride | undefined) => void;
  checklist: ChecklistState;
  onUpdateChecklist: (complexId: string, next: ChecklistState) => void;
  isCompared: boolean;
  onToggleCompare: (complexId: string) => void;
  isFavorite: boolean;
  onToggleFavorite: (complex: ApartmentComplex) => void;
  onShareComplex: (complex: ApartmentComplex) => void;
  onClose: () => void;
  activeRouteTarget: 'wp1' | 'wp2' | null;
  activeTravelMode: TravelMode;
  onRequestRoute: (
    target: 'wp1' | 'wp2' | null,
    mode: TravelMode
  ) => void;
  routeState: RouteOverlayState;
  transitSnapshot: NearbyTransitSnapshot | null;
  showTransitRoutes: boolean;
  onToggleTransitRoutes: () => void;
  transitTravelFilter: TransitTravelFilter;
  onChangeTransitTravelFilter: (mode: TransitTravelFilter) => void;
  focusedTransitStationId: string | null;
  onSelectTransitStation: (stationId: string | null) => void;
}

function SafetyBadge({level, label}: {level: SafetyLevel; label: string}) {
  if (level === 'safe') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  if (level === 'caution') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
      <ShieldAlert className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}

export function ComplexDetailDrawer({
  complex,
  profile,
  onChangeProfile,
  budget,
  commute,
  override,
  onUpdateOverride,
  checklist,
  onUpdateChecklist,
  isCompared,
  onToggleCompare,
  isFavorite,
  onToggleFavorite,
  onShareComplex,
  onClose,
  activeRouteTarget,
  activeTravelMode,
  onRequestRoute,
  routeState,
  transitSnapshot,
  showTransitRoutes,
  onToggleTransitRoutes,
  transitTravelFilter,
  onChangeTransitTravelFilter,
  focusedTransitStationId,
  onSelectTransitStation,
}: ComplexDetailDrawerProps) {
  const [detailTab, setDetailTab] = useState<'finance' | 'risk' | 'checklist'>(
    'finance'
  );
  const [bankCompareMode, setBankCompareMode] = useState<'buy' | 'jeonse'>(
    'buy'
  );

  const afford = evaluateComplexAffordability(complex, profile, budget, override);
  const risk = evaluateComplexRisk(complex, override);
  const activeBank = findBankPresetById(profile.selectedBankId);
  const bankComparisons = evaluateBankRatesForLoans(
    afford.buyNeededLoanMan,
    afford.jeonseNeededLoanMan,
    profile.loanYears
  );

  const wp1Min = commute.workplace1
    ? estimateTransitMinutes(
        {lat: complex.lat, lng: complex.lng},
        {lat: commute.workplace1.lat, lng: commute.workplace1.lng}
      )
    : null;
  const wp2Min =
    commute.enablePartner && commute.workplace2
      ? estimateTransitMinutes(
          {lat: complex.lat, lng: complex.lng},
          {lat: commute.workplace2.lat, lng: commute.workplace2.lng}
        )
      : null;

  const hasOverride = Boolean(
    override &&
      (override.salePriceMan !== undefined ||
        override.jeonsePriceMan !== undefined ||
        override.priorMortgageMan !== undefined ||
        override.monthlyMaintenanceMan !== undefined)
  );

  const dataSourceMeta = getComplexDataSourceMeta(complex, override);

  return (
    <>
      {/* Tablet slide-over backdrop (md to lg) */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="hidden md:block lg:hidden fixed inset-0 bg-slate-950/35 backdrop-blur-[1px] z-20"
      />
      <aside className="absolute inset-0 md:left-auto md:w-[390px] lg:static lg:inset-auto w-full lg:w-[420px] bg-white dark:bg-slate-900 md:border-l-2 border-slate-300 dark:border-slate-700 md:shadow-[-6px_0_24px_-4px_rgba(15,23,42,0.2)] lg:shadow-[-4px_0_16px_-4px_rgba(15,23,42,0.14)] dark:lg:shadow-[-4px_0_18px_-4px_rgba(0,0,0,0.55)] flex flex-col h-full overflow-hidden shrink-0 z-30 lg:z-20">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              {complex.isPresale && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-200 border border-violet-300 dark:border-violet-700 rounded shrink-0">
                  {complex.presaleStage ?? '분양중'}
                </span>
              )}
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {complex.name}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {complex.address}
            </p>
            {complex.isPresale && (complex.developer || complex.presaleSchedule) && (
              <p className="text-[11px] font-medium text-violet-700 dark:text-violet-300 truncate mt-1">
                {[complex.developer, complex.presaleSchedule]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="상세 패널 닫기"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums flex-wrap">
            <span>전용 {complex.areaSqm}㎡ ({complex.areaPyeong}평형)</span>
            <span aria-hidden="true">·</span>
            <span>
              {complex.isPresale
                ? `${complex.builtYear}년 입주예정`
                : `${complex.builtYear}년식`}
            </span>
            <span aria-hidden="true">·</span>
            <span>{complex.households.toLocaleString('ko-KR')}세대</span>
            {complex.googleRating && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-slate-300 font-medium">
                  <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                  {complex.googleRating.toFixed(1)}
                </span>
              </>
            )}
          </div>

          {/* Transparent Data Source & Reference Month line */}
          <div
            className={`text-[11px] font-semibold tabular-nums ${dataSourceMeta.accentTextClass}`}
          >
            {dataSourceMeta.inlineCaption}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
          <div className="flex items-center gap-2">
            {complex.isPresale ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-white bg-violet-600 border border-violet-700 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                분양중 · {complex.presaleStage ?? '분양'}
              </span>
            ) : (
              <SafetyBadge
                level={risk.level}
                label={`안전도 ${risk.levelLabel} (${risk.score}점)`}
              />
            )}
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 tabular-nums">
              {complex.isPresale
                ? `예상 전세가율 ${risk.jeonseRatioPct}%`
                : `전세가율 ${risk.jeonseRatioPct}%`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFavorite(complex)}
              aria-pressed={isFavorite}
              title={isFavorite ? '관심 단지 찜 해제' : '관심 단지 찜하기'}
              className={`min-h-[34px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                isFavorite
                  ? 'bg-rose-50 dark:bg-rose-950/70 text-rose-600 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 ${
                  isFavorite ? 'fill-rose-500 text-rose-500' : ''
                }`}
              />
              <span>{isFavorite ? '찜됨' : '찜'}</span>
            </button>

            <button
              type="button"
              onClick={() => onShareComplex(complex)}
              title="카카오톡·링크로 분석 요약 공유"
              className="min-h-[34px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>공유</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleCompare(complex.id)}
              className={`min-h-[34px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                isCompared
                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              {isCompared ? (
                <>
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>비교중</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>비교</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="px-4 pt-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-4 shrink-0 bg-slate-50 dark:bg-slate-900/60">
        {[
          {id: 'finance' as const, label: '매매·전세 자금 & 통근'},
          {id: 'risk' as const, label: '안전도·리스크 진단'},
          {id: 'checklist' as const, label: '임장 체크리스트'},
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDetailTab(tab.id)}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              detailTab === tab.id
                ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {detailTab === 'finance' && (
          <>
            {/* Actual asking price / override editor */}
            <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {dataSourceMeta.sourceLabel} ({dataSourceMeta.periodLabel}) · 직접 조정 가능
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                    {dataSourceMeta.detailNote}
                  </p>
                  {complex.dataSource === 'molit' && (
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {complex.matchedMolitName} · 최근 매매{' '}
                      {complex.latestSaleDate ?? '-'} ({complex.saleCount ?? 0}건) ·
                      전세 {complex.latestJeonseDate ?? '-'} ({complex.jeonseCount ?? 0}건)
                    </p>
                  )}
                </div>
                {hasOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateOverride(complex.id, undefined)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    초기값
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    매매가 (만원)
                  </span>
                  <input
                    type="number"
                    step={500}
                    min={5000}
                    value={afford.effectiveSaleMan}
                    onChange={(e) =>
                      onUpdateOverride(complex.id, {
                        ...override,
                        salePriceMan: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    전세가 (만원)
                  </span>
                  <input
                    type="number"
                    step={500}
                    min={3000}
                    value={afford.effectiveJeonseMan}
                    onChange={(e) =>
                      onUpdateOverride(complex.id, {
                        ...override,
                        jeonsePriceMan: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="mt-1 w-full px-2.5 py-1.5 text-xs font-mono-num bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                  />
                </label>
              </div>
            </div>

            {/* Buy vs Jeonse Side-by-Side Comparison */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                01. 내 자금 기준 매매 vs 전세 시뮬레이션
              </h3>

              <div className="grid grid-cols-2 gap-3">
                {/* Buy Card */}
                <div className="p-3 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      매매 시
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        afford.buyFitsBudget
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {afford.buyFitsBudget
                        ? '예산 내 가능'
                        : `${formatEok(afford.buyShortfallMan, true)} 초과`}
                    </span>
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatEok(afford.effectiveSaleMan)}
                  </div>
                  <dl className="space-y-1 text-xs border-t border-slate-100 dark:border-slate-700/80 pt-2">
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">필요 주담대</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatEok(afford.buyNeededLoanMan, true)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">취득세·부대비</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatEok(afford.buyClosingCostMan)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">예상 DSR</dt>
                      <dd
                        className={`font-semibold tabular-nums ${
                          afford.buyDsrPct > 40
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {afford.buyDsrPct}%
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">
                        첫 달 이자 ({profile.mortgageRate.toFixed(2)}%)
                      </dt>
                      <dd className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatMonthlyMan(afford.buyMonthlyInterestMan)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">원금 상환 / 관리비</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {formatMonthlyMan(afford.buyMonthlyPrincipalMan)} /{' '}
                        {formatMonthlyMan(afford.effectiveMaintenanceMan)}
                      </dd>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-100 dark:border-slate-700/80">
                      <dt className="font-semibold text-slate-700 dark:text-slate-300">
                        월 실주거비
                      </dt>
                      <dd className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {formatMonthlyMan(afford.buyMonthlyTotalMan)}
                      </dd>
                    </div>
                  </dl>
                </div>

                {/* Jeonse Card */}
                <div className="p-3 border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40 rounded-lg space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      전세 시
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        afford.jeonseFitsBudget
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {afford.jeonseFitsBudget
                        ? '예산 내 가능'
                        : `${formatEok(afford.jeonseShortfallMan, true)} 초과`}
                    </span>
                  </div>
                  <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {formatEok(afford.effectiveJeonseMan)}
                  </div>
                  <dl className="space-y-1 text-xs border-t border-slate-100 dark:border-slate-700/80 pt-2">
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">필요 전세대출</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatEok(afford.jeonseNeededLoanMan, true)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">매매-전세 갭</dt>
                      <dd className="font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                        {formatEok(afford.gapInvestmentMan, true)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">
                        월 이자 ({profile.jeonseRate.toFixed(2)}%)
                      </dt>
                      <dd className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        {formatMonthlyMan(afford.jeonseMonthlyInterestMan)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500 dark:text-slate-400">연 이자 / 관리비</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                        {formatEok(afford.jeonseYearlyInterestMan, true)} /{' '}
                        {formatMonthlyMan(afford.effectiveMaintenanceMan)}
                      </dd>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-slate-100 dark:border-slate-700/80">
                      <dt className="font-semibold text-slate-700 dark:text-slate-300">
                        월 실주거비
                      </dt>
                      <dd className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {formatMonthlyMan(afford.jeonseMonthlyTotalMan)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/70 p-3 rounded-lg border border-slate-200 dark:border-slate-700">
                현재 보유 현금({formatEok(profile.cashMan)}) 기준으로{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {afford.buyFitsBudget && afford.jeonseFitsBudget
                    ? '매매와 전세 모두 진입 가능합니다.'
                    : afford.jeonseFitsBudget
                    ? '전세 진입이 유리하며, 매매는 자금 추가가 필요합니다.'
                    : '두 유형 모두 현재 예산 한도를 초과합니다.'}
                </strong>{' '}
                매매 시 전세 대비 월 현금흐름 부담이{' '}
                <span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatMonthlyMan(
                    Math.max(0, afford.buyMonthlyTotalMan - afford.jeonseMonthlyTotalMan)
                  )}
                </span>{' '}
                더 발생합니다.
              </p>

              {/* Bank-by-bank Rate & Interest Comparison for this Complex */}
              <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      은행별 금리(%) · 이자납입 비교
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {bankCompareMode === 'buy'
                        ? `매매 대출 ${formatEok(afford.buyNeededLoanMan, true)} · ${profile.loanYears}년 기준`
                        : `전세 대출 ${formatEok(afford.jeonseNeededLoanMan, true)} 기준`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-900 rounded-md">
                    <button
                      type="button"
                      onClick={() => setBankCompareMode('buy')}
                      className={`px-2 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        bankCompareMode === 'buy'
                          ? 'bg-white dark:bg-slate-700 text-blue-700 dark:text-blue-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      매매
                    </button>
                    <button
                      type="button"
                      onClick={() => setBankCompareMode('jeonse')}
                      className={`px-2 py-1 text-[11px] font-semibold rounded cursor-pointer ${
                        bankCompareMode === 'jeonse'
                          ? 'bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      전세
                    </button>
                  </div>
                </div>
                <div className="px-1.5 sm:px-3 py-1.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-800/60 text-[clamp(8.5px,2.35vw,10.5px)] tracking-[-0.03em] whitespace-nowrap text-center font-medium text-amber-900 dark:text-amber-200 leading-snug">
                  ※ {BANK_RATE_DISCLAIMER}
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                  {bankComparisons.map((row) => {
                    const isApplied = activeBank?.id === row.bank.id;
                    const rate =
                      bankCompareMode === 'buy'
                        ? row.bank.mortgageRate
                        : row.bank.jeonseRate;
                    const monthlyInterest =
                      bankCompareMode === 'buy'
                        ? row.buyFirstMonthInterestMan
                        : row.jeonseMonthlyInterestMan;
                    const secondaryInfo =
                      bankCompareMode === 'buy'
                        ? `월 원리금 ${formatMonthlyMan(row.buyMonthlyPaymentMan)}`
                        : `연 이자 ${formatEok(row.jeonseYearlyInterestMan)}`;

                    return (
                      <div
                        key={row.bank.id}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                          isApplied
                            ? 'bg-blue-50/50 dark:bg-blue-950/40'
                            : 'bg-white dark:bg-slate-900'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              {row.bank.shortName}
                            </span>
                            <span className="font-mono-num text-[11px] font-bold text-blue-700 dark:text-blue-400">
                              {rate.toFixed(2)}%
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            월 이자{' '}
                            <strong className="text-amber-700 dark:text-amber-400">
                              {formatMonthlyMan(monthlyInterest)}
                            </strong>{' '}
                            · {secondaryInfo}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeProfile({
                              ...profile,
                              selectedBankId: row.bank.id,
                              mortgageRate: row.bank.mortgageRate,
                              jeonseRate: row.bank.jeonseRate,
                            })
                          }
                          className={`px-2 py-1 text-[11px] font-semibold rounded border shrink-0 cursor-pointer ${
                            isApplied
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isApplied ? '적용중' : '적용'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Commute Section */}
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                02. 맞벌이 출퇴근 거리 및 실측 경로
              </h3>
              {!commute.workplace1 && !commute.workplace2 ? (
                <div className="p-3 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg">
                  좌측 필터에서 직장 1(또는 배우자 직장)을 설정하면 예상 통근 시간과 카카오 지도 경로를 확인할 수 있습니다.
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                  {commute.workplace1 && (
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          직장 1 · {commute.workplace1.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          대중교통 예상 약{' '}
                          <span
                            className={`font-semibold ${
                              wp1Min !== null &&
                              wp1Min <= commute.maxCommuteMinutes
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {wp1Min}분
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRoute(
                            activeRouteTarget === 'wp1' ? null : 'wp1',
                            activeTravelMode
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                          activeRouteTarget === 'wp1'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Navigation className="w-3 h-3" />
                        {activeRouteTarget === 'wp1' ? '경로 숨김' : '경로 실측'}
                      </button>
                    </div>
                  )}

                  {commute.enablePartner && commute.workplace2 && (
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          직장 2 · {commute.workplace2.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          대중교통 예상 약{' '}
                          <span
                            className={`font-semibold ${
                              wp2Min !== null &&
                              wp2Min <= commute.maxCommuteMinutes
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {wp2Min}분
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRoute(
                            activeRouteTarget === 'wp2' ? null : 'wp2',
                            activeTravelMode
                          )
                        }
                        className={`px-2.5 py-1.5 text-xs font-medium rounded border inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                          activeRouteTarget === 'wp2'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        <Navigation className="w-3 h-3" />
                        {activeRouteTarget === 'wp2' ? '경로 숨김' : '경로 실측'}
                      </button>
                    </div>
                  )}

                  {activeRouteTarget && (
                    <div className="p-3 bg-blue-50/70 dark:bg-blue-950/40 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                          이동 수단 선택
                        </span>
                        <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded p-0.5">
                          {(
                            [
                              {id: 'TRANSIT', label: '대중교통'},
                              {id: 'DRIVING', label: '자동차'},
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() =>
                                onRequestRoute(activeRouteTarget, mode.id)
                              }
                              className={`px-2 py-0.5 text-[11px] font-semibold rounded cursor-pointer ${
                                activeTravelMode === mode.id
                                  ? 'bg-blue-600 text-white'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      {routeState.status === 'success' && routeState.measurement ? (
                        <div className="space-y-1">
                          <div className="text-xs text-blue-950 dark:text-blue-100 tabular-nums">
                            {routeState.measurement.source === 'kakao_navi'
                              ? '카카오내비 실측: '
                              : routeState.measurement.travelMode === 'DRIVING'
                              ? '자동차 예상 경로: '
                              : '대중교통 예상 경로: '}
                            <strong>{routeState.measurement.durationMinutes}분</strong>{' '}
                            ·{' '}
                            {(routeState.measurement.distanceMeters / 1000).toFixed(1)}
                            km
                          </div>
                          {routeState.message && (
                            <p className="text-[11px] text-blue-700/80 dark:text-blue-300/80">
                              {routeState.message}
                            </p>
                          )}
                        </div>
                      ) : routeState.status === 'empty' ||
                        routeState.status === 'error' ? (
                        <div className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 rounded px-2.5 py-2 leading-relaxed">
                          {routeState.message}
                        </div>
                      ) : (
                        <div className="text-xs text-blue-700 dark:text-blue-300">
                          지도에 경로를 계산해 표시하는 중입니다...
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Section 4: Nearby Bus / Subway / Train Walking & Cycling Routes (< 20 min) */}
            {(() => {
              const filteredTransitStations = (
                transitSnapshot?.stations ?? []
              ).filter((st) =>
                isStationWithinTransitLimit(st, transitTravelFilter)
              );

              return (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        주변 버스 · 지하철 · 기차역 이동 동선
                      </h3>
                      <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 px-1.5 py-0.5 rounded shrink-0">
                        20분 미만
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleTransitRoutes}
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border shrink-0 cursor-pointer ${
                        showTransitRoutes
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      {showTransitRoutes ? '지도 표시 중' : '지도에 표시'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-1">
                    {(
                      [
                        {id: 'both', label: '도보 + 자전거'},
                        {id: 'walking', label: '도보만'},
                        {id: 'bicycling', label: '자전거만'},
                      ] as const
                    ).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => onChangeTransitTravelFilter(mode.id)}
                        className={`flex-1 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer ${
                          transitTravelFilter === mode.id
                            ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {transitSnapshot?.loading ? (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
                      20분 미만 거리의 버스정류장·지하철·기차역을 탐색하고 있습니다...
                    </div>
                  ) : transitSnapshot && filteredTransitStations.length > 0 ? (
                    <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredTransitStations.map((st) => {
                        const isFocused = focusedTransitStationId === st.id;
                        const {showWalk, showBike} = getVisibleTransitLegs(
                          st,
                          transitTravelFilter
                        );
                        const badge =
                          st.category === 'bus'
                            ? {
                                label: '버스',
                                cls: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
                                Icon: Bus,
                              }
                            : st.category === 'subway'
                            ? {
                                label: '지하철',
                                cls: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70',
                                Icon: TrainFront,
                              }
                            : {
                                label: '기차역',
                                cls: 'bg-violet-50 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800/70',
                                Icon: TrainTrack,
                              };
                        const Icon = badge.Icon;

                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              onSelectTransitStation(isFocused ? null : st.id)
                            }
                            className={`w-full p-2.5 text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              isFocused
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <div className="min-w-0 flex items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${badge.cls}`}
                              >
                                <Icon className="w-3 h-3" />
                                {badge.label}
                              </span>
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {st.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[11px] tabular-nums shrink-0">
                              {showWalk && (
                                <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Footprints className="w-3 h-3" />
                                  {st.walking.durationMinutes}분
                                </span>
                              )}
                              {showBike && (
                                <span className="inline-flex items-center gap-0.5 font-semibold text-orange-600 dark:text-orange-400">
                                  <Bike className="w-3 h-3" />
                                  {st.bicycling.durationMinutes}분
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-500 dark:text-slate-400">
                      {transitSnapshot?.error ||
                        (showTransitRoutes
                          ? '도보·자전거 20분 미만 거리의 버스정류장·지하철·기차역이 없습니다 (20분 이상 제외).'
                          : '지도의 주변 교통 동선을 켜면 20분 미만 거리의 버스·지하철·기차역 시간과 동선이 표시됩니다.')}
                    </div>
                  )}
                </div>
              );
            })()}
          </>
        )}

        {detailTab === 'risk' && (
          <div className="space-y-4">
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  종합 안전도 점수
                </span>
                <SafetyBadge
                  level={risk.level}
                  label={`${risk.levelLabel} · ${risk.score}/100`}
                />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {risk.summary}
              </p>
            </div>

            {/* Prior Mortgage test input */}
            <div className="p-3 border border-slate-200 dark:border-slate-700 rounded-lg space-y-2">
              <label className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  등기부 선순위 근저당 입력 (만원)
                </span>
                <input
                  type="number"
                  step={500}
                  min={0}
                  value={override?.priorMortgageMan ?? complex.priorMortgageMan}
                  onChange={(e) =>
                    onUpdateOverride(complex.id, {
                      ...override,
                      priorMortgageMan: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-28 px-2.5 py-1 text-xs font-mono-num text-right bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                />
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                집주인의 기존 대출(채권최고액)을 입력하면 HUG 보증보험 한도(추정 공시가 126%, 약{' '}
                {formatEok(risk.hugLimitMan)}) 초과 여부를 즉시 진단합니다.
              </p>
            </div>

            {/* 4 Core Diagnostic Checks */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {risk.checks.map((item) => (
                <div key={item.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-num font-semibold text-slate-800 dark:text-slate-200">
                        {item.valueText}
                      </span>
                      <SafetyBadge
                        level={item.level}
                        label={
                          item.level === 'safe'
                            ? '양호'
                            : item.level === 'caution'
                            ? '주의'
                            : '위험'
                        }
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {detailTab === 'checklist' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              현장 임장 시 직접 확인한 항목을 체크해 두면{' '}
              <strong className="text-slate-900 dark:text-slate-100">후보 비교</strong>{' '}
              화면에서 단지별로 나란히 비교할 수 있습니다. (브라우저에 자동 저장)
            </p>

            <div className="border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-800">
              {[
                {
                  key: 'sunlight' as const,
                  title: '남향 채광 · 동간 거리 양호',
                  desc: '낮 시간 일조량 및 저층 조망 가림 여부',
                },
                {
                  key: 'noise' as const,
                  title: '도로 소음 · 층간소음 특이사항 없음',
                  desc: '대로변/철도 소음 및 단지 내 정숙성',
                },
                {
                  key: 'parking' as const,
                  title: '퇴근 시간대 주차 공간 여유',
                  desc: '지하주차장 엘리베이터 직결 및 이중주차 여부',
                },
                {
                  key: 'slope' as const,
                  title: '역세권 도보 평지 동선',
                  desc: '유모차·도보 이동 시 급경사/큰길 횡단 없음',
                },
                {
                  key: 'schoolAndTransit' as const,
                  title: '학군·상권·어린이집 인프라 만족',
                  desc: '초품아, 마트, 병원 등 실거주 편의성',
                },
              ].map((row) => (
                <label
                  key={row.key}
                  className="p-3 flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checklist[row.key]}
                    onChange={(e) =>
                      onUpdateChecklist(complex.id, {
                        ...checklist,
                        [row.key]: e.target.checked,
                      })
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-600 cursor-pointer"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {row.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {row.desc}
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                임장 메모 (부동산 호가, 수리 상태, 특이사항)
              </span>
              <textarea
                rows={4}
                value={checklist.memo}
                onChange={(e) =>
                  onUpdateChecklist(complex.id, {
                    ...checklist,
                    memo: e.target.value,
                  })
                }
                placeholder="예: 103동 남동향 올수리 매물 9.4억, 도배/장판 필요, 단지 내 국공립 어린이집 있음"
                className="w-full p-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </label>
          </div>
        )}
      </div>
    </aside>
    </>
  );
}
