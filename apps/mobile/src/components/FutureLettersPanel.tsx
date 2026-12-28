import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import {
  canOpenFutureLetter, createFutureLetter, openFutureLetter,
  type FutureLetter,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';

function todayLocal(): string {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}
function isValidDate(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}
function readLetters(raw: string | null): FutureLetter[] {
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(entry =>
      typeof entry === 'object' && entry !== null &&
      typeof entry.id === 'string' && entry.id.trim() && typeof entry.message === 'string' &&
      typeof entry.writtenAt === 'string' && typeof entry.openOn === 'string' &&
      isValidDate(entry.writtenAt) && isValidDate(entry.openOn) && entry.openOn > entry.writtenAt &&
      entry.message.length <= 10000 && entry.id.length <= 100 &&
      (entry.openedAt === undefined || (typeof entry.openedAt === 'string' &&
        isValidDate(entry.openedAt) && entry.openedAt >= entry.openOn))) ||
    new Set(parsed.map(entry => entry.id)).size !== parsed.length) {
    throw new Error('Invalid saved letters');
  }
  return parsed;
}
export default function FutureLettersPanel(props: {
  ownerKey: string; onClose: () => void; closeLabel?: string;
}) {
  return <OwnerFutureLetters key={props.ownerKey} {...props}/>;
}

function OwnerFutureLetters({ownerKey,onClose,closeLabel='Close'}:{ownerKey:string;onClose:()=>void;closeLabel?:string}) {
  const [snapshot, setSnapshot] = useState<{letters:FutureLetter[];raw:string|null}|null>(null);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const [message, setMessage] = useState('');
  const [openOn, setOpenOn] = useState('');
  const [error, setError] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [reviewDiscard, setReviewDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [readingId, setReadingId] = useState<string | null>(null);
  const returnToLetter = useRef<string | null>(null);
  const [currentDate, setCurrentDate] = useState(todayLocal);
  const key = '@lifequest/future-letters/v1/' + ownerKey;
  const letters = snapshot?.letters ?? [];
  const hasDraft = Boolean(message.trim() || openOn.trim());
  const reading = letters.find(letter => letter.id === readingId && letter.openedAt);
  const backToDrawer = useCallback(() => {
    returnToLetter.current = readingId;
    setReadingId(null);
    setConfirmDelete(null);
    setError('');
  }, [readingId]);
  const dismiss = useCallback(() => {
    if (inFlight.current) return;
    if (reviewDiscard) setReviewDiscard(false);
    else if (confirmDelete) setConfirmDelete(null);
    else if (reading) backToDrawer();
    else if (hasDraft) {
      if (Platform.OS === 'android') Keyboard.dismiss();
      setReviewDiscard(true);
    } else onClose();
  }, [reviewDiscard, confirmDelete, reading, backToDrawer, hasDraft, onClose]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss]);
  const panel = usePanelKeyboard('future-letters', dismiss,
    reviewDiscard ? 'discard' : showComposer ? 'compose' : reading ? 'reader' : 'drawer');

  useEffect(() => {
    if (Platform.OS !== 'web' || reading || !returnToLetter.current) return;
    const view = panel.current as unknown as HTMLElement | null;
    const target = [...(view?.querySelectorAll<HTMLElement>('[data-testid]') ?? [])]
      .find(element => element.dataset.testid === 'future-letter-read-' + returnToLetter.current);
    returnToLetter.current = null;
    target?.focus();
  }, [panel, reading]);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setSnapshot(null);
    setError('');
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      setSnapshot({letters:readLetters(raw),raw});
    }).catch(() => { if (active) setError('Could not read saved letters. The saved file was left untouched.'); });
    return () => { active = false; mounted.current = false; };
  }, [key,reload]);

  async function saveChange(next:FutureLetter[]) {
    if (!snapshot || inFlight.current) return false;
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      const raw = JSON.stringify(next);
      const commit = () => AsyncStorage.compareAndSetItem(key,snapshot.raw,raw,() => mounted.current);
      const stored = Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks
        ? await navigator.locks.request('lifequest:'+key,commit) : await commit();
      if (!mounted.current) return false;
      if (!stored) {
        setSnapshot(null);
        setConfirmDelete(null);
        setReadingId(null);
        setError('The drawer changed in another window. Reload saved letters to continue.');
        return false;
      }
      setSnapshot({letters:next,raw});
      return true;
    } catch {
      if (mounted.current) setError('Could not save this change. Your saved letters are still here.');
      return false;
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function save() {
    const day = todayLocal();
    setCurrentDate(day);
    try {
      const letter = createFutureLetter({
        id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        writtenAt: day, openOn: openOn.trim(), message: message.trim(),
      });
      if (!await saveChange([letter, ...letters])) return;
      setMessage('');
      setOpenOn('');
      setShowComposer(false);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invalid letter.');
    }
  }
  async function open(letter: FutureLetter) {
    const day = todayLocal();
    setCurrentDate(day);
    try {
      const opened = openFutureLetter(letter,day);
      if (await saveChange(letters.map(item => item.id === letter.id ? opened : item))) setReadingId(letter.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Still sealed.');
    }
  }
  async function remove(id: string) {
    if (confirmDelete !== id) { setConfirmDelete(id); return; }
    if (await saveChange(letters.filter(letter => letter.id !== id))) {
      setConfirmDelete(null);
      if (readingId === id) setReadingId(null);
    }
  }
  function action(label: string, onPress: () => void, disabled = false, primary = false, testID?: string, accessibleLabel = label) {
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={accessibleLabel} onPress={onPress} disabled={disabled}
      style={({pressed}) => [styles.button, primary && styles.primary, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={[styles.buttonText,primary && styles.primaryText]}>{label}</Text>
    </Pressable>;
  }
  return <View ref={panel} style={styles.overlay} accessibilityViewIsModal accessibilityLabel="Letters to future you"
    onAccessibilityEscape={dismiss} role={Platform.OS==='web'?'dialog':undefined}
    aria-modal={Platform.OS==='web'?true:undefined} tabIndex={Platform.OS==='web'?-1:undefined}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Letters to future you</Text>
      {!reviewDiscard && (reading ? action('Back to letters',backToDrawer,saving) : action(closeLabel, dismiss, saving))}
    </View>
    <ScrollView key={reading ? 'reader' : 'drawer'} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {reviewDiscard ? <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Leave this draft?</Text>
        <Text style={styles.paperText}>This letter hasn’t been sealed.</Text>
        {action('Keep writing',()=>{setShowComposer(true);setReviewDiscard(false);},false,true)}
        {action('Discard draft and close',onClose)}
      </View> : <>
      {!showComposer && !reading && <Text style={styles.note}>Saved on this device. Keep a backup before reinstalling.</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!snapshot && (error ? action('Reload saved letters',()=>setReload(count=>count+1))
        : <Text style={styles.help}>Opening the letter drawer…</Text>)}
      {snapshot && !showComposer && !reading && action(hasDraft?'Continue draft':'Write a future letter',
        () => {setConfirmDelete(null);setShowComposer(true);},false,true)}
      {showComposer && <View style={styles.card}>
          <Text style={styles.heading}>Dear future me…</Text>
          <TextInput style={[styles.field, styles.message]} value={message} onChangeText={setMessage}
            placeholder="What would you like to remember?" placeholderTextColor="#bcb0a1"
            multiline maxLength={10000} editable={!saving} accessibilityLabel="Letter message" textAlignVertical="top"/>
          <Text style={styles.paperText}>Open on (YYYY-MM-DD)</Text>
          <TextInput style={styles.field} value={openOn} onChangeText={setOpenOn}
            placeholder="2027-01-01" placeholderTextColor="#bcb0a1"
            autoCapitalize="none" editable={!saving} accessibilityLabel="Opening date"/>
          {action('Seal my letter', save, !snapshot || saving || !message.trim() || !openOn.trim(),true)}
          {action('Back to letters', () => { setShowComposer(false); },saving)}
        </View>}
      {reading && <View style={[styles.card,styles.reading]}>
        <Text accessibilityRole="header" style={[styles.heading,styles.opened]}>Your opened letter</Text>
        <View style={styles.readDates}>
          <Text style={styles.readDate}>Written {reading.writtenAt}</Text>
          <Text style={styles.readDate}>Opened {reading.openedAt}</Text>
        </View>
        <Text selectable style={styles.letterText}>{reading.message}</Text>
        {confirmDelete === reading.id && <Text style={styles.paperWarning}>Delete this letter permanently?</Text>}
        <Pressable accessibilityRole="button" onPress={() => remove(reading.id)} disabled={saving}
          style={[styles.button,styles.readerDelete,confirmDelete===reading.id && styles.readerConfirm,saving && styles.disabled]}>
          <Text style={[styles.paperWarning,confirmDelete===reading.id && styles.primaryText]}>
            {confirmDelete === reading.id ? 'Confirm delete' : 'Delete letter'}
          </Text>
        </Pressable>
        {confirmDelete === reading.id && action('Keep letter', () => setConfirmDelete(null),saving)}
      </View>}
      {snapshot && !showComposer && !reading && <>
        {letters.length === 0 && <Text style={styles.help}>No letters yet. X is keeping the drawer empty for you.</Text>}
        {letters.map((letter, index) => {
          const available = canOpenFutureLetter(letter, currentDate);
          const opened = Boolean(letter.openedAt);
          return <View key={letter.id} style={styles.card}>
            <Text style={[styles.heading,opened?styles.opened:available?styles.readyToOpen:styles.sealed]}>
              {opened ? '✉ Opened letter' : '✉ Sealed letter'}
            </Text>
            <Text style={styles.paperText}>Written {letter.writtenAt} · Opens {letter.openOn}</Text>
            {opened && action('Read letter', () => {setError('');setConfirmDelete(null);setReadingId(letter.id);},saving,false,'future-letter-read-'+letter.id,
              `Read opened letter ${index + 1}, written ${letter.writtenAt}`)}
            {!available && <Text style={styles.paperText}>X: “Not yet. You picked the date.”</Text>}
            {available && !opened && action('Open your letter', () => open(letter),saving)}
            {!opened && confirmDelete === letter.id && <Text style={styles.paperWarning}>Delete this letter permanently?</Text>}
            {!opened && action(confirmDelete === letter.id ? 'Confirm delete' : 'Delete letter', () => remove(letter.id),saving)}
            {!opened && confirmDelete === letter.id && action('Keep letter', () => setConfirmDelete(null),saving)}
          </View>;
        })}
      </>}
      </>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    backgroundColor: '#18212af9', zIndex: 60 },
  header: { minHeight: 56, paddingHorizontal: 12, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { color: worldPalette.cream, fontSize: 18, fontWeight: '800', flexShrink: 1 },
  content: { paddingHorizontal: 12, paddingVertical: 12, paddingBottom: 35, gap: 12 },
  help: { color: '#f0dfc4', fontSize: 14, lineHeight: 21 },
  note: { color: '#ccb89a', fontSize: 12, lineHeight: 18 },
  error: { color: '#ffb7a8', fontSize: 13 },
  card: { borderRadius: 10, borderWidth: 1, borderColor: '#b9a481',
    backgroundColor: '#f4e7ce', padding: 12, gap: 9 },
  heading: { color: '#33271e', fontSize: 16, fontWeight: '800' },
  paperText: { color:'#533d2d', fontSize:14, lineHeight:20 },
  paperWarning: { color:'#852b38', fontSize:14 },
  opened: { color:'#365044' },
  readyToOpen: { color:'#685020' },
  sealed: { color:'#4d4b64' },
  field: { borderRadius: 8, borderColor: '#96775b', borderWidth: 1, padding: 10,
    minHeight: 44, color: '#fbefdc', fontSize: 15, backgroundColor: '#191b1d' },
  message: { minHeight: 130 },
  reading: { padding: 16, gap: 12, borderColor: '#baa785', backgroundColor: '#fff1d7' },
  readDates: { flexDirection:'row', flexWrap:'wrap', columnGap:10, rowGap:4 },
  readDate: { color:'#624c3a', fontSize:12, lineHeight:19 },
  letterText: { color: '#33271e', fontSize: 16, lineHeight: 25, paddingVertical: 10 },
  readerDelete: { alignSelf:'flex-start', backgroundColor:'#f7e7d6', borderColor:'#bc9885', paddingHorizontal:12 },
  readerConfirm: { backgroundColor:'#852b38', borderColor:'#64242e' },
  button: { ...buttonArt.tile, alignItems: 'center', justifyContent: 'center', minHeight: 44,
     padding: 8
  },
  buttonText: { ...buttonArt.label, fontSize: 13 },
  primary: { backgroundColor:'#61344d', borderColor:'#7c4a68' },
  primaryText: { color:'#fff3e5' },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.7 },
});
