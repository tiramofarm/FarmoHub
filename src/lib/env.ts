import { DEFAULT_PUBLIC_FIREBASE_CONFIG } from '@/lib/firebase/config';

export interface PublicFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  databaseId: string;
}

/**
 * Cleans environment values and rejects unconfigured placeholder values
 * (e.g. when a hosting environment injects the variable name itself or "MY_...").
 */
export function cleanEnvValue(raw: string | undefined, varName?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (varName && trimmed.toUpperCase() === varName.toUpperCase()) return '';
  if (/^MY_[A-Z0-9_]+$/.test(trimmed)) return '';
  if (/^<.*>$/.test(trimmed)) return '';
  return trimmed;
}

export function isValidFirebaseApiKey(value: string): boolean {
  const cleaned = cleanEnvValue(value, 'NEXT_PUBLIC_FIREBASE_API_KEY');
  return cleaned.length >= 20 && !cleaned.includes(' ') && !cleaned.includes('FIREBASE_API_KEY');
}

export function isValidFirebaseAuthDomain(value: string): boolean {
  const cleaned = cleanEnvValue(value, 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  return cleaned.includes('.') && !cleaned.includes(' ');
}

export function isValidFirebaseProjectId(value: string, varName?: string): boolean {
  const cleaned = cleanEnvValue(value, varName);
  return /^[a-z0-9-]{4,64}$/.test(cleaned);
}

export function isValidFirebaseAppId(value: string): boolean {
  const cleaned = cleanEnvValue(value, 'NEXT_PUBLIC_FIREBASE_APP_ID');
  return cleaned.includes(':') && cleaned.length >= 10;
}

export function isValidPemPrivateKey(value: string | undefined): boolean {
  const cleaned = cleanEnvValue(value, 'FIREBASE_ADMIN_PRIVATE_KEY');
  return cleaned.includes('BEGIN PRIVATE KEY') && cleaned.includes('END PRIVATE KEY');
}

export function getValidDatabaseId(raw: string | undefined, varName?: string): string {
  const cleaned = cleanEnvValue(raw, varName);
  if (!cleaned || cleaned === '(default)') return '(default)';
  if (!/^[a-z0-9()-]{2,64}$/.test(cleaned)) return '(default)';
  return cleaned;
}

export function getValidEmailEnv(
  raw: string | undefined,
  varName: string,
  fallback: string
): string {
  const cleaned = cleanEnvValue(raw, varName).toLowerCase();
  if (cleaned && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    return cleaned;
  }
  return fallback;
}

export function getValidTimezoneEnv(raw: string | undefined): string {
  const cleaned = cleanEnvValue(raw, 'NEXT_PUBLIC_APP_TIMEZONE');
  if (cleaned && cleaned.includes('/')) {
    return cleaned;
  }
  return 'Asia/Jakarta';
}

export function resolvePublicFirebaseConfig(env: Record<string, string | undefined>): {
  config: PublicFirebaseConfig;
  configured: boolean;
  missingKeys: string[];
} {
  const apiKey =
    cleanEnvValue(env.NEXT_PUBLIC_FIREBASE_API_KEY, 'NEXT_PUBLIC_FIREBASE_API_KEY') ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.apiKey;
  const authDomain =
    cleanEnvValue(env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, 'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN') ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.authDomain;
  const projectId =
    cleanEnvValue(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID') ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.projectId;
  const storageBucket =
    cleanEnvValue(
      env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      'NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'
    ) || DEFAULT_PUBLIC_FIREBASE_CONFIG.storageBucket;
  const messagingSenderId =
    cleanEnvValue(
      env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'
    ) || DEFAULT_PUBLIC_FIREBASE_CONFIG.messagingSenderId;
  const appId =
    cleanEnvValue(env.NEXT_PUBLIC_FIREBASE_APP_ID, 'NEXT_PUBLIC_FIREBASE_APP_ID') ||
    DEFAULT_PUBLIC_FIREBASE_CONFIG.appId;
  const measurementId =
    cleanEnvValue(
      env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
      'NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID'
    ) || DEFAULT_PUBLIC_FIREBASE_CONFIG.measurementId;
  const databaseId = getValidDatabaseId(
    env.NEXT_PUBLIC_FIREBASE_DATABASE_ID || DEFAULT_PUBLIC_FIREBASE_CONFIG.databaseId,
    'NEXT_PUBLIC_FIREBASE_DATABASE_ID'
  );

  const missingKeys: string[] = [];
  if (!isValidFirebaseApiKey(apiKey)) missingKeys.push('NEXT_PUBLIC_FIREBASE_API_KEY');
  if (!isValidFirebaseAuthDomain(authDomain)) missingKeys.push('NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN');
  if (!isValidFirebaseProjectId(projectId, 'NEXT_PUBLIC_FIREBASE_PROJECT_ID')) {
    missingKeys.push('NEXT_PUBLIC_FIREBASE_PROJECT_ID');
  }
  if (!isValidFirebaseAppId(appId)) missingKeys.push('NEXT_PUBLIC_FIREBASE_APP_ID');

  return {
    config: {
      apiKey,
      authDomain,
      projectId,
      storageBucket,
      messagingSenderId,
      appId,
      measurementId,
      databaseId,
    },
    configured: missingKeys.length === 0,
    missingKeys,
  };
}
