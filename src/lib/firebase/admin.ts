import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type App,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import {
  cleanEnvValue,
  getValidDatabaseId,
  isValidFirebaseProjectId,
  isValidPemPrivateKey,
} from '@/lib/env';
import { DEFAULT_PUBLIC_FIREBASE_CONFIG } from '@/lib/firebase/config';

if (typeof window !== 'undefined') {
  throw new Error('Firebase Admin SDK dilarang diakses dari lingkungan browser.');
}

function getNormalizedPrivateKey(): string | undefined {
  const raw = cleanEnvValue(process.env.FIREBASE_ADMIN_PRIVATE_KEY, 'FIREBASE_ADMIN_PRIVATE_KEY');
  if (!raw || !isValidPemPrivateKey(raw)) return undefined;
  return raw.replace(/\\n/g, '\n');
}

export function getFirebaseAdminStatus(): {
  configured: boolean;
  mode: 'service_account_env' | 'adc_project_id' | 'unconfigured';
  projectId: string | null;
  databaseId: string;
  missingKeys: string[];
} {
  const adminProjectId = cleanEnvValue(
    process.env.FIREBASE_ADMIN_PROJECT_ID,
    'FIREBASE_ADMIN_PROJECT_ID'
  );
  const publicProjectId = cleanEnvValue(
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID'
  );
  const candidateProjectId = isValidFirebaseProjectId(adminProjectId)
    ? adminProjectId
    : isValidFirebaseProjectId(publicProjectId)
      ? publicProjectId
      : DEFAULT_PUBLIC_FIREBASE_CONFIG.projectId;

  const rawClientEmail = cleanEnvValue(
    process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
    'FIREBASE_ADMIN_CLIENT_EMAIL'
  );
  const clientEmail = rawClientEmail.includes('@') ? rawClientEmail : undefined;
  const privateKey = getNormalizedPrivateKey();

  const databaseId =
    process.env.FIREBASE_ADMIN_DATABASE_ID
      ? getValidDatabaseId(process.env.FIREBASE_ADMIN_DATABASE_ID, 'FIREBASE_ADMIN_DATABASE_ID')
      : getValidDatabaseId(
          process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID,
          'NEXT_PUBLIC_FIREBASE_DATABASE_ID'
        );

  const missingKeys: string[] = [];
  if (!candidateProjectId) missingKeys.push('FIREBASE_ADMIN_PROJECT_ID');
  if (!clientEmail) missingKeys.push('FIREBASE_ADMIN_CLIENT_EMAIL');
  if (!privateKey) missingKeys.push('FIREBASE_ADMIN_PRIVATE_KEY');

  if (candidateProjectId && clientEmail && privateKey) {
    return {
      configured: true,
      mode: 'service_account_env',
      projectId: candidateProjectId,
      databaseId,
      missingKeys: [],
    };
  }

  return {
    configured: false,
    mode: 'unconfigured',
    projectId: candidateProjectId,
    databaseId,
    missingKeys,
  };
}

function getAdminApp(): App {
  if (getApps().length > 0) {
    return getApp();
  }

  const status = getFirebaseAdminStatus();
  if (!status.configured || !status.projectId) {
    throw new Error(
      `Firebase Admin SDK belum dikonfigurasi (${status.missingKeys.join(', ')}). Isi kredensial Service Account Firebase Anda di panel Secrets / environment server.`
    );
  }

  return initializeApp({
    credential: cert({
      projectId: status.projectId,
      clientEmail: cleanEnvValue(
        process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
        'FIREBASE_ADMIN_CLIENT_EMAIL'
      ),
      privateKey: getNormalizedPrivateKey()!,
    }),
    projectId: status.projectId,
  });
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export function getAdminDb(): Firestore {
  const app = getAdminApp();
  const { databaseId } = getFirebaseAdminStatus();
  if (databaseId && databaseId !== '(default)') {
    return getFirestore(app, databaseId);
  }
  return getFirestore(app);
}
