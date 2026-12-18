import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  Auth,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  Firestore,
} from 'firebase/firestore';
import fallbackFirebaseConfig from '../firebase-applet-config.json';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

export const ADMIN_ALLOWED_EMAIL = 'mirakhel2023@gmail.com';

function createProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    login_hint: ADMIN_ALLOWED_EMAIL,
    prompt: 'select_account',
  });
  return provider;
}

let activeConfig: FirebaseAppletConfig = fallbackFirebaseConfig as FirebaseAppletConfig;

export let app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(activeConfig);
export let db: Firestore = activeConfig.firestoreDatabaseId
  ? getFirestore(app, activeConfig.firestoreDatabaseId)
  : getFirestore(app);
export let auth: Auth = getAuth(app);
export const googleProvider: GoogleAuthProvider = createProvider();

export function getFirebaseProjectId(): string {
  return activeConfig.projectId;
}

let initPromise: Promise<FirebaseAppletConfig> | null = null;

async function fetchRuntimeConfig(): Promise<FirebaseAppletConfig> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return activeConfig;
  }
  try {
    const res = await fetch('./firebase-applet-config.json', {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<FirebaseAppletConfig>;
      if (json && json.apiKey && json.projectId && json.appId) {
        return json as FirebaseAppletConfig;
      }
    }
  } catch {
    // Fallback to bundled config when offline or during non-HTTP contexts
  }
  return activeConfig;
}

export async function initFirebase(): Promise<FirebaseAppletConfig> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const loadedConfig = await fetchRuntimeConfig();
    const configChanged =
      loadedConfig.projectId !== activeConfig.projectId ||
      loadedConfig.appId !== activeConfig.appId ||
      loadedConfig.firestoreDatabaseId !== activeConfig.firestoreDatabaseId;

    activeConfig = loadedConfig;

    if (configChanged) {
      app = initializeApp(activeConfig, `dynamic-${activeConfig.projectId}`);
      db = activeConfig.firestoreDatabaseId
        ? getFirestore(app, activeConfig.firestoreDatabaseId)
        : getFirestore(app);
      auth = getAuth(app);
    }

    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Ignore environments restricting indexedDB/localStorage persistence
    }

    void testConnection();
    return activeConfig;
  })();

  return initPromise;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
