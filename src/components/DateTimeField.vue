<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatDateTimeField, hasSeconds } from '../lib/util';

/**
 * Date-time field: always shows 2026/12/03 19:34 (24-hour, independent of the browser locale);
 * clicking opens the browser's native picker. The value uses the datetime-local format (YYYY-MM-DDTHH:mm[:ss]).
 */
const model = defineModel<string>({ required: true });
defineProps<{ id?: string; placeholder?: string }>();
const emit = defineEmits<{ input: [] }>();

const native = ref<HTMLInputElement | null>(null);
const display = computed(() => formatDateTimeField(model.value));

function open(): void {
  try {
    native.value?.showPicker();
  } catch {
    // Browsers without showPicker: the click itself opens the picker
  }
}
</script>

<template>
  <div class="group relative">
    <div class="field num group-has-[input:focus]:border-fg-muted" :class="display ? 'text-fg' : 'text-fg-subtle'" aria-hidden="true">
      {{ display || placeholder || '&nbsp;' }}
    </div>
    <input
      :id="id"
      ref="native"
      v-model="model"
      type="datetime-local"
      :step="hasSeconds(model) ? 1 : undefined"
      class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      @click="open"
      @input="emit('input')"
    />
  </div>
</template>
