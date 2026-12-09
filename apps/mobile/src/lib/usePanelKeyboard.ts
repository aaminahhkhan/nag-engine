import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';

const tabbable = 'button, [href], input, select, textarea, [tabindex]';

export function usePanelKeyboard(kind: 'desk' | 'decor' | 'airplane' | 'rps' | 'window' | 'puzzle' | 'play' | 'stars' | 'tea' | 'tools' | null, dismiss: () => void) {
  const panel = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined' || !kind) return;
    const node: unknown = panel.current;
    if (!(node instanceof HTMLElement)) return;

    const doc = node.ownerDocument;
    const opener = doc.activeElement instanceof HTMLElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    const candidates = () => [...node.querySelectorAll<HTMLElement>(tabbable)].filter(element =>
      element.tabIndex >= 0 && !element.matches(':disabled, [aria-disabled="true"]') &&
      !element.closest('[hidden], [aria-hidden="true"]') && element.getClientRects().length > 0,
    );
    const focusStart = () => (candidates()[0] ?? node).focus({ preventScroll:true });
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && !node.contains(event.target)) focusStart();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismiss();
      } else if (event.key === 'Tab') {
        const options = candidates();
        const index = options.findIndex(option => option === doc.activeElement);
        if (!options.length || index < 0 || (event.shiftKey ? index === 0 : index === options.length - 1)) {
          event.preventDefault();
          (event.shiftKey ? options.at(-1) ?? node : options[0] ?? node).focus({ preventScroll:true });
        }
      }
    };

    focusStart();
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('focusin', onFocus);
    return () => {
      doc.removeEventListener('keydown', onKey);
      doc.removeEventListener('focusin', onFocus);
      doc.defaultView?.requestAnimationFrame(() => {
        if (doc.activeElement !== doc.body && !node.contains(doc.activeElement)) return;
        const target = opener?.isConnected ? opener : kind === 'decor'
          ? doc.querySelector<HTMLElement>('[data-testid="room-decor-opener"], [data-testid="room-actions-toggle"]')
          : doc.querySelector<HTMLElement>(kind === 'tools' ? '[data-testid="room-actions-toggle"]' : kind === 'window' ? '[aria-label="Window"], [aria-label="Check the window"]' : kind==='airplane' ? '[aria-label="Folded paper plane on the desk"]' : kind==='rps' ? '[aria-label="Play hands with X"]' : kind==='stars' ? '[aria-label="Catch stars by the window"]' : kind==='puzzle' ? '[data-testid="desk-puzzle-prop"]' : kind==='tea' ? '[data-testid="side-table-kettle"]' : '[aria-label="Desk"]');
        target?.focus({ preventScroll:true });
      });
    };
  }, [kind, dismiss]);

  return panel;
}
