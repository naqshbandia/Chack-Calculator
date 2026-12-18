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
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import { CloudRegistrationStatus, RegisteredUser, RuntimePlatform } from '../types';
import { calculateExpectedOtp, cleanDigits } from '../utils/calculator';

export const ADMIN_EMAIL = 'mirakhel2023@gmail.com';
const REMOTE_BLACKLIST_CACHE_KEY = 'remote_admin_blacklist';

export function isAuthorizedAdminUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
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

export async function submitCustomerRegistrationToCloud(params: {
  name: string;
  phone: string;
  deviceId: string;
  couponCode: string;
}): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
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
      couponCode: (params.couponCode || '').slice(0, 32),
      status: 'pending',
      platform,
      attempts: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // If doc already exists, rules reject create; try safe non-blocked status refresh update
    try {
      await updateDoc(doc(db, 'registrations', regId), {
        status: 'pending',
        platform,
        attempts: 0,
        couponCode: (params.couponCode || '').slice(0, 32),
        updatedAt: serverTimestamp(),
      });
    } catch {
      console.warn('Cloud registration sync deferred (offline or already blocked):', path, err);
    }
  }
}

export async function recordCustomerUnlockSuccess(
  name: string,
  phone: string,
  deviceId: string,
  enteredCode: string
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const regId = getRegistrationDocId(phone, deviceId);
  const cleanDev = sanitizeRuleId(deviceId).slice(0, 32) || '0000';
  const platform = detectRuntimePlatform();
  const safeCode = (enteredCode || calculateExpectedOtp(phone, deviceId)).trim().slice(0, 32);

  try {
    await updateDoc(doc(db, 'registrations', regId), {
      status: 'verified',
      platform,
      couponCode: safeCode,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // If user registered while offline and is now unlocking online, create first then verify
    try {
      await setDoc(doc(db, 'registrations', regId), {
        id: regId,
        name: (name || 'کسٹمر').trim().slice(0, 100),
        phone: (phone || '00000').trim().slice(0, 25),
        deviceId: cleanDev,
        couponCode: safeCode,
        status: 'pending',
        platform,
        attempts: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'registrations', regId), {
        status: 'verified',
        platform,
        couponCode: safeCode,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore offline or blocked
    }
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
        couponCode: calculateExpectedOtp(phone, deviceId),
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

export function isAdminEmailPendingVerification(user: User | null): boolean {
  if (!user || !user.email) return false;
  return user.email.trim().toLowerCase() === ADMIN_EMAIL && !user.emailVerified;
}

export async function signInAdminWithGoogle(): Promise<User> {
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
    if (code === 'auth/unauthorized-domain') {
      throw new Error(
        'اس ویب سائٹ کا ڈومین Firebase میں شامل نہیں ہے۔ Firebase Console → Authentication → Settings → Authorized domains میں اپنا ڈومین شامل کریں۔'
      );
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('گوگل سائن ان ونڈو بند کر دی گئی۔ دوبارہ کوشش کریں۔');
    }
    throw new Error(err instanceof Error ? err.message : 'گوگل سائن ان میں خرابی۔');
  }
}

export async function signInAdminWithEmail(password: string): Promise<User> {
  const trimmedPass = password.trim();
  if (trimmedPass.length < 6) {
    throw new Error('اپنا کوڈ / پاس ورڈ کم از کم 6 حروف یا ہندسوں کا لکھیں۔');
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, ADMIN_EMAIL, trimmedPass);
    const user = cred.user;
    if (isAuthorizedAdminUser(user)) {
      await ensureAdminProfileDoc(user);
    }
    return user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'ای میل لاگ ان ابھی Firebase Console میں آن نہیں ہے۔ Firebase Console → Authentication → Sign-in method میں جا کر Email/Password کو Enable کر دیں۔'
      );
    }
    if (code === 'auth/user-not-found') {
      try {
        const created = await createUserWithEmailAndPassword(auth, ADMIN_EMAIL, trimmedPass);
        if (!created.user.emailVerified) {
          await sendEmailVerification(created.user).catch(() => {});
        }
        return created.user;
      } catch (createErr: unknown) {
        const cCode = (createErr as { code?: string })?.code || '';
        if (cCode === 'auth/email-already-in-use') {
          throw new Error(
            'یہ جی میل پہلے سے موجود ہے۔ نیچے "جی میل پر پاس ورڈ/لنک بھیجیں" بٹن دبائیں، Gmail سے لنک کاپی کر کے یہاں پیسٹ کریں یا پاس ورڈ سیٹ کریں۔'
          );
        }
        throw new Error(createErr instanceof Error ? createErr.message : 'اکاؤنٹ بنانے میں مسئلہ۔');
      }
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      throw new Error(
        'کوڈ / پاس ورڈ غلط ہے یا ابھی سیٹ نہیں ہوا۔ نیچے "جی میل پر لنک بھیجیں" دبائیں، اور Gmail سے ملنے والا لنک کاپی کر کے پیسٹ کر دیں۔'
      );
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('زیادہ کوششوں کی وجہ سے عارضی وقفہ ہے۔ چند منٹ بعد دوبارہ کوشش کریں۔');
    }
    throw new Error(err instanceof Error ? err.message : 'ای میل لاگ ان میں خرابی۔');
  }
}

export async function sendAdminPasswordSetupEmail(): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, ADMIN_EMAIL);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'Firebase Console → Authentication → Sign-in method میں Email/Password کو Enable کریں۔'
      );
    }
    throw new Error(err instanceof Error ? err.message : 'ای میل بھیجنے میں مسئلہ۔');
  }
}

export async function sendAdminGmailMagicLink(): Promise<void> {
  try {
    const fallbackUrl = 'https://naqshbandia.github.io/Chack-Calculator/admin.html';
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const redirectUrl =
      currentOrigin.startsWith('https://') && !currentOrigin.includes('localhost')
        ? `${currentOrigin}/admin.html`
        : fallbackUrl;

    await sendSignInLinkToEmail(auth, ADMIN_EMAIL, {
      url: redirectUrl,
      handleCodeInApp: true,
    });
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(
        'Email Link آن نہیں ہے — یا تو Firebase Console → Email/Password میں "Email link" آن کریں، یا پھر نیچے "پاس ورڈ سیٹ لنک بھیجیں" استعمال کریں۔'
      );
    }
    throw new Error(err instanceof Error ? err.message : 'جی میل لنک بھیجنے میں مسئلہ۔');
  }
}

export async function completeAdminLoginFromGmailPaste(
  pastedInput: string,
  newPasswordForReset?: string
): Promise<User> {
  const raw = pastedInput.trim();
  if (!raw) {
    throw new Error('براہ کرم Gmail سے کاپی کیا ہوا لنک یہاں پیسٹ کریں۔');
  }

  // Extract first URL from pasted multiline email text and unwrap Google/Gmail redirect wrappers
  let candidateUrl = raw;
  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
  if (urlMatch) {
    candidateUrl = urlMatch[0];
  }
  try {
    const parsedOuter = new URL(candidateUrl);
    const nestedQ = parsedOuter.searchParams.get('q') || parsedOuter.searchParams.get('url');
    if (nestedQ && nestedQ.startsWith('http')) {
      candidateUrl = nestedQ;
    }
  } catch {
    // ignore
  }

  try {
    // Case 1: Firebase Passwordless Sign-In Email Link
    if (isSignInWithEmailLink(auth, candidateUrl)) {
      const cred = await signInWithEmailLink(auth, ADMIN_EMAIL, candidateUrl);
      if (isAuthorizedAdminUser(cred.user)) {
        await ensureAdminProfileDoc(cred.user);
      }
      return cred.user;
    }

    // Case 2: Extract mode and oobCode from Password Reset or Sign-In link
    let oobCode = '';
    let mode = '';
    try {
      const parsed = new URL(candidateUrl);
      oobCode = parsed.searchParams.get('oobCode') || '';
      mode = parsed.searchParams.get('mode') || '';
    } catch {
      // ignore
    }

    if (!oobCode) {
      const decoded = (() => {
        try {
          return decodeURIComponent(candidateUrl);
        } catch {
          return candidateUrl;
        }
      })();
      const codeMatch = decoded.match(/oobCode=([a-zA-Z0-9_-]+)/);
      const modeMatch = decoded.match(/mode=([a-zA-Z]+)/);
      if (codeMatch) oobCode = codeMatch[1];
      else if (raw.length >= 24 && !raw.includes(' ') && !raw.includes('http')) oobCode = raw;
      if (modeMatch) mode = modeMatch[1];
    }

    if (!oobCode) {
      throw new Error(
        'لنک درست نہیں ملا۔ سب سے آسان طریقہ: Gmail میں آئے ہوئے نیلے لنک پر انگلی سے کلک کریں، کھلنے والے صفحے پر نیا پاس ورڈ سیٹ کریں، اور پھر وہی پاس ورڈ ایپ میں لکھ کر لاگ ان کر لیں۔'
      );
    }

    if (mode === 'signIn') {
      const fullSignInUrl = `https://localhost/__/auth/action?mode=signIn&oobCode=${encodeURIComponent(oobCode)}`;
      const cred = await signInWithEmailLink(auth, ADMIN_EMAIL, fullSignInUrl);
      if (isAuthorizedAdminUser(cred.user)) {
        await ensureAdminProfileDoc(cred.user);
      }
      return cred.user;
    }

    const chosenPass = (newPasswordForReset || '').trim();
    if (chosenPass.length < 6) {
      throw new Error(
        'اوپر سفید باکس میں اپنی مرضی کا 6+ ہندسوں کا نیا پاس ورڈ (مثلاً 786786) لکھیں، پھر یہ بٹن دبائیں۔'
      );
    }

    await confirmPasswordReset(auth, oobCode, chosenPass);
    const cred = await signInWithEmailAndPassword(auth, ADMIN_EMAIL, chosenPass);
    if (isAuthorizedAdminUser(cred.user)) {
      await ensureAdminProfileDoc(cred.user);
    }
    return cred.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
      throw new Error(
        'Firebase Console میں "Email/Password" بند ہے۔ Firebase Console → Authentication → Sign-in method میں جا کر Email/Password کو Enable (آن) کر کے Save کریں، پھر دوبارہ یہ بٹن دبائیں۔'
      );
    }
    if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
      throw new Error(
        'یہ لنک پرانا یا پہلے استعمال ہو چکا ہے۔ دوبارہ "جی میل پر لنک بھیجیں" دبا کر تازہ لنک منگوائیں (یا لنک پر کلک کر کے پاس ورڈ سیٹ کریں)۔'
      );
    }
    if (code === 'auth/weak-password') {
      throw new Error('پاس ورڈ کم از کم 6 حروف یا ہندسوں کا رکھیں۔');
    }
    throw new Error(err instanceof Error ? err.message : 'تصدیق میں مسئلہ۔');
  }
}

export async function resendAdminVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('پہلے سائن ان کریں۔');
  await sendEmailVerification(user);
}

export async function reloadCurrentAdminUser(): Promise<User | null> {
  const user = auth.currentUser;
  if (!user) return null;
  await user.reload();
  const refreshed = auth.currentUser;
  if (isAuthorizedAdminUser(refreshed)) {
    await ensureAdminProfileDoc(refreshed!);
  }
  return refreshed;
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

export function subscribeAllRegistrations(
  onData: (users: RegisteredUser[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'registrations';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RegisteredUser[] = snapshot.docs.map((d) => {
        const data = d.data();
        const tsInfo = formatTs(data.updatedAt || data.createdAt);
        const phone = String(data.phone || '');
        const deviceId = String(data.deviceId || '');
        const status = (data.status as CloudRegistrationStatus) || 'pending';
        return {
          id: d.id,
          name: String(data.name || 'کسٹمر'),
          phone,
          deviceId,
          couponCode: String(data.couponCode || calculateExpectedOtp(phone, deviceId)),
          registeredAt: tsInfo.label,
          updatedAtMs: tsInfo.ms,
          status,
          platform: (data.platform as RuntimePlatform) || 'WEB',
          attempts: Number(data.attempts) || 0,
          adminNote: data.adminNote ? String(data.adminNote) : undefined,
          isBlocked: status === 'blocked',
        };
      });
      onData(list);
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
        couponCode: (user.couponCode || calculateExpectedOtp(user.phone, user.deviceId)).slice(0, 32),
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
}

export async function adminDeleteRegistration(regId: string): Promise<void> {
  const path = `registrations/${regId}`;
  try {
    await deleteDoc(doc(db, 'registrations', regId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
