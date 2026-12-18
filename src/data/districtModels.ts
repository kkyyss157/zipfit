import {ApartmentComplex, DistrictPreset} from '../types/housing';
import {KOREA_REGIONS, resolveRegionSelection} from './koreaRegions';

export const DISTRICT_PRESETS: DistrictPreset[] = [
  {
    id: '11::11440',
    name: '서울 마포구',
    searchQuery: '서울특별시 마포구 아파트',
    lawdCodes: ['11440'],
    avgPricePerPyeongMan: 4450,
    avgJeonseRatio: 0.54,
    supplyPressurePct: 0.6,
  },
  {
    id: '11::11680',
    name: '서울 강남구',
    searchQuery: '서울특별시 강남구 아파트',
    lawdCodes: ['11680'],
    avgPricePerPyeongMan: 7800,
    avgJeonseRatio: 0.44,
    supplyPressurePct: 0.9,
  },
  {
    id: '41::41135',
    name: '경기 성남시 분당구',
    searchQuery: '경기도 성남시 분당구 아파트',
    lawdCodes: ['41135'],
    avgPricePerPyeongMan: 4200,
    avgJeonseRatio: 0.57,
    supplyPressurePct: 0.4,
  },
  {
    id: '26::26350',
    name: '부산 해운대구',
    searchQuery: '부산광역시 해운대구 아파트',
    lawdCodes: ['26350'],
    avgPricePerPyeongMan: 2450,
    avgJeonseRatio: 0.59,
    supplyPressurePct: 0.9,
  },
];

function matchSigunguInAddress(
  address: string,
  sigunguName: string
): boolean {
  if (address.includes(sigunguName)) return true;
  // Handle "수원시 영통구" -> address might say "영통구" or "수원시 영통구"
  const parts = sigunguName.split(' ');
  if (parts.length === 2) {
    return address.includes(parts[0]) && address.includes(parts[1]);
  }
  return false;
}

export function inferLawdCodesFromComplexes(
  complexes: ApartmentComplex[],
  fallbackDistrictId: string
): string[] {
  const found = new Set<string>();
  const region = resolveRegionSelection(fallbackDistrictId);

  for (const c of complexes) {
    const addr = c.address || '';
    // First find matching Sido by alias if present in address
    const matchedSido = KOREA_REGIONS.find((s) =>
      s.aliases.some((alias) => addr.includes(alias))
    );

    const candidateSidos = matchedSido
      ? [matchedSido]
      : [region.sido, ...KOREA_REGIONS.filter((r) => r.code !== region.sido.code)];

    for (const sido of candidateSidos) {
      if (sido.sigungu.length === 1 && matchedSido?.code === sido.code) {
        found.add(sido.sigungu[0].code);
        break;
      }
      let matchedInSido = false;
      for (const sg of sido.sigungu) {
        if (matchSigunguInAddress(addr, sg.name)) {
          found.add(sg.code);
          matchedInSido = true;
          break;
        }
      }
      if (matchedInSido) break;
    }
  }

  if (found.size > 0) {
    return Array.from(found).slice(0, 4);
  }
  return region.lawdCodes;
}

/**
 * 시·군·구(5자리 법정동코드)별 2025~2026년 기준 아파트 평균 공급평당가(만원) 및 전세가율.
 * 국토교통부 실거래가 미매칭(최근 거래 부재 등) 시 광역 시·도 평균 대신
 * 실제 시·군·구 수준에 맞춘 참고 추정치를 계산하는 데 사용됩니다.
 */
const SIGUNGU_MARKET_BASELINES: Record<
  string,
  {avgPricePerPyeongMan: number; avgJeonseRatio: number}
> = {
  // 서울특별시 25개 자치구
  '11680': {avgPricePerPyeongMan: 8200, avgJeonseRatio: 0.44}, // 강남구
  '11650': {avgPricePerPyeongMan: 8000, avgJeonseRatio: 0.45}, // 서초구
  '11710': {avgPricePerPyeongMan: 6200, avgJeonseRatio: 0.48}, // 송파구
  '11170': {avgPricePerPyeongMan: 6500, avgJeonseRatio: 0.46}, // 용산구
  '11200': {avgPricePerPyeongMan: 5300, avgJeonseRatio: 0.51}, // 성동구
  '11440': {avgPricePerPyeongMan: 4950, avgJeonseRatio: 0.52}, // 마포구
  '11215': {avgPricePerPyeongMan: 4700, avgJeonseRatio: 0.52}, // 광진구
  '11470': {avgPricePerPyeongMan: 4550, avgJeonseRatio: 0.52}, // 양천구
  '11740': {avgPricePerPyeongMan: 4350, avgJeonseRatio: 0.53}, // 강동구
  '11590': {avgPricePerPyeongMan: 4350, avgJeonseRatio: 0.54}, // 동작구
  '11560': {avgPricePerPyeongMan: 4250, avgJeonseRatio: 0.54}, // 영등포구
  '11110': {avgPricePerPyeongMan: 4100, avgJeonseRatio: 0.54}, // 종로구
  '11140': {avgPricePerPyeongMan: 4150, avgJeonseRatio: 0.54}, // 중구
  '11410': {avgPricePerPyeongMan: 3750, avgJeonseRatio: 0.56}, // 서대문구
  '11230': {avgPricePerPyeongMan: 3550, avgJeonseRatio: 0.57}, // 동대문구
  '11500': {avgPricePerPyeongMan: 3500, avgJeonseRatio: 0.57}, // 강서구
  '11290': {avgPricePerPyeongMan: 3350, avgJeonseRatio: 0.58}, // 성북구
  '11380': {avgPricePerPyeongMan: 3150, avgJeonseRatio: 0.58}, // 은평구
  '11620': {avgPricePerPyeongMan: 3150, avgJeonseRatio: 0.59}, // 관악구
  '11530': {avgPricePerPyeongMan: 3000, avgJeonseRatio: 0.59}, // 구로구
  '11350': {avgPricePerPyeongMan: 2850, avgJeonseRatio: 0.56}, // 노원구
  '11260': {avgPricePerPyeongMan: 2750, avgJeonseRatio: 0.59}, // 중랑구
  '11545': {avgPricePerPyeongMan: 2650, avgJeonseRatio: 0.60}, // 금천구
  '11305': {avgPricePerPyeongMan: 2650, avgJeonseRatio: 0.59}, // 강북구
  '11320': {avgPricePerPyeongMan: 2550, avgJeonseRatio: 0.58}, // 도봉구

  // 경기도 주요 시·군·구
  '41290': {avgPricePerPyeongMan: 5600, avgJeonseRatio: 0.49}, // 과천시
  '41135': {avgPricePerPyeongMan: 4450, avgJeonseRatio: 0.55}, // 성남시 분당구
  '41450': {avgPricePerPyeongMan: 3450, avgJeonseRatio: 0.57}, // 하남시
  '41131': {avgPricePerPyeongMan: 3350, avgJeonseRatio: 0.58}, // 성남시 수정구
  '41210': {avgPricePerPyeongMan: 3150, avgJeonseRatio: 0.58}, // 광명시
  '41117': {avgPricePerPyeongMan: 3100, avgJeonseRatio: 0.59}, // 수원시 영통구
  '41465': {avgPricePerPyeongMan: 3000, avgJeonseRatio: 0.60}, // 용인시 수지구
  '41173': {avgPricePerPyeongMan: 2950, avgJeonseRatio: 0.59}, // 안양시 동안구
  '41310': {avgPricePerPyeongMan: 2700, avgJeonseRatio: 0.60}, // 구리시
  '41430': {avgPricePerPyeongMan: 2600, avgJeonseRatio: 0.60}, // 의왕시
  '41133': {avgPricePerPyeongMan: 2600, avgJeonseRatio: 0.61}, // 성남시 중원구
  '41590': {avgPricePerPyeongMan: 2350, avgJeonseRatio: 0.61}, // 화성시
  '41115': {avgPricePerPyeongMan: 2350, avgJeonseRatio: 0.61}, // 수원시 팔달구
  '41463': {avgPricePerPyeongMan: 2250, avgJeonseRatio: 0.62}, // 용인시 기흥구
  '41281': {avgPricePerPyeongMan: 2250, avgJeonseRatio: 0.61}, // 고양시 덕양구
  '41285': {avgPricePerPyeongMan: 2150, avgJeonseRatio: 0.62}, // 고양시 일산동구
  '41287': {avgPricePerPyeongMan: 2050, avgJeonseRatio: 0.62}, // 고양시 일산서구
  '41192': {avgPricePerPyeongMan: 2150, avgJeonseRatio: 0.63}, // 부천시 원미구
  '41410': {avgPricePerPyeongMan: 2150, avgJeonseRatio: 0.62}, // 군포시
  '41111': {avgPricePerPyeongMan: 2100, avgJeonseRatio: 0.62}, // 수원시 장안구
  '41171': {avgPricePerPyeongMan: 2100, avgJeonseRatio: 0.62}, // 안양시 만안구
  '41360': {avgPricePerPyeongMan: 2050, avgJeonseRatio: 0.62}, // 남양주시
  '41570': {avgPricePerPyeongMan: 1950, avgJeonseRatio: 0.63}, // 김포시
  '41113': {avgPricePerPyeongMan: 1950, avgJeonseRatio: 0.63}, // 수원시 권선구
  '41150': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.64}, // 의정부시
  '41273': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.64}, // 안산시 단원구
  '41390': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.64}, // 시흥시
  '41480': {avgPricePerPyeongMan: 1750, avgJeonseRatio: 0.63}, // 파주시
  '41461': {avgPricePerPyeongMan: 1650, avgJeonseRatio: 0.64}, // 용인시 처인구
  '41220': {avgPricePerPyeongMan: 1550, avgJeonseRatio: 0.65}, // 평택시
  '41370': {avgPricePerPyeongMan: 1500, avgJeonseRatio: 0.65}, // 오산시
  '41610': {avgPricePerPyeongMan: 1650, avgJeonseRatio: 0.64}, // 광주시
  '41630': {avgPricePerPyeongMan: 1450, avgJeonseRatio: 0.65}, // 양주시
  '41500': {avgPricePerPyeongMan: 1350, avgJeonseRatio: 0.66}, // 이천시
  '41550': {avgPricePerPyeongMan: 1150, avgJeonseRatio: 0.68}, // 안성시
  '41650': {avgPricePerPyeongMan: 1050, avgJeonseRatio: 0.68}, // 포천시
  '41250': {avgPricePerPyeongMan: 1050, avgJeonseRatio: 0.68}, // 동두천시

  // 인천광역시
  '28185': {avgPricePerPyeongMan: 2450, avgJeonseRatio: 0.58}, // 연수구 (송도)
  '28260': {avgPricePerPyeongMan: 1950, avgJeonseRatio: 0.63}, // 서구 (청라/검단)
  '28237': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.65}, // 부평구
  '28200': {avgPricePerPyeongMan: 1750, avgJeonseRatio: 0.65}, // 남동구
  '28245': {avgPricePerPyeongMan: 1700, avgJeonseRatio: 0.65}, // 계양구
  '28177': {avgPricePerPyeongMan: 1650, avgJeonseRatio: 0.66}, // 미추홀구

  // 부산광역시
  '26500': {avgPricePerPyeongMan: 2650, avgJeonseRatio: 0.57}, // 수영구
  '26350': {avgPricePerPyeongMan: 2550, avgJeonseRatio: 0.58}, // 해운대구
  '26260': {avgPricePerPyeongMan: 2150, avgJeonseRatio: 0.61}, // 동래구
  '26290': {avgPricePerPyeongMan: 2050, avgJeonseRatio: 0.61}, // 남구
  '26470': {avgPricePerPyeongMan: 2000, avgJeonseRatio: 0.62}, // 연제구
  '26230': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.63}, // 부산진구
  '26440': {avgPricePerPyeongMan: 1650, avgJeonseRatio: 0.64}, // 강서구

  // 대구광역시
  '27260': {avgPricePerPyeongMan: 2350, avgJeonseRatio: 0.58}, // 수성구
  '27110': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.63}, // 중구
  '27290': {avgPricePerPyeongMan: 1550, avgJeonseRatio: 0.66}, // 달서구

  // 대전·광주·울산·세종
  '30200': {avgPricePerPyeongMan: 1900, avgJeonseRatio: 0.63}, // 대전 유성구
  '30170': {avgPricePerPyeongMan: 1750, avgJeonseRatio: 0.64}, // 대전 서구
  '29155': {avgPricePerPyeongMan: 1750, avgJeonseRatio: 0.65}, // 광주 남구
  '29140': {avgPricePerPyeongMan: 1650, avgJeonseRatio: 0.65}, // 광주 서구
  '31140': {avgPricePerPyeongMan: 1850, avgJeonseRatio: 0.64}, // 울산 남구
  '36110': {avgPricePerPyeongMan: 1950, avgJeonseRatio: 0.55}, // 세종시
};

export function getMarketBaselineForPlace(
  address: string,
  fallbackDistrictId: string
): {
  avgPricePerPyeongMan: number;
  avgJeonseRatio: number;
  supplyPressurePct: number;
} {
  const region = resolveRegionSelection(fallbackDistrictId);
  const addr = address || '';

  // 1. Try matching the exact sigungu from the place's real address
  const matchedSido =
    KOREA_REGIONS.find((s) => s.aliases.some((alias) => addr.includes(alias))) ??
    region.sido;

  let sigunguCode = region.sigungu?.code;
  for (const sg of matchedSido.sigungu) {
    if (matchSigunguInAddress(addr, sg.name)) {
      sigunguCode = sg.code;
      break;
    }
  }

  if (sigunguCode && SIGUNGU_MARKET_BASELINES[sigunguCode]) {
    const base = SIGUNGU_MARKET_BASELINES[sigunguCode];
    return {
      avgPricePerPyeongMan: base.avgPricePerPyeongMan,
      avgJeonseRatio: base.avgJeonseRatio,
      supplyPressurePct: matchedSido.supplyPressurePct,
    };
  }

  return {
    avgPricePerPyeongMan: matchedSido.avgPricePerPyeongMan,
    avgJeonseRatio: matchedSido.avgJeonseRatio,
    supplyPressurePct: matchedSido.supplyPressurePct,
  };
}

/**
 * 카카오 로컬 키워드 검색 결과를 기반으로 초기 참고 지표를 구성하며,
 * 이후 백엔드 /api/apartments/match 응답이 오면
 * 실제 국토교통부 실거래가 및 공동주택 기본정보로 덮어씁니다.
 *
 * 미매칭 필드는 검증 플래그(is*Verified: false)로 명시하여
 * 임의 생성된 추정 숫자를 실데이터처럼 표기하지 않습니다.
 */
export function buildComplexFromKakaoPlace(
  place: {
    id: string;
    place_name: string;
    address_name: string;
    road_address_name?: string;
    x: string;
    y: string;
  },
  districtId: string
): ApartmentComplex | null {
  const lat = Number(place.y);
  const lng = Number(place.x);
  const name = place.place_name?.trim();
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  // Prefer jibun address_name if available for accurate dong/umdNm parsing, fallback to road_address_name
  const address =
    place.address_name?.trim() || place.road_address_name?.trim() || '주소 정보';

  const baseline = getMarketBaselineForPlace(address, districtId);

  // Standard 84m2 (국민평형 33평형) reference baseline until MOLIT real-transaction area arrives
  const areaPyeong = 33;
  const areaSqm = 84.9;

  const rawSaleMan = baseline.avgPricePerPyeongMan * areaPyeong;
  const salePriceMan = Math.max(5000, Math.round(rawSaleMan / 500) * 500);

  const jeonseRatio = Math.max(0.38, Math.min(0.80, baseline.avgJeonseRatio));
  const jeonsePriceMan = Math.max(
    3000,
    Math.round((salePriceMan * jeonseRatio) / 500) * 500
  );

  // Default neutral placeholders (marked unverified via flags below)
  const households = 0;
  const builtYear = 0;
  const parkingPerUnit = 0;
  const oneYearChangePct = 0;
  const monthlyMaintenanceMan = 25;
  const twoYearSupplyPct = Number(baseline.supplyPressurePct.toFixed(1));
  // Never fabricate senior mortgage risk on apartments; user inputs actual 등기부 근저당 manually
  const priorMortgageMan = 0;

  return {
    id: place.id || `${name}-${lat.toFixed(4)}`,
    name,
    address,
    districtId,
    lat,
    lng,
    areaPyeong,
    areaSqm,
    households,
    builtYear,
    parkingPerUnit,
    salePriceMan,
    jeonsePriceMan,
    oneYearChangePct,
    monthlyMaintenanceMan,
    twoYearSupplyPct,
    priorMortgageMan,
    dataSource: 'simulation',
    isSaleVerified: false,
    isJeonseVerified: false,
    isBuiltYearVerified: false,
    isHouseholdsVerified: false,
    isParkingVerified: false,
  };
}
