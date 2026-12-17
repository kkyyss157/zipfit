import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Bike,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Footprints,
  Layers,
  ListFilter,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  TrainFront,
  Wallet,
  X,
} from 'lucide-react';
import {
  ApartmentComplex,
  BudgetResult,
  ChecklistState,
  CommuteConfig,
  ComplexOverride,
  DealMode,
  UserFinanceProfile,
  WorkplaceTarget,
} from '../types/housing';
import type {
  KakaoCircleInstance,
  KakaoMapInstance,
  KakaoMouseEvent,
} from '../types/kakaoMaps';
import {
  buildComplexFromKakaoPlace,
  inferLawdCodesFromComplexes,
} from '../data/districtModels';
import {
  buildRegionId,
  KOREA_REGIONS,
  resolveRegionSelection,
} from '../data/koreaRegions';
import {NATIONWIDE_PRESALE_COMPLEXES} from '../data/presaleComplexes';
import {
  evaluateComplexAffordability,
  formatEok,
  formatMonthlyMan,
  getEffectiveLtvPct,
} from '../utils/finance';
import {evaluateComplexRisk} from '../utils/risk';
import {estimateTransitMinutes} from '../utils/commute';
import {searchKakaoKeyword} from '../utils/kakaoPlaces';
import {
  KakaoCustomOverlay,
  KakaoMapCanvas,
  useKakaoMapsSdk,
} from './KakaoMapProvider';
import {WorkplacePicker} from './WorkplacePicker';
import {ComplexDetailDrawer} from './ComplexDetailDrawer';
import {
  RouteOverlay,
  RouteOverlayState,
  TravelMode,
} from '../hooks/useRouteCalculator';
import {
  BANK_RATE_DISCLAIMER,
  BANK_RATE_PRESETS,
  findBankPresetById,
} from '../data/bankRates';
import {
  NearbyTransitOverlay,
  NearbyTransitSnapshot,
  TransitCategoryFilter,
  TransitTravelFilter,
} from './NearbyTransitOverlay';

interface MapWorkspaceProps {
  dealMode: DealMode;
  onChangeDealMode: (mode: DealMode) => void;
  profile: UserFinanceProfile;
  onChangeProfile: (next: UserFinanceProfile) => void;
  budget: BudgetResult;
  commute: CommuteConfig;
  onChangeCommute: (next: CommuteConfig) => void;
  sidebarTab: 'filter' | 'list';
  onChangeSidebarTab: (tab: 'filter' | 'list') => void;
  complexes: ApartmentComplex[];
  onComplexesLoaded: (districtId: string, items: ApartmentComplex[]) => void;
  selectedDistrictId: string;
  onSelectDistrictId: (id: string) => void;
  selectedComplexId: string | null;
  onSelectComplexId: (id: string | null) => void;
  overrides: Record<string, ComplexOverride>;
  onUpdateOverride: (complexId: string, next: ComplexOverride | undefined) => void;
  checklists: Record<string, ChecklistState>;
  onUpdateChecklist: (complexId: string, next: ChecklistState) => void;
  compareIds: string[];
  onToggleCompare: (complexId: string) => void;
  onOpenCompareView: () => void;
  isDarkMode: boolean;
}

const DEFAULT_SEOUL_CENTER = {lat: 37.545, lng: 126.985};

interface DongPaletteItem {
  stroke: string;
  fill: string;
  idleBadge: string;
  activeBadge: string;
}

const DONG_PALETTE: DongPaletteItem[] = [
  {
    stroke: '#2563EB',
    fill: '#3B82F6',
    idleBadge:
      'bg-blue-50/95 dark:bg-blue-950/90 text-blue-800 dark:text-blue-200 border-blue-300 dark:border-blue-700',
    activeBadge: 'bg-blue-600 text-white border-blue-700',
  },
  {
    stroke: '#059669',
    fill: '#10B981',
    idleBadge:
      'bg-emerald-50/95 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
    activeBadge: 'bg-emerald-600 text-white border-emerald-700',
  },
  {
    stroke: '#7C3AED',
    fill: '#8B5CF6',
    idleBadge:
      'bg-violet-50/95 dark:bg-violet-950/90 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-700',
    activeBadge: 'bg-violet-600 text-white border-violet-700',
  },
  {
    stroke: '#D97706',
    fill: '#F59E0B',
    idleBadge:
      'bg-amber-50/95 dark:bg-amber-950/90 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700',
    activeBadge: 'bg-amber-600 text-white border-amber-700',
  },
  {
    stroke: '#E11D48',
    fill: '#F43F5E',
    idleBadge:
      'bg-rose-50/95 dark:bg-rose-950/90 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700',
    activeBadge: 'bg-rose-600 text-white border-rose-700',
  },
  {
    stroke: '#0891B2',
    fill: '#06B6D4',
    idleBadge:
      'bg-cyan-50/95 dark:bg-cyan-950/90 text-cyan-800 dark:text-cyan-200 border-cyan-300 dark:border-cyan-700',
    activeBadge: 'bg-cyan-600 text-white border-cyan-700',
  },
  {
    stroke: '#4F46E5',
    fill: '#6366F1',
    idleBadge:
      'bg-indigo-50/95 dark:bg-indigo-950/90 text-indigo-800 dark:text-indigo-200 border-indigo-300 dark:border-indigo-700',
    activeBadge: 'bg-indigo-600 text-white border-indigo-700',
  },
];

interface DongZone {
  dongName: string;
  center: {lat: number; lng: number};
  baseRadius: number;
  count: number;
  avgSaleMan: number;
  avgJeonseMan: number;
  palette: DongPaletteItem;
}

function extractDongLabel(address: string, explicitDong?: string): string {
  const cleanExplicit = explicitDong?.trim();
  if (cleanExplicit && /[가-힣0-9]+(?:동|읍|면|가|리)$/.test(cleanExplicit)) {
    return cleanExplicit;
  }
  const dongMatch = address.match(
    /(?:^|[\s,(])([가-힣0-9]{1,8}(?:동|읍|면|가))(?=$|[\s,)])/
  );
  if (dongMatch?.[1]) {
    return dongMatch[1];
  }
  const guMatch = address.match(/([가-힣]{1,6}(?:구|시|군))/);
  if (guMatch?.[1]) {
    return `${guMatch[1]} 권역`;
  }
  return '주변 권역';
}

function haversineMeters(
  a: {lat: number; lng: number},
  b: {lat: number; lng: number}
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

export function MapWorkspace({
  dealMode,
  onChangeDealMode,
  profile,
  onChangeProfile,
  budget,
  commute,
  onChangeCommute,
  sidebarTab,
  onChangeSidebarTab,
  complexes,
  onComplexesLoaded,
  selectedDistrictId,
  onSelectDistrictId,
  selectedComplexId,
  onSelectComplexId,
  overrides,
  onUpdateOverride,
  checklists,
  onUpdateChecklist,
  compareIds,
  onToggleCompare,
  onOpenCompareView,
  isDarkMode,
}: MapWorkspaceProps) {
  const {isLoaded: isKakaoSdkLoaded, restConfigured: isKakaoRestConfigured} =
    useKakaoMapsSdk();
  const [map, setMap] = useState<KakaoMapInstance | null>(null);
  const [kakaoMapType, setKakaoMapType] = useState<'roadmap' | 'skyview'>(
    'roadmap'
  );

  const [searchInput, setSearchInput] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState<string | null>(
    null
  );
  const [isLoadingPlaces, setIsLoadingPlaces] = useState(false);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [molitStatus, setMolitStatus] = useState<
    'idle' | 'loading' | 'connected' | 'unconfigured' | 'error'
  >('idle');
  const [presetCache, setPresetCache] = useState<
    Record<string, WorkplaceTarget>
  >({});

  const [activeRouteTarget, setActiveRouteTarget] = useState<
    'wp1' | 'wp2' | null
  >(null);
  const [activeTravelMode, setActiveTravelMode] =
    useState<TravelMode>('TRANSIT');
  const [routeState, setRouteState] = useState<RouteOverlayState>({
    status: 'idle',
    measurement: null,
  });

  // Current user location state
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [showUserLocationInfo, setShowUserLocationInfo] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const accuracyCircleRef = useRef<KakaoCircleInstance | null>(null);

  // Interactive Dong hover enlargement & coloring state
  const [showDongZones, setShowDongZones] = useState(true);
  const [hoveredDongName, setHoveredDongName] = useState<string | null>(null);
  const [hoveredComplexId, setHoveredComplexId] = useState<string | null>(null);
  const dongCirclesRef = useRef<Record<string, KakaoCircleInstance>>({});
  const dongZonesRef = useRef<DongZone[]>([]);

  // Nearby transit (bus, subway, train) walking & cycling routes for selected apartment
  const [showTransitRoutes, setShowTransitRoutes] = useState(true);
  const [transitCategoryFilter, setTransitCategoryFilter] =
    useState<TransitCategoryFilter>('all');
  const [transitTravelFilter, setTransitTravelFilter] =
    useState<TransitTravelFilter>('both');
  const [focusedTransitStationId, setFocusedTransitStationId] = useState<
    string | null
  >(null);
  const [transitSnapshot, setTransitSnapshot] =
    useState<NearbyTransitSnapshot | null>(null);
  const [mobileMapSize, setMobileMapSize] = useState<
    'small' | 'medium' | 'large'
  >('medium');
  const [presaleSidoCode, setPresaleSidoCode] = useState<string>('ALL');
  const [presaleStageFilter, setPresaleStageFilter] = useState<
    'ALL' | '청약접수중' | '선착순분양' | '분양예정'
  >('ALL');
  const [presaleSearchText, setPresaleSearchText] = useState<string>('');
  const prevDealModeRef = useRef<DealMode>(dealMode);
  const currentDealModeRef = useRef<DealMode>(dealMode);
  currentDealModeRef.current = dealMode;

  // Deduplicate Places API text searches per query
  const sessionSearchCacheRef = useRef<Record<string, ApartmentComplex[]>>({});
  const inFlightSearchRef = useRef<string | null>(null);
  const lastLoadedQueryKeyRef = useRef<string | null>(null);

  const regionSelection = useMemo(
    () => resolveRegionSelection(selectedDistrictId),
    [selectedDistrictId]
  );

  const effectiveQuery = activeSearchQuery || regionSelection.searchQuery;
  const queryKey = `${selectedDistrictId}::${effectiveQuery}`;

  const canSearchKakao = isKakaoSdkLoaded || isKakaoRestConfigured;

  const fetchComplexes = useCallback(
    async (forceRetry = false) => {
      if (!canSearchKakao) return;

      if (!forceRetry && sessionSearchCacheRef.current[queryKey]) {
        const cached = sessionSearchCacheRef.current[queryKey];
        onComplexesLoaded(selectedDistrictId, cached);
        lastLoadedQueryKeyRef.current = queryKey;
        return;
      }

      if (!forceRetry && lastLoadedQueryKeyRef.current === queryKey) return;
      if (inFlightSearchRef.current === queryKey) return;

      inFlightSearchRef.current = queryKey;
      setIsLoadingPlaces(true);
      setPlacesError(null);

      try {
        const docs = await searchKakaoKeyword(effectiveQuery, {size: 15});

        let enriched = (docs ?? [])
          .map((doc) => buildComplexFromKakaoPlace(doc, selectedDistrictId))
          .filter((item): item is ApartmentComplex => item !== null);

        if (enriched.length > 0) {
          setMolitStatus('loading');
          try {
            const lawdCodes = inferLawdCodesFromComplexes(
              enriched,
              selectedDistrictId
            );
            const matchRes = await fetch('/api/apartments/match', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({
                lawdCodes,
                places: enriched.map((c) => ({
                  id: c.id,
                  name: c.name,
                  address: c.address,
                })),
              }),
            });

            if (matchRes.ok) {
              const payload = (await matchRes.json()) as {
                configured?: boolean;
                matches?: Record<
                  string,
                  {
                    matchedName: string;
                    umdNm?: string;
                    areaSqm?: number;
                    areaPyeong?: number;
                    buildYear?: number;
                    salePriceMan?: number;
                    latestSaleDate?: string;
                    saleCount: number;
                    jeonsePriceMan?: number;
                    latestJeonseDate?: string;
                    jeonseCount: number;
                    households?: number;
                    parkingPerUnit?: number;
                  }
                >;
              };

              if (!payload.configured) {
                setMolitStatus('unconfigured');
              } else {
                const matches = payload.matches ?? {};
                enriched = enriched.map((c) => {
                  const m = matches[c.id];
                  if (!m) {
                    return {
                      ...c,
                      dongName: extractDongLabel(c.address, c.dongName),
                    };
                  }
                  return {
                    ...c,
                    areaSqm: m.areaSqm ?? c.areaSqm,
                    areaPyeong: m.areaPyeong ?? c.areaPyeong,
                    builtYear: m.buildYear ?? c.builtYear,
                    salePriceMan: m.salePriceMan ?? c.salePriceMan,
                    jeonsePriceMan: m.jeonsePriceMan ?? c.jeonsePriceMan,
                    households: m.households ?? c.households,
                    parkingPerUnit: m.parkingPerUnit ?? c.parkingPerUnit,
                    dataSource: 'molit',
                    latestSaleDate: m.latestSaleDate,
                    latestJeonseDate: m.latestJeonseDate,
                    saleCount: m.saleCount,
                    jeonseCount: m.jeonseCount,
                    matchedMolitName: m.matchedName,
                    dongName: extractDongLabel(c.address, m.umdNm),
                  };
                });
                setMolitStatus('connected');
              }
            } else {
              setMolitStatus('error');
            }
          } catch (matchErr) {
            console.error('MOLIT match request failed:', matchErr);
            setMolitStatus('error');
          }
        }

        sessionSearchCacheRef.current[queryKey] = enriched;
        lastLoadedQueryKeyRef.current = queryKey;
        onComplexesLoaded(selectedDistrictId, enriched);

        if (
          map &&
          enriched.length > 0 &&
          window.kakao?.maps &&
          currentDealModeRef.current !== 'presale'
        ) {
          const kakaoMaps = window.kakao.maps;
          const bounds = new kakaoMaps.LatLngBounds();
          enriched.forEach((c) =>
            bounds.extend(new kakaoMaps.LatLng(c.lat, c.lng))
          );
          map.setBounds(bounds, 56, 56, 56, 56);
        }
      } catch (err) {
        console.error('Kakao keyword search failed:', err);
        lastLoadedQueryKeyRef.current = queryKey;
        setPlacesError(
          '아파트 위치 데이터를 불러오지 못했습니다. 카카오 앱 키와 도메인 등록 상태를 확인해 주세요.'
        );
      } finally {
        inFlightSearchRef.current = null;
        setIsLoadingPlaces(false);
      }
    },
    [
      canSearchKakao,
      queryKey,
      selectedDistrictId,
      effectiveQuery,
      onComplexesLoaded,
      map,
    ]
  );

  useEffect(() => {
    void fetchComplexes(false);
  }, [fetchComplexes]);

  // Fit bounds once map mounts if complexes already exist
  const hasFittedInitialRef = useRef(false);
  useEffect(() => {
    if (
      map &&
      complexes.length > 0 &&
      !hasFittedInitialRef.current &&
      dealMode !== 'presale' &&
      window.kakao?.maps
    ) {
      hasFittedInitialRef.current = true;
      const kakaoMaps = window.kakao.maps;
      const bounds = new kakaoMaps.LatLngBounds();
      complexes.forEach((c) =>
        bounds.extend(new kakaoMaps.LatLng(c.lat, c.lng))
      );
      map.setBounds(bounds, 56, 56, 56, 56);
    }
  }, [map, complexes, dealMode]);

  const stopLocationWatch = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const handleClearLocation = useCallback(() => {
    stopLocationWatch();
    setUserLocation(null);
    setShowUserLocationInfo(false);
    setLocationError(null);
  }, [stopLocationWatch]);

  const handleLocateMe = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        '현재 브라우저에서는 위치 정보(GPS) 기능을 지원하지 않습니다.'
      );
      return;
    }

    if (userLocation && map && window.kakao?.maps) {
      map.panTo(new window.kakao.maps.LatLng(userLocation.lat, userLocation.lng));
      if (map.getLevel() > 4) {
        map.setLevel(4);
      }
    }

    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLoc = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        };
        setUserLocation(nextLoc);
        setIsLocating(false);

        if (map && window.kakao?.maps) {
          map.panTo(new window.kakao.maps.LatLng(nextLoc.lat, nextLoc.lng));
          if (map.getLevel() > 4) {
            map.setLevel(4);
          }
        }

        stopLocationWatch();
        watchIdRef.current = navigator.geolocation.watchPosition(
          (watchPos) => {
            setUserLocation({
              lat: watchPos.coords.latitude,
              lng: watchPos.coords.longitude,
              accuracy: watchPos.coords.accuracy,
            });
          },
          () => {
            // Keep last known valid position if background watch briefly fails
          },
          {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: 10000,
          }
        );
      },
      (err) => {
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            '위치 접근 권한이 거부되었습니다. 브라우저 사이트 설정에서 위치 권한을 허용해 주세요.'
          );
        } else if (err.code === err.TIMEOUT) {
          setLocationError(
            '현재 위치 확인 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.'
          );
        } else {
          setLocationError(
            '현재 위치를 불러오지 못했습니다. 기기 위치 설정을 확인해 주세요.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  }, [map, stopLocationWatch, userLocation]);

  // Draw or clear GPS accuracy circle imperatively via ref
  useEffect(() => {
    if (!map || !userLocation || !window.kakao?.maps) {
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
        accuracyCircleRef.current = null;
      }
      return;
    }

    const kakaoMaps = window.kakao.maps;
    const radius = Math.min(Math.max(userLocation.accuracy, 20), 2000);
    const center = new kakaoMaps.LatLng(userLocation.lat, userLocation.lng);

    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = new kakaoMaps.Circle({
        map,
        center,
        radius,
        strokeColor: '#2563EB',
        strokeOpacity: 0.35,
        strokeWeight: 1,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        zIndex: 10,
      });
    } else {
      accuracyCircleRef.current.setMap(map);
      accuracyCircleRef.current.setOptions({center, radius});
    }
  }, [map, userLocation]);

  // Cleanup geolocation watch and accuracy circle on unmount
  useEffect(() => {
    return () => {
      stopLocationWatch();
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
        accuracyCircleRef.current = null;
      }
    };
  }, [stopLocationWatch]);

  // Trigger Kakao Map relayout when mobile split height changes
  useEffect(() => {
    if (!map) return;
    const timer = window.setTimeout(() => {
      map.relayout();
    }, 80);
    return () => window.clearTimeout(timer);
  }, [map, mobileMapSize]);

  const filteredPresaleComplexes = useMemo<ApartmentComplex[]>(() => {
    const q = presaleSearchText.trim().toLowerCase();
    return NATIONWIDE_PRESALE_COMPLEXES.filter((c) => {
      if (presaleSidoCode !== 'ALL' && c.sidoCode !== presaleSidoCode) {
        return false;
      }
      if (
        presaleStageFilter !== 'ALL' &&
        c.presaleStage !== presaleStageFilter
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          c.name,
          c.address,
          c.dongName ?? '',
          c.developer ?? '',
          c.presaleStage ?? '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      }
      return true;
    });
  }, [presaleSidoCode, presaleStageFilter, presaleSearchText]);

  const activeComplexes = useMemo<ApartmentComplex[]>(() => {
    if (dealMode === 'presale') {
      return filteredPresaleComplexes;
    }

    if (dealMode === 'jeonse') {
      return complexes;
    }

    // In 'both' or 'buy' mode, also overlay matching regional presale complexes on the map
    const regionalPresales = NATIONWIDE_PRESALE_COMPLEXES.filter((c) => {
      if (regionSelection.sigungu) {
        return c.districtId === selectedDistrictId;
      }
      return c.sidoCode === regionSelection.sido.code;
    });

    if (regionalPresales.length === 0) return complexes;
    const seenIds = new Set(complexes.map((c) => c.id));
    const uniquePresales = regionalPresales.filter((c) => !seenIds.has(c.id));
    return [...uniquePresales, ...complexes];
  }, [
    dealMode,
    filteredPresaleComplexes,
    complexes,
    regionSelection,
    selectedDistrictId,
  ]);

  // Fit map bounds when entering/updating presale mode or returning from presale mode
  useEffect(() => {
    const prevMode = prevDealModeRef.current;
    prevDealModeRef.current = dealMode;

    if (!map || !window.kakao?.maps) return;
    const kakaoMaps = window.kakao.maps;

    if (dealMode === 'presale') {
      if (filteredPresaleComplexes.length === 0) return;
      if (filteredPresaleComplexes.length === 1) {
        const only = filteredPresaleComplexes[0];
        map.panTo(new kakaoMaps.LatLng(only.lat, only.lng));
        map.setLevel(5);
      } else {
        const bounds = new kakaoMaps.LatLngBounds();
        filteredPresaleComplexes.forEach((c) =>
          bounds.extend(new kakaoMaps.LatLng(c.lat, c.lng))
        );
        map.setBounds(bounds, 52, 52, 52, 52);
      }
    } else if (prevMode === 'presale' && complexes.length > 0) {
      const bounds = new kakaoMaps.LatLngBounds();
      complexes.forEach((c) =>
        bounds.extend(new kakaoMaps.LatLng(c.lat, c.lng))
      );
      map.setBounds(bounds, 56, 56, 56, 56);
    }
  }, [map, dealMode, filteredPresaleComplexes, complexes]);

  const evaluatedComplexes = useMemo(() => {
    return activeComplexes.map((complex) => {
      const override = overrides[complex.id];
      const afford = evaluateComplexAffordability(
        complex,
        profile,
        budget,
        override
      );
      const risk = evaluateComplexRisk(complex, override);

      const wp1Min = commute.workplace1
        ? estimateTransitMinutes(
            {lat: complex.lat, lng: complex.lng},
            {lat: commute.workplace1.lat, lng: commute.workplace1.lng}
          )
        : null;
      const wp2Min =
        commute.enablePartner && commute.workplace2
          ? estimateTransitMinutes(
              {lat: complex.lat, lng: complex.lng},
              {lat: commute.workplace2.lat, lng: commute.workplace2.lng}
            )
          : null;

      const budgetOk =
        dealMode === 'buy' || dealMode === 'presale'
          ? afford.buyFitsBudget
          : dealMode === 'jeonse'
          ? afford.jeonseFitsBudget
          : afford.buyFitsBudget || afford.jeonseFitsBudget;

      const commute1Ok =
        wp1Min === null || wp1Min <= commute.maxCommuteMinutes;
      const commute2Ok =
        wp2Min === null || wp2Min <= commute.maxCommuteMinutes;
      const commuteOk = commute1Ok && commute2Ok;

      const matchesAll = budgetOk && commuteOk;

      return {
        complex,
        afford,
        risk,
        wp1Min,
        wp2Min,
        budgetOk,
        commuteOk,
        matchesAll,
      };
    });
  }, [activeComplexes, overrides, profile, budget, commute, dealMode]);

  const visibleComplexes = useMemo(() => {
    if (commute.onlyWithinBudgetAndCommute) {
      return evaluatedComplexes.filter((item) => item.matchesAll);
    }
    return evaluatedComplexes;
  }, [evaluatedComplexes, commute.onlyWithinBudgetAndCommute]);

  const dongZones = useMemo<DongZone[]>(() => {
    const grouped: Record<
      string,
      {
        items: typeof visibleComplexes;
      }
    > = {};

    for (const item of visibleComplexes) {
      const dongLabel = extractDongLabel(
        item.complex.address,
        item.complex.dongName
      );
      if (!grouped[dongLabel]) {
        grouped[dongLabel] = {items: []};
      }
      grouped[dongLabel].items.push(item);
    }

    return Object.entries(grouped).map(([dongName, {items}], idx) => {
      const avgLat =
        items.reduce((sum, x) => sum + x.complex.lat, 0) / items.length;
      const avgLng =
        items.reduce((sum, x) => sum + x.complex.lng, 0) / items.length;
      const center = {lat: avgLat, lng: avgLng};

      let maxDist = 0;
      for (const x of items) {
        const d = haversineMeters(center, {
          lat: x.complex.lat,
          lng: x.complex.lng,
        });
        if (d > maxDist) maxDist = d;
      }

      const baseRadius = Math.round(Math.min(Math.max(maxDist + 240, 320), 820));
      const avgSaleMan = Math.round(
        items.reduce((sum, x) => sum + x.afford.effectiveSaleMan, 0) /
          items.length
      );
      const avgJeonseMan = Math.round(
        items.reduce((sum, x) => sum + x.afford.effectiveJeonseMan, 0) /
          items.length
      );

      return {
        dongName,
        center,
        baseRadius,
        count: items.length,
        avgSaleMan,
        avgJeonseMan,
        palette: DONG_PALETTE[idx % DONG_PALETTE.length],
      };
    });
  }, [visibleComplexes]);

  useEffect(() => {
    dongZonesRef.current = dongZones;
  }, [dongZones]);

  const activeDongName = useMemo(() => {
    if (hoveredDongName) return hoveredDongName;
    if (hoveredComplexId) {
      const hoveredItem = visibleComplexes.find(
        (v) => v.complex.id === hoveredComplexId
      );
      if (hoveredItem) {
        return extractDongLabel(
          hoveredItem.complex.address,
          hoveredItem.complex.dongName
        );
      }
    }
    return null;
  }, [hoveredDongName, hoveredComplexId, visibleComplexes]);

  const activeDongZone = useMemo(
    () => dongZones.find((z) => z.dongName === activeDongName) ?? null,
    [dongZones, activeDongName]
  );

  // Track mouse movement on Kakao Map to enlarge & colorize nearest/hovered Dong zone
  useEffect(() => {
    if (!map || !showDongZones || !window.kakao?.maps) {
      setHoveredDongName(null);
      return;
    }

    const kakaoMaps = window.kakao.maps;
    let rafId: number | null = null;
    let pendingPoint: {lat: number; lng: number} | null = null;

    const handleMove = (e?: KakaoMouseEvent) => {
      if (!e?.latLng) return;
      pendingPoint = {lat: e.latLng.getLat(), lng: e.latLng.getLng()};
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!pendingPoint) return;
        const zones = dongZonesRef.current;
        if (zones.length === 0) {
          setHoveredDongName(null);
          return;
        }

        let nearest: DongZone | null = null;
        let minDist = Infinity;
        for (const z of zones) {
          const d = haversineMeters(pendingPoint, z.center);
          if (d < minDist) {
            minDist = d;
            nearest = z;
          }
        }

        if (nearest && minDist <= Math.max(nearest.baseRadius * 1.6, 1600)) {
          setHoveredDongName((prev) =>
            prev === nearest!.dongName ? prev : nearest!.dongName
          );
        } else {
          setHoveredDongName((prev) => (prev === null ? prev : null));
        }
      });
    };

    const handleOut = () => {
      setHoveredDongName(null);
    };

    kakaoMaps.event.addListener(map, 'mousemove', handleMove);
    kakaoMaps.event.addListener(map, 'mouseout', handleOut);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      kakaoMaps.event.removeListener(map, 'mousemove', handleMove);
      kakaoMaps.event.removeListener(map, 'mouseout', handleOut);
    };
  }, [map, showDongZones]);

  // Render & update Dong Circles imperatively via ref (enlarge + fill color on hover)
  useEffect(() => {
    const existing = dongCirclesRef.current;

    if (!map || !showDongZones || !window.kakao?.maps) {
      Object.values(existing).forEach((c) => c.setMap(null));
      dongCirclesRef.current = {};
      return;
    }

    const kakaoMaps = window.kakao.maps;
    const nextKeys = new Set(dongZones.map((z) => z.dongName));
    for (const [key, circle] of Object.entries(existing)) {
      if (!nextKeys.has(key)) {
        circle.setMap(null);
        delete existing[key];
      }
    }

    for (const zone of dongZones) {
      const isHovered = activeDongName === zone.dongName;
      const targetRadius = isHovered
        ? Math.round(zone.baseRadius * 1.3)
        : zone.baseRadius;
      const center = new kakaoMaps.LatLng(zone.center.lat, zone.center.lng);

      let circle = existing[zone.dongName];
      if (!circle) {
        circle = new kakaoMaps.Circle({
          map,
          center,
          radius: targetRadius,
          strokeColor: zone.palette.stroke,
          strokeOpacity: isHovered ? 0.95 : 0.4,
          strokeWeight: isHovered ? 3 : 1.5,
          fillColor: zone.palette.fill,
          fillOpacity: isHovered ? 0.3 : 0.08,
          zIndex: isHovered ? 9 : 4,
        });
        existing[zone.dongName] = circle;
      } else {
        circle.setMap(map);
        circle.setOptions({
          center,
          radius: targetRadius,
          strokeColor: zone.palette.stroke,
          strokeOpacity: isHovered ? 0.95 : 0.4,
          strokeWeight: isHovered ? 3 : 1.5,
          fillColor: zone.palette.fill,
          fillOpacity: isHovered ? 0.3 : 0.08,
          zIndex: isHovered ? 9 : 4,
        });
      }
    }
  }, [map, showDongZones, dongZones, activeDongName]);

  // Cleanup all Dong Circles on unmount
  useEffect(() => {
    return () => {
      Object.values(dongCirclesRef.current).forEach((c) => c.setMap(null));
      dongCirclesRef.current = {};
    };
  }, []);

  const matchedCount = useMemo(
    () => evaluatedComplexes.filter((item) => item.matchesAll).length,
    [evaluatedComplexes]
  );

  const molitMatchedCount = useMemo(
    () => complexes.filter((c) => c.dataSource === 'molit').length,
    [complexes]
  );

  const selectedComplex = useMemo(
    () =>
      activeComplexes.find((c) => c.id === selectedComplexId) ??
      NATIONWIDE_PRESALE_COMPLEXES.find((c) => c.id === selectedComplexId) ??
      complexes.find((c) => c.id === selectedComplexId) ??
      null,
    [activeComplexes, complexes, selectedComplexId]
  );

  const handleSelectComplex = useCallback(
    (complex: ApartmentComplex) => {
      onSelectComplexId(complex.id);
      setActiveRouteTarget(null);
      setRouteState({status: 'idle', measurement: null});
      setFocusedTransitStationId(null);
      if (map && window.kakao?.maps) {
        map.panTo(new window.kakao.maps.LatLng(complex.lat, complex.lng));
        if (dealMode === 'presale' && map.getLevel() > 6) {
          map.setLevel(5);
        }
      }
    },
    [map, onSelectComplexId, dealMode]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (dealMode === 'presale') {
      setPresaleSearchText(trimmed);
      onChangeSidebarTab('list');
      return;
    }
    if (!trimmed) {
      setActiveSearchQuery(null);
      return;
    }
    const q = trimmed.includes('아파트') ? trimmed : `${trimmed} 아파트`;
    setActiveSearchQuery(q);
    onChangeSidebarTab('list');
  };

  const handleDistrictChange = (districtId: string) => {
    onSelectDistrictId(districtId);
    setActiveSearchQuery(null);
    setSearchInput('');
    onSelectComplexId(null);
    setActiveRouteTarget(null);
    setHoveredDongName(null);
    setHoveredComplexId(null);
  };

  const handleSidoChange = (sidoCode: string) => {
    if (dealMode === 'presale') {
      setPresaleSidoCode(sidoCode);
      onSelectComplexId(null);
      return;
    }
    const nextSido = KOREA_REGIONS.find((r) => r.code === sidoCode);
    if (!nextSido) return;
    handleDistrictChange(
      buildRegionId(nextSido.code, nextSido.defaultSigunguCode)
    );
  };

  const handleSigunguChange = (sigunguCode: string) => {
    handleDistrictChange(buildRegionId(regionSelection.sido.code, sigunguCode));
  };

  const routeOrigin = selectedComplex
    ? {lat: selectedComplex.lat, lng: selectedComplex.lng}
    : null;
  const routeDestination =
    activeRouteTarget === 'wp1' && commute.workplace1
      ? {lat: commute.workplace1.lat, lng: commute.workplace1.lng}
      : activeRouteTarget === 'wp2' && commute.workplace2
      ? {lat: commute.workplace2.lat, lng: commute.workplace2.lng}
      : null;

  const effectiveLtvPct = getEffectiveLtvPct(profile);

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Workspace Toolbar Strip */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 lg:px-6 py-2 lg:py-2.5 flex flex-wrap items-center justify-between gap-2 lg:gap-3 shrink-0 z-20 transition-colors">
        <div className="flex flex-col md:flex-row md:items-center gap-1.5 lg:gap-3 w-full xl:w-auto min-w-0">
          {/* Row 1 on Mobile (Deal Mode + Sido/Sigungu), inline on Tablet/Desktop */}
          <div className="flex items-center gap-1.5 lg:gap-3 min-w-0 md:shrink-0">
            {/* Deal Mode Segmented Control */}
            <div
              role="group"
              aria-label="거래 유형 선택"
              className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-slate-100 dark:bg-slate-800 rounded-lg shrink-0"
            >
              {(
                [
                  {id: 'presale', label: '분양'},
                  {id: 'both', label: '매매+전세'},
                  {id: 'buy', label: '매매만'},
                  {id: 'jeonse', label: '전세만'},
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === 'presale') {
                      setPresaleSidoCode('ALL');
                      setPresaleStageFilter('ALL');
                      setPresaleSearchText('');
                      setSearchInput('');
                    }
                    onChangeDealMode(m.id);
                  }}
                  className={`px-1.5 sm:px-2.5 md:px-2 lg:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    dealMode === m.id
                      ? m.id === 'presale'
                        ? 'bg-violet-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                      : m.id === 'presale'
                      ? 'text-violet-700 dark:text-violet-300 hover:bg-violet-100/70 dark:hover:bg-violet-950/60'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Nationwide Sido -> Sigungu (or Presale Stage) Cascading Selector */}
            <div className="flex-1 min-w-0 grid grid-cols-2 gap-1 sm:gap-1.5 md:flex md:flex-none md:items-center">
              <select
                aria-label="시·도 선택"
                value={
                  dealMode === 'presale'
                    ? presaleSidoCode
                    : regionSelection.sido.code
                }
                onChange={(e) => handleSidoChange(e.target.value)}
                className="w-full min-w-0 md:w-auto px-1 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer md:max-w-[106px] lg:max-w-none"
              >
                {dealMode === 'presale' && (
                  <option value="ALL">전국 전체</option>
                )}
                {KOREA_REGIONS.map((sido) => (
                  <option key={sido.code} value={sido.code}>
                    {sido.name}
                  </option>
                ))}
              </select>

              {dealMode === 'presale' ? (
                <select
                  aria-label="분양 단계 선택"
                  value={presaleStageFilter}
                  onChange={(e) =>
                    setPresaleStageFilter(
                      e.target.value as
                        | 'ALL'
                        | '청약접수중'
                        | '선착순분양'
                        | '분양예정'
                    )
                  }
                  className="w-full min-w-0 md:w-auto px-1 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50/70 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg focus:outline-none focus:border-violet-600 dark:focus:border-violet-400 cursor-pointer md:max-w-[116px] lg:max-w-[140px]"
                >
                  <option value="ALL">분양 전체</option>
                  <option value="청약접수중">청약접수중</option>
                  <option value="선착순분양">선착순분양</option>
                  <option value="분양예정">분양예정</option>
                </select>
              ) : (
                <select
                  aria-label="시·군·구 선택"
                  value={
                    regionSelection.sigungu
                      ? regionSelection.sigungu.code
                      : 'ALL'
                  }
                  onChange={(e) => handleSigunguChange(e.target.value)}
                  className="w-full min-w-0 md:w-auto px-1 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer md:max-w-[116px] lg:max-w-[170px]"
                >
                  <option value="ALL">
                    {regionSelection.sido.shortName} 전체 (주요 단지)
                  </option>
                  {regionSelection.sido.sigungu.map((sg) => (
                    <option key={sg.code} value={sg.code}>
                      {sg.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Row 2 on Mobile (Full-width Search), inline on Tablet/Desktop */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex items-center gap-1.5 w-full md:w-auto md:flex-1 md:min-w-[140px] xl:flex-none"
          >
            <div className="relative flex-1 xl:flex-none">
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  if (dealMode === 'presale' && e.target.value.trim() === '') {
                    setPresaleSearchText('');
                  }
                }}
                placeholder={
                  dealMode === 'presale'
                    ? '분양 단지·지역·건설사 검색'
                    : '지역 또는 단지명 검색'
                }
                className="w-full xl:w-52 pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              검색
            </button>
          </form>
        </div>

        {/* Unboxed Inline Summary Metrics (compact hidden on mobile when map is enlarged) */}
        <div
          className={`flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums ${
            mobileMapSize === 'large' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <span>
            가용 매매{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatEok(budget.maxBuyPriceMan, true)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            가용 전세{' '}
            <strong className="text-slate-900 dark:text-slate-100">
              {formatEok(budget.maxJeonseDepositMan, true)}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            조건 충족{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {matchedCount}/{evaluatedComplexes.length}단지
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            {dealMode === 'presale'
              ? `전국 분양 ${visibleComplexes.length}곳 표시 중`
              : molitStatus === 'loading'
              ? '국토부 실거래가 조회 중...'
              : molitStatus === 'connected'
              ? `국토부 실거래 매칭 ${molitMatchedCount}/${complexes.length}`
              : molitStatus === 'unconfigured'
              ? '모의 시세 (국토부 키 미설정)'
              : molitStatus === 'error'
              ? '실거래가 조회 일시 오류 (모의 시세)'
              : '시세 준비 중'}
          </span>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Left Sidebar (Filters + List) */}
        <aside
          className={`w-full lg:w-[390px] bg-white dark:bg-slate-900 border-b-2 lg:border-b-0 lg:border-r-2 border-slate-300 dark:border-slate-700 lg:shadow-[4px_0_16px_-4px_rgba(15,23,42,0.14)] dark:lg:shadow-[4px_0_18px_-4px_rgba(0,0,0,0.55)] flex-col lg:h-full z-20 transition-colors ${
            mobileMapSize === 'large'
              ? 'hidden lg:flex'
              : mobileMapSize === 'small'
              ? 'flex flex-1 min-h-[150px] lg:flex-none'
              : 'flex h-[175px] sm:h-[220px] lg:h-auto shrink-0'
          }`}
        >
          {/* Sidebar Tabs */}
          <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => onChangeSidebarTab('filter')}
              className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                sidebarTab === 'filter'
                  ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/40'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              예산·출퇴근 조건
            </button>
            <button
              type="button"
              onClick={() => onChangeSidebarTab('list')}
              className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                sidebarTab === 'list'
                  ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/40'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              단지 목록 ({visibleComplexes.length})
            </button>
          </div>

          {/* Sidebar Body */}
          <div className="flex-1 overflow-y-auto">
            {sidebarTab === 'filter' ? (
              <div className="p-4 space-y-6">
                {/* Section A: Budget */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>내 자금 여력</span>
                    </h2>

                    {/* Interactive DSR % Input + Up/Down Arrows */}
                    <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        DSR
                      </span>
                      <input
                        type="number"
                        aria-label="DSR 기준 비율(%)"
                        min={0}
                        max={100}
                        step={1}
                        value={profile.dsrLimitPct ?? 40}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          const clamped = Number.isFinite(raw)
                            ? Math.min(100, Math.max(0, Math.round(raw)))
                            : 0;
                          onChangeProfile({...profile, dsrLimitPct: clamped});
                        }}
                        className="w-9 text-right text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        %
                      </span>
                      <div className="flex flex-col border-l border-slate-200 dark:border-slate-700 pl-1 ml-0.5">
                        <button
                          type="button"
                          aria-label="DSR 비율 올리기"
                          onClick={() =>
                            onChangeProfile({
                              ...profile,
                              dsrLimitPct: Math.min(
                                100,
                                (profile.dsrLimitPct ?? 40) + 1
                              ),
                            })
                          }
                          className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                        >
                          <ChevronUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label="DSR 비율 내리기"
                          onClick={() =>
                            onChangeProfile({
                              ...profile,
                              dsrLimitPct: Math.max(
                                0,
                                (profile.dsrLimitPct ?? 40) - 1
                              ),
                            })
                          }
                          className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                        >
                          <ChevronDown className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Cash Input (0원 ~ 15억) + Arrows + Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-600 dark:text-slate-400">보유 현금</span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                        {formatEok(profile.cashMan)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="보유 현금 1,000만원 내리기"
                        onClick={() =>
                          onChangeProfile({
                            ...profile,
                            cashMan: Math.max(0, profile.cashMan - 1000),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 bg-white dark:bg-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-400">
                        <input
                          type="number"
                          aria-label="보유 현금 직접 입력(만원)"
                          min={0}
                          max={150000}
                          step={1000}
                          value={profile.cashMan}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const clamped = Number.isFinite(raw)
                              ? Math.min(150000, Math.max(0, Math.round(raw)))
                              : 0;
                            onChangeProfile({...profile, cashMan: clamped});
                          }}
                          className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          만원
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label="보유 현금 1,000만원 올리기"
                        onClick={() =>
                          onChangeProfile({
                            ...profile,
                            cashMan: Math.min(150000, profile.cashMan + 1000),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={150000}
                      step={1000}
                      value={Math.min(150000, Math.max(0, profile.cashMan))}
                      onChange={(e) =>
                        onChangeProfile({
                          ...profile,
                          cashMan: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                      <span>0원</span>
                      <span>5억</span>
                      <span>15억</span>
                    </div>
                  </div>

                  {/* Income Input (0원 ~ 10억) + Arrows + Slider */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-600 dark:text-slate-400">부부 합산 연소득</span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                        {formatEok(profile.annualIncomeMan)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="부부 합산 연소득 500만원 내리기"
                        onClick={() =>
                          onChangeProfile({
                            ...profile,
                            annualIncomeMan: Math.max(
                              0,
                              profile.annualIncomeMan - 500
                            ),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                      <div className="flex-1 flex items-center border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 bg-white dark:bg-slate-800 focus-within:border-blue-600 dark:focus-within:border-blue-400">
                        <input
                          type="number"
                          aria-label="부부 합산 연소득 직접 입력(만원)"
                          min={0}
                          max={100000}
                          step={500}
                          value={profile.annualIncomeMan}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const clamped = Number.isFinite(raw)
                              ? Math.min(100000, Math.max(0, Math.round(raw)))
                              : 0;
                            onChangeProfile({
                              ...profile,
                              annualIncomeMan: clamped,
                            });
                          }}
                          className="w-full text-right text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          만원
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label="부부 합산 연소득 500만원 올리기"
                        onClick={() =>
                          onChangeProfile({
                            ...profile,
                            annualIncomeMan: Math.min(
                              100000,
                              profile.annualIncomeMan + 500
                            ),
                          })
                        }
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer shrink-0"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100000}
                      step={500}
                      value={Math.min(
                        100000,
                        Math.max(0, profile.annualIncomeMan)
                      )}
                      onChange={(e) =>
                        onChangeProfile({
                          ...profile,
                          annualIncomeMan: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
                      <span>0원</span>
                      <span>5억</span>
                      <span>10억</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400">
                        기존 대출 월 상환(만)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={5}
                        value={profile.existingDebtMonthlyMan}
                        onChange={(e) =>
                          onChangeProfile({
                            ...profile,
                            existingDebtMonthlyMan: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono-num text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                      />
                    </label>

                    {/* First-time Buyer Checkbox + Interactive LTV % Input with Up/Down Arrows */}
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={profile.isFirstTimeBuyer}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            onChangeProfile({
                              ...profile,
                              isFirstTimeBuyer: checked,
                              ltvLimitPct: checked ? 80 : 70,
                            });
                          }}
                          className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                        />
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          생애최초
                        </span>
                      </label>

                      <div className="inline-flex items-center gap-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-0.5 shrink-0">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          LTV
                        </span>
                        <input
                          type="number"
                          aria-label="LTV 기준 비율(%)"
                          min={0}
                          max={100}
                          step={1}
                          value={effectiveLtvPct}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const raw = Number(e.target.value);
                            const clamped = Number.isFinite(raw)
                              ? Math.min(100, Math.max(0, Math.round(raw)))
                              : 0;
                            onChangeProfile({
                              ...profile,
                              ltvLimitPct: clamped,
                            });
                          }}
                          className="w-9 text-right text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          %
                        </span>
                        <div className="flex flex-col border-l border-slate-200 dark:border-slate-700 pl-1 ml-0.5">
                          <button
                            type="button"
                            aria-label="LTV 비율 올리기"
                            onClick={() =>
                              onChangeProfile({
                                ...profile,
                                ltvLimitPct: Math.min(
                                  100,
                                  effectiveLtvPct + 1
                                ),
                              })
                            }
                            className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                          >
                            <ChevronUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="LTV 비율 내리기"
                            onClick={() =>
                              onChangeProfile({
                                ...profile,
                                ltvLimitPct: Math.max(0, effectiveLtvPct - 1),
                              })
                            }
                            className="text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 leading-none cursor-pointer"
                          >
                            <ChevronDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Bank Rate Preset Selector */}
                  <label className="block space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      은행별 참고 금리 (주담대 · 전세)
                    </span>
                    <p className="text-[clamp(8.5px,2.4vw,10px)] tracking-[-0.03em] whitespace-nowrap text-center text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 rounded px-1.5 py-1 leading-snug">
                      {BANK_RATE_DISCLAIMER}
                    </p>
                    <select
                      aria-label="적용 은행 금리 선택"
                      value={
                        findBankPresetById(profile.selectedBankId)?.id ??
                        'custom'
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') {
                          onChangeProfile({
                            ...profile,
                            selectedBankId: 'custom',
                          });
                          return;
                        }
                        const preset = findBankPresetById(val);
                        if (!preset) return;
                        onChangeProfile({
                          ...profile,
                          selectedBankId: preset.id,
                          mortgageRate: preset.mortgageRate,
                          jeonseRate: preset.jeonseRate,
                        });
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer"
                    >
                      <option value="custom">
                        직접 입력 (매매 {profile.mortgageRate.toFixed(2)}% · 전세{' '}
                        {profile.jeonseRate.toFixed(2)}%)
                      </option>
                      {BANK_RATE_PRESETS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.shortName} · 매매 {b.mortgageRate.toFixed(2)}% / 전세{' '}
                          {b.jeonseRate.toFixed(2)}%
                        </option>
                      ))}
                    </select>
                  </label>

                  {/* Calculated Budget Box */}
                  <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-700 p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg text-center">
                    <div className="pr-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        매매 가능 상한
                      </div>
                      <div className="text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                        {formatEok(budget.maxBuyPriceMan)}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        월 {formatMonthlyMan(budget.maxBuyMonthlyPaymentMan)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        (이자 {formatMonthlyMan(budget.maxBuyFirstMonthInterestMan)} ·{' '}
                        {profile.mortgageRate.toFixed(2)}%)
                      </div>
                    </div>
                    <div className="pl-2">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        전세 가능 상한
                      </div>
                      <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                        {formatEok(budget.maxJeonseDepositMan)}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        이자 월 {formatMonthlyMan(budget.maxJeonseMonthlyInterestMan)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        (연 {profile.jeonseRate.toFixed(2)}%)
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section C: Commute */}
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>맞벌이 출퇴근 권역</span>
                    </h2>
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={commute.enablePartner}
                        onChange={(e) =>
                          onChangeCommute({
                            ...commute,
                            enablePartner: e.target.checked,
                          })
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                      />
                      배우자 포함
                    </label>
                  </div>

                  <WorkplacePicker
                    label="내 직장 (직장 1)"
                    value={commute.workplace1}
                    onChange={(wp) =>
                      onChangeCommute({...commute, workplace1: wp})
                    }
                    presetCache={presetCache}
                    onCachePreset={(id, target) =>
                      setPresetCache((prev) => ({...prev, [id]: target}))
                    }
                  />

                  {commute.enablePartner && (
                    <WorkplacePicker
                      label="배우자 직장 (직장 2)"
                      value={commute.workplace2}
                      onChange={(wp) =>
                        onChangeCommute({...commute, workplace2: wp})
                      }
                      presetCache={presetCache}
                      onCachePreset={(id, target) =>
                        setPresetCache((prev) => ({...prev, [id]: target}))
                      }
                    />
                  )}

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">최대 허용 통근 시간</span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                        {commute.maxCommuteMinutes}분 이내
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={90}
                      step={5}
                      value={commute.maxCommuteMinutes}
                      onChange={(e) =>
                        onChangeCommute({
                          ...commute,
                          maxCommuteMinutes: Number(e.target.value),
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>

                  <label className="p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg flex items-center justify-between gap-2 cursor-pointer">
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        조건 충족 단지만 지도에 표시
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        예산·통근 초과 단지를 숨기고 후보만 봅니다
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={commute.onlyWithinBudgetAndCommute}
                      onChange={(e) =>
                        onChangeCommute({
                          ...commute,
                          onlyWithinBudgetAndCommute: e.target.checked,
                        })
                      }
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 cursor-pointer"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => onChangeSidebarTab('list')}
                    className="w-full py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                  >
                    조건에 맞는 {matchedCount}개 단지 목록 보기
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoadingPlaces && (
                  <div className="p-4 space-y-3">
                    {[1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="h-20 bg-slate-100 dark:bg-slate-800 rounded-lg animate-pulse"
                      />
                    ))}
                  </div>
                )}

                {!isLoadingPlaces && placesError && (
                  <div className="p-6 text-center space-y-3">
                    <p className="text-xs text-red-600 dark:text-red-400">{placesError}</p>
                    <button
                      type="button"
                      onClick={() => void fetchComplexes(true)}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg cursor-pointer"
                    >
                      다시 불러오기
                    </button>
                  </div>
                )}

                {!isLoadingPlaces &&
                  !placesError &&
                  visibleComplexes.length === 0 && (
                    <div className="p-6 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        현재 조건을 충족하는 단지가 없습니다
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        예산 한도나 허용 통근 시간을 조금 넓히거나, &ldquo;조건 충족 단지만 표시&rdquo; 옵션을 꺼서 전체 시세를 확인해 보세요.
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCommute({
                            ...commute,
                            onlyWithinBudgetAndCommute: false,
                          })
                        }
                        className="px-3.5 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 rounded-lg cursor-pointer"
                      >
                        전체 단지 모두 보기
                      </button>
                    </div>
                  )}

                {!isLoadingPlaces &&
                  visibleComplexes.map(
                    ({
                      complex,
                      afford,
                      risk,
                      wp1Min,
                      wp2Min,
                      matchesAll,
                    }) => {
                      const isSelected = complex.id === selectedComplexId;
                      return (
                        <div
                          key={complex.id}
                          onClick={() => handleSelectComplex(complex)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectComplex(complex);
                            }
                          }}
                          className={`p-4 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/70 dark:bg-blue-950/50'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {complex.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {complex.areaPyeong}평 ·{' '}
                                {complex.isPresale
                                  ? `${complex.builtYear}년 입주예정`
                                  : `${complex.builtYear}년`}{' '}
                                · {complex.households.toLocaleString('ko-KR')}세대
                              </div>
                            </div>

                            {/* Status badge (Soft pastel: Presale violet / Safe emerald / Caution amber / Danger rose) */}
                            {complex.isPresale ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-700">
                                {complex.presaleStage ?? '분양중'}
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap shrink-0 ${
                                  risk.level === 'safe'
                                    ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                                    : risk.level === 'caution'
                                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                                    : 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                                }`}
                              >
                                {risk.level === 'safe' ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : risk.level === 'caution' ? (
                                  <AlertTriangle className="w-3 h-3" />
                                ) : (
                                  <ShieldAlert className="w-3 h-3" />
                                )}
                                {risk.levelLabel}
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 flex items-baseline justify-between gap-2 tabular-nums">
                            <div className="text-xs text-slate-600 dark:text-slate-400 space-x-2">
                              {complex.isPresale ? (
                                <>
                                  <span>
                                    분양{' '}
                                    <strong className="text-violet-700 dark:text-violet-300">
                                      {formatEok(afford.effectiveSaleMan, true)}
                                    </strong>
                                  </span>
                                  {complex.developer && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                      · {complex.developer}
                                    </span>
                                  )}
                                </>
                              ) : (
                                <>
                                  {dealMode !== 'jeonse' && (
                                    <span>
                                      매{' '}
                                      <strong className="text-slate-900 dark:text-slate-100">
                                        {formatEok(afford.effectiveSaleMan, true)}
                                      </strong>
                                    </span>
                                  )}
                                  {dealMode !== 'buy' && (
                                    <span>
                                      전{' '}
                                      <strong className="text-slate-900 dark:text-slate-100">
                                        {formatEok(afford.effectiveJeonseMan, true)}
                                      </strong>
                                    </span>
                                  )}
                                  <span className="text-slate-500 dark:text-slate-400">
                                    ({risk.jeonseRatioPct}%)
                                  </span>
                                </>
                              )}
                            </div>

                            <span
                              className={`text-[11px] font-semibold ${
                                matchesAll
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {matchesAll ? '조건 충족' : '예산/통근 초과'}
                            </span>
                          </div>

                          {(wp1Min !== null || wp2Min !== null) && (
                            <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-2">
                              {wp1Min !== null && (
                                <span>
                                  {commute.workplace1?.label} {wp1Min}분
                                </span>
                              )}
                              {wp1Min !== null && wp2Min !== null && (
                                <span aria-hidden="true">·</span>
                              )}
                              {wp2Min !== null && (
                                <span>
                                  {commute.workplace2?.label} {wp2Min}분
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    }
                  )}
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Map Height Switcher Bar */}
        <div className="lg:hidden bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center justify-between gap-2 shrink-0 z-20">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <MapIcon className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>지도 크기</span>
            </div>
            <button
              type="button"
              onClick={() =>
                setMobileMapSize((prev) =>
                  prev === 'large' ? 'medium' : 'large'
                )
              }
              className="px-2 py-0.5 text-[11px] font-semibold rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>{mobileMapSize === 'large' ? '조건·목록' : '조건 접기'}</span>
              {mobileMapSize === 'large' ? (
                <ChevronDown className="w-3 h-3" />
              ) : (
                <ChevronUp className="w-3 h-3" />
              )}
            </button>
          </div>
          <div className="flex items-center gap-1">
            <div
              role="group"
              aria-label="모바일 지도 크기 선택"
              className="flex items-center gap-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-md p-0.5"
            >
              {(
                [
                  {id: 'small', label: '작게'},
                  {id: 'medium', label: '보통'},
                  {id: 'large', label: '크게'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMobileMapSize(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                    mobileMapSize === opt.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setMobileMapSize((prev) =>
                  prev === 'large' ? 'small' : 'large'
                )
              }
              title={
                mobileMapSize === 'large'
                  ? '지도 작게 (조건·목록 보기)'
                  : '지도 크게 보기'
              }
              aria-label={
                mobileMapSize === 'large' ? '지도 작게' : '지도 크게'
              }
              className="p-1.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
            >
              {mobileMapSize === 'large' ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Center Kakao Map Canvas */}
        <main
          className={`relative bg-slate-100 dark:bg-slate-950 lg:flex-1 lg:h-full lg:min-h-0 ${
            mobileMapSize === 'small'
              ? 'h-[190px] shrink-0'
              : mobileMapSize === 'large'
              ? 'flex-1 min-h-[260px]'
              : 'flex-1 min-h-[180px]'
          }`}
        >
          <KakaoMapCanvas
            defaultCenter={DEFAULT_SEOUL_CENTER}
            defaultLevel={6}
            mapType={kakaoMapType}
            isDarkMode={isDarkMode}
            onMapReady={setMap}
          >
            {/* Dong Neighborhood Badges (enlarge & colorize on mouse move) */}
            {showDongZones &&
              dongZones.map((zone) => {
                const isHovered = activeDongName === zone.dongName;
                return (
                  <KakaoCustomOverlay
                    key={`dong-zone-${zone.dongName}`}
                    position={zone.center}
                    zIndex={isHovered ? 36 : 14}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      title={`${zone.dongName} (${zone.count}단지)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (map && window.kakao?.maps) {
                          map.panTo(
                            new window.kakao.maps.LatLng(
                              zone.center.lat,
                              zone.center.lng
                            )
                          );
                          if (map.getLevel() > 4) {
                            map.setLevel(4);
                          }
                        }
                      }}
                      onMouseEnter={() => setHoveredDongName(zone.dongName)}
                      onMouseLeave={() =>
                        setHoveredDongName((prev) =>
                          prev === zone.dongName ? null : prev
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border shadow-sm transition-all duration-200 cursor-pointer select-none whitespace-nowrap tabular-nums ${
                        isHovered
                          ? `${zone.palette.activeBadge} scale-115 shadow-lg`
                          : `${zone.palette.idleBadge} scale-100 opacity-90`
                      }`}
                    >
                      <span className="text-[11px] font-bold">
                        {zone.dongName}
                      </span>
                      <span
                        className={`ml-1.5 text-[10px] font-semibold ${
                          isHovered ? 'text-white/90' : 'opacity-75'
                        }`}
                      >
                        {isHovered
                          ? `평균 ${formatEok(
                              dealMode === 'jeonse'
                                ? zone.avgJeonseMan
                                : zone.avgSaleMan,
                              true
                            )} · ${zone.count}단지`
                          : `${zone.count}단지`}
                      </span>
                    </div>
                  </KakaoCustomOverlay>
                );
              })}

            {/* Apartment Complex KakaoCustomOverlays (Color-coded pastel cards by Presale / Safe / Caution / Danger) */}
            {visibleComplexes.map(
              ({complex, afford, risk, matchesAll}) => {
                const isSelected = complex.id === selectedComplexId;
                const isHovered = complex.id === hoveredComplexId;
                const isPresale = Boolean(complex.isPresale);

                const primaryLabel = isPresale
                  ? '분양 '
                  : dealMode === 'jeonse'
                  ? '전 '
                  : '매 ';
                const primaryPrice =
                  !isPresale && dealMode === 'jeonse'
                    ? formatEok(afford.effectiveJeonseMan, true)
                    : formatEok(afford.effectiveSaleMan, true);
                const statusBadgeLabel = isPresale
                  ? complex.presaleStage ?? '분양중'
                  : risk.levelLabel;
                const secondaryText = isPresale
                  ? complex.dongName || complex.name
                  : dealMode === 'both'
                  ? `전 ${formatEok(afford.effectiveJeonseMan, true)}`
                  : `전세가율 ${risk.jeonseRatioPct}%`;

                // Opaque soft pastel card colors with razor-sharp text contrast
                const cardColorClass = isPresale
                  ? isSelected
                    ? 'bg-violet-200 dark:bg-violet-900 text-slate-950 dark:text-white border-violet-500 dark:border-violet-400 ring-2 ring-violet-300 dark:ring-violet-500/70 shadow-lg'
                    : isHovered
                    ? 'bg-violet-200 dark:bg-violet-900 text-slate-950 dark:text-white border-violet-500 dark:border-violet-400 shadow-md'
                    : matchesAll
                    ? 'bg-violet-100 dark:bg-violet-950 text-slate-950 dark:text-white border-violet-400 dark:border-violet-500 hover:bg-violet-200 dark:hover:bg-violet-900'
                    : 'bg-violet-50 dark:bg-violet-950 text-slate-900 dark:text-violet-100 border-violet-300 dark:border-violet-600 hover:bg-violet-100 dark:hover:bg-violet-900'
                  : risk.level === 'safe'
                  ? isSelected
                    ? 'bg-emerald-200 dark:bg-emerald-900 text-slate-950 dark:text-white border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-300 dark:ring-emerald-500/70 shadow-lg'
                    : isHovered
                    ? 'bg-emerald-200 dark:bg-emerald-900 text-slate-950 dark:text-white border-emerald-500 dark:border-emerald-400 shadow-md'
                    : matchesAll
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-slate-950 dark:text-white border-emerald-400 dark:border-emerald-500 hover:bg-emerald-200 dark:hover:bg-emerald-900'
                    : 'bg-emerald-50 dark:bg-emerald-950 text-slate-900 dark:text-emerald-100 border-emerald-300 dark:border-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900'
                  : risk.level === 'caution'
                  ? isSelected
                    ? 'bg-amber-200 dark:bg-amber-900 text-slate-950 dark:text-white border-amber-500 dark:border-amber-400 ring-2 ring-amber-300 dark:ring-amber-500/70 shadow-lg'
                    : isHovered
                    ? 'bg-amber-200 dark:bg-amber-900 text-slate-950 dark:text-white border-amber-500 dark:border-amber-400 shadow-md'
                    : matchesAll
                    ? 'bg-amber-100 dark:bg-amber-950 text-slate-950 dark:text-white border-amber-400 dark:border-amber-500 hover:bg-amber-200 dark:hover:bg-amber-900'
                    : 'bg-amber-50 dark:bg-amber-950 text-slate-900 dark:text-amber-100 border-amber-300 dark:border-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900'
                  : isSelected
                  ? 'bg-rose-200 dark:bg-rose-900 text-slate-950 dark:text-white border-rose-500 dark:border-rose-400 ring-2 ring-rose-300 dark:ring-rose-500/70 shadow-lg'
                  : isHovered
                  ? 'bg-rose-200 dark:bg-rose-900 text-slate-950 dark:text-white border-rose-500 dark:border-rose-400 shadow-md'
                  : matchesAll
                  ? 'bg-rose-100 dark:bg-rose-950 text-slate-950 dark:text-white border-rose-400 dark:border-rose-500 hover:bg-rose-200 dark:hover:bg-rose-900'
                  : 'bg-rose-50 dark:bg-rose-950 text-slate-900 dark:text-rose-100 border-rose-300 dark:border-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900';

                const pillClass = isPresale
                  ? 'bg-violet-200 dark:bg-violet-800 text-violet-950 dark:text-white'
                  : risk.level === 'safe'
                  ? 'bg-emerald-200 dark:bg-emerald-800 text-emerald-950 dark:text-white'
                  : risk.level === 'caution'
                  ? 'bg-amber-200 dark:bg-amber-800 text-amber-950 dark:text-white'
                  : 'bg-rose-200 dark:bg-rose-800 text-rose-950 dark:text-white';

                const secondaryClass = 'text-slate-800 dark:text-slate-200';

                return (
                  <KakaoCustomOverlay
                    key={complex.id}
                    position={{lat: complex.lat, lng: complex.lng}}
                    zIndex={
                      isSelected
                        ? 55
                        : isHovered
                        ? 48
                        : isPresale
                        ? 28
                        : matchesAll
                        ? 20
                        : 8
                    }
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      title={complex.name}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSelectComplex(complex);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectComplex(complex);
                        }
                      }}
                      onMouseEnter={() => setHoveredComplexId(complex.id)}
                      onMouseLeave={() =>
                        setHoveredComplexId((prev) =>
                          prev === complex.id ? null : prev
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg border shadow-md transition-colors duration-150 cursor-pointer select-none antialiased ${cardColorClass}`}
                    >
                      <div className="flex items-center justify-between gap-1.5 text-[12px] font-extrabold tracking-tight leading-tight whitespace-nowrap tabular-nums">
                        <span>
                          {primaryLabel}
                          {primaryPrice}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none ${pillClass}`}
                        >
                          {statusBadgeLabel}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-semibold leading-tight mt-0.5 whitespace-nowrap tabular-nums max-w-[136px] truncate ${secondaryClass}`}
                      >
                        {secondaryText}
                      </div>
                    </div>
                  </KakaoCustomOverlay>
                );
              }
            )}

            {/* Workplace 1 Marker */}
            {commute.workplace1 && (
              <KakaoCustomOverlay
                position={{
                  lat: commute.workplace1.lat,
                  lng: commute.workplace1.lng,
                }}
                zIndex={40}
              >
                <div
                  title={`직장 1: ${commute.workplace1.label}`}
                  className="px-2.5 py-1 bg-slate-900 text-white text-xs font-bold rounded-md shadow-md whitespace-nowrap"
                >
                  직장1 · {commute.workplace1.label}
                </div>
              </KakaoCustomOverlay>
            )}

            {/* Workplace 2 Marker */}
            {commute.enablePartner && commute.workplace2 && (
              <KakaoCustomOverlay
                position={{
                  lat: commute.workplace2.lat,
                  lng: commute.workplace2.lng,
                }}
                zIndex={40}
              >
                <div
                  title={`직장 2: ${commute.workplace2.label}`}
                  className="px-2.5 py-1 bg-indigo-700 text-white text-xs font-bold rounded-md shadow-md whitespace-nowrap"
                >
                  직장2 · {commute.workplace2.label}
                </div>
              </KakaoCustomOverlay>
            )}

            {/* Kakao Route Overlay when requested */}
            <RouteOverlay
              origin={routeOrigin}
              destination={routeDestination}
              travelMode={activeTravelMode}
              color={activeRouteTarget === 'wp2' ? '#4338CA' : '#2563EB'}
              onStateChange={setRouteState}
            />

            {/* Nearby Bus Stops, Subway & Train Stations (Walking & Cycling Routes) */}
            <NearbyTransitOverlay
              complexId={selectedComplex?.id ?? null}
              origin={
                selectedComplex
                  ? {lat: selectedComplex.lat, lng: selectedComplex.lng}
                  : null
              }
              enabled={Boolean(selectedComplex && showTransitRoutes)}
              categoryFilter={transitCategoryFilter}
              travelFilter={transitTravelFilter}
              focusedStationId={focusedTransitStationId}
              onSelectStation={(stationId) => {
                setFocusedTransitStationId(stationId);
                if (stationId && map && transitSnapshot && window.kakao?.maps) {
                  const st = transitSnapshot.stations.find(
                    (s) => s.id === stationId
                  );
                  if (st && selectedComplex) {
                    const kakaoMaps = window.kakao.maps;
                    const bounds = new kakaoMaps.LatLngBounds();
                    bounds.extend(
                      new kakaoMaps.LatLng(
                        selectedComplex.lat,
                        selectedComplex.lng
                      )
                    );
                    bounds.extend(new kakaoMaps.LatLng(st.lat, st.lng));
                    map.setBounds(bounds, 84, 84, 84, 84);
                  }
                }
              }}
              onSnapshotChange={setTransitSnapshot}
            />

            {/* User Current Location Marker & Popup */}
            {userLocation && (
              <>
                <KakaoCustomOverlay
                  position={{lat: userLocation.lat, lng: userLocation.lng}}
                  zIndex={60}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    title="내 현재 위치"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowUserLocationInfo((prev) => !prev);
                    }}
                    className="relative flex items-center justify-center w-8 h-8 cursor-pointer"
                  >
                    <span className="absolute w-7 h-7 rounded-full bg-blue-500/30 animate-ping" />
                    <span className="relative w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-md" />
                  </div>
                </KakaoCustomOverlay>
                {showUserLocationInfo && (
                  <KakaoCustomOverlay
                    position={{lat: userLocation.lat, lng: userLocation.lng}}
                    xAnchor={0.5}
                    yAnchor={1.35}
                    zIndex={65}
                  >
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="w-[210px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-2.5 space-y-1.5 text-slate-900 dark:text-slate-100"
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold">내 현재 위치</div>
                        <button
                          type="button"
                          onClick={() => setShowUserLocationInfo(false)}
                          aria-label="내 위치 정보 닫기"
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        정확도 반경 약 {Math.round(userLocation.accuracy)}m
                      </div>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (map && window.kakao?.maps) {
                              map.panTo(
                                new window.kakao.maps.LatLng(
                                  userLocation.lat,
                                  userLocation.lng
                                )
                              );
                              map.setLevel(3);
                            }
                          }}
                          className="px-2 py-1 text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-100 cursor-pointer"
                        >
                          위치로 이동
                        </button>
                        <button
                          type="button"
                          onClick={handleClearLocation}
                          className="px-2 py-1 text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded hover:bg-slate-200 cursor-pointer"
                        >
                          표시 끄기
                        </button>
                      </div>
                    </div>
                  </KakaoCustomOverlay>
                )}
              </>
            )}
          </KakaoMapCanvas>

          {/* Top-Left Floating Nearby Transit Walking/Cycling Control (when complex selected) */}
          {selectedComplex && (
            <div className="absolute top-3 left-3 z-20 max-w-[calc(100%-220px)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md p-2 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowTransitRoutes((prev) => !prev)}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    showTransitRoutes
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <TrainFront className="w-3 h-3" />
                  <span>주변 교통 동선</span>
                </button>

                {showTransitRoutes && (
                  <>
                    <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-md p-0.5">
                      {(
                        [
                          {id: 'all', label: '전체'},
                          {id: 'bus', label: '버스'},
                          {id: 'subway', label: '지하철'},
                          {id: 'train', label: '기차역'},
                        ] as const
                      ).map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setTransitCategoryFilter(cat.id);
                            setFocusedTransitStationId(null);
                          }}
                          className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                            transitCategoryFilter === cat.id
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 rounded-md p-0.5">
                      {(
                        [
                          {id: 'both', label: '도보+자전거'},
                          {id: 'walking', label: '도보'},
                          {id: 'bicycling', label: '자전거'},
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setTransitTravelFilter(mode.id)}
                          className={`px-1.5 py-0.5 text-[11px] font-semibold rounded transition-colors cursor-pointer ${
                            transitTravelFilter === mode.id
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-sm'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              {showTransitRoutes && (
                <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-600 dark:text-slate-300 px-0.5">
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                    <Footprints className="w-3 h-3" />
                    <span className="inline-block w-3 border-b-2 border-dotted border-emerald-600 dark:border-emerald-400" />
                    도보 경로
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">
                    <Bike className="w-3 h-3" />
                    <span className="inline-block w-3 border-b-2 border-orange-500 dark:border-orange-400" />
                    자전거 경로
                  </span>
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    · 20분 미만만 표시 (20분 이상 제외)
                  </span>
                  {transitSnapshot?.loading && (
                    <span className="text-slate-400 dark:text-slate-500">
                      주변 정류장·역 탐색 중...
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Top-Right Floating Map Controls (Map Type + Dong Overlay + Current Location) */}
          <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              <div className="flex items-center bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setKakaoMapType('roadmap')}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    kakaoMapType === 'roadmap'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  일반
                </button>
                <button
                  type="button"
                  onClick={() => setKakaoMapType('skyview')}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    kakaoMapType === 'skyview'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  스카이뷰
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowDongZones((prev) => !prev)}
                title="마우스 이동 시 동 영역 확대 및 색상 강조"
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border shadow-md inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showDongZones
                    ? 'bg-violet-600 text-white border-violet-700 hover:bg-violet-700'
                    : 'bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>동 영역 강조</span>
              </button>

              <div className="flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md p-1">
                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={isLocating}
                  title="내 현재 위치 표시"
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
                    userLocation
                      ? 'bg-blue-600 text-white hover:bg-blue-700'
                      : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isLocating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LocateFixed className="w-3.5 h-3.5" />
                  )}
                  <span>{isLocating ? '위치 확인 중...' : '내 위치'}</span>
                </button>
                {userLocation && (
                  <button
                    type="button"
                    onClick={handleClearLocation}
                    aria-label="내 위치 표시 끄기"
                    title="내 위치 표시 끄기"
                    className="p-1 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {showDongZones && activeDongZone && (
              <div
                className={`px-3 py-1.5 rounded-lg border shadow-md text-xs font-semibold flex items-center gap-2 transition-all tabular-nums ${activeDongZone.palette.activeBadge}`}
              >
                <span>{activeDongZone.dongName}</span>
                <span className="text-[11px] font-medium opacity-90">
                  평균{' '}
                  {formatEok(
                    dealMode === 'jeonse'
                      ? activeDongZone.avgJeonseMan
                      : activeDongZone.avgSaleMan,
                    true
                  )}{' '}
                  · {activeDongZone.count}단지
                </span>
              </div>
            )}

            {locationError && (
              <div className="max-w-[260px] bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-[11px] leading-snug px-3 py-2 rounded-lg shadow-md flex items-start gap-2">
                <span className="flex-1">{locationError}</span>
                <button
                  type="button"
                  onClick={() => setLocationError(null)}
                  aria-label="위치 오류 닫기"
                  className="text-red-400 hover:text-red-600 dark:hover:text-red-200 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Bottom-Left Compact Marker Color Legend */}
          <div className="absolute bottom-3 left-3 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-2.5 py-1.5 flex items-center gap-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-violet-200 dark:bg-violet-900 border border-violet-400 dark:border-violet-500 shrink-0" />
              분양
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-200 dark:bg-emerald-900 border border-emerald-400 dark:border-emerald-500 shrink-0" />
              안심
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-200 dark:bg-amber-900 border border-amber-400 dark:border-amber-500 shrink-0" />
              주의
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-200 dark:bg-rose-900 border border-rose-400 dark:border-rose-500 shrink-0" />
              위험
            </span>
          </div>

          {/* Bottom Floating Compare Bar (only shown when user has pinned complexes) */}
          {compareIds.length > 0 && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900 dark:bg-slate-800 border border-slate-700/80 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-4 z-20">
              <span className="text-xs font-medium whitespace-nowrap tabular-nums">
                후보 단지 <strong>{compareIds.length}/4</strong>개 선택됨
              </span>
              <button
                type="button"
                onClick={onOpenCompareView}
                className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                한눈에 비교하기
              </button>
            </div>
          )}
        </main>

        {/* Right Detail Drawer */}
        {selectedComplex && (
          <ComplexDetailDrawer
            complex={selectedComplex}
            profile={profile}
            onChangeProfile={onChangeProfile}
            budget={budget}
            commute={commute}
            override={overrides[selectedComplex.id]}
            onUpdateOverride={onUpdateOverride}
            checklist={
              checklists[selectedComplex.id] ?? {
                sunlight: false,
                noise: false,
                parking: false,
                slope: false,
                schoolAndTransit: false,
                memo: '',
              }
            }
            onUpdateChecklist={onUpdateChecklist}
            isCompared={compareIds.includes(selectedComplex.id)}
            onToggleCompare={onToggleCompare}
            onClose={() => {
              onSelectComplexId(null);
              setActiveRouteTarget(null);
              setRouteState({status: 'idle', measurement: null});
            }}
            activeRouteTarget={activeRouteTarget}
            activeTravelMode={activeTravelMode}
            onRequestRoute={(target, mode) => {
              setActiveRouteTarget(target);
              setActiveTravelMode(mode);
            }}
            routeState={routeState}
            transitSnapshot={transitSnapshot}
            showTransitRoutes={showTransitRoutes}
            onToggleTransitRoutes={() => setShowTransitRoutes((prev) => !prev)}
            transitTravelFilter={transitTravelFilter}
            onChangeTransitTravelFilter={setTransitTravelFilter}
            focusedTransitStationId={focusedTransitStationId}
            onSelectTransitStation={(stationId) => {
              setShowTransitRoutes(true);
              setFocusedTransitStationId(stationId);
              if (stationId && map && transitSnapshot && window.kakao?.maps) {
                const st = transitSnapshot.stations.find(
                  (s) => s.id === stationId
                );
                if (st) {
                  const kakaoMaps = window.kakao.maps;
                  const bounds = new kakaoMaps.LatLngBounds();
                  bounds.extend(
                    new kakaoMaps.LatLng(
                      selectedComplex.lat,
                      selectedComplex.lng
                    )
                  );
                  bounds.extend(new kakaoMaps.LatLng(st.lat, st.lng));
                  map.setBounds(bounds, 84, 84, 84, 84);
                }
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
