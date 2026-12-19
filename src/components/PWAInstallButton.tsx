import {useState} from 'react';
import {Download, Share, Smartphone, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onActionComplete?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onActionComplete,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [guideMode, setGuideMode] = useState<'ios' | 'android' | null>(null);

  // Automatically hide when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      onActionComplete?.();
      return;
    }
    setGuideMode(isIOS ? 'ios' : 'android');
  };

  // Header variant only renders when browser supports direct prompt or on iOS
  if (variant === 'header' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          title="홈 화면에 앱으로 설치"
          className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 transition-colors inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">앱 설치</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="col-span-2 min-h-[56px] p-3 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/75 dark:bg-indigo-950/45 text-indigo-900 dark:text-indigo-200 text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Smartphone className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold">홈 화면에 앱으로 설치</div>
              <div className="text-[10px] text-indigo-700/85 dark:text-indigo-300/85 truncate">
                {isInstallable
                  ? '안드로이드 앱처럼 주소창 없이 바로 실행'
                  : isIOS
                  ? '아이폰 Safari 홈 화면 추가 방법 보기'
                  : '안드로이드 크롬·삼성 인터넷 설치 방법 보기'}
              </div>
            </div>
          </div>
          <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
        </button>
      )}

      {guideMode && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="앱 설치 안내"
          onClick={() => setGuideMode(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  {guideMode === 'ios' ? (
                    <Share className="w-4 h-4" />
                  ) : (
                    <Smartphone className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {guideMode === 'ios'
                      ? '아이폰 · 아이패드 앱 설치'
                      : '안드로이드 홈 화면 앱 설치'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ZIPFIT 집핏을 앱처럼 바로 실행하세요
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideMode(null)}
                aria-label="닫기"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {guideMode === 'ios' ? (
              <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 leading-relaxed">
                <li>
                  1. Safari 하단의 <strong>공유(↑)</strong> 버튼을 탭하세요.
                </li>
                <li>
                  2. 아래로 내려 <strong>홈 화면에 추가</strong>를 선택하세요.
                </li>
                <li>
                  3. 우측 상단 <strong>추가</strong>를 누르면 앱 아이콘이 생성됩니다.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 leading-relaxed">
                <li>
                  1. 안드로이드 <strong>Chrome</strong> 또는{' '}
                  <strong>삼성 인터넷</strong> 브라우저로 열어주세요.
                </li>
                <li>
                  2. 우측 상단 <strong>메뉴(⋮)</strong>에서{' '}
                  <strong>앱 설치</strong> 또는 <strong>홈 화면에 추가</strong>를 선택하세요.
                </li>
                <li>
                  3. 설치가 완료되면 주소창 없이 일반 안드로이드 앱처럼 바로 실행됩니다.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => {
                setGuideMode(null);
                onActionComplete?.();
              }}
              className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </>
  );
}
