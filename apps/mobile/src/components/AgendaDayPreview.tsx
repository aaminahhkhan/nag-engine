import { Pressable, StyleSheet, Text, View } from 'react-native';
import { reviewAgendaSlot, type AgendaSuggestion, type HomeTaskItem, type previewAgendaDay } from '@foundation/core';
import { theme } from '../theme/theme';
import { agendaReview as review } from '../theme/blueHourAgendaReview';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

export default function AgendaDayPreview({ blueHourReview = false, plan, timeZone, tasks, onReview, windowLabel, onReviewMissing, canReviewMissing }: {
  blueHourReview?: boolean;
  plan: ReturnType<typeof previewAgendaDay>;
  timeZone: string;
  tasks: HomeTaskItem[];
  onReview?: (suggestion: AgendaSuggestion)=>void;
  windowLabel?:string;onReviewMissing?:(id:string)=>void;canReviewMissing?:(id:string)=>boolean;
}) {
  const clock = new Intl.DateTimeFormat(undefined, { timeZone, hour: 'numeric', minute: '2-digit' });
  const time = (iso: string) => clock.format(new Date(iso));
  const hasDetails = plan.slots.length || plan.overlaps.length || plan.unscheduled.length || plan.needsDetails.length;
  return (
    <View testID="agenda-day-preview" style={[styles.preview, blueHourReview && review.proposal]} accessibilityLiveRegion="polite">
      <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>{windowLabel??'Rest of today'}</Text>
      <Text style={[styles.body, blueHourReview && review.body]}>Based on your Agenda, protected time and timed study sessions. Nothing moves until you confirm a suggestion.</Text>
      {!!plan.restMinutes && <Text style={[styles.body, blueHourReview && review.body]}>First {plan.restMinutes} min {windowLabel?'of this window ':''}kept free of new suggestions.</Text>}
      {!hasDetails && <Text style={[styles.body, blueHourReview && review.body]}>Nothing to plan right now. You can leave the time open.</Text>}
      {!!plan.overlaps.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>Times overlap</Text>
        {plan.overlaps.map(({ ids, titles }) => (
          <Text key={JSON.stringify(ids)} style={[styles.body, blueHourReview && review.body]}>{titles.join(' and ')}</Text>
        ))}
      </View>}
      {!!plan.slots.length && <View style={styles.group}>
        {plan.slots.map(slot => {
          const suggestion=onReview?reviewAgendaSlot(slot,tasks,timeZone):null;
          return (
          <View key={slot.id} style={[styles.row, blueHourReview && review.planRow]}>
            <Text style={[styles.heading, blueHourReview && review.heading]}>{slot.title}</Text>
            <Text style={[styles.body, blueHourReview && (slot.fixed ? review.fixed : review.suggested)]}>{slot.domain==='medication'?time(slot.startAt)+' · Fixed reminder (not a duration)':time(slot.startAt)+' – '+time(slot.endAt)+' · '+(slot.fixed?'Already scheduled':'Suggestion')}</Text>
            {suggestion && onReview && <Pressable accessibilityRole="button"
              accessibilityLabel={`Review time for ${slot.title}`} onPress={()=>onReview(suggestion)} style={[styles.review, blueHourReview && review.lightLink]}>
              <Text style={[styles.reviewText, blueHourReview && review.actionText]}>Review time</Text>
            </Pressable>}
          </View>
        );})}
      </View>}
      {!!plan.unscheduled.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>{windowLabel?'Doesn’t fit this window':'Doesn’t fit today'}</Text>
        {plan.unscheduled.map(task => <Text key={task.id} style={[styles.body, blueHourReview && review.body]}>{task.title}</Text>)}
      </View>}
      {!!plan.needsDetails.length && <View style={styles.group}>
        <Text accessibilityRole="header" style={[styles.heading, blueHourReview && review.heading]}>{plan.needsDetails.some(task=>task.missingClock)?'Needs a time or estimate':'Needs an estimate'}</Text>
        {plan.needsDetails.map(task => <View key={task.id} style={[styles.row,blueHourReview&&styles.missingRow]}>
         <Text style={[styles.heading,blueHourReview&&styles.missingInk]}>{task.title}</Text>
         <Text style={[styles.body,blueHourReview&&styles.missingInk]}>{task.missingClock?(task.missingDuration?'Time and estimate needed':'Saved time needs review'):'No estimated minutes'}</Text>
         {!!onReviewMissing&&canReviewMissing?.(task.id)&&<Pressable accessibilityRole="button" accessibilityLabel={'Review missing details for '+task.title} onPress={()=>onReviewMissing(task.id)} style={[styles.review,blueHourReview&&styles.missingAction]}><Text style={[styles.reviewText,blueHourReview&&buttons.label]}>Review task</Text></Pressable>}
        </View>)}
        {plan.needsDetails.some(task => task.scheduled) &&
          <Text style={[styles.body, blueHourReview && review.body]}>X won’t suggest work after an uncertain scheduled commitment until its time and length are known.</Text>}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { gap: theme.spacing.xs, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.borderSubtle },
  heading: { color: theme.colors.textPrimary, fontWeight: theme.typography.weight.semibold, fontSize: theme.typography.size.sm },
  body: { color: theme.colors.textSecondary, fontSize: theme.typography.size.sm },
  group: { gap: theme.spacing.xxs, paddingTop: theme.spacing.xs },
  review: { minHeight:44, justifyContent:'center', alignSelf:'flex-start' },
  reviewText: { color:theme.colors.primary, fontWeight:theme.typography.weight.semibold },
  missingRow:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1,borderRadius:7,padding:10,gap:4},
  missingInk:{color:meaning.pending.ink},
  missingAction:{...buttons.primary,minWidth:44,paddingHorizontal:10,marginTop:2},
  row: { gap: 2, paddingVertical: theme.spacing.xxs },
});
