import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth, googleProvider} from '../firebase';
import {deleteAllUserCloudData} from '../services/userCloudSync';

export interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isGoogleUser: boolean;
  isEmailPasswordUser: boolean;
  signInWithGoogle: () => Promise<User>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  signUpWithEmail: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<User>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
  deleteAccount: (passwordForReauth?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as {code?: unknown}).code)
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return '올바른 이메일 주소 형식을 입력해 주세요.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return '이메일 또는 비밀번호가 올바르지 않습니다.';
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일 주소입니다. 로그인 탭에서 로그인해 주세요.';
    case 'auth/weak-password':
      return '비밀번호는 6자 이상으로 입력해 주세요.';
    case 'auth/too-many-requests':
      return '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.';
    case 'auth/popup-closed-by-user':
      return '로그인 창이 닫혔습니다. 다시 시도해 주세요.';
    case 'auth/popup-blocked':
      return '브라우저에서 팝업이 차단되었습니다. 팝업 허용 후 다시 시도해 주세요.';
    case 'auth/account-exists-with-different-credential':
      return '같은 이메일이 다른 로그인 방식으로 이미 등록되어 있습니다.';
    case 'auth/operation-not-allowed':
      return 'Firebase 콘솔에서 [이메일/비밀번호] 로그인 방식이 아직 활성화되지 않았습니다. Firebase 콘솔 → Authentication → Sign-in method에서 이메일/비밀번호를 켜주세요.';
    case 'auth/requires-recent-login':
      return '보안을 위해 최근 로그인 확인이 필요합니다. 아래에서 비밀번호를 입력하거나 Google 재인증 후 다시 진행해 주세요.';
    case 'auth/network-request-failed':
      return '네트워크 연결이 불안정합니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.';
    default:
      return error instanceof Error && error.message
        ? `인증 처리 중 오류가 발생했습니다. (${code || 'unknown'})`
        : '인증 처리 중 알 수 없는 오류가 발생했습니다.';
  }
}

export function AuthProvider({children}: {children: ReactNode}) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [, setRevision] = useState(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isGoogleUser = Boolean(
    user?.providerData.some((p) => p.providerId === 'google.com')
  );
  const isEmailPasswordUser = Boolean(
    user?.providerData.some((p) => p.providerId === 'password')
  );

  const signInWithGoogle = useCallback(async () => {
    const credential = await signInWithPopup(auth, googleProvider);
    return credential.user;
  }, []);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      return credential.user;
    },
    []
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName?: string) => {
      const credential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const trimmedName = displayName?.trim();
      if (trimmedName) {
        await updateProfile(credential.user, {
          displayName: trimmedName.slice(0, 80),
        });
      }
      try {
        await sendEmailVerification(credential.user);
      } catch {
        // Non-blocking: user can still trigger resend inside account modal
      }
      setRevision((n) => n + 1);
      return credential.user;
    },
    []
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) throw new Error('로그인된 계정이 없습니다.');
    await sendEmailVerification(current);
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    await reload(current);
    await current.getIdToken(true);
    setUser(auth.currentUser);
    setRevision((n) => n + 1);
    return Boolean(auth.currentUser?.emailVerified);
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
  }, []);

  const deleteAccount = useCallback(async (passwordForReauth?: string) => {
    const current = auth.currentUser;
    if (!current) throw new Error('로그인된 계정이 없습니다.');

    const uid = current.uid;
    const isGoogle = current.providerData.some(
      (p) => p.providerId === 'google.com'
    );
    const isPassword = current.providerData.some(
      (p) => p.providerId === 'password'
    );

    // Re-authenticate before destructive Firestore cleanup so user data is never wiped if auth fails
    if (isPassword && passwordForReauth && current.email) {
      const cred = EmailAuthProvider.credential(
        current.email,
        passwordForReauth
      );
      await reauthenticateWithCredential(current, cred);
    } else if (isGoogle) {
      const lastSignInMs = current.metadata.lastSignInTime
        ? Date.parse(current.metadata.lastSignInTime)
        : 0;
      const isStaleSession =
        !Number.isFinite(lastSignInMs) ||
        Date.now() - lastSignInMs > 4 * 60 * 1000;
      if (isStaleSession) {
        await reauthenticateWithPopup(current, googleProvider);
      }
    }

    // Delete cloud Firestore data first while user is still authenticated
    try {
      await deleteAllUserCloudData(uid);
    } catch (err) {
      console.error('Failed to clean up Firestore data before deletion:', err);
      throw err;
    }

    // Delete Firebase Auth account; handle recent-login requirement gracefully
    try {
      await deleteUser(current);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as {code?: unknown}).code)
          : '';
      if (code === 'auth/requires-recent-login' && isGoogle) {
        await reauthenticateWithPopup(current, googleProvider);
        await deleteUser(current);
      } else {
        throw err;
      }
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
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
    }),
    [
      user,
      authReady,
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
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
