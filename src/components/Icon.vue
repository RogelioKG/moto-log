<script setup lang="ts">
/** Stroke icons on a 24×24 grid; size and colour come from the class (currentColor) */
withDefaults(defineProps<{ name: 'play' | 'pause' | 'stop' | 'x' | 'plus' | 'chevron'; stroke?: number }>(), { stroke: 2.5 });

const PATHS = {
  play: 'M7 4.5v15l12-7.5z',
  pause: 'M8 5v14M16 5v14',
  stop: 'M7.5 5.5h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  chevron: 'M9 5.25 15.75 12 9 18.75',
} as const;
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="PATHS[name]" />
  </svg>
</template>
