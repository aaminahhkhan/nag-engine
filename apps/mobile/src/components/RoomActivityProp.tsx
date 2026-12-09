import { Image, StyleSheet, View } from 'react-native';

export type RoomActivityKind = 'hands' | 'puzzle' | 'hunt' | 'rain' | 'keepsakes' | 'tea' | 'falling-stars';

// Tiny world props instead of emoji/buttons. They deliberately use square
// edges and the room's wooden/linen palette to belong to the existing scene.
const books=require('../../assets/room-props/books-pixel.png');

function RockHand() {
  return <View style={styles.handArt}>
    <View style={styles.knuckles}>
      <View style={styles.finger}/><View style={styles.finger}/>
      <View style={styles.finger}/><View style={styles.finger}/>
    </View>
    <View style={styles.palm}/><View style={styles.wrist}/>
  </View>;
}
function PuzzleBox() {
  return <View style={styles.boxBase}>
    <View style={styles.boxLid}/>
    <View style={styles.dialRow}><View style={styles.dial}/><View style={styles.dial}/><View style={styles.dial}/></View>
    <View style={styles.boxLatch}/>
  </View>;
}
function CluePaper() {
  return <View style={styles.clue}>
    <View style={styles.clueFold}/><View style={styles.clueLine}/>
    <View style={styles.clueLineShort}/><View style={styles.clueSeal}/>
  </View>;
}
function WindowGlass() {
  return <View style={styles.window}>
    <View style={styles.windowPane}/>
    <View style={styles.raindropA}/><View style={styles.raindropB}/>
  </View>;
}
function Diary() {
  return <View style={styles.diary}>
    <Image source={books} resizeMode="contain" style={styles.diaryArt} accessible={false}/>
    <View style={styles.diaryCorner}/>
  </View>;
}
function Cups() {
  return <View style={styles.cupPair}>
    <View style={styles.cup}><View style={styles.teaSurface}/></View>
    <View style={styles.cup}><View style={styles.teaSurface}/></View>
    <View style={styles.tray}/>
  </View>;
}
function WindowStar() {
  return <View style={styles.star}>
    <View style={styles.starVertical}/><View style={styles.starHorizontal}/>
    <View style={styles.starCenter}/><View style={styles.starFaint}/>
  </View>;
}
export default function RoomActivityProp({kind}:{kind:RoomActivityKind}) {
  return <View pointerEvents="none" style={styles.worldProp} accessible={false}>
    {kind==='hands'?<RockHand/>:
      kind==='puzzle'?<PuzzleBox/>:
      kind==='hunt'?<CluePaper/>:
      kind==='rain'?<WindowGlass/>:
      kind==='keepsakes'?<Diary/>:
      kind==='tea'?<Cups/>:<WindowStar/>}
  </View>;
}

const styles=StyleSheet.create({
  worldProp:{width:44,height:44,alignItems:'center',justifyContent:'center'},
  handArt:{width:30,height:31,alignItems:'center',justifyContent:'flex-end'},
  knuckles:{width:28,height:8,flexDirection:'row',gap:1},
  finger:{width:6,height:8,backgroundColor:'#bfa48c',borderTopWidth:2,borderColor:'#594839'},
  palm:{width:26,height:15,backgroundColor:'#bfa48c',borderColor:'#594839',borderWidth:2,borderTopWidth:0},
  wrist:{width:14,height:7,backgroundColor:'#977b69',borderColor:'#594839',borderWidth:2,borderTopWidth:0},
  boxBase:{width:35,height:25,marginTop:7,backgroundColor:'#7c4d31',
    borderWidth:3,borderColor:'#38281e',justifyContent:'center',alignItems:'center'},
  boxLid:{position:'absolute',left:-4,right:-4,top:-7,height:8,
    backgroundColor:'#a57444',borderWidth:2,borderColor:'#38281e'},
  dialRow:{flexDirection:'row',gap:4,marginTop:4},
  dial:{width:6,height:7,backgroundColor:'#d6b882',borderWidth:1,borderColor:'#554532'},
  boxLatch:{position:'absolute',bottom:1,left:'44%',width:4,height:3,backgroundColor:'#e9cd85'},
  clue:{width:28,height:33,backgroundColor:'#e2ca9d',borderWidth:2,borderColor:'#775c46',
    transform:[{rotate:'-9deg'}],paddingTop:10,paddingLeft:5},
  clueFold:{position:'absolute',top:0,right:0,width:8,height:8,backgroundColor:'#b69c78'},
  clueLine:{height:2,width:15,backgroundColor:'#9c7757',marginBottom:3},
  clueLineShort:{height:2,width:10,backgroundColor:'#9c7757'},
  clueSeal:{position:'absolute',right:4,bottom:4,width:6,height:6,backgroundColor:'#914b4c'},
  window:{width:32,height:33,borderWidth:4,borderColor:'#755d53',
    backgroundColor:'#49616a',flexDirection:'row',justifyContent:'center',overflow:'hidden'},
  windowPane:{position:'absolute',height:'100%',width:3,backgroundColor:'#bba88a'},
  raindropA:{position:'absolute',left:5,top:6,width:3,height:11,backgroundColor:'#c2d9d1',transform:[{rotate:'13deg'}]},
  raindropB:{position:'absolute',right:4,top:17,width:3,height:9,backgroundColor:'#c2d9d1',transform:[{rotate:'13deg'}]},
  diary:{width:35,height:34,alignItems:'center',justifyContent:'center'},
  diaryArt:{width:32,height:30},
  diaryCorner:{position:'absolute',right:2,bottom:3,width:8,height:5,backgroundColor:'#d7a879'},
  cupPair:{height:31,width:42,flexDirection:'row',alignItems:'flex-end',gap:3,justifyContent:'center'},
  cup:{height:17,width:17,backgroundColor:'#dfd0ac',borderWidth:2,borderColor:'#594333'},
  teaSurface:{height:4,backgroundColor:'#9f6840'},
  tray:{position:'absolute',bottom:-4,left:1,right:1,height:4,backgroundColor:'#976c45'},
  star:{width:34,height:35,alignItems:'center',justifyContent:'center'},
  starVertical:{position:'absolute',height:30,width:5,backgroundColor:'#f6e2b2'},
  starHorizontal:{position:'absolute',width:30,height:5,backgroundColor:'#f6e2b2'},
  starCenter:{height:12,width:12,backgroundColor:'#f8efcf',transform:[{rotate:'45deg'}]},
  starFaint:{position:'absolute',right:1,top:1,width:4,height:4,backgroundColor:'#b3c6ce'},
});
