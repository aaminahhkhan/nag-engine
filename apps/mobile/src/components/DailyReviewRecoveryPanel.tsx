import {useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {formatProjectDate,type DailyReviewRecoveryReview} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as art} from '../theme/blueHourButtons';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import QuestArtBadge from './QuestArtBadge';

type Props={recovery:DailyReviewRecoveryReview|null;original:boolean;backupReady:boolean;unreadable:boolean;saving:boolean;notice:string;
 onRecover:(review:DailyReviewRecoveryReview)=>void;onRemoveOriginal:()=>void;onReload:()=>void;};
const perPage=6;
export default function DailyReviewRecoveryPanel({recovery,original,backupReady,unreadable,saving,notice,onRecover,onRemoveOriginal,onReload}:Props){
 const styles=usePaletteStyles(base),buttons=usePaletteStyles(art);
 const [review,setReview]=useState(false),[page,setPage]=useState(0),[showOriginal,setShowOriginal]=useState(false),[confirmRemove,setConfirmRemove]=useState(false);
 useEffect(()=>{setReview(false);setPage(0);},[recovery]);
 useEffect(()=>{setConfirmRemove(false);if(!original)setShowOriginal(false);},[original,backupReady]);
 const action=(label:string,press:()=>void,primary=false,danger=false,disabled=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled:saving||disabled}} disabled={saving||disabled}
  onPress={press} style={({pressed})=>[buttons.tile,styles.action,primary&&buttons.primary,danger&&styles.danger,(saving||disabled)&&styles.disabled,pressed&&buttons.pressed]}><Text style={danger?styles.dangerText:buttons.label}>{label}</Text></Pressable>;
 const pages=Math.max(1,Math.ceil((recovery?.entries.length??0)/perPage));
 if(!unreadable&&!original&&backupReady&&!notice)return null;
 return <View testID="daily-review-recovery" style={styles.root}>
  {!backupReady&&<View style={styles.warning}><Text style={styles.warningTitle}>Original-copy status not verified</Text><Text style={styles.copy}>Reload before recovering or removing saved copies.</Text>{action('Reload saved check-ins',onReload)}</View>}
  {unreadable&&<View style={styles.paper}>
   <View style={styles.heading}><QuestArtBadge id="promises" tone={meaning.pending} inset/><View style={styles.headingBody}><Text accessibilityRole="header" style={styles.title}>{review?'Review readable check-ins':'Some check-ins need recovery'}</Text>
    <Text style={styles.copy}>{recovery?recovery.entries.length+' of '+recovery.total+' snapshots are readable.':'No safe partial recovery could be verified.'}</Text></View></View>
   {!review?<><Text style={styles.copy}>Your saved original was left untouched. X will not guess a missing note, energy level or progress result.</Text>
    {!!recovery&&action('Review readable check-ins',()=>{setReview(true);setPage(0);},true,false,!backupReady)}
    {backupReady&&action('Reload saved check-ins',onReload)}
    {!recovery&&<Text style={styles.copy}>You can export the original from Settings → Your data &amp; privacy → Plans and notes on this device.</Text>}
   </>:recovery&&<>
    <Text style={styles.copy}>Only these verified snapshots will return. Their original dates, text, focus and progress counts stay unchanged.</Text>
    {recovery.entries.slice(page*perPage,(page+1)*perPage).map(entry=><View key={entry.day+'/'+entry.stage} testID="readable-checkin-row" style={styles.entry}>
      <Text style={styles.entryTitle}>{formatProjectDate(entry.day)} · {entry.stage==='morning'?'Morning':'Evening'}</Text>
      <Text style={styles.copy}>{entry.timeZone?'Saved in '+entry.timeZone:'Original timezone not recorded'} · {entry.energy==='unspecified'?'Energy not recorded':entry.energy+' energy'}</Text>
      <Text style={styles.copy}>{entry.counts.done} done · {entry.counts.pending} left · {entry.counts.skipped} skipped · {entry.counts.studyDoneMinutes} min studied</Text>
      {!!entry.focusTitle&&<Text style={styles.copy}>Focus: {entry.focusTitle}</Text>}{!!entry.note&&<Text style={styles.note}>{entry.note}</Text>}
     </View>)}
    {pages>1&&<View style={styles.page}>{action('Previous readable check-ins',()=>setPage(v=>v-1),false,false,page===0)}<Text style={styles.copy}>{page+1}/{pages}</Text>{action('Next readable check-ins',()=>setPage(v=>v+1),false,false,page===pages-1)}</View>}
    <View style={styles.warning}><Text style={styles.warningTitle}>{recovery.rejected.length} unverified {recovery.rejected.length===1?'snapshot':'snapshots'}</Text><Text style={styles.copy}>Unreadable: {recovery.rejected.filter(r=>r.reason==='invalid').length}. Duplicate date/stage: {recovery.rejected.filter(r=>r.reason==='duplicate').length}. LifeQuest will preserve the entire original on this device, not guess which duplicate is right.</Text><Text style={styles.copy}>The original can be exported from Your data &amp; privacy. No task, study, reminder or reward changes.</Text></View>
    {action('Recover '+recovery.entries.length+' readable '+(recovery.entries.length===1?'check-in':'check-ins'),()=>onRecover(recovery),true,false,!backupReady)}
    {action('Cancel check-in recovery',()=>{setReview(false);setPage(0);})}
   </>}
  </View>}
  {original&&<View style={styles.original} testID="daily-review-preserved-original">
   <Pressable accessibilityRole="button" accessibilityLabel="Manage preserved check-in original" accessibilityState={{expanded:showOriginal,disabled:saving}} disabled={saving} onPress={()=>{setShowOriginal(v=>!v);setConfirmRemove(false);}} style={styles.heading}>
    <View style={styles.headingBody}><Text style={styles.originalTitle}>Preserved check-in original</Text><Text style={styles.originalCopy}>Private · on this device only</Text></View><Text accessible={false} style={styles.originalTitle}>{showOriginal?'−':'+'}</Text>
   </Pressable>
   {showOriginal&&<><Text style={styles.originalCopy}>The exact original includes unreadable snapshots and private notes. It is not uploaded. Export Plans and notes from Settings → Your data &amp; privacy if you want a separate copy.</Text>
    {confirmRemove?<View style={styles.warning}><Text style={styles.warningTitle}>Remove the preserved original?</Text><Text style={styles.copy}>This cannot be undone. Your active check-ins will not be changed.</Text>{action('Remove preserved check-in original permanently',onRemoveOriginal,false,true)}{action('Keep preserved check-in original',()=>setConfirmRemove(false))}</View>:action('Review removal of check-in original',()=>setConfirmRemove(true),false,true)}</>}
  </View>}
  {!!notice&&<View style={styles.paper}><Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text></View>}
 </View>;
}
const base=StyleSheet.create({
 root:{gap:9},paper:{padding:12,gap:8,borderWidth:1,borderColor:blue.paperBorder,borderRadius:11,backgroundColor:blue.paper},
 heading:{flexDirection:'row',alignItems:'center',gap:8,minHeight:44},headingBody:{flex:1,minWidth:0,gap:3},title:{fontSize:18,fontWeight:'800',color:blue.ink},copy:{fontSize:13,lineHeight:19,color:blue.ink},
 entry:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border,borderWidth:1,borderRadius:8,padding:9,gap:4},entryTitle:{fontSize:15,fontWeight:'800',color:meaning.plan.ink},note:{backgroundColor:blue.paper,borderRadius:6,padding:6,color:blue.ink,fontSize:13,lineHeight:19},
 warning:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border,borderWidth:1,borderRadius:8,padding:9,gap:6},warningTitle:{color:meaning.pending.ink,fontSize:15,fontWeight:'800'},
 original:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderWidth:1,borderRadius:9,padding:9,gap:7},originalTitle:{color:meaning.care.ink,fontSize:15,fontWeight:'800'},originalCopy:{color:meaning.care.ink,fontSize:13,lineHeight:19},
 action:{minHeight:44,justifyContent:'center',alignItems:'center',padding:8},danger:{backgroundColor:meaning.deadline.surface,borderColor:meaning.deadline.border},dangerText:{fontSize:13,fontWeight:'800',color:meaning.deadline.ink,textAlign:'center'},disabled:{opacity:.5},page:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6}
});
