import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Modal layers of the admin (sheets, confirm dialogs), shown as native modal `<dialog>`s so the
 * browser keeps them in the top layer, makes the page behind them inert and traps focus.
 *
 * What this adds on top:
 * - **Escape** goes to the top layer only. A widget inside the layer that handles Escape itself
 *   (a listbox, a popover) calls `preventDefault()` and the layer leaves it alone. Cancelling the
 *   keydown also stops the browser from closing the dialog behind our back.
 * - **Outside click:** pointerdown *and* pointerup both on the backdrop. A text selection dragged out
 *   of the panel does not close it.
 * - **Focus** returns to the element that was focused when the layer opened.
 * - `onDismiss` decides: a sheet with unsaved input asks first, a pending save refuses.
 */
type Layer = { dismiss: () => void };
const stack: Layer[] = [];
const top = () => stack[stack.length - 1];
/** Dialogs this module closed itself: their (asynchronous) `close` event is not a close request. */
const closedByUs = new WeakSet<HTMLDialogElement>();

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
  const layer = top();
  if (!layer) return;
  e.preventDefault();
  layer.dismiss();
}

export function useModalLayer(ref: RefObject<HTMLDialogElement | null>, onDismiss: () => void) {
  // The opener, read before this layer's children (an autofocused field) take focus.
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const layer: Layer = { dismiss: () => dismissRef.current() };
    stack.push(layer);
    if (stack.length === 1) document.addEventListener("keydown", onKeyDown);
    if (!el.open) el.showModal();

    // The backdrop is the dialog element itself, outside its box.
    const outside = (e: MouseEvent) => {
      if (e.target !== el) return false;
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let down = false;
    let up = false;
    const onDown = (e: PointerEvent) => {
      down = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      up = down && outside(e);
      down = false;
    };
    const onClick = () => {
      if (!up) return;
      up = false;
      if (top() === layer) layer.dismiss();
    };
    // Other close requests (Android back): same decision as Escape.
    const onCancel = (e: Event) => {
      e.preventDefault();
      if (top() === layer) layer.dismiss();
    };
    // If the browser closed it anyway (a close request it would not let us cancel), reopen and decide.
    const onClose = () => {
      if (closedByUs.has(el)) return void closedByUs.delete(el);
      if (!stack.includes(layer)) return;
      el.showModal();
      layer.dismiss();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("click", onClick);
    el.addEventListener("cancel", onCancel);
    el.addEventListener("close", onClose);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("click", onClick);
      el.removeEventListener("cancel", onCancel);
      el.removeEventListener("close", onClose);
      stack.splice(stack.indexOf(layer), 1);
      if (!stack.length) document.removeEventListener("keydown", onKeyDown);
      if (el.open) {
        closedByUs.add(el);
        el.close();
      }
      if (opener?.isConnected && !opener.closest("[inert]")) opener.focus({ preventScroll: true });
    };
  }, [ref, opener]);
}
