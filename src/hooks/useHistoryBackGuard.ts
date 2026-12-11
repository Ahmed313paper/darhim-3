import { useEffect, useRef } from 'react';

interface StackEntry {
  token: string;
  onClose: () => void;
}

const modalStack: StackEntry[] = [];
let popListenerAttached = false;
let suppressNextPopClose = false;

function handleGlobalPopState() {
  if (suppressNextPopClose) {
    suppressNextPopClose = false;
    return;
  }
  const top = modalStack.pop();
  if (top) {
    top.onClose();
  }
}

function ensureListener() {
  if (!popListenerAttached && typeof window !== 'undefined') {
    window.addEventListener('popstate', handleGlobalPopState);
    popListenerAttached = true;
  }
}

/**
 * Rule 3: Multi-Step Android Back Guard.
 * Pushes a history entry when an overlay/sheet opens and closes it cleanly on popstate
 * so pressing Android Back closes the top overlay instead of exiting the app.
 */
export function useHistoryBackGuard(isOpen: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    ensureListener();
    const token = `mivra_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const entry: StackEntry = {
      token,
      onClose: () => onCloseRef.current(),
    };
    modalStack.push(entry);

    try {
      window.history.pushState({ mivraOverlay: token }, '');
    } catch {
      // Ignore restricted history environments
    }

    return () => {
      const idx = modalStack.findIndex((item) => item.token === token);
      if (idx !== -1) {
        modalStack.splice(idx, 1);
        const state = window.history.state as { mivraOverlay?: string } | null;
        if (state?.mivraOverlay === token) {
          suppressNextPopClose = true;
          try {
            window.history.back();
          } catch {
            suppressNextPopClose = false;
          }
        }
      }
    };
  }, [isOpen]);
}
