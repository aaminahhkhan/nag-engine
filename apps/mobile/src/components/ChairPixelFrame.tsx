import type {ReactNode} from 'react';
import {View,type ViewStyle} from 'react-native';
import type {XImageLayout} from './XOutfitLayer';

export const CHAIR_FRAME={width:73,height:116} as const;
export function chairPixels(left:number,top:number,width:number,height:number,backgroundColor:string):ViewStyle{
 return {position:'absolute',left:`${left/CHAIR_FRAME.width*100}%`,top:`${top/CHAIR_FRAME.height*100}%`,
  width:`${width/CHAIR_FRAME.width*100}%`,height:`${height/CHAIR_FRAME.height*100}%`,backgroundColor};
}

 /** Image layout can retain intrinsic sprite dimensions on React Native
 * Web, even when the surrounding hit target is taller or narrower. Align
 * these pixels with the actual rendered image rather than its button. */
export default function ChairPixelFrame({testID,children,layout}:{testID:string;children:ReactNode;layout:XImageLayout}){
 const scale=Math.min(layout.width/CHAIR_FRAME.width,layout.height/CHAIR_FRAME.height);
 const width=CHAIR_FRAME.width*scale,height=CHAIR_FRAME.height*scale;
 if(!Number.isFinite(scale)||scale<=0)return null;
 return <View pointerEvents="none" aria-hidden accessible={false} testID={testID} style={{
   position:'absolute',width,height,left:layout.x+(layout.width-width)/2,top:layout.y+(layout.height-height)/2,
 }}>{children}</View>;
}
