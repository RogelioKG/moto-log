// Statistics over all records: the KPI bar and the chart data.

import type { Ride } from '../types';
import { validIntervals, type ProcessedFuel } from './fuel';
import { computeAvgSpeedKmh, rideDurationMinutes } from './ride';
import { formatShortDate, parseTimeMs, round1, round2 } from './util';

// --- KPI ----------------------------------------------------------------------

export function computeKpis(rides: readonly Ride[], processed: readonly ProcessedFuel[]) {
  let totalKm = 0;
  let totalMins = 0;
  let timedKm = 0;
  let timedCount = 0;
  for (const r of rides) {
    totalKm += r.distanceKm;
    const m = rideDurationMinutes(r);
    if (m !== null) {
      totalMins += m;
      timedKm += r.distanceKm;
      timedCount += 1;
    }
  }

  const valid = validIntervals(processed);
  const calcKm = valid.reduce((s, f) => s + (f.deltaKm ?? 0), 0);
  const calcLiters = valid.reduce((s, f) => s + f.liters, 0);
  const hasFuel = calcKm > 0 && calcLiters > 0;

  return {
    totalKm: round1(totalKm),
    rideCount: rides.length,
    totalMins,
    avgMinsPerRide: timedCount > 0 ? Math.round(totalMins / timedCount) : 0,
    // Overall speed: the numerator only counts rides that have a duration, matching the denominator
    overallAvgSpeed: computeAvgSpeedKmh(timedKm, totalMins),
    avgKml: hasFuel ? round2(calcKm / calcLiters) : null,
    latestKml: hasFuel ? (valid[valid.length - 1]?.kml ?? null) : null,
    totalLiters: round2(processed.reduce((s, f) => s + f.liters, 0)),
    totalCost: processed.reduce((s, f) => s + (f.cost ?? 0), 0),
  };
}

// --- Rides vs. fuel economy (chart data) --------------------------------------

export interface ScatterPoint {
  x: number;
  y: number;
  label: string;
}

/**
 * Which interval a ride belongs to:
 * - the ride has an endOdo inside the fuel odometer range (min, max]: match by odometer, prevOdometer < endOdo ≤ odometer
 * - otherwise match by time: startTime ∈ [previous fuel date, this fuel date)
 * Times are parsed once up front, so the interval × ride loop only compares numbers.
 */
export function buildRideFuelCorrelationData(rides: readonly Ride[], processed: readonly ProcessedFuel[]) {
  const valid = validIntervals(processed);
  const odos = processed.map((f) => f.odometer);
  const minOdo = Math.min(...odos);
  const maxOdo = Math.max(...odos);

  const timed = rides.flatMap((r) => {
    const mins = rideDurationMinutes(r);
    if (mins === null) return [];
    // endOdo inside the fuel odometer range → matched by odometer, otherwise by time
    const odo = r.endOdo !== null && r.endOdo > minOdo && r.endOdo <= maxOdo ? r.endOdo : null;
    return [{ odo, start: parseTimeMs(r.startTime), mins, label: r.note || `里程 ${r.distanceKm.toFixed(1)} km` }];
  });

  const scatterPoints: ScatterPoint[] = [];
  for (const interval of valid) {
    const kml = interval.kml as number;
    const from = parseTimeMs(interval.prevDate);
    const to = parseTimeMs(interval.date);
    for (const r of timed) {
      const inside =
        r.odo !== null
          ? interval.prevOdometer !== null && r.odo > interval.prevOdometer && r.odo <= interval.odometer
          : r.start !== null && from !== null && to !== null && r.start >= from && r.start < to;
      if (inside) scatterPoints.push({ x: r.mins, y: kml, label: r.label });
    }
  }

  let runningKm = 0;
  let runningLiters = 0;
  const cumulativeAvgValues = valid.map((f) => {
    runningKm += f.deltaKm ?? 0;
    runningLiters += f.liters;
    return runningLiters > 0 && runningKm > 0 ? round2(runningKm / runningLiters) : null;
  });

  return {
    scatterPoints,
    // Labels use the fuel date and odometer, so they map straight to the fuel list rows
    trendLabels: valid.map((f) => `${formatShortDate(f.date)}・${f.odometer.toFixed(0)} km`),
    trendValues: valid.map((f) => f.kml),
    cumulativeAvgValues,
  };
}
