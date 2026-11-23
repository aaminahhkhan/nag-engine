import { Image, type ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BubbleMessage } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

type XCompanionProps = {
  bubbles: BubbleMessage[];
  onPoke: () => void;
  onDismissBubbles: () => void;
  /** Optional image source so final X art can be swapped in later without changing callers. */
  avatarSource?: ImageSourcePropType;
};

/**
 * Bottom-left X companion icon with stacked message bubbles above it.
 * Placeholder circular "X" icon by default; swappable via `avatarSource`.
 */
export default function XCompanion({
  bubbles,
  onPoke,
  onDismissBubbles,
  avatarSource,
}: XCompanionProps) {
  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      {bubbles.length > 0 && (
        <Pressable
          accessibilityLabel="Dismiss X messages"
          accessibilityRole="button"
          onPress={onDismissBubbles}
          style={styles.bubbleStack}
        >
          {bubbles.map((bubble, idx) => (
            <View
              key={bubble.id}
              style={[
                styles.bubble,
                idx === bubbles.length - 1 && styles.bubbleLast,
              ]}
            >
              <Text accessibilityLiveRegion="polite" style={styles.bubbleText}>
                {bubble.text}
              </Text>
            </View>
          ))}
        </Pressable>
      )}

      <Pressable
        accessibilityLabel="Poke X"
        accessibilityRole="button"
        onPress={onPoke}
        style={({ pressed }) => [styles.avatarButton, pressed && styles.avatarPressed]}
      >
        {avatarSource ? (
          <Image source={avatarSource} style={styles.avatarImage} resizeMode="cover" />
        ) : (
          <Text style={styles.avatarLabel}>X</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: theme.spacing.md,
    bottom: theme.layout.bottomBarHeight + theme.spacing.sm,
    alignItems: 'flex-start',
    maxWidth: 270,
    zIndex: 20,
  },
  bubbleStack: {
    gap: theme.spacing.xs,
    marginBottom: theme.spacing.xs,
    alignItems: 'flex-start',
  },
  bubble: {
    backgroundColor: theme.colors.xBubbleBg,
    borderColor: theme.colors.xBubbleBorder,
    borderWidth: 1,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    maxWidth: 260,
  },
  bubbleLast: {
    borderBottomLeftRadius: theme.radii.sm / 2,
  },
  bubbleText: {
    color: theme.colors.xBubbleText,
    fontSize: theme.typography.size.md,
    lineHeight: theme.typography.lineHeight.normal,
    fontWeight: theme.typography.weight.medium,
  },
  avatarButton: {
    width: theme.layout.xAvatarSize,
    height: theme.layout.xAvatarSize,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.xAvatarBg,
    borderWidth: 2,
    borderColor: theme.colors.xAvatarBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  avatarImage: {
    width: theme.layout.xAvatarSize - 4,
    height: theme.layout.xAvatarSize - 4,
    borderRadius: theme.radii.pill,
  },
  avatarLabel: {
    color: theme.colors.xAvatarText,
    fontSize: theme.typography.size.xl,
    fontWeight: theme.typography.weight.bold,
    letterSpacing: 1,
  },
});
