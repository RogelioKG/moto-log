<script setup lang="ts">
import { defineAsyncComponent } from 'vue';
import AppHeader from './components/AppHeader.vue';
import KpiBar from './components/KpiBar.vue';
import ToastHost from './components/ToastHost.vue';
import ConfirmDialog from './components/ConfirmDialog.vue';
import RideConsole from './components/RideConsole.vue';
import RideList from './components/RideList.vue';
import FuelList from './components/FuelList.vue';
import { useStore } from './composables/useStore';
import { useTab } from './composables/useTab';

// Chart.js is only needed on the charts tab; load it on demand to keep the main chunk small
const ChartsPanel = defineAsyncComponent(() => import('./components/ChartsPanel.vue'));

const { state } = useStore();
const activeTab = useTab();
</script>

<template>
  <div class="flex min-h-screen flex-col">
    <AppHeader />
    <ToastHost />
    <ConfirmDialog />

    <main class="mx-auto w-full max-w-7xl flex-1 space-y-2.5 px-4 pt-3 pb-4 sm:space-y-4 sm:px-6 sm:py-5 lg:px-8">
      <div v-if="state.fatal" role="alert" class="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-base font-semibold text-danger">
        {{ state.fatal }}
      </div>

      <KpiBar />

      <!-- Tab 1: rides -->
      <section v-show="activeTab === 'ride'" id="panel-ride">
        <div class="grid grid-cols-1 items-start gap-2.5 sm:gap-4 lg:grid-cols-12">
          <RideConsole class="lg:col-span-6" />
          <RideList class="lg:col-span-6" />
        </div>
      </section>

      <!-- Tab 2: fuel -->
      <section v-show="activeTab === 'fuel'" id="panel-fuel">
        <FuelList class="mx-auto w-full max-w-3xl" />
      </section>

      <!-- Tab 3: charts (Chart.js instances exist only while visible) -->
      <section v-if="activeTab === 'charts'" id="panel-charts">
        <ChartsPanel />
      </section>
    </main>
  </div>
</template>
