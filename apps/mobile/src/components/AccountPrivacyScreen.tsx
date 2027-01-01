import {usePaletteStyles} from '../theme/PlayerPalette';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {archiveGroups,archiveRecordBreakdown,type ArchiveGroup,type ArchiveSection} from '@foundation/core';
import {prepareAccountArchive,verifyArchiveOwner,type PreparedArchive} from '../lib/accountArchive';
import {canSaveArchive,saveArchiveFile} from '../lib/archiveFile';
import BlueHourHeader from './BlueHourHeader';
import QuestArtBadge from './QuestArtBadge';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {blueHourButtons as buttons} from '../theme/blueHourButtons';

function sectionCount(section:ArchiveSection){
 const n=section.device?section.device.length:Object.values(section.cloud??{}).reduce((sum,rows)=>sum+rows.length,0);
 return n+' '+(section.device?(n===1?'saved section':'saved sections'):(n===1?'record':'records'));
}

export default function AccountPrivacyScreen({owner,onBack,onCheckup,onDeleteAccount,backLabel='Settings'}:{owner:string;backLabel?:string;onBack:()=>void;onCheckup:()=>void;onDeleteAccount:(password:string,confirmation:string)=>Promise<void>}){
  const buttons=usePaletteStyles(paletteBase_buttons);
  const styles=usePaletteStyles(paletteBase_styles);

 const [selection,setSelection]=useState<ArchiveGroup[]>([]);
 const [source,setSource]=useState<'device'|'cloud'>('device');
 const [prepared,setPrepared]=useState<PreparedArchive|null>(null);
 const [breakdown,setBreakdown]=useState(false);
 const [busy,setBusy]=useState<'prepare'|'save'|'delete'|null>(null);
 const [notice,setNotice]=useState('');
 const [problem,setProblem]=useState('');
 const [deleteOpen,setDeleteOpen]=useState(false);
 const [deletePassword,setDeletePassword]=useState('');
 const [deleteConfirmation,setDeleteConfirmation]=useState('');
 const [deleteError,setDeleteError]=useState('');
 const current=useRef({owner,active:true}),inFlight=useRef(false);
 useEffect(()=>{const token={owner,active:true};current.current=token;return()=>{token.active=false;}},[owner]);
 const sameOwner=()=>current.current.active&&current.current.owner===owner;
 const toggle=(id:ArchiveGroup)=>{
   if(inFlight.current)return;
   setPrepared(null);setNotice('');setProblem('');
   setSelection(previous=>previous.includes(id)?previous.filter(v=>v!==id):[...previous,id]);
 };
 const prepare=async()=>{
   if(inFlight.current||!selection.length)return;
   inFlight.current=true;setBusy('prepare');setPrepared(null);setBreakdown(false);setProblem('');setNotice('');
   try{
     const result=await prepareAccountArchive(owner,selection,sameOwner);
     if(sameOwner())setPrepared(result);
   }catch(error){if(sameOwner())setProblem(error instanceof Error?error.message:'Could not read your selected data. Try again.');}
   finally{inFlight.current=false;if(sameOwner())setBusy(null);}
 };
 const save=async()=>{
   if(inFlight.current||!prepared)return;
   inFlight.current=true;setBusy('save');setProblem('');setNotice('');
   try{
     const outcome=await saveArchiveFile(prepared.serialized,()=>verifyArchiveOwner(owner,sameOwner));
     if(sameOwner())setNotice(outcome==='saved'?'Export saved in your chosen folder. Keep it somewhere private.':outcome==='download-started'?'Download started. Check your Downloads and keep the file private.':'Folder selection cancelled. Your records are unchanged.');
   }catch(error){if(sameOwner())setProblem(error instanceof Error?error.message:'Could not save the file. Try again.');}
   finally{inFlight.current=false;if(sameOwner())setBusy(null);}
 };
 const deleteAllowed=deleteConfirmation==='DELETE'&&!!deletePassword&&!busy;
 const removeAccount=async()=>{
   if(inFlight.current||!deleteAllowed)return;
   inFlight.current=true;setBusy('delete');setDeleteError('');setPrepared(null);
   const password=deletePassword;setDeletePassword('');
   try{await onDeleteAccount(password,deleteConfirmation);}
   catch(error){if(sameOwner())setDeleteError(error instanceof Error?error.message:'Account deletion was not confirmed.');}
   finally{inFlight.current=false;if(sameOwner())setBusy(null);}
 };
 const formatBytes=(text:string)=>{const size=Math.round(text.length*3/1024);return size<1?'Under 1 KB':size<1024?'Up to '+size+' KB':'Up to '+(size/1024).toFixed(1)+' MB';};
 const discardCopy=()=>{setPrepared(null);setBreakdown(false);setNotice('');setProblem('');};
 const sourceSelected=(kind:'device'|'cloud')=>archiveGroups.filter(g=>g.source===kind&&selection.includes(g.id)).length;
 return <View style={styles.page} testID="account-privacy-screen">
   <BlueHourHeader title="Your data" back={{label:backLabel,onPress:onBack,disabled:!!busy}}/>
   {deleteOpen?<ScrollView key="delete" contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
    <View testID="account-deletion-review" style={styles.card}>
      <View style={[styles.sectionHead,styles.dangerPanel]}><QuestArtBadge id="help" tone={meaning.deadline} inset/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.dangerInk]}>Delete account</Text></View>
      <Text style={[styles.warning,styles.dangerPanel,styles.cautionBox]}>This cannot be undone. Your rewards, tasks, memories and records will be lost.</Text>
      <Text style={styles.copy}>Permanently delete your signed-in account, account-linked cloud records and saved LifeQuest data for this account on this device. Export a copy first if you want to keep anything.</Text>
      <Text style={styles.caption}>Extra copies on other devices or files you exported yourself are not automatically removed. A tiny local deletion receipt stays to prevent this account's data being recreated and to finish interrupted cleanup.</Text>
      <Text style={styles.copy}>Confirm your current account's password and type DELETE. Nothing is erased from this device unless the server confirms deletion.</Text>
      <TextInput accessibilityLabel="Account password for deletion" placeholder="Current account password" placeholderTextColor={blue.ink} secureTextEntry autoCorrect={false} autoCapitalize="none" value={deletePassword} editable={!busy}
       style={styles.input} onChangeText={setDeletePassword}/>
      <TextInput accessibilityLabel="Type DELETE to confirm" placeholder="DELETE" placeholderTextColor={blue.ink} autoCorrect={false} autoCapitalize="characters" value={deleteConfirmation} editable={!busy} style={styles.input} onChangeText={setDeleteConfirmation}/>
      {!!deleteError&&<Text accessibilityRole="alert" style={styles.warning}>{deleteError}</Text>}
      <Pressable accessibilityRole="button" accessibilityLabel="Permanently delete account" disabled={!deleteAllowed} accessibilityState={{disabled:!deleteAllowed}}
        onPress={()=>void removeAccount()} style={[styles.danger,!deleteAllowed&&styles.disabled]}>
       <Text style={[styles.dangerLabel,!deleteAllowed&&styles.disabledLabel]}>{busy==='delete'?'Confirming deletion…':'Permanently delete account'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel account deletion" disabled={!!busy} style={styles.secondary} onPress={()=>{setDeleteOpen(false);setDeletePassword('');setDeleteConfirmation('');setDeleteError('');}}>
       <Text style={styles.secondaryLabel}>Cancel</Text>
      </Pressable>
    </View>
   </ScrollView>:prepared?<>
    <ScrollView key="review" contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
     <View style={styles.card} testID="account-archive-review">
      <View style={[styles.sectionHead,styles.devicePanel]}><QuestArtBadge id="cards" tone={meaning.plan} inset/><Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.sectionTitle,styles.deviceInk]}>Ready to save</Text></View>
      <Text style={styles.copy}>Review the selected categories before saving. This is the prepared copy, not a live backup.</Text>
      {prepared.archive.sections.some(section=>!!section.cloud)&&<Pressable accessibilityRole="button" accessibilityLabel={breakdown?'Hide record breakdown':'Show record breakdown'} accessibilityState={{expanded:breakdown}} onPress={()=>setBreakdown(value=>!value)} style={styles.secondary}><Text style={styles.secondaryLabel}>{breakdown?'Hide':'Show'} record breakdown {breakdown?'⌃':'⌄'}</Text></Pressable>}
      {prepared.archive.sections.map(section=><View key={section.id} style={[styles.receipt,section.device?styles.devicePanel:styles.cloudPanel]}><Text style={[styles.receiptText,section.device?styles.deviceInk:styles.cloudInk]}>
        {archiveGroups.find(g=>g.id===section.id)?.label}: {sectionCount(section)}
      </Text>{breakdown&&archiveRecordBreakdown(section).map(row=><Text key={row.key} style={[styles.caption,styles.breakdownRow]}>{row.label}: {row.count} {row.count===1?'record':'records'}</Text>)}</View>)}
      <Text style={styles.caption}>{formatBytes(prepared.serialized)} · JSON · read-only copy</Text>
      <Text style={[styles.cautionBox,styles.cautionPanel,styles.cautionInk]}>Save only to a location you trust. This file may include the private categories you selected. It is not encrypted.</Text>
      {!canSaveArchive&&<Text style={styles.caption}>File saving is supported on Android and web in this build.</Text>}
      {!!problem&&<Text accessibilityRole="alert" style={styles.warning}>{problem}</Text>}
      {!!notice&&<Text accessibilityLiveRegion="polite" style={styles.copy}>{notice}</Text>}
      <Pressable accessibilityRole="button" disabled={!!busy} onPress={discardCopy} style={styles.secondary}><Text style={styles.secondaryLabel}>Discard prepared copy</Text></Pressable>
     </View>
    </ScrollView>
    <View style={styles.actionDock}>
     <Pressable accessibilityRole="button" accessibilityLabel="Save export file" disabled={!!busy||!canSaveArchive} accessibilityState={{disabled:!!busy||!canSaveArchive}}
       onPress={()=>void save()} style={[styles.primary,(!!busy||!canSaveArchive)&&styles.disabled]}><Text style={[styles.primaryLabel,(!!busy||!canSaveArchive)&&styles.disabledLabel]}>{busy==='save'?'Saving…':'Save export file'}</Text></Pressable>
    </View>
   </>:<>
        <View style={styles.sourceTabs} accessibilityRole="radiogroup" accessibilityLabel="Export category source">
          {(['device','cloud'] as const).map(kind=><Pressable key={kind} accessibilityRole="radio" accessibilityLabel={kind==='device'?'Only on this device':'Saved in your account'} accessibilityState={{checked:source===kind,disabled:!!busy}} aria-checked={source===kind} disabled={!!busy} onPress={()=>setSource(kind)} style={[styles.sourceTab,source===kind&&(kind==='device'?styles.deviceSelected:styles.cloudSelected)]}>
            <Text style={source===kind?(kind==='device'?styles.deviceTabText:styles.cloudTabText):buttons.label}>{source===kind?'✓ ':''}{kind==='device'?'This device':'Your account'}</Text>
            <Text style={source===kind?(kind==='device'?styles.deviceTabText:styles.cloudTabText):buttons.label}>{sourceSelected(kind)} selected</Text>
          </Pressable>)}
        </View>
    <ScrollView key={"select-"+source} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={[styles.sectionHead,styles.devicePanel]}><QuestArtBadge id="cards" tone={meaning.plan} inset compact/><Text accessibilityRole="header" style={[styles.sectionTitle,styles.deviceInk]}>Take a copy</Text></View>
        <Text style={styles.copy}>Choose records for a readable JSON file. Nothing is changed, uploaded or shared.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Privacy checkup" disabled={!!busy} onPress={onCheckup} style={[styles.secondary,styles.checkupButton]}><QuestArtBadge id="help" tone={meaning.care} compact inset/><View style={styles.optionText}><Text style={styles.checkupLabel}>Privacy checkup</Text><Text style={styles.caption}>Manage what X can remember, save or access.</Text></View><Text accessible={false} style={styles.checkupLabel}>›</Text></Pressable>
        <Text style={[styles.cautionBox,styles.cautionPanel,styles.cautionInk]}>Not encrypted. Selected health records, photos, notes and activity may be sensitive.</Text>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>{source==='device'?'Only on this device':'Saved in your account'}</Text>
        {source==='cloud'&&<Text style={styles.copy}>Cloud categories need a connection. The archive reads only your signed-in account.</Text>}
        {archiveGroups.filter(g=>g.source===source).map(group=><Pressable key={group.id}
          accessibilityRole="checkbox" accessibilityLabel={group.label} accessibilityState={{checked:selection.includes(group.id),disabled:!!busy}} aria-checked={selection.includes(group.id)} disabled={!!busy}
          onPress={()=>toggle(group.id)} style={({pressed})=>[styles.option,selection.includes(group.id)&&(source==='device'?styles.deviceOption:styles.cloudOption),pressed&&buttons.pressed]}>
          <View style={[styles.check,selection.includes(group.id)&&(source==='device'?styles.deviceChecked:styles.cloudChecked)]}><Text style={styles.checkText}>{selection.includes(group.id)?'✓':''}</Text></View>
          <View style={styles.optionText}><Text style={styles.title}>{group.label}</Text><Text style={styles.caption}>{group.detail}</Text></View>
        </Pressable>)}
      </View>
      <View style={styles.card}>
        <Text style={styles.copy}>Sign-in credentials, guest plans, technical queues and server-only receipts are not included. Cloud focus earning history, memory notes, saved room ownership and private achievement backups are included only when you choose their respective cloud categories. Expired or revoked synced notes are excluded. This is a personal export, not a restorable app backup.</Text>
      </View>
      <View style={[styles.card,styles.dangerPanel]} testID="account-removal-section">
        <Text accessibilityRole="header" style={[styles.heading,styles.dangerInk]}>Account management</Text>
        <Text style={[styles.copy,styles.dangerInk]}>Need to remove your account? Review what deletion means before you decide.</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Review account deletion" disabled={!!busy} onPress={()=>{setDeleteOpen(true);discardCopy();}} style={styles.danger}><Text style={styles.dangerLabel}>Review account deletion</Text></Pressable>
      </View>
    </ScrollView>
    <View style={styles.actionDock}>
      {!!problem&&<Text accessibilityRole="alert" style={styles.warning}>{problem}</Text>}
      <Text style={styles.caption}>{sourceSelected('device')} on device · {sourceSelected('cloud')} in account</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={busy==='prepare'?'Preparing export':'Prepare export'} accessibilityState={{disabled:!!busy||!selection.length}}
       disabled={!!busy||!selection.length} onPress={()=>void prepare()} style={[styles.primary,(!!busy||!selection.length)&&styles.disabled]}>
        {busy==='prepare'?<ActivityIndicator color={meaning.muted.ink}/>:<Text style={[styles.primaryLabel,(!!busy||!selection.length)&&styles.disabledLabel]}>Prepare export · {selection.length} selected</Text>}
      </Pressable>
    </View>
   </>}
 </View>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:blue.night},
 scroll:{padding:12,gap:10,paddingBottom:18},
 actionDock:{backgroundColor:blue.paper,borderTopWidth:1,borderColor:blue.paperBorder,padding:12,gap:6},
 sourceTabs:{flexDirection:'row',gap:6,paddingHorizontal:12,paddingTop:8},sourceTab:{...buttons.tile,flex:1,minHeight:52,justifyContent:'center',alignItems:'center',padding:8},
 breakdownRow:{paddingLeft:8,paddingTop:4},receipt:{borderWidth:1,borderRadius:7,padding:8},receiptText:{fontSize:14,lineHeight:20,fontWeight:'700'},sectionHead:{flexDirection:'row',alignItems:'center',gap:8,borderRadius:8,padding:6,borderWidth:1},sectionTitle:{flex:1,minWidth:0,fontSize:18,fontWeight:'800'},devicePanel:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},cloudPanel:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},dangerPanel:{backgroundColor:meaning.deadline.surface,borderColor:meaning.deadline.border},cautionPanel:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},deviceInk:{color:meaning.plan.ink},cloudInk:{color:meaning.care.ink},dangerInk:{color:meaning.deadline.ink},cautionInk:{color:meaning.pending.ink,fontWeight:'700'},cautionBox:{borderWidth:1,borderRadius:7,padding:8,fontSize:13,lineHeight:18},deviceSelected:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.ink,borderBottomColor:meaning.plan.ink},cloudSelected:{backgroundColor:meaning.care.surface,borderColor:meaning.care.ink,borderBottomColor:meaning.care.ink},deviceTabText:{color:meaning.plan.ink,fontWeight:'800'},cloudTabText:{color:meaning.care.ink,fontWeight:'800'},deviceOption:{borderColor:meaning.plan.ink,borderWidth:2,padding:9,backgroundColor:meaning.plan.surface},cloudOption:{borderColor:meaning.care.ink,borderWidth:2,padding:9,backgroundColor:meaning.care.surface},deviceChecked:{backgroundColor:meaning.plan.ink,borderColor:meaning.plan.ink},cloudChecked:{backgroundColor:meaning.care.ink,borderColor:meaning.care.ink},
 checkupButton:{flexDirection:'row',gap:8,alignItems:'center',backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderBottomColor:meaning.care.ink},checkupLabel:{fontSize:15,fontWeight:'800',color:meaning.care.ink},
 card:{backgroundColor:blue.paper,padding:12,borderRadius:12,borderWidth:1,borderColor:blue.paperBorder,gap:9},
 heading:{fontSize:18,fontWeight:'800',color:blue.ink},
 copy:{fontSize:14,lineHeight:20,color:blue.ink},
 warning:{fontSize:14,lineHeight:20,color:blue.ember,fontWeight:'700'},
 option:{flexDirection:'row',alignItems:'flex-start',gap:9,minHeight:44,padding:10,borderRadius:7,borderWidth:1,borderColor:blue.paperBorder,backgroundColor:blue.paper},
 check:{width:22,height:22,borderWidth:1,borderColor:blue.violet,borderRadius:4,alignItems:'center',justifyContent:'center'},
 checkText:{color:blue.paper,fontWeight:'900',fontSize:14},
 optionText:{flex:1,minWidth:0,gap:3},title:{color:blue.ink,fontSize:14,fontWeight:'800'},
 caption:{color:blue.ink,fontSize:12,lineHeight:17,opacity:.85},
 primary:{...buttons.primary,minHeight:46,justifyContent:'center',padding:10},
 primaryLabel:{...buttons.label,textAlign:'center'},
 secondary:{...buttons.tile,minHeight:44,justifyContent:'center',padding:8},
 secondaryLabel:{...buttons.label,textAlign:'center'},
 disabled:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.border,borderBottomColor:meaning.muted.border},disabledLabel:{color:meaning.muted.ink},
 danger:{...buttons.danger,minHeight:46,justifyContent:'center',padding:10},dangerLabel:{...buttons.dangerLabel,textAlign:'center'},
 input:{minHeight:44,borderWidth:1,borderRadius:6,borderColor:blue.paperBorder,color:blue.ink,backgroundColor:'#fffaf0',padding:8},
});

const paletteBase_buttons=buttons;
const paletteBase_styles=styles;
