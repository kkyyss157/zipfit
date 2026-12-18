import {
  ApartmentComplex,
  BudgetResult,
  CommuteConfig,
  ComplexOverride,
  DealMode,
  UserFinanceProfile,
} from '../types/housing';
import {
  evaluateComplexAffordability,
  formatEok,
  formatMonthlyMan,
} from './finance';
import {evaluateComplexRisk} from './risk';
import {estimateTransitMinutes} from './commute';
import {getComplexDataSourceMeta} from './dataSource';

export interface SharedLinkState {
  cashMan?: number;
  annualIncomeMan?: number;
  dealMode?: DealMode;
  districtId?: string;
  complexId?: string;
  complexName?: string;
  complexLat?: number;
  complexLng?: number;
}

const VALID_DEAL_MODES: DealMode[] = ['presale', 'both', 'buy', 'jeonse'];

/**
 * Safely parse shareable query parameters from the current browser URL.
 */
export function parseSharedLinkParams(search: string): SharedLinkState | null {
  try {
    const params = new URLSearchParams(search);
    if (!params.get('zf')) return null;

    const result: SharedLinkState = {};

    const cashRaw = Number(params.get('cash'));
    if (Number.isFinite(cashRaw) && cashRaw >= 0 && cashRaw <= 300000) {
      result.cashMan = Math.round(cashRaw);
    }

    const incRaw = Number(params.get('inc'));
    if (Number.isFinite(incRaw) && incRaw >= 0 && incRaw <= 200000) {
      result.annualIncomeMan = Math.round(incRaw);
    }

    const modeRaw = params.get('mode') as DealMode | null;
    if (modeRaw && VALID_DEAL_MODES.includes(modeRaw)) {
      result.dealMode = modeRaw;
    }

    const distRaw = params.get('dist')?.trim();
    if (distRaw && /^[0-9]{2}::(?:ALL|[0-9]{5})$/.test(distRaw)) {
      result.districtId = distRaw;
    }

    const cxId = params.get('cx')?.trim();
    if (cxId && cxId.length <= 120) {
      result.complexId = cxId;
    }

    const cxName = params.get('name')?.trim();
    if (cxName && cxName.length <= 80) {
      result.complexName = cxName;
    }

    const latRaw = Number(params.get('lat'));
    const lngRaw = Number(params.get('lng'));
    if (
      Number.isFinite(latRaw) &&
      Number.isFinite(lngRaw) &&
      latRaw >= 33 &&
      latRaw <= 39.5 &&
      lngRaw >= 124 &&
      lngRaw <= 132
    ) {
      result.complexLat = latRaw;
      result.complexLng = lngRaw;
    }

    return result;
  } catch {
    return null;
  }
}

export function buildShareUrl(options: {
  profile: UserFinanceProfile;
  dealMode: DealMode;
  districtId: string;
  complex?: ApartmentComplex | null;
}): string {
  const origin =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://zipfit.netlify.app/';
  const params = new URLSearchParams();
  params.set('zf', '1');
  params.set('cash', String(Math.round(options.profile.cashMan)));
  params.set('inc', String(Math.round(options.profile.annualIncomeMan)));
  params.set('mode', options.dealMode);
  params.set('dist', options.districtId);

  if (options.complex) {
    params.set('cx', options.complex.id);
    params.set('name', options.complex.name);
    params.set('lat', options.complex.lat.toFixed(6));
    params.set('lng', options.complex.lng.toFixed(6));
  }

  return `${origin}?${params.toString()}`;
}

export function buildComplexShareSummary(options: {
  complex: ApartmentComplex;
  profile: UserFinanceProfile;
  budget: BudgetResult;
  commute: CommuteConfig;
  override?: ComplexOverride;
  shareUrl: string;
}): string {
  const {complex, profile, budget, commute, override, shareUrl} = options;
  const afford = evaluateComplexAffordability(complex, profile, budget, override);
  const risk = evaluateComplexRisk(complex, override);
  const source = getComplexDataSourceMeta(complex, override);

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

  const lines: string[] = [
    `[ZIPFIT 집핏] ${complex.name} 주거 분석 요약`,
    `위치: ${complex.address}`,
    `규모: 전용 ${complex.areaSqm}㎡(${complex.areaPyeong}평형) · ${
      complex.isPresale ? `${complex.builtYear}년 입주예정` : `${complex.builtYear}년식`
    } · ${complex.households.toLocaleString('ko-KR')}세대`,
    '',
    complex.isPresale
      ? `분양가: ${formatEok(afford.effectiveSaleMan)} (${complex.presaleStage ?? '분양중'})`
      : `시세: 매매 ${formatEok(afford.effectiveSaleMan)} / 전세 ${formatEok(
          afford.effectiveJeonseMan
        )} (전세가율 ${risk.jeonseRatioPct}%)`,
    `안전도: ${risk.levelLabel} (${risk.score}점) · HUG 보증 ${
      risk.isHugEligible ? '가능 권역' : '초과 주의'
    }`,
    `내 예산 대비: 매매 ${
      afford.buyFitsBudget ? '가능' : '예산 초과'
    } (필요 대출 ${formatEok(afford.buyNeededLoanMan)}, 월 ${formatMonthlyMan(
      afford.buyMonthlyLoanMan
    )})`,
  ];

  if (!complex.isPresale) {
    lines.push(
      `전세 기준: ${
        afford.jeonseFitsBudget ? '가능' : '예산 초과'
      } (필요 대출 ${formatEok(afford.jeonseNeededLoanMan)}, 월 이자 ${formatMonthlyMan(
        afford.jeonseMonthlyInterestMan
      )})`
    );
  }

  if (wp1Min !== null || wp2Min !== null) {
    const commuteParts: string[] = [];
    if (wp1Min !== null && commute.workplace1) {
      commuteParts.push(`${commute.workplace1.label} 약 ${wp1Min}분`);
    }
    if (wp2Min !== null && commute.workplace2) {
      commuteParts.push(`${commute.workplace2.label} 약 ${wp2Min}분`);
    }
    lines.push(`출퇴근 예상: ${commuteParts.join(' / ')}`);
  }

  lines.push(`출처: ${source.inlineCaption}`);
  lines.push('');
  lines.push(`지도에서 바로 보기: ${shareUrl}`);

  return lines.join('\n');
}

export function buildWorkspaceShareSummary(options: {
  profile: UserFinanceProfile;
  budget: BudgetResult;
  commute: CommuteConfig;
  regionLabel: string;
  candidates: ApartmentComplex[];
  overrides: Record<string, ComplexOverride>;
  shareUrl: string;
}): string {
  const {
    profile,
    budget,
    commute,
    regionLabel,
    candidates,
    overrides,
    shareUrl,
  } = options;

  const lines: string[] = [
    `[ZIPFIT 집핏] 내 주거 조건 & 관심 단지 요약`,
    `탐색 지역: ${regionLabel}`,
    `자금 조건: 보유 현금 ${formatEok(profile.cashMan)} · 연소득 ${formatEok(
      profile.annualIncomeMan
    )}`,
    `예산 상한: 매매 ${formatEok(budget.maxBuyPriceMan, true)} / 전세 ${formatEok(
      budget.maxJeonseDepositMan,
      true
    )}`,
  ];

  if (commute.workplace1 || (commute.enablePartner && commute.workplace2)) {
    const wps: string[] = [];
    if (commute.workplace1) wps.push(`직장1 ${commute.workplace1.label}`);
    if (commute.enablePartner && commute.workplace2) {
      wps.push(`직장2 ${commute.workplace2.label}`);
    }
    lines.push(
      `출퇴근 기준: ${wps.join(' · ')} (최대 ${commute.maxCommuteMinutes}분)`
    );
  }

  if (candidates.length > 0) {
    lines.push('');
    lines.push(`관심/비교 단지 (${candidates.length}곳):`);
    candidates.slice(0, 5).forEach((c, idx) => {
      const ov = overrides[c.id];
      const sale = ov?.salePriceMan ?? c.salePriceMan;
      const jeonse = ov?.jeonsePriceMan ?? c.jeonsePriceMan;
      const risk = evaluateComplexRisk(c, ov);
      lines.push(
        `${idx + 1}. ${c.name} — 매 ${formatEok(sale, true)} / 전 ${formatEok(
          jeonse,
          true
        )} (${c.isPresale ? c.presaleStage ?? '분양중' : `안전도 ${risk.levelLabel}`})`
      );
    });
  }

  lines.push('');
  lines.push(`조건 그대로 열어보기: ${shareUrl}`);
  return lines.join('\n');
}
