import {useEffect,useRef,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import * as Crypto from 'expo-crypto';
import {formatProjectDate,ISO_WEEKDAYS,WEEKDAY_LABELS,protectedLabels,protectedOccurrence,routineDaysLabel,profileDayKey,reviewProtectedBatch,type ChatProtectedTimeDraft,type ProtectedBatchItem,type ProtectedBatchSeed,type ProtectedTime} from '@foundation/core';
import type {useProtectedTime} from '../lib/useProtectedTime';
import BlueHourHeader from './BlueHourHeader';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons} from '../theme/blueHourButtons';
import {visualSemantics as tone} from '../theme/visualSemantics';

export default function ProtectedBatchReview({seed,owner,today,zone,plan,ready,onBack}:{seed:ProtectedBatchSeed;owner:string;today:string;zone:string;plan:ReturnType<typeof useProtectedTime>;ready:boolean;onBack:()=>void}){
 const s=usePaletteStyles(styles),art=usePaletteStyles(blueHourButtons);
 const [items,setItems]=useState<ProtectedBatchItem[]>(()=>seed.drafts.map(draft=>({id:Crypto.randomUUID(),selected:true,draft})));
 const [open,setOpen]=useState<string|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[saved,setSaved]=useState<ProtectedTime[]|null>(null);
 const [leave,setLeave]=useState(false),locked=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const live=useRef({owner,today,zone,ready,rows:plan.rows});live.current={owner,today,zone,ready,rows:plan.rows};
 const exact=()=>mounted.current&&live.current.ready&&live.current.owner===seed.owner&&live.current.today===seed.reviewedDay&&live.current.zone===seed.zone&&live.current.rows===seed.rows&&profileDayKey(new Date(),seed.zone)===seed.reviewedDay;
 const preview=reviewProtectedBatch(items,seed.rows,seed.reviewedDay,seed.zone);
 const count=items.filter(row=>row.selected).length;
 const update=(id:string,change:Partial<ChatProtectedTimeDraft>)=>{setItems(prev=>prev.map(item=>item.id===id?{...item,draft:{...item.draft,...change}}:item));setError('');};
 const save=async()=>{
  if(locked.current||saved)return;
  if(!exact()){setError('Your saved windows or profile changed. Return to chat and open a fresh review.');return;}
  if('error'in preview){setError(preview.error);return;}
  locked.current=true;setBusy(true);setError('');
  try{
   if(!await plan.verifyCurrent(seed.rows)||!exact()){setError('Your saved windows changed. Nothing was added. Open a fresh review.');return;}
   let committed:ProtectedTime[]|null=null;
   const ok=await plan.write(rows=>{
    if(rows!==seed.rows)return rows;
    const final=reviewProtectedBatch(items,rows,seed.reviewedDay,seed.zone);
    if('error'in final)return rows;
    committed=final.entries;return [...rows,...final.entries];
   },exact);
   if(!mounted.current)return;
   if(ok&&committed){setSaved(committed);setOpen(null);}
   else setError('Could not confirm the save. Check your saved windows before trying again. Nothing else was changed.');
  }finally{locked.current=false;if(mounted.current)setBusy(false);}
 };
 const back=()=>saved?onBack():setLeave(true);
 const button=(label:string,action:()=>void,primary=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} style={({pressed})=>[primary?s.primary:s.button,disabled&&s.disabled,pressed&&art.pressed]} onPress={action}><Text style={s.buttonLabel}>{label}</Text></Pressable>;
 const endText=(draft:ChatProtectedTimeDraft)=>{
  const entry:ProtectedTime={id:'preview',title:draft.title.trim(),kind:draft.kind,day:draft.day.trim(),time:draft.time.trim(),minutes:Number(draft.minutes),days:draft.days};
  // Validate arbitrary edited inputs before formatting a date or clock.
  const checked=reviewProtectedBatch([{id:entry.id,draft,selected:true}],[],seed.reviewedDay,seed.zone);
  if('error'in checked)return 'Schedule needs review';
  const when=protectedOccurrence(checked.entries[0],seed.zone);
  if(!when)return 'Clock needs review';
  const end=new Date(when.endsAt),clock=new Intl.DateTimeFormat('en-GB',{timeZone:seed.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(end);
  const later=profileDayKey(end,seed.zone)!==when.date;
  return draft.time+' – '+clock+(later?' (+1 day)':'')+' · '+draft.minutes+' min';
 };
 const field=(label:string,value:string,onChange:(v:string)=>void,maxLength:number,number=false)=><View style={s.field}><Text style={s.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} editable={!busy} value={value} onChangeText={onChange} maxLength={maxLength} keyboardType={number?'number-pad':'default'} style={s.input}/></View>;
 return <View style={s.root} testID="protected-batch-review">
  <BlueHourHeader title="Protected time" back={{label:'Chat',onPress:back,disabled:busy}}/>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
   <View style={[s.hero,saved&&s.savedHero]}><Text style={s.eyebrow}>{saved?'SAVED ON THIS DEVICE':'X · YOUR FIXED COMMITMENTS'}</Text>
    <Text accessibilityRole="header" style={s.heading}>{saved?'Time reserved':'Review your schedule'}</Text>
    <Text style={s.copy}>{saved?saved.length+' windows saved. They’ll appear in Agenda and protect that time from suggestions.':count+' of '+items.length+' selected · '+seed.zone}</Text>
    <Text style={s.copy}>{saved?'No tasks, alerts or rewards were created.':'Check the times and choose what to keep. No tasks, alerts or rewards; overlapping commitments stay as written.'}</Text>
   </View>
   {saved?saved.map(row=><View key={row.id} style={s.card}><Text style={s.name}>{row.title}</Text><Text style={s.copy}>{endText({...row,minutes:String(row.minutes),reminderEnabled:false,reviewedDay:seed.reviewedDay,zone:seed.zone})} · {formatProjectDate(row.day)}</Text><Text style={s.small}>{row.days?routineDaysLabel(row.days):'One time'}</Text>{row.repeatUntil&&<Text style={s.small}>Until {formatProjectDate(row.repeatUntil)}</Text>}</View>):items.map((item,i)=>{
    const d=item.draft,expanded=open===item.id,care=['meal','rest','sleep','hydration'].includes(d.kind);
    return <View key={item.id} style={[s.card,!item.selected&&s.unselected]} testID={'protected-batch-row-'+i}>
     <View style={s.cardHead}><Text style={[s.tag,care&&s.careTag]}>{protectedLabels[d.kind]}</Text>
     <Pressable accessibilityRole="button" accessibilityLabel={(expanded?'Close':'Edit')+' window '+(i+1)} accessibilityState={{expanded,disabled:busy}} disabled={busy} onPress={()=>setOpen(expanded?null:item.id)} style={s.edit}><Text style={s.editLabel}>{expanded?'Done editing':'Edit'} {expanded?'−':'+'}</Text></Pressable></View>
     <Pressable accessibilityRole="checkbox" accessibilityLabel={'Include window '+(i+1)+': '+d.title} accessibilityState={{checked:item.selected,disabled:busy}} aria-checked={item.selected} disabled={busy} onPress={()=>{setItems(prev=>prev.map(row=>row.id===item.id?{...row,selected:!row.selected}:row));setError('');}} style={s.select}>
      <View style={[s.check,item.selected&&s.checked]}><Text style={s.tick}>{item.selected?'✓':''}</Text></View><View style={s.field}><Text style={s.name}>{d.title||'Untitled'}</Text><Text style={s.copy}>{endText(d)}</Text><Text style={s.small}>{formatProjectDate(d.day)} · {d.days?.length?routineDaysLabel(d.days):d.days?'Choose days':'One time'}</Text>{d.repeatUntil&&<Text style={s.small}>Until {formatProjectDate(d.repeatUntil)}</Text>}</View>
     </Pressable>
     {expanded&&<View style={s.editor}>
      {field('Name '+(i+1),d.title,v=>update(item.id,{title:v}),80)}
      {field('Start date '+(i+1),d.day,v=>update(item.id,{day:v}),10)}
      <View style={s.fields}>{field('Start time '+(i+1),d.time,v=>update(item.id,{time:v}),5)}{field('Minutes '+(i+1),d.minutes,v=>update(item.id,{minutes:v}),4,true)}</View>
      {d.kind==='exam'?<Text style={s.small}>One fixed exam sitting · no recurring time or card change</Text>:<><Text style={s.fieldLabel}>Repeat</Text><View style={s.options}>{[{label:'One time',days:undefined},{label:'Weekdays',days:[1,2,3,4,5]},{label:'Every day',days:[...ISO_WEEKDAYS]},{label:'Custom',days:[]}].map(choice=>{
       const active=choice.label==='Custom'?d.days!==undefined&&d.days.join(',')!=='1,2,3,4,5'&&d.days.length!==7:JSON.stringify(d.days)===JSON.stringify(choice.days);
       return <Pressable key={choice.label} accessibilityRole="radio" accessibilityLabel={choice.label+' window '+(i+1)} accessibilityState={{checked:active}} aria-checked={active} disabled={busy} onPress={()=>update(item.id,{days:choice.days,...(choice.days===undefined?{repeatUntil:undefined}:{})})} style={[s.choice,active&&s.chosen]}><Text style={s.choiceText}>{active?'✓ ':''}{choice.label}</Text></Pressable>;
      })}</View>
      {d.days!==undefined&&<View style={s.options}>{ISO_WEEKDAYS.map(day=><Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={WEEKDAY_LABELS[day-1]+' window '+(i+1)} accessibilityState={{checked:d.days!.includes(day)}} aria-checked={d.days!.includes(day)} disabled={busy} onPress={()=>update(item.id,{days:d.days!.includes(day)?d.days!.filter(x=>x!==day):[...d.days!,day].sort((a,b)=>a-b)})} style={[s.choice,d.days!.includes(day)&&s.chosen]}><Text style={s.choiceText}>{WEEKDAY_LABELS[day-1].slice(0,3)}</Text></Pressable>)}</View>}
      {d.days!==undefined&&<View style={s.field}>{field('Last repeat date '+(i+1),d.repeatUntil??'',v=>update(item.id,{repeatUntil:v}),10)}<Text style={s.small}>Optional · YYYY-MM-DD. Blank means no end date.</Text></View>}
     </>}
     </View>}
    </View>;
   })}
   {!saved&&(!exact()||plan.error)&&<Text accessibilityRole="alert" style={s.warning}>Your saved schedule changed or is unavailable. Return to chat and reopen the review.</Text>}
   {!!error&&<Text accessibilityRole="alert" style={s.warning}>{error}</Text>}
   {leave&&!saved&&<View style={s.card}><Text style={s.name}>Discard these unsaved windows?</Text>{button('Keep reviewing',()=>setLeave(false))}{button('Discard and return to chat',onBack)}</View>}
  </ScrollView>
  <View style={s.dock} testID="protected-batch-actions">{saved?button('Return to X',onBack,true):<>{button(busy?'Saving…':'Save '+count+' selected '+(count===1?'window':'windows'),()=>void save(),true,busy||!count||!exact()||leave)}{button('Cancel review',onBack,false,busy)}</>}</View>
 </View>;
}

const styles=StyleSheet.create({
 root:{flex:1,backgroundColor:'#fff8e9'},content:{padding:14,gap:12,paddingBottom:20},hero:{padding:14,gap:5,borderRadius:10,borderWidth:1,borderColor:tone.plan.border,backgroundColor:tone.plan.surface},savedHero:{borderColor:tone.care.border,backgroundColor:tone.care.surface},eyebrow:{color:blue.secondary,fontSize:11,fontWeight:'800',letterSpacing:.8},heading:{fontSize:23,lineHeight:29,color:blue.ink,fontWeight:'800'},copy:{color:blue.ink,fontSize:13,lineHeight:19},small:{fontSize:12,lineHeight:18,color:blue.secondary},
 card:{padding:10,gap:4,borderRadius:9,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},unselected:{backgroundColor:'#f7f1e4'},cardHead:{flexDirection:'row',gap:8,alignItems:'center',justifyContent:'space-between'},tag:{maxWidth:'70%',fontSize:11,fontWeight:'800',color:tone.plan.ink,backgroundColor:tone.plan.surface,padding:5,borderRadius:4},careTag:{color:tone.care.ink,backgroundColor:tone.care.surface},select:{flexDirection:'row',gap:10,minHeight:44,alignItems:'center'},check:{width:23,height:23,borderWidth:1,borderColor:blue.violet,borderRadius:4,backgroundColor:'#fff8e9',alignItems:'center',justifyContent:'center'},checked:{backgroundColor:tone.care.ink,borderColor:tone.care.ink},tick:{color:'#fff8e9',fontSize:17,lineHeight:20,fontWeight:'800'},name:{fontSize:17,lineHeight:22,fontWeight:'800',color:blue.ink},edit:{minHeight:44,minWidth:44,paddingHorizontal:7,justifyContent:'center',alignItems:'center'},editLabel:{fontSize:14,fontWeight:'800',color:blue.violet},editor:{gap:8,paddingTop:8,borderTopWidth:1,borderTopColor:blue.paperBorder},field:{flex:1,minWidth:0,gap:3},fieldLabel:{fontWeight:'700',fontSize:12,color:blue.secondary},input:{minHeight:44,borderWidth:1,borderColor:blue.paperBorder,borderRadius:5,padding:9,backgroundColor:'#fff8e9',color:blue.ink,fontSize:15},fields:{flexDirection:'row',gap:8},options:{flexDirection:'row',flexWrap:'wrap',gap:5},choice:{minWidth:44,minHeight:44,padding:7,borderWidth:1,borderColor:blue.paperBorder,borderRadius:4,justifyContent:'center',alignItems:'center',backgroundColor:'#fff8e9'},chosen:{backgroundColor:tone.plan.surface,borderColor:tone.plan.ink},choiceText:{fontSize:12,color:blue.ink,fontWeight:'700'},warning:{color:blue.ember,fontSize:14,lineHeight:20,fontWeight:'700'},dock:{padding:10,gap:6,borderTopWidth:1,borderTopColor:blue.paperBorder,backgroundColor:blue.paper},primary:{...blueHourButtons.primary,alignItems:'center',justifyContent:'center',minHeight:46,padding:8},button:{...blueHourButtons.tile,minHeight:44,padding:8,alignItems:'center',justifyContent:'center'},buttonLabel:{...blueHourButtons.label,fontSize:14},disabled:{opacity:.55},
});
