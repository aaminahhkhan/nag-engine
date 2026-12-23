import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import BlueHourHeader from './BlueHourHeader';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatVowCheckinFeedback,
  type PromiseCheckType,
  type PromiseItem,
  type VowCheckinRpcResult,
  type VowCheckinUiFeedback,
} from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import XCompanion from './XCompanion';

type PromisesScreenProps = {
  userState: UserStateData | null;
  promises: PromiseItem[];
  tasksDoneToday: number;
  tasksTotalToday: number;
  prayersDoneToday: number;
  loading: boolean;
  busy: boolean;
  error: string | null;
  bubbles: BubbleMessage[];
  onClearError: () => void;
  onBackHome: () => void;
  onCreatePromise: (text: string, checkType: PromiseCheckType) => Promise<boolean>;
  onEditingChange?: (editing:boolean)=>void;
  onOpenSelectedUsage?:()=>void;
  onVowCheckin: (
    promiseId: string,
    kept: boolean
  ) => Promise<{ data: VowCheckinRpcResult | null; error: string | null }>;
  onEndPromise: (promiseId: string) => void;
  onPokeX?: () => void;
  onDismissBubbles: () => void;
};

const CHECK_TYPES: Array<{ value: PromiseCheckType; label: string }> = [
  { value: 'task_linked', label: 'Tasks' },
  { value: 'prayer_linked', label: 'Prayer' },
  { value: 'vow', label: 'Vow' },
];

export default function PromisesScreen({
  userState,
  promises,
  tasksDoneToday,
  tasksTotalToday,
  prayersDoneToday,
  loading,
  busy,
  error,
  bubbles,
  onClearError,
  onBackHome,
  onCreatePromise,
  onEditingChange,
  onOpenSelectedUsage,
  onVowCheckin,
  onEndPromise,
  onPokeX,
  onDismissBubbles,
}: PromisesScreenProps) {
  const [text, setText] = useState('');
  const [checkType, setCheckType] = useState<PromiseCheckType>('task_linked');
  const [vowFeedback, setVowFeedback] = useState<Record<string, VowCheckinUiFeedback>>({});

  async function handleVowCheckin(promiseId: string, kept: boolean) {
    const res = await onVowCheckin(promiseId, kept);
    const feedback = formatVowCheckinFeedback(res.data, res.error);
    setVowFeedback((prev) => ({ ...prev, [promiseId]: feedback }));
  }

  const activePromises = promises.filter((p) => p.status === 'active');
  const pastPromises = promises.filter((p) => p.status !== 'active');

  async function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed) return;
    const ok = await onCreatePromise(trimmed, checkType);
    if (ok) {setText('');onEditingChange?.(false);}
  }

  return (
    <View style={styles.root}>
      <BlueHourHeader title="Promises" back={{label:'Home',onPress:onBackHome}}
        aside={<Text style={styles.trustPill}>Trust {userState?.trust ?? 20}</Text>} />

      {!!error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={onClearError}>
            <Text style={styles.errorDismiss}>✕</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.summaryRow}>
        <Text style={styles.summaryText}>
          Today: {tasksDoneToday}/{tasksTotalToday} tasks · {prayersDoneToday}/5 prayers
        </Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>Make a Promise</Text>
        <TextInput
          accessibilityLabel="Promise text"
          onChangeText={setText}
          onFocus={()=>onEditingChange?.(true)} onBlur={()=>onEditingChange?.(false)}
          placeholder="e.g. Finish 2 tasks today or no doomscrolling"
          placeholderTextColor="#d3c8dd"
          style={styles.input}
          value={text}
        />
        <View style={styles.typeRow}>
          {CHECK_TYPES.map((opt) => (
            <Pressable
              key={opt.value}
              onPress={() => setCheckType(opt.value)}
              style={[styles.typeBtn, checkType === opt.value && styles.typeBtnActive]}
            >
              <Text style={[styles.typeText, checkType === opt.value && styles.typeTextActive]}>
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy || !text.trim()}
          onPress={() => void handleSubmit()}
          style={[styles.submitBtn, (busy || !text.trim()) && styles.disabled]}
        >
          <Text style={styles.submitText}>{busy ? 'Saving…' : 'Log Promise'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {!!onOpenSelectedUsage&&<View style={styles.promiseCard}>
          <Text style={styles.sectionTitle}>App-use promise</Text>
          <Text style={styles.meta}>Optional private Android activity review. No automatic Trust changes.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open app-use promise" onPress={onOpenSelectedUsage} style={styles.submitBtn}>
            <Text style={styles.submitText}>Review a selected app</Text>
          </Pressable>
        </View>}
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <>
            <Text style={styles.sectionTitle}>Active ({activePromises.length})</Text>
            {activePromises.length === 0 ? (
              <Text style={styles.emptyText}>No active promises yet.</Text>
            ) : (
              activePromises.map((p) => {
                const feedback = vowFeedback[p.id];
                const isVow = p.check_type === 'vow';
                return (
                  <View key={p.id} style={styles.promiseCard}>
                    <View style={styles.promiseRowInner}>
                      <View style={styles.promiseInfo}>
                        <Text style={styles.promiseText}>{p.text}</Text>
                        <Text style={styles.meta}>
                          {p.check_type} · weight {p.weight}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => onEndPromise(p.id)}
                        style={styles.endBtn}
                      >
                        <Text style={styles.endBtnText}>End</Text>
                      </Pressable>
                    </View>
                    {isVow && (
                      <View style={styles.vowActionsRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || feedback?.checkedInToday}
                          onPress={() => void handleVowCheckin(p.id, true)}
                          style={[
                            styles.vowKeptBtn,
                            (busy || feedback?.checkedInToday) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowKeptText}>Kept today</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || feedback?.checkedInToday}
                          onPress={() => void handleVowCheckin(p.id, false)}
                          style={[
                            styles.vowBrokeBtn,
                            (busy || feedback?.checkedInToday) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowBrokeText}>Broke it</Text>
                        </Pressable>
                      </View>
                    )}
                    {!!feedback && (
                      <Text
                        style={[
                          styles.vowFeedbackText,
                          feedback.tone === 'success' && styles.vowFeedbackSuccess,
                          feedback.tone === 'error' && styles.vowFeedbackError,
                        ]}
                      >
                        {feedback.message}
                      </Text>
                    )}
                  </View>
                );
              })
            )}

            {pastPromises.length > 0 && (
              <>
                <Text style={[styles.sectionTitle, { marginTop: 12 }]}>
                  Past ({pastPromises.length})
                </Text>
                {pastPromises.map((p) => (
                  <View key={p.id} style={[styles.promiseRow, styles.pastRow]}>
                    <View style={styles.promiseInfo}>
                      <Text style={styles.promiseText}>{p.text}</Text>
                      <Text style={styles.meta}>
                        {p.check_type} · {p.status}
                      </Text>
                    </View>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      <XCompanion bubbles={bubbles} onDismissBubbles={onDismissBubbles} onPoke={onPokeX} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: blue.night,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
    gap: 10,
  },
  trustPill: {
    color: blue.gold,
    fontSize: 12,
    fontWeight: '700',
    backgroundColor: blue.tile,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#3a1d22',
    borderWidth: 1,
    borderColor: '#803842',
    padding: 8,
    borderRadius: 8,
  },
  errorText: { color: '#ffc2c8', fontSize: 12, flex: 1 },
  errorDismiss: { color: '#ffc2c8', fontWeight: '700', paddingLeft: 8 },
  summaryRow: { paddingHorizontal: 2 },
  summaryText: { color: '#e1d6e7', fontSize: 12 },
  formCard: {
    backgroundColor: blue.tile,
    borderWidth: 1,
    borderColor: blue.tileBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  sectionTitle: { color: '#e9edf5', fontSize: 14, fontWeight: '700' },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: blue.tileBorder,
    borderRadius: 8,
    backgroundColor: blue.shadow,
    color: '#f3f5fa',
    paddingHorizontal: 10,
    fontSize: 14,
  },
  typeRow: { flexDirection: 'row', gap: 6 },
  typeBtn: { ...buttonArt.tile,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,

    alignItems: 'center',
  },
  typeBtnActive: { ...buttonArt.selected },
  typeText: { ...buttonArt.label, fontSize: 12 },
  typeTextActive: { ...buttonArt.selectedLabel },
  submitBtn: { ...buttonArt.primary,
    paddingVertical: 10,
    alignItems: 'center',
  },
  submitText: { ...buttonArt.label, fontSize: 14 },
  disabled: { opacity: 0.45 },
  listContent: { gap: 8, paddingBottom: 80 },
  emptyText: { color: '#e1d6e7', fontSize: 13 },
  promiseCard: {
    gap: 8,
    backgroundColor: blue.tile,
    borderWidth: 1,
    borderColor: blue.tileBorder,
    borderRadius: 10,
    padding: 12,
  },
  promiseRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  vowActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  vowKeptBtn: { ...buttonArt.tile,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,


    alignItems: 'center',
  },
  vowKeptText: { ...buttonArt.label, fontSize: 12 },
  vowBrokeBtn: { ...buttonArt.danger,
    flex: 1,
    minHeight:44,
    justifyContent:'center',
    paddingVertical: 7,


    alignItems: 'center',
  },
  vowBrokeText: { ...buttonArt.dangerLabel, fontSize: 12 },
  vowFeedbackText: { color: '#e1d6e7', fontSize: 12 },
  vowFeedbackSuccess: { color: '#7de0b4', fontWeight: '600' },
  vowFeedbackError: { color: '#ff9fa8', fontWeight: '600' },
  promiseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: blue.tile,
    borderWidth: 1,
    borderColor: blue.tileBorder,
    borderRadius: 10,
    padding: 12,
  },
  pastRow: { opacity: 0.65 },
  promiseInfo: { flex: 1, gap: 2 },
  promiseText: { color: '#eef2f9', fontSize: 14, fontWeight: '600' },
  meta: { color: '#e1d6e7', fontSize: 12 },
  endBtn: { ...buttonArt.danger,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  endBtnText: { ...buttonArt.dangerLabel, fontSize: 12 },
});
