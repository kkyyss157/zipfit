import {useCallback, useEffect, useMemo, useState} from 'react';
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
import {NATIONWIDE_PRESALE_COMPLEXES} from './data/presaleComplexes';
import {KakaoMapProvider} from './components/KakaoMapProvider';
import {TopBar} from './components/TopBar';
import {MapWorkspace} from './components/MapWorkspace';
import {BudgetCalculatorView} from './components/BudgetCalculatorView';
import {LoanCalculatorView} from './components/LoanCalculatorView';
import {CostTaxCalculatorView} from './components/CostTaxCalculatorView';
import {RiskDiagnosticView} from './components/RiskDiagnosticView';
import {CompareView} from './components/CompareView';
import {SimpleCalculatorPopover} from './components/SimpleCalculatorPopover';

const BUILD_TIME_KAKAO_JS_KEY = (
  (import.meta.env.VITE_KAKAO_MAP_APP_KEY as string) || ''
).trim();

const DEFAULT_FINANCE_PROFILE: UserFinanceProfile = {
  cashMan: 30000, // 3억
  annualIncomeMan: 11000, // 부부 합산 1.1억
  existingDebtMonthlyMan: 40, // 기존 대출 월 40만
  dsrLimitPct: 40,
  selectedBankId: 'kb',
  mortgageRate: 4.35,
  jeonseRate: 4.25,
  isFirstTimeBuyer: true,
  ltvLimitPct: 80,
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
  const [kakaoJsKey, setKakaoJsKey] = useState<string>(BUILD_TIME_KAKAO_JS_KEY);
  const [kakaoRestConfigured, setKakaoRestConfigured] = useState<boolean>(false);
  const [isResolvingMapsKey, setIsResolvingMapsKey] = useState<boolean>(
    BUILD_TIME_KAKAO_JS_KEY.length === 0
  );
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

  const [profile, setProfile] = useState<UserFinanceProfile>(() => {
    const saved = readStorage<Partial<UserFinanceProfile>>(
      STORAGE_KEYS.profile,
      {}
    );
    const merged: UserFinanceProfile = {
      ...DEFAULT_FINANCE_PROFILE,
      ...saved,
    };
    if (typeof saved.ltvLimitPct !== 'number') {
      merged.ltvLimitPct = merged.isFirstTimeBuyer ? 80 : 70;
    }
    return merged;
  });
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

  // Resolve Kakao Maps JS key at runtime only when build-time VITE env was empty (e.g. Node server runtime injection)
  useEffect(() => {
    if (BUILD_TIME_KAKAO_JS_KEY.length > 0) return;
    let cancelled = false;
    fetch('/api/config/maps')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {kakaoJsKey?: string; kakaoRestConfigured?: boolean} | null
        ) => {
          if (cancelled) return;
          const resolved =
            typeof data?.kakaoJsKey === 'string' ? data.kakaoJsKey.trim() : '';
          if (resolved && !BUILD_TIME_KAKAO_JS_KEY) {
            setKakaoJsKey(resolved);
          }
          if (typeof data?.kakaoRestConfigured === 'boolean') {
            setKakaoRestConfigured(data.kakaoRestConfigured);
          }
        }
      )
      .catch(() => {
        // Ignore network errors; KakaoMapCanvas shows setup guide if key missing
      })
      .finally(() => {
        if (!cancelled) setIsResolvingMapsKey(false);
      });
    return () => {
      cancelled = true;
    };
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
    NATIONWIDE_PRESALE_COMPLEXES.forEach((item) => {
      mapById[item.id] = item;
    });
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
    <KakaoMapProvider
      appKey={kakaoJsKey}
      restConfigured={kakaoRestConfigured}
    >
      <div className="h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200">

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
                if (target.isPresale) {
                  setDealMode('presale');
                } else {
                  setSelectedDistrictId(target.districtId);
                }
              }
              setSelectedComplexId(id);
              setActiveTab('map');
              setSidebarTab('list');
            }}
            onGoToMap={() => setActiveTab('map')}
          />
        )}
      </div>
    </KakaoMapProvider>
  );
}
