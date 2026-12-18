import {useEffect, useMemo, useRef, useState} from 'react';
import {
  Building2,
  Clock,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import {ApartmentComplex} from '../types/housing';
import type {KakaoPlaceDocument} from '../types/kakaoMaps';
import {buildRegionId, KOREA_REGIONS} from '../data/koreaRegions';
import {NATIONWIDE_PRESALE_COMPLEXES} from '../data/presaleComplexes';
import {searchKakaoKeyword} from '../utils/kakaoPlaces';

export type MapSearchSelection =
  | {type: 'complex'; complex: ApartmentComplex}
  | {type: 'region'; districtId: string; label: string}
  | {type: 'kakao_place'; doc: KakaoPlaceDocument};

interface MapSearchOverlayProps {
  loadedComplexes: ApartmentComplex[];
  favoriteComplexes: ApartmentComplex[];
  canSearchKakao: boolean;
  onSelect: (selection: MapSearchSelection) => void;
  onSubmitKeyword: (keyword: string) => void;
  compactOnMobile?: boolean;
}

const RECENT_STORAGE_KEY = 'zipfit_recent_map_searches_v1';

function readRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .slice(0, 5);
  } catch {
    return [];
  }
}

function saveRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (!clean) return readRecentSearches();
  const prev = readRecentSearches().filter((t) => t !== clean);
  const next = [clean, ...prev].slice(0, 5);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function MapSearchOverlay({
  loadedComplexes,
  favoriteComplexes,
  canSearchKakao,
  onSelect,
  onSubmitKeyword,
  compactOnMobile = false,
}: MapSearchOverlayProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [kakaoResults, setKakaoResults] = useState<KakaoPlaceDocument[]>([]);
  const [isSearchingKakao, setIsSearchingKakao] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readRecentSearches() : []
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Debounced live Kakao place search
  useEffect(() => {
    const trimmed = query.trim();
    if (!isOpen || !canSearchKakao || trimmed.length < 2) {
      setKakaoResults([]);
      setIsSearchingKakao(false);
      return;
    }

    let cancelled = false;
    setIsSearchingKakao(true);
    const timer = window.setTimeout(() => {
      void searchKakaoKeyword(trimmed, {size: 6})
        .then((docs) => {
          if (cancelled) return;
          setKakaoResults(docs.slice(0, 6));
        })
        .catch(() => {
          if (cancelled) return;
          setKakaoResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingKakao(false);
        });
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, isOpen, canSearchKakao]);

  // Instant local region matches (Sido + Sigungu)
  const regionMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const matches: {districtId: string; label: string; sub: string}[] = [];

    for (const sido of KOREA_REGIONS) {
      if (
        sido.name.toLowerCase().includes(q) ||
        sido.shortName.toLowerCase().includes(q)
      ) {
        matches.push({
          districtId: buildRegionId(sido.code, 'ALL'),
          label: `${sido.name} 전체`,
          sub: '시·도 권역으로 이동',
        });
      }
      for (const sg of sido.sigungu) {
        const full = `${sido.shortName} ${sg.name}`.toLowerCase();
        if (sg.name.toLowerCase().includes(q) || full.includes(q)) {
          matches.push({
            districtId: buildRegionId(sido.code, sg.code),
            label: `${sido.shortName} ${sg.name}`,
            sub: '시·군·구 단지 불러오기',
          });
        }
        if (matches.length >= 5) break;
      }
      if (matches.length >= 5) break;
    }
    return matches.slice(0, 4);
  }, [query]);

  // Instant local apartment / presale / favorite matches
  const localComplexMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const pool = [
      ...favoriteComplexes,
      ...loadedComplexes,
      ...NATIONWIDE_PRESALE_COMPLEXES,
    ];
    const results: ApartmentComplex[] = [];
    for (const c of pool) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      const hay = `${c.name} ${c.address} ${c.dongName ?? ''} ${c.developer ?? ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push(c);
        if (results.length >= 4) break;
      }
    }
    return results;
  }, [query, loadedComplexes, favoriteComplexes]);

  const handleSelectComplex = (complex: ApartmentComplex) => {
    setRecentSearches(saveRecentSearch(complex.name));
    setQuery(complex.name);
    setIsOpen(false);
    onSelect({type: 'complex', complex});
  };

  const handleSelectRegion = (districtId: string, label: string) => {
    setRecentSearches(saveRecentSearch(label));
    setQuery(label);
    setIsOpen(false);
    onSelect({type: 'region', districtId, label});
  };

  const handleSelectKakaoDoc = (doc: KakaoPlaceDocument) => {
    setRecentSearches(saveRecentSearch(doc.place_name));
    setQuery(doc.place_name);
    setIsOpen(false);
    onSelect({type: 'kakao_place', doc});
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setRecentSearches(saveRecentSearch(trimmed));
    setIsOpen(false);

    if (localComplexMatches.length > 0) {
      onSelect({type: 'complex', complex: localComplexMatches[0]});
      return;
    }
    if (kakaoResults.length > 0) {
      onSelect({type: 'kakao_place', doc: kakaoResults[0]});
      return;
    }
    if (regionMatches.length > 0) {
      onSelect({
        type: 'region',
        districtId: regionMatches[0].districtId,
        label: regionMatches[0].label,
      });
      return;
    }
    onSubmitKeyword(trimmed);
  };

  const hasAnyResults =
    localComplexMatches.length > 0 ||
    regionMatches.length > 0 ||
    kakaoResults.length > 0;

  return (
    <div
      ref={containerRef}
      className={`relative z-30 ${
        compactOnMobile ? 'w-full' : 'w-full max-w-[360px]'
      }`}
    >
      <form
        onSubmit={handleFormSubmit}
        className="flex items-center bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg focus-within:ring-2 focus-within:ring-blue-500/40 focus-within:border-blue-500 transition-all"
      >
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 ml-3 shrink-0 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          placeholder="단지명·동네·지하철역 바로 이동"
          aria-label="지도 통합 검색"
          className="flex-1 min-w-0 bg-transparent px-2.5 py-2.5 md:py-2 text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setKakaoResults([]);
              inputRef.current?.focus();
            }}
            aria-label="검색어 지우기"
            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          type="submit"
          className="mr-1.5 px-2.5 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-blue-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          이동
        </button>
      </form>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-[60vh] overflow-y-auto">
          {/* Empty query: show recent searches & quick suggestions */}
          {!query.trim() && (
            <div className="p-3 space-y-3">
              {recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span>최근 검색</span>
                    <button
                      type="button"
                      onClick={() => {
                        setRecentSearches([]);
                        try {
                          window.localStorage.removeItem(RECENT_STORAGE_KEY);
                        } catch {
                          // ignore
                        }
                      }}
                      className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      지우기
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          setIsOpen(true);
                          inputRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Clock className="w-3 h-3 text-slate-400" />
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  인기 지역 빠른 이동
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    {id: '11::11440', label: '서울 마포구'},
                    {id: '11::11710', label: '서울 송파구'},
                    {id: '41::41135', label: '성남 분당구'},
                    {id: '26::26350', label: '부산 해운대구'},
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => handleSelectRegion(r.id, r.label)}
                      className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:text-blue-700 dark:hover:text-blue-300 rounded-lg transition-colors text-left cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                      <span className="truncate">{r.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Active query results */}
          {query.trim().length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {localComplexMatches.length > 0 && (
                <div className="py-1.5">
                  <div className="px-3 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    단지 바로가기
                  </div>
                  {localComplexMatches.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectComplex(c)}
                      className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        {c.isPresale ? (
                          <Sparkles className="w-4 h-4 text-violet-500 shrink-0" />
                        ) : (
                          <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {c.address}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                        {c.isPresale ? '분양' : '이동'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {regionMatches.length > 0 && (
                <div className="py-1.5">
                  <div className="px-3 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    행정구역 · 권역
                  </div>
                  {regionMatches.map((r) => (
                    <button
                      key={r.districtId}
                      type="button"
                      onClick={() => handleSelectRegion(r.districtId, r.label)}
                      className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {r.label}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {r.sub}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        지역 이동
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {(isSearchingKakao || kakaoResults.length > 0) && (
                <div className="py-1.5">
                  <div className="px-3 py-1 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span>전국 카카오 장소·단지 검색</span>
                    {isSearchingKakao && (
                      <Loader2 className="w-3 h-3 animate-spin text-blue-500" />
                    )}
                  </div>
                  {kakaoResults.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => handleSelectKakaoDoc(doc)}
                      className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {doc.place_name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {doc.road_address_name || doc.address_name}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
                        바로 이동
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {!isSearchingKakao && !hasAnyResults && (
                <div className="p-4 text-center space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    &ldquo;{query}&rdquo;에 일치하는 자동완성 결과가 없습니다.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentSearches(saveRecentSearch(query));
                      setIsOpen(false);
                      onSubmitKeyword(query.trim());
                    }}
                    className="px-3 py-1.5 text-xs font-semibold bg-blue-600 text-white rounded-lg hover:bg-blue-700 cursor-pointer"
                  >
                    &ldquo;{query.trim()}&rdquo; 주변 단지 검색하기
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
