import type {
  KakaoPlaceDocument,
  KakaoPlacesSearchOptions,
  LatLngLiteral,
} from '../types/kakaoMaps';

export interface KakaoSearchParams {
  location?: LatLngLiteral;
  radius?: number;
  size?: number;
  sortByDistance?: boolean;
}

/**
 * Search places by keyword using Kakao Maps JS SDK `services.Places` first,
 * falling back to server-side `/api/kakao/search` proxy if SDK services aren't mounted yet.
 */
export async function searchKakaoKeyword(
  keyword: string,
  params: KakaoSearchParams = {}
): Promise<KakaoPlaceDocument[]> {
  const trimmed = keyword.trim();
  if (!trimmed) return [];

  if (typeof window !== 'undefined' && window.kakao?.maps?.services?.Places) {
    const kakaoMaps = window.kakao.maps;
    const services = kakaoMaps.services!;
    const ps = new services.Places();

    const opts: KakaoPlacesSearchOptions = {
      size: params.size ?? 15,
    };
    if (params.location) {
      opts.location = new kakaoMaps.LatLng(
        params.location.lat,
        params.location.lng
      );
      if (params.radius) {
        opts.radius = Math.min(20000, Math.round(params.radius));
      }
      if (params.sortByDistance && services.SortBy?.DISTANCE) {
        opts.sort = services.SortBy.DISTANCE;
      }
    }

    return new Promise<KakaoPlaceDocument[]>((resolve, reject) => {
      ps.keywordSearch(
        trimmed,
        (data, status) => {
          if (status === services.Status.OK) {
            resolve(data ?? []);
          } else if (status === services.Status.ZERO_RESULT) {
            resolve([]);
          } else {
            reject(new Error(`Kakao keywordSearch failed: ${status}`));
          }
        },
        opts
      );
    });
  }

  // Fallback to server-side REST proxy
  const qs = new URLSearchParams({
    mode: 'keyword',
    query: trimmed,
    size: String(params.size ?? 15),
  });
  if (params.location) {
    qs.set('x', String(params.location.lng));
    qs.set('y', String(params.location.lat));
    if (params.radius) qs.set('radius', String(Math.round(params.radius)));
    if (params.sortByDistance) qs.set('sort', 'distance');
  }

  const res = await fetch(`/api/kakao/search?${qs.toString()}`);
  if (!res.ok) {
    throw new Error('카카오 장소 검색 요청에 실패했습니다.');
  }
  const payload = (await res.json()) as {
    configured?: boolean;
    documents?: KakaoPlaceDocument[];
  };
  return Array.isArray(payload.documents) ? payload.documents : [];
}

/**
 * Search places by Kakao category code (e.g. 'SW8' for Subway Stations) around a location.
 */
export async function searchKakaoCategory(
  categoryCode: string,
  params: KakaoSearchParams = {}
): Promise<KakaoPlaceDocument[]> {
  if (typeof window !== 'undefined' && window.kakao?.maps?.services?.Places) {
    const kakaoMaps = window.kakao.maps;
    const services = kakaoMaps.services!;
    const ps = new services.Places();

    const opts: KakaoPlacesSearchOptions = {
      size: params.size ?? 10,
    };
    if (params.location) {
      opts.location = new kakaoMaps.LatLng(
        params.location.lat,
        params.location.lng
      );
      if (params.radius) {
        opts.radius = Math.min(20000, Math.round(params.radius));
      }
      if (params.sortByDistance && services.SortBy?.DISTANCE) {
        opts.sort = services.SortBy.DISTANCE;
      }
    }

    return new Promise<KakaoPlaceDocument[]>((resolve, reject) => {
      ps.categorySearch(
        categoryCode,
        (data, status) => {
          if (status === services.Status.OK) {
            resolve(data ?? []);
          } else if (status === services.Status.ZERO_RESULT) {
            resolve([]);
          } else {
            reject(new Error(`Kakao categorySearch failed: ${status}`));
          }
        },
        opts
      );
    });
  }

  const qs = new URLSearchParams({
    mode: 'category',
    category: categoryCode,
    size: String(params.size ?? 10),
  });
  if (params.location) {
    qs.set('x', String(params.location.lng));
    qs.set('y', String(params.location.lat));
    if (params.radius) qs.set('radius', String(Math.round(params.radius)));
    if (params.sortByDistance) qs.set('sort', 'distance');
  }

  const res = await fetch(`/api/kakao/search?${qs.toString()}`);
  if (!res.ok) {
    throw new Error('카카오 카테고리 검색 요청에 실패했습니다.');
  }
  const payload = (await res.json()) as {
    configured?: boolean;
    documents?: KakaoPlaceDocument[];
  };
  return Array.isArray(payload.documents) ? payload.documents : [];
}
