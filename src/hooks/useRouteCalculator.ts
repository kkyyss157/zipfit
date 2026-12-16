import {useEffect, useRef} from 'react';
import {useMap, useMapsLibrary} from '@vis.gl/react-google-maps';

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

export interface RouteMeasurement {
  distanceMeters: number;
  durationMinutes: number;
  travelMode: google.maps.TravelModeString;
}

export interface RouteOverlayState {
  status: 'idle' | 'loading' | 'success' | 'empty' | 'error';
  measurement: RouteMeasurement | null;
  message?: string;
}

interface RouteOverlayProps {
  origin: google.maps.LatLngLiteral | null;
  destination: google.maps.LatLngLiteral | null;
  travelMode: google.maps.TravelModeString;
  color?: string;
  onStateChange?: (state: RouteOverlayState) => void;
}

export function RouteOverlay({
  origin,
  destination,
  travelMode,
  color = '#2563EB',
  onStateChange,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const lastStateByKeyRef = useRef<Record<string, RouteOverlayState>>({});
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onStateChangeRef = useRef(onStateChange);
  onStateChangeRef.current = onStateChange;

  const originLat = origin?.lat ?? null;
  const originLng = origin?.lng ?? null;
  const destLat = destination?.lat ?? null;
  const destLng = destination?.lng ?? null;

  useEffect(() => {
    if (
      !routesLib ||
      !map ||
      originLat === null ||
      originLng === null ||
      destLat === null ||
      destLng === null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      onStateChangeRef.current?.({status: 'idle', measurement: null});
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      const cachedState = lastStateByKeyRef.current[requestKey];
      if (cachedState) {
        onStateChangeRef.current?.(cachedState);
      }
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    onStateChangeRef.current?.({status: 'loading', measurement: null});

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: {lat: originLat, lng: originLng},
        destination: {lat: destLat, lng: destLng},
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = {key: requestKey, promise: activePromise};
    }

    activePromise
      .then(({routes}) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          const emptyState: RouteOverlayState = {
            status: 'empty',
            measurement: null,
            message:
              travelMode === 'DRIVING'
                ? '한국 지역에서는 Google 자동차 경로가 제한될 수 있습니다. 대중교통 모드를 이용해 주세요.'
                : '해당 구간의 경로 데이터를 찾지 못했습니다.',
          };
          lastStateByKeyRef.current[requestKey] = emptyState;
          onStateChangeRef.current?.(emptyState);
          return;
        }

        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: color,
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport) {
          map.fitBounds(route.viewport, 64);
        }

        const durationMs = route.durationMillis ?? 0;
        const distanceM = route.distanceMeters ?? 0;
        const successState: RouteOverlayState = {
          status: 'success',
          measurement: {
            distanceMeters: distanceM,
            durationMinutes: Math.max(1, Math.round(durationMs / 60000)),
            travelMode,
          },
        };
        lastStateByKeyRef.current[requestKey] = successState;
        onStateChangeRef.current?.(successState);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const errState: RouteOverlayState = {
          status: 'error',
          measurement: null,
          message:
            travelMode === 'DRIVING'
              ? '자동차 경로 계산이 지원되지 않거나 실패했습니다. 대중교통 모드로 확인해 주세요.'
              : '경로를 불러오지 못했습니다. Routes API 활성화 또는 할당량을 확인해 주세요.',
        };
        lastStateByKeyRef.current[requestKey] = errState;
        onStateChangeRef.current?.(errState);
        console.error('Route computation failed:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode, color]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
