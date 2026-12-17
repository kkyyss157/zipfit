import {useCallback, useRef, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {MapPin, Search, X} from 'lucide-react';
import {useAutocompleteSuggestions} from '../hooks/useAutocompleteSuggestions';
import {WorkplaceTarget} from '../types/housing';
import {WORKPLACE_PRESET_QUERIES} from '../utils/commute';

interface WorkplacePickerProps {
  label: string;
  value: WorkplaceTarget | null;
  onChange: (target: WorkplaceTarget | null) => void;
  presetCache: Record<string, WorkplaceTarget>;
  onCachePreset: (presetId: string, target: WorkplaceTarget) => void;
}

export function WorkplacePicker({
  label,
  value,
  onChange,
  presetCache,
  onCachePreset,
}: WorkplacePickerProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [resolvingPreset, setResolvingPreset] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const inFlightPresetRef = useRef<string | null>(null);

  const {suggestions, isLoading, error, retry, resetSession} =
    useAutocompleteSuggestions(query, {
      includedRegionCodes: ['kr'],
      language: 'ko',
      region: 'kr',
    });

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      setLookupError(null);
      try {
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
        });
        if (!place.location) {
          setLookupError('좌표를 확인할 수 없는 위치입니다.');
          return;
        }
        const lat =
          typeof place.location.lat === 'function'
            ? place.location.lat()
            : Number(place.location.lat);
        const lng =
          typeof place.location.lng === 'function'
            ? place.location.lng()
            : Number(place.location.lng);

        onChange({
          id: place.id || `${lat}-${lng}`,
          label:
            place.displayName || suggestion.placePrediction.text.text,
          address: place.formattedAddress || '',
          lat,
          lng,
        });
        setQuery('');
        resetSession();
      } catch (err) {
        console.error('Workplace fetchFields failed:', err);
        setLookupError('장소 좌표를 불러오지 못했습니다.');
      }
    },
    [placesLib, onChange, resetSession]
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
      if (!placesLib || inFlightPresetRef.current === preset.id) return;

      inFlightPresetRef.current = preset.id;
      setResolvingPreset(preset.id);
      setLookupError(null);

      try {
        const {places} = await placesLib.Place.searchByText({
          textQuery: preset.query,
          fields: ['id', 'displayName', 'formattedAddress', 'location'],
          language: 'ko',
          region: 'kr',
          maxResultCount: 1,
          internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
        } as google.maps.places.SearchByTextRequest);

        const p = places?.[0];
        if (p && p.location) {
          const lat =
            typeof p.location.lat === 'function'
              ? p.location.lat()
              : Number(p.location.lat);
          const lng =
            typeof p.location.lng === 'function'
              ? p.location.lng()
              : Number(p.location.lng);
          const target: WorkplaceTarget = {
            id: p.id || preset.id,
            label: preset.label,
            address: p.formattedAddress || preset.label,
            lat,
            lng,
          };
          onCachePreset(preset.id, target);
          onChange(target);
          setQuery('');
        } else {
          setLookupError('역 좌표를 찾지 못했습니다.');
        }
      } catch (err) {
        console.error('Preset lookup failed:', err);
        setLookupError('Google Maps API 요청 제한 또는 오류로 좌표를 불러오지 못했습니다.');
      } finally {
        inFlightPresetRef.current = null;
        setResolvingPreset(null);
      }
    },
    [placesLib, presetCache, onCachePreset, onChange]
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
              {suggestions.map((suggestion) => {
                const pred = suggestion.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/80 transition-colors cursor-pointer"
                    >
                      {pred.text.text}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="mt-2 flex flex-wrap gap-1.5">
            {WORKPLACE_PRESET_QUERIES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={resolvingPreset === preset.id}
                onClick={() => void handlePresetClick(preset)}
                className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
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
