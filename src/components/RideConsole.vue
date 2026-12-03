<script setup lang="ts">
import { computed, ref } from 'vue';
import { useStore } from '../composables/useStore';
import RideActive from './RideActive.vue';
import RideIdle from './RideIdle.vue';

/**
 * Switches between the idle and the running ride card, and runs the abandon sequence across both:
 * the running card plays its exit, the ride is abandoned, then the idle card enters with hold-enter.
 */
const store = useStore();
const { state } = store;

const active = computed(() => state.data.activeRide);
const exiting = ref(false);
const enterFromAbandon = ref(false);

/** Hold completed: let the card collapse and fade first, then abandon; on failure the card comes back */
async function onAbandon(): Promise<void> {
  if (exiting.value) return;
  exiting.value = true;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  await new Promise((r) => setTimeout(r, reduce ? 160 : 360));
  try {
    await store.cancelActiveRide();
    if (!state.data.activeRide) enterFromAbandon.value = true;
  } finally {
    exiting.value = false;
  }
}
</script>

<template>
  <RideIdle v-if="!active" :class="{ 'hold-enter': enterFromAbandon }" @animationend="enterFromAbandon = false" />
  <RideActive v-else :active="active" :exiting="exiting" @abandon="onAbandon" />
</template>

<style scoped>
.hold-enter {
  animation: hold-enter 420ms cubic-bezier(0.16, 1, 0.3, 1);
}
@keyframes hold-enter {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .hold-enter {
    animation: none;
  }
}
</style>
