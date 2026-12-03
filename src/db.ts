// Storage module: the only place that touches IndexedDB; the UI calls these functions through useStore.
// Each function runs in one transaction, so a failure rolls back the whole write.
//
// Self-healing connection: after the app sits in the background on a phone, the browser may silently kill the
// connection, and later requests never answer. So every transaction has a time limit; on timeout it is aborted,
// the connection is dropped, and the work is redone on a fresh connection.
// To make redoing safe, every write is idempotent: doing it twice has the same result as doing it once.

import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb';
import type { ActiveRide, AppData, Fuel, Ride } from './types';
import { mergeIntoNext, planFuelDeletion, type FuelDeleteMode } from './lib/fuel';
import { parseTimeMs } from './lib/util';

interface MotoLogDB extends DBSchema {
  rides: { key: string; value: Ride };
  fuels: { key: string; value: Fuel };
  /** Key-value store; only activeRide (the running timer) for now */
  meta: { key: 'activeRide'; value: ActiveRide | null };
}

type Conn = IDBPDatabase<MotoLogDB>;
type StoreName = StoreNames<MotoLogDB>;

/** The data was changed by another tab; this write did not run */
export class ConflictError extends Error {}

/** The database did not answer in time */
class TimeoutError extends Error {}

const TIMEOUT_MS = 3000;
const ATTEMPTS = 3;
const ENDED_ELSEWHERE = '這趟已在其他分頁結束';

let db: Conn | null = null;
let opening: Promise<Conn> | null = null;

function withTimeout<T>(p: Promise<T>, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.();
      reject(new TimeoutError('Database did not respond'));
    }, TIMEOUT_MS);
  });
  // race also handles a late rejection of p, so it never becomes unhandled
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

/** Concurrent callers share one pending open */
function connect(): Promise<Conn> {
  if (db) return Promise.resolve(db);
  if (!opening) {
    let conn: Conn | null = null;
    const p = openDB<MotoLogDB>('moto-log', 1, {
      upgrade(d) {
        d.createObjectStore('rides', { keyPath: 'id' });
        d.createObjectStore('fuels', { keyPath: 'id' });
        d.createObjectStore('meta');
      },
      // The browser closed the connection abnormally: drop it, the next call reopens
      terminated() {
        if (db === conn) db = null;
      },
    });
    // A connection that arrives after the timeout is closed, so it cannot block a future version upgrade
    opening = withTimeout(
      p,
      () =>
        void p.then(
          (c) => c.close(),
          () => undefined,
        ),
    )
      .then((c) => {
        conn = c;
        db = c;
        return c;
      })
      .finally(() => {
        opening = null;
      });
  }
  return opening;
}

/** Drop the current connection; the next call opens a new one (called when returning to the foreground) */
export function reconnect(): void {
  const old = db;
  db = null;
  try {
    old?.close();
  } catch {
    // already closed
  }
}

/** Timed out or the connection is dead: worth redoing on a new connection */
function isRetryable(err: unknown): boolean {
  return err instanceof TimeoutError || (err instanceof DOMException && err.name === 'InvalidStateError');
}

/** Run fn with a connection; on a dead connection, retry on a fresh one */
async function run<T>(fn: (conn: Conn) => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      // Attempts must run one after another
      // oxlint-disable-next-line no-await-in-loop
      return await fn(await connect());
    } catch (err) {
      if (!isRetryable(err) || attempt >= ATTEMPTS) throw err;
      console.warn('Database did not respond, reconnecting', err);
      reconnect();
    }
  }
}

function abortQuietly(tx: { abort(): void }): void {
  try {
    tx.abort();
  } catch {
    // aborting a finished transaction throws InvalidStateError; ignore
  }
}

/**
 * Run body in a transaction with a time limit. On error or timeout the transaction is aborted explicitly
 * (a DataCloneError thrown synchronously by put does not abort it), so partial writes are rolled back.
 */
function withTx<const S extends StoreName[], M extends IDBTransactionMode, T>(
  stores: S,
  mode: M,
  body: (tx: IDBPTransaction<MotoLogDB, S, M>) => Promise<T>,
): Promise<T> {
  return run((conn) => {
    const tx = conn.transaction(stores, mode);
    tx.done.catch(() => undefined);
    const work = (async () => {
      let result: T;
      try {
        result = await body(tx);
      } catch (err) {
        abortQuietly(tx);
        throw err;
      }
      await tx.done;
      return result;
    })();
    return withTimeout(work, () => abortQuietly(tx));
  });
}

/** Open the database (called once at startup) */
export async function openStorage(): Promise<void> {
  await run(async () => undefined);
}

export function loadAll(): Promise<AppData> {
  return withTx(['rides', 'fuels', 'meta'], 'readonly', async (tx) => {
    const [rides, fuels, activeRide] = await Promise.all([
      tx.objectStore('rides').getAll(),
      tx.objectStore('fuels').getAll(),
      tx.objectStore('meta').get('activeRide'),
    ]);
    return { activeRide: activeRide ?? null, rides, fuels };
  });
}

// --- Ride / fuel records --------------------------------------------------------

/** Add or update one record; updating a record that no longer exists (deleted in another tab) throws ConflictError */
export function saveRecord(store: 'rides' | 'fuels', value: Ride | Fuel, isEdit: boolean): Promise<void> {
  return withTx([store], 'readwrite', async (tx) => {
    // New ids are freshly generated, so put is safe to redo: it just overwrites the same record
    if (isEdit && (await tx.store.getKey(value.id)) === undefined) throw new ConflictError('紀錄已不存在');
    await tx.store.put(value);
  });
}

/** For undo: put records back (overwriting existing ids) */
export function putRecords(store: 'rides' | 'fuels', values: (Ride | Fuel)[]): Promise<void> {
  return withTx([store], 'readwrite', async (tx) => {
    await Promise.all(values.map((v) => tx.store.put(v)));
  });
}

/** Return the deleted record (for undo), or null if it did not exist */
export function deleteRide(id: string): Promise<Ride | null> {
  return withTx(['rides'], 'readwrite', async (tx) => {
    const existing = (await tx.store.get(id)) ?? null;
    if (existing) await tx.store.delete(id);
    return existing;
  });
}

/**
 * Delete a fuel record. With mode 'merge', the "next" record is re-derived from the database inside the same
 * transaction and the liters are folded into it; if that next record differs from the one the user confirmed
 * (expectedNextId), or the target is no longer in the middle, ConflictError is thrown.
 * Returns the deleted record and the next record before the change (for undo); null if the record is gone
 * (on a redo the target is already deleted, so the liters are never merged twice).
 */
export function deleteFuel(
  id: string,
  mode: FuelDeleteMode,
  expectedNextId: string | null,
): Promise<{ deleted: Fuel; previousNext: Fuel | null } | null> {
  return withTx(['fuels'], 'readwrite', async (tx) => {
    const plan = planFuelDeletion(await tx.store.getAll(), id);
    if (!plan) return null;
    let previousNext: Fuel | null = null;
    if (mode === 'merge') {
      if (!plan.isMiddle || !plan.next || plan.next.id !== expectedNextId) throw new ConflictError('紀錄已變更，請再試一次');
      previousNext = plan.next;
      await tx.store.put(mergeIntoNext(plan.target, plan.next));
    }
    await tx.store.delete(id);
    return { deleted: plan.target, previousNext };
  });
}

// --- Running timer --------------------------------------------------------------

/** Start the timer (also used to undo an abandon); another running timer (e.g. started in another tab) throws ConflictError */
export function startRide(active: ActiveRide, conflictMessage = '已有進行中的騎乘計時'): Promise<void> {
  return withTx(['meta'], 'readwrite', async (tx) => {
    const current = await tx.store.get('activeRide');
    if (current && current.id !== active.id) throw new ConflictError(conflictMessage);
    await tx.store.put(active, 'activeRide');
  });
}

/** Add the finished ride and clear the timer; a missing or different timer throws ConflictError (already saved counts as success) */
export function finishRide(ride: Ride): Promise<void> {
  return withTx(['meta', 'rides'], 'readwrite', async (tx) => {
    const current = await tx.objectStore('meta').get('activeRide');
    if (!current || current.id !== ride.id) {
      if (!current && (await tx.objectStore('rides').getKey(ride.id)) !== undefined) return;
      throw new ConflictError(ENDED_ELSEWHERE);
    }
    await tx.objectStore('rides').put(ride);
    await tx.objectStore('meta').put(null, 'activeRide');
  });
}

/** Rewrite the running timer with id; change returns null to leave it as is. A missing or different timer throws ConflictError */
function updateActive(id: string, change: (current: ActiveRide) => ActiveRide | null): Promise<void> {
  return withTx(['meta'], 'readwrite', async (tx) => {
    const current = await tx.store.get('activeRide');
    if (!current || current.id !== id) throw new ConflictError(ENDED_ELSEWHERE);
    const next = change(current);
    if (next) await tx.store.put(next, 'activeRide');
  });
}

/** Pause; if already paused, nothing changes (a redo never moves the pause start later) */
export function pauseRide(id: string, pausedAt: string): Promise<void> {
  return updateActive(id, (cur) => (cur.pausedAt ? null : { ...cur, pausedAt }));
}

/** Resume: add this pause to pausedMs; if not paused, nothing changes (a redo never adds twice) */
export function resumeRide(id: string, resumedAt: string): Promise<void> {
  return updateActive(id, (cur) => {
    if (!cur.pausedAt) return null;
    const from = parseTimeMs(cur.pausedAt);
    const to = parseTimeMs(resumedAt);
    const span = from !== null && to !== null && to > from ? to - from : 0;
    return { ...cur, pausedMs: cur.pausedMs + span, pausedAt: null };
  });
}

/** Return the abandoned timer (for undo) */
export function cancelActiveRide(): Promise<ActiveRide | null> {
  return withTx(['meta'], 'readwrite', async (tx) => {
    const current = (await tx.store.get('activeRide')) ?? null;
    await tx.store.put(null, 'activeRide');
    return current;
  });
}
