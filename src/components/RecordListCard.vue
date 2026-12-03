<script setup lang="ts" generic="T extends RecordRow">
import BaseCard from './BaseCard.vue';
import Icon from './Icon.vue';
import { useDayList, type RecordRow } from '../composables/useDayList';

/**
 * Record list card: the count after the title and an add button on the right, empty state, and a day-grouped, virtually scrolled list.
 * Each row shows its time and note; slot detail fills the second line, slot value the right side.
 * The default slot is for the add / edit sheet.
 */
const props = defineProps<{ title: string; emptyText: string; rows: T[]; selectedId: string | null }>();
const emit = defineEmits<{ add: []; select: [id: string] }>();
defineSlots<{ detail(p: { row: T }): unknown; value(p: { row: T }): unknown; default(): unknown }>();

const { setScrollEl, edges, virtualItems, items, totalSize, measure } = useDayList(() => props.rows);
</script>

<template>
  <BaseCard :title="title">
    <template #meta>{{ rows.length }}</template>
    <template #aside>
      <button type="button" class="btn btn-sm btn-secondary gap-1 pl-2 text-fg" @click="emit('add')">
        <Icon name="plus" class="h-3.5 w-3.5" />
        新增
      </button>
    </template>

    <div v-if="rows.length === 0" class="py-10 text-center text-base text-fg-muted">{{ emptyText }}</div>

    <div
      v-else
      :ref="setScrollEl"
      class="scroll-fade -mx-2 max-h-[70dvh] overflow-y-auto overscroll-contain"
      :style="{ '--fade-top': edges.top ? '24px' : '0px', '--fade-bottom': edges.bottom ? '32px' : '0px' }"
    >
      <div class="relative" :style="{ height: `${totalSize}px` }">
        <div
          v-for="v in virtualItems"
          :key="String(v.key)"
          :ref="measure"
          :data-index="v.index"
          class="absolute inset-x-0 top-0"
          :style="{ transform: `translateY(${v.start}px)` }"
        >
          <template v-for="it in [items[v.index]!]" :key="it.key">
            <h3 v-if="it.kind === 'day'" class="num px-2 pb-1.5 text-sm font-medium text-fg-subtle" :class="it.first ? '' : 'pt-6'">
              {{ it.label }}
            </h3>
            <button
              v-else
              type="button"
              class="flex w-full items-center justify-between gap-3 border-t border-line px-2 py-3 text-left transition hover:bg-selected/60 active:bg-selected"
              :class="selectedId === it.row.id ? 'bg-selected' : ''"
              @click="emit('select', it.row.id)"
            >
              <div class="min-w-0">
                <div class="flex items-baseline gap-2">
                  <span class="num shrink-0 text-base font-semibold text-fg">{{ it.row.timeText }}</span>
                  <span v-if="it.row.note" class="truncate text-sm text-fg-muted">{{ it.row.note }}</span>
                </div>
                <div class="num mt-0.5 text-sm text-fg-muted">
                  <slot name="detail" :row="it.row" />
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-1.5">
                <slot name="value" :row="it.row" />
                <Icon name="chevron" :stroke="2.4" class="h-4 w-4 shrink-0 text-fg-subtle" />
              </div>
            </button>
          </template>
        </div>
      </div>
    </div>

    <slot />
  </BaseCard>
</template>
