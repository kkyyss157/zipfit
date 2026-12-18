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
import {
  buildComplexShareSummary,
  buildShareUrl,
  buildWorkspaceShareSummary,
  parseSharedLinkParams,
} from './utils/share';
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
import {MobileBottomNav} from './components/MobileBottomNav';
import {OnboardingModal} from './components/OnboardingModal';
import {ShareModal} from './components/ShareModal';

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
  commute: 'zipfit_commute_config_v1',
  overrides: 'zipfit_complex_overrides_v1',
  checklists: 'zipfit_complex_checklists_v1',
  compareIds: 'zipfit_compare_ids_v1',
  favoriteIds: 'zipfit_favorite_ids_v1',
  favoriteSnapshots: 'zipfit_favorite_snapshots_v1',
  onboardingDone: 'zipfit_onboarding_done_v1',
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
  const initialSharedLink = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseSharedLinkParams(window.location.search)
        : null,
    []
  );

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
  const [dealMode, setDealMode] = useState<DealMode>(
    () => initialSharedLink?.dealMode ?? 'both'
  );
  const [sidebarTab, setSidebarTab] = useState<
    'filter' | 'list' | 'favorites'
  >('filter');

  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    if (initialSharedLink) return false;
    try {
      return window.localStorage.getItem(STORAGE_KEYS.onboardingDone) !== '1';
    } catch {
      return false;
    }
  });

  const [profile, setProfile] = useState<UserFinanceProfile>(() => {
    const saved = readStorage<Partial<UserFinanceProfile>>(
      STORAGE_KEYS.profile,
      {}
    );
    const merged: UserFinanceProfile = {
      ...DEFAULT_FINANCE_PROFILE,
      ...saved,
      ...(typeof initialSharedLink?.cashMan === 'number'
        ? {cashMan: initialSharedLink.cashMan}
        : {}),
      ...(typeof initialSharedLink?.annualIncomeMan === 'number'
        ? {annualIncomeMan: initialSharedLink.annualIncomeMan}
        : {}),
    };
    if (typeof saved.ltvLimitPct !== 'number') {
      merged.ltvLimitPct = merged.isFirstTimeBuyer ? 80 : 70;
    }
    return merged;
  });

  const [commute, setCommute] = useState<CommuteConfig>(() => ({
    ...DEFAULT_COMMUTE_CONFIG,
    ...readStorage<Partial<CommuteConfig>>(STORAGE_KEYS.commute, {}),
  }));

  const [selectedDistrictId, setSelectedDistrictId] = useState(
    () => initialSharedLink?.districtId ?? '11::11440'
  );
  const [complexesByDistrict, setComplexesByDistrict] = useState<
    Record<string, ApartmentComplex[]>
  >({});
  const [selectedComplexId, setSelectedComplexId] = useState<string | null>(
    () => initialSharedLink?.complexId ?? null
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
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.favoriteIds, [])
  );
  const [favoriteSnapshots, setFavoriteSnapshots] = useState<
    Record<string, ApartmentComplex>
  >(() => readStorage(STORAGE_KEYS.favoriteSnapshots, {}));

  const [shareModal, setShareModal] = useState<{
    title: string;
    subtitle?: string;
    summaryText: string;
    shareUrl: string;
  } | null>(null);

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

  // Persist user preferences, favorites & checklists in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.commute, JSON.stringify(commute));
    } catch {
      // Ignore quota errors
    }
  }, [commute]);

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

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.favoriteIds,
        JSON.stringify(favoriteIds)
      );
      window.localStorage.setItem(
        STORAGE_KEYS.favoriteSnapshots,
        JSON.stringify(favoriteSnapshots)
      );
    } catch {
      // Ignore quota errors
    }
  }, [favoriteIds, favoriteSnapshots]);

  const budget = useMemo(() => calculateUserBudget(profile), [profile]);

  const currentComplexes = useMemo(
    () => complexesByDistrict[selectedDistrictId] ?? [],
    [complexesByDistrict, selectedDistrictId]
  );

  const allKnownComplexes = useMemo(() => {
    const mapById: Record<string, ApartmentComplex> = {};
    Object.values(favoriteSnapshots).forEach((item) => {
      mapById[item.id] = item;
    });
    NATIONWIDE_PRESALE_COMPLEXES.forEach((item) => {
      mapById[item.id] = item;
    });
    Object.values(complexesByDistrict).forEach((list) => {
      list.forEach((item) => {
        mapById[item.id] = item;
      });
    });
    return mapById;
  }, [complexesByDistrict, favoriteSnapshots]);

  const comparedComplexes = useMemo(
    () =>
      compareIds
        .map((id) => allKnownComplexes[id])
        .filter((item): item is ApartmentComplex => Boolean(item)),
    [compareIds, allKnownComplexes]
  );

  const favoriteComplexes = useMemo(
    () =>
      favoriteIds
        .map((id) => allKnownComplexes[id] ?? favoriteSnapshots[id])
        .filter((item): item is ApartmentComplex => Boolean(item)),
    [favoriteIds, allKnownComplexes, favoriteSnapshots]
  );

  const handleComplexesLoaded = useCallback(
    (districtId: string, items: ApartmentComplex[]) => {
      setComplexesByDistrict((prev) => ({
        ...prev,
        [districtId]: items,
      }));
      // Refresh cached snapshots for any favorited complexes that were just reloaded with fresh MOLIT data
      setFavoriteSnapshots((prev) => {
        let changed = false;
        const next = {...prev};
        items.forEach((item) => {
          if (prev[item.id]) {
            next[item.id] = item;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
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

  const handleToggleFavorite = useCallback((complex: ApartmentComplex) => {
    setFavoriteIds((prev) => {
      if (prev.includes(complex.id)) {
        return prev.filter((id) => id !== complex.id);
      }
      return [complex.id, ...prev];
    });
    setFavoriteSnapshots((prev) => ({
      ...prev,
      [complex.id]: complex,
    }));
  }, []);

  const handleShareComplex = useCallback(
    (complex: ApartmentComplex) => {
      const shareUrl = buildShareUrl({
        profile,
        dealMode,
        districtId: complex.districtId || selectedDistrictId,
        complex,
      });
      const summaryText = buildComplexShareSummary({
        complex,
        profile,
        budget,
        commute,
        override: overrides[complex.id],
        shareUrl,
      });
      setShareModal({
        title: `${complex.name} 요약 공유`,
        subtitle: '카카오톡 · 메시지 · 링크로 가족이나 배우자에게 바로 전달하세요.',
        summaryText,
        shareUrl,
      });
    },
    [profile, dealMode, selectedDistrictId, budget, commute, overrides]
  );

  const handleShareWorkspace = useCallback(
    (regionLabel: string, candidates?: ApartmentComplex[]) => {
      const resolvedCandidates =
        candidates ??
        (favoriteComplexes.length > 0
          ? favoriteComplexes
          : currentComplexes.slice(0, 5));
      const shareUrl = buildShareUrl({
        profile,
        dealMode,
        districtId: selectedDistrictId,
      });
      const summaryText = buildWorkspaceShareSummary({
        profile,
        budget,
        commute,
        regionLabel,
        candidates: resolvedCandidates,
        overrides,
        shareUrl,
      });
      setShareModal({
        title: `${regionLabel} 조건 · 단지 요약 공유`,
        subtitle: '현재 자금·출퇴근 조건과 추천 단지를 한 번에 공유합니다.',
        summaryText,
        shareUrl,
      });
    },
    [
      profile,
      dealMode,
      selectedDistrictId,
      budget,
      commute,
      overrides,
      favoriteComplexes,
      currentComplexes,
    ]
  );

  const handleCompleteOnboarding = useCallback(
    (result: {
      profile: UserFinanceProfile;
      commute: CommuteConfig;
      dealMode: DealMode;
      districtId: string;
    }) => {
      setProfile(result.profile);
      setCommute(result.commute);
      setDealMode(result.dealMode);
      setSelectedDistrictId(result.districtId);
      setActiveTab('map');
      setSidebarTab('list');
      setIsOnboardingOpen(false);
      try {
        window.localStorage.setItem(STORAGE_KEYS.onboardingDone, '1');
      } catch {
        // Ignore storage errors
      }
    },
    []
  );

  const handleSkipOnboarding = useCallback(() => {
    setIsOnboardingOpen(false);
    try {
      window.localStorage.setItem(STORAGE_KEYS.onboardingDone, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleOpenConditionSetup = useCallback(() => {
    setActiveTab('map');
    setSidebarTab('filter');
  }, []);

  if (isResolvingMapsKey) {
    return (
      <div className="h-[100dvh] flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        지도를 불러오는 중입니다...
      </div>
    );
  }

  return (
    <KakaoMapProvider
      appKey={kakaoJsKey}
      restConfigured={kakaoRestConfigured}
    >
      <div className="h-[100dvh] flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-200">
        <TopBar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          compareCount={comparedComplexes.length}
          onOpenConditionSetup={handleOpenConditionSetup}
          onOpenOnboarding={() => setIsOnboardingOpen(true)}
          isSimpleCalcOpen={isSimpleCalcOpen}
          onToggleSimpleCalc={() => setIsSimpleCalcOpen((prev) => !prev)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
        />

        <SimpleCalculatorPopover
          open={isSimpleCalcOpen}
          onClose={() => setIsSimpleCalcOpen(false)}
        />

        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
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
              favoriteIds={favoriteIds}
              favoriteComplexes={favoriteComplexes}
              onToggleFavorite={handleToggleFavorite}
              onShareComplex={handleShareComplex}
              onShareWorkspace={handleShareWorkspace}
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
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onShareComparison={() =>
                handleShareWorkspace('후보 단지 비교', comparedComplexes)
              }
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

        {/* Mobile-Only Fixed Bottom Navigation Bar */}
        <MobileBottomNav
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          compareCount={comparedComplexes.length}
          favoriteCount={favoriteIds.length}
          isSimpleCalcOpen={isSimpleCalcOpen}
          onToggleSimpleCalc={() => setIsSimpleCalcOpen((prev) => !prev)}
          onOpenOnboarding={() => setIsOnboardingOpen(true)}
        />

        {/* First-Visit 3-Step Quick Onboarding Modal */}
        <OnboardingModal
          open={isOnboardingOpen}
          initialProfile={profile}
          initialCommute={commute}
          initialDealMode={dealMode}
          initialDistrictId={selectedDistrictId}
          onComplete={handleCompleteOnboarding}
          onSkip={handleSkipOnboarding}
        />

        {/* KakaoTalk / Web Share / Link Summary Modal */}
        <ShareModal
          open={Boolean(shareModal)}
          title={shareModal?.title ?? ''}
          subtitle={shareModal?.subtitle}
          summaryText={shareModal?.summaryText ?? ''}
          shareUrl={shareModal?.shareUrl ?? ''}
          onClose={() => setShareModal(null)}
        />
      </div>
    </KakaoMapProvider>
  );
}

