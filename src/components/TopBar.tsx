import {Calculator} from 'lucide-react';
import {ActiveTab} from '../types/housing';

interface TopBarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  compareCount: number;
  onOpenConditionSetup: () => void;
  isSimpleCalcOpen: boolean;
  onToggleSimpleCalc: () => void;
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
  isSimpleCalcOpen,
  onToggleSimpleCalc,
}: TopBarProps) {
  const navItems: ColoredNavItem[] = [
    {
      id: 'map',
      label: '탐색 지도',
      inactiveClass:
        'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
      activeClass: 'bg-blue-600 text-white border-blue-600 shadow-sm',
    },
    {
      id: 'calculator',
      label: '예산·DSR 계산기',
      inactiveClass:
        'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100',
      activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
    },
    {
      id: 'loan',
      label: '대출·이자 계산기',
      inactiveClass:
        'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
      activeClass: 'bg-sky-600 text-white border-sky-600 shadow-sm',
    },
    {
      id: 'risk',
      label: '리스크 정밀진단',
      inactiveClass:
        'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
      activeClass: 'bg-amber-600 text-white border-amber-600 shadow-sm',
    },
    {
      id: 'compare',
      label: compareCount > 0 ? `후보 비교 (${compareCount})` : '후보 비교',
      inactiveClass:
        'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100',
      activeClass: 'bg-violet-600 text-white border-violet-600 shadow-sm',
    },
    {
      id: 'tax',
      label: '세금·비용 계산기',
      withIcon: true,
      inactiveClass:
        'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
      activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    },
  ];

  return (
    <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
      <button
        type="button"
        onClick={() => onChangeTab('map')}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded inline-flex items-baseline gap-1.5"
      >
        <span className="text-blue-700 font-extrabold">ZIPFIT</span>
        <span>집핏</span>
      </button>

      <nav
        aria-label="주요 메뉴"
        className="flex items-center gap-2 lg:gap-2.5 overflow-x-auto no-scrollbar py-1"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600 ${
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
          onClick={onToggleSimpleCalc}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 ${
            isSimpleCalcOpen
              ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
              : 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          간편 계산기
        </button>
      </nav>

      <div className="shrink-0">
        <button
          type="button"
          onClick={onOpenConditionSetup}
          className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          내 조건 설정
        </button>
      </div>
    </header>
  );
}
