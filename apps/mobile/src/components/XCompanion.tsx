import {usePaletteStyles} from '../theme/PlayerPalette';
import XPortrait from './XPortrait';
import { Image, type ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BubbleMessage } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {RHYTHM_RULE,PLAN_CHECKIN_RULE,OVERDUE_RULE,CALM_RETURN_RULE,isLateCompletionRule,isTimedCompletionRule} from '@foundation/core';

type XCompanionProps = {
  bubbles: BubbleMessage[];
  onPoke?: () => void;
  onDismissBubbles: () => void;
  onOpenMorningCheckIn?:()=>void;
  onReviewToday?:()=>void;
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
  onDismissBubbles,onOpenMorningCheckIn,onReviewToday,
  avatarSource,
  homeBlueHour = false,
  placement = 'overlay',
}: XCompanionProps) {
  const styles=usePaletteStyles(paletteBase_styles);

  const inFooter = placement === 'footer';
  const inline = placement === 'inline';
  const homeInline=inline&&homeBlueHour;
  const avatar=(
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
  );
  const messageContent=<XMessageStack bubbles={bubbles} onDismissBubbles={onDismissBubbles}
    onOpenMorningCheckIn={onOpenMorningCheckIn} onReviewToday={onReviewToday} fullWidth={homeInline}/>;
  return (
    <View testID={homeInline?"home-x-companion":undefined} pointerEvents="box-none" style={homeInline?styles.homeInline:inline?styles.inlineAnchor:inFooter ? styles.footerAnchor : styles.anchor}>
      {homeInline&&avatar}
      {homeInline&&bubbles.length===0&&<View style={styles.homeQuiet}><Text style={styles.homeName}>X</Text><Text style={styles.homeHint}>{onPoke?"Tap to say hi.":"Taking a little break."}</Text></View>}
      {bubbles.length>0&&(homeInline
        ?<ScrollView style={[styles.homeBubbles,bubbles.some(b=>b.ruleId===OVERDUE_RULE)&&styles.homePlanBubbles]} contentContainerStyle={styles.homeBubbleContent}
            showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">{messageContent}</ScrollView>
        :<View style={[styles.bubbleStack,inFooter&&styles.footerBubbleStack]}>{messageContent}</View>)}

      {!homeInline&&avatar}

    </View>
  );
}

/** Shared speech content; a screen chooses whether it flows or overlays. */
export function XMessageStack({bubbles,onDismissBubbles,onOpenMorningCheckIn,onReviewToday,fullWidth=false}:{
  bubbles:BubbleMessage[];onDismissBubbles:()=>void;onOpenMorningCheckIn?:()=>void;onReviewToday?:()=>void;fullWidth?:boolean;
}){
  const styles=usePaletteStyles(paletteBase_styles);
  return <>
<Pressable
          accessibilityLabel="Dismiss X messages"
          accessibilityRole="button"
          onPress={onDismissBubbles}
          style={[styles.bubbleContent,fullWidth&&styles.homeBubbleContent]}
        >
          {bubbles.map((bubble, idx) => (
            <View
              key={bubble.id}
              style={[
                styles.bubble,
                (bubble.ruleId===RHYTHM_RULE||bubble.ruleId===CALM_RETURN_RULE||isLateCompletionRule(bubble.ruleId??'')||isTimedCompletionRule(bubble.ruleId??''))&&styles.careBubble,
                (bubble.ruleId===PLAN_CHECKIN_RULE||bubble.ruleId===OVERDUE_RULE)&&styles.planBubble,
                fullWidth&&styles.homeBubble,
                idx === bubbles.length - 1 && styles.bubbleLast,
              ]}
            >
              {bubble.ruleId===RHYTHM_RULE&&<Text style={styles.careCaption}>A little check-in</Text>}
              {bubble.ruleId===CALM_RETURN_RULE&&<Text testID="calm-return-caption" style={styles.careCaption}>A fresh start</Text>}
              {isLateCompletionRule(bubble.ruleId??'')&&<Text testID="late-completion-caption" style={styles.careCaption}>A late-night check-in</Text>}
              {isTimedCompletionRule(bubble.ruleId??'')&&<Text testID="timed-completion-caption" style={styles.careCaption}>A little acknowledgment</Text>}
              {bubble.ruleId===OVERDUE_RULE&&<Text testID="overdue-checkin-caption" style={styles.planCaption}>A little plan check</Text>}
              {bubble.ruleId===PLAN_CHECKIN_RULE&&<Text testID="plan-checkin-caption" style={styles.planCaption}>A little planning nudge</Text>}
              <Text accessibilityLiveRegion="polite" style={[styles.bubbleText,(bubble.ruleId===RHYTHM_RULE||bubble.ruleId===CALM_RETURN_RULE||isLateCompletionRule(bubble.ruleId??'')||isTimedCompletionRule(bubble.ruleId??''))&&styles.careText,(bubble.ruleId===PLAN_CHECKIN_RULE||bubble.ruleId===OVERDUE_RULE)&&styles.planText]}>
                {bubble.text}
              </Text>
            </View>
          ))}
        </Pressable>
        {onReviewToday&&bubbles.some(b=>b.ruleId===OVERDUE_RULE)&&
          <Pressable accessibilityRole="button" onPress={onReviewToday} style={styles.morningAction}><Text style={styles.morningActionText}>Review today</Text></Pressable>}
        {onOpenMorningCheckIn&&bubbles.some(b=>b.ruleId==='B6_morning_review')&&
          <Pressable accessibilityRole="button" onPress={onOpenMorningCheckIn} style={styles.morningAction}>
            <Text style={styles.morningActionText}>Open morning check-in</Text>
          </Pressable>}
  </>;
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
  homeInline:{flexDirection:'row',alignItems:'flex-end',gap:10,paddingHorizontal:theme.spacing.md,paddingVertical:4,backgroundColor:blue.night,borderTopWidth:1,borderTopColor:blue.tileBorder},
  homeQuiet:{flex:1,minWidth:0,alignSelf:'center',gap:2},
  homeName:{fontSize:14,fontWeight:'700',color:blue.cream},
  homeHint:{fontSize:13,color:blue.cream},
  homeBubbles:{flex:1,minWidth:0,maxHeight:122},
  homePlanBubbles:{maxHeight:164},
  homeBubbleContent:{alignItems:'stretch',gap:theme.spacing.xs},
  homeBubble:{maxWidth:undefined,minWidth:0},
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
  careBubble:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},
  careCaption:{color:meaning.care.ink,fontSize:11,fontWeight:'800',marginBottom:2},
  careText:{color:meaning.care.ink},
  planBubble:{backgroundColor:meaning.prayer.surface,borderColor:meaning.prayer.border},
  planCaption:{color:meaning.prayer.ink,fontSize:11,fontWeight:"800",marginBottom:2},
  planText:{color:meaning.prayer.ink},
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
