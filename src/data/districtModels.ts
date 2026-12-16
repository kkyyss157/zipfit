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

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Google Places API(New) Place.searchByText 결과를 기반으로
 * 초기 시장 지표를 구성하며, 이후 백엔드 /api/apartments/match 응답이 오면
 * 실제 국토교통부 실거래가 및 공동주택 기본정보로 덮어씁니다.
 */
export function buildComplexFromGooglePlace(
  place: google.maps.places.Place,
  districtId: string
): ApartmentComplex | null {
  if (!place.location || !place.displayName) return null;

  const lat =
    typeof place.location.lat === 'function'
      ? place.location.lat()
      : Number(place.location.lat);
  const lng =
    typeof place.location.lng === 'function'
      ? place.location.lng()
      : Number(place.location.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const region = resolveRegionSelection(districtId);
  const seed = hashString(place.id || place.displayName);

  const is33 = seed % 5 !== 0;
  const areaPyeong = is33 ? 33 : 24;
  const areaSqm = is33 ? 84.9 : 59.9;

  const priceVariance = 0.84 + (seed % 35) / 100;
  const rawSaleMan =
    region.sido.avgPricePerPyeongMan * areaPyeong * priceVariance;
  const salePriceMan = Math.round(rawSaleMan / 500) * 500;

  const jeonseRatioVariance = -0.06 + ((seed >> 4) % 24) / 100;
  const jeonseRatio = Math.max(
    0.38,
    Math.min(0.83, region.sido.avgJeonseRatio + jeonseRatioVariance)
  );
  const jeonsePriceMan = Math.round((salePriceMan * jeonseRatio) / 500) * 500;

  const households = 320 + ((seed >> 2) % 22) * 110;
  const builtYear = 1994 + ((seed >> 5) % 29);
  const parkingPerUnit =
    builtYear >= 2015
      ? Number((1.25 + ((seed >> 3) % 45) / 100).toFixed(2))
      : builtYear >= 2005
      ? Number((1.02 + ((seed >> 3) % 32) / 100).toFixed(2))
      : Number((0.68 + ((seed >> 3) % 35) / 100).toFixed(2));

  const oneYearChangePct = Number(
    (-4.5 + ((seed >> 6) % 130) / 10).toFixed(1)
  );
  const monthlyMaintenanceMan = is33 ? 26 + (seed % 11) : 19 + (seed % 8);
  const twoYearSupplyPct = Number(
    Math.max(
      0.2,
      region.sido.supplyPressurePct + (((seed >> 7) % 9) - 4) * 0.15
    ).toFixed(1)
  );
  const priorMortgageMan =
    seed % 7 === 0 ? Math.round((salePriceMan * 0.14) / 500) * 500 : 0;

  return {
    id: place.id || `${place.displayName}-${lat.toFixed(4)}`,
    name: place.displayName,
    address: place.formattedAddress || '주소 정보',
    districtId,
    lat,
    lng,
    googleRating: place.rating ?? undefined,
    googleRatingCount: place.userRatingCount ?? undefined,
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
  };
}
