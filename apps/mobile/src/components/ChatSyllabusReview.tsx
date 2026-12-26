import {usePaletteStyles} from '../theme/PlayerPalette';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {formatProjectDate,type ChapterReviewRow,type ProjectCard} from '@foundation/core';

const Pick=({label,selected,onPress,disabled,role='radio',name}:{label:string;selected:boolean;onPress:()=>void;disabled:boolean;role?:'radio'|'checkbox';name?:string})=>
 <Pressable accessibilityRole={role} accessibilityLabel={name??label} accessibilityState={{checked:selected,disabled}} disabled={disabled} onPress={onPress}
  style={[styles.control,selected?art.selected:art.tile]}><Text style={[art.label,styles.wrap]}>{selected?'✓ ':''}{label}</Text></Pressable>;
export default function ChatSyllabusReview({targets,targetId,rows,frozen,saving,error,onSelect,onChange,onSave,onDiscard,onCards}:{
 targets:ProjectCard[];targetId:string|null;rows:ChapterReviewRow[];frozen:boolean;saving:boolean;error:string;
 onSelect:(id:string)=>void;onChange:(id:string,patch:Partial<ChapterReviewRow>)=>void;onSave:()=>void;onDiscard:()=>void;onCards:()=>void;
}){
  const art=usePaletteStyles(paletteBase_art);
  const styles=usePaletteStyles(paletteBase_styles);

 const disabled=frozen||saving,count=rows.filter(r=>r.selected).length;
 return <View style={styles.panel} testID="chat-syllabus-review">
  <Text accessibilityRole="header" style={styles.heading}>Review your syllabus</Text>
  <Text style={styles.note}>{frozen?'This exact review is saved on this device. You can retry without making another copy.':'Check the exam, chapter names and your own time estimates. Nothing is added until you confirm. No study session or reminder is created.'}</Text>
  <Text style={styles.label}>Exam to update</Text>
  {!targets.length&&<Text style={styles.note}>I can’t find an active exam with that name. Open Cards to check the name or start a new exam.</Text>}
  <View style={styles.targets} accessibilityRole="radiogroup">{targets.map((c,index)=><Pressable key={c.id} accessibilityRole="radio"
    accessibilityLabel={'Choose exam '+(index+1)+': '+c.title} accessibilityState={{checked:targetId===c.id,disabled}} disabled={disabled}
    onPress={()=>onSelect(c.id)} style={[styles.control,styles.target,targetId===c.id?art.selected:art.tile]}>
    <Text style={[art.label,styles.wrap]}>{targetId===c.id?'✓ ':''}{c.title}</Text>
    <Text style={styles.targetMeta}>{c.dueDate?formatProjectDate(c.dueDate):'No date'} · {c.chapters?.length??0} chapters</Text>
  </Pressable>)}</View>
  {frozen&&!targets.some(c=>c.id===targetId)&&<Text style={styles.note}>The original exam may have changed. Retrying checks the saved receipt, without adding anything to a different card.</Text>}
  {rows.map((r,index)=><View style={styles.card} key={r.id}>
    <Pick role="checkbox" name={'Include chapter '+(index+1)} label={'Chapter '+(index+1)+(!r.selected?' · '+r.title:'')} selected={r.selected} disabled={disabled} onPress={()=>onChange(r.id,{selected:!r.selected})}/>
    {r.selected&&<>
      <Text style={styles.label}>Subject</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' subject'} value={r.subject} onChangeText={subject=>onChange(r.id,{subject})} editable={!disabled} maxLength={60} style={styles.input}/>
      <Text style={styles.label}>Topic or chapter</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' title'} value={r.title} onChangeText={title=>onChange(r.id,{title})} editable={!disabled} maxLength={100} style={styles.input}/>
      <Text style={styles.label}>Estimated minutes (you decide)</Text>
      <TextInput accessibilityLabel={'Chapter '+(index+1)+' minutes'} value={r.minutes} onChangeText={minutes=>onChange(r.id,{minutes})} placeholder="Enter minutes" placeholderTextColor={blue.gold} editable={!disabled} keyboardType="number-pad" maxLength={4} style={styles.input}/>
      <Text style={styles.label}>Difficulty</Text>
      <View style={styles.actions} accessibilityRole="radiogroup">{(['easy','medium','hard'] as const).map(d=><Pick key={d} label={d==='easy'?'Easy':d==='medium'?'Medium':'Hard'}
        name={'Chapter '+(index+1)+' difficulty '+d} selected={r.difficulty===d} disabled={disabled} onPress={()=>onChange(r.id,{difficulty:d})}/>)}</View>
    </>}
  </View>)}
  {!!error&&<Text accessibilityLiveRegion="polite" style={styles.note}>{error}</Text>}
  <View style={styles.actions}>
    <Pressable accessibilityRole="button" disabled={saving||!targetId||count===0} onPress={onSave} style={[styles.control,art.primary]}>
      <Text style={art.label}>{saving?'Saving…':frozen?'Retry syllabus review':'Add '+count+' selected chapter'+(count===1?'':'s')}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={saving} onPress={onDiscard} style={[styles.control,art.tile]}><Text style={art.label}>{frozen?'Close unconfirmed syllabus review':'Discard syllabus review'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={saving} onPress={onCards} style={[styles.control,art.tile]}><Text style={art.label}>Check exam cards</Text></Pressable>
  </View>
 </View>;
}
const styles=StyleSheet.create({
 panel:{alignSelf:'stretch',minWidth:0,padding:12,gap:10,borderColor:blue.tileBorder,borderWidth:1,borderRadius:10,backgroundColor:blue.tile},
 heading:{color:blue.cream,fontSize:18,fontWeight:'800'},note:{color:blue.cream,fontSize:14,lineHeight:21},
 card:{gap:7,padding:8,borderRadius:6,borderWidth:1,borderColor:blue.tileBorder,backgroundColor:blue.night},
 label:{color:blue.cream,fontSize:13},input:{minHeight:44,paddingHorizontal:10,borderColor:blue.tileBorder,borderWidth:1,borderRadius:5,backgroundColor:blue.night,color:blue.cream},
 control:{minHeight:44,minWidth:0,maxWidth:'100%',flexShrink:1,paddingHorizontal:9,paddingVertical:6,justifyContent:'center'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
 targets:{gap:7,alignItems:'stretch'},target:{width:'100%',gap:3},targetMeta:{color:blue.cream,fontSize:12,lineHeight:17},wrap:{flexShrink:1}
});

const paletteBase_art=art;
const paletteBase_styles=styles;
