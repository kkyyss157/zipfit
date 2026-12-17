import {useCallback, useEffect, useMemo, useState} from 'react';
import {APIProvider} from '@vis.gl/react-google-maps';
import {
  ActiveTab,
  ApartmentComplex,
  ChecklistState,
  CommuteConfig,
  ComplexOverride,
  DealMode,
  UserFinanceProfile,
} from './types/housing';
import {calculateUserBudget} from './utils/finance';
import {TopBar} from './components/TopBar';
import {MapWorkspace} from './components/MapWorkspace';
import {BudgetCalculatorView} from './components/BudgetCalculatorView';
import {LoanCalculatorView} from './components/LoanCalculatorView';
import {CostTaxCalculatorView} from './components/CostTaxCalculatorView';
import {RiskDiagnosticView} from './components/RiskDiagnosticView';
import {CompareView} from './components/CompareView';
import {SimpleCalculatorPopover} from './components/SimpleCalculatorPopover';

const BUILD_TIME_API_KEY = (
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || ''
).trim();
const MAPS_LIBRARIES: string[] = ['places', 'marker', 'routes'];

const DEFAULT_FINANCE_PROFILE: UserFinanceProfile = {
  cashMan: 30000, // 3억
  annualIncomeMan: 11000, // 부부 합산 1.1억
  existingDebtMonthlyMan: 40, // 기존 대출 월 40만
  dsrLimitPct: 40,
  selectedBankId: 'kb',
  mortgageRate: 4.35,
  jeonseRate: 4.25,
  isFirstTimeBuyer: true,
  applyStressDsr: true,
  stressDsrStage: 'stage2',
  stressDsrRegion: 'metro',
  stressDsrRateType: 'variable',
  loanYears: 30,
};

const DEFAULT_COMMUTE_CONFIG: CommuteConfig = {
  workplace1: null,
  workplace2: null,
  enablePartner: true,
  maxCommuteMinutes: 50,
  onlyWithinBudgetAndCommute: false,
};

const STORAGE_KEYS = {
  profile: 'zipfit_finance_profile_v1',
  overrides: 'zipfit_complex_overrides_v1',
  checklists: 'zipfit_complex_checklists_v1',
  compareIds: 'zipfit_compare_ids_v1',
  theme: 'zipfit_theme_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [mapsApiKey, setMapsApiKey] = useState<string>(BUILD_TIME_API_KEY);
  const [isResolvingMapsKey, setIsResolvingMapsKey] = useState<boolean>(
    BUILD_TIME_API_KEY.length === 0
  );
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEYS.theme);
      const initialDark = saved === 'dark';
      document.documentElement.classList.toggle('dark', initialDark);
      return initialDark;
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [isSimpleCalcOpen, setIsSimpleCalcOpen] = useState(false);
  const [dealMode, setDealMode] = useState<DealMode>('both');
  const [sidebarTab, setSidebarTab] = useState<'filter' | 'list'>('filter');

  const [profile, setProfile] = useState<UserFinanceProfile>(() => ({
    ...DEFAULT_FINANCE_PROFILE,
    ...readStorage(STORAGE_KEYS.profile, DEFAULT_FINANCE_PROFILE),
  }));
  const [commute, setCommute] = useState<CommuteConfig>(DEFAULT_COMMUTE_CONFIG);

  const [selectedDistrictId, setSelectedDistrictId] = useState('11::11440');
  const [complexesByDistrict, setComplexesByDistrict] = useState<
    Record<string, ApartmentComplex[]>
  >({});
  const [selectedComplexId, setSelectedComplexId] = useState<string | null>(
    null
  );

  const [overrides, setOverrides] = useState<Record<string, ComplexOverride>>(
    () => readStorage(STORAGE_KEYS.overrides, {})
  );
  const [checklists, setChecklists] = useState<Record<string, ChecklistState>>(
    () => readStorage(STORAGE_KEYS.checklists, {})
  );
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.compareIds, [])
  );

  // Resolve Google Maps browser key at runtime if build-time VITE env was empty
  useEffect(() => {
    if (BUILD_TIME_API_KEY.length > 0) return;
    let cancelled = false;
    fetch('/api/config/maps')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {apiKey?: string} | null) => {
        if (cancelled) return;
        const resolved = typeof data?.apiKey === 'string' ? data.apiKey.trim() : '';
        if (resolved) setMapsApiKey(resolved);
      })
      .catch(() => {
        // Ignore network errors; fallback UI will notify missing key
      })
      .finally(() => {
        if (!cancelled) setIsResolvingMapsKey(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to global Demo Key quota events (Google Maps Case A)
  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  // Sync dark mode class on <html> and persist preference
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.theme,
        isDarkMode ? 'dark' : 'light'
      );
    } catch {
      // Ignore quota errors
    }
  }, [isDarkMode]);

  // Persist user preferences & checklists in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.overrides,
        JSON.stringify(overrides)
      );
    } catch {
      // Ignore quota errors
    }
  }, [overrides]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.checklists,
        JSON.stringify(checklists)
      );
    } catch {
      // Ignore quota errors
    }
  }, [checklists]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.compareIds,
        JSON.stringify(compareIds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [compareIds]);

  const budget = useMemo(() => calculateUserBudget(profile), [profile]);

  const currentComplexes = useMemo(
    () => complexesByDistrict[selectedDistrictId] ?? [],
    [complexesByDistrict, selectedDistrictId]
  );

  const allKnownComplexes = useMemo(() => {
    const mapById: Record<string, ApartmentComplex> = {};
    Object.values(complexesByDistrict).forEach((list) => {
      list.forEach((item) => {
        mapById[item.id] = item;
      });
    });
    return mapById;
  }, [complexesByDistrict]);

  const comparedComplexes = useMemo(
    () =>
      compareIds
        .map((id) => allKnownComplexes[id])
        .filter((item): item is ApartmentComplex => Boolean(item)),
    [compareIds, allKnownComplexes]
  );

  const handleComplexesLoaded = useCallback(
    (districtId: string, items: ApartmentComplex[]) => {
      setComplexesByDistrict((prev) => ({
        ...prev,
        [districtId]: items,
      }));
    },
    []
  );

  const handleUpdateOverride = useCallback(
    (complexId: string, next: ComplexOverride | undefined) => {
      setOverrides((prev) => {
        const copy = {...prev};
        if (next === undefined) {
          delete copy[complexId];
        } else {
          copy[complexId] = next;
        }
        return copy;
      });
    },
    []
  );

  const handleUpdateChecklist = useCallback(
    (complexId: string, next: ChecklistState) => {
      setChecklists((prev) => ({
        ...prev,
        [complexId]: next,
      }));
    },
    []
  );

  const handleToggleCompare = useCallback((complexId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(complexId)) {
        return prev.filter((id) => id !== complexId);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), complexId];
      }
      return [...prev, complexId];
    });
  }, []);

  const handleOpenConditionSetup = useCallback(() => {
    setActiveTab('map');
    setSidebarTab('filter');
  }, []);

  if (isResolvingMapsKey) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        지도를 불러오는 중입니다...
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={mapsApiKey}
      language="ko"
      region="KR"
      libraries={MAPS_LIBRARIES}
    >
      <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200">
        {quotaExceeded && (
          <div className="bg-amber-50 dark:bg-amber-950/80 border-b border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 dark:text-amber-100 hover:text-amber-800 dark:hover:text-white"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        <TopBar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          compareCount={comparedComplexes.length}
          onOpenConditionSetup={handleOpenConditionSetup}
          isSimpleCalcOpen={isSimpleCalcOpen}
          onToggleSimpleCalc={() => setIsSimpleCalcOpen((prev) => !prev)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
        />

        <SimpleCalculatorPopover
          open={isSimpleCalcOpen}
          onClose={() => setIsSimpleCalcOpen(false)}
        />

        {activeTab === 'map' && (
          <MapWorkspace
            isDarkMode={isDarkMode}
            dealMode={dealMode}
            onChangeDealMode={setDealMode}
            profile={profile}
            onChangeProfile={setProfile}
            budget={budget}
            commute={commute}
            onChangeCommute={setCommute}
            sidebarTab={sidebarTab}
            onChangeSidebarTab={setSidebarTab}
            complexes={currentComplexes}
            onComplexesLoaded={handleComplexesLoaded}
            selectedDistrictId={selectedDistrictId}
            onSelectDistrictId={setSelectedDistrictId}
            selectedComplexId={selectedComplexId}
            onSelectComplexId={setSelectedComplexId}
            overrides={overrides}
            onUpdateOverride={handleUpdateOverride}
            checklists={checklists}
            onUpdateChecklist={handleUpdateChecklist}
            compareIds={compareIds}
            onToggleCompare={handleToggleCompare}
            onOpenCompareView={() => setActiveTab('compare')}
          />
        )}

        {activeTab === 'calculator' && (
          <BudgetCalculatorView
            profile={profile}
            budget={budget}
            onChangeProfile={setProfile}
            onResetProfile={() => setProfile(DEFAULT_FINANCE_PROFILE)}
            onApplyToMap={() => {
              setActiveTab('map');
              setSidebarTab('list');
            }}
          />
        )}

        {activeTab === 'loan' && (
          <LoanCalculatorView
            profile={profile}
            budget={budget}
            onChangeProfile={setProfile}
            onGoToBudget={() => setActiveTab('calculator')}
          />
        )}

        {activeTab === 'tax' && (
          <CostTaxCalculatorView
            profile={profile}
            budget={budget}
            onGoToBudget={() => setActiveTab('calculator')}
            onGoToLoan={() => setActiveTab('loan')}
          />
        )}

        {activeTab === 'risk' && <RiskDiagnosticView />}

        {activeTab === 'compare' && (
          <CompareView
            comparedComplexes={comparedComplexes}
            profile={profile}
            budget={budget}
            commute={commute}
            overrides={overrides}
            checklists={checklists}
            onRemoveCompare={handleToggleCompare}
            onSelectComplexOnMap={(id) => {
              const target = allKnownComplexes[id];
              if (target) {
                setSelectedDistrictId(target.districtId);
              }
              setSelectedComplexId(id);
              setActiveTab('map');
              setSidebarTab('list');
            }}
            onGoToMap={() => setActiveTab('map')}
          />
        )}
      </div>
    </APIProvider>
  );
}
