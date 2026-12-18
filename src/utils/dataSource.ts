import {ApartmentComplex, ComplexOverride} from '../types/housing';

export type DataSourceKind = 'override' | 'presale' | 'molit' | 'estimated';

export interface DataSourceMeta {
  kind: DataSourceKind;
  /** Short crisp source name (e.g. "국토부 실거래가", "분양 공고 참고", "권역 추정 시세") */
  sourceLabel: string;
  /** Reference period/month string (e.g. "2026.11 기준", "2026.12 참고") */
  periodLabel: string;
  /** Combined single-line caption with typographic separator */
  inlineCaption: string;
  /** Detailed transparency note for drawer/modal */
  detailNote: string;
  /** Subtle text color class for semantic emphasis without pill clutter */
  accentTextClass: string;
}

function formatYearMonth(rawDate?: string): string | null {
  if (!rawDate) return null;
  const cleaned = rawDate.trim();
  // Match YYYY-MM-DD, YYYY.MM.DD, YYYY-MM, YYYY.MM, or YYYYMM
  const match = cleaned.match(/(\d{4})[-./]?(\d{2})/);
  if (!match) return null;
  return `${match[1]}.${match[2]}`;
}

function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}.${m}`;
}

export function formatComplexSpecLine(
  complex: ApartmentComplex,
  style: 'full' | 'compact' = 'full'
): string {
  const isUnverifiedEstimate =
    !complex.isPresale &&
    !complex.isSaleVerified &&
    !complex.isJeonseVerified &&
    complex.dataSource !== 'molit';

  const parts: string[] = [];

  if (style === 'full') {
    if (complex.isLivePresalePlace) {
      parts.push(`전용 ${complex.areaSqm}㎡ 기준 (참고)`);
    } else if (isUnverifiedEstimate) {
      parts.push(`전용 ${complex.areaSqm}㎡ 기준 (${complex.areaPyeong}평형)`);
    } else {
      parts.push(`전용 ${complex.areaSqm}㎡ (${complex.areaPyeong}평형)`);
    }
  } else if (complex.isLivePresalePlace || isUnverifiedEstimate) {
    parts.push(`${complex.areaPyeong}평 기준`);
  } else {
    parts.push(`${complex.areaPyeong}평`);
  }

  const hasBuiltYear =
    complex.isBuiltYearVerified !== false &&
    Number.isFinite(complex.builtYear) &&
    complex.builtYear > 1900;
  const hasHouseholds =
    complex.isHouseholdsVerified !== false &&
    Number.isFinite(complex.households) &&
    complex.households > 0;

  if (hasBuiltYear) {
    parts.push(
      complex.isPresale
        ? `${complex.builtYear}년 입주예정`
        : style === 'full'
        ? `${complex.builtYear}년식`
        : `${complex.builtYear}년`
    );
  }

  if (hasHouseholds) {
    parts.push(`${complex.households.toLocaleString('ko-KR')}세대`);
  }

  if (!hasBuiltYear && !hasHouseholds) {
    parts.push(
      complex.isLivePresalePlace ? '세부정보 청약홈 확인' : '단지정보 미확인'
    );
  }

  return parts.join(' · ');
}

export function getComplexDataSourceMeta(
  complex: ApartmentComplex,
  override?: ComplexOverride
): DataSourceMeta {
  const hasPriceOverride = Boolean(
    override &&
      (override.salePriceMan !== undefined ||
        override.jeonsePriceMan !== undefined)
  );

  if (hasPriceOverride) {
    const ym = getCurrentYearMonth();
    return {
      kind: 'override',
      sourceLabel: '사용자 직접 입력',
      periodLabel: `${ym} 수정`,
      inlineCaption: `직접 수정 시세 · ${ym} 반영`,
      detailNote:
        '사용자가 직접 입력한 매매·전세 시세를 기준으로 예산과 안전도가 실시간 재계산되었습니다.',
      accentTextClass: 'text-blue-700 dark:text-blue-300',
    };
  }

  if (complex.isPresale) {
    if (complex.isLivePresalePlace) {
      return {
        kind: 'estimated',
        sourceLabel: '견본주택 검색 참고',
        periodLabel: '청약홈 확인 필요',
        inlineCaption: '견본주택 위치 검색 · 분양가/일정 청약홈 확인',
        detailNote:
          '카카오 장소 검색으로 찾은 견본주택(홍보관) 위치입니다. 표기된 금액은 해당 시·군·구 평균 참고가이며, 실제 분양가·세대수·청약 일정은 청약홈 입주자모집공고에서 반드시 확인해 주세요.',
        accentTextClass: 'text-amber-700 dark:text-amber-300',
      };
    }

    const schedule = complex.presaleSchedule?.trim() || '모집공고 기준';
    return {
      kind: 'presale',
      sourceLabel: '분양 공고 참고',
      periodLabel: schedule,
      inlineCaption: `분양 공고 참고 · ${schedule}`,
      detailNote:
        '청약홈·시행사 모집공고 대표 타입 참고가 기준이며, 타입·층·발코니 확장 및 옵션에 따라 실제 분양가는 달라질 수 있습니다.',
      accentTextClass: 'text-violet-700 dark:text-violet-300',
    };
  }

  if (complex.dataSource === 'molit') {
    const saleYm = formatYearMonth(complex.latestSaleDate);
    const jeonseYm = formatYearMonth(complex.latestJeonseDate);
    const hasSale =
      complex.isSaleVerified !== undefined
        ? complex.isSaleVerified
        : (complex.saleCount ?? 0) > 0;
    const hasJeonse =
      complex.isJeonseVerified !== undefined
        ? complex.isJeonseVerified
        : (complex.jeonseCount ?? 0) > 0;

    if (hasSale && hasJeonse) {
      const latestYm = saleYm || jeonseYm || getCurrentYearMonth();
      const totalDeals = (complex.saleCount ?? 0) + (complex.jeonseCount ?? 0);
      const countPart = totalDeals > 0 ? ` · 실거래 ${totalDeals}건` : '';

      return {
        kind: 'molit',
        sourceLabel: '국토부 실거래가',
        periodLabel: `${latestYm} 기준`,
        inlineCaption: `국토부 실거래가 · ${latestYm} 기준${countPart}`,
        detailNote: `국토교통부 최근 6개월 동일 면적대 매매·전세 실거래가(${latestYm} 기준${countPart})를 매칭해 반영했습니다.`,
        accentTextClass: 'text-emerald-700 dark:text-emerald-300',
      };
    }

    if (hasSale) {
      const ym = saleYm || getCurrentYearMonth();
      const cnt = complex.saleCount ?? 0;
      return {
        kind: 'molit',
        sourceLabel: '국토부 매매 실거래',
        periodLabel: `${ym} 기준 · 전세 추정`,
        inlineCaption: `국토부 매매 실거래(${ym}${cnt > 0 ? ` · ${cnt}건` : ''}) · 전세 추정`,
        detailNote: `국토교통부 최근 6개월 매매 실거래(${cnt}건)를 반영했습니다. 동일 면적대 최근 전세 실거래가 없어 해당 시·군·구 평균 전세가율로 전세가를 추정했습니다.`,
        accentTextClass: 'text-emerald-700 dark:text-emerald-300',
      };
    }

    if (hasJeonse) {
      const ym = jeonseYm || getCurrentYearMonth();
      const cnt = complex.jeonseCount ?? 0;
      return {
        kind: 'molit',
        sourceLabel: '국토부 전세 실거래',
        periodLabel: `${ym} 기준 · 매매 추정`,
        inlineCaption: `국토부 전세 실거래(${ym}${cnt > 0 ? ` · ${cnt}건` : ''}) · 매매 추정`,
        detailNote: `국토교통부 최근 6개월 전세 실거래(${cnt}건)를 반영했습니다. 동일 면적대 최근 매매 실거래가 없어 해당 시·군·구 평균 전세가율로 매매가를 추정했습니다.`,
        accentTextClass: 'text-emerald-700 dark:text-emerald-300',
      };
    }
  }

  const fallbackYm = getCurrentYearMonth();
  return {
    kind: 'estimated',
    sourceLabel: '시·군·구 추정 시세',
    periodLabel: `${fallbackYm} 참고`,
    inlineCaption: `시·군·구 추정 시세 · ${fallbackYm} 참고`,
    detailNote:
      '최근 6개월 국토부 실거래 매칭 이력이 없거나 미연동 상태여서 해당 시·군·구 평균 시세 기준으로 산출한 참고가입니다. 아래에서 실제 호가를 직접 입력해 재계산할 수 있습니다.',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
  };
}
