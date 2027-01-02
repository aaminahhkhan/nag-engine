import { useLayoutEffect, useRef, type ComponentRef } from 'react';
import { Platform, Pressable, View } from 'react-native';

export function useRoomActionsKeyboard(open: boolean, setOpen: (open: boolean) => void) {
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const panel = useRef<ComponentRef<typeof View>>(null);

  useLayoutEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    const opener = trigger.current as unknown as HTMLElement | null;
    const actions = panel.current as unknown as HTMLElement | null;
    if (!opener || !actions) return;

    const doc = opener.ownerDocument;
    if (doc.activeElement === opener) {
      actions.querySelector<HTMLElement>('[role="button"]:not([aria-disabled="true"])')?.focus({preventScroll:true});
    }

    // This is a disclosure. Tab can continue to the other objects in the room.
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      const focused = doc.activeElement;
      if (focused !== opener && !actions.contains(focused)) return;
      event.preventDefault();
      setOpen(false);
      opener.focus({preventScroll:true});
    };

    doc.addEventListener('keydown', handleEscape);
    return () => doc.removeEventListener('keydown', handleEscape);
  }, [open, setOpen]);

  return { trigger, panel };
}
