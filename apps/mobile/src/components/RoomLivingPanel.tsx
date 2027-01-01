import { useEffect, useRef } from 'react';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type RoomLivingAction, type RoomLivingState } from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';

type Side = 'chair' | 'cupboard';
type Props = {
  side: Side;
  state: RoomLivingState;
  ready: boolean;
  wateredToday: boolean;
  error: string;
  onRetry: () => void;
  onAction: (action: RoomLivingAction) => Promise<boolean>;
  onClose: () => void;
};
const chairActions = [
  { title: 'Candle', action: 'candle' as const },
  { title: 'Wall lamp', action: 'lamp' as const },
  { title: 'Book', action: 'read-book' as const },
  { title: 'Plant', action: 'water-plant' as const },
  { title: 'Desk', action: 'tidy-desk' as const },
  { title: 'Curtains', action: 'curtains' as const },
];
const cupboardActions = [
  { title: 'Wardrobe', action: 'wardrobe' as const },
  { title: 'Blanket', action: 'make-bed' as const },
  { title: 'Read by the rug', action: 'read-book' as const },
];
type FurnitureAction=(typeof chairActions[number]|typeof cupboardActions[number])['action'];
/** Accessibility fallback for room objects. The illustration stays on screen:
 * choosing an action updates a physical object, then closes this tiny sheet.
 * Never build a second fake room or a separate furniture currency here.
 */
export default function RoomLivingPanel({ side, state, ready, error, wateredToday: watered, onRetry, onAction, onClose }: Props) {
  const panel = usePanelKeyboard('room-furniture', onClose, ready ? 'ready' : error ? 'unreadable' : 'loading');
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  }, [onClose]);
  const mounted=useRef(false);
  useEffect(()=>{
    mounted.current=true;
    return ()=>{mounted.current=false;};
  },[]);
  const entries = side === 'chair' ? chairActions : cupboardActions;
  const status: Record<FurnitureAction,string> = {
    lamp: state.lampOn ? 'Lit' : 'Unlit',
    candle: state.candleOn ? 'Lit' : 'Unlit',
    curtains: state.curtainsOpen ? 'Open' : 'Closed',
    'water-plant': watered ? 'Watered today' : 'Needs water',
    'read-book': state.bookPage === 1 ? '1 page read' : state.bookPage + ' pages read',
    'make-bed': state.bedMade ? 'Folded' : 'Unfolded',
    'tidy-desk': state.tidyDesk ? 'Tidy' : 'Untidy',
    wardrobe: !state.cupboardUnlocked?'Locked':state.wardrobeOpened?'Open':'Closed',
  };
  async function perform(action: FurnitureAction) {
    if (!ready || (action === 'water-plant' && watered)) return;
    if(await onAction(action)&&mounted.current)onClose();
  }
  return <View pointerEvents="box-none" style={styles.root}>
    <Pressable accessible={false} importantForAccessibility="no-hide-descendants" aria-hidden
      tabIndex={Platform.OS === 'web' ? -1 : undefined} style={StyleSheet.absoluteFill} onPress={onClose}/>
    <View ref={panel} accessibilityViewIsModal accessibilityLabel="Room object actions" style={styles.sheet}
      onAccessibilityEscape={onClose} role={Platform.OS === 'web' ? 'dialog' : undefined}
      aria-modal={Platform.OS === 'web' ? true : undefined} tabIndex={Platform.OS === 'web' ? -1 : undefined}>
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.heading}>Touch an object</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to room"
          onPress={onClose} style={styles.close}><Text style={styles.closeText}>✕</Text></Pressable>
      </View>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!ready && !error && <Text style={styles.detail}>Loading room…</Text>}
      {!ready && !!error && <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
        <Text style={styles.name}>Retry room settings</Text>
      </Pressable>}
      {ready && <><ScrollView contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {entries.map(entry => {
          const disabled = (entry.action === 'water-plant' && watered) ||
            (entry.action==='wardrobe'&&!state.cupboardUnlocked);
          return <Pressable key={entry.action} accessibilityRole="button"
            accessibilityLabel={entry.title + ', ' + status[entry.action]}
            accessibilityState={{disabled}}
            disabled={disabled}
            onPress={() => perform(entry.action)}
            style={({ pressed }) => [styles.item, disabled && styles.disabled, pressed && styles.pressed]}>
            <Text style={styles.name}>{entry.title}</Text>
            <Text style={styles.detail}>{status[entry.action]}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <Text style={styles.hint}>You can also touch these objects directly in the room.</Text></>}
    </View>
  </View>;
}
const styles=StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 70 },
  sheet: { position: 'absolute', left: 9, right: 9, bottom: 12,
    borderRadius: 13, backgroundColor: '#1b2932ed', borderWidth: 1,
    borderColor: '#b29675', padding: 10, maxHeight: '54%', gap: 8 },
  headingRow: { flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 6 },
  heading: { color: worldPalette.cream, fontSize: 16, fontWeight: '800', flexShrink: 1 },
  close: { ...buttonArt.tile, minWidth: 44, minHeight: 44, alignItems: 'center',
    justifyContent: 'center',
  },
  retry: { ...buttonArt.tile, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  closeText: { ...buttonArt.label, fontSize: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  item: { ...buttonArt.tile, minHeight: 58, width: '48%',
       padding: 8, gap: 3,
    justifyContent: 'center'
  },
  name: { fontSize: 13, fontWeight: '800', color: '#f3dfb9' },
  detail: { fontSize: 11, color: '#d2bd9e' },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.72 },
  error: { fontSize: 12, color: '#ffc1b2' },
  hint: { fontSize: 11, color: '#c7b69b', paddingBottom: 2 },
});
