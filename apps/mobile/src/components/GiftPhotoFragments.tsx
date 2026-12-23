import {Image,StyleSheet,Text,View} from 'react-native';
import {blueHourHome as blue} from '../theme/blueHourHome';
import {usePaletteStyles} from '../theme/PlayerPalette';

const background=require('../../assets/x-room-attic.webp');
const figure=require('../../assets/room-props/x-attic-plane-hold.png');
const WIDTH=180,HEIGHT=108,SLICE=WIDTH/3;

/** A real composite print, cut into three independently clipped strips. The
 * missing strips never render their underlying picture. No external image or
 * personal photo data is loaded. */
export default function GiftPhotoFragments({pieces,nextBonus}:{pieces:number;nextBonus:boolean}){
 const styles=usePaletteStyles(baseStyles);
 return <View style={styles.panel} testID="gift-photo-fragments">
   <View style={styles.headingRow}><Text accessibilityRole="header" style={styles.title}>A little photo mystery</Text><Text style={styles.count}>{pieces}/3 pieces</Text></View>
   <View accessible accessibilityLabel={pieces===3?'Completed photo of X holding a paper airplane':pieces+' of 3 collected photo pieces'} style={styles.frame}>
     {[0,1,2].map(index=><View key={index} testID={'gift-photo-strip-'+index} style={[styles.slice,index===2&&styles.lastSlice]}>
       {index<pieces?<View testID={'gift-photo-revealed-'+index} style={[styles.picture,{left:-index*SLICE}]}>
         <Image accessible={false} source={background} resizeMode="cover" style={styles.background}/>
         <Image accessible={false} source={figure} resizeMode="contain" style={styles.figure}/>
       </View>:<View style={styles.missing}><Text style={styles.missingMark}>?</Text></View>}
     </View>)}
   </View>
   <Text style={styles.copy}>{pieces===3?'X: “...you kept every piece?”':nextBonus?'The fifth gift includes the next piece.':'A new piece comes with every fifth-step gift. Your collection waits, even if you miss a day.'}</Text>
 </View>;
}
const baseStyles=StyleSheet.create({
 panel:{backgroundColor:blue.paper,borderWidth:1,borderColor:blue.paperBorder,borderRadius:12,padding:12,gap:9},
 headingRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},title:{fontSize:17,fontWeight:'800',color:blue.ink,flexShrink:1},count:{fontSize:13,fontWeight:'700',color:blue.secondary},
 frame:{alignSelf:'center',flexDirection:'row',backgroundColor:'#fff4dc',borderWidth:1,borderColor:'#a88d6e',padding:5,paddingBottom:15,borderRadius:3},
 slice:{width:SLICE,height:HEIGHT,overflow:'hidden',borderRightWidth:1,borderRightColor:'#b59c78',backgroundColor:'#d5bb94'},lastSlice:{borderRightWidth:0},
 picture:{width:WIDTH,height:HEIGHT,position:'absolute',top:0,backgroundColor:'#64492e'},
 background:{width:WIDTH,height:HEIGHT,position:'absolute',top:0,left:0},
 figure:{position:'absolute',width:82,height:100,left:49,bottom:0},
 missing:{flex:1,alignItems:'center',justifyContent:'center'},missingMark:{color:'#6b5141',fontSize:22,fontWeight:'800'},
 copy:{fontSize:13,lineHeight:19,color:blue.secondary},
});
