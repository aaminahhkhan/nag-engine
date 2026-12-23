import {useState} from 'react';
import {Image,Platform,StyleSheet,View,useWindowDimensions,type ImageSourcePropType,type ImageStyle,type ViewStyle} from 'react-native';
import {crossingArtWidth} from './roomCrossing';

type Percent=`${number}%`;
type Placement={left:Percent;top:Percent;width:Percent;height:Percent};
/** Shared chair-side coordinates: desk props sit on the rear tabletop,
 * and the jar baseline sits on the keepsake shelf. */
export const roomShopDecor={
  lamp:{art:require('../../assets/room-props/lamp-pixel.png'),position:{left:'30%',top:'44.6%',width:'10.8%',height:'6.3%'},location:'Desk'},
  plant:{art:require('../../assets/room-props/plant-pixel.png'),position:{left:'29.5%',top:'44.8%',width:'11%',height:'6.5%'},location:'Desk'},
  books:{art:require('../../assets/room-props/books-pixel.png'),position:{left:'28.8%',top:'45.1%',width:'12.8%',height:'6.8%'},location:'Desk'},
  star_jar:{art:require('../../assets/room-props/paper-star-jar.png'),position:{left:'74%',top:'27.1%',width:'8%',height:'6.5%'},location:'Keepsake shelf'},
} satisfies Record<string,{art:ImageSourcePropType;position:Placement;location:string}>;
export type RoomShopItem=keyof typeof roomShopDecor;
export const pixelRendering:ImageStyle|undefined=Platform.OS==='web'?{imageRendering:'pixelated'} as ImageStyle:undefined;
const paperStarArt=require('../../assets/room-moments/paper-star.png');
const panorama=require('../../assets/room-props/x-room-crossing-panorama.webp');

export function RoomShopDecoration({id}:{id:Exclude<RoomShopItem,'star_jar'>}){
 const item=roomShopDecor[id];
 return <View pointerEvents="none" style={[styles.decoration,item.position]} accessibilityLabel={id+' displayed'}>
  <Image accessibilityIgnoresInvertColors source={item.art} resizeMode={id==='books'?'contain':'stretch'} style={[styles.art,pixelRendering]}/>
 </View>;
}

/** Fit the jar and its saved stars to the same rectangle, flush with the shelf. */
export function PaperStarJarArt({kept,position}:{kept:readonly string[];position?:ViewStyle}){
  const [size,setSize]=useState({width:0,height:0});
  const width=Math.min(size.width,size.height*96/108);
  return <View pointerEvents="none" testID="room-jar-art" accessible={false} style={[styles.jar,position]}
    onLayout={({nativeEvent:{layout}})=>setSize(before=>before.width===layout.width&&before.height===layout.height?before:{width:layout.width,height:layout.height})}>
    <View style={{width,height:width*108/96}}>
      <Image source={roomShopDecor.star_jar.art} style={[styles.art,pixelRendering]} resizeMode="contain" accessible={false}/>
      {kept.slice(0,6).map((id,i)=><Image key={id} source={paperStarArt} accessible={false}
        style={[styles.jarStar,{left:`${29+i%3*14}%`,bottom:`${16+Math.floor(i/3)*13}%`,transform:[{rotate:i%2?'16deg':'-13deg'}]}]}/>)}
    </View>
  </View>;
}

/** Read-only, cropped view of the same scene and normalized physical position.
 * No reward mutation, no visit/event/room memory, and no pretend ownership. */
export default function RoomShopPreview({id}:{id:RoomShopItem}){
 const [size,setSize]=useState({width:0,height:0});
 const viewport=useWindowDimensions();
 const item=roomShopDecor[id];
 const w=size.width*1.55,h=w*Math.max(1.6,Math.min(2.4,viewport.height/Math.max(1,viewport.width)));
 const clamp=(n:number,max:number)=>Math.max(0,Math.min(n,Math.max(0,max)));
 const {left,top,width,height}=item.position;
 const centerX=(parseFloat(left)+parseFloat(width)/2)/100;
 const centerY=(parseFloat(top)+parseFloat(height)/2)/100;
 const offsetX=clamp(centerX*w-size.width/2,w-size.width);
 const offsetY=clamp(centerY*h-size.height/2,h-size.height);
 return <View testID="shop-room-placement-preview" accessibilityRole="image" accessibilityLabel={'Placement preview: '+item.location} style={styles.preview}
   onLayout={({nativeEvent:{layout}})=>setSize(before=>before.width===layout.width&&before.height===layout.height?before:{width:layout.width,height:layout.height})}>
  {!!size.width&&<View pointerEvents="none" style={{position:'absolute',left:-offsetX,top:-offsetY,width:w,height:h}}>
    <Image source={panorama} resizeMode="stretch" style={styles.panorama} accessible={false}/>
    {id==='star_jar'?<PaperStarJarArt kept={[]} position={{position:'absolute',...item.position}}/>
      :<RoomShopDecoration id={id}/>}
  </View>}
 </View>;
}
const styles=StyleSheet.create({
 preview:{height:180,width:'100%',backgroundColor:'#362b24',borderWidth:1,borderColor:'#8e785c',borderRadius:8,overflow:'hidden'},
 panorama:{position:'absolute',top:0,left:0,width:crossingArtWidth,height:'100%'},
 decoration:{position:'absolute',zIndex:1},
 art:{width:'100%',height:'100%'},
 jar:{width:65,height:72,alignSelf:'center',alignItems:'center',justifyContent:'flex-end'},
 jarStar:{position:'absolute',width:'18%',height:'17%'},
});
