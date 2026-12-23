import {usePaletteStyles} from '../theme/PlayerPalette';
import XPortrait from './XPortrait';
import { Image, type ImageSourcePropType, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BubbleMessage } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';

type XCompanionProps = {
  bubbles: BubbleMessage[];
  onPoke?: () => void;
  onDismissBubbles: () => void;
  onOpenMorningCheckIn?:()=>void;
  /** Optional image source so final X art can be swapped in later without changing callers. */
  avatarSource?: ImageSourcePropType;
  homeBlueHour?: boolean;
  placement?: 'overlay' | 'footer' | 'inline';
};


/**
 * Bottom-left X companion icon with stacked message bubbles right above it.
 */
export default function XCompanion({
  bubbles,
  onPoke,
  onDismissBubbles,onOpenMorningCheckIn,
  avatarSource,
  homeBlueHour = false,
  placement = 'overlay',
}: XCompanionProps) {
  const styles=usePaletteStyles(paletteBase_styles);

  const inFooter = placement === 'footer';
  const inline = placement === 'inline';
  return (
    <View pointerEvents="box-none" style={inline?styles.inlineAnchor:inFooter ? styles.footerAnchor : styles.anchor}>
      {bubbles.length > 0 && (
        <View style={[styles.bubbleStack, inFooter && styles.footerBubbleStack]}>
        <Pressable
          accessibilityLabel="Dismiss X messages"
          accessibilityRole="button"
          onPress={onDismissBubbles}
          style={styles.bubbleContent}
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
        {onOpenMorningCheckIn&&bubbles.some(b=>b.ruleId==='B6_morning_review')&&
          <Pressable accessibilityRole="button" onPress={onOpenMorningCheckIn} style={styles.morningAction}>
            <Text style={styles.morningActionText}>Open morning check-in</Text>
          </Pressable>}
        </View>
      )}

      <Pressable
        accessibilityLabel={onPoke?'Poke X':'X is taking a break'}
        accessibilityRole="button"
        disabled={!onPoke}
        accessibilityState={{disabled:!onPoke}}
        onPress={onPoke}
        style={({ pressed }) => [styles.avatarButton, homeBlueHour && styles.homeAvatar, pressed && styles.avatarPressed]}
      >
        {avatarSource ? (
          <Image source={avatarSource} accessible={false} style={styles.avatarImage} resizeMode="cover" />
        ) : (
          <XPortrait size={theme.layout.xAvatarSize-4}/>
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
  inlineAnchor:{position:'relative',flexShrink:0,alignItems:'flex-start',maxWidth:270,zIndex:20},
  footerAnchor: {
    position: 'relative',
    flexShrink: 0,
    alignItems: 'flex-start',
    width: theme.layout.xAvatarSize,
    zIndex: 20,
  },
  footerBubbleStack: {
    position: 'absolute',
    left: 0,
    bottom: theme.layout.xAvatarSize,
    width: 240,
  },
  bubbleContent:{gap:theme.spacing.xs,alignItems:'flex-start'},
  morningAction:{backgroundColor:blue.tile,borderColor:blue.tileBorder,borderWidth:1,borderRadius:8,minHeight:44,justifyContent:'center',paddingHorizontal:10},
  morningActionText:{color:blue.cream,fontWeight:'700',fontSize:13},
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
  homeAvatar: { backgroundColor: blue.tile, borderColor: blue.gold },
  avatarPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.96 }],
  },
  avatarImage: {
    width: theme.layout.xAvatarSize - 4,
    height: theme.layout.xAvatarSize - 4,
    borderRadius: theme.radii.pill,
  },
});

const paletteBase_styles=styles;
