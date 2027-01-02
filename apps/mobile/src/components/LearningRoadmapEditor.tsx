import {useState,useRef} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {applyLearningRoadmap,learningKindLabels,formatProjectDate,validProjectDate,parseLearningRoadmap,reviseLearningRoadmapRow,type LearningKind,type LearningRoadmapRowEdit,type LearningRoadmapReview,type LearningRoadmapSelection,type ProjectCard,type ChatLearningRoadmapSeed,verifyChatLearningRoadmapSeed,teachingPreparationTemplates,isTeachingPreparationId,type TeachingPreparationId} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';

type DraftReview={original:ProjectCard;owner:string;day:string;zone:string;rows:LearningRoadmapSelection[]};

export default function LearningRoadmapEditor({card,owner,today,zone,ready,saving,onSave,onClose,initialSeed}:{
  card:ProjectCard;owner:string;today:string;zone:string;ready:boolean;saving:boolean;initialSeed?:ChatLearningRoadmapSeed;
  onSave:(review:LearningRoadmapReview)=>Promise<{ok:boolean;error?:string}>;
  onClose:()=>void;
}){
 const styles=usePaletteStyles(base),art=usePaletteStyles(buttons);
 const [text,setText]=useState(()=>initialSeed?.text??''),[review,setReview]=useState<DraftReview|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[chain,setChain]=useState(false),[notice,setNotice]=useState(''),[pending,setPending]=useState(false);
 const [examplesOpen,setExamplesOpen]=useState(false),[example,setExample]=useState<TeachingPreparationId|null>(isTeachingPreparationId(initialSeed?.template)?initialSeed.template:null),[replace,setReplace]=useState<{id:TeachingPreparationId;original:string}|null>(null);
 const [editing,setEditing]=useState<{id:string;input:LearningRoadmapRowEdit}|null>(null),[rowNotice,setRowNotice]=useState('');
 const cachedReview=useRef<{review:DraftReview;selected:string[];chain:boolean;text:string}|null>(null);
 const lock=useRef(false),disabled=saving||pending||!ready||!!card.completed;
 const seedStale=!!initialSeed&&(!ready||!verifyChatLearningRoadmapSeed(initialSeed,owner,today,zone,[card]));
 const stale=seedStale||!!review&&(!ready||review.owner!==owner||review.day!==today||review.zone!==zone||JSON.stringify(review.original)!==JSON.stringify(card));
 const rows=review?.rows.filter(row=>selected.includes(row.id))??[];
 function loadExample(id:TeachingPreparationId){
  if(disabled||stale)return;
  cachedReview.current=null;setText(teachingPreparationTemplates[id].text);setExample(id);
  setExamplesOpen(false);setReplace(null);setNotice('');
 }
 function chooseExample(id:TeachingPreparationId){
  if(disabled||stale||replace)return;
  if(text.trim()&&text!==teachingPreparationTemplates[id].text){setReplace({id,original:text});return;}
  loadExample(id);
 }
 function preview(){
  if(disabled||stale||replace)return;
  const cached=cachedReview.current;
  if(cached&&cached.text===text){
   if(cached.review.owner!==owner||cached.review.day!==today||cached.review.zone!==zone||JSON.stringify(cached.review.original)!==JSON.stringify(card)){setNotice('The saved path or profile calendar changed. Close this review and start again.');return;}
   Keyboard.dismiss();setReview(cached.review);setSelected(cached.selected);setChain(cached.chain);cachedReview.current=null;setNotice('');return;
  }
  const result=parseLearningRoadmap(text);
  if('error'in result){setNotice(result.error);return;}
  const prepared=result.rows.map(row=>({...row,id:Crypto.randomUUID()}));
  Keyboard.dismiss();cachedReview.current=null;setReview({original:initialSeed?.original??card,owner:initialSeed?.owner??owner,day:initialSeed?.day??today,zone:initialSeed?.zone??zone,rows:prepared});setSelected(prepared.map(row=>row.id));setChain(false);setNotice('');
 }
 function editRow(row:LearningRoadmapSelection){
  if(disabled||stale||editing)return;
  setEditing({id:row.id,input:{kind:row.kind,title:row.title,minutes:row.minutes===null?'':String(row.minutes),targetDate:row.targetDate??''}});setRowNotice('');setNotice('');
 }
 function patchRow(patch:Partial<LearningRoadmapRowEdit>){setEditing(value=>value?{...value,input:{...value.input,...patch}}:null);setRowNotice('');}
 function applyRow(){
  if(!review||!editing||disabled||stale)return;
  const result=reviseLearningRoadmapRow(review.original,review.rows,editing.id,editing.input);
  if('error'in result){setRowNotice(result.error);return;}
  setReview({...review,rows:result.rows});setText(result.text);setEditing(null);setRowNotice('');Keyboard.dismiss();
 }
 function backToText(){
  if(!review||editing)return;
  cachedReview.current={review,selected:[...selected],chain,text};setReview(null);setNotice('');
 }
 async function save(){
  if(!review||disabled||stale||editing||!rows.length||lock.current)return;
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
         const open=editing?.id===row.id,locked=disabled||!!editing;
         return <View key={row.id} style={[styles.rowCard,checked&&styles.rowSelected]}>
          <View style={styles.optionRow}>
           <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include '+row.title} accessibilityState={{checked,disabled:locked}} aria-checked={checked} disabled={locked}
            onPress={()=>{setSelected(old=>old.includes(row.id)?old.filter(id=>id!==row.id):[...old,row.id]);setNotice('');}}
            style={({pressed})=>[styles.rowCheck,pressed&&styles.pressed]}>
            <Text style={styles.title}>{checked?'✓ ':''}{row.title}</Text>
            <Text style={styles.copy}>{learningKindLabels[row.kind]} · {row.minutes===null?'No estimate':row.minutes+' min'}{row.targetDate?' · Target '+formatProjectDate(row.targetDate):''}</Text>
            {previous&&<Text style={styles.copy}>Requires {previous.title}</Text>}
           </Pressable>
           <Pressable accessibilityRole="button" accessibilityLabel={'Edit reviewed step: '+row.title} accessibilityState={{disabled:locked}} disabled={locked}
            onPress={()=>editRow(row)} style={({pressed})=>[styles.rowEdit,locked&&styles.disabled,pressed&&styles.pressed]}><Text style={styles.rowEditText}>{open?'Editing':'Edit'}</Text></Pressable>
          </View>
          {open&&editing&&<View style={styles.rowEditor} testID="roadmap-row-editor">
           <Text accessibilityRole="header" style={styles.title}>Edit this step</Text>
           <Text style={styles.copy}>Only this unsaved step changes. Your selection and order stay the same.</Text>
           <View style={styles.kindRow} accessibilityRole="radiogroup" accessibilityLabel="Reviewed step type">{(Object.keys(learningKindLabels) as LearningKind[]).map(kind=><Pressable key={kind} accessibilityRole="radio" accessibilityLabel={'Reviewed step type '+learningKindLabels[kind]} accessibilityState={{checked:editing.input.kind===kind,disabled}} aria-checked={editing.input.kind===kind} disabled={disabled} onPress={()=>patchRow({kind})} style={[styles.kind,editing.input.kind===kind&&styles.kindSelected]}><Text style={[styles.kindLabel,editing.input.kind===kind&&styles.kindSelectedLabel]}>{learningKindLabels[kind]}</Text></Pressable>)}</View>
           <Text style={styles.fieldLabel}>Step name</Text><TextInput accessibilityLabel="Reviewed step name" value={editing.input.title} onChangeText={title=>patchRow({title})} maxLength={100} editable={!disabled} style={styles.field}/>
           <Text style={styles.fieldLabel}>Estimated minutes (optional)</Text><TextInput accessibilityLabel="Reviewed step minutes" value={editing.input.minutes} onChangeText={minutes=>patchRow({minutes})} maxLength={3} keyboardType="number-pad" editable={!disabled} placeholder="Not set" placeholderTextColor={blue.secondary} style={styles.field}/>
           <Text style={styles.fieldLabel}>Target date (optional)</Text><TextInput accessibilityLabel="Reviewed step target date" value={editing.input.targetDate} onChangeText={targetDate=>patchRow({targetDate})} maxLength={10} editable={!disabled} placeholder="YYYY-MM-DD" placeholderTextColor={blue.secondary} style={styles.field}/>
           {!!rowNotice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{rowNotice}</Text>}
           {action('Apply step edit',applyRow,disabled,true)}
           {action('Cancel step edit',()=>{setEditing(null);setRowNotice('');Keyboard.dismiss();},disabled)}
          </View>}
         </View>;
       })}
     {!stale&&<Pressable accessibilityRole="checkbox" accessibilityLabel="Require each selected step in order" accessibilityState={{checked:chain,disabled:disabled||!!editing}} aria-checked={chain}
       disabled={disabled||!!editing} onPress={()=>{setChain(value=>!value);setNotice('');}} style={[styles.option,chain&&styles.selected]}>
       <Text style={styles.title}>{chain?'✓ ':''}Require each selected step in order</Text>
       <Text style={styles.copy}>{chain?'Each step after the first waits for the previous selected step.':'Off: steps are independent. Add other prerequisites later if you want.'}</Text>
     </Pressable>}
     {action('Save selected learning steps',()=>void save(),disabled||stale||!!editing||!rows.length,true)}
     {action('Back to roadmap text',backToText,disabled||!!editing)}
   </>}
   {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text>}
   {action('Cancel learning roadmap',onClose,saving||pending)}
 </View>;
}
const base=StyleSheet.create({
 panel:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:9,backgroundColor:'#eee8f7',padding:10,gap:8},
 title:{fontSize:15,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 input:{minHeight:104,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,padding:10,textAlignVertical:'top',color:blue.ink,backgroundColor:'#fffbf0'},
 rowCard:{borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,backgroundColor:blue.paper},
 rowSelected:{borderColor:semantic.care.ink,borderWidth:2,backgroundColor:semantic.care.surface},
 optionRow:{flexDirection:'row',alignItems:'center',gap:4,padding:5},rowCheck:{flex:1,minWidth:0,minHeight:44,padding:4,gap:4,justifyContent:'center'},
 rowEdit:{...buttons.tile,minHeight:44,minWidth:46,paddingHorizontal:6,justifyContent:'center',alignItems:'center',backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderBottomColor:semantic.plan.ink},
 rowEditText:{fontSize:12,fontWeight:'800',color:semantic.plan.ink},pressed:{opacity:.8},
 rowEditor:{margin:6,padding:8,gap:7,borderWidth:1,borderRadius:8,borderColor:semantic.plan.border,backgroundColor:semantic.plan.surface},
 kindRow:{flexDirection:'row',flexWrap:'wrap',gap:5},kind:{...buttons.tile,minHeight:44,flexBasis:'29%',flexGrow:1,alignItems:'center',justifyContent:'center',backgroundColor:blue.paper,borderColor:blue.paperBorder,borderBottomColor:blue.secondary},
 kindSelected:{backgroundColor:semantic.care.surface,borderColor:semantic.care.ink,borderBottomColor:semantic.care.ink},kindLabel:{fontSize:12,fontWeight:'700',color:blue.ink},kindSelectedLabel:{fontWeight:'800',color:semantic.care.ink},
 field:{minHeight:44,paddingHorizontal:9,borderWidth:1,borderRadius:6,borderColor:blue.paperBorder,backgroundColor:blue.paper,color:blue.ink},fieldLabel:{fontSize:12,fontWeight:'800',color:blue.ink},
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
