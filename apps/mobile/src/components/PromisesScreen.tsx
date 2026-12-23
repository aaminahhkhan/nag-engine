import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {blueHourHome as blue} from '../theme/blueHourHome';
import BlueHourHeader from './BlueHourHeader';
import { useEffect,useRef,useState } from 'react';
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
  formatVowCheckinFeedback, PROMISE_CHECK_TYPE_LABELS,
  type PromiseCheckType,
  type PromiseItem,
  type VowCheckinRpcResult,
  type VowCheckinUiFeedback,
} from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import XCompanion from './XCompanion';
import PromiseHistoryPanel from './PromiseHistoryPanel';

type PromisesScreenProps = {
  ownerId:string; today:string;zone:string;onReloadPromises?:()=>void;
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
  ownerId,today,zone,onReloadPromises,userState,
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
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [text, setText] = useState('');
  const [checkType, setCheckType] = useState<PromiseCheckType>('task_linked');
  const [vowFeedback, setVowFeedback] = useState<Record<string, VowCheckinUiFeedback>>({});
  const currentDay=useRef(today);currentDay.current=today;
  const [ending,setEnding]=useState<{id:string;text:string}|null>(null);
  const [inputFocused,setInputFocused]=useState(false),[correctionReview,setCorrectionReview]=useState<string|null>(null);
  const createLock=useRef(false);const [creating,setCreating]=useState(false);
  const quiet= inputFocused||!!ending||!!correctionReview;
  useEffect(()=>{onEditingChange?.(quiet);return()=>onEditingChange?.(false);},[quiet]);
  useEffect(()=>{setVowFeedback({});setEnding(null);setCorrectionReview(null);setInputFocused(false);},[ownerId,today]);
  useEffect(()=>{if(ending&&!promises.some(p=>p.id===ending.id&&p.status==='active'&&p.text===ending.text)){setEnding(null);}},[promises,ending]);

  async function handleVowCheckin(promiseId: string, kept: boolean) {
    const reviewedDay=today;
    const res = await onVowCheckin(promiseId, kept);
    if(currentDay.current!==reviewedDay)return;
    const feedback = formatVowCheckinFeedback(res.data, res.error);
    setVowFeedback((prev) => ({ ...prev, [promiseId]: feedback }));
  }

  const activePromises = promises.filter((p) => p.status === 'active');
  const pastPromises = promises.filter((p) => p.status !== 'active');

  async function handleSubmit() {
    const trimmed = text.trim();
    if (!trimmed||createLock.current||busy||ending||correctionReview) return;
    createLock.current=true;setCreating(true);
    try {
      const ok = await onCreatePromise(trimmed, checkType);
      if (ok) {setText('');setInputFocused(false);}
    } finally {createLock.current=false;setCreating(false);}
  }

  return (
    <View style={styles.root}>
      <BlueHourHeader title="Promises" back={{label:'Home',onPress:onBackHome}}
        aside={<Text style={styles.trustPill}>Trust {userState?.trust ?? '—'}</Text>} />

      <ScrollView testID="promises-scroll" style={styles.historyScroll} contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {!!error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={onClearError}>
            <Text style={styles.errorDismiss}>✕</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.summaryRow}>
        <Text style={styles.eyebrow}>YOUR WORD TO X</Text>
        <Text style={styles.summaryTitle}>One day at a time.</Text>
        <Text style={styles.summaryText}>
          Today: {tasksDoneToday}/{tasksTotalToday} tasks · {prayersDoneToday}/5 prayers
        </Text>
        <Text style={styles.summaryNote}>Make a promise you actually want to keep. Your saved results stay yours to review.</Text>
      </View>

      <View style={styles.formCard}>
        <Text accessibilityRole="header" style={styles.cardTitle}>Make a Promise</Text>
        <Text style={styles.meta}>Choose how X checks it.</Text>
        <TextInput
          accessibilityLabel="Promise text"
          onChangeText={setText}
          onFocus={()=>setInputFocused(true)} onBlur={()=>setInputFocused(false)} editable={!correctionReview&&!ending&&!creating&&!busy}
          placeholder="e.g. Finish 2 tasks today or no doomscrolling"
          placeholderTextColor={blue.secondary}
          style={styles.input}
          value={text}
        />
        <View style={styles.typeRow}>
          {CHECK_TYPES.map((opt) => (
            <Pressable
              key={opt.value}
              accessibilityRole="radio" accessibilityLabel={opt.label} accessibilityState={{checked:checkType===opt.value}}
              disabled={busy||creating||!!correctionReview||!!ending}
              onPress={() => setCheckType(opt.value)}
              style={[styles.typeBtn, checkType === opt.value && styles.typeBtnActive,(busy||creating||!!correctionReview||!!ending)&&styles.disabled]}
            >
              <Text style={[styles.typeText, checkType === opt.value && styles.typeTextActive]}>
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.meta}>{checkType==='task_linked'?'Checks your saved tasks for the day.':checkType==='prayer_linked'?'Checks saved prayer results after the prayer windows end.':'You decide whether you kept this personal vow and record it yourself.'}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy || creating || !text.trim()||!!correctionReview||!!ending}
          onPress={() => void handleSubmit()}
          style={({pressed})=>[styles.submitBtn, (busy || creating || !text.trim()||!!correctionReview||!!ending) && styles.disabled,pressed&&buttonArt.pressed]}
        >
          <Text style={styles.submitText}>{busy||creating ? 'Saving…' : 'Log Promise'}</Text>
        </Pressable>
      </View>

        {!!onOpenSelectedUsage&&<View style={styles.promiseCard}>
          <Text accessibilityRole="header" style={styles.cardTitle}>App-use promise</Text>
          <Text style={styles.meta}>Optional private Android activity review. No automatic Trust changes.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Open app-use promise" disabled={busy||creating||!!ending||!!correctionReview} onPress={onOpenSelectedUsage} style={[styles.submitBtn,(busy||creating||!!ending||!!correctionReview)&&styles.disabled]}>
            <Text style={styles.submitText}>Review a selected app</Text>
          </Pressable>
        </View>}
        {loading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Active ({activePromises.length})</Text>
            {activePromises.length === 0 ? (
              <Text style={styles.emptyText}>No active promises yet.</Text>
            ) : (
              activePromises.map((p) => {
                const feedback = vowFeedback[p.id];
                const isVow = p.check_type === 'vow';
                const checkedToday=!!p.today_result||feedback?.checkedInToday===true;
                return (
                  <View key={p.id} style={styles.promiseCard}>
                    <View style={styles.promiseRowInner}>
                      <View style={styles.promiseInfo}>
                        <Text style={styles.promiseText}>{p.text}</Text>
                        <Text style={styles.meta}>
                          {PROMISE_CHECK_TYPE_LABELS[p.check_type]??p.check_type} · Weight {p.weight}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy||!!correctionReview}
                        accessibilityLabel={'Review end promise: '+p.text}
                        onPress={() => {setEnding({id:p.id,text:p.text});}}
                        style={styles.endBtn}
                      >
                        <Text style={styles.endBtnText}>End</Text>
                      </Pressable>
                    </View>
                    {ending?.id===p.id&&<View style={styles.reviewBox}>
                      <Text style={styles.meta}>End this promise? Future checks stop; past results and trust changes stay recorded.</Text>
                      <Pressable accessibilityRole="button" accessibilityLabel="Confirm end promise" disabled={busy} onPress={()=>onEndPromise(p.id)} style={styles.endBtn}><Text style={styles.endBtnText}>Confirm end</Text></Pressable>
                      <Pressable accessibilityRole="button" accessibilityLabel="Keep promise active" disabled={busy} onPress={()=>{setEnding(null);}} style={styles.typeBtn}><Text style={styles.typeText}>Keep active</Text></Pressable>
                    </View>}
                    {!!p.today_result&&<Text style={styles.meta}>{p.today_corrected?'Corrected':'Saved'} result today: {p.today_result==='kept'?'Kept':'Broken'}</Text>}
                    {p.today_result===undefined&&<Text style={styles.meta}>Today's result couldn't be checked.</Text>}
                    {isVow && (
                      <View style={styles.vowActionsRow}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || checkedToday || p.today_result===undefined||!!correctionReview||!!ending}
                          onPress={() => void handleVowCheckin(p.id, true)}
                          style={[
                            styles.vowKeptBtn,
                            (busy || checkedToday || p.today_result===undefined) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowKeptText}>Kept today</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy || checkedToday || p.today_result===undefined||!!correctionReview||!!ending}
                          onPress={() => void handleVowCheckin(p.id, false)}
                          style={[
                            styles.vowBrokeBtn,
                            (busy || checkedToday || p.today_result===undefined) && styles.disabled,
                          ]}
                        >
                          <Text style={styles.vowBrokeText}>Broke it</Text>
                        </Pressable>
                      </View>
                    )}
                    <PromiseHistoryPanel owner={ownerId} promiseId={p.id} title={p.text} day={today} zone={zone} canCorrect={isVow&&!ending&&(!correctionReview||correctionReview===p.id)} onReviewChange={active=>setCorrectionReview(before=>active?p.id:before===p.id?null:before)} onCorrected={onReloadPromises}/>
                    {!!feedback && !p.today_corrected && (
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
                <Text accessibilityRole="header" style={[styles.sectionTitle, { marginTop: 12 }]}>
                  Past ({pastPromises.length})
                </Text>
                {pastPromises.map((p) => (
                  <View key={p.id} style={[styles.promiseRow, styles.pastRow]}>
                    <View style={styles.promiseInfo}>
                      <Text style={styles.promiseText}>{p.text}</Text>
                      <Text style={styles.meta}>
                        {PROMISE_CHECK_TYPE_LABELS[p.check_type]??p.check_type} · {p.status}
                      </Text>
                      <PromiseHistoryPanel owner={ownerId} promiseId={p.id} title={p.text} day={today} zone={zone}/>
                    </View>
                  </View>
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>

      <XCompanion placement="inline" bubbles={bubbles} onDismissBubbles={onDismissBubbles} onPoke={onPokeX} />
    </View>
  );
}

const styles = StyleSheet.create({
  reviewBox:{gap:8,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,padding:8},
  root: {
    flex: 1,
    backgroundColor: blue.night,
    paddingBottom: 6,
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
  summaryRow: { backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:12,padding:12,gap:5 },
  eyebrow:{color:blue.gold,fontSize:11,letterSpacing:1.2,fontWeight:'800'},
  summaryTitle:{color:blue.paper,fontSize:21,fontWeight:'800'},
  summaryText: { color: blue.cream, fontSize: 13,fontWeight:'700' },
  summaryNote:{color:'#ded3e7',fontSize:13,lineHeight:18},
  formCard: {
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  sectionTitle: { color: blue.cream, fontSize: 17, fontWeight: '800',marginTop:4 },
  cardTitle:{color:blue.ink,fontSize:18,fontWeight:'800'},
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 8,
    backgroundColor: '#fffbf0',
    color: blue.ink,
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
  submitBtn: { ...buttonArt.primary,minHeight:44,justifyContent:'center',
    paddingVertical: 10,
    alignItems: 'center',
  },
  submitText: { ...buttonArt.label, fontSize: 14 },
  disabled: { opacity: 0.45 },
  historyScroll:{flex:1,minHeight:0},
  listContent: { gap: 10,paddingHorizontal:12,paddingTop:12,paddingBottom:16 },
  emptyText: { color: '#e1d6e7', fontSize: 13 },
  promiseCard: {
    gap: 8,
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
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
  vowFeedbackText: { color: blue.secondary, fontSize: 12 },
  vowFeedbackSuccess: { color: '#24634e', fontWeight: '600' },
  vowFeedbackError: { color: blue.ember, fontWeight: '600' },
  promiseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: 12,
    padding: 12,
  },
  pastRow: { borderColor: blue.paperBorder },
  promiseInfo: { flex: 1, gap: 2 },
  promiseText: { color: blue.ink, fontSize: 16, fontWeight: '800' },
  meta: { color: blue.secondary, fontSize: 13,lineHeight:18 },
  endBtn: { ...buttonArt.danger,minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  endBtnText: { ...buttonArt.dangerLabel, fontSize: 12 },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
