<script setup lang="ts">
/**
 * Labelled single-line input.
 * numeric: keypad type and tabular digits; tone: data colour of the value; large: the ride console odometer;
 * inset: sits on a canvas-coloured panel, so the input uses the surface colour. Slot aside: right end of the label row.
 */
const model = defineModel<string>({ required: true });
defineProps<{
  id: string;
  label: string;
  numeric?: 'decimal' | 'numeric';
  tone?: 'distance' | 'fuel';
  large?: boolean;
  inset?: boolean;
  placeholder?: string;
  maxlength?: number;
}>();

const toneClass = { distance: 'text-distance', fuel: 'text-fuel' } as const;
</script>

<template>
  <div>
    <div v-if="$slots.aside" class="mb-1 flex items-baseline justify-between gap-2 text-sm">
      <label :for="id" class="field-label">{{ label }}</label>
      <slot name="aside" />
    </div>
    <label v-else :for="id" class="field-label mb-1 block">{{ label }}</label>
    <input
      :id="id"
      v-model="model"
      type="text"
      :inputmode="numeric"
      :autocomplete="numeric ? 'off' : undefined"
      :placeholder="placeholder"
      :maxlength="maxlength"
      class="field"
      :class="[tone ? toneClass[tone] : 'text-fg', { num: numeric, 'text-lg font-bold': large, 'bg-surface': inset }]"
    />
  </div>
</template>
