import { computed, nextTick, ref, watch, type ComponentPublicInstance } from 'vue';
import { useVirtualizer } from '@tanstack/vue-virtual';
import { groupByDay } from '../lib/util';
import { useTab } from './useTab';

/** What a list row must provide: its id, the time it is grouped by, and the first-line texts */
export interface RecordRow {
  id: string;
  time: string;
  timeText: string;
  note: string;
}

type DayListItem<T> = { kind: 'day'; key: string; label: string; first: boolean } | { kind: 'row'; key: string; row: T };

/**
 * A long list grouped by day, virtually scrolled inside a height-limited box: only rows near the viewport are drawn.
 * Bind setScrollEl to the scroll container (:ref) and measure to every row (:ref) so real heights are measured.
 */
export function useDayList<T extends RecordRow>(rows: () => readonly T[]) {
  const activeTab = useTab();

  const items = computed<DayListItem<T>[]>(() =>
    groupByDay(rows(), (row) => row.time).flatMap((g, i) => [
      { kind: 'day' as const, key: `day:${i}:${g.label}`, label: g.label, first: i === 0 },
      ...g.items.map((row) => ({ kind: 'row' as const, key: row.id, row })),
    ]),
  );

  const scrollEl = ref<HTMLElement | null>(null);

  const virtualizer = useVirtualizer(
    computed(() => ({
      count: items.value.length,
      getScrollElement: () => scrollEl.value,
      estimateSize: (i: number) => {
        const it = items.value[i];
        return it?.kind === 'day' ? (it.first ? 28 : 52) : 68;
      },
      getItemKey: (i: number) => items.value[i]?.key ?? i,
      overscan: 8,
    })),
  );

  const virtualItems = computed(() => virtualizer.value.getVirtualItems());
  const totalSize = computed(() => virtualizer.value.getTotalSize());

  /** Whether there is more content above / below the box (fades the edges) */
  const edges = ref({ top: false, bottom: false });
  function updateEdges(): void {
    const el = scrollEl.value;
    if (!el) return;
    const top = el.scrollTop > 1;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
    if (top !== edges.value.top || bottom !== edges.value.bottom) edges.value = { top, bottom };
  }

  function setScrollEl(el: Element | ComponentPublicInstance | null): void {
    const next = el instanceof HTMLElement ? el : null;
    if (next === scrollEl.value) return;
    scrollEl.value?.removeEventListener('scroll', updateEdges);
    next?.addEventListener('scroll', updateEdges, { passive: true });
    scrollEl.value = next;
  }

  function measure(el: Element | ComponentPublicInstance | null): void {
    if (el instanceof Element) virtualizer.value.measureElement(el);
  }

  // Re-measure when switching back to this tab (nothing is measurable while hidden); update the edges when the height changes
  watch(activeTab, () =>
    nextTick(() => {
      virtualizer.value.measure();
      updateEdges();
    }),
  );
  watch(totalSize, () => nextTick(updateEdges));

  return { items, setScrollEl, edges, virtualItems, totalSize, measure };
}
