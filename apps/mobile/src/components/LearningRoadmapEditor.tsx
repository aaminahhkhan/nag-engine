import {useState,useRef} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {applyLearningRoadmap,learningKindLabels,formatProjectDate,validProjectDate,parseLearningRoadmap,type LearningRoadmapReview,type LearningRoadmapSelection,type ProjectCard,type ChatLearningRoadmapSeed,verifyChatLearningRoadmapSeed,teachingPreparationTemplates,isTeachingPreparationId,type TeachingPreparationId} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

export default function LearningRoadmapEditor({card,owner,today,zone,ready,saving,onSave,onClose,initialSeed}:{
  card:ProjectCard;owner:string;today:string;zone:string;ready:boolean;saving:boolean;initialSeed?:ChatLearningRoadmapSeed;
  onSave:(review:LearningRoadmapReview)=>Promise<{ok:boolean;error?:string}>;
  onClose:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [text,setText]=useState(()=>initialSeed?.text??''),[review,setReview]=useState<{original:ProjectCard;owner:string;day:string;zone:string;rows:LearningRoadmapSelection[]}|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[chain,setChain]=useState(false),[notice,setNotice]=useState(''),[pending,setPending]=useState(false);
 const [examplesOpen,setExamplesOpen]=useState(false),[example,setExample]=useState<TeachingPreparationId|null>(isTeachingPreparationId(initialSeed?.template)?initialSeed.template:null),[replace,setReplace]=useState<{id:TeachingPreparationId;original:string}|null>(null);
 const lock=useRef(false),disabled=saving||pending||!ready||!!card.completed;
 const seedStale=!!initialSeed&&(!ready||!verifyChatLearningRoadmapSeed(initialSeed,owner,today,zone,[card]));
 const stale=seedStale||!!review&&(!ready||review.owner!==owner||review.day!==today||review.zone!==zone||JSON.stringify(review.original)!==JSON.stringify(card));
 const rows=review?.rows.filter(row=>selected.includes(row.id))??[];
 function loadExample(id:TeachingPreparationId){
  if(disabled||stale)return;
  setText(teachingPreparationTemplates[id].text);setExample(id);
  setExamplesOpen(false);setReplace(null);setNotice('');
 }
 function chooseExample(id:TeachingPreparationId){
  if(disabled||stale||replace)return;
  if(text.trim()&&text!==teachingPreparationTemplates[id].text){setReplace({id,original:text});return;}
  loadExample(id);
 }
 function preview(){
  if(disabled||stale||replace)return;
  const result=parseLearningRoadmap(text);
  if('error'in result){setNotice(result.error);return;}
  const prepared=result.rows.map(row=>({...row,id:Crypto.randomUUID()}));
  setReview({original:initialSeed?.original??card,owner:initialSeed?.owner??owner,day:initialSeed?.day??today,zone:initialSeed?.zone??zone,rows:prepared});setSelected(prepared.map(row=>row.id));setChain(false);setNotice('');
 }
 async function save(){
  if(!review||disabled||stale||!rows.length||lock.current)return;
  const result=applyLearningRoadmap(review.original,rows,chain,review.day);
  if('error'in result){setNotice(result.error);return;}
  lock.current=true;setPending(true);setNotice('');
  try{const saved=await onSave({...review,rows,chain});
   if(!saved.ok)setNotice(saved.error||'Could not confirm the local save; your previous path stays unchanged.');
  }catch{setNotice('Could not confirm the local save. Reload before trying again.');}
  finally{lock.current=false;setPending(false);}
 }
 const action=(label:string,onPress:()=>void,inactive=false,primary=false)=><Pressable accessibilityRole="button" disabled={inactive}
   accessibilityState={{disabled:inactive}} onPress={onPress} style={[styles.action,primary&&art.primary,inactive&&styles.disabled]}><Text style={art.label}>{label}</Text></Pressable>;
 return <View testID="learning-roadmap-editor" style={styles.panel}>
   <Text accessibilityRole="header" style={styles.title}>{review?'Review learning roadmap':initialSeed?.template?'Teaching preparation from X':initialSeed?'Learning roadmap from X':'Draft several learning steps'}</Text>
   {initialSeed&&!review&&<Text style={styles.copy}>{initialSeed.template?'X opened a preparation example for ': 'Review the steps X captured for '}{card.title}. You can edit the text first.</Text>}
   {stale&&!review&&<Text accessibilityLiveRegion="polite" style={styles.notice}>The saved path or profile calendar changed. Close this review and start again.</Text>}
   {!review?<><Text style={styles.copy}>Paste two to eight steps, one per line or separated by semicolons. Start each with its type; estimates and explicit target dates are optional.</Text>
     <Text style={styles.copy}>Example: Lesson: Collections for 25 min; Milestone: Ship demo | target: {validProjectDate(card.dueDate)?card.dueDate:today}</Text>
     <View style={styles.examples}>
      <Pressable accessibilityRole="button" accessibilityLabel="Teaching preparation examples" accessibilityState={{expanded:examplesOpen,disabled:disabled||stale||!!replace}}
       disabled={disabled||stale||!!replace} onPress={()=>setExamplesOpen(v=>!v)} style={[styles.examplesToggle,(disabled||stale||replace)&&styles.disabled]}><View style={styles.examplesLabel}><Text style={styles.exampleTitle}>{examplesOpen?'Hide teaching examples':'Teaching preparation examples'}</Text><Text style={styles.copy}>Test papers or lesson notes</Text></View><Text style={styles.exampleTitle}>{examplesOpen?'−':'+'}</Text></Pressable>
      {examplesOpen&&<Text style={styles.copy}>Editable steps for your own work. No student records, dates or work time are added.</Text>}
      {examplesOpen&&(Object.entries(teachingPreparationTemplates) as [TeachingPreparationId,(typeof teachingPreparationTemplates)[TeachingPreparationId]][]).map(([id,template])=><Pressable key={id} accessibilityRole="button" accessibilityLabel={template.label} accessibilityState={{disabled:disabled||stale||!!replace}} disabled={disabled||stale||!!replace} onPress={()=>chooseExample(id)} style={[styles.exampleOption,(disabled||stale||replace)&&styles.disabled]}>
       <Text style={styles.title}>{template.label}</Text><Text style={styles.copy}>{template.description}</Text><Text style={styles.exampleTitle}>Use editable example</Text>
      </Pressable>)}
      {!!replace&&<View style={styles.replaceReview}>
       <Text accessibilityRole="header" style={styles.title}>Replace your unsaved roadmap text?</Text>
       <Text style={styles.copy}>This only replaces the text in this editor. Nothing in the saved project changes.</Text>
       {action('Use example instead',()=>{if(replace.original===text)loadExample(replace.id);},disabled||stale||replace.original!==text,true)}
       {action('Keep my draft',()=>setReplace(null),disabled||stale)}
      </View>}
     </View>
     {!!example&&<Text accessibilityLiveRegion="polite" style={styles.exampleTitle}>{teachingPreparationTemplates[example].label} example loaded. Edit it for your class.</Text>}
     <TextInput accessibilityLabel="Learning roadmap text" value={text} onChangeText={value=>{setText(value);setReplace(null);setNotice('');}} editable={!disabled&&!stale&&!replace} multiline maxLength={2000}
       placeholder="Skill: …" placeholderTextColor={blue.secondary} style={styles.input}/>
     {action('Review learning steps',preview,disabled||stale||!!replace||!text.trim(),true)}
   </>:<>
     <Text style={styles.copy}>Choose the steps to add. Nothing is checked, scheduled or saved until you confirm.</Text>
     {!stale&&<View style={styles.selectionSummary}><Text accessibilityLiveRegion="polite" style={styles.exampleTitle}>{rows.length} selected · no tasks or reminders yet</Text></View>}
     {stale?<Text accessibilityLiveRegion="polite" style={styles.notice}>The saved path or profile calendar changed. Close this review and start again.</Text>:
       review.rows.map(row=>{
         const checked=selected.includes(row.id),position=rows.findIndex(item=>item.id===row.id),previous=chain&&checked&&position>0?rows[position-1]:null;
         return <Pressable key={row.id} accessibilityRole="checkbox" accessibilityLabel={'Include '+row.title} accessibilityState={{checked,disabled}} aria-checked={checked} disabled={disabled}
          onPress={()=>{setSelected(old=>old.includes(row.id)?old.filter(id=>id!==row.id):[...old,row.id]);setNotice('');}}
          style={[styles.option,checked&&styles.selected]}>
           <Text style={styles.title}>{checked?'✓ ':''}{row.title}</Text>
           <Text style={styles.copy}>{learningKindLabels[row.kind]} · {row.minutes===null?'No estimate':row.minutes+' min'}{row.targetDate?' · Target '+formatProjectDate(row.targetDate):''}</Text>
           {previous&&<Text style={styles.copy}>Requires {previous.title}</Text>}
         </Pressable>;
       })}
     {!stale&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Require each selected step in order" accessibilityState={{checked:chain,disabled}} aria-checked={chain}
       disabled={disabled} onPress={()=>{setChain(value=>!value);setNotice('');}} style={[styles.option,chain&&styles.selected]}>
       <Text style={styles.title}>{chain?'✓ ':''}Require each selected step in order</Text>
       <Text style={styles.copy}>{chain?'Each step after the first waits for the previous selected step.':'Off: steps are independent. Add other prerequisites later if you want.'}</Text>
     </Pressable>}
     {action('Save selected learning steps',()=>void save(),disabled||stale||!rows.length,true)}
     {action('Back to roadmap text',()=>{setReview(null);setNotice('');},disabled)}
   </>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
   {action('Cancel learning roadmap',onClose,saving||pending)}
 </View>;
}
const base=StyleSheet.create({
 panel:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,backgroundColor:'#eee8f7',padding:10,gap:8},
 title:{fontSize:15,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 input:{minHeight:104,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,textAlignVertical:'top',color:blue.ink,backgroundColor:'#fffbf0'},
 option:{minHeight:44,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:9,gap:4,backgroundColor:'#fffbf0'},
 examples:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:9,padding:10,gap:8},
 exampleTitle:{color:semantic.care.ink,fontSize:14,lineHeight:20,fontWeight:'800'},
 examplesToggle:{minHeight:44,flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},examplesLabel:{flex:1,minWidth:0,gap:2},
 exampleOption:{minHeight:44,backgroundColor:'#fffbf0',borderColor:semantic.care.border,borderWidth:1,borderRadius:7,padding:10,gap:5},
 replaceReview:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:7,padding:9,gap:7},
 selectionSummary:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:7,padding:8},
 selected:{borderColor:blue.violet,borderWidth:2,padding:8},action:{...buttons.tile,minHeight:44,paddingHorizontal:10,justifyContent:'center'},
 disabled:{opacity:.5},notice:{color:blue.ember,fontWeight:'700',fontSize:13,lineHeight:18}
});
