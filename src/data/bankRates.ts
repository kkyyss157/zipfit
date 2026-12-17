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
 * 2026년 12월 현시세 기준 시중 주요 은행·인터넷은행·정책금융 참고 금리 프리셋 (연 %)
 * - 5대 시중은행 5년 고정(주기·혼합형) 약 4.27~6.36% / 6개월 변동 약 4.51~6.65% 구간 중 우대금리 반영 실효 참고치
 * - 실제 적용 금리는 개인 신용점수·주거래 우대·변동/고정 여부에 따라 달라지며 직접 수정 가능합니다.
 */
export const BANK_RATE_PRESETS: BankRatePreset[] = [
  {
    id: 'kb',
    bankName: 'KB국민은행',
    shortName: 'KB국민',
    category: 'major',
    mortgageRate: 4.35,
    jeonseRate: 4.25,
    mortgageProduct: 'KB주택담보대출 (5년 주기형)',
    jeonseProduct: 'KB전세금안심대출',
    note: '2026.12 기준 · 급여이체·카드 등 우대 반영 실효 참고치',
  },
  {
    id: 'shinhan',
    bankName: '신한은행',
    shortName: '신한',
    category: 'major',
    mortgageRate: 4.38,
    jeonseRate: 4.28,
    mortgageProduct: '신한주택대출 (5년 주기형)',
    jeonseProduct: '쏠편한 전세대출',
    note: '2026.12 기준 · 비대면 신청 + 급여이체 우대 반영 시',
  },
  {
    id: 'hana',
    bankName: '하나은행',
    shortName: '하나',
    category: 'major',
    mortgageRate: 4.42,
    jeonseRate: 4.32,
    mortgageProduct: '하나원큐 아파트론 (5년 혼합형)',
    jeonseProduct: '하나전세론 (서울보증/HF)',
    note: '2026.12 기준 · 모바일 원큐 우대금리 적용 기준',
  },
  {
    id: 'woori',
    bankName: '우리은행',
    shortName: '우리',
    category: 'major',
    mortgageRate: 4.36,
    jeonseRate: 4.20,
    mortgageProduct: '우리WON주택대출 (5년 주기형)',
    jeonseProduct: '우리전세론',
    note: '2026.12 기준 · 가계이자 완화 우대 및 WON뱅킹 반영',
  },
  {
    id: 'nh',
    bankName: 'NH농협은행',
    shortName: 'NH농협',
    category: 'major',
    mortgageRate: 4.32,
    jeonseRate: 4.24,
    mortgageProduct: 'NH모바일아파트대출 (주기형)',
    jeonseProduct: 'NH전세대출',
    note: '2026.12 기준 · 하나로고객·자동이체 우대 반영 시',
  },
  {
    id: 'kakaobank',
    bankName: '카카오뱅크',
    shortName: '카뱅',
    category: 'internet',
    mortgageRate: 4.29,
    jeonseRate: 4.12,
    mortgageProduct: '카카오뱅크 주담대 (주기형)',
    jeonseProduct: '전월세보증금대출',
    note: '2026.12 기준 · 중도상환해약금 면제 연장(~2027.06)',
  },
  {
    id: 'kbank',
    bankName: '케이뱅크',
    shortName: '케이뱅크',
    category: 'internet',
    mortgageRate: 4.27,
    jeonseRate: 4.08,
    mortgageProduct: '아파트담보대출 (5년 고정혼합)',
    jeonseProduct: '케이뱅크 전세대출',
    note: '2026.12 기준 · 비대면 우대·갈아타기 기준',
  },
  {
    id: 'bogeumjari',
    bankName: '한국주택금융공사 (보금자리론)',
    shortName: '보금자리론',
    category: 'policy',
    mortgageRate: 5.20,
    jeonseRate: 4.20,
    mortgageProduct: '아낌e-보금자리론 (30년 기본)',
    jeonseProduct: 'HF 우대 적용 시 최저대 참고',
    note: '2026.12 고시 · 30년 기본 5.20% (중복 우대 최대 1.0%p 시 4.20%)',
  },
  {
    id: 'policy',
    bankName: '정책대출 (디딤돌·버팀목·특례)',
    shortName: '정책대출',
    category: 'policy',
    mortgageRate: 3.40,
    jeonseRate: 2.90,
    mortgageProduct: '디딤돌 (2.85~4.15%) · 신생아 특례',
    jeonseProduct: '버팀목 전세 (2.50~3.50%)',
    note: '2026.12 기금 고시 · 소득·주택가격·자녀수 요건 충족 시',
  },
];

export const BANK_RATE_DISCLAIMER =
  '아래의 금리는 참고자료이므로 각 개인의 금리는 은행에 직접 확인하시기 바랍니다.';

export function findBankPresetById(id?: string): BankRatePreset | null {
  if (!id || id === 'custom') return null;
  return BANK_RATE_PRESETS.find((b) => b.id === id) ?? null;
}
