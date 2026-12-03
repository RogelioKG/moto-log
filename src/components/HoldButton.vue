<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';

/**
 * Hold-to-confirm button: holding for duration ms emits confirm; while held it fills left to right as progress.
 * Releasing early emits tap (to hint that a hold is needed); moving off the button or a system-cancelled gesture cancels.
 * v-model:progress exposes the 0 to 1 progress so the parent can animate along; when full it resets to 0, then emits confirm.
 */
const props = withDefaults(defineProps<{ duration?: number; disabled?: boolean }>(), { duration: 800, disabled: false });
const emit = defineEmits<{ confirm: []; tap: [] }>();
const progress = defineModel<number>('progress', { default: 0 });

const btn = ref<HTMLButtonElement | null>(null);
let startAt = 0;
let raf = 0;
let pointerId: number | null = null;
let keyHeld = false;

function tick(): void {
  const p = Math.min(1, (performance.now() - startAt) / props.duration);
  progress.value = p;
  if (p >= 1) {
    stop();
    emit('confirm');
    return;
  }
  raf = requestAnimationFrame(tick);
}

function start(): void {
  if (props.disabled || raf) return;
  startAt = performance.now();
  raf = requestAnimationFrame(tick);
}

function stop(): void {
  cancelAnimationFrame(raf);
  raf = 0;
  pointerId = null;
  keyHeld = false;
  progress.value = 0;
}

/** Release: before it is full, it counts as a tap */
function release(): void {
  if (!raf) return;
  stop();
  emit('tap');
}

function onPointerDown(e: PointerEvent): void {
  if (e.button !== 0 || props.disabled) return;
  pointerId = e.pointerId;
  btn.value?.setPointerCapture(e.pointerId);
  start();
}

function onPointerMove(e: PointerEvent): void {
  if (e.pointerId !== pointerId || !btn.value) return;
  const r = btn.value.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) stop();
}

function onPointerUp(e: PointerEvent): void {
  if (e.pointerId === pointerId) release();
}

function onPointerCancel(e: PointerEvent): void {
  if (e.pointerId === pointerId) stop();
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  if (e.repeat || keyHeld) return;
  keyHeld = true;
  start();
}

function onKeyUp(e: KeyboardEvent): void {
  if ((e.key !== 'Enter' && e.key !== ' ') || !keyHeld) return;
  e.preventDefault();
  release();
}

onBeforeUnmount(stop);
</script>

<template>
  <button
    ref="btn"
    type="button"
    :disabled="disabled"
    class="relative touch-none overflow-hidden select-none [-webkit-touch-callout:none]"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @lostpointercapture="onPointerCancel"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @blur="stop"
    @contextmenu.prevent
  >
    <span class="inline-flex items-center gap-1.5"><slot /></span>
    <!-- Progress: the same content in the fill colour on top, revealed from the left as progress grows -->
    <span
      aria-hidden="true"
      class="pointer-events-none absolute inset-0 flex items-center justify-center bg-danger text-on-action"
      :style="{ clipPath: `inset(0 ${100 - progress * 100}% 0 0)` }"
    >
      <span class="inline-flex items-center gap-1.5"><slot /></span>
    </span>
  </button>
</template>
