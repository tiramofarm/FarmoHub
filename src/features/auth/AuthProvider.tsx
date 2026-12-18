'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  getClientFirebase,
  hydrateClientFirebaseConfig,
  isFirebaseClientConfigured,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
} from '@/lib/firebase/client';
import type { PublicFirebaseConfig } from '@/lib/env';
import { useTheme } from './ThemeProvider';
import type { SessionPayload } from '@/types/domain';

interface HealthStatus {
  clientConfigured: boolean;
  adminConfigured: boolean;
  adminMode: string;
  databaseId: string;
  projectConnected: boolean;
  missingClientKeys: string[];
  missingAdminKeys: string[];
  bootstrapEmailHint: string;
  version: string;
}

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  idToken: string | null;
  session: SessionPayload | null;
  sessionError: string | null;
  health: HealthStatus | null;
  isSigningIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLoaded, setHealthLoaded] = useState(false);
  const [clientRevision, setClientRevision] = useState(0);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const { setPreference } = useTheme();

  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then((res) => res.json())
      .then((json) => {
        if (json?.ok && json.firebase) {
          const publicConfig = (json.firebase.publicConfig ?? null) as PublicFirebaseConfig | null;
          if (publicConfig && !isFirebaseClientConfigured) {
            const hydrated = hydrateClientFirebaseConfig(publicConfig);
            if (hydrated) {
              setClientRevision((prev) => prev + 1);
            }
          }
          setHealth({
            clientConfigured: Boolean(json.firebase.clientConfigured || isFirebaseClientConfigured),
            adminConfigured: Boolean(json.firebase.adminConfigured),
            adminMode: String(json.firebase.adminMode ?? 'unconfigured'),
            databaseId: String(json.firebase.databaseId ?? '(default)'),
            projectConnected: Boolean(json.firebase.projectConnected),
            missingClientKeys: Array.isArray(json.firebase.missingClientKeys)
              ? json.firebase.missingClientKeys.map(String)
              : [],
            missingAdminKeys: Array.isArray(json.firebase.missingAdminKeys)
              ? json.firebase.missingAdminKeys.map(String)
              : [],
            bootstrapEmailHint: String(json.bootstrapEmailHint ?? 'tiramofarm@gmail.com'),
            version: String(json.version ?? '1.0.0'),
          });
        }
      })
      .catch(() => {
        // Ignore transient health check failure
      })
      .finally(() => {
        setHealthLoaded(true);
      });
  }, []);

  const syncServerSession = useCallback(
    async (user: User) => {
      try {
        setSessionError(null);
        const token = await user.getIdToken();
        setIdToken(token);

        const res = await fetch('/api/auth/session', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const json = await res.json();

        if (!res.ok || !json?.ok) {
          setSession(null);
          setSessionError(
            json?.message || 'Gagal memverifikasi sesi dengan server FARMO HUB.'
          );
          return;
        }

        const payload = json.data as SessionPayload;
        setSession(payload);
        if (payload.user?.themePreference) {
          setPreference(payload.user.themePreference);
        }
      } catch (err) {
        setSession(null);
        setSessionError(
          err instanceof Error
            ? err.message
            : 'Tidak dapat menghubungi server autentikasi.'
        );
      }
    },
    [setPreference]
  );

  useEffect(() => {
    if (!healthLoaded && !isFirebaseClientConfigured) {
      return;
    }

    const { auth } = getClientFirebase();
    if (!auth) {
      setAuthReady(true);
      return;
    }

    testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncServerSession(user);
      } else {
        setIdToken(null);
        setSession(null);
        setSessionError(null);
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, [healthLoaded, clientRevision, syncServerSession]);

  const signInWithGoogle = useCallback(async () => {
    setIsSigningIn(true);
    setSessionError(null);
    try {
      const result = await signInWithGooglePopup();
      if (result.user) {
        await syncServerSession(result.user);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Login Google dibatalkan atau gagal. Pastikan pop-up browser diizinkan.';
      setSessionError(msg);
      throw err;
    } finally {
      setIsSigningIn(false);
    }
  }, [syncServerSession]);

  const signOut = useCallback(async () => {
    await signOutFirebase();
    setFirebaseUser(null);
    setIdToken(null);
    setSession(null);
    setSessionError(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (firebaseUser) {
      await syncServerSession(firebaseUser);
    }
  }, [firebaseUser, syncServerSession]);

  const getFreshToken = useCallback(async () => {
    if (!firebaseUser) return null;
    const token = await firebaseUser.getIdToken();
    setIdToken(token);
    return token;
  }, [firebaseUser]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        idToken,
        session,
        sessionError,
        health,
        isSigningIn,
        signInWithGoogle,
        signOut,
        refreshSession,
        getFreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
