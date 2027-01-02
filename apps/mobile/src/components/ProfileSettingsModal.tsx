import InAppQuietPauseControls,{type QuietPauseEntry} from './InAppQuietPauseControls';
import type {useInAppQuietPause} from '../lib/useInAppQuietPause';
import {reviewQuietHours,isXTone,type XTone} from '@foundation/core';
import XTonePreview from './XTonePreview';
import QuestArtBadge from './QuestArtBadge';
import type {HomeQuestGlyphId} from './HomeQuestGlyph';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { visualSemantics as semantic } from '../theme/visualSemantics';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import PhoneAlertStatus from './PhoneAlertStatus';
import {PROFILE_SETTINGS_CONFLICT,planSettingsConflict,stableSettingsValue,type SettingsConflictSnapshot,type SettingsDraft} from '../lib/profileSettingsConflict';
import PhoneQueueReview from './PhoneQueueReview';
import DeviceAlertCategories from './DeviceAlertCategories';
import type {useDeviceAlertPreferences} from '../lib/useDeviceAlertPreferences';
import type { GenderOption, ProfileData, ProfileSettingsBaseline } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import LocalAISettings from './LocalAISettings';
import type {useLocalAISettings} from '../lib/useLocalAISettings';

export type ProfileSettingsInput = {
  displayName: string;
  gender: GenderOption;
  prayersEnabled: boolean;
  intensity: number;
  nagsEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  eveningReviewTime?:string;

  morningReviewTime?:string;

  expectedTimezone?:string;
  baseline:ProfileSettingsBaseline;
};

type ProfileSettingsModalProps = {
  profile: ProfileData;
  owner?:string;
  trust?:number|null;
  localAI?:ReturnType<typeof useLocalAISettings>;
  deviceAlerts?:ReturnType<typeof useDeviceAlertPreferences>;
  prayerPhoneStatus?:string;
  tomorrowPrayer?:ReturnType<typeof import('../lib/useTomorrowPrayerReview').useTomorrowPrayerReview>;
  quietPause?:ReturnType<typeof useInAppQuietPause>;quietPauseEntry?:QuietPauseEntry;
  prayersEnabled: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: ProfileSettingsInput) => Promise<boolean>;
  onReadCurrentSettings?:(owner:string,zone:string)=>Promise<SettingsConflictSnapshot|null>;
  onClearError?:()=>void;
  onAdoptCurrentSettings?:(snapshot:SettingsConflictSnapshot)=>boolean;
  onSignOut: () => void;
  onOpenDev: () => void;
  onOpenPrivacy: () => void;
  onOpenPrayerLocation:()=>void;
  onOpenTimezoneReview?:()=>void;
  visible?:boolean;
  initialSection?:SettingsSection;
};

const webSwitchColors = Platform.OS === 'web' ? { activeThumbColor: blue.gold } : {};

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
export type SettingsSection='profile'|'calendar'|'reminders'|'categories'|'checkins'|'localAI';
const settingsGlyphs:Record<SettingsSection,HomeQuestGlyphId>={profile:'cards',calendar:'agenda',reminders:'chat',categories:'rest',checkins:'rest',localAI:'help'};
type LeaveSettings='close'|'privacy'|'timezone'|'signOut'|'dev';

export default function ProfileSettingsModal({
  profile,owner,trust,localAI,deviceAlerts,prayerPhoneStatus,tomorrowPrayer,quietPause,quietPauseEntry,
  prayersEnabled,
  busy,
  error,
  onClose,
  onSave,onReadCurrentSettings,onClearError,onAdoptCurrentSettings,
  onSignOut,
  onOpenDev,onOpenPrivacy,onOpenPrayerLocation,onOpenTimezoneReview,visible=true,initialSection='profile',
}: ProfileSettingsModalProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const [displayName, setDisplayName] = useState(profile.display_name ?? '');
  const [gender, setGender] = useState<GenderOption>(profile.gender ?? 'unset');
  const [prayers, setPrayers] = useState(prayersEnabled);
  const [intensity, setIntensity] = useState(profile.intensity ?? 2);
  const [nagsEnabled, setNagsEnabled] = useState(profile.nags_enabled ?? true);
  const [quietStart, setQuietStart] = useState(profile.quiet_hours_start?.slice(0, 5) ?? '');
  const [quietEnd, setQuietEnd] = useState(profile.quiet_hours_end?.slice(0, 5) ?? '');
  const [eveningTime,setEveningTime]=useState(profile.evening_review_time?.slice(0,5)??'');
  const [morningTime,setMorningTime]=useState(profile.morning_review_time?.slice(0,5)??'');
  const openedZone=useRef(profile.timezone);
  // Each edit is measured against the profile shown when this sheet opened.
  // A refresh must not turn untouched controls into writes.
  const baseline=useRef<ProfileSettingsBaseline>({
    display_name:profile.display_name??null,gender:profile.gender??'unset',
    prayer_location:profile.prayer_location??null,prayersEnabled,
    intensity:profile.intensity??2,nags_enabled:profile.nags_enabled??true,
    quiet_hours_start:profile.quiet_hours_start??null,quiet_hours_end:profile.quiet_hours_end??null,
    morning_review_time:profile.morning_review_time??null,evening_review_time:profile.evening_review_time??null,
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const [conflictOpen,setConflictOpen]=useState(false),[conflictSnapshot,setConflictSnapshot]=useState<SettingsConflictSnapshot|null>(null);
  const [conflictChecking,setConflictChecking]=useState(false),[conflictMessage,setConflictMessage]=useState(''),[rebaseNotice,setRebaseNotice]=useState('');
  const conflictSerial=useRef(0),conflictLock=useRef(false),mounted=useRef(true),seenConflictFields=useRef(new Set<string>());
  const scope=useRef({owner,zone:profile.timezone,visible});scope.current={owner,zone:profile.timezone,visible};
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;++conflictSerial.current;conflictLock.current=false;};},[]);
  const currentDraft:SettingsDraft={displayName,gender,prayers,intensity,nagsEnabled,quietStart,quietEnd,morningTime,eveningTime};
  const conflictPlan=conflictSnapshot?planSettingsConflict(baseline.current,currentDraft,conflictSnapshot.baseline,seenConflictFields.current):null;
  const [openSection,setOpenSection]=useState<SettingsSection|null>(initialSection);
  const [leaveReview,setLeaveReview]=useState<LeaveSettings|null>(null);
  const [tonePreview,setTonePreview]=useState<{initialTone:XTone;trust:number|null|undefined;gender:GenderOption}|null>(null);
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const offsets=useRef<Partial<Record<SettingsSection,number>>>({});
  const pendingScroll=useRef<SettingsSection|null>(initialSection==='profile'?null:initialSection);
  const formScroll=useRef(0),beforeLeaveScroll=useRef(0);
  const beforeLeaveFocus=useRef<HTMLElement|null>(null);
  const beforeToneScroll=useRef(0),beforeToneFocus=useRef<HTMLElement|null>(null);
  const beforeConflictScroll=useRef(0),beforeConflictFocus=useRef<HTMLElement|null>(null);
  const scrollToSection=(id:SettingsSection)=>{
    const y=offsets.current[id];if(y!==undefined)scroll.current?.scrollTo({y:Math.max(0,y-2),animated:false});
  };
  const reveal=(id:SettingsSection)=>{
    if(openSection===id){scrollToSection(id);return;}
    // The preceding expanded section collapses in the same render. Its old
    // height is still in offsets until Yoga/DOM layout commits. Scrolling to
    // that cached y now can hide the new header and even its first control.
    // Wait for the newly expanded group's own committed onLayout instead.
    pendingScroll.current=id;setOpenSection(id);
  };
  const opened=baseline.current,clockPart=(value:string|null|undefined)=>value?.slice(0,5)??'';
  const profileDirty=(displayName.trim()||null)!==opened.display_name||gender!==opened.gender;
  const calendarDirty=prayers!==opened.prayersEnabled;
  const remindersDirty=nagsEnabled!==opened.nags_enabled||intensity!==opened.intensity||quietStart.trim()!==clockPart(opened.quiet_hours_start)||quietEnd.trim()!==clockPart(opened.quiet_hours_end);
  const morningDirty=morningTime.trim()!==clockPart(opened.morning_review_time),eveningDirty=eveningTime.trim()!==clockPart(opened.evening_review_time);
  const checkinsDirty=morningDirty||eveningDirty;
  const anyDirty=profileDirty||calendarDirty||remindersDirty||checkinsDirty;
  const cleanDone=!anyDirty;
  const categorySaving=openSection==='categories'&&!!deviceAlerts?.saving;
  const summaryClock=(value:string)=>value.trim()?(HHMM_REGEX.test(value.trim())?value.trim():'needs review'):'off';
  const quietDirty=quietStart.trim()!==clockPart(opened.quiet_hours_start)||quietEnd.trim()!==clockPart(opened.quiet_hours_end);
  const quiet=reviewQuietHours(quietStart,quietEnd);
  const quietSummary=quiet.kind==='window'?'Quiet '+quietStart.trim()+'–'+quietEnd.trim():quiet.summary;
  const quietTone=quiet.kind==='window'?semantic.care:quiet.kind==='invalid'?semantic.pending:semantic.muted;
  const clearQuiet=()=>{setQuietStart('');setQuietEnd('');setLocalError(null);};
  const section=(id:SettingsSection,title:string,name:string,summary:string,dirty:boolean,children:ReactNode)=>{
    const expanded=openSection===id;
    const tone=id==='calendar'?semantic.prayer:id==='reminders'?semantic.plan:id==='checkins'||id==='categories'?semantic.care:id==='localAI'?semantic.muted:null;
    return <View key={id} testID={'settings-section-'+id} style={styles.group} onLayout={e=>{
      offsets.current[id]=e.nativeEvent.layout.y;
      if(Platform.OS!=='web'&&expanded&&pendingScroll.current===id)requestAnimationFrame(()=>{
        if(pendingScroll.current!==id)return;
        scrollToSection(id);pendingScroll.current=null;
      });
    }}>
      <Pressable accessibilityRole="button" accessibilityLabel={name} accessibilityHint={summary+(dirty?' · Unsaved edits':'')} accessibilityState={{expanded,disabled:busy}} aria-expanded={expanded}
        disabled={busy} onPress={()=>{if(expanded){pendingScroll.current=null;setOpenSection(null);}else reveal(id);}}
        style={({pressed})=>[styles.groupHeader,expanded&&styles.groupHeaderOpen,tone&&{backgroundColor:tone.surface,borderBottomColor:tone.border},pressed&&styles.pressed]}>
        <QuestArtBadge id={settingsGlyphs[id]} tone={tone??semantic.muted} inset compact/>
        <View style={styles.groupCopy}><Text testID={'settings-section-title-'+id} style={[styles.groupTitle,tone&&{color:tone.ink}]}>{title}{dirty?' · Edited':''}</Text><Text style={[styles.groupSummary,tone&&{color:tone.ink}]}>{summary}</Text></View>
        <Text accessible={false} aria-hidden style={[styles.groupChevron,tone&&{color:tone.ink}]}>{expanded?'−':'+'}</Text>
      </Pressable>
      <View testID={'settings-content-'+id} style={[styles.groupContent,!expanded&&styles.hiddenContent]} accessibilityElementsHidden={!expanded} importantForAccessibility={expanded?'auto':'no-hide-descendants'} aria-hidden={!expanded}>{children}</View>
    </View>;
  };
  const submitting = useRef(false);
  const leaveDescriptions:Record<LeaveSettings,string>={close:'close Settings',privacy:'open your data and privacy',timezone:'review another time zone',signOut:'sign out',dev:'open developer tools'};
  const runLeave=(target:LeaveSettings)=>{
    if(target==='privacy'){onOpenPrivacy();return;}
    if(target==='timezone'){onOpenTimezoneReview?.();return;}
    onClose();if(target==='signOut')onSignOut();if(target==='dev')onOpenDev();
  };
  const currentWebScroll=()=>Platform.OS==='web'?(scroll.current as unknown as {getScrollableNode?:()=>HTMLElement|null}|null)?.getScrollableNode?.():null;
  // The DOM has committed by this layout effect, before it is painted.
  // Do not schedule a delayed web scroll that can move a button between
  // a user's pointer-down and pointer-up (notably the account footer).
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||!visible||!openSection||pendingScroll.current!==openSection)return;
    const node=currentWebScroll(),section=node?.querySelector<HTMLElement>('[data-testid="settings-section-'+openSection+'"]');
    pendingScroll.current=null;
    if(node&&section)node.scrollTop=Math.max(0,node.scrollTop+section.getBoundingClientRect().top-node.getBoundingClientRect().top-2);
  },[openSection,visible]);

  const openTonePreview=()=>{
    if(submitting.current||busy||leaveReview||tonePreview)return;
    beforeToneScroll.current=currentWebScroll()?.scrollTop??formScroll.current;
    beforeToneFocus.current=Platform.OS==='web'&&typeof document!=='undefined'&&document.activeElement instanceof HTMLElement?document.activeElement:null;
    if(Platform.OS!=='web')Keyboard.dismiss();
    // Capture this confirmed/example trust once so the comparison does not
    // change when the account refreshes. No actual conversation is started.
    setTonePreview({initialTone:isXTone(intensity)?intensity:2,trust,gender});
  };
  const closeTonePreview=(chosen?:XTone)=>{
    if(!tonePreview||chosen!==undefined&&(busy||submitting.current))return;
    if(chosen!==undefined)setIntensity(chosen);
    const y=beforeToneScroll.current;
    setTonePreview(null);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const node=currentWebScroll();
      if(node){
        node.scrollTop=y;
        const target=beforeToneFocus.current?.isConnected&&beforeToneFocus.current!==document.body?beforeToneFocus.current:node.querySelector<HTMLElement>('[data-testid="settings-tone-preview-launch"]');
        target?.focus({preventScroll:true});
      }else scroll.current?.scrollTo({y,animated:false});
    }));
  };
  useLayoutEffect(()=>{
    if(Platform.OS==='web'&&tonePreview&&visible)document.querySelector<HTMLElement>('[aria-label="Back to settings from tone preview"]')?.focus({preventScroll:true});
  },[tonePreview,visible]);

  const checkConflict=async(apply=false)=>{
    if(!owner||!onReadCurrentSettings||conflictLock.current||busy)return;
    const id=++conflictSerial.current,expectedOwner=owner,expectedZone=openedZone.current,previous=conflictSnapshot;
    if(scope.current.zone!==expectedZone){setConflictSnapshot(null);setConflictMessage('Your calendar changed. Close and reopen Settings to review the current values. Nothing was saved.');return;}
    const current=()=>mounted.current&&conflictSerial.current===id&&scope.current.owner===expectedOwner&&scope.current.zone===expectedZone&&scope.current.visible;
    conflictLock.current=true;setConflictChecking(true);setConflictMessage('');
    try{
      const next=await onReadCurrentSettings(expectedOwner,expectedZone);
      if(!current()){if(mounted.current&&conflictSerial.current===id){setConflictSnapshot(null);setConflictMessage('Your account or calendar changed. Close and reopen Settings. Nothing was saved.');}return;}
      if(!next||next.owner!==expectedOwner||next.zone!==expectedZone){setConflictSnapshot(null);setConflictMessage('Could not verify the current saved settings. Check again, or go back to your edits.');return;}
      const observe=()=>{
        const plan=planSettingsConflict(baseline.current,currentDraft,next.baseline,seenConflictFields.current);
        for(const field of plan.conflicted)seenConflictFields.current.add(field);
      };
      observe();
      if(!apply){setConflictSnapshot(next);return;}
      if(!previous||stableSettingsValue(previous)!==stableSettingsValue(next)){
        setConflictSnapshot(next);setConflictMessage('Saved settings changed again. Review the refreshed values before continuing.');return;
      }
      if(onAdoptCurrentSettings&&!onAdoptCurrentSettings(next)){setConflictSnapshot(null);setConflictMessage('Could not verify the current saved settings. Check again, or go back to your edits.');return;}
      const planned=planSettingsConflict(baseline.current,currentDraft,next.baseline,seenConflictFields.current).draft;
      seenConflictFields.current.clear();
      baseline.current=next.baseline;
      setDisplayName(planned.displayName);setGender(planned.gender);setPrayers(planned.prayers);setIntensity(planned.intensity);setNagsEnabled(planned.nagsEnabled);
      setQuietStart(planned.quietStart);setQuietEnd(planned.quietEnd);setMorningTime(planned.morningTime);setEveningTime(planned.eveningTime);
      setLocalError(null);onClearError?.();setRebaseNotice('Review updated. Your remaining edits have not been saved.');
      closeConflict();
    }catch{if(current()){setConflictSnapshot(null);setConflictMessage('Could not verify the current saved settings. Check again, or go back to your edits.');}}
    finally{if(mounted.current&&conflictSerial.current===id){conflictLock.current=false;setConflictChecking(false);}}
  };
  useLayoutEffect(()=>{
    if(Platform.OS==='web'&&conflictOpen&&visible)document.querySelector<HTMLElement>('[aria-label="Close current settings review"]')?.focus({preventScroll:true});
  },[conflictOpen,visible]);
  const openConflict=()=>{
    if(!owner||!onReadCurrentSettings||busy||conflictLock.current)return;
    beforeConflictScroll.current=currentWebScroll()?.scrollTop??formScroll.current;
    beforeConflictFocus.current=Platform.OS==='web'&&typeof document!=='undefined'&&document.activeElement instanceof HTMLElement?document.activeElement:null;
    if(Platform.OS!=='web')Keyboard.dismiss();
    setConflictSnapshot(null);setConflictMessage('');setConflictOpen(true);void checkConflict();
  };
  const closeConflict=()=>{
    ++conflictSerial.current;conflictLock.current=false;setConflictChecking(false);setConflictOpen(false);setConflictSnapshot(null);setConflictMessage('');
    const y=beforeConflictScroll.current;
    requestAnimationFrame(()=>requestAnimationFrame(()=>{const node=currentWebScroll();if(node){node.scrollTop=y;const requested=beforeConflictFocus.current;const target=requested?.isConnected&&requested!==document.body?requested:document.querySelector<HTMLElement>('[data-testid="profile-settings-sheet"] [aria-label="Save changes"], [data-testid="profile-settings-sheet"] [aria-label="Done"]');target?.focus({preventScroll:true});}else scroll.current?.scrollTo({y,animated:false});}));
  };
  const requestLeave=(target:LeaveSettings)=>{
    if(submitting.current||busy||tonePreview||conflictOpen)return;
    if(anyDirty){
      beforeLeaveScroll.current=currentWebScroll()?.scrollTop??formScroll.current;
      beforeLeaveFocus.current=Platform.OS==='web'&&typeof document!=='undefined'&&document.activeElement instanceof HTMLElement?document.activeElement:null;
      if(Platform.OS!=='web')Keyboard.dismiss();
      setLeaveReview(target);
    }else runLeave(target);
  };
  const keepEditing=()=>{
    const y=beforeLeaveScroll.current;setLeaveReview(null);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const node=currentWebScroll();if(node){node.scrollTop=y;const target=beforeLeaveFocus.current;if(target?.isConnected&&target!==document.body)target.focus({preventScroll:true});}else scroll.current?.scrollTo({y,animated:false});
    }));
  };
  const requestClose = () => {
    if(tonePreview){closeTonePreview();return;}
    if(conflictOpen){closeConflict();return;}
    if(submitting.current||busy)return;
    if(leaveReview){keepEditing();return;}
    requestLeave('close');
  };

  const handleSave = async (afterSave?:LeaveSettings) => {
    if (submitting.current || busy || tonePreview || conflictOpen) return;
    setRebaseNotice('');
    setLeaveReview(null);
    setLocalError(null);
    const trimmedStart = quietStart.trim();
    const trimmedEnd = quietEnd.trim();

    // Preserve untouched legacy clocks while allowing unrelated edits. Never
    // save a newly entered empty/invalid interval as active quiet time.
    if (quietDirty && quiet.error) {
      setLocalError(quiet.error);reveal('reminders');return;
    }

    const evening=eveningTime.trim();
    if(eveningDirty&&evening&&!HHMM_REGEX.test(evening)){
      setLocalError('Enter an evening review time in 24-hour HH:MM format, or leave it blank.');reveal('checkins');return;
    }
    const morning=morningTime.trim();
    if(morningDirty&&morning&&!HHMM_REGEX.test(morning)){
      setLocalError('Enter a morning check-in time in 24-hour HH:MM format, or leave it blank.');reveal('checkins');return;
    }
    submitting.current = true;
    try {
      const ok = await onSave({
        displayName: displayName.trim(),
        gender,
        prayersEnabled: prayers,
        intensity,
        nagsEnabled,
        quietHoursStart: trimmedStart,
        quietHoursEnd: trimmedEnd,
        eveningReviewTime:eveningDirty?evening:undefined,expectedTimezone:openedZone.current,
        morningReviewTime:morningDirty?morning:undefined,baseline:baseline.current,
      });
      if (ok) {if(afterSave)runLeave(afterSave);else onClose();}
    } finally {
      submitting.current = false;
    }
  };

  return (
    // Keep the paper sheet opaque from the first readable frame.
    <Modal animationType="none" onRequestClose={requestClose} transparent visible={visible}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="profile-settings-sheet">
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>{tonePreview?"X’s tone":conflictOpen?'Review saved settings':"Profile & Settings"}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tonePreview?"Back to settings from tone preview":conflictOpen?'Close current settings review':"Close settings"} disabled={busy&&!tonePreview}
              onPress={requestClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>{tonePreview||conflictOpen?"←":"✕"}</Text>
            </Pressable>
          </View>

          {!tonePreview&&!conflictOpen&&!!(localError || error) && (
            <View style={styles.errorBox}>
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>{localError || error}</Text>
              {!localError&&error?.startsWith(PROFILE_SETTINGS_CONFLICT)&&!!owner&&!!onReadCurrentSettings&&<Pressable accessibilityRole="button" disabled={busy} onPress={openConflict} style={styles.linkBtn}><Text style={styles.linkText}>Review current settings</Text></Pressable>}
            </View>
          )}

          {!tonePreview&&!conflictOpen&&<Text accessibilityLiveRegion="polite" style={[styles.dirtyNotice,anyDirty?styles.dirtyOn:styles.dirtyOff]}>{anyDirty?"Unsaved changes · Save changes to apply":"No unsaved profile changes"}</Text>}
          {!tonePreview&&!conflictOpen&&!!rebaseNotice&&<Text accessibilityLiveRegion="polite" style={[styles.dirtyNotice,styles.dirtyOff]}>{rebaseNotice}</Text>}
          {conflictOpen&&<View testID="settings-conflict-review" style={styles.conflictReview}>
            <Text style={styles.hint}>Nothing was saved. Use the current values for changed fields; your other edits stay in this sheet until you save.</Text>
            <ScrollView style={styles.conflictScroll} contentContainerStyle={styles.conflictRows} keyboardShouldPersistTaps="handled">
              {conflictChecking&&<Text accessibilityLiveRegion="polite" style={styles.hint}>Checking the current account…</Text>}
              {!!conflictMessage&&<Text accessibilityLiveRegion="polite" style={styles.errorText}>{conflictMessage}</Text>}
              {!conflictChecking&&!!conflictPlan&&conflictPlan.rows.map(row=>{
                const tone=row.decision==='keep'?semantic.care:row.decision==='resolved'?semantic.plan:semantic.pending;
                return <View key={row.label} style={[styles.conflictRow,{backgroundColor:tone.surface,borderColor:tone.border}]}>
                  <Text style={[styles.groupTitle,{color:tone.ink}]}>{row.label}</Text>
                  <Text style={[styles.statusCopy,{color:tone.ink}]}>Saved: {row.saved}</Text>
                  {row.edit!==null&&<Text style={[styles.statusCopy,{color:tone.ink}]}>Your edit: {row.edit}</Text>}
                  <Text style={[styles.statusTitle,{color:tone.ink}]}>{row.decision==='keep'?'Keep your edit in the draft':row.decision==='resolved'?'Already saved on the account':'Use the current saved value'}</Text>
                </View>;
              })}
              {!conflictChecking&&!!conflictPlan&&!conflictPlan.rows.length&&<Text style={styles.hint}>The current values match. You can return to your sheet.</Text>}
            </ScrollView>
            {!!conflictPlan&&<Pressable accessibilityRole="button" disabled={conflictChecking||busy} style={[styles.saveBtn,(conflictChecking||busy)&&styles.pressed]} onPress={()=>void checkConflict(true)}><Text style={styles.saveBtnText}>Use current values and keep other edits</Text></Pressable>}
            {!conflictPlan&&!conflictChecking&&<Pressable accessibilityRole="button" disabled={busy} style={styles.linkBtn} onPress={()=>void checkConflict()}><Text style={styles.linkText}>Check current settings again</Text></Pressable>}
            <Pressable accessibilityRole="button" style={styles.linkBtn} onPress={closeConflict}><Text style={styles.linkText}>Back to my edits</Text></Pressable>
          </View>}
          {tonePreview&&<XTonePreview initialTone={tonePreview.initialTone} trust={tonePreview.trust} gender={tonePreview.gender} busy={busy} onUse={closeTonePreview}/>}
          {leaveReview&&<View testID="settings-unsaved-review" style={styles.leaveReview}>
            <Text accessibilityRole="header" style={styles.groupTitle}>Save your changes first?</Text>
            <Text style={styles.hint}>You are about to {leaveDescriptions[leaveReview]}. The profile edits in this sheet have not been saved.</Text>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void handleSave(leaveReview)} style={styles.saveBtn}><Text style={styles.saveBtnText}>Save changes and continue</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={()=>runLeave(leaveReview)} style={[styles.linkBtn,buttonArt.danger]}><Text style={buttonArt.dangerLabel}>Discard changes and continue</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={keepEditing} style={styles.linkBtn}><Text style={styles.linkText}>Keep editing</Text></Pressable>
          </View>}
          <ScrollView ref={scroll} testID="settings-form-scroll" onScroll={e=>{if(!leaveReview&&!tonePreview&&!conflictOpen)formScroll.current=e.nativeEvent.contentOffset.y;}} scrollEventThrottle={80} style={leaveReview||tonePreview||conflictOpen?styles.hiddenContent:undefined} accessibilityElementsHidden={!!leaveReview||!!tonePreview||conflictOpen} importantForAccessibility={leaveReview||tonePreview||conflictOpen?'no-hide-descendants':'auto'} aria-hidden={!!leaveReview||!!tonePreview||conflictOpen} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            {section('profile','Profile','Profile settings','Name and personal preferences',profileDirty,<>
            {/* Display Name */}
            <View style={styles.field}>
              <Text style={styles.label}>Display name</Text>
              <TextInput
                accessibilityLabel="Display name"
                editable={!busy}
                maxLength={40}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                value={displayName}
              />
            </View>

            {/* Gender */}
            <View style={styles.field}>
              <Text style={styles.label}>Gender</Text>
              <View style={styles.pillRow}>
                {(
                  [
                    { value: 'female', label: 'Female' },
                    { value: 'male', label: 'Male' },
                    { value: 'unset', label: 'Unset' },
                  ] as const
                ).map((item) => {
                  const active = gender === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="radio"
                      aria-checked={active}
                      accessibilityState={{ checked: active }}
                      disabled={busy}
                      onPress={() => setGender(item.value)}
                      style={[styles.pillBtn, active && styles.pillBtnActive]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            </>)}
            {section('calendar','Prayer & calendar','Prayer and calendar settings','Prayer tracking '+(prayers?'on':'off')+' · '+profile.timezone,calendarDirty,<>
            {/* Prayer Tracking */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>Daily Prayer Tracker</Text>
                <Text style={styles.hint}>Track Fajr, Dhuhr, Asr, Maghrib, and Isha</Text>
              </View>
              <Switch
                accessibilityLabel="Daily Prayer Tracker"
                style={styles.switchTarget}
                hitSlop={8}
                disabled={busy||profile.prayer_location?.timezone_review_required===true}
                onValueChange={setPrayers}
                {...webSwitchColors}
                thumbColor={prayers ? blue.gold : blue.cream}
                trackColor={{ false: blue.paperBorder, true: blue.violet }}
                value={prayers}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Prayer timetable</Text>
              <Text style={styles.hint}>{profile.prayer_location?.timezone_review_required?'The calendar clock changed. Review your location for the new time zone, then enable the tracker.':profile.prayer_location?.lat!==undefined?'Location saved. Review or change it without modifying existing prayer records.':'Set a location to calculate your daily prayer windows.'}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={onOpenPrayerLocation} style={styles.linkBtn}><Text style={styles.linkText}>Prayer location</Text></Pressable>
            </View>

              {!!onOpenTimezoneReview&&<View style={styles.field}>
                <Text style={styles.label}>Time zone</Text>
                <Text style={styles.hint}>Saved time zone: {profile.timezone}. Review a different zone before changing your calendar.</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Review timezone change" disabled={busy} onPress={()=>requestLeave('timezone')}
                  style={({pressed})=>[{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},pressed&&buttonArt.pressed]}>
                  <Text style={buttonArt.label}>Review timezone change</Text>
                </Pressable>
              </View>}

            </>)}
            {section('reminders','X reminders & tone','Reminder settings','Reminders '+(nagsEnabled?'on':'off')+' · '+(intensity===1?'Gentle':intensity===3?'Direct':'Regular')+' · '+quietSummary,remindersDirty,<>
            {/* Nags Enabled */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>X reminders</Text>
                <Text style={styles.hint}>Task and study reminders from X.</Text>
              </View>
              <Switch
                accessibilityLabel="X reminders"
                style={styles.switchTarget}
                hitSlop={8}
                disabled={busy}
                onValueChange={setNagsEnabled}
                {...webSwitchColors}
                thumbColor={nagsEnabled ? blue.gold : blue.cream}
                trackColor={{ false: blue.paperBorder, true: blue.violet }}
                value={nagsEnabled}
              />
            </View>

            {openSection==='reminders'&&visible&&!conflictOpen&&quietPause&&<InAppQuietPauseControls quiet={quietPause} entry={quietPauseEntry} busy={busy}/>}
            {openSection==='reminders'&&visible&&!conflictOpen&&<PhoneAlertStatus saved={profile.nags_enabled??true} draft={nagsEnabled} busy={busy}/>}
            {owner&&openSection==='reminders'&&visible&&!conflictOpen&&<PhoneQueueReview owner={owner} zone={profile.timezone} savedGlobal={profile.nags_enabled??true} selected={deviceAlerts?.preferences??null} quietStart={profile.quiet_hours_start} quietEnd={profile.quiet_hours_end} busy={busy||!!deviceAlerts?.saving}/>}

            {/* Intensity */}
            <View style={styles.field}>
              <Text style={styles.label}>X intensity</Text>
              <Text style={styles.hint}>Changes the tone of task and poke replies. Reminder timing stays the same.</Text>
              <View style={styles.pillRow}>
                {[
                  { value: 1, label: 'Gentle' },
                  { value: 2, label: 'Regular' },
                  { value: 3, label: 'Direct' },
                ].map((item) => {
                  const active = intensity === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      accessibilityRole="radio" accessibilityLabel={item.label}
                      aria-checked={active}
                      accessibilityState={{ checked: active }}
                      disabled={busy}
                      onPress={() => setIntensity(item.value)}
                      style={[styles.toneChoice, active && styles.toneChoiceActive]}
                    >
                      <Text style={[styles.toneChoiceText, active && styles.toneChoiceTextActive]}>
                        {active ? '✓ ' : ''}{item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable testID="settings-tone-preview-launch" accessibilityRole="button" accessibilityLabel="Preview X’s tone" disabled={busy} onPress={openTonePreview} style={[styles.linkBtn,styles.tonePreviewAction]}>
                <Text style={styles.linkText}>Preview X’s replies ›</Text>
              </Pressable>
            </View>

            {/* Quiet Hours */}
            <View style={styles.field}>
              <Text style={styles.label}>Quiet hours</Text>
              <View testID="quiet-hours-summary" style={[styles.reminderStatus,{backgroundColor:quietTone.surface,borderColor:quietTone.border}]}>
                <Text style={[styles.statusTitle,{color:quietTone.ink}]}>{quiet.summary}</Text>
                <Text style={[styles.statusCopy,{color:quietTone.ink}]}>{quiet.kind==='window'?'From '+quietStart.trim()+' until '+quietEnd.trim()+(quiet.overnight?' the next day.':'.'):quiet.kind==='invalid'?'Choose two valid, different times, or clear the interval.':'Choose a start and end to protect your rest.'}</Text>
              </View>
              <Text style={styles.hint}>24-hour time · {profile.timezone}</Text>
              <View style={styles.quietRow}>
                <TextInput
                  maxLength={5}
                  accessibilityLabel="Quiet hours start"
                  editable={!busy}
                  onChangeText={value=>{setQuietStart(value);setLocalError(null);}}
                  placeholder="22:00"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.input, styles.flex1]}
                  value={quietStart}
                />
                <Text style={styles.quietDash}>to</Text>
                <TextInput
                  maxLength={5}
                  accessibilityLabel="Quiet hours end"
                  editable={!busy}
                  onChangeText={value=>{setQuietEnd(value);setLocalError(null);}}
                  placeholder="07:00"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.input, styles.flex1]}
                  value={quietEnd}
                />
              </View>
              {!!(quietStart||quietEnd)&&<Pressable accessibilityRole="button" accessibilityLabel="Clear quiet hours" disabled={busy} onPress={clearQuiet} style={styles.clearQuiet}><Text style={styles.clearQuietText}>Clear quiet hours</Text></Pressable>}
            </View>

            </>)}
            {deviceAlerts&&section('categories','Phone alert categories','Phone alert categories',deviceAlerts.preferences?Object.values(deviceAlerts.preferences).filter(Boolean).length+' selected · this device':deviceAlerts.error?'Selections not verified':'Checking device…',false,
              openSection==='categories'&&visible?<DeviceAlertCategories settings={deviceAlerts} prayerPhoneStatus={prayerPhoneStatus} tomorrowPrayer={tomorrowPrayer} savedGlobal={profile.nags_enabled??true} busy={busy}/>:null)}
            {section('checkins','Daily check-ins','Daily check-in settings','Morning '+summaryClock(morningTime)+' · Evening '+summaryClock(eveningTime),checkinsDirty,<>
            <View testID="settings-checkin-guide" style={styles.checkinGuide}>
              <Text style={styles.checkinGuideTitle}>In-app only · {profile.timezone}</Text>
              <Text style={styles.checkinGuideText}>X can check in while LifeQuest is open. Quiet hours and X reminders still apply. No phone alarm, automatic tasks or day closure. Leave a time blank to turn it off.</Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Morning check-in time</Text>
              <Text style={styles.hint}>An invitation to plan your day.</Text>
              <TextInput accessibilityLabel="Morning check-in time" maxLength={5} placeholder="Off · e.g. 08:00" placeholderTextColor={theme.colors.textMuted}
                editable={!busy} onChangeText={value=>{setMorningTime(value);setLocalError(null);}} style={styles.input} value={morningTime}/>
              {!!morningTime&&<Pressable accessibilityRole="button" accessibilityLabel="Turn off morning check-in" disabled={busy} onPress={()=>{setMorningTime('');setLocalError(null);}} style={styles.pillBtn}><Text style={styles.pillText}>Turn off morning check-in</Text></Pressable>}
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Evening review time</Text>
              <Text style={styles.hint}>A gentle look at unfinished tasks.</Text>
              <TextInput accessibilityLabel="Evening review time" maxLength={5} placeholder="Off · e.g. 21:00" placeholderTextColor={theme.colors.textMuted}
                editable={!busy} onChangeText={value=>{setEveningTime(value);setLocalError(null);}} style={styles.input} value={eveningTime}/>
              {!!eveningTime&&<Pressable accessibilityRole="button" accessibilityLabel="Turn off evening review" disabled={busy} onPress={()=>{setEveningTime('');setLocalError(null);}} style={styles.pillBtn}><Text style={styles.pillText}>Turn off evening review</Text></Pressable>}
            </View>

            </>)}
            {localAI&&section('localAI','Optional local AI','Optional local AI settings',!localAI.ready?'Checking this device…':localAI.config?(localAI.preconfigured?'Build-configured · approval per message':'Configured · approval per message'):'Off · rule-based chat works',false,<LocalAISettings state={localAI}/>)}
            <View style={styles.footerLinks}>
              <Text accessibilityRole="header" style={styles.groupTitle}>Account &amp; data</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={()=>requestLeave('privacy')} style={[styles.linkBtn,styles.privacyLink]}>
                <Text style={[styles.linkText,styles.privacyLinkText]}>Your data &amp; privacy</Text>
              </Pressable>
              {process.env.EXPO_PUBLIC_DEV_TOOLS==='true'&&<Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={()=>requestLeave('dev')}
                style={styles.linkBtn}
              >
                <Text style={styles.linkText}>Developer tools</Text>
              </Pressable>}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={()=>requestLeave('signOut')}
                style={[styles.linkBtn, buttonArt.danger]}
              >
                <Text style={[styles.dangerLinkText, buttonArt.dangerLabel]}>Sign out</Text>
              </Pressable>
            </View>
          </ScrollView>
          {!leaveReview&&!tonePreview&&!conflictOpen&&<Pressable
            accessibilityRole="button"
            accessibilityLabel={categorySaving?"Saving category":busy?"Saving changes":cleanDone?"Done":"Save changes"}
            disabled={busy||categorySaving}
            onPress={() => cleanDone?requestClose():void handleSave()}
            style={({ pressed }) => [styles.saveBtn,cleanDone&&styles.doneBtn, pressed && styles.pressed]}
          >
            {busy||categorySaving ? (
              <ActivityIndicator color={theme.colors.textInverse} size="small" />
            ) : (
              <Text style={styles.saveBtnText}>{cleanDone?"Done":"Save changes"}</Text>
            )}
          </Pressable>}

        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(38, 37, 66, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 370,
    height: '88%',
    maxHeight: '88%',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textPrimary,
  },
  closeBtn: { ...buttonArt.tile,
    minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closeText: { ...buttonArt.label,
    fontSize: 16,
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
  form: {
    gap: 8,
    paddingBottom: theme.spacing.xs,
  },
  group:{borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,overflow:'hidden',backgroundColor:blue.paper},
  groupHeader:{minHeight:52,paddingHorizontal:10,paddingVertical:7,flexDirection:'row',alignItems:'center',gap:8},
  groupHeaderOpen:{backgroundColor:theme.colors.surfaceMuted,borderBottomWidth:1,borderBottomColor:blue.paperBorder},
  groupCopy:{flex:1,minWidth:0,gap:3},
  groupTitle:{fontSize:14,fontWeight:'800',color:theme.colors.textPrimary},
  groupSummary:{fontSize:12,color:theme.colors.textMuted,lineHeight:17},
  groupChevron:{fontSize:19,color:blue.secondary,fontWeight:'700',paddingHorizontal:4},
  groupContent:{padding:10,gap:12},
  hiddenContent:{display:'none'},
  dirtyNotice:{fontSize:12,fontWeight:'700',paddingHorizontal:9,paddingVertical:6,borderRadius:6,borderWidth:1},
  dirtyOn:{color:semantic.pending.ink,backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
  dirtyOff:{color:semantic.done.ink,backgroundColor:semantic.done.surface,borderColor:semantic.done.border},
  conflictReview:{flex:1,minHeight:0,gap:9},conflictScroll:{flex:1,minHeight:0},conflictRows:{gap:8,paddingBottom:8},conflictRow:{gap:4,padding:10,borderWidth:1,borderRadius:8},
  leaveReview:{flex:1,gap:12,padding:12,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper},
  field: {
    gap: 6,
    paddingBottom: theme.spacing.xs,
  },
  label: {
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
    color: theme.colors.textPrimary,
  },
  hint: {
    fontSize: theme.typography.size.xs,
    color: theme.colors.textMuted,
  },
  input: {
    minHeight: 44,
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 9,
    fontSize: theme.typography.size.md,
    color: theme.colors.textPrimary,
  },
  pillRow: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  pillBtn: { ...buttonArt.tile,
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 8,
    alignItems: 'center',
  },
  pillBtnActive: { ...buttonArt.selected },
  pillText: { ...buttonArt.label,
    fontSize: theme.typography.size.sm,
  },
  pillTextActive: { ...buttonArt.selectedLabel },
  tonePreviewAction:{minHeight:44},
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  switchTarget:{minWidth:44,minHeight:44,alignSelf:"center"},
  switchInfo: {
    flex: 1,
    gap: 2,
  },
  reminderStatus:{borderWidth:1,borderRadius:8,padding:9,gap:3},
  statusTitle:{fontSize:13,fontWeight:'800'},
  statusCopy:{fontSize:12,lineHeight:17},
  toneChoice:{flex:1,minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:8,backgroundColor:blue.paper,alignItems:'center',justifyContent:'center',paddingHorizontal:3},
  toneChoiceActive:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.ink,borderWidth:2},
  toneChoiceText:{fontSize:12,color:blue.ink,fontWeight:'600'},
  toneChoiceTextActive:{color:semantic.plan.ink,fontWeight:'800'},
  clearQuiet:{minHeight:44,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10,borderRadius:8,borderWidth:1,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
  clearQuietText:{fontSize:12,fontWeight:'700',color:semantic.plan.ink},
  quietRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  quietDash: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.sm,
  },
  flex1: {
    flex: 1,
    minWidth: 0,
    width: 0,
  },
  saveBtn: { ...buttonArt.primary,
    minHeight: 48, justifyContent: 'center',
    paddingVertical: 12,
    alignItems: 'center',
  },
  doneBtn:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderBottomColor:blue.shadow},
  checkinGuide:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:9,gap:4},
  checkinGuideTitle:{fontSize:13,fontWeight:'800',color:semantic.care.ink},
  checkinGuideText:{fontSize:12,lineHeight:17,color:semantic.care.ink},
  saveBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  footerLinks: {
    flexDirection: 'column',
    gap:6,
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderSubtle,
    paddingTop: theme.spacing.sm,
  },
  linkBtn: { ...buttonArt.tile,
    minHeight: 44, justifyContent: 'center', paddingHorizontal: 9,
  },
  linkText: { ...buttonArt.label,
    fontSize: theme.typography.size.sm,
  },
  privacyLink:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderBottomColor:semantic.care.ink},
  privacyLinkText:{color:semantic.care.ink},
  dangerLinkText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.accent,
    fontWeight: theme.typography.weight.semibold,
  },
  pressed: {
    opacity: 0.85,
  },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
