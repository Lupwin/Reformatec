import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  adminCheckLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setIsAdmin(false);
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ) {
        setIsAdmin(true);
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setIsAdmin(false);
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      setAdminCheckLoading(true);
      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdmin(adminSnap.exists() && adminSnap.data()?.role === 'admin');
      } catch (err) {
        setIsAdmin(false);
        try {
          handleFirestoreError(err, OperationType.GET, `admins/${nextUser.uid}`);
        } catch {
          // Non-admin check failure should not crash the public site
        }
      } finally {
        setAdminCheckLoading(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'El navegador bloqueó la ventana de inicio de sesión. Permite las ventanas emergentes e inténtalo de nuevo.',
        );
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${host || 'actual'}) no está autorizado en Firebase Authentication. Añádelo en Firebase Console → Authentication → Settings → Authorized domains.`,
        );
        return;
      }
      if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'El acceso con Google no está habilitado en Firebase Console → Authentication → Sign-in method.',
        );
        return;
      }
      if (code === 'auth/network-request-failed') {
        setAuthError(
          'Error de red al conectar con Google/Firebase. Comprueba tu conexión o bloqueadores de anuncios.',
        );
        return;
      }
      console.error('Google Sign-In error:', code || err);
      setAuthError(
        `No se pudo iniciar sesión con Google${code ? ` (${code})` : ''}. Vuelve a intentarlo.`,
      );
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      adminCheckLoading,
      authError,
      signInWithGoogle,
      signOutUser,
    }),
    [user, authReady, isAdmin, adminCheckLoading, authError, signInWithGoogle, signOutUser],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used within FirebaseProvider');
  }
  return ctx;
}
