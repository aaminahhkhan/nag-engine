import { StyleSheet, Text, View } from 'react-native';

/** Paper illustration rendered as layers so the name is real, accessible text. */
export default function FoldedRoomNote({recipient}: {recipient: string}) {
  return <View style={styles.stage} testID="folded-note-graphic">
    <View pointerEvents="none" accessible={false} style={styles.shadow}/>
    <View style={styles.paper}>
      <View pointerEvents="none" accessible={false} style={styles.edgeTop}/>
      <View pointerEvents="none" accessible={false} style={styles.leftCrease}/>
      <View pointerEvents="none" accessible={false} style={styles.rightCrease}/>
      <View pointerEvents="none" accessible={false} style={styles.fold}/>
      <View pointerEvents="none" accessible={false} style={styles.seal}>
        <Text accessible={false} importantForAccessibility="no" style={styles.sealMark}>X</Text>
      </View>
      <View style={styles.address}>
        <Text style={styles.addressTo}>For</Text>
        <Text accessibilityLabel={'For '+recipient} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.63}
          style={styles.recipient}>{recipient}</Text>
      </View>
      <View pointerEvents="none" accessible={false} style={styles.underline}/>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  stage:{alignSelf:'center',width:'100%',maxWidth:280,paddingBottom:6,paddingRight:5,paddingLeft:3,paddingTop:3},
  shadow:{position:'absolute',left:7,right:1,top:9,bottom:1,borderRadius:6,backgroundColor:'#1d1717aa',
    transform:[{rotate:'-3deg'}]},
  paper:{position:'relative',overflow:'hidden',minHeight:122,borderWidth:2,borderColor:'#5f412e',
    borderRadius:6,backgroundColor:'#f4deb0',justifyContent:'flex-end',
    borderBottomWidth:4,borderRightWidth:3,transform:[{rotate:'-3deg'}]},
  edgeTop:{position:'absolute',left:0,right:0,top:0,height:4,backgroundColor:'#faedc9'},
  fold:{position:'absolute',left:'0%',right:'0%',top:-16,height:62,
    borderBottomWidth:2,borderColor:'#ae8354',backgroundColor:'#e9c894',
    transform:[{skewY:'-8deg'}]},
  leftCrease:{position:'absolute',left:-17,top:'61%',width:76,height:1,backgroundColor:'#ccaa78',
    transform:[{rotate:'-40deg'}]},
  rightCrease:{position:'absolute',right:-17,top:'61%',width:76,height:1,backgroundColor:'#ccaa78',
    transform:[{rotate:'40deg'}]},
  seal:{position:'absolute',top:29,left:'50%',marginLeft:-11,width:23,height:23,borderRadius:8,
    transform:[{rotate:'-10deg'}],backgroundColor:'#9b4b3d',borderWidth:2,borderColor:'#64362d',
    alignItems:'center',justifyContent:'center'},
  sealMark:{color:'#f2c5a7',fontSize:11,fontWeight:'900',lineHeight:13},
  address:{paddingTop:54,paddingBottom:10,paddingHorizontal:28,alignItems:'center'},
  addressTo:{color:'#754e36',fontSize:12,lineHeight:15,letterSpacing:1,fontWeight:'700'},
  recipient:{color:'#3d271f',fontSize:23,fontStyle:'italic',fontWeight:'700',lineHeight:26,textAlign:'center',
    fontFamily:'serif',writingDirection:'auto',maxWidth:'100%'},
  underline:{position:'absolute',bottom:8,left:'31%',right:'31%',height:1,backgroundColor:'#b78f60'},
});
