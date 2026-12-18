/**
 * Public Firebase Web SDK configuration for the FARMO HUB project ("farmohub").
 * These values are strictly public browser identifiers (NOT private secrets).
 * Environment variables (NEXT_PUBLIC_FIREBASE_*) override these defaults when provided.
 */
export const DEFAULT_PUBLIC_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDVyR0it4qZpt1LWlRBUWgCebxzx1xNY_Y',
  authDomain: 'farmohub.firebaseapp.com',
  projectId: 'farmohub',
  storageBucket: 'farmohub.firebasestorage.app',
  messagingSenderId: '1090584633195',
  appId: '1:1090584633195:web:fc167e6b2e37218de5b62e',
  measurementId: 'G-MDFX7PTQ9Y',
  databaseId: '(default)',
} as const;
