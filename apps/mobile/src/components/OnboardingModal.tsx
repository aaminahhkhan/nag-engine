import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { GenderOption } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

export type OnboardingSubmitInput = {
  displayName: string;
  gender: GenderOption;
  prayersEnabled: boolean;
};

type OnboardingModalProps = {
  visible: boolean;
  initialName: string;
  busy: boolean;
  error: string | null;
  onSubmit: (input: OnboardingSubmitInput) => Promise<boolean>;
};

export default function OnboardingModal({
  visible,
  initialName,
  busy,
  error,
  onSubmit,
}: OnboardingModalProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [name, setName] = useState(initialName);
  const [gender, setGender] = useState<GenderOption>('unset');
  const [prayersEnabled, setPrayersEnabled] = useState(true);

  const handleFinish = async () => {
    const ok = await onSubmit({
      displayName: name.trim(),
      gender,
      prayersEnabled,
    });
    if (ok) {
      setStep(0);
    }
  };

  return (
    <Modal animationType="fade" transparent visible={visible}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* X Header */}
          <View style={styles.xHeader}>
            <View style={styles.xAvatar}>
              <Text style={styles.xAvatarText}>X</Text>
            </View>
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>Step {step + 1} / 3</Text>
            </View>
          </View>

          {!!error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {step === 0 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"...oh. another one.\nwhat should i call you."}
              </Text>
              <TextInput
                autoCapitalize="words"
                autoFocus
                maxLength={40}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                value={name}
              />
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => setStep(1)}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.primaryBtnText}>Next</Text>
              </Pressable>
            </View>
          )}

          {step === 1 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"gender?\n(just so i don't get it wrong.)"}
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
                      onPress={() => setGender(option.value)}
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
                <Pressable onPress={() => setStep(0)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </Pressable>
                <Pressable
                  onPress={() => setStep(2)}
                  style={({ pressed }) => [styles.primaryBtn, styles.flex1, pressed && styles.pressed]}
                >
                  <Text style={styles.primaryBtnText}>Next</Text>
                </Pressable>
              </View>
            </View>
          )}

          {step === 2 && (
            <View style={styles.body}>
              <Text style={styles.xLine}>
                {"do you want me to track your 5 daily prayers too?\n(don't try marking them early. i'll know.)"}
              </Text>
              <View style={styles.choiceList}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: prayersEnabled }}
                  onPress={() => setPrayersEnabled(true)}
                  style={[styles.choiceBtn, prayersEnabled && styles.choiceBtnSelected]}
                >
                  <Text style={[styles.choiceText, prayersEnabled && styles.choiceTextSelected]}>
                    Yes — Track daily prayers
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: !prayersEnabled }}
                  onPress={() => setPrayersEnabled(false)}
                  style={[styles.choiceBtn, !prayersEnabled && styles.choiceBtnSelected]}
                >
                  <Text style={[styles.choiceText, !prayersEnabled && styles.choiceTextSelected]}>
                    No — Tasks only for now
                  </Text>
                </Pressable>
              </View>
              <View style={styles.navRow}>
                <Pressable disabled={busy} onPress={() => setStep(1)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Back</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handleFinish()}
                  style={({ pressed }) => [styles.primaryBtn, styles.flex1, pressed && styles.pressed]}
                >
                  {busy ? (
                    <ActivityIndicator color={theme.colors.textInverse} size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Start</Text>
                  )}
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 22, 19, 0.72)',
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
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  xHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  xAvatar: {
    width: 44,
    height: 44,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.xAvatarBg,
    borderWidth: 2,
    borderColor: theme.colors.xAvatarBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  xAvatarText: {
    color: theme.colors.xAvatarText,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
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
  choiceList: {
    gap: theme.spacing.xs,
  },
  choiceBtn: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingVertical: 11,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surfaceMuted,
  },
  choiceBtnSelected: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.xpBg,
  },
  choiceText: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.medium,
  },
  choiceTextSelected: {
    color: theme.colors.primary,
    fontWeight: theme.typography.weight.bold,
  },
  navRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  primaryBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  secondaryBtn: {
    backgroundColor: theme.colors.surfaceMuted,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingVertical: 12,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  pressed: {
    opacity: 0.85,
  },
});
