import {useCallback, useRef, useState} from 'react';
import {MapPin, Search, X} from 'lucide-react';
import {useAutocompleteSuggestions} from '../hooks/useAutocompleteSuggestions';
import {WorkplaceTarget} from '../types/housing';
import type {KakaoPlaceDocument} from '../types/kakaoMaps';
import {WORKPLACE_PRESET_QUERIES} from '../utils/commute';
import {searchKakaoKeyword} from '../utils/kakaoPlaces';

interface WorkplacePickerProps {
  label: string;
  value: WorkplaceTarget | null;
  onChange: (target: WorkplaceTarget | null) => void;
  presetCache: Record<string, WorkplaceTarget>;
  onCachePreset: (presetId: string, target: WorkplaceTarget) => void;
}

const FALLBACK_STATION_PRESETS: Record<string, WorkplaceTarget> = {
  gangnam: {
    id: 'preset-gangnam',
    label: '강남역',
    address: '서울특별시 강남구 강남대로 지하 396',
    lat: 37.497942,
    lng: 127.027621,
  },
  yeouido: {
    id: 'preset-yeouido',
    label: '여의도역',
    address: '서울특별시 영등포구 의사당대로 지하 101',
    lat: 37.521624,
    lng: 126.924191,
  },
  gwanghwamun: {
    id: 'preset-gwanghwamun',
    label: '광화문역',
    address: '서울특별시 종로구 세종대로 지하 172',
    lat: 37.571026,
    lng: 126.976669,
  },
  pangyo: {
    id: 'preset-pangyo',
    label: '판교역',
    address: '경기도 성남시 분당구 판교역로 지하 160',
    lat: 37.394761,
    lng: 127.111217,
  },
  magok: {
    id: 'preset-magok',
    label: '마곡역',
    address: '서울특별시 강서구 공항대로 지하 163',
    lat: 37.560183,
    lng: 126.825448,
  },
  jamsil: {
    id: 'preset-jamsil',
    label: '잠실역',
    address: '서울특별시 송파구 올림픽로 지하 265',
    lat: 37.513261,
    lng: 127.100133,
  },
};

export function WorkplacePicker({
  label,
  value,
  onChange,
  presetCache,
  onCachePreset,
}: WorkplacePickerProps) {
  const [query, setQuery] = useState('');
  const [resolvingPreset, setResolvingPreset] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const inFlightPresetRef = useRef<string | null>(null);

  const {suggestions, isLoading, error, retry, resetSession} =
    useAutocompleteSuggestions(query);

  const handleSelectSuggestion = useCallback(
    (doc: KakaoPlaceDocument) => {
      const lat = Number(doc.y);
      const lng = Number(doc.x);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setLookupError('좌표를 확인할 수 없는 위치입니다.');
        return;
      }
      setLookupError(null);
      onChange({
        id: doc.id || `${lat}-${lng}`,
        label: doc.place_name,
        address: doc.road_address_name || doc.address_name || '',
        lat,
        lng,
      });
      setQuery('');
      resetSession();
    },
    [onChange, resetSession]
  );

  const handlePresetClick = useCallback(
    async (preset: {id: string; label: string; query: string}) => {
      const cached = presetCache[preset.id];
      if (cached) {
        onChange(cached);
        setQuery('');
        setLookupError(null);
        return;
      }
      if (inFlightPresetRef.current === preset.id) return;

      inFlightPresetRef.current = preset.id;
      setResolvingPreset(preset.id);
      setLookupError(null);

      try {
        const docs = await searchKakaoKeyword(preset.query, {size: 1});
        const first = docs[0];
        if (first) {
          const lat = Number(first.y);
          const lng = Number(first.x);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            const target: WorkplaceTarget = {
              id: first.id || preset.id,
              label: preset.label,
              address:
                first.road_address_name || first.address_name || preset.label,
              lat,
              lng,
            };
            onCachePreset(preset.id, target);
            onChange(target);
            setQuery('');
            return;
          }
        }

        const fallback = FALLBACK_STATION_PRESETS[preset.id];
        if (fallback) {
          onCachePreset(preset.id, fallback);
          onChange(fallback);
          setQuery('');
        } else {
          setLookupError('역 좌표를 찾지 못했습니다.');
        }
      } catch {
        const fallback = FALLBACK_STATION_PRESETS[preset.id];
        if (fallback) {
          onCachePreset(preset.id, fallback);
          onChange(fallback);
          setQuery('');
        } else {
          setLookupError('카카오 장소 검색으로 좌표를 불러오지 못했습니다.');
        }
      } finally {
        inFlightPresetRef.current = null;
        setResolvingPreset(null);
      }
    },
    [presetCache, onCachePreset, onChange]
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {label}
        </span>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" />
            해제
          </button>
        )}
      </div>

      {value ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">{value.label}</span>
            </div>
            {value.address && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {value.address}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 shrink-0 whitespace-nowrap cursor-pointer"
          >
            변경
          </button>
        </div>
      ) : (
        <div className="relative">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="직장/지하철역 검색 (예: 삼성역, 을지로)"
              className="w-full pl-8 pr-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-blue-600 dark:focus:border-blue-400 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>

          {(error || lookupError) && (
            <div className="mt-1.5 text-xs text-red-600 dark:text-red-400 flex items-center justify-between">
              <span>{lookupError || '검색 요청에 실패했습니다.'}</span>
              {error && (
                <button
                  type="button"
                  onClick={retry}
                  className="underline font-medium cursor-pointer"
                >
                  재시도
                </button>
              )}
            </div>
          )}

          {isLoading && (
            <div className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              위치 검색 중...
            </div>
          )}

          {suggestions.length > 0 && (
            <ul className="mt-1 max-h-40 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-700 shadow-sm z-20">
              {suggestions.map((doc) => (
                <li key={doc.id || `${doc.place_name}-${doc.x}-${doc.y}`}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(doc)}
                    className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {doc.place_name}
                    </div>
                    {(doc.road_address_name || doc.address_name) && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {doc.road_address_name || doc.address_name}
                      </div>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-2 flex items-center gap-1 flex-nowrap">
            {WORKPLACE_PRESET_QUERIES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={resolvingPreset === preset.id}
                onClick={() => void handlePresetClick(preset)}
                className="flex-auto text-center px-1.5 py-1 text-[11px] tracking-tight font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {resolvingPreset === preset.id ? `${preset.label}...` : preset.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
