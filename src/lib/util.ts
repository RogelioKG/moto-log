// Number, time, id and formatting helpers. Time strings are always local time without a zone (YYYY-MM-DDTHH:mm[:ss]).

const pad = (n: number): string => String(n).padStart(2, '0');
const ymd = (d: Date, sep: string): string => `${d.getFullYear()}${sep}${pad(d.getMonth() + 1)}${sep}${pad(d.getDate())}`;
const hm = (d: Date): string => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Shown where there is no value */
export const NO_VALUE = '—';

export const round1 = (v: number): number => Number(v.toFixed(1));
export const round2 = (v: number): number => Number(v.toFixed(2));

/**
 * Parse a numeric form field (fields are type="text" inputmode="decimal", so "1e" or "12..5" arrive verbatim and are invalid).
 * Only unsigned decimals such as 12, 12.5, .5 are accepted, so a negative number is invalid.
 */
type ParsedInput = { kind: 'empty' } | { kind: 'invalid' } | { kind: 'number'; value: number };

const DECIMAL_RE = /^(\d+(\.\d*)?|\.\d+)$/;

export function parseNumberInput(raw: string): ParsedInput {
  const s = raw.trim();
  if (s === '') return { kind: 'empty' };
  const n = Number(s);
  return DECIMAL_RE.test(s) && Number.isFinite(n) ? { kind: 'number', value: n } : { kind: 'invalid' };
}

/** `${prefix}_${Date.now()}_${5 random base36 chars}` */
export function generateId(prefix: 'ride' | 'fuel'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Local time → YYYY-MM-DDTHH:mm (datetime-local field format) */
export function toLocalDatetimeValue(d: Date = new Date()): string {
  return `${ymd(d, '-')}T${hm(d)}`;
}

/** Local time → YYYY-MM-DDTHH:mm:ss */
export function toLocalExactTimestamp(d: Date = new Date()): string {
  return `${toLocalDatetimeValue(d)}:${pad(d.getSeconds())}`;
}

/** Time string → epoch ms; empty or unparsable → null */
export function parseTimeMs(str: string | null | undefined): number | null {
  if (!str) return null;
  const ms = new Date(str).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function toDate(str: string | null | undefined): Date | null {
  const ms = parseTimeMs(str);
  return ms === null ? null : new Date(ms);
}

/** Whether the string has seconds */
export function hasSeconds(str: string): boolean {
  return str.length > 16;
}

/** Seconds → HH:MM:SS (hours are not capped; negatives become 0) */
export function formatHhMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** null →「尚未結束」; under 60 →「N 分鐘」; otherwise「H 小時 M 分鐘」(「H 小時」when M is 0) */
export function formatDurationText(totalMins: number | null): string {
  if (totalMins === null) return '尚未結束';
  const mins = Math.max(0, Math.round(totalMins));
  if (mins < 60) return `${mins} 分鐘`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h} 小時 ${rem} 分鐘` : `${h} 小時`;
}

/** Short chart date MM/DD */
export function formatShortDate(str: string): string {
  const d = toDate(str);
  return d ? `${pad(d.getMonth() + 1)}/${pad(d.getDate())}` : '--';
}

/** Time string → YYYY/MM/DD HH:MM (form field display, 24-hour); empty or unparsable → '' */
export function formatDateTimeField(str: string | null | undefined): string {
  const d = toDate(str);
  return d ? `${ymd(d, '/')} ${hm(d)}` : '';
}

/** Time string → HH:MM; empty or unparsable → '' */
export function formatHm(str: string | null | undefined): string {
  const d = toDate(str);
  return d ? hm(d) : '';
}

/**
 * When editing: if the field value and the original string are the same moment (the browser may drop :00 seconds),
 * return the original so saving does not change its seconds or format; if the field changed, return the field value.
 */
export function keepOriginalTime(fieldValue: string, original: string | null | undefined): string {
  if (!original || fieldValue === original) return original || fieldValue;
  const a = parseTimeMs(fieldValue);
  if (a !== null && a === parseTimeMs(original)) return original;
  // The field has minutes only, the original has seconds within the same minute: treat as unchanged
  if (!hasSeconds(fieldValue) && hasSeconds(original) && original.startsWith(fieldValue)) return original;
  return fieldValue;
}

const WEEKDAYS = '日一二三四五六';

/** Split an already sorted list into consecutive day groups (order kept); unparsable times go to「未填寫」 */
export function groupByDay<T>(items: readonly T[], timeOf: (item: T) => string): { label: string; items: T[] }[] {
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const item of items) {
    const d = toDate(timeOf(item));
    const key = d ? ymd(d, '-') : 'none';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, label: d ? `${ymd(d, '/')} 週${WEEKDAYS[d.getDay()]}` : '未填寫', items: [item] });
  }
  return groups;
}
