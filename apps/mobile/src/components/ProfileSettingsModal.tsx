import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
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
import {requestNotificationPermissions} from '../lib/notifications';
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
  localAI?:ReturnType<typeof useLocalAISettings>;
  prayersEnabled: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: ProfileSettingsInput) => Promise<boolean>;
  onSignOut: () => void;
  onOpenDev: () => void;
  onOpenPrivacy: () => void;
  onOpenPrayerLocation:()=>void;
  onOpenTimezoneReview?:()=>void;
  visible?:boolean;
};

const webSwitchColors = Platform.OS === 'web' ? { activeThumbColor: blue.gold } : {};

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export default function ProfileSettingsModal({
  profile,localAI,
  prayersEnabled,
  busy,
  error,
  onClose,
  onSave,
  onSignOut,
  onOpenDev,onOpenPrivacy,onOpenPrayerLocation,onOpenTimezoneReview,visible=true,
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
  const [alertNotice,setAlertNotice]=useState('');
  const [alertBusy,setAlertBusy]=useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const submitting = useRef(false);
  const requestClose = () => {
    if (!submitting.current && !busy) onClose();
  };

  const handleSave = async () => {
    if (submitting.current || busy) return;
    setLocalError(null);
    const trimmedStart = quietStart.trim();
    const trimmedEnd = quietEnd.trim();

    if ((trimmedStart && !trimmedEnd) || (!trimmedStart && trimmedEnd)) {
      setLocalError('Set both quiet-hours start and end (HH:MM), or leave both blank.');
      return;
    }
    if (trimmedStart && (!HHMM_REGEX.test(trimmedStart) || !HHMM_REGEX.test(trimmedEnd))) {
      setLocalError('Quiet hours must be in 24-hour HH:MM format (e.g. 22:00 and 07:00).');
      return;
    }

    const evening=eveningTime.trim();
    if(evening&&!HHMM_REGEX.test(evening)){
      setLocalError('Enter an evening review time in 24-hour HH:MM format, or leave it blank.');return;
    }
    const morning=morningTime.trim();
    if(morning&&!HHMM_REGEX.test(morning)){
      setLocalError('Enter a morning check-in time in 24-hour HH:MM format, or leave it blank.');return;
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
        eveningReviewTime:evening,expectedTimezone:openedZone.current,
        morningReviewTime:morning,baseline:baseline.current,
      });
      if (ok) onClose();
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
            <Text accessibilityRole="header" style={styles.title}>Profile & Settings</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close settings" disabled={busy}
              onPress={requestClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {!!(localError || error) && (
            <View style={styles.errorBox}>
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>{localError || error}</Text>
            </View>
          )}

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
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

            {/* Prayer Tracking */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>Daily Prayer Tracker</Text>
                <Text style={styles.hint}>Track Fajr, Dhuhr, Asr, Maghrib, and Isha</Text>
              </View>
              <Switch
                accessibilityLabel="Daily Prayer Tracker"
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

            {/* Nags Enabled */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>X reminders</Text>
                <Text style={styles.hint}>Allow task and study reminders from X</Text>
              </View>
              <Switch
                accessibilityLabel="X reminders"
                disabled={busy}
                onValueChange={setNagsEnabled}
                {...webSwitchColors}
                thumbColor={nagsEnabled ? blue.gold : blue.cream}
                trackColor={{ false: blue.paperBorder, true: blue.violet }}
                value={nagsEnabled}
              />
            </View>

            {Platform.OS!=='web' && nagsEnabled && profile.nags_enabled && <View style={styles.field}>
              <Pressable accessibilityRole="button" disabled={busy||alertBusy} style={styles.pillBtn} onPress={async()=>{
                setAlertBusy(true);setAlertNotice('');
                try{const ok=await requestNotificationPermissions();setAlertNotice(ok?'Phone alerts are allowed. Save to apply your reminder settings.':'Phone alerts are blocked. Enable LifeQuest in your phone settings.');}
                catch{setAlertNotice('Could not check device permission. Try again.');}finally{setAlertBusy(false);}
              }}><Text style={styles.pillText}>{alertBusy?'Checking permission…':'Allow phone alerts'}</Text></Pressable>
              {!!alertNotice&&<Text accessibilityLiveRegion="polite" style={styles.hint}>{alertNotice}</Text>}
            </View>}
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
                      accessibilityRole="radio"
                      aria-checked={active}
                      accessibilityState={{ checked: active }}
                      disabled={busy}
                      onPress={() => setIntensity(item.value)}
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

              {!!onOpenTimezoneReview&&<View style={styles.field}>
                <Text style={styles.label}>Time zone</Text>
                <Text style={styles.hint}>Saved time zone: {profile.timezone}. Review a different zone before changing your calendar.</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Review timezone change" disabled={busy} onPress={onOpenTimezoneReview}
                  style={({pressed})=>[{...buttonArt.tile,minHeight:44,alignItems:'center',justifyContent:'center',padding:8},pressed&&buttonArt.pressed]}>
                  <Text style={buttonArt.label}>Review timezone change</Text>
                </Pressable>
              </View>}

            {/* Quiet Hours */}
            <View style={styles.field}>
              <Text style={styles.label}>Quiet hours</Text>
              <Text style={styles.hint}>Use 24-hour time ({profile.timezone}). Leave both fields blank to turn quiet hours off.</Text>
              <View style={styles.quietRow}>
                <TextInput
                  maxLength={5}
                  accessibilityLabel="Quiet hours start"
                  editable={!busy}
                  onChangeText={setQuietStart}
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
                  onChangeText={setQuietEnd}
                  placeholder="07:00"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.input, styles.flex1]}
                  value={quietEnd}
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Morning check-in time</Text>
              <Text style={styles.hint}>Optional. If LifeQuest is open around this time, X can invite you to review your day. No phone alarm, automatic tasks or changes to your plan. Quiet hours and X reminders still apply.</Text>
              <TextInput accessibilityLabel="Morning check-in time" maxLength={5} placeholder="Off · e.g. 08:00" placeholderTextColor={theme.colors.textMuted}
                editable={!busy} onChangeText={setMorningTime} style={styles.input} value={morningTime}/>
              <Text style={styles.hint}>Leave blank to keep it off. Uses {profile.timezone}.</Text>
              {!!morningTime&&<Pressable accessibilityRole="button" accessibilityLabel="Turn off morning check-in" disabled={busy} onPress={()=>setMorningTime('')} style={styles.pillBtn}><Text style={styles.pillText}>Turn off morning check-in</Text></Pressable>}
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Evening review time</Text>
              <Text style={styles.hint}>Optional. At your chosen time, X can point out unfinished tasks if you have LifeQuest open. This is a gentle check-in, not a phone alarm or a day closure. Quiet hours and X reminders still apply.</Text>
              <TextInput accessibilityLabel="Evening review time" maxLength={5} placeholder="Off · e.g. 21:00" placeholderTextColor={theme.colors.textMuted}
                editable={!busy} onChangeText={setEveningTime} style={styles.input} value={eveningTime}/>
              <Text style={styles.hint}>Leave blank to keep it off. Uses {profile.timezone}.</Text>
              {!!eveningTime&&<Pressable accessibilityRole="button" accessibilityLabel="Turn off evening review" disabled={busy} onPress={()=>setEveningTime('')} style={styles.pillBtn}><Text style={styles.pillText}>Turn off evening review</Text></Pressable>}
            </View>

            {localAI&&<LocalAISettings state={localAI}/>}
            <View style={styles.footerLinks}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={onOpenPrivacy} style={styles.linkBtn}>
                <Text style={styles.linkText}>Your data &amp; privacy</Text>
              </Pressable>
              {process.env.EXPO_PUBLIC_DEV_TOOLS==='true'&&<Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  onClose();
                  onOpenDev();
                }}
                style={styles.linkBtn}
              >
                <Text style={styles.linkText}>Developer tools</Text>
              </Pressable>}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => {
                  onClose();
                  onSignOut();
                }}
                style={[styles.linkBtn, buttonArt.danger]}
              >
                <Text style={[styles.dangerLinkText, buttonArt.dangerLabel]}>Sign out</Text>
              </Pressable>
            </View>
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={busy ? "Saving changes" : "Save changes"}
            disabled={busy}
            onPress={() => void handleSave()}
            style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
          >
            {busy ? (
              <ActivityIndicator color={theme.colors.textInverse} size="small" />
            ) : (
              <Text style={styles.saveBtnText}>Save changes</Text>
            )}
          </Pressable>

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
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  switchInfo: {
    flex: 1,
    gap: 2,
  },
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
  saveBtnText: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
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
