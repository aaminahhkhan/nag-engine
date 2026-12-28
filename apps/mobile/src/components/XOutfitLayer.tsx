import {useState,type ReactNode} from 'react';
import {Image,StyleSheet,View,type ImageSourcePropType,type StyleProp,type ViewStyle} from 'react-native';
import type {WardrobeItemId} from '@foundation/core';

export type XOutfitPose='standing'|'seated'|'plane'|'mic'|'nap';

export function outfitSleeveColor(outfit?:WardrobeItemId|null) {
  if (outfit === 'moonlit_vest') return '#6f3c62';
  if (outfit === 'blue_hour_cardigan') return '#314f78';
  return '#686647';
}

/** Separate garment art lets one owned outfit follow each canonical body pose without tinting X. */
export function XOutfitLayer({outfit,pose='standing'}:{outfit?:WardrobeItemId|null;pose?:XOutfitPose}){
  if(!outfit||outfit==='starter_coat'||pose==='nap')return null;
  const seated=pose==='seated', action=pose==='plane'||pose==='mic', vest=outfit==='moonlit_vest';
  return <View pointerEvents="none" testID={'x-outfit-'+outfit} style={StyleSheet.absoluteFill}>
    <View style={[styles.sleeve,styles.leftSleeve,seated&&styles.seatedLeft,action&&styles.actionLeft,{backgroundColor:outfitSleeveColor(outfit)}]}/>
    <View style={[styles.sleeve,styles.rightSleeve,seated&&styles.seatedRight,action&&styles.actionRight,{backgroundColor:outfitSleeveColor(outfit)}]}/>
    <View style={[styles.body,seated&&styles.seatedBody,action&&styles.actionBody,{backgroundColor:vest?'#744469':'#365a86',borderColor:vest?'#d7a36c':'#d2ad67'}]}>
      <View style={[styles.lapel,styles.lapelLeft]}/><View style={[styles.lapel,styles.lapelRight]}/>
      <View style={styles.stitch}/><View style={[styles.button,{top:'38%'}]}/><View style={[styles.button,{top:'61%'}]}/>
    </View>
    {vest&&<><View style={[styles.scarf,action&&styles.actionScarf]}/><View style={[styles.scarfTail,seated&&styles.seatedScarf]}/></>}
  </View>;
}

export type XImageLayout={x:number;y:number;width:number;height:number};
export default function OutfittedX({source,outfit,pose='standing',style,resizeMode='contain',fillImageFrame=false,testID,overlay,children}:{
  source:ImageSourcePropType;outfit?:WardrobeItemId|null;pose?:XOutfitPose;style?:StyleProp<ViewStyle>;
  resizeMode?:'contain'|'cover'|'stretch'|'center';fillImageFrame?:boolean;testID?:string;overlay?:(layout:XImageLayout)=>ReactNode;children?:ReactNode;
}){
  const [imageLayout,setImageLayout]=useState<XImageLayout|null>(null);
  return <View testID={testID} style={style} pointerEvents="none">
    <Image source={source} resizeMode={resizeMode} style={[StyleSheet.absoluteFill,fillImageFrame&&styles.imageFrame]} accessible={false}
      testID={fillImageFrame?'x-outfit-body-image':overlay?'x-chair-sprite-image':undefined} onLayout={overlay?({nativeEvent:{layout}})=>setImageLayout(before=>before&&before.x===layout.x&&before.y===layout.y&&before.width===layout.width&&before.height===layout.height?before:layout):undefined}/>
    <XOutfitLayer outfit={outfit} pose={pose}/>
    {overlay&&imageLayout&&overlay(imageLayout)}
    {children}
  </View>;
}

const styles=StyleSheet.create({
  imageFrame:{width:'100%',height:'100%'},
  body:{position:'absolute',left:'25%',top:'37%',width:'50%',height:'38%',borderWidth:1,borderRadius:3},
  seatedBody:{left:'24%',top:'40%',width:'52%',height:'31%',transform:[{skewX:'-4deg'}]},
  actionBody:{left:'24%',top:'35%',width:'52%',height:'39%'},
  sleeve:{position:'absolute',top:'41%',width:'14%',height:'31%',borderRadius:4,borderWidth:1,borderColor:'#d2ad67'},
  leftSleeve:{left:'15%',transform:[{rotate:'8deg'}]},rightSleeve:{right:'15%',transform:[{rotate:'-8deg'}]},
  seatedLeft:{left:'18%',top:'44%',height:'25%',transform:[{rotate:'25deg'}]},
  seatedRight:{right:'18%',top:'44%',height:'25%',transform:[{rotate:'-25deg'}]},
  actionLeft:{left:'12%',top:'37%',height:'30%',transform:[{rotate:'28deg'}]},
  actionRight:{right:'10%',top:'31%',height:'31%',transform:[{rotate:'-38deg'}]},
  lapel:{position:'absolute',top:'2%',width:'28%',height:'35%',backgroundColor:'#e8c58c',opacity:.86},
  lapelLeft:{left:'20%',transform:[{rotate:'22deg'}]},lapelRight:{right:'20%',transform:[{rotate:'-22deg'}]},
  stitch:{position:'absolute',top:'29%',bottom:'5%',left:'49%',width:1,backgroundColor:'#e9c778'},
  button:{position:'absolute',left:'45%',width:'10%',aspectRatio:1,borderRadius:9,backgroundColor:'#f0cf84'},
  scarf:{position:'absolute',left:'23%',top:'28%',width:'54%',height:'12%',borderRadius:7,backgroundColor:'#c79a75',borderWidth:1,borderColor:'#5d314f'},
  actionScarf:{top:'26%',transform:[{rotate:'-4deg'}]},
  scarfTail:{position:'absolute',left:'62%',top:'35%',width:'10%',height:'27%',borderRadius:3,backgroundColor:'#c79a75',transform:[{rotate:'5deg'}]},
  seatedScarf:{top:'37%',height:'22%'},
});
