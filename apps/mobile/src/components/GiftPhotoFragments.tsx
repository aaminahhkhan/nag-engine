import {Image,StyleSheet,Text,useWindowDimensions,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {visualSemantics as semantic} from '../theme/visualSemantics';
import {usePaletteStyles} from '../theme/PlayerPalette';

const background=require('../../assets/x-room-attic.webp');
const figure=require('../../assets/room-props/x-attic-plane-hold.png');
const ORIGINAL_WIDTH=180,ORIGINAL_HEIGHT=108;

/** A real composite print, cut into three independently clipped strips. The
 * missing strips never render their underlying picture. No external image or
 * personal photo data is loaded. */
export default function GiftPhotoFragments({pieces,nextBonus}:{pieces:number;nextBonus:boolean}){
 const styles=usePaletteStyles(baseStyles);
 const width=Math.min(240,Math.max(180,Math.floor((useWindowDimensions().width-92)/3)*3));
 const height=width*ORIGINAL_HEIGHT/ORIGINAL_WIDTH,slice=width/3,scale=width/ORIGINAL_WIDTH;
 return <View style={styles.panel} testID="gift-photo-fragments">
   <View style={styles.headingRow}><Text accessibilityRole="header" style={styles.title}>A little photo mystery</Text><Text style={styles.count}>{pieces}/3 pieces</Text></View>
   <View accessible accessibilityLabel={pieces===3?'Completed photo of X holding a paper airplane':pieces+' of 3 collected photo pieces'} style={styles.frame}>
     {[0,1,2].map(index=><View key={index} testID={'gift-photo-strip-'+index} style={[styles.slice,{width:slice,height},index===2&&styles.lastSlice]}>
       {index<pieces?<View testID={'gift-photo-revealed-'+index} style={[styles.picture,{width,height,left:-index*slice}]}>
         <Image accessible={false} source={background} resizeMode="cover" style={[styles.background,{width,height}]}/>
         <Image accessible={false} source={figure} resizeMode="contain" style={[styles.figure,{width:82*scale,height:100*scale,left:49*scale}]}/>
       </View>:<View style={styles.missing}><Text style={styles.missingMark}>?</Text></View>}
     </View>)}
   </View>
   <Text style={styles.copy}>{pieces===3?'X: “...you kept every piece?”':nextBonus?'The fifth gift includes the next piece.':'A new piece comes with every fifth-step gift. Your collection waits, even if you miss a day.'}</Text>
 </View>;
}
const baseStyles=StyleSheet.create({
 panel:{backgroundColor:semantic.care.surface,borderWidth:1,borderColor:semantic.care.border,borderRadius:12,padding:12,gap:9},
 headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},title:{fontSize:17,fontWeight:'800',color:semantic.care.ink,flexShrink:1},count:{fontSize:13,fontWeight:'700',color:semantic.care.ink},
 frame:{alignSelf:'center',flexDirection:'row',backgroundColor:'#fff4dc',borderWidth:1,borderColor:'#a88d6e',padding:5,paddingBottom:15,borderRadius:3},
 slice:{overflow:'hidden',borderRightWidth:1,borderRightColor:'#b59c78',backgroundColor:'#d5bb94'},lastSlice:{borderRightWidth:0},
 picture:{position:'absolute',top:0,backgroundColor:'#64492e'},
 background:{position:'absolute',top:0,left:0},
 figure:{position:'absolute',bottom:0},
 missing:{flex:1,alignItems:'center',justifyContent:'center'},missingMark:{color:'#6b5141',fontSize:22,fontWeight:'800'},
 copy:{fontSize:13,lineHeight:19,color:semantic.care.ink},
});
