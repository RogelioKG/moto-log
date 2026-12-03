import { ref } from 'vue';

/** Re-entry guard for async actions: run() is ignored while a previous run is in flight; busy disables the buttons */
export function useBusy() {
  const busy = ref(false);
  async function run(fn: () => Promise<unknown>): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    try {
      await fn();
    } finally {
      busy.value = false;
    }
  }
  return { busy, run };
}
