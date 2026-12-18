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
  Heart,
  Layers,
  ListFilter,
  Loader2,
  LocateFixed,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Share2,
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
  getMarketBaselineForPlace,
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
import {MapSearchOverlay, MapSearchSelection} from './MapSearchOverlay';
import {
  formatComplexSpecLine,
  getComplexDataSourceMeta,
} from '../utils/dataSource';

interface MapWorkspaceProps {
  dealMode: DealMode;
  onChangeDealMode: (mode: DealMode) => void;
  profile: UserFinanceProfile;
  onChangeProfile: (next: UserFinanceProfile) => void;
  budget: BudgetResult;
  commute: CommuteConfig;
  onChangeCommute: (next: CommuteConfig) => void;
  sidebarTab: 'filter' | 'list' | 'favorites';
  onChangeSidebarTab: (tab: 'filter' | 'list' | 'favorites') => void;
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
  comparedComplexes: ApartmentComplex[];
  onToggleCompare: (complexId: string, complex?: ApartmentComplex) => void;
  onClearCompare: () => void;
  onOpenCompareView: () => void;
  favoriteIds: string[];
  favoriteComplexes: ApartmentComplex[];
  onToggleFavorite: (complex: ApartmentComplex) => void;
  onShareComplex: (complex: ApartmentComplex) => void;
  onShareWorkspace: (regionLabel: string, candidates?: ApartmentComplex[]) => void;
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
  complexes: ApartmentComplex[];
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

function focusMapPoint(
  map: KakaoMapInstance | null,
  lat: number,
  lng: number,
  maxLevel?: number
) {
  if (!map || !window.kakao?.maps) return;
  const target = new window.kakao.maps.LatLng(lat, lng);
  if (maxLevel !== undefined && map.getLevel() > maxLevel) {
    map.setLevel(maxLevel);
    map.setCenter(target);
  } else {
    map.panTo(target);
  }
}

function focusMapCluster(
  map: KakaoMapInstance | null,
  points: {lat: number; lng: number}[],
  fallbackCenter: {lat: number; lng: number},
  maxLevel = 5,
  minLevel = 3
) {
  if (!map || !window.kakao?.maps) return;
  const kakaoMaps = window.kakao.maps;
  if (points.length <= 1) {
    const only = points[0] ?? fallbackCenter;
    focusMapPoint(map, only.lat, only.lng, Math.min(maxLevel, 4));
    return;
  }

  const bounds = new kakaoMaps.LatLngBounds();
  points.forEach((p) => bounds.extend(new kakaoMaps.LatLng(p.lat, p.lng)));
  map.setBounds(bounds, 72, 72, 72, 72);

  const nextLevel = map.getLevel();
  const centerLatLng = new kakaoMaps.LatLng(
    fallbackCenter.lat,
    fallbackCenter.lng
  );
  if (nextLevel > maxLevel) {
    map.setLevel(maxLevel);
    map.setCenter(centerLatLng);
  } else if (nextLevel < minLevel) {
    map.setLevel(minLevel);
    map.setCenter(centerLatLng);
  }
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
  comparedComplexes,
  onToggleCompare,
  onClearCompare,
  onOpenCompareView,
  favoriteIds,
  favoriteComplexes,
  onToggleFavorite,
  onShareComplex,
  onShareWorkspace,
  isDarkMode,
}: MapWorkspaceProps) {
  const {isLoaded: isKakaoSdkLoaded, restConfigured: isKakaoRestConfigured} =
    useKakaoMapsSdk();
  const [map, setMap] = useState<KakaoMapInstance | null>(null);
  const [mapZoomLevel, setMapZoomLevel] = useState<number>(6);
  const [kakaoMapType, setKakaoMapType] = useState<'roadmap' | 'skyview'>(
    'roadmap'
  );

  // Mobile bottom sheet state ('closed' | 'half' | 'full') & Tablet sidebar collapse state
  const [mobileSheetState, setMobileSheetState] = useState<
    'closed' | 'half' | 'full'
  >('closed');
  const [isTabletSidebarCollapsed, setIsTabletSidebarCollapsed] =
    useState<boolean>(false);
  const [isComparePopoverOpen, setIsComparePopoverOpen] =
    useState<boolean>(false);

  // Complexes dynamically added via direct map search jump
  const [pinnedSearchComplexes, setPinnedSearchComplexes] = useState<
    ApartmentComplex[]
  >([]);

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

                  const hasSale = Boolean(m.salePriceMan && m.salePriceMan > 0);
                  const hasJeonse = Boolean(
                    m.jeonsePriceMan && m.jeonsePriceMan > 0
                  );
                  const hasRealPrice = hasSale || hasJeonse;
                  const baseline = getMarketBaselineForPlace(
                    c.address,
                    selectedDistrictId
                  );
                  const safeRatio = Math.min(
                    0.82,
                    Math.max(0.45, baseline.avgJeonseRatio)
                  );

                  let salePriceMan = c.salePriceMan;
                  let jeonsePriceMan = c.jeonsePriceMan;
                  if (hasSale && hasJeonse) {
                    salePriceMan = m.salePriceMan!;
                    jeonsePriceMan = m.jeonsePriceMan!;
                  } else if (hasSale) {
                    salePriceMan = m.salePriceMan!;
                    jeonsePriceMan = Math.max(
                      3000,
                      Math.round((salePriceMan * safeRatio) / 500) * 500
                    );
                  } else if (hasJeonse) {
                    jeonsePriceMan = m.jeonsePriceMan!;
                    salePriceMan = Math.max(
                      5000,
                      Math.round((jeonsePriceMan / safeRatio) / 500) * 500
                    );
                  }

                  const hasBuiltYear = Boolean(
                    m.buildYear && m.buildYear > 1960
                  );
                  const hasHouseholds = Boolean(
                    m.households && m.households > 0
                  );
                  const hasParking = Boolean(
                    m.parkingPerUnit && m.parkingPerUnit > 0
                  );

                  return {
                    ...c,
                    areaSqm: m.areaSqm ?? c.areaSqm,
                    areaPyeong: m.areaPyeong ?? c.areaPyeong,
                    builtYear: hasBuiltYear ? m.buildYear! : c.builtYear,
                    salePriceMan,
                    jeonsePriceMan,
                    households: hasHouseholds ? m.households! : c.households,
                    parkingPerUnit: hasParking
                      ? m.parkingPerUnit!
                      : c.parkingPerUnit,
                    dataSource: hasRealPrice ? 'molit' : 'simulation',
                    isSaleVerified: hasSale,
                    isJeonseVerified: hasJeonse,
                    isBuiltYearVerified: hasBuiltYear
                      ? true
                      : c.isBuiltYearVerified,
                    isHouseholdsVerified: hasHouseholds
                      ? true
                      : c.isHouseholdsVerified,
                    isParkingVerified: hasParking
                      ? true
                      : c.isParkingVerified,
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
      focusMapPoint(map, userLocation.lat, userLocation.lng, 4);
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
          focusMapPoint(map, nextLoc.lat, nextLoc.lng, 4);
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

  // Track Kakao Map zoom level for automatic zoom-based clustering
  useEffect(() => {
    if (!map || !window.kakao?.maps) return;
    const kakaoMaps = window.kakao.maps;
    setMapZoomLevel(map.getLevel());

    const handleZoomChanged = () => {
      setMapZoomLevel(map.getLevel());
    };
    kakaoMaps.event.addListener(map, 'zoom_changed', handleZoomChanged);
    return () => {
      kakaoMaps.event.removeListener(map, 'zoom_changed', handleZoomChanged);
    };
  }, [map]);

  // Trigger Kakao Map relayout when tablet sidebar, mobile sheet, or desktop detail drawer changes
  const selectedComplexCoordsRef = useRef<{lat: number; lng: number} | null>(
    null
  );
  useEffect(() => {
    if (!map) return;
    const timer = window.setTimeout(() => {
      map.relayout();
      if (selectedComplexCoordsRef.current && window.kakao?.maps) {
        map.setCenter(
          new window.kakao.maps.LatLng(
            selectedComplexCoordsRef.current.lat,
            selectedComplexCoordsRef.current.lng
          )
        );
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [map, isTabletSidebarCollapsed, mobileSheetState, selectedComplexId]);

  // Live Kakao Local presale site discovery when user selects a region or enters a keyword in 'presale' mode
  const [livePresaleComplexes, setLivePresaleComplexes] = useState<
    ApartmentComplex[]
  >([]);
  const livePresaleCacheRef = useRef<Record<string, ApartmentComplex[]>>({});

  useEffect(() => {
    if (dealMode !== 'presale' || !canSearchKakao) {
      setLivePresaleComplexes([]);
      return;
    }

    const trimmedQuery = presaleSearchText.trim();
    const targetSido =
      presaleSidoCode !== 'ALL'
        ? KOREA_REGIONS.find((r) => r.code === presaleSidoCode) ?? null
        : null;

    if (trimmedQuery.length < 2) {
      setLivePresaleComplexes([]);
      return;
    }

    const searchPhrase = `${targetSido ? `${targetSido.shortName} ` : ''}${trimmedQuery} 아파트 분양`;
    const cacheKey = `${presaleSidoCode}::${searchPhrase}`;

    const cached = livePresaleCacheRef.current[cacheKey];
    if (cached) {
      setLivePresaleComplexes(cached);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void searchKakaoKeyword(searchPhrase, {size: 15})
        .then((docs) => {
          if (cancelled) return;
          const excludePattern =
            /공인중개사|부동산|분양대행|컨설팅|오피스텔|지식산업센터|상가|주차장|카페|식당|편의점|세차/i;
          const normalizeName = (raw: string) =>
            raw
              .replace(
                /(견본주택|모델하우스|홍보관|주택전시관|분양홍보관|아파트|\s+)/g,
                ''
              )
              .toLowerCase();

          const curatedForCheck = targetSido
            ? NATIONWIDE_PRESALE_COMPLEXES.filter(
                (c) => c.sidoCode === targetSido.code
              )
            : NATIONWIDE_PRESALE_COMPLEXES;
          const curatedNorms = curatedForCheck.map((c) => normalizeName(c.name));

          const discovered: ApartmentComplex[] = [];
          const seenNorms = new Set<string>();

          for (const doc of docs) {
            const rawName = (doc.place_name || '').trim();
            const category = doc.category_name || '';
            if (!rawName || excludePattern.test(`${rawName} ${category}`)) {
              continue;
            }
            const cleanName = rawName
              .replace(/\s*(견본주택|모델하우스|주택전시관|분양홍보관|홍보관)\s*$/g, '')
              .trim();
            if (!cleanName || cleanName.length < 3) continue;

            const norm = normalizeName(cleanName);
            if (!norm || seenNorms.has(norm)) continue;
            if (
              curatedNorms.some(
                (cn) => cn.length >= 4 && (cn.includes(norm) || norm.includes(cn))
              )
            ) {
              continue;
            }

            const addr = doc.road_address_name || doc.address_name || '';
            if (targetSido) {
              const matchesSido = targetSido.aliases.some((alias) =>
                addr.startsWith(alias) || addr.includes(alias)
              );
              if (!matchesSido) continue;
            }

            const inferredSido =
              targetSido ??
              KOREA_REGIONS.find((r) =>
                r.aliases.some((a) => addr.startsWith(a))
              ) ??
              KOREA_REGIONS[0];
            const inferredDistrictId = buildRegionId(
              inferredSido.code,
              inferredSido.defaultSigunguCode
            );

            const built = buildComplexFromKakaoPlace(
              {...doc, place_name: cleanName},
              inferredDistrictId
            );
            if (!built) continue;

            const tooCloseToCurated = curatedForCheck.some(
              (c) =>
                haversineMeters(
                  {lat: c.lat, lng: c.lng},
                  {lat: built.lat, lng: built.lng}
                ) < 350
            );
            if (tooCloseToCurated) continue;

            seenNorms.add(norm);
            discovered.push({
              ...built,
              id: `presale-live-${doc.id || norm}`,
              sidoCode: inferredSido.code,
              dongName: extractDongLabel(built.address, built.dongName),
              builtYear: 0,
              households: 0,
              parkingPerUnit: 0,
              isPresale: true,
              isLivePresalePlace: true,
              isSaleVerified: false,
              isJeonseVerified: false,
              isBuiltYearVerified: false,
              isHouseholdsVerified: false,
              isParkingVerified: false,
              presaleStage: '분양예정',
              presaleSchedule: '견본주택 위치 검색 · 분양가/일정 청약홈 확인',
              developer: '청약홈 확인 필요',
            });
          }

          livePresaleCacheRef.current[cacheKey] = discovered;
          setLivePresaleComplexes(discovered);
        })
        .catch(() => {
          if (!cancelled) setLivePresaleComplexes([]);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [dealMode, canSearchKakao, presaleSidoCode, presaleSearchText]);

  const filteredPresaleComplexes = useMemo<ApartmentComplex[]>(() => {
    const q = presaleSearchText.trim().toLowerCase();
    const curatedFiltered = NATIONWIDE_PRESALE_COMPLEXES.filter((c) => {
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

    if (livePresaleComplexes.length === 0) return curatedFiltered;

    const liveFiltered = livePresaleComplexes.filter((c) => {
      if (
        presaleStageFilter !== 'ALL' &&
        c.presaleStage !== presaleStageFilter
      ) {
        return false;
      }
      return true;
    });

    return [...curatedFiltered, ...liveFiltered];
  }, [
    presaleSidoCode,
    presaleStageFilter,
    presaleSearchText,
    livePresaleComplexes,
  ]);

  const activeComplexes = useMemo<ApartmentComplex[]>(() => {
    const baseList = (() => {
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
    })();

    if (pinnedSearchComplexes.length === 0) return baseList;
    const seen = new Set(baseList.map((c) => c.id));
    const extra = pinnedSearchComplexes.filter((c) => !seen.has(c.id));
    return [...extra, ...baseList];
  }, [
    dealMode,
    filteredPresaleComplexes,
    complexes,
    pinnedSearchComplexes,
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
        focusMapPoint(map, only.lat, only.lng, 5);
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
        complexes: items.map((x) => x.complex),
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
      comparedComplexes.find((c) => c.id === selectedComplexId) ??
      favoriteComplexes.find((c) => c.id === selectedComplexId) ??
      pinnedSearchComplexes.find((c) => c.id === selectedComplexId) ??
      NATIONWIDE_PRESALE_COMPLEXES.find((c) => c.id === selectedComplexId) ??
      complexes.find((c) => c.id === selectedComplexId) ??
      null,
    [
      activeComplexes,
      comparedComplexes,
      favoriteComplexes,
      pinnedSearchComplexes,
      complexes,
      selectedComplexId,
    ]
  );

  useEffect(() => {
    if (comparedComplexes.length === 0) {
      setIsComparePopoverOpen(false);
    }
  }, [comparedComplexes.length]);

  // Zoom-level spatial clustering to prevent marker overlap
  const markerRenderPlan = useMemo(() => {
    const isWideMode = mapZoomLevel >= 8;
    const isMidMode = mapZoomLevel >= 6 && mapZoomLevel <= 7;

    if (isWideMode) {
      // At wide zoom (level 8+), only render Dong-level summary cluster bubbles (+ selected complex if any)
      const soloSelected = visibleComplexes.filter(
        (item) => item.complex.id === selectedComplexId
      );
      return {
        mode: 'wide' as const,
        clusters: [] as {
          id: string;
          center: {lat: number; lng: number};
          items: typeof visibleComplexes;
          avgPriceMan: number;
          matchedCount: number;
          hasPresale: boolean;
          dominantLevel: 'presale' | 'safe' | 'caution' | 'danger';
          label: string;
        }[],
        singles: soloSelected,
      };
    }

    if (!isMidMode) {
      return {
        mode: 'detail' as const,
        clusters: [],
        singles: visibleComplexes,
      };
    }

    // Mid zoom (level 6-7): greedy proximity clustering
    const clusterRadiusMeters = mapZoomLevel === 7 ? 780 : 380;
    const singles: typeof visibleComplexes = [];
    const groups: (typeof visibleComplexes)[] = [];

    for (const item of visibleComplexes) {
      if (
        item.complex.id === selectedComplexId ||
        item.complex.id === hoveredComplexId
      ) {
        singles.push(item);
        continue;
      }

      let placed = false;
      for (const group of groups) {
        const anchor = group[0];
        const dist = haversineMeters(
          {lat: anchor.complex.lat, lng: anchor.complex.lng},
          {lat: item.complex.lat, lng: item.complex.lng}
        );
        if (dist <= clusterRadiusMeters) {
          group.push(item);
          placed = true;
          break;
        }
      }
      if (!placed) {
        groups.push([item]);
      }
    }

    const clusters: {
      id: string;
      center: {lat: number; lng: number};
      items: typeof visibleComplexes;
      avgPriceMan: number;
      matchedCount: number;
      hasPresale: boolean;
      dominantLevel: 'presale' | 'safe' | 'caution' | 'danger';
      label: string;
    }[] = [];

    groups.forEach((group, idx) => {
      if (group.length === 1) {
        singles.push(group[0]);
        return;
      }
      const avgLat =
        group.reduce((sum, x) => sum + x.complex.lat, 0) / group.length;
      const avgLng =
        group.reduce((sum, x) => sum + x.complex.lng, 0) / group.length;
      const avgPriceMan = Math.round(
        group.reduce(
          (sum, x) =>
            sum +
            (dealMode === 'jeonse'
              ? x.afford.effectiveJeonseMan
              : x.afford.effectiveSaleMan),
          0
        ) / group.length
      );
      const matched = group.filter((x) => x.matchesAll).length;
      const hasPresale = group.some((x) => x.complex.isPresale);
      const counts = {safe: 0, caution: 0, danger: 0};
      group.forEach((x) => {
        if (!x.complex.isPresale) counts[x.risk.level] += 1;
      });
      const dominantLevel: 'presale' | 'safe' | 'caution' | 'danger' =
        hasPresale && counts.safe + counts.caution + counts.danger === 0
          ? 'presale'
          : counts.safe >= counts.caution && counts.safe >= counts.danger
          ? 'safe'
          : counts.caution >= counts.danger
          ? 'caution'
          : 'danger';

      const dong = extractDongLabel(
        group[0].complex.address,
        group[0].complex.dongName
      );

      clusters.push({
        id: `cluster-${idx}-${group[0].complex.id}`,
        center: {lat: avgLat, lng: avgLng},
        items: group,
        avgPriceMan,
        matchedCount: matched,
        hasPresale,
        dominantLevel,
        label: dong,
      });
    });

    return {
      mode: 'mid' as const,
      clusters,
      singles,
    };
  }, [
    mapZoomLevel,
    visibleComplexes,
    selectedComplexId,
    hoveredComplexId,
    dealMode,
  ]);

  const evaluatedFavorites = useMemo(() => {
    return favoriteComplexes.map((complex) => {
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
      const commuteOk =
        (wp1Min === null || wp1Min <= commute.maxCommuteMinutes) &&
        (wp2Min === null || wp2Min <= commute.maxCommuteMinutes);
      return {
        complex,
        afford,
        risk,
        wp1Min,
        wp2Min,
        matchesAll: budgetOk && commuteOk,
      };
    });
  }, [favoriteComplexes, overrides, profile, budget, commute, dealMode]);

  useEffect(() => {
    selectedComplexCoordsRef.current = selectedComplex
      ? {lat: selectedComplex.lat, lng: selectedComplex.lng}
      : null;
  }, [selectedComplex]);

  const handleSelectComplex = useCallback(
    (complex: ApartmentComplex) => {
      selectedComplexCoordsRef.current = {lat: complex.lat, lng: complex.lng};
      onSelectComplexId(complex.id);
      setActiveRouteTarget(null);
      setRouteState({status: 'idle', measurement: null});
      setFocusedTransitStationId(null);
      setMobileSheetState('closed');
      focusMapPoint(map, complex.lat, complex.lng, 4);
    },
    [map, onSelectComplexId]
  );

  const handleDistrictChange = useCallback(
    (districtId: string) => {
      onSelectDistrictId(districtId);
      setActiveSearchQuery(null);
      onSelectComplexId(null);
      setActiveRouteTarget(null);
      setHoveredDongName(null);
      setHoveredComplexId(null);
    },
    [onSelectDistrictId, onSelectComplexId]
  );

  const handleMapSearchSelect = useCallback(
    (selection: MapSearchSelection) => {
      setMobileSheetState('closed');
      if (selection.type === 'complex') {
        const target = selection.complex;
        if (target.isPresale && dealMode === 'jeonse') {
          onChangeDealMode('both');
        }
        setPinnedSearchComplexes((prev) =>
          prev.some((p) => p.id === target.id) ? prev : [target, ...prev]
        );
        handleSelectComplex(target);
        return;
      }

      if (selection.type === 'region') {
        if (dealMode === 'presale') {
          onChangeDealMode('both');
        }
        handleDistrictChange(selection.districtId);
        return;
      }

      // Live Kakao Place result
      const doc = selection.doc;
      const lat = Number(doc.y);
      const lng = Number(doc.x);
      const isApartmentPlace =
        /아파트|단지|래미안|힐스테이트|자이|푸르지오|롯데캐슬|아이파크|더샵|e편한세상|호반|우미린|지웰|포레나|주공|마을/i.test(
          `${doc.place_name} ${doc.category_name}`
        );

      if (isApartmentPlace) {
        const created = buildComplexFromKakaoPlace(doc, selectedDistrictId);
        if (created) {
          if (dealMode === 'presale') {
            onChangeDealMode('both');
          }
          setPinnedSearchComplexes((prev) =>
            prev.some((p) => p.id === created.id) ? prev : [created, ...prev]
          );
          handleSelectComplex(created);
          return;
        }
      }

      // Neighborhood, subway station, or landmark -> pan & search apartments around it
      if (dealMode === 'presale') {
        setPresaleSearchText(doc.place_name);
        return;
      }
      if (map && Number.isFinite(lat) && Number.isFinite(lng) && window.kakao?.maps) {
        focusMapPoint(map, lat, lng, 5);
      }
      const queryStr = doc.place_name.includes('아파트')
        ? doc.place_name
        : `${doc.place_name} 아파트`;
      setActiveSearchQuery(queryStr);
    },
    [
      dealMode,
      onChangeDealMode,
      handleSelectComplex,
      handleDistrictChange,
      selectedDistrictId,
      map,
    ]
  );

  const handleMapKeywordSubmit = useCallback(
    (keyword: string) => {
      const trimmed = keyword.trim();
      if (!trimmed) return;
      if (dealMode === 'presale') {
        setPresaleSearchText(trimmed);
        return;
      }
      const q = trimmed.includes('아파트') ? trimmed : `${trimmed} 아파트`;
      setActiveSearchQuery(q);
    },
    [dealMode]
  );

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

  const currentRegionLabel =
    dealMode === 'presale'
      ? '전국 분양 단지'
      : regionSelection.sigungu
      ? `${regionSelection.sido.shortName} ${regionSelection.sigungu.name}`
      : `${regionSelection.sido.name} 전체`;

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Workspace Toolbar Strip (Compact on Mobile, Adaptive on Tablet, Full on PC) */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-2.5 sm:px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 lg:gap-3 shrink-0 z-20 transition-colors">
        <div className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3 w-full xl:w-auto min-w-0">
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
                  }
                  onChangeDealMode(m.id);
                }}
                className={`px-2 sm:px-2.5 lg:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
              className="w-full min-w-0 md:w-auto px-1.5 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer md:max-w-[112px] lg:max-w-none"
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
                className="w-full min-w-0 md:w-auto px-1.5 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-violet-800 dark:text-violet-200 bg-violet-50/70 dark:bg-violet-950/50 border border-violet-200 dark:border-violet-800 rounded-lg focus:outline-none focus:border-violet-600 dark:focus:border-violet-400 cursor-pointer md:max-w-[120px] lg:max-w-[140px]"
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
                className="w-full min-w-0 md:w-auto px-1.5 sm:px-2 lg:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 cursor-pointer md:max-w-[130px] lg:max-w-[170px]"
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

        {/* Tablet & PC Inline Summary Metrics + Data Source Clarity + Share Workspace Button */}
        <div className="hidden md:flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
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
            충족{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {matchedCount}/{evaluatedComplexes.length}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 dark:text-slate-400">
            {dealMode === 'presale'
              ? `분양 공고 참고 (${visibleComplexes.length}곳)`
              : molitStatus === 'loading'
              ? '국토부 실거래가 조회 중...'
              : molitStatus === 'connected'
              ? `국토부 실거래 ${molitMatchedCount}/${complexes.length} 매칭`
              : '권역 추정 시세 참고'}
          </span>
          <button
            type="button"
            onClick={() => onShareWorkspace(currentRegionLabel)}
            title="현재 조건과 관심 단지를 카카오톡·링크로 공유"
            className="ml-1 px-2.5 py-1 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>조건 공유</span>
          </button>
        </div>
      </div>

      {/* Main Responsive Workspace Body: Mobile (Full Map + Bottom Sheet) / Tablet (Collapsible Sidebar + Map + Slide-Over Detail) / PC (3-Pane Split) */}
      <div className="relative flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
        {/* Mobile Bottom Sheet Backdrop */}
        {mobileSheetState !== 'closed' && (
          <div
            onClick={() => setMobileSheetState('closed')}
            aria-hidden="true"
            className="md:hidden fixed inset-0 bg-slate-950/40 backdrop-blur-[1px] z-20"
          />
        )}

        {/* Left Sidebar (PC: Fixed 390px / Tablet: Collapsible 310px / Mobile: Slide-Up Bottom Sheet) */}
        <aside
          className={`bg-white dark:bg-slate-900 md:border-r-2 border-slate-300 dark:border-slate-700 md:shadow-[4px_0_16px_-4px_rgba(15,23,42,0.14)] dark:md:shadow-[4px_0_18px_-4px_rgba(0,0,0,0.55)] flex-col md:h-full transition-all duration-200 ${
            mobileSheetState === 'closed'
              ? `hidden ${isTabletSidebarCollapsed ? 'lg:flex' : 'md:flex'}`
              : mobileSheetState === 'full'
              ? 'flex fixed md:static inset-x-0 bottom-14 top-14 md:inset-auto z-30 rounded-t-3xl md:rounded-none shadow-2xl border-t border-slate-200 dark:border-slate-700'
              : 'flex fixed md:static inset-x-0 bottom-14 h-[58vh] md:h-full md:inset-auto z-30 rounded-t-3xl md:rounded-none shadow-2xl border-t border-slate-200 dark:border-slate-700'
          } md:w-[310px] lg:w-[390px] shrink-0 md:z-20`}
        >
          {/* Mobile Sheet Handle & Controls */}
          <div className="md:hidden px-4 pt-2 pb-1.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() =>
                setMobileSheetState((prev) =>
                  prev === 'full' ? 'half' : 'full'
                )
              }
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 py-1 cursor-pointer"
            >
              {mobileSheetState === 'full' ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>반화면</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>전체화면</span>
                </>
              )}
            </button>
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            <button
              type="button"
              onClick={() => setMobileSheetState('closed')}
              aria-label="시트 닫기"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 py-1 cursor-pointer"
            >
              <span>지도 보기</span>
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Sidebar Tabs: Filter / List / Favorites */}
          <div className="grid grid-cols-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => onChangeSidebarTab('filter')}
              className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer ${
                sidebarTab === 'filter'
                  ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/40'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>조건</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSidebarTab('list')}
              className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer tabular-nums ${
                sidebarTab === 'list'
                  ? 'border-blue-600 dark:border-blue-400 text-blue-600 dark:text-blue-400 bg-blue-50/30 dark:bg-blue-950/40'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5 shrink-0" />
              <span>목록 ({visibleComplexes.length})</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSidebarTab('favorites')}
              className={`py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1 border-b-2 transition-colors cursor-pointer tabular-nums ${
                sidebarTab === 'favorites'
                  ? 'border-rose-500 dark:border-rose-400 text-rose-600 dark:text-rose-400 bg-rose-50/40 dark:bg-rose-950/30'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Heart
                className={`w-3.5 h-3.5 shrink-0 ${
                  favoriteIds.length > 0 ? 'fill-rose-500 text-rose-500' : ''
                }`}
              />
              <span>찜 ({favoriteIds.length})</span>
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
            ) : sidebarTab === 'favorites' ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {evaluatedFavorites.length === 0 ? (
                  <div className="p-6 text-center space-y-3">
                    <div className="w-10 h-10 mx-auto rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 flex items-center justify-center text-rose-500">
                      <Heart className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      찜한 관심 단지가 아직 없습니다
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      지도나 단지 목록에서 하트 버튼을 누르면 여러 지역의 관심 단지를 한곳에 모아두고 가족에게 바로 공유할 수 있습니다.
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeSidebarTab('list')}
                      className="px-3.5 py-2 text-xs font-semibold text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 rounded-lg cursor-pointer"
                    >
                      단지 목록 둘러보기
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="px-4 py-2.5 bg-rose-50/60 dark:bg-rose-950/20 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                        저장된 관심 단지 <strong>{evaluatedFavorites.length}</strong>곳
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onShareWorkspace(
                            '찜한 관심 단지',
                            evaluatedFavorites.map((item) => item.complex)
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 rounded-md hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>찜 목록 공유</span>
                      </button>
                    </div>
                    {evaluatedFavorites.map(
                      ({
                        complex,
                        afford,
                        risk,
                        wp1Min,
                        wp2Min,
                        matchesAll,
                      }) => {
                        const isSelected = complex.id === selectedComplexId;
                        const sourceMeta = getComplexDataSourceMeta(
                          complex,
                          overrides[complex.id]
                        );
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
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {complex.name}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {formatComplexSpecLine(complex, 'compact')}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {complex.isPresale ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-700">
                                    {complex.presaleStage ?? '분양중'}
                                  </span>
                                ) : (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${
                                      risk.level === 'safe'
                                        ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700'
                                        : risk.level === 'caution'
                                        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                                        : 'bg-rose-100 dark:bg-rose-950/80 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-700'
                                    }`}
                                  >
                                    {risk.levelLabel}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onToggleFavorite(complex);
                                  }}
                                  aria-label="찜 해제"
                                  title="찜 해제"
                                  className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                >
                                  <Heart className="w-4 h-4 fill-rose-500" />
                                </button>
                              </div>
                            </div>

                            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
                              <div className="text-xs text-slate-600 dark:text-slate-400 space-x-2">
                                {complex.isPresale ? (
                                  <span>
                                    분양{' '}
                                    <strong className="text-violet-700 dark:text-violet-300">
                                      {formatEok(afford.effectiveSaleMan, true)}
                                    </strong>
                                  </span>
                                ) : (
                                  <>
                                    <span>
                                      매{' '}
                                      <strong className="text-slate-900 dark:text-slate-100">
                                        {formatEok(afford.effectiveSaleMan, true)}
                                      </strong>
                                    </span>
                                    <span>
                                      전{' '}
                                      <strong className="text-slate-900 dark:text-slate-100">
                                        {formatEok(afford.effectiveJeonseMan, true)}
                                      </strong>
                                    </span>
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
                              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums flex items-center gap-2">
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

                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <span
                                className={`text-[11px] truncate tabular-nums ${sourceMeta.accentTextClass}`}
                              >
                                {sourceMeta.inlineCaption}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onShareComplex(complex);
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0 cursor-pointer"
                              >
                                <Share2 className="w-3 h-3" />
                                <span>공유</span>
                              </button>
                            </div>
                          </div>
                        );
                      }
                    )}
                  </>
                )}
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
                      const isFav = favoriteIds.includes(complex.id);
                      const sourceMeta = getComplexDataSourceMeta(
                        complex,
                        overrides[complex.id]
                      );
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
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {complex.name}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {formatComplexSpecLine(complex, 'compact')}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {/* Status badge (Soft pastel: Presale violet / Safe emerald / Caution amber / Danger rose) */}
                              {complex.isPresale ? (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap bg-violet-100 dark:bg-violet-950/80 text-violet-800 dark:text-violet-200 border-violet-300 dark:border-violet-700">
                                  {complex.presaleStage ?? '분양중'}
                                </span>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border whitespace-nowrap ${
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
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleFavorite(complex);
                                }}
                                aria-label={isFav ? '찜 해제' : '관심 단지 찜하기'}
                                title={isFav ? '찜 해제' : '관심 단지 찜하기'}
                                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                  isFav
                                    ? 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                                    : 'text-slate-300 dark:text-slate-600 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Heart
                                  className={`w-4 h-4 ${
                                    isFav ? 'fill-rose-500' : ''
                                  }`}
                                />
                              </button>
                            </div>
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

                          <div
                            className={`mt-1.5 text-[11px] truncate tabular-nums ${sourceMeta.accentTextClass}`}
                          >
                            {sourceMeta.inlineCaption}
                          </div>
                        </div>
                      );
                    }
                  )}
              </div>
            )}
          </div>
        </aside>

        {/* Center Kakao Map Canvas (Full-viewport on Mobile, Adaptive on Tablet/PC) */}
        <main className="relative flex-1 min-h-0 h-full bg-slate-100 dark:bg-slate-950">
          <KakaoMapCanvas
            defaultCenter={DEFAULT_SEOUL_CENTER}
            defaultLevel={6}
            mapType={kakaoMapType}
            isDarkMode={isDarkMode}
            onMapReady={setMap}
          >
            {/* Dong Neighborhood Summary Badges (always visible at wide zoom level >= 8 to eliminate overlap, or when 동영역 평균가격 is active) */}
            {(showDongZones || markerRenderPlan.mode === 'wide') &&
              dongZones.map((zone) => {
                const isHovered = activeDongName === zone.dongName;
                const isWideCluster = markerRenderPlan.mode === 'wide';
                const avgPriceLabel = formatEok(
                  dealMode === 'jeonse'
                    ? zone.avgJeonseMan
                    : zone.avgSaleMan,
                  true
                );
                return (
                  <KakaoCustomOverlay
                    key={`dong-zone-${zone.dongName}`}
                    position={zone.center}
                    zIndex={isHovered ? 38 : isWideCluster ? 26 : 14}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      title={`${zone.dongName} 평균 ${avgPriceLabel} (${zone.count}단지) · 클릭하여 이동`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHoveredDongName(null);
                        if (zone.complexes.length === 1) {
                          handleSelectComplex(zone.complexes[0]);
                          return;
                        }
                        focusMapCluster(
                          map,
                          zone.complexes,
                          zone.center,
                          isWideCluster ? 5 : 4,
                          3
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          setHoveredDongName(null);
                          if (zone.complexes.length === 1) {
                            handleSelectComplex(zone.complexes[0]);
                            return;
                          }
                          focusMapCluster(
                            map,
                            zone.complexes,
                            zone.center,
                            isWideCluster ? 5 : 4,
                            3
                          );
                        }
                      }}
                      onMouseEnter={() => setHoveredDongName(zone.dongName)}
                      onMouseLeave={() =>
                        setHoveredDongName((prev) =>
                          prev === zone.dongName ? null : prev
                        )
                      }
                      className={`rounded-xl border shadow-md transition-all duration-200 cursor-pointer select-none whitespace-nowrap tabular-nums ${
                        isWideCluster
                          ? isHovered
                            ? `${zone.palette.activeBadge} px-3 py-2 scale-105 shadow-lg`
                            : 'bg-slate-900/95 dark:bg-slate-100/95 text-white dark:text-slate-950 border-slate-700 dark:border-slate-300 px-3 py-1.5 hover:scale-105'
                          : isHovered
                          ? `${zone.palette.activeBadge} px-2.5 py-1 scale-110 shadow-lg`
                          : `${zone.palette.idleBadge} px-2.5 py-1 scale-100 opacity-90`
                      }`}
                    >
                      {isWideCluster ? (
                        <div className="flex flex-col leading-tight">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-extrabold">
                              {zone.dongName}
                            </span>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/15 dark:bg-slate-900/15">
                              {zone.count}단지
                            </span>
                          </div>
                          <div className="text-[11px] font-bold opacity-90 mt-0.5">
                            평균 {avgPriceLabel}
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="text-[11px] font-bold">
                            {zone.dongName}
                          </span>
                          <span
                            className={`ml-1.5 text-[10px] font-semibold ${
                              isHovered ? 'text-white/90' : 'opacity-75'
                            }`}
                          >
                            {isHovered
                              ? `평균 ${avgPriceLabel} · ${zone.count}단지`
                              : `${zone.count}단지`}
                          </span>
                        </>
                      )}
                    </div>
                  </KakaoCustomOverlay>
                );
              })}

            {/* Mid-Zoom Proximity Cluster Cards (Level 6-7: prevents nearby price cards from colliding) */}
            {markerRenderPlan.mode === 'mid' &&
              markerRenderPlan.clusters.map((cluster) => {
                const clusterStyle =
                  cluster.dominantLevel === 'presale'
                    ? 'bg-violet-700 dark:bg-violet-600 text-white border-violet-500'
                    : cluster.dominantLevel === 'safe'
                    ? 'bg-emerald-700 dark:bg-emerald-600 text-white border-emerald-500'
                    : cluster.dominantLevel === 'caution'
                    ? 'bg-amber-600 dark:bg-amber-500 text-white dark:text-slate-950 border-amber-400'
                    : 'bg-rose-700 dark:bg-rose-600 text-white border-rose-500';
                const hasFavInCluster = cluster.items.some((x) =>
                  favoriteIds.includes(x.complex.id)
                );

                return (
                  <KakaoCustomOverlay
                    key={cluster.id}
                    position={cluster.center}
                    zIndex={34}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      title={`${cluster.label} ${cluster.items.length}개 단지 묶음 · 클릭하여 확대`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (cluster.items.length === 1) {
                          handleSelectComplex(cluster.items[0].complex);
                          return;
                        }
                        focusMapCluster(
                          map,
                          cluster.items.map((x) => x.complex),
                          cluster.center,
                          4,
                          3
                        );
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          e.stopPropagation();
                          if (cluster.items.length === 1) {
                            handleSelectComplex(cluster.items[0].complex);
                            return;
                          }
                          focusMapCluster(
                            map,
                            cluster.items.map((x) => x.complex),
                            cluster.center,
                            4,
                            3
                          );
                        }
                      }}
                      className={`px-2.5 py-1.5 rounded-xl border-2 shadow-lg transition-transform hover:scale-105 cursor-pointer select-none whitespace-nowrap tabular-nums ${clusterStyle}`}
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-extrabold leading-tight">
                        <span>{cluster.label}</span>
                        <span className="px-1.5 py-0.5 rounded bg-black/20 text-[10px]">
                          {cluster.items.length}단지
                        </span>
                        {hasFavInCluster && (
                          <Heart className="w-3 h-3 fill-rose-300 text-rose-200 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] font-bold opacity-95 mt-0.5 leading-tight">
                        평균 {formatEok(cluster.avgPriceMan, true)}
                      </div>
                    </div>
                  </KakaoCustomOverlay>
                );
              })}

            {/* Individual Apartment Complex KakaoCustomOverlays (Zoom-filtered singles so cards stay crisp and legible) */}
            {markerRenderPlan.singles.map(
              ({complex, afford, risk, matchesAll}) => {
                const isSelected = complex.id === selectedComplexId;
                const isHovered = complex.id === hoveredComplexId;
                const isPresale = Boolean(complex.isPresale);
                const isFav = favoriteIds.includes(complex.id);

                const primaryLabel = isPresale
                  ? complex.isLivePresalePlace
                    ? '참고 '
                    : '분양 '
                  : dealMode === 'jeonse'
                  ? '전 '
                  : '매 ';
                const primaryPrice =
                  !isPresale && dealMode === 'jeonse'
                    ? formatEok(afford.effectiveJeonseMan, true)
                    : formatEok(afford.effectiveSaleMan, true);
                const statusBadgeLabel = isPresale
                  ? complex.isLivePresalePlace
                    ? '견본주택'
                    : complex.presaleStage ?? '분양중'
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
                        : isFav
                        ? 32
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
                        <span className="inline-flex items-center gap-1">
                          {isFav && (
                            <Heart className="w-3 h-3 fill-rose-500 text-rose-500 shrink-0" />
                          )}
                          <span>
                            {primaryLabel}
                            {primaryPrice}
                          </span>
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
                            focusMapPoint(
                              map,
                              userLocation.lat,
                              userLocation.lng,
                              3
                            );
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

          {/* Top-Left Floating Integrated Map Search + Tablet Sidebar Toggle */}
          <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 md:right-auto z-30 flex items-start gap-2 pointer-events-none">
            <button
              type="button"
              onClick={() => setIsTabletSidebarCollapsed((prev) => !prev)}
              aria-label={
                isTabletSidebarCollapsed ? '사이드바 열기' : '사이드바 접기'
              }
              title={
                isTabletSidebarCollapsed
                  ? '조건·목록 패널 열기'
                  : '지도 넓게 보기 (패널 접기)'
              }
              className="hidden md:inline-flex lg:hidden pointer-events-auto h-10 w-10 items-center justify-center rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-md transition-colors shrink-0 cursor-pointer"
            >
              {isTabletSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <div className="pointer-events-auto flex-1 md:flex-none md:w-[300px] lg:w-[340px]">
              <MapSearchOverlay
                loadedComplexes={activeComplexes}
                favoriteComplexes={favoriteComplexes}
                canSearchKakao={canSearchKakao}
                onSelect={handleMapSearchSelect}
                onSubmitKeyword={handleMapKeywordSubmit}
              />
            </div>
          </div>

          {/* Floating Nearby Transit Walking/Cycling Control (positioned below search bar when complex selected) */}
          {selectedComplex && (
            <div className="absolute top-[104px] md:top-[62px] left-2.5 sm:left-3 z-20 max-w-[calc(100%-20px)] md:max-w-[calc(100%-240px)] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md p-2 space-y-1.5">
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

          {/* Top-Right Floating Map Controls (Below full-width search on mobile, top-right on Tablet/PC) */}
          <div className="absolute top-[56px] md:top-3 right-2.5 sm:right-3 z-20 flex flex-col items-end gap-2">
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
                title="동별 영역 및 평균 가격 표시"
                className={`px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold rounded-lg border shadow-md inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer ${
                  showDongZones
                    ? 'bg-violet-600 text-white border-violet-700 hover:bg-violet-700'
                    : 'bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="sm:hidden">동영역</span>
                <span className="hidden sm:inline">동영역 평균가격</span>
              </button>

              <div className="flex items-center gap-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md p-0.5 sm:p-1">
                <button
                  type="button"
                  onClick={handleLocateMe}
                  disabled={isLocating}
                  title="내 현재 위치 표시"
                  className={`px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold rounded-md inline-flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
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
                  <span className="hidden sm:inline">
                    {isLocating ? '위치 확인 중...' : '내 위치'}
                  </span>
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

          {/* Bottom-Left Compact Marker Legend + Zoom Clustering Hint */}
          <div className="absolute bottom-[68px] md:bottom-3 left-2.5 sm:left-3 z-20 flex flex-wrap items-center gap-1.5 max-w-[calc(100%-20px)]">
            <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-md px-2.5 py-1.5 flex items-center gap-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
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

            {markerRenderPlan.mode !== 'detail' && (
              <div className="bg-slate-900/90 dark:bg-slate-100/90 text-white dark:text-slate-900 rounded-lg shadow-md px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap">
                {markerRenderPlan.mode === 'wide'
                  ? '동별 묶음 · 확대 시 개별 단지'
                  : '인접 단지 묶음 · 확대 시 전체 표시'}
              </div>
            )}
          </div>

          {/* Mobile Floating Bottom Sheet Trigger Bar */}
          {mobileSheetState === 'closed' && !selectedComplex && (
            <div className="md:hidden absolute bottom-2.5 inset-x-2.5 z-20 flex items-center gap-1.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-2xl shadow-lg p-1.5">
              <button
                type="button"
                onClick={() => {
                  onChangeSidebarTab('filter');
                  setMobileSheetState('half');
                }}
                className="flex-1 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>조건</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSidebarTab('list');
                  setMobileSheetState('half');
                }}
                className="flex-1 h-10 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 tabular-nums cursor-pointer"
              >
                <ListFilter className="w-3.5 h-3.5" />
                <span>목록 {visibleComplexes.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChangeSidebarTab('favorites');
                  setMobileSheetState('half');
                }}
                className="flex-1 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 tabular-nums cursor-pointer"
              >
                <Heart
                  className={`w-3.5 h-3.5 ${
                    favoriteIds.length > 0 ? 'fill-rose-500 text-rose-500' : ''
                  }`}
                />
                <span>찜 {favoriteIds.length}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onShareWorkspace(
                    currentRegionLabel,
                    visibleComplexes.slice(0, 5).map((item) => item.complex)
                  )
                }
                aria-label="현재 조건 공유"
                className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Bottom Floating Compare Bar (only shown when resolved compared complexes exist) */}
          {comparedComplexes.length > 0 && (
            <div className="absolute bottom-[74px] md:bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[calc(100%-1.25rem)]">
              {isComparePopoverOpen && (
                <div className="w-[300px] sm:w-[340px] max-w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100">
                  <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold tabular-nums">
                      선택된 비교 후보 ({comparedComplexes.length}/4)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClearCompare();
                          setIsComparePopoverOpen(false);
                        }}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        전체 삭제
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsComparePopoverOpen(false)}
                        aria-label="비교 후보 목록 닫기"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {comparedComplexes.map((c) => {
                      const ov = overrides[c.id];
                      const effectiveSale = ov?.salePriceMan ?? c.salePriceMan;
                      return (
                        <div
                          key={c.id}
                          className="px-3.5 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectComplex(c);
                              setIsComparePopoverOpen(false);
                            }}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate hover:text-blue-600 dark:hover:text-blue-400">
                              {c.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                              {c.dongName || extractDongLabel(c.address)} ·{' '}
                              {c.isPresale ? '분양' : '매'}{' '}
                              {formatEok(effectiveSale, true)}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleCompare(c.id, c)}
                            aria-label={`${c.name} 비교 후보에서 삭제`}
                            title="삭제"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-slate-900 dark:bg-slate-800 border border-slate-700/80 text-white pl-3 pr-2 py-2 rounded-xl shadow-lg flex items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsComparePopoverOpen((prev) => !prev)}
                  className="text-xs font-medium whitespace-nowrap tabular-nums inline-flex items-center gap-1 hover:text-blue-300 transition-colors cursor-pointer"
                  title="선택된 후보 단지 보기"
                >
                  <span>
                    후보 단지 <strong>{comparedComplexes.length}/4</strong>개 선택됨
                  </span>
                  {isComparePopoverOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenCompareView}
                  className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  한눈에 비교하기
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearCompare();
                    setIsComparePopoverOpen(false);
                  }}
                  aria-label="선택된 후보 단지 전체 삭제"
                  title="전체 삭제"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/80 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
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
            onToggleCompare={(id) => onToggleCompare(id, selectedComplex)}
            isFavorite={favoriteIds.includes(selectedComplex.id)}
            onToggleFavorite={onToggleFavorite}
            onShareComplex={onShareComplex}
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
