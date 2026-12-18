import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Calculator,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  LogIn,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import {ActiveTab} from '../types/housing';

interface TopBarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  compareCount: number;
  onOpenConditionSetup: () => void;
  onOpenOnboarding: () => void;
  isSimpleCalcOpen: boolean;
  onToggleSimpleCalc: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  user: User | null;
  onOpenAuthModal: () => void;
  onOpenPrivacyPolicy: () => void;
}

interface ColoredNavItem {
  id: ActiveTab;
  label: string;
  withIcon?: boolean;
  inactiveClass: string;
  activeClass: string;
}

export function TopBar({
  activeTab,
  onChangeTab,
  compareCount,
  onOpenConditionSetup,
  onOpenOnboarding,
  isSimpleCalcOpen,
  onToggleSimpleCalc,
  isDarkMode,
  onToggleDarkMode,
  user,
  onOpenAuthModal,
  onOpenPrivacyPolicy,
}: TopBarProps) {
  const navRef = useRef<HTMLElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [isAllMenuOpen, setIsAllMenuOpen] = useState(false);

  const navItems: ColoredNavItem[] = [
    {
      id: 'map',
      label: '탐색 지도',
      inactiveClass:
        'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80 dark:hover:bg-blue-900/60',
      activeClass:
        'bg-blue-600 text-white border-blue-600 dark:bg-blue-500 dark:border-blue-500 shadow-sm',
    },
    {
      id: 'calculator',
      label: '예산·DSR 계산기',
      inactiveClass:
        'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/80 dark:hover:bg-indigo-900/60',
      activeClass:
        'bg-indigo-600 text-white border-indigo-600 dark:bg-indigo-500 dark:border-indigo-500 shadow-sm',
    },
    {
      id: 'loan',
      label: '대출·이자 계산기',
      inactiveClass:
        'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/80 dark:hover:bg-sky-900/60',
      activeClass:
        'bg-sky-600 text-white border-sky-600 dark:bg-sky-500 dark:border-sky-500 shadow-sm',
    },
    {
      id: 'risk',
      label: '리스크 정밀진단',
      inactiveClass:
        'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70 dark:hover:bg-amber-900/50',
      activeClass:
        'bg-amber-600 text-white border-amber-600 dark:bg-amber-500 dark:text-slate-950 dark:border-amber-500 shadow-sm',
    },
    {
      id: 'compare',
      label: compareCount > 0 ? `후보 비교 (${compareCount})` : '후보 비교',
      inactiveClass:
        'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800/80 dark:hover:bg-violet-900/60',
      activeClass:
        'bg-violet-600 text-white border-violet-600 dark:bg-violet-500 dark:border-violet-500 shadow-sm',
    },
    {
      id: 'tax',
      label: '세금·비용 계산기',
      withIcon: true,
      inactiveClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80 dark:hover:bg-emerald-900/60',
      activeClass:
        'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:border-emerald-500 shadow-sm',
    },
  ];

  const updateScrollState = useCallback(() => {
    const el = navRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = navRef.current;
    if (!el) return;
    const handleScroll = () => updateScrollState();
    el.addEventListener('scroll', handleScroll, {passive: true});
    window.addEventListener('resize', updateScrollState);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateScrollState());
      ro.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', updateScrollState);
      ro?.disconnect();
    };
  }, [updateScrollState, compareCount]);

  const scrollNavBy = (delta: number) => {
    const el = navRef.current;
    if (!el) return;
    el.scrollBy({left: delta, behavior: 'smooth'});
  };

  const hasHorizontalOverflow = canScrollLeft || canScrollRight;

  return (
    <header className="relative bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 z-30 transition-colors duration-200 pt-safe">
      {/* Row 1: Compact Mobile Bar (<md) / Full Brand Header (md+) */}
      <div className="px-3 sm:px-4 lg:px-6 py-2 md:py-2.5 flex items-center justify-between gap-2 md:border-b border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            onChangeTab('map');
            setIsAllMenuOpen(false);
          }}
          className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded inline-flex items-center gap-2 leading-none"
        >
          <img
            src="/assets/aistudio/_________________b82f8036.png"
            alt="ZIPFIT 집핏 아이콘"
            className="w-7 h-7 sm:w-8 sm:h-8 lg:w-9 lg:h-9 rounded-lg object-cover shrink-0 shadow-xs"
          />
          <span className="inline-flex items-baseline gap-1.5">
            <span className="text-blue-700 dark:text-blue-400">ZIPFIT</span>
            <span>집핏</span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenOnboarding}
            title="3단계 빠른 맞춤 설정 열기"
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>빠른 설정</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            title={user ? `${user.email ?? '내 계정'} 관리` : 'Google 또는 이메일 로그인'}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              user
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                : 'border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
            }`}
          >
            {user ? (
              <>
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt="프로필"
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'U')
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
                <span className="max-w-[72px] sm:max-w-[110px] truncate">
                  {user.displayName || user.email?.split('@')[0] || '내 계정'}
                </span>
              </>
            ) : (
              <>
                <LogIn className="w-3.5 h-3.5" />
                <span>로그인</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-pressed={isDarkMode}
            aria-label={isDarkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
            title={isDarkMode ? '라이트 모드로 전환' : '다크 모드로 전환'}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            {isDarkMode ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden sm:inline">라이트</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-indigo-600" />
                <span className="hidden sm:inline">다크</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Tablet & Desktop Navigation Menus (Hidden on Mobile; Mobile uses MobileBottomNav) */}
      <div className="hidden md:flex px-4 lg:px-6 py-2 items-center justify-between gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1">
          {hasHorizontalOverflow && (
            <button
              type="button"
              onClick={() => scrollNavBy(-160)}
              disabled={!canScrollLeft}
              aria-label="이전 메뉴 보기"
              title="이전 메뉴"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-default cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <nav
            ref={navRef}
            aria-label="주요 메뉴"
            className="flex items-center gap-1.5 lg:gap-2.5 overflow-x-auto no-scrollbar py-0.5 min-w-0"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onChangeTab(item.id);
                    setIsAllMenuOpen(false);
                  }}
                  className={`px-2.5 lg:px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
                    isActive ? item.activeClass : item.inactiveClass
                  }`}
                >
                  {item.withIcon && <Calculator className="w-3.5 h-3.5" />}
                  {item.label}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                onToggleSimpleCalc();
                setIsAllMenuOpen(false);
              }}
              className={`px-2.5 lg:px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
                isSimpleCalcOpen
                  ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500 dark:border-teal-500 shadow-sm'
                  : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80 dark:hover:bg-teal-900/60'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              간편 계산기
            </button>
          </nav>

          {hasHorizontalOverflow && (
            <>
              <button
                type="button"
                onClick={() => scrollNavBy(160)}
                disabled={!canScrollRight}
                aria-label="다음 메뉴 보기"
                title="다음 메뉴"
                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:cursor-default cursor-pointer shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsAllMenuOpen((prev) => !prev)}
                aria-expanded={isAllMenuOpen}
                aria-label="전체 메뉴 펼치기"
                title="전체 메뉴 보기"
                className={`p-1.5 rounded-md border transition-colors cursor-pointer shrink-0 ${
                  isAllMenuOpen
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                {isAllMenuOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenPrivacyPolicy}
            title="개인정보 처리방침 보기"
            className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>개인정보처리방침</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onOpenConditionSetup();
              setIsAllMenuOpen(false);
            }}
            className="px-3 lg:px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 dark:focus-visible:outline-blue-400"
          >
            내 조건 설정
          </button>
        </div>
      </div>

      {/* Expanded Full Menu Grid when Arrow Dropdown Opened */}
      {isAllMenuOpen && (
        <div className="hidden md:block absolute top-full inset-x-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-lg p-3 z-40">
          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">
            전체 메뉴 선택
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={`menu-grid-${item.id}`}
                  type="button"
                  onClick={() => {
                    onChangeTab(item.id);
                    setIsAllMenuOpen(false);
                  }}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    isActive ? item.activeClass : item.inactiveClass
                  }`}
                >
                  {item.withIcon && <Calculator className="w-3.5 h-3.5" />}
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                onToggleSimpleCalc();
                setIsAllMenuOpen(false);
              }}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                isSimpleCalcOpen
                  ? 'bg-teal-600 text-white border-teal-600 dark:bg-teal-500 dark:border-teal-500 shadow-sm'
                  : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/80 dark:hover:bg-teal-900/60'
              }`}
            >
              <Calculator className="w-3.5 h-3.5" />
              간편 계산기
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
