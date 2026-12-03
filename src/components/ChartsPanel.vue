<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  CategoryScale,
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  ScatterController,
  Tooltip,
  type ChartConfiguration,
} from 'chart.js';
import { useStore } from '../composables/useStore';
import BaseCard from './BaseCard.vue';
import { buildRideFuelCorrelationData, type ScatterPoint } from '../lib/stats';

Chart.register(ScatterController, LineController, PointElement, LineElement, LinearScale, CategoryScale, Tooltip);

/** Chart colours come from the semantic tokens in style.css, so the same colour means the same thing everywhere */
function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
}

const c = {
  efficiency: token('efficiency'),
  surface: token('surface'),
  selected: token('selected'),
  line: token('line'),
  lineStrong: token('line-strong'),
  fg: token('fg'),
  muted: token('fg-muted'),
  subtle: token('fg-subtle'),
};

Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
Chart.defaults.font.size = 12;
Chart.defaults.color = c.muted;

const { sortedRides, processedFuels } = useStore();
const data = computed(() => buildRideFuelCorrelationData(sortedRides.value, processedFuels.value));

const scatterEl = ref<HTMLCanvasElement | null>(null);
const trendEl = ref<HTMLCanvasElement | null>(null);
const chartError = ref<string | null>(null);
let scatter: Chart<'scatter', ScatterPoint[]> | null = null;
let trend: Chart<'line', (number | null)[], string> | null = null;

/** The fuel row label "12/03・1234 km" shows only the date on the axis */
const shortLabel = (label: string) => label.split('・')[0];

const tooltip = {
  backgroundColor: c.selected,
  borderColor: c.lineStrong,
  borderWidth: 1,
  titleColor: c.fg,
  bodyColor: c.fg,
  titleFont: { weight: 600 as const },
  padding: 10,
  cornerRadius: 8,
  caretSize: 5,
  boxWidth: 8,
  boxHeight: 8,
  boxPadding: 4,
  usePointStyle: true,
};
// Horizontal grid lines only; the x axis draws just its base line
const valueAxis = {
  grace: '8%',
  border: { display: false },
  grid: { color: c.line, drawTicks: false },
  ticks: { maxTicksLimit: 5, padding: 8 },
};
const baseAxis = {
  border: { color: c.lineStrong },
  grid: { display: false },
  ticks: { padding: 6 },
};

function destroyAll(): void {
  scatter?.destroy();
  trend?.destroy();
  scatter = null;
  trend = null;
}

function create(scatterCanvas: HTMLCanvasElement, trendCanvas: HTMLCanvasElement): void {
  const d = data.value;
  const scatterConfig: ChartConfiguration<'scatter', ScatterPoint[]> = {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '騎乘',
          data: d.scatterPoints,
          backgroundColor: `${c.efficiency}d9`,
          borderColor: c.surface,
          borderWidth: 1,
          pointRadius: 4.5,
          pointHoverRadius: 6,
          hoverBackgroundColor: c.efficiency,
          hoverBorderColor: c.fg,
          hoverBorderWidth: 1.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltip,
          displayColors: false,
          callbacks: {
            title: (items) => (items[0]?.raw as ScatterPoint | undefined)?.label ?? '騎乘',
            label: (ctx) => `${ctx.parsed.x} 分鐘・${ctx.parsed.y} km/L`,
          },
        },
      },
      scales: {
        x: {
          ...baseAxis,
          type: 'linear',
          title: { display: true, text: '分鐘', color: c.subtle, padding: { top: 8 } },
          ticks: { ...baseAxis.ticks, maxTicksLimit: 6 },
        },
        y: valueAxis,
      },
    },
  };
  scatter = new Chart(scatterCanvas, scatterConfig);

  trend = new Chart(trendCanvas, {
    type: 'line',
    data: {
      labels: d.trendLabels,
      datasets: [
        {
          label: '每次',
          data: d.trendValues,
          borderColor: c.efficiency,
          borderWidth: 2,
          tension: 0,
          pointRadius: 3.5,
          pointHoverRadius: 5,
          pointBackgroundColor: c.efficiency,
          pointBorderColor: c.surface,
          pointBorderWidth: 2,
          pointHoverBackgroundColor: c.efficiency,
          pointHoverBorderColor: c.surface,
        },
        {
          label: '平均',
          data: d.cumulativeAvgValues,
          borderColor: c.subtle,
          borderWidth: 1.5,
          borderDash: [4, 4],
          tension: 0,
          pointRadius: 0,
          pointHoverRadius: 3.5,
          pointBackgroundColor: c.muted,
          pointBorderColor: c.muted,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          ...tooltip,
          callbacks: {
            label: (ctx) => (ctx.parsed.y === null ? '' : `${ctx.dataset.label} ${ctx.parsed.y.toFixed(2)} km/L`),
          },
        },
      },
      scales: {
        x: {
          ...baseAxis,
          ticks: {
            ...baseAxis.ticks,
            maxRotation: 0,
            autoSkipPadding: 16,
            callback(value) {
              return shortLabel(String(this.getLabelForValue(Number(value))));
            },
          },
        },
        y: valueAxis,
      },
    },
  });
}

/** Swap in the new data and redraw without animation, so returning to the app does not replay the charts */
function update(): void {
  if (!scatter || !trend) return;
  const d = data.value;
  scatter.data.datasets[0]!.data = d.scatterPoints;
  trend.data.labels = d.trendLabels;
  trend.data.datasets[0]!.data = d.trendValues;
  trend.data.datasets[1]!.data = d.cumulativeAvgValues;
  scatter.update('none');
  trend.update('none');
}

/** Build the charts the first time, update them in place afterwards; a failure shows a message instead of a blank */
function render(): void {
  if (!scatterEl.value || !trendEl.value) return;
  try {
    if (scatter && trend) update();
    else create(scatterEl.value, trendEl.value);
    chartError.value = null;
  } catch (err) {
    console.error('Failed to draw the charts:', err);
    destroyAll();
    chartError.value = '圖表無法顯示';
  }
}

onMounted(render);
watch(data, render);
onBeforeUnmount(destroyAll);
</script>

<template>
  <div class="grid grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
    <p v-if="chartError" role="alert" class="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-base text-danger lg:col-span-2">
      {{ chartError }}
    </p>

    <BaseCard title="每趟油耗">
      <template #aside>
        <span class="h-2 w-2 rounded-full bg-efficiency"></span>
        {{ data.scatterPoints.length }} 趟
      </template>
      <div>
        <div class="num text-xs text-fg-subtle">km/L</div>
        <div class="relative mt-1 h-64 w-full sm:h-72"><canvas ref="scatterEl"></canvas></div>
      </div>
    </BaseCard>

    <BaseCard title="油耗變化">
      <template #aside>
        <span class="flex items-center gap-1.5">
          <svg class="h-2 w-4 text-efficiency" viewBox="0 0 16 8" aria-hidden="true">
            <line x1="0" y1="4" x2="16" y2="4" stroke="currentColor" stroke-width="2" />
          </svg>
          每次
        </span>
        <span class="ml-1.5 flex items-center gap-1.5">
          <svg class="h-2 w-4 text-fg-subtle" viewBox="0 0 16 8" aria-hidden="true">
            <line x1="0" y1="4" x2="16" y2="4" stroke="currentColor" stroke-width="1.5" stroke-dasharray="4 3" />
          </svg>
          平均
        </span>
      </template>
      <div>
        <div class="num text-xs text-fg-subtle">km/L</div>
        <div class="relative mt-1 h-64 w-full sm:h-72"><canvas ref="trendEl"></canvas></div>
      </div>
    </BaseCard>
  </div>
</template>
