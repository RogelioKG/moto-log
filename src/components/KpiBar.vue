<script setup lang="ts">
import { computed } from 'vue';
import { computeKpis } from '../lib/stats';
import { NO_VALUE } from '../lib/util';
import { useStore } from '../composables/useStore';
import BaseCard from './BaseCard.vue';

const { sortedRides, processedFuels } = useStore();
const k = computed(() => computeKpis(sortedRides.value, processedFuels.value));

/** A value shown large to small: integer, decimals, unit */
interface Parts {
  int: string;
  frac: string;
  unit: string;
}

function parts(value: number, digits: number, unit: string): Parts {
  const [int = '', frac] = value.toFixed(digits).split('.');
  return { int, frac: frac ? `.${frac}` : '', unit };
}

/** Total time: an hour or more in decimal hours, so the number fits a half-width card */
function totalDuration(totalMins: number): Parts {
  const mins = Math.round(totalMins);
  return mins >= 60 ? parts(totalMins / 60, 1, '小時') : parts(Math.max(0, mins), 0, '分鐘');
}

const cards = computed<{ label: string; color: string; value: Parts | null; sub: string }[]>(() => [
  {
    label: '騎乘里程',
    color: 'text-distance',
    value: parts(k.value.totalKm, 1, 'km'),
    sub: `${k.value.rideCount} 趟`,
  },
  {
    label: '騎乘時間',
    color: 'text-time',
    value: totalDuration(k.value.totalMins),
    sub: `每趟 ${k.value.avgMinsPerRide} 分鐘・均速 ${
      k.value.overallAvgSpeed !== null ? `${k.value.overallAvgSpeed.toFixed(1)} km/h` : NO_VALUE
    }`,
  },
  {
    label: '平均油耗',
    color: 'text-efficiency',
    value: k.value.avgKml !== null ? parts(k.value.avgKml, 2, 'km/L') : null,
    sub: k.value.latestKml !== null ? `上次 ${k.value.latestKml.toFixed(2)} km/L` : '需 2 筆加油',
  },
  {
    label: '總加油量',
    color: 'text-fuel',
    value: parts(k.value.totalLiters, 2, 'L'),
    sub: `油資 $${k.value.totalCost.toLocaleString()}`,
  },
]);
</script>

<template>
  <div class="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
    <BaseCard v-for="c in cards" :key="c.label" :title="c.label" variant="metric">
      <div>
        <div v-if="c.value" class="num flex flex-wrap items-baseline gap-x-1 leading-none font-bold" :class="c.color">
          <span class="text-3xl/none sm:text-4xl/none">{{ c.value.int }}</span>
          <span v-if="c.value.frac" class="-ml-1 text-lg/none sm:text-xl/none">{{ c.value.frac }}</span>
          <span class="text-sm/none font-semibold opacity-70 sm:text-base/none">{{ c.value.unit }}</span>
        </div>
        <div v-else class="text-3xl leading-none font-medium text-fg-subtle sm:text-4xl" aria-label="無資料">{{ NO_VALUE }}</div>
        <div class="num mt-1.5 text-sm text-fg-muted sm:mt-2">{{ c.sub }}</div>
      </div>
    </BaseCard>
  </div>
</template>
