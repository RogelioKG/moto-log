// App state and every action (singleton). Views read state; all writes go through these actions, which db.ts stores in IndexedDB.

import { computed, reactive, readonly } from 'vue';
import type { ActiveRide, AppData, Fuel, Ride } from '../types';
import * as db from '../db';
import {
  computeAvgSpeedKmh,
  finalPausedMins,
  getFinishBasis,
  getSuggestedStartOdometer,
  resolveFinishRide,
  rideDurationMinutes,
  sortRidesNewestFirst,
} from '../lib/ride';
import { getProcessedFuels, planFuelDeletion, type FuelDeleteMode } from '../lib/fuel';
import { formatDurationText, generateId, parseNumberInput, parseTimeMs, round1, toLocalExactTimestamp } from '../lib/util';
import { useToast } from './useToast';
import { useConfirm } from './useConfirm';

const state = reactive<{
  data: AppData;
  ready: boolean;
  /** An error that stops the app (e.g. the database cannot open); while set, every write is disabled */
  fatal: string | null;
}>({ data: { activeRide: null, rides: [], fuels: [] }, ready: false, fatal: null });

/** How long the undo button stays after a delete or an abandon (ms) */
const UNDO_WINDOW_MS = 6000;

let channel: BroadcastChannel | null = null;

const toast = useToast();
const dialog = useConfirm();

// Derived data, computed once per data change and shared by every view
const sortedRides = computed(() => sortRidesNewestFirst(state.data.rides));
const processedFuels = computed(() => getProcessedFuels(state.data.fuels));

async function refresh(): Promise<void> {
  state.data = await db.loadAll();
}

type WriteResult<T> = { ok: true; value: T } | { ok: false };

/** Run one write: on success reload and notify other tabs; on failure show a toast, the data stays unchanged */
async function write<T>(op: () => Promise<T>): Promise<WriteResult<T>> {
  if (!state.ready || state.fatal) {
    toast.show(state.fatal ?? '資料庫尚未就緒', 'error');
    return { ok: false };
  }
  let value: T;
  try {
    value = await op();
  } catch (err) {
    console.error('Failed to write local data:', err);
    if (err instanceof db.ConflictError) toast.show(err.message, 'error');
    else if (err instanceof DOMException && err.name === 'QuotaExceededError') {
      toast.show('儲存空間不足', 'error');
    } else toast.show('儲存失敗', 'error');
    await refresh().catch(() => undefined);
    return { ok: false };
  }
  // The write is committed: a failed reload must not say the save failed, or the user may resend and create a duplicate
  // BroadcastChannel.postMessage has no targetOrigin
  // oxlint-disable-next-line unicorn/require-post-message-target-origin
  channel?.postMessage('changed');
  try {
    await refresh();
  } catch (err) {
    console.error('Failed to reload after a write:', err);
    toast.show('已儲存，請重新整理', 'error', { durationMs: 6000 });
  }
  return { ok: true, value };
}

/** Toast with an undo action */
function showUndo(message: string, undo: () => Promise<WriteResult<unknown>>, doneMessage: string): void {
  toast.show(message, 'info', {
    durationMs: UNDO_WINDOW_MS,
    action: {
      label: '復原',
      run: async () => {
        if ((await undo()).ok) toast.show(doneMessage, 'success');
      },
    },
  });
}

/** Open the database and load the data; called once from main.ts */
export async function initStore(): Promise<void> {
  try {
    await db.openStorage();
  } catch (err) {
    console.error('Failed to open IndexedDB:', err);
    state.fatal = '無法開啟資料庫，請改用一般視窗開啟';
    return;
  }
  try {
    await refresh();
  } catch (err) {
    console.error('Failed to read local data:', err);
    state.fatal = '讀取資料失敗，請重新整理';
    return;
  }
  state.ready = true;

  // Reload after another tab writes or when returning to the foreground (reconnect first: a connection frozen in the background may be dead)
  if (typeof BroadcastChannel !== 'undefined') {
    channel = new BroadcastChannel('moto-log');
    channel.addEventListener('message', () => void refresh().catch(() => undefined));
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    db.reconnect();
    void refresh().catch(() => undefined);
  });

  // Ask the browser to mark this site's storage as persistent, so it is less likely to be evicted
  navigator.storage?.persist?.().catch(() => undefined);
}

// --- Ride timer -----------------------------------------------------------------

async function startRide(startOdoRaw: string, note: string): Promise<boolean> {
  const parsed = parseNumberInput(startOdoRaw);
  if (parsed.kind === 'invalid') {
    toast.show('起始里程無效', 'error');
    return false;
  }
  const active: ActiveRide = {
    id: generateId('ride'),
    startTime: toLocalExactTimestamp(),
    startOdo: parsed.kind === 'number' ? round1(parsed.value) : null,
    note: note.trim(),
    pausedMs: 0,
    pausedAt: null,
  };
  const r = await write(() => db.startRide(active));
  if (r.ok) toast.show('已開始騎車', 'success');
  return r.ok;
}

/** Where the finish distance is measured from; the suggestion only looks at records before the ride started */
const finishBasis = computed(() => {
  const active = state.data.activeRide;
  return active ? getFinishBasis(active, getSuggestedStartOdometer(state.data, active.startTime)) : null;
});

async function finishRide(inputRaw: string): Promise<boolean> {
  const active = state.data.activeRide;
  const basis = finishBasis.value;
  if (!active || !basis) return false;
  const endDate = new Date(); // the moment the button was pressed
  const endTime = toLocalExactTimestamp(endDate);
  const res = resolveFinishRide(basis, inputRaw);
  if (res.kind === 'error') {
    toast.show(res.message, 'error');
    return false;
  }
  if (res.needsZeroConfirm) {
    const ok = await dialog.confirm('沒有填里程', '這趟會記為 0 km', '仍要結束');
    if (!ok) return false;
  }
  // Finishing while paused: the time since pause was pressed is not riding time
  const pausedMins = finalPausedMins(active, parseTimeMs(endTime) ?? endDate.getTime());
  const ride: Ride = { id: active.id, startTime: active.startTime, endTime, ...res.fields, note: active.note, pausedMins };
  const r = await write(() => db.finishRide(ride));
  if (!r.ok) return false;
  const mins = rideDurationMinutes(ride);
  const speed = computeAvgSpeedKmh(ride.distanceKm, mins);
  toast.show(
    `騎乘結束・${ride.distanceKm.toFixed(1)} km・${formatDurationText(mins)}${speed !== null ? `・均速 ${speed.toFixed(1)} km/h` : ''}`,
    'success',
  );
  return true;
}

/** Pause a running ride, or resume a paused one */
async function togglePause(): Promise<void> {
  const active = state.data.activeRide;
  if (!active) return;
  const now = toLocalExactTimestamp();
  await write(() => (active.pausedAt ? db.resumeRide(active.id, now) : db.pauseRide(active.id, now)));
}

async function cancelActiveRide(): Promise<void> {
  const r = await write(() => db.cancelActiveRide());
  if (!r.ok || !r.value) return;
  const cancelled = r.value;
  showUndo('已放棄計時', () => write(() => db.startRide(cancelled, '已有新的計時，無法復原')), '已復原');
}

// --- Ride / fuel records --------------------------------------------------------

/** editId null adds a record with a new id, otherwise updates that record */
async function saveRecord(store: 'rides' | 'fuels', fields: Omit<Ride, 'id'> | Omit<Fuel, 'id'>, editId: string | null): Promise<boolean> {
  const id = editId ?? generateId(store === 'rides' ? 'ride' : 'fuel');
  const r = await write(() => db.saveRecord(store, { ...fields, id }, editId !== null));
  if (r.ok) toast.show(editId ? '已更新' : '已儲存', 'success');
  return r.ok;
}

const saveRide = (fields: Omit<Ride, 'id'>, editId: string | null) => saveRecord('rides', fields, editId);
const saveFuel = (fields: Omit<Fuel, 'id'>, editId: string | null) => saveRecord('fuels', fields, editId);

/** false = cancelled or failed; a record that is already gone counts as done */
async function deleteRide(id: string): Promise<boolean> {
  const r = await write(() => db.deleteRide(id));
  if (!r.ok) return false;
  const deleted = r.value;
  if (deleted) showUndo('已刪除', () => write(() => db.putRecords('rides', [deleted])), '已復原');
  return true;
}

/** false = cancelled or failed; a record that is already gone counts as done */
async function deleteFuel(id: string): Promise<boolean> {
  // The on-screen data only decides whether and what to ask; db.deleteFuel re-derives the actual next record inside its transaction
  const plan = planFuelDeletion(state.data.fuels, id);
  if (!plan) return true;
  let mode: FuelDeleteMode = 'drop';
  if (plan.isMiddle && plan.next) {
    const { target } = plan;
    const choice = await dialog.ask<FuelDeleteMode>({
      title: '刪除加油紀錄',
      message: `把 ${target.liters.toFixed(2)} L 併入下一筆？`,
      choices: [
        { value: 'merge', label: '併入', tone: 'primary' },
        { value: 'drop', label: '直接刪除', tone: 'danger' },
      ],
    });
    if (!choice) return false;
    mode = choice;
  }
  const r = await write(() => db.deleteFuel(id, mode, plan.next?.id ?? null));
  if (!r.ok) return false;
  if (!r.value) {
    toast.show('這筆紀錄已不存在', 'info');
    return true;
  }
  const { deleted, previousNext } = r.value;
  showUndo(
    previousNext ? '已刪除，油量併入下一筆' : '已刪除',
    () => write(() => db.putRecords('fuels', previousNext ? [deleted, previousNext] : [deleted])),
    '已復原',
  );
  return true;
}

const api = {
  state: readonly(state),
  sortedRides,
  processedFuels,
  finishBasis,
  startRide,
  finishRide,
  togglePause,
  cancelActiveRide,
  saveRide,
  deleteRide,
  saveFuel,
  deleteFuel,
};

export function useStore() {
  return api;
}
