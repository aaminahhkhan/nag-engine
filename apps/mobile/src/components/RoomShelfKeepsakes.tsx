import { Image, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import type { Keepsake } from '@foundation/core';

const plane=require('../../assets/room-props/paper-airplane-folded.png');
// Original, nine-cell pixel silhouettes: brass puzzle prize, hand-duel
// medallion and tiny explorer's compass. Use the room's warm wood palette.
const pixelArt:Record<string,readonly string[]>={
  'brass-star':[
    '....l....','...lll...','...lgl...','lllggglll',
    '.lgggggl.','..lgggl..','..lglgl..','..ll.ll..','.........',
  ],
  'first-win':[
    '...ddd...','...dbd...','...dbd...','..ggggg..',
    '.gllglgg.','.glgglgg.','.ggggggg.','..ggggg..','...ddd...',
  ],
  'room-explorer':[
    '..ddddd..','.dgggggd.','dglllllgd','dglblllgd','dglbgblgd',
    'dgllblggd','dglllllgd','.dgggggd.','..ddddd..',
  ],
};
const palette:Record<string,string>={d:'#71513c',g:'#c39855',l:'#f4d394',b:'#506e70'};
// Anchor in the existing chair-side art, at the lower wooden shelf surface.
// Leave the center slot for the paper-star jar and room for each 44px tap target.
const anchors:Record<string,number>={'first-win':63.9,'brass-star':70.15,'room-explorer':84,'paper-plane':89.6};
const artWidths:Record<string,number>={'first-win':4.5,'brass-star':3.6,'room-explorer':4.5,'paper-plane':4.5};
// Align each visible silhouette's bottom with the wood, accounting for its
// transparent pixels (the folded plane asset has a larger transparent margin).
const shelfTops:Record<string,number>={'first-win':29.3,'brass-star':29.6,'room-explorer':29.6,'paper-plane':30.65};
export function RoomKeepsakeArt({id}:{id:string}){
  if(id==='paper-plane')return <Image source={plane} resizeMode="contain" style={styles.plane} accessible={false}/>;
  const pixels=pixelArt[id];
  if(!pixels)return null;
  return <View pointerEvents="none" accessible={false} style={styles.pixels}>
    {pixels.map((line,y)=><View key={y} style={styles.row}>{[...line].map((pixel,x)=>
      <View key={x} style={[styles.pixel,{backgroundColor:palette[pixel]??'transparent'}]}/>)}</View>)}
  </View>;
}

export default function RoomShelfKeepsakes({items,zoom,onInspect}:{items:readonly Keepsake[];
  zoom?:{scale:number;left:number;top:number};onInspect?:(id:string)=>void;
}){
  return <>{items.filter(item=>anchors[item.id]!==undefined).map(item=>{
    const scale=zoom?.scale??1;
    const art:ViewStyle={position:'absolute',justifyContent:'flex-end',left:`${(zoom?.left??0)+anchors[item.id]*scale}%`,
      top:`${(zoom?.top??0)+shelfTops[item.id]*scale}%`,width:`${artWidths[item.id]*scale}%`,height:`${3.5*scale}%`};
    return <View key={item.id} pointerEvents="box-none" style={art} testID={`room-shelf-item-${item.id}`}>
      <RoomKeepsakeArt id={item.id}/>
      {onInspect&&<Pressable accessibilityRole="button" accessibilityLabel={'Inspect '+item.title}
        style={styles.tapTarget} onPress={()=>onInspect(item.id)}/>}
    </View>;
  })}</>;
}
const styles=StyleSheet.create({
  pixels:{width:'100%',aspectRatio:1,maxHeight:'100%',justifyContent:'flex-end'},
  row:{flex:1,flexDirection:'row'},
  pixel:{flex:1},
  plane:{width:'100%',height:'100%'},
  tapTarget:{position:'absolute',left:'50%',top:'50%',width:44,height:44,
    transform:[{translateX:-22},{translateY:-22}]},
});
