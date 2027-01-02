import {StyleSheet,View} from 'react-native';
import {rainyTeal,starlightIcons,type PlayerStyleId} from '@foundation/core';
import {playerPalette} from '../theme/PlayerPalette';
import StarlightIcon from './StarlightIcon';

export default function PlayerStylePreview({id,large=false}:{id:PlayerStyleId;large?:boolean}){
 if(id===rainyTeal.id){
  const p=playerPalette(rainyTeal.id);
  return <View accessible={false} testID="rainy-teal-swatch" style={[s.swatch,{backgroundColor:p.night,borderColor:p.tileBorder},large&&s.large]}>
   <View style={[s.topLine,{backgroundColor:p.violet}]}/><View style={[s.paper,{backgroundColor:p.paper,borderColor:p.paperBorder}]}><View style={[s.paperLine,{backgroundColor:p.ink}]}/><View style={[s.paperLine,s.short,{backgroundColor:p.secondary}]}/></View>
   <View style={s.actions}><View style={[s.tile,{backgroundColor:p.tile,borderColor:p.tileBorder}]}/><View style={[s.tile,{backgroundColor:p.violet,borderColor:p.tileBorder}]}/></View>
  </View>;
 }
 if(id!==starlightIcons.id)return null;
 const p=playerPalette(null);
 return <View accessible={false} testID="starlight-icon-preview" style={[s.iconGrid,large&&s.large,{backgroundColor:p.night,borderColor:p.tileBorder}]}>
  {(['chat','agenda','daily_gift','x_room','progress','achievements'] as const).map(id=><View key={id} style={[s.iconTile,{backgroundColor:p.tile,borderColor:p.tileBorder}]}><StarlightIcon id={id} scale={large?3:2} color={p.gold}/></View>)}
 </View>;
}
const s=StyleSheet.create({
 swatch:{width:90,height:92,borderWidth:1,borderRadius:8,padding:7,gap:5},large:{width:180,height:160,padding:12,gap:8},
 topLine:{height:8,borderRadius:3,width:'55%'},paper:{flex:1,borderWidth:1,borderRadius:5,padding:6,gap:4,justifyContent:'center'},
 paperLine:{height:4,width:'80%',borderRadius:2},short:{width:'55%'},
 actions:{flexDirection:'row',gap:4},tile:{flex:1,height:15,borderRadius:3,borderWidth:1},
 iconGrid:{width:90,height:92,borderWidth:1,borderRadius:8,padding:5,gap:4,flexDirection:'row',flexWrap:'wrap',alignContent:'center',justifyContent:'center'},iconTile:{width:'28%',aspectRatio:1,borderRadius:3,borderWidth:1,alignItems:'center',justifyContent:'center'},
});
