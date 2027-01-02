import {useState} from 'react';
import {Platform,Pressable,StyleSheet,Text,View,type ViewProps} from 'react-native';
import {formatProjectDate,learningDateBlocker,learningDateChoiceLabel,type LearningDateReview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourButtons} from '../theme/blueHourButtons';
import {agendaReview as review} from '../theme/blueHourAgendaReview';
import {visualSemantics as semantic} from '../theme/visualSemantics';
const date=(value:string|null|undefined)=>value?formatProjectDate(value):'No target date';

export default function ChatLearningDateReview({draft,selected,onSelect,onSave,onClose,stale,busy,error}:{draft:LearningDateReview;selected:number|null;onSelect:(index:number)=>void;onSave:()=>void;onClose:()=>void;stale:boolean;busy:boolean;error:string}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(blueHourButtons),[page,setPage]=useState(0);
 const start=page*4,end=Math.min(draft.choices.length,start+4),eligible=draft.choices.flatMap((c,i)=>i>=start&&i<end&&c.distinguishable?[i]:[]);
 const focused=selected!==null&&eligible.includes(selected)?selected:eligible[0];
 type KeyEvent=Parameters<NonNullable<ViewProps['onKeyDown']>>[0];
 const activate=(e:KeyEvent,index:number)=>{
  if(busy||stale||!eligible.includes(index)||!('key'in e)||typeof e.key!=='string')return;
  const at=eligible.indexOf(index),n=eligible.length,k=e.key;
  const next=k==='ArrowDown'||k==='ArrowRight'?eligible[(at+1)%n]:k==='ArrowUp'||k==='ArrowLeft'?eligible[(at+n-1)%n]:k==='Home'?eligible[0]:k==='End'?eligible[n-1]:['Enter',' ','Spacebar'].includes(k)?index:undefined;
  if(next===undefined)return;e.preventDefault();e.stopPropagation();onSelect(next);
  if(next!==index&&Platform.OS==='web'&&typeof document!=='undefined')requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-testid="learning-date-option-'+next+'"]')?.focus());
 };
 const blocked=selected===null||!!learningDateBlocker(draft.choices[selected],draft.request,draft.day);
 return <View style={styles.panel} testID="chat-learning-date-review">
  <Text style={styles.eyebrow}>X · ROADMAP TARGET</Text>
  <Text accessibilityRole="header" style={styles.title}>{draft.request.targetDate?'Review roadmap target date':'Clear roadmap target date?'}</Text>
  <View style={styles.proposal}><Text style={styles.copy}>Proposed target</Text><Text style={styles.optionTitle}>{date(draft.request.targetDate)}</Text></View>
  <Text style={styles.copy}>A personal target, not a scheduled task or reminder. Only this date changes; progress and rewards stay as they are.</Text>
  {stale?<Text accessibilityLiveRegion="polite" style={styles.blocker}>{error||'The saved path or calendar changed. Close this review and ask again.'}</Text>:<>
    {draft.choices.length>1&&<Text style={styles.copy}>Choose the exact project and step. {start+1}–{end} of {draft.choices.length} matches.</Text>}
    <View accessibilityRole="radiogroup" accessibilityLabel="Choose exact roadmap target" style={styles.options}>{draft.choices.slice(start,end).map((c,index)=>{
      const i=start+index;
      const blocker=learningDateBlocker(c,draft.request,draft.day);
      const disabled=busy||!c.distinguishable;
      return <Pressable key={c.cardId} testID={'learning-date-option-'+i} accessibilityRole="radio" aria-checked={selected===i} accessibilityState={{checked:selected===i,disabled}} accessibilityLabel={`Target ${i+1}: ${c.step.title}, ${c.title}, saved ${date(c.step.targetDate)}, ${c.dueDate?'project deadline '+formatProjectDate(c.dueDate):'no project deadline'}`} {...(Platform.OS==='web'?{tabIndex:focused===i?0:-1,onKeyDown:(e:KeyEvent)=>activate(e,i)}:{})} disabled={disabled} onPress={()=>onSelect(i)} style={[styles.option,selected===i&&styles.selected]}>
        <Text style={styles.optionTitle}>{selected===i?'✓ ':''}{c.step.title}</Text>
        <Text style={styles.copy}>{c.title}</Text>
        <Text style={styles.copy}>Saved target: {date(c.step.targetDate)}</Text>
        <Text style={styles.copy}>{c.dueDate?'Project deadline: '+formatProjectDate(c.dueDate):'No project deadline'} · {learningDateChoiceLabel(c)}</Text>
        {!!c.requires.length&&<Text style={styles.copy}>Prerequisites: {c.requires.join(', ')}</Text>}
        <Text style={blocker?styles.blocker:styles.ready}>{blocker||'Date can change'}</Text>
      </Pressable>;
    })}</View>
    {draft.choices.length>4&&<View style={styles.pager}><Pressable accessibilityRole="button" disabled={busy||page===0} onPress={()=>setPage(v=>v-1)} style={[art.tile,styles.action,(busy||page===0)&&styles.disabled]}><Text style={art.label}>Previous matches</Text></Pressable><Pressable accessibilityRole="button" disabled={busy||end===draft.choices.length} onPress={()=>setPage(v=>v+1)} style={[art.tile,styles.action,(busy||end===draft.choices.length)&&styles.disabled]}><Text style={art.label}>More matches</Text></Pressable></View>}
    {draft.choices.length>1&&selected!==null&&<Text style={styles.copy}>Selected: {draft.choices[selected].step.title} · {draft.choices[selected].title} · {date(draft.choices[selected].step.targetDate)}</Text>}
  </>}
  {!stale&&!!error&&<Text role="alert" style={styles.blocker}>{error}</Text>}
  <View style={styles.actions}><Pressable accessibilityRole="button" disabled={stale||busy||blocked} accessibilityState={{disabled:stale||busy||blocked}} onPress={onSave} style={[art.primary,styles.action,styles.confirm,(stale||busy||blocked)&&styles.disabled]}><Text style={[art.label,styles.buttonLabel]}>{busy?'Saving…':draft.request.targetDate?'Confirm target date':'Confirm clear target date'}</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel="Cancel target date review" disabled={busy} onPress={onClose} style={[art.tile,styles.action,styles.cancel]}><Text style={art.label}>Cancel</Text></Pressable></View>
 </View>;
}
const base=StyleSheet.create({
 panel:{...review.panel,gap:9},eyebrow:review.eyebrow,title:review.heading,copy:review.body,
 options:{gap:8},pager:{flexDirection:'row',flexWrap:'wrap',gap:8},
 proposal:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:10,gap:3},
 option:{backgroundColor:semantic.muted.surface,borderColor:semantic.muted.border,borderWidth:1,borderRadius:8,minHeight:48,padding:10,gap:3},
 selected:{backgroundColor:semantic.done.surface,borderColor:semantic.done.ink,borderWidth:2,padding:9},optionTitle:{...review.heading,fontSize:16,lineHeight:22},
 ready:{...review.body,color:semantic.done.ink,fontWeight:'600'},blocker:{...review.body,fontWeight:'600'},
 actions:{flexDirection:'row',gap:8,alignItems:'stretch'},confirm:{flex:1,minWidth:100},cancel:{minWidth:80},buttonLabel:{textAlign:'center'},
 action:{minHeight:48,justifyContent:'center',alignItems:'center',paddingHorizontal:6},disabled:{opacity:.5}
});
