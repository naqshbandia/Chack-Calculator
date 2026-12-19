import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import {
  browserLocalPersistence,
  getRedirectResult,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import { ADMIN_ALLOWED_EMAIL, auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { CloudRegistrationStatus, RegisteredUser, RuntimePlatform } from '../types';
import { cleanDigits, generateSecureLicenseCode } from '../utils/calculator';

export const ADMIN_EMAIL = ADMIN_ALLOWED_EMAIL;
const REMOTE_BLACKLIST_CACHE_KEY = 'remote_admin_blacklist';

export function isAuthorizedAdminUser(user: User | null): boolean {
  if (!user || !user.email || user.emailVerified !== true) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'WEB';
  const win = window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } };
  if (win.Capacitor?.isNativePlatform?.()) return 'APK';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return isStandalone ? 'PWA' : 'WEB';
}

export function sanitizeRuleId(raw: string): string {
  return (raw || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getRegistrationDocId(phone: string, deviceId: string): string {
  const digits = cleanDigits(phone);
  const pPart = (digits.length >= 10 ? digits.slice(-10) : digits) || '00000';
  const dPart = sanitizeRuleId(deviceId) || '0000';
  return `reg_${pPart}_${dPart}`.slice(0, 120);
}

export function getLicenseDocId(phone: string, code: string): string {
  const digits = cleanDigits(phone);
  const pPart = (digits.length >= 10 ? digits.slice(-10) : digits) || '00000';
  const cPart = sanitizeRuleId(cleanDigits(code) || code).slice(0, 24);
  return `lic_${pPart}_${cPart}`.slice(0, 64);
}

export function buildBlacklistKeys(phone: string, deviceId?: string): string[] {
  const keys = new Set<string>();
  const digits = cleanDigits(phone);
  if (digits.length >= 5 && digits.length <= 40) {
    keys.add(digits);
  }
  if (digits.length >= 10) {
    keys.add(digits.slice(-10));
  }
  const cleanDev = sanitizeRuleId(deviceId || '');
  if (cleanDev.length >= 2 && cleanDev.length <= 40) {
    keys.add(cleanDev);
  }
  return Array.from(keys);
}

function formatTs(ts: unknown): { label: string; ms: number } {
  if (ts instanceof Timestamp) {
    const d = ts.toDate();
    return {
      label: d.toLocaleDateString('ur-PK') + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      ms: d.getTime(),
    };
  }
  return { label: new Date().toLocaleDateString('ur-PK'), ms: Date.now() };
}

// ==================== CUSTOMER REGISTRATION & TELEMETRY ====================

const PENDING_REG_SYNC_KEY = 'ah_pending_reg_sync';
const PENDING_UNLOCK_SYNC_KEY = 'ah_pending_unlock_sync';

interface PendingRegSync {
  name: string;
  phone: string;
  deviceId: string;
}

function savePendingSync(key: string, data: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function clearPendingSync(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export async function submitCustomerRegistrationToCloud(params: {
  name: string;
  phone: string;
  deviceId: string;
}): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    savePendingSync(PENDING_REG_SYNC_KEY, params);
    return;
  }
  const regId = getRegistrationDocId(params.phone, params.deviceId);
  const cleanDev = sanitizeRuleId(params.deviceId).slice(0, 32) || '0000';
  const safeName = params.name.trim().slice(0, 100) || 'Customer';
  const safePhone = params.phone.trim().slice(0, 25);
  const platform = detectRuntimePlatform();
  const path = `registrations/${regId}`;

  try {
    await setDoc(doc(db, 'registrations', regId), {
      id: regId,
      name: safeName,
      phone: safePhone,
      deviceId: cleanDev,
      status: 'pending',
      platform,
      attempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    clearPendingSync(PENDING_REG_SYNC_KEY);
  } catch (err) {
    // If doc already exists, rules allow refreshing non-blocked pending status without touching couponCode
    try {
      await updateDoc(doc(db, 'registrations', regId), {
        status: 'pending',
        platform,
        attempts: 0,
        updatedAt: serverTimestamp(),
      });
      clearPendingSync(PENDING_REG_SYNC_KEY);
    } catch {
      savePendingSync(PENDING_REG_SYNC_KEY, params);
      console.warn('Cloud registration sync queued for next online session:', path, err);
    }
  }
}

export interface LicenseVerificationResult {
  ok: boolean;
  reason?: 'offline' | 'invalid' | 'revoked' | 'device_mismatch' | 'error';
  message?: string;
  code?: string;
}

/**
 * Verifies an admin-issued permanent license code against Firestore /licenses/{licId}
 * and permanently binds it to this single device ID on first unlock.
 */
export async function verifyAndBindLicenseOnline(
  phone: string,
  enteredCode: string,
  deviceId: string
): Promise<LicenseVerificationResult> {
  const normalizedCode = cleanDigits(enteredCode) || (enteredCode || '').trim();
  if (!normalizedCode || normalizedCode.length < 4) {
    return {
      ok: false,
      reason: 'invalid',
      message: 'براہ کرم اپنا درست 6 ہندسوں کا لائسنس کوڈ درج کریں۔',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      reason: 'offline',
      message:
        'پہلی بار کوڈ تصدیق کرنے کے لیے انٹرنیٹ آن کریں؛ ایک بار ان لاک ہونے کے بعد ایپ زندگی بھر آف لائن چلے گی۔',
    };
  }

  const licId = getLicenseDocId(phone, normalizedCode);
  const cleanDev = sanitizeRuleId(deviceId).slice(0, 32) || '0000';
  const ref = doc(db, 'licenses', licId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return {
        ok: false,
        reason: 'invalid',
        message: 'غلط کوڈ یا موبائل نمبر! فیس ادا کر کے واٹس ایپ (03329106002) سے اپنا درست کوڈ حاصل کریں۔',
      };
    }

    const data = snap.data() as Record<string, unknown>;
    if (data.active !== true) {
      return {
        ok: false,
        reason: 'revoked',
        message: 'یہ کوڈ بلاک یا غیر فعال کر دیا گیا ہے۔ براہ کرم ایڈمن (03329106002) سے رابطہ کریں۔',
      };
    }

    const boundDeviceId = typeof data.boundDeviceId === 'string' ? data.boundDeviceId.trim() : '';
    if (boundDeviceId && boundDeviceId !== cleanDev) {
      return {
        ok: false,
        reason: 'device_mismatch',
        message:
          'یہ کوڈ پہلے ہی دوسرے موبائل پر استعمال ہو چکا ہے! اگر آپ نے نیا فون لیا ہے تو ایڈمن (03329106002) سے ڈیوائس ری سیٹ کروائیں۔',
      };
    }

    if (!boundDeviceId) {
      await updateDoc(ref, {
        boundDeviceId: cleanDev,
        updatedAt: serverTimestamp(),
      });
    }

    clearPendingSync(PENDING_UNLOCK_SYNC_KEY);
    clearPendingSync(PENDING_REG_SYNC_KEY);
    return { ok: true, code: normalizedCode };
  } catch (err) {
    console.warn('License verification failed:', err);
    return {
      ok: false,
      reason: 'error',
      message: 'تصدیق کے دوران نیٹ ورک مسئلہ پیش آیا۔ براہ کرم دوبارہ کوشش کریں۔',
    };
  }
}

export async function recordCustomerUnlockSuccess(
  _name: string,
  _phone: string,
  _deviceId: string,
  _enteredCode: string
): Promise<void> {
  clearPendingSync(PENDING_UNLOCK_SYNC_KEY);
  clearPendingSync(PENDING_REG_SYNC_KEY);
}

/**
 * Automatically retries any registration queued while offline.
 */
export async function flushPendingCloudSyncs(): Promise<void> {
  if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return;
  }

  try {
    const rawReg = localStorage.getItem(PENDING_REG_SYNC_KEY);
    if (rawReg) {
      const reg = JSON.parse(rawReg) as PendingRegSync;
      if (reg && reg.phone && reg.deviceId) {
        await submitCustomerRegistrationToCloud(reg);
      }
    }
  } catch {
    // keep offline-safe
  }
}

export async function recordCustomerFailedAttempt(
  name: string,
  phone: string,
  deviceId: string,
  attemptsCount: number
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const regId = getRegistrationDocId(phone, deviceId);
  const cleanDev = sanitizeRuleId(deviceId).slice(0, 32) || '0000';
  const platform = detectRuntimePlatform();
  const clampedAttempts = Math.max(1, Math.min(1000, Math.floor(attemptsCount)));
  const nextStatus: CloudRegistrationStatus = clampedAttempts >= 3 ? 'suspicious' : 'pending';

  try {
    await updateDoc(doc(db, 'registrations', regId), {
      attempts: clampedAttempts,
      status: nextStatus,
      platform,
      updatedAt: serverTimestamp(),
    });
  } catch {
    try {
      await setDoc(doc(db, 'registrations', regId), {
        id: regId,
        name: (name || 'کسٹمر').trim().slice(0, 100),
        phone: (phone || '00000').trim().slice(0, 25),
        deviceId: cleanDev,
        status: 'pending',
        platform,
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'registrations', regId), {
        attempts: clampedAttempts,
        status: nextStatus,
        platform,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore
    }
  }
}

// ==================== REMOTE BLACKLIST CHECK (SINGLE-DOC GET) ====================

export async function checkRemoteDeviceBlocked(phone: string, deviceId: string): Promise<boolean> {
  if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return false;
  }

  const keysToCheck = buildBlacklistKeys(phone, deviceId);
  if (keysToCheck.length === 0) return false;

  let foundBlocked = false;
  const blockedKeysFound: string[] = [];

  for (const key of keysToCheck) {
    try {
      const snap = await getDoc(doc(db, 'blacklist', key));
      if (snap.exists() && snap.data()?.blocked === true) {
        foundBlocked = true;
        blockedKeysFound.push(key);
      }
    } catch {
      // network error or offline - keep existing local cache untouched
      return false;
    }
  }

  // Synchronize remote cache accurately so unblocking also removes local remote cache entries
  try {
    const existingRaw = localStorage.getItem(REMOTE_BLACKLIST_CACHE_KEY);
    const existingList: string[] = existingRaw ? JSON.parse(existingRaw) : [];
    const cleaned = existingList.filter((item) => !keysToCheck.includes(item));
    const merged = Array.from(new Set([...blockedKeysFound, ...cleaned]));
    localStorage.setItem(REMOTE_BLACKLIST_CACHE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage quota
  }

  return foundBlocked;
}

// ==================== ADMIN AUTH & REALTIME MANAGEMENT ====================

function shouldFallbackToRedirect(code: string): boolean {
  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment' ||
    code === 'auth/internal-error' ||
    code === 'auth/web-storage-unsupported'
  ) {
    return true;
  }
  return false;
}

export const UNAUTHORIZED_DOMAIN_PREFIX = 'UNAUTHORIZED_DOMAIN:';

function formatUnauthorizedDomainMessage(): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  return `${UNAUTHORIZED_DOMAIN_PREFIX}${host}`;
}

export async function consumeAdminRedirectSignIn(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    if (!isAuthorizedAdminUser(result.user)) {
      await signOut(auth);
      throw new Error(`صرف مجاز ایڈمن اکاؤنٹ (${ADMIN_EMAIL}) سے سائن ان کریں۔`);
    }
    await ensureAdminProfileDoc(result.user);
    return result.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(formatUnauthorizedDomainMessage());
    }
    if (err instanceof Error && err.message.includes(ADMIN_EMAIL)) {
      throw err;
    }
    return null;
  }
}

export async function signInAdminWithGoogle(): Promise<User | null> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // ignore
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    const user = result.user;
    if (!isAuthorizedAdminUser(user)) {
      await signOut(auth);
      throw new Error(`صرف مجاز ایڈمن اکاؤنٹ (${ADMIN_EMAIL}) سے لاگ ان کریں۔`);
    }
    await ensureAdminProfileDoc(user);
    return user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (shouldFallbackToRedirect(code)) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(formatUnauthorizedDomainMessage());
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      // On Android Chrome / installed PWA, user or OS may close popup mid-flight; offer redirect fallback automatically
      const isAndroidOrStandalone =
        typeof window !== 'undefined' &&
        (/android/i.test(navigator.userAgent || '') ||
          window.matchMedia?.('(display-mode: standalone)').matches);
      if (isAndroidOrStandalone && code === 'auth/popup-closed-by-user') {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
      throw new Error('گوگل سائن ان ونڈو بند کر دی گئی۔ دوبارہ کوشش کریں۔');
    }
    throw new Error(err instanceof Error ? err.message : 'گوگل سائن ان میں خرابی۔');
  }
}

export async function signInAdminWithGoogleRedirect(): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // ignore
  }
  try {
    await signInWithRedirect(auth, googleProvider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(formatUnauthorizedDomainMessage());
    }
    throw new Error(err instanceof Error ? err.message : 'موبائل گوگل ری ڈائریکٹ لاگ ان میں خرابی۔');
  }
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

export async function ensureAdminProfileDoc(user: User): Promise<void> {
  if (!isAuthorizedAdminUser(user)) return;
  const path = `admins/${user.uid}`;
  try {
    const ref = doc(db, 'admins', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: user.email || ADMIN_EMAIL,
        displayName: (user.displayName || 'Qudrat Ullah Khan').slice(0, 100),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface RegistrationSnapshotEvents {
  added: RegisteredUser[];
  suspiciousEscalated: RegisteredUser[];
  isInitial: boolean;
}

function mapRegistrationDoc(id: string, data: Record<string, unknown>): RegisteredUser {
  const tsInfo = formatTs(data.updatedAt || data.createdAt);
  const phone = String(data.phone || '');
  const deviceId = String(data.deviceId || '');
  const status = (data.status as CloudRegistrationStatus) || 'pending';
  return {
    id,
    name: String(data.name || 'کسٹمر'),
    phone,
    deviceId,
    couponCode: data.couponCode ? String(data.couponCode) : '',
    registeredAt: tsInfo.label,
    updatedAtMs: tsInfo.ms,
    status,
    platform: (data.platform as RuntimePlatform) || 'WEB',
    attempts: Number(data.attempts) || 0,
    adminNote: data.adminNote ? String(data.adminNote) : undefined,
    isBlocked: status === 'blocked',
  };
}

export function subscribeAllRegistrations(
  onData: (users: RegisteredUser[], events: RegistrationSnapshotEvents) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'registrations';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(250));
  let isInitialSnapshot = true;

  return onSnapshot(
    q,
    (snapshot) => {
      const list: RegisteredUser[] = snapshot.docs.map((d) =>
        mapRegistrationDoc(d.id, d.data() as Record<string, unknown>)
      );

      const added: RegisteredUser[] = [];
      const suspiciousEscalated: RegisteredUser[] = [];

      if (!isInitialSnapshot) {
        snapshot.docChanges().forEach((change) => {
          const mapped = mapRegistrationDoc(
            change.doc.id,
            change.doc.data() as Record<string, unknown>
          );
          if (change.type === 'added') {
            added.push(mapped);
          } else if (
            change.type === 'modified' &&
            (mapped.status === 'suspicious' || (mapped.attempts || 0) >= 3)
          ) {
            suspiciousEscalated.push(mapped);
          }
        });
      }

      const events: RegistrationSnapshotEvents = {
        added,
        suspiciousEscalated,
        isInitial: isInitialSnapshot,
      };
      isInitialSnapshot = false;
      onData(list, events);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export interface CloudBlacklistRecord {
  key: string;
  blocked: boolean;
  updatedAtLabel: string;
}

export function subscribeCloudBlacklist(
  onData: (items: CloudBlacklistRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'blacklist';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: CloudBlacklistRecord[] = [];
      snapshot.docs.forEach((d) => {
        const data = d.data();
        if (data.blocked === true) {
          const tsInfo = formatTs(data.updatedAt);
          items.push({
            key: String(data.key || d.id),
            blocked: true,
            updatedAtLabel: tsInfo.label,
          });
        }
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function adminSetBlacklistKey(rawKey: string, shouldBlock: boolean): Promise<void> {
  const digits = cleanDigits(rawKey);
  const key = digits.length >= 5 ? digits : sanitizeRuleId(rawKey);
  if (!key || key.length < 2 || key.length > 40) {
    throw new Error('درست موبائل نمبر یا ڈیوائس آئی ڈی درج کریں۔');
  }

  const keys = digits.length >= 10 ? Array.from(new Set([digits, digits.slice(-10)])) : [key];

  for (const k of keys) {
    const path = `blacklist/${k}`;
    try {
      const ref = doc(db, 'blacklist', k);
      if (shouldBlock) {
        await setDoc(ref, {
          key: k,
          blocked: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(ref);
      }
    } catch (err) {
      handleFirestoreError(err, shouldBlock ? OperationType.WRITE : OperationType.DELETE, path);
    }
  }
}

export async function adminToggleUserAccess(
  user: RegisteredUser,
  shouldBlock: boolean
): Promise<void> {
  const regId = user.id || getRegistrationDocId(user.phone, user.deviceId);
  const keys = buildBlacklistKeys(user.phone, user.deviceId);

  // 1. Update blacklist documents for both phone and deviceId
  for (const k of keys) {
    const path = `blacklist/${k}`;
    try {
      const ref = doc(db, 'blacklist', k);
      if (shouldBlock) {
        await setDoc(ref, {
          key: k,
          blocked: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await deleteDoc(ref);
      }
    } catch (err) {
      handleFirestoreError(err, shouldBlock ? OperationType.WRITE : OperationType.DELETE, path);
    }
  }

  // 2. Update registration record status
  const regPath = `registrations/${regId}`;
  try {
    await updateDoc(doc(db, 'registrations', regId), {
      status: shouldBlock ? 'blocked' : 'verified',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // If registration doc didn't exist (legacy local user), create it as admin
    try {
      await setDoc(doc(db, 'registrations', regId), {
        id: regId,
        name: (user.name || 'کسٹمر').slice(0, 100),
        phone: (user.phone || '00000').slice(0, 25),
        deviceId: sanitizeRuleId(user.deviceId).slice(0, 32) || '0000',
        couponCode: (user.couponCode || '').slice(0, 32),
        status: shouldBlock ? 'blocked' : 'verified',
        platform: user.platform || 'WEB',
        attempts: user.attempts || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.WRITE, regPath);
    }
    void err;
  }

  // 3. Sync license active state when a license code exists
  if (user.couponCode && user.couponCode.trim()) {
    const licId = getLicenseDocId(user.phone, user.couponCode);
    const licRef = doc(db, 'licenses', licId);
    try {
      const snap = await getDoc(licRef);
      if (snap.exists()) {
        await updateDoc(licRef, {
          active: !shouldBlock,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // ignore missing legacy license doc
    }
  }
}

export async function adminResetLicenseDevice(user: RegisteredUser): Promise<void> {
  if (!user.couponCode || !user.couponCode.trim()) {
    throw new Error('اس کسٹمر کے لیے ابھی کوئی مستقل لائسنس کوڈ جاری نہیں ہوا۔');
  }
  const licId = getLicenseDocId(user.phone, user.couponCode);
  const path = `licenses/${licId}`;
  const licRef = doc(db, 'licenses', licId);
  try {
    const snap = await getDoc(licRef);
    if (snap.exists()) {
      await updateDoc(licRef, {
        boundDeviceId: '',
        active: user.status !== 'blocked',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(licRef, {
        id: licId,
        active: user.status !== 'blocked',
        boundDeviceId: '',
        regId: user.id || getRegistrationDocId(user.phone, user.deviceId),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminDeleteRegistration(
  regId: string,
  user?: { phone?: string; couponCode?: string }
): Promise<void> {
  const path = `registrations/${regId}`;
  try {
    await deleteDoc(doc(db, 'registrations', regId));
    if (user?.phone && user?.couponCode) {
      const licId = getLicenseDocId(user.phone, user.couponCode);
      try {
        await deleteDoc(doc(db, 'licenses', licId));
      } catch {
        // ignore missing license doc
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function adminSaveCustomerRegistration(params: {
  name?: string;
  phone: string;
  deviceId: string;
  couponCode?: string;
  existingRegId?: string;
}): Promise<{ regId: string; couponCode: string; isNew: boolean }> {
  const safePhone = params.phone.trim().slice(0, 25);
  const cleanDev = sanitizeRuleId(params.deviceId).slice(0, 32);
  if (safePhone.length < 5) {
    throw new Error('درست موبائل نمبر درج کریں (کم از کم 5 ہندسے)۔');
  }
  if (cleanDev.length < 2) {
    throw new Error('درست ڈیوائس آئی ڈی درج کریں (کم از کم 2 حروف/ہندسے)۔');
  }

  const safeName = (params.name || '').trim().slice(0, 100) || `کسٹمر (${safePhone})`;
  const providedCode = cleanDigits(params.couponCode || '') || (params.couponCode || '').trim();
  const code = (providedCode || generateSecureLicenseCode()).slice(0, 32);
  const regId = params.existingRegId || getRegistrationDocId(safePhone, cleanDev);
  const path = `registrations/${regId}`;
  const ref = doc(db, 'registrations', regId);
  const licId = getLicenseDocId(safePhone, code);
  const licRef = doc(db, 'licenses', licId);

  try {
    let isNew = true;
    let isBlocked = false;
    const snap = await getDoc(ref);
    if (snap.exists()) {
      isNew = false;
      const existingData = snap.data() as Record<string, unknown>;
      const currentStatus = String(existingData.status || 'pending');
      isBlocked = currentStatus === 'blocked';
      await updateDoc(ref, {
        name: safeName,
        phone: safePhone,
        deviceId: cleanDev,
        couponCode: code,
        status: isBlocked ? 'blocked' : 'verified',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: regId,
        name: safeName,
        phone: safePhone,
        deviceId: cleanDev,
        couponCode: code,
        status: 'verified',
        platform: detectRuntimePlatform(),
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Create or update zero-PII license document so customer can unlock & survive reinstalls
    const licSnap = await getDoc(licRef);
    if (licSnap.exists()) {
      await updateDoc(licRef, {
        active: !isBlocked,
        regId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(licRef, {
        id: licId,
        active: !isBlocked,
        boundDeviceId: '',
        regId,
        updatedAt: serverTimestamp(),
      });
    }

    return { regId, couponCode: code, isNew };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return { regId, couponCode: code, isNew: false };
  }
}

export interface ExtraCollectionAlert {
  id: string;
  collectionName: 'orders' | 'donations' | 'feedback';
  title: string;
  detail: string;
  phone?: string;
  createdAtLabel: string;
  createdAtMs: number;
}

export interface FeedbackRecord {
  id: string;
  name: string;
  phone: string;
  message: string;
  status: 'new' | 'reviewed' | 'archived';
  createdAtLabel: string;
  createdAtMs: number;
}

export async function submitCustomerFeedbackToCloud(params: {
  name: string;
  phone?: string;
  message: string;
}): Promise<string> {
  const safeName = params.name.trim().slice(0, 100) || 'کسٹمر';
  const safePhone = (params.phone || '').trim().slice(0, 25);
  const safeMessage = params.message.trim().slice(0, 1000);
  if (!safeMessage) {
    throw new Error('براہ کرم اپنا سوال یا مسئلہ تحریر کریں۔');
  }

  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `feedback/${feedbackId}`;
  const payload: Record<string, unknown> = {
    id: feedbackId,
    name: safeName,
    message: safeMessage,
    status: 'new',
    createdAt: serverTimestamp(),
  };
  if (safePhone.length > 0) {
    payload.phone = safePhone;
  }

  try {
    await setDoc(doc(db, 'feedback', feedbackId), payload);
    return feedbackId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return feedbackId;
  }
}

export interface FeedbackSnapshotEvents {
  added: FeedbackRecord[];
  isInitial: boolean;
}

export function subscribeAllFeedback(
  onData: (items: FeedbackRecord[], events: FeedbackSnapshotEvents) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'feedback';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  let isInitialSnapshot = true;

  return onSnapshot(
    q,
    (snapshot) => {
      const mapDoc = (id: string, data: Record<string, unknown>): FeedbackRecord => {
        const ts = formatTs(data.createdAt);
        const statusRaw = String(data.status || 'new');
        const status: FeedbackRecord['status'] =
          statusRaw === 'reviewed' || statusRaw === 'archived' ? statusRaw : 'new';
        return {
          id,
          name: String(data.name || 'کسٹمر'),
          phone: data.phone ? String(data.phone) : '',
          message: String(data.message || ''),
          status,
          createdAtLabel: ts.label,
          createdAtMs: ts.ms,
        };
      };

      const items = snapshot.docs.map((d) => mapDoc(d.id, d.data() as Record<string, unknown>));
      const added: FeedbackRecord[] = [];
      if (!isInitialSnapshot) {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            added.push(mapDoc(change.doc.id, change.doc.data() as Record<string, unknown>));
          }
        });
      }

      const events: FeedbackSnapshotEvents = { added, isInitial: isInitialSnapshot };
      isInitialSnapshot = false;
      onData(items, events);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

export async function adminMarkFeedbackStatus(
  feedbackId: string,
  status: FeedbackRecord['status']
): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'feedback', feedbackId), { status });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteFeedback(feedbackId: string): Promise<void> {
  const path = `feedback/${feedbackId}`;
  try {
    await deleteDoc(doc(db, 'feedback', feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeAdminExtraAlerts(
  onAlert: (alert: ExtraCollectionAlert) => void
): Unsubscribe {
  const watched: Array<'orders' | 'donations'> = ['orders', 'donations'];
  const unsubs = watched.map((colName) => {
    let isInitial = true;
    const q = query(collection(db, colName), orderBy('createdAt', 'desc'), limit(25));
    return onSnapshot(
      q,
      (snapshot) => {
        if (!isInitial) {
          snapshot.docChanges().forEach((change) => {
            if (change.type !== 'added') return;
            const data = change.doc.data() as Record<string, unknown>;
            const ts = formatTs(data.createdAt);
            const name = String(data.customerName || data.name || 'کسٹمر');
            const phone = data.phone ? String(data.phone) : undefined;
            const amount = data.amount !== undefined ? ` • رقم: ${String(data.amount)}` : '';
            const msg = data.message ? String(data.message).slice(0, 80) : '';
            const titleMap: Record<typeof colName, string> = {
              orders: `نیا آرڈر: ${name}`,
              donations: `نئی فیس / ادائیگی: ${name}`,
            };
            onAlert({
              id: `${colName}_${change.doc.id}`,
              collectionName: colName,
              title: titleMap[colName],
              detail: `${phone ? phone : ''}${amount}${msg ? ` • ${msg}` : ''}`.trim() || 'نیا ریکارڈ موصول ہوا',
              phone,
              createdAtLabel: ts.label,
              createdAtMs: ts.ms,
            });
          });
        }
        isInitial = false;
      },
      () => {
        // Ignore non-critical listener errors on optional empty collections
      }
    );
  });

  return () => {
    unsubs.forEach((u) => u());
  };
}


