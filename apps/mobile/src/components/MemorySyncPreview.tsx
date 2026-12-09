import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { applyMemorySync, readMemorySync, type MemoryEntry, type MemorySyncCommand, type MemorySyncState } from '@foundation/core';
import { theme } from '../theme/theme';
import { StudyAction } from './StudySessionForm';

const exampleOwner = 'lifequest-synthetic-preview';
const examples: MemoryEntry[] = [
  { id:'sample-study', text:'I like to start revision with practice questions.', kind:'preference', scope:'study', expiresOn:null, useInChat:false, updatedAt:'2026-12-09T00:00:00Z' },
  { id:'sample-rest', text:'Leave a quiet half hour after class.', kind:'preference', scope:'rest', expiresOn:null, useInChat:false, updatedAt:'2026-12-09T00:00:00Z' },
];

export default function MemorySyncPreview({ today }: { today:string }) {
  const [visible,setVisible] = useState(false);
  const [device,setDevice] = useState<'a'|'b'>('a');
  const [server,setServer] = useState<MemorySyncState>({ ownerId:exampleOwner, revision:0, enabled:false, notes:[] });
  const [picked,setPicked] = useState<string[]>([]);
  const [review,setReview] = useState<{revision:number; notes:MemoryEntry[]} | null>(null);
  const [confirmDelete,setConfirmDelete] = useState(false);
  const [notice,setNotice] = useState('');
  const saved = readMemorySync(server,exampleOwner,today)!;

  function run(command:MemorySyncCommand, success:string) {
    const result = applyMemorySync(server,exampleOwner,today,command);
    if ('error' in result) {
      setNotice('The sample changed. Review the notes again. Nothing was copied.');
      setReview(null);
      return;
    }
    setServer(result.state);
    setPicked(result.state.notes.map(note=>note.id));
    setReview(null);
    setConfirmDelete(false);
    setNotice(success);
  }
  function selectDevice(value:'a'|'b') {
    setDevice(value);
    setPicked(saved.notes.map(note=>note.id));
    setReview(null);
    setConfirmDelete(false);
    setNotice('');
  }

  return <View style={styles.panel}>
    <StudyAction label={visible ? 'Close sync preview' : 'Try memory sync preview'} onPress={()=>{
      setVisible(!visible);
      setReview(null);
      setConfirmDelete(false);
      setNotice('');
    }}/>
    {visible && <>
      <Text accessibilityRole="header" style={styles.title}>Memory across devices</Text>
      <Text style={styles.copy}>Example notes only. These two views simulate devices on one account. Nothing is uploaded, and your real memories aren’t used.</Text>
      <View style={styles.actions}>
        <StudyAction label="Show example device A" onPress={()=>selectDevice('a')} disabled={device==='a'}/>
        <StudyAction label="Show example device B" onPress={()=>selectDevice('b')} disabled={device==='b'}/>
      </View>
      <Text style={styles.title}>Example device {device.toUpperCase()}</Text>
      {!saved.enabled ? <>
        <Text style={styles.copy}>Sync is off. Turning it on doesn’t copy any notes by itself.</Text>
        <StudyAction label="Enable example sync" onPress={()=>run({kind:'enable',reviewedRevision:saved.revision},'Example sync is on. No notes copied.')}/>
      </> : <>
        <Text style={styles.copy}>{saved.notes.length ? `${saved.notes.length} note${saved.notes.length===1?'':'s'} in the example synced copy.` : 'Nothing in the example synced copy yet.'}</Text>
        {device==='b' && saved.notes.map(note=><Text key={note.id} style={styles.title}>{note.text}</Text>)}
        {device==='a' && !review && !confirmDelete && <>
          <Text style={styles.copy}>Choose which example notes appear on both devices. Notes you leave unchecked won’t be in the synced copy.</Text>
          {examples.map(note=>{
            const checked=picked.includes(note.id);
            return <Pressable accessibilityRole="checkbox" accessibilityLabel={note.text} accessibilityState={{checked}}
              key={note.id} style={[styles.choice,checked&&styles.selected]}
              onPress={()=>setPicked(current=>checked?current.filter(id=>id!==note.id):[...current,note.id])}>
              <Text style={styles.copy}>{checked?'✓ ':'□ '}{note.text}</Text>
            </Pressable>;
          })}
          <StudyAction label="Review example copy" disabled={!picked.length&&!saved.notes.length}
            onPress={()=>setReview({revision:saved.revision,notes:examples.filter(note=>picked.includes(note.id))})}/>
        </>}
        {review && <View style={styles.choice}>
          <Text style={styles.title}>Review what will sync</Text>
          {review.notes.length ? review.notes.map(note=><Text key={note.id} style={styles.copy}>{note.text}</Text>)
            : <Text style={styles.copy}>The synced copy will be empty.</Text>}
          <Text style={styles.copy}>This won’t give X permission to use the notes in chat.</Text>
          <View style={styles.actions}>
            <StudyAction label="Save example copy" onPress={()=>run({kind:'replace',reviewedRevision:review.revision,selectedNotes:review.notes},'Example copy updated.')}/>
            <StudyAction label="Cancel review" onPress={()=>{setReview(null);setPicked(saved.notes.map(note=>note.id));}}/>
          </View>
        </View>}
        {!review && (confirmDelete ? <View style={styles.choice}>
          <Text style={styles.copy}>Erase the example synced copy? Notes saved on their original device stay there.</Text>
          <View style={styles.actions}>
            <StudyAction label="Erase example copy and turn off" onPress={()=>run({kind:'disable'},'Example synced copy erased. Sync is off.')}/>
            <StudyAction label="Keep example sync on" onPress={()=>setConfirmDelete(false)}/>
          </View>
        </View> : <StudyAction label="Turn off example sync" onPress={()=>setConfirmDelete(true)}/>)}
      </>}
      {!!notice && <Text style={styles.copy} accessibilityLiveRegion="polite">{notice}</Text>}
    </>}
  </View>;
}

const styles=StyleSheet.create({
  panel:{gap:8,padding:12,borderWidth:1,borderRadius:12,borderColor:theme.colors.border,backgroundColor:theme.colors.surfaceMuted},
  title:{fontWeight:'700',color:theme.colors.textPrimary,fontSize:16},
  copy:{color:theme.colors.textPrimary,fontSize:15,lineHeight:22},
  actions:{flexDirection:'row',flexWrap:'wrap',gap:6},
  choice:{minHeight:44,justifyContent:'center',padding:8,gap:5,borderWidth:1,borderRadius:8,borderColor:theme.colors.border},
  selected:{backgroundColor:theme.colors.xpBg},
});
