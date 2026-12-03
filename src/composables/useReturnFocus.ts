import { watch } from 'vue';

/**
 * Remember the focused element when isOpen turns true and focus it again when isOpen turns false,
 * so keyboard use (Tab, Esc) carries on where it was. Sync, so the element is captured while still inside the click,
 * before anything inside the overlay takes focus; call it before other open watchers.
 */
export function useReturnFocus(isOpen: () => boolean): void {
  let returnFocus: HTMLElement | null = null;
  watch(
    () => Boolean(isOpen()),
    (open) => {
      if (open) {
        returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        return;
      }
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      returnFocus = null;
    },
    { flush: 'sync' },
  );
}
