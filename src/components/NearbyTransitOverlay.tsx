import {useEffect, useMemo, useRef, useState} from 'react';
import {Bike, Bus, Footprints, TrainFront, TrainTrack, X} from 'lucide-react';
import {
  KakaoCustomOverlay,
  useKakaoMap,
  useKakaoMapsSdk,
} from './KakaoMapProvider';
import type {
  KakaoPlaceDocument,
  KakaoPolylineInstance,
  LatLngLiteral,
} from '../types/kakaoMaps';
import {searchKakaoCategory, searchKakaoKeyword} from '../utils/kakaoPlaces';

export type TransitCategory = 'bus' | 'subway' | 'train';
export type TransitCategoryFilter = 'all' | TransitCategory;
export type TransitTravelFilter = 'both' | 'walking' | 'bicycling';

/** 20분 이상 거리는 제외하고 20분 미만(1~19분) 이동 동선만 표시 */
export const MAX_TRANSIT_MINUTES = 20;

export interface TransitLegEstimate {
  distanceMeters: number;
  durationMinutes: number;
  source: 'routes_api' | 'estimated';
}

export interface NearbyTransitStation {
  id: string;
  name: string;
  category: TransitCategory;
  lat: number;
  lng: number;
  straightMeters: number;
  walking: TransitLegEstimate;
  bicycling: TransitLegEstimate;
}

export interface NearbyTransitSnapshot {
  complexId: string;
  loading: boolean;
  error: string | null;
  stations: NearbyTransitStation[];
}

interface NearbyTransitOverlayProps {
  complexId: string | null;
  origin: LatLngLiteral | null;
  enabled: boolean;
  categoryFilter: TransitCategoryFilter;
  travelFilter: TransitTravelFilter;
  focusedStationId: string | null;
  onSelectStation: (stationId: string | null) => void;
  onSnapshotChange: (snapshot: NearbyTransitSnapshot) => void;
}

function haversineMeters(a: LatLngLiteral, b: LatLngLiteral): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

function estimateLeg(
  straightMeters: number,
  mode: 'WALKING' | 'BICYCLING'
): TransitLegEstimate {
  const detour = mode === 'WALKING' ? 1.28 : 1.32;
  const meters = Math.max(30, Math.round(straightMeters * detour));
  // Walking ~4.2 km/h (70m/min), Cycling ~14.5 km/h (240m/min)
  const speedMPerMin = mode === 'WALKING' ? 70 : 240;
  const durationMinutes = Math.max(1, Math.round(meters / speedMPerMin));
  return {
    distanceMeters: meters,
    durationMinutes,
    source: 'estimated',
  };
}

function buildCurvedPath(
  origin: LatLngLiteral,
  dest: LatLngLiteral,
  curveSign: number
): LatLngLiteral[] {
  const steps = 16;
  const dx = dest.lng - origin.lng;
  const dy = dest.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;
  const perpLat = (-dx / len) * Math.min(len * 0.18, 0.0014) * curveSign;
  const perpLng = (dy / len) * Math.min(len * 0.18, 0.0014) * curveSign;

  const pts: LatLngLiteral[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const arc = Math.sin(t * Math.PI);
    pts.push({
      lat: origin.lat + dy * t + perpLat * arc,
      lng: origin.lng + dx * t + perpLng * arc,
    });
  }
  return pts;
}

export function getVisibleTransitLegs(
  station: NearbyTransitStation,
  travelFilter: TransitTravelFilter
): {showWalk: boolean; showBike: boolean} {
  const showWalk =
    travelFilter !== 'bicycling' &&
    station.walking.durationMinutes < MAX_TRANSIT_MINUTES;
  const showBike =
    travelFilter !== 'walking' &&
    station.bicycling.durationMinutes < MAX_TRANSIT_MINUTES;
  return {showWalk, showBike};
}

export function isStationWithinTransitLimit(
  station: NearbyTransitStation,
  travelFilter: TransitTravelFilter
): boolean {
  const {showWalk, showBike} = getVisibleTransitLegs(station, travelFilter);
  return showWalk || showBike;
}

function StationMarkerItem({
  station,
  travelFilter,
  isFocused,
  onSelect,
}: {
  station: NearbyTransitStation;
  travelFilter: TransitTravelFilter;
  isFocused: boolean;
  onSelect: (stationId: string | null) => void;
}) {
  const categoryStyle =
    station.category === 'bus'
      ? {
          badge: 'bg-emerald-600 text-white border-emerald-700',
          idle: 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-emerald-500',
          tag: '버스',
          Icon: Bus,
        }
      : station.category === 'subway'
      ? {
          badge: 'bg-blue-600 text-white border-blue-700',
          idle: 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-blue-500',
          tag: '지하철',
          Icon: TrainFront,
        }
      : {
          badge: 'bg-violet-600 text-white border-violet-700',
          idle: 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-violet-500',
          tag: '기차역',
          Icon: TrainTrack,
        };

  const Icon = categoryStyle.Icon;
  const {showWalk, showBike} = getVisibleTransitLegs(station, travelFilter);

  if (!showWalk && !showBike) return null;

  return (
    <>
      <KakaoCustomOverlay
        position={{lat: station.lat, lng: station.lng}}
        zIndex={isFocused ? 55 : 32}
      >
        <div
          role="button"
          tabIndex={0}
          title={`${categoryStyle.tag} · ${station.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(isFocused ? null : station.id);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelect(isFocused ? null : station.id);
            }
          }}
          className={`px-2 py-1 rounded-lg border-2 shadow-md transition-all duration-150 cursor-pointer select-none whitespace-nowrap tabular-nums ${
            isFocused
              ? `${categoryStyle.badge} scale-105`
              : `${categoryStyle.idle} hover:scale-105`
          }`}
        >
          <div className="flex items-center gap-1 text-[11px] font-bold leading-tight">
            <Icon className="w-3 h-3 shrink-0" />
            <span className="max-w-[115px] truncate">{station.name}</span>
          </div>
          <div
            className={`mt-0.5 flex items-center gap-1.5 text-[10px] font-semibold ${
              isFocused ? 'text-white/95' : 'text-slate-700 dark:text-slate-300'
            }`}
          >
            {showWalk && (
              <span
                className={`inline-flex items-center gap-0.5 ${
                  isFocused
                    ? 'text-emerald-100'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                <Footprints className="w-2.5 h-2.5" />
                {station.walking.durationMinutes}분
              </span>
            )}
            {showWalk && showBike && <span className="opacity-50">/</span>}
            {showBike && (
              <span
                className={`inline-flex items-center gap-0.5 ${
                  isFocused
                    ? 'text-amber-100'
                    : 'text-orange-600 dark:text-orange-400'
                }`}
              >
                <Bike className="w-2.5 h-2.5" />
                {station.bicycling.durationMinutes}분
              </span>
            )}
          </div>
        </div>
      </KakaoCustomOverlay>

      {isFocused && (
        <KakaoCustomOverlay
          position={{lat: station.lat, lng: station.lng}}
          xAnchor={0.5}
          yAnchor={1.35}
          zIndex={65}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-[230px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-1.5 text-slate-900 dark:text-slate-100 tabular-nums"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                  {categoryStyle.tag}
                </span>
                <span className="text-xs font-bold truncate">{station.name}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelect(null)}
                aria-label="교통 정보 닫기"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
              {showWalk && (
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                    <Footprints className="w-3 h-3" />
                    도보 이동
                  </span>
                  <span>
                    <strong>{station.walking.durationMinutes}분</strong> ·{' '}
                    {station.walking.distanceMeters}m{' '}
                    <span className="text-[10px] text-slate-400">(예상)</span>
                  </span>
                </div>
              )}
              {showBike && (
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-orange-600 dark:text-orange-400">
                    <Bike className="w-3 h-3" />
                    자전거 이동
                  </span>
                  <span>
                    <strong>{station.bicycling.durationMinutes}분</strong> ·{' '}
                    {station.bicycling.distanceMeters}m{' '}
                    <span className="text-[10px] text-slate-400">(예상)</span>
                  </span>
                </div>
              )}
            </div>
          </div>
        </KakaoCustomOverlay>
      )}
    </>
  );
}

export function NearbyTransitOverlay({
  complexId,
  origin,
  enabled,
  categoryFilter,
  travelFilter,
  focusedStationId,
  onSelectStation,
  onSnapshotChange,
}: NearbyTransitOverlayProps) {
  const map = useKakaoMap();
  const {isLoaded, restConfigured} = useKakaoMapsSdk();

  const [stations, setStations] = useState<NearbyTransitStation[]>([]);
  const stationCacheRef = useRef<Record<string, NearbyTransitStation[]>>({});
  const inFlightStationRef = useRef<{
    key: string;
    promise: Promise<NearbyTransitStation[]>;
  } | null>(null);
  const polylinesRef = useRef<KakaoPolylineInstance[]>([]);

  const onSnapshotChangeRef = useRef(onSnapshotChange);
  onSnapshotChangeRef.current = onSnapshotChange;

  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const canSearch = isLoaded || restConfigured;

  // 1. Fetch nearby subway stations (SW8), bus stops, and train stations via Kakao Places
  useEffect(() => {
    if (
      !enabled ||
      !complexId ||
      originLat === null ||
      originLng === null ||
      !canSearch
    ) {
      setStations([]);
      if (complexId) {
        onSnapshotChangeRef.current({
          complexId,
          loading: false,
          error: null,
          stations: [],
        });
      }
      return;
    }

    const cached = stationCacheRef.current[complexId];
    if (cached) {
      setStations(cached);
      onSnapshotChangeRef.current({
        complexId,
        loading: false,
        error: null,
        stations: cached,
      });
      return;
    }

    let cancelled = false;
    onSnapshotChangeRef.current({
      complexId,
      loading: true,
      error: null,
      stations: [],
    });

    const center = {lat: originLat, lng: originLng};

    const runSearch = async (): Promise<NearbyTransitStation[]> => {
      const [subwayRes, busRes, trainRes] = await Promise.allSettled([
        searchKakaoCategory('SW8', {
          location: center,
          radius: 3600,
          size: 8,
          sortByDistance: true,
        }),
        searchKakaoKeyword('버스정류장', {
          location: center,
          radius: 1500,
          size: 8,
          sortByDistance: true,
        }),
        searchKakaoKeyword('기차역', {
          location: center,
          radius: 4500,
          size: 6,
          sortByDistance: true,
        }),
      ]);

      const seenIds = new Set<string>();
      const collected: NearbyTransitStation[] = [];

      const pushDocs = (
        result: PromiseSettledResult<KakaoPlaceDocument[]>,
        category: TransitCategory,
        limit: number
      ) => {
        if (result.status !== 'fulfilled') return;
        let added = 0;
        for (const doc of result.value ?? []) {
          if (added >= limit) break;
          const lat = Number(doc.y);
          const lng = Number(doc.x);
          const name = doc.place_name?.trim();
          const pid = doc.id || `${category}-${name}-${lat}`;
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !name) continue;
          if (seenIds.has(pid)) continue;

          // Filter false positives for keyword-based train station search
          if (
            category === 'train' &&
            !doc.category_name?.includes('기차역') &&
            !doc.category_name?.includes('철도') &&
            !name.endsWith('역')
          ) {
            continue;
          }

          const dist = Math.round(haversineMeters(center, {lat, lng}));
          const walking = estimateLeg(dist, 'WALKING');
          const bicycling = estimateLeg(dist, 'BICYCLING');
          if (
            walking.durationMinutes >= MAX_TRANSIT_MINUTES &&
            bicycling.durationMinutes >= MAX_TRANSIT_MINUTES
          ) {
            continue;
          }

          seenIds.add(pid);
          collected.push({
            id: pid,
            name,
            category,
            lat,
            lng,
            straightMeters: dist,
            walking,
            bicycling,
          });
          added += 1;
        }
      };

      pushDocs(subwayRes, 'subway', 3);
      pushDocs(busRes, 'bus', 3);
      pushDocs(trainRes, 'train', 2);

      return collected;
    };

    let activePromise: Promise<NearbyTransitStation[]>;
    if (inFlightStationRef.current?.key === complexId) {
      activePromise = inFlightStationRef.current.promise;
    } else {
      activePromise = runSearch();
      inFlightStationRef.current = {key: complexId, promise: activePromise};
    }

    activePromise
      .then((found) => {
        if (cancelled) return;
        if (inFlightStationRef.current?.key === complexId) {
          inFlightStationRef.current = null;
        }
        stationCacheRef.current[complexId] = found;
        setStations(found);
        onSnapshotChangeRef.current({
          complexId,
          loading: false,
          error:
            found.length === 0
              ? '도보·자전거 20분 미만 거리의 버스·지하철·기차역을 찾지 못했습니다.'
              : null,
          stations: found,
        });

        // Smoothly fit bounds to apartment + <20min hubs
        if (map && found.length > 0 && window.kakao?.maps) {
          const kakaoMaps = window.kakao.maps;
          const nearbyForBounds = found.filter((s) =>
            isStationWithinTransitLimit(s, 'both')
          );
          const targets =
            nearbyForBounds.length > 0 ? nearbyForBounds : found.slice(0, 2);
          const bounds = new kakaoMaps.LatLngBounds();
          bounds.extend(new kakaoMaps.LatLng(center.lat, center.lng));
          targets.forEach((s) =>
            bounds.extend(new kakaoMaps.LatLng(s.lat, s.lng))
          );
          map.setBounds(bounds, 72, 72, 72, 72);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (inFlightStationRef.current?.key === complexId) {
          inFlightStationRef.current = null;
        }
        stationCacheRef.current[complexId] = [];
        setStations([]);
        onSnapshotChangeRef.current({
          complexId,
          loading: false,
          error: '주변 교통시설을 불러오는 중 오류가 발생했습니다.',
          stations: [],
        });
        console.error('Kakao nearby transit search failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, complexId, originLat, originLng, canSearch, map]);

  // 2. Visible stations filtered by category AND strictly < 20 min limit
  const visibleStations = useMemo(() => {
    return stations.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) {
        return false;
      }
      return isStationWithinTransitLimit(s, travelFilter);
    });
  }, [stations, categoryFilter, travelFilter]);

  useEffect(() => {
    if (
      focusedStationId &&
      !visibleStations.some((s) => s.id === focusedStationId)
    ) {
      onSelectStationRef.current(null);
    }
  }, [focusedStationId, visibleStations]);

  // 3. Render walking (emerald shortdot) & cycling (orange solid) polylines on Kakao Map
  useEffect(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    if (
      !enabled ||
      !map ||
      !complexId ||
      originLat === null ||
      originLng === null ||
      visibleStations.length === 0 ||
      !window.kakao?.maps
    ) {
      return;
    }

    const kakaoMaps = window.kakao.maps;
    const originPt = {lat: originLat, lng: originLng};
    const activeModes: Array<'WALKING' | 'BICYCLING'> =
      travelFilter === 'both'
        ? ['WALKING', 'BICYCLING']
        : travelFilter === 'walking'
        ? ['WALKING']
        : ['BICYCLING'];

    const nextLines: KakaoPolylineInstance[] = [];

    for (const st of visibleStations) {
      const isFocused = focusedStationId === st.id;
      const isDimmed = focusedStationId !== null && !isFocused;
      const {showWalk, showBike} = getVisibleTransitLegs(st, travelFilter);

      for (const mode of activeModes) {
        if (mode === 'WALKING' && !showWalk) continue;
        if (mode === 'BICYCLING' && !showBike) continue;

        const curved = buildCurvedPath(
          originPt,
          {lat: st.lat, lng: st.lng},
          mode === 'BICYCLING' ? 1 : -1
        );
        const path = curved.map((pt) => new kakaoMaps.LatLng(pt.lat, pt.lng));
        const isWalking = mode === 'WALKING';

        const line = new kakaoMaps.Polyline({
          map,
          path,
          strokeColor: isWalking ? '#059669' : '#EA580C',
          strokeOpacity: isDimmed ? 0.25 : isFocused ? 0.95 : 0.8,
          strokeWeight: isFocused ? 5 : isWalking ? 3.5 : 3.5,
          strokeStyle: isWalking ? 'shortdot' : 'solid',
          endArrow: !isWalking,
          zIndex: isFocused ? 30 : 18,
        });
        nextLines.push(line);
      }
    }

    polylinesRef.current = nextLines;

    return () => {
      nextLines.forEach((p) => p.setMap(null));
    };
  }, [
    enabled,
    map,
    complexId,
    originLat,
    originLng,
    visibleStations,
    travelFilter,
    focusedStationId,
  ]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  if (!enabled || !complexId || originLat === null || originLng === null) {
    return null;
  }

  return (
    <>
      {visibleStations.map((station) => (
        <StationMarkerItem
          key={station.id}
          station={station}
          travelFilter={travelFilter}
          isFocused={focusedStationId === station.id}
          onSelect={onSelectStation}
        />
      ))}
    </>
  );
}
