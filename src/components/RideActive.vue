<script setup lang="ts">
import { computed, ref } from 'vue';
import type { ActiveRide } from '../types';
import { useStore } from '../composables/useStore';
import { useNow } from '../composables/useNow';
import { useBusy } from '../composables/useBusy';
import { useToast } from '../composables/useToast';
import { activeElapsedMs } from '../lib/ride';
import { formatHhMmSs, parseNumberInput, round1 } from '../lib/util';
import BaseCard from './BaseCard.vue';
import HoldButton from './HoldButton.vue';
import Icon from './Icon.vue';
import TextField from './TextField.vue';

/**
 * Running / paused ride card. Holding the abandon button drives the whole card through --hold;
 * when the hold completes it emits abandon, and exiting plays the exit animation while the parent abandons the ride.
 */
const props = defineProps<{ active: ActiveRide; exiting: boolean }>();
const emit = defineEmits<{ abandon: [] }>();

const store = useStore();
const { state, finishBasis: basis } = store;
const toast = useToast();
const now = useNow();
const { busy, run } = useBusy();

const endInput = ref('');
/** Hold-to-abandon progress, 0 to 1 */
const holdProgress = ref(0);
const disabled = computed(() => !state.ready || busy.value || props.exiting);

const paused = computed(() => Boolean(props.active.pausedAt));
/** Excludes paused time; frozen while paused */
const elapsedText = computed(() => formatHhMmSs(activeElapsedMs(props.active, now.value) / 1000));
/** Start time as HH:mm */
const startClock = computed(() => props.active.startTime.slice(11, 16));

const preview = computed<{ text: string; cls: string }>(() => {
  const b = basis.value;
  const p = parseNumberInput(endInput.value);
  if (!b || p.kind !== 'number') return { text: '0.0 km', cls: 'text-distance' };
  if (b.kind === 'trip') return { text: `${round1(p.value).toFixed(1)} km`, cls: 'text-distance' };
  const diff = round1(round1(p.value) - b.startOdo);
  return diff >= 0 ? { text: `${diff.toFixed(1)} km`, cls: 'text-distance' } : { text: '低於起始里程', cls: 'text-danger' };
});

function onFinish(): Promise<void> {
  return run(() => store.finishRide(endInput.value));
}

function onTogglePause(): Promise<void> {
  return run(() => store.togglePause());
}
</script>

<template>
  <BaseCard
    class="hold-card"
    :class="{ 'is-holding': holdProgress > 0 || exiting, 'is-exiting': exiting }"
    :style="{ '--hold': exiting ? 1 : holdProgress }"
  >
    <!-- Hold progress: fills the card outline clockwise -->
    <span class="hold-ring" aria-hidden="true"></span>
    <template #title>
      <span class="inline-flex items-center gap-2" role="status">
        <Icon v-if="paused" name="pause" :stroke="3" class="h-3.5 w-3.5 text-fg" />
        <span v-else class="h-2 w-2 animate-pulse rounded-full bg-time"></span>
        {{ paused ? '已暫停' : '騎乘中' }}
      </span>
    </template>
    <template #aside>
      <HoldButton
        v-model:progress="holdProgress"
        :disabled="disabled"
        class="btn btn-sm btn-danger"
        @confirm="emit('abandon')"
        @tap="toast.show('長按放棄', 'info')"
      >
        <Icon name="x" class="h-3.5 w-3.5" />
        長按放棄
      </HoldButton>
    </template>

    <div class="hold-fade">
      <div
        class="num text-5xl leading-none font-semibold tracking-tight transition-colors sm:text-6xl"
        :class="paused ? 'text-fg-muted motion-safe:animate-pulse' : 'text-time'"
      >
        {{ elapsedText }}
      </div>
      <div class="num mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-fg-muted">
        <span>開始 <span class="font-medium text-fg">{{ startClock }}</span></span>
        <span v-if="basis && basis.kind !== 'trip'">
          起始 <span class="font-medium text-distance">{{ basis.startOdo.toFixed(1) }} km</span>
        </span>
        <span v-if="active.note" class="max-w-full truncate">路線 <span class="font-medium text-fg">{{ active.note }}</span></span>
      </div>
    </div>

    <TextField
      id="activeEndOdo"
      v-model="endInput"
      :label="basis?.kind === 'trip' ? '本趟里程 km' : '結束里程 km'"
      numeric="decimal"
      tone="distance"
      large
    >
      <template #aside>
        <span class="num text-fg-muted"> 行駛 <span class="font-semibold" :class="preview.cls">{{ preview.text }}</span> </span>
      </template>
    </TextField>

    <!-- Paused: resume is the primary action; riding: finish is -->
    <div class="grid grid-cols-5 gap-2.5">
      <button
        type="button"
        :disabled="disabled"
        class="btn col-span-2 h-13 text-base"
        :class="paused ? 'btn-primary' : 'btn-secondary'"
        @click="onTogglePause"
      >
        <Icon :name="paused ? 'play' : 'pause'" class="h-4 w-4" />
        {{ paused ? '繼續' : '暫停' }}
      </button>
      <button
        type="button"
        :disabled="disabled"
        class="btn col-span-3 h-13 text-base"
        :class="paused ? 'btn-secondary' : 'btn-primary'"
        @click="onFinish"
      >
        <Icon name="stop" class="h-4 w-4" />
        結束騎車
      </button>
    </div>
  </BaseCard>
</template>

<style scoped>
/* Hold to abandon: --hold (0 to 1) drives the whole card; on release it eases back to 0 */
@property --hold {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

.hold-card {
  position: relative;
  transform: scale(calc(1 - var(--hold) * 0.04));
  background-color: color-mix(in oklab, var(--color-danger) calc(var(--hold) * 14%), var(--color-surface));
  border-color: color-mix(in oklab, var(--color-danger) calc(var(--hold) * 40%), var(--color-line));
  transition: --hold 520ms cubic-bezier(0.16, 1, 0.3, 1);
}
.hold-card.is-holding {
  transition: none;
}

.hold-ring {
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  padding: 2px;
  pointer-events: none;
  background: conic-gradient(var(--color-danger) calc(var(--hold) * 1turn), transparent 0);
  -webkit-mask:
    linear-gradient(#000 0 0) content-box,
    linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask:
    linear-gradient(#000 0 0) content-box exclude,
    linear-gradient(#000 0 0);
}

.hold-fade {
  opacity: calc(1 - var(--hold) * 0.7);
  filter: blur(calc(var(--hold) * 1.5px));
}

.hold-card.is-exiting {
  animation: hold-exit 360ms cubic-bezier(0.5, 0, 0.75, 0) forwards;
}
@keyframes hold-exit {
  to {
    opacity: 0;
    transform: scale(0.88);
    filter: blur(3px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .hold-card {
    transform: none;
  }
  .hold-fade {
    opacity: 1;
    filter: none;
  }
  .hold-card.is-exiting {
    animation: hold-exit-fade 160ms linear forwards;
  }
}
@keyframes hold-exit-fade {
  to {
    opacity: 0;
  }
}
</style>
