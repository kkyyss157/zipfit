import {useState} from 'react';
import {Check, Copy, Link2, MessageCircle, Share2, X} from 'lucide-react';

interface ShareModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  summaryText: string;
  shareUrl: string;
  onClose: () => void;
}

export function ShareModal({
  open,
  title,
  subtitle,
  summaryText,
  shareUrl,
  onClose,
}: ShareModalProps) {
  const [copiedTarget, setCopiedTarget] = useState<'summary' | 'link' | null>(
    null
  );
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  if (!open) return null;

  const copyText = async (text: string, target: 'summary' | 'link') => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      setCopiedTarget(target);
      setShareFeedback(
        target === 'summary'
          ? '카카오톡에 바로 붙여넣을 수 있도록 요약본이 복사되었습니다.'
          : '공유 링크가 복사되었습니다.'
      );
      window.setTimeout(() => setCopiedTarget(null), 2200);
    } catch {
      setShareFeedback('복사에 실패했습니다. 아래 텍스트를 직접 선택해 복사해 주세요.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title,
          text: summaryText,
          url: shareUrl,
        });
        setShareFeedback('공유 창이 열렸습니다.');
        return;
      } catch (err) {
        // User cancelled share sheet or platform blocked
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    // Fallback on desktop browsers without Web Share API: copy KakaoTalk formatted text
    await copyText(summaryText, 'summary');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="공유하기"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white dark:bg-slate-900 border-t sm:border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh] pb-safe sm:pb-0"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="공유 창 닫기"
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FEE500] hover:brightness-95 text-[#191919] text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-xs"
            >
              <MessageCircle className="w-4 h-4 fill-[#191919]" />
              <span>카카오톡 · 앱으로 공유</span>
            </button>

            <button
              type="button"
              onClick={() => void copyText(summaryText, 'summary')}
              className="min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copiedTarget === 'summary' ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>요약본 복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>요약 텍스트 복사</span>
                </>
              )}
            </button>
          </div>

          {shareFeedback && (
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-xs font-medium text-blue-800 dark:text-blue-200 flex items-center gap-2">
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span>{shareFeedback}</span>
            </div>
          )}

          {/* Shareable Direct URL */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
              조건·단지 바로 열기 링크
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-700 dark:text-slate-300 truncate">
                {shareUrl}
              </div>
              <button
                type="button"
                onClick={() => void copyText(shareUrl, 'link')}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedTarget === 'link' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>복사됨</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-3.5 h-3.5" />
                    <span>링크 복사</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Preview Text */}
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              공유될 요약 내용 미리보기
            </div>
            <pre className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed max-h-48 overflow-y-auto tabular-nums">
              {summaryText}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
