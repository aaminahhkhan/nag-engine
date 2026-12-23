import {usePaletteStyles} from '../theme/PlayerPalette';
import XPortrait from './XPortrait';
import {BlueHourReveal} from './BlueHourMotion';
import {blueHourHome as blue} from '../theme/blueHourHome';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import {decodeOnboardingDraft,validateOnboardingPreferences,validLifeQuestTimezone,type OnboardingDraft} from '@foundation/core';
import type { GenderOption } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

export type OnboardingSubmitInput = {
  displayName: string;
  gender: GenderOption;
  prayersEnabled: boolean;
  timezone:string;
  nagsEnabled:boolean;
  quietHoursStart:string;
  quietHoursEnd:string;
};

type OnboardingModalProps = {
  visible: boolean;
  initialName: string;
  initialGender?: GenderOption;
  initialTimezone?:string;
  draftOwner?:string;
  busy: boolean;
  error: string | null;
  onSubmit: (input: OnboardingSubmitInput) => Promise<boolean>;
};

export default function OnboardingModal({
  visible,
  initialName,
  initialGender = 'unset',
  initialTimezone,draftOwner,
  busy,
  error,
  onSubmit,
}: OnboardingModalProps) {
  const styles=usePaletteStyles(paletteBase_styles);

  const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
  const defaultZone=initialTimezone&&initialTimezone!=='UTC'&&validLifeQuestTimezone(initialTimezone)?initialTimezone:deviceZone;
  const [draft,setDraft]=useState<OnboardingDraft>(()=>({version:1,step:0,displayName:initialName.slice(0,40),
    gender:initialGender,prayersEnabled:null,timezone:defaultZone,nagsEnabled:false,quietHoursStart:'',quietHoursEnd:''}));
  const {step,displayName:name,gender,prayersEnabled:prayerChoice}=draft;
  const key=draftOwner?'@lifequest/onboarding-draft/v1/'+draftOwner:null;
  const [loaded,setLoaded]=useState(!key);
  const [storageError,setStorageError]=useState('');
  const [retry,setRetry]=useState(0);
  const [localError,setLocalError]=useState('');
  const [saving,setSaving]=useState(false);
  const [saveFailed,setSaveFailed]=useState(false);
  const submitting=useRef(false);
  const writes=useRef(Promise.resolve());
  const pending=busy||saving;
  useEffect(()=>{
    if(!key)return;
    let active=true;setLoaded(false);setStorageError('');
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      const restored=decodeOnboardingDraft(raw);
      if(restored)setDraft(restored);
      setLoaded(true);
    }).catch(()=>{if(active)setStorageError('Could not open saved setup. Your draft was not overwritten.');});
    return()=>{active=false;};
  },[key,retry]);
  const update=(patch:Partial<OnboardingDraft>)=>{setLocalError('');setDraft(before=>({...before,...patch}));};
  // Persist each completed step before navigating. Debounced draft changes
  // cover mid-step app exits; serialized writes prevent older snapshots winning.
  const write=async(value:OnboardingDraft)=>{
    if(!key)return true;
    const attempt=writes.current.catch(()=>{}).then(()=>AsyncStorage.setItem(key,JSON.stringify(value)));
    writes.current=attempt.catch(()=>{});
    try{await attempt;setStorageError('');return true;}catch{setStorageError('Could not save this setup on your device. Retry before continuing.');return false;}
  };
  useEffect(()=>{
    if(!key||!loaded||pending||storageError)return;
    const timer=setTimeout(()=>void write(draft),180);
    return()=>clearTimeout(timer);
  },[draft,loaded,pending,key,storageError]);
  const navigate=async(next:OnboardingDraft['step'])=>{
    if(pending||submitting.current||!loaded)return;
    submitting.current=true;setSaving(true);
    const nextDraft={...draft,step:next};
    try{if(await write(nextDraft))setDraft(nextDraft);}
    finally{submitting.current=false;setSaving(false);}
  };
  const handleFinish=async()=>{
    if(pending||submitting.current||prayerChoice===null||!loaded)return;
    const problem=validateOnboardingPreferences(draft);
    if(problem){setLocalError(problem);return;}
    submitting.current=true;setSaving(true);setSaveFailed(false);
    try{
      if(!await write(draft))return;
      const ok=await onSubmit({displayName:name.trim(),gender,prayersEnabled:prayerChoice,
        timezone:draft.timezone.trim(),nagsEnabled:draft.nagsEnabled,
        quietHoursStart:draft.quietHoursStart.trim(),quietHoursEnd:draft.quietHoursEnd.trim()});
      if(!ok)setSaveFailed(true);
      else if(key){await writes.current;await AsyncStorage.removeItem(key).catch(()=>{});}
    }catch{setSaveFailed(true);}
    finally{submitting.current=false;setSaving(false);}
  };

  return (
    <Modal animationType="none" transparent visible={visible}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.card} contentContainerStyle={styles.cardContent} keyboardShouldPersistTaps="handled">
          {/* X Header */}
          <View style={styles.xHeader} testID="onboarding-x-guide">
            <View style={styles.guideIdentity}>
              <BlueHourReveal trigger={'setup-'+step} style={styles.guideMotion} still={!visible} testID="onboarding-x-motion">
                <View style={styles.xAvatar}><XPortrait size={48} testID="onboarding-x-portrait"/></View>
              </BlueHourReveal>
              <View><Text style={styles.guideName}>X</Text><Text style={styles.guideCaption}>Your companion</Text></View>
            </View>
            <View style={styles.stepGroup}>
              <View style={styles.stepPill}><Text style={styles.stepPillText}>Step {step + 1} / 4</Text></View>
              <View accessibilityRole="progressbar" accessibilityLabel="Setup progress" accessibilityValue={{min:0,max:4,now:step+1}} aria-valuemin={0} aria-valuemax={4} aria-valuenow={step+1} style={styles.steps}>
                {[0,1,2,3].map(i=><View key={i} accessible={false} style={[styles.stepDot,i<=step&&styles.stepDotDone]}/>)}
              </View>
            </View>
          </View>

          {!loaded && <View style={styles.body}>
            <Text style={styles.xLine}>{storageError||'Opening your saved setup…'}</Text>
            {!!storageError&&<Pressable accessibilityRole="button" onPress={()=>setRetry(n=>n+1)} style={styles.primaryBtn}><Text style={styles.primaryBtnText}>Retry setup</Text></Pressable>}
          </View>}
          {loaded && !!storageError && <View style={styles.errorBox}><Text accessibilityRole="alert" style={styles.errorText}>{storageError}</Text>
            <Pressable accessibilityRole="button" onPress={()=>void write(draft).then(ok=>{if(ok)setStorageError('');})} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Retry saving draft</Text></Pressable></View>}
          {step === 3 && (saveFailed||localError) && (
            <View style={styles.errorBox}>
              <Text accessibilityRole="alert" style={styles.errorText}>{localError || error || 'Couldn’t save your choices. Try again when you’re ready.'}</Text>
            </View>
          )}

          {loaded && step === 0 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"I’m X. What should I call you?"}
              </Text>
              <TextInput
                accessibilityLabel="What X should call you"
                autoCapitalize="words"
                maxLength={40}
                onChangeText={displayName=>update({displayName})}
                placeholder="Your name"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                value={name}
              />
              <Pressable
                accessibilityRole="button"
                disabled={pending}
                onPress={() => void navigate(1)}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.primaryBtnText}>Next</Text>
              </Pressable>
            </View>
          )}

          {loaded && step === 1 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"How should I refer to you? You can skip this."}
              </Text>
              <View style={styles.choiceList}>
                {(
                  [
                    { value: 'female', label: 'Female' },
                    { value: 'male', label: 'Male' },
                    { value: 'unset', label: 'Prefer not to say' },
                  ] as const
                ).map((option) => {
                  const selected = gender === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => update({gender:option.value})}
                      style={[styles.choiceBtn, selected && styles.choiceBtnSelected]}
                    >
                      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.navRow}>
                <Pressable accessibilityRole="button" onPress={() => void navigate(0)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void navigate(2)}
                  style={({ pressed }) => [styles.primaryBtn, styles.flex1, pressed && styles.pressed]}
                >
                  <Text style={styles.primaryBtnText}>Next</Text>
                </Pressable>
              </View>
            </View>
          )}

          {loaded && step === 2 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"Want a place to keep track of your five daily prayers? You can change this later in Settings."}
              </Text>
              <View style={styles.choiceList}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: prayerChoice === true, disabled: pending }}
                  disabled={pending}
                  onPress={() => update({prayersEnabled:true})}
                  style={[styles.choiceBtn, prayerChoice === true && styles.choiceBtnSelected]}
                >
                  <Text style={[styles.choiceText, prayerChoice === true && styles.choiceTextSelected]}>
                    Yes — Track daily prayers
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: prayerChoice === false, disabled: pending }}
                  disabled={pending}
                  onPress={() => update({prayersEnabled:false})}
                  style={[styles.choiceBtn, prayerChoice === false && styles.choiceBtnSelected]}
                >
                  <Text style={[styles.choiceText, prayerChoice === false && styles.choiceTextSelected]}>
                    No — Tasks only for now
                  </Text>
                </Pressable>
              </View>
              <View style={styles.navRow}>
                <Pressable accessibilityRole="button" disabled={pending} onPress={() => void navigate(1)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next"
                  accessibilityState={{ disabled: pending || prayerChoice === null, busy: pending }}
                  disabled={pending || prayerChoice === null}
                  onPress={() => void navigate(3)}
                  style={({ pressed }) => [styles.primaryBtn, styles.flex1, (pending || prayerChoice === null || pressed) && styles.pressed]}
                >
                  {pending ? (
                    <ActivityIndicator color={theme.colors.textInverse} size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Next</Text>
                  )}
                </Pressable>
              </View>
            </View>
          )}
          {loaded && step===3 && <View style={styles.body}>
            <Text accessibilityRole="header" style={styles.xLine}>Make the day yours.</Text>
            <Text style={styles.hint}>Your time zone keeps Agenda and reminders on the right day.</Text>
            <TextInput accessibilityLabel="LifeQuest time zone" style={styles.input} autoCapitalize="none" autoCorrect={false}
              value={draft.timezone} maxLength={100} onChangeText={timezone=>update({timezone})} placeholder="Asia/Karachi" editable={!pending}/>
            <Pressable accessibilityRole="button" disabled={pending} style={styles.secondaryBtn} onPress={()=>update({timezone:deviceZone})}>
              <Text style={styles.secondaryBtnText}>Use device time zone</Text></Pressable>
            <Text style={styles.xLine}>X reminders</Text>
            <Text style={styles.hint}>Only enable if you want task and study alerts. You can change this later.</Text>
            <View style={styles.choiceList}>
              {[true,false].map(enabled=><Pressable key={String(enabled)} accessibilityRole="radio" aria-checked={draft.nagsEnabled===enabled}
                accessibilityState={{checked:draft.nagsEnabled===enabled}} disabled={pending} style={[styles.choiceBtn,draft.nagsEnabled===enabled&&styles.choiceBtnSelected]}
                onPress={()=>update({nagsEnabled:enabled})}><Text style={[styles.choiceText,draft.nagsEnabled===enabled&&styles.choiceTextSelected]}>{enabled?'Enable X reminders':'Keep reminders off'}</Text></Pressable>)}
            </View>
            <Text style={styles.xLine}>Quiet hours (optional)</Text>
            <Text style={styles.hint}>Leave both blank if you don't want quiet hours.</Text>
            <View style={styles.navRow}>
              <TextInput accessibilityLabel="Setup quiet hours start" style={[styles.input,styles.flex1,styles.clockInput]} value={draft.quietHoursStart}
                placeholder="22:00" maxLength={5} onChangeText={quietHoursStart=>update({quietHoursStart})} editable={!pending}/>
              <TextInput accessibilityLabel="Setup quiet hours end" style={[styles.input,styles.flex1,styles.clockInput]} value={draft.quietHoursEnd}
                placeholder="07:00" maxLength={5} onChangeText={quietHoursEnd=>update({quietHoursEnd})} editable={!pending}/>
            </View>
            <View style={styles.navRow}>
              <Pressable accessibilityRole="button" disabled={pending} onPress={()=>void navigate(2)} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Back</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={pending||!!storageError} onPress={()=>void handleFinish()} style={[styles.primaryBtn,styles.flex1]}>
                <Text style={styles.primaryBtnText}>{pending?'Saving…':'Start'}</Text></Pressable>
            </View>
          </View>}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(38, 37, 66, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    flexGrow:0,maxHeight:'94%',
  },
  cardContent:{padding:theme.spacing.lg,gap:theme.spacing.md,width:'100%'},
  hint:{color:theme.colors.textSecondary,fontSize:13,lineHeight:19},
  xHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  xAvatar: {
    width: 52,
    height: 52,
    borderRadius: theme.radii.pill,
    backgroundColor: blue.tile,
    borderWidth: 2,
    borderColor: blue.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideIdentity:{flexDirection:'row',alignItems:'center',gap:8,flex:1,minWidth:0},
  guideMotion:{flexShrink:0},guideName:{fontSize:17,fontWeight:'800',color:blue.ink},
  guideCaption:{fontSize:11,color:blue.secondary},
  stepGroup:{alignItems:'center',gap:5},steps:{flexDirection:'row',gap:3},
  stepDot:{width:14,height:4,borderRadius:2,backgroundColor:blue.paperBorder},
  stepDotDone:{backgroundColor:blue.violet},
  stepPill: {
    backgroundColor: theme.colors.surfaceMuted,
    borderRadius: theme.radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
  },
  stepPillText: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  errorBox: {
    backgroundColor: theme.colors.errorBg,
    borderWidth: 1,
    borderColor: theme.colors.errorBorder,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.xs,
  },
  errorText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
  },
  body: {
    gap: theme.spacing.md,
  },
  xLine: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    lineHeight: theme.typography.lineHeight.relaxed,
    fontWeight: theme.typography.weight.medium,
  },
  input: {
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 11,
    fontSize: theme.typography.size.base,
    color: theme.colors.textPrimary,
  },
  clockInput:{width:0,minWidth:0,paddingHorizontal:10},
  choiceList: {
    gap: theme.spacing.xs,
  },
  choiceBtn: { ...buttonArt.tile,
    paddingVertical: 11,
    paddingHorizontal: theme.spacing.md,
  },
  choiceBtnSelected: { ...buttonArt.selected },
  choiceText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  choiceTextSelected: { ...buttonArt.selectedLabel },
  navRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  flex1: {
    flex: 1,
    minWidth:0,
  },
  primaryBtn: { ...buttonArt.primary,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  secondaryBtn: { ...buttonArt.tile,

    paddingVertical: 12,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  pressed: {
    opacity: 0.85,
  },
});

const paletteBase_styles=styles;
