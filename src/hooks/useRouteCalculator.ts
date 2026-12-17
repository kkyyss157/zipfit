import {useEffect, useRef} from 'react';
import {useKakaoMap} from '../components/KakaoMapProvider';
import type {KakaoPolylineInstance, LatLngLiteral} from '../types/kakaoMaps';
import {estimateTransitMinutes, haversineKm} from '../utils/commute';

export type TravelMode = 'TRANSIT' | 'DRIVING';

export interface RouteMeasurement {
  distanceMeters: number;
  durationMinutes: number;
  travelMode: TravelMode;
  source: 'kakao_navi' | 'estimated';
}

export interface RouteOverlayState {
  status: 'idle' | 'loading' | 'success' | 'empty' | 'error';
  measurement: RouteMeasurement | null;
  message?: string;
}

interface RouteOverlayProps {
  origin: LatLngLiteral | null;
  destination: LatLngLiteral | null;
  travelMode: TravelMode;
  color?: string;
  onStateChange?: (state: RouteOverlayState) => void;
}

function buildArcPath(
  origin: LatLngLiteral,
  dest: LatLngLiteral
): LatLngLiteral[] {
  const steps = 24;
  const dx = dest.lng - origin.lng;
  const dy = dest.lat - origin.lat;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(len * 0.14, 0.018);
  const perpLat = (-dx / len) * bend;
  const perpLng = (dy / len) * bend;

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

interface CachedKakaoRoute {
  path: LatLngLiteral[];
  state: RouteOverlayState;
}

export function RouteOverlay({
  origin,
  destination,
  travelMode,
  color = '#2563EB',
  onStateChange,
}: RouteOverlayProps) {
  const map = useKakaoMap();
  const polylineRef = useRef<KakaoPolylineInstance | null>(null);
  const cacheRef = useRef<Record<string, CachedKakaoRoute>>({});
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;

  useEffect(() => {
    const clearPolyline = () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };

    if (
      !map ||
      !window.kakao?.maps ||
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null
    ) {
      clearPolyline();
      onStateChangeRef.current?.({status: 'idle', measurement: null});
      return;
    }

    const kakaoMaps = window.kakao.maps;
    const originPt: LatLngLiteral = {lat: originLat, lng: originLng};
    const destPt: LatLngLiteral = {lat: destLat, lng: destLng};
    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;

    const drawRoute = (pathPts: LatLngLiteral[], isDashed: boolean) => {
      clearPolyline();
      const kakaoPath = pathPts.map(
        (p) => new kakaoMaps.LatLng(p.lat, p.lng)
      );
      const poly = new kakaoMaps.Polyline({
        path: kakaoPath,
        strokeWeight: 5,
        strokeColor: color,
        strokeOpacity: 0.9,
        strokeStyle: isDashed ? 'shortdash' : 'solid',
        endArrow: true,
        zIndex: 25,
        map,
      });
      polylineRef.current = poly;

      const bounds = new kakaoMaps.LatLngBounds();
      kakaoPath.forEach((pt) => bounds.extend(pt));
      map.setBounds(bounds, 64, 64, 64, 64);
    };

    const cached = cacheRef.current[requestKey];
    if (cached) {
      drawRoute(cached.path, cached.state.measurement?.source === 'estimated');
      onStateChangeRef.current?.(cached.state);
      return;
    }

    let cancelled = false;

    const straightKm = haversineKm(originPt, destPt);
    const buildEstimated = (
      mode: TravelMode,
      note?: string
    ): CachedKakaoRoute => {
      const detour = mode === 'DRIVING' ? 1.32 : 1.28;
      const distanceMeters = Math.max(200, Math.round(straightKm * detour * 1000));
      const durationMinutes =
        mode === 'TRANSIT'
          ? estimateTransitMinutes(originPt, destPt)
          : Math.max(5, Math.round((straightKm * detour) / 0.42 + 6));
      return {
        path: buildArcPath(originPt, destPt),
        state: {
          status: 'success',
          measurement: {
            distanceMeters,
            durationMinutes,
            travelMode: mode,
            source: 'estimated',
          },
          message: note,
        },
      };
    };

    if (travelMode === 'TRANSIT') {
      const est = buildEstimated('TRANSIT');
      cacheRef.current[requestKey] = est;
      drawRoute(est.path, true);
      onStateChangeRef.current?.(est.state);
      return;
    }

    // DRIVING mode: request real Korean road route via server-side Kakao Mobility proxy
    onStateChangeRef.current?.({status: 'loading', measurement: null});

    const qs = new URLSearchParams({
      originLat: String(originLat),
      originLng: String(originLng),
      destLat: String(destLat),
      destLng: String(destLng),
    });

    fetch(`/api/kakao/directions?${qs.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            configured?: boolean;
            found?: boolean;
            distanceMeters?: number;
            durationSeconds?: number;
            path?: LatLngLiteral[];
          } | null
        ) => {
          if (cancelled) return;
          if (
            data?.configured &&
            data.found &&
            Array.isArray(data.path) &&
            data.path.length >= 2
          ) {
            const realEntry: CachedKakaoRoute = {
              path: data.path,
              state: {
                status: 'success',
                measurement: {
                  distanceMeters: data.distanceMeters ?? 0,
                  durationMinutes: Math.max(
                    1,
                    Math.round((data.durationSeconds ?? 0) / 60)
                  ),
                  travelMode: 'DRIVING',
                  source: 'kakao_navi',
                },
              },
            };
            cacheRef.current[requestKey] = realEntry;
            drawRoute(realEntry.path, false);
            onStateChangeRef.current?.(realEntry.state);
            return;
          }

          const fallback = buildEstimated(
            'DRIVING',
            !data?.configured
              ? 'KAKAO_REST_API_KEY 설정 시 카카오내비 실제 도로 경로가 표시됩니다.'
              : undefined
          );
          cacheRef.current[requestKey] = fallback;
          drawRoute(fallback.path, true);
          onStateChangeRef.current?.(fallback.state);
        }
      )
      .catch(() => {
        if (cancelled) return;
        const fallback = buildEstimated('DRIVING');
        cacheRef.current[requestKey] = fallback;
        drawRoute(fallback.path, true);
        onStateChangeRef.current?.(fallback.state);
      });

    return () => {
      cancelled = true;
    };
  }, [map, originLat, originLng, destLat, destLng, travelMode, color]);

  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, []);

  return null;
}
