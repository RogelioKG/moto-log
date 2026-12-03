<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DistanceMode } from '../types';
import { useStore } from '../composables/useStore';
import { useToast } from '../composables/useToast';
import { useConfirm } from '../composables/useConfirm';
import { onAppResume } from '../composables/useNow';
import { computeAvgSpeedKmh, computeDurationMinutes, resolveManualRideDistance } from '../lib/ride';
import { formatDurationText, keepOriginalTime, NO_VALUE, toLocalDatetimeValue } from '../lib/util';
import { useBusy } from '../composables/useBusy';
import RecordSheet from './RecordSheet.vue';
import DateTimeField from './DateTimeField.vue';
import TextField from './TextField.vue';

/** Add / edit ride sheet. target: null = closed; id null = add, otherwise edit that record */
const props = defineProps<{ target: { id: string | null } | null }>();
const emit = defineEmits<{ close: [] }>();

const store = useStore();
const { state } = store;
const toast = useToast();
const dialog = useConfirm();
const { busy, run } = useBusy();

const startTime = ref('');
const endTime = ref('');
const mode = ref<DistanceMode>('odo');
const startOdo = ref('');
const endOdo = ref('');
const deltaKm = ref('');
const note = ref('');
/** Editing a delta-mode record that still has odometers (e.g. finished without an end odometer) keeps its startOdo / endOdo */
const preservedOdo = ref<{ startOdo: number | null; endOdo: number | null } | null>(null);
/** The original time strings before editing (saved back as is when unchanged, so seconds are not lost) */
const originalTimes = ref<{ start: string; end: string } | null>(null);
/** The user changed the start time by hand; until then the default keeps following the current time */
const startTouched = ref(false);
/** Total paused minutes: 0 for a new record; editing keeps the record's value, which is not shown */
const pausedMins = ref(0);

const editId = computed(() => props.target?.id ?? null);
const isEditing = computed(() => editId.value !== null);

function resetForm(): void {
  // The end time starts empty, so a 1-minute record is not saved by mistake
  startTime.value = toLocalDatetimeValue();
  endTime.value = '';
  mode.value = 'odo';
  startOdo.value = '';
  endOdo.value = '';
  deltaKm.value = '';
  note.value = '';
  preservedOdo.value = null;
  originalTimes.value = null;
  startTouched.value = false;
  pausedMins.value = 0;
}

/** Adding with an untouched start time: refresh the default to now when returning to the foreground */
onAppResume(() => {
  if (props.target && !isEditing.value && !startTouched.value) startTime.value = toLocalDatetimeValue();
});

function loadForEdit(id: string): void {
  const r = state.data.rides.find((x) => x.id === id);
  if (!r) return;
  // Keep the seconds (a field with seconds shows them via step=1)
  startTime.value = r.startTime;
  endTime.value = r.endTime;
  originalTimes.value = { start: r.startTime, end: r.endTime };
  pausedMins.value = r.pausedMins;
  note.value = r.note;
  mode.value = r.distanceMode;
  if (r.distanceMode === 'delta') {
    deltaKm.value = String(r.distanceKm);
    preservedOdo.value = r.startOdo !== null || r.endOdo !== null ? { startOdo: r.startOdo, endOdo: r.endOdo } : null;
  } else {
    startOdo.value = r.startOdo !== null ? String(r.startOdo) : '';
    endOdo.value = r.endOdo !== null ? String(r.endOdo) : '';
  }
}

// On open (sync: still inside the click, so the fields are filled before rendering)
watch(
  () => props.target,
  (t) => {
    if (!t) return;
    resetForm();
    if (t.id) loadForEdit(t.id);
  },
  { flush: 'sync' },
);

function setNow(target: 'start' | 'end'): void {
  if (target === 'start') {
    startTime.value = toLocalDatetimeValue();
    startTouched.value = false;
  } else endTime.value = toLocalDatetimeValue();
}

// --- Preview (shares resolveManualRideDistance with saving) ---
const distance = computed(() => resolveManualRideDistance(mode.value, startOdo.value, endOdo.value, deltaKm.value));
const previewKm = computed(() => (distance.value.kind === 'ok' ? distance.value.distanceKm : 0));
const previewMins = computed(() => computeDurationMinutes(startTime.value, endTime.value, pausedMins.value));
const previewDuration = computed(() => {
  if (previewMins.value !== null) {
    const speed = computeAvgSpeedKmh(previewKm.value, previewMins.value);
    return {
      text: formatDurationText(previewMins.value),
      cls: 'text-time',
      speed: speed !== null ? `${speed.toFixed(1)} km/h` : '',
    };
  }
  if (startTime.value && endTime.value) return { text: '結束早於開始', cls: 'text-danger', speed: '' };
  return { text: '尚未結束', cls: 'text-fg-subtle', speed: '' };
});

async function onSubmit(): Promise<void> {
  if (busy.value) return;
  if (!startTime.value) {
    toast.show('請填出發時間', 'error');
    return;
  }
  if (endTime.value && previewMins.value === null) {
    toast.show('結束早於開始', 'error');
    return;
  }
  const d = distance.value;
  if (d.kind === 'error') {
    toast.show(d.message, 'error');
    return;
  }
  if (d.incomplete) {
    const ok = await dialog.confirm('里程未填完整', '這趟會記為 0 km', '仍要儲存');
    if (!ok) return;
  }
  const keep = mode.value === 'delta' ? preservedOdo.value : null;
  const fields = {
    startTime: keepOriginalTime(startTime.value, originalTimes.value?.start),
    endTime: endTime.value ? keepOriginalTime(endTime.value, originalTimes.value?.end) : '',
    distanceMode: mode.value,
    startOdo: keep ? keep.startOdo : d.startOdo,
    endOdo: keep ? keep.endOdo : d.endOdo,
    distanceKm: d.distanceKm,
    note: note.value.trim(),
    pausedMins: pausedMins.value,
  };
  await run(async () => {
    if (await store.saveRide(fields, editId.value)) emit('close');
  });
}

function onDelete(): Promise<void> {
  const id = editId.value;
  return run(async () => {
    if (id && (await store.deleteRide(id))) emit('close');
  });
}

const modeBtn = (m: DistanceMode) =>
  mode.value === m
    ? 'rounded-md px-2.5 py-1 text-sm font-semibold bg-selected text-fg transition'
    : 'rounded-md px-2.5 py-1 text-sm font-medium text-fg-muted hover:text-fg transition';
</script>

<template>
  <RecordSheet
    :open="target !== null"
    :title="isEditing ? '編輯騎乘' : '新增騎乘'"
    :is-editing="isEditing"
    :busy="busy"
    @close="emit('close')"
    @submit="onSubmit"
    @delete="onDelete"
  >
    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label for="rideStartTime" class="field-label">出發時間</label>
        <button type="button" class="btn btn-sm btn-secondary" @click="setNow('start')">現在</button>
      </div>
      <DateTimeField id="rideStartTime" v-model="startTime" @input="startTouched = true" />
    </div>

    <div class="space-y-1">
      <div class="flex items-center justify-between">
        <label for="rideEndTime" class="field-label">結束時間</label>
        <button type="button" class="btn btn-sm btn-secondary" @click="setNow('end')">現在</button>
      </div>
      <DateTimeField id="rideEndTime" v-model="endTime" placeholder="未填" />
    </div>

    <div class="space-y-2.5 rounded-xl bg-canvas p-3">
      <div class="flex items-center justify-between">
        <span class="field-label">里程</span>
        <div class="flex rounded-lg border border-line bg-surface p-0.5">
          <button type="button" :class="modeBtn('odo')" @click="mode = 'odo'">起訖</button>
          <button type="button" :class="modeBtn('delta')" @click="mode = 'delta'">里程差</button>
        </div>
      </div>

      <div v-if="mode === 'odo'" class="grid grid-cols-2 gap-2.5">
        <TextField id="rideStartOdo" v-model="startOdo" label="出發里程 km" numeric="decimal" tone="distance" inset />
        <TextField id="rideEndOdo" v-model="endOdo" label="結束里程 km" numeric="decimal" tone="distance" inset />
      </div>
      <TextField v-else id="rideDeltaKm" v-model="deltaKm" label="本次里程 km" numeric="decimal" tone="distance" inset />

      <dl class="num grid grid-cols-3 gap-2 border-t border-line pt-2.5">
        <div>
          <dt class="text-sm text-fg-muted">里程</dt>
          <dd class="text-base font-semibold text-distance">{{ previewKm.toFixed(1) }} km</dd>
        </div>
        <div>
          <dt class="text-sm text-fg-muted">時長</dt>
          <dd class="text-base font-semibold" :class="previewDuration.cls">{{ previewDuration.text }}</dd>
        </div>
        <div>
          <dt class="text-sm text-fg-muted">均速</dt>
          <dd class="text-base font-semibold" :class="previewDuration.speed ? 'text-fg' : 'text-fg-subtle'">
            {{ previewDuration.speed || NO_VALUE }}
          </dd>
        </div>
      </dl>
    </div>

    <TextField id="rideNote" v-model="note" label="路線" placeholder="選填" :maxlength="60" />
  </RecordSheet>
</template>
