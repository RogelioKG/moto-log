<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useStore } from '../composables/useStore';
import { useToast } from '../composables/useToast';
import { useBusy } from '../composables/useBusy';
import RecordSheet from './RecordSheet.vue';
import DateTimeField from './DateTimeField.vue';
import TextField from './TextField.vue';
import { estimateFuel } from '../lib/fuel';
import { keepOriginalTime, NO_VALUE, parseNumberInput, round1, round2, toLocalDatetimeValue } from '../lib/util';

/** Add / edit fuel sheet. target: null = closed; id null = add, otherwise edit that record */
const props = defineProps<{ target: { id: string | null } | null }>();
const emit = defineEmits<{ close: [] }>();

const store = useStore();
const { state } = store;
const toast = useToast();
const { busy, run } = useBusy();

/** Shown only when editing; a new record takes the moment save is pressed */
const date = ref('');
const odometer = ref('');
const liters = ref('');
const cost = ref('');
const note = ref('');
/** The original date string before editing (saved back as is when the field is unchanged) */
const originalDate = ref<string | null>(null);

const editId = computed(() => props.target?.id ?? null);
const isEditing = computed(() => editId.value !== null);

function resetForm(): void {
  date.value = '';
  odometer.value = '';
  liters.value = '';
  cost.value = '';
  note.value = '';
  originalDate.value = null;
}

// On open (sync: fill the fields before rendering)
watch(
  () => props.target,
  (t) => {
    if (!t) return;
    resetForm();
    const f = t.id ? state.data.fuels.find((x) => x.id === t.id) : null;
    if (!f) return;
    date.value = f.date;
    originalDate.value = f.date;
    odometer.value = String(f.odometer);
    liters.value = String(f.liters);
    cost.value = f.cost !== null ? String(f.cost) : '';
    note.value = f.note;
  },
  { flush: 'sync' },
);

const estimate = computed(() => estimateFuel(state.data.fuels, odometer.value, liters.value, editId.value));
const deltaText = computed(() => {
  const e = estimate.value;
  if (e.kind === 'invalid') return NO_VALUE;
  if (e.kind === 'baseline') return '首筆';
  return `${e.deltaKm.toFixed(1)} km`;
});
const kmlText = computed(() => {
  const e = estimate.value;
  if (e.kind === 'interval' && e.kml !== null) return `${e.kml.toFixed(2)} km/L`;
  return NO_VALUE;
});

async function onSubmit(): Promise<void> {
  if (busy.value) return;
  if (isEditing.value && !date.value) {
    toast.show('請填加油時間', 'error');
    return;
  }
  const odo = parseNumberInput(odometer.value);
  if (odo.kind !== 'number') {
    toast.show('總里程無效', 'error');
    return;
  }
  const lit = parseNumberInput(liters.value);
  if (lit.kind !== 'number' || round2(lit.value) <= 0) {
    toast.show('油量需大於 0', 'error');
    return;
  }
  const c = parseNumberInput(cost.value);
  if (c.kind === 'invalid') {
    toast.show('油資無效', 'error');
    return;
  }
  const fields = {
    date: isEditing.value ? keepOriginalTime(date.value, originalDate.value) : toLocalDatetimeValue(),
    odometer: round1(odo.value),
    liters: round2(lit.value),
    cost: c.kind === 'number' ? Math.round(c.value) : null,
    note: note.value.trim(),
  };
  await run(async () => {
    if (await store.saveFuel(fields, editId.value)) emit('close');
  });
}

function onDelete(): Promise<void> {
  const id = editId.value;
  return run(async () => {
    if (id && (await store.deleteFuel(id))) emit('close');
  });
}
</script>

<template>
  <RecordSheet
    :open="target !== null"
    :title="isEditing ? '編輯加油' : '新增加油'"
    :is-editing="isEditing"
    :busy="busy"
    :keyboard="!isEditing"
    @close="emit('close')"
    @submit="onSubmit"
    @delete="onDelete"
  >
    <div v-if="isEditing">
      <label for="fuelDate" class="field-label mb-1 block">加油時間</label>
      <DateTimeField id="fuelDate" v-model="date" />
    </div>

    <div class="grid grid-cols-2 gap-3">
      <TextField id="fuelOdometer" v-model="odometer" label="總里程 km" numeric="decimal" tone="distance" />
      <TextField id="fuelLiters" v-model="liters" label="油量 L" numeric="decimal" tone="fuel" />
    </div>

    <TextField id="fuelCost" v-model="cost" label="油資 $" numeric="numeric" tone="fuel" placeholder="選填" />

    <div class="num space-y-1.5 rounded-xl bg-canvas p-3 text-sm">
      <div class="flex items-center justify-between">
        <span class="text-fg-muted">區間</span>
        <span class="font-semibold" :class="deltaText === NO_VALUE ? 'text-fg-subtle' : 'text-distance'">{{ deltaText }}</span>
      </div>
      <div class="flex items-center justify-between">
        <span class="text-fg-muted">油耗</span>
        <span class="font-semibold" :class="kmlText === NO_VALUE ? 'text-fg-subtle' : 'text-efficiency'">{{ kmlText }}</span>
      </div>
    </div>

    <TextField id="fuelNote" v-model="note" label="加油站" placeholder="選填" :maxlength="60" />
  </RecordSheet>
</template>
