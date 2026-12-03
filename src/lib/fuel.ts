// Fuel domain: ordering, interval economy, the form estimate and deleting a record in the middle.
// Economy uses the full-tank method (always filled up): this interval's distance ÷ this record's liters.

import type { Fuel } from '../types';
import { parseNumberInput, parseTimeMs, round1, round2 } from './util';

export interface ProcessedFuel extends Fuel {
  prevOdometer: number | null;
  /** Date of the previous record by odometer (maps the interval to time for the charts) */
  prevDate: string | null;
  deltaKm: number | null;
  kml: number | null;
  isBaseline: boolean;
}

const intervalKml = (deltaKm: number, liters: number): number | null => (deltaKm > 0 && liters > 0 ? round2(deltaKm / liters) : null);

/** By odometer ascending; ties by date, then id, so the order is stable */
export function sortFuelsByOdometer(fuels: readonly Fuel[]): Fuel[] {
  return [...fuels].sort(
    (a, b) =>
      a.odometer - b.odometer || (parseTimeMs(a.date) ?? 0) - (parseTimeMs(b.date) ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Sorted by odometer, each with its interval from the previous record */
export function getProcessedFuels(fuels: readonly Fuel[]): ProcessedFuel[] {
  const sorted = sortFuelsByOdometer(fuels);
  return sorted.map((item, idx) => {
    const prev = sorted[idx - 1];
    if (!prev) return { ...item, prevOdometer: null, prevDate: null, deltaKm: null, kml: null, isBaseline: true };
    const deltaKm = round1(item.odometer - prev.odometer);
    return {
      ...item,
      prevOdometer: prev.odometer,
      prevDate: prev.date,
      deltaKm,
      kml: intervalKml(deltaKm, item.liters),
      isBaseline: false,
    };
  });
}

/** Valid intervals: not the baseline first record and the economy can be computed */
export const validIntervals = (processed: readonly ProcessedFuel[]) => processed.filter((f) => !f.isBaseline && f.kml !== null);

type FuelEstimate = { kind: 'invalid' } | { kind: 'baseline' } | { kind: 'interval'; deltaKm: number; kml: number | null };

/** Live estimate in the fuel form: the previous record is the largest other odometer ≤ the input */
export function estimateFuel(fuels: readonly Fuel[], odometerRaw: string, litersRaw: string, excludeId: string | null): FuelEstimate {
  const odo = parseNumberInput(odometerRaw);
  if (odo.kind !== 'number') return { kind: 'invalid' };
  const others = fuels.filter((f) => f.id !== excludeId && f.odometer <= odo.value);
  if (others.length === 0) return { kind: 'baseline' };
  const deltaKm = round1(odo.value - Math.max(...others.map((f) => f.odometer)));
  const liters = parseNumberInput(litersRaw);
  return { kind: 'interval', deltaKm, kml: liters.kind === 'number' ? intervalKml(deltaKm, liters.value) : null };
}

// --- Deleting a record in the middle ------------------------------------------

/** Find the target and the next record by odometer; isMiddle: records on both sides, so the user picks merge or drop */
export function planFuelDeletion(fuels: readonly Fuel[], id: string) {
  const sorted = sortFuelsByOdometer(fuels);
  const idx = sorted.findIndex((f) => f.id === id);
  const target = sorted[idx];
  if (!target) return null;
  const next = sorted[idx + 1] ?? null;
  return { target, next, isMiddle: idx > 0 && next !== null };
}

/** 'merge': fold the liters into the next record; 'drop': just delete (the next record's economy is recomputed) */
export type FuelDeleteMode = 'merge' | 'drop';

/** Fold target's liters into next (cost stays with next) and return the new next */
export function mergeIntoNext(target: Fuel, next: Fuel): Fuel {
  return { ...next, liters: round2(next.liters + target.liters) };
}
