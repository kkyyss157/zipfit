import {useEffect, useMemo, useRef, useState} from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {Bike, Bus, Footprints, TrainFront, TrainTrack} from 'lucide-react';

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

interface CachedRoutePath {
  path: google.maps.LatLngLiteral[];
  distanceMeters: number;
  durationMinutes: number;
  source: 'routes_api' | 'estimated';
}

interface NearbyTransitOverlayProps {
  complexId: string | null;
  origin: google.maps.LatLngLiteral | null;
  enabled: boolean;
  categoryFilter: TransitCategoryFilter;
  travelFilter: TransitTravelFilter;
  focusedStationId: string | null;
  onSelectStation: (stationId: string | null) => void;
  onSnapshotChange: (snapshot: NearbyTransitSnapshot) => void;
}

function haversineMeters(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral
): number {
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
  origin: google.maps.LatLngLiteral,
  dest: google.maps.LatLngLiteral,
  curveSign: number
): google.maps.LatLngLiteral[] {
  const steps = 16;
  const dx = dest.lng - origin.lng;
  const dy = dest.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;
  // Perpendicular vector scaled smoothly with distance
  const perpLat = (-dx / len) * Math.min(len * 0.18, 0.0014) * curveSign;
  const perpLng = (dy / len) * Math.min(len * 0.18, 0.0014) * curveSign;

  const pts: google.maps.LatLngLiteral[] = [];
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

function extractPlaceLatLng(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): google.maps.LatLngLiteral | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {lat, lng};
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
  const [markerRef, marker] = useAdvancedMarkerRef();

  const categoryStyle =
    station.category === 'bus'
      ? {
          badge: 'bg-emerald-600 text-white border-emerald-700',
          idle: 'bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border-emerald-500',
          tag: '버스',
          Icon: Bus,
        }
      : station.category === 'subway'
      ? {
          badge: 'bg-blue-600 text-white border-blue-700',
          idle: 'bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border-blue-500',
          tag: '지하철',
          Icon: TrainFront,
        }
      : {
          badge: 'bg-violet-600 text-white border-violet-700',
          idle: 'bg-white/95 dark:bg-slate-900/95 text-slate-900 dark:text-slate-100 border-violet-500',
          tag: '기차역',
          Icon: TrainTrack,
        };

  const Icon = categoryStyle.Icon;
  const {showWalk, showBike} = getVisibleTransitLegs(station, travelFilter);

  if (!showWalk && !showBike) return null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{lat: station.lat, lng: station.lng}}
        title={`${categoryStyle.tag} · ${station.name}`}
        zIndex={isFocused ? 55 : 32}
        onClick={() => onSelect(isFocused ? null : station.id)}
      >
        <div
          className={`px-2 py-1 rounded-lg border-2 shadow-md transition-all duration-150 cursor-pointer select-none whitespace-nowrap tabular-nums ${
            isFocused
              ? `${categoryStyle.badge} scale-110`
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
      </AdvancedMarker>

      {isFocused && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-0.5 space-y-1.5 text-slate-900 tabular-nums">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                {categoryStyle.tag}
              </span>
              <span className="text-xs font-bold truncate">{station.name}</span>
            </div>
            <div className="text-[11px] text-slate-600 space-y-0.5">
              {showWalk && (
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <Footprints className="w-3 h-3" />
                    도보 이동
                  </span>
                  <span>
                    <strong>{station.walking.durationMinutes}분</strong> ·{' '}
                    {station.walking.distanceMeters}m{' '}
                    <span className="text-[10px] text-slate-400">
                      ({station.walking.source === 'routes_api' ? '실측' : '예상'})
                    </span>
                  </span>
                </div>
              )}
              {showBike && (
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-orange-600">
                    <Bike className="w-3 h-3" />
                    자전거 이동
                  </span>
                  <span>
                    <strong>{station.bicycling.durationMinutes}분</strong> ·{' '}
                    {station.bicycling.distanceMeters}m{' '}
                    <span className="text-[10px] text-slate-400">
                      (
                      {station.bicycling.source === 'routes_api'
                        ? '실측'
                        : '예상'}
                      )
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>
        </InfoWindow>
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
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [stations, setStations] = useState<NearbyTransitStation[]>([]);
  const [routeCacheVersion, setRouteCacheVersion] = useState(0);

  const stationCacheRef = useRef<Record<string, NearbyTransitStation[]>>({});
  const inFlightStationRef = useRef<{
    key: string;
    promise: Promise<NearbyTransitStation[]>;
  } | null>(null);

  const routeCacheRef = useRef<Record<string, CachedRoutePath>>({});
  const inFlightRouteRef = useRef<Record<string, boolean>>({});
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const onSnapshotChangeRef = useRef(onSnapshotChange);
  onSnapshotChangeRef.current = onSnapshotChange;

  const onSelectStationRef = useRef(onSelectStation);
  onSelectStationRef.current = onSelectStation;

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;

  // 1. Fetch nearby bus stops, subway stations, and train stations for the selected apartment
  useEffect(() => {
    if (
      !enabled ||
      !complexId ||
      originLat === null ||
      originLng === null ||
      !placesLib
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
      const commonFields = ['id', 'displayName', 'location', 'types', 'primaryType'];
      const [busRes, subwayRes, trainRes] = await Promise.allSettled([
        placesLib.Place.searchNearby({
          fields: commonFields,
          includedTypes: ['bus_stop', 'bus_station'],
          locationRestriction: {center, radius: 1500},
          maxResultCount: 6,
          rankPreference: 'DISTANCE',
          language: 'ko',
          region: 'kr',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchNearbyRequest),
        placesLib.Place.searchNearby({
          fields: commonFields,
          includedTypes: ['subway_station', 'light_rail_station'],
          locationRestriction: {center, radius: 3800},
          maxResultCount: 6,
          rankPreference: 'DISTANCE',
          language: 'ko',
          region: 'kr',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchNearbyRequest),
        placesLib.Place.searchNearby({
          fields: commonFields,
          includedTypes: ['train_station'],
          locationRestriction: {center, radius: 4600},
          maxResultCount: 6,
          rankPreference: 'DISTANCE',
          language: 'ko',
          region: 'kr',
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchNearbyRequest),
      ]);

      const seenIds = new Set<string>();
      const collected: NearbyTransitStation[] = [];

      const pushPlaces = (
        result: PromiseSettledResult<{places: google.maps.places.Place[]}>,
        category: TransitCategory,
        limit: number
      ) => {
        if (result.status !== 'fulfilled') return;
        let added = 0;
        for (const p of result.value.places ?? []) {
          if (added >= limit) break;
          const pos = extractPlaceLatLng(p.location);
          const name = p.displayName?.trim();
          const pid = p.id || `${category}-${name}-${pos?.lat}`;
          if (!pos || !name || seenIds.has(pid)) continue;
          const dist = Math.round(haversineMeters(center, pos));
          const walking = estimateLeg(dist, 'WALKING');
          const bicycling = estimateLeg(dist, 'BICYCLING');
          // Exclude stations >= 20 min on both walking and bicycling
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
            lat: pos.lat,
            lng: pos.lng,
            straightMeters: dist,
            walking,
            bicycling,
          });
          added += 1;
        }
      };

      pushPlaces(subwayRes, 'subway', 3);
      pushPlaces(busRes, 'bus', 3);
      pushPlaces(trainRes, 'train', 2);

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
        if (map && found.length > 0 && typeof google !== 'undefined') {
          const nearbyForBounds = found.filter((s) =>
            isStationWithinTransitLimit(s, 'both')
          );
          const targets =
            nearbyForBounds.length > 0 ? nearbyForBounds : found.slice(0, 2);
          const bounds = new google.maps.LatLngBounds();
          bounds.extend(center);
          targets.forEach((s) => bounds.extend({lat: s.lat, lng: s.lng}));
          map.fitBounds(bounds, 72);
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
        console.error('Nearby transit search failed:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, complexId, originLat, originLng, placesLib, map]);

  // 2. Visible stations filtered by category AND strictly < 20 min limit
  const visibleStations = useMemo(() => {
    return stations.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) {
        return false;
      }
      return isStationWithinTransitLimit(s, travelFilter);
    });
  }, [stations, categoryFilter, travelFilter]);

  // Clear focused station if filtering or real route duration excludes it (>= 20 min)
  useEffect(() => {
    if (
      focusedStationId &&
      !visibleStations.some((s) => s.id === focusedStationId)
    ) {
      onSelectStationRef.current(null);
    }
  }, [focusedStationId, visibleStations]);

  // 3. Compute/cache WALKING and BICYCLING routes via Routes API with clean fallback
  useEffect(() => {
    if (
      !enabled ||
      !complexId ||
      originLat === null ||
      originLng === null ||
      visibleStations.length === 0 ||
      !routesLib
    ) {
      return;
    }

    const originPt = {lat: originLat, lng: originLng};
    const modesToFetch: Array<'WALKING' | 'BICYCLING'> =
      travelFilter === 'both'
        ? ['WALKING', 'BICYCLING']
        : travelFilter === 'walking'
        ? ['WALKING']
        : ['BICYCLING'];

    let cancelled = false;

    const fetchRouteForStation = async (
      st: NearbyTransitStation,
      mode: 'WALKING' | 'BICYCLING'
    ) => {
      const cacheKey = `${complexId}::${st.id}::${mode}`;
      if (routeCacheRef.current[cacheKey] || inFlightRouteRef.current[cacheKey]) {
        return;
      }
      inFlightRouteRef.current[cacheKey] = true;

      const destPt = {lat: st.lat, lng: st.lng};
      const fallbackLeg = mode === 'WALKING' ? st.walking : st.bicycling;
      const fallbackCurve: CachedRoutePath = {
        path: buildCurvedPath(originPt, destPt, mode === 'BICYCLING' ? 1 : -1),
        distanceMeters: fallbackLeg.distanceMeters,
        durationMinutes: fallbackLeg.durationMinutes,
        source: 'estimated',
      };

      try {
        const res = await routesLib.Route.computeRoutes({
          origin: originPt,
          destination: destPt,
          travelMode: mode,
          fields: ['path', 'distanceMeters', 'durationMillis'],
        });

        if (cancelled) return;
        const route = res.routes?.[0];
        if (route && route.path && route.path.length >= 2) {
          const pathPts: google.maps.LatLngLiteral[] = route.path.map((p) => ({
            lat: typeof p.lat === 'number' ? p.lat : Number(p.lat),
            lng: typeof p.lng === 'number' ? p.lng : Number(p.lng),
          }));
          const distanceMeters =
            route.distanceMeters ?? fallbackLeg.distanceMeters;
          const durationMinutes = route.durationMillis
            ? Math.max(1, Math.round(route.durationMillis / 60000))
            : fallbackLeg.durationMinutes;

          routeCacheRef.current[cacheKey] = {
            path: pathPts,
            distanceMeters,
            durationMinutes,
            source: 'routes_api',
          };

          // Update cached station summary with real Routes API measurement
          const cachedList = stationCacheRef.current[complexId];
          if (cachedList) {
            const updated = cachedList.map((item) => {
              if (item.id !== st.id) return item;
              return mode === 'WALKING'
                ? {
                    ...item,
                    walking: {
                      distanceMeters,
                      durationMinutes,
                      source: 'routes_api' as const,
                    },
                  }
                : {
                    ...item,
                    bicycling: {
                      distanceMeters,
                      durationMinutes,
                      source: 'routes_api' as const,
                    },
                  };
            });
            stationCacheRef.current[complexId] = updated;
            setStations(updated);
            onSnapshotChangeRef.current({
              complexId,
              loading: false,
              error: null,
              stations: updated,
            });
          }
        } else {
          routeCacheRef.current[cacheKey] = fallbackCurve;
        }
      } catch {
        // Latch fallback so we never retry failed/unsupported travelMode in Korea
        routeCacheRef.current[cacheKey] = fallbackCurve;
      } finally {
        delete inFlightRouteRef.current[cacheKey];
        if (!cancelled) {
          setRouteCacheVersion((v) => v + 1);
        }
      }
    };

    visibleStations.forEach((st) => {
      const {showWalk, showBike} = getVisibleTransitLegs(st, travelFilter);
      modesToFetch.forEach((mode) => {
        if (mode === 'WALKING' && !showWalk) return;
        if (mode === 'BICYCLING' && !showBike) return;
        void fetchRouteForStation(st, mode);
      });
    });

    return () => {
      cancelled = true;
    };
  }, [
    enabled,
    complexId,
    originLat,
    originLng,
    visibleStations,
    travelFilter,
    routesLib,
  ]);

  // 4. Render walking & cycling polylines on the map via useRef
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
      typeof google === 'undefined'
    ) {
      return;
    }

    const originPt = {lat: originLat, lng: originLng};
    const activeModes: Array<'WALKING' | 'BICYCLING'> =
      travelFilter === 'both'
        ? ['WALKING', 'BICYCLING']
        : travelFilter === 'walking'
        ? ['WALKING']
        : ['BICYCLING'];

    const nextLines: google.maps.Polyline[] = [];

    for (const st of visibleStations) {
      const isFocused = focusedStationId === st.id;
      const isDimmed = focusedStationId !== null && !isFocused;
      const {showWalk, showBike} = getVisibleTransitLegs(st, travelFilter);

      for (const mode of activeModes) {
        if (mode === 'WALKING' && !showWalk) continue;
        if (mode === 'BICYCLING' && !showBike) continue;

        const cacheKey = `${complexId}::${st.id}::${mode}`;
        const cached = routeCacheRef.current[cacheKey];
        const path =
          cached?.path ??
          buildCurvedPath(
            originPt,
            {lat: st.lat, lng: st.lng},
            mode === 'BICYCLING' ? 1 : -1
          );

        const isWalking = mode === 'WALKING';
        const line = new google.maps.Polyline({
          map,
          path,
          geodesic: true,
          strokeColor: isWalking ? '#059669' : '#EA580C',
          strokeOpacity: isWalking
            ? 0
            : isDimmed
            ? 0.28
            : isFocused
            ? 0.95
            : 0.78,
          strokeWeight: isWalking ? 0 : isFocused ? 5 : 3.5,
          icons: isWalking
            ? [
                {
                  icon: {
                    path: google.maps.SymbolPath.CIRCLE,
                    fillColor: '#059669',
                    fillOpacity: isDimmed ? 0.3 : isFocused ? 1 : 0.85,
                    strokeColor: '#FFFFFF',
                    strokeOpacity: isDimmed ? 0.3 : 0.9,
                    strokeWeight: 1,
                    scale: isFocused ? 3.8 : 2.8,
                  },
                  offset: '0',
                  repeat: '11px',
                },
              ]
            : [
                {
                  icon: {
                    path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
                    fillColor: '#EA580C',
                    fillOpacity: isDimmed ? 0.35 : 0.95,
                    strokeColor: '#FFFFFF',
                    strokeWeight: 1,
                    scale: isFocused ? 2.8 : 2.2,
                  },
                  offset: '55%',
                },
              ],
          zIndex: isFocused ? 30 : 18,
          clickable: false,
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
    routeCacheVersion,
  ]);

  // Cleanup on unmount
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
