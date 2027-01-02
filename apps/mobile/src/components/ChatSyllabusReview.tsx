import {usePaletteStyles} from '../theme/PlayerPalette';
import {useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {formatProjectDate,type ChapterReviewRow,type ProjectCard} from '@foundation/core';

const Pick=({label,selected,onPress,disabled,role='radio',name}:{label:string;selected:boolean;onPress:()=>void;disabled:boolean;role?:'radio'|'checkbox';name?:string})=>{
 const styles=usePaletteStyles(paletteBase_styles),art=usePaletteStyles(paletteBase_art);return <Pressable accessibilityRole={role} accessibilityLabel={name??label} accessibilityState={{checked:selected,disabled}} aria-checked={selected} disabled={disabled} onPress={onPress}
  style={[styles.control,selected?art.selected:art.tile]}><Text style={[art.label,styles.wrap]}>{selected?'✓ ':''}{label}</Text></Pressable>;};
export default function ChatSyllabusReview({targets,targetId,rows,frozen,saving,error,onSelect,onChange,onSave,onDiscard,onCards}:{
 targets:ProjectCard[];targetId:string|null;rows:ChapterReviewRow[];frozen:boolean;saving:boolean;error:string;
 onSelect:(id:string)=>void;onChange:(id:string,patch:Partial<ChapterReviewRow>)=>void;onSave:()=>void;onDiscard:()=>void;onCards:()=>void;
}){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

 const [editing,setEditing]=useState<string|null>(null);
 const disabled=frozen||saving,count=rows.filter(r=>r.selected).length;
 return <View style={styles.panel} testID="chat-syllabus-review">
  <Text accessibilityRole="header" style={styles.heading}>Review your syllabus</Text>
  <Text style={styles.summary}>{count} of {rows.length} selected</Text>
  <Text style={styles.note}>{frozen?'This exact review is saved on this device. You can retry without making another copy.':'Choose the exam and check the chapters. No study time or reminders are added when you save.'}</Text>
  <Text style={styles.label}>Exam to update</Text>
  {!targets.length&&<Text style={styles.note}>I can’t find an active exam with that name. Open Cards to check the name or start a new exam.</Text>}
  <View style={styles.targets} accessibilityRole="radiogroup">{targets.map((c,index)=><Pressable key={c.id} accessibilityRole="radio"
    accessibilityLabel={'Choose exam '+(index+1)+': '+c.title} accessibilityState={{checked:targetId===c.id,disabled}} aria-checked={targetId===c.id} disabled={disabled}
    onPress={()=>onSelect(c.id)} style={[styles.control,styles.target,targetId===c.id?art.selected:art.tile]}>
    <Text style={[art.label,styles.wrap]}>{targetId===c.id?'✓ ':''}{c.title}</Text>
    <Text style={styles.targetMeta}>{c.dueDate?formatProjectDate(c.dueDate):'No date'} · {c.chapters?.length??0} chapters</Text>
  </Pressable>)}</View>
  {frozen&&!targets.some(c=>c.id===targetId)&&<Text style={styles.note}>The original exam may have changed. Retrying checks the saved receipt, without adding anything to a different card.</Text>}
  {rows.map((r,index)=>{
    const open=editing===r.id&&r.selected&&!frozen;
    const estimate=Number(r.minutes),validMinutes=/^\d+$/.test(r.minutes.trim())&&Number.isSafeInteger(estimate)&&estimate>=1&&estimate<=1440;
    return <View style={[styles.card,r.selected&&styles.selectedCard]} key={r.id} testID={'syllabus-draft-row-'+(index+1)}>
    <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include chapter '+(index+1)} accessibilityState={{checked:r.selected,disabled}} aria-checked={r.selected} disabled={disabled} onPress={()=>{onChange(r.id,{selected:!r.selected});if(editing===r.id)setEditing(null);}} style={styles.chapterSelect}>
      <Text style={[styles.checkMark,r.selected&&styles.selectedCheck]}>{r.selected?'✓':'□'}</Text><View style={styles.chapterCopy}><Text style={styles.chapterTitle}>{r.title||'Untitled chapter'}</Text><Text style={styles.chapterSubject}>{r.subject||'Subject not set'}</Text></View>
    </Pressable>
    <View style={styles.summaryRow}>
      <Text style={[styles.estimateChip,!validMinutes&&styles.missingEstimate]}>{validMinutes?estimate+' min':'Estimate needed'}</Text>
      <Text style={styles.difficulty}>{r.difficulty==='easy'?'Easy':r.difficulty==='hard'?'Hard':'Medium'}</Text>
      {r.selected&&!frozen&&<Pressable accessibilityRole="button" accessibilityLabel={(open?'Close chapter editor ':'Edit chapter ')+(index+1)} accessibilityState={{expanded:open,disabled:saving}} disabled={saving} onPress={()=>setEditing(open?null:r.id)} style={styles.edit}><Text style={styles.editText}>{open?'Done editing':'Edit details'}</Text></Pressable>}
    </View>
    {open&&<>
      <Text style={styles.label}>Subject</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' subject'} value={r.subject} onChangeText={subject=>onChange(r.id,{subject})} editable={!disabled} maxLength={60} style={styles.input}/>
      <Text style={styles.label}>Topic or chapter</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' title'} value={r.title} onChangeText={title=>onChange(r.id,{title})} editable={!disabled} maxLength={100} style={styles.input}/>
      <Text style={styles.label}>Estimated minutes (you decide)</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' minutes'} value={r.minutes} onChangeText={minutes=>onChange(r.id,{minutes})} placeholder="Enter minutes" placeholderTextColor={blue.secondary} editable={!disabled} keyboardType="number-pad" maxLength={4} style={styles.input}/>
      <Text style={styles.label}>Difficulty</Text>
      <View style={styles.actions} accessibilityRole="radiogroup">{(['easy','medium','hard'] as const).map(d=><Pick key={d} label={d==='easy'?'Easy':d==='medium'?'Medium':'Hard'}
        name={'Chapter '+(index+1)+' difficulty '+d} selected={r.difficulty===d} disabled={disabled} onPress={()=>onChange(r.id,{difficulty:d})}/>)}</View>
    </>}
  </View>})}
  {!!error&&<Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
  <View style={styles.actions}>
    <Pressable accessibilityRole="button" disabled={saving||!targetId||count===0} onPress={onSave} style={[styles.control,styles.save,art.primary,saving||!targetId||count===0?styles.disabled:null]}>
      <Text style={art.label}>{saving?'Saving…':frozen?'Retry syllabus review':'Add '+count+' selected chapter'+(count===1?'':'s')}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={saving} onPress={onDiscard} style={[styles.control,art.tile]}><Text style={art.label}>{frozen?'Close unconfirmed syllabus review':'Discard syllabus review'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={saving} onPress={onCards} style={[styles.control,art.tile]}><Text style={art.label}>Check exam cards</Text></Pressable>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 panel:{alignSelf:'stretch',minWidth:0,padding:12,gap:10,borderColor:blue.tileBorder,borderWidth:1,borderRadius:10,backgroundColor:blue.paper},
 heading:{color:blue.ink,fontSize:19,fontWeight:'800'},summary:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},note:{color:blue.secondary,fontSize:13,lineHeight:19},
 card:{gap:6,padding:9,borderRadius:8,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:semantic.muted.surface},selectedCard:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border},
 chapterSelect:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},chapterCopy:{flex:1,minWidth:0,gap:2},chapterTitle:{fontSize:16,fontWeight:'800',color:blue.ink},chapterSubject:{fontSize:13,color:blue.secondary},checkMark:{fontSize:19,fontWeight:'800',color:semantic.muted.ink},selectedCheck:{color:semantic.care.ink},
 summaryRow:{flexDirection:'row',gap:6,flexWrap:'wrap',alignItems:'center'},estimateChip:{backgroundColor:semantic.plan.surface,color:semantic.plan.ink,fontSize:12,fontWeight:'800',paddingHorizontal:7,paddingVertical:4,borderRadius:5},missingEstimate:{backgroundColor:semantic.pending.surface,color:semantic.pending.ink},difficulty:{fontSize:12,fontWeight:'700',color:blue.secondary},
 edit:{minHeight:44,marginLeft:'auto',paddingHorizontal:8,justifyContent:'center',borderWidth:1,borderColor:semantic.plan.border,borderRadius:6,backgroundColor:semantic.plan.surface},editText:{fontSize:13,fontWeight:'800',color:semantic.plan.ink},
 label:{color:blue.secondary,fontSize:13,fontWeight:'700'},input:{minHeight:44,paddingHorizontal:10,borderColor:blue.paperBorder,borderWidth:1,borderRadius:6,backgroundColor:blue.paper,color:blue.ink},
 save:{flexBasis:'100%',alignItems:'center'},disabled:{opacity:.55},error:{color:semantic.deadline.ink,fontWeight:'700',fontSize:13,lineHeight:19},
 control:{minHeight:44,minWidth:0,maxWidth:'100%',flexShrink:1,paddingHorizontal:9,paddingVertical:6,justifyContent:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
 targets:{gap:7,alignItems:'stretch'},target:{width:'100%',gap:3},targetMeta:{color:blue.cream,fontSize:12,lineHeight:17},wrap:{flexShrink:1}
});

const paletteBase_art=art;
const paletteBase_styles=styles;
