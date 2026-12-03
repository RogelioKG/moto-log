import { shallowRef } from 'vue';

interface ConfirmChoice<T extends string> {
  value: T;
  label: string;
  tone?: 'primary' | 'danger';
}

interface ConfirmRequest {
  title: string;
  message: string;
  choices: ConfirmChoice<string>[];
  resolve: (value: string | null) => void;
}

const current = shallowRef<ConfirmRequest | null>(null);

/** Show the confirm dialog; resolves to the chosen value, or null when cancelled */
function ask<T extends string>(opts: { title: string; message: string; choices: ConfirmChoice<T>[] }): Promise<T | null> {
  current.value?.resolve(null);
  return new Promise<T | null>((resolve) => {
    current.value = {
      title: opts.title,
      message: opts.message,
      choices: opts.choices,
      resolve: (v) => {
        current.value = null;
        resolve(v as T | null);
      },
    };
  });
}

/** Shorthand with a single confirm button */
async function confirm(title: string, message: string, okLabel: string, tone: 'primary' | 'danger' = 'primary'): Promise<boolean> {
  return (await ask({ title, message, choices: [{ value: 'ok', label: okLabel, tone }] })) === 'ok';
}

export function useConfirm() {
  return { current, ask, confirm };
}
