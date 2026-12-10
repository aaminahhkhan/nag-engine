import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { GenderOption, ProfileData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

export type ProfileSettingsInput = {
  displayName: string;
  gender: GenderOption;
  prayersEnabled: boolean;
  intensity: number;
  nagsEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
};

type ProfileSettingsModalProps = {
  visible: boolean;
  profile: ProfileData | null;
  prayersEnabled: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (input: ProfileSettingsInput) => Promise<boolean>;
  onSignOut: () => void;
  onOpenDev: () => void;
};

const HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export default function ProfileSettingsModal({
  visible,
  profile,
  prayersEnabled,
  busy,
  error,
  onClose,
  onSave,
  onSignOut,
  onOpenDev,
}: ProfileSettingsModalProps) {
  const [displayName, setDisplayName] = useState('');
  const [gender, setGender] = useState<GenderOption>('unset');
  const [prayers, setPrayers] = useState(false);
  const [intensity, setIntensity] = useState(2);
  const [nagsEnabled, setNagsEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('');
  const [quietEnd, setQuietEnd] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !profile) return;
    setDisplayName(profile.display_name ?? '');
    setGender(profile.gender ?? 'unset');
    setPrayers(prayersEnabled);
    setIntensity(profile.intensity ?? 2);
    setNagsEnabled(profile.nags_enabled ?? true);
    setQuietStart(profile.quiet_hours_start ? profile.quiet_hours_start.slice(0, 5) : '');
    setQuietEnd(profile.quiet_hours_end ? profile.quiet_hours_end.slice(0, 5) : '');
    setLocalError(null);
  }, [visible, profile, prayersEnabled]);

  const handleSave = async () => {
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

    const ok = await onSave({
      displayName: displayName.trim(),
      gender,
      prayersEnabled: prayers,
      intensity,
      nagsEnabled,
      quietHoursStart: trimmedStart,
      quietHoursEnd: trimmedEnd,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Profile & Settings</Text>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>

          {!!(localError || error) && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{localError || error}</Text>
            </View>
          )}

          <ScrollView contentContainerStyle={styles.form} showsVerticalScrollIndicator={false}>
            {/* Display Name */}
            <View style={styles.field}>
              <Text style={styles.label}>Display name</Text>
              <TextInput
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
                onValueChange={setPrayers}
                thumbColor={theme.colors.surface}
                trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                value={prayers}
              />
            </View>

            {/* Nags Enabled */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.label}>X Nags Enabled</Text>
                <Text style={styles.hint}>Allow X to speak and send reminders</Text>
              </View>
              <Switch
                onValueChange={setNagsEnabled}
                thumbColor={theme.colors.surface}
                trackColor={{ false: theme.colors.border, true: theme.colors.primary }}
                value={nagsEnabled}
              />
            </View>

            {/* Intensity */}
            <View style={styles.field}>
              <Text style={styles.label}>X Intensity</Text>
              <View style={styles.pillRow}>
                {[
                  { value: 1, label: '1 · Mild' },
                  { value: 2, label: '2 · Normal' },
                  { value: 3, label: '3 · Strict' },
                ].map((item) => {
                  const active = intensity === item.value;
                  return (
                    <Pressable
                      key={item.value}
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

            {/* Quiet Hours */}
            <View style={styles.field}>
              <Text style={styles.label}>Quiet hours (24h HH:MM, optional)</Text>
              <View style={styles.quietRow}>
                <TextInput
                  maxLength={5}
                  onChangeText={setQuietStart}
                  placeholder="22:00"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.input, styles.flex1]}
                  value={quietStart}
                />
                <Text style={styles.quietDash}>to</Text>
                <TextInput
                  maxLength={5}
                  onChangeText={setQuietEnd}
                  placeholder="07:00"
                  placeholderTextColor={theme.colors.textMuted}
                  style={[styles.input, styles.flex1]}
                  value={quietEnd}
                />
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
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

            <View style={styles.footerLinks}>
              <Pressable
                onPress={() => {
                  onClose();
                  onOpenDev();
                }}
                style={styles.linkBtn}
              >
                <Text style={styles.linkText}>Developer tools</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  onClose();
                  onSignOut();
                }}
                style={styles.linkBtn}
              >
                <Text style={styles.dangerLinkText}>Sign out</Text>
              </Pressable>
            </View>
          </ScrollView>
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
  closeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closeText: {
    fontSize: 16,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weight.bold,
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
  pillBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceMuted,
  },
  pillBtnActive: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.xpBg,
  },
  pillText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weight.medium,
  },
  pillTextActive: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weight.bold,
  },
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
  },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  footerLinks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: theme.colors.borderSubtle,
    paddingTop: theme.spacing.sm,
  },
  linkBtn: {
    paddingVertical: 4,
  },
  linkText: {
    fontSize: theme.typography.size.sm,
    color: theme.colors.textSecondary,
    fontWeight: theme.typography.weight.semibold,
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
