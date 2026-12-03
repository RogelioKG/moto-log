<script setup lang="ts">
import { useTab, type TabName } from '../composables/useTab';

const activeTab = useTab();
const base = import.meta.env.BASE_URL;

const tabs: { name: TabName; label: string }[] = [
  { name: 'ride', label: '騎乘' },
  { name: 'fuel', label: '加油' },
  { name: 'charts', label: '圖表' },
];
</script>

<template>
  <header class="sticky top-0 z-30 border-b border-line bg-canvas">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="flex h-14 items-center justify-between gap-3 md:h-16">
        <!-- Brand -->
        <div class="flex min-w-0 items-center gap-3">
          <img :src="`${base}favicon.svg`" class="h-10 w-10 shrink-0" alt="" />
          <h1 class="truncate text-base font-bold tracking-tight text-fg sm:text-lg">騎乘油耗</h1>
        </div>

        <!-- Desktop tabs -->
        <nav class="hidden items-center gap-1 rounded-xl border border-line bg-surface p-1 md:flex" aria-label="主要功能分頁">
          <button
            v-for="t in tabs"
            :key="t.name"
            type="button"
            class="rounded-lg px-3.5 py-1.5 text-sm transition"
            :class="activeTab === t.name ? 'bg-selected font-semibold text-fg' : 'font-medium text-fg-muted hover:text-fg'"
            :aria-current="activeTab === t.name ? 'page' : undefined"
            @click="activeTab = t.name"
          >
            {{ t.label }}
          </button>
        </nav>
      </div>

      <!-- Mobile tab bar -->
      <div class="mb-2.5 flex items-center gap-1 rounded-xl border border-line bg-surface p-1 md:hidden">
        <button
          v-for="t in tabs"
          :key="t.name"
          type="button"
          class="flex-1 rounded-lg py-1.5 text-sm transition"
          :class="activeTab === t.name ? 'bg-selected font-semibold text-fg' : 'font-medium text-fg-muted'"
          :aria-current="activeTab === t.name ? 'page' : undefined"
          @click="activeTab = t.name"
        >
          {{ t.label }}
        </button>
      </div>
    </div>
  </header>
</template>
