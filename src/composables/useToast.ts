import { reactive } from 'vue';

type ToastType = 'success' | 'error' | 'info';

interface ToastAction {
  label: string;
  run: () => void | Promise<void>;
}

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
  action?: ToastAction;
  /** Does not disappear on its own; shows a close button */
  sticky: boolean;
  leaving: boolean;
}

/** How long a normal toast stays */
const TOAST_MS = 2800;

const toasts = reactive<Toast[]>([]);
let seq = 0;

function dismiss(id: number): void {
  const t = toasts.find((x) => x.id === id);
  if (!t || t.leaving) return;
  t.leaving = true;
  setTimeout(() => {
    const idx = toasts.findIndex((x) => x.id === id);
    if (idx >= 0) toasts.splice(idx, 1);
  }, 220);
}

/** durationMs null: stays until the user presses the action or the close button */
function show(message: string, type: ToastType = 'info', opts: { action?: ToastAction; durationMs?: number | null } = {}): number {
  seq += 1;
  const id = seq;
  const sticky = opts.durationMs === null;
  toasts.push({ id, message, type, action: opts.action, sticky, leaving: false });
  if (!sticky) setTimeout(() => dismiss(id), opts.durationMs ?? TOAST_MS);
  return id;
}

export function useToast() {
  return { toasts, show, dismiss };
}
