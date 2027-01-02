import {useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {applyRevisionBatch,parseRevisionBatch,verifyChatRevisionBatchSeed,profileDayKey,type RevisionBatchRow,type RevisionFileDraft,type ChatRevisionBatchSeed,type ProjectCard,type RevisionBatchReview,type RevisionBatchSelection} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import RevisionFilePicker from './RevisionFilePicker';

export default function RevisionBatchEditor({card,owner,today,zone,ready,saving,initialSeed,onClose,onSave}:{
 card:ProjectCard;owner:string;today:string;zone:string;ready:boolean;saving:boolean;initialSeed?:ChatRevisionBatchSeed;
 onClose:()=>void;onSave:(review:RevisionBatchReview)=>Promise<{ok:boolean;error?:string}>;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [text,setText]=useState(()=>initialSeed?.revisionText??''),[review,setReview]=useState<Omit<RevisionBatchReview,'chapterId'>|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[chapterId,setChapterId]=useState<string|null>(null),[notice,setNotice]=useState(''),[pending,setPending]=useState(false);
 const lock=useRef(false),disabled=saving||pending||!ready||!!card.completed;
 const seedStale=!!initialSeed&&(!ready||!verifyChatRevisionBatchSeed(initialSeed,owner,today,zone,[card]));
 const stale=seedStale||!!review&&(!ready||review.owner!==owner||review.day!==today||review.zone!==zone||JSON.stringify(review.original)!==JSON.stringify(card));
 const rows=review?.rows.filter(row=>selected.includes(row.id))??[];
 const count=(n:number,singular:string,plural:string)=>n+' '+(n===1?singular:plural);
 const scope=JSON.stringify([owner,today,zone,ready,card]),scopeRef=useRef(scope);scopeRef.current=scope;
 function prepare(rows:RevisionBatchRow[]){
  if(disabled||stale||profileDayKey(new Date(),zone)!==today){setNotice('The saved card or profile calendar changed. Start a new review.');return;}
  const prepared:RevisionBatchSelection[]=rows.map(row=>({...row,...(row.choices?{choices:[...row.choices]}:{}),id:Crypto.randomUUID()}));
  setReview({original:initialSeed?.original??card,owner:initialSeed?.owner??owner,day:initialSeed?.day??today,zone:initialSeed?.zone??zone,rows:prepared});
  setSelected(prepared.map(row=>row.id));setChapterId(null);setNotice('');
 }
 function preview(){
  if(disabled||stale)return;
  const parsed=parseRevisionBatch(text);if('error'in parsed){setNotice(parsed.error);return;}
  prepare(parsed.rows);
 }
 function importFile(draft:RevisionFileDraft,captured:string){
  if(disabled||stale||captured!==scopeRef.current||profileDayKey(new Date(),zone)!==today){setNotice('The saved card or profile calendar changed. Choose the file again.');return;}
  setText(draft.text);prepare(draft.rows);
 }
 async function save(){
  if(!review||disabled||stale||!rows.length||lock.current)return;
  const candidate=applyRevisionBatch(review.original,rows,chapterId,review.day);
  if('error'in candidate){setNotice(candidate.error);return;}
  lock.current=true;setPending(true);setNotice('');
  try{const result=await onSave({...review,rows,chapterId});if(!result.ok)setNotice(result.error||'Could not confirm the save. Reload before trying again.');}
  catch{setNotice('Could not confirm the save. Reload before trying again.');}
  finally{lock.current=false;setPending(false);}
 }
 const action=(label:string,onPress:()=>void,inactive=false,primary=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:inactive}}
  disabled={inactive} onPress={onPress} style={[styles.action,primary&&art.primary,inactive&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 return <View testID="revision-batch-editor" style={styles.panel}>
  <Text accessibilityRole="header" style={styles.title}>{review?'Review recall cards':initialSeed?'Recall cards from X':'Draft several recall cards'}</Text>
  <Text style={styles.copy}>{review?'Select the cards to add. Existing questions, schedules and results stay as they are.':'Write your own flashcards and quizzes. X does not invent solutions.'}</Text>
  {stale&&<Text accessibilityLiveRegion="polite" style={styles.notice}>The saved card or profile calendar changed. Close this review and start again.</Text>}
  {!review?<><Text style={styles.copy}>Write one to ten cards, one per line (or separate with a semicolon before Q:).</Text>
    <View style={styles.example}><Text style={styles.exampleLabel}>FLASHCARD</Text><Text selectable style={styles.copy}>Q: What is regression testing? | A: Rechecking existing behavior</Text><Text style={styles.exampleLabel}>QUIZ · TWO TO FOUR OPTIONS</Text><Text selectable style={styles.copy}>Q: Which checks existing behavior? | A: Regression | B: Deployment | Correct: A</Text><Text style={styles.copy}>Optional for either: | Why: explanation</Text></View>
    <TextInput accessibilityLabel="Recall card list" value={text} editable={!disabled&&!stale} onChangeText={value=>{setText(value);setNotice('');}} multiline maxLength={5000}
     placeholder="Q: … | A: …" placeholderTextColor={blue.secondary} style={styles.input}/>
    {action('Review recall cards',preview,disabled||stale||!text.trim(),true)}
    {!initialSeed&&<RevisionFilePicker scope={scope} disabled={disabled||stale} hasText={!!text.trim()} onChoose={importFile}/>}
  </>:<>
   {!stale&&<Text accessibilityLiveRegion="polite" style={styles.summary}>{rows.length} selected · {count(rows.filter(r=>!r.choices).length,'flashcard','flashcards')} · {count(rows.filter(r=>r.choices).length,'quiz','quizzes')}</Text>}
   {!stale&&review.rows.map(row=>{
    const checked=selected.includes(row.id);
    return <Pressable key={row.id} accessibilityRole="checkbox" accessibilityLabel={'Include '+row.prompt} accessibilityState={{checked,disabled}} aria-checked={checked}
     disabled={disabled} onPress={()=>{setSelected(old=>old.includes(row.id)?old.filter(id=>id!==row.id):[...old,row.id]);setNotice('');}} style={[styles.option,checked&&styles.selected]}>
      <Text style={styles.title}>{checked?'✓ ':''}{row.prompt}</Text>
      {row.choices?<><Text style={styles.type}>QUIZ · ANSWER KEY</Text>{row.choices.map((choice,index)=><View key={index} style={[styles.choice,index===row.correctChoice&&styles.correctChoice]}><Text style={[styles.copy,styles.choiceText]}>{'ABCD'[index]}. {choice}</Text>{index===row.correctChoice&&<Text style={styles.correctInk}>Correct</Text>}</View>)}</>:<><Text style={styles.type}>FLASHCARD</Text><Text style={styles.copy}>Answer: {row.answer}</Text></>}
      {!!row.explanation&&<Text style={styles.copy}>Explanation: {row.explanation}</Text>}
    </Pressable>;
   })}
   {!stale&&!!card.chapters?.length&&<>
     <Text style={styles.title}>Link selected cards to a chapter (optional)</Text>
     {[{id:null,title:'No chapter',subject:''},...card.chapters].map(c=>{
      const checked=chapterId===c.id;const label=c.subject?c.subject+': '+c.title:c.title;
      return <Pressable key={c.id??'none'} accessibilityRole="radio" accessibilityLabel={'Recall batch '+label} accessibilityState={{checked,disabled}} aria-checked={checked} disabled={disabled}
        onPress={()=>{setChapterId(c.id);setNotice('');}} style={[styles.option,checked&&styles.selected]}><Text style={styles.title}>{checked?'✓ ':''}{label}</Text></Pressable>;
     })}
   </>}
   {action('Save selected recall cards',()=>void save(),disabled||stale||!rows.length,true)}
   {action('Back to recall card text',()=>{setReview(null);setNotice('');},disabled)}
  </>}
  {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
  {action('Cancel recall card review',onClose,saving||pending)}
 </View>;
}
const base=StyleSheet.create({
 panel:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,backgroundColor:'#eee8f7',padding:10,gap:8},
 title:{fontSize:15,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 example:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:8,padding:8,gap:5},exampleLabel:{fontSize:11,fontWeight:'800',color:semantic.plan.ink},summary:{backgroundColor:semantic.care.surface,color:semantic.care.ink,fontWeight:'800',fontSize:12,lineHeight:18,padding:8,borderRadius:6},type:{fontSize:10,fontWeight:'800',color:semantic.plan.ink,letterSpacing:.35},choice:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:6,padding:6,borderRadius:5,backgroundColor:semantic.plan.surface},choiceText:{flex:1,flexShrink:1,minWidth:0},correctChoice:{backgroundColor:semantic.care.surface},correctInk:{fontSize:11,fontWeight:'800',color:semantic.care.ink},
 input:{minHeight:110,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,textAlignVertical:'top',color:blue.ink,backgroundColor:'#fffbf0'},
 option:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:4,backgroundColor:'#fffbf0'},
 selected:{borderColor:blue.violet,borderWidth:2,padding:8},action:{...buttons.tile,minHeight:44,paddingHorizontal:10,justifyContent:'center'},disabled:{opacity:.5},
 notice:{color:blue.ember,fontWeight:'700',fontSize:13,lineHeight:18}
});
