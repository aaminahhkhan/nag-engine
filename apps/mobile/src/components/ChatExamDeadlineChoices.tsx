import {Pressable,StyleSheet,Text,View} from 'react-native';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {theme} from '../theme/theme';
import {formatProjectDate,nextReadyLearningStep,type ProjectCard} from '@foundation/core';

export default function ChatExamDeadlineChoices({cards,deadline,checkInOn,nextStep,progressNote,learningDay,focusMinutes,completionAction,agendaLinkTask,agendaLinkDate,kind='exam',selected,disabled,stale,onSelect,onOpen,onClose}:{
  cards:ProjectCard[];deadline?:string;checkInOn?:string;nextStep?:string;progressNote?:string;learningDay?:string;focusMinutes?:number;completionAction?:'complete'|'reopen';agendaLinkTask?:string;agendaLinkDate?:string;kind?:'exam'|'project'|'project-date'|'next-step'|'progress'|'file'|'revision'|'learning-task'|'card-next-task'|'check-in'|'completion'|'named-focus'|'agenda-link';selected:string|null;disabled:boolean;stale:boolean;
  onSelect:(id:string)=>void;onOpen:()=>void;onClose:()=>void;
}){
  const styles=usePaletteStyles(base);
 const noun=kind==='revision'||kind==='next-step'||kind==='progress'||kind==='file'||kind==='card-next-task'||kind==='check-in'||kind==='completion'||kind==='named-focus'||kind==='agenda-link'?'card':(kind==='project-date'||kind==='learning-task')?'project':kind;
  return <View style={styles.panel} testID={kind==='exam'?'chat-exam-deadline-choices':kind==='project-date'?'chat-project-deadline-choices':kind==='next-step'?'chat-card-next-step-choices':kind==='progress'?'chat-card-progress-choices':kind==='file'?'chat-card-file-choices':kind==='revision'?'chat-revision-card-choices':kind==='learning-task'?'chat-learning-task-choices':kind==='card-next-task'?'chat-card-next-task-choices':kind==='check-in'?'chat-card-check-in-choices':kind==='completion'?'chat-card-completion-choices':kind==='named-focus'?'chat-named-focus-choices':kind==='agenda-link'?'chat-agenda-link-choices':'chat-learning-roadmap-choices'}>
    <Text accessibilityRole="header" style={styles.title}>Which {noun} did you mean?</Text>
    <Text style={styles.copy}>{kind==='card-next-task'&&deadline?'Next step for '+formatProjectDate(deadline)+'. ':''}{kind==='learning-task'&&deadline?'Learning task for '+formatProjectDate(deadline)+'. ':''}{(kind==='exam'||kind==='project-date')&&deadline?'New date: '+formatProjectDate(deadline)+'. ':''}{kind==='next-step'&&nextStep?'New next step: '+nextStep+'. ':''}{kind==='progress'&&progressNote?'Progress note: '+progressNote+' ':''}{kind==='file'?'Choose a card first; you will select the file yourself. ':''}{kind==='agenda-link'&&agendaLinkTask?'Link saved task: '+agendaLinkTask+(agendaLinkDate?' · '+formatProjectDate(agendaLinkDate):' · Choose its exact date')+'. ':''}{kind==='check-in'?(checkInOn?'Check-in on '+formatProjectDate(checkInOn)+'. ':'Clear the check-in date. '):''}{kind==='named-focus'?focusMinutes+' minute local focus. ':''}{kind==='completion'?(completionAction==='complete'?'Review completion. ':'Review reopening. '):''}Pick the saved {noun}; nothing changes yet.</Text>
    {stale?<Text accessibilityLiveRegion="polite" style={styles.copy}>The account, calendar or saved cards changed. Close this review and ask again.</Text>:
      cards.map((card,index)=><Pressable key={card.id} accessibilityRole="radio" accessibilityLabel={`${card.kind==='exam'?'Exam':'Project'} ${index+1}: ${card.title}, ${card.dueDate?formatProjectDate(card.dueDate):'no date'}`} accessibilityState={{checked:selected===card.id,disabled}} aria-checked={selected===card.id}
        disabled={disabled} onPress={()=>onSelect(card.id)} style={[styles.option,selected===card.id&&styles.selected]}>
        <Text style={styles.optionTitle}>{selected===card.id?'✓ ':''}{index+1}. {card.title}</Text>
        {(kind==='revision'||kind==='next-step'||kind==='progress'||kind==='file'||kind==='check-in')&&<Text style={styles.copy}>{card.kind==='exam'?'Exam':'Project'}</Text>}
        <Text style={styles.copy}>Current date: {card.dueDate?formatProjectDate(card.dueDate):'Not set'}</Text>
        {(kind==='completion'||kind==='named-focus')&&<Text style={styles.copy}>{card.kind==='exam'?'Exam':'Project'} · {card.completed?'Complete':'Active'}</Text>}
        {kind==='check-in'&&<Text style={styles.copy}>Current check-in: {card.checkInOn?formatProjectDate(card.checkInOn):'Not set'}</Text>}
        {kind==='learning-task'&&learningDay&&<Text style={styles.copy}>Ready next: {nextReadyLearningStep(card,learningDay)?.title??'No ready learning step'}</Text>}
        {!!card.nextStep&&kind!=='learning-task'&&<Text style={styles.copy}>Next: {card.nextStep}</Text>}
        <Text style={styles.copy}>{kind==='revision'?(card.revisionQuestions?.length??0)+' recall cards':card.kind==='exam'?(card.studyPlan?.sessions.length??0)+' study sessions':(card.learningPath?.length??0)+' learning steps'} · {card.progress.length} progress entries</Text>
      </Pressable>)}
    <Pressable accessibilityRole="button" accessibilityState={{disabled:disabled||stale||!selected}} disabled={disabled||stale||!selected}
      onPress={onOpen} style={[styles.action,styles.primary,(disabled||stale||!selected)&&styles.disabled]}>
      <Text style={styles.actionText}>Review selected {noun}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" onPress={onClose} style={styles.action}><Text style={styles.actionText}>Close {kind==='revision'?'recall card':noun} review</Text></Pressable>
  </View>;
}
const base=StyleSheet.create({
  panel:{backgroundColor:theme.colors.surfaceMuted,borderColor:theme.colors.border,borderWidth:1,borderRadius:14,padding:12,gap:8},
  title:{fontSize:17,fontWeight:'700',color:theme.colors.textPrimary},
  copy:{fontSize:14,lineHeight:20,color:theme.colors.textSecondary},
  option:{minHeight:44,gap:3,borderWidth:1,borderColor:theme.colors.border,borderRadius:8,padding:10,backgroundColor:theme.colors.surface},
  selected:{borderColor:theme.colors.textPrimary,borderWidth:2,padding:9},
  optionTitle:{fontSize:15,fontWeight:'700',color:theme.colors.textPrimary},
  action:{...blueHourButtons.tile,minHeight:44,justifyContent:'center',paddingHorizontal:12},
  primary:{...blueHourButtons.primary},
  actionText:{...blueHourButtons.label},
  disabled:{opacity:.5}
});
