// Data shapes as stored in IndexedDB

export type DistanceMode = 'odo' | 'delta';

/** The running ride (at most one) */
export interface ActiveRide {
  id: string;
  /** Local time YYYY-MM-DDTHH:mm:ss */
  startTime: string;
  startOdo: number | null;
  note: string;
  /** Total ms of finished pauses */
  pausedMs: number;
  /** While paused: when pause was pressed, YYYY-MM-DDTHH:mm:ss; null while riding */
  pausedAt: string | null;
}

export interface Ride {
  id: string;
  /** Local time, to the second (timer) or the minute (form) */
  startTime: string;
  /** Same format; '' means not finished (a record without an end time) */
  endTime: string;
  distanceMode: DistanceMode;
  startOdo: number | null;
  endOdo: number | null;
  /** km, 0.1; every distance statistic uses this */
  distanceKm: number;
  note: string;
  /** Total paused minutes (0.01); ride duration = end − start − paused */
  pausedMins: number;
}

export interface Fuel {
  id: string;
  /** Local time YYYY-MM-DDTHH:mm */
  date: string;
  /** Odometer reading km, 0.1 */
  odometer: number;
  /** L, 0.01 */
  liters: number;
  /** Whole NT dollars; null when not entered */
  cost: number | null;
  note: string;
}

export interface AppData {
  activeRide: ActiveRide | null;
  rides: Ride[];
  fuels: Fuel[];
}
