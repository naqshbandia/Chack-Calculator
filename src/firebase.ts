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
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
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

function createFirestoreDb(targetApp: FirebaseApp, databaseId?: string): Firestore {
  const settings = {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  };
  try {
    return databaseId
      ? initializeFirestore(targetApp, settings, databaseId)
      : initializeFirestore(targetApp, settings);
  } catch {
    // Fallback if Firestore was already initialized (e.g. HMR or restricted IndexedDB context)
    try {
      const minimalSettings = {
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      };
      return databaseId
        ? initializeFirestore(targetApp, minimalSettings, databaseId)
        : initializeFirestore(targetApp, minimalSettings);
    } catch {
      return databaseId
        ? getFirestore(targetApp, databaseId)
        : getFirestore(targetApp);
    }
  }
}

let activeConfig: FirebaseAppletConfig = fallbackFirebaseConfig as FirebaseAppletConfig;

export let app: FirebaseApp =
  getApps().length > 0 ? getApp() : initializeApp(activeConfig);
export let db: Firestore = createFirestoreDb(app, activeConfig.firestoreDatabaseId);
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
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller
    ? window.setTimeout(() => controller.abort(), 3000)
    : null;
  try {
    const res = await fetch('./firebase-applet-config.json', {
      cache: 'no-store',
      credentials: 'same-origin',
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<FirebaseAppletConfig>;
      if (json && json.apiKey && json.projectId && json.appId) {
        return json as FirebaseAppletConfig;
      }
    }
  } catch {
    // Fallback to bundled config when offline, timed out, or during non-HTTP contexts
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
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
      db = createFirestoreDb(app, activeConfig.firestoreDatabaseId);
      auth = getAuth(app);
    }

    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Ignore environments restricting indexedDB/localStorage persistence
    }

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
