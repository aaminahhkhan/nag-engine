import { useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, Text, TextInput, View, type ViewStyle } from 'react-native';
import { addKeepsake, canOpenFutureLetter, formatProjectDate, keepsakeProgress, type Keepsake, type RainPoint } from '@foundation/core';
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

const pattern:RainPoint[]=[{x:.5,y:.27},{x:.55,y:.45},{x:.73,y:.45},{x:.59,y:.55},{x:.65,y:.74},
  {x:.5,y:.62},{x:.35,y:.74},{x:.41,y:.55},{x:.27,y:.45},{x:.45,y:.45},{x:.5,y:.27}];
const rain=[[13,19],[29,41],[71,26],[81,53],[35,73],[61,67],[49,10],[19,59],[56,51],[86,17]];
const maxPoints=56;
const glassWeb = Platform.OS==='web' ? {touchAction:'none'} as ViewStyle : undefined;

export function RainWindowPanel({journal}: {journal:RoomMemories}) {
  const [size,setSize]=useState({width:1,height:1});
  const [current,setCurrent]=useState<RainPoint[]>([]);
  const [clear,setClear]=useState(false);
  const points=useRef<RainPoint[]>([]);
  const origin=useRef({x:0,y:0});
  const latest=useRef({size,journal});latest.current={size,journal};
  const responder=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>latest.current.journal.ready,
    onMoveShouldSetPanResponder:()=>latest.current.journal.ready,
    onPanResponderGrant:event=>{
      origin.current={x:event.nativeEvent.locationX,y:event.nativeEvent.locationY};
      const {width,height}=latest.current.size;
      points.current=[{x:origin.current.x/width,y:origin.current.y/height}];
      setCurrent(points.current);
    },
    onPanResponderMove:(_,g)=>{
      const {width,height}=latest.current.size;
      const point={x:Math.max(0,Math.min(1,(origin.current.x+g.dx)/width)),y:Math.max(0,Math.min(1,(origin.current.y+g.dy)/height))};
      const last=points.current.at(-1);
      if(last&&Math.hypot(point.x-last.x,point.y-last.y)<.015)return;
      const sample=points.current.length>=maxPoints ? points.current.filter((_,index)=>index%2===0) : points.current;
      points.current=[...sample,point];setCurrent(points.current);
    },
    onPanResponderRelease:()=>{
      if(points.current.length>1)latest.current.journal.draw(points.current);
      points.current=[];setCurrent([]);
    },
    onPanResponderTerminationRequest:()=>false,
    onPanResponderTerminate:()=>{points.current=[];setCurrent([]);},
  })).current;
  const strokes=journal.data?.drawing.strokes??[];
  function line(a:RainPoint,b:RainPoint,key:string) {
    const x=(a.x+b.x)*size.width/2,y=(a.y+b.y)*size.height/2;
    const dx=(b.x-a.x)*size.width,dy=(b.y-a.y)*size.height;
    const width=Math.hypot(dx,dy)+1;
    return <View key={key} style={[styles.stroke,{width,left:x-width/2,top:y-1.5,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}]}/>;
  }
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={styles.title}>Rain on the glass</Text>
    <Text style={styles.copy}>Draw with a finger or mouse. Your sketch stays on this device.</Text>
    <View testID="rain-glass" style={[styles.glass,glassWeb]} onLayout={({nativeEvent:{layout:{width,height}}})=>setSize({width,height})} {...responder.panHandlers}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {rain.map(([x,y])=><View key={x} style={[styles.drop,{left:`${x}%`,top:`${y}%`}]}/>)}
        {[...strokes.map(stroke=>stroke.points),current].map((row,i)=>row.slice(1).map((p,j)=>line(row[j],p,`${i}-${j}`)))}
      </View>
    </View>
    <Text style={styles.notice} accessibilityLiveRegion="polite">{strokes.length} {strokes.length===1?'stroke':'strokes'} on the glass</Text>
    <View style={styles.actions}>
      <Action label="Trace a star" disabled={!journal.ready} onPress={()=>journal.draw(pattern)}/>
      <Action label="Undo stroke" disabled={!strokes.length} onPress={()=>{setClear(false);journal.undo();}}/>
      {clear ? <>
        <Action label="Confirm wipe" onPress={()=>{journal.wipe();setClear(false);}}/>
        <Action label="Keep sketch" onPress={()=>setClear(false)}/>
      </> : <Action label="Wipe glass" disabled={!strokes.length} onPress={()=>setClear(true)}/>}
    </View>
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
  glass:{height:160,borderWidth:6,borderColor:'#7d5a3d',borderRadius:6,backgroundColor:'#273e56',overflow:'hidden'},
  drop:{width:2,height:12,backgroundColor:'#7b9aad',opacity:.65,position:'absolute',transform:[{rotate:'12deg'}]},
  stroke:{height:3,borderRadius:2,backgroundColor:'#d2f1f6',position:'absolute'},
});
