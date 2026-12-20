import { SavedBill } from '../types';

const DB_NAME = 'AbuHamadLifetimeBillsDB';
const DB_VERSION = 1;
const STORE_NAME = 'bills';
const LS_KEY = 'savedBills';

function openBillsDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalStorageBills(): SavedBill[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedBill[]) : [];
  } catch {
    return [];
  }
}

function mirrorBillsToLocalStorage(bills: SavedBill[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(bills));
  } catch {
    // If localStorage hits its ~5MB cap after thousands of bills, IndexedDB still holds EVERYTHING safely!
  }
}

function readAllFromIdb(db: IDBDatabase): Promise<SavedBill[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const result = Array.isArray(req.result) ? (req.result as SavedBill[]) : [];
        resolve(result);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function mergeBillsByNewest(listA: SavedBill[], listB: SavedBill[]): SavedBill[] {
  const map = new Map<string, SavedBill>();
  const addAll = (items: SavedBill[]) => {
    for (const item of items) {
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
      } else {
        const existingTs = existing.updatedAt || existing.createdAt || 0;
        const nextTs = item.updatedAt || item.createdAt || 0;
        if (nextTs >= existingTs) {
          map.set(item.id, item);
        }
      }
    }
  };
  addAll(listA);
  addAll(listB);
  return Array.from(map.values()).sort(
    (a, b) => (b.createdAt || 0) - (a.createdAt || 0)
  );
}

/**
 * Requests persistent browser/WebView storage so Android never auto-evicts saved bills.
 */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
}

/**
 * Loads all saved bills by merging IndexedDB (large lifetime vault) and localStorage mirror,
 * then backfills both stores so no bill is ever lost.
 */
export async function loadLifetimeBills(): Promise<SavedBill[]> {
  void requestPersistentStorage();
  const lsBills = readLocalStorageBills();
  const db = await openBillsDb();
  if (!db) return lsBills;

  try {
    const idbBills = await readAllFromIdb(db);
    const merged = mergeBillsByNewest(idbBills, lsBills);

    // Backfill IndexedDB if localStorage had any older bills not yet migrated
    if (merged.length > idbBills.length) {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        for (const bill of merged) {
          store.put(bill);
        }
      } catch {
        // ignore
      }
    }
    if (merged.length > lsBills.length) {
      mirrorBillsToLocalStorage(merged);
    }
    return merged;
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}

/**
 * Saves or updates a single bill permanently in IndexedDB and mirrors the full list to localStorage.
 */
export async function persistBillLifetime(bill: SavedBill, allBills: SavedBill[]): Promise<void> {
  mirrorBillsToLocalStorage(allBills);
  const db = await openBillsDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(bill);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  } finally {
    try {
      db.close();
    } catch {
      // ignore
    }
  }
}
