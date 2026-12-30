import {usePaletteStyles} from '../theme/PlayerPalette';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  getPrayerTimingState,prayerVisibleOnDay,profileDayKey,
  PRAYER_LABELS,
  type PrayerOccurrenceItem,
} from '@foundation/core';
import { theme } from '../theme/theme';
import {blueHourHome as blue} from '../theme/blueHourHome';

type PrayerStripProps = {
  prayers: PrayerOccurrenceItem[];
  timeZone:string;
  selectedPrayerId?:string;
  now: Date;
  busy: boolean;
  dayLocked: boolean;
  earlyAttempts: number;
  hasLocation: boolean;
  locationReady: boolean;
  onTogglePrayer: (item: PrayerOccurrenceItem) => void;
  onOpenLocation: () => void;
  onOpenHistory?:()=>void;
};

export default function PrayerStrip({
  prayers,
  timeZone,
  selectedPrayerId,
  now,
  busy,
  dayLocked,
  earlyAttempts,
  hasLocation,
  locationReady,
  onTogglePrayer,
  onOpenLocation,onOpenHistory,
}: PrayerStripProps) {
  const styles=usePaletteStyles(paletteBase_styles);

  const clock=new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const formatClock=(iso:string)=>{const date=new Date(iso);return Number.isNaN(date.getTime())?'':clock.format(date);};
  const today=profileDayKey(now,timeZone)??'';
  const current=prayers.filter(p=>p.occurrence_date===today);
  const prior=prayers.find(p=>p.occurrence_date!==today&&prayerVisibleOnDay(p,today,timeZone));
  const selected=[...current,...(prior?[prior]:[])].find(item=>item.id===selectedPrayerId);
  const doneCount=current.filter(p=>p.status==='done').length;
  const carry=prior&&<Pressable testID={prior.id===selectedPrayerId?'selected-prayer-chip':'prior-isha-chip'} accessibilityRole="checkbox"
    aria-checked={prior.status==='done'} accessibilityState={{checked:prior.status==='done',disabled:busy}} disabled={busy}
    accessibilityLabel={prior.status==='done'?'Last night’s Isha done':'Last night’s Isha '+(now.getTime()<Date.parse(prior.window_end)?'due':'late')}
    onPress={()=>onTogglePrayer(prior)} style={[styles.carry,prior.id===selectedPrayerId&&styles.selectedChip]}>
      <View style={{flex:1,minWidth:0}}><Text style={styles.carryTitle}>Last night’s Isha</Text>
        <Text style={styles.emptyHint}>{prior.occurrence_date} · {now.getTime()<Date.parse(prior.window_end)?'ends':'ended'} {formatClock(prior.window_end)}</Text>
      </View><Text style={styles.carryTitle}>{prior.status==='done'?'✓':now.getTime()<Date.parse(prior.window_end)?'Due':'Mark late'}</Text>
    </Pressable>;
  const historyLink=onOpenHistory&&<Pressable key="history" accessibilityRole="button" accessibilityLabel="Prayer history" onPress={onOpenHistory} style={({pressed})=>[styles.historyLink,pressed&&styles.pressed]}><Text style={styles.historyLabel}>History ›</Text></Pressable>;
  // Keep the history control in the same header during current-day hydration.
  // The first provider response must not replace a live touch target.
  const header=<View style={styles.header}><Text style={styles.title}>Prayers</Text><View style={styles.headerRight}>
    {current.length?<>
      {dayLocked?<Text style={styles.lockedBadge}>Upcoming locked until next prayer</Text>:earlyAttempts>0?<Text style={styles.warnBadge}>Early {earlyAttempts}/3</Text>:null}
      <Text style={styles.counter}>{doneCount}/{current.length}</Text>
    </>:<Pressable key="location" accessibilityRole="button" accessibilityLabel={hasLocation?'Review prayer location':'Set prayer location'} disabled={!locationReady} accessibilityState={{disabled:!locationReady}} onPress={onOpenLocation} style={{minHeight:44,justifyContent:'center'}}><Text style={styles.setupLink}>{!locationReady?'Checking…':hasLocation?'Review location →':'Set location →'}</Text></Pressable>}
    {historyLink}
  </View></View>;
  if(!current.length)return <View style={styles.card}>
    {header}
    <Text style={styles.emptyHint}>{!locationReady?'Checking your saved day and prayer settings.':hasLocation?'Verified prayer times are not loaded yet. Refresh or review your location and timezone.':'Choose your location and review calculated prayer times.'}</Text>
    {!!selected&&<Text testID="selected-prayer-window" style={styles.selectedWindow}>Last night’s Isha · {formatClock(selected.window_start)}–{formatClock(selected.window_end)}</Text>}
    {carry}
  </View>;

  return (
    <View style={[styles.card, dayLocked && styles.cardLocked]}>
      {header}

      {!!selected&&<Text testID="selected-prayer-window" accessibilityLiveRegion="polite" style={styles.selectedWindow}>
        {selected===prior?'Last night’s Isha':PRAYER_LABELS[selected.prayer]} · {formatClock(selected.window_start)}–{formatClock(selected.window_end)}
      </Text>}
      {carry}
      <View style={styles.row}>
        {current.map((item) => {
          const timing = getPrayerTimingState(item, now, dayLocked);
          const isDone = timing === 'done';
          const isDueNow = timing === 'active';
          const isUpcoming = timing === 'upcoming';
          const isLocked = timing === 'locked';
          const isPassed = timing === 'passed';

          const statusTag = isDone
            ? '✓'
            : isLocked
              ? '🔒'
              : isDueNow
                ? 'Due'
                : isPassed
                  ? 'Mark'
                  : '';

          return (
            <Pressable
              key={item.id}
              testID={item.id===selectedPrayerId?'selected-prayer-chip':undefined}
              accessibilityLabel={`${PRAYER_LABELS[item.prayer]} ${statusTag || formatClock(item.window_start)}`}
              accessibilityRole="checkbox"
              aria-checked={isDone}
              accessibilityState={{ checked: isDone, disabled: busy }}
              disabled={busy}
              onPress={() => onTogglePrayer(item)}
              style={({ pressed }) => [
                styles.chip,
                isDueNow && styles.chipDueNow,
                isDone && styles.chipDone,
                isUpcoming && styles.chipUpcoming,
                isPassed && styles.chipPassed,
                isLocked && styles.chipLocked,
                item.id===selectedPrayerId&&styles.selectedChip,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.chipName,
                  isDueNow && styles.chipNameDueNow,
                  isDone && styles.chipNameDone,
                  isLocked && styles.chipNameLocked,
                ]}
              >
                {PRAYER_LABELS[item.prayer]}
              </Text>
              <Text style={styles.chipTime}>{formatClock(item.window_start)}</Text>
              {!!statusTag && (
                <Text
                  style={[
                    styles.chipStatus,
                    isDueNow && styles.chipStatusDueNow,
                    isDone && styles.chipStatusDone,
                    isLocked && styles.chipStatusLocked,
                  ]}
                >
                  {statusTag}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  historyLink:{minHeight:44,minWidth:44,justifyContent:'center',alignItems:'center',paddingHorizontal:4},historyLabel:{fontSize:13,fontWeight:'800',color:blue.ink},
  carry:{flexDirection:'row',alignItems:'center',gap:6,borderWidth:1,borderColor:blue.paperBorder,borderRadius:6,padding:8,minHeight:48,backgroundColor:'#e9def3'},
  carryTitle:{fontSize:12,color:blue.ink,fontWeight:'800'},
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    gap: 6,
  },
  cardLocked: {
    borderColor: theme.colors.errorBorder,
    backgroundColor: '#fdf6f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap:'wrap',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink:1,flexWrap:'wrap',justifyContent:'flex-end',
  },
  title: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  setupLink: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.primary,
  },
  emptyHint: {
    fontSize: theme.typography.size.xs,
    color: theme.colors.textMuted,
    lineHeight: 16,
  },
  counter: {
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
    color: theme.colors.primary,
  },
  lockedBadge: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.lockedText,
    backgroundColor: theme.colors.lockedBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: theme.radii.pill,
  },
  warnBadge: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.urgentText,
    backgroundColor: theme.colors.urgentBg,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: theme.radii.pill,
  },
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  selectedWindow:{color:blue.ink,fontSize:12,fontWeight:'700'},
  selectedChip:{borderColor:blue.violet,borderWidth:2},
  chip: {
    flex: 1,minHeight:44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 5,
    paddingHorizontal: 2,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
    backgroundColor: theme.colors.surfaceMuted,
    gap: 1,
  },
  chipDueNow: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.xpBg,
  },
  chipDone: {
    borderColor: theme.colors.borderAccent,
    backgroundColor: theme.colors.doneBg,
  },
  chipLate: {
    borderColor: '#c78a28',
    backgroundColor: theme.colors.coinBg,
  },
  chipPassed: {
    borderColor: '#d99b82',
    backgroundColor: theme.colors.urgentBg,
  },
  chipUpcoming: {
    opacity: 0.78,
  },
  chipLocked: {
    borderColor: theme.colors.errorBorder,
    backgroundColor: theme.colors.lockedBg,
    opacity: 0.85,
  },
  chipName: {
    fontSize: 10,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textPrimary,
  },
  chipNameDueNow: {
    color: theme.colors.primary,
  },
  chipNameDone: {
    color: theme.colors.doneText,
  },
  chipNameLate: {
    color: theme.colors.coinText,
  },
  chipNameLocked: {
    color: theme.colors.lockedText,
  },
  chipTime: {
    fontSize: 9,
    color: theme.colors.textMuted,
  },
  chipStatus: {
    fontSize: 9,
    fontWeight: theme.typography.weight.bold,
    color: theme.colors.textSecondary,
  },
  chipStatusDueNow: {
    color: theme.colors.primary,
  },
  chipStatusDone: {
    color: theme.colors.primary,
  },
  chipStatusLate: {
    color: theme.colors.coinText,
  },
  chipStatusLocked: {
    color: theme.colors.lockedText,
  },
  pressed: {
    opacity: 0.75,
  },
});

const paletteBase_styles=styles;
