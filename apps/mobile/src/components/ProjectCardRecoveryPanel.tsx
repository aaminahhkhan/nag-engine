import {useEffect,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate} from '@foundation/core';
import type {useProjectCards} from '../lib/useProjectCards';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

type Props={projects:ReturnType<typeof useProjectCards>};
const pageSize=8;
export default function ProjectCardRecoveryPanel({projects}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [reviewing,setReviewing]=useState(false),[page,setPage]=useState(0),[copyOpen,setCopyOpen]=useState(false),[confirmRemove,setConfirmRemove]=useState(false);
 const {recovery,retainedCopy,recoveryNotice,saving}=projects;
 const latest=useRef({owner:projects.ownerId,recovery,retainedCopy});latest.current={owner:projects.ownerId,recovery,retainedCopy};
 const live=useRef(false);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 useEffect(()=>{setReviewing(false);setPage(0);},[recovery,projects.ownerId]);
 useEffect(()=>{setConfirmRemove(false);if(!retainedCopy)setCopyOpen(false);},[retainedCopy,projects.ownerId]);
 const action=(label:string,press:()=>void,primary=false,danger=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled:saving||disabled}} disabled={saving||disabled}
  style={[buttons.tile,styles.action,primary&&buttons.primary,danger&&styles.danger,(saving||disabled)&&styles.disabled]} onPress={press}><Text style={danger?styles.dangerText:buttons.label}>{label}</Text></Pressable>;
 const recover=()=>{
  const selected=recovery,owner=projects.ownerId;if(!selected||!reviewing)return;
  void projects.recoverReadableCards(selected,()=>live.current&&latest.current.owner===owner&&latest.current.recovery===selected);
 };
 const remove=()=>{
  const selected=retainedCopy,owner=projects.ownerId;if(!selected||!confirmRemove)return;
  void projects.removeRetainedCopy(selected,()=>live.current&&latest.current.owner===owner&&latest.current.retainedCopy===selected);
 };
 const pages=Math.max(1,Math.ceil((recovery?.cards.length??0)/pageSize));
 return <View testID="project-card-recovery" style={styles.root}>
  {recovery&&<View style={styles.recovery}>
    <View style={styles.headingRow}><QuestArtBadge id="cards" tone={semantic.pending} inset/><View style={styles.headingBody}><Text accessibilityRole="header" style={styles.title}>{reviewing?'Review readable cards':'Some cards need recovery'}</Text>
     <Text style={styles.detail}>{recovery.cards.length} of {recovery.total} cards are readable.</Text></View></View>
    {!reviewing?<><Text style={styles.copy}>One or more records could not be verified. Your entire original library is still on this device. X will not use an incomplete library for planning.</Text>
     {action('Review readable cards',()=>{setPage(0);setReviewing(true);},true)}
     {action('Reload saved cards',projects.retryLoad)}
    </>:<>
     <Text style={styles.copy}>These verified cards will return to your library with their saved dates, plans and history. No new task or reward is created. Existing reminder settings stay as saved.</Text>
     {recovery.cards.slice(page*pageSize,(page+1)*pageSize).map(card=><View style={styles.cardRow} key={card.id}><Text style={styles.cardTitle}>{card.title}</Text>
       <Text style={styles.detail}>{card.kind==='exam'?'Exam':'Project'} · {card.dueDate?formatProjectDate(card.dueDate):'No deadline'}{card.archived?' · Archived':card.completed?' · Completed':''}</Text>
       <Text style={styles.detail}>{card.progress.length} progress notes · {card.studyPlan?.sessions.length??0} study blocks · {card.revisionQuestions?.length??0} recall cards</Text>
     </View>)}
     {pages>1&&<View style={styles.pageRow}>{action('Previous readable cards',()=>setPage(v=>v-1),false,false,page===0)}<Text style={styles.detail}>{page+1}/{pages}</Text>{action('Next readable cards',()=>setPage(v=>v+1),false,false,page===pages-1)}</View>}
     <View style={styles.warning}><Text style={styles.warningTitle}>{recovery.rejected.length} unverified {recovery.rejected.length===1?'record':'records'}</Text>
       <Text style={styles.warningCopy}>Unreadable records: {recovery.rejected.filter(row=>row.reason==='invalid').length}. Duplicate identities: {recovery.rejected.filter(row=>row.reason==='duplicate').length}. These will stay in an exact preserved original, outside the active library. LifeQuest does not guess which duplicate is right.</Text>
       <Text style={styles.warningCopy}>You can export the original from Settings → Your data & privacy → Plans and notes on this device.</Text>
     </View>
     {action('Recover '+recovery.cards.length+' readable '+(recovery.cards.length===1?'card':'cards'),recover,true)}
     {action('Cancel recovery',()=>{setReviewing(false);setPage(0);})}
    </>}
  </View>}
  {!!retainedCopy&&<View style={styles.retained} testID="project-card-retained-original">
   <Pressable accessibilityRole="button" accessibilityLabel="Manage preserved original" accessibilityState={{expanded:copyOpen,disabled:saving}} aria-expanded={copyOpen} disabled={saving} style={styles.manage} onPress={()=>{setCopyOpen(v=>!v);setConfirmRemove(false);}}>
    <View style={styles.headingBody}><Text style={styles.retainedTitle}>Preserved original library</Text><Text style={styles.retainedCopy}>Private · on this device only</Text></View><Text accessible={false} style={styles.retainedTitle}>{copyOpen?'−':'+'}</Text>
   </Pressable>
   {copyOpen&&<>
    <Text style={styles.retainedCopy}>The original saved bytes are still here, including unreadable records. To keep a separate copy, export Plans and notes from Your data & privacy in Settings. It is not uploaded.</Text>
    {confirmRemove?<View style={styles.warning}><Text style={styles.warningTitle}>Remove the preserved original?</Text><Text style={styles.warningCopy}>This cannot be undone. It will not change your current card library. Save an export first if you need this copy.</Text>
     {action('Remove preserved original permanently',remove,false,true)}
     {action('Keep original',()=>setConfirmRemove(false))}
    </View>:action('Review removal of original',()=>setConfirmRemove(true),false,true)}
   </>}
  </View>}
  {!!recoveryNotice&&<Text accessibilityLiveRegion="polite" testID="project-card-recovery-notice" style={styles.notice}>{recoveryNotice}</Text>}
 </View>;
}
const base=StyleSheet.create({
 root:{gap:9},recovery:{backgroundColor:blue.paper,borderColor:blue.paperBorder,borderWidth:1,borderRadius:11,padding:11,gap:10},
 headingRow:{flexDirection:'row',alignItems:'center',gap:8},headingBody:{flex:1,minWidth:0,gap:3},
 title:{fontSize:18,fontWeight:'800',color:blue.ink},detail:{fontSize:13,lineHeight:18,color:blue.secondary},
 copy:{fontSize:14,lineHeight:21,color:blue.ink},cardRow:{backgroundColor:semantic.plan.surface,borderColor:semantic.plan.border,borderWidth:1,borderRadius:7,padding:9,gap:4},cardTitle:{color:semantic.plan.ink,fontSize:15,fontWeight:'800'},
 warning:{backgroundColor:semantic.pending.surface,borderColor:semantic.pending.border,borderWidth:1,borderRadius:7,padding:10,gap:7},warningTitle:{color:semantic.pending.ink,fontSize:15,fontWeight:'800'},warningCopy:{color:semantic.pending.ink,fontSize:13,lineHeight:19},
 retained:{backgroundColor:semantic.care.surface,borderColor:semantic.care.border,borderWidth:1,borderRadius:8,padding:9,gap:8},manage:{minHeight:44,flexDirection:'row',alignItems:'center',gap:6},
 retainedTitle:{fontSize:15,fontWeight:'800',color:semantic.care.ink},retainedCopy:{fontSize:13,lineHeight:19,color:semantic.care.ink},
 action:{minHeight:44,padding:8,justifyContent:'center',alignItems:'center'},danger:{backgroundColor:semantic.deadline.surface,borderColor:semantic.deadline.border},dangerText:{fontSize:13,fontWeight:'800',color:semantic.deadline.ink,textAlign:'center'},disabled:{opacity:.55},
 pageRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},notice:{fontSize:14,lineHeight:20,color:blue.ink,backgroundColor:semantic.care.surface,borderRadius:7,padding:8}
});
