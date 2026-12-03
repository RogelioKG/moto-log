<script setup lang="ts">
/**
 * The shared card: border, radius, padding, title row (title + right-hand aside) and content.
 * Slot meta: quiet text right after the title on the same baseline (e.g. a count).
 * variant: section = a regular card with a white title; metric = a value card with a quiet grey label, the number as the hero, tighter padding
 */
withDefaults(defineProps<{ title?: string; variant?: 'section' | 'metric' }>(), { variant: 'section' });
</script>

<template>
  <section
    class="flex flex-col rounded-2xl border border-line bg-surface"
    :class="variant === 'metric' ? 'gap-1.5 px-3.5 py-3 sm:gap-2.5 sm:p-4' : 'gap-3 p-4'"
  >
    <header
      v-if="title || $slots.title || $slots.aside"
      class="flex items-center justify-between gap-3"
      :class="variant === 'metric' ? 'h-5 sm:h-6' : 'h-7'"
    >
      <div class="flex min-w-0 items-baseline gap-2">
        <h2
          class="min-w-0 truncate"
          :class="variant === 'metric' ? 'text-sm font-medium text-fg-muted' : 'text-base font-semibold text-fg'"
        >
          <slot name="title">{{ title }}</slot>
        </h2>
        <span v-if="$slots.meta" class="num shrink-0 text-sm text-fg-muted"><slot name="meta" /></span>
      </div>
      <div v-if="$slots.aside" class="num flex min-w-0 shrink-0 items-center gap-2 text-sm text-fg-muted">
        <slot name="aside" />
      </div>
    </header>
    <slot />
  </section>
</template>
