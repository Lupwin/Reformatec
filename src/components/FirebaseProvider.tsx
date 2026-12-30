import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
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

import {
  type AdminRole,
  getRolePermissions,
  isValidAdminRole,
  type RolePermissions,
} from '../services/teamStore';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  userRole: AdminRole | null;
  permissions: RolePermissions;
  adminCheckLoading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  registerWithEmail: (email: string, password: string) => Promise<boolean>;
  sendResetPassword: (email: string) => Promise<boolean>;
  resendVerificationEmail: () => Promise<boolean>;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function mapEmailAuthError(code?: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'El correo electrónico no tiene un formato válido.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Correo o contraseña incorrectos.';
    case 'auth/email-already-in-use':
      return 'Ya existe una cuenta con ese correo electrónico. Prueba a iniciar sesión o restablecer tu contraseña.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'auth/too-many-requests':
      return 'Demasiados intentos en poco tiempo. Espera unos minutos antes de volver a probar.';
    case 'auth/operation-not-allowed':
      return 'El acceso con correo y contraseña aún no está habilitado en Firebase Console → Authentication → Sign-in method.';
    case 'auth/network-request-failed':
      return 'Error de conexión. Revisa tu red e inténtalo de nuevo.';
    default:
      return `No se pudo completar el acceso${code ? ` (${code})` : ''}. Inténtalo de nuevo.`;
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userRole, setUserRole] = useState<AdminRole | null>(null);
  const [adminCheckLoading, setAdminCheckLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);

      if (!nextUser) {
        setUserRole(null);
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      if (
        nextUser.emailVerified &&
        nextUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
      ) {
        setUserRole('superadmin');
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setUserRole(null);
        setAdminCheckLoading(false);
        setAuthReady(true);
        return;
      }

      setAdminCheckLoading(true);
      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        if (adminSnap.exists()) {
          const d = adminSnap.data();
          const active = d?.active !== false;
          const rawRole = d?.role;
          setUserRole(active && isValidAdminRole(rawRole) ? rawRole : null);
        } else {
          setUserRole(null);
        }
      } catch (err) {
        setUserRole(null);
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

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      setAuthError(mapEmailAuthError(code));
      return false;
    }
  }, []);

  const registerWithEmail = useCallback(
    async (email: string, password: string): Promise<boolean> => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user);
        return true;
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        setAuthError(mapEmailAuthError(code));
        return false;
      }
    },
    [],
  );

  const sendResetPassword = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      setAuthError(mapEmailAuthError(code));
      return false;
    }
  }, []);

  const resendVerificationEmail = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    if (!auth.currentUser) return false;
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      setAuthError(mapEmailAuthError(code));
      return false;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    await signOut(auth);
  }, []);

  const isAdmin = userRole !== null;
  const permissions = useMemo(() => getRolePermissions(userRole), [userRole]);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      isAdmin,
      userRole,
      permissions,
      adminCheckLoading,
      authError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendResetPassword,
      resendVerificationEmail,
      signOutUser,
    }),
    [
      user,
      authReady,
      isAdmin,
      userRole,
      permissions,
      adminCheckLoading,
      authError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      sendResetPassword,
      resendVerificationEmail,
      signOutUser,
    ],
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
