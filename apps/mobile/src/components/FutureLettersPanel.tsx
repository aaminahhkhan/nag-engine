import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AsyncStorage from '../lib/accountStorage';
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
  ownerKey: string; onClose: () => void;
}) {
  return <OwnerFutureLetters key={props.ownerKey} {...props}/>;
}

function OwnerFutureLetters({ownerKey,onClose}:{ownerKey:string;onClose:()=>void}) {
  const [snapshot, setSnapshot] = useState<{letters:FutureLetter[];raw:string|null}|null>(null);
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const [message, setMessage] = useState('');
  const [openOn, setOpenOn] = useState('');
  const [error, setError] = useState('');
  const [showComposer, setShowComposer] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [currentDate, setCurrentDate] = useState(todayLocal);
  const key = '@lifequest/future-letters/v1/' + ownerKey;
  const letters = snapshot?.letters ?? [];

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
      const commit = () => AsyncStorage.compareAndSetItem(key,snapshot.raw,raw);
      const stored = Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks
        ? await navigator.locks.request('lifequest:'+key,commit) : await commit();
      if (!mounted.current) return false;
      if (!stored) {
        setSnapshot(null);
        setConfirmDelete(null);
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
  function open(letter: FutureLetter) {
    const day = todayLocal();
    setCurrentDate(day);
    try {
      const opened = openFutureLetter(letter,day);
      void saveChange(letters.map(item => item.id === letter.id ? opened : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Still sealed.');
    }
  }
  async function remove(id: string) {
    if (confirmDelete !== id) { setConfirmDelete(id); return; }
    if (await saveChange(letters.filter(letter => letter.id !== id))) setConfirmDelete(null);
  }
  function action(label: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled}
      style={({pressed}) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>;
  }
  return <View style={styles.overlay} accessibilityViewIsModal accessibilityLabel="Letters to future you">
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Letters to future you</Text>
      {action('Close', onClose, saving)}
    </View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.help}>Write something today. X will keep it sealed until the day you choose.</Text>
      <Text style={styles.note}>Letters stay on this device. Back them up yourself before reinstalling.</Text>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!snapshot && (error ? action('Reload saved letters',()=>setReload(count=>count+1))
        : <Text style={styles.help}>Opening the letter drawer…</Text>)}
      {snapshot && !showComposer && action('Write a future letter', () => setShowComposer(true))}
      {showComposer && <View style={styles.card}>
          <Text style={styles.heading}>Dear future me…</Text>
          <TextInput style={[styles.field, styles.message]} value={message} onChangeText={setMessage}
            placeholder="What would you like to remember?" placeholderTextColor="#bcb0a1"
            multiline maxLength={10000} editable={!saving} accessibilityLabel="Letter message" textAlignVertical="top"/>
          <Text style={styles.help}>Open on (YYYY-MM-DD)</Text>
          <TextInput style={styles.field} value={openOn} onChangeText={setOpenOn}
            placeholder="2027-01-01" placeholderTextColor="#bcb0a1"
            autoCapitalize="none" editable={!saving} accessibilityLabel="Opening date"/>
          {action('Seal my letter', save, !snapshot || saving || !message.trim() || !openOn.trim())}
          {action('Cancel', () => { setShowComposer(false); },saving)}
        </View>}
      {snapshot && <>
        {letters.length === 0 && <Text style={styles.help}>No letters yet. X is keeping the drawer empty for you.</Text>}
        {letters.map(letter => {
          const available = canOpenFutureLetter(letter, currentDate);
          const opened = Boolean(letter.openedAt);
          return <View key={letter.id} style={styles.card}>
            <Text style={styles.heading}>{opened ? '✉ Opened letter' : '✉ Sealed letter'}</Text>
            <Text style={styles.note}>Written {letter.writtenAt} · Opens {letter.openOn}</Text>
            {opened && <Text style={styles.letterText}>{letter.message}</Text>}
            {!available && <Text style={styles.help}>X: “Not yet. You picked the date.”</Text>}
            {available && !opened && action('Open your letter', () => open(letter),saving)}
            {confirmDelete === letter.id && <Text style={styles.error}>Delete this letter permanently?</Text>}
            {action(confirmDelete === letter.id ? 'Confirm delete' : 'Delete letter', () => remove(letter.id),saving)}
            {confirmDelete === letter.id && action('Keep letter', () => setConfirmDelete(null),saving)}
          </View>;
        })}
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
  card: { borderRadius: 10, borderWidth: 1, borderColor: '#96775b',
    backgroundColor: '#322923', padding: 12, gap: 9 },
  heading: { color: '#f4d6a3', fontSize: 16, fontWeight: '800' },
  field: { borderRadius: 8, borderColor: '#96775b', borderWidth: 1, padding: 10,
    minHeight: 44, color: '#fbefdc', fontSize: 15, backgroundColor: '#191b1d' },
  message: { minHeight: 130 },
  letterText: { color: '#f7e7cc', fontSize: 15, lineHeight: 23 },
  button: { ...buttonArt.tile, alignItems: 'center', justifyContent: 'center', minHeight: 44,
     padding: 8
  },
  buttonText: { ...buttonArt.label, fontSize: 13 },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.7 },
});
