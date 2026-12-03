<script setup lang="ts">
import { useToast, type Toast } from '../composables/useToast';

const { toasts, dismiss } = useToast();

const colorMap = {
  success: 'border-fg-subtle/60 bg-selected text-fg',
  error: 'border-danger/50 bg-selected text-danger',
  info: 'border-fg-subtle/60 bg-selected text-fg',
} as const;

async function runAction(t: Toast): Promise<void> {
  const action = t.action;
  dismiss(t.id);
  if (action) await action.run();
}
</script>

<template>
  <div
    class="toast-host pointer-events-none fixed right-4 bottom-5 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-96"
    aria-live="polite"
  >
    <div
      v-for="t in toasts"
      :key="t.id"
      :role="t.type === 'error' ? 'alert' : 'status'"
      class="pointer-events-auto flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg shadow-canvas/60 transition-all duration-200 sm:text-base"
      :class="[colorMap[t.type], t.leaving ? 'translate-y-1.5 opacity-0' : 'opacity-100']"
    >
      <span class="flex-1 whitespace-pre-line">{{ t.message }}</span>
      <button
        v-if="t.action"
        type="button"
        class="shrink-0 rounded-lg border border-current/40 px-2.5 py-1 text-sm font-bold hover:bg-fg/10"
        @click="runAction(t)"
      >
        {{ t.action.label }}
      </button>
      <button
        v-if="t.sticky"
        type="button"
        class="-mr-1 shrink-0 rounded-lg px-1.5 py-0.5 text-base leading-none opacity-70 hover:opacity-100"
        aria-label="關閉"
        @click="dismiss(t.id)"
      >
        ×
      </button>
    </div>
  </div>
</template>

<style>
/* While a sheet is open, move to the top so the sheet's bottom buttons stay visible */
:root[data-sheet] .toast-host {
  top: max(1rem, env(safe-area-inset-top));
  bottom: auto;
}
</style>
