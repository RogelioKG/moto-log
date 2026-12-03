// Ride domain: durations, average speed, the running timer, the suggested start odometer and distance resolution.

import type { ActiveRide, DistanceMode, Fuel, Ride } from '../types';
import { parseNumberInput, parseTimeMs, round1, round2 } from './util';

// --- Duration, average speed --------------------------------------------------

/**
 * Duration in minutes: null when either end is empty or unparsable, or end < start.
 * Otherwise round(end − start − paused); at least 1 minute without pauses, at least 0 with pauses.
 */
export function computeDurationMinutes(start: string, end: string, pausedMins: number): number | null {
  const s = parseTimeMs(start);
  const e = parseTimeMs(end);
  if (s === null || e === null || e < s) return null;
  const paused = pausedMins > 0 ? pausedMins : 0;
  return Math.max(paused > 0 ? 0 : 1, Math.round((e - s) / 60000 - paused));
}

/** Duration of a ride record (pauses excluded) */
export function rideDurationMinutes(ride: Pick<Ride, 'startTime' | 'endTime' | 'pausedMins'>): number | null {
  return computeDurationMinutes(ride.startTime, ride.endTime, ride.pausedMins);
}

/** Riding time of the running ride in ms (pauses excluded; while paused it stops at the pause moment) */
export function activeElapsedMs(active: ActiveRide, nowMs: number): number {
  const start = parseTimeMs(active.startTime);
  if (start === null) return 0;
  const until = parseTimeMs(active.pausedAt) ?? nowMs;
  return Math.max(0, until - start - active.pausedMs);
}

/** Total paused minutes (0.01) to save when finishing; finishing while paused counts the time since the pause too */
export function finalPausedMins(active: ActiveRide, endMs: number): number {
  let ms = active.pausedMs;
  const pausedAt = parseTimeMs(active.pausedAt);
  if (pausedAt !== null && endMs > pausedAt) ms += endMs - pausedAt;
  return round2(ms / 60000);
}

/** Average speed km/h, 0.1; null when km or minutes ≤ 0 */
export function computeAvgSpeedKmh(km: number, mins: number | null): number | null {
  if (mins === null || !(km > 0) || !(mins > 0)) return null;
  return round1((km / mins) * 60);
}

/** Newest first. Time strings share one fixed format, so comparing the strings orders them by time */
export function sortRidesNewestFirst(rides: readonly Ride[]): Ride[] {
  return [...rides].sort((a, b) => (a.startTime < b.startTime ? 1 : a.startTime > b.startTime ? -1 : 0));
}

// --- Suggested start odometer -------------------------------------------------

/**
 * The largest of the rides' endOdo and the fuel records' odometer; null when there are none.
 * before: only records not later than this moment (finishing uses the ride's start, so a fuel record added
 * during the ride is not taken as the start).
 */
export function getSuggestedStartOdometer(
  data: { readonly rides: readonly Ride[]; readonly fuels: readonly Fuel[] },
  before?: string,
): number | null {
  const limit = before ? parseTimeMs(before) : null;
  const inRange = (time: string): boolean => {
    if (limit === null) return true;
    const t = parseTimeMs(time);
    return t !== null && t <= limit;
  };
  const values: number[] = [];
  for (const r of data.rides) if (r.endOdo !== null && inRange(r.endTime || r.startTime)) values.push(r.endOdo);
  for (const f of data.fuels) if (inRange(f.date)) values.push(f.odometer);
  return values.length > 0 ? Math.max(...values) : null;
}

// --- Finishing the running ride -----------------------------------------------

/**
 * Where the finish distance is measured from:
 * - 'input': a start odometer was entered → the input is the end odometer
 * - 'suggested': no start odometer, but a suggestion exists (records before the ride started) → it is the start,
 *   and the input is the end odometer
 * - 'trip': neither → the input is the trip distance
 * The odometer reading itself is never taken as a distance.
 */
export type FinishBasis = { kind: 'input'; startOdo: number } | { kind: 'suggested'; startOdo: number } | { kind: 'trip' };

export function getFinishBasis(active: ActiveRide, suggestion: number | null): FinishBasis {
  if (active.startOdo !== null) return { kind: 'input', startOdo: active.startOdo };
  if (suggestion !== null) return { kind: 'suggested', startOdo: suggestion };
  return { kind: 'trip' };
}

type FinishResult =
  | { kind: 'error'; message: string }
  | {
      kind: 'ok';
      fields: Pick<Ride, 'distanceMode' | 'startOdo' | 'endOdo' | 'distanceKm'>;
      /** No distance entered, so the ride is saved as 0 km; ask the user first */
      needsZeroConfirm: boolean;
    };

export function resolveFinishRide(basis: FinishBasis, inputRaw: string): FinishResult {
  const parsed = parseNumberInput(inputRaw);
  if (basis.kind === 'trip') {
    if (parsed.kind === 'empty') {
      return { kind: 'ok', fields: { distanceMode: 'delta', startOdo: null, endOdo: null, distanceKm: 0 }, needsZeroConfirm: true };
    }
    if (parsed.kind === 'invalid') return { kind: 'error', message: '本趟里程無效' };
    return {
      kind: 'ok',
      fields: { distanceMode: 'delta', startOdo: null, endOdo: null, distanceKm: round1(parsed.value) },
      needsZeroConfirm: false,
    };
  }

  if (parsed.kind === 'empty') {
    // Start without an end: saved as 0 km (delta); a typed start odometer is kept, a suggestion is not written
    return {
      kind: 'ok',
      fields: {
        distanceMode: 'delta',
        startOdo: basis.kind === 'input' ? basis.startOdo : null,
        endOdo: null,
        distanceKm: 0,
      },
      needsZeroConfirm: true,
    };
  }
  if (parsed.kind === 'invalid') return { kind: 'error', message: '結束里程無效' };
  const endOdo = round1(parsed.value);
  if (endOdo < basis.startOdo) {
    return {
      kind: 'error',
      message: basis.kind === 'input' ? '結束里程小於起始里程' : `結束里程小於 ${basis.startOdo.toFixed(1)} km`,
    };
  }
  return {
    kind: 'ok',
    fields: { distanceMode: 'odo', startOdo: basis.startOdo, endOdo, distanceKm: round1(endOdo - basis.startOdo) },
    needsZeroConfirm: false,
  };
}

// --- Manual ride form distance (shared by the preview and saving) --------------

type ManualDistanceResult =
  | { kind: 'error'; message: string }
  | {
      kind: 'ok';
      startOdo: number | null;
      endOdo: number | null;
      distanceKm: number;
      /** The odometers are incomplete (distance becomes 0); ask the user before saving */
      incomplete: boolean;
    };

export function resolveManualRideDistance(mode: DistanceMode, startRaw: string, endRaw: string, deltaRaw: string): ManualDistanceResult {
  if (mode === 'odo') {
    const s = parseNumberInput(startRaw);
    const e = parseNumberInput(endRaw);
    if (s.kind === 'invalid') return { kind: 'error', message: '出發里程無效' };
    if (e.kind === 'invalid') return { kind: 'error', message: '結束里程無效' };
    const startOdo = s.kind === 'number' ? round1(s.value) : null;
    const endOdo = e.kind === 'number' ? round1(e.value) : null;
    if (startOdo !== null && endOdo !== null) {
      if (endOdo < startOdo) return { kind: 'error', message: '結束里程小於出發里程' };
      return { kind: 'ok', startOdo, endOdo, distanceKm: round1(endOdo - startOdo), incomplete: false };
    }
    return { kind: 'ok', startOdo, endOdo, distanceKm: 0, incomplete: true };
  }
  const d = parseNumberInput(deltaRaw);
  if (d.kind === 'empty') return { kind: 'ok', startOdo: null, endOdo: null, distanceKm: 0, incomplete: true };
  if (d.kind === 'invalid') return { kind: 'error', message: '里程無效' };
  return { kind: 'ok', startOdo: null, endOdo: null, distanceKm: round1(d.value), incomplete: false };
}
