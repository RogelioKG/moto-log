<script setup lang="ts">
import { computed, ref } from 'vue';
import { useStore } from '../composables/useStore';
import RecordListCard from './RecordListCard.vue';
import FuelForm from './FuelForm.vue';
import { formatHm, NO_VALUE } from '../lib/util';

const { processedFuels } = useStore();
/** Sheet: null = closed; id null = add, otherwise edit that record */
const editor = ref<{ id: string | null } | null>(null);

const rows = computed(() =>
  [...processedFuels.value].reverse().map((item) => ({
    id: item.id,
    time: item.date,
    timeText: formatHm(item.date) || NO_VALUE,
    note: item.note,
    litersText: `${item.liters.toFixed(2)} L`,
    kmlText: item.isBaseline ? '首筆' : item.kml !== null ? item.kml.toFixed(2) : NO_VALUE,
    hasKml: !item.isBaseline && item.kml !== null,
    deltaText: item.deltaKm !== null && item.deltaKm >= 0 ? `${item.deltaKm.toFixed(1)} km` : null,
    costText: item.cost !== null ? `$${item.cost.toLocaleString()}` : null,
  })),
);
</script>

<template>
  <RecordListCard
    title="加油紀錄"
    empty-text="尚無加油紀錄"
    :rows="rows"
    :selected-id="editor?.id ?? null"
    @add="editor = { id: null }"
    @select="(id) => (editor = { id })"
  >
    <template #detail="{ row }">
      <span class="text-fuel">{{ row.litersText }}</span>
      <template v-if="row.costText">
        <span class="px-1.5 text-fg-subtle">·</span><span class="text-fuel">{{ row.costText }}</span>
      </template>
      <template v-if="row.deltaText">
        <span class="px-1.5 text-fg-subtle">·</span><span class="text-distance">{{ row.deltaText }}</span>
      </template>
    </template>
    <template #value="{ row }">
      <div v-if="row.hasKml" class="num shrink-0 text-xl font-bold text-efficiency">
        {{ row.kmlText }}<span class="ml-1 text-sm font-semibold opacity-70">km/L</span>
      </div>
      <div v-else class="shrink-0 text-sm text-fg-subtle">{{ row.kmlText }}</div>
    </template>

    <FuelForm :target="editor" @close="editor = null" />
  </RecordListCard>
</template>
