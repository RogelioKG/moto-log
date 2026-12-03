<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';
import { useConfirm } from '../composables/useConfirm';
import { useReturnFocus } from '../composables/useReturnFocus';

const { current } = useConfirm();
const cancelBtn = ref<HTMLButtonElement | null>(null);

const toneClass = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  danger: 'bg-danger text-on-action hover:brightness-110',
} as const;

// After closing, focus returns to the element focused before (e.g. a button in a sheet)
useReturnFocus(() => current.value !== null);

watch(current, async (v) => {
  if (!v) return;
  await nextTick();
  cancelBtn.value?.focus();
});

function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') current.value?.resolve(null);
}
</script>

<template>
  <div
    v-if="current"
    class="fixed inset-0 z-[60] flex items-end justify-center bg-canvas/75 p-4 sm:items-center"
    @click.self="current.resolve(null)"
    @keydown="onKeydown"
  >
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      class="w-full max-w-md space-y-3 rounded-2xl border border-line-strong bg-surface p-4 shadow-xl shadow-canvas/60"
    >
      <h2 id="confirm-title" class="text-base font-bold text-fg">{{ current.title }}</h2>
      <p class="text-base whitespace-pre-line text-fg-muted">{{ current.message }}</p>
      <div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          ref="cancelBtn"
          type="button"
          class="rounded-xl border border-line-strong px-4 py-2.5 text-base font-semibold text-fg transition hover:bg-selected"
          @click="current.resolve(null)"
        >
          取消
        </button>
        <button
          v-for="c in current.choices"
          :key="c.value"
          type="button"
          class="rounded-xl px-4 py-2.5 text-base font-bold transition active:scale-[0.99]"
          :class="toneClass[c.tone ?? 'primary']"
          @click="current.resolve(c.value)"
        >
          {{ c.label }}
        </button>
      </div>
    </div>
  </div>
</template>
