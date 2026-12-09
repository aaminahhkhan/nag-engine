import { useState, useRef, useMemo } from 'react';
import { Image, PanResponder, Platform, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { clipRoomWindowStroke, roomWindowGlass as marks, type RainPoint } from '@foundation/core';
import type { RoomMemories } from '../lib/useRoomMemories';
import { WorldButton, WorldScene, type WorldProps } from './RoomWorldGames';

const room = require('../../assets/x-room-attic.webp');
const star:RainPoint[]=[{x:.74,y:.13},{x:.78,y:.2},{x:.88,y:.22},{x:.8,y:.25},{x:.81,y:.34},
  {x:.74,y:.29},{x:.67,y:.32},{x:.69,y:.24},{x:.62,y:.2},{x:.7,y:.19},{x:.74,y:.13}];
const empty:NonNullable<RoomMemories['data']>['drawing']['strokes']=[];
const webTouch=Platform.OS==='web'?{touchAction:'none'} as ViewStyle:undefined;
const percent=(n:number):`${number}%`=>`${100*n}%`;
const sceneBounds={
  position:'absolute',left:percent(marks.x/marks.art.width),top:percent(marks.y/marks.art.height),
  width:percent(marks.width/marks.art.width),height:percent(marks.height/marks.art.height),
} as const;

function tracing(row:readonly RainPoint[]) {
  return row.slice(1).flatMap((b,i)=>clipRoomWindowStroke(row[i],b));
}
function Marks({journal,current=[],fine=false}:{
  journal:RoomMemories;current?:readonly RainPoint[];fine?:boolean;
}) {
  const [size,setSize]=useState({width:1,height:1});
  const strokes=journal.data?.drawing.strokes??empty;
  const existing=useMemo(()=>strokes.flatMap(stroke=>tracing(stroke.points)),[strokes]);
  return <View pointerEvents="none" testID={fine?'saved-window-marks':'window-glass-marks'} style={StyleSheet.absoluteFill}
    onLayout={({nativeEvent:{layout:{width,height}}})=>setSize({width,height})}>
    {[...existing,...tracing(current)].map(([a,b],i)=>{
      const dx=(b.x-a.x)*size.width,dy=(b.y-a.y)*size.height;
      const width=Math.hypot(dx,dy);
      const height=fine?1:2.5;
      return <View key={i} style={[styles.stroke,{height,width,left:(a.x+b.x)*size.width/2-width/2,
        top:(a.y+b.y)*size.height/2-height/2,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}]}/>;
    })}
  </View>;
}
export function RoomSavedWindowMarks({journal}:{journal:RoomMemories}) {
  if(!journal.data?.drawing.strokes.length)return null;
  return <View pointerEvents="none" style={sceneBounds}><Marks journal={journal} fine/></View>;
}
export default function RoomRainGlass({journal,roomSize,clue,...world}:WorldProps&{
  journal:RoomMemories;roomSize:{width:number;height:number};clue:string;
}) {
  const [current,setCurrent]=useState<RainPoint[]>([]);
  const [wipe,setWipe]=useState(false);
  const points=useRef<RainPoint[]>([]);
  const origin=useRef({x:0,y:0});
  const width=Math.max(80,Math.min(roomSize.width*.64,(roomSize.height-240)*.74,252));
  const height=width*marks.height/marks.width;
  const latest=useRef({width,height,journal});latest.current={width,height,journal};
  const norm=(x:number,y:number)=>({x:Math.max(0,Math.min(1,x/latest.current.width)),
    y:Math.max(0,Math.min(1,y/latest.current.height))});
  const responder=useRef(PanResponder.create({
    onStartShouldSetPanResponder:()=>latest.current.journal.ready,
    onMoveShouldSetPanResponder:()=>latest.current.journal.ready,
    onPanResponderGrant:e=>{
      origin.current={x:e.nativeEvent.locationX,y:e.nativeEvent.locationY};
      points.current=[norm(origin.current.x,origin.current.y)];
      setCurrent(points.current);
    },
    onPanResponderMove:(_,g)=>{
      const p=norm(origin.current.x+g.dx,origin.current.y+g.dy),last=points.current.at(-1);
      if(last&&Math.hypot(last.x-p.x,last.y-p.y)<.012)return;
      const sample=points.current.length>=56?points.current.filter((_,i)=>i%2===0):points.current;
      points.current=[...sample,p];setCurrent(points.current);
    },
    onPanResponderRelease:()=>{
      if(tracing(points.current).length)latest.current.journal.draw(points.current);
      points.current=[];setCurrent([]);setWipe(false);
    },
    onPanResponderTerminationRequest:()=>false,
    onPanResponderTerminate:()=>{points.current=[];setCurrent([]);},
  })).current;
  const count=journal.data?.drawing.strokes.length??0;
  const x=(roomSize.width-width)/2;
  const y=Math.max(58,(roomSize.height-height-76)/2);
  return <WorldScene title="Rain on the glass" {...world}>
    <View pointerEvents="none" style={styles.camera}>
      <Image source={room} accessible={false} resizeMode="stretch" style={{position:'absolute',
        left:x-marks.x*width/marks.width,top:y-marks.y*height/marks.height,
        width:marks.art.width*width/marks.width,height:marks.art.height*height/marks.height}}/>
    </View>
    <View testID="rain-glass" accessibilityLabel="Draw on the rainy window panes"
      style={[{position:'absolute',left:x,top:y,width,height},webTouch]} {...responder.panHandlers}>
      <Marks journal={journal} current={current}/>
    </View>
    <View style={styles.tools}>
      <Text accessibilityLiveRegion="polite" style={styles.copy}>{journal.error||clue||'Draw on the rain-streaked panes.'}</Text>
      <Text accessibilityLiveRegion="polite" style={styles.state}>{count} {count===1?'stroke':'strokes'} on the glass{journal.saving?' · Saving…':''}</Text>
      <View style={styles.buttons}>
        <WorldButton title="Trace a star" disabled={!journal.ready} press={()=>{setWipe(false);journal.draw(star);}}/>
        <WorldButton title="Undo stroke" disabled={!count} press={()=>{setWipe(false);journal.undo();}}/>
        {wipe?<><WorldButton title="Confirm wipe" press={()=>{journal.wipe();setWipe(false);}}/>
          <WorldButton title="Keep sketch" press={()=>setWipe(false)}/></>:<WorldButton title="Wipe glass" disabled={!count} press={()=>setWipe(true)}/>}
      </View>
    </View>
  </WorldScene>;
}

const styles=StyleSheet.create({
  camera:{...StyleSheet.absoluteFill,overflow:'hidden',backgroundColor:'#2e261d'},
  stroke:{position:'absolute',backgroundColor:'#bce1ef',opacity:.8},
  tools:{position:'absolute',left:8,right:8,bottom:10,padding:8,gap:4,backgroundColor:'#1d2b32ed',borderRadius:7,borderWidth:1,borderColor:'#967950'},
  copy:{color:'#f4e7d1',fontSize:14,lineHeight:19},state:{color:'#f1ca88',fontSize:12},
  buttons:{flexDirection:'row',flexWrap:'wrap',gap:4},
});
