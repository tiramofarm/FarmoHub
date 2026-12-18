'use client';

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import {
  resolvePublicFirebaseConfig,
  type PublicFirebaseConfig,
} from '@/lib/env';

const initialResolved = resolvePublicFirebaseConfig({
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  NEXT_PUBLIC_FIREBASE_DATABASE_ID: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID,
});

let runtimeConfig: PublicFirebaseConfig | null = initialResolved.configured
  ? initialResolved.config
  : null;

export let isFirebaseClientConfigured = initialResolved.configured;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let analyticsInitialized = false;

export function hydrateClientFirebaseConfig(config: PublicFirebaseConfig | null): boolean {
  if (!config) return isFirebaseClientConfigured;
  const resolved = resolvePublicFirebaseConfig({
    NEXT_PUBLIC_FIREBASE_API_KEY: config.apiKey,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: config.authDomain,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID: config.projectId,
    NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: config.storageBucket,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: config.messagingSenderId,
    NEXT_PUBLIC_FIREBASE_APP_ID: config.appId,
    NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID: config.measurementId,
    NEXT_PUBLIC_FIREBASE_DATABASE_ID: config.databaseId,
  });
  if (!resolved.configured) return false;

  runtimeConfig = resolved.config;
  isFirebaseClientConfigured = true;
  return true;
}

export function getClientFirebase(): {
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
} {
  if (!isFirebaseClientConfigured || !runtimeConfig) {
    return { app: null, auth: null, db: null };
  }
  if (!cachedApp) {
    cachedApp =
      getApps().length > 0
        ? getApp()
        : initializeApp({
            apiKey: runtimeConfig.apiKey,
            authDomain: runtimeConfig.authDomain,
            projectId: runtimeConfig.projectId,
            storageBucket: runtimeConfig.storageBucket,
            messagingSenderId: runtimeConfig.messagingSenderId,
            appId: runtimeConfig.appId,
            measurementId: runtimeConfig.measurementId,
          });
    cachedAuth = getAuth(cachedApp);
    cachedDb =
      runtimeConfig.databaseId && runtimeConfig.databaseId !== '(default)'
        ? getFirestore(cachedApp, runtimeConfig.databaseId)
        : getFirestore(cachedApp);

    // Initialize Firebase Analytics safely only in browser environments that support it
    if (typeof window !== 'undefined' && !analyticsInitialized && runtimeConfig.measurementId) {
      analyticsInitialized = true;
      const appInstance = cachedApp;
      import('firebase/analytics')
        .then(async ({ getAnalytics, isSupported }) => {
          if (await isSupported()) {
            getAnalytics(appInstance);
          }
        })
        .catch(() => {
          // Ignore analytics initialization errors (e.g. ad blockers / restricted iframes)
        });
    }
  }
  return { app: cachedApp, auth: cachedAuth, db: cachedDb };
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function translateFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : 'domain aplikasi';

  switch (code) {
    case 'auth/invalid-api-key':
    case 'auth/configuration-not-found':
      return 'Kunci konfigurasi Firebase Client belum valid. Periksa kembali nilai dari Firebase Console → Project Settings.';
    case 'auth/unauthorized-domain':
      return `Domain "${host}" belum didaftarkan di Firebase Console → Authentication → Settings → Authorized domains. Tambahkan domain ini terlebih dahulu lalu coba login kembali.`;
    case 'auth/operation-not-allowed':
      return 'Metode login Google belum diaktifkan di proyek Firebase Anda. Aktifkan di Firebase Console → Authentication → Sign-in method → Google.';
    case 'auth/popup-blocked':
      return 'Pop-up login Google diblokir oleh browser. Izinkan pop-up untuk situs ini atau buka pratinjau di tab browser baru.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Jendela login Google ditutup sebelum proses masuk selesai. Silakan klik tombol Masuk dengan Google kembali.';
    case 'auth/network-request-failed':
      return 'Gagal menghubungi server autentikasi Google/Firebase. Periksa koneksi internet Anda lalu coba lagi.';
    default:
      return error instanceof Error
        ? error.message
        : 'Login Google gagal. Pastikan konfigurasi Firebase aktif dan pop-up browser diizinkan.';
  }
}

export async function signInWithGooglePopup() {
  const { auth } = getClientFirebase();
  if (!auth) {
    throw new Error(
      'Konfigurasi Firebase Client belum lengkap.'
    );
  }
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (error) {
    throw new Error(translateFirebaseAuthError(error));
  }
}

export async function signOutFirebase() {
  const { auth } = getClientFirebase();
  if (!auth) return;
  await signOut(auth);
}

let connectionTested = false;

export async function testFirestoreConnection(): Promise<'connected' | 'offline' | 'unconfigured'> {
  if (typeof window === 'undefined') return 'unconfigured';
  const { db } = getClientFirebase();
  if (!db) return 'unconfigured';
  if (connectionTested) return 'connected';
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('offline')) {
      console.error('Firebase Client tidak dapat terhubung ke Firestore. Periksa konfigurasi proyek Anda.');
      return 'offline';
    }
    return 'connected';
  }
}
