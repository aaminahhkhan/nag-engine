import { useLayoutEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { useBlueHourMotion } from './BlueHourMotion';

const portrait = require('../../assets/room-props/x-attic-idle.png');
const paper = '#f6e8cf';
const ink = '#342744';
const serif = Platform.select({android:'serif',ios:'Georgia',web:'Georgia, serif',default:'serif'});
const lines = [
  'I found a little something. Put it toward something you actually want.',
  'Saw you come by. Left this here before I forgot.',
  'A little for your pocket. No, there’s no catch.',
  'You can call it a gift. I’m calling it making room on my desk.',
  'Here. Spend it on something you’ll still like tomorrow.',
  'I was going to save these. Then I thought of you.',
  'I put a little extra in this one. Go look at the good stuff.',
];

export function CoinMark({ large = false }: { large?: boolean }) {
  return <View aria-hidden style={[styles.coin,large&&styles.coinLarge]}>
    <View style={styles.coinInner}><Text style={[styles.coinStamp,large&&styles.coinStampLarge]}>✦</Text></View>
  </View>;
}

type Phase = 'sealed' | 'lift' | 'opened';

export default function GiftPost({ claimed, confirmed, coins, name, step }: {
  claimed:boolean; confirmed:boolean; coins:number; name:string; step:number;
}) {
  const motion = useBlueHourMotion();
  const [phase,setPhase] = useState<Phase>(()=>claimed?'opened':'sealed');
  const previous = useRef(claimed);
  useLayoutEffect(()=>{
    const justClaimed = claimed && !previous.current;
    previous.current=claimed;
    if (!justClaimed || !confirmed || !motion) {
      setPhase(claimed?'opened':'sealed');
      return;
    }
    setPhase('lift');
    const reveal=setTimeout(()=>setPhase('opened'),255);
    return ()=>clearTimeout(reveal);
  },[claimed,confirmed,motion]);

  const opened=phase==='opened';
  const lifted=phase==='lift';
  const recipient=name.trim();
  return <View style={styles.stack} testID={opened?'gift-letter-open':lifted?'gift-letter-lift':'gift-letter-sealed'}>
    {opened ? <View style={styles.letter}>
      <View style={styles.letterTop}>
        <View style={styles.letterCopy}>
          <Text style={styles.postmark}>A NOTE FROM X</Text>
          <Text style={styles.letterName}>{recipient ? `Hey, ${recipient}.` : 'Hey, you.'}</Text>
        </View>
        <View style={styles.stamp} aria-hidden>
          <Image source={portrait} resizeMode="contain" style={styles.stampImage} accessible={false}/>
        </View>
      </View>
      <Text style={styles.message}>{lines[(step-1)%lines.length]}</Text>
      <View style={styles.attachment}>
        <CoinMark large/>
        <View style={styles.attachmentText}>
          <Text style={styles.attachmentLabel}>TUCKED INSIDE</Text>
          <Text style={styles.amount}>+{coins} Coins</Text>
        </View>
      </View>
    </View> : <View style={styles.envelope}>
      {lifted && <View style={styles.flapUp} aria-hidden/>}
      {!lifted && <View style={styles.fold} aria-hidden><View style={styles.foldInside}/></View>}
      <View style={styles.address}>
        <Text testID="gift-envelope-postmark" style={styles.postmark}>{lifted?'OPENING…':'HAND DELIVERED'}</Text>
        <Text numberOfLines={1} style={styles.recipient}>{recipient ? `For ${recipient}` : 'For you'}</Text>
        <Text style={styles.addressFrom}>From X</Text>
      </View>
      {!lifted && <View testID="gift-envelope-seal" style={styles.wax} aria-hidden><Text style={styles.waxX}>X</Text></View>}
    </View>}
  </View>;
}

const styles=StyleSheet.create({
  stack:{width:'100%',alignItems:'center',paddingHorizontal:2,paddingTop:7},
  envelope:{backgroundColor:'#e6d3ba',overflow:'visible',width:'100%',maxWidth:274,minHeight:140,
    borderWidth:1,borderColor:'#aa8b89',borderBottomColor:blue.shadow,borderBottomWidth:4,borderRadius:5,
    alignItems:'center',justifyContent:'center',position:'relative'},
  fold:{position:'absolute',top:-1,left:0,right:0,height:44,overflow:'hidden',alignItems:'center'},
  foldInside:{width:196,height:63,borderBottomLeftRadius:32,borderBottomRightRadius:32,
    borderColor:'#d0aa93',borderWidth:1,borderTopWidth:0,backgroundColor:'#f4e3c6',transform:[{translateY:-20}]},
  flapUp:{position:'absolute',top:-7,left:6,right:6,height:13,borderRadius:4,
    backgroundColor:'#c79e8e',borderColor:'#765969',borderWidth:1},
  address:{width:'100%',alignItems:'center',gap:3,paddingTop:50,paddingBottom:12,paddingHorizontal:15},
  postmark:{fontSize:10,letterSpacing:1.4,fontWeight:'800',color:'#6e4e67'},
  recipient:{fontFamily:serif,fontSize:28,lineHeight:33,fontWeight:'700',color:ink,maxWidth:'100%'},
  addressFrom:{fontSize:12,fontWeight:'600',color:'#76566b'},
  wax:{position:'absolute',top:17,width:28,height:28,borderRadius:14,
    borderWidth:2,borderBottomWidth:3,borderColor:'#a46270',borderBottomColor:'#713346',backgroundColor:'#893f55',
    alignItems:'center',justifyContent:'center'},
  waxX:{fontFamily:serif,fontSize:14,fontWeight:'800',color:'#fff0d2'},
  letter:{width:'100%',maxWidth:290,backgroundColor:paper,borderColor:'#bb9b94',borderWidth:1,
    borderBottomWidth:3,borderBottomColor:'#907079',borderRadius:5,padding:12,gap:9},
  letterTop:{flexDirection:'row',alignItems:'center',gap:8},
  letterCopy:{flex:1,minWidth:0,gap:3},
  letterName:{fontFamily:serif,color:ink,fontSize:23,lineHeight:27,fontWeight:'700'},
  message:{fontFamily:serif,color:ink,fontSize:15,lineHeight:21},
  stamp:{width:38,height:40,overflow:'hidden',borderWidth:2,borderStyle:'dashed',
    borderColor:'#a58690',padding:2,backgroundColor:'#d9c5d3',alignItems:'center',justifyContent:'center'},
  stampImage:{width:30,height:40},
  attachment:{borderTopWidth:1,borderStyle:'dashed',borderColor:'#b0918f',paddingTop:9,
    flexDirection:'row',alignItems:'center',gap:9},
  attachmentText:{flex:1,minWidth:0,gap:2},
  attachmentLabel:{color:'#795744',fontSize:9,letterSpacing:1.15,fontWeight:'800'},
  amount:{color:'#593443',fontSize:18,fontWeight:'800'},
  coin:{width:18,height:18,borderRadius:9,borderWidth:1,borderBottomWidth:3,
    borderColor:'#ffd68a',borderBottomColor:'#a66a3f',backgroundColor:'#dfa246',alignItems:'center',justifyContent:'center'},
  coinLarge:{width:38,height:38,borderRadius:19,borderWidth:2,borderBottomWidth:4},
  coinInner:{width:'76%',height:'76%',borderRadius:14,borderWidth:1,borderColor:'#bc7c33',
    backgroundColor:'#f4c260',alignItems:'center',justifyContent:'center'},
  coinStamp:{color:'#7c461f',fontSize:10,lineHeight:11,fontWeight:'900'},
  coinStampLarge:{fontSize:20,lineHeight:22},
});
