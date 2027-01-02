import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';

const tabbable = 'button, [href], input, select, textarea, [tabindex]';

function panelOptions(node: HTMLElement) {
  return [...node.querySelectorAll<HTMLElement>(tabbable)].filter(element =>
    element.tabIndex >= 0 && !element.matches(':disabled, [aria-disabled="true"]') &&
    !element.closest('[hidden], [aria-hidden="true"]') && element.getClientRects().length > 0,
  );
}

export function usePanelKeyboard(kind: 'desk' | 'decor' | 'task-move' | 'paper-airplane' | 'tea' | 'hand-duel' | 'room-puzzle' | 'room-hunt' | 'room-hide-seek' | 'falling-stars' | 'rain-window' | 'room-window-moment' | 'room-mic-moment' | 'room-nap-moment' | 'room-star-replay' | 'room-star-jar' | 'room-closeup' | 'room-furniture' | 'future-letters' | 'shop-item-preview' | 'achievement-leave-review' | 'written-memory-leave' | null,
  dismiss: () => void, contentPhase?: string, initialFocusTestId?: string) {
  const panel = useRef<ComponentRef<typeof View>>(null);
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof HTMLElement === 'undefined' || !kind) return;
    const node: unknown = panel.current;
    if (!(node instanceof HTMLElement)) return;

    const doc = node.ownerDocument;
    const opener = doc.activeElement instanceof HTMLElement && doc.activeElement !== doc.body ? doc.activeElement : null;
    const candidates = () => panelOptions(node);
    const focusStart = () => (candidates()[0] ?? node).focus({ preventScroll:true });
    // React Native Web's TextInput stops keydown on the way back up.
    // Read the letter editor's navigation keys before they reach the fields.
    const captureKeys = kind === 'future-letters';
    const onFocus = (event: FocusEvent) => {
      if (event.target instanceof Node && !node.contains(event.target)) focusStart();
    };
    const onKey = (event: KeyboardEvent) => {
      if (captureKeys && event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        if (captureKeys) {
          // Closing letters can restore the underlying drawer in this event.
          // Keep that new layer from handling the same Escape on bubble.
          event.stopPropagation();
          if (event.repeat) return;
        }
        dismissRef.current();
      } else if (event.key === 'Tab') {
        const options = candidates();
        const index = options.findIndex(option => option === doc.activeElement);
        if (!options.length || index < 0 || (event.shiftKey ? index === 0 : index === options.length - 1)) {
          event.preventDefault();
          (event.shiftKey ? options.at(-1) ?? node : options[0] ?? node).focus({ preventScroll:true });
        }
      }
    };

    const preferred=()=>initialFocusTestId?candidates().find(option=>option.dataset.testid===initialFocusTestId):null;
    (preferred()??candidates()[0]??node).focus({preventScroll:true});
    doc.addEventListener('keydown', onKey, captureKeys);
    doc.addEventListener('focusin', onFocus);
    // During nested drawer/letters handoff, the old modal's DOM/focus cleanup
    // can arrive one or two frames after the new trap. Reconcile the exact
    // return target after those frames, but never steal it after user input.
    let interrupted=false;
    const cancelReturn=()=>{interrupted=true;};
    const pendingFrames:number[]=[];
    if(kind==='room-closeup'&&initialFocusTestId==='room-drawer-letters'&&doc.defaultView){
      const view=doc.defaultView;
      doc.addEventListener('keydown',cancelReturn,true);
      doc.addEventListener('pointerdown',cancelReturn,true);
      const correct=()=>{
        if(interrupted||!node.isConnected||node.closest('[inert], [aria-hidden="true"]'))return;
        const target=preferred();
        if(target&&doc.activeElement!==target)target.focus({preventScroll:true});
      };
      pendingFrames.push(view.requestAnimationFrame(()=>{
        correct();
        pendingFrames.push(view.requestAnimationFrame(correct));
      }));
    }
    return () => {
      interrupted=true;
      pendingFrames.forEach(frame=>doc.defaultView?.cancelAnimationFrame(frame));
      doc.removeEventListener('keydown',cancelReturn,true);
      doc.removeEventListener('pointerdown',cancelReturn,true);
      doc.removeEventListener('keydown', onKey, captureKeys);
      doc.removeEventListener('focusin', onFocus);
      doc.defaultView?.requestAnimationFrame(() => {
        if (doc.activeElement !== doc.body && !node.contains(doc.activeElement)) return;
        // A drawer can become active again in the same Escape event that
        // closes future letters. Prefer its real visible envelope over an
        // opener captured after the drawer became inert.
        const returnedEnvelope=kind==='future-letters'
          ? [...doc.querySelectorAll<HTMLElement>('[data-testid="room-drawer-letters"]')]
              .find(element=>!element.closest('[inert], [aria-hidden="true"]')&&element.getClientRects().length>0)
          : null;
        const usableOpener=opener?.isConnected&&(kind!=='future-letters'&&kind!=='room-furniture'
          ||(!opener.closest('[inert], [aria-hidden="true"]')&&opener.getClientRects().length>0));
        const target = returnedEnvelope ?? (usableOpener ? opener : kind === 'decor'
          ? doc.querySelector<HTMLElement>('[data-testid="room-decor-opener"]') ??
            doc.querySelector<HTMLElement>('[data-testid="room-actions-toggle"]')
          : kind === 'task-move' ? doc.querySelector<HTMLElement>('[data-testid="agenda-planner-toggle"]') : kind === 'paper-airplane'
            ? doc.querySelector<HTMLElement>('[data-testid="room-plane-opener"]') : kind === 'tea'
              ? doc.querySelector<HTMLElement>('[data-testid="side-table-kettle"]') ??
                doc.querySelector<HTMLElement>('[data-testid="room-actions-toggle"]') : kind === 'hand-duel'
                ? [...doc.querySelectorAll<HTMLElement>('[data-testid="room-duel-opener"], [aria-label="More room actions"]')]
                  .filter(element => !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0)
                  .sort((a, b) => Number(b.dataset.testid === 'room-duel-opener') - Number(a.dataset.testid === 'room-duel-opener'))[0]
                : kind === 'room-puzzle' ? doc.querySelector<HTMLElement>('[data-testid="room-puzzle-opener"]')
                  : kind === 'room-hunt'
                    ? doc.querySelector<HTMLElement>('[data-testid="room-hunt-opener"]') ??
                      [...doc.querySelectorAll<HTMLElement>('[aria-label="More room actions"]')]
                        .find(element => !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0)
                    : kind === 'room-hide-seek' || kind === 'room-mic-moment' || kind === 'future-letters' || kind === 'room-furniture'
                      ? [...doc.querySelectorAll<HTMLElement>('[aria-label="More room actions"]')]
                        .find(element => !element.closest('[inert], [aria-hidden="true"]') && element.getClientRects().length > 0)
                      : kind === 'falling-stars' ? doc.querySelector<HTMLElement>('[data-testid="room-stars-opener"]')
                        : kind === 'rain-window' ? doc.querySelector<HTMLElement>('[data-testid="room-rain-opener"]')
                          : kind === 'room-window-moment' || kind === 'room-nap-moment' || kind === 'room-star-replay'
                            ? doc.querySelector<HTMLElement>('[aria-label="Desk"]')
                            : kind === 'room-star-jar'
                              ? doc.querySelector<HTMLElement>('[aria-label="Paper star jar on the shelf"]') : null);
        target?.focus({ preventScroll:true });
      });
    };
  }, [kind]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !kind || !contentPhase) return;
    const node = panel.current as unknown as HTMLElement | null;
    // A phase can remove the focused button without dispatching focusin.
    // Re-enter the scene rather than leaving the next keyboard action on body.
    if (!node) return;
    const active = node.ownerDocument.activeElement;
    const options = panelOptions(node);
    const focusChangesWithControls = kind === 'tea' || kind === 'room-nap-moment' || kind === 'room-star-replay' || kind === 'room-star-jar';
    const controlDisappeared = focusChangesWithControls && !options.some(option => option === active);
    if (active === node.ownerDocument.body || (kind === 'room-hide-seek' && active === node) || controlDisappeared) {
      (options[0] ?? node).focus({preventScroll:true});
    }
  }, [kind, contentPhase]);

  return panel;
}
