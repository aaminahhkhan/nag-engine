import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addKeepsake, canOpenFutureLetter, formatProjectDate, keepsakeProgress, type Keepsake } from '@foundation/core';
import type { RoomMemories } from '../lib/useRoomMemories';
import { worldPalette as color } from '../theme/worldPalette';

function Action({label,onPress,disabled=false}: {label:string;onPress:()=>void;disabled?:boolean}) {
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} onPress={onPress} disabled={disabled}
    style={[styles.action,disabled&&styles.disabled]}><Text style={styles.actionText}>{label}</Text></Pressable>;
}
function Status({journal}: {journal:RoomMemories}) {
  return journal.error || journal.saving
    ? <Text style={styles.notice} accessibilityLiveRegion="polite">{journal.error||'Saving on this device…'}</Text> : null;
}
function addDays(today:string,no:number) {
  return new Date(Date.parse(today+'T00:00:00Z')+no*86_400_000).toISOString().slice(0,10);
}

export function FutureLettersPanel({journal,today}: {journal:RoomMemories;today:string}) {
  const [compose,setCompose]=useState(false);
  const [body,setBody]=useState('');
  const [date,setDate]=useState('');
  const [reading,setReading]=useState<string|null>(null);
  const [confirm,setConfirm]=useState<string|null>(null);
  if(!journal.ready || !journal.data) return <View><Text style={styles.copy}>Opening the drawer…</Text><Status journal={journal}/></View>;
  const letters=journal.data.letters;
  const current=letters.find(item=>item.id===reading);
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={styles.title}>To future me</Text>
    <Text style={styles.copy}>Leave a sealed letter for a day you choose. Letters stay on this device.</Text>
    {compose ? <View style={styles.paper}>
      <Text style={styles.label}>Your letter</Text>
      <TextInput multiline maxLength={2000} style={[styles.field,styles.message]} accessibilityLabel="Your letter"
        placeholder="Dear future me…" placeholderTextColor="#72665b" value={body} onChangeText={setBody}/>
      <Text style={styles.label}>Open on (YYYY-MM-DD)</Text>
      <TextInput style={styles.field} accessibilityLabel="Opening date" autoCapitalize="none" autoCorrect={false}
        value={date} onChangeText={setDate} maxLength={10} placeholder="YYYY-MM-DD" placeholderTextColor="#72665b"/>
      <View style={styles.actions}>
        <Action label="In a week" onPress={()=>setDate(addDays(today,7))}/>
        <Action label="Seal letter" onPress={()=>{if(journal.writeLetter(body,today,date.trim())){setBody('');setCompose(false);}}}/>
        <Action label="Cancel letter" onPress={()=>{setBody('');setCompose(false);}}/>
      </View>
    </View> : <Action label="Write a letter" onPress={()=>{setReading(null);setDate(addDays(today,1));setCompose(true);}}/>}
    {!compose && (current ? <View style={styles.paper}>
      <Text style={styles.label}>From {formatProjectDate(current.writtenAt)}</Text>
      {current.openedAt && canOpenFutureLetter(current,today) && <Text selectable style={styles.letter}>{current.message}</Text>}
      <Action label="Back to letters" onPress={()=>{setReading(null);setConfirm(null);}}/>
    </View> : letters.map(item=>{
      const available=canOpenFutureLetter(item,today);
      return <View key={item.id} style={styles.paper}>
        <Text style={styles.label}>{available ? 'Ready to open' : 'Sealed'} · {formatProjectDate(item.openOn)}</Text>
        <View style={styles.actions}>
          {available && <Action label={item.openedAt?'Read letter':'Open letter'} onPress={()=>{
            if(journal.openLetter(item.id,today))setReading(item.id);
          }}/>}
          {confirm===item.id ? <>
            <Action label="Delete from this device" onPress={()=>{journal.deleteLetter(item.id);setConfirm(null);}}/>
            <Action label="Keep it" onPress={()=>setConfirm(null)}/>
          </> : <Action label="Remove letter" onPress={()=>setConfirm(item.id)}/>}
        </View>
      </View>;
    }))}
    <Status journal={journal}/>
  </View>;
}

const tags:Record<Keepsake['kind'],string>={
  'paper-star':'Paper star','letter':'Letter','gift':'Gift','discovery':'Room discovery','milestone':'Milestone',
};
export function KeepsakeAlbumPanel({items}: {items:readonly Keepsake[]}) {
  const album=items.reduce((state,item)=>addKeepsake(state,item),{items:[]} as Parameters<typeof addKeepsake>[0]);
  const {total}=keepsakeProgress(album);
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={styles.title}>Keepsake album</Text>
    <Text style={styles.copy}>{total?total+' saved '+(total===1?'moment':'moments'):'Your room moments will collect here.'}</Text>
    {[...album.items].reverse().map(item=><View key={item.id} style={styles.paper}>
      <Text style={styles.badge}>{tags[item.kind]}</Text>
      <Text style={styles.label}>{item.title}</Text>
      <Text style={styles.letter}>{item.note}</Text>
    </View>)}
  </View>;
}

const styles=StyleSheet.create({
  stack:{gap:8}, actions:{flexDirection:'row',flexWrap:'wrap',gap:5},
  title:{color:color.cream,fontSize:18,fontWeight:'800'},
  copy:{color:color.cream,fontSize:14,lineHeight:20},
  notice:{color:color.amber,fontSize:13,lineHeight:18},
  paper:{backgroundColor:'#e8d6b3',padding:9,gap:6,borderRadius:6,borderColor:'#8a6c4f',borderWidth:1},
  label:{color:'#3b2b24',fontWeight:'800',fontSize:15},
  badge:{color:'#67523f',fontSize:12,fontWeight:'700'},
  letter:{color:'#3b2b24',fontSize:14,lineHeight:20},
  field:{borderWidth:1,borderColor:'#8a6c4f',backgroundColor:'#fff8e9',color:'#342823',fontSize:16,padding:8,borderRadius:5,minHeight:44},
  message:{minHeight:85,textAlignVertical:'top'},
  action:{alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:9,minHeight:44,borderWidth:1,borderColor:'#927b62',backgroundColor:'#293742',borderRadius:6},
  actionText:{color:color.cream,fontWeight:'700',fontSize:13},
  disabled:{opacity:.55},
});
