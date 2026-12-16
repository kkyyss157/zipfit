export interface BankRatePreset {
  id: string;
  bankName: string;
  shortName: string;
  category: 'major' | 'internet' | 'policy';
  mortgageRate: number;
  jeonseRate: number;
  mortgageProduct: string;
  jeonseProduct: string;
  note: string;
}

/**
 * 시중 주요 은행 및 정책금융 참고 금리 프리셋 (연 %, 우대금리 일부 반영 기준 예시)
 * 실제 적용 금리는 개인 신용점수·주거래 우대·혼합/변동형 여부에 따라 달라지며 직접 수정 가능합니다.
 */
export const BANK_RATE_PRESETS: BankRatePreset[] = [
  {
    id: 'kb',
    bankName: 'KB국민은행',
    shortName: 'KB국민',
    category: 'major',
    mortgageRate: 3.75,
    jeonseRate: 3.55,
    mortgageProduct: 'KB주택담보대출 (주기형)',
    jeonseProduct: 'KB전세금안심대출',
    note: '급여이체·카드 등 최대 0.9%p 우대 반영 시',
  },
  {
    id: 'shinhan',
    bankName: '신한은행',
    shortName: '신한',
    category: 'major',
    mortgageRate: 3.82,
    jeonseRate: 3.60,
    mortgageProduct: '신한주택대출 (5년 주기형)',
    jeonseProduct: '쏠편한 전세대출',
    note: '비대면 신청 + 급여이체 우대 반영 시',
  },
  {
    id: 'hana',
    bankName: '하나은행',
    shortName: '하나',
    category: 'major',
    mortgageRate: 3.78,
    jeonseRate: 3.58,
    mortgageProduct: '하나원큐 아파트론',
    jeonseProduct: '하나전세론 (서울보증/HF)',
    note: '모바일 원큐 우대금리 적용 기준',
  },
  {
    id: 'woori',
    bankName: '우리은행',
    shortName: '우리',
    category: 'major',
    mortgageRate: 3.85,
    jeonseRate: 3.62,
    mortgageProduct: '우리아파트론 (혼합형)',
    jeonseProduct: '우리전세론',
    note: 'WON뱅킹·청약저축 등 우대 포함 시',
  },
  {
    id: 'nh',
    bankName: 'NH농협은행',
    shortName: 'NH농협',
    category: 'major',
    mortgageRate: 3.72,
    jeonseRate: 3.50,
    mortgageProduct: 'NH모바일아파트대출',
    jeonseProduct: 'NH전세대출',
    note: '하나로고객·자동이체 우대 기준',
  },
  {
    id: 'kakaobank',
    bankName: '카카오뱅크',
    shortName: '카뱅',
    category: 'internet',
    mortgageRate: 3.65,
    jeonseRate: 3.42,
    mortgageProduct: '카카오뱅크 주담대',
    jeonseProduct: '전월세보증금대출',
    note: '중도상환수수료 면제·비대면 특화',
  },
  {
    id: 'kbank',
    bankName: '케이뱅크',
    shortName: '케이뱅크',
    category: 'internet',
    mortgageRate: 3.62,
    jeonseRate: 3.40,
    mortgageProduct: '아파트담보대출 (고정혼합)',
    jeonseProduct: '케이뱅크 전세대출',
    note: '비대면 저금리·갈아타기 우대',
  },
  {
    id: 'policy',
    bankName: '정책대출 (디딤돌·버팀목·특례)',
    shortName: '정책대출',
    category: 'policy',
    mortgageRate: 2.95,
    jeonseRate: 2.50,
    mortgageProduct: '디딤돌 / 신생아 특례대출',
    jeonseProduct: '버팀목 전세자금대출',
    note: '부부소득·주택가격 등 정책 요건 충족 시',
  },
];

export function findBankPresetById(id?: string): BankRatePreset | null {
  if (!id || id === 'custom') return null;
  return BANK_RATE_PRESETS.find((b) => b.id === id) ?? null;
}
