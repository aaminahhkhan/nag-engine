import {useMemo,useState} from 'react';
import {Keyboard,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {relatedAgendaConflicts,profileDayKey,type AgendaConflictReview,type ConflictParticipant} from '@foundation/core';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const pageSize=6;
const clock=(iso:string,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(iso));
const range=(from:string,to:string,day:string,zone:string)=>clock(from,zone)+' – '+clock(to,zone)+(profileDayKey(new Date(to),zone)!==day?' next day':'');
const label=(source:ConflictParticipant['source'])=>source==='task'?'Task':source==='routine'?'Routine':source==='study'?'Study':source==='private'?'Private reminder':'Protected time';
const compare=(a:{title:string;id:string},b:{title:string;id:string})=>a.title.localeCompare(b.title)||a.id.localeCompare(b.id);
function matches(title:string,q:string){return title.toLocaleLowerCase().includes(q.trim().toLocaleLowerCase());}

/** Shared, explicitly browsed remainder of dense day/week reviews.
 * The parent owns scope, staleness and refresh; remount for every new snapshot. */
export default function CompleteClashDetails({review,mode}:{review:AgendaConflictReview;mode:'pairs'|'missing'}){
 const styles=usePaletteStyles(layout),buttons=usePaletteStyles(art);
 const [opened,setOpened]=useState(mode==='pairs');
 const [query,setQuery]=useState(''),[page,setPage]=useState(0),[selected,setSelected]=useState<string|null>(null),[relatedPage,setRelatedPage]=useState(0);
 const participants=useMemo(()=>review.participants.filter(p=>matches(p.title,query)).sort(compare),[review,query]);
 const missing=useMemo(()=>review.needsDetails.filter(p=>matches(p.title,query)).sort(compare),[review,query]);
 const chosen=review.participants.find(p=>p.id===selected);
 const related=useMemo(()=>selected?relatedAgendaConflicts(review,selected):[],[review,selected]);
 const list=mode==='pairs'?participants:missing,total=list.length;
 const action=(title:string,run:()=>void,disabled=false,display=title)=><Pressable accessibilityLabel={title} accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={run} style={({pressed})=>[buttons.tile,styles.action,disabled&&styles.disabled,pressed&&buttons.pressed]}><Text style={buttons.label}>{display}</Text></Pressable>;
 const pager=(name:string,n:number,index:number,update:(n:number)=>void)=>n>pageSize?<View style={styles.pager}>
  {action('Previous '+name,()=>update(index-1),index===0,'Previous')}
  <Text accessibilityLiveRegion="polite" style={styles.count}>{index*pageSize+1}–{Math.min(n,(index+1)*pageSize)} of {n}</Text>
  {action('Next '+name,()=>update(index+1),(index+1)*pageSize>=n,'Next')}
 </View>:null;
 return <View testID={'complete-clash-'+mode} style={[styles.panel,mode==='missing'&&styles.missing]}>
  {mode==='pairs'?<>
   <Text accessibilityRole="header" style={styles.heading}>{review.participants.length} commitments overlap</Text>
   <Text style={styles.copy}>Choose one saved commitment to see every overlap with it. The same pair may be found from either commitment.</Text>
  </>:<>
   <Text accessibilityRole="header" style={styles.heading}>Missing time or length · {review.needsDetails.length}</Text>
   <Text style={styles.copy}>These cannot be checked exactly. Other overlaps may exist.</Text>
  </>}
  {mode==='missing'&&action(opened?'Hide missing details':'Review missing details',()=>{Keyboard.dismiss();setOpened(v=>!v);})}
  {opened&&(chosen&&mode==='pairs'?<>
   {action('Back to conflicting commitments',()=>{setSelected(null);setRelatedPage(0);})}
   <View style={styles.selected}>
    <Text accessibilityRole="header" style={styles.heading}>{chosen.title}</Text>
    <Text style={styles.copy}>{label(chosen.source)} · {range(chosen.windowStartAt,chosen.windowEndAt,review.day,review.zone)}</Text>
    <Text style={styles.count}>{related.length} overlapping {related.length===1?'commitment':'commitments'}</Text>
   </View>
   {related.slice(relatedPage*pageSize,(relatedPage+1)*pageSize).map(pair=><View key={pair.second.id} style={styles.row} testID="complete-clash-related-row">
    <Text style={styles.overlap}>{range(pair.startAt,pair.endAt,review.day,review.zone)} · same time</Text>
    <Text style={styles.heading}>{pair.second.title}</Text><Text style={styles.copy}>{label(pair.second.source)}</Text>
   </View>)}
   {pager('related overlaps',related.length,relatedPage,setRelatedPage)}
  </>:<>
   <TextInput accessibilityLabel={mode==='pairs'?'Search conflicting commitments':'Search missing details'} placeholder="Search saved titles" placeholderTextColor={blue.secondary} value={query} onChangeText={value=>{setQuery(value);setPage(0);}} style={styles.input} maxLength={120}/>
   {query!==''&&action(mode==='pairs'?'Clear conflict search':'Clear missing search',()=>{setQuery('');setPage(0);})}
   {!total&&<Text style={styles.copy}>No matching saved titles.</Text>}
   {mode==='pairs'?participants.slice(page*pageSize,(page+1)*pageSize).map(item=>
    <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={'Inspect overlaps for '+item.title} onPress={()=>{Keyboard.dismiss();setSelected(item.id);setRelatedPage(0);}} style={({pressed})=>[styles.row,styles.selectRow,pressed&&buttons.pressed]} testID="complete-clash-participant">
      <View style={styles.grow}><Text style={styles.heading}>{item.title}</Text><Text style={styles.copy}>{label(item.source)} · {range(item.windowStartAt,item.windowEndAt,review.day,review.zone)}</Text><Text style={styles.overlap}>{item.overlapCount} overlapping {item.overlapCount===1?'commitment':'commitments'}</Text></View><Text style={styles.heading}>›</Text>
    </Pressable>):missing.slice(page*pageSize,(page+1)*pageSize).map(item=><View key={item.id} style={styles.row} testID="complete-clash-missing-row"><Text style={styles.heading}>{item.title}</Text></View>)}
   {pager(mode==='pairs'?'conflicting commitments':'missing details',total,page,setPage)}
  </>)}
 </View>;
}
const layout=StyleSheet.create({
 panel:{gap:8,backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border,borderWidth:1,borderRadius:10,padding:10},missing:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border},
 heading:{fontSize:14,lineHeight:19,color:blue.ink,fontWeight:'800'},copy:{fontSize:13,lineHeight:19,color:blue.secondary},
 overlap:{color:semantic.deadline.ink,fontSize:13,lineHeight:18,fontWeight:'800'},count:{fontSize:13,lineHeight:18,color:blue.ink,fontWeight:'800',textAlign:'center'},
 input:{minHeight:44,backgroundColor:blue.paper,color:blue.ink,borderColor:blue.paperBorder,borderWidth:1,borderRadius:8,paddingHorizontal:10,fontSize:14},
 selected:{padding:10,borderRadius:8,backgroundColor:semantic.plan.surface,gap:4},row:{padding:9,borderRadius:8,backgroundColor:blue.paper,gap:4,borderColor:blue.paperBorder,borderWidth:1},
 selectRow:{minHeight:44,flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,gap:3},pager:{gap:6,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},action:{minHeight:44,justifyContent:'center',paddingVertical:8,paddingHorizontal:10},disabled:{opacity:.5},
});
