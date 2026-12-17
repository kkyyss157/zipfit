import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {createPortal} from 'react-dom';
import {Check, Copy, ExternalLink, MapPin} from 'lucide-react';
import type {
  KakaoCustomOverlayInstance,
  KakaoMapInstance,
  LatLngLiteral,
} from '../types/kakaoMaps';

interface KakaoMapsSdkContextValue {
  appKey: string;
  restConfigured: boolean;
  isLoaded: boolean;
  isLoading: boolean;
  error: string | null;
}

const KakaoMapsSdkContext = createContext<KakaoMapsSdkContextValue>({
  appKey: '',
  restConfigured: false,
  isLoaded: false,
  isLoading: false,
  error: null,
});

const KakaoMapInstanceContext = createContext<KakaoMapInstance | null>(null);

export function useKakaoMapsSdk() {
  return useContext(KakaoMapsSdkContext);
}

export function useKakaoMap() {
  return useContext(KakaoMapInstanceContext);
}

let sdkLoadPromise: Promise<void> | null = null;
let loadedKey: string | null = null;

function loadKakaoMapsScript(appKey: string): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required'));
  }

  if (window.kakao?.maps?.Map && loadedKey === appKey) {
    return Promise.resolve();
  }

  if (sdkLoadPromise && loadedKey === appKey) {
    return sdkLoadPromise;
  }

  loadedKey = appKey;
  sdkLoadPromise = new Promise<void>((resolve, reject) => {
    const existingScript = document.getElementById(
      'kakao-maps-sdk-script'
    ) as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.remove();
    }

    const script = document.createElement('script');
    script.id = 'kakao-maps-sdk-script';
    script.async = true;
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(
      appKey
    )}&libraries=services&autoload=false`;

    script.onload = () => {
      if (!window.kakao?.maps?.load) {
        reject(
          new Error(
            '카카오 지도 SDK를 초기화하지 못했습니다. JavaScript 키와 도메인 등록을 확인해 주세요.'
          )
        );
        return;
      }
      window.kakao.maps.load(() => {
        resolve();
      });
    };

    script.onerror = () => {
      sdkLoadPromise = null;
      reject(
        new Error(
          '카카오 지도 SDK를 불러오지 못했습니다. 카카오 개발자 콘솔에서 JavaScript 키와 현재 도메인 등록 상태를 확인해 주세요.'
        )
      );
    };

    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

interface KakaoMapProviderProps {
  appKey: string;
  restConfigured: boolean;
  children: ReactNode;
}

export function KakaoMapProvider({
  appKey,
  restConfigured,
  children,
}: KakaoMapProviderProps) {
  const [isLoaded, setIsLoaded] = useState<boolean>(() =>
    Boolean(typeof window !== 'undefined' && window.kakao?.maps?.Map && appKey)
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    Boolean(appKey) && !(typeof window !== 'undefined' && window.kakao?.maps?.Map)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = appKey.trim();
    if (!trimmed) {
      setIsLoaded(false);
      setIsLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    loadKakaoMapsScript(trimmed)
      .then(() => {
        if (cancelled) return;
        setIsLoaded(true);
        setIsLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setIsLoaded(false);
        setIsLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : '카카오 지도를 불러오는 중 오류가 발생했습니다.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [appKey]);

  const value = useMemo(
    () => ({
      appKey: appKey.trim(),
      restConfigured,
      isLoaded,
      isLoading,
      error,
    }),
    [appKey, restConfigured, isLoaded, isLoading, error]
  );

  return (
    <KakaoMapsSdkContext.Provider value={value}>
      {children}
    </KakaoMapsSdkContext.Provider>
  );
}

interface KakaoMapCanvasProps {
  defaultCenter: LatLngLiteral;
  defaultLevel?: number;
  mapType?: 'roadmap' | 'skyview';
  isDarkMode?: boolean;
  onMapReady?: (map: KakaoMapInstance | null) => void;
  children?: ReactNode;
}

export function KakaoMapCanvas({
  defaultCenter,
  defaultLevel = 6,
  mapType = 'roadmap',
  isDarkMode = false,
  onMapReady,
  children,
}: KakaoMapCanvasProps) {
  const {appKey, isLoaded, isLoading, error} = useKakaoMapsSdk();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mapInstance, setMapInstance] = useState<KakaoMapInstance | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const initialCenterRef = useRef(defaultCenter);
  const initialLevelRef = useRef(defaultLevel);

  useEffect(() => {
    if (!isLoaded || !containerRef.current || !window.kakao?.maps) {
      setMapInstance(null);
      onMapReadyRef.current?.(null);
      return;
    }

    const kakaoMaps = window.kakao.maps;
    const center = new kakaoMaps.LatLng(
      initialCenterRef.current.lat,
      initialCenterRef.current.lng
    );
    const map = new kakaoMaps.Map(containerRef.current, {
      center,
      level: initialLevelRef.current,
    });

    if (kakaoMaps.ZoomControl && kakaoMaps.ControlPosition) {
      map.addControl(
        new kakaoMaps.ZoomControl(),
        kakaoMaps.ControlPosition.RIGHT
      );
    }

    setMapInstance(map);
    onMapReadyRef.current?.(map);

    const handleResize = () => {
      map.relayout();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      setMapInstance(null);
      onMapReadyRef.current?.(null);
    };
  }, [isLoaded]);

  useEffect(() => {
    if (!mapInstance || !window.kakao?.maps?.MapTypeId) return;
    mapInstance.setMapTypeId(
      mapType === 'skyview'
        ? window.kakao.maps.MapTypeId.HYBRID
        : window.kakao.maps.MapTypeId.ROADMAP
    );
  }, [mapInstance, mapType]);

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyDomain = () => {
    if (!currentOrigin || !navigator.clipboard) return;
    void navigator.clipboard.writeText(currentOrigin).then(() => {
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    });
  };

  if (!appKey || error) {
    return (
      <div className="w-full h-full flex items-center justify-center p-4 bg-slate-100 dark:bg-slate-950">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-5 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {error
                  ? '카카오 지도를 불러오지 못했습니다'
                  : '카카오 지도 연결 설정이 필요합니다'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {error ||
                  '카카오 개발자 콘솔에서 발급받은 JavaScript 키를 환경 변수에 등록하면 전국 카카오 지도가 즉시 표시됩니다.'}
              </p>
            </div>
          </div>

          <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5">
            <li className="leading-relaxed">
              <strong className="text-slate-900 dark:text-slate-100">
                1. 앱 키 등록:
              </strong>{' '}
              AI Studio{' '}
              <span className="font-semibold">Settings → Secrets</span>에{' '}
              <code className="px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]">
                VITE_KAKAO_MAP_APP_KEY
              </code>
              (JavaScript 키)를 추가하세요.
            </li>
            <li className="leading-relaxed">
              <strong className="text-slate-900 dark:text-slate-100">
                2. 웹 도메인 등록 & 카카오맵 활성화:
              </strong>{' '}
              카카오 개발자 콘솔의{' '}
              <span className="font-semibold">플랫폼 → Web</span>에 아래 주소를
              등록하고 <span className="font-semibold">카카오맵 사용 설정</span>
              을 켜주세요.
            </li>
            <li className="leading-relaxed">
              <strong className="text-slate-900 dark:text-slate-100">
                3. (선택) 카카오내비 자동차 길찾기:
              </strong>{' '}
              <code className="px-1 py-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono text-[11px]">
                KAKAO_REST_API_KEY
              </code>
              를 함께 등록하면 자동차 실제 도로 경로까지 표시됩니다.
            </li>
          </ol>

          {currentOrigin && (
            <div className="space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                카카오 콘솔에 등록할 현재 Web 도메인
              </div>
              <div className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-mono text-slate-800 dark:text-slate-200 truncate">
                  {currentOrigin}
                </div>
                <button
                  type="button"
                  onClick={handleCopyDomain}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedDomain ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      복사됨
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      복사
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <a
            href="https://developers.kakao.com/console/app"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-[#FEE500] text-[#191919] hover:brightness-95 transition-all"
          >
            카카오 개발자 콘솔 열기
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <KakaoMapInstanceContext.Provider value={mapInstance}>
      <div className="relative w-full h-full">
        <div
          ref={containerRef}
          className={`w-full h-full ${
            isDarkMode && mapType === 'roadmap' ? 'brightness-90 contrast-105' : ''
          }`}
        />
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 dark:bg-slate-950/80 text-xs font-semibold text-slate-600 dark:text-slate-300 z-10">
            카카오 지도를 불러오는 중입니다...
          </div>
        )}
        {mapInstance && children}
      </div>
    </KakaoMapInstanceContext.Provider>
  );
}

interface KakaoCustomOverlayProps {
  position: LatLngLiteral;
  zIndex?: number;
  xAnchor?: number;
  yAnchor?: number;
  clickable?: boolean;
  children: ReactNode;
}

export function KakaoCustomOverlay({
  position,
  zIndex = 10,
  xAnchor = 0.5,
  yAnchor = 0.5,
  clickable = true,
  children,
}: KakaoCustomOverlayProps) {
  const map = useKakaoMap();
  const overlayRef = useRef<KakaoCustomOverlayInstance | null>(null);
  const [containerEl] = useState<HTMLDivElement>(() => {
    const el = document.createElement('div');
    el.style.position = 'relative';
    return el;
  });

  useEffect(() => {
    if (!map || !window.kakao?.maps) return;

    const kakaoMaps = window.kakao.maps;
    const overlay = new kakaoMaps.CustomOverlay({
      position: new kakaoMaps.LatLng(position.lat, position.lng),
      content: containerEl,
      xAnchor,
      yAnchor,
      zIndex,
      clickable,
      map,
    });
    overlayRef.current = overlay;

    return () => {
      overlay.setMap(null);
      overlayRef.current = null;
    };
    // Re-create only when map or anchor config changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, containerEl, xAnchor, yAnchor, clickable]);

  useEffect(() => {
    if (!overlayRef.current || !window.kakao?.maps) return;
    overlayRef.current.setPosition(
      new window.kakao.maps.LatLng(position.lat, position.lng)
    );
  }, [position.lat, position.lng]);

  useEffect(() => {
    if (!overlayRef.current) return;
    overlayRef.current.setZIndex(zIndex);
  }, [zIndex]);

  if (!map) return null;
  return createPortal(children, containerEl);
}
