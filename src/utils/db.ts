import {
  AppSettings,
  BackupPayload,
  CycleRecord,
  DebtRecord,
  SavingsPot,
  Transaction,
} from '../types/dirham';
import { DEFAULT_CATEGORIES, DEFAULT_SHORTCUTS } from './i18n';
import { normalizeThemeMode, validateBackupPayload } from './cycleEngine';

const DB_NAME = 'dirham_mivra_db';
const DB_VERSION = 1;

const STORE_SETTINGS = 'settings';
const STORE_CYCLES = 'cycles';
const STORE_TRANSACTIONS = 'transactions';
const STORE_SAVINGS = 'savings';
const STORE_DEBTS = 'debts';

export function createDefaultSettings(): AppSettings {
  return {
    id: 'main',
    language: 'ar',
    theme: 'espresso',
    privacyHidden: false,
    isConfigured: false,
    allowanceAmount: 0,
    currencySymbol: 'د.ع',
    currencyCode: 'IQD',
    secondaryCurrencyEnabled: false,
    secondaryCurrencySymbol: '$',
    secondaryExchangeRate: 1500,
    scheduleMode: 'window',
    fixedDay: 1,
    windowStartDay: 15,
    windowEndDay: 18,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    pinnedShortcuts: DEFAULT_SHORTCUTS.map((s) => ({ ...s })),
    pendingReplenishments: [],
    reservedBills: [],
    updatedAt: new Date().toISOString(),
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_CYCLES)) {
        db.createObjectStore(STORE_CYCLES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORE_TRANSACTIONS, { keyPath: 'id' });
        txStore.createIndex('cycleId', 'cycleId', { unique: false });
        txStore.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SAVINGS)) {
        db.createObjectStore(STORE_SAVINGS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_DEBTS)) {
        db.createObjectStore(STORE_DEBTS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txPromise<T>(
  db: IDBDatabase,
  storeName: string,
  mode: IDBTransactionMode,
  op: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    const req = op(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadAllData(): Promise<{
  settings: AppSettings;
  cycles: CycleRecord[];
  transactions: Transaction[];
  savings: SavingsPot[];
  debts: DebtRecord[];
}> {
  const db = await openDatabase();
  try {
    const savedSettings = await txPromise<AppSettings | undefined>(
      db,
      STORE_SETTINGS,
      'readonly',
      (s) => s.get('main')
    );

    let settings: AppSettings;
    if (savedSettings) {
      settings = {
        ...createDefaultSettings(),
        ...savedSettings,
        theme: normalizeThemeMode(savedSettings.theme),
        categories:
          Array.isArray(savedSettings.categories) && savedSettings.categories.length > 0
            ? savedSettings.categories
            : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
        pinnedShortcuts: Array.isArray(savedSettings.pinnedShortcuts)
          ? savedSettings.pinnedShortcuts
          : [],
        pendingReplenishments: Array.isArray(savedSettings.pendingReplenishments)
          ? savedSettings.pendingReplenishments
          : [],
        reservedBills: Array.isArray(savedSettings.reservedBills)
          ? savedSettings.reservedBills
          : [],
      };
    } else {
      settings = createDefaultSettings();
      await txPromise(db, STORE_SETTINGS, 'readwrite', (s) => s.put(settings));
    }

    const cycles = await txPromise<CycleRecord[]>(db, STORE_CYCLES, 'readonly', (s) =>
      s.getAll()
    );
    const transactions = await txPromise<Transaction[]>(
      db,
      STORE_TRANSACTIONS,
      'readonly',
      (s) => s.getAll()
    );
    const savingsRaw = await txPromise<SavingsPot[]>(
      db,
      STORE_SAVINGS,
      'readonly',
      (s) => s.getAll()
    );

    const savings: SavingsPot[] = savingsRaw.map((pot) => ({
      ...pot,
      entries: Array.isArray(pot.entries) ? pot.entries : [],
    }));

    const debtsRaw = await txPromise<DebtRecord[]>(
      db,
      STORE_DEBTS,
      'readonly',
      (s) => s.getAll()
    );
    const debts: DebtRecord[] = debtsRaw.map((d) => ({
      ...d,
      payments: Array.isArray(d.payments) ? d.payments : [],
    }));

    cycles.sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));
    transactions.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
    savings.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    debts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { settings, cycles, transactions, savings, debts };
  } finally {
    db.close();
  }
}

export async function saveSettingsToDb(settings: AppSettings): Promise<void> {
  const db = await openDatabase();
  try {
    const next: AppSettings = { ...settings, id: 'main', updatedAt: new Date().toISOString() };
    await txPromise(db, STORE_SETTINGS, 'readwrite', (s) => s.put(next));
  } finally {
    db.close();
  }
}

export async function saveCycleToDb(cycle: CycleRecord): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_CYCLES, 'readwrite', (s) => s.put(cycle));
  } finally {
    db.close();
  }
}

export async function saveTransactionToDb(tx: Transaction): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_TRANSACTIONS, 'readwrite', (s) => s.put(tx));
  } finally {
    db.close();
  }
}

export async function deleteTransactionFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_TRANSACTIONS, 'readwrite', (s) => s.delete(id));
  } finally {
    db.close();
  }
}

export async function saveSavingsPotToDb(pot: SavingsPot): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_SAVINGS, 'readwrite', (s) => s.put(pot));
  } finally {
    db.close();
  }
}

export async function deleteSavingsPotFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_SAVINGS, 'readwrite', (s) => s.delete(id));
  } finally {
    db.close();
  }
}

export async function saveDebtToDb(debt: DebtRecord): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_DEBTS, 'readwrite', (s) => s.put(debt));
  } finally {
    db.close();
  }
}

export async function deleteDebtFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_DEBTS, 'readwrite', (s) => s.delete(id));
  } finally {
    db.close();
  }
}

export async function exportAllDataToJson(): Promise<BackupPayload> {
  const db = await openDatabase();
  try {
    const settings =
      (await txPromise<AppSettings | undefined>(db, STORE_SETTINGS, 'readonly', (s) =>
        s.get('main')
      )) || createDefaultSettings();
    const cycles = await txPromise<CycleRecord[]>(db, STORE_CYCLES, 'readonly', (s) =>
      s.getAll()
    );
    const transactions = await txPromise<Transaction[]>(
      db,
      STORE_TRANSACTIONS,
      'readonly',
      (s) => s.getAll()
    );
    const savings = await txPromise<unknown[]>(db, STORE_SAVINGS, 'readonly', (s) =>
      s.getAll()
    );
    const debts = await txPromise<unknown[]>(db, STORE_DEBTS, 'readonly', (s) =>
      s.getAll()
    );

    return {
      app: 'dirham-mivra',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      cycles,
      transactions,
      savings: savings as BackupPayload['savings'],
      debts: debts as BackupPayload['debts'],
    };
  } finally {
    db.close();
  }
}

export async function importAllDataFromJson(payload: unknown): Promise<void> {
  if (!validateBackupPayload(payload)) {
    throw new Error('INVALID_BACKUP');
  }
  const db = await openDatabase();
  try {
    const storeNames = [
      STORE_SETTINGS,
      STORE_CYCLES,
      STORE_TRANSACTIONS,
      STORE_SAVINGS,
      STORE_DEBTS,
    ];
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);

      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }

      const mergedSettings: AppSettings = {
        ...createDefaultSettings(),
        ...payload.settings,
        theme: normalizeThemeMode(payload.settings.theme),
        id: 'main',
      };
      tx.objectStore(STORE_SETTINGS).put(mergedSettings);

      for (const cycle of payload.cycles) {
        tx.objectStore(STORE_CYCLES).put(cycle);
      }
      for (const item of payload.transactions) {
        tx.objectStore(STORE_TRANSACTIONS).put(item);
      }
      if (Array.isArray(payload.savings)) {
        for (const s of payload.savings) {
          tx.objectStore(STORE_SAVINGS).put(s);
        }
      }
      if (Array.isArray(payload.debts)) {
        for (const d of payload.debts) {
          tx.objectStore(STORE_DEBTS).put(d);
        }
      }
    });
  } finally {
    db.close();
  }
}

export async function resetAllDataInDb(): Promise<AppSettings> {
  const db = await openDatabase();
  try {
    const storeNames = [
      STORE_SETTINGS,
      STORE_CYCLES,
      STORE_TRANSACTIONS,
      STORE_SAVINGS,
      STORE_DEBTS,
    ];
    const freshSettings = createDefaultSettings();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeNames, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      for (const name of storeNames) {
        tx.objectStore(name).clear();
      }
      tx.objectStore(STORE_SETTINGS).put(freshSettings);
    });
    return freshSettings;
  } finally {
    db.close();
  }
}
