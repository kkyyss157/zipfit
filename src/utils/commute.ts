export interface LatLngPoint {
  lat: number;
  lng: number;
}

export const WORKPLACE_PRESET_QUERIES: {id: string; label: string; query: string}[] = [
  {id: 'gangnam', label: '강남역', query: '강남역 지하철역 서울'},
  {id: 'yeouido', label: '여의도역', query: '여의도역 지하철역 서울'},
  {id: 'gwanghwamun', label: '광화문역', query: '광화문역 지하철역 서울'},
  {id: 'pangyo', label: '판교역', query: '판교역 신분당선 성남'},
  {id: 'magok', label: '마곡역', query: '마곡역 서울 강서구'},
  {id: 'jamsil', label: '잠실역', query: '잠실역 지하철역 서울'},
];

export function haversineKm(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * 서울/수도권 대중교통 도어투도어 예상 통근 시간 (분)
 * - 도보 접근 + 대기(약 11분) + 직선거리 기반 우회계수(1.28) / 도시철도 표정속도(약 28~34km/h)
 */
export function estimateTransitMinutes(
  origin: LatLngPoint,
  destination: LatLngPoint
): number {
  const straightKm = haversineKm(origin, destination);
  if (straightKm < 0.8) {
    return Math.max(6, Math.round(straightKm * 14));
  }
  const effectiveKm = straightKm * 1.28;
  const speedKmPerMin = straightKm > 12 ? 0.56 : 0.46; // 장거리 광역 급행/신분당선 가중
  const accessOverheadMin = straightKm > 4 ? 12 : 8;
  return Math.max(10, Math.round(accessOverheadMin + effectiveKm / speedKmPerMin));
}
