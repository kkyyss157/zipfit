import {ArrowLeft, ShieldCheck, X} from 'lucide-react';
import {PRIVACY_POLICY_VERSION} from '../firebase';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

function PrivacyPolicyBody() {
  return (
    <div className="space-y-5 text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
      <p>
        <strong>ZIPFIT 집핏</strong>(이하 &ldquo;서비스&rdquo;)은 이용자의 개인정보를 소중히 여기며,
        「개인정보 보호법」 등 관련 법령을 준수합니다. 본 방침은 이용자가 Google 또는 이메일 로그인을 통해
        서비스를 이용할 때 어떤 정보가 어떻게 처리되고 파기되는지 투명하게 안내합니다.
      </p>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          1. 수집하는 개인정보 항목 및 수집 방법
        </h3>
        <ul className="list-disc pl-5 space-y-1">
          <li>
            <strong>필수 항목</strong>: 이메일 주소(Google, 네이버, 다음, 회사 메일 등), 사용자 고유 식별자(UID), 로그인 방식(Google 또는 이메일)
          </li>
          <li>
            <strong>선택 항목</strong>: 표시 이름(닉네임), 이용자가 직접 입력·저장한 주거 예산 조건, 직장 위치, 관심(찜) 단지, 비교 후보, 수정 시세 및 임장 체크리스트 메모
          </li>
          <li>
            <strong>비밀번호 및 접속 로그 비보관 원칙</strong>: 비밀번호는 Google Firebase Authentication에서 단방향 암호화 처리되며 서비스 데이터베이스에 저장되지 않습니다. 또한 서비스 데이터베이스에 별도의 로그인 접속 기록(IP, 접속 이력 등)을 수집·보관하지 않습니다.
          </li>
        </ul>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          2. 개인정보의 수집 및 이용 목적
        </h3>
        <ul className="list-disc pl-5 space-y-1">
          <li>회원 식별 및 본인 이메일 인증, 비밀번호 재설정 처리</li>
          <li>PC·태블릿·모바일 등 여러 기기 간 찜 단지, 비교함, 예산 조건, 임장 메모의 클라우드 동기화 제공</li>
          <li>서비스 부정 이용 방지 및 계정 보안 유지</li>
        </ul>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          3. 개인정보의 보유 및 이용 기간 (회원탈퇴 시 즉시 파기)
        </h3>
        <p>
          이용자의 개인정보 및 저장된 주거 데이터는 <strong>회원탈퇴 요청 시 지체 없이 영구 파기</strong>됩니다.
          비로그인 상태로 이용하는 경우 데이터는 이용자의 브라우저(기기의 로컬 저장소)에만 저장되며 서버로 전송되지 않습니다.
        </p>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          4. 개인정보 처리 위탁 및 국외 이전 안내
        </h3>
        <p>
          서비스는 안전하고 안정적인 인증 및 클라우드 동기화를 위해 아래와 같이 인증·데이터 저장 업무를 위탁하고 있습니다.
        </p>
        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-1 text-xs">
          <div>
            <strong>수탁업체</strong>: Google LLC (Firebase Authentication, Cloud Firestore)
          </div>
          <div>
            <strong>위탁 업무 내용</strong>: 회원 로그인·비밀번호 암호화·이메일 인증 및 개인 저장 데이터 암호화 보관
          </div>
          <div>
            <strong>보유 및 이용 기간</strong>: 회원탈퇴 또는 위탁 계약 종료 시까지
          </div>
        </div>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          5. 이용자의 권리 및 회원탈퇴 방법
        </h3>
        <p>
          이용자는 언제든지 상단 또는 메뉴의 <strong>[내 계정]</strong> 화면에서 본인의 계정 정보와 저장 데이터를 확인하거나,{' '}
          <strong>[회원탈퇴]</strong> 버튼을 통해 계정 및 클라우드에 저장된 모든 데이터(찜·비교·임장 메모·조건 설정)를 즉시 영구 삭제할 수 있습니다.
        </p>
      </section>

      <section className="space-y-1.5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          6. 개인정보의 안전성 확보 조치
        </h3>
        <ul className="list-disc pl-5 space-y-1">
          <li>모든 통신 구간 HTTPS(TLS) 암호화 전송</li>
          <li>Cloud Firestore 보안 규칙을 통해 오직 본인(UID 일치 및 이메일 인증 완료)만 자신의 데이터에 접근하도록 격리</li>
          <li>이메일 계정 가입 시 소유권 확인을 위한 이메일 인증 절차 적용</li>
        </ul>
      </section>
    </div>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
        <header className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                ZIPFIT 집핏 개인정보 처리방침
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                시행일: 2026년 12월 17일 · 버전 {PRIVACY_POLICY_VERSION}
              </p>
            </div>
          </div>
          <a
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            홈으로
          </a>
        </header>
        <main className="px-6 py-6">
          <PrivacyPolicyBody />
        </main>
      </div>
    </div>
  );
}

export function PrivacyPolicyModal({open, onClose}: PrivacyPolicyModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="privacy-policy-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                ZIPFIT 집핏 개인정보 처리방침
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                시행일: 2026년 12월 17일 · 버전 {PRIVACY_POLICY_VERSION}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="개인정보 처리방침 닫기"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <PrivacyPolicyBody />
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg cursor-pointer"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
