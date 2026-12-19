import {useState, type FormEvent} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {formatFirebaseAuthError, useAuth} from '../contexts/AuthContext';

interface AuthAccountModalProps {
  open: boolean;
  onClose: () => void;
  onOpenPrivacyPolicy: () => void;
  onAccountDeleted: () => void;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'unverified' | 'error';
}

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.1C6.23 6.88 8.88 4.77 12 4.77z"
      />
    </svg>
  );
}

export function AuthAccountModal({
  open,
  onClose,
  onOpenPrivacyPolicy,
  onAccountDeleted,
  syncStatus,
}: AuthAccountModalProps) {
  const {
    user,
    isGoogleUser,
    isEmailPasswordUser,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshVerificationStatus,
    signOutUser,
    deleteAccount,
  } = useAuth();

  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Account deletion state
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteAck, setDeleteAck] = useState(false);

  if (!open) return null;

  const resetFeedback = () => {
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogleLogin = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetFeedback();

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('올바른 이메일 주소를 입력해 주세요.');
      return;
    }

    if (authTab === 'reset') {
      setBusy(true);
      try {
        await sendPasswordReset(trimmedEmail);
        setInfoMsg(
          `${trimmedEmail} 주소로 비밀번호 재설정 메일을 보냈습니다. 메일함(스팸함 포함)을 확인해 주세요.`
        );
      } catch (err) {
        setErrorMsg(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('비밀번호는 6자 이상 입력해 주세요.');
      return;
    }

    if (authTab === 'signup') {
      if (password !== passwordConfirm) {
        setErrorMsg('비밀번호가 서로 일치하지 않습니다.');
        return;
      }
      if (!agreedPrivacy) {
        setErrorMsg('회원가입을 위해 개인정보 처리방침에 동의해 주세요.');
        return;
      }
    }

    setBusy(true);
    try {
      if (authTab === 'login') {
        const signedIn = await signInWithEmail(trimmedEmail, password);
        if (signedIn.emailVerified) {
          onClose();
        } else {
          setInfoMsg(
            '로그인이 완료되었습니다. 클라우드 동기화를 위해 이메일 인증을 완료해 주세요.'
          );
        }
      } else {
        await signUpWithEmail(trimmedEmail, password, displayName);
        setInfoMsg(
          `${trimmedEmail} 주소로 인증 메일을 발송했습니다. 메일의 링크를 클릭한 뒤 아래 [인증 완료 확인]을 눌러주세요.`
        );
      }
      setPassword('');
      setPasswordConfirm('');
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await resendVerificationEmail();
      setInfoMsg(
        '인증 메일을 다시 보냈습니다. 네이버·다음 등 메일함(스팸함 포함)을 확인해 주세요.'
      );
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    resetFeedback();
    setBusy(true);
    try {
      const verified = await refreshVerificationStatus();
      if (verified) {
        setInfoMsg('이메일 인증이 확인되었습니다! 클라우드 동기화가 시작됩니다.');
      } else {
        setErrorMsg(
          '아직 이메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 먼저 클릭해 주세요.'
        );
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    resetFeedback();
    setBusy(true);
    try {
      await signOutUser();
      setShowDeleteConfirm(false);
      onClose();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    resetFeedback();
    if (!deleteAck) {
      setErrorMsg('회원탈퇴 및 데이터 영구 삭제 안내에 동의해 주세요.');
      return;
    }
    if (isEmailPasswordUser && !deletePassword) {
      setErrorMsg('본인 확인을 위해 현재 비밀번호를 입력해 주세요.');
      return;
    }

    setBusy(true);
    try {
      await deleteAccount(deletePassword || undefined);
      setShowDeleteConfirm(false);
      setDeletePassword('');
      setDeleteAck(false);
      onAccountDeleted();
      onClose();
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-account-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2
              id="auth-account-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              {user ? '내 계정 · 데이터 관리' : 'ZIPFIT 집핏 로그인'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {user
                ? '찜한 단지·비교함·임장 메모가 계정에 안전하게 동기화됩니다.'
                : 'Google 또는 네이버·다음 등 모든 이메일로 로그인할 수 있습니다.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2 leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {!user ? (
            <>
              {/* Google Continue Button */}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleLogin()}
                className="w-full h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <GoogleMark />
                )}
                <span>Google로 계속하기</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
                <span className="px-3 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  또는 모든 이메일로 계속하기
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-700" />
              </div>

              {/* Email Login / Sign-up Tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    resetFeedback();
                  }}
                  className={`py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'login'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  이메일 로그인
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    resetFeedback();
                  }}
                  className={`py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    authTab === 'signup'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  이메일 회원가입
                </button>
              </div>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
                {authTab === 'signup' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      닉네임 (선택)
                    </span>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        maxLength={40}
                        placeholder="예: 집핏유저"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                      />
                    </div>
                  </label>
                )}

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    이메일 주소 (네이버·다음·구글 등 모두 가능)
                  </span>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@naver.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                    />
                  </div>
                </label>

                {authTab !== 'reset' && (
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      비밀번호 (6자 이상)
                    </span>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete={
                          authTab === 'signup'
                            ? 'new-password'
                            : 'current-password'
                        }
                        placeholder="비밀번호 입력"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                      />
                    </div>
                  </label>
                )}

                {authTab === 'signup' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        비밀번호 확인
                      </span>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          required
                          minLength={6}
                          autoComplete="new-password"
                          placeholder="비밀번호 다시 입력"
                          value={passwordConfirm}
                          onChange={(e) => setPasswordConfirm(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 dark:focus:border-blue-400"
                        />
                      </div>
                    </label>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2">
                      <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={agreedPrivacy}
                          onChange={(e) => setAgreedPrivacy(e.target.checked)}
                          className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span>
                          <strong>[필수]</strong> 개인정보 처리방침에 동의합니다.
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={onOpenPrivacyPolicy}
                        className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                      >
                        전문 보기
                      </button>
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {authTab === 'login'
                      ? '이메일로 로그인'
                      : authTab === 'signup'
                      ? '이메일로 회원가입'
                      : '비밀번호 재설정 메일 보내기'}
                  </span>
                </button>
              </form>

              <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab(authTab === 'reset' ? 'login' : 'reset');
                    resetFeedback();
                  }}
                  className="hover:text-slate-800 dark:hover:text-slate-200 underline-offset-2 hover:underline cursor-pointer"
                >
                  {authTab === 'reset'
                    ? '이메일 로그인으로 돌아가기'
                    : '비밀번호를 잊으셨나요?'}
                </button>
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  개인정보 처리방침
                </button>
              </div>
            </>
          ) : (
            /* Signed-in Account View */
            <>
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center gap-3">
                  {user.photoURL && user.photoURL.startsWith('https://') ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || '프로필'}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-blue-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'U')
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {user.displayName || 'ZIPFIT 회원'}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        {isGoogleUser ? 'Google 계정' : '이메일 계정'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user.email}
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 font-semibold">
                    <Cloud
                      className={`w-4 h-4 ${
                        user.emailVerified
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-500'
                      }`}
                    />
                    <span
                      className={
                        user.emailVerified
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }
                    >
                      {!user.emailVerified
                        ? '이메일 인증 대기중 (기기 저장만 사용중)'
                        : syncStatus === 'syncing'
                        ? '클라우드 동기화 중...'
                        : syncStatus === 'error'
                        ? '동기화 일시 오류'
                        : '클라우드 동기화 활성화됨'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Email verification prompt for newly registered Email/Password users */}
              {!user.emailVerified && (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 space-y-2.5">
                  <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    이메일 인증을 완료하면 여러 기기에서 데이터가 동기화됩니다
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    <strong>{user.email}</strong> 메일함(스팸함 포함)에서 ZIPFIT 인증 링크를 클릭한 뒤 아래 확인 버튼을 눌러주세요.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCheckVerification()}
                      className="flex-1 py-1.5 px-2.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      인증 완료 확인
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResendVerification()}
                      className="py-1.5 px-2.5 text-xs font-semibold bg-white dark:bg-slate-800 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 rounded-lg hover:bg-amber-100/60 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
                    >
                      메일 재발송
                    </button>
                  </div>
                </div>
              )}

              {/* Policy & Sign out buttons */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onOpenPrivacyPolicy}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  개인정보 처리방침
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSignOut()}
                  className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LogOut className="w-4 h-4 text-slate-500" />
                  로그아웃
                </button>
              </div>

              {/* Account Deletion Section */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(true);
                      resetFeedback();
                    }}
                    className="w-full py-2.5 px-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/30 hover:bg-rose-100/70 dark:hover:bg-rose-950/60 text-xs font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    회원탈퇴 (계정 및 저장 데이터 즉시 삭제)
                  </button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 space-y-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                          정말 회원탈퇴 하시겠습니까?
                        </div>
                        <p className="text-[11px] text-rose-800/90 dark:text-rose-300/90 leading-relaxed">
                          계정 정보와 클라우드에 저장된 찜 단지, 비교 후보, 임장 메모, 예산 설정이 즉시 영구 삭제되며 복구할 수 없습니다.
                        </p>
                      </div>
                    </div>

                    {isEmailPasswordUser && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-rose-900 dark:text-rose-200">
                          본인 확인 비밀번호 입력
                        </span>
                        <input
                          type="password"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="현재 비밀번호 입력"
                          className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-600"
                        />
                      </label>
                    )}

                    <label className="flex items-start gap-2 text-[11px] text-rose-900 dark:text-rose-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deleteAck}
                        onChange={(e) => setDeleteAck(e.target.checked)}
                        className="mt-0.5 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
                      />
                      <span>
                        모든 계정 및 저장 데이터가 영구 삭제됨을 이해했으며 탈퇴에 동의합니다.
                      </span>
                    </label>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setShowDeleteConfirm(false);
                          setDeletePassword('');
                          setDeleteAck(false);
                          resetFeedback();
                        }}
                        className="flex-1 py-2 text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteAccount()}
                        className="flex-1 py-2 text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        회원탈퇴 완료
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
