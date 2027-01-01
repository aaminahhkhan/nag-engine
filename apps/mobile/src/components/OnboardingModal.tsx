import {usePaletteStyles} from '../theme/PlayerPalette';
import XPortrait from './XPortrait';
import TimezoneMatches from './TimezoneMatches';
import {BlueHourReveal} from './BlueHourMotion';
import {blueHourHome as blue} from '../theme/blueHourHome';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import {decodeOnboardingDraft,validateOnboardingPreferences,reviewQuietHours,validLifeQuestTimezone,validProfileTimezoneSelection,searchTimezoneCities,type OnboardingDraft} from '@foundation/core';
import * as Crypto from 'expo-crypto';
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
  const defaults=():OnboardingDraft=>({version:1,step:0,displayName:initialName.slice(0,40),
    gender:initialGender,prayersEnabled:null,timezone:defaultZone,nagsEnabled:false,quietHoursStart:'',quietHoursEnd:''});
  const [draft,setDraft]=useState<OnboardingDraft>(defaults);
  const {step,displayName:name,gender,prayersEnabled:prayerChoice}=draft;
  const timezoneRef=useRef<ComponentRef<typeof TextInput>>(null);
  const timezoneMatches=useMemo(()=>step===3&&draft.timezone.trim().length>=2&&!validProfileTimezoneSelection(draft.timezone)?searchTimezoneCities(draft.timezone):null,[step,draft.timezone]);
  const key=draftOwner?'@lifequest/onboarding-draft/v1/'+draftOwner:null;
  const [loaded,setLoaded]=useState(!key),[stale,setStale]=useState(false);
  const [storageError,setStorageError]=useState('');
  const [damaged,setDamaged]=useState<string|null>(null),[reviewRestart,setReviewRestart]=useState(false),[restarted,setRestarted]=useState(false);
  const [retry,setRetry]=useState(0);
  const [localError,setLocalError]=useState('');
  const [saving,setSaving]=useState(false);
  const [saveFailed,setSaveFailed]=useState(false);
  const [quietOpen,setQuietOpen]=useState(false);
  const quiet=reviewQuietHours(draft.quietHoursStart,draft.quietHoursEnd);
  const quietTone=quiet.kind==='window'?semantic.care:quiet.kind==='invalid'?semantic.pending:semantic.muted;
  const submitting=useRef(false),writes=useRef<Promise<void>>(Promise.resolve());
  const raw=useRef<string|null>(null),generation=useRef(0),alive=useRef(false),readyRef=useRef(!key),staleRef=useRef(false),edited=useRef(false);
  const pending=busy||saving;
  const invalidate=()=>{staleRef.current=true;if(alive.current){setStale(true);setStorageError('Setup changed in another window. Your unfinished text is still here; reload the saved setup before continuing.');}};
  useEffect(()=>{
    alive.current=true;const token=++generation.current;readyRef.current=!key;staleRef.current=false;
    setLoaded(!key);setStorageError('');setStale(false);setDamaged(null);setReviewRestart(false);edited.current=false;
    if(key)void AsyncStorage.getItem(key).then(bytes=>{
      if(!alive.current||generation.current!==token)return;
      let restored:OnboardingDraft|null;
      try{restored=decodeOnboardingDraft(bytes);}
      catch{if(bytes!==null){setDamaged(bytes);setStorageError('Your unfinished setup could not be read.');return;}throw Error('Could not read setup.');}
      raw.current=bytes;
      const next=restored??defaults();setDraft(next);setQuietOpen(!!(next.quietHoursStart||next.quietHoursEnd));
      readyRef.current=true;setLoaded(true);
    }).catch(()=>{if(alive.current&&generation.current===token)setStorageError('Could not open saved setup. Your draft was not overwritten.');});
    return()=>{alive.current=false;readyRef.current=false;generation.current++;};
  },[key,retry]);
  useEffect(()=>{
    if(!key||Platform.OS!=='web'||typeof window==='undefined')return;
    const change=(event:StorageEvent)=>{if(readyRef.current&&(event.key===null||event.key===key&&event.newValue!==raw.current))invalidate();};
    window.addEventListener('storage',change);return()=>window.removeEventListener('storage',change);
  },[key]);
  const update=(patch:Partial<OnboardingDraft>)=>{if(submitting.current||pending)return;edited.current=true;setLocalError('');setDraft(before=>({...before,...patch}));};
  const chooseTimezone=(timezone:string)=>{update({timezone});if(Platform.OS==='web')requestAnimationFrame(()=>timezoneRef.current?.focus());else Keyboard.dismiss();};
  // Preserve the actual exact source, not merely the same step number. A
  // different tab may have saved different choices at the same step.
  const write=async(value:OnboardingDraft)=>{
    if(!key)return true;
    if(!readyRef.current||staleRef.current)return false;
    const token=generation.current;
    const current=()=>alive.current&&readyRef.current&&!staleRef.current&&generation.current===token;
    const attempt=writes.current.catch(()=>{}).then(async()=>{
      if(!current())return false;
      try{
        const bytes=JSON.stringify(value);decodeOnboardingDraft(bytes);
        const before=raw.current;
        const save=()=>AsyncStorage.compareAndSetItem(key,before,bytes,current);
        const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,save):await save();
        if(!alive.current||generation.current!==token)return false;
        if(!ok){if(readyRef.current)invalidate();return false;}
        if(staleRef.current)return false;
        raw.current=bytes;setStorageError('');return true;
      }catch{if(current())setStorageError('Could not save this setup on your device. Retry before continuing.');return false;}
    });
    writes.current=attempt.then(()=>{},()=>{});
    return attempt;
  };
  useEffect(()=>{
    if(!key||!loaded||pending||storageError||stale||!edited.current||JSON.stringify(draft)===raw.current)return;
    const timer=setTimeout(()=>void write(draft),180);
    return()=>clearTimeout(timer);
  },[draft,loaded,pending,key,storageError,stale]);
  const navigate=async(next:OnboardingDraft['step'])=>{
    if(pending||submitting.current||!loaded||staleRef.current||storageError)return;
    submitting.current=true;setSaving(true);setLocalError('');
    const nextDraft={...draft,step:next};
    try{if(await write(nextDraft))setDraft(nextDraft);}
    finally{submitting.current=false;if(alive.current)setSaving(false);}
  };
  const handleFinish=async()=>{
    if(pending||submitting.current||prayerChoice===null||!loaded||storageError||staleRef.current)return;
    const problem=validateOnboardingPreferences(draft);
    if(problem){if(problem.toLowerCase().includes('quiet'))setQuietOpen(true);setLocalError(problem);return;}
    submitting.current=true;setSaving(true);setSaveFailed(false);
    try{
      if(!await write(draft)||staleRef.current)return;
      const confirmedBytes=JSON.stringify(draft);
      const ok=await onSubmit({displayName:name.trim(),gender,prayersEnabled:prayerChoice,
        timezone:draft.timezone.trim(),nagsEnabled:draft.nagsEnabled,
        quietHoursStart:draft.quietHoursStart.trim(),quietHoursEnd:draft.quietHoursEnd.trim()});
      if(!ok){if(alive.current)setSaveFailed(true);}
      else if(key){
        // Profile completion normally unmounts this modal. It authorizes
        // removing only the exact bytes that were submitted, not a newer
        // draft another window saved after this confirmation began.
        await writes.current;
        const remove=()=>AsyncStorage.compareAndRemoveItem(key,confirmedBytes);
        await (Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,remove):remove()).catch(()=>{});
      }
    }catch{if(alive.current)setSaveFailed(true);}
    finally{submitting.current=false;if(alive.current)setSaving(false);}
  };
  const restartDamaged=async()=>{
    if(!key||!draftOwner||damaged===null||!reviewRestart||pending||submitting.current||loaded)return;
    submitting.current=true;setSaving(true);setStorageError('');
    const original=damaged,token=generation.current;
    const current=()=>alive.current&&generation.current===token&&!readyRef.current;
    try{
      const digest=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,original);
      if(!current())return;
      const replacement=JSON.stringify(defaults());
      const recover=()=>AsyncStorage.preserveAndRecoverOnboardingDraft(draftOwner,digest,original,replacement,current);
      const result=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,recover):await recover();
      if(!current())return;
      if(result==='recovered'){setRestarted(true);setRetry(n=>n+1);}
      else if(result==='stale'){setDamaged(null);setReviewRestart(false);setStorageError('Saved setup changed. Retry opening the current draft before recovering anything.');}
      else if(result==='retained-copy-exists'){setStorageError('Could not safely keep the exact original. Nothing was intentionally replaced. Retry opening setup.');}
      else{setDamaged(null);setReviewRestart(false);setStorageError('Could not verify the fresh setup. The original is preserved; retry opening setup.');}
    }catch{if(current())setStorageError('Could not safely keep the original and start again. Nothing was intentionally replaced. Try again.');}
    finally{submitting.current=false;if(alive.current)setSaving(false);}
  };
  const reloadSaved=()=>{setLocalError('');setSaveFailed(false);setRetry(n=>n+1);};
  const blocked=pending||!loaded||stale||!!storageError;
  const primaryDisabled=blocked||(step===2||step===3)&&prayerChoice===null;

  return (
    <Modal animationType="none" transparent visible={visible} onRequestClose={()=>{if(step>0&&!blocked)void navigate((step-1) as OnboardingDraft['step']);}}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* X Header */}
          <View style={styles.xHeader} testID="onboarding-x-guide">
            <View style={styles.guideIdentity}>
              <BlueHourReveal trigger={'setup-'+step} style={styles.guideMotion} still={!visible} testID="onboarding-x-motion">
                <View style={styles.xAvatar}><XPortrait size={48} testID="onboarding-x-portrait"/></View>
              </BlueHourReveal>
              <View><Text style={styles.guideName}>X</Text><Text style={styles.guideCaption}>Your companion</Text></View>
            </View>
            {damaged!==null?<Text style={styles.stepPillText}>Setup recovery</Text>:<View style={styles.stepGroup}>
              <View style={styles.stepPill}><Text style={styles.stepPillText}>Step {step + 1} / 4</Text></View>
              <View accessibilityRole="progressbar" accessibilityLabel="Setup progress" accessibilityValue={{min:0,max:4,now:step+1}} aria-valuemin={0} aria-valuemax={4} aria-valuenow={step+1} style={styles.steps}>
                {[0,1,2,3].map(i=><View key={i} accessible={false} style={[styles.stepDot,i<=step&&styles.stepDotDone]}/>)}
              </View>
            </View>}
          </View>

          <ScrollView key={step} style={styles.bodyScroll} contentContainerStyle={styles.cardContent} keyboardShouldPersistTaps="handled" testID="onboarding-step-body">
          {!loaded && <View style={styles.body}>
            {damaged!==null?<View style={styles.recoveryPanel} testID="onboarding-damaged-review">
              <Text accessibilityRole="header" style={styles.recoveryTitle}>{reviewRestart?'Keep the original and start again?':'Your unfinished setup could not be read.'}</Text>
              <Text style={styles.xLine}>{reviewRestart?'Only the unfinished setup starts over. The exact original stays private on this device and can be included in your personal data export after setup. Your existing account records are not changed.':'You can try opening it again, or review a fresh setup without erasing the unreadable original.'}</Text>
              {reviewRestart&&<Text style={styles.recoveryHint}>You will choose your name, prayer preference, time zone and reminders again. Reminders stay off unless you choose otherwise.</Text>}
              {!!storageError&&storageError!=='Your unfinished setup could not be read.'&&<Text accessibilityRole="alert" style={styles.errorText}>{storageError}</Text>}
              {reviewRestart?<><Pressable accessibilityRole="button" accessibilityState={{disabled:pending}} disabled={pending} onPress={()=>void restartDamaged()} style={[styles.primaryBtn,pending&&styles.disabled]}><Text style={styles.primaryBtnText}>{pending?'Keeping original…':'Keep original & start again'}</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={pending} onPress={()=>{setReviewRestart(false);setStorageError('Your unfinished setup could not be read.');}} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Cancel fresh setup</Text></Pressable></>:<>
              <Pressable accessibilityRole="button" disabled={pending} onPress={()=>setReviewRestart(true)} style={styles.primaryBtn}><Text style={styles.primaryBtnText}>Review a fresh setup</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={pending} onPress={reloadSaved} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Retry setup</Text></Pressable></>}
            </View>:<>
              <Text accessibilityRole={storageError?'alert':undefined} style={styles.xLine}>{storageError||'Opening your saved setup…'}</Text>
              {!!storageError&&<Pressable accessibilityRole="button" disabled={pending} onPress={reloadSaved} style={styles.primaryBtn}><Text style={styles.primaryBtnText}>Retry setup</Text></Pressable>}
            </>}
          </View>}
          {loaded && !!storageError && <View style={styles.errorBox}><Text accessibilityRole="alert" style={styles.errorText}>{storageError}</Text>
            {stale?<><Text style={styles.hint}>Reload replaces this unfinished text with the latest saved copy. Your completed account choices are safe.</Text><Pressable accessibilityRole="button" onPress={reloadSaved} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Reload saved setup</Text></Pressable></>:<Pressable accessibilityRole="button" onPress={()=>void write(draft).then(ok=>{if(ok)setStorageError('');})} style={styles.secondaryBtn}><Text style={styles.secondaryBtnText}>Retry saving draft</Text></Pressable>}</View>}

          {loaded && step === 0 && (
            <View style={styles.body}>
              {restarted&&<Text style={styles.recoveryHint} accessibilityLiveRegion="polite">Original kept. You can choose your setup again.</Text>}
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
                editable={!pending}
                value={name}
              />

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
                      accessibilityLabel={option.label}
                      accessibilityState={{ checked:selected,disabled:pending }} aria-checked={selected}
                      disabled={pending}
                      onPress={() => update({gender:option.value})}
                      style={[styles.choiceBtn, selected && styles.choiceBtnSelected]}
                    >
                      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
                        {selected?'✓ ':''}{option.label}
                      </Text>
                    </Pressable>
                  );
                })}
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
                  accessibilityLabel="Yes — Track daily prayers"
                  accessibilityState={{ checked: prayerChoice === true, disabled: pending }} aria-checked={prayerChoice===true}
                  disabled={pending}
                  onPress={() => update({prayersEnabled:true})}
                  style={[styles.choiceBtn, prayerChoice === true && styles.choicePrayerSelected]}
                >
                  <Text style={[styles.choiceText, prayerChoice === true && styles.choicePrayerText]}>
                    {prayerChoice===true?'✓ ':''}Yes — Track daily prayers
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel="No — Tasks only for now"
                  accessibilityState={{ checked: prayerChoice === false, disabled: pending }} aria-checked={prayerChoice===false}
                  disabled={pending}
                  onPress={() => update({prayersEnabled:false})}
                  style={[styles.choiceBtn, prayerChoice === false && styles.choiceBtnSelected]}
                >
                  <Text style={[styles.choiceText, prayerChoice === false && styles.choiceTextSelected]}>
                    {prayerChoice===false?'✓ ':''}No — Tasks only for now
                  </Text>
                </Pressable>
              </View>

            </View>
          )}
          {loaded && step===3 && <View style={styles.body}>
            <Text accessibilityRole="header" style={styles.xLine}>Make the day yours.</Text>
            <Text style={styles.hint}>Your time zone keeps Agenda and reminders on the right day. Type a city, country or exact zone name.</Text>
            <TextInput ref={timezoneRef} accessibilityLabel="LifeQuest time zone" style={styles.input} autoCapitalize="none" autoCorrect={false}
              value={draft.timezone} maxLength={100} onChangeText={timezone=>update({timezone})} placeholder="Karachi or Asia/Karachi" editable={!pending}/>
            {!!timezoneMatches&&<TimezoneMatches results={timezoneMatches} disabled={pending} onChoose={chooseTimezone}/>}
            <Pressable accessibilityRole="button" disabled={pending} style={styles.secondaryBtn} onPress={()=>update({timezone:deviceZone})}>
              <Text style={styles.secondaryBtnText}>Use device time zone</Text></Pressable>
            <Text style={styles.xLine}>X reminders</Text>
            <Text style={styles.hint}>Only enable if you want task and study alerts. You can change this later.</Text>
            <View style={styles.choiceList}>
              {[true,false].map(enabled=><Pressable key={String(enabled)} accessibilityRole="radio" aria-checked={draft.nagsEnabled===enabled}
                accessibilityLabel={enabled?'Enable X reminders':'Keep reminders off'} accessibilityState={{checked:draft.nagsEnabled===enabled}} disabled={pending} style={[styles.choiceBtn,draft.nagsEnabled===enabled&&styles.choiceBtnSelected]}
                onPress={()=>update({nagsEnabled:enabled})}><Text style={[styles.choiceText,draft.nagsEnabled===enabled&&styles.choiceTextSelected]}>{draft.nagsEnabled===enabled?'✓ ':''}{enabled?'Enable X reminders':'Keep reminders off'}</Text></Pressable>)}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Quiet hours (optional)" accessibilityState={{expanded:quietOpen,disabled:pending}} aria-expanded={quietOpen} disabled={pending} onPress={()=>setQuietOpen(v=>!v)} style={styles.disclosure}>
              <View style={styles.flex1}><Text style={styles.xLine}>Quiet hours (optional)</Text><Text style={styles.hint}>{quiet.kind==='window'?draft.quietHoursStart+' to '+draft.quietHoursEnd:quiet.summary}</Text></View>
              <Text style={styles.chevron}>{quietOpen?'−':'+'}</Text>
            </Pressable>
            {quietOpen&&<View style={styles.quietPanel}><View testID="setup-quiet-hours-summary" style={{backgroundColor:quietTone.surface,borderColor:quietTone.border,borderWidth:1,borderRadius:8,padding:8,gap:3}}><Text style={[styles.hint,{color:quietTone.ink,fontWeight:'800'}]}>{quiet.summary}</Text><Text style={[styles.hint,{color:quietTone.ink}]}>{quiet.kind==='invalid'?'Choose two valid, different times, or clear both.':'Leave both blank to keep quiet hours off. Times use your chosen time zone.'}</Text></View>
              <View style={styles.navRow}>
                <View style={styles.flex1}><Text style={styles.hint}>From</Text><TextInput accessibilityLabel="Setup quiet hours start" style={[styles.input,styles.clockInput]} value={draft.quietHoursStart}
                  placeholder="22:00" maxLength={5} onChangeText={quietHoursStart=>update({quietHoursStart})} editable={!pending}/></View>
                <View style={styles.flex1}><Text style={styles.hint}>Until</Text><TextInput accessibilityLabel="Setup quiet hours end" style={[styles.input,styles.clockInput]} value={draft.quietHoursEnd}
                  placeholder="07:00" maxLength={5} onChangeText={quietHoursEnd=>update({quietHoursEnd})} editable={!pending}/></View>
              </View>
            </View>}
          </View>}
        </ScrollView>
        {loaded&&<View style={styles.footer} testID="onboarding-actions">
          {step===3&&(saveFailed||localError)&&!stale&&<View style={styles.errorBox}><Text accessibilityRole="alert" style={styles.errorText}>{localError||error||'Couldn’t save your choices. Try again when you’re ready.'}</Text></View>}
          <View style={styles.navRow}>
            {step>0&&<Pressable accessibilityRole="button" accessibilityLabel="Back" disabled={blocked} onPress={()=>void navigate((step-1) as OnboardingDraft['step'])} style={[styles.secondaryBtn,blocked&&styles.disabled]}><Text style={[styles.secondaryBtnText,blocked&&styles.disabledText]}>Back</Text></Pressable>}
            <Pressable accessibilityRole="button" accessibilityLabel={step===3?'Start':'Next'} accessibilityState={{disabled:primaryDisabled,busy:pending}}
              disabled={primaryDisabled} onPress={()=>step===3?void handleFinish():void navigate((step+1) as OnboardingDraft['step'])}
              style={({pressed})=>[styles.primaryBtn,styles.flex1,primaryDisabled&&styles.disabled,pressed&&styles.pressed]}>
              {pending?<ActivityIndicator color={semantic.muted.ink} size="small"/>:<Text style={[styles.primaryBtnText,primaryDisabled&&styles.disabledText]}>{step===3?'Start':'Next'}</Text>}
            </Pressable>
          </View>
        </View>}
        </View>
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
  bodyScroll:{flexGrow:0,flexShrink:1},
  cardContent:{padding:theme.spacing.lg,gap:theme.spacing.md,width:'100%'},
  footer:{padding:theme.spacing.lg,paddingTop:10,borderTopWidth:1,borderColor:theme.colors.border,gap:8},
  disabled:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderBottomColor:semantic.muted.border},
  disabledText:{color:semantic.muted.ink},
  disclosure:{borderWidth:1,borderColor:theme.colors.border,borderRadius:theme.radii.md,minHeight:52,padding:10,flexDirection:'row',alignItems:'center',gap:8,backgroundColor:theme.colors.surfaceMuted},
  chevron:{color:blue.ink,fontWeight:'800',fontSize:22},quietPanel:{gap:6},
  hint:{color:theme.colors.textSecondary,fontSize:13,lineHeight:19},
  xHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',padding:theme.spacing.lg,paddingBottom:10,borderBottomWidth:1,borderColor:semantic.care.border,backgroundColor:semantic.care.surface,borderTopLeftRadius:theme.radii.xl,borderTopRightRadius:theme.radii.xl,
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
  guideMotion:{flexShrink:0},guideName:{fontSize:17,fontWeight:'800',color:semantic.care.ink},
  guideCaption:{fontSize:11,color:semantic.care.ink},
  stepGroup:{alignItems:'center',gap:5},steps:{flexDirection:'row',gap:3},
  stepDot:{width:14,height:4,borderRadius:2,backgroundColor:blue.paperBorder},
  stepDotDone:{backgroundColor:semantic.care.ink},
  stepPill: {
    backgroundColor: semantic.care.surface,
    borderRadius: theme.radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: semantic.care.border,
  },
  stepPillText: {
    color: semantic.care.ink,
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
  recoveryPanel:{gap:12,padding:12,borderWidth:1,borderColor:semantic.pending.border,borderRadius:10,backgroundColor:semantic.pending.surface},
  recoveryTitle:{fontSize:20,lineHeight:26,fontWeight:'800',color:semantic.pending.ink},
  recoveryHint:{fontSize:13,lineHeight:19,color:semantic.care.ink,backgroundColor:semantic.care.surface,padding:10,borderRadius:8},
  xLine: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    lineHeight: theme.typography.lineHeight.relaxed,
    fontWeight: theme.typography.weight.medium,
  },
  input: {
    minHeight:44,backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 11,
    fontSize: theme.typography.size.base,
    color: theme.colors.textPrimary,
  },
  clockInput:{minWidth:0,paddingHorizontal:10},
  choiceList: {
    gap: theme.spacing.xs,
  },
  choiceBtn: { ...buttonArt.tile,minHeight:44,justifyContent:'center',backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,
    paddingVertical: 11,
    paddingHorizontal: theme.spacing.md,
  },
  choiceBtnSelected: { backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderBottomColor:semantic.plan.ink },
  choicePrayerSelected:{backgroundColor:semantic.prayer.surface,borderColor:semantic.prayer.ink,borderBottomColor:semantic.prayer.ink},
  choiceText: { color:blue.ink,fontWeight:'700',
    fontSize: theme.typography.size.md,
  },
  choiceTextSelected: { color:semantic.plan.ink,fontWeight:'800' },
  choicePrayerText:{color:semantic.prayer.ink,fontWeight:'800'},
  navRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  flex1: {
    flex: 1,
    minWidth:0,
  },
  primaryBtn: { ...buttonArt.primary,minHeight:48,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  secondaryBtn: { ...buttonArt.tile,minHeight:48,backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.paperBorder,

    paddingVertical: 12,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { color:blue.ink,fontWeight:'700',
    fontSize: theme.typography.size.md,
  },
  pressed: {
    opacity: 0.85,
  },
});

const paletteBase_styles=styles;
