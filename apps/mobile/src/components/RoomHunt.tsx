import {Pressable,StyleSheet,Text,View} from 'react-native';
import {huntProgress,ROOM_HUNT_CLUES,type HuntSpot,type HuntState} from '@foundation/core';
import {worldPalette} from '../theme/worldPalette';

type Side='chair'|'cupboard';
type Item={spot:HuntSpot;label:string;x:number;y:number;swatch:readonly [string,string];pixels:string[]};
const spots:Record<Side,Item[]>={
  chair:[
    {spot:'desk',label:'Search the desk',x:30,y:56,swatch:['#231a1a','#c5a580'],
      pixels:['..++++...','.+xxxx+..','.+xxx++..','..+x+....','...+.....']},
    {spot:'window',label:'Search the rainy window',x:28,y:34,swatch:['#8fa9b4','#c7d5bb'],
      pixels:['..++++...','..xx++...','..x+x+...','..++x+...','..++++...']},
    {spot:'bookshelf',label:'Search the bookshelf',x:48,y:32,swatch:['#b08059','#e0c394'],
      pixels:['..++++...','..+x++...','..+xx+...','..+x++...','..++++...']},
  ],
  cupboard:[
    {spot:'wardrobe',label:'Search the wardrobe',x:43,y:45,swatch:['#85583f','#dec49a'],
      pixels:['..+++....','.+x+x+...','.+xxx+...','.+x+x+...','..+++....']},
    {spot:'bed',label:'Search the stool and blanket',x:79,y:53,swatch:['#ad875b','#f5e3aa'],
      pixels:['...++....','..++.....','.+++.....','..++++...','...++....']},
  ],
};
const lantern=['....+....','....+....','..+++++..','....+....','....+....'];
export function roomHuntSpotFound(hunt:HuntState,spot:HuntSpot){
  return ROOM_HUNT_CLUES.some(clue=>clue.spot===spot&&hunt.found.includes(clue.id));
}
export default function RoomHunt({side,hunt,line,error,onSearch,onCross,onClose}:{
  side:Side;hunt:HuntState;line:string;error:string;onSearch:(spot:HuntSpot)=>void;
  onCross:()=>void;onClose:()=>void;
}){
  const progress=huntProgress(hunt);
  const status=progress.complete
    ? 'Every secret found. Room Explorer is in Keepsakes.'
    : line || 'Touch a glimmer on the furniture to look closer.';
  return <View pointerEvents="box-none" style={s.layer} accessibilityLabel="Search for secrets in X’s room">
    <View pointerEvents="box-none" style={s.top}>
      <Text style={s.title}>{progress.found} / {progress.total} secrets</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="✕" onPress={onClose} style={s.button}>
        <Text style={s.buttonText}>✕</Text>
      </Pressable>
    </View>
    {spots[side].map(({spot,label,x,y,swatch,pixels})=>{
      const found=roomHuntSpotFound(hunt,spot);
      return <Pressable key={spot} accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{selected:found}} testID={`hunt-${spot}-${found?'found':'hidden'}`}
        style={[s.hotspot,{left:`${x}%`,top:`${y}%`}]}
        onPress={()=>onSearch(spot)}>
        <View pointerEvents="none" style={[s.art,!found&&s.glow]}>
          {(found?pixels:lantern).map((row,i)=><View key={i} style={s.row}>
            {[...row].map((p,j)=><View key={j} style={[s.pixel,p!=='.'&&
              {backgroundColor:found?swatch[p==='x'?0:1]:'#f6d698'}]}/>)}
          </View>)}
        </View>
      </Pressable>;
    })}
    <View pointerEvents="box-none" style={s.bottom}>
      <Text accessibilityLiveRegion="polite" style={s.line}>{error || status}</Text>
      <Pressable accessibilityRole="button" onPress={onCross} style={s.button}>
        <Text style={s.buttonText}>{side==='chair'?'Search cupboard side ›':'‹ Search chair side'}</Text>
      </Pressable>
    </View>
  </View>;
}
const s=StyleSheet.create({
  layer:{...StyleSheet.absoluteFill,zIndex:50},
  top:{position:'absolute',top:63,left:10,right:10,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  title:{color:'#f6ddb0',backgroundColor:'#33251ded',fontSize:14,fontWeight:'800',padding:8,borderRadius:7},
  hotspot:{position:'absolute',width:48,height:48,marginLeft:-24,marginTop:-24,alignItems:'center',justifyContent:'center'},
  art:{alignItems:'center',justifyContent:'center'},
  glow:{shadowColor:'#ffe6b1',shadowOpacity:.8,shadowRadius:6,shadowOffset:{width:0,height:0}},
  row:{flexDirection:'row'},
  pixel:{width:2.5,height:2.5},
  bottom:{position:'absolute',bottom:55,left:12,right:12,alignItems:'center',gap:7},
  line:{color:worldPalette.cream,backgroundColor:'#33251df5',borderRadius:7,fontSize:13,lineHeight:18,
    textAlign:'center',paddingVertical:7,paddingHorizontal:11,maxWidth:305},
  button:{minHeight:44,minWidth:44,backgroundColor:'#403029',paddingHorizontal:11,
    borderWidth:1,borderColor:'#ad8d64',borderRadius:7,alignItems:'center',justifyContent:'center'},
  buttonText:{color:worldPalette.cream,fontSize:13,fontWeight:'700'},
});
