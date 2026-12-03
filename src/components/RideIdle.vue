<script setup lang="ts">
import { computed, ref } from 'vue';
import { useStore } from '../composables/useStore';
import { useNow } from '../composables/useNow';
import { useBusy } from '../composables/useBusy';
import { getSuggestedStartOdometer } from '../lib/ride';
import { formatHhMmSs } from '../lib/util';
import BaseCard from './BaseCard.vue';
import Icon from './Icon.vue';
import TextField from './TextField.vue';

/** Idle ride card: wall clock, optional start odometer and route, start button */
const store = useStore();
const { state } = store;
const now = useNow();
const { busy, run } = useBusy();

const startOdo = ref('');
const note = ref('');

const clockText = computed(() => {
  const d = new Date(now.value);
  return formatHhMmSs(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds());
});
// The latest recorded odometer, shown as the placeholder
const suggestion = computed(() => getSuggestedStartOdometer(state.data));
const placeholder = computed(() => (suggestion.value !== null ? suggestion.value.toFixed(1) : ''));

function onStart(): Promise<void> {
  return run(() => store.startRide(startOdo.value, note.value));
}
</script>

<template>
  <BaseCard title="準備出發">
    <template #aside>{{ clockText }}</template>

    <div class="space-y-3">
      <TextField
        id="preStartOdo"
        v-model="startOdo"
        label="起始里程 km"
        numeric="decimal"
        tone="distance"
        large
        :placeholder="placeholder"
      />
      <TextField id="preRideNote" v-model="note" label="路線" placeholder="選填" :maxlength="60" />

      <button type="button" :disabled="!state.ready || busy" class="btn btn-primary h-13 w-full text-base" @click="onStart">
        <Icon name="play" class="h-4 w-4" />
        開始騎車
      </button>
    </div>
  </BaseCard>
</template>
