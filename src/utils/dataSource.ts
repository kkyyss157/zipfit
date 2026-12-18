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
    const schedule = complex.presaleSchedule?.trim() || '모집공고 기준';
    return {
      kind: 'presale',
      sourceLabel: '분양 공고 참고',
      periodLabel: schedule,
      inlineCaption: `분양 공고 참고 · ${schedule}`,
      detailNote:
        '청약홈·시행사 분양 공고 참고가 기준이며, 타입·층·옵션에 따라 실제 분양가는 달라질 수 있습니다.',
      accentTextClass: 'text-violet-700 dark:text-violet-300',
    };
  }

  if (complex.dataSource === 'molit') {
    const saleYm = formatYearMonth(complex.latestSaleDate);
    const jeonseYm = formatYearMonth(complex.latestJeonseDate);
    const latestYm = saleYm || jeonseYm || getCurrentYearMonth();
    const totalDeals = (complex.saleCount ?? 0) + (complex.jeonseCount ?? 0);
    const countPart = totalDeals > 0 ? ` · 실거래 ${totalDeals}건` : '';

    return {
      kind: 'molit',
      sourceLabel: '국토부 실거래가',
      periodLabel: `${latestYm} 기준`,
      inlineCaption: `국토부 실거래가 · ${latestYm} 기준${countPart}`,
      detailNote: `국토교통부 최근 아파트 실거래가 공개 데이터(${latestYm} 기준${countPart})를 매칭해 반영했습니다.`,
      accentTextClass: 'text-emerald-700 dark:text-emerald-300',
    };
  }

  const fallbackYm = getCurrentYearMonth();
  return {
    kind: 'estimated',
    sourceLabel: '권역 추정 시세',
    periodLabel: `${fallbackYm} 참고`,
    inlineCaption: `권역 추정 시세 · ${fallbackYm} 참고`,
    detailNote:
      '최근 국토부 실거래 매칭 이력이 없거나 미연동 상태여서 해당 시·군·구 평균 평당가 기반으로 추정한 참고 시세입니다. 아래 시세 직접 수정에서 실제 호가를 입력할 수 있습니다.',
    accentTextClass: 'text-amber-700 dark:text-amber-300',
  };
}
