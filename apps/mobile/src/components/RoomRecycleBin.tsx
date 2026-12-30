import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {type RoomNoteId, type RoomNotebook} from '@foundation/core';

const scraps: Record<RoomNoteId, {title: string; text: string}> = {
  'quiet-room': {title:'Crossed-out draft',text:'“I didn’t notice you were gone.” That was a bad first line. — X'},
  'kept-place': {title:'Scrap with a bookmark sketch',text:'“I saved your place.” Can a bookmark say that without making it sound like a big deal? — X'},
  rain: {title:'Scrap with ink smudges',text:'“Stay till the rain lets up.” I should leave that much, at least. — X'},
};

const x = 44.5;
const y = 66.5;
const size = 44;
const width = 8;
const height = 5.5;
const pixels = [
  '..dddddddd..',
  '.ddhhmhmhdd.',
  'ddmddddmddmd',
  'dmddddddddmd',
  '.dmlmlmlmhd.',
  '.dhlmhlmldd.',
  '.dmlmlmlmdd.',
  '..dhlmhlmd..',
  '..dmlmlmdd..',
  '...dddddd...',
];
const ink: Record<string,string> = {d:'#372724',m:'#705044',h:'#c09370',l:'#97674e'};

export function RoomRecycleBinArt({zoom=1,left=0,top=0}:{zoom?:number;left?:number;top?:number}) {
  return <View pointerEvents="none" accessible={false} aria-hidden testID="room-recycle-bin-art" style={[styles.art,{
    left:`${left+(x-width/2)*zoom}%`,top:`${top+(y-height)*zoom}%`,width:`${width*zoom}%`,height:`${height*zoom}%`,
  }]}>
    <View style={styles.shadow}/>
    {pixels.map((row,index)=><View key={index} style={styles.pixelRow}>
      {[...row].map((pixel,column)=><View key={column} style={[styles.pixel,{backgroundColor:ink[pixel]??'transparent'}]}/>)}
    </View>)}
  </View>;
}

export function RoomRecycleBinTarget({onPress}:{onPress:()=>void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Inspect X’s recycle bin"
    testID="room-recycle-bin-opener" style={styles.target} onPress={onPress}/>;
}

export default function RoomRecycleBin({pages,ready,error}:{pages:RoomNotebook['pages'];ready:boolean;error:string}) {
  const opened = pages.filter(page=>page.read);
  const [selected,setSelected] = useState<RoomNoteId|null>(null);
  const selectedScrap = selected && opened.some(page=>page.id===selected) ? scraps[selected] : null;
  if(error)return <Text accessibilityLiveRegion="polite" style={styles.status}>{error}</Text>;
  if(!ready)return <Text accessibilityLiveRegion="polite" style={styles.status}>Looking through the basket…</Text>;
  if(!opened.length)return <Text style={styles.status}>The basket is empty. A discarded draft can turn up after you open one of X’s notes.</Text>;
  return <>
    <View style={styles.scraps}>
      {opened.map(({id})=><Pressable key={id} accessibilityRole="button" accessibilityLabel={scraps[id].title}
        aria-expanded={selected===id} accessibilityState={{expanded:selected===id}}
        onPress={()=>setSelected(current=>current===id?null:id)}
        style={[styles.paper,selected===id&&styles.paperSelected]}>
        <Text style={styles.label}>{scraps[id].title}</Text>
      </Pressable>)}
    </View>
    {selectedScrap&&<Text accessibilityLiveRegion="polite" style={styles.text}>{selectedScrap.text}</Text>}
  </>;
}

const styles=StyleSheet.create({
  art:{position:'absolute'},
  shadow:{position:'absolute',bottom:-1,left:'5%',width:'90%',height:'14%',backgroundColor:'#291c1a88'},
  pixelRow:{flex:1,flexDirection:'row'},
  pixel:{flex:1},
  target:{position:'absolute',left:`${x}%`,top:`${y-height/2}%`,width:size,height:size,
    transform:[{translateX:-size/2},{translateY:-size/2}],zIndex:2},
  status:{color:'#f5e7d0',fontSize:14,lineHeight:20},
  scraps:{flexDirection:'row',flexWrap:'wrap',gap:6},
  paper:{backgroundColor:'#dec6a0',borderWidth:1,borderColor:'#927052',borderRadius:5,paddingHorizontal:8,
    minHeight:44,minWidth:44,justifyContent:'center'},
  paperSelected:{backgroundColor:'#c8d3ba',borderColor:'#627453'},
  label:{fontWeight:'700',color:'#36291f',fontSize:13},
  text:{color:'#36291f',fontSize:14,lineHeight:20,padding:10,borderRadius:5,backgroundColor:'#efe0c3'},
});
