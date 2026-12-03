import { onScopeDispose, ref } from 'vue';

const now = ref(Date.now());
let timer: ReturnType<typeof setInterval> | null = null;
let users = 0;

/** Shared clock that ticks every second */
export function useNow() {
  users += 1;
  if (timer === null) timer = setInterval(() => (now.value = Date.now()), 1000);
  onScopeDispose(() => {
    users -= 1;
    if (users === 0 && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  });
  return now;
}

/** Call cb when the page returns from the background (removed automatically when the component unmounts) */
export function onAppResume(cb: () => void): void {
  const handler = (): void => {
    if (document.visibilityState === 'visible') cb();
  };
  document.addEventListener('visibilitychange', handler);
  onScopeDispose(() => document.removeEventListener('visibilitychange', handler));
}
