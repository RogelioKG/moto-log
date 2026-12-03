<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
import { useReturnFocus } from '../composables/useReturnFocus';
import Icon from './Icon.vue';

/**
 * Sheet: slides up from the bottom on phones, centred on desktop. The title row has a close button; Esc or a backdrop click closes.
 * On open, focus moves to the first field and the page behind stops scrolling (<html> gets data-sheet); on close, focus returns.
 * keyboard: set true when the first field is a text input, so phones raise the keyboard right in the click.
 */
const props = withDefaults(defineProps<{ open: boolean; title: string; keyboard?: boolean }>(), { keyboard: false });
const emit = defineEmits<{ close: [] }>();

const titleId = useId();
const panel = ref<HTMLElement | null>(null);
const body = ref<HTMLElement | null>(null);
const primer = ref<HTMLInputElement | null>(null);
/** Tracks the visual viewport (shrinks when the phone keyboard opens); null without visualViewport, which falls back to inset-0 */
const frame = ref<{ top: number; height: number } | null>(null);

const FIELDS = 'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
const FOCUSABLE = `${FIELDS}, button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])`;

function syncFrame(): void {
  const vv = window.visualViewport;
  frame.value = vv ? { top: vv.offsetTop, height: vv.height } : null;
}

function lockScroll(on: boolean): void {
  const root = document.documentElement;
  if (on) {
    const gap = window.innerWidth - root.clientWidth;
    root.style.overflow = 'hidden';
    root.dataset.sheet = '';
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
  } else {
    root.style.overflow = '';
    delete root.dataset.sheet;
    document.body.style.paddingRight = '';
  }
}

function attach(on: boolean): void {
  const vv = window.visualViewport;
  const fn = on ? 'addEventListener' : 'removeEventListener';
  vv?.[fn]('resize', syncFrame);
  vv?.[fn]('scroll', syncFrame);
}

// Registered first, so the opener is captured before the primer below takes focus
useReturnFocus(() => props.open);

// Sync phase (still inside the click): when a keyboard is wanted, focus the hidden field first, or iOS will not raise it
watch(
  () => props.open,
  (open) => {
    if (open && props.keyboard) primer.value?.focus({ preventScroll: true });
  },
  { flush: 'sync' },
);

watch(
  () => props.open,
  async (open) => {
    lockScroll(open);
    attach(open);
    if (open) {
      syncFrame();
      await nextTick();
      const first = body.value?.querySelector<HTMLElement>(FIELDS) ?? panel.value;
      first?.focus({ preventScroll: true });
    }
  },
);

onBeforeUnmount(() => {
  if (!props.open) return;
  lockScroll(false);
  attach(false);
});

/** Tab cycles within the sheet */
function onKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape') {
    e.stopPropagation();
    emit('close');
    return;
  }
  if (e.key !== 'Tab' || !panel.value) return;
  const list = [...panel.value.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  );
  if (list.length === 0) return;
  const first = list[0]!;
  const last = list[list.length - 1]!;
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}
</script>

<template>
  <Teleport to="body">
    <!-- Hidden field that raises the keyboard: invisible, takes no space, not in the Tab order -->
    <input
      ref="primer"
      type="text"
      inputmode="decimal"
      tabindex="-1"
      aria-hidden="true"
      class="pointer-events-none fixed top-0 left-0 h-px w-px text-base opacity-0"
    />
    <Transition name="sheet" :duration="{ enter: 380, leave: 220 }">
      <div
        v-if="open"
        class="fixed inset-x-0 z-40 flex items-end justify-center sm:items-center sm:p-6"
        :class="frame ? '' : 'inset-y-0'"
        :style="frame ? { top: `${frame.top}px`, height: `${frame.height}px` } : undefined"
        @keydown="onKeydown"
      >
        <div class="sheet-backdrop absolute inset-0 bg-canvas/80" aria-hidden="true" @click="emit('close')"></div>
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
          class="sheet-panel relative flex max-h-[92%] w-full flex-col rounded-t-2xl border-t border-line-strong bg-surface outline-none sm:max-h-full sm:max-w-md sm:rounded-2xl sm:border"
        >
          <header class="flex shrink-0 items-center justify-between gap-3 py-3 pr-2.5 pl-4">
            <h2 :id="titleId" class="text-base font-semibold text-fg">{{ title }}</h2>
            <button
              type="button"
              class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition hover:bg-selected hover:text-fg"
              aria-label="關閉"
              @click="emit('close')"
            >
              <Icon name="x" :stroke="2.25" class="h-4 w-4" />
            </button>
          </header>
          <div ref="body" class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4">
            <slot />
          </div>
          <footer
            v-if="$slots.footer"
            class="flex shrink-0 gap-3 border-t border-line px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style>
/* Enter: the backdrop fades in; the panel slides up on phones and rises slightly on desktop; exponential ease-out */
.sheet-enter-active .sheet-backdrop,
.sheet-leave-active .sheet-backdrop {
  transition: opacity 260ms ease-out;
}
.sheet-enter-active .sheet-panel {
  transition:
    transform 380ms cubic-bezier(0.16, 1, 0.3, 1),
    opacity 240ms ease-out;
}
.sheet-leave-active .sheet-panel {
  transition:
    transform 220ms cubic-bezier(0.4, 0, 1, 1),
    opacity 180ms ease-in;
}
.sheet-enter-from .sheet-backdrop,
.sheet-leave-to .sheet-backdrop {
  opacity: 0;
}
.sheet-enter-from .sheet-panel,
.sheet-leave-to .sheet-panel {
  transform: translateY(100%);
}
@media (width >= 40rem) {
  .sheet-enter-from .sheet-panel,
  .sheet-leave-to .sheet-panel {
    opacity: 0;
    transform: translateY(12px) scale(0.98);
  }
}
@media (prefers-reduced-motion: reduce) {
  .sheet-enter-from .sheet-panel,
  .sheet-leave-to .sheet-panel {
    opacity: 0;
    transform: none;
  }
}
</style>
