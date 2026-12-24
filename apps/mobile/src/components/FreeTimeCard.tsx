import {usePaletteStyles} from '../theme/PlayerPalette';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { activeStudyBlocks, chooseFreeTimeTask,remainingReservedRest, previewAgendaDay, type NamedStudyBlock,type AgendaSuggestion, type HomeTaskItem, type ProjectCard } from '@foundation/core';
import AgendaDayPreview from './AgendaDayPreview';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';

export default function FreeTimeCard({ blueHourReview = false, tasks, now, restPreference = 0, dayPlanner, ready=true, timeZone, protectedBlocks=[],onProtectedTime,onReviewSuggestion }: {
  blueHourReview?: boolean;
  tasks: HomeTaskItem[]; now: Date; restPreference?: number;
  onReviewSuggestion?: (suggestion:AgendaSuggestion)=>void;
  ready?:boolean;timeZone?:string;protectedBlocks?:NamedStudyBlock[];onProtectedTime?:()=>void;
  dayPlanner?: { timeZone: string; cards: ProjectCard[] };
}) {
  const review=usePaletteStyles(paletteBase_review);
  const styles=usePaletteStyles(paletteBase_styles);

  const [dayOpen, setDayOpen] = useState(false);
  const [extraRest, setExtraRest] = useState(false);
  const [choice, setChoice] = useState<{ until: Date; rest: boolean; minutes: number; restEndsAt:number; skipPreference?:boolean } | null>(null);
  const studyBlocks = [...(dayPlanner ? activeStudyBlocks(dayPlanner.cards, now, dayPlanner.timeZone) : []),...protectedBlocks];
  const result = choice && (ready||choice.rest) && choice.until.getTime() > now.getTime()
    ? chooseFreeTimeTask(tasks, now, choice.until, {rest:choice.rest,reserveFirstMinutes:choice.skipPreference?0:remainingReservedRest(choice.restEndsAt,now.getTime()),commitments:studyBlocks,timeZone:timeZone??dayPlanner?.timeZone})
    : null;
  const dayRest = extraRest ? Math.max(restPreference, 25) : restPreference;
  const dayPlan = ready&&dayOpen && dayPlanner
    ? previewAgendaDay(tasks, now, dayPlanner.timeZone, dayRest, studyBlocks, new Date(now.getTime()+5*60_000).toISOString())
    : null;
  let message: string | null = null;
  if (result?.kind === 'task') message = `${result.task.title} · about ${result.task.duration_min} min`;
  if (result?.kind === 'rest') message = 'Take a break. Your tasks will still be here.';
  if (result?.kind === 'rest_buffer') message = 'Your rest preference covers this gap. No work suggested.';
  if (result?.kind === 'missing_duration') message = 'Add an estimate to a task so X can tell whether it fits.';
  if(result?.kind==='unknown_commitment')message='I don’t know '+(result.reason==='time'?'when ':'how long ')+result.task.title+(result.reason==='time'?' is scheduled.':' lasts.')+' I won’t fill that gap.';
  if (result?.kind === 'next_commitment') {
    const conflict=protectedBlocks.find(block=>choice&&Date.parse(block.starts_at)<choice.until.getTime()&&Date.parse(block.ends_at)>now.getTime());
    message=conflict?'Time is set aside for '+conflict.title+'. Keep the gap free.':'Nothing fits around your scheduled tasks. Keep the gap free.';
  }
  if (result?.kind === 'no_fit') message = 'Nothing on today’s list fits. It’s okay to leave the time open.';
  const pick = (minutes: number, rest = false) => setChoice({ until: new Date(now.getTime() + minutes * 60_000), rest, minutes,restEndsAt:now.getTime()+Math.min(minutes,Math.max(0,restPreference))*60_000 });
  return (
    <View style={[styles.card, blueHourReview && review.panel]}>
      {blueHourReview && <Text style={review.eyebrow}>A MOMENT WITH X</Text>}
      <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>What fits right now?</Text>
      <Text accessibilityLiveRegion="polite" style={[styles.caption, blueHourReview && review.body, !!message && styles.answer]}>
        {message ?? (!ready?'I can’t check all your commitments yet. You can still choose rest.':'Ask X to find a task that fits, or use the gap to rest. Nothing on your schedule moves.')}
      </Text>
      <View style={styles.options}>
        {[15, 25, 45].map((minutes) => (
          <Pressable key={minutes} accessibilityRole="button" accessibilityLabel={`Suggest work for ${minutes} minutes`}
            disabled={!ready} accessibilityState={{disabled:!ready}} onPress={() => pick(minutes)} style={[styles.option, blueHourReview && review.lightButton]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>{minutes} min</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" onPress={() => pick(15, true)} style={[styles.option, blueHourReview && review.lightButton]}>
          <Text style={[styles.optionText, blueHourReview && review.actionText]}>Rest</Text>
        </Pressable>
      </View>
      {!!message && (
        <View style={styles.result}>
          {result?.kind === 'task' && (
            <Text style={[styles.caption, blueHourReview && review.body]}>{result.task.important ? 'Marked important. ' : ''}
              Fits with time to spare.</Text>
          )}
          {!!result?.reservedRestMinutes && <>
            <Text style={[styles.caption, blueHourReview && review.body]}>{result.reservedRestMinutes} min of your chosen rest still reserved.</Text>
            <Pressable accessibilityRole="button" style={[styles.clear, blueHourReview && review.lightLink]}
              onPress={()=>setChoice(current=>current?{...current,skipPreference:true}:null)}>
              <Text style={[styles.optionText, blueHourReview && review.actionText]}>Skip rest this time</Text>
            </Pressable>
          </>}
          {(result?.kind==='no_fit' || result?.kind==='next_commitment' || result?.kind==='missing_duration'||result?.kind==='unknown_commitment') &&
            <View style={styles.options}>
              <Pressable accessibilityRole="button" onPress={()=>pick(choice?.minutes??15,true)}
                style={[styles.option,blueHourReview&&review.lightButton]}>
                <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Keep this time free</Text>
              </Pressable>
              {result.kind==='no_fit' && !!choice && choice.minutes<45 && <Pressable accessibilityRole="button"
                onPress={()=>pick(choice.minutes<25?25:45)} style={[styles.option,blueHourReview&&review.lightButton]}>
                <Text style={[styles.optionText,blueHourReview&&review.actionText]}>Try a longer window</Text>
              </Pressable>}
            </View>}
          <Pressable accessibilityRole="button" onPress={() => setChoice(null)} style={[styles.clear, blueHourReview && review.lightLink]}>
            <Text style={[styles.optionText, blueHourReview && review.actionText]}>Clear suggestion</Text>
          </Pressable>
        </View>
      )}
      {!!onProtectedTime&&<Pressable accessibilityRole="button" onPress={onProtectedTime} style={[styles.clear,blueHourReview&&review.lightLink]}><Text style={[styles.optionText,blueHourReview&&review.actionText]}>Manage protected time</Text></Pressable>}
      {ready&&dayPlanner && <Pressable accessibilityRole="button" accessibilityState={{ expanded: dayOpen }}
        onPress={() => { setDayOpen(!dayOpen); setExtraRest(false); }} style={[styles.clear, blueHourReview && review.lightLink]}>
        <Text style={[styles.optionText, blueHourReview && review.actionText]}>{dayOpen ? 'Hide day preview' : 'Plan the rest of today'}</Text>
      </Pressable>}
      {dayPlan && dayPlanner && <>
        {restPreference < 25 && <Pressable accessibilityRole="button"
          accessibilityState={{selected:extraRest}} onPress={() => setExtraRest(!extraRest)} style={[styles.clear, blueHourReview && review.lightLink]}>
          <Text style={[styles.optionText, blueHourReview && review.actionText]}>{extraRest ? 'Remove the extra rest from this preview' : 'Keep the next 25 min free'}</Text>
        </Pressable>}
        <AgendaDayPreview blueHourReview={blueHourReview} plan={dayPlan} timeZone={dayPlanner.timeZone} tasks={tasks} onReview={onReviewSuggestion} />
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface, borderRadius: theme.radii.md, borderWidth: 1,
    borderColor: theme.colors.borderSubtle, padding: theme.spacing.md, gap: theme.spacing.xs,
  },
  heading: {
    color: theme.colors.textPrimary, fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  caption: { color: theme.colors.textSecondary, fontSize: theme.typography.size.sm },
  answer: { fontWeight: theme.typography.weight.semibold },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs },
  option: {
    borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.radii.sm,
    paddingHorizontal: theme.spacing.sm, minHeight: 44, justifyContent: 'center',
  },
  optionText: { color: theme.colors.primary, fontWeight: theme.typography.weight.semibold },
  result: { paddingTop: theme.spacing.xs, gap: theme.spacing.xxs },
  clear: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
});

const paletteBase_review=review;
const paletteBase_styles=styles;
