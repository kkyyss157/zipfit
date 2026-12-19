import {useState} from 'react';
import {
  ArrowRightLeft,
  Calculator,
  Landmark,
  Map as MapIcon,
  MoreHorizontal,
  Receipt,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import type {User} from 'firebase/auth';
import {ActiveTab} from '../types/housing';
import {PWAInstallButton} from './PWAInstallButton';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  compareCount: number;
  favoriteCount: number;
  isSimpleCalcOpen: boolean;
  onToggleSimpleCalc: () => void;
  onOpenOnboarding: () => void;
  user: User | null;
  onOpenAuthModal: () => void;
  onOpenPrivacyPolicy: () => void;
}

export function MobileBottomNav({
  activeTab,
  onChangeTab,
  compareCount,
  favoriteCount,
  isSimpleCalcOpen,
  onToggleSimpleCalc,
  onOpenOnboarding,
  user,
  onOpenAuthModal,
  onOpenPrivacyPolicy,
}: MobileBottomNavProps) {
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const isSecondaryActive =
    activeTab === 'loan' || activeTab === 'tax' || isSimpleCalcOpen;

  return (
    <>
      {/* Secondary Tools Sheet for Mobile "더보기" */}
      {isMoreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end"
          onClick={() => setIsMoreOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 rounded-t-3xl shadow-2xl p-4 pb-safe space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                계산기 및 빠른 설정
              </span>
              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                aria-label="더보기 닫기"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onChangeTab('loan');
                  setIsMoreOpen(false);
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                  activeTab === 'loan'
                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-500 text-sky-800 dark:text-sky-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Landmark className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">대출·이자 계산</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    상환 방식별 비교
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeTab('tax');
                  setIsMoreOpen(false);
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                  activeTab === 'tax'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">세금·비용 계산</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    취득세·중개보수
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleSimpleCalc();
                  setIsMoreOpen(false);
                }}
                className={`min-h-[56px] p-3 rounded-xl border text-left flex items-center gap-2.5 cursor-pointer ${
                  isSimpleCalcOpen
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-800 dark:text-teal-200'
                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'
                }`}
              >
                <Calculator className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">간편 계산기</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    빠른 사칙연산
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenOnboarding();
                  setIsMoreOpen(false);
                }}
                className="min-h-[56px] p-3 rounded-xl border bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-left flex items-center gap-2.5 text-blue-900 dark:text-blue-200 cursor-pointer"
              >
                <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold">3단계 빠른 설정</div>
                  <div className="text-[10px] text-blue-700/80 dark:text-blue-300/80">
                    예산·직장 재설정
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenAuthModal();
                  setIsMoreOpen(false);
                }}
                className="min-h-[56px] p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-left flex items-center gap-2.5 text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <UserIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {user ? '내 계정 · 탈퇴' : '로그인 · 회원가입'}
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {user ? user.email || '동기화 중' : 'Google · 모든 이메일'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenPrivacyPolicy();
                  setIsMoreOpen(false);
                }}
                className="min-h-[56px] p-3 rounded-xl border bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-left flex items-center gap-2.5 text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                <ShieldCheck className="w-5 h-5 text-slate-600 dark:text-slate-300 shrink-0" />
                <div>
                  <div className="text-xs font-bold">개인정보 처리방침</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    수집·파기 안내
                  </div>
                </div>
              </button>

              <PWAInstallButton
                variant="card"
                onActionComplete={() => setIsMoreOpen(false)}
              />
            </div>
          </div>
        </div>
      )}

      {/* Fixed Bottom Tab Bar (Mobile Only) */}
      <nav
        aria-label="모바일 하단 메뉴"
        className="md:hidden shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 z-40 pb-safe-only"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          <button
            type="button"
            onClick={() => onChangeTab('map')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'map'
                ? 'text-blue-600 dark:text-blue-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            <MapIcon className="w-5 h-5" />
            <span className="text-[10px] leading-none">
              지도{favoriteCount > 0 ? `·찜${favoriteCount}` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('calculator')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'calculator'
                ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            <Wallet className="w-5 h-5" />
            <span className="text-[10px] leading-none">예산·DSR</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('risk')}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'risk'
                ? 'text-amber-600 dark:text-amber-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] leading-none">안전진단</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('compare')}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              activeTab === 'compare'
                ? 'text-violet-600 dark:text-violet-400 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            <div className="relative">
              <ArrowRightLeft className="w-5 h-5" />
              {compareCount > 0 && (
                <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-violet-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                  {compareCount}
                </span>
              )}
            </div>
            <span className="text-[10px] leading-none">후보 비교</span>
          </button>

          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
              isSecondaryActive
                ? 'text-slate-900 dark:text-slate-100 font-bold'
                : 'text-slate-500 dark:text-slate-400 font-medium'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] leading-none">더보기</span>
          </button>
        </div>
      </nav>
    </>
  );
}
