<script setup lang="ts">
import { computed, ref } from 'vue';
import { useStore } from '../composables/useStore';
import RecordListCard from './RecordListCard.vue';
import RideForm from './RideForm.vue';
import { computeAvgSpeedKmh, rideDurationMinutes } from '../lib/ride';
import { formatDurationText, formatHm, NO_VALUE } from '../lib/util';

const { sortedRides } = useStore();
/** Sheet: null = closed; id null = add, otherwise edit that record */
const editor = ref<{ id: string | null } | null>(null);

const rows = computed(() =>
  sortedRides.value.map((ride) => {
    const mins = rideDurationMinutes(ride);
    const speed = computeAvgSpeedKmh(ride.distanceKm, mins);
    const start = formatHm(ride.startTime) || NO_VALUE;
    const end = formatHm(ride.endTime);
    return {
      id: ride.id,
      time: ride.startTime,
      timeText: end ? `${start} – ${end}` : `${start} 起`,
      note: ride.note,
      distanceKm: ride.distanceKm,
      durationText: mins !== null ? formatDurationText(mins) : NO_VALUE,
      speedText: speed !== null ? `${speed.toFixed(1)} km/h` : NO_VALUE,
    };
  }),
);
</script>

<template>
  <RecordListCard
    title="騎乘紀錄"
    empty-text="尚無騎乘紀錄"
    :rows="rows"
    :selected-id="editor?.id ?? null"
    @add="editor = { id: null }"
    @select="(id) => (editor = { id })"
  >
    <template #detail="{ row }">
      <span class="text-time">{{ row.durationText }}</span>
      <span class="px-1.5 text-fg-subtle">·</span>{{ row.speedText }}
    </template>
    <template #value="{ row }">
      <div class="num shrink-0 text-xl font-bold text-distance">
        {{ row.distanceKm.toFixed(1) }}<span class="ml-1 text-sm font-semibold opacity-70">km</span>
      </div>
    </template>

    <RideForm :target="editor" @close="editor = null" />
  </RecordListCard>
</template>
